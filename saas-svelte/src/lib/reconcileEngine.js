/**
 * Moteur universel de rapprochement bancaire Tito (6 profils : Asso, Micro, TPE, Libéral, SCI, Copro).
 * - Calculs en centimes (entiers) : zéro erreur d'arrondi.
 * - Scoring de confiance + règle anti-faux positif (ex-æquo -> À vérifier).
 * - Détection de frais TPE/plateformes (SumUp, Stripe, Zettle, Square, HelloAsso).
 * - Synthèse automatique si le CSV témoin dépasse 30 lignes (protège Firebase & l'UI).
 * - Support complet des liens manuels 50/50 (Lier / Délier).
 */

/**
 * @typedef {{ id: string, type: 'vente' | 'achat', label: string, amount: number, date: string }} BankLine
 * @typedef {{ id: string, type: 'vente' | 'achat', label: string, amount: number, fee?: number, paymentMethod?: string, ref?: string, date: string, aggregatedCount?: number }} WitnessLine
 * @typedef {{
 *   id: string,
 *   bankLine: BankLine | null,
 *   witnessMatched: WitnessLine[],
 *   type: 'vente' | 'achat',
 *   label: string,
 *   date: string,
 *   bankAmt: number | null,
 *   expectedAmt: number | null,
 *   diff: number | null,
 *   score: number,
 *   explanation: string,
 *   isManual: boolean,
 *   status: 'matched' | 'manual' | 'batch' | 'fee' | 'suggested' | 'diff' | 'bank_only' | 'missing'
 * }} ReconciledRow
 */

/** @param {number} n */
export function toCents(n) {
  return Math.round((Number(n) || 0) * 100);
}

/** @param {string} s */
function normalizeTokens(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 4 &&
        !/^(vente|achat|stand|paiement|virement|helloasso|sumup|stripe|manifestation|commande|remise|carte|especes)$/.test(
          w
        )
    );
}

/** @param {string} a @param {string} b */
function labelOverlapScore(a, b) {
  const ta = normalizeTokens(a);
  const tb = new Set(normalizeTokens(b));
  if (ta.length === 0 || tb.size === 0) return 0;
  let hits = 0;
  for (const w of ta) {
    if (tb.has(w)) hits++;
  }
  return hits / Math.max(1, Math.min(ta.length, tb.size));
}

/** @param {string} d1 @param {string} d2 */
function daysBetween(d1, d2) {
  const t1 = Date.parse(String(d1 || '').slice(0, 10));
  const t2 = Date.parse(String(d2 || '').slice(0, 10));
  if (isNaN(t1) || isNaN(t2)) return 999;
  return Math.abs(Math.round((t1 - t2) / 86400000));
}

/**
 * Vérifie si un écart positif (attendu > banque) correspond à une commission TPE/plateforme plausible.
 * @param {string} bankLabel
 * @param {number} expectedCents
 * @param {number} diffCents
 */
export function isPlausibleProviderFee(bankLabel, expectedCents, diffCents) {
  if (diffCents <= 0 || expectedCents <= 0) return false;
  const lbl = String(bankLabel || '').toLowerCase();
  const pct = diffCents / expectedCents;

  // Stripe : ~1.5% + 0.25 € (tolérance ±20c)
  if (/stripe/.test(lbl)) {
    const est = Math.round(expectedCents * 0.015) + 25;
    if (Math.abs(diffCents - est) <= 30 || pct <= 0.035) return true;
  }
  // SumUp / Zettle / Square / TPE : ~1.75% (tolérance jusqu'à 3.5%)
  if (/sumup|zettle|square|tpe|cb/.test(lbl)) {
    if (pct >= 0.005 && pct <= 0.035) return true;
  }
  // Générique : frais <= 3%
  return pct > 0 && pct <= 0.03;
}

/**
 * Agrège automatiquement un gros CSV témoin (> 30 lignes) en lignes de synthèse
 * (par date + moyen de paiement + type) pour protéger Firebase et garder l'UI lisible.
 * @param {WitnessLine[]} lines
 * @param {number} [maxDetail=30]
 * @returns {{ lines: WitnessLine[], aggregated: boolean, originalCount: number }}
 */
export function aggregateWitnessIfLarge(lines, maxDetail = 30) {
  if (!Array.isArray(lines) || lines.length <= maxDetail) {
    return { lines: lines || [], aggregated: false, originalCount: (lines || []).length };
  }

  /** @type {Map<string, WitnessLine>} */
  const groups = new Map();
  for (const w of lines) {
    const day = String(w.date || '').slice(0, 10) || 'Sans date';
    const method = (w.paymentMethod || 'Encaissements').trim();
    const key = `${day}|${method.toLowerCase()}|${w.type}`;
    const existing = groups.get(key);
    if (existing) {
      existing.amount = (toCents(existing.amount) + toCents(w.amount)) / 100;
      existing.fee = (toCents(existing.fee || 0) + toCents(w.fee || 0)) / 100;
      existing.aggregatedCount = (existing.aggregatedCount || 1) + 1;
      existing.label = `Synthèse ${method} (${existing.aggregatedCount} opérations)`;
    } else {
      groups.set(key, {
        ...w,
        id: `agg-${day}-${groups.size}`,
        label: `Synthèse ${method} (1 opération)`,
        aggregatedCount: 1
      });
    }
  }

  return {
    lines: Array.from(groups.values()),
    aggregated: true,
    originalCount: lines.length
  };
}

/**
 * Calcule le score de confiance [0..1] entre une ligne bancaire et une ligne témoin.
 * @param {BankLine} b
 * @param {WitnessLine} w
 */
function scorePair(b, w) {
  const bCents = toCents(b.amount);
  const wCents = toCents(w.amount);
  const feeCents = toCents(w.fee || 0);
  const diffCents = wCents - bCents; // > 0 si banque < attendu

  let score = 0;
  /** @type {string[]} */
  const reasons = [];
  /** @type {'none' | 'provider_fee' | 'partial_payment' | 'diff'} */
  let reason = 'none';

  // 1. Référence exacte (+0.60)
  const hasRef = !!(w.ref && w.ref.length >= 6 && String(b.label || '').toLowerCase().includes(w.ref.toLowerCase()));
  if (hasRef) {
    score += 0.6;
    reasons.push(`Réf. ${w.ref}`);
  }

  // 2. Montant en centimes (+0.30 exact, +0.25 frais TPE, +0.15 partiel)
  if (Math.abs(diffCents) <= 2) {
    score += 0.3;
    reasons.push('Montant exact');
  } else if (feeCents > 0 && Math.abs(diffCents - feeCents) <= 5) {
    score += 0.25;
    reason = 'provider_fee';
    reasons.push(`Frais connus (−${(diffCents / 100).toFixed(2)} €)`);
  } else if (diffCents > 0 && isPlausibleProviderFee(b.label, wCents, diffCents)) {
    score += 0.25;
    reason = 'provider_fee';
    reasons.push(`Frais TPE estimés (−${(diffCents / 100).toFixed(2)} €)`);
  } else if (diffCents > 0 && hasRef) {
    score += 0.15;
    reason = 'partial_payment';
    reasons.push(`Partiel (reste ${(diffCents / 100).toFixed(2)} €)`);
  } else if (!hasRef) {
    // Sans référence et montant différent : on exige un fort chevauchement de libellé
    const overlap = labelOverlapScore(b.label, w.label);
    if (overlap < 0.45) return null;
    reason = 'diff';
    reasons.push('Libellé similaire');
  }

  // 3. Similarité libellé / tiers (+0.20)
  const overlap = labelOverlapScore(b.label, w.label);
  if (overlap >= 0.45) {
    score += Math.min(0.2, overlap * 0.25);
    if (!reasons.includes('Libellé similaire')) reasons.push('Libellé proche');
  }

  // 4. Proximité de date (+0.10 sur 0..15 jours)
  const gap = daysBetween(b.date, w.date);
  if (gap <= 15) {
    score += 0.1 * (1 - gap / 15);
  }

  return {
    score: Math.min(1, Number(score.toFixed(2))),
    diffCents,
    reason,
    explanation: reasons.join(' · ')
  };
}

/**
 * Exécute le rapprochement complet (liens manuels + scoring 1-pour-1 + lots 1-pour-N + restants).
 * @param {{
 *   bankLines: BankLine[],
 *   witnessLines: WitnessLine[],
 *   manualLinks?: Record<string, string[]>,
 *   unlinkedIds?: string[]
 * }} params
 */
export function reconcile({ bankLines, witnessLines, manualLinks = {}, unlinkedIds = [] }) {
  const hasWitness = witnessLines.length > 0;
  const unlinkedSet = new Set(unlinkedIds);
  /** @type {Set<string>} */
  const usedWitness = new Set();
  /** @type {ReconciledRow[]} */
  const rows = [];
  /** @type {BankLine[]} */
  const remainingBank = [];

  // Passe 0 : Liens manuels validés par l'utilisateur (priorité absolue 50/50)
  for (const b of bankLines) {
    if (!hasWitness) {
      rows.push({
        id: b.id,
        bankLine: b,
        witnessMatched: [],
        type: b.type,
        label: b.label,
        date: b.date,
        bankAmt: Number(b.amount || 0),
        expectedAmt: null,
        diff: null,
        score: 0,
        explanation: '',
        isManual: false,
        status: 'bank_only'
      });
      continue;
    }

    const linkedWIds = manualLinks[b.id];
    if (Array.isArray(linkedWIds) && linkedWIds.length > 0) {
      const matched = witnessLines.filter((w) => linkedWIds.includes(w.id));
      if (matched.length > 0) {
        matched.forEach((w) => usedWitness.add(w.id));
        const bCents = toCents(b.amount);
        const expCents = matched.reduce((s, w) => s + toCents(w.amount), 0);
        rows.push({
          id: b.id,
          bankLine: b,
          witnessMatched: matched,
          type: b.type,
          label: b.label,
          date: b.date,
          bankAmt: bCents / 100,
          expectedAmt: expCents / 100,
          diff: (bCents - expCents) / 100,
          score: 1,
          explanation:
            matched.length > 1
              ? `Lié manuellement (${matched.length} lignes CSV)`
              : `Lié manuellement · ${matched[0].label}`,
          isManual: true,
          status: 'manual'
        });
        continue;
      }
    }

    remainingBank.push(b);
  }

  // Passe 1 : Scoring 1-pour-1 avec règle anti-faux positif
  /** @type {BankLine[]} */
  const unmatchedBank = [];
  for (const b of remainingBank) {
    if (unlinkedSet.has(b.id)) {
      unmatchedBank.push(b);
      continue;
    }

    /** @type {Array<{ w: WitnessLine, res: NonNullable<ReturnType<typeof scorePair>> }>} */
    const candidates = [];
    for (const w of witnessLines) {
      if (usedWitness.has(w.id) || w.type !== b.type) continue;
      const res = scorePair(b, w);
      if (res && res.score >= 0.45) {
        candidates.push({ w, res });
      }
    }
    candidates.sort((a, c) => c.res.score - a.res.score);

    if (candidates.length > 0) {
      const top = candidates[0];
      let finalScore = top.res.score;
      let explanation = top.res.explanation;

      // Règle d'unicité anti-faux positif : si 2 candidats sont proches (< 0.15 d'écart), on plafonne à 0.79
      if (candidates.length > 1 && top.res.score - candidates[1].res.score < 0.15) {
        finalScore = Math.min(finalScore, 0.79);
        explanation = `${explanation} · Plusieurs candidats possibles`;
      }

      usedWitness.add(top.w.id);
      const bCents = toCents(b.amount);
      const wCents = toCents(top.w.amount);

      /** @type {ReconciledRow['status']} */
      let status = 'diff';
      if (finalScore >= 0.9) status = 'matched';
      else if (top.res.reason === 'provider_fee') status = 'fee';
      else if (finalScore >= 0.7) status = 'suggested';

      rows.push({
        id: b.id,
        bankLine: b,
        witnessMatched: [top.w],
        type: b.type,
        label: b.label,
        date: b.date,
        bankAmt: bCents / 100,
        expectedAmt: wCents / 100,
        diff: (bCents - wCents) / 100,
        score: finalScore,
        explanation,
        isManual: false,
        status
      });
    } else {
      unmatchedBank.push(b);
    }
  }

  // Passe 2 : Lots 1-pour-N (ex : 1 virement global SumUp / HelloAsso = somme de N lignes témoin)
  for (const b of unmatchedBank) {
    const remainingSameType = !unlinkedSet.has(b.id)
      ? witnessLines.filter((w) => !usedWitness.has(w.id) && w.type === b.type)
      : [];
    const sumCents = remainingSameType.reduce((s, w) => s + toCents(w.amount), 0);
    const sumFeeCents = remainingSameType.reduce((s, w) => s + toCents(w.fee || 0), 0);
    const bCents = toCents(b.amount);

    const isExactBatch = remainingSameType.length > 1 && Math.abs(bCents - sumCents) <= 5;
    const isFeeBatch =
      remainingSameType.length > 1 &&
      ((sumFeeCents > 0 && Math.abs(bCents - (sumCents - sumFeeCents)) <= 10) ||
        isPlausibleProviderFee(b.label, sumCents, sumCents - bCents));

    if (isExactBatch || isFeeBatch) {
      remainingSameType.forEach((w) => usedWitness.add(w.id));
      rows.push({
        id: b.id,
        bankLine: b,
        witnessMatched: remainingSameType,
        type: b.type,
        label: b.label,
        date: b.date,
        bankAmt: bCents / 100,
        expectedAmt: sumCents / 100,
        diff: (bCents - sumCents) / 100,
        score: isExactBatch ? 0.92 : 0.82,
        explanation: isExactBatch
          ? `Lot de ${remainingSameType.length} lignes CSV`
          : `Lot de ${remainingSameType.length} lignes (−${((sumCents - bCents) / 100).toFixed(2)} € frais TPE)`,
        isManual: false,
        status: isExactBatch ? 'batch' : 'fee'
      });
    } else {
      rows.push({
        id: b.id,
        bankLine: b,
        witnessMatched: [],
        type: b.type,
        label: b.label,
        date: b.date,
        bankAmt: bCents / 100,
        expectedAmt: null,
        diff: null,
        score: 0,
        explanation: '',
        isManual: false,
        status: 'bank_only'
      });
    }
  }

  // Passe 3 : Lignes témoin non encaissées en banque
  /** @type {WitnessLine[]} */
  const availableWitness = [];
  for (const w of witnessLines) {
    if (usedWitness.has(w.id)) continue;
    availableWitness.push(w);
    const wCents = toCents(w.amount);
    rows.push({
      id: w.id,
      bankLine: null,
      witnessMatched: [w],
      type: w.type,
      label: w.label,
      date: w.date,
      bankAmt: 0,
      expectedAmt: wCents / 100,
      diff: -wCents / 100,
      score: 0,
      explanation: 'Absent du relevé bancaire',
      isManual: false,
      status: 'missing'
    });
  }

  const totalBankVentesCents = bankLines
    .filter((b) => b.type === 'vente')
    .reduce((s, b) => s + toCents(b.amount), 0);
  const totalExpectedVentesCents = witnessLines
    .filter((w) => w.type === 'vente')
    .reduce((s, w) => s + toCents(w.amount), 0);

  return {
    rows,
    hasWitness,
    availableWitness,
    totalExpectedVentes: totalExpectedVentesCents / 100,
    ecartGlobal: hasWitness ? (totalBankVentesCents - totalExpectedVentesCents) / 100 : null
  };
}

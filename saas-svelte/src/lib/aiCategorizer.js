/**
 * Client service pour le classement IA Tito (via Netlify Function /.netlify/functions/tito-categorize)
 * + mémoire d'habitudes apprises par structure.
 */

import { Categorizer } from './categorizer.js';

const ENDPOINT = '/.netlify/functions/tito-categorize';

/** @param {string} entityId */
export function getAiHabits(entityId) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`tito_ai_habits_${entityId || 'default'}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Enregistre une nouvelle habitude généralisée (max 15 par structure, sans doublons)
 * @param {string} entityId
 * @param {string} habitRule
 */
export function addAiHabit(entityId, habitRule) {
  if (typeof window === 'undefined' || !habitRule || !habitRule.trim()) return [];
  const clean = habitRule.trim();
  const current = getAiHabits(entityId);
  if (current.some((h) => h.toLowerCase() === clean.toLowerCase())) {
    return current;
  }
  const next = [clean, ...current].slice(0, 15);
  try {
    localStorage.setItem(`tito_ai_habits_${entityId || 'default'}`, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

/**
 * Analyse un lot d'opérations inconnues (699) via Gemini Flash
 * @param {Array<any>} unknownTxs
 * @param {string} model
 * @param {Array<{compte: string, libelle: string}>} planList
 * @param {string} entityId
 * @param {Array<{libelle: string, sens: string, compte: string}>} [examples]
 */
export async function analyzeUnknownWithAI(unknownTxs, model, planList, entityId, examples = []) {
  const habits = getAiHabits(entityId);
  const compactPlan = (planList || []).map((p) => ({
    compte: String(p.compte),
    libelle: String(p.libelle || ''),
  }));

  // DÉDUPLICATION INTELLIGENTE : regrouper les opérations qui ont le même libellé propre + sens
  // Ex: 40 "REMISE EUROPRELEVEMENT" + 1 "Wix.com" = seulement 2 éléments envoyés à Gemini (< 1s) !
  /** @type {Map<string, { rep: any, members: any[] }>} */
  const groups = new Map();
  for (const tx of unknownTxs) {
    const cleanLib = Categorizer.extraireMotClePropre(tx.libelle || tx.rawLibelle || '') || String(tx.id);
    const cleanInfo = Categorizer.extraireMotClePropre(tx.info || '');
    const sens = tx.debit > 0 ? 'D' : 'C';
    const groupKey = `${cleanLib}|${cleanInfo}|${sens}`;
    const existingGroup = groups.get(groupKey);
    if (!existingGroup) {
      groups.set(groupKey, { rep: tx, members: [tx] });
    } else {
      existingGroup.members.push(tx);
    }
  }

  const groupEntries = Array.from(groups.values());
  const CHUNK_SIZE = 15;
  const allResults = [];

  for (let i = 0; i < groupEntries.length; i += CHUNK_SIZE) {
    const chunk = groupEntries.slice(i, i + CHUNK_SIZE);
    const payloadTxs = chunk.map(({ rep }) => ({
      id: rep.id,
      libelle: rep.libelle || '',
      info: rep.info || '',
      reference: rep.reference || '',
      montant: rep.debit > 0 ? -Number(rep.debit) : Number(rep.credit || 0),
      sens: rep.debit > 0 ? 'depense' : 'recette',
    }));

    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'batch',
        model,
        planComptable: compactPlan,
        habits,
        examples: examples.slice(0, 15),
        transactions: payloadTxs,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Erreur Tito (${res.status})`);
    }

    if (Array.isArray(data?.results)) {
      const allowedCodes = new Set(compactPlan.map((p) => p.compte));
      const byRepId = new Map(data.results.map((/** @type {any} */ r) => [String(r.id), r]));
      // Propager chaque résultat à toutes les opérations du même groupe + validation plan/signe !
      for (const { rep, members } of chunk) {
        const repRes = byRepId.get(String(rep.id));
        if (!repRes) continue;
        const rawCode = String(repRes.compte || '699').trim();
        const isCredit = !(rep.debit > 0);
        const signInvalid = (isCredit && rawCode.startsWith('6') && rawCode !== '699') || (!isCredit && rawCode.startsWith('7'));
        const validCode = rawCode !== '699' && allowedCodes.has(rawCode) && !signInvalid ? rawCode : '699';
        const safeRes = validCode === rawCode ? repRes : { ...repRes, compte: '699', confidence: 0 };
        for (const m of members) {
          allResults.push({ ...safeRes, id: m.id });
        }
      }
    }
  }

  return allResults;
}

/**
 * Traduit la description libre de l'utilisateur en compte comptable + habitude généralisée
 * @param {any} tx
 * @param {string} userDescription
 * @param {string} model
 * @param {Array<{compte: string, libelle: string}>} planList
 * @param {string} entityId
 */
export async function clarifyTransactionWithAI(tx, userDescription, model, planList, entityId) {
  const habits = getAiHabits(entityId);
  const compactPlan = (planList || []).map((p) => ({
    compte: String(p.compte),
    libelle: String(p.libelle || ''),
  }));

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: 'clarify',
      model,
      planComptable: compactPlan,
      habits,
      transaction: {
        id: tx.id,
        libelle: tx.libelle || '',
        info: tx.info || '',
        reference: tx.reference || '',
        montant: tx.debit > 0 ? -Number(tx.debit) : Number(tx.credit || 0),
        sens: tx.debit > 0 ? 'depense' : 'recette',
      },
      userDescription: userDescription.trim(),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Erreur Tito IA (${res.status})`);
  }
  const allowedCodes = new Set(compactPlan.map((p) => p.compte));
  const rawCode = String(data?.compte || '').trim();
  if (rawCode && rawCode !== '699' && !allowedCodes.has(rawCode)) {
    throw new Error(`Le compte proposé (${rawCode}) n'existe pas dans votre plan comptable.`);
  }
  const isCredit = !(tx.debit > 0);
  const signInvalid = (isCredit && rawCode.startsWith('6') && rawCode !== '699') || (!isCredit && rawCode.startsWith('7'));
  if (rawCode && signInvalid) {
    throw new Error(`Le compte proposé (${rawCode}) est incompatible avec le sens de cette opération.`);
  }

  if (data?.habitRule && rawCode && rawCode !== '699') {
    addAiHabit(entityId, data.habitRule);
  }

  return data;
}

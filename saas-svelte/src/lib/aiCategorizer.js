/**
 * Client service pour le classement IA Tito (via Netlify Function /.netlify/functions/tito-categorize)
 * + mémoire d'habitudes apprises par structure.
 */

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

  const CHUNK_SIZE = 20;
  const allResults = [];

  for (let i = 0; i < unknownTxs.length; i += CHUNK_SIZE) {
    const chunk = unknownTxs.slice(i, i + CHUNK_SIZE);
    const payloadTxs = chunk.map((tx) => ({
      id: tx.id,
      libelle: tx.libelle || '',
      info: tx.info || '',
      reference: tx.reference || '',
      montant: tx.debit > 0 ? -Number(tx.debit) : Number(tx.credit || 0),
      sens: tx.debit > 0 ? 'depense' : 'recette',
    }));

    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'batch',
        model,
        planComptable: compactPlan,
        habits,
        examples: examples.slice(0, 20),
        transactions: payloadTxs,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Erreur Tito IA (${res.status})`);
    }
    if (Array.isArray(data?.results)) {
      allResults.push(...data.results);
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

  if (data?.habitRule) {
    addAiHabit(entityId, data.habitRule);
  }

  return data;
}

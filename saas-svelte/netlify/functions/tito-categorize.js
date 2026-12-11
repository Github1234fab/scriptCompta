/**
 * Netlify Function : /.netlify/functions/tito-categorize
 * Catégorisation comptable intelligente via Gemini Flash.
 * La clé GEMINI_API_KEY reste 100 % côté serveur (variable d'environnement Netlify).
 */

// gemini-3.8-flash est le modèle officiel actif (avec thinking désactivé pour répondre en < 1.5s)
const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];

async function callGeminiJson(apiKey, systemPrompt, userPrompt) {
  let lastErr = '';

  for (const model of GEMINI_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return parseSafeJson(raw);
    }
    const errTxt = await res.text().catch(() => '');
    lastErr = `HTTP ${res.status} (${model}): ${errTxt.slice(0, 200)}`;
  }

  throw new Error(lastErr || 'Impossible de contacter Gemini');
}

function parseSafeJson(raw) {
  const txt = String(raw || '').trim();
  try {
    return JSON.parse(txt);
  } catch {
    const start = txt.indexOf('{');
    const end = txt.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(txt.slice(start, end + 1));
    }
    throw new Error('Réponse IA invalide');
  }
}

export async function handler(event) {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Méthode non autorisée' }),
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'Clé GEMINI_API_KEY non configurée sur Netlify.',
      }),
    };
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const { mode = 'batch', model = 'micro', planComptable = [], habits = [], examples = [] } = body;

    const allowedAccountsText = planComptable
      .map((p) => `${p.compte} : ${p.libelle}`)
      .join('\n');

    const habitsText =
      habits.length > 0
        ? `HABITUDES DÉJÀ APPRISES CHEZ CET UTILISATEUR (À APPLIQUER EN PRIORITÉ) :\n${habits
            .map((h, i) => `${i + 1}. ${h}`)
            .join('\n')}`
        : 'Aucune habitude spécifique apprise pour le moment.';

    const examplesText =
      Array.isArray(examples) && examples.length > 0
        ? `\n\nEXEMPLES DÉJÀ CLASSÉS PAR CET UTILISATEUR (UTILISE-LES POUR RECONNAÎTRE SES FOURNISSEURS ET PATTERNS DÈS LE 1ER PASSAGE) :\n${examples
            .slice(0, 20)
            .map((ex) => `- [${ex.sens}] "${ex.libelle}" -> compte ${ex.compte}`)
            .join('\n')}`
        : '';

    if (mode === 'clarify') {
      const { transaction, userDescription } = body;
      if (!transaction || !userDescription) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Opération ou description manquante.' }),
        };
      }

      const systemPrompt =
        `Tu es Tito, expert en classement comptable français sans jargon.\n` +
        `Structure de l'utilisateur : ${model}.\n` +
        `L'utilisateur vient de décrire simplement l'objet d'une opération bancaire.\n` +
        `Ta mission :\n` +
        `1. Choisir LE compte comptable le plus juste UNIQUEMENT parmi la liste autorisée.\n` +
        `2. Extraire un mot-clé propre (sans chiffres ni IDs uniques) pour reconnaître ce fournisseur/type d'opération.\n` +
        `3. Formuler une "habitRule" courte et généralisable (1 phrase max) si cette réponse permet de comprendre d'autres opérations du même genre (ex: "Virements entrants de particuliers = Cotisations & Adhésions (756)"). Sinon, chaîne vide.\n` +
        `Réponds UNIQUEMENT en JSON valide :\n` +
        `{\n` +
        `  "compte": "code exact du compte (ex: 756 ou 6132)",\n` +
        `  "motClePropre": "ex: WIX COM",\n` +
        `  "habitRule": "règle généralisée courte ou vide",\n` +
        `  "raison": "explication courte (5-8 mots)"\n` +
        `}`;

      const userPrompt =
        `PLAN COMPTABLE AUTORISÉ :\n${allowedAccountsText}\n\n` +
        `${habitsText}\n\n` +
        `OPÉRATION :\n${JSON.stringify(transaction)}\n\n` +
        `DESCRIPTION DE L'UTILISATEUR :\n"${userDescription}"`;

      const result = await callGeminiJson(apiKey, systemPrompt, userPrompt);
      return { statusCode: 200, headers, body: JSON.stringify(result) };
    }

    // Mode 'batch' : analyse d'un lot d'opérations inconnues (699)
    const transactions = Array.isArray(body.transactions) ? body.transactions.slice(0, 30) : [];
    if (transactions.length === 0) {
      return { statusCode: 200, headers, body: JSON.stringify({ results: [] }) };
    }

    const systemPrompt =
      `Tu es Tito, expert en classement comptable français sans jargon.\n` +
      `Structure de l'utilisateur : ${model}.\n` +
      `Analyse chaque opération bancaire en combinant TOUTES ses colonnes (libelle, info, reference, montant, sens).\n` +
      `RÈGLES STRICTES :\n` +
      `- Choisis "compte" UNIQUEMENT parmi le plan comptable autorisé (recette -> compte 7xx/4xx/5xx, dépense -> compte 6xx/4xx/2xx).\n` +
      `- Sois FORCE DE PROPOSITION : même sans historique, déduis le compte le plus probable dès que le libellé ou le type d'opération donne un indice (ex: WIX/OVH/CANVA -> logiciels 6132, EDF/ENGIE -> énergie 606, REMISE EUROPRELEVEMENT / SDD entrant en association -> cotisations 756 ou activités 706, FRAIS -> frais bancaires 627). Donne confidence >= 75 dans ces cas.\n` +
      `- Ne mets confidence < 60 et compte = "699" QUE si c'est vraiment impossible à deviner (ex: un nom de personne isolé sans contexte ni habitude apprise).\n` +
      `- "motClePropre" : nom propre réutilisable SANS chiffres ni identifiants de transaction (ex: "WIX COM", "REMISE EUROPRELEVEMENT").\n` +
      `Réponds UNIQUEMENT en JSON valide :\n` +
      `{\n` +
      `  "results": [\n` +
      `    {\n` +
      `      "id": "id exact de l'opération",\n` +
      `      "compte": "code exact ou 699",\n` +
      `      "confidence": 90,\n` +
      `      "motClePropre": "WIX COM",\n` +
      `      "raison": "courte explication (4-7 mots)"\n` +
      `    }\n` +
      `  ]\n` +
      `}`;

    const userPrompt =
      `PLAN COMPTABLE AUTORISÉ :\n${allowedAccountsText}\n\n` +
      `${habitsText}${examplesText}\n\n` +
      `OPÉRATIONS À CLASSER :\n${JSON.stringify(transactions)}`;

    const result = await callGeminiJson(apiKey, systemPrompt, userPrompt);
    return { statusCode: 200, headers, body: JSON.stringify(result) };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: err?.message || 'Erreur interne Tito IA',
      }),
    };
  }
}

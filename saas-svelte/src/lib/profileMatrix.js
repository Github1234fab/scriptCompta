/**
 * Source unique de vérité Tito : Matrice métier des 6 profils + Détecteur universel de flux bancaires.
 * Utilisé à la fois côté client (Categorize.svelte) et côté Netlify Function (tito-categorize.js).
 */

/**
 * Détecte le moyen de paiement / canal bancaire à partir du libellé brut (toutes banques FR).
 * Ne jamais confondre le canal (Chèque, TPE, En ligne...) avec la nature comptable.
 * @param {string} libelle
 * @param {string} [existingType]
 * @returns {string}
 */
export function detectPaymentChannel(libelle, existingType = '') {
  if (existingType && String(existingType).trim()) return String(existingType).trim();
  const lbl = String(libelle || '').toUpperCase();

  if (/\b(REM\s*CHQ|REMISE\s*CHEQUE|CHQ|CHEQUE|CHÈQUE)\b/.test(lbl)) return 'Chèque';
  if (/\b(REM\s*ESP|REMISE\s*ESP|ESPECE|ESPÈCE|DAB)\b/.test(lbl)) return 'Espèces';
  if (/\b(SUMUP|ZETTLE|SQUARE|YAVIN|SMILE\s*&?\s*PAY|REMISE\s*CB|TPE)\b/.test(lbl)) return 'TPE / CB';
  if (/\b(HELLOASSO|STRIPE|PAYPAL|SHOPIFY|MOLLIE|PAYPLUG|LYDIA|MANGOPAY|LEETCHI)\b/.test(lbl)) return 'En ligne';
  if (/\b(AGIOS|COTIS\s*CARTE|FRAIS\s*TENUE|COMMISSION\s*INTERVENTION)\b/.test(lbl)) return 'Frais bancaires';
  if (/\b(PRLV|PRELEV|PRÉLÈV|SEPA\s*SDD|EUROPRELEVEMENT|EUROPRÉLÈVEMENT|SDD)\b/.test(lbl)) return 'Prélèvement';
  if (/\b(VIR|VIREMENT|INST)\b/.test(lbl)) return 'Virement';
  if (/\b(CB|CARTE|PAIEMENT\s*PSC)\b/.test(lbl)) return 'Carte';
  return 'Opération';
}

/**
 * Détecte si une opération bancaire est un lot / remise groupée susceptible de cumuler plusieurs natures
 * (ex : REM CHQ NB 2, VIR HELLOASSO BATCH, VIR SUMUP PAYOUT LOT, REMISE CB).
 * Ces opérations ne doivent JAMAIS être validées aveuglément en 1 clic dans "Tout valider".
 * @param {string} libelle
 * @returns {boolean}
 */
export function isBatchFlow(libelle) {
  const lbl = String(libelle || '');
  return /\b(REM\s*CHQ|REMISE\s*CB|REMISE\s*CHEQUE|BATCH|PAYOUT|LOT|REMISE|GROUPE|GROUPÉ)\b/i.test(lbl) || /\bNB\s*[2-9]\d*\b/i.test(lbl);
}

/**
 * Matrice métier complète des 6 profils Tito (séparant strictement Entrées + et Sorties -).
 * Les comptes sont des suggestions par défaut toujours vérifiées contre le planComptable de la structure.
 */
export const PROFILE_MATRIX = {
  asso: {
    label: 'Association Loi 1901',
    entrees: [
      'Encaissements TPE / caisse / buvette / boutique / festival (SUMUP, ZETTLE, TPE, BUVETTE, LOT-FEST, BOUTIQUE) -> 707 (Ventes de marchandises), PAS 706',
      'Cours, stages, billetterie, inscriptions événements, prestations -> 706 (Prestations & Activités)',
      'Cotisations, adhésions, licences, remises prélèvements adhérents (HELLOASSO cotisation, EUROPRELEVEMENT) -> 756 (Cotisations & Adhésions)',
      'Dons, mécénat, collectes solidaires -> 754 (Dons & Mécénat)',
      'Subventions mairie / département / région / État -> 74 (Subventions)'
    ],
    sorties: [
      'Achats boissons/alimentaire/produits destinés à la revente -> 607 (Achats de marchandises)',
      'Fournitures, petit matériel (< 500 €), énergie (EDF/ENGIE) -> 606',
      'Logiciels, abonnements SaaS (Wix, Canva, OVH), locations de salle/matériel -> 6132 / 613',
      'Assurances -> 616, Frais bancaires / commissions TPE -> 627'
    ]
  },
  micro: {
    label: 'Micro-entreprise',
    entrees: [
      'Ventes de marchandises / e-commerce / boutique (Shopify, SumUp commerce) -> 707',
      'Prestations de services, conseil, freelance, honoraires (Stripe, virements clients) -> 706'
    ],
    sorties: [
      'Achats pour revente -> 607, Fournitures/équipement -> 606',
      'Cotisations sociales URSSAF -> 645 (ou compte charges sociales du plan)',
      'Logiciels/abonnements -> 6132, Frais bancaires -> 627'
    ]
  },
  tpe: {
    label: 'Société / TPE / PME',
    entrees: [
      'Ventes de marchandises / caisse / TPE -> 707',
      'Prestations de services / factures clients B2B -> 706'
    ],
    sorties: [
      'Achats de marchandises / stock -> 607, Fournitures / énergie -> 606',
      'Salaires -> 641, Charges sociales / URSSAF -> 645, TVA / Impôts -> 445 / 635',
      'Locations / SaaS -> 613 / 6132, Honoraires comptable/avocat -> 622, Frais bancaires -> 627'
    ]
  },
  liberal: {
    label: 'Profession Libérale (BNC)',
    entrees: [
      'Honoraires patients / clients, virements CPAM / mutuelles, remises chèques/CB -> 706'
    ],
    sorties: [
      'Rétrocessions d\'honoraires -> 709 / 622',
      'URSSAF, CARPIMKO, CIPAV, CARMF -> 645',
      'Loyer cabinet -> 613, Assurances RCP -> 616, Frais bancaires -> 627'
    ]
  },
  sci: {
    label: 'SCI Familiale',
    entrees: [
      'Loyers et provisions sur charges encaissés des locataires -> 706 / 708 (selon le plan comptable de la structure)'
    ],
    sorties: [
      'Remboursement emprunt / intérêts bancaires -> 164 / 661',
      'Taxe foncière -> 635, Travaux / entretien -> 615, Assurance PNO -> 616, Frais bancaires -> 627'
    ]
  },
  copro: {
    label: 'Copropriété Bénévole',
    entrees: [
      'Appels de fonds trimestriels / charges copropriétaires -> 701 / 702 (selon le plan comptable)',
      'Cotisations fonds travaux ALUR -> 105 (si présent au plan)'
    ],
    sorties: [
      'Entretien parties communes / ménage / ascenseur -> 615',
      'Eau / électricité parties communes -> 606, Assurance immeuble -> 616, Frais bancaires -> 627'
    ]
  }
};

/**
 * Génère le bloc de règles métier formaté pour le prompt système Gemini à partir de PROFILE_MATRIX.
 * @param {string} model
 * @returns {string}
 */
export function buildProfilePromptRules(model) {
  const key = /** @type {keyof typeof PROFILE_MATRIX} */ (
    Object.prototype.hasOwnProperty.call(PROFILE_MATRIX, model) ? model : 'micro'
  );
  const cfg = PROFILE_MATRIX[key];
  return [
    `PROFIL ACTIF : ${cfg.label} (${key}).`,
    `RÈGLE DE SIGNE OBLIGATOIRE :`,
    `- Si sens = "recette" (+), choisis UNIQUEMENT un compte de produit (7xx) ou créance/apport autorisé.`,
    `- Si sens = "dépense" (-), choisis UNIQUEMENT un compte de charge (6xx), dette/emprunt (164) ou immobilisation (2xx) autorisé.`,
    `- Note : les virements PAYOUT (SumUp, Stripe, HelloAsso) arrivent nets de commissions en banque.`,
    `RÈGLES ENTRÉES (+) POUR CE PROFIL :`,
    ...cfg.entrees.map((r) => `  • ${r}`),
    `RÈGLES SORTIES (-) POUR CE PROFIL :`,
    ...cfg.sorties.map((r) => `  • ${r}`)
  ].join('\n');
}

/**
 * Barème micro-entreprise — SOURCE UNIQUE DE VÉRITÉ.
 *
 * ⚠️ À mettre à jour ici (et seulement ici) lors de chaque revalorisation annuelle :
 * le tableau de bord, « Mes documents » (exports Urssaf) et le Radar d'échéances
 * lisent tous ces valeurs.
 *
 * Dernière vérification : décembre 2026.
 */

/**
 * @typedef {{
 *   key: string,
 *   label: string,
 *   shortLabel: string,
 *   rate: number,
 *   tvaThreshold: number,
 *   tvaTolerance: number,
 *   turnoverCap: number
 * }} MicroActivity
 */

/** @type {Record<string, MicroActivity>} */
export const MICRO_ACTIVITIES = {
  vente_bic: {
    key: 'vente_bic',
    label: 'Vente de marchandises (BIC)',
    shortLabel: 'Vente',
    rate: 0.124,
    tvaThreshold: 85000,
    tvaTolerance: 93500,
    turnoverCap: 203100
  },
  services_bic: {
    key: 'services_bic',
    label: 'Prestations de services (BIC)',
    shortLabel: 'Services BIC',
    rate: 0.214,
    tvaThreshold: 37500,
    tvaTolerance: 41250,
    turnoverCap: 83600
  },
  services_bnc: {
    key: 'services_bnc',
    label: 'Profession libérale (BNC)',
    shortLabel: 'Libéral BNC',
    rate: 0.258,
    tvaThreshold: 37500,
    tvaTolerance: 41250,
    turnoverCap: 83600
  },
  cipav_bnc: {
    key: 'cipav_bnc',
    label: 'Profession libérale BNC (CIPAV)',
    shortLabel: 'Libéral BNC (CIPAV)',
    rate: 0.234,
    tvaThreshold: 37500,
    tvaTolerance: 41250,
    turnoverCap: 83600
  }
};

/** @type {string[]} */
export const MICRO_ACTIVITY_KEYS = Object.keys(MICRO_ACTIVITIES);

/**
 * Activité micro (avec repli sur « services BIC » si la clé est inconnue).
 * @param {string | null | undefined} key
 * @returns {MicroActivity}
 */
export function getMicroActivity(key) {
  return MICRO_ACTIVITIES[String(key || '')] || MICRO_ACTIVITIES.services_bic;
}

/**
 * Taux en pourcentage lisible (« 21,4 »).
 * @param {number} rate
 * @returns {string}
 */
export function formatRatePct(rate) {
  return (rate * 100).toFixed(1).replace('.', ',');
}

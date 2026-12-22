/**
 * Helpers d'export des documents comptables (FEC normalisé, fichiers CSV…).
 * Utilisé par Books.svelte (écran « Mes documents ») et archiveService.js (archive ZIP).
 */

/**
 * Les 18 colonnes obligatoires du Fichier des Écritures Comptables
 * (art. A. 47 A-1 du LPF, BOI-CF-COM-10-10-20).
 * Les colonnes facultatives (CompAux*, EcritureLet, DateLet, ValidDate, Montantdevise, Idevise)
 * doivent être PRÉSENTES même quand elles sont vides.
 */
export const FEC_COLUMNS = [
  'JournalCode',
  'JournalLib',
  'EcritureNum',
  'EcritureDate',
  'CompteNum',
  'CompteLib',
  'CompAuxNum',
  'CompAuxLib',
  'PieceRef',
  'PieceDate',
  'EcritureLib',
  'EcritureLet',
  'DateLet',
  'ValidDate',
  'Montantdevise',
  'Idevise',
  'Debit',
  'Credit'
];

/** Compte d'attente utilisé pour les opérations bancaires non encore classées. */
export const SUSPENSE_ACCOUNT = '471';
export const SUSPENSE_ACCOUNT_LABEL = "Opérations à classer (compte d'attente)";

/**
 * Nettoie une valeur pour le FEC : pas de saut de ligne, pas de « ; » (séparateur de champs).
 * @param {any} value
 * @returns {string}
 */
export function fecField(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/;/g, ',')
    .replace(/\t/g, ' ')
    .trim();
}

/**
 * Échappe une valeur pour un CSV « humain » séparé par « ; » (guillemets doublés).
 * @param {any} value
 * @returns {string}
 */
export function csvField(value) {
  const str = String(value ?? '').replace(/[\r\n]+/g, ' ');
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Construit le contenu du Fichier des Écritures Comptables (18 colonnes, norme DGFiP).
 * Chaque opération bancaire génère une écriture équilibrée (compte de charge/produit ↔ 512 Banque).
 * Les opérations non classées sont reprises en compte d'attente 471.
 *
 * @param {any[]} txList Opérations de la période (déjà filtrées sur la structure).
 * @param {(code: string) => string} labelFor Fonction qui retourne l'intitulé d'un compte.
 * @returns {string}
 */
export function buildFecCsv(txList, labelFor) {
  const lines = [FEC_COLUMNS.join(';')];
  let idx = 1;

  for (const tx of txList || []) {
    const debit = Number(tx.debit) || 0;
    const credit = Number(tx.credit) || 0;
    if (debit <= 0 && credit <= 0) continue;

    const date = String(tx.date || '').replace(/-/g, '');
    const rawCompte = String(tx.compteAttribué || '');
    const compte = rawCompte && rawCompte !== '699' ? rawCompte : SUSPENSE_ACCOUNT;
    const compteLib = labelFor(compte) || `Compte ${compte}`;
    const num = String(idx);
    const piece = `PIECE-${String(idx).padStart(4, '0')}`;
    const libelle = fecField(tx.libelle || '');

    /** @param {string} cpt @param {string} cptLib @param {string} deb @param {string} cre */
    const pushLine = (cpt, cptLib, deb, cre) => {
      lines.push([
        'JNL',            // JournalCode
        'Journal General', // JournalLib
        num,              // EcritureNum
        date,             // EcritureDate (AAAAMMJJ)
        cpt,              // CompteNum
        fecField(cptLib), // CompteLib
        '',               // CompAuxNum
        '',               // CompAuxLib
        piece,            // PieceRef
        date,             // PieceDate
        libelle,          // EcritureLib
        '',               // EcritureLet
        '',               // DateLet
        '',               // ValidDate
        '',               // Montantdevise
        '',               // Idevise
        deb,              // Debit
        cre               // Credit
      ].join(';'));
    };

    if (debit > 0) {
      pushLine(compte, compteLib, debit.toFixed(2), '0.00');
      pushLine('512', 'Banque', '0.00', debit.toFixed(2));
    } else {
      pushLine('512', 'Banque', credit.toFixed(2), '0.00');
      pushLine(compte, compteLib, '0.00', credit.toFixed(2));
    }
    idx++;
  }

  return lines.join('\n') + '\n';
}

/**
 * Déclenche le téléchargement d'un contenu texte (CSV, TXT…).
 * @param {string} filename
 * @param {string} content
 * @param {string} [mime]
 */
export function downloadTextFile(filename, content, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob(['\uFEFF' + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Slug de nom de fichier (sans accents ni espaces).
 * @param {string} value
 * @returns {string}
 */
export function fileSlug(value) {
  return String(value || 'Structure')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Structure';
}

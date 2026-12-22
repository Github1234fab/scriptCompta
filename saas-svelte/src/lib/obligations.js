/**
 * Catalogue des documents légaux par type de structure (« Mes documents »).
 *
 * Chaque document pilote À LA FOIS :
 *  - la carte affichée (icône, titre, badge, description, couleur) ;
 *  - l'onglet de consultation (`view`) ;
 *  - l'export (`exportKey`, ou `external` pour un renvoi vers un site officiel).
 *
 * ⚠️ Les références légales sont indicatives et doivent être validées par un expert-comptable.
 * Voir AUDIT_OBLIGATIONS.md à la racine du dépôt.
 */

/**
 * @typedef {{
 *   id: string,
 *   view: string | null,
 *   title: string,
 *   badge: string,
 *   desc: string,
 *   icon: string,
 *   color: string,
 *   level: 'obligatoire' | 'conditionnel' | 'recommande' | 'option' | 'renvoi',
 *   exportKey: string | null,
 *   external?: { label: string, url: string }
 * }} ObligationDoc
 */

const IMPOTS_PRO = { label: 'Ouvrir impots.gouv.fr', url: 'https://www.impots.gouv.fr/professionnel' };

/** @type {Record<string, ObligationDoc[]>} */
export const DOCS_BY_MODEL = {
  // ------------------------------------------------------------------ MICRO
  micro: [
    {
      id: 'recettes',
      view: 'recettes',
      title: 'Livre chronologique des recettes',
      badge: 'OBLIGATOIRE · À CONSERVER 10 ANS',
      desc: 'Chaque encaissement par ordre de date : origine, montant et mode de règlement.',
      icon: 'fa-book-journal-whills',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'livreRecettes'
    },
    {
      id: 'achats',
      view: 'achats',
      title: 'Registre des achats & dépenses',
      badge: 'OBLIGATOIRE SI VENTE DE MARCHANDISES · À CONSERVER 10 ANS',
      desc: 'Achats de marchandises et dépenses professionnelles. Facultatif pour une activité de services.',
      icon: 'fa-receipt',
      color: '#10b981',
      level: 'conditionnel',
      exportKey: 'registreAchats'
    },
    {
      id: 'recap_ca',
      view: 'recap_ca',
      title: 'Récapitulatif pour ma déclaration Urssaf',
      badge: 'AIDE AU CALCUL · ART. L. 613-7 CSS',
      desc: 'CA encaissé par mois ou trimestre et cotisations estimées. La déclaration se fait sur autoentrepreneur.urssaf.fr.',
      icon: 'fa-chart-pie',
      color: '#f59e0b',
      level: 'recommande',
      exportKey: 'declarationUrssaf'
    }
  ],

  // ------------------------------------------------------------------ BNC
  bnc: [
    {
      id: 'recettes_depenses',
      view: 'recettes_depenses',
      title: 'Livre-journal des recettes et dépenses',
      badge: 'OBLIGATOIRE · ART. 99 CGI',
      desc: 'Recettes et dépenses de l’exercice, ligne par ligne, dans l’ordre chronologique.',
      icon: 'fa-book-journal-whills',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'livreRecettesDepenses'
    },
    {
      id: 'immobilisations',
      view: 'immobilisations',
      title: 'Registre des immobilisations & amortissements',
      badge: 'OBLIGATOIRE · ART. 99 CGI',
      desc: 'Acquisitions immobilisées (comptes 2x) et suivi des amortissements.',
      icon: 'fa-building-columns',
      color: '#38bdf8',
      level: 'obligatoire',
      exportKey: 'immobilisations'
    },
    {
      id: 'declaration_2035',
      view: 'declaration_2035',
      title: 'Synthèse de la déclaration 2035',
      badge: 'À REPORT SUR LA 2035-SD',
      desc: 'Recettes, dépenses par nature et bénéfice à recopier dans votre déclaration 2035.',
      icon: 'fa-file-lines',
      color: '#f59e0b',
      level: 'recommande',
      exportKey: 'declaration2035'
    },
    {
      id: 'fec',
      view: 'journal',
      title: 'Fichier des écritures comptables (FEC)',
      badge: 'NORME DGFIP · ART. L. 47 A-1 LPF',
      desc: 'Requis si votre comptabilité est tenue sur un logiciel, en cas de contrôle.',
      icon: 'fa-file-shield',
      color: '#3b82f6',
      level: 'option',
      exportKey: 'fec'
    }
  ],

  // ------------------------------------------------------------------ TPE / SOCIÉTÉ
  tpe: [
    {
      id: 'fec',
      view: 'journal',
      title: 'Fichier des écritures comptables (FEC)',
      badge: 'NORME DGFIP · ART. L. 47 A-1 LPF',
      desc: 'Fichier informatique normé exigé par la DGFiP en cas de contrôle ou pour votre expert-comptable.',
      icon: 'fa-file-shield',
      color: '#3b82f6',
      level: 'obligatoire',
      exportKey: 'fec'
    },
    {
      id: 'journal',
      view: 'journal',
      title: 'Livre-Journal général',
      badge: 'CODE DE COMMERCE · ART. L. 123-12',
      desc: 'Enregistrement chronologique de toutes les opérations, débits et crédits équilibrés.',
      icon: 'fa-book',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'journal'
    },
    {
      id: 'grandlivre',
      view: 'grandlivre',
      title: 'Grand-Livre général des comptes',
      badge: 'CODE DE COMMERCE · ART. R. 123-176',
      desc: 'Toutes les écritures regroupées compte par compte, avec solde progressif.',
      icon: 'fa-layer-group',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'grandLivre'
    },
    {
      id: 'balance',
      view: 'balance',
      title: 'Balance générale des comptes',
      badge: 'CODE DE COMMERCE · ART. L. 123-12',
      desc: 'Totaux débits, crédits et soldes de chaque compte à la clôture.',
      icon: 'fa-scale-balanced',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'balance'
    },
    {
      id: 'bilan',
      view: 'bilan',
      title: 'Bilan & Compte de résultat',
      badge: 'CODE DE COMMERCE · ART. L. 123-12',
      desc: 'Actif, passif et résultat de l’exercice : la base des comptes annuels.',
      icon: 'fa-chart-pie',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'bilan'
    },
    {
      id: 'compte_resultat',
      view: 'compte_resultat',
      title: 'Compte de résultat détaillé',
      badge: 'CODE DE COMMERCE · ART. L. 123-12',
      desc: 'Produits et charges détaillés par compte, avec le résultat de l’exercice.',
      icon: 'fa-file-invoice-dollar',
      color: '#10b981',
      level: 'obligatoire',
      exportKey: 'compteResultat'
    },
    {
      id: 'annexe',
      view: 'annexe',
      title: 'Annexe des comptes annuels',
      badge: 'CODE DE COMMERCE · ART. L. 123-12',
      desc: 'Faits caractéristiques, méthodes comptables et engagements à compléter.',
      icon: 'fa-paperclip',
      color: '#64748b',
      level: 'obligatoire',
      exportKey: 'annexe'
    },
    {
      id: 'liasse',
      view: null,
      title: 'Liasse fiscale (Cerfa 2065 · 2033-A à G)',
      badge: 'À DÉPOSER SUR IMPOTS.GOUV.FR',
      desc: 'Tito ne génère pas la liasse : elle se remplit dans votre espace professionnel à partir du bilan et du compte de résultat.',
      icon: 'fa-landmark',
      color: '#f59e0b',
      level: 'renvoi',
      exportKey: null,
      external: IMPOTS_PRO
    },
    {
      id: 'tva',
      view: null,
      title: 'Déclarations de TVA (CA3 · CA12)',
      badge: 'À DÉPOSER SUR IMPOTS.GOUV.FR',
      desc: 'Le CA3 (régime normal) ou le CA12 (régime simplifié) se déclare en ligne. Tito estime la TVA nette dans le Radar d’échéances.',
      icon: 'fa-percent',
      color: '#38bdf8',
      level: 'renvoi',
      exportKey: null,
      external: IMPOTS_PRO
    }
  ],

  // ------------------------------------------------------------------ SCI
  sci: [
    {
      id: 'recettes_depenses',
      view: 'recettes_depenses',
      title: 'Loyers & dépenses locatives',
      badge: 'À CONSERVER 10 ANS · ART. L. 102 B LPF',
      desc: 'Loyers encaissés et charges de l’immeuble : la base du résultat foncier de la SCI.',
      icon: 'fa-building',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'livreRecettesDepenses'
    },
    {
      id: 'declaration_2072',
      view: 'declaration_2072',
      title: 'Synthèse de la déclaration 2072',
      badge: 'À TÉLÉDÉCLARER · 2072-S',
      desc: 'Loyers, charges par nature et résultat foncier à recopier dans la 2072-S (dépôt avant le 2ᵉ jour ouvré suivant le 1ᵉʳ mai).',
      icon: 'fa-file-lines',
      color: '#f59e0b',
      level: 'obligatoire',
      exportKey: 'declaration2072'
    },
    {
      id: 'annexe',
      view: 'annexe',
      title: 'Approbation des comptes en AG',
      badge: 'STATUTS · AG ANNUELLE',
      desc: 'Note d’approbation des comptes de l’exercice par l’assemblée générale des associés.',
      icon: 'fa-paperclip',
      color: '#64748b',
      level: 'recommande',
      exportKey: 'annexe'
    }
  ],

  // ------------------------------------------------------------------ COPROPRIÉTÉ
  copro: [
    {
      id: 'journal',
      view: 'journal',
      title: 'Livre-journal du syndicat',
      badge: 'LOI 1965 · ART. 14-1',
      desc: 'Enregistrement chronologique des recettes et dépenses du syndicat.',
      icon: 'fa-table-list',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'journal'
    },
    {
      id: 'grandlivre',
      view: 'grandlivre',
      title: 'Grand-Livre du syndicat',
      badge: 'LOI 1965 · ART. 14-1',
      desc: 'Écritures regroupées compte par compte (copropriétaires, charges, travaux).',
      icon: 'fa-book-bookmark',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'grandLivre'
    },
    {
      id: 'balance',
      view: 'balance',
      title: 'Balance générale',
      badge: 'LOI 1965 · ART. 14-1',
      desc: 'Totaux et soldes de chaque compte du syndicat.',
      icon: 'fa-scale-balanced',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'balance'
    },
    {
      id: 'bilan',
      view: 'bilan',
      title: 'Arrêté des comptes (bilan)',
      badge: 'DÉCRET 67-223 · ART. 11',
      desc: 'Actif (trésorerie, créances) et passif (avances, provisions ALUR, dettes) à approuver en AG.',
      icon: 'fa-landmark',
      color: '#6366f1',
      level: 'obligatoire',
      exportKey: 'bilan'
    },
    {
      id: 'annexe',
      view: 'annexe',
      title: 'Annexes de l’arrêté des comptes',
      badge: 'DÉCRET 67-223 · ART. 11',
      desc: 'Faits caractéristiques, méthodes comptables et engagements à joindre à l’arrêté.',
      icon: 'fa-paperclip',
      color: '#64748b',
      level: 'obligatoire',
      exportKey: 'annexe'
    },
    {
      id: 'budget',
      view: 'budget',
      title: 'Budget prévisionnel',
      badge: 'LOI 1965 · VOTÉ EN AG',
      desc: 'Proposition par reconduction des charges de l’exercice, à ajuster et voter en assemblée générale.',
      icon: 'fa-calendar-check',
      color: '#f59e0b',
      level: 'obligatoire',
      exportKey: 'budget'
    }
  ],

  // ------------------------------------------------------------------ ASSOCIATION
  asso: [
    {
      id: 'journal',
      view: 'journal',
      title: 'Livre-journal associatif',
      badge: 'RÈGLEMENT ANC 2018-06',
      desc: 'Enregistrement chronologique des ressources et des charges de l’association.',
      icon: 'fa-table-list',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'journal'
    },
    {
      id: 'grandlivre',
      view: 'grandlivre',
      title: 'Grand-Livre associatif',
      badge: 'RÈGLEMENT ANC 2018-06',
      desc: 'Écritures regroupées compte par compte (adhésions, dons, subventions, charges).',
      icon: 'fa-book-bookmark',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'grandLivre'
    },
    {
      id: 'balance',
      view: 'balance',
      title: 'Balance générale',
      badge: 'RÈGLEMENT ANC 2018-06',
      desc: 'Totaux et soldes de chaque compte à la clôture.',
      icon: 'fa-scale-balanced',
      color: '#818cf8',
      level: 'obligatoire',
      exportKey: 'balance'
    },
    {
      id: 'bilan',
      view: 'bilan',
      title: 'Bilan associatif',
      badge: 'RÈGLEMENT ANC 2018-06',
      desc: 'Actif, passif et excédent (ou déficit) de l’exercice.',
      icon: 'fa-chart-pie',
      color: '#c084fc',
      level: 'obligatoire',
      exportKey: 'bilan'
    },
    {
      id: 'compte_resultat',
      view: 'compte_resultat',
      title: 'Compte de résultat',
      badge: 'RÈGLEMENT ANC 2018-06',
      desc: 'Produits et charges détaillés par compte, avec l’excédent ou le déficit.',
      icon: 'fa-file-invoice-dollar',
      color: '#10b981',
      level: 'obligatoire',
      exportKey: 'compteResultat'
    },
    {
      id: 'annexe',
      view: 'annexe',
      title: 'Annexe des comptes annuels',
      badge: 'RÈGLEMENT ANC 2018-06',
      desc: 'Faits caractéristiques, méthodes comptables et engagements à compléter.',
      icon: 'fa-paperclip',
      color: '#64748b',
      level: 'obligatoire',
      exportKey: 'annexe'
    },
    {
      id: 'pv_ag',
      view: 'pv_ag',
      title: 'PV d’assemblée générale',
      badge: 'LOI 1901 · À CONSERVER 10 ANS',
      desc: 'Résolutions types d’approbation des comptes, à compléter avec la date et les présents.',
      icon: 'fa-users-gear',
      color: '#38bdf8',
      level: 'obligatoire',
      exportKey: 'pvAg'
    },
    {
      id: 'fec',
      view: 'journal',
      title: 'Fichier des écritures comptables (FEC)',
      badge: 'OPTION · EN CAS DE CONTRÔLE',
      desc: 'Utile si l’association tient une comptabilité informatisée et en cas de contrôle fiscal.',
      icon: 'fa-file-shield',
      color: '#3b82f6',
      level: 'option',
      exportKey: 'fec'
    }
  ]
};

/**
 * Liste des documents d'un modèle (repli sur « tpe » si modèle inconnu).
 * @param {string | null | undefined} model
 * @returns {ObligationDoc[]}
 */
export function getObligationDocs(model) {
  return DOCS_BY_MODEL[String(model || '')] || DOCS_BY_MODEL.tpe;
}


import { writable, get, derived } from 'svelte/store';
import { auth } from './firebase.js';
import { 
  saveTransactions, 
  saveStructureKey, 
  saveEntityData,
  listenStructureData,
  deleteStructureData,
  ADMIN_EMAILS,
  isUserAdmin
} from './firestoreService.js';
import { 
  INITIAL_PLAN_COMPTABLE,
  INITIAL_RULES_LYON,
  INITIAL_MEMBERS_LYON,
  INITIAL_PRODUCTS_LYON,
  INITIAL_DONORS_LYON,
  INITIAL_BILLS_LYON
} from './data-sample.js';

// Quota Freemium
export const FREE_TIER_MAX_TRANSACTIONS = 60;

// User Profile (Plan, Subscription, Role, etc.)
export const userProfile = writable({
  plan: 'free', // 'free' | 'premium'
  role: 'user', // 'user' | 'admin'
  email: '',
  isPaid: false,
  subscriptionStatus: 'inactive',
  structuresCount: 0
});

export const isAdmin = derived(userProfile, ($p) => {
  if ($p?.role === 'admin') return true;
  if ($p?.email && isUserAdmin($p.email)) return true;
  return false;
});

export const isPremium = derived([userProfile, isAdmin], ([$p, $admin]) => {
  if ($admin) return true;
  return $p?.plan === 'premium' || $p?.isPaid === true || $p?.subscriptionStatus === 'active';
});

/**
 * Vérifie si l'utilisateur bénéficie de l'accès Premium/Illimité.
 * Si non, affiche un toast explicatif et ouvre automatiquement la modale d'abonnement.
 * @param {string} [featureName]
 * @returns {boolean}
 */
export function requirePremium(featureName = "L'export des données") {
  if (get(isPremium)) return true;
  showToast(`${featureName} est réservé aux membres de la formule Illimitée.`);
  showUpgradeModal.set(true);
  return false;
}

export const showUpgradeModal = writable(false);
export const showCancelModal = writable(false);
export const showHelpGuideModal = writable(false);
export const helpGuideSection = writable('intro'); // 'intro' | 'accueil' | 'attribution' | 'recettes' | 'obligations'
export const showCguModal = writable(false);
export const showDeleteStructureModal = writable(false);
export const structureToDelete = writable(null); // { id: string, name: string, model: string }

/** @param {any} structure */
export function openDeleteStructureModal(structure) {
  structureToDelete.set(structure);
  showDeleteStructureModal.set(true);
}

export function closeDeleteStructureModal() {
  structureToDelete.set(null);
  showDeleteStructureModal.set(false);
}

export function openCguModal() {
  showCguModal.set(true);
}

export function closeCguModal() {
  showCguModal.set(false);
}

/** @param {'intro' | 'accueil' | 'attribution' | 'recettes' | 'obligations'} [section] */
export function openHelpGuide(section = 'intro') {
  helpGuideSection.set(section);
  showHelpGuideModal.set(true);
}

export function closeHelpGuide() {
  showHelpGuideModal.set(false);
}

// Thème Global de l'application ('light' par défaut, nouvelle clé v2 pour réinitialiser l'ancien défaut sombre)
const initialTheme = (typeof window !== 'undefined' && localStorage.getItem('tito_theme_v2')) || 'light';
if (typeof document !== 'undefined') {
  document.documentElement.setAttribute('data-theme', initialTheme);
}
export const appTheme = writable(initialTheme);

// Guide compagnon Tito (activé par défaut, désactivable en 1 clic dans le header)
const initialTitoGuide = (typeof window !== 'undefined' && localStorage.getItem('tito_guide_enabled') !== 'false');
export const titoGuideEnabled = writable(initialTitoGuide);
export const activeGestionSubTab = writable('members');
export const categorizeSearchJump = writable('');
/** @type {import('svelte/store').Writable<{ title: string, text: string, busy?: boolean } | null>} */
export const titoLiveStatus = writable(null);

export function toggleTitoGuide() {
  titoGuideEnabled.update((val) => {
    const next = !val;
    if (typeof window !== 'undefined') {
      localStorage.setItem('tito_guide_enabled', String(next));
    }
    return next;
  });
}

/** @param {'dark' | 'light'} t */
export function setAppTheme(t) {
  appTheme.set(t);
  if (typeof window !== 'undefined') {
    localStorage.setItem('tito_theme_v2', t);
    document.documentElement.setAttribute('data-theme', t);
  }
}

// État global du copilote pédagogique "Demander à Tito" (accessible sur tous les écrans)
export const showTitoChatDrawer = writable(false);
/** @type {import('svelte/store').Writable<any>} */
export const focusedChatTx = writable(null);
export const titoChatMessages = writable([
  {
    sender: 'tito',
    text: "Bonjour ! Je suis Tito, votre copilote comptable. Posez-moi une question sur vos chiffres, vos frais, vos seuils ou vos obligations."
  }
]);

/**
 * Ouvre le tiroir "Demander à Tito" depuis n'importe quel écran (avec ou sans ligne bancaire ciblée)
 * @param {any} [tx]
 * @param {string} [customExplanationMessage]
 */
export function openTitoChat(tx = null, customExplanationMessage = '') {
  focusedChatTx.set(tx);
  showTitoChatDrawer.set(true);
  if (customExplanationMessage) {
    titoChatMessages.update((msgs) => [
      ...msgs,
      { sender: 'tito', text: customExplanationMessage }
    ]);
  }
}

export function closeTitoChat() {
  showTitoChatDrawer.set(false);
  focusedChatTx.set(null);
}

// État global du tiroir "Tutoriels vidéo express"
export const showVideoDrawer = writable(false);
export const activeVideoTutorialId = writable('dashboard');

/** @param {string} [tutorialId] */
export function openVideoDrawer(tutorialId = '') {
  if (tutorialId) {
    activeVideoTutorialId.set(tutorialId);
  }
  showVideoDrawer.set(true);
}

export function closeVideoDrawer() {
  showVideoDrawer.set(false);
}

// État de la barre latérale sur mobile / tablette
export const isMobileSidebarOpen = writable(false);
export function toggleMobileSidebar() {
  isMobileSidebarOpen.update(v => !v);
}
export function closeMobileSidebar() {
  isMobileSidebarOpen.set(false);
}

// Visual states
export const activeView = writable('home');
export const activeTxId = writable(null); // Active transaction in categorization panel

// Notifications Tito : remplacent l'ancien toast flottant (tout s'affiche dans le panneau Tito).
/**
 * @typedef {{ id: string, text: string, type: 'success' | 'error' | 'warning' | 'info', ts: number, read: boolean }} TitoNotification
 */
/** @type {import('svelte/store').Writable<TitoNotification[]>} */
export const titoNotifications = writable([]);

// Helper sécurisé pour la lecture LocalStorage
/**
 * @param {string} key
 * @param {any} [fallback]
 * @returns {any}
 */
export function safeGetJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw === 'undefined' || raw === 'null') return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (err) {
    console.warn(`Erreur lecture LocalStorage pour "${key}":`, err);
    return fallback;
  }
}

// Helper pour formater une date au format français JJ/MM/AAAA
/** @param {any} dateVal
 * @returns {string} */
export function formatDateFr(dateVal) {
  if (!dateVal) return '';
  const str = String(dateVal).trim();
  if (str.includes('/')) return str; // déjà JJ/MM/AAAA
  const cleanIso = str.split('T')[0];
  const parts = cleanIso.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  try {
    const dt = new Date(dateVal);
    if (!isNaN(dt.getTime())) {
      return dt.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    }
  } catch (e) {}
  return str;
}

/**
 * Nettoie et sécurise les transactions pour éliminer toute corruption d'importation
 * (ex: date de carte bancaire '040926' ou '110926' parsée en crédit, ou débits/crédits simultanés).
 * @param {any} txList
 * @returns {any[]}
 */
export function sanitizeTransactions(txList) {
  if (!Array.isArray(txList)) return [];
  return txList.map(t => {
    let debit = typeof t.debit === 'number' ? t.debit : (parseFloat(t.debit) || 0);
    let credit = typeof t.credit === 'number' ? t.credit : (parseFloat(t.credit) || 0);

    // Règle 1 : En comptabilité bancaire, une ligne est soit un débit soit un crédit, JAMAIS les deux.
    if (debit > 0 && credit > 0) {
      // Si le crédit correspond à une date de carte (ex: 40926, 90926, 110926), l'annuler
      if (credit >= 10000) {
        credit = 0;
      } else {
        // En cas de conflit, annuler le crédit pour préserver le débit réel du paiement
        credit = 0;
      }
    }

    // Règle 2 : Détection des fausses recettes astronomiques provenant d'informations complémentaires CB (ex: Spotify, Amazon, Thomann, Super U...)
    if (credit >= 10000) {
      const fullTxt = `${t.libelle || ''} ${t.rawLibelle || ''} ${t.info || ''} ${t.reference || ''}`.toUpperCase();
      const isCardOrExpense = fullTxt.includes('CB') || fullTxt.includes('SPOTIFY') || fullTxt.includes('AMAZON') ||
                              fullTxt.includes('THOMANN') || fullTxt.includes('SUPER U') || fullTxt.includes('PRLV') ||
                              fullTxt.includes('FRAIS') || fullTxt.includes('ORANGE') || fullTxt.includes('RETRAIT');
      if (isCardOrExpense) {
        // Si aucun débit n'était renseigné, tenter de récupérer le montant depuis l'info "9049-98,00EUR"
        if (debit === 0) {
          const matchAmount = fullTxt.match(/[-](\d+[,\.]\d{2})EUR/);
          if (matchAmount) {
            debit = parseFloat(matchAmount[1].replace(',', '.'));
          }
        }
        credit = 0;
      }
    }

    if (debit !== t.debit || credit !== t.credit) {
      return { ...t, debit, credit };
    }
    return t;
  });
}

// Entities (Multi-structure)
/** @type {any[]} */
const DEFAULT_ENTITIES = [];

const savedEntities = safeGetJson('saas_compta_entities', null);
export const showCreateEntityModal = writable(false);
const parsedEntities = (Array.isArray(savedEntities) && savedEntities.length > 0) 
  ? savedEntities 
  : DEFAULT_ENTITIES;
export const entities = writable(parsedEntities);

const savedActiveEntityId = localStorage.getItem('saas_compta_active_entity_id');
export const activeEntityId = writable((savedActiveEntityId && savedActiveEntityId !== 'undefined') ? savedActiveEntityId : (parsedEntities[0]?.id || ''));

/** @type {Record<string, any>} */
export const MANAGEMENT_MODELS = {
  micro: {
    id: 'micro',
    title: 'Micro-entreprise',
    badge: 'Auto-entrepreneur',
    icon: 'fa-user-tie',
    accentColor: '#10b981',
    accentBg: 'rgba(16, 185, 129, 0.12)',
    desc: 'Livre des recettes, registre des achats, jauge franchise TVA (293B) & Urssaf.',
    activityMenu: { label: 'Facturation & Recettes', icon: 'fa-file-invoice-dollar' },
    booksMenu: { label: 'Documents', icon: 'fa-file-lines' },
    dashboardTitle: 'Accueil · Micro-entreprise',
    legalBadge: 'Régime Micro-fiscal (Comptabilité allégée)',
    onboardingTitle: "Nom de l'exploitant / Nom commercial",
    onboardingSubtitle: "En auto-entreprise, les factures portent votre Nom Prénom. Vous pouvez aussi préciser votre nom commercial.",
    onboardingLabel: "Nom et prénom (nom commercial optionnel)",
    onboardingPlaceholder: "ex: Thomas Martin (TM Digital Services)"
  },
  tpe: {
    id: 'tpe',
    title: 'Société / TPE',
    badge: 'SASU, EURL, SARL, SAS',
    icon: 'fa-building',
    accentColor: '#38bdf8',
    accentBg: 'rgba(56, 189, 248, 0.12)',
    desc: 'Comptabilité d’engagement, Livre-journal, Grand-livre, TVA CA3/CA12 & export FEC.',
    activityMenu: { label: 'Facturation & Pilotage', icon: 'fa-briefcase' },
    booksMenu: { label: 'Documents', icon: 'fa-file-lines' },
    dashboardTitle: 'Accueil · Société / TPE',
    legalBadge: "Comptabilité d'engagement",
    onboardingTitle: "Raison sociale de la société",
    onboardingSubtitle: "Dénomination officielle figurant sur votre extrait Kbis et vos statuts.",
    onboardingLabel: "Raison sociale (Nom officiel de la société)",
    onboardingPlaceholder: "ex: Horizon Conseil SASU, Atelier Design EURL..."
  },
  asso: {
    id: 'asso',
    title: 'Association Loi 1901',
    badge: 'Club / Assos',
    icon: 'fa-users',
    accentColor: '#c084fc',
    accentBg: 'rgba(192, 132, 252, 0.12)',
    desc: 'Cotisations adhérents, subventions CERFA 15059, reçus fiscaux dons CERFA 11580.',
    activityMenu: { label: 'Gestion', icon: 'fa-piggy-bank' },
    booksMenu: { label: 'Documents', icon: 'fa-file-lines' },
    dashboardTitle: 'Accueil · Association',
    legalBadge: 'Association Loi 1901',
    onboardingTitle: "Nom de l'association",
    onboardingSubtitle: "Nom officiel figurant sur le journal officiel (JOAFE) et les statuts déposés en préfecture.",
    onboardingLabel: "Nom complet de l'association",
    onboardingPlaceholder: "ex: Club Sportif & Culturel Lyon Sud, Les Amis du Patrimoine..."
  },
  bnc: {
    id: 'bnc',
    title: 'Profession Libérale',
    badge: 'Déclaration 2035 BNC',
    icon: 'fa-scale-balanced',
    accentColor: '#f59e0b',
    accentBg: 'rgba(245, 158, 11, 0.12)',
    desc: 'Livre-journal BNC, barème kilométrique, amortissements & préparation liasse 2035.',
    activityMenu: { label: 'Activité BNC & Frais', icon: 'fa-scale-balanced' },
    booksMenu: { label: 'Documents', icon: 'fa-file-lines' },
    dashboardTitle: 'Accueil · Profession Libérale',
    legalBadge: 'Régime BNC (Déclaration 2035)',
    onboardingTitle: "Nom du cabinet et du praticien",
    onboardingSubtitle: "Réglementation BNC (avocats, médecins, consultants, architectes).",
    onboardingLabel: "Nom du cabinet et de la profession exercée",
    onboardingPlaceholder: "ex: Cabinet Dr Martin, Maître Dubois Avocat, Julie Renard Kiné..."
  },
  sci: {
    id: 'sci',
    title: 'SCI Familiale',
    badge: 'Impôt sur le Revenu (IR)',
    icon: 'fa-house-chimney',
    accentColor: '#ec4899',
    accentBg: 'rgba(236, 72, 153, 0.12)',
    desc: 'Gestion des loyers, quittances 1-clic, apports CCA & préparation déclaration 2072.',
    activityMenu: { label: 'Gestion Locative SCI', icon: 'fa-house' },
    booksMenu: { label: 'Documents', icon: 'fa-file-lines' },
    dashboardTitle: 'Accueil · SCI Familiale',
    legalBadge: 'Régime des Sociétés de Personnes (2072)',
    onboardingTitle: "Dénomination de la SCI",
    onboardingSubtitle: "Nom figurant sur le Kbis de la Société Civile Immobilière et le bail locatif.",
    onboardingLabel: "Nom de la SCI",
    onboardingPlaceholder: "ex: SCI Les Marronniers, SCI Horizon Immobilier..."
  },
  copro: {
    id: 'copro',
    title: 'Copropriété Bénévole',
    badge: 'Syndic Coopératif',
    icon: 'fa-landmark',
    accentColor: '#6366f1',
    accentBg: 'rgba(99, 102, 241, 0.12)',
    desc: 'Lots & tantièmes, appels de fonds trimestriels, fonds travaux ALUR & régul annuelle.',
    activityMenu: { label: 'Lots & Copropriétaires', icon: 'fa-building-user' },
    booksMenu: { label: 'Documents', icon: 'fa-file-lines' },
    dashboardTitle: 'Accueil · Copropriété',
    legalBadge: 'Syndic Bénévole / Coopératif',
    onboardingTitle: "Nom de la Copropriété / Immeuble",
    onboardingSubtitle: "Nom de la résidence ou adresse de l'immeuble géré en syndic bénévole / coopératif.",
    onboardingLabel: "Désignation de la résidence ou copropriété",
    onboardingPlaceholder: "ex: Résidence Le Victor Hugo, Copropriété 12 rue de la Paix..."
  }
};

// Entity-specific states
/** @type {import('svelte/store').Writable<any[]>} */
export const transactions = writable([]);
export const initialBankBalance = writable(0);
export const closingMonth = writable(12);
export const fiscalStartDate = writable('');
export const fiscalEndDate = writable('');
/** @type {import('svelte/store').Writable<any[]>} */
export const planComptable = writable([]);
/** @type {import('svelte/store').Writable<any[]>} */
export const rules = writable([]);
/** @type {import('svelte/store').Writable<any[]>} */
export const members = writable([]);
/** @type {import('svelte/store').Writable<any[]>} */
export const products = writable([]);
/** @type {import('svelte/store').Writable<any[]>} */
export const donors = writable([]);
/** @type {import('svelte/store').Writable<any[]>} */
export const bills = writable([]);

// Variable globale pour gérer l'abonnement Firestore unique de la structure active
/** @type {null | (() => void)} */
let currentStructureUnsub = null;

// Explicit load function
/** @param {string} entityId */
export function loadEntityData(entityId) {
  if (!entityId || entityId === 'undefined') return;

  // 0. Désabonner immédiatement l'écoute de l'ancienne structure pour éviter toute fuite ou écrasement croisé
  if (currentStructureUnsub) {
    try {
      currentStructureUnsub();
    } catch (e) {
      console.warn("Erreur désabonnement structure précédente:", e);
    }
    currentStructureUnsub = null;
  }

  // 1. Chargement instantané depuis LocalStorage (cache local strictement cloisonné par entityId)
  const m = localStorage.getItem(`saas_compta_closing_month_${entityId}`);
  closingMonth.set(m && !isNaN(parseInt(m)) ? parseInt(m) : 12);

  const savedInitBalance = localStorage.getItem(`saas_compta_initial_balance_${entityId}`);
  initialBankBalance.set(savedInitBalance !== null && !isNaN(parseFloat(savedInitBalance)) ? parseFloat(savedInitBalance) : 0);

  const fStart = localStorage.getItem(`saas_compta_fiscal_start_${entityId}`);
  const fEnd = localStorage.getItem(`saas_compta_fiscal_end_${entityId}`);
  fiscalStartDate.set(fStart || '');
  fiscalEndDate.set(fEnd || '');

  const savedPlan = safeGetJson(`saas_compta_plan_${entityId}`, null);
  const resolvedPlan = savedPlan ? [...savedPlan] : [...INITIAL_PLAN_COMPTABLE];
  // Fusionner automatiquement les nouveaux comptes officiels et enrichir les descriptions standards
  // sans jamais écraser les sous-comptes personnalisés (isCustom: true) de l'utilisateur
  INITIAL_PLAN_COMPTABLE.forEach(std => {
    const existingIdx = resolvedPlan.findIndex(p => p.compte === std.compte);
    if (existingIdx === -1) {
      resolvedPlan.push({ ...std });
    } else if (!resolvedPlan[existingIdx].isCustom) {
      resolvedPlan[existingIdx] = {
        ...resolvedPlan[existingIdx],
        libelle: std.libelle,
        type: std.type,
        group: std.group,
        desc: std.desc
      };
    }
  });
  planComptable.set(resolvedPlan);
  localStorage.setItem(`saas_compta_plan_${entityId}`, JSON.stringify(resolvedPlan));

  const r = safeGetJson(`saas_compta_rules_${entityId}`, null);
  rules.set(r !== null ? r : (entityId === 'entity-lyon' ? [...INITIAL_RULES_LYON] : []));

  const mem = safeGetJson(`saas_compta_members_${entityId}`, null);
  members.set(mem !== null ? mem : (entityId === 'entity-lyon' ? [...INITIAL_MEMBERS_LYON] : []));

  const prod = safeGetJson(`saas_compta_products_${entityId}`, null);
  products.set(prod !== null ? prod : (entityId === 'entity-lyon' ? [...INITIAL_PRODUCTS_LYON] : []));

  const don = safeGetJson(`saas_compta_donors_${entityId}`, null);
  donors.set(don !== null ? don : (entityId === 'entity-lyon' ? [...INITIAL_DONORS_LYON] : []));

  const b = safeGetJson(`saas_compta_bills_${entityId}`, null);
  bills.set(b !== null ? b : (entityId === 'entity-lyon' ? [...INITIAL_BILLS_LYON] : []));

  const rawTx = safeGetJson(`saas_compta_transactions_${entityId}`, []);
  // Assainir immédiatement les écritures locales pour éliminer toute anomalie
  const sanitizedLocalTx = sanitizeTransactions(Array.isArray(rawTx) ? rawTx : []);
  const cleanTx = sanitizedLocalTx.map(t => ({ ...t, entityId }));
  transactions.set(cleanTx);

  // Si le nettoyage a corrigé des anomalies, réécrire immédiatement le cache local et Firestore
  if (JSON.stringify(cleanTx) !== JSON.stringify(rawTx)) {
    localStorage.setItem(`saas_compta_transactions_${entityId}`, JSON.stringify(cleanTx));
    const currentUid = auth.currentUser?.uid;
    if (currentUid) {
      saveTransactions(currentUid, entityId, cleanTx);
    }
  }

  // 2. Hydratation Firestore si connecté
  const uid = auth.currentUser?.uid;
  if (uid) {
    // Vérifier à nouveau qu'on n'a pas basculé sur une autre entité entre-temps
    if (get(activeEntityId) !== entityId) return;

    currentStructureUnsub = listenStructureData(uid, entityId, (remoteData) => {
      if (!remoteData) return;
      // VÉRIFICATION DE SÉCURITÉ CRITIQUE : s'assurer que l'entité reçue est bien celle actuellement affichée
      if (get(activeEntityId) !== entityId) {
        console.warn(`[scriptCompta] Snapshot différé ignoré pour l'ancienne structure ${entityId}.`);
        return;
      }

      if (Array.isArray(remoteData.transactions)) {
        const sanitizedRemoteTx = sanitizeTransactions(remoteData.transactions);
        const cleanRemoteTx = sanitizedRemoteTx.map(t => ({ ...t, entityId }));
        transactions.set(cleanRemoteTx);
        localStorage.setItem(`saas_compta_transactions_${entityId}`, JSON.stringify(cleanRemoteTx));
        if (JSON.stringify(sanitizedRemoteTx) !== JSON.stringify(remoteData.transactions)) {
          saveTransactions(uid, entityId, cleanRemoteTx);
        }
      }
      if (Array.isArray(remoteData.rules)) {
        rules.set(remoteData.rules);
        localStorage.setItem(`saas_compta_rules_${entityId}`, JSON.stringify(remoteData.rules));
      }
      if (Array.isArray(remoteData.members)) {
        members.set(remoteData.members);
        localStorage.setItem(`saas_compta_members_${entityId}`, JSON.stringify(remoteData.members));
      }
      if (remoteData.initialBankBalance !== undefined) {
        const num = Number(remoteData.initialBankBalance) || 0;
        initialBankBalance.set(num);
        localStorage.setItem(`saas_compta_initial_balance_${entityId}`, String(num));
      }
      if (remoteData.closingMonth) {
        closingMonth.set(remoteData.closingMonth);
        localStorage.setItem(`saas_compta_closing_month_${entityId}`, String(remoteData.closingMonth));
      }
      if (remoteData.fiscalStartDate !== undefined) {
        fiscalStartDate.set(remoteData.fiscalStartDate || '');
        localStorage.setItem(`saas_compta_fiscal_start_${entityId}`, remoteData.fiscalStartDate || '');
      }
      if (remoteData.fiscalEndDate !== undefined) {
        fiscalEndDate.set(remoteData.fiscalEndDate || '');
        localStorage.setItem(`saas_compta_fiscal_end_${entityId}`, remoteData.fiscalEndDate || '');
      }
      if (Array.isArray(remoteData.csvHeaders) && remoteData.csvHeaders.length > 0) {
        localStorage.setItem(`saas_compta_csv_headers_${entityId}`, JSON.stringify(remoteData.csvHeaders));
      }
      if (remoteData.lastCsvName) {
        localStorage.setItem(`saas_compta_last_csv_name_${entityId}`, remoteData.lastCsvName);
      }
    });
  }
}

// Trigger initial load
loadEntityData(get(activeEntityId));

// Persistance permanente des métadonnées CSV (Local + Firestore)
/**
 * @param {string} entId
 * @param {any} headers
 * @param {string} [fileName]
 * @param {string} [rawText]
 */
export function saveCsvMetadata(entId, headers, fileName = '', rawText = '') {
  if (!entId) return;
  if (Array.isArray(headers) && headers.length > 0) {
    localStorage.setItem(`saas_compta_csv_headers_${entId}`, JSON.stringify(headers));
  }
  if (fileName) {
    localStorage.setItem(`saas_compta_last_csv_name_${entId}`, fileName);
  }
  if (rawText) {
    localStorage.setItem(`saas_compta_last_csv_text_${entId}`, rawText);
  }
  const uid = auth.currentUser?.uid;
  if (uid) {
    if (Array.isArray(headers) && headers.length > 0) {
      saveStructureKey(uid, entId, 'csvHeaders', headers);
    }
    if (fileName) {
      saveStructureKey(uid, entId, 'lastCsvName', fileName);
    }
  }
}

// Nettoyage complet du cache LocalStorage lié à ScriptCompta
export function clearAllLocalComptaData() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('saas_compta_') || key.startsWith('sidebar_width'))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch (e) {
    console.warn("Erreur nettoyage LocalStorage:", e);
  }
}

// Nettoyage ciblé du cache LocalStorage lié à une entité spécifique
/** @param {string} entityId */
export function clearEntityLocalData(entityId) {
  if (!entityId) return;
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.includes(`_${entityId}`)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch (e) {
    console.warn("Erreur nettoyage LocalStorage entité:", e);
  }
}

// Suppression complète d'une entité (Firestore + LocalStorage + Stores)
/** @param {string} entityId */
export async function deleteEntity(entityId) {
  if (!entityId) return false;
  
  const allEnts = get(entities);
  const target = allEnts.find(e => e.id === entityId);
  const targetName = target ? target.name : 'Structure';

  // 1. Supprimer le document dans Firestore
  const uid = auth.currentUser?.uid;
  if (uid) {
    try {
      await deleteStructureData(uid, entityId);
    } catch (err) {
      console.error("Erreur suppression distante de la structure:", err);
    }
  }

  // 2. Nettoyer tout le cache local lié à cette entité
  clearEntityLocalData(entityId);

  // 3. Mettre à jour la liste des entités
  const remaining = allEnts.filter(e => e.id !== entityId);
  updateEntities(remaining);

  // 4. Si c'était la structure active, basculer ou réinitialiser
  if (get(activeEntityId) === entityId) {
    if (remaining.length > 0) {
      updateActiveEntityId(remaining[0].id);
    } else {
      updateActiveEntityId('');
      transactions.set([]);
      rules.set([]);
      members.set([]);
    }
  }

  showToast(`La structure « ${targetName} » a été supprimée.`);
  return true;
}

// Réinitialisation de tous les stores et caches
export function resetAllStores() {
  clearAllLocalComptaData();
  if (currentStructureUnsub) {
    try {
      currentStructureUnsub();
    } catch (e) {}
    currentStructureUnsub = null;
  }
  entities.set([]);
  activeEntityId.set('');
  transactions.set([]);
  rules.set([]);
  members.set([]);
  products.set([]);
  donors.set([]);
  bills.set([]);
  closingMonth.set(9);
  fiscalStartDate.set('');
  fiscalEndDate.set('');
  // Purge des états Tito à la déconnexion (notifications, statut live, recherche)
  titoNotifications.set([]);
  titoLiveStatus.set(null);
  categorizeSearchJump.set('');
  userProfile.set({
    plan: 'free',
    role: 'user',
    email: '',
    isPaid: false,
    subscriptionStatus: 'inactive',
    structuresCount: 0
  });
}

// Explicit update functions that also persist to LocalStorage
/** @param {string} id */
export function updateActiveEntityId(id) {
  if (!id) {
    activeEntityId.set('');
    localStorage.removeItem('saas_compta_active_entity_id');
    return;
  }
  activeEntityId.set(id);
  localStorage.setItem('saas_compta_active_entity_id', id);
  loadEntityData(id);
}

/** @param {any} val */
export function updateEntities(val) {
  entities.set(val);
  localStorage.setItem('saas_compta_entities', JSON.stringify(val));
}

/** @param {any[]} val */
export function updateTransactions(val) {
  const entId = get(activeEntityId);
  if (!entId) return;

  // Assainir les écritures avant persistance pour garantir l'intégrité comptable
  const sanitized = sanitizeTransactions(val);
  const taggedVal = sanitized.map(t => ({
    ...t,
    entityId: entId
  }));

  transactions.set(taggedVal);
  localStorage.setItem(`saas_compta_transactions_${entId}`, JSON.stringify(taggedVal));
  const uid = auth.currentUser?.uid;
  if (uid && entId) {
    saveTransactions(uid, entId, taggedVal);
  }
}

/** @param {any} val */
export function updateInitialBankBalance(val) {
  const num = typeof val === 'number' ? val : (parseFloat(String(val).replace(/\s/g, '').replace(',', '.')) || 0);
  initialBankBalance.set(num);
  const entId = get(activeEntityId);
  if (entId) {
    localStorage.setItem(`saas_compta_initial_balance_${entId}`, String(num));
    const allEnts = get(entities);
    const ent = allEnts.find(e => e.id === entId);
    if (ent) {
      ent.initialBankBalance = num;
      updateEntities([...allEnts]);
    }
    const uid = auth.currentUser?.uid;
    if (uid) {
      saveStructureKey(uid, entId, 'initialBankBalance', num);
    }
  }
}

/** @param {any} val */
export function updateClosingMonth(val) {
  closingMonth.set(val);
  const entId = get(activeEntityId);
  localStorage.setItem(`saas_compta_closing_month_${entId}`, String(val));
  const uid = auth.currentUser?.uid;
  if (uid && entId) {
    saveStructureKey(uid, entId, 'closingMonth', val);
  }
}

/**
 * @param {any} startVal
 * @param {any} endVal
 */
export function updateFiscalPeriod(startVal, endVal) {
  fiscalStartDate.set(startVal || '');
  fiscalEndDate.set(endVal || '');
  const entId = get(activeEntityId);
  if (entId) {
    localStorage.setItem(`saas_compta_fiscal_start_${entId}`, startVal || '');
    localStorage.setItem(`saas_compta_fiscal_end_${entId}`, endVal || '');
    const uid = auth.currentUser?.uid;
    if (uid) {
      saveStructureKey(uid, entId, 'fiscalStartDate', startVal || '');
      saveStructureKey(uid, entId, 'fiscalEndDate', endVal || '');
    }
  }
}

/** @param {any[]} val */
export function updatePlanComptable(val) {
  planComptable.set(val);
  const entId = get(activeEntityId);
  localStorage.setItem(`saas_compta_plan_${entId}`, JSON.stringify(val));
  const uid = auth.currentUser?.uid;
  if (uid && entId) {
    saveStructureKey(uid, entId, 'planComptable', val);
  }
}

/** @param {any[]} val */
export function updateRules(val) {
  rules.set(val);
  const entId = get(activeEntityId);
  localStorage.setItem(`saas_compta_rules_${entId}`, JSON.stringify(val));
  const uid = auth.currentUser?.uid;
  if (uid && entId) {
    saveStructureKey(uid, entId, 'rules', val);
  }
}

/** @param {any[]} val */
export function updateMembers(val) {
  members.set(val);
  const entId = get(activeEntityId);
  localStorage.setItem(`saas_compta_members_${entId}`, JSON.stringify(val));
  const uid = auth.currentUser?.uid;
  if (uid && entId) {
    saveStructureKey(uid, entId, 'members', val);
  }
}

/** @param {any[]} val */
export function updateProducts(val) {
  products.set(val);
  const entId = get(activeEntityId);
  localStorage.setItem(`saas_compta_products_${entId}`, JSON.stringify(val));
  const uid = auth.currentUser?.uid;
  if (uid && entId) {
    saveStructureKey(uid, entId, 'products', val);
  }
}

/** @param {any[]} val */
export function updateDonors(val) {
  donors.set(val);
  const entId = get(activeEntityId);
  localStorage.setItem(`saas_compta_donors_${entId}`, JSON.stringify(val));
  const uid = auth.currentUser?.uid;
  if (uid && entId) {
    saveStructureKey(uid, entId, 'donors', val);
  }
}

/** @param {any[]} val */
export function updateBills(val) {
  bills.set(val);
  const entId = get(activeEntityId);
  localStorage.setItem(`saas_compta_bills_${entId}`, JSON.stringify(val));
  const uid = auth.currentUser?.uid;
  if (uid && entId) {
    saveStructureKey(uid, entId, 'bills', val);
  }
}

// Notifications Tito (ex-toast) — affichées en pastilles dans le panneau Tito
let notificationSeq = 0;

/**
 * Devine le type d'une notification à partir de son texte (succès / erreur / attention / info).
 * @param {string} text
 * @returns {'success' | 'error' | 'warning' | 'info'}
 */
function inferNotificationType(text) {
  const t = String(text || '').toLowerCase();
  if (/(erreur|impossible|pas de connexion|échou|echou|refus|invalide|introuvable|indisponible|hors ligne|réservé|reserve)/.test(t)) return 'error';
  if (/(attention|sera supprim|irréversible|irreversible|seuil|il reste|reste \d|limite|doublon|vérifi|verifi)/.test(t)) return 'warning';
  if (/^\s*✓/.test(text) || /(succès|succes|télécharg|telecharg|export|enregistr|créé|cree|configur|activ|valid|copi|génér|gener|supprim|mis à jour|synchron|import|class|ajust|modifi|bienvenue|envoyé|envoye)/.test(t)) return 'success';
  return 'info';
}

/**
 * Publie une notification dans le panneau Tito (remplace l'ancien toast flottant).
 * @param {string} message
 * @param {'success' | 'error' | 'warning' | 'info'} [type]
 */
export function showToast(message, type) {
  const text = String(message ?? '').trim();
  if (!text) return;
  const kind = type || inferNotificationType(text);
  titoNotifications.update((list) => {
    const now = Date.now();
    const last = list[0];
    // Doublon immédiat (double-clic, double appel) : on ne répète pas
    if (last && last.text === text && now - last.ts < 4000) return list;
    /** @type {TitoNotification} */
    const notif = { id: `n-${now}-${++notificationSeq}`, text, type: kind, ts: now, read: false };
    return [notif, ...list].slice(0, 30);
  });
}

/** Marque toutes les notifications Tito comme lues (à l'ouverture du panneau). */
export function markTitoNotificationsRead() {
  titoNotifications.update((list) => (list.some((n) => !n.read) ? list.map((n) => ({ ...n, read: true })) : list));
}

/** @param {string} id */
export function dismissTitoNotification(id) {
  titoNotifications.update((list) => list.filter((n) => n.id !== id));
}

export function clearTitoNotifications() {
  titoNotifications.set([]);
}

// Boîte de confirmation in-app (remplace window.confirm, illisible et non stylé)
/**
 * @typedef {{ title: string, message: string, confirmLabel: string, cancelLabel: string, danger: boolean, resolve: (confirmed: boolean) => void }} ConfirmDialogState
 */
/** @type {import('svelte/store').Writable<ConfirmDialogState | null>} */
export const confirmDialog = writable(null);

/**
 * Demande une confirmation à l'utilisateur (boîte centrée).
 * @param {{ title: string, message: string, confirmLabel?: string, cancelLabel?: string, danger?: boolean }} options
 * @returns {Promise<boolean>}
 */
export function askConfirm(options) {
  return new Promise((resolve) => {
    confirmDialog.set({
      title: options?.title || 'Confirmer',
      message: options?.message || '',
      confirmLabel: options?.confirmLabel || 'Confirmer',
      cancelLabel: options?.cancelLabel || 'Annuler',
      danger: options?.danger !== false,
      resolve
    });
  });
}

// Assainissement proactif au démarrage de toutes les structures stockées dans le cache
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('saas_compta_transactions_')) {
        const raw = safeGetJson(k, []);
        if (Array.isArray(raw) && raw.length > 0) {
          const sanitized = sanitizeTransactions(raw);
          if (JSON.stringify(sanitized) !== JSON.stringify(raw)) {
            localStorage.setItem(k, JSON.stringify(sanitized));
            const entId = k.replace('saas_compta_transactions_', '');
            const uid = auth.currentUser?.uid;
            if (uid && entId) {
              saveTransactions(uid, entId, sanitized);
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn("Erreur auto-nettoyage initial des écritures:", err);
  }
}

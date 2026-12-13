import { db } from './firebase.js';
import { 
  doc, 
  setDoc, 
  getDoc, 
  deleteDoc,
  collection, 
  onSnapshot 
} from 'firebase/firestore';

/**
 * Liste des adresses e-mails disposant des droits Administrateur / Fondateur (accès complet sans barrière)
 */
export const ADMIN_EMAILS = [
  'fabien.marceau@gmail.com',
  'gralypho@gmail.com'
];

export const NOTIFICATION_ADMIN_EMAIL = 'tito@fabienmarceau.com';

/**
 * Vérifie si une adresse e-mail appartient à la liste des administrateurs
 * @param {string} [email]
 * @returns {boolean}
 */
export function isUserAdmin(email) {
  if (!email) return false;
  return ADMIN_EMAILS.some(e => e.toLowerCase() === email.trim().toLowerCase());
}

/**
 * Charge ou initialise le profil utilisateur dans Firestore
 * @param {string} uid
 * @param {string} email
 * @param {string} [name]
 */
export async function ensureUserProfile(uid, email, name = '') {
  if (!uid) return null;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    const isAdmin = isUserAdmin(email);

    if (!snap.exists()) {
      const initialProfile = {
        email: email || '',
        name: name || '',
        createdAt: new Date().toISOString(),
        plan: isAdmin ? 'premium' : 'free',
        role: isAdmin ? 'admin' : 'user',
        subscriptionStatus: isAdmin ? 'active' : 'inactive',
        structuresCount: 0
      };
      await setDoc(userRef, initialProfile);
      return initialProfile;
    }

    const existing = snap.data();
    // Si c'est un compte administrateur identifié par son email mais pas encore promu dans Firestore
    if (isAdmin && (existing.plan !== 'premium' || existing.role !== 'admin' || existing.subscriptionStatus !== 'active')) {
      const updated = {
        ...existing,
        email: email || existing.email || '',
        plan: 'premium',
        role: 'admin',
        subscriptionStatus: 'active',
        updatedAt: new Date().toISOString()
      };
      await setDoc(userRef, updated, { merge: true });
      return updated;
    }

    return existing;
  } catch (err) {
    console.warn("Notice: ensureUserProfile offline or restricted:", err);
    return null;
  }
}

/**
 * Sauvegarder les données complètes d'une entité (structure)
 * @param {string} uid
 * @param {string} entityId
 * @param {Record<string, any>} payload
 */
export async function saveEntityData(uid, entityId, payload) {
  if (!uid || !entityId) return;
  const ref = doc(db, 'users', uid, 'structures', entityId);
  await setDoc(ref, {
    ...payload,
    updatedAt: new Date().toISOString()
  }, { merge: true });
}

/**
 * Supprimer définitivement une structure (entité) dans Firestore
 * @param {string} uid
 * @param {string} entityId
 */
export async function deleteStructureData(uid, entityId) {
  if (!uid || !entityId) return false;
  try {
    const ref = doc(db, 'users', uid, 'structures', entityId);
    await deleteDoc(ref);
    return true;
  } catch (err) {
    console.error(`Erreur suppression structure ${entityId} dans Firestore:`, err);
    return false;
  }
}

/**
 * Écouter la liste des structures en temps réel
 * @param {string} uid
 * @param {(structures: any[]) => void} callback
 */
export function listenUserStructures(uid, callback) {
  if (!uid) return () => {};
  const colRef = collection(db, 'users', uid, 'structures');
  return onSnapshot(colRef, (snapshot) => {
    const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    callback(list);
  }, (err) => {
    console.warn('Erreur écoute structures Firestore:', err);
  });
}

/**
 * Sauvegarder les transactions d'une entité dans Firestore
 * @param {string} uid
 * @param {string} entityId
 * @param {any[]} txList
 */
export async function saveTransactions(uid, entityId, txList) {
  if (!uid || !entityId) return;
  const ref = doc(db, 'users', uid, 'structures', entityId);
  await setDoc(ref, {
    transactions: txList,
    transactionsCount: txList.length,
    updatedAt: new Date().toISOString()
  }, { merge: true });
}

/**
 * Sauvegarder n'importe quelle collection clé d'une structure (members, rules, plan, etc.)
 * @param {string} uid
 * @param {string} entityId
 * @param {string} key
 * @param {any} value
 */
export async function saveStructureKey(uid, entityId, key, value) {
  if (!uid || !entityId) return;
  const ref = doc(db, 'users', uid, 'structures', entityId);
  await setDoc(ref, {
    [key]: value,
    updatedAt: new Date().toISOString()
  }, { merge: true });
}

/**
 * Écouter les données complètes d'une structure en temps réel
 * @param {string} uid
 * @param {string} entityId
 * @param {(data: any) => void} callback
 */
export function listenStructureData(uid, entityId, callback) {
  if (!uid || !entityId) return () => {};
  const ref = doc(db, 'users', uid, 'structures', entityId);
  return onSnapshot(ref, (snap) => {
    if (snap.exists()) {
      callback(snap.data());
    }
  }, (err) => {
    console.warn(`Erreur écoute structure ${entityId}:`, err);
  });
}

/**
 * Écouter le profil utilisateur (plan, quotas, abonnement)
 * @param {string} uid
 * @param {(profile: any) => void} callback
 */
export function listenUserProfile(uid, callback) {
  if (!uid) return () => {};
  const ref = doc(db, 'users', uid);
  return onSnapshot(ref, (snap) => {
    if (snap.exists()) {
      callback(snap.data());
    }
  }, (err) => {
    console.warn('Erreur écoute profil utilisateur:', err);
  });
}

/**
 * Mettre à jour le plan utilisateur (free ou premium)
 * @param {string} uid
 * @param {'free' | 'premium'} plan
 * @param {'active' | 'inactive'} [subscriptionStatus]
 */
export async function updateUserPlan(uid, plan, subscriptionStatus = 'active') {
  if (!uid) return;
  const ref = doc(db, 'users', uid);
  await setDoc(ref, {
    plan,
    subscriptionStatus,
    updatedAt: new Date().toISOString()
  }, { merge: true });
}

/**
 * Enregistrer une question utilisateur (Boîte à questions Tito / Recueil de besoins)
 * @param {string} uid
 * @param {{ email?: string, entityId?: string, model?: string, view?: string, question: string, txContext?: any, structureName?: string }} data
 */
export async function saveUserQuestion(uid, data) {
  if (!uid || !data.question?.trim()) return false;
  try {
    const questionId = `q_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    // Enregistrement dans la sous-collection de l'utilisateur pour respecter la règle de sécurité
    const ref = doc(db, 'users', uid, 'questions', questionId);
    await setDoc(ref, {
      ...data,
      id: questionId,
      status: 'pending',
      createdAt: new Date().toISOString()
    });
    return true;
  } catch (err) {
    console.warn("Erreur enregistrement question Firestore:", err);
    return false;
  }
}

/**
 * Envoie un email de notification instantané à tito@fabienmarceau.com
 * @param {Record<string, any>} payload
 */
export async function sendQuestionEmailNotification(payload) {
  if (!payload?.question?.trim()) return false;
  try {
    const res = await fetch(`https://formsubmit.co/ajax/${NOTIFICATION_ADMIN_EMAIL}`, {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        _subject: `[Tito] Question de ${payload.email || 'Utilisateur'} (${(payload.model || 'Micro').toUpperCase()})`,
        _replyto: payload.email || NOTIFICATION_ADMIN_EMAIL,
        _captcha: 'false',
        'Email client': payload.email || 'Non renseigné',
        'Structure': `${payload.structureName || 'Ma structure'} (${(payload.model || '').toUpperCase()})`,
        'Page active': payload.view || 'Accueil',
        'Question': payload.question,
        'Opération liée': payload.txContext
          ? `${payload.txContext.libelle} (${payload.txContext.debit > 0 ? '-' + payload.txContext.debit : '+' + payload.txContext.credit} € - Compte ${payload.txContext.compte})`
          : 'Aucune (question générale)',
        '_template': 'table'
      })
    });
    return res.ok;
  } catch (err) {
    console.warn("Notice: email notification could not be sent directly:", err);
    return false;
  }
}




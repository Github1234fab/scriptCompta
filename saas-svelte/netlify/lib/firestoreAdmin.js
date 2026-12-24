/**
 * Accès Firestore côté serveur (API REST) pour les fonctions Netlify de facturation.
 *
 * Pourquoi : l'activation du plan Illimité ne doit plus dépendre du navigateur du client
 * (l'ancien `?payment=success` permettait à n'importe qui de s'activer sans payer, et un
 * remboursement Stripe ne désactivait rien).
 *
 * Variable d'environnement Netlify requise : FIREBASE_SERVICE_ACCOUNT
 * (contenu JSON complet de la clé de compte de service Firebase — secret !).
 * Optionnelle : FIREBASE_PROJECT_ID (sinon project_id du compte de service).
 */
import crypto from 'node:crypto';

/** @type {string} */
let cachedToken = '';
/** @type {number} */
let cachedTokenExp = 0;

/** @returns {any} */
function getServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT manquant dans les variables Netlify.');
  let parsed = JSON.parse(raw);
  if (typeof parsed === 'string') parsed = JSON.parse(parsed);
  if (!parsed?.client_email || !parsed?.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT invalide (client_email / private_key absents).');
  }
  return parsed;
}

/** @param {string} value */
function b64url(value) {
  return Buffer.from(value).toString('base64url');
}

/**
 * Jeton OAuth Google (scope Datastore) à partir du compte de service, mis en cache ~1 h.
 * @returns {Promise<string>}
 */
export async function getAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && now < cachedTokenExp - 60) return cachedToken;

  const sa = getServiceAccount();
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  const signature = signer.sign(sa.private_key, 'base64url');

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${payload}.${signature}`
    }),
    signal: AbortSignal.timeout(8000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.access_token) {
    throw new Error(`Auth Google impossible (${res.status}) : ${data?.error || 'réponse vide'}`);
  }
  cachedToken = String(data.access_token);
  cachedTokenExp = now + Number(data.expires_in || 3600);
  return cachedToken;
}

/** @returns {string} */
function documentsUrl() {
  const projectId = process.env.FIREBASE_PROJECT_ID || getServiceAccount().project_id;
  if (!projectId) throw new Error('Project ID Firebase introuvable.');
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
}

/**
 * Convertit une valeur JS au format "Value" Firestore REST.
 * @param {any} value
 * @returns {any}
 */
function toFirestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  return { stringValue: String(value) };
}

/**
 * Met à jour (merge) des champs du document users/{uid}.
 * @param {string} uid
 * @param {Record<string, any>} fields
 */
export async function patchUser(uid, fields) {
  if (!uid) throw new Error('uid manquant');
  const token = await getAccessToken();
  /** @type {Record<string, any>} */
  const firestoreFields = {};
  /** @type {string[]} */
  const masks = [];
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    firestoreFields[key] = toFirestoreValue(value);
    masks.push(`updateMask.fieldPaths=${encodeURIComponent(key)}`);
  }
  if (masks.length === 0) return;
  const res = await fetch(`${documentsUrl()}/users/${encodeURIComponent(uid)}?${masks.join('&')}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: firestoreFields }),
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Firestore PATCH users/${uid} : HTTP ${res.status} ${txt.slice(0, 160)}`);
  }
}

/**
 * Retrouve l'uid d'un utilisateur dont un champ vaut une valeur (ex. stripeCustomerId).
 * @param {string} field
 * @param {string} value
 * @returns {Promise<string | null>}
 */
export async function findUserIdBy(field, value) {
  if (!field || !value) return null;
  const token = await getAccessToken();
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'users' }],
      where: {
        fieldFilter: {
          field: { fieldPath: field },
          op: 'EQUAL',
          value: toFirestoreValue(String(value))
        }
      },
      limit: 1
    }
  };
  const res = await fetch(`${documentsUrl()}:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000)
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(data)) return null;
  const name = data[0]?.document?.name || '';
  return name ? String(name).split('/').pop() : null;
}

/**
 * Active le plan Illimité.
 * @param {string} uid
 * @param {{ customerId?: string, subscriptionId?: string, email?: string, source?: string }} [opts]
 */
export async function grantPremium(uid, opts = {}) {
  if (!uid) return false;
  const nowIso = new Date().toISOString();
  await patchUser(uid, {
    plan: 'premium',
    subscriptionStatus: 'active',
    stripeCustomerId: opts.customerId ? String(opts.customerId) : undefined,
    stripeSubscriptionId: opts.subscriptionId ? String(opts.subscriptionId) : undefined,
    planSource: opts.source || 'stripe',
    planUpdatedAt: nowIso,
    updatedAt: nowIso
  });
  return true;
}

/**
 * Active le plan Illimité à partir des identifiants Stripe (customer et/ou subscription).
 * @param {{ customerId?: string, subscriptionId?: string }} refs
 * @param {string} [source]
 * @returns {Promise<boolean>}
 */
export async function grantPremiumByStripeRefs(refs, source = 'stripe-webhook') {
  let uid = refs.subscriptionId ? await findUserIdBy('stripeSubscriptionId', refs.subscriptionId) : null;
  if (!uid && refs.customerId) uid = await findUserIdBy('stripeCustomerId', refs.customerId);
  if (!uid) return false;
  return grantPremium(uid, { customerId: refs.customerId, subscriptionId: refs.subscriptionId, source });
}

/**
 * Révoque le plan Illimité (remboursement, résiliation, litige…).
 * @param {string} uid
 * @param {string} status
 * @param {string} reason
 */
export async function revokePremium(uid, status = 'canceled', reason = '') {
  if (!uid) return false;
  const nowIso = new Date().toISOString();
  await patchUser(uid, {
    plan: 'free',
    subscriptionStatus: status,
    planRevokedReason: reason,
    planUpdatedAt: nowIso,
    updatedAt: nowIso
  });
  return true;
}

/**
 * Révoque à partir des identifiants Stripe (customer et/ou subscription).
 * @param {{ customerId?: string, subscriptionId?: string }} refs
 * @param {string} status
 * @param {string} reason
 * @returns {Promise<boolean>}
 */
export async function revokeByStripeRefs(refs, status, reason) {
  let uid = refs.subscriptionId ? await findUserIdBy('stripeSubscriptionId', refs.subscriptionId) : null;
  if (!uid && refs.customerId) uid = await findUserIdBy('stripeCustomerId', refs.customerId);
  if (!uid) return false;
  return revokePremium(uid, status, reason);
}

/**
 * Met à jour subscriptionStatus (et éventuellement le plan) à partir du customer Stripe.
 * @param {string} customerId
 * @param {string} status
 * @param {boolean} [restorePremium] true pour repasser en premium (paiement reçu)
 * @returns {Promise<boolean>}
 */
export async function setSubscriptionStatusByCustomer(customerId, status, restorePremium = false) {
  if (!customerId) return false;
  const uid = await findUserIdBy('stripeCustomerId', customerId);
  if (!uid) return false;
  const nowIso = new Date().toISOString();
  /** @type {Record<string, any>} */
  const fields = { subscriptionStatus: status, updatedAt: nowIso };
  if (restorePremium) {
    fields.plan = 'premium';
    fields.planSource = 'stripe';
    fields.planUpdatedAt = nowIso;
  }
  await patchUser(uid, fields);
  return true;
}


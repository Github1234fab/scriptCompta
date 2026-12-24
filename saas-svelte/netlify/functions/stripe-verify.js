/**
 * Netlify Function : /.netlify/functions/stripe-verify?session_id=cs_...
 *
 * Appelée par Tito au retour du paiement (redirection du lien Stripe).
 * Vérifie AUPRÈS DE STRIPE que la session de paiement est réellement payée, puis active
 * le plan Illimité dans Firestore (client_reference_id = uid de l'utilisateur).
 *
 * Sécurité : sans session Stripe payée, aucune activation n'est possible.
 * (L'ancien mécanisme « ?payment=success » côté navigateur est supprimé.)
 *
 * Variables d'environnement Netlify : STRIPE_SECRET_KEY, FIREBASE_SERVICE_ACCOUNT.
 */
import { grantPremium } from '../lib/firestoreAdmin.js';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

/**
 * Appel GET à l'API Stripe.
 * @param {string} path
 * @returns {Promise<any>}
 */
async function stripeGet(path) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY non configurée sur Netlify.');
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(8000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Stripe ${res.status} : ${data?.error?.message || 'erreur inconnue'}`);
  return data;
}

/**
 * Vrai si le paiement de la session a été remboursé (totalement).
 * Une session Stripe reste « payée » après un remboursement : on interroge donc la charge.
 * En cas de permission manquante, on ne bloque pas l'activation (le webhook fait référence).
 * @param {any} session
 * @returns {Promise<boolean>}
 */
async function isSessionRefunded(session) {
  try {
    const piId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id || '';
    if (!piId) return false;
    const pi = await stripeGet(`payment_intents/${encodeURIComponent(piId)}?expand[]=latest_charge`);
    const charge = pi?.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
    if (!charge) return false;
    if (charge.refunded === true) return true;
    return typeof charge.amount === 'number' && typeof charge.amount_refunded === 'number' &&
      charge.amount > 0 && charge.amount_refunded >= charge.amount;
  } catch {
    return false;
  }
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'Méthode non autorisée' }) };
  }

  const sessionId = event.queryStringParameters?.session_id || '';
  if (!sessionId || !sessionId.startsWith('cs_')) {
    return { statusCode: 400, headers, body: JSON.stringify({ ok: false, reason: 'session_id manquant' }) };
  }

  try {
    const session = await stripeGet(`checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=subscription`);
    const subscription = session.subscription && typeof session.subscription === 'object' ? session.subscription : null;
    const subscriptionId = typeof session.subscription === 'string' ? session.subscription : subscription?.id || '';
    const subStatus = subscription?.status || '';
    const paid = session.payment_status === 'paid' || session.payment_status === 'no_payment_required';
    const subOk = !subscription || ['active', 'trialing'].includes(subStatus);

    if (session.status !== 'complete' || !paid || !subOk) {
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          ok: false,
          reason: `paiement non confirmé (${session.payment_status || 'inconnu'}/${subStatus || 'sans abonnement'})`
        })
      };
    }

    // Une session déjà remboursée ne doit pas (ré)activer le plan
    if (await isSessionRefunded(session)) {
      return { statusCode: 200, headers, body: JSON.stringify({ ok: false, reason: 'paiement remboursé' }) };
    }

    const uid = session.client_reference_id || '';
    if (!uid) {
      return { statusCode: 200, headers, body: JSON.stringify({ ok: false, reason: 'client_reference_id absent' }) };
    }

    await grantPremium(uid, {
      customerId: typeof session.customer === 'string' ? session.customer : session.customer?.id || '',
      subscriptionId,
      email: session.customer_details?.email || session.customer_email || '',
      source: 'stripe-verify'
    });

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        ok: true,
        plan: 'premium',
        subscriptionStatus: 'active',
        amountTotal: typeof session.amount_total === 'number' ? session.amount_total : undefined,
        currency: session.currency || 'eur'
      })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ ok: false, error: err?.message || 'Erreur interne' })
    };
  }
}

/**
 * Netlify Function : /.netlify/functions/stripe-webhook
 *
 * Reçoit les événements Stripe et met à jour le plan dans Firestore.
 * C'est CE mécanisme qui révoque l'accès Illimité en cas de remboursement,
 * de résiliation, de litige ou d'échec de paiement — même si le client
 * n'est pas revenu sur Tito.
 *
 * Événements à activer dans le dashboard Stripe (Développeurs → Webhooks) :
 *   checkout.session.completed, customer.subscription.created, customer.subscription.updated,
 *   customer.subscription.deleted, invoice.paid, invoice.payment_failed,
 *   charge.refunded, charge.refund.updated, refund.created, refund.updated,
 *   charge.dispute.created
 *
 * Attention : les versions d'API Stripe récentes émettent le remboursement via l'objet `refund`
 * (`charge.refund.updated`, `refund.created`, `refund.updated`) et plus via `charge.refunded` :
 * les deux familles sont donc écoutées.
 *
 * Variables d'environnement Netlify : STRIPE_WEBHOOK_SECRET, FIREBASE_SERVICE_ACCOUNT.
 */
import crypto from 'node:crypto';
import {
  grantPremium,
  grantPremiumByStripeRefs,
  revokeByStripeRefs,
  setSubscriptionStatusByCustomer
} from '../lib/firestoreAdmin.js';

/**
 * Vérifie l'en-tête Stripe-Signature (schéma t=…,v1=…, HMAC-SHA256 sur « t.body »).
 * @param {string} rawBody
 * @param {string} headerValue
 * @param {string} secret
 * @returns {boolean}
 */
function verifyStripeSignature(rawBody, headerValue, secret) {
  if (!headerValue || !secret) return false;
  /** @type {Record<string, string[]>} */
  const parts = {};
  for (const chunk of headerValue.split(',')) {
    const idx = chunk.indexOf('=');
    if (idx <= 0) continue;
    const key = chunk.slice(0, idx).trim();
    const val = chunk.slice(idx + 1).trim();
    (parts[key] = parts[key] || []).push(val);
  }
  const timestamp = parts.t?.[0] || '';
  const signatures = parts.v1 || [];
  if (!timestamp || signatures.length === 0) return false;
  const ageSec = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(ageSec) || ageSec > 300) return false;

  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  return signatures.some((sig) => {
    const sigBuf = Buffer.from(sig, 'utf8');
    return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
  });
}

/**
 * Extrait les identifiants Stripe d'un objet (session, abonnement, facture, charge…).
 * @param {any} obj
 * @returns {{ customerId: string, subscriptionId: string }}
 */
function stripeRefs(obj) {
  const customerId = typeof obj?.customer === 'string' ? obj.customer : obj?.customer?.id || '';
  const subscriptionId = typeof obj?.subscription === 'string' ? obj.subscription : obj?.subscription?.id || '';
  return { customerId, subscriptionId };
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return { statusCode: 500, body: 'STRIPE_WEBHOOK_SECRET manquant' };

  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64').toString('utf8')
    : event.body || '';
  const headerValue = event.headers?.['stripe-signature'] || event.headers?.['Stripe-Signature'] || '';
  if (!verifyStripeSignature(rawBody, headerValue, secret)) {
    return { statusCode: 400, body: 'Signature invalide' };
  }

  /** @type {any} */
  let stripeEvent;
  try {
    stripeEvent = JSON.parse(rawBody);
  } catch {
    return { statusCode: 400, body: 'JSON invalide' };
  }

  const type = String(stripeEvent?.type || '');
  const obj = stripeEvent?.data?.object || {};
  const refs = stripeRefs(obj);

  try {
    switch (type) {
      // Paiement initial terminé → active le plan Illimité
      case 'checkout.session.completed': {
        const paid = obj.payment_status === 'paid' || obj.payment_status === 'no_payment_required';
        if (obj.mode === 'subscription' && paid && obj.client_reference_id) {
          await grantPremium(String(obj.client_reference_id), {
            customerId: refs.customerId,
            subscriptionId: refs.subscriptionId,
            source: 'stripe-webhook'
          });
        }
        break;
      }

      // Abonnement créé / modifié : suit le statut Stripe
      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const status = String(obj.status || '');
        if (['active', 'trialing'].includes(status)) {
          const restored = await grantPremiumByStripeRefs(refs, 'stripe-webhook');
          if (!restored) await setSubscriptionStatusByCustomer(refs.customerId, 'active', true);
        } else if (status === 'past_due') {
          // Tolérance : Stripe relance le paiement
          await setSubscriptionStatusByCustomer(refs.customerId, 'past_due');
        } else {
          await revokeByStripeRefs(refs, status === 'canceled' ? 'canceled' : status, `abonnement ${status || 'inactif'}`);
        }
        break;
      }

      // Abonnement supprimé
      case 'customer.subscription.deleted': {
        await revokeByStripeRefs(refs, 'canceled', 'abonnement supprimé');
        break;
      }

      // Échec de paiement (renouvellement) → past_due ; révocation si l'abonnement finit canceled/unpaid
      case 'invoice.payment_failed': {
        await setSubscriptionStatusByCustomer(refs.customerId, 'past_due');
        break;
      }

      // Facture payée (initiale ou renouvellement) → (r)active le plan
      case 'invoice.paid':
      case 'invoice.payment_succeeded': {
        await setSubscriptionStatusByCustomer(refs.customerId, 'active', true);
        break;
      }

      // Remboursement total → révocation immédiate
      case 'charge.refunded': {
        const fullyRefunded = obj.refunded === true ||
          (typeof obj.amount === 'number' && typeof obj.amount_refunded === 'number' && obj.amount > 0 && obj.amount_refunded >= obj.amount);
        if (fullyRefunded) {
          await revokeByStripeRefs(refs, 'refunded', 'paiement remboursé');
        }
        break;
      }

      // Remboursement (nouvelle API : événements sur l'objet Refund) → révocation dès que le remboursement aboutit
      // (data.object = refund : { id: re_…, status: 'succeeded', customer: cus_…, charge: ch_… })
      case 'charge.refund.updated':
      case 'refund.created':
      case 'refund.updated': {
        if (String(obj.status || '') === 'succeeded') {
          await revokeByStripeRefs(refs, 'refunded', 'paiement remboursé');
        }
        break;
      }

      // Litige bancaire → révocation immédiate
      case 'charge.dispute.created':
      case 'charge.dispute.funds_withdrawn': {
        await revokeByStripeRefs(refs, 'disputed', 'litige bancaire');
        break;
      }

      default:
        break;
    }
    return { statusCode: 200, body: JSON.stringify({ received: true, type }) };
  } catch (err) {
    // 500 → Stripe réessaiera l'événement plus tard
    return { statusCode: 500, body: JSON.stringify({ error: err?.message || 'Erreur interne' }) };
  }
}

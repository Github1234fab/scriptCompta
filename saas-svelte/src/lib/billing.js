/**
 * Vérification d'un paiement Stripe côté serveur.
 *
 * L'activation du plan Illimité est décidée par la fonction Netlify `stripe-verify`
 * (qui interroge l'API Stripe), et non par le navigateur : un simple
 * `?payment=success` ne suffit plus.
 */
const VERIFY_ENDPOINT = '/.netlify/functions/stripe-verify';

/**
 * Demande à la fonction Netlify de vérifier la session Stripe et d'activer le plan Illimité.
 * @param {string} sessionId Identifiant de session Stripe (`cs_…`) présent dans l'URL de retour.
 * @returns {Promise<{ ok: boolean, reason?: string, error?: string, amountTotal?: number, currency?: string }>}
 */
export async function verifyStripePayment(sessionId) {
  if (!sessionId) return { ok: false, reason: 'session_id manquant' };
  try {
    const res = await fetch(`${VERIFY_ENDPOINT}?session_id=${encodeURIComponent(sessionId)}`);
    if (!res.ok) return { ok: false, reason: `http ${res.status}` };
    const data = await res.json();
    return data && typeof data === 'object' ? data : { ok: false, reason: 'réponse invalide' };
  } catch {
    return { ok: false, reason: 'réseau' };
  }
}

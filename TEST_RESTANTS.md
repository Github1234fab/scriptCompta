# Tests restants

Mise à jour : 24/12/2026 — 6 tests, tous sur la facturation Stripe.

| N° | À faire | Attendu |
|---|---|---|
| 9.11 | Ouvrir https://app.tito-gestion.com/?payment=success (sans `session_id`), sans avoir payé | Rien ne s'affiche (ni modale ni message) et le compte reste gratuit |
| 9.8 | Rembourser un paiement sans rouvrir Tito (rester dans Stripe) | Stripe → Webhooks → Tito → Événements envoyés : `charge.refund.updated` (ou `charge.refunded`) en 200 ; Firebase `users/{uid}` : `plan: "free"` |
| 9.9 | Annuler l'abonnement dans Stripe (Stripe → Abonnements → Annuler), sans rembourser | `customer.subscription.deleted` en 200 ; compte en gratuit après rafraîchissement de Tito |
| 9.10 | Remboursement partiel (ex. 10 € sur 99,90 €) | Le compte est révoqué aussi (tout remboursement révoque l'accès) |
| 9.12 | Payer avec Klarna, puis rembourser | Paiement → Illimité ; remboursement → gratuit. Si Stripe n'envoie que `refund.updated`, me le dire |
| 9.13 | Impayé au renouvellement (facultatif, difficile à provoquer) | `invoice.payment_failed` en 200 → `subscriptionStatus: "past_due"`, accès conservé ; puis `canceled`/`unpaid` → gratuit |

Ordre conseillé : 9.11 (1 min, sans paiement), puis 9.8 et 9.9 (un paiement réel + remboursement). 9.10, 9.12 et 9.13 sont optionnels.

Déjà validé (pas listé ici) : paiement réel 99,90 €, modale de confirmation, webhook en 200, remboursement → compte en gratuit.

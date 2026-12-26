# Tests restants

Mise à jour : 26/12/2026 — 3 tests restants (optionnels), sur la facturation Stripe.

| N° | À faire | Attendu |
|---|---|---|
| 9.10 | Remboursement partiel (ex. 10 € sur 99,90 €) | Le compte est révoqué aussi (tout remboursement révoque l'accès) |
| 9.12 | Payer avec Klarna, puis rembourser | Paiement → Illimité ; remboursement → gratuit. Si Stripe n'envoie que `refund.updated`, me le dire |
| 9.13 | Impayé au renouvellement (facultatif, difficile à provoquer) | `invoice.payment_failed` en 200 → `subscriptionStatus: "past_due"`, accès conservé ; puis `canceled`/`unpaid` → gratuit |

Ces 3 tests sont optionnels. Un paiement réel (lien 1 €/mois) + remboursement/annulation est nécessaire.

Déjà validé : paiement réel 99,90 € et 1 € (modale de confirmation), 9.11 (`?payment=success` sans `session_id` : rien ne s'affiche), 9.8 (remboursement sans rouvrir Tito → webhook 200 → `plan: "free"`), 9.9 (annulation d'abonnement → `customer.subscription.deleted` 200 → `plan: "free"`, `subscriptionStatus: "canceled"`).

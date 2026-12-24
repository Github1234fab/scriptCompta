# Retours de test et points d'amélioration

1. **Doublon détecté par la modale (bouton point d’exclamation) :** On peut accéder au doublon en cliquant sur l’opération dans la modale, génial ! Mais une fois l’accès au doublon, on ne peut pas en supprimer un des deux (sauf erreur de ma part bien sûr).
2. **Guide dans le header :** Le comportement du guide est foireux, mais ça ne sert à rien de s'épancher plus sur le problème. On peut supprimer le guide en haut dans le header, il ne sert à rien à part polluer la vue et surcharger cognitivement le user.
3. **Suppression de structure :** C'est OK. Seul petit bémol, on voit l'identifiant : `Identifiant : entity_1795696258767`. Est-ce qu’on laisse ça affiché ou on le masque ?
4. **Déconnexion de compte :** La modale Tito reste active après la déconnexion.
5. **Formulaire nouvelle structure :** OK.
6. **Affichage :** Libellé long, non réduit.
7. **Réflexion (Onboarding) :** L’écran d’onboarding propose 4 cards, mais on a 6 onglets. Que penses-tu de proposer 2 cartes de plus : **Opérations** et **Exports** ?
8. **Import de relevés bancaires :** La validation d’une opération du lot à vérifier, qui est similaire à une autre concernant le libellé mais qui n’a pas le même montant, doit aboutir à la suggestion des autres opérations qui ont le même libellé, pour pouvoir valider toutes les opérations d’un coup au même compte. Mais ça ne fonctionne pas ?
9. **Icône Documents :** On a une icône de balance pour les documents, mettons une icône de document, ce sera plus clair.
10. **Problème d’export (URSSAF & Livre de recettes/dépenses) :** Problème d’export sur le récapitulatif pour ma déclaration URSSAF. La colonne de montant a des artefacts sur les chiffres. Même problème sur le livre de recettes et dépenses pour la profession libérale.

---

## Réponses & suite donnée (22/12/2026)

| # | Point | Statut | Détail |
|---|---|---|---|
| 1 | Doublon : supprimer un des deux | ✅ fait | Nouveau bouton **« Supprimer »** (corbeille rouge) sur chaque carte « À classer » et « Opérations », avec confirmation. Le relevé bancaire d’origine n’est pas modifié ; l’action est **annulable** via « Annuler la dernière action ». |
| 2 | Guide dans le header | ✅ fait | Le bouton ON/OFF du guide est **retiré du header** (imports nettoyés). Tito reste actif en permanence : panneau = guide + notifications. |
| 3 | Identifiant dans la modale de suppression | ✅ fait | La ligne `Identifiant : entity_…` est **masquée** (et son style supprimé). |
| 4 | Tito reste après déconnexion | ✅ fait | `<TitoCompanion />` n’est plus rendu que si l’utilisateur est connecté et hors premier lancement. |
| 5 | Formulaire nouvelle structure | ✔️ | Rien à corriger. |
| 6 | Libellé long non réduit | ✅ fait | Le libellé est **tronqué sur 1 ligne avec « … »** dans les cartes (À classer + Opérations) ; texte complet au survol (`title`). |
| 7 | Onboarding : 4 → 6 cartes | ✅ fait (5 cartes) | Ajout de la carte **« Opérations classées »** ; « Mes documents » devient **« Documents & exports »**. Les 6 onglets = Accueil (le hub lui-même) + 5 tuiles. Grille adaptée (desktop auto-fit, mobile 2×3). |
| 8 | Similaires sur les lots (montants différents) | ✅ fait | `trouverOpérationsSimilaires` accepte désormais les **opérations « lot »** : valider une REMISE/BATCH propose les autres lots de **même libellé** (montants différents compris) pour tout valider au même compte en un clic. |
| 9 | Icône Documents | ✅ fait | `fa-scale-balanced` → **`fa-file-lines`** dans le menu latéral et la barre du bas. |
| 10 | Artefacts sur les montants (URSSAF, livre recettes/dépenses) | ✅ fait (à confirmer) | Tous les exports « humains » passent au **format français** : **virgule décimale**, zéros « 0,00 », **BOM UTF-8** (accents et € corrects dans Excel), montants du récap URSSAF sans « EUR » collé (unités dans le libellé). Le **FEC** garde son format technique (point décimal). ⚠️ Si les artefacts persistent, envoyer une capture de la cellule concernée. |


---

## Tests profonds 8.8 → 8.15 et suggestions (22/12/2026)

| # | Point | Statut | Détail |
|---|---|---|---|
| 8.8 / 8.9 | Export FEC conforme (18 colonnes, écritures équilibrées) ; nom de fichier daté de la clôture d'exercice | ✔️ | Rien à corriger. |
| 8.10 | Bandeau « opérations encore à classer » dans « Mes documents » | ✅ fait | Le bandeau (icône ⚠, fond ambré discret) est conservé tel quel ; le CTA **« Classer » passe en orange** (dégradé `#f59e0b → #d97706`, icône étiquette) pour attirer l'attention — il était écrasé en indigo par la règle `:last-child` des cartes documents (classe `.btn-classer-attente` prioritaire). |
| 8.10 | Compteur d'opérations dans l'onglet « Opérations » | ✅ fait | Nouvelle pastille dans l'en-tête de la page **Opérations** : `225 opérations` (total classé de la structure), complétée par `· N à classer` s'il reste des opérations en attente et par `· N affichées` quand un filtre ou une recherche est actif. |
| 8.11 | Opérations non classées en compte 471 (journal, livre des recettes, FEC) | ✔️ | Comportement confirmé. |
| 8.12 | Après classement : bandeau disparu, lignes sur les bons comptes, plus de 471 | ✔️ | Comportement confirmé. |
| 8.15 | Montants identiques tableau de bord / calcul rapide / documents | ✔️ | Comportement confirmé. |
| 8.13 | Archive ZIP : CTA caché par la modale Tito | ✅ fait | Le bouton **« Archive complète (ZIP 10 ans) »** est déplacé **à gauche** sous la liste des documents. |
| FEC — « Voir » | L'aperçu du FEC montrait le livre-journal (5 colonnes) | ✅ fait | Ajout d'un **aperçu FEC dédié aux 18 colonnes** (même constructeur `buildFecRows` que l'export → l'aperçu = le fichier), tableau défilable horizontalement, aperçu limité à 400 lignes à l'écran (l'export contient tout). Les Livres-journaux gardent leur aperçu. |
| Suggestion | 6ᵉ carte « Questions » sur le hub d'accueil | ✅ fait | Nouvelle tuile **« Questions »** (icône bulle, rose) → ouvre le chat Tito. Le hub passe à **6 cartes**, la grille mobile 2×3 était déjà prévue. |


---

## Tarif Illimité mis à jour — 9,99 € / mois, 99,90 € / an TTC (22/12/2026)

| Point | Statut | Détail |
|---|---|---|
| Nouveau prix : **9,99 € / mois**, facturé une fois **99,90 € / an TTC** (2 mois offerts) | ✅ fait | Modale « Débloquez la gestion illimitée » : prix principal **9,99 € / mois**, ligne « Facturé en une seule fois **99,90 € / an TTC** (2 mois offerts) », CTA « Activer la formule Annuelle (**99,90 € / an**) », paiement fractionné Klarna (**~33,30 € en 3x**, **~24,98 € en 4x**). Header : menu du compte « Passer en illimité (9,99 €) » et info-bulle « 9,99 € / mois, facturé 99,90 € / an TTC ». 99,90 € = 10 × 9,99 € → « 2 mois offerts » est exact. |
| Côté Stripe : tarif 99,90 € / an + nouveau lien de paiement | ✅ fait | Nouveau tarif créé sur le produit « ScriptCompta Illimité » (99,90 EUR, récurrent, annuel) et **nouveau lien de paiement** branché dans le code : `VITE_STRIPE_PAYMENT_LINK_ANNUAL` dans `.env` et URL de repli de `UpgradeModal.svelte` = `https://buy.stripe.com/5kQeVcgLpfb22it2iffjG02`. ⚠️ À faire côté Netlify : mettre la même valeur dans les variables d'environnement du site (sinon l'ancien lien reste servi en ligne) ; et vérifier dans le nouveau lien que la **redirection après paiement** pointe sur l'app avec `?payment=success` (c'est ce paramètre qui active le plan Illimité au retour). Ancien tarif 69,90 € à archiver ; les abonnés existants restent sur leur ancien prix. |


---

## Paiement réel testé (22/12/2026) — réglages Stripe à finir

| Point | Statut | Détail |
|---|---|---|
| Tarif facturé 99,90 € / an (Visa ••••2711) | ✔️ | Le vrai paiement passe bien à **99,90 €**, mention « scriptCompta » en haut à gauche, produit « ScriptCompta Illimité ». |
| ❌ Pas de bouton « Retourner vers Tito » sur la page de confirmation | ⏳ à faire dans Stripe | Le lien de paiement n'a pas de redirection après paiement : le client reste bloqué sur la page Stripe. À régler dans le lien : **Après le paiement → Rediriger vers votre site web** → `https://<domaine-de-prod>/?payment=success` (le paramètre `payment=success` est celui que `App.svelte` attend pour activer le plan Illimité). Ajouter un message du type « Merci ! Vous allez être redirigé vers Tito ». |
| ❌ Conséquence : le plan n'est pas activé sans retour | ⏳ | L'activation du plan Illimité se fait **uniquement** au retour sur `/?payment=success` (écriture Firestore `users/{uid}` : `plan: premium`, `subscriptionStatus: active`). Si le client ferme la page Stripe, il a payé mais reste en gratuit. Pour le paiement test : activer à la main dans la console Firebase (Authentication → uid de `ididem.contact@gmail.com` → Firestore `users/{uid}`), sauf si le compte est admin (`fabien.marceau@gmail.com`, `gralypho@gmail.com` = illimité d'office). **Recommandé** : webhook Stripe (`checkout.session.completed`) → fonction Netlify qui met à jour Firestore (supprime aussi la faille : n'importe qui peut ouvrir `/?payment=success` et s'activer Illimité sans payer). |
| Nom affiché « scriptCompta » + relevé « GRALYPHO » | ⏳ à faire dans Stripe | Paramètres → Entreprise → **Détails publics** : nom public (ex. « Tito » ou « ScriptCompta »), logo (`saas-svelte/public/icon-512.png` (ou `tito-avatar.jpg`)) ; **Descripteur de relevé** : ex. `TITO` au lieu de `GRALYPHO`. |
| Texte Klarna obsolète sur le lien | ⏳ à faire dans Stripe | Le lien affiche « Pour régler en 3x sans frais (~23 €/mois) » : au tarif 99,90 €, c'est **3 × 33,30 €** (ou 4 × 24,98 €). Mettre à jour la description du lien. |
| Écart d'affichage « 8,33 €/mois » chez Stripe | ℹ️ | Stripe affiche le prix lissé (99,90 / 12 = 8,33 €/mois) ; Tito affiche le prix de référence 9,99 €/mois avec « 2 mois offerts » (10 × 9,99 = 99,90). Les deux sont justes, rien à corriger — à harmoniser seulement si tu préfères. |


---

## Faille « remboursement » → activation vérifiée côté serveur (22/12/2026)

| Point | Statut | Détail |
|---|---|---|
| Un remboursement Stripe ne retirait pas l'accès Illimité | ✅ code fait (setup à finir) | Ajout d'un **webhook Stripe** (`netlify/functions/stripe-webhook.js`) : `charge.refunded` (remboursement total), `charge.dispute.created` (litige), `customer.subscription.deleted` / `updated` (résiliation, impayé) → **révocation immédiate** du plan (`plan: free`) dans Firestore. Les factures payées (`invoice.paid`) réactivent le plan. |
| N'importe qui pouvait s'activer avec `/?payment=success` | ✅ code fait | Supprimé côté client. Nouveau : au retour, Tito appelle la fonction `netlify/functions/stripe-verify.js` avec `session_id` ; elle interroge l'API Stripe, vérifie que la session est payée et l'abonnement actif, puis écrit le plan dans Firestore (l'écriture ne se fait plus depuis le navigateur). |
| Support Firestore côté serveur | ✅ | `netlify/lib/firestoreAdmin.js` (REST + compte de service, sans dépendance npm) : `users/{uid}` → `plan`, `subscriptionStatus`, `stripeCustomerId`, `stripeSubscriptionId`, `planSource`, `planUpdatedAt`, `planRevokedReason`. |
| Modale : saut de ligne (annotation « Allez à la ligne ») | ✅ fait | Encart Klarna : « Paiement en 3x ou 4x sans frais via Klarna » puis retour à la ligne « (~33,30 € en 3x ou ~24,98 € en 4x) ». |

### À configurer (dans cet ordre) pour que la facturation soit sûre

1. **Firebase → Paramètres du projet → Comptes de service → Générer une nouvelle clé privée** → récupérer le JSON complet.
2. **Netlify → Site configuration → Environment variables** (puis redéployer) :
   - `STRIPE_SECRET_KEY` = clé secrète Stripe (`sk_live_…` ou clé restreinte avec lecture Checkout Sessions) ;
   - `STRIPE_WEBHOOK_SECRET` = `whsec_…` (donné à l'étape 3) ;
   - `FIREBASE_SERVICE_ACCOUNT` = le JSON de l'étape 1 **sur une seule ligne** (secret !).
3. **Stripe → Développeurs → Webhooks → Ajouter un point de terminaison** :
   - URL : `https://app.tito-gestion.com/.netlify/functions/stripe-webhook`
   - Événements : `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`, `charge.refund.updated`, `refund.created`, `refund.updated`, `charge.dispute.created`
   - Copier le **signing secret** → `STRIPE_WEBHOOK_SECRET`.
4. **Stripe → Lien de paiement → Après le paiement** : URL de redirection (avec le `session_id`) :
   `https://app.tito-gestion.com/?payment=success&session_id={CHECKOUT_SESSION_ID}`
5. **Tester** : nouveau paiement → retour → toast « Illimité actif » ; puis remboursement Stripe (et **annuler l'abonnement**, un remboursement ne l'annule pas) → l'accès repasse en gratuit. Pour l'ancien paiement déjà remboursé : soit passer `users/{uid}` en `plan: free` dans la console Firebase, soit renvoyer l'événement de remboursement (`charge.refund.updated` / `charge.refunded`) depuis Stripe.

> Note : en local (`npm run dev`), les fonctions `/.netlify/functions/*` n'existent pas → tester la facturation sur le site déployé (ou avec `netlify dev`).


---

## Paiement réel validé de bout en bout (24/12/2026)

- Retour Stripe → modale **« Paiement confirmé — 99,90 € encaissés »** → compte Illimité. ✅
- Webhook Stripe (destination Tito) : `checkout.session.completed`, `invoice.paid`, `customer.subscription.created` → **200 OK**. ✅
- **Remboursement** : l'API Stripe du compte émet `charge.refund.updated` + `refund.updated` (objet `refund`), et **pas** `charge.refunded` → la destination « Tito » ne recevait rien. Correctif : le webhook gère désormais `charge.refund.updated`, `refund.created` et `refund.updated` (`refund.status === 'succeeded'` → révocation par `stripeCustomerId`).
- À faire dans Stripe : destination « Tito » → ajouter ces 3 événements (11 au total).
- Reste à valider : remboursement + annulation d'abonnement → `charge.refund.updated` / `customer.subscription.deleted` en 200 → compte repassé en gratuit.

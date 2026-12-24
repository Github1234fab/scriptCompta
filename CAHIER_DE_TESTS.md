# Cahier de tests de Tito — version simple

> Pour préparer la bêta. Document de travail, à adapter. Mis à jour le 24 décembre 2026.
> Tu n'as pas besoin d'être technique : chaque test dit **ce que tu fais** et **ce que tu dois voir**.

---

## 0. Ce qu'il reste à tester — version simple (mise à jour le 24/12/2026)

> Tout ce qui suit est **déjà corrigé** : il ne reste qu'à vérifier à l'écran. Les tests déjà validés dans tes retours (8.8, 8.9, 8.11, 8.12, 8.15) et la facturation Stripe validée en réel le 24/12/2026 (voir §1 bis) ne sont pas rappelés : inutile de les refaire.

### 1) À retester tout de suite (≈ 15 min)

| N° | Ce que je fais | Ce que je dois voir |
|---|---|---|
| 8.10 | Onglet Import : laisser 2-3 opérations à classer, ouvrir « Mes documents » | Bandeau « N opérations encore à classer » avec un bouton **« Classer » orange** (icône étiquette) ; le clic mène à l'onglet « À classer » |
| 8.13 | Bas de « Mes documents » | Le bouton **« Archive complète (ZIP 10 ans) »** est **à gauche**, visible (plus caché par le panneau Tito) |
| 8.17 | « Voir » sur un document **FEC** | Aperçu dédié **18 colonnes** (JournalCode … Debit, Credit), tableau qui défile horizontalement |
| 5.7 | Ouvrir l'onglet **Opérations** | Pastille dans l'en-tête : « 225 opérations » + « · N à classer » s'il en reste + « · N affichées » si un filtre ou une recherche est actif |
| 10.5 | Accueil : compter les cartes, cliquer sur **Questions** | **6 cartes** ; « Questions » ouvre le chat Tito |

### 1 bis) Facturation Stripe — **validé le 24/12/2026, ne pas refaire**

| Ce qui a été testé en réel | Résultat |
|---|---|
| Paiement réel 99,90 € (lien Stripe) → page plein écran « Vérification de votre paiement… » puis « **Paiement confirmé — 99,90 € encaissés** » (texte seul, sans icône) → compte Illimité | ✅ OK |
| Prix affichés : 9,99 € / mois, 99,90 € / an TTC, Klarna | ✅ OK |
| Webhook Stripe (destination Tito, 9 événements) : `checkout.session.completed`, `invoice.paid`, `customer.subscription.created`, `charge.refunded` → **200 OK** | ✅ OK |
| Remboursement dans Stripe → compte repassé en gratuit (`plan: "free"`, `subscriptionStatus: "refunded"`) | ✅ OK |

### 2) Facturation Stripe — **reste à tester** (prochains jours, ≈ 5 min par test, un vrai paiement + remboursement à chaque fois)

| N° | Ce que je fais, simplement | Ce que je dois voir |
|---|---|---|
| 9.8 | Je rembourse un paiement **sans rouvrir Tito** (je reste dans Stripe) | Stripe → Workbench → Webhooks → Tito → « Événements envoyés » : `charge.refund.updated` (et/ou `charge.refunded`) en **200 OK** → dans Firebase `users/{uid}` : `plan: "free"` |
| 9.9 | Stripe → Abonnements → **Annuler l'abonnement** (sans rembourser) | `customer.subscription.deleted` en **200 OK** → compte en gratuit après rafraîchissement de Tito |
| 9.10 | Je fais un **remboursement partiel** (ex. 10 € sur 99,90 €) | Le compte est révoqué aussi (choix simple : tout remboursement révoque l'accès) |
| 9.11 | Sans avoir payé, j'ouvre `https://app.tito-gestion.com/?payment=success` (sans `session_id`) | Rien ne s'active : le compte reste gratuit |
| 9.12 | Paiement **Klarna** puis remboursement | Paiement → Illimité ; remboursement → gratuit. Si Stripe n'envoie que `refund.updated` (Klarna) : cocher cet événement dans la destination Tito et me le dire (1 ligne de code) |
| 9.13 | Impayé au renouvellement (facultatif, difficile à provoquer en réel) | `invoice.payment_failed` en 200 → `subscriptionStatus: "past_due"`, l'accès reste actif (tolérance) ; puis si l'abonnement finit `canceled`/`unpaid` → compte en gratuit |

### 3) Encore ouverts (déjà signalés, à confirmer)

| Point | Quoi vérifier |
|---|---|
| Exports Excel (URSSAF, livre recettes-dépenses) | Ouvrir dans Excel : plus d'artefacts sur les montants (format français, virgule, 0,00) |
| Imports de caisse — Association | L'onglet « Ventes » fonctionne-t-il pour une association ? (sinon envoyer une capture) |
| Responsive | Écrans Import, Opérations, Gestion, Tableaux de bord à 375 px et 320 px : rien ne dépasse |
| Libellés longs | Fluidité des cartes avec un libellé très long (1 ligne + « … ») |

### 4) Ensuite (quand tu peux, rien de bloquant)

- Refaire le **tour express** complet (§7) une dernière fois sur le **site en ligne** (Netlify), après publication.
- Les tests **🟡** reportés après la bêta (liste au §7, « Ce que tu peux reporter après la bêta »).
- ✅ **Fait le 24/12/2026** : lien Stripe au nouveau tarif (99,90 € / an), redirection `?payment=success&session_id={CHECKOUT_SESSION_ID}`, paiement réel validé.

---

## 1. À quoi sert ce document

Il te donne la liste des tests à faire **toi-même** avant d'inviter des testeurs, pour :
- vérifier que les parcours importants fonctionnent ;
- vérifier que les chiffres sont justes partout ;
- vérifier que les écrans sont compréhensibles ;
- noter les problèmes de façon claire, et savoir lesquels sont urgents.

---

## 2. Les 4 niveaux d'importance (pour classer un problème)

| Symbole | Nom | Ça veut dire quoi | Quand le corriger |
|---|---|---|---|
| 🔴 | **Bloquant** | On ne peut pas avancer, ou des données sont perdues, ou un chiffre est faux dans un document, ou on voit les données d'un autre compte | Tout de suite, avant de continuer |
| 🟠 | **Important** | Ça marche mal ou c'est trompeur, mais on peut se débrouiller autrement | Avant d'inviter les testeurs |
| 🟡 | **Gênant** | Petit souci qui agace, ou cas rare | Quand tu peux (liste de côté) |
| ⚪ | **Détail** | Faute d'orthographe, alignement, mot à changer | Quand tu peux (liste de côté) |

---

## 3. Quand peut-on dire que c'est prêt ?

- Tous les tests marqués 🔴 **Bloquant** ont été faits et sont OK.
- Il ne reste **aucun problème 🔴 Bloquant**.
- Il reste **au plus 3 problèmes 🟠 Importants**, et pour chacun tu sais comment faire autrement en attendant.
- Le parcours complet « créer un compte → importer un relevé → classer → tableau de bord → mes documents → exporter » fonctionne sur **Chrome, Safari (ordinateur) et Safari (iPhone)**.
- Aucun message d'erreur rouge dans la console du navigateur pendant les tests 🔴 (voir le lexique, §12).
- Tu as écrit la liste des problèmes connus que tu acceptes de laisser pour la bêta.

---

## 4. Ce que tu testes — et ce que tu ne testes pas

**À tester**
Créer un compte et se connecter · Les premiers pas · Les 6 types de structure (Association, Micro, Société/TPE, BNC, SCI, Copropriété) · Importer un relevé · Classer les opérations · L'onglet Opérations · Gestion des ventes et rapprochement · Tableaux de bord · Mes documents et les exports · Abonnement et limites · Aide et tutoriels · Installation sur l'écran d'accueil · Mode sombre · Mobile.

**À ne pas tester ici (plus tard ou à part)**
Les vrais paiements · les e-mails automatiques · les très gros fichiers (plus de 2 000 lignes) · l'accessibilité complète pour les personnes handicapées.

---

## 5. Avant de commencer

### 5.1 Sur quels appareils et navigateurs ?

| Où | À quel point c'est important | Pour quoi faire |
|---|---|---|
| Chrome sur ordinateur | Le principal | Tous les tests |
| Safari sur Mac | Important | Les tests 🔴 et un tour rapide |
| Firefox | Utile | Les tests 🔴 et un tour rapide |
| Chrome sur Android, ou une fenêtre étroite (375 px) sur ordinateur | Important | Les tests 🔴 et l'affichage mobile |
| Safari sur iPhone (si tu en as un) | Important | Un tour rapide |

### 5.2 Sur quelle version du site ?

- Pendant que tu travailles : le site lancé sur ton ordinateur (`npm run dev`).
- Pour vérifier la version publiée : le site en ligne (Netlify).
- **Note à chaque tour** la version testée (la date, ou le nom de la dernière modification enregistrée dans git).

### 5.3 Les comptes de test à créer (avec des e-mails à toi)

| Compte | Type | Sert à tester |
|---|---|---|
| `tito.test.free@…` | gratuit | la limite de 60 écritures, les exports bloqués |
| `tito.test.premium@…` | payant (ou ton compte administrateur) | les exports, plusieurs structures |
| `tito.test.asso@…` | gratuit | le type Association |
| un compte (ou une structure) pour chacun des autres types | gratuit | Micro, Société/TPE, BNC, SCI, Copropriété |
| ton compte administrateur | administrateur | accès illimité |

> ⚠️ **N'utilise jamais de vraies données** : pas de vrai IBAN, pas de vrai bulletin de paie, pas de vrai relevé bancaire. Invente des données.

### 5.4 Les fichiers d'exemple à préparer

| Nom du fichier | Ce qu'il contient | Ce que ça teste |
|---|---|---|
| `releve-standard.csv` | 25 lignes, dates françaises | un import normal |
| `releve-accents.csv` | des accents, ç, œ, apostrophes | les caractères spéciaux |
| `releve-libelles-longs.csv` | des libellés très longs, sans espace | l'affichage, le mobile |
| `releve-negatifs.csv` | des débits et des crédits | les montants négatifs |
| `releve-doublons.csv` | deux fois les mêmes lignes | les doublons |
| `releve-vide.csv` | juste les titres de colonnes | le cas d'erreur |
| `releve-200-lignes.csv` | 200 écritures | la limite de 60 en gratuit |
| `fichier-non-csv.txt` | du texte quelconque | le refus d'un mauvais fichier |
| `caisse-1a1.csv` | 4 lignes qui correspondent aux 4 lignes de la banque | le rapprochement simple |
| `caisse-1aN.csv` | 1 vente pour 3 encaissements | le rapprochement multiple |
| `caisse-ecarts.csv` | des écarts de 0,01 € et de 12 € | les écarts |
| `caisse-vide.csv` | aucune ligne correspondante | l'écran « tout est rapproché » |

---

## 6. Les tests, domaine par domaine

> Légende : 🔴 Bloquant · 🟠 Important · 🟡 Gênant · ⚪ Détail.
> Pour chaque test : **ce que tu fais** → **ce que tu dois voir**. Si tu vois autre chose, note un problème (§8).

### 6.1 Compte et connexion (8 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 1.1 | Je crée un compte avec un mot de passe correct | Le compte est créé, on arrive sur l'écran d'accueil | 🔴 |
| 1.2 | J'essaie des mots de passe trop simples (moins de 8 signes, sans majuscule, sans chiffre, sans symbole) | Un message clair explique ce qui manque, aucun compte n'est créé | 🟠 |
| 1.3 | Je réessaie avec un e-mail déjà utilisé | Un message dit que cet e-mail est déjà utilisé | 🟠 |
| 1.4 | Je me connecte puis je me déconnecte | Retour à l'écran de connexion ; plus aucune donnée n'est visible | 🔴 |
| 1.5 | Je clique sur « mot de passe oublié » | Je reçois l'e-mail, le lien fonctionne, je peux choisir un nouveau mot de passe | 🟠 |
| 1.6 | Je recharge la page en étant connecté | Je reste connecté, l'écran ne clignote pas longtemps | 🟠 |
| 1.7 | Je me trompe de mot de passe plusieurs fois | Message simple (qui ne dit pas si l'e-mail existe) ; après plusieurs essais, ça bloque un moment | 🟡 |
| 1.8 | Je coupe internet et j'essaie de me connecter | Un message clair, pas d'écran blanc ni de chargement sans fin | 🟡 |

### 6.2 Créer ses structures (8 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 2.1 | Je crée une structure de chaque type (Association, Micro, Société/TPE, BNC, SCI, Copropriété) | Les 6 se créent, et les écrans s'adaptent au type choisi | 🔴 |
| 2.2 | En compte gratuit, j'essaie de créer une 2ᵉ structure | C'est bloqué, avec un message et la fenêtre « Illimité » | 🟠 |
| 2.3 | En compte payant, je crée 2 structures | Ça marche, et je peux passer de l'une à l'autre | 🟠 |
| 2.4 | Je remplis la structure A (écritures, règles) puis je crée B | B n'affiche rien de ce qui appartient à A | 🔴 |
| 2.5 | Je passe plusieurs fois de A à B | Les chiffres et les listes suivent la bonne structure, sans mélange | 🔴 |
| 2.6 | Je supprime la structure A | Une confirmation est demandée ; la structure disparaît partout | 🔴 |
| 2.7 | Je me déconnecte puis je me reconnecte | Je retrouve mes structures et mes données à l'identique | 🔴 |
| 2.8 | J'ouvre tous les écrans d'une structure toute neuve (0 €) | Des zéros propres partout, jamais « NaN », « undefined » ou « null » | 🟠 |

### 6.3 Importer un relevé (11 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 3.1 | J'importe le fichier standard | Les lignes sont là, les compteurs sont justes | 🔴 |
| 3.2 | J'essaie un fichier avec des virgules, puis avec des points-virgules ; dates françaises puis 2026-10-05 | Les deux formats sont acceptés | 🟠 |
| 3.3 | J'importe le fichier avec accents | Les accents s'affichent correctement | 🟡 |
| 3.4 | En compte gratuit, j'importe le fichier de 200 lignes | Ça bloque au bon moment, avec un message clair et la fenêtre « Illimité » | 🔴 |
| 3.5 | J'importe le fichier vide | Un message clair, rien ne plante | 🟠 |
| 3.6 | J'essaie d'importer un fichier texte | Il est refusé proprement | 🟠 |
| 3.7 | J'importe le fichier avec débits et crédits | Tout est importé comme prévu, rien ne disparaît en silence | 🟠 |
| 3.8 | J'importe deux fois le même fichier | Pas de doublons en silence (un message, ou un tri) | 🔴 |
| 3.9 | Je supprime un import précis dans « Mes imports » | Seules les lignes de cet import disparaissent | 🟠 |
| 3.10 | J'importe le fichier aux libellés très longs | Rien ne dépasse de l'écran (ordinateur, mobile, mode sombre) | 🟡 |
| 3.11 | Je coupe internet pendant l'import | Un message d'erreur, et pas un import à moitié fait | 🟡 |

### 6.4 Classer les opérations (11 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 4.1 | J'ouvre l'onglet « À classer » après un import | Tito propose des catégories cohérentes avec le type de structure | 🔴 |
| 4.2 | Je valide une proposition | L'opération passe dans « Opérations » et les compteurs changent | 🔴 |
| 4.3 | Je change le compte d'une opération | Le choix est gardé, même après avoir rechargé la page | 🔴 |
| 4.4 | Je « ventile » une opération sur 2 ou 3 lignes | La somme reste juste au centime, la mention « Ventilé x/y » apparaît | 🟠 |
| 4.5 | Je crée une règle depuis l'onglet Opérations | La règle apparaît dans « Règles apprises » et s'applique aux opérations similaires | 🟠 |
| 4.6 | Je clique sur « Laisser Tito analyser » | Ça progresse et ça se termine proprement, même si le réseau coupe | 🟠 |
| 4.7 | Je clique sur « Faire confiance à Tito et tout valider » | Toutes les opérations reconnues sont validées, un message confirme | 🟠 |
| 4.8 | Je clique sur « Annuler » | La dernière action est annulée | 🟡 |
| 4.9 | J'ouvre « À classer » lorsqu'il n'y a rien | Un message clair, pas de zone vide | 🟡 |
| 4.10 | Je supprime une opération (icône corbeille sur la carte) | Une confirmation est demandée ; l'opération disparaît ; « Annuler la dernière action » la remet | 🟠 |
| 4.11 | Je valide une opération d'un « lot » (ex. REMISE EUROPRELEVEMENT) parmi d'autres lots du même libellé mais de montants différents | La fenêtre « opérations similaires » propose les autres lots ; je peux tout valider au même compte en un clic | 🟠 |

### 6.5 Onglet Opérations (7 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 5.1 | J'ouvre l'onglet Opérations | Chaque ligne montre : le statut, le nom de la catégorie **et le numéro de compte** dans une petite étiquette, la date, le libellé, le montant | 🔴 |
| 5.2 | Je filtre par compte | La liste et les compteurs suivent | 🟠 |
| 5.3 | Je trie par date, par montant, ou « regrouper par compte » | L'ordre est respecté, même après rechargement | 🟠 |
| 5.4 | Je cherche un mot, un montant, un numéro de compte | Les résultats sont justes ; s'il n'y en a pas, un message le dit | 🟠 |
| 5.5 | Je modifie le compte d'une opération | La modification est immédiate et conservée | 🔴 |
| 5.6 | J'ouvre « Règles apprises » depuis cet onglet | La fenêtre s'ouvre bien sur la liste des règles | 🟠 |
| 5.7 | Je regarde l'en-tête de la page **Opérations** | Une pastille indique le nombre **total d'opérations classées** (ex. « 225 opérations »), complétée par « · N à classer » s'il en reste et par « · N affichées » quand un filtre ou une recherche est actif | 🟡 |

### 6.6 Gestion des ventes et rapprochement (14 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 6.1 | J'ouvre « Gestion » sur les 6 types de structure | Le bloc ventes est disponible pour Association, Société/TPE et Micro ; absent ou adapté ailleurs | 🟠 |
| 6.2 | Je crée un dossier de vente | Le dossier apparaît et on peut le sélectionner | 🟠 |
| 6.3 | J'ajoute une vente ou un achat | La ligne s'ajoute et les totaux se recalculent | 🔴 |
| 6.4 | J'importe le fichier `caisse-1a1.csv` | Le fichier est affiché (étiquette bleue), et les paires sont proposées | 🔴 |
| 6.5 | Je regarde le rapprochement simple | Les lignes sont face à face, « Écart 0,00 € » | 🔴 |
| 6.6 | J'importe `caisse-1aN.csv` | Plusieurs lignes du fichier face à une ligne de la banque | 🟠 |
| 6.7 | J'importe `caisse-ecarts.csv` | L'écart s'affiche en orange et la validation est expliquée | 🟠 |
| 6.8 | Je clique sur « Valider » | Le statut passe à « Validé », le compteur change, et ça reste après rechargement | 🔴 |
| 6.9 | Je clique sur « Modifier » | Je peux choisir une autre ligne du fichier, sans casser le reste | 🟠 |
| 6.10 | Je relie deux lignes à la main (clic puis clic, ou glisser-déposer) | La liaison est créée et les lignes quittent « non rapprochés » | 🟠 |
| 6.11 | Je regarde la présentation du face-à-face | À gauche « Dans Tito » (violet), à droite « Votre fichier » (bleu), lisible en clair, en sombre et sur mobile | 🟠 |
| 6.12 | Je regarde les deux colonnes « non rapprochés » | Les titres et les compteurs sont corrects | 🟠 |
| 6.13 | Je clique sur « Exporter le bilan CSV » | Le fichier se télécharge et les totaux sont les mêmes que dans l'appli | 🟠 |
| 6.14 | J'ouvre un dossier vide | Un message clair, pas de bloc vide | 🟡 |

### 6.7 Tableaux de bord (7 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 7.1 | J'ouvre le tableau de bord sur les 6 types de structure | Chaque type a son tableau de bord adapté | 🔴 |
| 7.2 | En Micro, je change de régime (12,4 % / 21,4 % / 25,8 %) | Les jauges, le calcul rapide (CA − Frais − URSSAF = Net), « Mes documents » et « Radar des échéances » affichent **tous le même taux et le même plafond** | 🔴 |
| 7.3 | Je mets le chiffre d'affaires autour de 79 %, 80 %, 99 %, 100 % des seuils | La couleur du dôme est cohérente (vert, orange, rouge) | 🟠 |
| 7.4 | Je clique sur les dômes de statut | Ça m'emmène au bon endroit | 🟡 |
| 7.5 | Je compare les chiffres : tableau de bord, calcul rapide, « Mes documents », export | Les montants sont identiques au centime | 🔴 |
| 7.6 | Je regarde les dernières écritures | Dates, libellés et montants corrects, pas de doublon | 🟠 |
| 7.7 | J'ouvre un tableau de bord avec 0 € | Des zéros propres, jamais « NaN » | 🟠 |

### 6.8 Mes documents (17 tests)

**Ce que chaque structure doit proposer** dans « Mes documents » :

| Structure | Documents proposés |
|---|---|
| Micro-entreprise | Livre des recettes · Registre des achats (« obligatoire si vente de marchandises ») · Récapitulatif pour ma déclaration Urssaf |
| Profession libérale (BNC) | Livre-journal recettes et dépenses · Registre des immobilisations · Synthèse 2035 · FEC |
| Société / TPE | FEC · Livre-journal · Grand-livre · Balance · Bilan · Compte de résultat · Annexe · + 2 cartes de renvoi : **Liasse fiscale** et **TVA** (bouton « Ouvrir impots.gouv.fr ») |
| SCI | Loyers & dépenses locatives · Synthèse 2072 · Approbation des comptes en AG |
| Copropriété | Livre-journal · Grand-livre · Balance · Arrêté des comptes · Annexes · Budget prévisionnel |
| Association | Livre-journal · Grand-livre · Balance · Bilan · Compte de résultat · Annexe · PV d'assemblée générale · FEC (option) |

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 8.1 | J'ouvre « Mes documents » sur chacun des 6 types de structure | La liste correspond au tableau ci-dessus : **aucun FEC ni « Code de commerce » pour une SCI, une copropriété ou une association** ; aucun bilan pour une micro | 🟠 |
| 8.2 | En Micro, je regarde le bloc statut (CA encaissé + 2 dômes) | Les pourcentages, les seuils et les couleurs sont justes | 🟠 |
| 8.3 | Sur chaque document, je clique sur « Voir » | Le titre correspond au document cliqué et l'aperçu respecte la checklist ci-dessous | 🟠 |
| 8.4 | Je lis la petite étiquette de chaque document (la référence légale) | Elle est cohérente avec la structure (ex. SCI : 2072-S ; association : ANC 2018-06 ; copropriété : loi 1965 / décret 67-223) | 🟡 |
| 8.5 | Société / TPE : je clique sur « Ouvrir impots.gouv.fr » (liasse fiscale, TVA) | Un nouvel onglet s'ouvre sur impots.gouv.fr ; aucun fichier n'est fabriqué | 🟡 |
| 8.6 | En compte gratuit, je clique sur « Exporter » | La fenêtre « Illimité » s'ouvre, aucun fichier n'est téléchargé | 🟠 |
| 8.7 | En compte payant, je télécharge chaque document de chaque structure | Le fichier n'est pas vide ; les titres, dates et montants sont lisibles et justes | 🔴 |
| 8.8 | J'ouvre le fichier **FEC** dans un tableur | **18 colonnes** avec l'en-tête officiel (`JournalCode` … `Debit` ; `Credit`), 2 lignes équilibrées par opération, aucun point-virgule en trop dans les libellés | 🔴 |
| 8.9 | Je change l'exercice (ex. 2024) puis je télécharge un document | Le nom du fichier se termine par la date de clôture de l'exercice (`…_20241231.csv`) ; le FEC suit le modèle `123456789FEC20241231.csv` | 🟠 |
| 8.10 | Dans « Import », je laisse **volontairement** 2 ou 3 opérations non classées (« À classer » > 0), puis j'ouvre « Mes documents » | En haut de la liste des documents, un **bandeau ambré** (icône ⚠) dit « N opérations encore à classer », avec un bouton **orange « Classer »** | 🟠 |
| 8.11 | Pendant que ces opérations sont non classées, je clique sur « Voir » d'un document (journal, livre des recettes, ou le **FEC** : 18 colonnes) | Les opérations non classées y figurent en **compte 471 « Opérations à classer (compte d'attente) »** (colonne CompteNum pour le FEC) | 🟠 |
| 8.12 | Je classe ces opérations (bouton « Classer » du bandeau ou onglet Import) puis je rouvre le document | Le bandeau a disparu, les lignes sont passées sur les **bons comptes** et le compte 471 n'apparaît plus | 🟠 |
| 8.13 | Je clique sur « Archive complète (ZIP 10 ans) » (bouton placé **à gauche** sous la liste des documents) | Un fichier ZIP se télécharge avec le FEC, les registres, l'historique bancaire et un fichier `LISEZ_MOI_ARCHIVE_LEGALE.txt` | 🟠 |
| 8.14 | Je change les dates de début et de fin | Les documents, les totaux et les noms de fichiers se recalculent sur la période | 🟠 |
| 8.15 | Avec **0 opération à classer**, je note sur le tableau de bord le CA encaissé, les frais et le net (calcul rapide CA − Frais − URSSAF), puis j'ouvre le journal (ou le livre des recettes) dans « Mes documents » | Les totaux en bas du document (Recettes / Dépenses) et le CA du bandeau « Mes documents » sont **identiques au centime** à ceux du tableau de bord | 🔴 |
| 8.16 | Association : j'ouvre « PV d'assemblée générale ». Micro : j'ouvre « Radar des échéances » | Le PV est lisible et son résultat correspond au bilan ; en micro, **taux et plafonds identiques** entre « Mes documents » et « Radar des échéances » | 🟡 |
| 8.17 | Je clique sur « Voir » d'un document **FEC** | Un aperçu dédié s'ouvre avec les **18 colonnes** de l'export (JournalCode … Debit, Credit), tableau défilable horizontalement, compteur de lignes affiché (aperçu limité à 400 lignes, l'export contient tout) | 🟠 |

**Checklist de l'aperçu (« Voir ») — ce que tu contrôles exactement (pour 8.3 et 8.7)**

1. **Le titre** affiché est bien celui du document cliqué (ex. « Livre-journal associatif », pas « Grand-livre »).
2. **Les colonnes** attendues sont présentes (ex. journal : Date, N° Pièce, Compte, Libellé, Débit, Crédit ; livre des recettes : N° Ordre, Date, Référence, Client, Nature, Mode, Montant).
3. **Les totaux** en bas de tableau = somme des lignes (au centime).
4. **Les formats** : dates en JJ/MM/AAAA, montants avec 2 décimales et le signe correct (+ / −).
5. **La période** choisie en haut est respectée : changer la date de début ou de fin change l'aperçu (et le nom du fichier exporté).
6. **Le cas vide** : un document sans opération affiche un message clair — jamais de tableau cassé, de « NaN » ni de « undefined ».
7. **Le « Voir » se referme** quand on reclique (« Masquer »), sans perdre la sélection.

### 6.9 Abonnement et limites (13 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 9.1 | En compte gratuit, je dépasse 60 écritures | Ça bloque au bon moment, avec un message clair et la fenêtre « Illimité » | 🔴 |
| 9.2 | J'ouvre puis je ferme la fenêtre « Illimité » | Elle est lisible et se ferme sans rien casser | 🟠 |
| 9.3 | Je paie sur Stripe puis je reviens sur Tito (lien de retour avec `session_id`) | Page plein écran « Vérification de votre paiement… » puis « **Paiement confirmé — 99,90 € encaissés** » (texte seul, sans icône) et bouton « Accéder à Tito » ; le compte passe en Illimité. Si je ne reviens pas sur le site, la confirmation arrive quand même par le webhook Stripe (voir 9.8) | ✅ validé le 24/12/2026 |
| 9.4 | J'ouvre la fenêtre de résiliation | Le parcours est clair et le statut se met à jour | 🟡 |
| 9.5 | Je me connecte avec mon compte administrateur | J'ai accès à tout (exports, plusieurs structures) | 🟡 |
| 9.6 | J'ouvre la modale « Débloquez la gestion illimitée » (et le menu du compte dans le header) | Prix affiché : **9,99 € / mois**, « Facturé en une seule fois **99,90 € / an TTC** (2 mois offerts) » ; CTA « Activer la formule Annuelle (99,90 € / an) » ; mention Klarna ~33,30 € en 3x / ~24,98 € en 4x ; le menu du compte annonce 9,99 € | 🟠 |
| 9.7 | Je fais un paiement réel puis je demande un **remboursement** dans Stripe | Le remboursement révoque l'accès Illimité (retour en formule gratuite) même sans revenir sur Tito : webhook `charge.refunded` ou `charge.refund.updated` → 200 OK, puis `plan: "free"` et `subscriptionStatus: "refunded"` dans Firebase | ✅ validé le 24/12/2026 |
| 9.8 | Je rembourse un paiement **sans rouvrir Tito** (je reste dans Stripe) | Stripe → Workbench → Webhooks → Tito → « Événements envoyés » : `charge.refund.updated` (et/ou `charge.refunded`) en **200 OK** ; puis dans Firebase `users/{uid}` : `plan: "free"`, `subscriptionStatus: "refunded"` — sans avoir ouvert le site | 🔴 |
| 9.9 | Stripe → Abonnements → **Annuler l'abonnement** (sans rembourser) | `customer.subscription.deleted` en **200 OK** dans « Événements envoyés » ; après rafraîchissement de Tito, le compte est en formule gratuite | 🔴 |
| 9.10 | Je fais un **remboursement partiel** (ex. 10 € sur 99,90 €) | Le compte est révoqué aussi (choix simple : tout remboursement révoque l'accès) — à confirmer que c'est le comportement voulu | 🟠 |
| 9.11 | Sur un compte gratuit, j'ouvre `https://app.tito-gestion.com/?payment=success` (sans `session_id`) | Rien ne s'active : le compte reste gratuit (l'ancienne activation par la seule URL est supprimée) | 🔴 |
| 9.12 | Paiement avec **Klarna** (si utilisé), puis remboursement | Le paiement active Illimité ; le remboursement révoque. Si Stripe n'envoie que `refund.updated` pour Klarna : cocher `refund.updated` dans la destination Tito et me le dire (1 ligne à ajouter dans le webhook) | 🟠 |
| 9.13 | Carte **refusée** / impayé au renouvellement (difficile à provoquer en réel) | `invoice.payment_failed` en 200 → `subscriptionStatus: "past_due"`, l'accès reste actif (tolérance) ; puis si l'abonnement finit `canceled`/`unpaid` → compte en gratuit | 🟡 |

### 6.10 Accueil et aide (5 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 10.1 | Je me connecte pour la première fois | L'écran d'accueil est clair et je peux créer ma structure | 🔴 |
| 10.2 | Je lance la visite guidée | Les étapes s'enchaînent et je peux quitter à tout moment | 🟡 |
| 10.3 | J'ouvre puis je ferme le glossaire, l'aide, les vidéos, le chat | Tout s'ouvre et se ferme, la touche Échap fonctionne | 🟡 |
| 10.4 | Je ferme la fenêtre de bienvenue | Elle ne revient pas à chaque chargement | 🟡 |
| 10.5 | Sur le hub d'accueil, je compte les cartes puis je clique sur **« Questions »** | Il y a bien **6 cartes** (Tableau de bord, Importer un relevé CSV, Opérations classées, Gérer les opérations, Exporter les documents, Questions) ; « Questions » ouvre le chat Tito | 🟡 |

### 6.11 Confort : mobile, sombre, clavier, vitesse (7 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 11.1 | Je regarde les écrans sur mobile (375 px et 320 px) : import, opérations, gestion, tableaux de bord | Rien ne dépasse à droite, les textes restent lisibles | 🟠 |
| 11.2 | Je passe tous les écrans importants en mode sombre (bouton lune) | Les textes et les dômes restent lisibles | 🟠 |
| 11.3 | J'utilise le clavier (Tab pour avancer, Échap pour fermer) dans les fenêtres | On voit où on est, Échap ferme, on ne reste pas coincé | 🟡 |
| 11.4 | J'ouvre la console du navigateur (touche F12, onglet « Console ») pendant les tests 🔴 | Aucune erreur rouge (sauf messages de réseau normaux) | 🔴 |
| 11.5 | J'installe le site sur l'écran d'accueil (ordinateur ou téléphone) | L'installation marche et l'appli se lance | 🟡 |
| 11.6 | Je coupe internet puis je navigue | Un message clair, pas de perte de données | 🟡 |
| 11.7 | J'importe 200 lignes puis je navigue | Ça reste réactif (moins d'une seconde par écran), pas de blocage | 🟡 |

### 6.12 Données et sécurité (5 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 12.1 | Avec le compte B, j'essaie de voir les données du compte A | Rien n'est visible ni accessible | 🔴 |
| 12.2 | Je modifie un compte dans deux onglets, puis je recharge la page | Aucune perte en silence | 🟠 |
| 12.3 | Je vide un relevé, je supprime une structure | Une confirmation est demandée (ou l'action est expliquée) | 🟠 |
| 12.4 | Je vérifie qu'aucune clé secrète n'est visible dans le code publié | Aucune clé privée (les clés Firebase publiques sont normales) | 🟠 |
| 12.5 | Je vérifie qu'aucune vraie donnée n'a servi aux tests | Aucune donnée personnelle réelle | 🟠 |

### 6.13 Notifications Tito — plus de toast (5 tests)

| N° | Ce que je fais | Ce que je dois voir | Importance |
|---|---|---|---|
| 13.1 | Je valide une opération, un import ou un export | Une **pastille colorée** apparaît dans le panneau Tito (plus de bandeau bleu en bas de l'écran) | 🟠 |
| 13.2 | Je ferme le panneau et je regarde l'avatar Tito | Le **badge** affiche le nombre de notifications non lues (ou « ! » s'il y a un doublon) ; il disparaît quand je rouvre le panneau | 🟠 |
| 13.3 | J'ouvre le panneau puis je clique sur l'icône « agrandir » | Le panneau passe en grand et affiche toutes les notifications (avec « Tout effacer » et « Voir les N notifications ») | 🟡 |
| 13.4 | Je clique sur l'icône goutte et je baisse le curseur d'opacité | Le panneau devient semi-transparent, on peut travailler derrière ; le réglage est conservé après rechargement de la page | 🟡 |
| 13.5 | Je clique sur le « x » d'une pastille puis sur un bouton annulable | La pastille disparaît seule ; les autres restent ; une confirmation (boîte centrée) reste demandée pour les actions destructives | 🟡 |

---

## 7. Comment organiser tes tests (en 3 tours)

> **Pour la bêta, le Tour 1 suffit** (≈ 21 tests, 2–3 h). Si tu as encore moins de temps, fais le **tour express** ci-dessous (26 tests en ≈ 1 h 30). Les Tours 2 et 3 peuvent se faire **en parallèle de la bêta**, sur les retours des testeurs.

### Tour express — 1 h 30 (à faire en premier, en un seul passage)

Tu ne testes pas « domaine par domaine » : tu suis **un seul parcours**, écran par écran, et chaque étape couvre plusieurs tests du §6.

| Étape | Ce que tu fais en une fois | Tests couverts | Durée |
|---|---|---|---|
| 1. Compte | Créer un compte, se déconnecter, se reconnecter | 1.1, 1.4 | 5 min |
| 2. Structures | Créer les 6 types, passer de l'une à l'autre, en supprimer une | 2.1, 2.4, 2.5, 2.6, 2.7 | 15 min |
| 3. Import | Importer le fichier standard **deux fois de suite**, puis le fichier 200 lignes en compte gratuit | 3.1, 3.4, 3.8 | 10 min |
| 4. Classer | Valider une proposition, changer un compte, créer une règle | 4.1, 4.2, 4.3, 4.5 | 10 min |
| 5. Opérations | Vérifier l'étiquette compte, modifier un compte | 5.1, 5.5 | 5 min |
| 6. Ventes | Sur **une seule** structure (Société/TPE) : dossier, vente, `caisse-1a1.csv`, valider | 6.3, 6.4, 6.5, 6.8 | 15 min |
| 7. Chiffres | Comparer tableau de bord, calcul rapide et « Mes documents » ; changer le régime micro | 7.1, 7.2, 7.5 | 10 min |
| 8. Mes documents | Ouvrir les 6 structures ; « Voir » sur un document ; exporter un document par structure ; ouvrir le FEC ; laisser 2 opérations à classer | 8.1, 8.3, 8.7, 8.8, 8.9, 8.10, 8.11, 8.13, 8.15 | 20 min |
| 9. Limites | Compte gratuit : cliquer sur un export (fenêtre « Illimité ») ; compte payant : exporter | 8.6, 9.1 | 5 min |
| 10. Finitions | Garder F12 (Console) ouvert pendant les étapes 3 à 8 ; un écran en 375 px | 11.4, 11.1 (sur 1 écran) | 5 min |

**Total : 26 tests sur 100, en ≈ 1 h 30** (au lieu de 1 à 2 jours pour les 3 tours).

**Les 4 raccourcis qui font gagner le plus de temps**
- **Réutilise tes données** : une structure par type, un seul import, 2 règles — tu t'en sers pour tous les tests.
- **Teste par écran, pas par domaine** : le tableau ci-dessus suit un seul parcours (import → classer → opérations → chiffres → documents).
- **Échantillonne les structures** : 3 à fond (Micro, Association, Société/TPE) + les 3 autres en « fumée » (ouvrir l'écran, vérifier la liste des documents, exporter un document).
- **Ne reteste en priorité que ce qui a changé** depuis tes derniers tests : « Mes documents » et ses exports, les taux micro, le nommage des fichiers, le compte 471, les libellés (renommage).

### Tour 1 — L'essentiel (2 à 3 heures)
- **But** : vérifier que rien n'est cassé sur les bases.
- **Tests** : 1.1, 1.4 ; 2.1, 2.4, 2.5, 2.6 ; 3.1, 3.8 ; 4.1, 4.2 ; 5.1 ; 6.4, 6.5, 6.8 ; 7.1, 7.2, 7.5 ; 8.1, 8.7, 8.8, 8.15 ; 11.4.
- **Où** : Chrome sur ordinateur, thème clair, un compte gratuit et un compte payant.
- **À la fin** : tous les tests 🔴 sont OK. Tout 🔴 trouvé est corrigé **avant** le tour 2.

### Tour 2 — Tout le reste (4 à 6 heures)
- **But** : couvrir tous les tests 🔴 et 🟠 sur les 6 types de structure.
- **Tests** : tous les 🔴 et 🟠 du §6.
- **Où** : les 6 types de structure, Chrome + Safari + Firefox sur ordinateur, mobile 375 px, mode sombre.
- **À la fin** : les 🟠 sont corrigés, ou acceptés avec une solution de contournement écrite.

### Tour 3 — Finitions et gel (2 à 3 heures)
- **But** : verrouiller avant la bêta.
- **Tests** : les 🟡, les cas d'erreur, le réseau coupé, puis **refaire tous les 🔴** après les corrections, et vérifier sur **le site en ligne**.
- **À la fin** : liste des problèmes connus acceptés + décision **feu vert / feu rouge** + version figée (note la date ou le nom de la dernière modification dans git).

### Ce que tu peux reporter après la bêta

Les tests 🟡 (gênants mais non bloquants) et quelques cas limites — **sauf s'ils touchent l'argent, les données ou la sécurité**. Note-les dans « problèmes connus acceptés » et teste-les en parallèle de la bêta :

- 1.7, 1.8 — messages de mot de passe, connexion hors ligne
- 3.3, 3.10, 3.11 — accents, libellés très longs, coupure réseau pendant l'import
- 4.8, 4.9 — bouton « Annuler », « À classer » quand il n'y a rien
- 6.14 — dossier de vente vide
- 8.4, 8.5, 8.16 — étiquettes légales, cartes de renvoi (liasse/TVA), PV et Radar
- 10.2 à 10.4 — visite guidée, aide, vidéos, fenêtre de bienvenue
- 11.2, 11.3, 11.5, 11.6, 11.7 — mode sombre fin, clavier, installation, hors ligne, performance
- 12.2, 12.4, 12.5 — deux onglets, clés publiées, données réelles

> Conseil : garde toujours le même ordre. Ainsi, tu compares ce qui est comparable d'un tour à l'autre.

---

## 8. Comment noter un problème (modèle simple à copier)

```
Titre       : [Écran] Ce qui ne va pas — ex. [Gestion] « Valider » ne reste pas après rechargement
Importance  : 🔴 Bloquant / 🟠 Important / 🟡 Gênant / ⚪ Détail
Où          : navigateur + version · ordinateur ou téléphone · taille d'écran · clair ou sombre · adresse de la page
Compte      : gratuit / payant / administrateur (jamais de vrai identifiant)
Structure   : type (Micro, Association…) + nom inventé
Avant       : ce que tu venais de faire
Étapes      : 1. … 2. … 3. …
Je m'attendais à : …
J'ai obtenu : …
Ça arrive souvent ? : à chaque fois · 3 fois sur 5 · rarement
Preuves     : capture d'écran ou petite vidéo · copie de la console (F12) si message rouge
Solution de contournement : (si tu en as trouvé une)
Notes       : ton ressenti, ce qui t'a gêné
```

---

## 9. Tableau de suivi (à copier dans un tableur)

| N° | Écran | Test | Résultat | Importance | Problème n° | Version |
|---|---|---|---|---|---|---|
| 1.1 | Compte | Inscription | OK | — | — | v1 (date) |
| … | | | à faire / OK / KO / Bloqué / Sans objet | | | |

Résultats possibles : `à faire` · `OK` · `KO` (problème trouvé) · `Bloqué` (impossible de tester) · `Sans objet`.

---

## 10. Les pièges à surveiller chez Tito

- **Le régime micro doit se voir partout** : quand tu changes de régime (12,4 % / 21,4 % / 25,8 %), les jauges, le calcul rapide « CA − Frais − URSSAF = Net », « Mes documents » et « Radar des échéances » doivent tous changer. (C'est déjà arrivé que ça ne suive pas.)
- **Les bons documents pour la bonne structure** : une SCI ne doit jamais voir de FEC ni de « Code de commerce » ; une association non plus ; une micro ne doit pas voir de bilan ni de FEC. Si un document ne correspond pas à la structure, c'est un problème 🟠.
- **Les opérations non classées** : elles ne doivent jamais disparaître des documents — elles apparaissent en compte d'attente **471** et un bandeau orange prévient combien il en reste.
- **Le FEC** : ouvre-le de temps en temps dans un tableur. Il doit avoir **18 colonnes**, un en-tête officiel, des lignes équilibrées, et aucun libellé ne doit casser les colonnes.
- **Le nom des fichiers** : il doit porter la date de clôture de l'exercice choisi, pas l'année du jour.
- **Les chiffres doivent être les mêmes partout** : compare le tableau de bord, le calcul rapide, « Mes documents » et l'export — au centime près.
- **Les arrondis et les signes** : + et −, virgule décimale, dates au format français.
- **Les libellés très longs** et les caractères spéciaux (accents, apostrophes) dans les fichiers.
- **Les actions qui effacent** : vider un relevé, supprimer une structure — une confirmation est-elle demandée ?
- **Plusieurs structures** : risque de mélange (écritures, règles, solde de départ).
- **Après déconnexion / reconnexion**, ou avec deux onglets ouverts : rien ne doit disparaître en silence.
- **Le mode sombre** : les dômes, les étiquettes et les tableaux doivent rester lisibles.
- **Les limites du compte** : un accès payant inattendu, ou un blocage au mauvais moment.
- **Les écrans vides** : jamais « NaN », « undefined » ni « null ».
- **Une fonction par type de structure** : ce qui est pensé pour Micro ne doit pas apparaître là où ça n'a pas de sens (et inversement).

---

## 11. Avant d'inviter les testeurs (liste à cocher)

- [ ] Version figée (et notée : la date, ou le nom de la dernière modification dans git)
- [ ] Tous les problèmes 🔴 et 🟠 corrigés ; **liste des problèmes connus acceptés** écrite
- [ ] Comptes de test prêts et fichiers d'exemple prêts
- [ ] Petite mission de 15 minutes écrite pour le testeur (l'observer, ne pas lui souffler la réponse)
- [ ] Un endroit où recevoir les retours (formulaire ou e-mail) + rappel : **pas de vraies données**
- [ ] Le site en ligne est à jour, et les tests 🔴 refaits dessus
- [ ] Une grille pour noter : ce qui a bloqué, ce qui a été compris, ce qui a été contourné, le temps passé

---

## 12. Petit lexique

| Mot | Ce que ça veut dire |
|---|---|
| **Navigateur** | Le programme qui affiche le site : Chrome, Safari, Firefox. |
| **Console (F12)** | Un outil caché du navigateur qui montre les erreurs. Sur ordinateur : touche F12, puis l'onglet « Console ». Un message rouge = quelque chose a cassé. |
| **Recharger la page** | Appuyer sur F5, ou le bouton rond du navigateur. |
| **CSV** | Un fichier de tableau simple (export Excel, banque, HelloAsso…). |
| **Structure** | Ce que tu gères dans Tito : une association, une micro-entreprise, une SCI… |
| **Écriture / opération** | Une ligne du relevé : une recette ou une dépense. |
| **Rapprochement** | Comparer une ligne de la banque (dans Tito) avec une ligne de ton fichier (caisse / factures). |
| **Compte gratuit / payant / administrateur** | Gratuit = limité à 60 écritures ; payant = « Illimité » ; administrateur = ton compte à toi, qui a accès à tout. |
| **Mode sombre** | L'affichage foncé (bouton lune en haut à droite). |
| **Mobile (375 px)** | La largeur d'un petit téléphone. Sur ordinateur : réduis la fenêtre, ou F12 → l'icône téléphone. |

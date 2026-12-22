# Retours de tests & Liste des correctifs (TITO)

> Statut au 21 décembre 2026 — build validé (0 warning).

## 🎨 UI / UX & Mode Clair
- [x] Revoir l’UI de la modale de suppression en mode clair.
  → thème clair ajouté (`DeleteStructureModal`).
- [x] Enlever la diffusion des ronds en couleurs ? Revoir l’UI des bleus dans **gestion micro**.
  → halos extérieurs des dômes supprimés (ombres internes conservées) ; chiffres des dômes de régime réduits pour respirer.
- [x] La modale de ventilation est en mode sombre quand on est en mode clair.
  → couleurs en dur remplacées par les variables de thème (ventilation + modale d’attribution).
- [x] Mauvais fichier bien reconnu, mais l’affichage dans le coin en bas à droite est furtif. Peut-être déplacer la modale au centre de l’écran.
  → toast centré en bas, 5 s, icône succès/alerte/info.
- [x] **Validation d'une opération :** […] il faut trouver un système pour que la validation soit plus factuelle pour l'utilisateur.
  → toast détaillé : `✓ « libellé » classée au compte 606 — Fournitures` (et `✓ N opérations classées au compte …`).
- [x] Il n’y a pas de bouton **« annuler »** ?!
  → bouton « Annuler la dernière action » (libellé explicite), déjà présent mais peu visible.

## 🐛 Bugs fonctionnels
- [x] La suppression d’une structure ne fonctionne pas.
  → `Header.svelte` passait l’id au lieu de l’objet structure à la modale.
- [x] Le blocage à 60 écritures ne fonctionne pas.
  → pas un bug : les comptes de test étaient premium/admin. La limite fonctionne (confirmé).
- [x] En compte gratuit, la création de la deuxième structure est malheureusement possible.
  → contrôle ajouté (1 structure max en gratuit) dans `OnboardingModal` + `WelcomeScreen`.
- [x] **Onglet "Opération" :** la modification d’un compte n’entraîne pas la suggestion de faire pareil sur les autres opérations qui ont le même libellé (ça fonctionne pourtant dans l’onglet **« importer csv »**).
  → la recherche des opérations similaires porte désormais sur toutes les opérations de la structure (classées ou non).
- [x] **Mot de passe oublié** est manquant, rien ne s’affiche.
  → lien « Mot de passe oublié ? » ajouté sur l’écran de connexion (envoi de l’e-mail + confirmation).
- [x] Problème d’importation du fichier caisse/facture : le fichier est reconnu globalement, pas ligne par ligne.
  → agrégation automatique repoussée de 30 à 500 lignes (rapprochement ligne par ligne en dessous).
- [x] **Micro (CA à 226 805,81) :** pas d’alerte, voyant vumètre en vert. Dans *Obligations*, les voyants sont bien en rouge.
  → bandeau d’alerte seuils (dès 80 %) sur le tableau de bord + jauge « CA Encaissé » qui passe en ambre/rouge.

## 🤖 Modales & Suggestions TITO
- [x] La modale de TITO doit confirmer la suppression et toutes les actions menées par l'utilisateur.
  → rôles séparés : **toast** = retour d’action, **boîte de confirmation** (`ConfirmDialog`) pour les suppressions, **bulle Tito** = guide de l’écran.
- [x] Les modales TITO ne correspondent pas toujours à ce qui se passe (problème déjà cité).
  → message dédié pour l’écran Opérations, titre « Import & attribution » aligné sur l’écran, bouton d’action masqué quand il pointe vers l’écran courant, textes de guide condensés (1 phrase par écran).
- [x] Dans la modale **« attribuer un compte comptable »**, dans la suggestion TITO, on doit voir le **numéro de compte suggéré**, pas seulement la catégorie.
  → étiquette du code compte ajoutée dans la suggestion.

## 🌐 Réseau & Hors connexion
- [x] Hors connexion : affichage de `Firebase: Error (auth/network-request-failed)`.
  → message convivial (« Pas de connexion internet… ») sur l’écran de connexion.
- [x] Internet coupé lors d'un import : `failed to fetch` s’affiche.
  → erreurs réseau de l’analyse IA traduites en message lisible.

## ✨ Onboarding & Nouvelles fonctionnalités
- [x] La visite guidée n’existe pas, il faut la créer.
  → cibles du tour corrigées (`tour-dashboard`, `tour-categorize`, `tour-operations`, `tour-activity`, `tour-books`), étape Opérations ajoutée, repli si cible absente.
- [x] **Question produit :** Onboarding sur Tito, modale qui demande la création de compte. Est-ce qu’on la maintient pour le test gratuit ?
  → **oui** : c’est le seul endroit où l’on choisit le type de structure (6 profils + SIRET).
- [x] Prévoir une feature pour retrouver les opérations ventilées et les modifier si besoin.
  → filtre « Ventilées (N) » dans l’onglet Opérations + « Modifier la ventilation » (ré-ouvre le groupe prérempli et le remplace à la validation).

## ✅ Validé / OK
- [x] **Créer un compte :** même adresse bien prise en compte, mot de passe bien pris en compte avec check de ce qui manque.

---

## 📌 Rôles des messages (décision)
- **Toast bleu foncé** (centré en bas, ~5 s, icône ✅/⚠️/ℹ️) = retour d’action (confirmation, erreur, conséquence).
- **Boîte de confirmation** (centrée, bouton rouge) = actions destructives (vider un relevé, supprimer un import/dossier, réinitialiser les adhérents, supprimer une structure).
- **Bulle Tito** (avatar, chip « Tito · guide de l’écran ») = guide contextuel : 1 phrase + 1 action suivante + diagnostic.

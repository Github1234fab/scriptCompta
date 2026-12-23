# Recette & Retours de test — Tito

- **Statut global :** En cours de recette
- **Périmètre testé :** Auth, multi-structures, import CSV, rapprochement, URSSAF, exports, responsive

---

## Validé (OK)

- [x] **Compte & session :** Création, déconnexion et reconnexion fonctionnelles.
- [x] **Multi-structures :** 6 types de structures, bascule de l'une à l'autre OK, cloisonnement des données OK.
- [x] **Limite gratuit :** Les imports de 200 lignes sont bien rejetés (limite 60 lignes).
- [x] **Encodage :** Accents, `ç`, `œ` et apostrophes acceptés.
- [x] **Couleurs relevés :** Montants positifs en vert, négatifs en rouge.
- [x] **CSV vide :** Bien détecté et géré.
- [x] **Catégorisation :** Validation de proposition, changement de compte et création de règle OK.
- [x] **URSSAF :** Les taux modifient bien les vumètres et les calculs.
- [x] **Passage illimité :** Fonctionnel.

---

## Bugs, limites & points à vérifier

- [ ] **Mot de passe oublié :** L'envoi fonctionne, mais l'intitulé du mail n'est pas bon *(à vérifier sur capture)*.
- [ ] **Suppression de structure (juridique / UX) :** Suppression OK, mais vérifier la capture et le cadre légal (obligation de conservation des pièces/exports ? Si oui, afficher un avertissement invitant à télécharger les exports avant suppression).
- [ ] **Libellés longs :** Reconnus, mais le traitement/affichage est long.
- [ ] **Doublons & notifications (modale Tito) :** Les doublons sont signalés dans la modale Tito, qui sert aussi aux conseils généraux et au compteur d'opérations à classer (ex. tableau de bord). Risque : si l'utilisateur ferme la modale, il perd des infos critiques.
  - *Piste retenue :* ajouter une icône/dôme d'aide (`?`) par écran pour les conseils statiques ; garder la modale Tito pour les alertes/notifications interactives en temps réel avec un avertissement explicite avant fermeture.
- [ ] **Création de structures :** Impossible de créer deux structures *(à investiguer : règle métier voulue ou bug/quota ?)*.
- [ ] **Imports de caisse (Association) :** À vérifier sur captures.
- [ ] **Exports (`Voir`) :** L'aperçu fonctionne, mais critères d'évaluation du test à préciser (quoi contrôler exactement ?).
- [ ] **Responsive (Inspecteur) :** Reprendre le CSS sur **320px** et **375px**.

---

## Point 17 (vide)

- [ ] *À compléter.*

---

## Réponses & suite donnée (22/12/2026)

| Point | Statut | Détail |
|---|---|---|
| **Mot de passe oublié** (nom « Tito » dans le mail) | ✅ corrigé côté code + ⚙️ réglages console | `auth.languageCode = 'fr'` ajouté (`src/lib/firebase.js`). Le nom affiché vient de `%APP_NAME%` = **nom public** du projet (champ séparé) ; s'il est vide, Firebase met l'**ID du projet** (`scriptcompta-a3a27`). Deux leviers, sans renommer le projet : (1) renseigner le **nom public** = `Tito` (crayon à côté du nom du projet) ; (2) personnaliser le modèle **dans la case de langue utilisée** (français, car le code demande `fr`) en écrivant « Tito » en dur et sans `%APP_NAME%`. Si le mail reçu est encore le texte par défaut, c'est que la case éditée n'est pas celle envoyée. |
| **Suppression de structure** | ✅ fait | Encart ambré dans la modale : obligation de conservation 10 ans (art. L. 123-22 C. com., L. 102 B LPF) + bouton **« Ouvrir "Mes documents" pour les télécharger »** (bascule sur la structure et ouvre l'onglet). |
| **Libellés longs** | ✅ première passe | CSS : coupure autorisée des libellés (`overflow-wrap: anywhere`) sur les cartes « À classer », les puces et le statut Tito. À revérifier avec `releve-libelles-longs.csv`. |
| **Doublons & notifications Tito** | ✅ fait (nouvelle ergonomie) | Le **toast bleu est supprimé** : tout s'affiche dans le **panneau Tito** en pastilles colorées (succès/erreur/attention/info, heure, « x »). Badge sur l'avatar (nb non lues, ou « ! » si doublons), panneau **semi-ouvert / grand**, **curseur d'opacité** mémorisé pour travailler panneau ouvert, « Ne plus afficher » retiré (le guide se coupe depuis le bandeau du haut). `showToast(msg, type)` accepte un type optionnel. |
| **Création de 2 structures** | ℹ️ règle voulue | C'est la règle **formule gratuite = 1 structure** (illimité = plusieurs). Amélioration : le blocage + fenêtre « Illimité » s'affichent maintenant **avant** d'ouvrir le formulaire (menu « Nouvelle structure » et sélecteur du tableau de bord). |
| **Imports de caisse (Association)** | ℹ️ à confirmer | L'onglet Gestion → Ventes existe bien pour Association (`EspaceAsso.svelte` importe `Sales`) et pour Micro. Si la capture montre un souci, préciser l'écran. |
| **Exports « Voir » — critères** | ✅ fait | Checklist ajoutée au cahier de tests (§ 6.8, après les tests 8.x) : titre, colonnes, totaux, formats, période, cas vide, fermeture. |
| **Responsive 320 / 375 px** | 🟠 première passe | Règles ajoutées pour les cartes « À classer » (`@media (max-width: 480px)` : padding, retour à la ligne, montant, boutons) + garde-fou anti-débordement. Reste à reprendre écran par écran (import, opérations, gestion, tableaux de bord). |
| **Point 17** | — | Vide : rien à traiter. |
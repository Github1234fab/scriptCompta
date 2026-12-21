# Fiche de passation — Tito (`scriptCompta`)

*Mise à jour : 21 décembre 2026 (étapes A→D : purge CSS mort, design system des dômes, responsive mobile, build/code-splitting)*

---

## 1. Objectif

Refonte UX/UI (Soft Neumorphism) et structuration produit de **Tito**, application de comptabilité simplifiée multi-structures (Association Loi 1901, Micro-entreprise, Société/TPE, Profession Libérale BNC, SCI, Copropriété) :
- Rendre chaque parcours ultra-intuitif pour un novice (suppression du jargon comptable, hiérarchie claire des actions).
- Unifier le design system autour des **pilules réservées aux CTA** et des **boutons dômes ronds lumineux** pour les indicateurs de statut / filtres tactiles.
- Structurer la gestion des ventes, le rapprochement caisse/factures et la consultation des opérations par profil de structure.

---

## 2. Stack technique

- **Frontend** : Svelte 5 (Runes `$state`, `$derived`, `$effect`), Vite 8, CSS natif (Soft Neumorphism avec variables `--neu-raised`, `--neu-inset`, mode clair/sombre).
- **Backend / Persistance** : Firebase Auth & Firestore (`src/lib/firestoreService.js`), stores réactifs Svelte (`src/lib/store.js`).
- **Build** : `npm run build --prefix /Users/fabienmarceau/Coding/scriptCompta/saas-svelte`
- **Répertoire app** : `/Users/fabienmarceau/Coding/scriptCompta/saas-svelte`

---

## 3. Règles UI/UX strictes de Tito

- **Pilules (`border-radius: 999px`) = CTA uniquement** (jamais d'état non cliquable ni d'onglet de dossier en pilule).
- **Hiérarchie des CTA** : Niveau 1 = pilule violette pleine ; Niveau 2 = pilule neutre bordée.
- **Dossiers / onglets de classeur** : rectangulaires arrondis (`border-radius: 12px`) avec icône dossier.
- **Indicateurs de statut / sélecteurs tactiles** : **boutons dômes ronds lumineux** (`48×48px`, bezel creusé + dôme glossy vert / ambre / indigo / rouge).
- **Modales** : aucune ombre blanche `--neu-raised` sur fond sombre.
- **Pas de blocs imbriqués inutiles** : un bloc = une fonction claire.
- **Implémentation des dômes** : définis **une seule fois** dans `saas-svelte/src/app.css` (`.tito-dome-pads`, `.tito-dome-item`, `.tito-dome-bezel`, `.tito-dome-cap`, `.tito-dome-val`, `.tito-dome-label`, `.tito-dome-sub` + états `.is-ok`, `.is-warn`, `.is-danger`, `.is-on`). Aucun composant ne doit redéfinir de CSS de dôme ; l'espacement se règle via `--dome-gap`.

---

## 4. Fichiers modifiés

### 4.1 Refonte UX/UI (session précédente)

- `saas-svelte/src/components/Sales.svelte` — Gestion des ventes, classeur multi-dossiers, rapprochement visuel double-tableau (`Banque` ↔ `Caisse / Factures`).
- `saas-svelte/src/components/EspaceTPE.svelte` — Restriction de la Gestion des ventes aux 3 profils pertinents (`asso`, `tpe`/`societe`, `micro`).
- `saas-svelte/src/components/EspaceMicro.svelte` — Simplification des onglets + 3 boutons dômes tactiles pour le régime Micro (`12,3%`, `21,2%`, `25,8%`).
- `saas-svelte/src/components/Books.svelte` — Bloc compact statut Micro (CA encaissé + 2 dômes de seuils Franchise TVA / Plafond statut), nettoyage JSDoc et CSS mort.
- `saas-svelte/src/components/DashboardMicro.svelte` — Suppression du bloc de seuils en doublon dans le hero.
- `saas-svelte/src/components/DashboardAsso.svelte` — Remplacement des 2 jauges en arc par 2 boutons dômes tactiles (**Classement**, **Cotisations**) alignés sur `HealthStrip`.
- `saas-svelte/src/components/DashboardTPE.svelte` — Remplacement des 2 jauges en arc par 2 boutons dômes tactiles (**Classement**, **Justification**) alignés sur `HealthStrip`.
- `saas-svelte/src/components/Categorize.svelte` — Séparation claire `Import` vs `Opérations`, renommage `Règles apprises`, remplacement de la jauge/radio par 3 dômes tactiles (**Classement**, **À classer**, **Classées**), suppression de l'ombre blanche sur la modale `Mes imports` et nettoyage des 13 sélecteurs CSS inutilisés.
- `saas-svelte/src/components/Members.svelte` — Renommage `Importer adhérents / tarifs` + sous-titre explicite et modèle CSV.
- `saas-svelte/src/components/TitoCompanion.svelte` — Élargissement de la bulle (`420px`) et suppression de l'ombre blanche.
- `saas-svelte/src/components/HomeHub.svelte` — Ordre des tuiles : Tableau de bord → Importer un relevé CSV → Gérer les opérations → Exporter des documents.
- `saas-svelte/src/app.css` — Suppression globale de l'ombre blanche sur toutes les modales.

### 4.2 Durcissement technique & design system (session du 21 décembre 2026 — étapes A→D)

- `saas-svelte/src/app.css` — Nouvelle section **« DÔMES TACTILES »** (`.tito-dome-*`, 4 états, `--dome-gap`), libellés d'état sur tokens sémantiques.
- `saas-svelte/src/App.svelte` — Vues lourdes chargées **à la demande** (code-splitting) + écran « Chargement de la vue… » + suppression de 11 imports de composants inutilisés.
- `saas-svelte/src/lib/store.js` — Suppression des 4 `import('./firestoreService.js')` ; `listenStructureData` et `deleteStructureData` passent dans l'import statique.
- `saas-svelte/vite.config.js` — `build.rolldownOptions.output.codeSplitting.groups` (`vendor-firebase-firestore`, `vendor-firebase-auth`, `vendor-firebase`, `vendor`).
- `saas-svelte/src/components/Sales.svelte` — Responsive : `overflow-wrap: anywhere` sur `.split-item-card` + `flex-wrap` sur `.split-column-head`.
- `saas-svelte/src/components/HealthStrip.svelte` — Sous 520 px : grille 2×2 des pastilles (opérateurs masqués) + purge CSS mort.
- `saas-svelte/src/components/DashboardAsso.svelte`, `DashboardTPE.svelte` — Dômes factorisés (`tito-dome-*`), `gap` mobile de `.hero-strip-row`, purge CSS mort.
- `saas-svelte/src/components/DashboardMicro.svelte` — Purge du CSS mort (anciens blocs de seuils).
- `saas-svelte/src/components/Categorize.svelte`, `Books.svelte`, `EspaceMicro.svelte` — Dômes factorisés (`tito-dome-*`), CSS local supprimé (`--dome-gap` conservé pour Books 24 px et EspaceMicro 14/10 px).
- `saas-svelte/src/components/Header.svelte` — Purge CSS mort.
- `saas-svelte/src/components/VideoTutorialDrawer.svelte` — `<div role="dialog">` (a11y) + purge CSS mort.

---

## 5. Ce qui est fait

1. **Import & Opérations (`Categorize.svelte`)**
   - Onglet dédié **Opérations** (consultation centrale + pilule `Modifier le compte` sur chaque opération), sans bloc d'import ni jauge.
   - Onglet **Import de relevés bancaires** avec 3 dômes tactiles (**Classement**, **À classer**, **Classées**) et **Règles apprises**.
2. **Gestion des ventes & Rapprochement (`Sales.svelte`, `EspaceTPE.svelte`)**
   - Préchargement automatique des ventes bancaires (`70x`, `756`, `754`) dans le dossier **`Toutes mes ventes`** (épinglé à gauche, en lecture seule).
   - Double-tableau visuel responsive (`Banque` ↔ `Écart + Valider/Modifier` ↔ `Caisse / Factures`) avec liaison clic ou glisser-déposer.
   - 4 blocs distincts : Bilan KPIs réactif par dossier → Classeur de ventes (filtre année + recherche) → Rapprochement caisse / factures → Opérations du dossier (zone *Ajouter*, bouton *Valider*, export CSV).
   - Filtrage des lignes négatives/débit à l'import du fichier caisse/factures.
   - Restreint uniquement à **Association**, **Société / TPE** et **Micro-entreprise**.
3. **Espace Micro & Obligations (`EspaceMicro.svelte`, `Books.svelte`, `DashboardMicro.svelte`)**
   - Suppression des onglets redondants (`Livre des recettes`, `Registre des achats`, `Déclaration URSSAF`) dans Gestion Micro.
   - Sélecteur de régime Micro en **3 dômes tactiles** synchronisé avec les seuils.
   - Bloc statut Micro dans **Mes obligations** : CA encaissé en gras noir + **2 dômes de seuils** (Franchise TVA / Plafond statut : vert `< 80%`, ambre `80–99%`, rouge `≥ 100%`).
4. **Tableaux de bord (`DashboardAsso.svelte`, `DashboardTPE.svelte`)**
   - Remplacement des jauges en arc par **2 dômes tactiles cliquables** (**Classement** + **Cotisations** / **Justification**) centrés au niveau de `HealthStrip`.
5. **Design system des dômes tactiles (`app.css`)**
   - Section « DÔMES TACTILES » (+188 lignes) : conteneur, item, bezel, cap, valeur, libellé, sous-ligne + 4 états (vert / ambre / rouge / indigo).
   - Libellés d'état basés sur les tokens sémantiques (`--color-success`, `--color-warning`, `--color-danger`, `--color-primary`) → contraste automatique en mode sombre.
   - Les 5 implémentations dupliquées (`status-pad-*`, `seuil-pad-*`, `releve-pad-*`, `regime-pad-*`) remplacées par les classes `tito-dome-*` (Books conserve 24 px d'écart, EspaceMicro 14 px / 10 px mobile via `--dome-gap`).
   - **Lisibilité des valeurs** : sur les dômes lumineux (vert / ambre / rouge), le chiffre est en **encre foncée** (`#052e16`, `#451a03`, `#450a0a`) dans **les deux thèmes**, car le blanc tombait sur le reflet clair du dégradé (≈ 2:1) ; contraste ≈ 5,5–8:1. L'état indigo `.is-on` reste en blanc (≈ 4,4:1). Dôme éteint : valeur en `--text-secondary` en mode sombre (au lieu de `--text-muted`).
6. **Qualité CSS & build**
   - **Purge du CSS mort** : 990 lignes supprimées (**137 → 0 warning `Unused CSS selector`**) dans `DashboardMicro`, `DashboardAsso`, `DashboardTPE`, `Header`, `VideoTutorialDrawer`, `HealthStrip`.
   - Build de production : **0 warning** (a11y, import dynamique, CSS inutilisé, taille de chunk).
7. **Responsive mobile (`Sales`, `HealthStrip`, dashboards)**
   - Audit mesuré en Chrome headless (375 px / 320 px, clair + sombre) : **0 débordement horizontal** (`docScrollWidth == viewport`).
   - `Sales` : `overflow-wrap: anywhere` sur `.split-item-card` (libellés bancaires insécables) + `flex-wrap` sur `.split-column-head`.
   - `HealthStrip` : sous 520 px, la formule passe en **grille 2×2 de pastilles** (opérateurs masqués : plus de `·` / `=` orphelins en fin de ligne).
   - `.hero-strip-row` : `gap` 24 → 14 px sous 640 px (`DashboardAsso`, `DashboardTPE`).
8. **Performance & warnings (`App.svelte`, `store.js`, `vite.config.js`, `VideoTutorialDrawer`)**
   - a11y : `<aside role="dialog">` → `<div role="dialog">` dans `VideoTutorialDrawer`.
   - `store.js` : les 4 `import()` dynamiques inutiles sont remplacés par les appels statiques (`listenStructureData`, `deleteStructureData` ajoutés à l'import).
   - **Code-splitting** : groupes rolldown (`vendor-firebase-firestore`, `vendor-firebase-auth`, `vendor-firebase`, `vendor`) + vues lourdes chargées à la demande (`Categorize`, `Books`, `EspaceAsso`, `EspaceTPE`, `EspaceMicro`) avec écran « Chargement de la vue… » ; 11 imports de composants inutilisés supprimés d'`App.svelte`.
   - JS initial : 1 349 kB → **930 kB** (gzip 366 → 271 kB) ; chunk `index` 773 → 312 kB ; CSS initial 162 → 104 kB.

---

## 6. Ce qui reste à faire

- **Test manuel connecté** : vérifier le premier accès à chaque vue chargée à la demande (bref « Chargement de la vue… », puis cache pour la session) — `Categorize`, `Books`, `EspaceAsso` / `EspaceTPE` / `EspaceMicro`.
- **Surveiller la taille du chunk Firebase** : `vendor-firebase-firestore` ≈ 480 kB, proche du seuil d'alerte Vite (500 kB) — scinder davantage ou ajuster `chunkSizeWarningLimit` si Firebase grossit.
- **Optionnel (typographie)** : empêcher le `€` de « Frais 1,20 € » de passer seul à la ligne sur très petit écran (espace insécable dans les gabarits de `Sales.svelte`).
- **Commits** : les 4 lots (A purge CSS, B design system dômes, C responsive, D build/perf) restent à committer par le mainteneur ; `CONTEXTE.md` est encore *untracked* (décider de le versionner ou non).

---

## 7. Bugs connus / Points de vigilance

- **Build** : aucun avertissement à date (`npm run build` → 0 warning, 0 erreur).
- **Points de vigilance** :
  - `vendor-firebase-firestore` ≈ 480 kB : proche du seuil d'alerte de 500 kB.
  - Les vues lourdes étant chargées à la demande, leur premier affichage passe par un court écran « Chargement de la vue… » (chunk JS + CSS dédié par vue).
  - Typographie : le `€` de la ligne méta « Frais X,XX € » peut se retrouver seul à la ligne sur largeur très étroite (non bloquant).
- Aucun bug fonctionnel bloquant connu à date.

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
- **Type-check** : `npx --yes -p typescript@5.9 -p svelte-check@4.3 svelte-check` (dans `saas-svelte/`) → attendu **0 erreur / 0 warning**. `jsconfig.json` a `checkJs: true` **et `strictNullChecks: true`** (ajouté pour que le CLI attrape ce que l'extension Svelte de VS Code signale dans le panneau « Problèmes », qui ne montre que les fichiers ouverts). Le build Vite ne fait pas de vérification de types.
- **Répertoire app** : `/Users/fabienmarceau/Coding/scriptCompta/saas-svelte`
- **Modules « documents légaux »** : `src/lib/obligations.js` (table de vérité `DOCS_BY_MODEL` : liste des documents par structure — cartes, consultation et exports pilotés par cette seule table), `src/lib/microRates.js` (taux et plafonds micro, source unique partagée par `Books` et `RadarEcheances`), `src/lib/exportDocs.js` (FEC 18 colonnes normalisé, compte d'attente 471, helpers CSV/fichiers).

---

## 3. Règles UI/UX strictes de Tito

- **Pilules (`border-radius: 999px`) = CTA uniquement** (jamais d'état non cliquable ni d'onglet de dossier en pilule).
- **Hiérarchie des CTA** : Niveau 1 = pilule violette pleine ; Niveau 2 = pilule neutre bordée.
- **Dossiers / onglets de classeur** : rectangulaires arrondis (`border-radius: 12px`) avec icône dossier.
- **Indicateurs de statut / sélecteurs tactiles** : **boutons dômes ronds lumineux** (`48×48px`, bezel creusé + dôme glossy vert / ambre / indigo / rouge).
- **Modales** : aucune ombre blanche `--neu-raised` sur fond sombre.
- **Pas de blocs imbriqués inutiles** : un bloc = une fonction claire.
- **Un seul canal de message : Tito** (plus de toast flottant). Tous les retours d'action (`showToast(msg)`) arrivent dans le **panneau Tito** (avatar en bas à droite) sous forme de **pastilles colorées** (succès vert / erreur rouge / attention ambre / info indigo, avec l'heure et un « x » pour masquer). Le panneau porte le chip « Tito · guide & notifications », un **badge sur l'avatar** (nombre de non-lues, ou « ! » s'il y a une alerte doublons) et **2 tailles** : semi-ouvert (4 dernières notifications + résumé de l'écran) et **grand** (bouton agrandir). Un **curseur d'opacité** (icône goutte) permet de laisser le panneau ouvert en travaillant (réglage mémorisé dans `localStorage`, clé `tito_panel_opacity`). Les **confirmations destructives** restent dans `ConfirmDialog` (boîte centrée) ; `showToast(message, type)` accepte un type optionnel pour forcer la couleur.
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
   - Onglet dédié **Opérations** (consultation centrale + pilule `Modifier le compte` sur chaque opération, **numéro de compte affiché** dans une étiquette dédiée `.tx-op-account-code` juste après le libellé de catégorie — mobile : `code · Libellé court`, et pilule **`Règles apprises`**), sans bloc d'import ni jauge.
   - Onglet **Import de relevés bancaires** avec 3 dômes tactiles (**Classement**, **À classer**, **Classées**).
2. **Gestion des ventes & Rapprochement (`Sales.svelte`, `EspaceTPE.svelte`)**
   - Préchargement automatique des ventes bancaires (`70x`, `756`, `754`) dans le dossier **`Toutes mes ventes`** (épinglé à gauche, en lecture seule).
   - Double-tableau visuel responsive (`Banque` ↔ `Écart + Valider/Modifier` ↔ `Caisse / Factures`) avec liaison clic ou glisser-déposer.
   - **Identité des deux sources** : *Dans Tito — votre compta* (indigo, icône registre) ↔ *Votre fichier — `<nom du fichier>`* (cyan, icône CSV) ; le vert reste réservé à « Validé ». Pastille de source dans chaque carte (les en-têtes de colonnes sont masqués sur mobile), filet coloré sur les cartes et les colonnes, phrase de guide au-dessus du face-à-face, vocabulaire unifié sur le double tableau (`Dans Tito — à rapprocher` / `Dans votre fichier — non encaissé`).
   - 4 blocs distincts : Bilan KPIs réactif par dossier → Classeur de ventes (filtre année + recherche) → Rapprochement caisse / factures → Opérations du dossier (zone *Ajouter*, bouton *Valider*, export CSV).
   - Filtrage des lignes négatives/débit à l'import du fichier caisse/factures.
   - Restreint uniquement à **Association**, **Société / TPE** et **Micro-entreprise**.
3. **Espace Micro & Mes documents (`EspaceMicro.svelte`, `Books.svelte`, `DashboardMicro.svelte`)**
   - Suppression des onglets redondants (`Livre des recettes`, `Registre des achats`, `Déclaration URSSAF`) dans Gestion Micro.
   - Sélecteur de régime Micro en **3 dômes tactiles** synchronisé avec les seuils.
   - Bloc statut Micro dans **Mes documents** : CA encaissé en gras noir + **2 dômes de seuils** (Franchise TVA / Plafond statut : vert `< 80%`, ambre `80–99%`, rouge `≥ 100%`).
   - **Régime micro unifié** : `microActivity` est la source unique (écrite aussi en miroir dans `microRegime`) ; le calcul rapide `HealthStrip` (CA − Frais − URSSAF = Net) recalcule l'URSSAF au taux du régime actif (12,3 % / 21,2 % / 25,8 %).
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
- **Commits** : branche courante **`tito2`**, HEAD `5a1d227` (« amélioration UX/UI rapprochement », `Sales.svelte`). Les correctifs de la campagne QA (`RETOUR_TEST.md`) sont **non commités** dans le working tree (17 fichiers modifiés + `ConfirmDialog.svelte`, `CAHIER_DE_TESTS.md`, `RETOUR_TEST.md`) ; `CONTEXTE.md` reste à décider (versionner ou non).

---

## 7. Bugs connus / Points de vigilance

- **Build** : aucun avertissement à date (`npm run build` → 0 warning, 0 erreur).
- **Type-check** : `svelte-check` → **0 erreur / 0 warning avec TS 5.9 ET avec TS 6** (TS 6 active `strict` par défaut ; `jsconfig.json` a `checkJs: true` + `strictNullChecks: true`, option `esModuleInterop` retirée car dépréciée SchemaStore/TS 6-7). Tout corrigé par JSDoc/cast, comportement inchangé sauf le bug glossaire ci-dessous :
  - 9 erreurs hors strict (`userProfile` : champs `email`/`isPaid`/`role` ; props de `TitoMood` ; `Uint8Array` → `BlobPart` dans `archiveService.js`).
  - 59 erreurs `strictNullChecks` (stores initialisés à `null`/`[]` sans type : `transactions`, `planComptable`, `rules`, `members`, `products`, `donors`, `bills`, `focusedChatTx`, `confirmDialog`, `authError` ; `$state(null)` non typés dans `OnboardingModal`, `TitoChatDrawer`, `Donations` ; `détecterEntité` ; `aiCategorizer` ; `checkSiretTrialAvailability(uid || '')`).
  - 53 erreurs `noImplicitAny` (TS 6) : `@param`/`@returns` ajoutés dans `store.js` (24), `categorizer.js` (8), `parser.js` (4), `archiveService.js`, `titoExplainer.js`, `aiCategorizer.js`, `HelpGuideModal.svelte`, `Donations.svelte`.
  - **Bug fonctionnel corrigé au passage** : `Glossary.svelte` lisait `item.terme`/`item.trad` alors que `GLOSSARY_DATA` n'avait que `term`/`def` → la page *Dictionnaire Déjargonisé* affichait des titres et traductions vides. Template → `item.term`, et champ `trad` (traduction en clair) ajouté aux 5 entrées de `data-sample.js`.
  - VS Code : après `Developer: Reload Window`, le panneau « Problèmes » doit être à 0 (l'extension ne rapporte que les fichiers ouverts).
- **Points de vigilance** :
  - `vendor-firebase-firestore` ≈ 480 kB : proche du seuil d'alerte de 500 kB.
  - Les vues lourdes étant chargées à la demande, leur premier affichage passe par un court écran « Chargement de la vue… » (chunk JS + CSS dédié par vue).
  - Typographie : le `€` de la ligne méta « Frais X,XX € » peut se retrouver seul à la ligne sur largeur très étroite (non bloquant).
- **Audit obligations** : voir `AUDIT_OBLIGATIONS.md` (22/12/2026) — les P0/P1/P2 sont **corrigés** (§ 7 « Correctifs appliqués ») : catalogue par structure (`obligations.js`), SCI sur 2072 / loyers-dépenses, FEC 18 colonnes + compte d'attente 471 pour les opérations non classées (+ bandeau d'alerte dans « Mes documents »), taux micro uniques, nommage des fichiers sur l'exercice, nouveaux documents (compte de résultat, immobilisations, 2035, 2072, annexe, budget prévisionnel, PV d'AG), renvois liasse fiscale / TVA, archive ZIP 10 ans. Restent hors périmètre : quittances de loyer (SCI), suivi des subventions (Cerfa 15059), génération réelle de la liasse/TVA.
- Aucun bug fonctionnel bloquant connu à date.

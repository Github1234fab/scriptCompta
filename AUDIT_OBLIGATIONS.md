# Audit — Onglet « Mes documents » (Obligations), par structure

**Date** : 22 décembre 2026 · **Périmètre** : `saas-svelte/src/components/Books.svelte` (vue `books`), `LivreRecettes.svelte`, `PiecesManquantes.svelte`, `RadarEcheances.svelte`, `Donations.svelte`, `archiveService.js`.
**Question posée** : les documents proposés à l'export sont-ils **les bons** pour chaque structure, et **exhaustifs** ?

> ⚠️ Les références légales citées ici sont **indicatives** (elles servent à prioriser les correctifs) : elles doivent être validées par un expert-comptable avant mise en production. Les constats de code, eux, sont vérifiés ligne par ligne.

---

## 1. En une page (verdict)

| Structure | Ce qui est proposé aujourd'hui | Export réel | Verdict |
|---|---|---|---|
| **Micro** | Livre des recettes · Registre des achats & dépenses · Déclaration Urssaf | 3 CSV | ✅ Les bons documents. 2 réserves : « registre des achats obligatoire » ne l'est qu'en vente de marchandises ; le livre des recettes ignore les opérations non classées |
| **BNC (libéral)** | Livre-journal Recettes & Dépenses (2035) · FEC | 2 CSV | 🟠 Manque le **registre des immobilisations** et un vrai document **2035** (le sous-onglet « Synthèse Déclaration 2035 » n'est ni atteignable ni spécifique) |
| **Société / TPE** | FEC · Livre-journal · Grand-livre · Balance · Bilan | 5 CSV | 🔴 Manquent la **liasse fiscale**, la **TVA (CA3/CA12)**, le **compte de résultat détaillé** et les **annexes**. Le FEC n'est pas conforme (11 colonnes au lieu de 18) |
| **SCI** | FEC · Livre-journal · Grand-livre · Balance · Bilan (libellés « Code de commerce ») | 5 CSV | 🔴 **Rien ne correspond** : une SCI au réel IR dépose une **2072-S**, pas un FEC ni une compta de commerce. Et **4 cartes sur 5 affichent le mauvais contenu** (bug de navigation). Le registre « Loyers & dépenses » existe dans le code mais n'est **proposable nulle part** |
| **Copropriété** | FEC · Livre-journal · Grand-livre · Balance · Bilan | 5 CSV | 🟠 Bonne base (arrêté des comptes, AG), mais références « Code de commerce » fausses, **pas d'annexes** ni de **budget prévisionnel**, FEC inutile ici |
| **Association** | FEC · Livre-journal · Grand-livre · Balance · Bilan | 5 CSV | 🟠 Références « Code de commerce » fausses, **pas de compte de résultat** ni d'**annexes**, pas de **PV d'AG / registre des délibérations**. Les reçus fiscaux existent (vue Dons) |

**À retenir** : 3 structures sur 6 ont une liste juste ou presque (micro, bnc, tpe) ; **SCI, copro et asso reçoivent aujourd'hui la liste « société commerciale »** faute de branche dédiée (`{:else}` commun, § 2). Le seul export qui se dit « officiel » (FEC) n'est pas conforme à la norme qu'il cite.

---

## 2. État exact du code aujourd'hui

Catalogue affiché dans **« Documents légaux à fournir »** (`Books.svelte` l. 1155-1660), construit sur **3 branches seulement** :

| Branche de code | Structures concernées | Cartes affichées | Fonctions d'export |
|---|---|---|---|
| `accountingModel === 'micro'` (l. 1172) | micro | Livre des recettes · Registre des achats & dépenses · Déclaration Urssaf | `exportLivreRecettesMicro` (l. 756) · `exportRegistreAchatsMicro` (l. 773) · `exportDeclarationUrssafMicro` (l. 790) |
| `accountingModel === 'bnc'` (l. 1352) | bnc | Livre-Journal Recettes et Dépenses (2035) · FEC officiel | `exportLivreRecettesDepensesCSV` (l. 830) · `exportFEC` (l. 596) |
| `{:else}` (l. 1441) | **tpe, sci, copro, asso** (même liste !) | FEC officiel · Livre-Journal général · Grand-Livre général · Balance générale · Bilan | `exportFEC` · `exportJournalCSV` (l. 869) · `exportGrandLivreCSV` (l. 891) · `exportBalanceCSV` (l. 914) · `exportBilanCSV` (l. 937) |

Les sous-onglets de consultation sont définis par structure (`subTabs`, l. 87-130), mais **aucune barre d'onglets n'est rendue** : on change de document uniquement en cliquant « Voir » sur une carte (`toggleViewDoc`, l. 137-150). Et l'`$effect` l. 172-176 remet `activeSubTab` sur le 1ᵉʳ onglet dès que l'onglet demandé n'existe pas dans `subTabs`.

| Structure | `subTabs` déclarés | Cartes qui appellent `toggleViewDoc(...)` | Résultat |
|---|---|---|---|
| micro | `recettes`, `achats`, `recap_ca` | `recettes`, `achats`, `recap_ca` | ✅ 3/3 |
| bnc | `recettes_depenses`, **`bilan`** | `recettes_depenses` ×2 | 🟠 `bilan` (« Synthèse Déclaration 2035 ») **inatteignable** |
| sci | `recettes_depenses`, `bilan` | `journal`, `grandlivre`, `balance`, `bilan` | 🔴 `recettes_depenses` **inatteignable** ; `journal`/`grandlivre`/`balance` ne sont pas dans `subTabs` → l'effet retombe sur `recettes_depenses` : **titre ≠ contenu** |
| tpe | `journal`, `grandlivre`, `balance`, `bilan` | idem | ✅ 4/4 |
| copro | `journal`, `grandlivre`, `balance`, `bilan` | idem | ✅ 4/4 |
| asso | `journal`, `grandlivre`, `balance`, `bilan` | idem | ✅ 4/4 |

---

## 3. Détail par structure

### 3.1 Micro-entreprise — ✅ les bons documents, 2 réserves

**Proposé** : Livre chronologique des recettes (« OBLIGATOIRE (ART. 286 CGI) ») · Registre des achats & dépenses (« OBLIGATOIRE (ART. 286 TER CGI) ») · Déclaration Urssaf (« OBLIGATOIRE (ART. L. 613-7 CSS) »).

**Attendu** : livre des recettes chronologique pour **tous** (date, montant, origine, mode de règlement, numérotation continue, conservation 10 ans) ; registre des achats **uniquement** pour la vente de marchandises / fourniture de logement ; déclaration périodique du CA sur autoentrepreneur.urssaf.fr ; report du CA sur la 2042-C-PRO ; CFE. Pas de bilan, pas de FEC, pas de liasse → Tito a raison de ne pas les proposer.

**Écarts**
1. 🟠 Badge « OBLIGATOIRE » du **registre des achats** affiché pour tout le monde : pour un prestataire de services il est **facultatif**. Le libellé mélange « achats » et « dépenses » (le registre légal ne liste que les achats de marchandises).
2. 🟠 **Livre des recettes incomplet** : `recettesMicro` (l. 661-673) part de `sortedTxList`, qui exclut les opérations non classées (`compteAttribué !== '699'` et `statut === 'attribue'`, l. 179-180). Un encaissement non classé **disparaît du livre officiel**.
3. 🟡 La carte « Déclaration Urssaf » est en réalité une **aide** (relevé CSV) : rien n'est télétransmis → la nommer « Récapitulatif pour ma déclaration Urssaf ».
4. 🟡 Taux : `Books` = 12,3 / 21,2 / 25,8 % (l. 694) vs `RadarEcheances` = 12,4 / 21,4 / 25,8 % + CIPAV 23,4 % (`RadarEcheances.svelte` l. 7-12) → le montant de cotisations du relevé **ne correspond pas** au Radar.
5. 🟡 Plafonds : `Books` = 188 700 / 77 700 € (l. 697) vs `RadarEcheances` = 203 100 / 83 600 € (l. 43) → deux seuils différents pour la même structure.

### 3.2 Profession libérale (BNC) — 🟠 1 obligation manquante, 1 document fantôme

**Proposé** : Livre-Journal des Recettes et Dépenses (2035) · FEC officiel.

**Attendu** : livre-journal recettes-dépenses (art. 99 CGI) + **registre des immobilisations et des amortissements** ; déclaration **2035** (Cerfa 2035-SD) + report 2042-C-PRO ; CFE. Le FEC n'est dû que si la comptabilité est tenue sur un système informatisé (art. L. 47 A-1 LPF) : le proposer est utile, à condition qu'il soit conforme (§ 4.3).

**Écarts**
1. 🟠 **Registre des immobilisations** absent des cartes comme des exports (alors que la description du modèle promet « amortissements »).
2. 🟠 Sous-onglet **« Synthèse Déclaration 2035 »** (l. 98) déclenché par **aucune carte** → inatteignable ; forcé, il affiche le **bilan générique** (l. 2474-2590) sans aucune case 2035.
3. 🟡 Aucune sortie « 2035 » exploitable (`exportBilanCSV` n'est pas proposé sur cette branche et ne contient pas de compte de résultat détaillé).
4. 🟡 Le « Livre-Journal des Recettes et Dépenses » n'exporte **pas la référence de pièce** (utile pour retrouver le justificatif).

### 3.3 Société / TPE (SARL, SAS, SASU, EURL) — 🔴 4 documents manquants

**Proposé** : FEC · Livre-Journal général · Grand-Livre général · Balance générale · Bilan & Compte de résultat.

**Attendu** (comptabilité d'engagement, IS par défaut) :
- livres obligatoires : livre-journal, grand-livre, balance (art. L. 123-12 et R. 123-176 C. com.) → ✅ présents ;
- **comptes annuels** : bilan + **compte de résultat** + **annexes** → seul le bilan est exporté (le résultat est une ligne `120/129`, l. 408-419 : aucun état charges/produits par compte) ;
- **liasse fiscale** (Cerfa 2065 + 2033-A à G ; 2031 pour une EI au réel) → **absent** ;
- **TVA** CA3 / CA12 → **absent** (le Radar n'affiche qu'une estimation de TVA nette) ;
- **FEC** (art. A. 47 A-1 LPF) → présent mais **non conforme** (§ 4.3) ;
- AG ordinaire + dépôt des comptes au greffe (PV, rapport de gestion SARL) → absent ;
- état des immobilisations / créances et dettes → absent.

### 3.4 SCI (IR, location nue) — 🔴 la structure la plus à corriger

**Proposé** : les 5 cartes « société commerciale » (FEC · Livre-Journal général « ART. L.123-12 CODE DE COMMERCE » · Grand-Livre · Balance · Bilan), alors que le sous-titre annonce « Vos loyers, charges et votre déclaration 2072, prêts à exporter ».

**Attendu** (SCI au réel IR, location nue) :
- **déclaration 2072-S** (ou 2072-C selon la situation), **télédéclaration obligatoire** sur l'espace professionnel de la SCI, dépôt au plus tard le **2ᵉ jour ouvré suivant le 1ᵉʳ mai** N pour les loyers N-1 (source impots.gouv.fr) ;
- comptabilité **civile** : pas de Code de commerce, pas de FEC, pas de liasse ; un état **loyers & charges locatives** suffit à justifier le résultat ; conservation 10 ans ; approbation des comptes en AG (statuts) ; quittances de loyer.

**Écarts**
1. 🔴 **Mauvais documents** : FEC, grand-livre et balance avec badges « Code de commerce » sont **hors sujet** pour une SCI civile.
2. 🔴 **Le bon document n'est pas exportable** : `exportLivreRecettesDepensesCSV` gère déjà le préfixe `REGISTRE_RECETTES_DEPENSES_SCI` (l. 851) et la vue `recettes_depenses` s'appelle « Loyers & Dépenses Locatives (SCI) »… mais **aucune carte ne l'appelle** sur la branche SCI.
3. 🔴 **Bug de navigation** : les cartes appellent `toggleViewDoc('journal' | 'grandlivre' | 'balance')` alors que `subTabs` SCI = `['recettes_depenses', 'bilan']`. L'`$effect` (l. 172-176) retombe sur `recettes_depenses` : le **titre** affiché est « Grand-Livre des comptes (Art. R.123-176 Code de commerce) » et le **contenu** est « Loyers & Dépenses ».
4. 🟠 **Aucun document 2072** : ni saisie, ni aperçu, ni export (alors que le sous-titre le promet).
5. 🟡 Pas de quittance de loyer (recherche `quittance` dans `src/` : uniquement dans les textes marketing de `WelcomeScreen` / `OnboardingModal`).

### 3.5 Copropriété (syndic bénévole) — 🟠 bonne base, références à corriger

**Proposé** : FEC · Livre-journal · Grand-livre · Balance · Bilan & Compte de résultat (libellés de bilan adaptés l. 2480-2570 : « PASSIF DU SYNDICAT », « Provisions ALUR »). Sous-titre « Vos journaux légaux et l'arrêté des comptes pour l'Assemblée Générale ».

**Attendu** : comptabilité du syndicat (loi 1965 art. 14-1 ; décret 67-223), **arrêté annuel des comptes + annexes**, **budget prévisionnel** voté en AG, **fonds de travaux** (loi ALUR), AG d'approbation, conservation 10 ans. Pas de FEC, pas de Code de commerce.

**Écarts**
1. 🟠 Badges « Code de commerce (ART. L.123-12) » sur le livre-journal et le grand-livre → référence fausse pour une copropriété.
2. 🟠 **Annexes** et **budget prévisionnel** absents (le sous-onglet s'appelle « Arrêté des Comptes & Annexes » mais n'en produit aucune).
3. 🟡 FEC proposé sans utilité → à retirer ou marquer « option ».

### 3.6 Association (loi 1901) — 🟠 références fausses + 3 documents manquants

**Proposé** : FEC · Livre-journal « Associatif » · Grand-livre « Associatif » · Balance · Bilan & Excédent associatif (règlement ANC 2018-06). Reçus fiscaux Cerfa 11580 dans la vue **Dons** (`Donations.svelte`, impression navigateur). Sous-titre « Votre journal, votre bilan et vos comptes annuels pour l'Assemblée Générale ».

**Attendu** : comptabilité (simplifiée ou ANC 2018-06 selon la taille), **comptes annuels** (bilan + compte de résultat + annexe), **PV d'AG** et **registre des délibérations**, rapport d'activité ; au-delà de **153 000 € de subventions** : comptes certifiés par un commissaire aux comptes ; reçus fiscaux 11580 si intérêt général ; Cerfa 15059 pour les subventions (formulaire du financeur).

**Écarts**
1. 🟠 Badges « Code de commerce » → faux pour une association (renvoyer au règlement ANC 2018-06 / CRC 99-01).
2. 🟠 **Compte de résultat** détaillé et **annexe** absents ; **PV d'AG / registre des délibérations** absents.
3. 🟡 FEC non obligatoire (sauf compta informatisée + contrôle) → à marquer « option ».
4. 🟡 Le toast de `exportBilanCSV` annonce « Bilan **et rapport d'AG** téléchargés » (l. 962) alors qu'un seul CSV est produit.
5. 🟡 « Subventions CERFA 15059 » annoncé dans `MANAGEMENT_MODELS.asso.desc` (`store.js` l. 335) et dans l'onboarding : aucune trace dans le code.

---

## 4. Constats transverses (toutes structures)

### 4.1 🔴 Navigation des documents : SCI cassée, BNC amputée
Voir § 2. Cause : `subTabs` (par structure) et les `toggleViewDoc(...)` des cartes (par branche d'affichage) sont **découplés**, et l'`$effect` l. 172-176 écrase l'onglet demandé. **Correctif** : une seule table de vérité `DOCS_BY_MODEL[model] = [{ id, titre, badge, viewFn, exportFn }]` qui pilote **à la fois** les cartes et les sous-onglets (et supprime l'`$effect`).

### 4.2 🟠 Les écrans « 2035 » et « 2072 » n'existent pas
Les libellés de `subTabs` (`Synthèse Déclaration 2035`, `Synthèse Déclaration 2072`) pointent sur le **même bloc bilan générique** (l. 2474-2590). Aucun contenu spécifique, aucun export.

### 4.3 🔴 Le « FEC officiel (norme DGFiP) » n'est pas conforme
`triggerFecDownload` (l. 612-658) produit un en-tête de **11 colonnes** :
`JournalCode;JournalLib;EcritureNum;EcritureDate;CompteNum;CompteLib;PieceRef;PieceDate;EcritureLib;Debit;Credit`
La norme (art. A. 47 A-1 LPF, BOI-CF-COM-10-10-20) impose **18 colonnes** (les 7 manquantes, même vides, doivent être présentes) : `CompAuxNum`, `CompAuxLib`, `EcritureLet`, `DateLet`, `ValidDate`, `Montantdevise`, `Idevise`.
Autres points :
- `EcritureLib` et `CompteLib` **non échappés** : un `;` dans un libellé bancaire décale les colonnes ;
- le FEC n'inclut que les opérations `statut === 'attribue'` hors `699` → **non exhaustif** par rapport au relevé ;
- `PieceRef` = `PIECE-n` : non traçable vers la facture ;
- nom `<SIREN>FEC<AAAAMMJJ>.csv` ✅ quand le SIREN est connu ; montants à 2 décimales ✅ ; `EcritureDate` ✅ si `tx.date` est ISO.

### 4.4 🟠 Millésime des fichiers exportés
Tous les exports **sauf le FEC** nomment le fichier avec `new Date().getFullYear()` (l. 766, 783, 823, 852, 884, 907, 930, 958) au lieu de l'exercice sélectionné (`localStartDate`/`localEndDate`). En consultant 2024 en 2026 : `LIVRE_JOURNAL_..._2026.csv` contenant 2024. **Correctif** : reprendre la logique `dateSuffix` du FEC.

### 4.5 🟠 Opérations non classées exclues de tous les registres
`rawTxList` (l. 179-180) filtre `compteAttribué !== '699' && statut === 'attribue'`. Conséquence : **tous** les registres (livre des recettes micro, recettes/dépenses, journal, grand-livre, balance, bilan, FEC) **omettent les opérations non classées**, alors qu'un registre légal doit être exhaustif. Minimum : les inclure dans un compte d'attente (471) et/ou bloquer l'export avec un avertissement « N opérations restent à classer ».

### 4.6 🟠 Chiffres qui ne concordent pas entre écrans
`Books.svelte` : taux 12,3 / 21,2 / 25,8 % (l. 694), plafonds 188 700 / 77 700 € (l. 697).
`RadarEcheances.svelte` : taux 12,4 / 21,4 / 25,8 % + CIPAV 23,4 % (l. 7-12), plafonds 203 100 / 83 600 € (l. 43).
Le `CAHIER_DE_TESTS.md` (§ 7.5 et pièges § 10) exige des montants identiques partout → **réconcilier dans une source unique** (ex. `src/lib/microRates.js`) et vérifier les valeurs de l'année en cours.

### 4.7 🟠 Mentions légales à corriger
| Où | Aujourd'hui | Devrait être |
|---|---|---|
| Cartes FEC / Livre-journal / Grand-livre (branche `else`) | « CODE DE COMMERCE (ART. L.123-12) » pour **tpe, sci, copro, asso** | Code de commerce : **tpe** uniquement ; SCI/copro/asso → ANC 2018-06, loi 1965 pour la copro |
| `LivreRecettes.svelte` l. 69 | « art. **L123-28** du Code de commerce » (micro) | incohérent avec `Books.svelte` qui cite « ART. 286 CGI » pour le même document |
| Carte « Registre des achats » (micro) | « OBLIGATOIRE » | « Obligatoire si vente de marchandises » |

### 4.8 🟡 Boîte à justificatifs : bouton mal nommé
`PiecesManquantes.svelte` l. 74-76 : « Transmettre à mon comptable (**Export FEC / CSV**) » → le fichier produit (l. 51-66) est un **CSV pré-comptable**, pas un FEC.

### 4.9 🟡 Code mort / incohérences mineures
- `LivreRecettes.svelte` (133 lignes) n'est importé **nulle part** et double le livre des recettes de `Books.svelte` (avec la référence juridique erronée) → à supprimer ou réutiliser.
- `EspaceTPE.svelte` l. 9 teste `activeEntity?.model === 'societe'`, modèle qui n'existe pas (`tpe` couvre déjà SARL/SAS).

### 4.10 🟡 Conservation / archivage
`archiveService.js` sait fabriquer un ZIP (portabilité 10 ans) mais **aucun écran d'obligations** ne le propose : l'utilisateur télécharge 5 CSV séparés. Un bouton « Tout télécharger en une archive ZIP (exercice) » serait un vrai plus.

---

## 5. Plan d'action priorisé

### P0 — avant bêta (mauvaise information / bug visible)
1. **SCI** : retirer FEC / grand-livre « Code de commerce » ; exposer le registre **Loyers & Dépenses** ; corriger le bug de navigation `toggleViewDoc` ↔ `subTabs` (§ 4.1).
2. **FEC** : passer à **18 colonnes**, échapper `;`, inclure les non-classés dans un compte d'attente ; retirer le toast « conforme DGFiP » tant que ce n'est pas le cas.
3. **Cohérence des chiffres micro** : une seule source pour taux et plafonds (`Books` = `RadarEcheances`).
4. **Registre des achats micro** : badge « obligatoire **si vente de marchandises** ».

### P1 — bêta
5. **Table de vérité par modèle** `DOCS_BY_MODEL` (cartes + sous-onglets) → supprime l'`$effect` et les incohérences.
6. **Millésime des fichiers** = exercice sélectionné (comme le FEC, § 4.4).
7. **TPE** : ajouter *Compte de résultat* (charges/produits par compte) ; pour *Liasse fiscale* et *TVA CA3/CA12*, afficher une carte « À préparer sur impots.gouv.fr » (renvoi) tant qu'elles ne sont pas générées.
8. **BNC** : carte *Registre des immobilisations & amortissements* ; contenu 2035 minimal (recettes, dépenses par nature, amortissements).
9. **Asso / Copro** : corriger les références légales ; ajouter *Annexe* (même simple) et *PV d'AG / registre des délibérations* (asso), *Budget prévisionnel* (copro) ; aligner le toast du bilan asso.
10. **Livre des recettes micro** : inclure les encaissements non classés (compte d'attente) + bandeau d'avertissement.

### P2 — après bêta
11. Export ZIP « exercice complet » (`archiveService`) depuis « Mes documents ».
12. Supprimer / réutiliser `LivreRecettes.svelte` ; retirer le test `'societe'`.
13. Renommer le bouton de la boîte à justificatifs (« Export pré-comptable CSV »).
14. Quittances de loyer (SCI) et suivi des subventions (asso, Cerfa 15059).

---

## 6. Annexe — points de code

| Sujet | Fichier | Lignes |
|---|---|---|
| Branches cartes documents | `src/components/Books.svelte` | 1155-1660 (`micro` 1172, `bnc` 1352, `else` 1441) |
| `subTabs` par structure | `Books.svelte` | 87-130 |
| `toggleViewDoc` / `$effect` | `Books.svelte` | 137-150 / 172-176 |
| Titres `getDocTitle` | `Books.svelte` | 153-163 |
| `triggerFecDownload` (FEC 11 colonnes) | `Books.svelte` | 612-658 |
| `exportLivreRecettesMicro` / `exportRegistreAchatsMicro` / `exportDeclarationUrssafMicro` | `Books.svelte` | 756 / 773 / 790 |
| `exportLivreRecettesDepensesCSV` (préfixe SCI géré) | `Books.svelte` | 830-857 (préfixe l. 851) |
| `exportJournalCSV` / `exportGrandLivreCSV` / `exportBalanceCSV` / `exportBilanCSV` | `Books.svelte` | 869 / 891 / 914 / 937 |
| Taux & seuils micro (Books) | `Books.svelte` | 692-704 |
| Taux & seuils micro (Radar) | `src/components/RadarEcheances.svelte` | 7-12, 41-43 |
| Filtre des opérations incluses | `Books.svelte` | 179-180 |
| Bloc bilan générique (2035 / 2072) | `Books.svelte` | 2474-2590 |
| Référence « L123-28 » micro | `src/components/LivreRecettes.svelte` | 69 |
| Bouton « Export FEC / CSV » | `src/components/PiecesManquantes.svelte` | 51-66, 74-76 |
| Reçus fiscaux (impression) | `src/components/Donations.svelte` | 101-102 |
| Descriptions marketing par modèle | `src/lib/store.js` (`MANAGEMENT_MODELS`) | 293-396 |
| Archive ZIP (non utilisée dans Books) | `src/lib/archiveService.js` | `buildZipBlob`, `triggerBlobDownload` |

---

## 7. Correctifs appliqués — 22 décembre 2026

### Nouveaux modules
| Fichier | Rôle |
|---|---|
| `src/lib/obligations.js` | **Table de vérité `DOCS_BY_MODEL`** : pour chaque structure, la liste ordonnée des documents (`id`, `view`, `title`, `badge`, `desc`, `icon`, `color`, `level`, `exportKey`, `external`). Elle pilote **à la fois** les cartes, les onglets de consultation et les exports. |
| `src/lib/microRates.js` | **Source unique** des taux et plafonds micro (12,4 / 21,4 / 25,8 / CIPAV 23,4 % ; TVA 85 000 / 37 500 avec tolérances ; plafonds 203 100 / 83 600 €). Lu par `Books.svelte` **et** `RadarEcheances.svelte`. ⚠️ à réviser chaque année à un seul endroit. |
| `src/lib/exportDocs.js` | Constructeur **FEC 18 colonnes** (`FEC_COLUMNS`, `buildFecCsv`), compte d'attente `471`, échappement `fecField` / `csvField`, `downloadTextFile`, `fileSlug`. Utilisé par `Books.svelte` et `archiveService.js`. |

### Ce qui a changé dans `Books.svelte`
| Point de l'audit | Correctif |
|---|---|
| § 2 / § 4.1 Branches `micro` / `bnc` / `{:else}` fourre-tout | Une seule boucle `{#each docs as doc (doc.id)}` sur `getObligationDocs(model)`. Plus de branche par structure dans le markup ; `subTabs` / `activeSubTab` / `getDocTitle` / `toggleViewDoc` supprimés. |
| § 3.4 SCI | Cartes = Loyers & dépenses locatives · Synthèse 2072 ([2072-S]) · Approbation des comptes en AG. Plus de FEC, plus de « Code de commerce ». Le bug de navigation disparaît (le doc porte son propre `view`). |
| § 3.2 BNC | Ajout *Registre des immobilisations & amortissements* et *Synthèse de la déclaration 2035* (consultables et exportables). |
| § 3.3 TPE | Ajout *Compte de résultat détaillé* et *Annexe des comptes annuels* ; cartes « renvoi » vers impots.gouv.fr pour la **liasse fiscale** et la **TVA (CA3/CA12)**. |
| § 3.5 Copro | Références corrigées (loi 1965 art. 14-1, décret 67-223) ; ajout *Annexes de l'arrêté des comptes* et *Budget prévisionnel*. FEC retiré. |
| § 3.6 Asso | Références ANC 2018-06 ; ajout *Compte de résultat*, *Annexe*, *PV d'assemblée générale* ; FEC marqué « option ». |
| § 3.1 Micro | Badge « OBLIGATOIRE SI VENTE DE MARCHANDISES » ; carte Urssaf renommée « Récapitulatif pour ma déclaration Urssaf » (badge « AIDE AU CALCUL ») ; `Registre des achats` décrit comme facultatif en services. |
| § 4.3 FEC non conforme | **18 colonnes**, `;` neutralisé, `EcritureLib`/`CompteLib` échappés, non-classés en `471`, même constructeur dans l'archive ZIP. Testé : 18 champs par ligne, écritures équilibrées. |
| § 4.4 Millésime des fichiers | Tous les exports utilisent `exerciseSuffix()` (date de clôture de l'exercice, `AAAAMMJJ`) et `fileSlug()` (nom sans accents ni espaces). |
| § 4.5 Opérations non classées | `rawTxList` mappe désormais compte `699` / statut non attribué → **`471`** (libellé « Opérations à classer (compte d'attente) », ajouté dans `Categorizer.obtenirLibelleCompte`). Un **bandeau** en tête de liste indique le nombre d'opérations à classer avec un bouton « Classer ». Bilan : `471` va à l'actif s'il est débiteur, au passif s'il est créditeur. |
| § 4.6 Chiffres incohérents | `Books` et `RadarEcheances` lisent `microRates.js`. |
| § 4.8 Bouton boîte à justificatifs | Renommé « Transmettre à mon comptable (export pré-comptable CSV) ». |
| § 4.9 Code mort | `LivreRecettes.svelte` supprimé ; test `'societe'` retiré de `EspaceTPE.svelte`. |
| § 4.10 Conservation | Bouton **« Archive complète (ZIP 10 ans) »** en bas des documents → `downloadCompleteArchive` (FEC 18 colonnes + registres + historique bancaire + LISEZ-MOI). |

### Nouveaux exports (tous en CSV, sauf PV en TXT)
`COMPTE_RESULTAT_*`, `REGISTRE_IMMOBILISATIONS_*`, `DECLARATION_2035_*`, `DECLARATION_2072_*`, `ANNEXE_*`, `BUDGET_PREVISIONNEL_*`, `PV_AG_*.txt` — plus les exports existants dont les noms de fichiers suivent désormais l'exercice.

### Positionnement & CGU (22/12/2026)
- **Disclaimer** ajouté en tête de « Mes documents » : « Documents préparatoires établis à partir de vos écritures validées. Tito ne délivre ni attestation ni certification : vous restez responsable de vos déclarations. »
- **CGU (CguModal)** : bloc « Positionnement légal » complété (« ni conseil fiscal personnalisé ni télétransmission de déclarations officielles ») ; article 1 mis à jour (liste réelle des documents/états générés) ; article 3 reformulé sans référence contestée (suppression de « L. 123-28 du Code de commerce » pour le livre des recettes micro, FEC → « au format DGFiP prévu par l'Art. L. 47 A-1 du LPF »), mention « documents préparatoires » et « l'Utilisateur demeure seul responsable de ses déclarations officielles ».
- **Badges micro** : « ART. 286 CGI » et « ART. 286 TER CGI » retirés (carte livre des recettes → « OBLIGATOIRE · À CONSERVER 10 ANS » ; registre des achats → « OBLIGATOIRE SI VENTE DE MARCHANDISES · À CONSERVER 10 ANS ») en attendant la confirmation de l'article exact par un expert-comptable (un seul endroit à modifier : `src/lib/obligations.js`).
- **Toast FEC** : « FEC conforme DGFiP » → « FEC au format DGFiP (18 colonnes) ».

### Ce qui reste à faire (hors périmètre de cette passe)
- **Quittances de loyer (SCI)** et **suivi des subventions (Cerfa 15059, asso)** : fonctionnalités à part entière, non implémentées.
- **Liasse fiscale** et **déclarations de TVA** : cartes de renvoi uniquement (pas de génération EDI).
- **Annexe, budget prévisionnel, PV d'AG** : trames à compléter à la main (champs « à compléter », signatures, date).
- **Amortissements** : le registre des immobilisations liste les acquisitions ; les colonnes amortissement / VNC sont à remplir par un professionnel.
- Les **montants légaux** (taux, plafonds) de `microRates.js` restent à valider avec un expert-comptable pour l'année en cours.






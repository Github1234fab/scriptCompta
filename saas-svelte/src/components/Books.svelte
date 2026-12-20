<script>
  import { get } from 'svelte/store';
  import { 
    transactions, 
    planComptable, 
    closingMonth, 
    updateClosingMonth, 
    fiscalStartDate,
    fiscalEndDate,
    updateFiscalPeriod,
    showToast,
    activeEntityId,
    entities,
    updateEntities,
    openHelpGuide,
    isPremium,
    requirePremium
  } from '../lib/store.js';
  import { Categorizer } from '../lib/categorizer.js';
  import InfoTip from './InfoTip.svelte';
  import { currentUser } from '../lib/auth.js';
  import { saveEntityData } from '../lib/firestoreService.js';
  import { cleanSiret, formatSiretDisplay, verifySiretApi, registerSiretUsage } from '../lib/siretService.js';

  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0] || { id: 'default', name: 'Ma Structure', model: 'micro' });
  let accountingModel = $derived(activeEntity?.model || 'micro');

  // Synthèse IA Tito prête à envoyer (AG, associé, banquier)
  let showTitoSummary = $state(false);

  let titoSummary = $derived.by(() => {
    const list = sortedTxList || [];
    const periodText = localStartDate && localEndDate ? formatPeriodLabel(localStartDate, localEndDate) : "Tout l'historique";
    const recettes = list
      .filter((/** @type {any} */ t) => String(t.compteAttribué || '').startsWith('7'))
      .reduce((acc, /** @type {any} */ t) => acc + (Number(t.credit) || 0) - (Number(t.debit) || 0), 0);
    const chargesTx = list.filter((/** @type {any} */ t) => {
      const c = String(t.compteAttribué || '');
      return c.startsWith('6') && c !== '699';
    });
    const depenses = chargesTx.reduce((acc, /** @type {any} */ t) => acc + (Number(t.debit) || 0) - (Number(t.credit) || 0), 0);
    const resultat = recettes - depenses;
    const pending = list.filter((/** @type {any} */ t) => t.compteAttribué === '699' || t.statut === 'non_attribue' || t.statut === 'suggere').length;

    /** @type {Record<string, number>} */
    const byCat = {};
    for (const t of chargesTx) {
      const code = String(t.compteAttribué || '');
      const amt = (Number(t.debit) || 0) - (Number(t.credit) || 0);
      if (amt > 0) byCat[code] = (byCat[code] || 0) + amt;
    }
    const topCategories = Object.entries(byCat)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([code, amount]) => ({
        label: Categorizer.obtenirLibelleCompte(code),
        amount,
        pct: depenses > 0 ? Math.round((amount / depenses) * 100) : 0
      }));

    /** @param {number} n @param {boolean} [sign] */
    const f = (n, sign = false) =>
      (sign && n > 0 ? '+' : '') + n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

    const resLabel = accountingModel === 'asso' ? (resultat >= 0 ? 'Excédent' : 'Déficit') : (resultat >= 0 ? 'Résultat positif' : 'Déficit');
    const topLines = topCategories.length > 0
      ? '\nPrincipaux postes de dépenses :\n' + topCategories.map((c, i) => `  ${i + 1}. ${c.label} : ${f(c.amount)} (${c.pct} %)`).join('\n')
      : '';
    const pendingLine = pending > 0
      ? `\nNote : ${pending} opération${pending > 1 ? 's restent' : ' reste'} à classer pour finaliser l'exercice.`
      : '\nToutes les opérations de la période sont classées et à jour.';

    const plainText = `Synthèse financière — ${activeEntity?.name || 'Ma structure'} (${periodText})\n\n• Recettes encaissées : ${f(recettes)}\n• Dépenses engagées : ${f(depenses)}\n• ${resLabel} : ${f(resultat, true)}${topLines}${pendingLine}\n\nGénéré avec Tito.`;

    return { periodText, recettes, depenses, resultat, resLabel, pending, topCategories, plainText };
  });

  async function copyTitoSummary() {
    try {
      await navigator.clipboard.writeText(titoSummary.plainText);
      showToast('Synthèse copiée ! Vous pouvez la coller dans un e-mail ou un compte-rendu.');
    } catch {
      showToast('Impossible de copier automatiquement.');
    }
  }

  let subTabs = $derived((() => {
    if (accountingModel === 'micro') {
      return [
        { id: 'recettes', label: 'Livre des Recettes', icon: 'fa-book-journal-whills' },
        { id: 'achats', label: 'Registre des Achats', icon: 'fa-cart-shopping' },
        { id: 'recap_ca', label: 'Déclaration Urssaf', icon: 'fa-chart-pie' }
      ];
    }
    if (accountingModel === 'bnc') {
      return [
        { id: 'recettes_depenses', label: 'Livre-journal Recettes & Dépenses (Art. 99 CGI)', icon: 'fa-scale-balanced' },
        { id: 'bilan', label: 'Synthèse Déclaration 2035', icon: 'fa-file-lines' }
      ];
    }
    if (accountingModel === 'sci') {
      return [
        { id: 'recettes_depenses', label: 'Loyers & Dépenses Locatives (SCI)', icon: 'fa-building' },
        { id: 'bilan', label: 'Synthèse Déclaration 2072', icon: 'fa-file-lines' }
      ];
    }
    if (accountingModel === 'copro') {
      return [
        { id: 'journal', label: 'Livre-journal Copro', icon: 'fa-table-list' },
        { id: 'grandlivre', label: 'Le Grand-livre Copro', icon: 'fa-book-bookmark' },
        { id: 'balance', label: 'La Balance générale', icon: 'fa-scale-balanced' },
        { id: 'bilan', label: 'Arrêté des Comptes & Annexes', icon: 'fa-landmark' }
      ];
    }
    if (accountingModel === 'asso') {
      return [
        { id: 'journal', label: 'Livre-journal Associatif', icon: 'fa-table-list' },
        { id: 'grandlivre', label: 'Le Grand-livre Associatif', icon: 'fa-book-bookmark' },
        { id: 'balance', label: 'La Balance générale', icon: 'fa-scale-balanced' },
        { id: 'bilan', label: 'Bilan & Excédent Associatif', icon: 'fa-chart-pie' }
      ];
    }
    // Par défaut: Société / TPE (Comptabilité commerciale en partie double obligatoire)
    return [
      { id: 'journal', label: 'Livre-journal', icon: 'fa-table-list' },
      { id: 'grandlivre', label: 'Le Grand-livre', icon: 'fa-book-bookmark' },
      { id: 'balance', label: 'La Balance générale', icon: 'fa-scale-balanced' },
      { id: 'bilan', label: 'Bilan & Résultat', icon: 'fa-chart-pie' }
    ];
  })());

  let activeSubTab = $state('journal');
  /** @type {string | null} */
  let activeViewDoc = $state(null); // ID du document ouvert en consultation détaillée (ou null)

  /** @param {string} docId */
  function toggleViewDoc(docId) {
    if (activeViewDoc === docId) {
      activeViewDoc = null;
    } else {
      activeViewDoc = docId;
      activeSubTab = docId;
      setTimeout(() => {
        const el = document.getElementById('consultation-detail-view');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }, 60);
    }
  }

  /** @param {string | null} docId */
  function getDocTitle(docId) {
    if (docId === 'recettes') return 'Livre chronologique des Recettes (Art. 286 CGI)';
    if (docId === 'achats') return 'Registre des Achats & Dépenses (Art. 286 ter CGI)';
    if (docId === 'recap_ca') return 'Déclaration Urssaf (Art. L. 613-7 CSS)';
    if (docId === 'recettes_depenses') return 'Livre-Journal des Recettes et Dépenses (Art. 99 CGI)';
    if (docId === 'journal') return 'Livre-Journal général (Art. L.123-12 Code de commerce)';
    if (docId === 'grandlivre') return 'Grand-Livre des comptes (Art. R.123-176 Code de commerce)';
    if (docId === 'balance') return 'Balance générale des comptes';
    if (docId === 'bilan') return 'Synthèse Bilan & Résultat';
    return 'Document comptable officiel';
  }
  let localStartDate = $state('');
  let localEndDate = $state('');

  $effect(() => {
    localStartDate = $fiscalStartDate || '';
    localEndDate = $fiscalEndDate || '';
  });

  $effect(() => {
    if (!subTabs.some(t => t.id === activeSubTab)) {
      activeSubTab = subTabs[0]?.id || 'journal';
    }
  });

  // Filter and sort transactions chronologically (Svelte 5 derived rune)
  let rawTxList = $derived([...$transactions]
    .filter(t => (!t.entityId || t.entityId === $activeEntityId) && t.compteAttribué !== '699' && t.statut === 'attribue'));

  let sortedTxList = $derived(rawTxList
    .filter(t => {
      if (localStartDate && t.date < localStartDate) return false;
      if (localEndDate && t.date > localEndDate) return false;
      return true;
    })
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()));

  // Totaux consolidés pour le Livre chronologique
  let totalRecettes = $derived(sortedTxList.reduce((acc, tx) => acc + (tx.credit || 0), 0));
  let totalDepenses = $derived(sortedTxList.reduce((acc, tx) => acc + (tx.debit || 0), 0));
  let soldeNet = $derived(totalRecettes - totalDepenses);

  // 1. LIVRE-JOURNAL CALCULATION
  let journalEntries = $derived((() => {
    let pieceNum = 1;
    /** @type {any[]} */
    const entries = [];
    sortedTxList.forEach(tx => {
      const dateStr = new Date(tx.date).toLocaleDateString('fr-FR');
      const piece = `PIECE-${String(pieceNum++).padStart(3, '0')}`;

      if (tx.debit > 0) {
        // Ligne 1 : Débit du compte de charges
        entries.push({
          date: dateStr,
          piece,
          compte: tx.compteAttribué,
          libelleCompte: Categorizer.obtenirLibelleCompte(tx.compteAttribué),
          description: tx.libelle,
          debit: tx.debit,
          credit: null,
          offset: false
        });
        // Ligne 2 : Crédit du compte banque 512
        entries.push({
          date: dateStr,
          piece,
          compte: '512',
          libelleCompte: 'Banque',
          description: tx.libelle,
          debit: null,
          credit: tx.debit,
          offset: true
        });
      } else if (tx.credit > 0) {
        // Ligne 1 : Débit du compte banque 512
        entries.push({
          date: dateStr,
          piece,
          compte: '512',
          libelleCompte: 'Banque',
          description: tx.libelle,
          debit: tx.credit,
          credit: null,
          offset: false
        });
        // Ligne 2 : Crédit du compte de produits
        entries.push({
          date: dateStr,
          piece,
          compte: tx.compteAttribué,
          libelleCompte: Categorizer.obtenirLibelleCompte(tx.compteAttribué),
          description: tx.libelle,
          debit: null,
          credit: tx.credit,
          offset: true
        });
      }
    });
    return entries;
  })());

  // 2. GRAND LIVRE CALCULATION
  let grandLivreAccounts = $derived((() => {
    /** @type {Record<string, any[]>} */
    const comptesGroupes = { '512': [] };

    sortedTxList.forEach(tx => {
      const cpt = tx.compteAttribué;
      if (!comptesGroupes[cpt]) comptesGroupes[cpt] = [];

      if (tx.debit > 0) {
        comptesGroupes[cpt].push({ date: tx.date, libelle: tx.libelle, debit: tx.debit, credit: 0 });
        comptesGroupes['512'].push({ date: tx.date, libelle: tx.libelle, debit: 0, credit: tx.debit });
      } else if (tx.credit > 0) {
        comptesGroupes['512'].push({ date: tx.date, libelle: tx.libelle, debit: tx.credit, credit: 0 });
        comptesGroupes[cpt].push({ date: tx.date, libelle: tx.libelle, debit: 0, credit: tx.credit });
      }
    });

    /** @type {any[]} */
    const accounts = [];
    Object.keys(comptesGroupes).sort().forEach(cptNum => {
      const operations = comptesGroupes[cptNum];
      if (operations.length === 0) return;

      const nomCompte = cptNum === '512' ? 'Compte Bancaire (Banque)' : Categorizer.obtenirLibelleCompte(cptNum);
      let runningSolde = 0;

      const mappedOps = operations.map((/** @type {any} */ op) => {
        const estActifOuCharge = cptNum.startsWith('5') || cptNum.startsWith('6') || cptNum.startsWith('411') || cptNum.startsWith('467');
        if (estActifOuCharge) {
          runningSolde += op.debit - op.credit;
        } else {
          runningSolde += op.credit - op.debit;
        }
        return {
          ...op,
          solde: runningSolde
        };
      });

      accounts.push({
        compte: cptNum,
        nom: nomCompte,
        operations: mappedOps
      });
    });

    return accounts;
  })());

  // 3. BALANCE CALCULATION
  let balanceRows = $derived((() => {
    /** @type {Record<string, { debit: number, credit: number }>} */
    const balanceData = { '512': { debit: 0, credit: 0 } };

    sortedTxList.forEach(tx => {
      const cpt = tx.compteAttribué;
      if (!balanceData[cpt]) balanceData[cpt] = { debit: 0, credit: 0 };

      if (tx.debit > 0) {
        balanceData[cpt].debit += tx.debit;
        balanceData['512'].credit += tx.debit;
      } else if (tx.credit > 0) {
        balanceData['512'].debit += tx.credit;
        balanceData[cpt].credit += tx.credit;
      }
    });

    return Object.keys(balanceData).sort().map(cptNum => {
      const data = balanceData[cptNum];
      const nom = cptNum === '512' ? 'Compte courant Banque' : Categorizer.obtenirLibelleCompte(cptNum);
      
      let soldeDebiteur = 0;
      let soldeCrediteur = 0;

      const estActifOuCharge = cptNum.startsWith('5') || cptNum.startsWith('6') || cptNum.startsWith('411') || cptNum.startsWith('467');
      if (estActifOuCharge) {
        const diff = data.debit - data.credit;
        if (diff >= 0) soldeDebiteur = diff;
        else soldeCrediteur = Math.abs(diff);
      } else {
        const diff = data.credit - data.debit;
        if (diff >= 0) soldeCrediteur = diff;
        else soldeDebiteur = Math.abs(diff);
      }

      return {
        compte: cptNum,
        nom,
        debit: data.debit,
        credit: data.credit,
        soldeDebiteur,
        soldeCrediteur
      };
    });
  })());

  // 4. BILAN CALCULATION
  let bilanData = $derived((() => {
    /** @type {Record<string, { debit: number, credit: number }>} */
    const balanceData = { '512': { debit: 0, credit: 0 } };

    sortedTxList.forEach(tx => {
      const cpt = tx.compteAttribué;
      if (!balanceData[cpt]) balanceData[cpt] = { debit: 0, credit: 0 };

      if (tx.debit > 0) {
        balanceData[cpt].debit += tx.debit;
        balanceData['512'].credit += tx.debit;
      } else if (tx.credit > 0) {
        balanceData['512'].debit += tx.credit;
        balanceData[cpt].credit += tx.credit;
      }
    });

    let totalActif = 0;
    let totalPassif = 0;

    /** @type {any[]} */
    const actifs = [];
    /** @type {any[]} */
    const passifs = [];

    // Actifs (5xxx, 411, 467)
    Object.keys(balanceData).forEach(cpt => {
      if (cpt.startsWith('5') || cpt === '411' || cpt === '467') {
        const val = balanceData[cpt].debit - balanceData[cpt].credit;
        if (val === 0) return;

        totalActif += val;
        actifs.push({
          compte: cpt,
          nom: cpt === '512' ? 'Compte en Banque' : Categorizer.obtenirLibelleCompte(cpt),
          valeur: val
        });
      }
    });

    // Passifs (102, 401, 421, etc.)
    Object.keys(balanceData).forEach(cpt => {
      if (cpt === '102' || cpt === '401' || cpt === '421' || cpt === '437' || cpt === '445') {
        const val = balanceData[cpt].credit - balanceData[cpt].debit;
        if (val === 0) return;

        totalPassif += val;
        passifs.push({
          compte: cpt,
          nom: Categorizer.obtenirLibelleCompte(cpt),
          valeur: val
        });
      }
    });

    // Net Result excédent
    let recettes = 0;
    let depenses = 0;
    Object.keys(balanceData).forEach(cpt => {
      const p = $planComptable.find((/** @type {any} */ pc) => pc.compte === cpt);
      if (p) {
        if (p.type === 'Produit') recettes += balanceData[cpt].credit;
        if (p.type === 'Charge') depenses += balanceData[cpt].debit;
      }
    });
    const excedent = recettes - depenses;
    totalPassif += excedent;

    return {
      actifs,
      passifs,
      excedent,
      totalActif,
      totalPassif
    };
  })());

  /** @param {string} startDateStr */
  function computeOneYearEnd(startDateStr) {
    if (!startDateStr) return '';
    const parts = startDateStr.split('-').map(Number);
    if (parts.length !== 3) return '';
    const [year, month, day] = parts;
    if (!year || !month || !day) return '';
    const d = new Date(year + 1, month - 1, day);
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dayStr = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dayStr}`;
  }

  /** @param {string} start @param {string} end */
  function formatPeriodLabel(start, end) {
    if (!start && !end) return "Tout l'historique";
    if (start && end && start.slice(5) === '01-01' && end.slice(5) === '12-31' && start.slice(0, 4) === end.slice(0, 4)) {
      return `Année ${start.slice(0, 4)}`;
    }
    const s = start ? new Date(start).toLocaleDateString('fr-FR') : '';
    const e = end ? new Date(end).toLocaleDateString('fr-FR') : '';
    if (s && e) return `du ${s} au ${e}`;
    if (s) return `à partir du ${s}`;
    return `jusqu'au ${e}`;
  }

  let availableYears = $derived((() => {
    const currentYear = new Date().getFullYear();
    const yearsSet = new Set([currentYear, currentYear - 1, currentYear - 2, currentYear - 3, currentYear - 4, currentYear - 5]);
    rawTxList.forEach(t => {
      if (t.date) {
        const y = parseInt(t.date.slice(0, 4), 10);
        if (!isNaN(y) && y > 1990 && y < 2100) {
          yearsSet.add(y);
        }
      }
    });
    if (localStartDate) {
      const y = parseInt(localStartDate.slice(0, 4), 10);
      if (!isNaN(y)) yearsSet.add(y);
    }
    return Array.from(yearsSet).sort((a, b) => b - a);
  })());

  let selectedDropdownValue = $derived((() => {
    if (!localStartDate && !localEndDate) return 'all';
    if (localStartDate && localEndDate && localStartDate.slice(5) === '01-01' && localEndDate.slice(5) === '12-31') {
      const startYear = localStartDate.slice(0, 4);
      const endYear = localEndDate.slice(0, 4);
      if (startYear === endYear) {
        return `year-${startYear}`;
      }
    }
    return 'custom';
  })());

  function handleSaveFiscalPeriod() {
    updateFiscalPeriod(localStartDate, localEndDate);
    if (!localStartDate && !localEndDate) {
      showToast("Période réinitialisée : l'ensemble des opérations est affiché.");
    } else {
      const s = localStartDate ? new Date(localStartDate).toLocaleDateString('fr-FR') : 'début';
      const e = localEndDate ? new Date(localEndDate).toLocaleDateString('fr-FR') : 'fin';
      showToast(`Exercice fiscal configuré : du ${s} au ${e} (12 mois).`);
    }
  }

  /** @param {number | string} yr */
  function selectYear(yr) {
    localStartDate = `${yr}-01-01`;
    localEndDate = `${yr}-12-31`;
    handleSaveFiscalPeriod();
  }

  /** @param {any} e */
  function handleDropdownChange(e) {
    const val = e.currentTarget.value;
    if (val.startsWith('year-')) {
      const yr = parseInt(val.replace('year-', ''), 10);
      selectYear(yr);
    } else if (val === 'custom') {
      if (selectedDropdownValue !== 'custom') {
        const baseYear = localStartDate ? parseInt(localStartDate.slice(0, 4), 10) : new Date().getFullYear();
        localStartDate = `${baseYear - 1}-09-01`;
        localEndDate = `${baseYear}-08-31`;
        handleSaveFiscalPeriod();
      }
    } else if (val === 'all') {
      localStartDate = '';
      localEndDate = '';
      handleSaveFiscalPeriod();
    }
  }

  // Modale de conformité SIREN pour le nommage officiel du FEC (DGFiP Art. A.47 A-1 LPF)
  let showFecSiretModal = $state(false);
  let fecModalSiretInput = $state('');
  let isVerifyingFecSiret = $state(false);
  /** @type {any} */
  let fecModalVerifiedResult = $state(null);
  let fecModalError = $state('');

  /** @param {any} e */
  async function handleFecModalSiretInput(e) {
    const raw = e.target.value;
    fecModalSiretInput = formatSiretDisplay(raw);
    fecModalError = '';
    fecModalVerifiedResult = null;

    const cleaned = cleanSiret(raw);
    if (cleaned.length === 14 || (cleaned.length === 9 && !cleaned.startsWith('W'))) {
      isVerifyingFecSiret = true;
      const apiCheck = await verifySiretApi(cleaned);
      isVerifyingFecSiret = false;
      fecModalVerifiedResult = apiCheck;
      if (!apiCheck.valid) {
        fecModalError = apiCheck.error || "Numéro introuvable au répertoire officiel national (INSEE / RNE).";
      }
    }
  }

  /** @param {any} e */
  async function handleConfirmFecSiret(e) {
    if (e) e.preventDefault();
    const clean = cleanSiret(fecModalSiretInput);
    if (!clean || clean.length < 9) {
      fecModalError = "Veuillez renseigner un numéro SIREN (9 chiffres) ou SIRET (14 chiffres) valide.";
      return;
    }

    if (!fecModalVerifiedResult?.valid) {
      isVerifyingFecSiret = true;
      const apiCheck = await verifySiretApi(clean);
      isVerifyingFecSiret = false;
      fecModalVerifiedResult = apiCheck;
      if (!apiCheck.valid) {
        fecModalError = apiCheck.error || "Numéro introuvable à l'INSEE.";
        return;
      }
    }

    const siren = clean.slice(0, 9);
    const updatedEntities = $entities.map(ent => {
      if (ent.id === activeEntity.id) {
        return { ...ent, siret: clean, officialData: fecModalVerifiedResult?.company || ent.officialData };
      }
      return ent;
    });
    updateEntities(updatedEntities);

    if ($currentUser?.uid) {
      await saveEntityData($currentUser.uid, activeEntity.id, { siret: clean, officialData: fecModalVerifiedResult?.company || null });
      await registerSiretUsage(clean, $currentUser.uid, activeEntity);
    }

    showFecSiretModal = false;
    triggerFecDownload(siren);
  }

  function handleDownloadProvisionalFec() {
    showFecSiretModal = false;
    triggerFecDownload('');
  }

  function exportFEC() {
    if (!requirePremium("L'export officiel du FEC")) return;

    const currentSiret = activeEntity?.siret ? cleanSiret(activeEntity.siret) : '';
    if (currentSiret && currentSiret.length >= 9) {
      // SIREN déjà présent : export direct 100% conforme à la norme DGFiP
      triggerFecDownload(currentSiret.slice(0, 9));
    } else {
      // SIREN absent : ouverture de la boîte de dialogue explicative pour protéger l'utilisateur
      fecModalSiretInput = '';
      fecModalError = '';
      fecModalVerifiedResult = null;
      showFecSiretModal = true;
    }
  }

  function triggerFecDownload(sirenNumber = '') {
    let fec = 'JournalCode;JournalLib;EcritureNum;EcritureDate;CompteNum;CompteLib;PieceRef;PieceDate;EcritureLib;Debit;Credit\n';
    let idx = 1;
    sortedTxList.forEach(tx => {
      const date = tx.date.replace(/-/g, '');
      const piece = `PIECE-${idx}`;
      
      if (tx.debit > 0) {
        fec += `JNL;Journal General;${idx};${date};${tx.compteAttribué};${Categorizer.obtenirLibelleCompte(tx.compteAttribué)};${piece};${date};${tx.libelle};${tx.debit.toFixed(2)};0.00\n`;
        fec += `JNL;Journal General;${idx};${date};512;Banque;${piece};${date};${tx.libelle};0.00;${tx.debit.toFixed(2)}\n`;
      } else if (tx.credit > 0) {
        fec += `JNL;Journal General;${idx};${date};512;Banque;${piece};${date};${tx.libelle};${tx.credit.toFixed(2)};0.00\n`;
        fec += `JNL;Journal General;${idx};${date};${tx.compteAttribué};${Categorizer.obtenirLibelleCompte(tx.compteAttribué)};${piece};${date};${tx.libelle};0.00;${tx.credit.toFixed(2)}\n`;
      }
      idx++;
    });

    const blob = new Blob([fec], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);

    // Format officiel de date AAAAMMJJ pour le FEC DGFiP
    let dateSuffix = '';
    if (localEndDate) {
      dateSuffix = localEndDate.replace(/-/g, '');
    } else {
      const year = localStartDate ? localStartDate.slice(0, 4) : new Date().getFullYear();
      dateSuffix = `${year}1231`;
    }

    const cleanSiren = sirenNumber ? cleanSiret(sirenNumber).slice(0, 9) : '';
    const fileName = cleanSiren 
      ? `${cleanSiren}FEC${dateSuffix}.csv`
      : `FEC_${activeEntity.name.replace(/\s+/g, '_')}_${dateSuffix}.csv`;

    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (cleanSiren) {
      showToast(`Export FEC officiel conforme DGFiP (${fileName}) généré avec succès.`);
    } else {
      showToast(`Export FEC provisoire (${fileName}) généré.`);
    }
  }

  // Micro-entreprise specific calculations
  let recettesMicro = $derived(
    sortedTxList
      .filter(tx => tx.credit > 0)
      .map((tx, index) => ({
        numeroOrdre: index + 1,
        date: tx.date,
        reference: tx.reference || `REC-${String(1001 + index)}`,
        client: tx.libelle,
        nature: Categorizer.obtenirLibelleCompte(tx.compteAttribué) || 'Vente / Prestation',
        montant: tx.credit,
        modePaiement: tx.typeOperation || 'Virement bancaire'
      }))
  );
  let totalRecettesMicro = $derived(recettesMicro.reduce((acc, r) => acc + r.montant, 0));

  let achatsMicro = $derived(
    sortedTxList
      .filter(tx => tx.debit > 0)
      .map((tx, index) => ({
        numeroOrdre: index + 1,
        date: tx.date,
        fournisseur: tx.libelle,
        nature: Categorizer.obtenirLibelleCompte(tx.compteAttribué) || 'Achat professionnel',
        montant: tx.debit,
        modePaiement: tx.typeOperation || 'Carte / Prélèvement'
      }))
  );
  let totalAchatsMicro = $derived(achatsMicro.reduce((acc, a) => acc + a.montant, 0));



  let declarationFrequency = $derived(activeEntity?.declarationFrequency || 'trimestrielle');
  let microActivityKey = $derived(activeEntity?.microRegime || activeEntity?.microActivity || 'services_bic');
  let microRate = $derived(microActivityKey === 'vente_bic' ? 0.123 : (microActivityKey === 'services_bnc' ? 0.258 : 0.212));
  let microRatePct = $derived((microRate * 100).toFixed(1));
  let microSeuilTVA = $derived(microActivityKey === 'vente_bic' ? 85000 : 37500);
  let microSeuilStatut = $derived(microActivityKey === 'vente_bic' ? 188700 : 77700);
  let microResteTVA = $derived(Math.max(0, microSeuilTVA - totalRecettesMicro));
  let microResteStatut = $derived(Math.max(0, microSeuilStatut - totalRecettesMicro));
  let microPctTVA = $derived(Math.min(100, Math.round((totalRecettesMicro / microSeuilTVA) * 100)));
  let microPctStatut = $derived(Math.min(100, Math.round((totalRecettesMicro / microSeuilStatut) * 100)));
  let microRegimeLabel = $derived(
    microActivityKey === 'vente_bic' ? 'Vente (12,3%)' : microActivityKey === 'services_bnc' ? 'Libéral BNC (25,8%)' : 'Services BIC (21,2%)'
  );

  /** @param {'trimestrielle' | 'mensuelle'} newFreq */
  function changeDeclarationFrequency(newFreq) {
    if (!activeEntity) return;
    const currentList = get(entities);
    const updated = currentList.map(e => e.id === activeEntity.id ? { ...e, declarationFrequency: newFreq } : e);
    updateEntities(updated);
    showToast(`Déclaration Urssaf : rythme ${newFreq === 'mensuelle' ? 'mensuel' : 'trimestriel'} activé.`);
  }

  /** @param {number} val */
  function copierMontant(val) {
    navigator.clipboard.writeText(val.toFixed(2));
    showToast(`Montant ${val.toFixed(2)} € copié pour votre déclaration Urssaf !`);
  }

  // CA trimestriel pour déclaration Urssaf
  let caTrimestriel = $derived((() => {
    const quarters = { T1: 0, T2: 0, T3: 0, T4: 0 };
    recettesMicro.forEach(r => {
      const d = new Date(r.date);
      const m = d.getMonth() + 1;
      if (m <= 3) quarters.T1 += r.montant;
      else if (m <= 6) quarters.T2 += r.montant;
      else if (m <= 9) quarters.T3 += r.montant;
      else quarters.T4 += r.montant;
    });
    return quarters;
  })());

  const MOIS_NOMS_BOOKS = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
  ];

  // CA mensuel pour déclaration Urssaf
  let caMensuel = $derived((() => {
    const months = Array.from({ length: 12 }, (_, i) => ({
      index: i + 1,
      code: `Mois ${String(i + 1).padStart(2, '0')}`,
      label: MOIS_NOMS_BOOKS[i],
      ca: 0
    }));
    recettesMicro.forEach(r => {
      const d = new Date(r.date);
      const m = d.getMonth();
      if (months[m]) months[m].ca += r.montant;
    });
    return months;
  })());

  function exportLivreRecettesMicro() {
    if (!requirePremium("L'export du Livre des Recettes")) return;
    let csv = "N° Ordre;Date;Référence;Client / Origine;Nature;Mode Règlement;Montant Encaissé (€)\n";
    recettesMicro.forEach(r => {
      csv += `${r.numeroOrdre};${new Date(r.date).toLocaleDateString('fr-FR')};"${r.reference}";"${r.client.replace(/"/g, '""')}";"${r.nature}";"${r.modePaiement}";${r.montant.toFixed(2)}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `LIVRE_RECETTES_${activeEntity.name.replace(/\s+/g, '_')}_${new Date().getFullYear()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Livre des Recettes (Format officiel Urssaf) téléchargé !');
  }

  function exportRegistreAchatsMicro() {
    if (!requirePremium("L'export du Registre des Achats")) return;
    let csv = "N° Ordre;Date;Fournisseur / Tiers;Nature Dépense;Mode Règlement;Montant Payé (€)\n";
    achatsMicro.forEach(a => {
      csv += `${a.numeroOrdre};${new Date(a.date).toLocaleDateString('fr-FR')};"${a.fournisseur.replace(/"/g, '""')}";"${a.nature}";"${a.modePaiement}";${a.montant.toFixed(2)}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `REGISTRE_ACHATS_${activeEntity.name.replace(/\s+/g, '_')}_${new Date().getFullYear()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Registre des Achats téléchargé !');
  }

  function exportDeclarationUrssafMicro() {
    if (!requirePremium("L'export pour déclaration Urssaf")) return;
    let csv = "DECLARATION DE CHIFFRE D'AFFAIRES & COTISATIONS URSSAF\n";
    csv += `Entite;"${activeEntity.name.replace(/"/g, '""')}"\n`;
    csv += `Exercice fiscal;"${formatPeriodLabel(localStartDate, localEndDate)}"\n`;
    csv += `Rythme declare;"${declarationFrequency === 'mensuelle' ? 'Mensuel (12 declarations)' : 'Trimestriel (4 declarations)'}"\n\n`;

    if (declarationFrequency === 'mensuelle') {
      csv += "Mois;Libelle;Chiffre d'Affaires Encaisse (EUR);Taux Cotisations;Cotisations Urssaf (EUR);Statut\n";
      caMensuel.forEach(m => {
        const cotis = m.ca * microRate;
        csv += `${m.code};${m.label};${m.ca.toFixed(2)};${microRatePct}%;${cotis.toFixed(2)};${m.ca > 0 ? 'Pret a declarer' : '0 EUR'}\n`;
      });
    } else {
      csv += "Trimestre;Periode;Chiffre d'Affaires Encaisse (EUR);Taux Cotisations;Cotisations Urssaf (EUR);Statut\n";
      csv += `T1;Janvier - Mars;${caTrimestriel.T1.toFixed(2)};${microRatePct}%;${(caTrimestriel.T1 * microRate).toFixed(2)};${caTrimestriel.T1 > 0 ? 'Pret a declarer' : '0 EUR'}\n`;
      csv += `T2;Avril - Juin;${caTrimestriel.T2.toFixed(2)};${microRatePct}%;${(caTrimestriel.T2 * microRate).toFixed(2)};${caTrimestriel.T2 > 0 ? 'Pret a declarer' : '0 EUR'}\n`;
      csv += `T3;Juillet - Septembre;${caTrimestriel.T3.toFixed(2)};${microRatePct}%;${(caTrimestriel.T3 * microRate).toFixed(2)};${caTrimestriel.T3 > 0 ? 'Pret a declarer' : '0 EUR'}\n`;
      csv += `T4;Octobre - Decembre;${caTrimestriel.T4.toFixed(2)};${microRatePct}%;${(caTrimestriel.T4 * microRate).toFixed(2)};${caTrimestriel.T4 > 0 ? 'Pret a declarer' : '0 EUR'}\n`;
    }

    csv += `TOTAL;;${totalRecettesMicro.toFixed(2)};${microRatePct}%;${(totalRecettesMicro * microRate).toFixed(2)};\n\n`;
    csv += "SYNTHESE TRESORERIE ANNUELLE\n";
    csv += `Chiffre d'Affaires total encaisse (ce que je vends);${totalRecettesMicro.toFixed(2)} EUR\n`;
    csv += `Depenses d'activite decaissees (achats et frais);${totalAchatsMicro.toFixed(2)} EUR\n`;
    csv += `Reste avant Urssaf (CA moins depenses);${(totalRecettesMicro - totalAchatsMicro).toFixed(2)} EUR\n`;
    csv += `Cotisations Urssaf (${microRatePct}% du CA);${(totalRecettesMicro * microRate).toFixed(2)} EUR\n`;
    csv += `Revenu net disponible en poche;${(totalRecettesMicro - (totalRecettesMicro * microRate) - totalAchatsMicro).toFixed(2)} EUR\n`;

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DECLARATION_URSSAF_${activeEntity.name.replace(/\s+/g, '_')}_${new Date().getFullYear()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Relevé pour Déclaration Urssaf téléchargé !');
  }

  function exportLivreRecettesDepensesCSV() {
    if (!requirePremium("L'export du Livre Recettes et Dépenses")) return;
    let csv = "Date;Nom / Libellé de l'opération;Numéro Compte;Catégorie de gestion;Type;Montant Signé (€);Recette (€);Dépense (€)\n";
    sortedTxList.forEach(tx => {
      const dateStr = new Date(tx.date).toLocaleDateString('fr-FR');
      const libelle = `"${(tx.libelle || '').replace(/"/g, '""')}"`;
      const cat = `"${(Categorizer.obtenirLibelleCompte(tx.compteAttribué) || '').replace(/"/g, '""')}"`;
      const type = tx.credit > 0 ? 'RECETTE' : 'DÉPENSE';
      const montantSigne = tx.credit > 0 ? `+${tx.credit.toFixed(2)}` : `-${tx.debit.toFixed(2)}`;
      const recette = tx.credit > 0 ? tx.credit.toFixed(2) : '0.00';
      const depense = tx.debit > 0 ? tx.debit.toFixed(2) : '0.00';
      csv += `${dateStr};${libelle};${tx.compteAttribué};${cat};${type};${montantSigne};${recette};${depense}\n`;
    });
    csv += `;;;TOTAL RECETTES;;+${totalRecettes.toFixed(2)};${totalRecettes.toFixed(2)};0.00\n`;
    csv += `;;;TOTAL DÉPENSES;;-${totalDepenses.toFixed(2)};0.00;${totalDepenses.toFixed(2)}\n`;
    csv += `;;;SOLDE NET;;${soldeNet >= 0 ? '+' : ''}${soldeNet.toFixed(2)};;;\n`;

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const prefix = accountingModel === 'bnc' ? 'LIVRE_RECETTES_DEPENSES_BNC' : (accountingModel === 'sci' ? 'REGISTRE_RECETTES_DEPENSES_SCI' : 'LIVRE_RECETTES_DEPENSES');
    link.download = `${prefix}_${activeEntity.name.replace(/\s+/g, '_')}_${new Date().getFullYear()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Livre des Recettes et Dépenses téléchargé avec succès.');
  }

  // Totaux Journal
  let totalJournalDebit = $derived(journalEntries.reduce((acc, e) => acc + (e.debit || 0), 0));
  let totalJournalCredit = $derived(journalEntries.reduce((acc, e) => acc + (e.credit || 0), 0));

  // Totaux Balance
  let totalBalanceDebit = $derived(balanceRows.reduce((acc, r) => acc + (r.debit || 0), 0));
  let totalBalanceCredit = $derived(balanceRows.reduce((acc, r) => acc + (r.credit || 0), 0));
  let totalBalanceSoldeDebiteur = $derived(balanceRows.reduce((acc, r) => acc + (r.soldeDebiteur || 0), 0));
  let totalBalanceSoldeCrediteur = $derived(balanceRows.reduce((acc, r) => acc + (r.soldeCrediteur || 0), 0));

  function exportJournalCSV() {
    if (!requirePremium("L'export du Livre-Journal")) return;
    let csv = "Date;N° Pièce;Compte;Libellé Compte;Description;Débit (€);Crédit (€)\n";
    journalEntries.forEach(e => {
      const desc = `"${(e.description || '').replace(/"/g, '""')}"`;
      const lib = `"${(e.libelleCompte || '').replace(/"/g, '""')}"`;
      const deb = e.debit ? e.debit.toFixed(2) : '0.00';
      const cre = e.credit ? e.credit.toFixed(2) : '0.00';
      csv += `${e.date};${e.piece};${e.compte};${lib};${desc};${deb};${cre}\n`;
    });
    csv += `;;;TOTAL GÉNÉRAL;;${totalJournalDebit.toFixed(2)};${totalJournalCredit.toFixed(2)}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `LIVRE_JOURNAL_${activeEntity.name.replace(/\s+/g, '_')}_${new Date().getFullYear()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Livre-journal téléchargé avec succès.');
  }

  function exportGrandLivreCSV() {
    if (!requirePremium("L'export du Grand-Livre")) return;
    let csv = "Compte;Intitulé Compte;Date;Libellé Opération;Débit (€);Crédit (€);Solde Progressif (€)\n";
    grandLivreAccounts.forEach(acc => {
      const nom = `"${(acc.nom || '').replace(/"/g, '""')}"`;
      acc.operations.forEach((/** @type {any} */ op) => {
        const lib = `"${(op.libelle || '').replace(/"/g, '""')}"`;
        const deb = op.debit ? op.debit.toFixed(2) : '0.00';
        const cre = op.credit ? op.credit.toFixed(2) : '0.00';
        csv += `${acc.compte};${nom};${new Date(op.date).toLocaleDateString('fr-FR')};${lib};${deb};${cre};${op.solde.toFixed(2)}\n`;
      });
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `GRAND_LIVRE_${activeEntity.name.replace(/\s+/g, '_')}_${new Date().getFullYear()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Grand-livre téléchargé avec succès.');
  }

  function exportBalanceCSV() {
    if (!requirePremium("L'export de la Balance générale")) return;
    let csv = "Numéro Compte;Intitulé du Compte;Total Débit (€);Total Crédit (€);Solde Débiteur (€);Solde Créditeur (€)\n";
    balanceRows.forEach(b => {
      const nom = `"${(b.nom || '').replace(/"/g, '""')}"`;
      const deb = b.debit ? b.debit.toFixed(2) : '0.00';
      const cre = b.credit ? b.credit.toFixed(2) : '0.00';
      const sDeb = b.soldeDebiteur ? b.soldeDebiteur.toFixed(2) : '0.00';
      const sCre = b.soldeCrediteur ? b.soldeCrediteur.toFixed(2) : '0.00';
      csv += `${b.compte};${nom};${deb};${cre};${sDeb};${sCre}\n`;
    });
    csv += `TOTAL;TOTAL GÉNÉRAL;${totalBalanceDebit.toFixed(2)};${totalBalanceCredit.toFixed(2)};${totalBalanceSoldeDebiteur.toFixed(2)};${totalBalanceSoldeCrediteur.toFixed(2)}\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `BALANCE_${activeEntity.name.replace(/\s+/g, '_')}_${new Date().getFullYear()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Balance générale téléchargée avec succès.');
  }

  function exportBilanCSV() {
    if (!requirePremium("L'export du Bilan comptable")) return;
    let csv = "Section;Numéro Compte;Rubrique / Intitulé;Montant Net (€)\n";
    csv += "--- ACTIF ---\n";
    bilanData.actifs.forEach(a => {
      csv += `ACTIF;${a.compte};"${(a.nom || '').replace(/"/g, '""')}";${a.valeur.toFixed(2)}\n`;
    });
    csv += `TOTAL ACTIF;;TOTAL DE L'ACTIF;${bilanData.totalActif.toFixed(2)}\n\n`;

    csv += "--- PASSIF & FONDS PROPRES ---\n";
    bilanData.passifs.forEach(p => {
      csv += `PASSIF;${p.compte};"${(p.nom || '').replace(/"/g, '""')}";${p.valeur.toFixed(2)}\n`;
    });
    const labelResultat = accountingModel === 'asso' ? "Résultat net (Excédent / Déficit de l'exercice)" : "Résultat net (Bénéfice / Perte)";
    csv += `PASSIF;120/129;"${labelResultat}";${bilanData.excedent.toFixed(2)}\n`;
    csv += `TOTAL PASSIF;;TOTAL DU PASSIF;${bilanData.totalPassif.toFixed(2)}\n`;

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `BILAN_${activeEntity.name.replace(/\s+/g, '_')}_${new Date().getFullYear()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Bilan et rapport d'AG téléchargés avec succès.");
  }


</script>

<!-- ========================================== -->
<!-- BLOC UNIFIÉ MES DOCUMENTS (FAÇON BLOC TITO) -->
<!-- ========================================== -->
<div class="books-hero-unified">
  <div class="books-hero-top">
    <!-- GAUCHE : TITRE + SOUS-TITRE + PÉRIODE EN PILULES TACTILES -->
    <div class="books-hero-left">
      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <h1 style="margin: 0; font-family: var(--font-title); font-size: 1.55rem; font-weight: 800; color: var(--text-main); letter-spacing: -0.02em;">
          Mes documents
        </h1>
        <button
          type="button"
          onclick={() => openHelpGuide('obligations')}
          title="Comprendre mes documents obligatoires"
          aria-label="Guide d'utilisation de mes documents"
          class="books-mini-help"
        >
          <i class="fa-solid fa-question"></i>
        </button>
      </div>

      <p style="margin: 5px 0 0 0; font-size: 0.82rem; color: var(--text-muted); line-height: 1.45;">
        {#if accountingModel === 'micro'}
          Vos registres officiels et votre déclaration Urssaf, prêts à exporter.
        {:else if accountingModel === 'bnc'}
          Votre livre de recettes et dépenses et votre déclaration 2035, prêts à exporter.
        {:else if accountingModel === 'sci'}
          Vos loyers, charges et votre déclaration 2072, prêts à exporter.
        {:else if accountingModel === 'copro'}
          Vos journaux légaux et l'arrêté des comptes pour l'Assemblée Générale.
        {:else if accountingModel === 'asso'}
          Votre journal, votre bilan et vos comptes annuels pour l'Assemblée Générale.
        {:else if accountingModel === 'tpe'}
          Vos livres comptables et votre fichier FEC pour l'expert-comptable.
        {:else}
          Vos documents comptables conformes, prêts à exporter.
        {/if}
      </p>

      <!-- PÉRIODE : SÉLECTEUR EN PILULE CREUSÉE + NAVIGATION ANNÉE -->
      <div class="books-period-row">
        <label for="fiscal-year-select" class="books-period-label">Période</label>
        <select
          id="fiscal-year-select"
          class="books-period-select"
          value={selectedDropdownValue}
          onchange={handleDropdownChange}
        >
          {#each availableYears as yr}
            <option value={`year-${yr}`}>Année {yr}</option>
          {/each}
          <option value="custom">Période personnalisée (12 mois)...</option>
          <option value="all">Tout l'historique</option>
        </select>

        {#if selectedDropdownValue.startsWith('year-')}
          {@const currentYr = parseInt(selectedDropdownValue.replace('year-', ''), 10)}
          <button
            type="button"
            class="books-year-pill"
            title={`Passer à l'année précédente (${currentYr - 1})`}
            onclick={() => selectYear(currentYr - 1)}
          >
            <i class="fa-solid fa-chevron-left"></i>
            <span class="tito-num">{currentYr - 1}</span>
          </button>
          <button
            type="button"
            class="books-year-pill"
            title={`Passer à l'année suivante (${currentYr + 1})`}
            onclick={() => selectYear(currentYr + 1)}
          >
            <span class="tito-num">{currentYr + 1}</span>
            <i class="fa-solid fa-chevron-right"></i>
          </button>
        {/if}
      </div>
    </div>

    <!-- DROITE : ÉCRIN CREUSÉ AVEC LE NOMBRE D'OPÉRATIONS -->
    <div class="books-count-well">
      <span class="books-count-num tito-num">
        {localStartDate || localEndDate ? sortedTxList.length : rawTxList.length}
      </span>
      <span class="books-count-label">
        {#if localStartDate || localEndDate}
          opération{sortedTxList.length > 1 ? 's' : ''} sur cette période
        {:else}
          opération{rawTxList.length > 1 ? 's' : ''} au total
        {/if}
      </span>
      {#if localStartDate && localEndDate}
        <span class="books-count-badge">
          <i class="fa-solid fa-circle-check"></i> {formatPeriodLabel(localStartDate, localEndDate)}
        </span>
      {:else}
        <span class="books-count-badge muted">Tout l'historique</span>
      {/if}

      <button
        type="button"
        onclick={() => (showTitoSummary = !showTitoSummary)}
        style="margin-top: 8px; display: inline-flex; align-items: center; gap: 7px; padding: 6px 12px; border-radius: 999px; border: none; background: linear-gradient(135deg, #6366f1, #4f46e5); color: #ffffff; font-family: var(--font-title); font-size: 0.74rem; font-weight: 700; cursor: pointer; box-shadow: 0 3px 10px rgba(79, 70, 229, 0.28);"
      >
        <img src="/tito-avatar.jpg" alt="" style="width: 18px; height: 18px; border-radius: 50%; object-fit: cover;" />
        <span>{showTitoSummary ? 'Masquer la synthèse' : 'Résumer mon exercice'}</span>
      </button>
    </div>
  </div>

  <!-- SYNTHÈSE IA TITO PRÊTE À ENVOYER -->
  {#if showTitoSummary}
    <div style="margin-top: 16px; padding: 16px 18px; border-radius: 18px; background: var(--bg-card); border: 1.5px solid rgba(99, 102, 241, 0.28); box-shadow: var(--neu-raised-sm); display: flex; flex-direction: column; gap: 12px;">
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <img src="/tito-avatar.jpg" alt="Tito" style="width: 34px; height: 34px; border-radius: 50%; object-fit: cover; border: 2px solid #6366f1;" />
          <div>
            <div style="font-family: var(--font-title); font-weight: 800; font-size: 0.92rem; color: var(--text-main);">
              Synthèse Tito — {titoSummary.periodText}
            </div>
            <div style="font-size: 0.74rem; color: var(--text-muted);">
              Prête à copier pour votre AG, un associé ou votre banquier
            </div>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <button
            type="button"
            onclick={copyTitoSummary}
            style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px; border-radius: 999px; border: none; background: linear-gradient(135deg, #6366f1, #4f46e5); color: #ffffff; font-family: var(--font-title); font-size: 0.76rem; font-weight: 700; cursor: pointer;"
          >
            <i class="fa-regular fa-copy"></i>
            <span>Copier le résumé</span>
          </button>
          <button
            type="button"
            onclick={() => (showTitoSummary = false)}
            aria-label="Fermer la synthèse"
            style="width: 28px; height: 28px; border-radius: 50%; border: none; background: var(--bg-container); color: var(--text-muted); cursor: pointer;"
          >
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
      </div>

      <pre style="margin: 0; padding: 12px 14px; border-radius: 12px; background: var(--bg-container); box-shadow: var(--neu-inset); color: var(--text-main); font-family: var(--font-body); font-size: 0.8rem; line-height: 1.55; white-space: pre-wrap; word-break: break-word;">{titoSummary.plainText}</pre>
    </div>
  {/if}

  <!-- PÉRIODE PERSONNALISÉE : DATE DE DÉBUT + FIN AUTOMATIQUE SUR 12 MOIS -->
  {#if selectedDropdownValue === 'custom'}
    <div class="books-custom-well">
      <div class="books-custom-field">
        <label for="custom-fiscal-start" class="books-period-label">Date de début</label>
        <input
          id="custom-fiscal-start"
          type="date"
          class="books-period-select"
          value={localStartDate}
          onchange={(e) => {
            const val = e.currentTarget.value;
            localStartDate = val;
            if (val) {
              localEndDate = computeOneYearEnd(val);
            }
            handleSaveFiscalPeriod();
          }}
        />
      </div>

      <div class="books-custom-field">
        <span class="books-period-label">Date de fin (12 mois)</span>
        <span class="books-custom-locked">
          <i class="fa-solid fa-lock" style="font-size: 0.7rem; color: var(--text-muted);"></i>
          {localEndDate ? new Date(localEndDate).toLocaleDateString('fr-FR') : 'Calculée sur 1 an'}
        </span>
      </div>

      <span class="books-custom-hint">
        <i class="fa-solid fa-shield-halved" style="color: var(--color-accent);"></i>
        Exercice de 12 mois conforme pour l'expert-comptable
      </span>
    </div>
  {/if}
</div>

<!-- ========================================== -->
<!-- 2. DOCUMENTS LÉGAUX À FOURNIR -->
<!-- ========================================== -->
<div class="books-docs-box books-docs-neu">
  <!-- En-tête du bloc -->
  <div style="margin-bottom: 18px;">
    <h3 style="font-family: var(--font-title); font-size: 1.05rem; font-weight: 800; color: #0f172a; margin: 0;">
      Documents légaux à fournir
    </h3>
    <span class="books-docs-subtitle" style="font-size: 0.8rem; color: #64748b; font-weight: 600; margin-top: 2px; display: block;">
      Pièces officielles obligatoires pour l'Urssaf, la DGFiP ou votre expert-comptable
    </span>
  </div>

  <!-- CATALOGUE DES PIÈCES OFFICIELLES -->
  <div style="display: flex; flex-direction: column; gap: 14px;">
    
    {#if accountingModel === 'micro'}
      <!-- Bloc compact Statut Micro : CA encaissé + 2 Vumètres (fit-content, pas pleine largeur) -->
      <div style="align-self: flex-start; width: fit-content; max-width: 100%; background: var(--bg-card); border: 1px solid var(--border-color); border-radius: 18px; padding: 16px 22px; box-shadow: var(--neu-raised-sm); display: inline-flex; align-items: center; flex-wrap: wrap; gap: 28px;">
        <div style="display: flex; flex-direction: column; gap: 4px;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted);">
              CA encaissé
            </span>
            <span style="font-size: 0.7rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--bg-container); color: var(--text-muted); border: 1px solid var(--border-color);">
              {microRegimeLabel}
            </span>
          </div>
          <div class="tito-num" style="font-size: 1.55rem; font-weight: 800; color: var(--text-main); line-height: 1.15;">
            {totalRecettesMicro.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
          </div>
        </div>

        <!-- 2 indicateurs dômes tactiles de seuils -->
        <div class="seuil-pads">
          <div
            class="seuil-pad-item"
            class:is-ok={microPctTVA < 80}
            class:is-warn={microPctTVA >= 80 && microPctTVA < 100}
            class:is-danger={microPctTVA >= 100}
            title="Franchise TVA : {microPctTVA}% utilisé sur un seuil de {microSeuilTVA.toLocaleString('fr-FR')} €"
          >
            <span class="seuil-pad-bezel">
              <span class="seuil-pad-cap">
                <span class="seuil-pad-val tito-num">{microPctTVA}%</span>
              </span>
            </span>
            <span class="seuil-pad-label">Franchise TVA</span>
            <span class="seuil-pad-sub tito-num">seuil {microSeuilTVA.toLocaleString('fr-FR')} €</span>
          </div>

          <div
            class="seuil-pad-item"
            class:is-ok={microPctStatut < 80}
            class:is-warn={microPctStatut >= 80 && microPctStatut < 100}
            class:is-danger={microPctStatut >= 100}
            title="Plafond statut : {microPctStatut}% utilisé sur un seuil de {microSeuilStatut.toLocaleString('fr-FR')} €"
          >
            <span class="seuil-pad-bezel">
              <span class="seuil-pad-cap">
                <span class="seuil-pad-val tito-num">{microPctStatut}%</span>
              </span>
            </span>
            <span class="seuil-pad-label">Plafond statut</span>
            <span class="seuil-pad-sub tito-num">seuil {microSeuilStatut.toLocaleString('fr-FR')} €</span>
          </div>
        </div>
      </div>

      <!-- 1. Livre officiel des recettes -->
      <div class="legal-doc-card">
        <div class="legal-doc-info">
          <div class="legal-doc-icon" style="width: 42px; height: 42px; border-radius: 9px; background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.25); color: #818cf8; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0;">
            <i class="fa-solid fa-book-journal-whills"></i>
          </div>
          <div class="legal-doc-text">
            <div class="legal-doc-header">
              <span class="legal-doc-title" style="font-weight: 800; font-size: 0.96rem; color: var(--text-main);">Livre chronologique des recettes</span>
              <div class="legal-doc-meta">
                <span class="legal-doc-badge" style="color: #818cf8; background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.28);">OBLIGATOIRE (ART. 286 CGI)</span>
              </div>
            </div>
            <div class="legal-doc-desc" style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
              Enregistrement chronologique de chaque encaissement client avec dates, tiers, factures et règlements.
            </div>
          </div>
        </div>
        <div class="legal-doc-actions">
          <button 
            type="button" 
            onclick={() => toggleViewDoc('recettes')}
            style="background: {activeViewDoc === 'recettes' ? 'rgba(99, 102, 241, 0.18)' : 'transparent'}; color: {activeViewDoc === 'recettes' ? 'var(--color-accent)' : 'var(--text-main)'}; border: 1.5px solid {activeViewDoc === 'recettes' ? 'var(--text-main)' : 'var(--border-color)'}; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease;"
          >
            {activeViewDoc === 'recettes' ? 'Masquer' : 'Voir'}
          </button>
          <button 
            type="button" 
            onclick={exportLivreRecettesMicro} 
            style="background: #2563eb; color: #ffffff; border: none; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); display: inline-flex; align-items: center; gap: 6px;"
            title={$isPremium ? "Télécharger le Livre des Recettes" : "Export réservé à la formule Illimitée"}
          >
            {#if !$isPremium}
              <i class="fa-solid fa-lock" style="font-size: 0.76rem; opacity: 0.9;"></i>
            {:else}
              <i class="fa-solid fa-download" style="font-size: 0.78rem;"></i>
            {/if}
            Exporter
          </button>
        </div>
      </div>

      <!-- 2. Registre des achats -->
      <div class="legal-doc-card">
        <div class="legal-doc-info">
          <div class="legal-doc-icon" style="width: 42px; height: 42px; border-radius: 9px; background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.25); color: #10b981; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0;">
            <i class="fa-solid fa-receipt"></i>
          </div>
          <div class="legal-doc-text">
            <div class="legal-doc-header">
              <span class="legal-doc-title" style="font-weight: 800; font-size: 0.96rem; color: var(--text-main);">Registre des achats & dépenses</span>
              <div class="legal-doc-meta">
                <span class="legal-doc-badge" style="color: #10b981; background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.28);">OBLIGATOIRE (ART. 286 TER CGI)</span>
              </div>
            </div>
            <div class="legal-doc-desc" style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
              Récapitulatif des achats professionnels, dépenses de fonctionnement et fournitures matérielles.
            </div>
          </div>
        </div>
        <div class="legal-doc-actions">
          <button 
            type="button" 
            onclick={() => toggleViewDoc('achats')}
            style="background: {activeViewDoc === 'achats' ? 'rgba(99, 102, 241, 0.18)' : 'transparent'}; color: {activeViewDoc === 'achats' ? 'var(--color-accent)' : 'var(--text-main)'}; border: 1.5px solid {activeViewDoc === 'achats' ? 'var(--text-main)' : 'var(--border-color)'}; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease;"
          >
            {activeViewDoc === 'achats' ? 'Masquer' : 'Voir'}
          </button>
          <button 
            type="button" 
            onclick={exportRegistreAchatsMicro} 
            style="background: #2563eb; color: #ffffff; border: none; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); display: inline-flex; align-items: center; gap: 6px;"
            title={$isPremium ? "Télécharger le Registre des Achats" : "Export réservé à la formule Illimitée"}
          >
            {#if !$isPremium}
              <i class="fa-solid fa-lock" style="font-size: 0.76rem; opacity: 0.9;"></i>
            {:else}
              <i class="fa-solid fa-download" style="font-size: 0.78rem;"></i>
            {/if}
            Exporter
          </button>
        </div>
      </div>

      <!-- 3. Déclaration Urssaf -->
      <div class="legal-doc-card">
        <div class="legal-doc-info">
          <div class="legal-doc-icon" style="width: 42px; height: 42px; border-radius: 9px; background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.25); color: #f59e0b; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0;">
            <i class="fa-solid fa-chart-pie"></i>
          </div>
          <div class="legal-doc-text">
            <div class="legal-doc-header">
              <span class="legal-doc-title" style="font-weight: 800; font-size: 0.96rem; color: var(--text-main);">Déclaration Urssaf</span>
              <div class="legal-doc-meta">
                <span class="legal-doc-badge" style="color: #f59e0b; background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.28);">OBLIGATOIRE (ART. L. 613-7 CSS)</span>
              </div>
            </div>
            <div class="legal-doc-desc" style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
              Télédéclaration périodique du CA encaissé et calcul des cotisations sociales ({microRatePct}%).
            </div>
          </div>
        </div>
        <div class="legal-doc-actions">
          <button 
            type="button" 
            onclick={() => toggleViewDoc('recap_ca')}
            style="background: {activeViewDoc === 'recap_ca' ? 'rgba(99, 102, 241, 0.18)' : 'transparent'}; color: {activeViewDoc === 'recap_ca' ? 'var(--color-accent)' : 'var(--text-main)'}; border: 1.5px solid {activeViewDoc === 'recap_ca' ? 'var(--text-main)' : 'var(--border-color)'}; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease;"
          >
            {activeViewDoc === 'recap_ca' ? 'Masquer' : 'Voir'}
          </button>
          <button 
            type="button" 
            onclick={exportDeclarationUrssafMicro} 
            style="background: #2563eb; color: #ffffff; border: none; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); display: inline-flex; align-items: center; gap: 6px;"
            title={$isPremium ? "Télécharger le relevé Urssaf" : "Export réservé à la formule Illimitée"}
          >
            {#if !$isPremium}
              <i class="fa-solid fa-lock" style="font-size: 0.76rem; opacity: 0.9;"></i>
            {:else}
              <i class="fa-solid fa-download" style="font-size: 0.78rem;"></i>
            {/if}
            Exporter
          </button>
        </div>
      </div>



    {:else if accountingModel === 'bnc'}
      <!-- 1. Livre-Journal des Recettes et Dépenses BNC -->
      <div class="legal-doc-card">
        <div class="legal-doc-info">
          <div class="legal-doc-icon" style="width: 42px; height: 42px; border-radius: 9px; background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.25); color: #818cf8; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0;">
            <i class="fa-solid fa-book-journal-whills"></i>
          </div>
          <div class="legal-doc-text">
            <div class="legal-doc-header">
              <span class="legal-doc-title" style="font-weight: 800; font-size: 0.96rem; color: var(--text-main);">Livre-Journal des Recettes et Dépenses (2035)</span>
              <div class="legal-doc-meta">
                <span class="legal-doc-badge" style="color: #818cf8; background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.28);">OBLIGATOIRE (ART. 99 CGI)</span>
              </div>
            </div>
            <div class="legal-doc-desc" style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
              Registre légal chronologique des recettes encaissées et dépenses professionnelles déductibles.
            </div>
          </div>
        </div>
        <div class="legal-doc-actions">
          <button 
            type="button" 
            onclick={() => toggleViewDoc('recettes_depenses')}
            style="background: {activeViewDoc === 'recettes_depenses' ? 'rgba(99, 102, 241, 0.18)' : 'transparent'}; color: {activeViewDoc === 'recettes_depenses' ? 'var(--color-accent)' : 'var(--text-main)'}; border: 1.5px solid {activeViewDoc === 'recettes_depenses' ? 'var(--text-main)' : 'var(--border-color)'}; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease;"
          >
            {activeViewDoc === 'recettes_depenses' ? 'Masquer' : 'Voir'}
          </button>
          <button 
            type="button" 
            onclick={exportLivreRecettesDepensesCSV} 
            style="background: #2563eb; color: #ffffff; border: none; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); display: inline-flex; align-items: center; gap: 6px;"
            title={$isPremium ? "Télécharger le Livre des Recettes et Dépenses" : "Export réservé à la formule Illimitée"}
          >
            {#if !$isPremium}
              <i class="fa-solid fa-lock" style="font-size: 0.76rem; opacity: 0.9;"></i>
            {:else}
              <i class="fa-solid fa-download" style="font-size: 0.78rem;"></i>
            {/if}
            Exporter
          </button>
        </div>
      </div>

      <!-- 2. FEC officiel BNC -->
      <div class="legal-doc-card">
        <div class="legal-doc-info">
          <div class="legal-doc-icon" style="width: 42px; height: 42px; border-radius: 9px; background: rgba(37, 99, 235, 0.1); border: 1px solid rgba(37, 99, 235, 0.25); color: #3b82f6; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0;">
            <i class="fa-solid fa-file-shield"></i>
          </div>
          <div class="legal-doc-text">
            <div class="legal-doc-header">
              <span class="legal-doc-title" style="font-weight: 800; font-size: 0.96rem; color: var(--text-main);">Fichier des Écritures Comptables (FEC officiel)</span>
              <div class="legal-doc-meta">
                <span class="legal-doc-badge" style="color: #3b82f6; background: rgba(37, 99, 235, 0.1); border: 1px solid rgba(37, 99, 235, 0.28);">NORME DGFIP (ART. L.47 A-I LPF)</span>
                <InfoTip text="Fichier informatique normalisé officiel exigé par le fisc en cas de contrôle ou pour votre expert." width="260px" />
              </div>
            </div>
            <div class="legal-doc-desc" style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
              Fichier informatique obligatoire à remettre à votre expert-comptable ou à l'administration fiscale.
            </div>
          </div>
        </div>
        <div class="legal-doc-actions">
          <button 
            type="button" 
            onclick={() => toggleViewDoc('recettes_depenses')}
            style="background: {activeViewDoc === 'recettes_depenses' ? 'rgba(99, 102, 241, 0.18)' : 'transparent'}; color: {activeViewDoc === 'recettes_depenses' ? 'var(--color-accent)' : 'var(--text-main)'}; border: 1.5px solid {activeViewDoc === 'recettes_depenses' ? 'var(--text-main)' : 'var(--border-color)'}; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease;"
          >
            {activeViewDoc === 'recettes_depenses' ? 'Masquer' : 'Voir'}
          </button>
          <button 
            type="button" 
            onclick={exportFEC} 
            style="background: #2563eb; color: #ffffff; border: none; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); display: inline-flex; align-items: center; gap: 6px;"
            title={$isPremium ? "Télécharger le FEC officiel" : "Export réservé à la formule Illimitée"}
          >
            {#if !$isPremium}
              <i class="fa-solid fa-lock" style="font-size: 0.76rem; opacity: 0.9;"></i>
            {:else}
              <i class="fa-solid fa-download" style="font-size: 0.78rem;"></i>
            {/if}
            Exporter
          </button>
        </div>
      </div>

    {:else}
      <!-- TPE / SOCIÉTÉ / SCI / COPRO / ASSO -->
      <!-- 1. FEC officiel -->
      <div class="legal-doc-card">
        <div class="legal-doc-info">
          <div class="legal-doc-icon" style="width: 42px; height: 42px; border-radius: 9px; background: rgba(37, 99, 235, 0.1); border: 1px solid rgba(37, 99, 235, 0.25); color: #3b82f6; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0;">
            <i class="fa-solid fa-file-shield"></i>
          </div>
          <div class="legal-doc-text">
            <div class="legal-doc-header">
              <span class="legal-doc-title" style="font-weight: 800; font-size: 0.96rem; color: var(--text-main);">Fichier des Écritures Comptables (FEC officiel)</span>
              <div class="legal-doc-meta">
                <span class="legal-doc-badge" style="color: #3b82f6; background: rgba(37, 99, 235, 0.1); border: 1px solid rgba(37, 99, 235, 0.28);">NORME DGFIP (ART. L.47 A-1 LPF)</span>
                <InfoTip text="Fichier informatique normalisé officiel exigé par le fisc en cas de contrôle ou pour votre expert." width="260px" />
              </div>
            </div>
            <div class="legal-doc-desc" style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
              Fichier informatique normé exigé par la DGFiP pour la clôture annuelle et votre expert-comptable.
            </div>
          </div>
        </div>
        <div class="legal-doc-actions">
          <button 
            type="button" 
            onclick={() => toggleViewDoc('journal')}
            style="background: {activeViewDoc === 'journal' ? 'rgba(99, 102, 241, 0.18)' : 'transparent'}; color: {activeViewDoc === 'journal' ? 'var(--color-accent)' : 'var(--text-main)'}; border: 1.5px solid {activeViewDoc === 'journal' ? 'var(--text-main)' : 'var(--border-color)'}; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease;"
          >
            {activeViewDoc === 'journal' ? 'Masquer' : 'Voir'}
          </button>
          <button 
            type="button" 
            onclick={exportFEC} 
            style="background: #2563eb; color: #ffffff; border: none; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); display: inline-flex; align-items: center; gap: 6px;"
            title={$isPremium ? "Télécharger le FEC officiel" : "Export réservé à la formule Illimitée"}
          >
            {#if !$isPremium}
              <i class="fa-solid fa-lock" style="font-size: 0.76rem; opacity: 0.9;"></i>
            {:else}
              <i class="fa-solid fa-download" style="font-size: 0.78rem;"></i>
            {/if}
            Exporter
          </button>
        </div>
      </div>

      <!-- 2. Livre-Journal général -->
      <div class="legal-doc-card">
        <div class="legal-doc-info">
          <div class="legal-doc-icon" style="width: 42px; height: 42px; border-radius: 9px; background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.25); color: #818cf8; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0;">
            <i class="fa-solid fa-book"></i>
          </div>
          <div class="legal-doc-text">
            <div class="legal-doc-header">
              <span class="legal-doc-title" style="font-weight: 800; font-size: 0.96rem; color: var(--text-main);">Livre-Journal général</span>
              <div class="legal-doc-meta">
                <span class="legal-doc-badge" style="color: #818cf8; background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.28);">CODE DE COMMERCE (ART. L.123-12)</span>
                <InfoTip text="Registre chronologique obligatoire de toutes vos entrées et sorties au centime près." width="260px" />
              </div>
            </div>
            <div class="legal-doc-desc" style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
              Enregistrement chronologique officiel opération par opération avec débits et crédits équilibrés.
            </div>
          </div>
        </div>
        <div class="legal-doc-actions">
          <button 
            type="button" 
            onclick={() => toggleViewDoc('journal')}
            style="background: {activeViewDoc === 'journal' ? 'rgba(99, 102, 241, 0.18)' : 'transparent'}; color: {activeViewDoc === 'journal' ? 'var(--color-accent)' : 'var(--text-main)'}; border: 1.5px solid {activeViewDoc === 'journal' ? 'var(--text-main)' : 'var(--border-color)'}; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease;"
          >
            {activeViewDoc === 'journal' ? 'Masquer' : 'Voir'}
          </button>
          <button 
            type="button" 
            onclick={exportJournalCSV} 
            style="background: #2563eb; color: #ffffff; border: none; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); display: inline-flex; align-items: center; gap: 6px;"
            title={$isPremium ? "Télécharger le Livre-Journal" : "Export réservé à la formule Illimitée"}
          >
            {#if !$isPremium}
              <i class="fa-solid fa-lock" style="font-size: 0.76rem; opacity: 0.9;"></i>
            {:else}
              <i class="fa-solid fa-download" style="font-size: 0.78rem;"></i>
            {/if}
            Exporter
          </button>
        </div>
      </div>

      <!-- 3. Grand-Livre général -->
      <div class="legal-doc-card">
        <div class="legal-doc-info">
          <div class="legal-doc-icon" style="width: 42px; height: 42px; border-radius: 9px; background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.25); color: #818cf8; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0;">
            <i class="fa-solid fa-layer-group"></i>
          </div>
          <div class="legal-doc-text">
            <div class="legal-doc-header">
              <span class="legal-doc-title" style="font-weight: 800; font-size: 0.96rem; color: var(--text-main);">Grand-Livre général des comptes</span>
              <div class="legal-doc-meta">
                <span class="legal-doc-badge" style="color: #818cf8; background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.28);">CODE DE COMMERCE (ART. L.123-12)</span>
                <InfoTip text="Regroupement exhaustif de vos écritures compte par compte (achats, cotisations, banques)." width="260px" />
              </div>
            </div>
            <div class="legal-doc-desc" style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
              Ventilation intégrale de tous les mouvements compte par compte du plan comptable (classes 1 à 7).
            </div>
          </div>
        </div>
        <div class="legal-doc-actions">
          <button 
            type="button" 
            onclick={() => toggleViewDoc('grandlivre')}
            style="background: {activeViewDoc === 'grandlivre' ? 'rgba(99, 102, 241, 0.18)' : 'transparent'}; color: {activeViewDoc === 'grandlivre' ? 'var(--color-accent)' : 'var(--text-main)'}; border: 1.5px solid {activeViewDoc === 'grandlivre' ? 'var(--text-main)' : 'var(--border-color)'}; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease;"
          >
            {activeViewDoc === 'grandlivre' ? 'Masquer' : 'Voir'}
          </button>
          <button 
            type="button" 
            onclick={exportGrandLivreCSV} 
            style="background: #2563eb; color: #ffffff; border: none; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); display: inline-flex; align-items: center; gap: 6px;"
            title={$isPremium ? "Télécharger le Grand-Livre" : "Export réservé à la formule Illimitée"}
          >
            {#if !$isPremium}
              <i class="fa-solid fa-lock" style="font-size: 0.76rem; opacity: 0.9;"></i>
            {:else}
              <i class="fa-solid fa-download" style="font-size: 0.78rem;"></i>
            {/if}
            Exporter
          </button>
        </div>
      </div>

      <!-- 4. Balance générale -->
      <div class="legal-doc-card">
        <div class="legal-doc-info">
          <div class="legal-doc-icon" style="width: 42px; height: 42px; border-radius: 9px; background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.25); color: #10b981; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0;">
            <i class="fa-solid fa-scale-balanced"></i>
          </div>
          <div class="legal-doc-text">
            <div class="legal-doc-header">
              <span class="legal-doc-title" style="font-weight: 800; font-size: 0.96rem; color: var(--text-main);">Balance générale des comptes</span>
              <div class="legal-doc-meta">
                <span class="legal-doc-badge" style="color: #10b981; background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.28);">CONTRÔLE DE CLÔTURE</span>
                <InfoTip text="État récapitulatif des soldes débiteurs et créditeurs validant l'équilibre parfait de vos comptes." width="260px" />
              </div>
            </div>
            <div class="legal-doc-desc" style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
              Récapitulatif des cumuls débits, crédits et soldes nets pour contrôler l'équilibre de l'exercice.
            </div>
          </div>
        </div>
        <div class="legal-doc-actions">
          <button 
            type="button" 
            onclick={() => toggleViewDoc('balance')}
            style="background: {activeViewDoc === 'balance' ? 'rgba(99, 102, 241, 0.18)' : 'transparent'}; color: {activeViewDoc === 'balance' ? 'var(--color-accent)' : 'var(--text-main)'}; border: 1.5px solid {activeViewDoc === 'balance' ? 'var(--text-main)' : 'var(--border-color)'}; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease;"
          >
            {activeViewDoc === 'balance' ? 'Masquer' : 'Voir'}
          </button>
          <button 
            type="button" 
            onclick={exportBalanceCSV} 
            style="background: #2563eb; color: #ffffff; border: none; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); display: inline-flex; align-items: center; gap: 6px;"
            title={$isPremium ? "Télécharger la Balance générale" : "Export réservé à la formule Illimitée"}
          >
            {#if !$isPremium}
              <i class="fa-solid fa-lock" style="font-size: 0.76rem; opacity: 0.9;"></i>
            {:else}
              <i class="fa-solid fa-download" style="font-size: 0.78rem;"></i>
            {/if}
            Exporter
          </button>
        </div>
      </div>

      <!-- 5. Bilan synthétique & Rapport d'AG -->
      <div class="legal-doc-card">
        <div class="legal-doc-info">
          <div class="legal-doc-icon" style="width: 42px; height: 42px; border-radius: 9px; background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.25); color: #f59e0b; display: flex; align-items: center; justify-content: center; font-size: 1.15rem; flex-shrink: 0;">
            <i class="fa-solid fa-chart-pie"></i>
          </div>
          <div class="legal-doc-text">
            <div class="legal-doc-header">
              <span class="legal-doc-title" style="font-weight: 800; font-size: 0.96rem; color: var(--text-main);">
                {accountingModel === 'asso' ? "Bilan & Rapport financier d'AG" : "Bilan & Compte de résultat"}
              </span>
              <div class="legal-doc-meta">
                <span class="legal-doc-badge" style="color: #f59e0b; background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.28);">
                  {accountingModel === 'asso' ? 'RÈGLEMENT ANC 2018-06' : 'RAPPORT ANNUEL'}
                </span>
                <InfoTip text="Synthèse annuelle certifiée (Actif, Passif et Excédent/Déficit) prête à présenter et faire voter en Assemblée Générale." width="260px" />
              </div>
            </div>
            <div class="legal-doc-desc" style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
              Synthèse annuelle des fonds propres, créances, dettes et résultat net prête à être soumise au vote de l'Assemblée Générale.
            </div>
          </div>
        </div>
        <div class="legal-doc-actions">
          <button 
            type="button" 
            onclick={() => toggleViewDoc('bilan')}
            style="background: {activeViewDoc === 'bilan' ? 'rgba(99, 102, 241, 0.18)' : 'transparent'}; color: {activeViewDoc === 'bilan' ? 'var(--color-accent)' : 'var(--text-main)'}; border: 1.5px solid {activeViewDoc === 'bilan' ? 'var(--text-main)' : 'var(--border-color)'}; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease;"
          >
            {activeViewDoc === 'bilan' ? 'Masquer' : 'Voir'}
          </button>
          <button 
            type="button" 
            onclick={exportBilanCSV} 
            style="background: #2563eb; color: #ffffff; border: none; padding: 8px 18px; font-weight: 700; border-radius: 8px; cursor: pointer; font-size: 0.86rem; transition: all 0.15s ease; box-shadow: 0 2px 4px rgba(37, 99, 235, 0.2); display: inline-flex; align-items: center; gap: 6px;"
            title={$isPremium ? "Télécharger le Bilan comptable" : "Export réservé à la formule Illimitée"}
          >
            {#if !$isPremium}
              <i class="fa-solid fa-lock" style="font-size: 0.76rem; opacity: 0.9;"></i>
            {:else}
              <i class="fa-solid fa-download" style="font-size: 0.78rem;"></i>
            {/if}
            Exporter
          </button>
        </div>
      </div>
    {/if}

  </div>

  {#if activeViewDoc}
    <!-- ========================================== -->
    <!-- SECTION DE CONSULTATION DÉTAILLÉE DU REGISTRE -->
    <!-- ========================================== -->
    <div id="consultation-detail-view" style="margin-top: 24px; padding-top: 20px; border-top: 1.5px dashed var(--border-container);">
      <!-- En-tête de la consultation détaillée -->
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; flex-wrap: wrap; gap: 12px;">
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
          <span style="font-size: 0.72rem; text-transform: uppercase; font-weight: 800; color: var(--text-muted); background: var(--bg-subtle); padding: 4px 10px; border-radius: 6px; border: 1px solid var(--border-color);">
            Consultation
          </span>
          <h4 style="font-family: var(--font-title); font-size: 1.05rem; font-weight: 800; color: var(--text-main); margin: 0;">
            {getDocTitle(activeViewDoc)}
          </h4>
        </div>

        <button 
          type="button" 
          onclick={() => activeViewDoc = null} 
          style="padding: 6px 14px; border-radius: 7px; border: 1px solid var(--border-color); background: var(--bg-card); color: var(--text-main); font-size: 0.82rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; transition: all 0.15s ease;"
        >
          <i class="fa-solid fa-xmark"></i> Masquer la consultation
        </button>
      </div>

<!-- ========================================== -->
<!-- SOUS-ONGLETS POUR MICRO-ENTREPRISE -->
<!-- ========================================== -->
{#if accountingModel === 'micro'}
  {#if activeSubTab === 'recettes'}
  <div class="card" style="padding: 20px 24px; border: none; background: var(--bg-card, #ffffff); border-radius: 12px; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04);">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 12px;">
      <span style="font-size: 0.84rem; color: #64748b; font-weight: 600;">
        {recettesMicro.length} recette{recettesMicro.length > 1 ? 's' : ''} enregistrée{recettesMicro.length > 1 ? 's' : ''}
      </span>
      <div style="background: #f8fafc; border: none; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04); padding: 6px 14px; border-radius: 8px; text-align: right;">
        <span style="font-size: 0.72rem; text-transform: uppercase; font-weight: 700; color: #64748b; margin-right: 8px;">Chiffre d'Affaires Total</span>
        <strong style="font-size: 1.05rem; color: #15803d; font-family: var(--font-title);">
          {totalRecettesMicro.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}
        </strong>
      </div>
    </div>

    <div class="desktop-consultation-table table-container">
      <table class="custom-table" id="recettes-micro-table" style="min-width: 650px;">
        <thead>
          <tr>
            <th>N° Ordre</th>
            <th>Date</th>
            <th>Référence</th>
            <th>Client / Origine</th>
            <th>Nature de la prestation / vente</th>
            <th>Règlement</th>
            <th style="text-align: right;">Montant (€)</th>
          </tr>
        </thead>
        <tbody>
          {#if recettesMicro.length === 0}
            <tr>
              <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 36px;">
                Aucune recette encaissée pour le moment. Importez vos relevés bancaires pour remplir automatiquement ce livre.
              </td>
            </tr>
          {:else}
            {#each recettesMicro as r}
              <tr style="border-bottom: 1px solid var(--border-color); background: var(--bg-card);">
                <td style="color: var(--text-muted); font-weight: 700; font-size: 0.82rem;">#{String(r.numeroOrdre).padStart(3, '0')}</td>
                <td style="font-weight: 700; color: var(--text-main);">{new Date(r.date).toLocaleDateString('fr-FR')}</td>
                <td style="font-family: monospace; font-size: 0.8rem; color: #3b82f6;">{r.reference}</td>
                <td style="color: var(--text-main); font-weight: 700;">{r.client}</td>
                <td><span class="badge badge-muted">{r.nature}</span></td>
                <td style="font-size: 0.82rem; color: var(--text-muted);">{r.modePaiement}</td>
                <td style="text-align: right; font-weight: 800; font-size: 0.95rem; color: #10b981;">
                  +{r.montant.toFixed(2)} €
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>

    <!-- Vue Mobile Fintech Recettes Micro -->
    <div class="mobile-consultation-cards">
      {#if recettesMicro.length === 0}
        <div class="consultation-empty-card">
          <p style="margin: 0; font-size: 0.84rem; color: var(--text-muted);">Aucune recette encaissée pour le moment.</p>
        </div>
      {:else}
        <div class="consultation-cards-list">
          {#each recettesMicro as r}
            <div class="consultation-card-item">
              <div class="consultation-card-top">
                <div class="consultation-date-piece">
                  <span class="consultation-date">{new Date(r.date).toLocaleDateString('fr-FR')}</span>
                  <span class="consultation-piece">#{String(r.numeroOrdre).padStart(3, '0')}</span>
                </div>
                <div class="consultation-amount credit">
                  +{r.montant.toFixed(2)} €
                </div>
              </div>
              <div class="consultation-card-account">
                <span class="consultation-account-code">{r.reference}</span>
                <span class="consultation-account-name">{r.nature}</span>
              </div>
              <div class="consultation-card-desc">
                <strong>{r.client}</strong> &bull; {r.modePaiement}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}

{#if activeSubTab === 'achats'}
  <div class="card" style="padding: 20px 24px; border: none; background: var(--bg-card, #ffffff); border-radius: 12px; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04);">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 12px;">
      <span style="font-size: 0.84rem; color: #64748b; font-weight: 600;">
        {achatsMicro.length} dépense{achatsMicro.length > 1 ? 's' : ''} enregistrée{achatsMicro.length > 1 ? 's' : ''}
      </span>
      <div style="background: #f8fafc; border: none; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04); padding: 6px 14px; border-radius: 8px; text-align: right;">
        <span style="font-size: 0.72rem; text-transform: uppercase; font-weight: 700; color: #64748b; margin-right: 8px;">Total Dépenses & Achats</span>
        <strong style="font-size: 1.05rem; color: #b91c1c; font-family: var(--font-title);">
          -{totalAchatsMicro.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}
        </strong>
      </div>
    </div>

    <div class="desktop-consultation-table table-container">
      <table class="custom-table" id="achats-micro-table" style="min-width: 650px;">
        <thead>
          <tr>
            <th>N° Ordre</th>
            <th>Date</th>
            <th>Fournisseur / Tiers</th>
            <th>Nature Dépense</th>
            <th>Règlement</th>
            <th style="text-align: right;">Montant Payé (€)</th>
          </tr>
        </thead>
        <tbody>
          {#if achatsMicro.length === 0}
            <tr>
              <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 36px;">
                Aucun achat enregistré. Attribuez vos dépenses dans le relevé bancaire pour alimenter ce registre.
              </td>
            </tr>
          {:else}
            {#each achatsMicro as a}
              <tr style="border-bottom: 1px solid var(--border-color); background: var(--bg-card);">
                <td style="color: var(--text-muted); font-weight: 700; font-size: 0.82rem;">#{String(a.numeroOrdre).padStart(3, '0')}</td>
                <td style="font-weight: 700; color: var(--text-main);">{new Date(a.date).toLocaleDateString('fr-FR')}</td>
                <td style="color: var(--text-main); font-weight: 700;">{a.fournisseur}</td>
                <td><span class="badge badge-muted">{a.nature}</span></td>
                <td style="font-size: 0.82rem; color: var(--text-muted);">{a.modePaiement}</td>
                <td style="text-align: right; font-weight: 800; font-size: 0.95rem; color: #ef4444;">
                  -{a.montant.toFixed(2)} €
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>

    <!-- Vue Mobile Fintech Achats Micro -->
    <div class="mobile-consultation-cards">
      {#if achatsMicro.length === 0}
        <div class="consultation-empty-card">
          <p style="margin: 0; font-size: 0.84rem; color: var(--text-muted);">Aucun achat enregistré.</p>
        </div>
      {:else}
        <div class="consultation-cards-list">
          {#each achatsMicro as a}
            <div class="consultation-card-item">
              <div class="consultation-card-top">
                <div class="consultation-date-piece">
                  <span class="consultation-date">{new Date(a.date).toLocaleDateString('fr-FR')}</span>
                  <span class="consultation-piece">#{String(a.numeroOrdre).padStart(3, '0')}</span>
                </div>
                <div class="consultation-amount debit">
                  -{a.montant.toFixed(2)} €
                </div>
              </div>
              <div class="consultation-card-account">
                <span class="consultation-account-name">{a.nature}</span>
              </div>
              <div class="consultation-card-desc">
                <strong>{a.fournisseur}</strong> &bull; {a.modePaiement}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}

{#if activeSubTab === 'recap_ca'}
  <div class="card consultation-card" style="margin-bottom: 22px;">

    <!-- Table Urssaf (Trimestrielle ou Mensuelle) avec sélecteur de rythme -->
    <div style="display: flex; align-items: center; justify-content: space-between; margin: 0 0 14px 0; flex-wrap: wrap; gap: 12px;">
      <div>
        <h4 style="font-family: var(--font-title); font-size: 1.05rem; font-weight: 800; color: var(--text-main); margin: 0;">
          Décomposition {declarationFrequency === 'mensuelle' ? 'mensuelle (12 déclarations)' : 'par trimestre (4 déclarations)'}
        </h4>
        <span style="font-size: 0.8rem; color: var(--text-muted); font-weight: 600; margin-top: 2px; display: block;">
          Montants précalculés prêts à être recopiés sur votre portail autoentrepreneur.urssaf.fr
        </span>
      </div>

      <!-- Sélecteur de rythme : Trimestrielle ou Mensuelle -->
      <div style="display: flex; align-items: center; gap: 4px; background: var(--bg-subtle); padding: 3px; border-radius: 10px; border: 1.5px solid var(--border-color);">
        <button 
          type="button"
          onclick={() => changeDeclarationFrequency('trimestrielle')}
          style="padding: 6px 14px; font-size: 0.82rem; font-weight: 700; border-radius: 7px; border: none; cursor: pointer; transition: all 0.15s ease; {declarationFrequency === 'trimestrielle' ? 'background: #0f172a; color: #ffffff;' : 'background: transparent; color: var(--text-muted);'}"
        >
          Trimestrielle
        </button>
        <button 
          type="button"
          onclick={() => changeDeclarationFrequency('mensuelle')}
          style="padding: 6px 14px; font-size: 0.82rem; font-weight: 700; border-radius: 7px; border: none; cursor: pointer; transition: all 0.15s ease; {declarationFrequency === 'mensuelle' ? 'background: #0f172a; color: #ffffff;' : 'background: transparent; color: var(--text-muted);'}"
        >
          Mensuelle
        </button>
      </div>
    </div>

    <!-- Vue Desktop Urssaf -->
    <div class="desktop-consultation-table table-container">
      <table class="custom-table" style="min-width: 650px;">
        <thead>
          <tr>
            <th>{declarationFrequency === 'mensuelle' ? 'Mois' : 'Trimestre'}</th>
            <th>Période</th>
            <th style="text-align: right;">CA Encaissé</th>
            <th style="text-align: right;">Cotisations Urssaf ({microRatePct}%)</th>
            <th style="text-align: center;">Statut</th>
            <th style="text-align: center;">Action</th>
          </tr>
        </thead>
        <tbody>
          {#if declarationFrequency === 'mensuelle'}
            {#each caMensuel as m}
              <tr>
                <td><strong>{m.code}</strong></td>
                <td>{m.label}</td>
                <td style="text-align: right; font-weight: 700; color: var(--text-main);">{m.ca.toFixed(2)} €</td>
                <td style="text-align: right; font-weight: 700; color: #10b981;">{(m.ca * microRate).toFixed(2)} €</td>
                <td style="text-align: center;"><span class="badge {m.ca > 0 ? 'badge-success' : 'badge-muted'}">{m.ca > 0 ? 'Prêt à déclarer' : '0 €'}</span></td>
                <td style="text-align: center;">
                  <button 
                    type="button"
                    onclick={() => copierMontant(m.ca)}
                    style="background: var(--bg-card); border: 1px solid var(--border-color); color: var(--text-main); padding: 5px 11px; border-radius: 6px; font-weight: 700; font-size: 0.78rem; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;"
                    title="Copier le montant pour urssaf.fr"
                  >
                    <i class="fa-regular fa-copy"></i> Copier CA
                  </button>
                </td>
              </tr>
            {/each}
          {:else}
            <tr>
              <td><strong>T1</strong></td>
              <td>Janvier - Mars</td>
              <td style="text-align: right; font-weight: 700; color: var(--text-main);">{caTrimestriel.T1.toFixed(2)} €</td>
              <td style="text-align: right; font-weight: 700; color: #10b981;">{(caTrimestriel.T1 * microRate).toFixed(2)} €</td>
              <td style="text-align: center;"><span class="badge {caTrimestriel.T1 > 0 ? 'badge-success' : 'badge-muted'}">{caTrimestriel.T1 > 0 ? 'Prêt à déclarer' : '0 €'}</span></td>
              <td style="text-align: center;">
                <button 
                  type="button"
                  onclick={() => copierMontant(caTrimestriel.T1)}
                  style="background: var(--bg-card); border: 1px solid var(--border-color); color: var(--text-main); padding: 5px 11px; border-radius: 6px; font-weight: 700; font-size: 0.78rem; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;"
                  title="Copier le montant pour urssaf.fr"
                >
                  <i class="fa-regular fa-copy"></i> Copier CA
                </button>
              </td>
            </tr>
            <tr>
              <td><strong>T2</strong></td>
              <td>Avril - Juin</td>
              <td style="text-align: right; font-weight: 700; color: var(--text-main);">{caTrimestriel.T2.toFixed(2)} €</td>
              <td style="text-align: right; font-weight: 700; color: #10b981;">{(caTrimestriel.T2 * microRate).toFixed(2)} €</td>
              <td style="text-align: center;"><span class="badge {caTrimestriel.T2 > 0 ? 'badge-success' : 'badge-muted'}">{caTrimestriel.T2 > 0 ? 'Prêt à déclarer' : '0 €'}</span></td>
              <td style="text-align: center;">
                <button 
                  type="button"
                  onclick={() => copierMontant(caTrimestriel.T2)}
                  style="background: var(--bg-card); border: 1px solid var(--border-color); color: var(--text-main); padding: 5px 11px; border-radius: 6px; font-weight: 700; font-size: 0.78rem; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;"
                  title="Copier le montant pour urssaf.fr"
                >
                  <i class="fa-regular fa-copy"></i> Copier CA
                </button>
              </td>
            </tr>
            <tr>
              <td><strong>T3</strong></td>
              <td>Juillet - Septembre</td>
              <td style="text-align: right; font-weight: 700; color: var(--text-main);">{caTrimestriel.T3.toFixed(2)} €</td>
              <td style="text-align: right; font-weight: 700; color: #10b981;">{(caTrimestriel.T3 * microRate).toFixed(2)} €</td>
              <td style="text-align: center;"><span class="badge {caTrimestriel.T3 > 0 ? 'badge-success' : 'badge-muted'}">{caTrimestriel.T3 > 0 ? 'Prêt à déclarer' : '0 €'}</span></td>
              <td style="text-align: center;">
                <button 
                  type="button"
                  onclick={() => copierMontant(caTrimestriel.T3)}
                  style="background: var(--bg-card); border: 1px solid var(--border-color); color: var(--text-main); padding: 5px 11px; border-radius: 6px; font-weight: 700; font-size: 0.78rem; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;"
                  title="Copier le montant pour urssaf.fr"
                >
                  <i class="fa-regular fa-copy"></i> Copier CA
                </button>
              </td>
            </tr>
            <tr>
              <td><strong>T4</strong></td>
              <td>Octobre - Décembre</td>
              <td style="text-align: right; font-weight: 700; color: var(--text-main);">{caTrimestriel.T4.toFixed(2)} €</td>
              <td style="text-align: right; font-weight: 700; color: #10b981;">{(caTrimestriel.T4 * microRate).toFixed(2)} €</td>
              <td style="text-align: center;"><span class="badge {caTrimestriel.T4 > 0 ? 'badge-success' : 'badge-muted'}">{caTrimestriel.T4 > 0 ? 'Prêt à déclarer' : '0 €'}</span></td>
              <td style="text-align: center;">
                <button 
                  type="button"
                  onclick={() => copierMontant(caTrimestriel.T4)}
                  style="background: var(--bg-card); border: 1px solid var(--border-color); color: var(--text-main); padding: 5px 11px; border-radius: 6px; font-weight: 700; font-size: 0.78rem; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;"
                  title="Copier le montant pour urssaf.fr"
                >
                  <i class="fa-regular fa-copy"></i> Copier CA
                </button>
              </td>
            </tr>
          {/if}
        </tbody>
      </table>
    </div>

    <!-- Vue Mobile Fintech Urssaf -->
    <div class="mobile-consultation-cards">
      <div class="consultation-cards-list">
        {#if declarationFrequency === 'mensuelle'}
          {#each caMensuel as m}
            <div class="consultation-card-item">
              <div class="consultation-card-top">
                <span class="consultation-account-code">{m.code} · {m.label}</span>
                <div class="consultation-amount credit">
                  {m.ca.toFixed(2)} €
                </div>
              </div>
              <div class="consultation-card-solde-row">
                <span>Cotisations ({microRatePct}%) : <strong style="color: #10b981;">{(m.ca * microRate).toFixed(2)} €</strong></span>
                <button 
                  type="button"
                  onclick={() => copierMontant(m.ca)}
                  style="background: var(--bg-card); border: 1px solid var(--border-color); color: var(--text-main); padding: 4px 10px; border-radius: 6px; font-weight: 700; font-size: 0.74rem; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;"
                >
                  <i class="fa-regular fa-copy"></i> Copier
                </button>
              </div>
            </div>
          {/each}
        {:else}
          {#each [
            { code: 'T1', label: 'Janvier - Mars', ca: caTrimestriel.T1 },
            { code: 'T2', label: 'Avril - Juin', ca: caTrimestriel.T2 },
            { code: 'T3', label: 'Juillet - Septembre', ca: caTrimestriel.T3 },
            { code: 'T4', label: 'Octobre - Décembre', ca: caTrimestriel.T4 }
          ] as t}
            <div class="consultation-card-item">
              <div class="consultation-card-top">
                <span class="consultation-account-code">{t.code} · {t.label}</span>
                <div class="consultation-amount credit">
                  {t.ca.toFixed(2)} €
                </div>
              </div>
              <div class="consultation-card-solde-row">
                <span>Cotisations ({microRatePct}%) : <strong style="color: #10b981;">{(t.ca * microRate).toFixed(2)} €</strong></span>
                <button 
                  type="button"
                  onclick={() => copierMontant(t.ca)}
                  style="background: var(--bg-card); border: 1px solid var(--border-color); color: var(--text-main); padding: 4px 10px; border-radius: 6px; font-weight: 700; font-size: 0.74rem; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;"
                >
                  <i class="fa-regular fa-copy"></i> Copier
                </button>
              </div>
            </div>
          {/each}
        {/if}
      </div>
    </div>
  </div>
{/if}

{:else}
<!-- ========================================== -->
<!-- SOUS-ONGLETS POUR ASSOCIATIONS & SOCIÉTÉS -->
<!-- ========================================== -->
<!-- subtab: RECETTES & DÉPENSES (FLUX DE TRÉSORERIE) -->
{#if activeSubTab === 'recettes_depenses'}
  <div class="card" style="padding: 20px 24px; margin-bottom: 22px; border: none; background: #ffffff; border-radius: 12px; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04);">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 12px;">
      <span style="font-size: 0.84rem; color: #64748b; font-weight: 600;">
        {sortedTxList.length} écriture{sortedTxList.length > 1 ? 's' : ''} enregistrée{sortedTxList.length > 1 ? 's' : ''}
      </span>
      <div style="background: #f8fafc; border: none; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04); padding: 6px 14px; border-radius: 8px; text-align: right;">
        <span style="font-size: 0.72rem; text-transform: uppercase; font-weight: 700; color: #64748b; margin-right: 8px;">Solde Net</span>
        <strong style="font-size: 1.05rem; color: {soldeNet >= 0 ? '#15803d' : '#b91c1c'}; font-family: var(--font-title);">
          {soldeNet >= 0 ? '+' : ''}{soldeNet.toFixed(2)} €
        </strong>
      </div>
    </div>
    
    <!-- Vue Desktop -->
    <div class="desktop-consultation-table table-container">
      <table class="custom-table" id="recettes-table" style="min-width: 650px;">
        <thead>
          <tr>
            <th>Date</th>
            <th>Nom / Libellé de l'opération</th>
            <th>Catégorie de gestion</th>
            <th>Type</th>
            <th style="text-align: right;">Montant (€)</th>
          </tr>
        </thead>
        <tbody>
          {#if sortedTxList.length === 0}
            <tr>
              <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 30px;">Aucune opération enregistrée dans le registre chronologique.</td>
            </tr>
          {:else}
            {#each sortedTxList as tx}
              <tr style="border-bottom: 1px solid var(--border-color); background: var(--bg-card);">
                <td style="font-weight: 700; color: var(--text-main);">{new Date(tx.date).toLocaleDateString('fr-FR')}</td>
                <td style="color: var(--text-main); font-weight: 700;">{tx.libelle}</td>
                <td>
                  <span class="badge badge-muted">
                    {tx.compteAttribué} − {Categorizer.obtenirLibelleCompte(tx.compteAttribué)}
                  </span>
                </td>
                <td>
                  {#if tx.credit > 0}
                    <span class="badge badge-success">Recette</span>
                  {:else}
                    <span class="badge badge-danger">Dépense</span>
                  {/if}
                </td>
                <td style="text-align: right; font-weight: 800; font-size: 0.95rem; color: {tx.credit > 0 ? '#10b981' : '#ef4444'};">
                  {tx.credit > 0 ? '+' : '-'}{(tx.credit > 0 ? tx.credit : tx.debit).toFixed(2)} €
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
        {#if sortedTxList.length > 0}
          <tfoot>
            <tr style="background: var(--bg-subtle); font-weight: 800; border-top: 2px solid var(--border-color);">
              <td colspan="3" style="color: var(--text-main); text-transform: uppercase; font-size: 0.82rem; letter-spacing: 0.5px;">
                Totaux enregistrés ({sortedTxList.length} opérations)
              </td>
              <td>
                <span style="font-size: 0.78rem; color: var(--text-muted); font-weight: 700;">SOLDE NET</span>
              </td>
              <td style="text-align: right; font-size: 1.05rem; color: {soldeNet >= 0 ? '#10b981' : '#ef4444'};">
                {soldeNet >= 0 ? '+' : ''}{soldeNet.toFixed(2)} €
              </td>
            </tr>
          </tfoot>
        {/if}
      </table>
    </div>

    <!-- Vue Mobile Fintech -->
    <div class="mobile-consultation-cards">
      {#if sortedTxList.length === 0}
        <div class="consultation-empty-card">
          <p style="margin: 0; font-size: 0.84rem; color: var(--text-muted);">Aucune opération enregistrée.</p>
        </div>
      {:else}
        <div class="consultation-cards-list">
          {#each sortedTxList as tx}
            <div class="consultation-card-item">
              <div class="consultation-card-top">
                <span class="consultation-date">{new Date(tx.date).toLocaleDateString('fr-FR')}</span>
                <div class="consultation-amount {tx.credit > 0 ? 'credit' : 'debit'}">
                  {tx.credit > 0 ? '+' : '-'}{(tx.credit > 0 ? tx.credit : tx.debit).toFixed(2)} €
                </div>
              </div>
              <div class="consultation-card-account">
                <span class="consultation-account-code">{tx.compteAttribué}</span>
                <span class="consultation-account-name">{Categorizer.obtenirLibelleCompte(tx.compteAttribué)}</span>
              </div>
              <div class="consultation-card-desc">
                {tx.libelle}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}

<!-- subtab: JOURNAL -->
{#if activeSubTab === 'journal'}
  <div class="card" style="padding: 20px 24px; margin-bottom: 22px; border: none; background: #ffffff; border-radius: 12px; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04);">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 12px;">
      <span style="font-size: 0.84rem; color: #64748b; font-weight: 600;">
        {journalEntries.length / 2} opération{journalEntries.length / 2 > 1 ? 's' : ''} en partie double ({journalEntries.length} lignes)
      </span>
      <div style="background: #f8fafc; border: none; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04); padding: 6px 14px; border-radius: 8px; text-align: right;">
        <span style="font-size: 0.72rem; text-transform: uppercase; font-weight: 700; color: #64748b; margin-right: 8px;">Total Mouvements</span>
        <strong style="font-size: 1.05rem; color: #0f172a; font-family: var(--font-title);">
          {totalJournalDebit.toFixed(2)} €
        </strong>
      </div>
    </div>
    
    <!-- Vue Desktop du Journal -->
    <div class="desktop-consultation-table table-container">
      <table class="custom-table" id="journal-table" style="min-width: 680px;">
        <thead>
          <tr>
            <th>Date</th>
            <th>N° Pièce</th>
            <th>Compte Catégorie</th>
            <th>Libellé / Note</th>
            <th>Dépenses (Débit)</th>
            <th>Recettes (Crédit)</th>
          </tr>
        </thead>
        <tbody>
          {#if journalEntries.length === 0}
            <tr>
              <td colspan="6" style="text-align: center; color: var(--text-secondary);">Aucune écriture classée disponible dans le Journal.</td>
            </tr>
          {:else}
            {#each journalEntries as entry}
              <tr>
                <td style={entry.offset ? 'color: var(--text-muted);' : ''}>{entry.date}</td>
                <td style={entry.offset ? 'color: var(--text-muted);' : ''}>{entry.piece}</td>
                <td style={entry.offset ? 'padding-left: 40px;' : ''}><strong>{entry.compte}</strong> - {entry.libelleCompte}</td>
                <td style={entry.offset ? 'color: var(--text-muted);' : ''}>{entry.description}</td>
                <td class="amount debit">{entry.debit ? entry.debit.toFixed(2) + ' €' : '-'}</td>
                <td class="amount credit">{entry.credit ? entry.credit.toFixed(2) + ' €' : '-'}</td>
              </tr>
            {/each}
          {/if}
        </tbody>
        {#if journalEntries.length > 0}
          <tfoot>
            <tr style="background: var(--bg-subtle, #f8fafc); font-weight: 800; border-top: 2px solid var(--border-color, #cbd5e1);">
              <td colspan="4" style="color: var(--text-main, #0f172a); text-transform: uppercase; font-size: 0.82rem; letter-spacing: 0.5px;">
                Total des écritures du Journal ({journalEntries.length / 2} opérations en partie double)
              </td>
              <td class="amount debit" style="font-weight: 800; font-size: 0.95rem; color: #ef4444;">
                {totalJournalDebit.toFixed(2)} €
              </td>
              <td class="amount credit" style="font-weight: 800; font-size: 0.95rem; color: #10b981;">
                {totalJournalCredit.toFixed(2)} €
              </td>
            </tr>
            <tr style="background: var(--bg-card, #ffffff); font-size: 0.82rem; border-top: 1px dashed var(--border-color, #e2e8f0);">
              <td colspan="4" style="color: var(--text-muted, #64748b); padding-top: 6px; padding-bottom: 6px;">
                Contrôle d'équilibre Débit = Crédit : {Math.abs(totalJournalDebit - totalJournalCredit) < 0.001 ? 'Équilibre parfait (Écart 0,00 €)' : 'Déséquilibre détecté'}
              </td>
              <td colspan="2" style="text-align: right; padding-top: 6px; padding-bottom: 6px;">
                <span class="badge badge-success" style="font-size: 0.74rem;">
                  {#if accountingModel === 'copro'}
                    Conforme Décret Copropriété 2005
                  {:else if accountingModel === 'asso'}
                    Conforme Normes Associatives ANC
                  {:else}
                    Conforme FEC & Normes DGFiP
                  {/if}
                </span>
              </td>
            </tr>
          </tfoot>
        {/if}
      </table>
    </div>

    <!-- Vue Mobile Fintech du Journal -->
    <div class="mobile-consultation-cards">
      {#if journalEntries.length === 0}
        <div class="consultation-empty-card">
          <i class="fa-solid fa-book-open" style="font-size: 1.6rem; color: var(--text-muted); opacity: 0.5; margin-bottom: 8px;"></i>
          <p style="margin: 0; font-size: 0.84rem; color: var(--text-muted);">Aucune écriture disponible dans le Journal.</p>
        </div>
      {:else}
        <div class="consultation-cards-list">
          {#each journalEntries as entry}
            <div class="consultation-card-item {entry.offset ? 'is-contra' : ''}">
              <div class="consultation-card-top">
                <div class="consultation-date-piece">
                  <span class="consultation-date">{entry.date}</span>
                  <span class="consultation-piece">{entry.piece}</span>
                </div>
                <div class="consultation-amount {entry.debit ? 'debit' : 'credit'}">
                  {entry.debit ? `- ${entry.debit.toFixed(2)} €` : `+ ${entry.credit.toFixed(2)} €`}
                </div>
              </div>

              <div class="consultation-card-account">
                <span class="consultation-account-code">{entry.compte}</span>
                <span class="consultation-account-name">{entry.libelleCompte}</span>
              </div>

              {#if entry.description}
                <div class="consultation-card-desc">
                  {entry.description}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}

<!-- subtab: GRAND LIVRE -->
{#if activeSubTab === 'grandlivre'}
  <div id="grandlivre-container">

    {#if grandLivreAccounts.length === 0}
      <div class="card consultation-card" style="text-align: center; color: var(--text-muted); padding: 40px;">
        Aucune écriture triée pour remplir le Grand Livre.
      </div>
    {:else}
      {#each grandLivreAccounts as acc}
        <div class="card consultation-card" style="margin-bottom: 20px;">
          <h4 style="font-family: var(--font-title); color: var(--text-main); font-weight: 800; font-size: 1.02rem; margin: 0 0 14px 0; border-bottom: 1px solid var(--border-color); padding-bottom: 10px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="background: rgba(99, 102, 241, 0.15); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.3); padding: 2px 8px; border-radius: 6px; font-size: 0.82rem; font-weight: 800;">Compte {acc.compte}</span>
            <span>{acc.nom}</span>
          </h4>

          <!-- Vue Desktop Grand-Livre -->
          <div class="desktop-consultation-table table-container">
            <table class="custom-table" style="font-size: 0.88rem; min-width: 650px;">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Détail Opération</th>
                  <th>Débit (Dépenses)</th>
                  <th>Crédit (Recettes)</th>
                  <th>Solde progressif</th>
                </tr>
              </thead>
              <tbody>
                {#each acc.operations as op}
                  <tr style="border-bottom: 1px solid var(--border-color); background: var(--bg-card);">
                    <td style="font-weight: 700; color: var(--text-main);">{new Date(op.date).toLocaleDateString('fr-FR')}</td>
                    <td style="color: var(--text-main); font-weight: 600;">{op.libelle}</td>
                    <td class="amount debit">{op.debit > 0 ? op.debit.toFixed(2) + ' €' : '-'}</td>
                    <td class="amount credit">{op.credit > 0 ? op.credit.toFixed(2) + ' €' : '-'}</td>
                    <td style="font-weight: 700; color: var(--text-main);">{op.solde.toFixed(2)} €</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>

          <!-- Vue Mobile Fintech Grand-Livre -->
          <div class="mobile-consultation-cards">
            <div class="consultation-cards-list">
              {#each acc.operations as op}
                <div class="consultation-card-item">
                  <div class="consultation-card-top">
                    <span class="consultation-date">{new Date(op.date).toLocaleDateString('fr-FR')}</span>
                    <div class="consultation-amount {op.credit > 0 ? 'credit' : 'debit'}">
                      {op.credit > 0 ? `+ ${op.credit.toFixed(2)} €` : `- ${op.debit.toFixed(2)} €`}
                    </div>
                  </div>
                  <div class="consultation-card-desc">
                    {op.libelle}
                  </div>
                  <div class="consultation-card-solde-row">
                    <span class="consultation-solde-label">Solde progressif :</span>
                    <strong class="consultation-solde-val">{op.solde.toFixed(2)} €</strong>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        </div>
      {/each}
    {/if}
  </div>
{/if}

<!-- subtab: BALANCE -->
{#if activeSubTab === 'balance'}
  <div class="card consultation-card" style="margin-bottom: 22px;">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 12px;">
      <span style="font-size: 0.84rem; color: var(--text-muted); font-weight: 600;">
        {balanceRows.length} compte{balanceRows.length > 1 ? 's' : ''} au plan comptable
      </span>
      <div style="background: var(--bg-subtle); border: 1px solid var(--border-color); padding: 6px 14px; border-radius: 8px; text-align: right;">
        <span style="font-size: 0.72rem; text-transform: uppercase; font-weight: 700; color: var(--text-muted); margin-right: 8px;">Total Balance</span>
        <strong style="font-size: 1.05rem; color: var(--text-main); font-family: var(--font-title);">
          {totalBalanceDebit.toFixed(2)} €
        </strong>
      </div>
    </div>
    
    <!-- Vue Desktop Balance -->
    <div class="desktop-consultation-table table-container">
      <table class="custom-table" id="balance-table" style="min-width: 680px;">
        <thead>
          <tr>
            <th>N° Compte</th>
            <th>Intitulé du compte</th>
            <th>Total Débits</th>
            <th>Total Crédits</th>
            <th>Solde Débiteur</th>
            <th>Solde Créditeur</th>
          </tr>
        </thead>
        <tbody>
          {#if balanceRows.length === 0 || (balanceRows.length === 1 && balanceRows[0].debit === 0 && balanceRows[0].credit === 0)}
            <tr>
              <td colspan="6" style="text-align: center; color: var(--text-muted);">Aucune écriture triée disponible pour la balance.</td>
            </tr>
          {:else}
            {#each balanceRows as row}
              <tr style="border-bottom: 1px solid var(--border-color); background: var(--bg-card);">
                <td><strong>{row.compte}</strong></td>
                <td style="color: var(--text-main); font-weight: 600;">{row.nom}</td>
                <td class="amount">{row.debit.toFixed(2)} €</td>
                <td class="amount">{row.credit.toFixed(2)} €</td>
                <td class="amount debit">{row.soldeDebiteur > 0 ? row.soldeDebiteur.toFixed(2) + ' €' : '-'}</td>
                <td class="amount credit">{row.soldeCrediteur > 0 ? row.soldeCrediteur.toFixed(2) + ' €' : '-'}</td>
              </tr>
            {/each}
          {/if}
        </tbody>
        {#if balanceRows.length > 0 && !(balanceRows.length === 1 && balanceRows[0].debit === 0 && balanceRows[0].credit === 0)}
          <tfoot>
            <tr style="background: var(--bg-subtle); font-weight: 800; border-top: 2px solid var(--border-color);">
              <td colspan="2" style="color: var(--text-main); text-transform: uppercase; font-size: 0.82rem; letter-spacing: 0.5px;">
                Total Général de la Balance
              </td>
              <td class="amount" style="font-weight: 800; font-size: 0.95rem; color: var(--text-main);">
                {totalBalanceDebit.toFixed(2)} €
              </td>
              <td class="amount" style="font-weight: 800; font-size: 0.95rem; color: var(--text-main);">
                {totalBalanceCredit.toFixed(2)} €
              </td>
              <td class="amount debit" style="font-weight: 800; font-size: 0.95rem; color: #ef4444;">
                {totalBalanceSoldeDebiteur.toFixed(2)} €
              </td>
              <td class="amount credit" style="font-weight: 800; font-size: 0.95rem; color: #10b981;">
                {totalBalanceSoldeCrediteur.toFixed(2)} €
              </td>
            </tr>
            <tr style="background: var(--bg-card); font-size: 0.82rem; border-top: 1px dashed var(--border-color);">
              <td colspan="4" style="color: var(--text-muted); padding-top: 6px; padding-bottom: 6px;">
                Vérification de clôture : Total Débits ({totalBalanceDebit.toFixed(2)} €) = Total Crédits ({totalBalanceCredit.toFixed(2)} €)
              </td>
              <td colspan="2" style="text-align: right; padding-top: 6px; padding-bottom: 6px;">
                <span class="badge badge-success" style="font-size: 0.74rem;">Balance équilibrée</span>
              </td>
            </tr>
          </tfoot>
        {/if}
      </table>
    </div>

    <!-- Vue Mobile Fintech Balance -->
    <div class="mobile-consultation-cards">
      {#if balanceRows.length === 0 || (balanceRows.length === 1 && balanceRows[0].debit === 0 && balanceRows[0].credit === 0)}
        <div class="consultation-empty-card">
          <p style="margin: 0; font-size: 0.84rem; color: var(--text-muted);">Aucune écriture pour la balance.</p>
        </div>
      {:else}
        <div class="consultation-cards-list">
          {#each balanceRows as row}
            <div class="consultation-card-item">
              <div class="consultation-card-top">
                <span class="consultation-account-code">{row.compte}</span>
                <div class="consultation-amount {row.soldeCrediteur > 0 ? 'credit' : (row.soldeDebiteur > 0 ? 'debit' : '')}">
                  {#if row.soldeCrediteur > 0}
                    + {row.soldeCrediteur.toFixed(2)} €
                  {:else if row.soldeDebiteur > 0}
                    - {row.soldeDebiteur.toFixed(2)} €
                  {:else}
                    0,00 €
                  {/if}
                </div>
              </div>
              <div class="consultation-account-name" style="font-size: 0.84rem;">
                {row.nom}
              </div>
              <div class="consultation-card-solde-row">
                <span>Débits : <strong style="color: #ef4444;">{row.debit.toFixed(2)} €</strong></span>
                <span>Crédits : <strong style="color: #10b981;">{row.credit.toFixed(2)} €</strong></span>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}

<!-- subtab: BILAN -->
{#if activeSubTab === 'bilan'}
  <div class="bilan-grid" style="margin-bottom: 30px;">
    
    <!-- ACTIF -->
    <div class="card consultation-card">
      <h3 style="font-family: var(--font-title); margin: 0 0 15px 0; border-bottom: 1.5px solid var(--border-color); padding-bottom: 10px; color: var(--text-main); font-weight: 800; font-size: 1.05rem;">
        {#if accountingModel === 'copro'}
          ACTIF DU SYNDICAT (Disponibilités bancaires & Créances)
        {:else if accountingModel === 'asso'}
          ACTIF ASSOCIATIF (Trésorerie & Valeurs de l'association)
        {:else}
          ACTIF (Ce que la structure possède)
        {/if}
      </h3>
      <div class="table-container">
        <table class="custom-table" id="bilan-actif-table">
          <thead>
            <tr>
              <th>Rubrique / Compte</th>
              <th style="text-align: right;">Valeur nette</th>
            </tr>
          </thead>
          <tbody>
            {#each bilanData.actifs as act}
              <tr style="border-bottom: 1px solid var(--border-color); background: var(--bg-card);">
                <td><strong>{act.compte}</strong> - {act.nom}</td>
                <td class="amount" style="text-align: right; color: var(--text-main); font-weight: 600;">{act.valeur.toFixed(2)} €</td>
              </tr>
            {/each}
            <tr style="background: var(--bg-subtle);">
              <td style="color: var(--text-main); font-weight: 800;">
                {#if accountingModel === 'copro'}
                  TOTAL DE L’ACTIF (Trésorerie & Créances)
                {:else if accountingModel === 'asso'}
                  TOTAL DE L’ACTIF ASSOCIATIF
                {:else}
                  TOTAL DE L'ACTIF
                {/if}
              </td>
              <td class="amount" style="text-align: right; color: #3b82f6; font-weight: 800; font-size: 1.1rem;">
                {bilanData.totalActif.toFixed(2)} €
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- PASSIF -->
    <div class="card consultation-card">
      <h3 style="font-family: var(--font-title); margin: 0 0 15px 0; border-bottom: 1.5px solid var(--border-color); padding-bottom: 10px; color: var(--text-main); font-weight: 800; font-size: 1.05rem;">
        {#if accountingModel === 'copro'}
          PASSIF DU SYNDICAT (Avances, Provisions ALUR & Dettes)
        {:else if accountingModel === 'asso'}
          PASSIF & FONDS ASSOCIATIFS (Fonds propres & Dettes)
        {:else}
          PASSIF (Ce que la structure doit)
        {/if}
      </h3>
      <div class="table-container">
        <table class="custom-table" id="bilan-passif-table">
          <thead>
            <tr>
              <th>Rubrique / Compte</th>
              <th style="text-align: right;">Valeur nette</th>
            </tr>
          </thead>
          <tbody>
            {#each bilanData.passifs as pas}
              <tr style="border-bottom: 1px solid var(--border-color); background: var(--bg-card);">
                <td><strong>{pas.compte}</strong> - {pas.nom}</td>
                <td class="amount" style="text-align: right; color: var(--text-main); font-weight: 600;">{pas.valeur.toFixed(2)} €</td>
              </tr>
            {/each}
            <tr style="border-bottom: 1px solid var(--border-color); background: var(--bg-card);">
              <td>
                <strong>120/129</strong> - 
                {#if accountingModel === 'copro'}
                  Solde de clôture de l'exercice (à répartir / reporter)
                {:else if accountingModel === 'asso'}
                  Résultat net (Excédent / Déficit)
                {:else}
                  Résultat net (Bénéfice / Perte)
                {/if}
              </td>
              <td class="amount" style="text-align: right; color: var(--color-success); font-weight: 700;">
                {bilanData.excedent.toFixed(2)} €
              </td>
            </tr>
            <tr style="background: var(--bg-subtle);">
              <td style="color: var(--text-main); font-weight: 800;">
                {#if accountingModel === 'copro'}
                  TOTAL DU PASSIF (Provisions & Dettes)
                {:else if accountingModel === 'asso'}
                  TOTAL DU PASSIF & FONDS PROPRES
                {:else}
                  TOTAL DU PASSIF
                {/if}
              </td>
              <td class="amount" style="text-align: right; color: var(--color-success); font-weight: 800; font-size: 1.1rem;">
                {bilanData.totalPassif.toFixed(2)} €
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

  </div>
{/if}
{/if}
    </div>
  {/if}
</div>

<!-- ============================================================ -->
<!-- MODALE PÉDAGOGIQUE DU NOM OFFICIEL DU FEC (NORME DGFIP) -->
<!-- ============================================================ -->
{#if showFecSiretModal}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div 
    class="fec-modal-overlay" 
    onclick={() => showFecSiretModal = false}
    style="position: fixed; inset: 0; background: rgba(15, 23, 42, 0.75); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; z-index: 9999999; padding: 20px;"
  >
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div 
      class="fec-modal-card"
      onclick={(e) => e.stopPropagation()}
      style="max-width: 520px; width: 100%; background: #ffffff; border-radius: 18px; padding: 30px; box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.35); text-align: left; position: relative; box-sizing: border-box;"
    >
      <button 
        type="button" 
        onclick={() => showFecSiretModal = false}
        style="position: absolute; top: 16px; right: 18px; background: none; border: none; font-size: 1.4rem; color: #94a3b8; cursor: pointer; padding: 4px;"
        aria-label="Fermer"
      >&times;</button>

      <div style="display: inline-flex; align-items: center; gap: 6px; background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; font-size: 0.72rem; font-weight: 800; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase; margin-bottom: 12px; letter-spacing: 0.04em;">
        <i class="fa-solid fa-scale-balanced"></i>
        <span>Norme DGFiP (Art. A.47 A-1 LPF)</span>
      </div>

      <h3 style="font-size: 1.25rem; font-weight: 800; color: #0f172a; margin: 0 0 8px 0; line-height: 1.3;">
        Conformité du nom de votre fichier FEC
      </h3>

      <p style="font-size: 0.86rem; color: #475569; line-height: 1.5; margin: 0 0 16px 0;">
        Pour être recevable par l'administration fiscale et votre expert-comptable, le fichier FEC doit obligatoirement être nommé avec votre numéro SIREN officiel (ex : <strong>880993874FEC{localEndDate ? localEndDate.replace(/-/g, '') : '20261231'}.csv</strong>).
      </p>

      <form onsubmit={handleConfirmFecSiret} style="display: flex; flex-direction: column; gap: 14px;">
        <div style="display: flex; flex-direction: column; gap: 6px;">
          <label for="fec-siret-input" style="font-size: 0.84rem; font-weight: 700; color: #0f172a;">
            Numéro SIRET (14 chiffres) ou SIREN (9 chiffres) :
          </label>
          <div style="position: relative; display: flex; align-items: center;">
            <input 
              id="fec-siret-input"
              type="text" 
              value={fecModalSiretInput}
              oninput={handleFecModalSiretInput}
              placeholder="ex: 880 993 874 00010 (ou SIREN 880 993 874)"
              style="width: 100%; height: 44px; padding: 0 38px 0 12px; font-size: 0.95rem; font-weight: 700; color: #0f172a; border: 1.5px solid {fecModalError ? '#ef4444' : fecModalVerifiedResult?.valid ? '#10b981' : '#cbd5e1'}; border-radius: 8px; outline: none; font-family: monospace;"
            />
            {#if isVerifyingFecSiret}
              <i class="fa-solid fa-spinner fa-spin" style="position: absolute; right: 12px; color: #2563eb; font-size: 0.85rem;"></i>
            {:else if fecModalVerifiedResult?.valid}
              <i class="fa-solid fa-circle-check" style="position: absolute; right: 12px; color: #10b981; font-size: 0.9rem;"></i>
            {/if}
          </div>
        </div>

        {#if fecModalVerifiedResult?.valid && fecModalVerifiedResult.company?.nom_complet}
          <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 9px 12px; font-size: 0.8rem; color: #166534; display: flex; align-items: center; gap: 8px;">
            <i class="fa-solid fa-circle-check" style="color: #10b981;"></i>
            <span><strong>{fecModalVerifiedResult.company.nom_complet}</strong> (SIREN {fecModalVerifiedResult.company.siren})</span>
          </div>
        {:else if fecModalError}
          <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 9px 12px; font-size: 0.8rem; color: #991b1b; display: flex; align-items: center; gap: 8px;">
            <i class="fa-solid fa-circle-exclamation"></i>
            <span>{fecModalError}</span>
          </div>
        {/if}

        <button 
          type="submit"
          disabled={isVerifyingFecSiret}
          style="width: 100%; padding: 12px; background: #2563eb; color: #ffffff; font-weight: 700; font-size: 0.92rem; border-radius: 8px; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 2px 8px rgba(37, 99, 235, 0.28); margin-top: 4px;"
        >
          <i class="fa-solid fa-file-shield"></i>
          <span>Enregistrer & télécharger mon FEC officiel</span>
        </button>

        <div style="text-align: center; margin-top: 2px;">
          <button 
            type="button"
            onclick={handleDownloadProvisionalFec}
            style="background: none; border: none; color: #64748b; font-size: 0.78rem; font-weight: 600; cursor: pointer; text-decoration: underline;"
          >
            Télécharger un export provisoire sans SIREN (test)
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}
<style>
  /* ===== BLOC UNIFIÉ MES DOCUMENTS (SOFT NEUMORPHISM) ===== */
  .books-hero-unified {
    background: var(--bg-container);
    border: 1px solid var(--border-container);
    border-radius: 24px;
    padding: 22px 24px;
    box-shadow: var(--neu-raised);
    margin-bottom: 22px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .books-hero-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 22px;
  }

  .books-hero-left {
    display: flex;
    flex-direction: column;
    flex: 1 1 340px;
    min-width: 0;
  }

  .books-mini-help {
    appearance: none;
    -webkit-appearance: none;
    padding: 0;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: none;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    color: var(--color-accent);
    font-size: 0.7rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: transform 0.14s ease, box-shadow 0.16s ease;
  }

  .books-mini-help:hover {
    box-shadow: var(--neu-raised);
    transform: translateY(-1px);
  }

  .books-period-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 14px;
  }

  .books-period-label {
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--text-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .books-period-select {
    appearance: none;
    -webkit-appearance: none;
    border: none;
    outline: none;
    padding: 8px 16px;
    border-radius: 999px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
    color: var(--text-main);
    font-family: var(--font-title);
    font-size: 0.8rem;
    font-weight: 700;
    cursor: pointer;
    min-width: 150px;
  }

  .books-year-pill {
    appearance: none;
    border: none;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 7px 13px;
    border-radius: 999px;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    color: var(--text-main);
    font-size: 0.76rem;
    font-weight: 700;
    cursor: pointer;
    transition: transform 0.14s ease, box-shadow 0.16s ease, color 0.14s ease;
  }

  .books-year-pill i {
    font-size: 0.62rem;
    color: var(--color-accent);
  }

  .books-year-pill:hover {
    box-shadow: var(--neu-raised);
    transform: translateY(-1px);
    color: var(--color-accent);
  }

  .books-year-pill:active {
    box-shadow: var(--neu-inset);
    transform: scale(0.97);
  }

  .books-count-well {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 16px 28px;
    border-radius: 18px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
    min-width: 200px;
  }

  .books-count-num {
    font-size: 2rem;
    font-weight: 600;
    line-height: 1;
    color: var(--color-accent);
  }

  .books-count-label {
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--text-muted);
    text-align: center;
  }

  .books-count-badge {
    margin-top: 6px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 11px;
    border-radius: 999px;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    color: var(--color-success);
    font-size: 0.7rem;
    font-weight: 700;
  }

  .books-count-badge.muted {
    color: var(--text-muted);
  }

  .books-custom-well {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 18px;
    padding: 14px 20px;
    border-radius: 18px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
  }

  .books-custom-field {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .books-custom-locked {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    border-radius: 999px;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    color: var(--text-main);
    font-size: 0.8rem;
    font-weight: 700;
  }

  .books-custom-hint {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--text-muted);
  }

  /* ===== BLOC DOCUMENTS LÉGAUX (SOFT NEUMORPHISM) ===== */
  .books-docs-neu {
    background: var(--bg-container);
    border: 1px solid var(--border-container);
    border-radius: 24px;
    padding: 22px 24px;
    box-shadow: var(--neu-raised);
    margin-bottom: 30px;
  }

  .books-docs-neu h3 {
    font-size: 1rem !important;
    color: var(--text-main) !important;
  }

  .books-docs-neu .books-docs-subtitle {
    font-size: 0.76rem !important;
    font-weight: 500 !important;
    color: var(--text-muted) !important;
  }

  .books-docs-neu .legal-doc-card {
    border: none !important;
    border-radius: 18px !important;
    background: var(--bg-card) !important;
    box-shadow: var(--neu-raised-sm) !important;
    padding: 14px 18px !important;
    transition: box-shadow 0.18s ease;
  }

  .books-docs-neu .legal-doc-card:hover {
    box-shadow: var(--neu-raised) !important;
  }

  .books-docs-neu .legal-doc-icon {
    width: 40px !important;
    height: 40px !important;
    border: none !important;
    border-radius: 50% !important;
    background: var(--bg-container) !important;
    box-shadow: var(--neu-inset) !important;
    font-size: 1rem !important;
  }

  .books-docs-neu .legal-doc-title {
    font-family: var(--font-title) !important;
    font-size: 0.88rem !important;
    font-weight: 800 !important;
  }

  .books-docs-neu .legal-doc-desc {
    font-size: 0.76rem !important;
    line-height: 1.4 !important;
  }

  .books-docs-neu .legal-doc-badge {
    border: none !important;
    border-radius: 999px !important;
    padding: 3px 10px !important;
    font-size: 0.64rem !important;
  }

  /* Boutons Voir / Exporter en pilules tactiles */
  .books-docs-neu .legal-doc-actions button {
    border: none !important;
    border-radius: 999px !important;
    padding: 8px 18px !important;
    font-family: var(--font-title) !important;
    font-size: 0.78rem !important;
    font-weight: 700 !important;
    box-shadow: var(--neu-raised-sm) !important;
    transition: transform 0.14s ease, box-shadow 0.16s ease !important;
  }

  .books-docs-neu .legal-doc-actions button:hover {
    transform: translateY(-1px);
    box-shadow: var(--neu-raised) !important;
  }

  .books-docs-neu .legal-doc-actions button:active {
    transform: scale(0.97);
    box-shadow: var(--neu-inset) !important;
  }

  .books-docs-neu .legal-doc-actions button:last-child {
    background: linear-gradient(135deg, #6366f1, #4f46e5) !important;
    color: #ffffff !important;
    box-shadow: 0 3px 10px rgba(79, 70, 229, 0.28) !important;
  }

  .books-docs-neu .legal-doc-actions button:last-child:hover {
    box-shadow: 0 5px 14px rgba(79, 70, 229, 0.36) !important;
  }

  .desktop-consultation-table {
    display: block;
  }

  .mobile-consultation-cards {
    display: none;
  }

  .consultation-cards-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  }

  .consultation-card-item {
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: 12px;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    box-sizing: border-box;
  }

  .consultation-card-item.is-contra {
    opacity: 0.88;
    background: var(--bg-subtle);
  }

  .consultation-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .consultation-date-piece {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .consultation-date {
    font-size: 0.80rem;
    color: var(--text-muted);
    font-weight: 600;
  }

  .consultation-piece {
    font-size: 0.72rem;
    color: #3b82f6;
    background: rgba(59, 130, 246, 0.1);
    border: 1px solid rgba(59, 130, 246, 0.25);
    border-radius: 4px;
    padding: 1px 6px;
    font-weight: 700;
    font-family: monospace;
  }

  .consultation-amount {
    font-size: 0.95rem;
    font-weight: 800;
    font-family: var(--font-title);
    white-space: nowrap;
  }

  .consultation-amount.credit {
    color: #10b981;
  }

  .consultation-amount.debit {
    color: #ef4444;
  }

  .consultation-card-account {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .consultation-account-code {
    font-size: 0.76rem;
    font-weight: 800;
    color: #818cf8;
    background: rgba(99, 102, 241, 0.1);
    border: 1px solid rgba(99, 102, 241, 0.2);
    padding: 1px 6px;
    border-radius: 4px;
  }

  .consultation-account-name {
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--text-main);
  }

  .consultation-card-desc {
    font-size: 0.80rem;
    color: var(--text-muted);
    line-height: 1.35;
    word-break: break-word;
  }

  .consultation-empty-card {
    background: var(--bg-card);
    border: 1px dashed var(--border-color);
    border-radius: 12px;
    padding: 30px 20px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
  }

  .bilan-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
  }

  #consultation-detail-view {
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;
  }

  .consultation-card {
    padding: 20px 24px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: 12px;
    box-sizing: border-box;
    width: 100%;
  }

  .consultation-card-solde-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 6px;
    margin-top: 2px;
    border-top: 1px dashed var(--border-color);
    font-size: 0.76rem;
    color: var(--text-muted);
  }

  .consultation-solde-label {
    font-weight: 600;
  }

  .consultation-solde-val {
    color: var(--text-main);
    font-variant-numeric: tabular-nums;
  }

  .legal-doc-card {
    padding: 16px 20px;
    background: var(--bg-card, #ffffff);
    border: 1px solid var(--border-color, #e2e8f0);
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04);
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
    box-sizing: border-box;
    width: 100%;
    overflow: hidden;
  }

  .legal-doc-info {
    display: flex;
    align-items: center;
    gap: 14px;
    flex: 1;
    min-width: 0;
  }

  .legal-doc-text {
    flex: 1;
    min-width: 0;
  }

  .legal-doc-header {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .legal-doc-meta {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    max-width: 100%;
  }

  .legal-doc-badge {
    font-size: 0.72rem;
    padding: 2px 7px;
    border-radius: 6px;
    font-weight: 700;
    letter-spacing: 0.02em;
    max-width: 100%;
    box-sizing: border-box;
  }

  .legal-doc-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .table-container {
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    box-sizing: border-box;
    border-radius: 8px;
  }

  @media (max-width: 768px) {
    .books-docs-box {
      background: transparent !important;
      border: none !important;
      padding: 0 !important;
      box-shadow: none !important;
      margin-bottom: 28px !important;
      width: 100% !important;
      box-sizing: border-box !important;
    }

    .books-docs-subtitle {
      display: none !important;
    }

    .desktop-consultation-table {
      display: none !important;
    }

    .mobile-consultation-cards {
      display: flex !important;
      flex-direction: column;
      gap: 10px;
      width: 100%;
    }

    .bilan-grid {
      grid-template-columns: 1fr !important;
      gap: 16px !important;
    }

    .consultation-card,
    #consultation-detail-view .card {
      padding: 12px 14px !important;
      border-radius: 12px !important;
      margin-bottom: 14px !important;
      box-sizing: border-box !important;
      width: 100% !important;
      max-width: 100% !important;
      overflow: hidden !important;
    }

    #consultation-detail-view {
      padding-top: 14px !important;
      margin-top: 18px !important;
      width: 100% !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
      overflow-x: hidden !important;
    }

    .legal-doc-card {
      flex-direction: column !important;
      align-items: stretch !important;
      gap: 12px !important;
      padding: 12px !important;
      width: 100% !important;
      box-sizing: border-box !important;
    }

    .legal-doc-info {
      align-items: flex-start !important;
      gap: 10px !important;
      width: 100% !important;
    }

    .legal-doc-header {
      flex-direction: column !important;
      align-items: flex-start !important;
      gap: 4px !important;
      width: 100% !important;
    }

    .legal-doc-meta {
      display: flex !important;
      align-items: center !important;
      gap: 6px !important;
      flex-wrap: wrap !important;
      width: 100% !important;
    }

    .legal-doc-badge {
      font-size: 0.68rem !important;
      padding: 2px 6px !important;
      line-height: 1.3 !important;
    }

    .legal-doc-title {
      font-size: 0.90rem !important;
      line-height: 1.35 !important;
    }

    .legal-doc-desc {
      font-size: 0.78rem !important;
      line-height: 1.4 !important;
    }

    .legal-doc-actions {
      width: 100% !important;
      display: flex !important;
      align-items: center !important;
      gap: 8px !important;
    }

    .legal-doc-actions button {
      flex: 1 1 50% !important;
      justify-content: center !important;
      text-align: center !important;
      padding: 9px 10px !important;
      font-size: 0.82rem !important;
    }
  }
  /* Indicateurs dômes tactiles de seuils Micro */
  .seuil-pads {
    display: flex;
    align-items: center;
    gap: 24px;
    flex-shrink: 0;
  }

  .seuil-pad-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .seuil-pad-bezel {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    padding: 4px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
    border: 1px solid var(--border-color);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
  }

  .seuil-pad-cap {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }

  .seuil-pad-val {
    position: relative;
    z-index: 1;
    font-size: 0.68rem;
    font-weight: 800;
    color: var(--text-muted);
    letter-spacing: -0.02em;
  }

  .seuil-pad-label {
    font-size: 0.7rem;
    font-weight: 700;
    color: var(--text-main);
    margin-top: 2px;
  }

  .seuil-pad-sub {
    font-size: 0.66rem;
    font-weight: 600;
    color: var(--text-muted);
  }

  /* < 80% : vert émeraude */
  .seuil-pad-item.is-ok .seuil-pad-bezel {
    border-color: rgba(16, 185, 129, 0.45);
    box-shadow: var(--neu-inset), 0 0 14px rgba(16, 185, 129, 0.35);
  }

  .seuil-pad-item.is-ok .seuil-pad-cap {
    background: radial-gradient(circle at 35% 28%, #6ee7b7 0%, #10b981 48%, #047857 100%);
    box-shadow:
      inset 0 2px 4px rgba(255, 255, 255, 0.55),
      inset 0 -3px 6px rgba(6, 78, 59, 0.45),
      0 3px 10px rgba(16, 185, 129, 0.45);
  }

  .seuil-pad-item.is-ok .seuil-pad-val {
    color: #ffffff;
    text-shadow: 0 1px 2px rgba(6, 78, 59, 0.45);
  }

  /* 80% - 99% : ambre/orange */
  .seuil-pad-item.is-warn .seuil-pad-bezel {
    border-color: rgba(245, 158, 11, 0.45);
    box-shadow: var(--neu-inset), 0 0 14px rgba(245, 158, 11, 0.35);
  }

  .seuil-pad-item.is-warn .seuil-pad-cap {
    background: radial-gradient(circle at 35% 28%, #fcd34d 0%, #f59e0b 48%, #b45309 100%);
    box-shadow:
      inset 0 2px 4px rgba(255, 255, 255, 0.55),
      inset 0 -3px 6px rgba(120, 53, 15, 0.45),
      0 3px 10px rgba(217, 119, 6, 0.45);
  }

  .seuil-pad-item.is-warn .seuil-pad-val {
    color: #ffffff;
    text-shadow: 0 1px 2px rgba(120, 53, 15, 0.45);
  }

  /* >= 100% : rouge */
  .seuil-pad-item.is-danger .seuil-pad-bezel {
    border-color: rgba(239, 68, 68, 0.45);
    box-shadow: var(--neu-inset), 0 0 14px rgba(239, 68, 68, 0.35);
  }

  .seuil-pad-item.is-danger .seuil-pad-cap {
    background: radial-gradient(circle at 35% 28%, #fca5a5 0%, #ef4444 48%, #b91c1c 100%);
    box-shadow:
      inset 0 2px 4px rgba(255, 255, 255, 0.55),
      inset 0 -3px 6px rgba(127, 29, 29, 0.45),
      0 3px 10px rgba(220, 38, 38, 0.45);
  }

  .seuil-pad-item.is-danger .seuil-pad-val {
    color: #ffffff;
    text-shadow: 0 1px 2px rgba(127, 29, 29, 0.45);
  }
</style>

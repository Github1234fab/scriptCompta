<script>
  import { activeEntityId, entities, transactions, planComptable, updateTransactions, showToast, formatDateFr, askConfirm } from '../lib/store.js';

  let editingAccountRowId = $state('');

  /** @param {string} bankLineId @param {string} newCompte */
  function changeBankTxAccount(bankLineId, newCompte) {
    if (!bankLineId || !newCompte) return;
    const rawTxId = bankLineId.startsWith('bank-') ? bankLineId.slice(5) : bankLineId;
    const updated = $transactions.map((/** @type {any} */ t) =>
      String(t.id) === String(rawTxId)
        ? { ...t, compteAttribué: newCompte, statut: 'attribue' }
        : t
    );
    updateTransactions(updated);
    editingAccountRowId = '';
    showToast(`Compte modifié → ${newCompte}`);
  }

  /** @param {string} bankLineId */
  function getBankTxAccount(bankLineId) {
    if (!bankLineId) return '';
    const rawTxId = bankLineId.startsWith('bank-') ? bankLineId.slice(5) : bankLineId;
    const found = $transactions.find((/** @type {any} */ t) => String(t.id) === String(rawTxId));
    return found?.compteAttribué ? String(found.compteAttribué) : '';
  }
  import { reconcile, aggregateWitnessIfLarge } from '../lib/reconcileEngine.js';

  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0]);
  let accountingModel = $derived(activeEntity?.model || 'asso');
  let supportsMultiViews = $derived(
    accountingModel === 'asso' ||
      accountingModel === 'tpe' ||
      accountingModel === 'societe' ||
      accountingModel === 'micro'
  );
  let microUrssafRate = $derived.by(() => {
    const k = activeEntity?.microActivity || activeEntity?.microRegime || 'services_bic';
    return k === 'vente_bic' ? 0.123 : k === 'services_bnc' ? 0.258 : 0.212;
  });

  /** @typedef {{ id: string, type: 'vente' | 'achat', label: string, amount: number, date: string }} SaleLine */
  /** @typedef {{ id: string, type: 'vente' | 'achat', label: string, amount: number, fee?: number, paymentMethod?: string, ref?: string, date: string, aggregatedCount?: number }} WitnessLine */
  /** @typedef {{ id: string, name: string, date: string, lines: SaleLine[], witnessLines?: WitnessLine[], witnessFileName?: string, manualLinks?: Record<string, string[]>, unlinkedIds?: string[], validatedIds?: string[] }} SaleSession */

  /** @param {string} entityId @returns {SaleSession[]} */
  function loadSessions(entityId) {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(`tito_asso_events_${entityId || 'default'}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /** @param {string} entityId @param {SaleSession[]} list */
  function saveSessions(entityId, list) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(`tito_asso_events_${entityId || 'default'}`, JSON.stringify(list));
    } catch {
      // ignore storage errors
    }
  }

  /** @type {SaleSession[]} */
  let sessions = $state([]);
  let selectedId = $state('');
  let showCreateForm = $state(false);
  let newName = $state('');
  let newDate = $state(new Date().toISOString().split('T')[0]);

  /** @type {'achat' | 'vente'} */
  let newLineType = $state('achat');
  let newLineLabel = $state('');
  let newLineAmount = $state('');

  // Parseur de temporalité souple : "2026", "04/2026", "12/10/26", "12/10/2026"
  /** @param {string} raw @param {boolean} isEnd @returns {string} */
  function parseFlexibleDate(raw, isEnd) {
    const s = String(raw || '').trim();
    if (!s) return '';
    // Année seule : 2026
    if (/^\d{4}$/.test(s)) {
      return isEnd ? `${s}-12-31` : `${s}-01-01`;
    }
    // Mois/Année : 04/2026 ou 4/26
    const mMy = s.match(/^(\d{1,2})[\/\-](\d{2}|\d{4})$/);
    if (mMy) {
      const mm = mMy[1].padStart(2, '0');
      const yyyy = mMy[2].length === 2 ? `20${mMy[2]}` : mMy[2];
      return isEnd ? `${yyyy}-${mm}-31` : `${yyyy}-${mm}-01`;
    }
    // Date complète : 12/10/26 ou 12/10/2026
    const mDmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2}|\d{4})$/);
    if (mDmy) {
      const dd = mDmy[1].padStart(2, '0');
      const mm = mDmy[2].padStart(2, '0');
      const yyyy = mDmy[3].length === 2 ? `20${mDmy[3]}` : mDmy[3];
      return `${yyyy}-${mm}-${dd}`;
    }
    // Format ISO déjà saisi
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    return '';
  }

  /** @param {any} t @param {string} fromRaw @param {string} toRaw */
  function matchesDateRange(t, fromRaw, toRaw) {
    const d = String(t.date || '').slice(0, 10);
    if (!d) return true;
    const f = fromRaw.trim();
    const to = toRaw.trim();
    if (!f && !to) return true;
    const startIso = parseFlexibleDate(f, false);
    // Si seul "Du" est rempli (ex: "2026" ou "04/2026"), borne automatiquement la fin à la même période !
    const endIso = to ? parseFlexibleDate(to, true) : parseFlexibleDate(f, true);
    if (startIso && d < startIso) return false;
    if (endIso && d > endIso) return false;
    return true;
  }

  // Autocomplétion instantanée depuis la compta dès qu'on tape dans la barre principale
  let quickComptaMatches = $derived.by(() => {
    const q = newLineLabel.trim().toLowerCase();
    const hasDate = bankDateFrom.trim().length >= 4 || bankDateTo.trim().length >= 4;
    if (q.length < 2 && !hasDate) return [];
    return bankCandidates.filter((/** @type {any} */ t) => {
      if (q.length >= 2) {
        const hay = `${t.libelle || ''} ${t.info || ''} ${t.compteAttribué || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return matchesDateRange(t, bankDateFrom, bankDateTo);
    });
  });

  // Sélection tactile (clic ou glisser pour peindre) sur les résultats compta
  /** @type {string[]} */
  let selectedQuickIds = $state([]);
  let isDraggingSelect = $state(false);
  /** @type {'select' | 'deselect'} */
  let dragMode = $state('select');

  /** @param {string} id */
  function startDragSelect(id) {
    const exists = selectedQuickIds.includes(id);
    dragMode = exists ? 'deselect' : 'select';
    isDraggingSelect = true;
    selectedQuickIds = exists
      ? selectedQuickIds.filter((x) => x !== id)
      : [...selectedQuickIds, id];
  }

  /** @param {string} id */
  function continueDragSelect(id) {
    if (!isDraggingSelect) return;
    if (dragMode === 'select' && !selectedQuickIds.includes(id)) {
      selectedQuickIds = [...selectedQuickIds, id];
    } else if (dragMode === 'deselect' && selectedQuickIds.includes(id)) {
      selectedQuickIds = selectedQuickIds.filter((x) => x !== id);
    }
  }

  let lastAddedFeedback = $state('');
  /** @param {string} msg */
  function flashAddedFeedback(msg) {
    lastAddedFeedback = msg;
    setTimeout(() => {
      if (lastAddedFeedback === msg) lastAddedFeedback = '';
    }, 3200);
  }

  function addSelectedQuickMatches() {
    if (!activeSession || selectedQuickIds.length === 0) return;
    const idSet = new Set(selectedQuickIds);
    /** @type {SaleLine[]} */
    const imported = quickComptaMatches
      .filter((/** @type {any} */ t) => idSet.has(String(t.id)))
      .map((/** @type {any} */ t) => ({
        id: `bank-${t.id}`,
        type: Number(t.credit || 0) > 0 ? 'vente' : 'achat',
        label: t.libelle || 'Opération bancaire',
        amount: Number(t.credit || 0) > 0 ? Number(t.credit) : Number(t.debit || 0),
        date: t.date || new Date().toISOString().split('T')[0]
      }));
    if (imported.length === 0) return;
    const next = sessions.map((s) =>
      s.id === activeSession.id ? { ...s, lines: [...imported, ...s.lines] } : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    selectedQuickIds = [];
    newLineLabel = '';
    newLineAmount = '';
    flashAddedFeedback(`${imported.length} opération(s) enregistrée(s) dans « ${activeSession.name} »`);
    showToast(`${imported.length} opération(s) enregistrée(s) dans « ${activeSession.name} » !`);
  }

  function addAllQuickMatches() {
    if (!activeSession || quickComptaMatches.length === 0) return;
    /** @type {SaleLine[]} */
    const imported = quickComptaMatches.map((/** @type {any} */ t) => ({
      id: `bank-${t.id}`,
      type: Number(t.credit || 0) > 0 ? 'vente' : 'achat',
      label: t.libelle || 'Opération bancaire',
      amount: Number(t.credit || 0) > 0 ? Number(t.credit) : Number(t.debit || 0),
      date: t.date || new Date().toISOString().split('T')[0]
    }));
    const next = sessions.map((s) =>
      s.id === activeSession.id ? { ...s, lines: [...imported, ...s.lines] } : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    selectedQuickIds = [];
    newLineLabel = '';
    newLineAmount = '';
    flashAddedFeedback(`${imported.length} opération(s) enregistrée(s) dans « ${activeSession.name} »`);
    showToast(`${imported.length} opération(s) enregistrée(s) dans « ${activeSession.name} » !`);
  }

  /** @type {HTMLInputElement | null} */
  let csvFileInput = $state(null);

  // Filtres de période pour la barre universelle (comptes 707/706/606/607)
  let bankDateFrom = $state('');
  let bankDateTo = $state('');

  let bankCandidates = $derived.by(() => {
    const existingIds = new Set((activeSession?.lines || []).map((l) => l.id));
    return $transactions.filter((/** @type {any} */ t) => {
      if (t.entityId && t.entityId !== $activeEntityId) return false;
      if (t.statut !== 'attribue') return false;
      const cpt = String(t.compteAttribué || '');
      const isSaleOrCost =
        cpt.startsWith('70') ||
        cpt.startsWith('756') ||
        cpt.startsWith('754') ||
        cpt.startsWith('607') ||
        cpt.startsWith('606');
      if (!isSaleOrCost) return false;
      return !existingIds.has(`bank-${t.id}`);
    });
  });

  /** Retourne toutes les ventes/recettes bancaires attribuées de l'entité active (tous profils) */
  function getBankSalesForEntity() {
    return $transactions
      .filter((/** @type {any} */ t) => {
        if (t.entityId && t.entityId !== $activeEntityId) return false;
        if (t.statut !== 'attribue') return false;
        if (Number(t.credit || 0) <= 0) return false;
        const cpt = String(t.compteAttribué || '');
        return cpt.startsWith('70') || cpt.startsWith('756') || cpt.startsWith('754');
      })
      .map((/** @type {any} */ t) => ({
        id: `bank-${t.id}`,
        type: /** @type {'vente'} */ ('vente'),
        label: t.libelle || 'Opération bancaire',
        amount: Number(t.credit),
        date: t.date || new Date().toISOString().split('T')[0]
      }));
  }

  $effect(() => {
    const loaded = loadSessions($activeEntityId);
    if (loaded.length === 0) {
      const bankSales = getBankSalesForEntity();
      if (bankSales.length > 0) {
        /** @type {SaleSession} */
        const autoSession = {
          id: 'sale-auto-' + Date.now(),
          name: 'Toutes mes ventes',
          date: new Date().toISOString().split('T')[0],
          lines: bankSales
        };
        sessions = [autoSession];
        selectedId = autoSession.id;
        saveSessions($activeEntityId, [autoSession]);
        return;
      }
      sessions = [];
      selectedId = '';
      return;
    }
    sessions = loaded;
    if (!loaded.some((s) => s.id === selectedId)) {
      selectedId = loaded[0].id;
    }
  });

  let activeSession = $derived(sessions.find((s) => s.id === selectedId) || null);
  let isAllSalesView = $derived(
    Boolean(activeSession && (activeSession.id.startsWith('sale-auto-') || activeSession.name === 'Toutes mes ventes'))
  );

  // Filtre Exercice / Année + Recherche du classeur d'événements
  let selectedYear = $state('all');
  let sessionSearch = $state('');

  let availableYears = $derived.by(() => {
    const yrs = new Set();
    for (const s of sessions) {
      const sy = String(s.date || '').slice(0, 4);
      if (/^\d{4}$/.test(sy)) yrs.add(sy);
      for (const l of s.lines || []) {
        const ly = String(l.date || '').slice(0, 4);
        if (/^\d{4}$/.test(ly)) yrs.add(ly);
      }
    }
    return Array.from(yrs).sort((a, b) => b.localeCompare(a));
  });

  let filteredSessions = $derived.by(() => {
    const q = sessionSearch.trim().toLowerCase();
    return sessions
      .filter((s) => {
        if (q && !String(s.name || '').toLowerCase().includes(q)) return false;
        if (selectedYear !== 'all') {
          const isAutoAll = s.id.startsWith('sale-auto-');
          const matchesSessionYear = String(s.date || '').startsWith(selectedYear);
          const hasLinesInYear = (s.lines || []).some((l) => String(l.date || '').startsWith(selectedYear));
          if (!isAutoAll && !matchesSessionYear && !hasLinesInYear) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aIsAll = a.id.startsWith('sale-auto-') || a.name === 'Toutes mes ventes';
        const bIsAll = b.id.startsWith('sale-auto-') || b.name === 'Toutes mes ventes';
        if (aIsAll && !bIsAll) return -1;
        if (!aIsAll && bIsAll) return 1;
        return String(b.date || '').localeCompare(String(a.date || ''));
      });
  });

  $effect(() => {
    if (availableYears.length > 0 && (selectedYear === 'all' || !availableYears.includes(selectedYear))) {
      selectedYear = availableYears[0];
    }
  });

  let visibleSessionLines = $derived(
    (activeSession?.lines || []).filter((l) =>
      selectedYear === 'all' ? true : String(l.date || '').startsWith(selectedYear)
    )
  );

  let totalVentes = $derived(
    visibleSessionLines.filter((l) => l.type === 'vente').reduce((s, l) => s + Number(l.amount || 0), 0)
  );
  let totalAchats = $derived(
    visibleSessionLines.filter((l) => l.type === 'achat').reduce((s, l) => s + Number(l.amount || 0), 0)
  );
  let beneficeNet = $derived(
    accountingModel === 'micro'
      ? totalVentes - totalAchats - totalVentes * microUrssafRate
      : totalVentes - totalAchats
  );
  let margePct = $derived(totalVentes > 0 ? Math.round((beneficeNet / totalVentes) * 100) : 0);

  /** @param {any} e */
  function createSession(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    const bankSales = getBankSalesForEntity();
    /** @type {SaleSession} */
    const s = {
      id: 'sale-' + Date.now(),
      name: newName.trim(),
      date: newDate || new Date().toISOString().split('T')[0],
      lines: bankSales
    };
    const next = [s, ...sessions];
    sessions = next;
    saveSessions($activeEntityId, next);
    selectedId = s.id;
    newName = '';
    showCreateForm = false;
    showToast(
      bankSales.length > 0
        ? `Vente « ${s.name} » créée avec ${bankSales.length} vente(s) bancaire(s) pré-chargée(s) !`
        : `Vente « ${s.name} » créée !`
    );
  }

  /** @param {string} id */
  async function deleteSession(id) {
    const s = sessions.find((x) => x.id === id);
    if (!s) return;
    const ok = await askConfirm({
      title: 'Supprimer ce dossier ?',
      message: `Le dossier « ${s.name} » et toutes ses lignes seront supprimés.`,
      confirmLabel: 'Supprimer le dossier',
      cancelLabel: 'Garder'
    });
    if (!ok) return;
    const next = sessions.filter((x) => x.id !== id);
    sessions = next;
    saveSessions($activeEntityId, next);
    selectedId = next[0]?.id || '';
  }

  /** @param {any} e */
  function addLine(e) {
    e.preventDefault();
    if (!activeSession) return;
    const amt = parseFloat(String(newLineAmount).replace(',', '.')) || 0;
    // Si des résultats compta sont affichés sans montant manuel saisi, on les ajoute
    if (amt <= 0 && quickComptaMatches.length > 0) {
      if (selectedQuickIds.length > 0) {
        addSelectedQuickMatches();
      } else {
        addAllQuickMatches();
      }
      return;
    }
    if (!newLineLabel.trim()) {
      showToast('Saisissez un libellé et un montant, ou recherchez une opération (ex : 707, 606).');
      return;
    }
    if (amt <= 0) {
      showToast('Renseignez un montant € pour ajouter cette ligne manuellement.');
      return;
    }

    /** @type {SaleLine} */
    const line = {
      id: 'ln-' + Date.now(),
      type: newLineType,
      label: newLineLabel.trim(),
      amount: amt,
      date: new Date().toISOString().split('T')[0]
    };
    const next = sessions.map((s) =>
      s.id === activeSession.id ? { ...s, lines: [line, ...s.lines] } : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    newLineLabel = '';
    newLineAmount = '';
    flashAddedFeedback(`Opération enregistrée dans « ${activeSession.name} »`);
  }

  // Sélection tactile (clic ou glisser) dans le tableau des lignes déjà ajoutées
  /** @type {string[]} */
  let selectedLineIds = $state([]);
  let isDraggingTable = $state(false);
  /** @type {'select' | 'deselect'} */
  let tableDragMode = $state('select');

  /** @param {string} id */
  function startTableDrag(id) {
    const exists = selectedLineIds.includes(id);
    tableDragMode = exists ? 'deselect' : 'select';
    isDraggingTable = true;
    selectedLineIds = exists
      ? selectedLineIds.filter((x) => x !== id)
      : [...selectedLineIds, id];
  }

  /** @param {string} id */
  function continueTableDrag(id) {
    if (!isDraggingTable) return;
    if (tableDragMode === 'select' && !selectedLineIds.includes(id)) {
      selectedLineIds = [...selectedLineIds, id];
    } else if (tableDragMode === 'deselect' && selectedLineIds.includes(id)) {
      selectedLineIds = selectedLineIds.filter((x) => x !== id);
    }
  }

  function removeSelectedLines() {
    if (!activeSession || selectedLineIds.length === 0) return;
    const idSet = new Set(selectedLineIds);
    const next = sessions.map((s) =>
      s.id === activeSession.id ? { ...s, lines: s.lines.filter((l) => !idSet.has(l.id)) } : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    const count = selectedLineIds.length;
    selectedLineIds = [];
    showToast(`${count} ligne(s) supprimée(s).`);
  }

  /** @param {string} lineId */
  function removeLine(lineId) {
    if (!activeSession) return;
    const next = sessions.map((s) =>
      s.id === activeSession.id ? { ...s, lines: s.lines.filter((l) => l.id !== lineId) } : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
  }

  /** @param {string} witnessId */
  function removeWitnessLine(witnessId) {
    if (!activeSession) return;
    const next = sessions.map((s) =>
      s.id === activeSession.id
        ? { ...s, witnessLines: (s.witnessLines || []).filter((w) => w.id !== witnessId) }
        : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    linkingPickedWitnessIds = linkingPickedWitnessIds.filter((id) => id !== witnessId);
  }

  // Moteur universel de rapprochement (centimes + scoring + anti-faux positif + Lier/Délier)
  let reconciliation = $derived.by(() =>
    reconcile({
      bankLines: visibleSessionLines,
      witnessLines: (activeSession?.witnessLines || []).filter((w) => w.type !== 'achat'),
      manualLinks: activeSession?.manualLinks || {},
      unlinkedIds: activeSession?.unlinkedIds || []
    })
  );

  // Mode Lier / Modifier visuel (double tableau face à face + drag & drop)
  let linkingBankId = $state('');
  /** @type {string[]} */
  let linkingPickedWitnessIds = $state([]);
  let draggingWitnessId = $state('');
  let dragOverBankId = $state('');

  let matchedPairs = $derived(
    reconciliation.rows.filter((r) => r.bankLine && r.witnessMatched.length > 0)
  );
  let unmatchedBankRows = $derived(
    reconciliation.rows.filter((r) => r.bankLine && r.witnessMatched.length === 0)
  );

  /** @param {string} bankId */
  function isMatchValidated(bankId) {
    return Boolean(activeSession?.validatedIds?.includes(bankId));
  }

  /** @param {string} bankId */
  function validateMatch(bankId) {
    if (!activeSession) return;
    const nextVal = Array.from(new Set([...(activeSession.validatedIds || []), bankId]));
    const next = sessions.map((s) =>
      s.id === activeSession.id ? { ...s, validatedIds: nextVal } : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    showToast('Rapprochement validé !');
  }

  /** @param {string} bankId */
  function startEditMatch(bankId) {
    if (!activeSession) return;
    const nextLinks = { ...(activeSession.manualLinks || {}) };
    delete nextLinks[bankId];
    const nextUnlinked = Array.from(new Set([...(activeSession.unlinkedIds || []), bankId]));
    const nextVal = (activeSession.validatedIds || []).filter((id) => id !== bankId);
    const next = sessions.map((s) =>
      s.id === activeSession.id
        ? { ...s, manualLinks: nextLinks, unlinkedIds: nextUnlinked, validatedIds: nextVal }
        : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    linkingBankId = bankId;
    linkingPickedWitnessIds = [];
  }

  /** @param {string} bankId @param {string} witnessId */
  function dropWitnessOnBank(bankId, witnessId) {
    if (!activeSession || !bankId || !witnessId) return;
    const existing = activeSession.manualLinks?.[bankId] || [];
    const nextLinks = {
      ...(activeSession.manualLinks || {}),
      [bankId]: Array.from(new Set([...existing, witnessId]))
    };
    const nextUnlinked = (activeSession.unlinkedIds || []).filter((id) => id !== bankId);
    const nextVal = Array.from(new Set([...(activeSession.validatedIds || []), bankId]));
    const next = sessions.map((s) =>
      s.id === activeSession.id
        ? { ...s, manualLinks: nextLinks, unlinkedIds: nextUnlinked, validatedIds: nextVal }
        : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    draggingWitnessId = '';
    dragOverBankId = '';
    linkingBankId = '';
    linkingPickedWitnessIds = [];
    showToast('Opérations rapprochées !');
  }

  /** @param {string} bankId */
  function openLinkPicker(bankId) {
    if (linkingBankId === bankId) {
      linkingBankId = '';
      linkingPickedWitnessIds = [];
      return;
    }
    linkingBankId = bankId;
    linkingPickedWitnessIds = [];
  }

  /** @param {string} wId */
  function toggleLinkWitness(wId) {
    linkingPickedWitnessIds = linkingPickedWitnessIds.includes(wId)
      ? linkingPickedWitnessIds.filter((x) => x !== wId)
      : [...linkingPickedWitnessIds, wId];
  }

  function confirmManualLink() {
    if (!activeSession || !linkingBankId || linkingPickedWitnessIds.length === 0) return;
    const nextLinks = { ...(activeSession.manualLinks || {}), [linkingBankId]: [...linkingPickedWitnessIds] };
    const nextUnlinked = (activeSession.unlinkedIds || []).filter((id) => id !== linkingBankId);
    const nextVal = Array.from(new Set([...(activeSession.validatedIds || []), linkingBankId]));
    const next = sessions.map((s) =>
      s.id === activeSession.id
        ? { ...s, manualLinks: nextLinks, unlinkedIds: nextUnlinked, validatedIds: nextVal }
        : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    linkingBankId = '';
    linkingPickedWitnessIds = [];
    showToast('Rapprochement manuel validé !');
  }

  function clearWitnessCsv() {
    if (!activeSession) return;
    const next = sessions.map((s) =>
      s.id === activeSession.id
        ? { ...s, witnessLines: [], witnessFileName: '', manualLinks: {}, unlinkedIds: [] }
        : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    linkingBankId = '';
    linkingPickedWitnessIds = [];
    showToast('Fichier caisse / factures retiré.');
  }

  function exportReconciliationCsv() {
    if (!activeSession) return;
    const header = 'Type;Libellé;Banque (€);Attendu CSV (€);Écart (€);Statut';
    const statusLabels = {
      matched: 'Rapproché',
      manual: 'Rapproché (manuel)',
      batch: 'Rapproché (lot)',
      fee: 'Frais TPE / Commission',
      suggested: 'À valider',
      diff: 'À vérifier',
      bank_only: 'Banque seule',
      missing: 'Non encaissé'
    };
    const lines = reconciliation.rows.map((r) => [
      r.type === 'vente' ? 'Vente' : 'Achat',
      `"${String(r.label || '').replace(/"/g, '""')}"`,
      r.bankAmt !== null ? r.bankAmt.toFixed(2).replace('.', ',') : '',
      r.expectedAmt !== null ? r.expectedAmt.toFixed(2).replace('.', ',') : '',
      r.diff !== null ? r.diff.toFixed(2).replace('.', ',') : '',
      statusLabels[r.status] || r.status
    ].join(';'));
    const csv = [header, ...lines].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bilan_ventes_${activeSession.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
    a.click();
    showToast('Bilan CSV exporté !');
  }

  /** @param {any} e */
  function handleCsvImport(e) {
    const file = e.target?.files?.[0];
    if (!file || !activeSession) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = String(evt.target?.result || '').replace(/^\uFEFF/, '');
      const rawLines = text.split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean);
      if (rawLines.length === 0) {
        showToast('Fichier CSV vide.');
        return;
      }

      // Détection automatique du séparateur sur la ligne la plus riche
      const sampleLine = rawLines.find((l) => l.includes(';') || l.includes(',') || l.includes('\t')) || rawLines[0];
      const sep = sampleLine.includes(';') ? ';' : sampleLine.includes('\t') ? '\t' : ',';

      /** @param {string} line */
      const splitCsvLine = (line) => {
        const res = [];
        let cur = '';
        let inQ = false;
        for (let c = 0; c < line.length; c++) {
          const ch = line[c];
          if (ch === '"') {
            inQ = !inQ;
          } else if (ch === sep && !inQ) {
            res.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        res.push(cur.trim());
        return res;
      };

      // Détection d'en-tête (HelloAsso, SumUp, Stripe, Facturier, Excel)
      const firstCols = splitCsvLine(rawLines[0]).map((c) =>
        c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      );
      const hasHeader = firstCols.some((c) =>
        /montant|amount|total|prix|tarif|libelle|description|produit|campagne|client|date|statut|frais|commission/.test(c)
      );

      let idxDate = -1;
      let idxLabel = -1;
      let idxAmount = -1;
      let idxFee = -1;
      let idxType = -1;
      let idxStatus = -1;
      let idxPay = -1;

      let idxRef = -1;

      if (hasHeader) {
        idxDate = firstCols.findIndex((c) => /date/.test(c));
        // Priorité stricte : montant brut / total / ttc / net AVANT prix (évite de prendre prix_unitaire !)
        idxAmount = firstCols.findIndex((c) => /montant[_ ]?(brut|total|ttc)|total[_ ]?ttc|amount/.test(c));
        if (idxAmount === -1) idxAmount = firstCols.findIndex((c) => /montant|total/.test(c) && !/unitaire/.test(c));
        if (idxAmount === -1) idxAmount = firstCols.findIndex((c) => /prix/.test(c) && !/unitaire/.test(c));
        if (idxAmount === -1) idxAmount = firstCols.findIndex((c) => /prix/.test(c));

        idxFee = firstCols.findIndex((c) => /frais|commission|fee/.test(c));
        idxType = firstCols.findIndex((c) => /^type$|sens|categorie/.test(c));
        idxStatus = firstCols.findIndex((c) => /statut[_ ]?paiement|statut|status|etat/.test(c));
        idxPay = firstCols.findIndex((c) => /moyen|paiement|payment|mode/.test(c));
        idxRef = firstCols.findIndex((c) => /reference|ref[_ ]?virement/.test(c));
        idxLabel = firstCols.findIndex((c) => /libelle|description|produit|article|tarif|objet/.test(c));
        if (idxLabel === -1) idxLabel = firstCols.findIndex((c) => /campagne|evenement|client|nom/.test(c));
      }

      /** @type {WitnessLine[]} */
      const imported = [];
      const startRow = hasHeader ? 1 : 0;

      for (let i = startRow; i < rawLines.length; i++) {
        const rawCols = splitCsvLine(rawLines[i]);
        const nonEmpty = rawCols.filter(Boolean);
        if (nonEmpty.length < 2) continue;

        // Ignorer les paiements annulés/refusés (HelloAsso / Stripe)
        if (idxStatus >= 0 && /annul|refus|rembours|cancel|failed|refund/i.test(rawCols[idxStatus] || '')) {
          continue;
        }

        let typeRaw = idxType >= 0 ? (rawCols[idxType] || '') : '';
        let label = idxLabel >= 0 ? (rawCols[idxLabel] || '') : '';
        let amountRaw = idxAmount >= 0 ? (rawCols[idxAmount] || '') : '';
        let feeRaw = idxFee >= 0 ? (rawCols[idxFee] || '') : '';
        let dateRaw = idxDate >= 0 ? (rawCols[idxDate] || '') : '';
        let payRaw = idxPay >= 0 ? (rawCols[idxPay] || '') : '';
        let refRaw = idxRef >= 0 ? (rawCols[idxRef] || '') : '';

        // Fallback intelligent pour CSV libre sans en-tête (ex : Excel/Numbers maison)
        if (!hasHeader || (!label && !amountRaw)) {
          if (nonEmpty.length >= 3 && /^(achat|vente|co[uû]t|d[eé]pense|recette)/i.test(nonEmpty[0])) {
            [typeRaw, label, amountRaw] = nonEmpty;
          } else {
            const numIdx = nonEmpty.findIndex((c) => /^-?\d+([.,]\d+)?\s*€?$/.test(c.replace(/\s/g, '')));
            if (numIdx !== -1) {
              amountRaw = nonEmpty[numIdx];
              label = nonEmpty.find((_, idx) => idx !== numIdx) || '';
            } else {
              [label, amountRaw] = nonEmpty;
            }
          }
        }

        const num = parseFloat(String(amountRaw).replace(/\s/g, '').replace(',', '.').replace(/[^0-9.-]/g, ''));
        const fee = parseFloat(String(feeRaw).replace(/\s/g, '').replace(',', '.').replace(/[^0-9.-]/g, '')) || 0;
        if (!label || isNaN(num) || num <= 0) continue;

        // En gestion des ventes, ignorer les débits/achats/prélèvements du CSV témoin
        if (/achat|co[uû]t|d[eé]pense|prlv|prelevement|urssaf/i.test(typeRaw)) continue;

        /** @type {'vente'} */
        const type = 'vente';

        imported.push({
          id: `wit-${Date.now()}-${i}`,
          type,
          label,
          amount: Math.abs(num),
          fee: Math.abs(fee),
          paymentMethod: payRaw,
          ref: refRaw,
          date: parseFlexibleDate(dateRaw, false) || new Date().toISOString().split('T')[0]
        });
      }

      if (imported.length === 0) {
        showToast('Aucune ligne valide détectée dans ce fichier.');
        return;
      }

      // Rapprochement ligne par ligne : on n'agrège qu'au-delà de 500 lignes (protection mémoire/UI)
      const { lines: finalWitness, aggregated, originalCount } = aggregateWitnessIfLarge(imported, 500);
      const autoBankLines =
        activeSession.lines.length === 0 ? getBankSalesForEntity() : activeSession.lines;

      const next = sessions.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              lines: autoBankLines,
              witnessLines: finalWitness,
              witnessFileName: file.name,
              manualLinks: {},
              unlinkedIds: []
            }
          : s
      );
      sessions = next;
      saveSessions($activeEntityId, next);
      showToast(
        aggregated
          ? `« ${file.name} » (${originalCount} lignes) synthétisé en ${finalWitness.length} totaux — rapprochement calculé !`
          : `Fichier « ${file.name} » chargé (${finalWitness.length} ligne${finalWitness.length > 1 ? 's' : ''}) — rapprochement calculé !`
      );
    };
    reader.readAsText(file, 'UTF-8');
    if (e.target) e.target.value = '';
  }
</script>

<svelte:window
  onmouseup={() => {
    isDraggingSelect = false;
    isDraggingTable = false;
  }}
  onpointerup={() => {
    isDraggingSelect = false;
    isDraggingTable = false;
  }}
/>

<div style="display: flex; flex-direction: column; gap: 18px;">
  <!-- ═══════════════════════════════════════════════════════════════════ -->
  <!-- BLOC 1 : INDICATEURS RÉACTIFS DU DOSSIER ACTIF (SOUS GESTION)       -->
  <!-- ═══════════════════════════════════════════════════════════════════ -->
  {#if activeSession}
    <div style="background: var(--bg-container); border: 1px solid var(--border-container); border-radius: 24px; padding: 18px 20px; box-shadow: var(--neu-raised);">
      <div style="font-size: 0.78rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted); margin-bottom: 12px;">
        Bilan — <span style="color: #4f46e5;">{activeSession.name}</span>
      </div>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px;">
        <div style="background: var(--bg-card); box-shadow: var(--neu-raised-sm); border-radius: 16px; padding: 14px 16px;">
          <div style="font-size: 0.74rem; font-weight: 700; color: var(--text-muted); margin-bottom: 4px;">Chiffre d'affaires</div>
          <div class="tito-num" style="font-size: 1.25rem; font-weight: 800; color: #10b981;">
            + {totalVentes.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
          </div>
        </div>
        <div style="background: var(--bg-card); box-shadow: var(--neu-raised-sm); border-radius: 16px; padding: 14px 16px;">
          <div style="font-size: 0.74rem; font-weight: 700; color: var(--text-muted); margin-bottom: 4px;">Achats / Coûts</div>
          <div class="tito-num" style="font-size: 1.25rem; font-weight: 800; color: #ef4444;">
            − {totalAchats.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
          </div>
        </div>
        <div style="background: var(--bg-card); box-shadow: var(--neu-raised-sm); border-radius: 16px; padding: 14px 16px;">
          <div style="font-size: 0.74rem; font-weight: 700; color: var(--text-muted); margin-bottom: 4px;">
            {#if accountingModel === 'micro'}
              Net après URSSAF ({Math.round(microUrssafRate * 100)}%)
            {:else if accountingModel === 'tpe'}
              {beneficeNet >= 0 ? 'Marge commerciale' : 'Perte nette'} {totalVentes > 0 ? `(${margePct}%)` : ''}
            {:else}
              {beneficeNet >= 0 ? 'Bénéfice net' : 'Perte nette'} {totalVentes > 0 ? `(${margePct}%)` : ''}
            {/if}
          </div>
          <div class="tito-num" style="font-size: 1.25rem; font-weight: 800; color: {beneficeNet >= 0 ? '#4f46e5' : '#ef4444'};">
            {beneficeNet >= 0 ? '+' : '−'} {Math.abs(beneficeNet).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
          </div>
        </div>
        <div style="background: var(--bg-card); box-shadow: var(--neu-raised-sm); border-radius: 16px; padding: 14px 16px;">
          <div style="font-size: 0.74rem; font-weight: 700; color: var(--text-muted); margin-bottom: 4px;">
            {reconciliation.hasWitness ? 'Écart Banque vs Factures' : 'Rapprochement ventes'}
          </div>
          {#if reconciliation.ecartGlobal !== null}
            <div class="tito-num" style="font-size: 1.25rem; font-weight: 800; color: {Math.abs(reconciliation.ecartGlobal) < 0.05 ? '#10b981' : reconciliation.ecartGlobal < 0 ? '#ef4444' : '#f59e0b'};">
              {reconciliation.ecartGlobal >= 0 ? '+' : '−'} {Math.abs(reconciliation.ecartGlobal).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
            </div>
          {:else}
            <div style="font-size: 0.82rem; font-weight: 700; color: var(--text-muted); padding-top: 4px;">
              Importez caisse / factures
            </div>
          {/if}
        </div>
      </div>
    </div>
  {/if}

  <!-- ═══════════════════════════════════════════════════════════════════ -->
  <!-- BLOC 2 : CLASSEUR DE VENTES (DOSSIERS RECTANGULAIRES, PAS PILULES)  -->
  <!-- ═══════════════════════════════════════════════════════════════════ -->
  <div style="background: var(--bg-container); border: 1px solid var(--border-container); border-radius: 24px; padding: 18px 20px; box-shadow: var(--neu-raised);">
    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: {sessions.length > 0 || showCreateForm ? '14px' : '0'};">
      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <h2 style="margin: 0; font-size: 1.05rem; font-weight: 800; color: var(--text-main); font-family: var(--font-title, sans-serif);">
          <i class="fa-solid fa-folder-open" style="color: #4f46e5; margin-right: 6px;"></i>
          Classeur de ventes
        </h2>

        {#if availableYears.length > 0}
          <select
            bind:value={selectedYear}
            aria-label="Filtrer par année"
            style="padding: 5px 12px; border-radius: 10px; border: 1px solid var(--border-color); background: var(--bg-card); box-shadow: var(--neu-raised-sm); color: var(--text-main); font-size: 0.78rem; font-weight: 700; cursor: pointer; outline: none;"
          >
            {#each availableYears as yr}
              <option value={yr}>{yr}</option>
            {/each}
            {#if availableYears.length > 1}
              <option value="all">Toutes les années</option>
            {/if}
          </select>
        {/if}

        {#if supportsMultiViews && (sessions.length >= 2 || sessionSearch)}
          <input
            type="text"
            bind:value={sessionSearch}
            placeholder="Filtrer le classeur…"
            aria-label="Filtrer les événements du classeur"
            style="width: 170px; padding: 6px 12px; border-radius: 10px; border: 1px solid var(--border-color); background: var(--bg-card); box-shadow: var(--neu-inset); color: var(--text-main); font-size: 0.76rem; outline: none;"
          />
        {/if}
      </div>

      {#if supportsMultiViews}
        <div style="display: flex; align-items: center; gap: 8px;">
          {#if activeSession && !isAllSalesView}
            <button
              type="button"
              onclick={() => deleteSession(activeSession.id)}
              title="Supprimer le dossier actif « {activeSession.name} »"
              aria-label="Supprimer le dossier actif"
              style="width: 34px; height: 34px; border-radius: 10px; border: 1px solid rgba(239, 68, 68, 0.3); background: var(--bg-card); color: #ef4444; display: inline-flex; align-items: center; justify-content: center; font-size: 0.82rem; cursor: pointer; box-shadow: var(--neu-raised-sm);"
            >
              <i class="fa-solid fa-trash-can"></i>
            </button>
          {/if}
          <button
            type="button"
            onclick={() => (showCreateForm = !showCreateForm)}
            title="Créer un nouveau dossier dans le classeur (manifestation, festival, promo…)"
            aria-label="Créer un dossier dans le classeur"
            style="width: 34px; height: 34px; border-radius: 10px; border: 1px solid rgba(79, 70, 229, 0.35); background: var(--bg-card); color: #4f46e5; display: inline-flex; align-items: center; justify-content: center; font-size: 0.9rem; cursor: pointer; box-shadow: var(--neu-raised-sm);"
          >
            <i class="fa-solid fa-plus"></i>
          </button>
        </div>
      {/if}
    </div>

    <!-- Création rapide d'un dossier dans le classeur -->
    {#if showCreateForm}
      <form
        onsubmit={createSession}
        style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px 14px; margin-bottom: 12px; border-radius: 14px; background: var(--bg-card); box-shadow: var(--neu-inset);"
      >
        <input
          type="text"
          bind:value={newName}
          required
          placeholder="Nom du dossier (ex : Buvette concert, Salon bio, Promo Noël…)"
          style="flex: 1; min-width: 220px; padding: 8px 14px; border-radius: 10px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.84rem; outline: none;"
        />
        <input
          type="date"
          bind:value={newDate}
          style="padding: 8px 12px; border-radius: 10px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.82rem; outline: none;"
        />
        <button
          type="submit"
          style="padding: 8px 16px; border-radius: 999px; border: none; background: #4f46e5; color: #ffffff; font-weight: 700; font-size: 0.8rem; cursor: pointer;"
        >
          Créer le dossier
        </button>
      </form>
    {/if}

    {#if supportsMultiViews && sessions.length > 0}
      <!-- Onglets dossiers rectangulaires (dissociés des CTA pilules) -->
      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        {#each filteredSessions as s}
          {@const isSelected = selectedId === s.id}
          <button
            type="button"
            onclick={() => (selectedId = s.id)}
            title="{s.name}{s.date ? ` · ${formatDateFr(s.date)}` : ''}"
            style="display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 12px; cursor: pointer; font-family: var(--font-title); font-size: 0.82rem; font-weight: 700; transition: all 0.15s ease; {isSelected ? 'background: var(--bg-card); color: #4f46e5; border: 1.5px solid #4f46e5; box-shadow: var(--neu-inset);' : 'background: var(--bg-card); color: var(--text-muted); border: 1px solid var(--border-color); box-shadow: var(--neu-raised-sm);'}"
          >
            <i class="fa-solid {isSelected ? 'fa-folder-open' : 'fa-folder'}" style="font-size: 0.78rem; color: {isSelected ? '#4f46e5' : 'var(--text-muted)'};"></i>
            <span>{s.name}</span>
          </button>
        {/each}
      </div>
    {:else if !showCreateForm && sessions.length === 0}
      <div style="text-align: center; padding: 18px; font-size: 0.84rem; color: var(--text-muted); background: var(--bg-card); border-radius: 14px; box-shadow: var(--neu-inset);">
        Cliquez sur <strong>+</strong> pour créer votre premier dossier de vente (manifestation, salon, promo…).
      </div>
    {/if}
  </div>

  {#if activeSession}
    <!-- ═══════════════════════════════════════════════════════════════════ -->
    <!-- BLOC 3 : IMPORT CAISSE / FACTURES (DISSOCIÉ DES OPÉRATIONS)         -->
    <!-- ═══════════════════════════════════════════════════════════════════ -->
    <div style="background: var(--bg-container); border: 1px solid var(--border-container); border-radius: 20px; padding: 14px 20px; box-shadow: var(--neu-raised); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
      <div style="display: flex; flex-direction: column; gap: 2px;">
        <span style="font-family: var(--font-title); font-weight: 800; font-size: 0.92rem; color: var(--text-main);">
          Rapprochement caisse / factures — « {activeSession.name} »
        </span>
        <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 500;">
          Importez votre fichier de caisse ou factures (HelloAsso, SumUp, Stripe, Excel) pour vérifier vos encaissements.
        </span>
      </div>

      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        {#if activeSession.witnessFileName}
          <span class="witness-file-chip" title="Fichier importé pour le rapprochement">
            <i class="fa-solid fa-file-csv" aria-hidden="true"></i>
            <span>{activeSession.witnessFileName}</span>
            <button
              type="button"
              class="witness-file-chip-remove"
              onclick={clearWitnessCsv}
              title="Retirer le fichier caisse / factures"
            >
              <i class="fa-solid fa-xmark"></i>
            </button>
          </span>
        {/if}
        <button
          type="button"
          onclick={() => csvFileInput && csvFileInput.click()}
          style="display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: 999px; border: none; background: linear-gradient(135deg, #6366f1, #4f46e5); color: #ffffff; font-size: 0.78rem; font-weight: 700; cursor: pointer; box-shadow: 0 3px 10px rgba(79, 70, 229, 0.28);"
        >
          <i class="fa-solid fa-scale-balanced"></i>
          <span>{activeSession.witnessFileName ? 'Changer le fichier' : 'Importer caisse / factures'}</span>
        </button>
        <input
          type="file"
          accept=".csv,text/csv"
          bind:this={csvFileInput}
          onchange={handleCsvImport}
          style="display: none;"
        />
      </div>
    </div>

    <!-- ═══════════════════════════════════════════════════════════════════ -->
    <!-- BLOC 4 : OPÉRATIONS & AJOUT DANS LE DOSSIER ACTIF                   -->
    <!-- ═══════════════════════════════════════════════════════════════════ -->
    <div style="background: var(--bg-container); border: 1px solid var(--border-container); border-radius: 24px; padding: 20px; box-shadow: var(--neu-raised);">
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 14px;">
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
          <h3 style="margin: 0; font-size: 1rem; font-weight: 800; color: var(--text-main); font-family: var(--font-title);">
            Opérations dans « {activeSession.name} »
          </h3>
          {#if lastAddedFeedback}
            <span style="font-size: 0.74rem; font-weight: 700; color: #059669;">
              <i class="fa-solid fa-circle-check" style="margin-right: 4px;"></i>{lastAddedFeedback}
            </span>
          {/if}
        </div>
      </div>

      <!-- Zone dédiée : Ajouter une vente / achat dans ce dossier (masquée sur Toutes mes ventes) -->
      {#if !isAllSalesView}
      <div style="position: relative; padding: 12px 14px; margin-bottom: 16px; border-radius: 16px; background: var(--bg-card); box-shadow: var(--neu-inset);">
        <div style="font-size: 0.72rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; color: var(--text-muted); margin-bottom: 8px;">
          Ajouter une vente ou un achat dans « {activeSession.name} »
        </div>
        <form
          onsubmit={addLine}
          style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;"
        >
          <select
            bind:value={newLineType}
            aria-label="Type"
            style="padding: 8px 12px; border-radius: 10px; border: 1px solid var(--border-color); background: var(--bg-container); box-shadow: var(--neu-raised-sm); color: var(--text-main); font-size: 0.8rem; font-weight: 700; cursor: pointer;"
          >
            <option value="achat">Achat (−)</option>
            <option value="vente">Vente (+)</option>
          </select>
          <input
            type="text"
            bind:value={newLineLabel}
            placeholder="Rechercher dans ma compta (mot-clé, compte 707/606...) ou saisir un achat/vente..."
            style="flex: 1; min-width: 220px; padding: 8px 14px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); box-shadow: var(--neu-inset); color: var(--text-main); font-size: 0.82rem; outline: none;"
          />
          <input
            type="text"
            bind:value={bankDateFrom}
            placeholder="Période (2026, 04/2026…)"
            title="Filtrer par année (2026), mois (04/2026) ou date (12/10/26)"
            style="width: 155px; padding: 8px 12px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); box-shadow: var(--neu-inset); color: var(--text-main); font-size: 0.8rem; outline: none;"
          />
          <input
            type="text"
            bind:value={bankDateTo}
            placeholder="→ Au"
            title="Date de fin (optionnel)"
            style="width: 95px; padding: 8px 12px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); box-shadow: var(--neu-inset); color: var(--text-main); font-size: 0.8rem; outline: none;"
          />
          <input
            type="number"
            step="0.01"
            min="0.01"
            bind:value={newLineAmount}
            placeholder="Montant €"
            style="width: 120px; padding: 8px 12px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); box-shadow: var(--neu-inset); color: var(--text-main); font-size: 0.82rem; outline: none;"
          />
          <button
            type="submit"
            style="padding: 8px 16px; border-radius: 999px; border: 1.5px solid rgba(79, 70, 229, 0.45); background: var(--bg-container); box-shadow: var(--neu-raised-sm); color: #4f46e5; font-weight: 700; font-size: 0.8rem; cursor: pointer;"
          >
            Ajouter
          </button>
        </form>

        {#if quickComptaMatches.length > 0}
          <div style="margin-top: 8px; padding: 12px 14px; border-radius: 16px; background: var(--bg-card); box-shadow: var(--neu-raised); border: 1px solid rgba(79, 70, 229, 0.28); display: flex; flex-direction: column; gap: 8px; user-select: none;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span style="font-size: 0.72rem; font-weight: 800; color: #4f46e5; text-transform: uppercase; letter-spacing: 0.03em;">
                  Trouvé dans votre compta ({quickComptaMatches.length})
                </span>
                <span style="font-size: 0.72rem; color: var(--text-muted); font-weight: 600;">
                  · Cliquez ou glissez sur plusieurs lignes pour sélectionner
                </span>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                {#if selectedQuickIds.length > 0}
                  <button
                    type="button"
                    onclick={addSelectedQuickMatches}
                    style="padding: 5px 13px; border-radius: 999px; border: none; background: #4f46e5; color: #ffffff; font-size: 0.75rem; font-weight: 700; cursor: pointer; box-shadow: 0 2px 8px rgba(79,70,229,0.28);"
                  >
                    Ajouter la sélection ({selectedQuickIds.length})
                  </button>
                {/if}
                <button
                  type="button"
                  onclick={addAllQuickMatches}
                  style="padding: 5px 13px; border-radius: 999px; border: none; background: {selectedQuickIds.length > 0 ? 'var(--bg-container)' : '#10b981'}; color: {selectedQuickIds.length > 0 ? 'var(--text-main)' : '#ffffff'}; font-size: 0.75rem; font-weight: 700; cursor: pointer; {selectedQuickIds.length > 0 ? 'box-shadow: var(--neu-raised-sm);' : ''}"
                >
                  Tout ajouter ({quickComptaMatches.length})
                </button>
              </div>
            </div>
            <div style="max-height: 230px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding: 2px;">
              {#each quickComptaMatches as t}
                {@const isCredit = Number(t.credit || 0) > 0}
                {@const isSelected = selectedQuickIds.includes(String(t.id))}
                <div
                  role="option"
                  tabindex="0"
                  aria-selected={isSelected}
                  onmousedown={(e) => {
                    e.preventDefault();
                    startDragSelect(String(t.id));
                  }}
                  onmouseenter={() => continueDragSelect(String(t.id))}
                  onkeydown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      startDragSelect(String(t.id));
                      isDraggingSelect = false;
                    }
                  }}
                  style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px; border-radius: 12px; border: 1.5px solid {isSelected ? '#4f46e5' : 'transparent'}; background: {isSelected ? 'rgba(79, 70, 229, 0.08)' : 'var(--bg-container)'}; box-shadow: {isSelected ? 'var(--neu-inset)' : 'var(--neu-raised-sm)'}; cursor: pointer; text-align: left; font-family: inherit; transition: all 0.12s ease; user-select: none;"
                >
                  <span style="display: flex; align-items: center; gap: 8px; min-width: 0; pointer-events: none;">
                    <span style="width: 18px; height: 18px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 0.64rem; transition: all 0.12s ease; {isSelected ? 'background: #4f46e5; color: #ffffff;' : 'background: var(--bg-card); box-shadow: var(--neu-inset); color: transparent;'}">
                      <i class="fa-solid fa-check"></i>
                    </span>
                    <span style="color: var(--text-muted); font-size: 0.74rem; white-space: nowrap;">{formatDateFr(t.date)}</span>
                    <span style="font-weight: 700; font-size: 0.7rem; padding: 1px 6px; border-radius: 999px; background: rgba(79,70,229,0.1); color: #4f46e5;">{t.compteAttribué}</span>
                    <span style="font-weight: 600; color: var(--text-main); font-size: 0.82rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{t.libelle}</span>
                  </span>
                  <span class="tito-num" style="font-weight: 700; font-size: 0.84rem; white-space: nowrap; pointer-events: none; color: {isCredit ? '#10b981' : '#ef4444'};">
                    {isCredit ? '+' : '−'} {Number(isCredit ? t.credit : t.debit).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                  </span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>
      {/if}

      <!-- Vue rapprochement : Double tableau visuel si CSV témoin, sinon tableau banque simple -->
      {#if reconciliation.rows.length > 0}
        {#if reconciliation.hasWitness}
          <!-- 1. PAIRES RAPPROCHÉES (FACE À FACE : BANQUE ↔ CSV TÉMOIN) -->
          {#if matchedPairs.length > 0}
            <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 18px;">
              <p class="split-intro">
                <i class="fa-solid fa-circle-info" aria-hidden="true"></i>
                <span>
                  À gauche, ce que <strong>Tito</strong> a enregistré dans votre comptabilité · à droite, ce que contient <strong>votre fichier</strong> de caisse / factures. Validez quand les deux lignes parlent de la même vente.
                </span>
              </p>

              <div class="split-header-row">
                <span class="split-head-tito"><i class="fa-solid fa-book-journal-whills" aria-hidden="true"></i> Dans Tito — votre compta</span>
                <span style="text-align: center;">Rapprochement</span>
                <span class="split-head-file" title={activeSession?.witnessFileName || 'Fichier importé'}>
                  <i class="fa-solid fa-file-csv" aria-hidden="true"></i>
                  <span class="split-head-text">Votre fichier — {activeSession?.witnessFileName || 'import'}</span>
                </span>
              </div>

              {#each matchedPairs as row}
                {@const bankId = row.bankLine?.id || ''}
                {@const validated = isMatchValidated(bankId)}
                {@const curCpt = row.bankLine ? getBankTxAccount(row.bankLine.id) : ''}
                <div class="split-pair-row {validated ? 'is-validated' : ''}">
                  <!-- Colonne GAUCHE : Banque -->
                  <div class="split-card split-card-bank">
                    <span class="split-source-tag split-source-tito" title="Écriture enregistrée dans la comptabilité Tito">
                      <i class="fa-solid fa-book-journal-whills" aria-hidden="true"></i> Dans Tito
                    </span>
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                      <div style="min-width: 0;">
                        <div style="font-weight: 700; font-size: 0.84rem; color: var(--text-main); word-break: break-word;">
                          {row.bankLine?.label}
                        </div>
                        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 5px;">
                          <span style="font-size: 0.72rem; color: var(--text-muted);">{formatDateFr(row.bankLine?.date || '')}</span>
                          {#if row.bankLine && curCpt}
                            {#if editingAccountRowId === row.bankLine.id}
                              <select
                                value={curCpt}
                                onchange={(e) => row.bankLine && changeBankTxAccount(row.bankLine.id, /** @type {HTMLSelectElement} */ (e.target).value)}
                                onblur={() => (editingAccountRowId = '')}
                                style="padding: 2px 8px; border-radius: 999px; border: 1.5px solid #4f46e5; background: var(--bg-container); color: var(--text-main); font-size: 0.7rem; font-weight: 700; cursor: pointer; max-width: 210px;"
                              >
                                {#each $planComptable as acc}
                                  <option value={acc.compte}>{acc.compte} — {acc.libelle}</option>
                                {/each}
                              </select>
                            {:else}
                              <button
                                type="button"
                                onclick={() => (editingAccountRowId = bankId)}
                                title="Compte actuel : {curCpt}"
                                style="display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px; border-radius: 999px; border: 1px solid rgba(79, 70, 229, 0.35); background: rgba(79, 70, 229, 0.09); color: #4f46e5; font-size: 0.68rem; font-weight: 700; cursor: pointer;"
                              >
                                <i class="fa-solid fa-pen" style="font-size: 0.58rem;"></i>
                                <span>Modifier le compte</span>
                              </button>
                            {/if}
                          {/if}
                        </div>
                      </div>
                      <span class="tito-num" style="font-weight: 800; font-size: 0.9rem; white-space: nowrap; color: {row.type === 'vente' ? '#10b981' : '#ef4444'};">
                        {row.type === 'vente' ? '+' : '−'} {(row.bankAmt ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                      </span>
                    </div>
                  </div>

                  <!-- Colonne CENTRE : Écart + Valider / Modifier -->
                  <div class="split-connector">
                    <div class="tito-num" style="font-size: 0.78rem; font-weight: 800; color: {row.diff === null ? 'var(--text-muted)' : Math.abs(row.diff) < 0.05 ? '#10b981' : '#f59e0b'};">
                      {#if row.diff !== null}
                        {Math.abs(row.diff) < 0.05 ? 'Écart 0,00 €' : `Écart ${row.diff >= 0 ? '+' : '−'}${Math.abs(row.diff).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`}
                      {/if}
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: center;">
                      {#if !validated}
                        <button
                          type="button"
                          onclick={() => validateMatch(bankId)}
                          style="padding: 4px 11px; border-radius: 999px; border: none; background: #10b981; color: #ffffff; font-size: 0.7rem; font-weight: 700; cursor: pointer; box-shadow: 0 2px 6px rgba(16,185,129,0.28);"
                        >
                          <i class="fa-solid fa-check" style="margin-right: 4px;"></i>Valider
                        </button>
                      {:else}
                        <span style="font-size: 0.72rem; font-weight: 800; color: #059669;">
                          <i class="fa-solid fa-circle-check" style="margin-right: 3px;"></i>Validé
                        </span>
                      {/if}
                      <button
                        type="button"
                        onclick={() => startEditMatch(bankId)}
                        title="Modifier le rapprochement en choisissant une autre ligne du CSV"
                        style="padding: 4px 10px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.7rem; font-weight: 700; cursor: pointer;"
                      >
                        Modifier
                      </button>
                    </div>
                  </div>

                  <!-- Colonne DROITE : CSV Témoin (1 ou N lignes empilées) -->
                  <div class="split-card split-card-witness">
                    <span class="split-source-tag split-source-file" title={activeSession?.witnessFileName ? `Ligne de votre fichier ${activeSession.witnessFileName}` : 'Ligne de votre fichier importé'}>
                      <i class="fa-solid fa-file-csv" aria-hidden="true"></i> Votre fichier
                    </span>
                    <div style="display: flex; flex-direction: column; gap: 6px;">
                      {#each row.witnessMatched as w}
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                          <div style="min-width: 0;">
                            <div style="font-weight: 700; font-size: 0.84rem; color: var(--text-main); word-break: break-word;">
                              {w.label}
                            </div>
                            <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 2px;">
                              {formatDateFr(w.date)}{w.ref ? ` · Réf. ${w.ref}` : ''}{w.fee ? ` · Frais ${w.fee.toFixed(2)} €` : ''}
                            </div>
                          </div>
                          <span class="tito-num" style="font-weight: 800; font-size: 0.88rem; white-space: nowrap; color: var(--text-main);">
                            {Number(w.amount).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                          </span>
                        </div>
                      {/each}
                    </div>
                  </div>
                </div>
              {/each}
            </div>
          {/if}

          <!-- 2. DOUBLE TABLEAU INDÉPENDANT : À RAPPROCHER / NON ENCAISSÉ -->
          {#if unmatchedBankRows.length > 0 || reconciliation.availableWitness.length > 0}
            <div class="split-unmatched-grid">
              <!-- Colonne GAUCHE : Opérations bancaires non rapprochées -->
              <div class="split-column-box is-tito">
                <div class="split-column-head">
                  <span class="split-head-tito"><i class="fa-solid fa-book-journal-whills" aria-hidden="true"></i> Dans Tito — à rapprocher ({unmatchedBankRows.length})</span>
                  {#if linkingBankId}
                    <span style="font-size: 0.7rem; color: #4f46e5; font-weight: 700;">Choisissez à droite →</span>
                  {/if}
                </div>
                <div class="split-column-scroll">
                  {#if unmatchedBankRows.length === 0}
                    <div style="padding: 18px; text-align: center; font-size: 0.78rem; color: var(--text-muted);">
                      Toutes vos ventes bancaires sont rapprochées.
                    </div>
                  {:else}
                    {#each unmatchedBankRows as row}
                      {@const bId = row.bankLine?.id || ''}
                      {@const isPicked = linkingBankId === bId}
                      {@const isDropHover = dragOverBankId === bId}
                      <div
                        role="button"
                        tabindex="0"
                        onclick={() => openLinkPicker(bId)}
                        onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && openLinkPicker(bId)}
                        ondragover={(e) => { e.preventDefault(); dragOverBankId = bId; }}
                        ondragleave={() => { if (dragOverBankId === bId) dragOverBankId = ''; }}
                        ondrop={(e) => { e.preventDefault(); dropWitnessOnBank(bId, draggingWitnessId); }}
                        class="split-item-card {isPicked || isDropHover ? 'is-active' : ''}"
                      >
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                          <div style="min-width: 0;">
                            <div style="font-weight: 700; font-size: 0.83rem; color: var(--text-main);">{row.bankLine?.label}</div>
                            <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 2px;">
                              {formatDateFr(row.bankLine?.date || '')} · {isPicked ? 'Sélectionnée — cliquez une ligne dans « Votre fichier »' : 'Cliquer ou déposer une ligne de votre fichier ici'}
                            </div>
                          </div>
                          <div style="display: flex; align-items: center; gap: 8px;">
                            <span class="tito-num" style="font-weight: 800; font-size: 0.86rem; color: #10b981; white-space: nowrap;">
                              + {(row.bankAmt ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €
                            </span>
                            <button
                              type="button"
                              onclick={(e) => { e.stopPropagation(); removeLine(bId); }}
                              aria-label="Retirer de cette vue"
                              style="background: transparent; border: none; color: var(--text-muted); cursor: pointer; font-size: 0.78rem;"
                            >
                              <i class="fa-solid fa-xmark"></i>
                            </button>
                          </div>
                        </div>
                      </div>
                    {/each}
                  {/if}
                </div>
              </div>

              <!-- Colonne DROITE : CSV Témoin non encaissé / disponible (scrollable indépendamment) -->
              <div class="split-column-box is-file {linkingBankId ? 'is-picking' : ''}">
                <div class="split-column-head">
                  <span class="split-head-file"><i class="fa-solid fa-file-csv" aria-hidden="true"></i> Dans votre fichier — non encaissé ({reconciliation.availableWitness.length})</span>
                  {#if linkingBankId && linkingPickedWitnessIds.length > 0}
                    <button
                      type="button"
                      onclick={confirmManualLink}
                      style="padding: 4px 12px; border-radius: 999px; border: none; background: #10b981; color: #ffffff; font-size: 0.72rem; font-weight: 700; cursor: pointer;"
                    >
                      Valider le rapprochement ({linkingPickedWitnessIds.length})
                    </button>
                  {/if}
                </div>
                <div class="split-column-scroll">
                  {#if reconciliation.availableWitness.length === 0}
                    <div style="padding: 18px; text-align: center; font-size: 0.78rem; color: #059669; font-weight: 600;">
                      Toutes les ventes importées sont rapprochées !
                    </div>
                  {:else}
                    {#each reconciliation.availableWitness as w}
                      {@const wPicked = linkingPickedWitnessIds.includes(w.id)}
                      <div
                        role="button"
                        tabindex="0"
                        draggable="true"
                        ondragstart={() => (draggingWitnessId = w.id)}
                        ondragend={() => { draggingWitnessId = ''; dragOverBankId = ''; }}
                        onclick={() => linkingBankId && toggleLinkWitness(w.id)}
                        onkeydown={(e) => linkingBankId && (e.key === 'Enter' || e.key === ' ') && toggleLinkWitness(w.id)}
                        class="split-item-card split-item-missing {wPicked ? 'is-active' : ''}"
                        style="cursor: {linkingBankId ? 'pointer' : 'grab'};"
                      >
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                          <div style="min-width: 0;">
                            <div style="font-weight: 700; font-size: 0.83rem; color: var(--text-main);">{w.label}</div>
                            <div style="font-size: 0.72rem; color: #dc2626; font-weight: 600; margin-top: 2px;">
                              {formatDateFr(w.date)} · {linkingBankId ? (wPicked ? 'Sélectionnée' : 'Cliquer pour associer') : 'Pas encore dans Tito — glissez vers la gauche pour lier'}
                            </div>
                          </div>
                          <div style="display: flex; align-items: center; gap: 8px;">
                            <span class="tito-num" style="font-weight: 800; font-size: 0.86rem; color: #dc2626; white-space: nowrap;">
                              {Number(w.amount).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €
                            </span>
                            <button
                              type="button"
                              onclick={(e) => { e.stopPropagation(); removeWitnessLine(w.id); }}
                              aria-label="Retirer cette ligne du fichier importé"
                              title="Retirer cette ligne"
                              style="background: transparent; border: none; color: var(--text-muted); cursor: pointer; font-size: 0.78rem;"
                            >
                              <i class="fa-solid fa-xmark"></i>
                            </button>
                          </div>
                        </div>
                      </div>
                    {/each}
                  {/if}
                </div>
              </div>
            </div>
          {/if}
        {:else}
          <!-- Tableau banque simple (avant import d'un CSV témoin) -->
          {#if !isAllSalesView && selectedLineIds.length > 0}
            <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 8px 14px; margin-bottom: 8px; border-radius: 12px; background: rgba(79, 70, 229, 0.08); border: 1px solid rgba(79, 70, 229, 0.25);">
              <span style="font-size: 0.78rem; font-weight: 700; color: #4f46e5;">
                {selectedLineIds.length} ligne{selectedLineIds.length > 1 ? 's' : ''} sélectionnée{selectedLineIds.length > 1 ? 's' : ''}
              </span>
              <div style="display: flex; align-items: center; gap: 8px;">
                <button
                  type="button"
                  onclick={() => (selectedLineIds = [])}
                  style="padding: 4px 10px; border-radius: 999px; border: none; background: transparent; color: var(--text-muted); font-size: 0.75rem; font-weight: 600; cursor: pointer;"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onclick={removeSelectedLines}
                  style="padding: 5px 12px; border-radius: 999px; border: none; background: #ef4444; color: #ffffff; font-size: 0.75rem; font-weight: 700; cursor: pointer;"
                >
                  <i class="fa-solid fa-trash-can" style="margin-right: 4px;"></i>
                  Supprimer ({selectedLineIds.length})
                </button>
              </div>
            </div>
          {/if}

          <div style="overflow-x: auto; border-radius: 16px; border: 1px solid var(--border-color); background: var(--bg-card); user-select: none;">
            <table style="width: 100%; border-collapse: collapse; font-size: 0.84rem;">
              <thead>
                <tr style="border-bottom: 1px solid var(--border-color); color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase;">
                  <th style="padding: 10px 14px; text-align: left; width: 92px;">Type</th>
                  <th style="padding: 10px 14px; text-align: left;">Libellé</th>
                  <th style="padding: 10px 14px; text-align: right; width: 125px;">Banque</th>
                  <th style="padding: 10px 14px; text-align: right; width: 44px;"></th>
                </tr>
              </thead>
              <tbody>
                {#each reconciliation.rows as row}
                  {@const isRowSelected = row.bankLine ? selectedLineIds.includes(row.bankLine.id) : false}
                  <tr
                    onmousedown={(e) => {
                      if (isAllSalesView || !row.bankLine || /** @type {HTMLElement} */ (e.target).closest('button')) return;
                      e.preventDefault();
                      startTableDrag(row.bankLine.id);
                    }}
                    onmouseenter={() => !isAllSalesView && row.bankLine && continueTableDrag(row.bankLine.id)}
                    style="border-bottom: 1px solid var(--border-color); cursor: {!isAllSalesView && row.bankLine ? 'pointer' : 'default'}; transition: background 0.12s ease; {!isAllSalesView && isRowSelected ? 'background: rgba(79, 70, 229, 0.08); box-shadow: inset 3px 0 0 #4f46e5;' : ''}"
                  >
                    <td style="padding: 10px 14px;">
                      <span style="font-size: 0.7rem; font-weight: 800; color: {row.type === 'vente' ? '#059669' : '#dc2626'};">
                        {row.type === 'vente' ? 'VENTE' : 'ACHAT'}
                      </span>
                    </td>
                    <td style="padding: 10px 14px; font-weight: 600; color: var(--text-main);">
                      <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                        <span>{row.label}</span>
                        {#if row.bankLine && getBankTxAccount(row.bankLine.id)}
                          {@const curCpt = getBankTxAccount(row.bankLine.id)}
                          {#if editingAccountRowId === row.bankLine.id}
                            <select
                              value={curCpt}
                              onchange={(e) => row.bankLine && changeBankTxAccount(row.bankLine.id, /** @type {HTMLSelectElement} */ (e.target).value)}
                              onblur={() => (editingAccountRowId = '')}
                              onclick={(e) => e.stopPropagation()}
                              onmousedown={(e) => e.stopPropagation()}
                              style="padding: 3px 10px; border-radius: 999px; border: 1.5px solid #4f46e5; background: var(--bg-container); color: var(--text-main); font-size: 0.72rem; font-weight: 700; cursor: pointer; outline: none; max-width: 240px;"
                            >
                              {#each $planComptable as acc}
                                <option value={acc.compte}>{acc.compte} — {acc.libelle}</option>
                              {/each}
                            </select>
                          {:else}
                            <button
                              type="button"
                              onclick={(e) => {
                                e.stopPropagation();
                                editingAccountRowId = row.bankLine ? row.bankLine.id : '';
                              }}
                              onmousedown={(e) => e.stopPropagation()}
                              title="Compte actuel : {curCpt} — cliquer pour modifier"
                              style="display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px; border: 1px solid rgba(79, 70, 229, 0.35); background: rgba(79, 70, 229, 0.1); color: #4f46e5; font-size: 0.7rem; font-weight: 700; cursor: pointer;"
                            >
                              <i class="fa-solid fa-pen" style="font-size: 0.6rem;"></i>
                              <span>Modifier le compte</span>
                            </button>
                          {/if}
                        {/if}
                      </div>
                    </td>
                    <td class="tito-num" style="padding: 10px 14px; text-align: right; font-weight: 700; color: {row.type === 'vente' ? '#10b981' : '#ef4444'}; white-space: nowrap;">
                      {row.type === 'vente' ? '+' : '−'} {(row.bankAmt ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                    </td>
                    <td style="padding: 10px 14px; text-align: right;">
                      {#if !isAllSalesView && row.bankLine}
                        <button
                          type="button"
                          onclick={() => row.bankLine && removeLine(row.bankLine.id)}
                          aria-label="Supprimer cette ligne"
                          style="background: transparent; border: none; color: var(--text-muted); cursor: pointer; font-size: 0.8rem;"
                        >
                          <i class="fa-solid fa-xmark"></i>
                        </button>
                      {/if}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}

        <!-- Pied de tableau : Valider le dossier + Export pro -->
        <div style="display: flex; justify-content: flex-end; align-items: center; flex-wrap: wrap; gap: 10px; margin-top: 14px;">
          <button
            type="button"
            onclick={() => {
              saveSessions($activeEntityId, sessions);
              flashAddedFeedback(`Dossier « ${activeSession.name} » validé (${visibleSessionLines.length} opération${visibleSessionLines.length > 1 ? 's' : ''})`);
              showToast(`Dossier « ${activeSession.name} » validé et enregistré !`);
            }}
            style="display: inline-flex; align-items: center; gap: 6px; padding: 7px 16px; border-radius: 999px; border: none; background: #10b981; color: #ffffff; font-size: 0.78rem; font-weight: 700; cursor: pointer; box-shadow: 0 3px 10px rgba(16, 185, 129, 0.28);"
          >
            <i class="fa-solid fa-check"></i>
            <span>Valider</span>
          </button>
          <button
            type="button"
            onclick={exportReconciliationCsv}
            style="display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-card); box-shadow: var(--neu-raised-sm); color: var(--text-main); font-size: 0.76rem; font-weight: 700; cursor: pointer;"
          >
            <i class="fa-solid fa-file-export" style="color: #4f46e5;"></i>
            <span>Exporter le bilan CSV</span>
          </button>
        </div>
      {:else}
        <div style="text-align: center; padding: 22px; font-size: 0.84rem; color: var(--text-muted); background: var(--bg-card); border-radius: 16px; box-shadow: var(--neu-inset);">
          Recherchez vos opérations compta ci-dessus ou importez votre fichier caisse / factures (HelloAsso, SumUp, Stripe, Excel).
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .split-header-row {
    display: grid;
    grid-template-columns: 1fr 160px 1fr;
    gap: 12px;
    padding: 0 12px;
    font-size: 0.72rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--text-muted);
  }

  .split-pair-row {
    display: grid;
    grid-template-columns: 1fr 160px 1fr;
    gap: 12px;
    align-items: stretch;
    padding: 10px;
    border-radius: 16px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    box-shadow: var(--neu-raised-sm);
    transition: border-color 0.15s ease;
  }

  .split-pair-row.is-validated {
    border-color: rgba(16, 185, 129, 0.35);
  }

  .split-card {
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
    display: flex;
    flex-direction: column;
    justify-content: center;
  }

  .split-connector {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    text-align: center;
    padding: 4px 0;
  }

  .split-unmatched-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
    align-items: start;
  }

  .split-column-box {
    border-radius: 16px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    box-shadow: var(--neu-raised-sm);
    overflow: hidden;
    transition: border-color 0.15s ease;
  }

  .split-column-box.is-picking {
    border-color: #4f46e5;
    box-shadow: 0 0 0 2px rgba(79, 70, 229, 0.15);
  }

  .split-column-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--border-color);
    font-size: 0.74rem;
    font-weight: 800;
    text-transform: uppercase;
    color: var(--text-muted);
    background: var(--bg-container);
  }

  .split-column-scroll {
    max-height: 340px;
    overflow-y: auto;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .split-item-card {
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--bg-container);
    border: 1.5px solid transparent;
    box-shadow: var(--neu-raised-sm);
    transition: all 0.12s ease;
    cursor: pointer;
    /* Libellés bancaires longs et insécables : jamais de débordement horizontal */
    overflow-wrap: anywhere;
  }

  .split-item-card:hover {
    border-color: rgba(79, 70, 229, 0.35);
  }

  .split-item-card.is-active {
    border-color: #4f46e5;
    background: rgba(79, 70, 229, 0.08);
    box-shadow: var(--neu-inset);
  }

  .split-item-missing {
    background: rgba(239, 68, 68, 0.05);
  }

  /* ═══════════════════════════════════════════════════════════════════
     RAPPROCHEMENT — IDENTITÉ DES DEUX SOURCES
     Gauche = comptabilité Tito (indigo) · Droite = fichier importé (cyan).
     Le vert reste réservé à l'état « Validé ». Les en-têtes de colonnes
     étant masqués sur mobile, chaque carte porte sa propre pastille de source.
     ═══════════════════════════════════════════════════════════════════ */

  .split-intro {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0;
    padding: 9px 12px;
    border-radius: 12px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
    font-size: 0.76rem;
    line-height: 1.45;
    color: var(--text-secondary);
  }

  .split-intro i {
    color: var(--color-accent);
    margin-top: 2px;
    flex-shrink: 0;
  }

  .split-head-tito,
  .split-head-file {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .split-head-tito i {
    color: var(--color-accent);
  }

  .split-head-file i {
    color: #0284c7;
  }

  :root[data-theme="dark"] .split-head-file i {
    color: #7dd3fc;
  }

  .split-head-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .split-source-tag {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    width: fit-content;
    margin-bottom: 6px;
    padding: 2px 8px;
    border-radius: 8px;
    font-size: 0.62rem;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .split-source-tito {
    color: var(--color-accent);
    background: rgba(99, 102, 241, 0.12);
    border: 1px solid rgba(99, 102, 241, 0.28);
  }

  .split-source-file {
    color: #0284c7;
    background: rgba(14, 165, 233, 0.12);
    border: 1px solid rgba(14, 165, 233, 0.32);
  }

  :root[data-theme="dark"] .split-source-file {
    color: #7dd3fc;
  }

  .split-card-bank {
    border-left: 3px solid rgba(99, 102, 241, 0.45);
  }

  .split-card-witness {
    border-left: 3px solid rgba(14, 165, 233, 0.5);
  }

  .split-column-box.is-tito {
    border-top: 3px solid rgba(99, 102, 241, 0.45);
  }

  .split-column-box.is-file {
    border-top: 3px solid rgba(14, 165, 233, 0.5);
  }

  .witness-file-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 11px;
    border-radius: 10px;
    background: rgba(14, 165, 233, 0.12);
    border: 1px solid rgba(14, 165, 233, 0.28);
    color: #0284c7;
    font-size: 0.74rem;
    font-weight: 700;
  }

  .witness-file-chip-remove {
    background: transparent;
    border: none;
    color: inherit;
    cursor: pointer;
    padding: 0 2px;
    font-size: 0.75rem;
  }

  :root[data-theme="dark"] .witness-file-chip {
    color: #7dd3fc;
  }

  @media (max-width: 860px) {
    .split-header-row {
      display: none;
    }

    .split-pair-row {
      grid-template-columns: 1fr;
      gap: 8px;
    }

    .split-connector {
      flex-direction: row;
      justify-content: space-between;
      padding: 2px 4px;
    }

    .split-unmatched-grid {
      grid-template-columns: 1fr;
    }
  }
</style>

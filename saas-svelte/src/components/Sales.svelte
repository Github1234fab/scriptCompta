<script>
  import { activeEntityId, transactions, showToast, formatDateFr } from '../lib/store.js';

  /** @typedef {{ id: string, type: 'vente' | 'achat', label: string, amount: number, date: string }} SaleLine */
  /** @typedef {{ id: string, name: string, date: string, lines: SaleLine[] }} SaleSession */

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
    showToast(`${imported.length} opération(s) ajoutée(s) depuis votre compta !`);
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
    showToast(`${imported.length} opération(s) ajoutée(s) depuis votre compta !`);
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
      const isSaleOrCost = cpt.startsWith('707') || cpt.startsWith('706') || cpt.startsWith('607') || cpt.startsWith('606');
      if (!isSaleOrCost) return false;
      return !existingIds.has(`bank-${t.id}`);
    });
  });

  $effect(() => {
    const loaded = loadSessions($activeEntityId);
    sessions = loaded;
    if (loaded.length > 0 && !loaded.some((s) => s.id === selectedId)) {
      selectedId = loaded[0].id;
    } else if (loaded.length === 0) {
      selectedId = '';
    }
  });

  let activeSession = $derived(sessions.find((s) => s.id === selectedId) || null);
  let totalVentes = $derived(
    (activeSession?.lines || []).filter((l) => l.type === 'vente').reduce((s, l) => s + Number(l.amount || 0), 0)
  );
  let totalAchats = $derived(
    (activeSession?.lines || []).filter((l) => l.type === 'achat').reduce((s, l) => s + Number(l.amount || 0), 0)
  );
  let beneficeNet = $derived(totalVentes - totalAchats);
  let margePct = $derived(totalVentes > 0 ? Math.round((beneficeNet / totalVentes) * 100) : 0);

  /** @param {any} e */
  function createSession(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    /** @type {SaleSession} */
    const s = {
      id: 'sale-' + Date.now(),
      name: newName.trim(),
      date: newDate || new Date().toISOString().split('T')[0],
      lines: []
    };
    const next = [s, ...sessions];
    sessions = next;
    saveSessions($activeEntityId, next);
    selectedId = s.id;
    newName = '';
    showCreateForm = false;
    showToast(`Vente « ${s.name} » créée !`);
  }

  /** @param {string} id */
  function deleteSession(id) {
    const s = sessions.find((x) => x.id === id);
    if (!s || !confirm(`Supprimer « ${s.name} » et toutes ses lignes ?`)) return;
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
    // Si l'utilisateur appuie sur Entrée pendant une recherche compta sans montant manuel
    if (amt <= 0 && quickComptaMatches.length > 0) {
      if (selectedQuickIds.length > 0) {
        addSelectedQuickMatches();
      } else {
        addAllQuickMatches();
      }
      return;
    }
    if (!newLineLabel.trim() || amt <= 0) return;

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

  function downloadTemplateCsv() {
    const csv = [
      'Type;Libellé;Montant',
      'Achat;Pain et saucisses;85.50',
      'Achat;Boissons et bières;120.00',
      'Vente;Recette buvette;410.00'
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'modele_ventes_tito.csv';
    a.click();
    showToast('Modèle CSV téléchargé !');
  }

  /** @param {any} e */
  function handleCsvImport(e) {
    const file = e.target?.files?.[0];
    if (!file || !activeSession) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = String(evt.target?.result || '').replace(/^\uFEFF/, '');
      const rawLines = text.split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean);
      const sep = (rawLines[0] || '').includes(';') ? ';' : ',';
      /** @type {SaleLine[]} */
      const imported = [];

      for (let i = 0; i < rawLines.length; i++) {
        const cols = rawLines[i].split(sep).map((c) => c.trim().replace(/^["']|["']$/g, ''));
        if (cols.length < 2) continue;
        // Ignorer la ligne d'en-tête
        if (i === 0 && /type|libell|montant/i.test(cols.join(' '))) continue;

        let typeRaw = '';
        let label = '';
        let amountRaw = '';
        if (cols.length >= 3) {
          [typeRaw, label, amountRaw] = cols;
        } else {
          [label, amountRaw] = cols;
        }

        const num = parseFloat(String(amountRaw).replace(/\s/g, '').replace(',', '.').replace(/[^0-9.-]/g, ''));
        if (!label || isNaN(num) || num === 0) continue;

        /** @type {'achat' | 'vente'} */
        const type =
          /achat|co[uû]t|d[eé]pense|-/i.test(typeRaw) || num < 0
            ? 'achat'
            : 'vente';

        imported.push({
          id: `imp-${Date.now()}-${i}`,
          type,
          label,
          amount: Math.abs(num),
          date: new Date().toISOString().split('T')[0]
        });
      }

      if (imported.length === 0) {
        showToast('Aucune ligne valide détectée dans ce CSV.');
        return;
      }

      const next = sessions.map((s) =>
        s.id === activeSession.id ? { ...s, lines: [...imported, ...s.lines] } : s
      );
      sessions = next;
      saveSessions($activeEntityId, next);
      showToast(`${imported.length} ligne(s) importée(s) dans « ${activeSession.name} » !`);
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

<div style="background: var(--bg-container); border: 1px solid var(--border-container); border-radius: 24px; padding: 20px; box-shadow: var(--neu-raised);">
  <!-- En-tête unique -->
  <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 16px;">
    <h2 style="margin: 0; font-size: 1.1rem; font-weight: 800; color: var(--text-main); font-family: var(--font-title, sans-serif);">
      Mes ventes
    </h2>

    <button
      type="button"
      onclick={() => (showCreateForm = !showCreateForm)}
      style="display: inline-flex; align-items: center; gap: 7px; padding: 8px 16px; border-radius: 999px; border: none; background: linear-gradient(135deg, #6366f1, #4f46e5); color: #ffffff; font-family: var(--font-title); font-weight: 700; font-size: 0.8rem; cursor: pointer; box-shadow: 0 3px 10px rgba(79, 70, 229, 0.28);"
    >
      <i class="fa-solid fa-plus"></i>
      <span>Nouvelle recette</span>
    </button>
  </div>

  <!-- Création rapide -->
  {#if showCreateForm}
    <form
      onsubmit={createSession}
      style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px 14px; margin-bottom: 16px; border-radius: 16px; background: var(--bg-card); box-shadow: var(--neu-inset);"
    >
      <input
        type="text"
        bind:value={newName}
        required
        placeholder="Ex : Buvette concert, Vente gâteaux..."
        style="flex: 1; min-width: 220px; padding: 8px 14px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.84rem; outline: none;"
      />
      <input
        type="date"
        bind:value={newDate}
        style="padding: 8px 12px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.82rem; outline: none;"
      />
      <button
        type="submit"
        style="padding: 8px 16px; border-radius: 999px; border: none; background: #4f46e5; color: #ffffff; font-weight: 700; font-size: 0.8rem; cursor: pointer;"
      >
        Créer
      </button>
    </form>
  {/if}

  {#if sessions.length > 0}
    <!-- Onglets des sessions de vente -->
    <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; margin-bottom: 16px;">
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        {#each sessions as s}
          <button
            type="button"
            onclick={() => (selectedId = s.id)}
            style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; border-radius: 999px; border: none; cursor: pointer; font-family: var(--font-title); font-size: 0.8rem; font-weight: 700; {selectedId === s.id ? 'background: #4f46e5; color: #ffffff; box-shadow: 0 3px 10px rgba(79,70,229,0.28);' : 'background: var(--bg-card); color: var(--text-main); box-shadow: var(--neu-raised-sm);'}"
          >
            <span>{s.name}</span>
          </button>
        {/each}
      </div>

      {#if activeSession}
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <button
            type="button"
            onclick={() => csvFileInput && csvFileInput.click()}
            style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px; border-radius: 999px; border: none; background: #4f46e5; color: #ffffff; font-size: 0.76rem; font-weight: 700; cursor: pointer;"
          >
            <i class="fa-solid fa-cloud-arrow-up"></i>
            <span>Importer CSV</span>
          </button>
          <button
            type="button"
            onclick={() => deleteSession(activeSession.id)}
            title="Supprimer cette vente"
            style="padding: 6px 10px; border-radius: 999px; border: 1px solid rgba(239,68,68,0.3); background: var(--bg-card); color: #ef4444; font-size: 0.76rem; cursor: pointer;"
          >
            <i class="fa-solid fa-trash-can"></i>
          </button>
          <input
            type="file"
            accept=".csv,text/csv"
            bind:this={csvFileInput}
            onchange={handleCsvImport}
            style="display: none;"
          />
        </div>
      {/if}
    </div>

    {#if activeSession}
      <!-- 3 Compteurs : CA, Achats, Bénéfice / Perte -->
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 16px;">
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
            {beneficeNet >= 0 ? 'Bénéfice net' : 'Perte nette'} {totalVentes > 0 ? `(${margePct}%)` : ''}
          </div>
          <div class="tito-num" style="font-size: 1.25rem; font-weight: 800; color: {beneficeNet >= 0 ? '#4f46e5' : '#ef4444'};">
            {beneficeNet >= 0 ? '+' : '−'} {Math.abs(beneficeNet).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
          </div>
        </div>
      </div>

      <!-- Barre universelle : recherche instantanée dans ma compta OU saisie libre -->
      <div style="position: relative; margin-bottom: 14px;">
        <form
          onsubmit={addLine}
          style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;"
        >
          <select
            bind:value={newLineType}
            aria-label="Type"
            style="padding: 8px 12px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-card); box-shadow: var(--neu-raised-sm); color: var(--text-main); font-size: 0.8rem; font-weight: 700; cursor: pointer;"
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
            style="padding: 8px 16px; border-radius: 999px; border: none; background: #4f46e5; color: #ffffff; font-weight: 700; font-size: 0.8rem; cursor: pointer;"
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

      <!-- Tableau simple et épuré (avec sélection tactile clic / glisser) -->
      {#if activeSession.lines.length > 0}
        {#if selectedLineIds.length > 0}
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
                <th style="padding: 10px 14px; text-align: left; width: 100px;">Type</th>
                <th style="padding: 10px 14px; text-align: left;">Libellé</th>
                <th style="padding: 10px 14px; text-align: right; width: 140px;">Montant</th>
                <th style="padding: 10px 14px; text-align: right; width: 50px;"></th>
              </tr>
            </thead>
            <tbody>
              {#each activeSession.lines as line}
                {@const isRowSelected = selectedLineIds.includes(line.id)}
                <tr
                  onmousedown={(e) => {
                    if (/** @type {HTMLElement} */ (e.target).closest('button')) return;
                    e.preventDefault();
                    startTableDrag(line.id);
                  }}
                  onmouseenter={() => continueTableDrag(line.id)}
                  style="border-bottom: 1px solid var(--border-color); cursor: pointer; transition: background 0.12s ease; {isRowSelected ? 'background: rgba(79, 70, 229, 0.08); box-shadow: inset 3px 0 0 #4f46e5;' : ''}"
                >
                  <td style="padding: 10px 14px;">
                    <span style="font-size: 0.7rem; font-weight: 800; padding: 3px 9px; border-radius: 999px; {line.type === 'vente' ? 'background: rgba(16,185,129,0.14); color: #059669;' : 'background: rgba(239,68,68,0.12); color: #dc2626;'}">
                      {line.type === 'vente' ? 'VENTE' : 'ACHAT'}
                    </span>
                  </td>
                  <td style="padding: 10px 14px; font-weight: 600; color: var(--text-main);">{line.label}</td>
                  <td class="tito-num" style="padding: 10px 14px; text-align: right; font-weight: 700; color: {line.type === 'vente' ? '#10b981' : '#ef4444'}; white-space: nowrap;">
                    {line.type === 'vente' ? '+' : '−'} {Number(line.amount).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                  </td>
                  <td style="padding: 10px 14px; text-align: right;">
                    <button
                      type="button"
                      onclick={() => removeLine(line.id)}
                      aria-label="Supprimer cette ligne"
                      style="background: transparent; border: none; color: var(--text-muted); cursor: pointer; font-size: 0.8rem;"
                    >
                      <i class="fa-solid fa-xmark"></i>
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <div style="text-align: center; padding: 22px; font-size: 0.84rem; color: var(--text-muted); background: var(--bg-card); border-radius: 16px; box-shadow: var(--neu-inset);">
          Importez un fichier CSV ou ajoutez votre première ligne ci-dessus.
        </div>
      {/if}
    {/if}
  {:else if !showCreateForm}
    <div style="text-align: center; padding: 26px; font-size: 0.85rem; color: var(--text-muted); background: var(--bg-card); border-radius: 16px; box-shadow: var(--neu-inset);">
      Cliquez sur <strong>+ Nouvelle recette</strong> pour démarrer.
    </div>
  {/if}
</div>

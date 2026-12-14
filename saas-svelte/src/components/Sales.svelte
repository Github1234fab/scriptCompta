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

  // Autocomplétion instantanée depuis la compta dès qu'on tape dans la barre principale
  let quickComptaMatches = $derived.by(() => {
    const q = newLineLabel.trim().toLowerCase();
    if (q.length < 2) return [];
    return bankCandidates.filter((/** @type {any} */ t) => {
      const hay = `${t.libelle || ''} ${t.info || ''} ${t.compteAttribué || ''}`.toLowerCase();
      return hay.includes(q);
    });
  });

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
    newLineLabel = '';
    newLineAmount = '';
    showToast(`${imported.length} opération(s) ajoutée(s) depuis votre compta !`);
  }

  /** @param {any} t */
  function addSingleFromBank(t) {
    if (!activeSession) return;
    /** @type {SaleLine} */
    const line = {
      id: `bank-${t.id}`,
      type: Number(t.credit || 0) > 0 ? 'vente' : 'achat',
      label: t.libelle || 'Opération bancaire',
      amount: Number(t.credit || 0) > 0 ? Number(t.credit) : Number(t.debit || 0),
      date: t.date || new Date().toISOString().split('T')[0]
    };
    const next = sessions.map((s) =>
      s.id === activeSession.id ? { ...s, lines: [line, ...s.lines] } : s
    );
    sessions = next;
    saveSessions($activeEntityId, next);
    newLineLabel = '';
    newLineAmount = '';
    showToast(`Opération ajoutée depuis votre compta !`);
  }

  /** @type {HTMLInputElement | null} */
  let csvFileInput = $state(null);

  // Sélection depuis ma compta (comptes 707/706/606/607)
  let showBankPicker = $state(false);
  let bankSearch = $state('');
  let bankDateFrom = $state('');
  let bankDateTo = $state('');
  let bankAmountMin = $state('');
  let bankAmountMax = $state('');
  /** @type {string[]} */
  let pickedTxIds = $state([]);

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

  let filteredBankCandidates = $derived.by(() => {
    const q = bankSearch.trim().toLowerCase();
    return bankCandidates.filter((/** @type {any} */ t) => {
      if (q) {
        const hay = `${t.libelle || ''} ${t.info || ''} ${t.compteAttribué || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const d = String(t.date || '').slice(0, 10);
      if (bankDateFrom && d && d < bankDateFrom) return false;
      if (bankDateTo && d && d > bankDateTo) return false;
      const amt = Number(t.credit || 0) > 0 ? Number(t.credit) : Number(t.debit || 0);
      const minVal = parseFloat(String(bankAmountMin).replace(',', '.'));
      const maxVal = parseFloat(String(bankAmountMax).replace(',', '.'));
      if (!isNaN(minVal) && amt < minVal) return false;
      if (!isNaN(maxVal) && amt > maxVal) return false;
      return true;
    });
  });

  function toggleAllFilteredBank() {
    const ids = filteredBankCandidates.map((/** @type {any} */ t) => String(t.id));
    const allChecked = ids.length > 0 && ids.every((id) => pickedTxIds.includes(id));
    if (allChecked) {
      pickedTxIds = pickedTxIds.filter((id) => !ids.includes(id));
    } else {
      pickedTxIds = Array.from(new Set([...pickedTxIds, ...ids]));
    }
  }

  /** @param {string} id */
  function togglePickTx(id) {
    if (pickedTxIds.includes(id)) {
      pickedTxIds = pickedTxIds.filter((x) => x !== id);
    } else {
      pickedTxIds = [...pickedTxIds, id];
    }
  }

  function importPickedFromBank() {
    if (!activeSession || pickedTxIds.length === 0) return;
    const idSet = new Set(pickedTxIds);
    /** @type {SaleLine[]} */
    const imported = bankCandidates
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
    pickedTxIds = [];
    showBankPicker = false;
    showToast(`${imported.length} opération(s) ajoutée(s) depuis votre compta !`);
  }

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
    if (!activeSession || !newLineLabel.trim()) return;
    const amt = parseFloat(String(newLineAmount).replace(',', '.')) || 0;
    if (amt <= 0) return;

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
            onclick={() => {
              showBankPicker = !showBankPicker;
              if (showBankPicker) pickedTxIds = bankCandidates.map((/** @type {any} */ t) => String(t.id));
            }}
            style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px; border-radius: 999px; border: 1px solid {showBankPicker ? '#4f46e5' : 'var(--border-color)'}; background: {showBankPicker ? '#4f46e5' : 'var(--bg-card)'}; box-shadow: var(--neu-raised-sm); color: {showBankPicker ? '#ffffff' : 'var(--text-main)'}; font-size: 0.76rem; font-weight: 700; cursor: pointer;"
          >
            <i class="fa-solid fa-building-columns" style="color: {showBankPicker ? '#ffffff' : '#10b981'};"></i>
            <span>Ajouter depuis ma compta ({bankCandidates.length})</span>
          </button>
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
      <!-- Sélecteur d'ajout depuis ma compta -->
      {#if showBankPicker}
        <div style="padding: 14px 16px; margin-bottom: 16px; border-radius: 16px; background: var(--bg-card); box-shadow: var(--neu-inset); border: 1px solid rgba(79, 70, 229, 0.25);">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
            <span style="font-size: 0.82rem; font-weight: 800; color: var(--text-main);">
              Sélectionnez les opérations de votre compta (707, 706, 606, 607) à ajouter dans « {activeSession.name} » :
            </span>
            <div style="display: flex; gap: 8px; align-items: center;">
              <button
                type="button"
                onclick={toggleAllFilteredBank}
                style="padding: 5px 10px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.74rem; font-weight: 700; cursor: pointer;"
              >
                {filteredBankCandidates.length > 0 && filteredBankCandidates.every((t) => pickedTxIds.includes(String(t.id))) ? 'Tout décocher' : 'Tout cocher'}
              </button>
              <button
                type="button"
                disabled={pickedTxIds.length === 0}
                onclick={importPickedFromBank}
                style="padding: 6px 14px; border-radius: 999px; border: none; background: #10b981; color: #ffffff; font-size: 0.78rem; font-weight: 700; cursor: {pickedTxIds.length === 0 ? 'not-allowed' : 'pointer'}; opacity: {pickedTxIds.length === 0 ? 0.45 : 1};"
              >
                Ajouter ({pickedTxIds.length})
              </button>
              <button
                type="button"
                onclick={() => (showBankPicker = false)}
                style="padding: 6px 10px; border-radius: 999px; border: none; background: transparent; color: var(--text-muted); font-size: 0.78rem; cursor: pointer;"
              >
                Fermer
              </button>
            </div>
          </div>

          <!-- Filtres rapides : mot-clé + période optionnelle -->
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 10px;">
            <input
              type="text"
              bind:value={bankSearch}
              placeholder="Filtrer par mot-clé (ex: buvette, miel, t-shirt)..."
              style="flex: 1; min-width: 180px; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.78rem; outline: none;"
            />
            <input
              type="date"
              bind:value={bankDateFrom}
              title="Date de début (optionnel)"
              style="padding: 6px 10px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.76rem; outline: none;"
            />
            <span style="font-size: 0.74rem; color: var(--text-muted);">→</span>
            <input
              type="date"
              bind:value={bankDateTo}
              title="Date de fin (optionnel)"
              style="padding: 6px 10px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.76rem; outline: none;"
            />
            <input
              type="number"
              step="0.01"
              bind:value={bankAmountMin}
              placeholder="Min €"
              title="Montant minimum (optionnel)"
              style="width: 82px; padding: 6px 10px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.76rem; outline: none;"
            />
            <input
              type="number"
              step="0.01"
              bind:value={bankAmountMax}
              placeholder="Max €"
              title="Montant maximum (optionnel)"
              style="width: 82px; padding: 6px 10px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); color: var(--text-main); font-size: 0.76rem; outline: none;"
            />
          </div>

          {#if filteredBankCandidates.length === 0}
            <div style="font-size: 0.8rem; color: var(--text-muted); padding: 8px 0;">
              Aucune opération ne correspond à vos critères.
            </div>
          {:else}
            <div style="max-height: 240px; overflow-y: auto; padding: 4px 2px; display: flex; flex-direction: column; gap: 6px;">
              {#each filteredBankCandidates as t}
                {@const isCredit = Number(t.credit || 0) > 0}
                <label style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 10px; border-radius: 10px; background: var(--bg-container); cursor: pointer; font-size: 0.8rem;">
                  <span style="display: flex; align-items: center; gap: 8px; min-width: 0;">
                    <input
                      type="checkbox"
                      checked={pickedTxIds.includes(String(t.id))}
                      onchange={() => togglePickTx(String(t.id))}
                      style="width: 15px; height: 15px; accent-color: #4f46e5; flex-shrink: 0;"
                    />
                    <span style="color: var(--text-muted); font-size: 0.74rem; white-space: nowrap;">{formatDateFr(t.date)}</span>
                    <span style="font-weight: 700; font-size: 0.7rem; padding: 1px 6px; border-radius: 999px; background: rgba(79,70,229,0.1); color: #4f46e5;">{t.compteAttribué}</span>
                    <span style="font-weight: 600; color: var(--text-main); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{t.libelle}</span>
                  </span>
                  <span class="tito-num" style="font-weight: 700; white-space: nowrap; color: {isCredit ? '#10b981' : '#ef4444'};">
                    {isCredit ? '+' : '−'} {Number(isCredit ? t.credit : t.debit).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                  </span>
                </label>
              {/each}
            </div>
          {/if}
        </div>
      {/if}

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
            required
            placeholder="Rechercher dans ma compta (ex: Stand sandwichs) ou saisir un achat/vente..."
            style="flex: 1; min-width: 220px; padding: 8px 14px; border-radius: 999px; border: 1px solid var(--border-color); background: var(--bg-container); box-shadow: var(--neu-inset); color: var(--text-main); font-size: 0.82rem; outline: none;"
          />
          <input
            type="number"
            step="0.01"
            min="0.01"
            bind:value={newLineAmount}
            required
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
          <div style="margin-top: 8px; padding: 10px 12px; border-radius: 14px; background: var(--bg-card); box-shadow: var(--neu-raised); border: 1px solid rgba(79, 70, 229, 0.28); display: flex; flex-direction: column; gap: 6px;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="font-size: 0.72rem; font-weight: 800; color: #4f46e5; text-transform: uppercase; letter-spacing: 0.03em;">
                Trouvé dans votre compta ({quickComptaMatches.length}) — cliquez pour ajouter :
              </span>
              {#if quickComptaMatches.length > 1}
                <button
                  type="button"
                  onclick={addAllQuickMatches}
                  style="padding: 4px 12px; border-radius: 999px; border: none; background: #10b981; color: #ffffff; font-size: 0.74rem; font-weight: 700; cursor: pointer;"
                >
                  Tout ajouter ({quickComptaMatches.length})
                </button>
              {/if}
            </div>
            <div style="max-height: 220px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px;">
            {#each quickComptaMatches as t}
              {@const isCredit = Number(t.credit || 0) > 0}
              <button
                type="button"
                onclick={() => addSingleFromBank(t)}
                style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--border-color); background: var(--bg-container); cursor: pointer; text-align: left; font-family: inherit;"
              >
                <span style="display: flex; align-items: center; gap: 8px; min-width: 0;">
                  <span style="color: var(--text-muted); font-size: 0.74rem; white-space: nowrap;">{formatDateFr(t.date)}</span>
                  <span style="font-weight: 700; font-size: 0.7rem; padding: 1px 6px; border-radius: 999px; background: rgba(79,70,229,0.1); color: #4f46e5;">{t.compteAttribué}</span>
                  <span style="font-weight: 600; color: var(--text-main); font-size: 0.82rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{t.libelle}</span>
                </span>
                <span class="tito-num" style="font-weight: 700; font-size: 0.84rem; white-space: nowrap; color: {isCredit ? '#10b981' : '#ef4444'};">
                  {isCredit ? '+' : '−'} {Number(isCredit ? t.credit : t.debit).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                </span>
              </button>
            {/each}
            </div>
          </div>
        {/if}
      </div>

      <!-- Tableau simple et épuré -->
      {#if activeSession.lines.length > 0}
        <div style="overflow-x: auto; border-radius: 16px; border: 1px solid var(--border-color); background: var(--bg-card);">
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
                <tr style="border-bottom: 1px solid var(--border-color);">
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

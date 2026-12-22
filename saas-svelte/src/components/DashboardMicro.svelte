<script>
  import { 
    transactions, 
    planComptable, 
    activeEntityId, 
    entities, 
    updateEntities, 
    activeView, 
    showToast,
    formatDateFr,
    openHelpGuide
  } from '../lib/store.js';
  import { get } from 'svelte/store';
  import PageHeader from './PageHeader.svelte';
  import KpiCard from './KpiCard.svelte';
  import VuMeterConsole from './VuMeterConsole.svelte';
  import TitoMood from './TitoMood.svelte';
  import HealthStrip from './HealthStrip.svelte';

  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0] || { name: 'Ma Structure', model: 'micro' });

  /** @type {Record<string, { label: string, shortLabel: string, rate: number, plafondCA: number, franchiseTVA: number, franchiseTVAMajoree: number }>} */
  const REGIMES_URSSAF = {
    services_bic: {
      label: 'Prestations de services commerciales ou artisanales (BIC)',
      shortLabel: 'Prestations BIC',
      rate: 0.212,
      plafondCA: 77700,
      franchiseTVA: 37500,
      franchiseTVAMajoree: 41250
    },
    services_bnc: {
      label: 'Professions libérales non réglementées (BNC)',
      shortLabel: 'Libéral BNC',
      rate: 0.258,
      plafondCA: 77700,
      franchiseTVA: 37500,
      franchiseTVAMajoree: 41250
    },
    vente_bic: {
      label: 'Achat / Revente de marchandises & hébergement (BIC)',
      shortLabel: 'Vente BIC',
      rate: 0.123,
      plafondCA: 188700,
      franchiseTVA: 85000,
      franchiseTVAMajoree: 93500
    }
  };

  let selectedRegimeKey = $derived(activeEntity?.microActivity || 'services_bic');
  let selectedRegime = $derived(REGIMES_URSSAF[selectedRegimeKey] || REGIMES_URSSAF.services_bic);
  let activeRate = $derived(selectedRegime.rate);

  /** @param {string} newKey */
  function changeRegime(newKey) {
    const currentList = get(entities);
    // microActivity = source principale ; microRegime est conservé en miroir (anciens écrans)
    const updated = currentList.map(e => e.id === activeEntity.id ? { ...e, microActivity: newKey, microRegime: newKey } : e);
    updateEntities(updated);
    showToast(`Régime mis à jour : ${REGIMES_URSSAF[newKey]?.label}`);
  }

  let activeTx = $derived($transactions.filter((/** @type {any} */ tx) => !tx.entityId || tx.entityId === $activeEntityId));

  // Recettes encaissées (comptabilité d'encaissement pure)
  let caEncaissé = $derived(activeTx.reduce((sum, tx) => {
    if (tx.compteAttribué !== '699' && tx.statut === 'attribue') {
      const cpt = $planComptable.find((/** @type {any} */ p) => p.compte === tx.compteAttribué);
      if (cpt && cpt.type === 'Produit') return sum + tx.credit;
    }
    return sum;
  }, 0));

  // Charges réelles décaissées
  let depensesReelles = $derived(activeTx.reduce((sum, tx) => {
    if (tx.compteAttribué !== '699' && tx.statut === 'attribue') {
      const cpt = $planComptable.find((/** @type {any} */ p) => p.compte === tx.compteAttribué);
      if (cpt && cpt.type === 'Charge') return sum + tx.debit;
    }
    return sum;
  }, 0));

  // Trésorerie, Urssaf et Reste Net Final
  let soldeTresorerie = $derived(caEncaissé - depensesReelles);
  let urssafEstimee = $derived(caEncaissé * activeRate);
  let resteNetEnPoche = $derived(caEncaissé - urssafEstimee - depensesReelles);
  let margePct = $derived(caEncaissé > 0 ? Math.round((resteNetEnPoche / caEncaissé) * 100) : 0);


  // Seuils & Compteurs circulaires (Franchise TVA & Statut Micro)
  let tvaProgressionPct = $derived(Math.min(100, Math.round((caEncaissé / selectedRegime.franchiseTVA) * 100)));
  let plafondProgressionPct = $derived(Math.min(100, Math.round((caEncaissé / selectedRegime.plafondCA) * 100)));
  let tvaMargeRestante = $derived(Math.max(0, Math.round(selectedRegime.franchiseTVA - caEncaissé)));
  let plafondMargeRestante = $derived(Math.max(0, Math.round(selectedRegime.plafondCA - caEncaissé)));
  let showSeuilsInfo = $state(false);

  let tvaColor = $derived(
    tvaProgressionPct >= 100 ? '#ef4444' : (tvaProgressionPct >= 85 ? '#f59e0b' : '#10b981')
  );
  let plafondColor = $derived(
    plafondProgressionPct >= 100 ? '#ef4444' : (plafondProgressionPct >= 85 ? '#f59e0b' : '#2563eb')
  );

  // Calcul des tâches à faire : seules les vraies actions opérationnelles sont conservées
  let pendingTxCount = $derived(activeTx.filter(t => t.compteAttribué === '699' || t.statut === 'non_attribue' || t.statut === 'suggere' || t.statut === 'a_attribuer').length);

  // Helper pour nettoyer les libellés bancaires bruts façon app fintech
  /** @param {string} [raw] */
  function formatCleanLibelle(raw) {
    if (!raw) return 'Opération bancaire';
    let s = String(raw).trim();
    if (s.includes('|')) s = s.split('|')[0].trim();

    const upper = s.toUpperCase();
    if (upper.includes('AMZN') || upper.includes('AMAZON')) return 'Amazon';
    if (upper.includes('LEROY MERLIN')) {
      if (/vourles/i.test(s)) return 'Leroy Merlin Vourles';
      return 'Leroy Merlin';
    }
    if (/frais\s+(?:de\s+)?pr[eé]l[eè]vement/i.test(s)) return 'Frais prélèvement SEPA';
    if (/frais\s+tenue\s+de\s+compte/i.test(s)) return 'Frais tenue de compte';
    if (/frais\s+bancaire/i.test(s)) return 'Frais bancaires';
    if (/cotisation\s+(?:carte|bancaire)/i.test(s)) return 'Cotisation bancaire';

    s = s.replace(/^(?:PRLV\s+SEPA|PRLV|PRELEVEMENT\s+SEPA|PRELEVEMENT\s+SDD|PRELEVEMENT|VIR\s+INST|VIR\s+SEPA|VIREMENT\s+SEPA|VIREMENT\s+INST|VIREMENT|PAIEMENT\s+PAR\s+CARTE\s+DU|PAIEMENT\s+PAR\s+CARTE|PAIEMENT\s+CB\s+DU|PAIEMENT\s+CB|ACHAT\s+CB|CB\s+DU|CB|CHEQUE\s+N°|CHEQUE)\s*[:-]?\s*/i, '');
    s = s.replace(/^(?:M(?:R|\.)?\s*(?:OU|ET|\/)\s*MME\.?|MME\.?|MLLE\.?|MR?\.?)\s+/i, '');

    if (/[-–—]/.test(s)) {
      const parts = s.split(/\s*[-–—]\s*/);
      if (parts.length >= 2) {
        const p0 = parts[0].trim();
        const p1 = parts[1].trim();
        if (/^(?:vir|prlv|virement|prelevement|loyer|fact|ref|paiement|cb|sepa|achat|cotis)\b/i.test(p1) || p0.length >= 3) {
          s = p0;
        } else if (/^(?:vir|prlv|virement|prelevement)\b/i.test(p0) && p1.length >= 3) {
          s = p1;
        }
      }
    }

    s = s.replace(/\s+(?:BILU|MKTP|PAYMENTS|EU|FR)\b.*$/i, '');
    s = s.replace(/\s+(?:VIR|VIREM|VIREMENT|PRLV|PRELEVEMENT)\b.*$/i, '');
    s = s.replace(/[-/]\s*\d{6,}[A-Z0-9_-]*/i, '');
    s = s.replace(/\s+\d+\s+EURO\s+[\d,.]+/i, '');
    s = s.replace(/\s+(TAUX|DEVISE|CHANGE).*$/i, '');
    s = s.replace(/\s+(REF|ID|EMETTEUR|MANDAT|ICS)\s*[:=]\s*[A-Z0-9]+/i, '');
    s = s.replace(/\s+\d{2}\/\d{2}(\/\d{2,4})?$/i, '');
    s = s.replace(/^[-–—\s]+|[-–—\s]+$/g, '').trim();

    return s || raw;
  }

  let sortedActiveTx = $derived(
    activeTx.slice().sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  );

  let showAllTransactions = $state(false);
  let txSearch = $state('');
  let currentPage = $state(1);
  const itemsPerPage = 50;

  /** @param {string} [compte] */
  function getAccountLabel(compte) {
    if (!compte || compte === '699') return 'Non attribué';
    const found = $planComptable.find((/** @type {any} */ p) => p.compte === String(compte));
    return found ? `${found.libelle} (${compte})` : `Compte (${compte})`;
  }

  let filteredTx = $derived((() => {
    if (!txSearch.trim()) return sortedActiveTx;
    const q = txSearch.toLowerCase().trim();
    return sortedActiveTx.filter((t) => {
      const lib = (t.libelle || '').toLowerCase();
      const cpt = String(t.compteAttribué || '');
      const nom = getAccountLabel(cpt).toLowerCase();
      const amt = String(t.credit > 0 ? t.credit : -t.debit);
      return lib.includes(q) || cpt.includes(q) || nom.includes(q) || amt.includes(q);
    });
  })());

  let totalPages = $derived(Math.max(1, Math.ceil(filteredTx.length / itemsPerPage)));

  let displayedTx = $derived(
    showAllTransactions
      ? filteredTx.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
      : sortedActiveTx.slice(0, 8)
  );

  function toggleShowAll() {
    showAllTransactions = !showAllTransactions;
    currentPage = 1;
    txSearch = '';
  }
</script>

<div class="dashboard-micro-page" style="padding: 20px 24px; display: flex; flex-direction: column; gap: 24px;">
  <!-- BLOC UNIFIÉ TITO : EN-TÊTE + TÂCHES COMPACT + VUMÈTRES SEUILS (? À DROITE) + FORMULE DU CA AU REVENU NET -->
  <div class="tito-hero-unified">
    <div class="tito-hero-top">
      <!-- GAUCHE : TITRE + CHIPS DESSOUS -->
      <div class="tito-hero-left">
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
          <h1 style="margin: 0; font-family: var(--font-title); font-size: 1.55rem; font-weight: 800; color: var(--text-main); letter-spacing: -0.02em;">
            {activeEntity.name}
          </h1>
          <span style="font-size: 0.74rem; font-weight: 700; color: var(--color-accent); background: rgba(99, 102, 241, 0.12); padding: 4px 10px; border-radius: 999px;">
            Micro-Entreprise
          </span>
        </div>
        <div style="margin-top: 12px;">
          <HealthStrip />
        </div>
      </div>
    </div>

    <!-- Alerte seuils micro (Franchise TVA / Plafond statut) : visible dès 80 % -->
    {#if tvaProgressionPct >= 80 || plafondProgressionPct >= 80}
      {@const seuilDepasse = tvaProgressionPct >= 100 || plafondProgressionPct >= 100}
      <div class="micro-seuil-alert" class:is-danger={seuilDepasse}>
        <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
        <div class="micro-seuil-alert-text">
          <strong>{seuilDepasse ? 'Seuil dépassé' : 'Seuil bientôt atteint'}</strong>
          <span>
            Franchise TVA : {tvaProgressionPct}% ({caEncaissé.toLocaleString('fr-FR')} € / {selectedRegime.franchiseTVA.toLocaleString('fr-FR')} €)
            · Plafond statut : {plafondProgressionPct}% ({caEncaissé.toLocaleString('fr-FR')} € / {selectedRegime.plafondCA.toLocaleString('fr-FR')} €)
          </span>
        </div>
        <button type="button" class="micro-seuil-alert-btn" onclick={() => activeView.set('books')}>
          Voir mes obligations
        </button>
      </div>
    {/if}
  </div>

  <!-- 1. CONSOLE INDICATEURS (5 VUMÈTRES VERTICAUX AVEC SMILEYS) -->
  <div style="display: flex; flex-direction: column; gap: 18px;">

    <!-- 1. BLOC GÉNÉRAL INDICATEURS + RADIO RÉGIME URSSAF INTÉGRÉ -->
    <div class="micro-section-box" style="background: var(--bg-container); border: 1.5px solid var(--border-container); border-radius: 16px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.03); margin-bottom: 10px;">
      <div class="micro-kpi-header" style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 18px;">
        <h3 style="font-family: var(--font-title); font-size: 1.05rem; font-weight: 800; color: var(--text-main); margin: 0; display: flex; align-items: center; gap: 8px;">
          <i class="fa-solid fa-sliders" style="color: var(--color-accent); font-size: 0.95rem;"></i> Indicateurs
        </h3>

        <!-- SÉLECTEUR RADIO TACTILE 3 OPTIONS (ZÉRO JARGON) -->
        <div
          role="radiogroup"
          aria-label="Type d'activité micro-entreprise"
          style="display: inline-flex; align-items: center; gap: 4px; padding: 4px; border-radius: 999px; background: var(--neu-well); box-shadow: var(--neu-inset);"
        >
          {#each [
            { key: 'services_bic', label: 'Services', pct: '21,2%' },
            { key: 'services_bnc', label: 'Libéral', pct: '25,8%' },
            { key: 'vente_bic', label: 'Vente', pct: '12,3%' }
          ] as opt}
            {@const isActive = selectedRegimeKey === opt.key}
            <button
              type="button"
              role="radio"
              aria-checked={isActive}
              onclick={() => changeRegime(opt.key)}
              title={REGIMES_URSSAF[opt.key]?.label}
              style="display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px; border-radius: 999px; border: none; cursor: pointer; font-size: 0.78rem; font-weight: 700; transition: all 0.18s ease; {isActive ? 'background: var(--bg-card); color: var(--color-accent); box-shadow: var(--neu-raised-sm);' : 'background: transparent; color: var(--text-muted);'}"
            >
              <span style="width: 7px; height: 7px; border-radius: 50%; background: {isActive ? 'var(--color-accent)' : 'var(--text-light)'}; opacity: {isActive ? 1 : 0.4};"></span>
              <span>{opt.label}</span>
              <span class="tito-num" style="font-size: 0.72rem; opacity: 0.8;">{opt.pct}</span>
            </button>
          {/each}
        </div>
      </div>

      <VuMeterConsole items={[
        {
          id: 'ca',
          label: 'CA Encaissé',
          value: caEncaissé.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }),
          pct: caEncaissé > 0 ? Math.min(100, Math.max(10, Math.round((caEncaissé / Math.max(caEncaissé, depensesReelles, 1)) * 100))) : 0,
          subtext: 'Recettes clients encaissées',
          guideTip: "C'est votre chiffre d'affaires réellement encaissé : c'est exactement ce montant qui sert à déclarer à l'URSSAF.",
          accent: plafondProgressionPct >= 100 || tvaProgressionPct >= 100 ? 'coral' : ((plafondProgressionPct >= 80 || tvaProgressionPct >= 80) ? 'amber' : 'emerald'),
          icon: 'fa-arrow-trend-up',
          actionLabel: 'Voir le livre des recettes',
          onAction: () => activeView.set('books')
        },
        {
          id: 'frais',
          label: 'Frais pro',
          value: `-${depensesReelles.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}`,
          pct: depensesReelles > 0 ? Math.min(100, Math.max(10, Math.round((depensesReelles / Math.max(caEncaissé, depensesReelles, 1)) * 100))) : 0,
          subtext: 'Achats, logiciels et frais payés',
          guideTip: "Vos dépenses professionnelles réelles : en micro-entreprise elles ne sont pas déduites de l'URSSAF, mais les suivre vous montre votre vrai bénéfice.",
          accent: 'coral',
          icon: 'fa-receipt',
          actionLabel: 'Attribuer mes dépenses',
          onAction: () => activeView.set('categorize')
        },
        {
          id: 'urssaf',
          label: 'URSSAF',
          value: `-${urssafEstimee.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}`,
          pct: caEncaissé > 0 ? Math.min(100, Math.max(8, Math.round((urssafEstimee / Math.max(caEncaissé, 1)) * 100))) : 0,
          subtext: `À prévoir (${(selectedRegime.rate * 100).toFixed(1)}% · ${selectedRegime.shortLabel})`,
          guideTip: 'Montant estimé à mettre de côté pour votre prochaine déclaration URSSAF — zéro mauvaise surprise.',
          accent: 'amber',
          icon: 'fa-landmark'
        },
        {
          id: 'net',
          label: 'Revenu net',
          value: resteNetEnPoche.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }),
          pct: caEncaissé > 0 ? Math.min(100, Math.max(8, Math.round((Math.max(0, resteNetEnPoche) / Math.max(caEncaissé, 1)) * 100))) : 0,
          subtext: `Après frais & URSSAF (${margePct}% de marge)`,
          guideTip: "Ce qu'il vous reste vraiment en poche une fois vos frais et vos cotisations URSSAF retirés.",
          accent: resteNetEnPoche >= 0 ? 'indigo' : 'coral',
          icon: 'fa-wallet'
        }
      ]} />
    </div>

  </div>

  <!-- 5. DERNIÈRES OPÉRATIONS BANCAIRES (SOFT NEUMORPHISM) -->
  <div class="tito-tx-section">
    <div class="tito-tx-header">
      <div>
        <h2 class="tito-tx-title">
          <i class="fa-solid fa-list-check" style="color: var(--color-accent); font-size: 0.88rem;"></i>
          {#if showAllTransactions}
            Écritures bancaires ({txSearch.trim() ? `${filteredTx.length} résultat${filteredTx.length > 1 ? 's' : ''}` : `${activeTx.length} opérations`})
          {:else}
            Dernières écritures bancaires traitées
          {/if}
        </h2>
        <span class="tito-tx-sub">
          {#if showAllTransactions}
            {txSearch.trim() ? `Recherche parmi les ${activeTx.length} écritures de votre micro-entreprise` : 'Historique complet des mouvements bancaires (recettes et frais)'}
          {:else}
            Mouvements bancaires rapprochés et intégrés à votre comptabilité
          {/if}
        </span>
      </div>

      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        {#if showAllTransactions}
          <div style="position: relative; display: flex; align-items: center;">
            <i class="fa-solid fa-magnifying-glass" style="position: absolute; left: 12px; color: var(--text-light); font-size: 0.74rem; pointer-events: none;"></i>
            <input 
              type="text" 
              placeholder="Libellé, catégorie, montant..." 
              bind:value={txSearch} 
              oninput={() => currentPage = 1}
              class="tito-tx-search"
            />
          </div>
        {/if}

        <button 
          type="button"
          class="tito-tx-toggle-btn" 
          onclick={toggleShowAll}
        >
          {#if showAllTransactions}
            <i class="fa-solid fa-chevron-up" style="font-size: 0.68rem;"></i>
            Réduire (8 dernières)
          {:else}
            Voir toutes les opérations ({activeTx.length})
            <i class="fa-solid fa-chevron-down" style="font-size: 0.68rem;"></i>
          {/if}
        </button>
      </div>
    </div>

    <div class="tito-tx-table-wrap desktop-tx-table">
      <table class="tito-tx-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Libellé</th>
            <th>Catégorie</th>
            <th style="text-align: right;">Montant</th>
          </tr>
        </thead>
        <tbody>
          {#if displayedTx.length === 0}
            <tr>
              <td colspan="4" style="text-align: center; padding: 28px; color: var(--text-muted); font-size: 0.82rem;">
                {activeTx.length === 0 ? "Aucune opération bancaire enregistrée pour cette structure." : "Aucune opération ne correspond à votre recherche."}
              </td>
            </tr>
          {:else}
            {#each displayedTx as tx}
              {@const isAttributed = tx.compteAttribué && tx.compteAttribué !== '699' && tx.statut === 'attribue'}
              {@const isUnassigned = !tx.compteAttribué || tx.compteAttribué === '699'}
              <tr>
                <td class="tito-tx-date">{formatDateFr(tx.date)}</td>
                <td class="tito-tx-label">{tx.libelle}</td>
                <td>
                  {#if isAttributed}
                    <span class="tito-tx-badge attributed">
                      {getAccountLabel(tx.compteAttribué)}
                    </span>
                  {:else if isUnassigned}
                    <span class="tito-tx-badge pending">
                      À attribuer
                    </span>
                  {:else}
                    <span class="tito-tx-badge muted">
                      {getAccountLabel(tx.compteAttribué)}
                    </span>
                  {/if}
                </td>
                <td class="tito-tx-amount tito-num" style="color: {tx.credit > 0 ? 'var(--color-success)' : 'var(--text-main)'};">
                  {tx.credit > 0 ? '+' : ''}{(tx.credit || -tx.debit).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>

    <!-- Vue Liste unifiée fintech (Mobile < 768px) -->
    <div class="mobile-tx-cards">
      {#if displayedTx.length === 0}
        <div style="text-align: center; padding: 24px 14px; color: var(--text-muted); font-size: 0.88rem; background: var(--bg-card); border-radius: 12px; border: 1px solid var(--border-color);">
          {activeTx.length === 0 ? "Aucune opération bancaire enregistrée pour cette structure." : "Aucune opération ne correspond à votre recherche."}
        </div>
      {:else}
        <div class="mobile-tx-list">
          {#each displayedTx as tx}
            {@const isCredit = tx.credit > 0}
            <div class="mobile-tx-item" title={tx.libelle}>
              <div 
                class="mobile-tx-icon-pill" 
                style="background: {isCredit ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.10)'}; color: {isCredit ? '#10b981' : '#ef4444'};"
                aria-hidden="true"
              >
                {#if isCredit}
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="12" y1="19" x2="12" y2="5"></line>
                    <polyline points="5 12 12 5 19 12"></polyline>
                  </svg>
                {:else}
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <polyline points="19 12 12 19 5 12"></polyline>
                  </svg>
                {/if}
              </div>

              <div class="mobile-tx-content">
                <div class="mobile-tx-row-top">
                  <span class="mobile-tx-name" title={tx.libelle}>
                    {formatCleanLibelle(tx.libelle)}
                  </span>
                  <span class="mobile-tx-amount" style="color: {isCredit ? 'var(--color-success, #34d399)' : 'var(--color-danger, #f87171)'};">
                    {isCredit ? '+ ' : '- '}{Math.abs(tx.credit || -tx.debit).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}
                  </span>
                </div>

                <div class="mobile-tx-row-bottom">
                  <span class="mobile-tx-date">
                    {formatDateFr(tx.date)}
                  </span>
                  <span class="mobile-tx-badge">
                    {tx.compteAttribué && tx.compteAttribué !== '699' ? `${tx.compteAttribué}` : 'À attribuer'}
                  </span>
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    {#if showAllTransactions && totalPages > 1}
      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--border-color); flex-wrap: wrap; gap: 10px;">
        <span style="font-size: 0.82rem; color: var(--text-muted); font-weight: 600;">
          Page {currentPage} sur {totalPages} · {filteredTx.length} opération{filteredTx.length > 1 ? 's' : ''}
        </span>
        <div style="display: flex; gap: 8px;">
          <button 
            type="button" 
            onclick={() => currentPage = Math.max(1, currentPage - 1)} 
            disabled={currentPage === 1}
            style="padding: 5px 12px; font-size: 0.8rem; font-weight: 700; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-card); color: {currentPage === 1 ? 'var(--text-muted)' : 'var(--text-main)'}; cursor: {currentPage === 1 ? 'not-allowed' : 'pointer'};"
          >
            Précédent
          </button>
          <button 
            type="button" 
            onclick={() => currentPage = Math.min(totalPages, currentPage + 1)} 
            disabled={currentPage === totalPages}
            style="padding: 5px 12px; font-size: 0.8rem; font-weight: 700; border-radius: 6px; border: 1px solid var(--border-color); background: var(--bg-card); color: {currentPage === totalPages ? 'var(--text-muted)' : 'var(--text-main)'}; cursor: {currentPage === totalPages ? 'not-allowed' : 'pointer'};"
          >
            Suivant
          </button>
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .desktop-tx-table {
    display: block;
  }

  .mobile-tx-cards {
    display: none;
  }

  @media (max-width: 768px) {
    .micro-kpi-header {
      display: none !important;
    }

    .micro-section-box {
      background: transparent !important;
      border: none !important;
      padding: 0 !important;
      box-shadow: none !important;
      margin-bottom: 20px !important;
    }

    .desktop-tx-table {
      display: none !important;
    }

    .mobile-tx-cards {
      display: block !important;
    }

    .mobile-tx-list {
      display: flex;
      flex-direction: column;
      background: var(--bg-card, #ffffff);
      border: 1px solid var(--border-color, #e2e8f0);
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.03);
    }

    .mobile-tx-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border-bottom: 1px solid var(--border-color, rgba(226, 232, 240, 0.6));
      background: transparent;
      transition: background 0.12s ease;
      -webkit-tap-highlight-color: transparent;
    }

    .mobile-tx-item:last-child {
      border-bottom: none;
    }

    .mobile-tx-item:active {
      background: var(--bg-subtle, rgba(0, 0, 0, 0.04));
    }

    .mobile-tx-icon-pill {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .mobile-tx-content {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .mobile-tx-row-top {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
      width: 100%;
      min-width: 0;
      flex-wrap: nowrap !important;
    }

    .mobile-tx-name {
      font-weight: 700;
      font-size: 0.88rem;
      color: var(--text-main, #0f172a);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap !important;
      flex: 1;
      min-width: 0;
    }

    .mobile-tx-amount {
      font-weight: 800;
      font-size: 0.92rem;
      white-space: nowrap !important;
      font-variant-numeric: tabular-nums;
      flex-shrink: 0 !important;
      font-family: var(--font-title, sans-serif);
      margin-left: auto;
      text-align: right;
    }

    .mobile-tx-row-bottom {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    .mobile-tx-date {
      font-size: 0.74rem;
      color: var(--text-muted, #64748b);
      font-weight: 500;
      flex-shrink: 0;
    }

    .mobile-tx-badge {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 6px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.3;
      flex-shrink: 0;
      background: rgba(56, 189, 248, 0.12);
      color: #38bdf8;
      border: 1px solid rgba(56, 189, 248, 0.3);
    }
  }

  @media (max-width: 640px) {

    .tito-tx-section {
      padding: 14px 10px !important;
      border-radius: 18px !important;
    }
  }

  /* BLOC HERO UNIFIÉ TITO */
  .tito-hero-unified {
    background: var(--bg-container);
    border: 1px solid var(--border-container);
    border-radius: 24px;
    padding: 22px 24px 18px 24px;
    box-shadow: var(--neu-raised);
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .tito-hero-top {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    flex-wrap: wrap;
    gap: 28px;
  }

  .tito-hero-left {
    display: flex;
    flex-direction: column;
    flex: 0 1 auto;
  }

  /* TABLEAU DES DERNIÈRES ÉCRITURES (SOFT NEUMORPHISM FIN & AÉRÉ) */
  .tito-tx-section {
    background: var(--bg-container);
    border: 1px solid var(--border-container);
    border-radius: 24px;
    box-shadow: var(--neu-raised);
    padding: 20px 22px;
    margin-bottom: 30px;
  }

  .tito-tx-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
    flex-wrap: wrap;
    gap: 10px;
  }

  .tito-tx-title {
    font-family: var(--font-title);
    font-size: 1rem;
    font-weight: 800;
    color: var(--text-main);
    margin: 0;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .tito-tx-sub {
    font-size: 0.76rem;
    color: var(--text-muted);
    font-weight: 500;
    margin-top: 2px;
    display: block;
  }

  .tito-tx-search {
    padding: 6px 14px 6px 32px;
    font-size: 0.78rem;
    border: none;
    border-radius: 999px;
    width: 220px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
    color: var(--text-main);
    outline: none;
  }

  .tito-tx-toggle-btn {
    appearance: none;
    background: var(--bg-card);
    border: none;
    box-shadow: var(--neu-raised-sm);
    color: var(--text-main);
    border-radius: 999px;
    padding: 7px 14px;
    font-weight: 700;
    font-size: 0.76rem;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    transition: transform 0.14s ease, box-shadow 0.16s ease, color 0.15s ease;
  }

  .tito-tx-toggle-btn:hover {
    color: var(--color-accent);
    box-shadow: var(--neu-raised);
    transform: translateY(-1px);
  }

  .tito-tx-toggle-btn:active {
    box-shadow: var(--neu-inset);
    transform: scale(0.97);
  }

  .tito-tx-table-wrap {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    background: transparent;
    box-shadow: none;
    padding: 0 2px;
  }

  .tito-tx-table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0 8px;
    border: none;
  }

  .tito-tx-table thead th {
    padding: 4px 14px 2px 14px;
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--text-muted);
    text-align: left;
    border: none;
  }

  .tito-tx-table tbody tr {
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    border-radius: 14px;
    transition: box-shadow 0.16s ease, transform 0.14s ease;
  }

  .tito-tx-table tbody tr:hover {
    box-shadow: var(--neu-raised);
  }

  .tito-tx-table tbody td {
    padding: 11px 14px;
    border: none;
    vertical-align: middle;
    background: var(--bg-card);
  }

  .tito-tx-table tbody td:first-child {
    border-radius: 14px 0 0 14px;
  }

  .tito-tx-table tbody td:last-child {
    border-radius: 0 14px 14px 0;
  }

  .tito-tx-date {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--text-muted);
    white-space: nowrap;
  }

  .tito-tx-label {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--text-main);
    line-height: 1.35;
    max-width: 440px;
  }

  .tito-tx-badge {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 0.69rem;
    font-weight: 700;
    border: none;
    white-space: nowrap;
  }

  .tito-tx-badge.attributed {
    background: rgba(99, 102, 241, 0.1);
    color: var(--color-accent);
  }

  .tito-tx-badge.pending {
    background: var(--color-warning-bg);
    color: var(--color-warning);
  }

  .tito-tx-badge.muted {
    background: var(--neu-well);
    color: var(--text-muted);
  }

  .tito-tx-amount {
    text-align: right;
    font-size: 0.85rem;
    font-weight: 600;
    white-space: nowrap;
  }
  @media (max-width: 640px) {
    .mobile-tx-item {
      padding: 9px 10px !important;
      gap: 8px !important;
    }
    .mobile-tx-icon-pill {
      width: 26px !important;
      height: 26px !important;
      font-size: 0.7rem !important;
    }
    .mobile-tx-name {
      font-size: 0.74rem !important;
    }
    .mobile-tx-amount {
      font-size: 0.75rem !important;
    }
    .mobile-tx-date {
      font-size: 0.66rem !important;
    }
  }

  /* ── Alerte seuils micro (Franchise TVA / Plafond statut) ── */
  .micro-seuil-alert {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 14px;
    padding: 10px 14px;
    border-radius: 14px;
    background: var(--color-warning-bg);
    border: 1px solid rgba(245, 158, 11, 0.35);
    color: var(--color-warning);
    font-size: 0.78rem;
    line-height: 1.4;
  }

  .micro-seuil-alert.is-danger {
    background: var(--color-danger-bg);
    border-color: rgba(239, 68, 68, 0.4);
    color: var(--color-danger);
  }

  .micro-seuil-alert i {
    margin-top: 2px;
    flex-shrink: 0;
  }

  .micro-seuil-alert-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1 1 220px;
  }

  .micro-seuil-alert-text strong {
    font-weight: 800;
  }

  .micro-seuil-alert-text span {
    color: var(--text-secondary);
    font-weight: 600;
  }

  .micro-seuil-alert-btn {
    flex-shrink: 0;
    padding: 6px 12px;
    border-radius: 999px;
    border: 1px solid var(--border-color);
    background: var(--bg-card);
    color: var(--text-main);
    font-size: 0.74rem;
    font-weight: 700;
    cursor: pointer;
  }
</style>

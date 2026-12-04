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
    const updated = currentList.map(e => e.id === activeEntity.id ? { ...e, microActivity: newKey } : e);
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
      <!-- GAUCHE : TITRE + BADGE TÂCHES COMPACT -->
      <div class="tito-hero-left">
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
          <h1 style="margin: 0; font-family: var(--font-title); font-size: 1.55rem; font-weight: 800; color: var(--text-main); letter-spacing: -0.02em;">
            {activeEntity.name}
          </h1>
          <span style="font-size: 0.74rem; font-weight: 700; color: var(--color-accent); background: rgba(99, 102, 241, 0.12); padding: 4px 10px; border-radius: 999px;">
            Micro-Entreprise
          </span>
          <!-- PETIT BLOC COMPACT : X TÂCHES À EFFECTUER -->
          <button
            type="button"
            class="tito-mini-tasks-pill {pendingTxCount > 0 ? 'has-pending' : 'all-good'}"
            onclick={() => activeView.set('categorize')}
            title={pendingTxCount > 0 ? 'Cliquer pour attribuer vos opérations' : 'Toutes vos opérations sont attribuées'}
          >
            <span class="tito-tasks-dot"></span>
            <span class="tito-num" style="font-weight: 700;">{pendingTxCount}</span>
            <span>tâche{pendingTxCount > 1 ? 's' : ''} à effectuer</span>
            {#if pendingTxCount > 0}
              <i class="fa-solid fa-arrow-right" style="font-size: 0.65rem;"></i>
            {/if}
          </button>
        </div>
        <p style="margin: 6px 0 0 0; font-size: 0.84rem; color: var(--text-muted);">
          Suivi du CA encaissé, cotisations Urssaf et seuils légaux.
        </p>
      </div>

      <!-- DROITE : 2 JAUGES ARRONDIES (COMPTES À REBOURS TVA & STATUT) -->
      <div class="seuils-widget-wrap">
        <div class="seuils-arcs-box">
          <!-- Jauge arrondie 1 : TVA -->
          <div class="seuil-arc-item">
            <button
              type="button"
              class="seuil-mini-help seuil-arc-help"
              onclick={() => (showSeuilsInfo = !showSeuilsInfo)}
              title="Comprendre le seuil de TVA"
              aria-label="Comprendre le seuil de TVA"
            >
              <i class="fa-solid fa-question"></i>
            </button>
            <div class="seuil-arc-svg-wrap">
              <svg viewBox="0 0 130 74" class="seuil-arc-svg" aria-hidden="true">
                <!-- Rail de fond arrondi -->
                <path
                  d="M 15 62 A 50 50 0 0 1 115 62"
                  fill="none"
                  stroke="var(--neu-well)"
                  stroke-width="11"
                  stroke-linecap="round"
                />
                <!-- Remplissage actif arrondi -->
                <path
                  d="M 15 62 A 50 50 0 0 1 115 62"
                  fill="none"
                  stroke={tvaColor}
                  stroke-width="11"
                  stroke-linecap="round"
                  stroke-dasharray="157.08"
                  stroke-dashoffset={157.08 * (1 - Math.min(100, Math.max(tvaProgressionPct > 0 ? 5 : 0, tvaProgressionPct)) / 100)}
                  style="transition: stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1);"
                />
                <!-- Petit point rouge ligne d'arrivée -->
                <circle cx="115" cy="62" r="2.5" fill="#ef4444" opacity="0.65" />
              </svg>
              <div class="seuil-arc-center">
                {#if tvaMargeRestante > 0}
                  <span class="seuil-arc-val tito-num" style="color: {tvaColor};">{tvaMargeRestante.toLocaleString('fr-FR')} €</span>
                {:else}
                  <span class="seuil-arc-val tito-num" style="color: {tvaColor};">Atteint</span>
                {/if}
                <span class="seuil-arc-cap tito-num">/ {selectedRegime.franchiseTVA.toLocaleString('fr-FR')} €</span>
              </div>
            </div>
            <div class="seuil-arc-label">
              {#if tvaMargeRestante > 0}
                avant de <strong>facturer la TVA</strong>
              {:else}
                <strong style="color: {tvaColor};">TVA à facturer</strong>
              {/if}
            </div>
          </div>

          <!-- Jauge arrondie 2 : Statut micro -->
          <div class="seuil-arc-item">
            <button
              type="button"
              class="seuil-mini-help seuil-arc-help"
              onclick={() => (showSeuilsInfo = !showSeuilsInfo)}
              title="Comprendre le plafond du statut micro"
              aria-label="Comprendre le plafond du statut micro"
            >
              <i class="fa-solid fa-question"></i>
            </button>
            <div class="seuil-arc-svg-wrap">
              <svg viewBox="0 0 130 74" class="seuil-arc-svg" aria-hidden="true">
                <!-- Rail de fond arrondi -->
                <path
                  d="M 15 62 A 50 50 0 0 1 115 62"
                  fill="none"
                  stroke="var(--neu-well)"
                  stroke-width="11"
                  stroke-linecap="round"
                />
                <!-- Remplissage actif arrondi -->
                <path
                  d="M 15 62 A 50 50 0 0 1 115 62"
                  fill="none"
                  stroke={plafondColor}
                  stroke-width="11"
                  stroke-linecap="round"
                  stroke-dasharray="157.08"
                  stroke-dashoffset={157.08 * (1 - Math.min(100, Math.max(plafondProgressionPct > 0 ? 5 : 0, plafondProgressionPct)) / 100)}
                  style="transition: stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1);"
                />
                <!-- Petit point rouge ligne d'arrivée -->
                <circle cx="115" cy="62" r="2.5" fill="#ef4444" opacity="0.65" />
              </svg>
              <div class="seuil-arc-center">
                {#if plafondMargeRestante > 0}
                  <span class="seuil-arc-val tito-num" style="color: {plafondColor};">{plafondMargeRestante.toLocaleString('fr-FR')} €</span>
                {:else}
                  <span class="seuil-arc-val tito-num" style="color: {plafondColor};">Atteint</span>
                {/if}
                <span class="seuil-arc-cap tito-num">/ {selectedRegime.plafondCA.toLocaleString('fr-FR')} €</span>
              </div>
            </div>
            <div class="seuil-arc-label">
              {#if plafondMargeRestante > 0}
                avant de <strong>changer de statut</strong>
              {:else}
                <strong style="color: {plafondColor};">Changement de statut</strong>
              {/if}
            </div>
          </div>
        </div>

        {#if showSeuilsInfo}
          <div class="seuils-popover" role="dialog" aria-label="Explication des seuils micro-entreprise">
            <div class="seuils-popover-head">
              <span>À quoi servent ces 2 seuils ?</span>
              <button
                type="button"
                class="seuils-popover-close"
                onclick={() => (showSeuilsInfo = false)}
                aria-label="Fermer l'explication"
              >
                <i class="fa-solid fa-xmark"></i>
              </button>
            </div>
            <div class="seuils-popover-item">
              <div class="seuils-popover-label" style="color: {tvaColor};">
                Seuil de TVA · {selectedRegime.franchiseTVA.toLocaleString('fr-FR')} €
              </div>
              <p>
                Si votre CA annuel dépasse ce seuil, vous devez <strong>ajouter la TVA sur vos factures</strong> et la déclarer aux impôts.
              </p>
            </div>
            <div class="seuils-popover-item">
              <div class="seuils-popover-label" style="color: {plafondColor};">
                Statut micro · jusqu'à {selectedRegime.plafondCA.toLocaleString('fr-FR')} €
              </div>
              <p>
                Si votre CA dépasse ce plafond <strong>2 années de suite</strong>, vous quittez le régime micro et passez au régime réel.
              </p>
            </div>
          </div>
        {/if}
      </div>
    </div>

    <!-- LIGNE COMPACTE "DU CA AU REVENU NET" AVEC SMILEYS TITO SUR-MESURE -->
    <div class="tito-hero-formula" aria-label="Calcul du chiffre d'affaires au revenu net">
      <div class="tito-formula-chain tito-num">
        <div class="tito-formula-step">
          <TitoMood mood="happy" size={22} />
          <span class="tito-formula-val" style="color: var(--color-success);">{caEncaissé.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>CA encaissé</small></span>
        </div>
        <span class="tito-formula-op">−</span>
        <div class="tito-formula-step">
          <TitoMood mood="ugh" size={22} />
          <span class="tito-formula-val" style="color: var(--color-warning);">{depensesReelles.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>Frais pro</small></span>
        </div>
        <span class="tito-formula-op">=</span>
        <div class="tito-formula-step">
          <TitoMood mood="okay" size={22} />
          <span class="tito-formula-pill">{soldeTresorerie.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>Avant URSSAF</small></span>
        </div>
        <span class="tito-formula-op">−</span>
        <div class="tito-formula-step">
          <TitoMood mood="cry" size={22} />
          <span class="tito-formula-val" style="color: var(--color-warning);">{urssafEstimee.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>URSSAF</small></span>
        </div>
        <span class="tito-formula-op">=</span>
        <div class="tito-formula-step">
          <TitoMood mood="proud" size={22} />
          <span class="tito-formula-pill net">{resteNetEnPoche.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>Revenu net</small></span>
        </div>
      </div>
    </div>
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
          accent: 'emerald',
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
                    <line x1="17" y1="7" x2="7" y2="17"></line>
                    <polyline points="17 17 7 17 7 7"></polyline>
                  </svg>
                {:else}
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="7" y1="17" x2="17" y2="7"></line>
                    <polyline points="7 7 17 7 17 17"></polyline>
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
  .seuils-widget-wrap {
    position: relative;
  }

  .seuils-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: var(--bg-card);
    padding: 10px 14px;
    border-radius: 14px;
    border: 1.5px solid var(--border-color);
    box-shadow: var(--shadow-sm);
    min-width: 280px;
  }

  .seuils-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--border-color);
  }

  .seuils-card-title {
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .seuils-card-title strong {
    color: var(--text-main);
    font-weight: 800;
  }

  .seuils-info-btn {
    background: transparent;
    border: none;
    padding: 0;
    color: var(--text-muted);
    font-size: 0.8rem;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    transition: color 0.15s ease;
  }

  .seuils-info-btn:hover,
  .seuils-info-btn.active {
    color: var(--color-accent, #38bdf8);
  }

  .seuils-bars-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .seuil-bar-row {
    display: flex;
    flex-direction: column;
    gap: 4px;
    background: transparent;
    border: none;
    padding: 2px 4px;
    border-radius: 8px;
    cursor: pointer;
    text-align: left;
    transition: background 0.15s ease;
  }

  .seuil-bar-row:hover {
    background: rgba(148, 163, 184, 0.08);
  }

  .seuil-bar-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  .seuil-bar-name {
    font-size: 0.74rem;
    font-weight: 800;
    color: var(--text-main);
    white-space: nowrap;
  }

  .seuil-bar-ratio {
    font-size: 0.7rem;
    font-weight: 700;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .seuil-bar-track {
    width: 100%;
    height: 6px;
    border-radius: 999px;
    background: rgba(148, 163, 184, 0.22);
    overflow: hidden;
  }

  .seuil-bar-fill {
    height: 100%;
    border-radius: 999px;
    transition: width 0.45s ease, background-color 0.3s ease;
  }

  .seuil-bar-sub {
    font-size: 0.68rem;
    line-height: 1.25;
  }

  .seuil-bar-sub strong {
    color: var(--text-main);
    font-weight: 700;
  }

  .seuils-popover {
    position: absolute;
    top: calc(100% + 10px);
    right: 0;
    width: 310px;
    max-width: calc(100vw - 40px);
    background: var(--bg-card);
    border: 1.5px solid var(--border-color);
    border-radius: 12px;
    padding: 12px 14px;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.25);
    z-index: 40;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .seuils-popover-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.78rem;
    font-weight: 800;
    color: var(--text-main);
    padding-bottom: 6px;
    border-bottom: 1px solid var(--border-color);
  }

  .seuils-popover-close {
    background: transparent;
    border: none;
    color: var(--text-muted);
    cursor: pointer;
    padding: 2px 4px;
    font-size: 0.82rem;
  }

  .seuils-popover-close:hover {
    color: var(--text-main);
  }

  .seuils-popover-item {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .seuils-popover-label {
    font-size: 0.76rem;
    font-weight: 800;
  }

  .seuils-popover-item p {
    margin: 0;
    font-size: 0.75rem;
    line-height: 1.4;
    color: var(--text-muted);
  }

  .seuils-popover-item strong {
    color: var(--text-main);
  }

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

  .seuils-arcs-box {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    width: 100%;
    padding: 16px 20px 14px 20px;
    border-radius: 18px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
    box-sizing: border-box;
  }

  .seuil-arc-item {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .seuil-arc-help {
    position: absolute;
    top: -2px;
    right: -2px;
    width: 24px;
    height: 24px;
    min-width: 24px;
    font-size: 0.66rem;
  }

  .seuil-arc-svg-wrap {
    position: relative;
    width: 132px;
    height: 76px;
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }

  .seuil-arc-svg {
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .seuil-arc-center {
    position: absolute;
    bottom: 2px;
    left: 0;
    right: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1.15;
    pointer-events: none;
  }

  .seuil-arc-val {
    font-size: 0.94rem;
    font-weight: 700;
  }

  .seuil-arc-cap {
    font-size: 0.66rem;
    font-weight: 600;
    color: var(--text-muted);
  }

  .seuil-arc-label {
    font-size: 0.74rem;
    color: var(--text-secondary);
    text-align: center;
    line-height: 1.25;
  }

  .seuil-arc-label strong {
    color: var(--text-main);
    font-weight: 700;
  }

  .seuil-mini-help {
    appearance: none;
    -webkit-appearance: none;
    padding: 0;
    width: 28px;
    height: 28px;
    min-width: 28px;
    border-radius: 50%;
    border: none;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    color: var(--color-accent);
    font-size: 0.72rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: transform 0.14s ease, box-shadow 0.16s ease, color 0.14s ease;
  }

  .seuil-mini-help:hover {
    box-shadow: var(--neu-raised);
    transform: translateY(-1px);
  }

  .seuil-mini-help:active {
    box-shadow: var(--neu-inset);
    transform: scale(0.95);
  }

  @media (max-width: 640px) {
    .seuils-arcs-box {
      grid-template-columns: 1fr;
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

  .seuils-widget-wrap {
    position: relative;
    flex: 1 1 340px;
    min-width: 0;
  }

  .tito-mini-tasks-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 12px;
    border-radius: 999px;
    border: none;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    font-size: 0.76rem;
    font-weight: 700;
    cursor: pointer;
    transition: transform 0.14s ease, box-shadow 0.16s ease;
  }

  .tito-mini-tasks-pill.has-pending {
    color: var(--color-warning);
  }

  .tito-mini-tasks-pill.all-good {
    color: var(--color-success);
  }

  .tito-mini-tasks-pill:hover {
    box-shadow: var(--neu-raised);
    transform: translateY(-1px);
  }

  .tito-mini-tasks-pill:active {
    box-shadow: var(--neu-inset);
    transform: scale(0.97);
  }

  .tito-tasks-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: currentColor;
  }

  .tito-hero-formula {
    display: flex;
    align-items: center;
    justify-content: center;
    margin-top: 12px;
    padding: 18px 26px;
    border-radius: 18px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
  }

  .tito-formula-chain {
    width: 100%;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    font-size: 0.92rem;
    font-weight: 600;
  }

  .tito-formula-step {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
  }

  .tito-formula-val {
    padding: 4px 2px;
    line-height: 1.2;
  }

  .tito-formula-chain small {
    font-family: var(--font-body);
    font-size: 0.68rem;
    font-weight: 600;
    color: var(--text-muted);
    display: block;
    margin: 3px 0 0 0;
    text-align: center;
  }

  .tito-formula-op {
    color: var(--text-light);
    font-weight: 700;
    font-size: 1rem;
    padding-bottom: 5px;
    line-height: 1.2;
  }

  .tito-formula-pill {
    padding: 4px 12px;
    border-radius: 999px;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    color: var(--color-accent);
    line-height: 1.2;
  }

  .tito-formula-pill.net {
    color: var(--color-success);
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
    border-radius: 16px;
    background: var(--bg-card);
    box-shadow: var(--neu-inset);
    padding: 4px 6px;
  }

  .tito-tx-table {
    width: 100%;
    border-collapse: collapse;
    border: none;
  }

  .tito-tx-table thead th {
    padding: 9px 12px;
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--text-muted);
    text-align: left;
    border: none;
    border-bottom: 1px solid var(--border-color);
  }

  .tito-tx-table tbody tr {
    transition: background-color 0.14s ease;
  }

  .tito-tx-table tbody tr:hover {
    background: rgba(99, 102, 241, 0.04);
  }

  .tito-tx-table tbody td {
    padding: 9px 12px;
    border: none;
    border-bottom: 1px solid var(--border-color);
    vertical-align: middle;
  }

  .tito-tx-table tbody tr:last-child td {
    border-bottom: none;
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
</style>

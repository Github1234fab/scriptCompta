<script>
  import { transactions, planComptable, activeEntityId, entities, activeView, showToast, formatDateFr, initialBankBalance, updateInitialBankBalance, openHelpGuide } from '../lib/store.js';
  import PageHeader from './PageHeader.svelte';
  import KpiCard from './KpiCard.svelte';
  import VuMeterConsole from './VuMeterConsole.svelte';
  import TitoMood from './TitoMood.svelte';

  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0] || { name: 'Ma Structure', model: 'tpe' });
  let accountingModel = $derived(activeEntity?.model || 'tpe');

  let activeTx = $derived($transactions.filter((/** @type {any} */ tx) => !tx.entityId || tx.entityId === $activeEntityId));

  let totalBanque = $derived($initialBankBalance + activeTx.reduce((sum, tx) => {
    if (tx.compteAttribué !== '699' && tx.statut === 'attribue' && tx.compteAttribué !== '530') {
      return sum + (tx.credit - tx.debit);
    }
    return sum;
  }, 0));

  let recettes = $derived(activeTx.reduce((sum, tx) => {
    if (tx.compteAttribué !== '699' && tx.statut === 'attribue') {
      const cpt = $planComptable.find((/** @type {any} */ p) => p.compte === tx.compteAttribué);
      if (cpt && cpt.type === 'Produit') return sum + tx.credit;
    }
    return sum;
  }, 0));

  let depenses = $derived(activeTx.reduce((sum, tx) => {
    if (tx.compteAttribué !== '699' && tx.statut === 'attribue') {
      const cpt = $planComptable.find((/** @type {any} */ p) => p.compte === tx.compteAttribué);
      if (cpt && cpt.type === 'Charge') return sum + tx.debit;
    }
    return sum;
  }, 0));

  let resultatNetEstime = $derived(recettes - depenses);

  // Cadran TVA (Collectée vs Déductible)
  let tvaCollectee = $derived(recettes * 0.20);
  let tvaDeductible = $derived(depenses * 0.20);
  let tvaNetteEstimee = $derived(Math.max(0, tvaCollectee - tvaDeductible));
  let vraiDisponible = $derived(totalBanque - tvaNetteEstimee);

  // Justificatifs & Pièces manquantes
  let debitsTotaux = $derived(activeTx.filter((/** @type {any} */ t) => t.debit > 0 && t.statut === 'attribue'));
  let piecesManquantesCount = $derived(debitsTotaux.filter((/** @type {any} */ t) => !t.factureUrl).length);
  let scoreJustificatifs = $derived(
    debitsTotaux.length > 0 ? Math.round(((debitsTotaux.length - piecesManquantesCount) / debitsTotaux.length) * 100) : 100
  );
  let maxFlux = $derived(Math.max(recettes, depenses, 1));
  let recettesVuPct = $derived(recettes > 0 ? Math.max(8, Math.round((recettes / maxFlux) * 100)) : 0);
  let depensesVuPct = $derived(depenses > 0 ? Math.max(8, Math.round((depenses / maxFlux) * 100)) : 0);

  let dashboardTitle = $derived((() => {
    if (accountingModel === 'bnc') return 'Profession Libérale (BNC)';
    if (accountingModel === 'sci') return 'SCI Familiale';
    if (accountingModel === 'copro') return 'Copropriété';
    return 'Société & TPE';
  })());

  let dashboardSubtitle = $derived((() => {
    if (accountingModel === 'bnc') return 'Suivi des honoraires, frais professionnels déductibles et liasse 2035.';
    if (accountingModel === 'sci') return 'Suivi des loyers encaissés, charges d’immeuble et déclaration 2072.';
    return 'Trésorerie réelle, provision TVA et suivi comptable.';
  })());

  let buttonLabel = $derived((() => {
    return 'Consulter mes Obligations';
  })());

  let buttonIcon = $derived((() => {
    return 'fa-scale-balanced';
  })());

  let recentTransactionsTitle = $derived((() => {
    if (accountingModel === 'bnc') return 'Flux bancaires récents du cabinet';
    if (accountingModel === 'sci') return 'Flux bancaires récents de la SCI';
    return 'Flux bancaires récents de la société';
  })());

  let pendingTxCount = $derived(activeTx.filter(
    t => t.compteAttribué === '699' || t.statut === 'non_attribue' || t.statut === 'suggere' || t.statut === 'a_attribuer'
  ).length);

  let totalTasksCount = $derived(pendingTxCount);
  let scoreSerenite = $derived(
    activeTx.length > 0 ? Math.round(((activeTx.length - pendingTxCount) / activeTx.length) * 100) : 100
  );

  let structureSectionTitle = $derived((() => {
    if (accountingModel === 'bnc') return 'Votre cabinet';
    if (accountingModel === 'sci') return 'Votre SCI';
    if (accountingModel === 'copro') return 'Votre copropriété';
    return 'Votre entreprise';
  })());

  let sortedActiveTx = $derived(
    activeTx.slice().sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  );

  let showAllTransactions = $state(false);
  let txSearch = $state('');
  let currentPage = $state(1);
  const itemsPerPage = 50;

  let filteredTx = $derived(
    (() => {
      if (!txSearch.trim()) return sortedActiveTx;
      const q = txSearch.toLowerCase().trim();
      const qClean = q.replace(/€|\s/g, '').replace(',', '.');
      const qNum = parseFloat(qClean);
      const isNumericQuery = !isNaN(qNum) && qClean !== '' && !isNaN(Number(qClean));

      const matched = sortedActiveTx.filter(t => {
        // 1. Libellé, compte, nature
        const lib = (t.libelle || '').toLowerCase();
        const nom = (t.compteNom || '').toLowerCase();
        const compte = String(t.compteAttribué || '');

        const textMatch = lib.includes(q) || nom.includes(q) || compte.includes(q);

        // 2. Montants
        const debit = Number(t.debit) || 0;
        const credit = Number(t.credit) || 0;
        const net = credit > 0 ? credit : -debit;
        const abs = Math.abs(net);

        const absFixed = abs.toFixed(2);
        const absComma = absFixed.replace('.', ',');
        const absInt = String(Math.floor(abs));
        const netFixed = net.toFixed(2);
        const netComma = netFixed.replace('.', ',');
        const netInt = String(Math.floor(net));
        const currencyFr = net.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }).toLowerCase();

        const amountMatch =
          absFixed.includes(q) ||
          absComma.includes(q) ||
          absInt.includes(q) ||
          netFixed.includes(q) ||
          netComma.includes(q) ||
          netInt.includes(q) ||
          currencyFr.includes(q) ||
          (isNumericQuery && (Math.abs(abs - Math.abs(qNum)) < 0.001 || Math.abs(net - qNum) < 0.001));

        return textMatch || amountMatch;
      });

      // Si recherche numérique (ex: "150"), prioriser les montants exacts en tête de liste
      if (isNumericQuery) {
        return matched.slice().sort((a, b) => {
          const aNet = (Number(a.credit) || 0) > 0 ? Number(a.credit) : -Number(a.debit);
          const bNet = (Number(b.credit) || 0) > 0 ? Number(b.credit) : -Number(b.debit);
          const aAbs = Math.abs(aNet);
          const bAbs = Math.abs(bNet);

          const aExact = Math.abs(aAbs - Math.abs(qNum)) < 0.001 || Math.abs(aNet - qNum) < 0.001;
          const bExact = Math.abs(bAbs - Math.abs(qNum)) < 0.001 || Math.abs(bNet - qNum) < 0.001;

          if (aExact && !bExact) return -1;
          if (!aExact && bExact) return 1;
          return new Date(b.date).getTime() - new Date(a.date).getTime();
        });
      }

      return matched;
    })()
  );

  // Helper pour raccourcir les libellés de badges sur mobile avec le numéro de compte en premier
  function formatMobileAccountBadge(compte, defaultNom = '') {
    if (!compte || String(compte) === '699') return defaultNom || 'Non attribué';
    const cpt = String(compte).trim();

    const SHORT_LABELS = {
      '706': 'Prestations',
      '707': 'Ventes',
      '708': 'Produits annexes',
      '606': 'Fournitures',
      '6061': 'Électricité & Eau',
      '6063': 'Petit matériel',
      '6064': 'Fournitures bureau',
      '613': 'Locations',
      '615': 'Entretien',
      '616': 'Assurances',
      '622': 'Honoraires',
      '623': 'Publicité & Com',
      '625': 'Déplacements',
      '626': 'Télécom & Poste',
      '627': 'Frais bancaires',
      '641': 'Rémunérations',
      '645': 'Cotisations soc.',
      '651': 'Logiciels & SaaS',
      '512': 'Banque'
    };

    if (SHORT_LABELS[cpt]) return `${cpt} · ${SHORT_LABELS[cpt]}`;
    const nom = defaultNom ? defaultNom.slice(0, 14) : cpt;
    return `${cpt} · ${nom}`;
  }

  // Helper pour nettoyer les libellés bancaires bruts façon app fintech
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
        if (/^(?:vir|prlv|virement|prelevement|loyer|fact|ref|paiement|cb|sepa|achat)\b/i.test(p1) || p0.length >= 3) {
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
    s = s.replace(/\s+(REF|ID|EMETTEUR|MANDAT|ICS)\s*[:=]\s*[A-Z0-9]+/i, '');
    s = s.replace(/\s+\d{2}\/\d{2}(\/\d{2,4})?$/i, '');
    s = s.replace(/^[-–—\s]+|[-–—\s]+$/g, '').trim();

    return s || raw;
  }

  let totalPages = $derived(Math.max(1, Math.ceil(filteredTx.length / itemsPerPage)));

  let displayedTx = $derived(
    showAllTransactions
      ? filteredTx.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
      : sortedActiveTx.slice(0, 8)
  );

  let showInitialBalanceModal = $state(false);
  let tempInitialBalance = $state('');

  function openInitialBalanceModal() {
    tempInitialBalance = $initialBankBalance ? String($initialBankBalance) : '';
    showInitialBalanceModal = true;
  }

  function saveInitialBalance() {
    const val = parseFloat(tempInitialBalance.replace(/\s/g, '').replace(',', '.')) || 0;
    updateInitialBankBalance(val);
    showInitialBalanceModal = false;
    showToast(`Solde initial de trésorerie défini à ${val.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}`);
  }

  function toggleShowAll() {
    showAllTransactions = !showAllTransactions;
    currentPage = 1;
    txSearch = '';
  }
</script>

<div style="padding: 24px; display: flex; flex-direction: column; gap: 22px;">
  <!-- BLOC UNIFIÉ TITO : EN-TÊTE + TÂCHES COMPACT + 2 JAUGES ARRONDIES + FRISE SMILEYS -->
  <div class="tito-hero-unified">
    <div class="tito-hero-top">
      <div class="tito-hero-left">
        <h1 style="margin: 0; font-family: var(--font-title); font-size: 1.55rem; font-weight: 800; color: var(--text-main); letter-spacing: -0.02em;">
          {activeEntity.name}
        </h1>
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 8px;">
          <span style="font-size: 0.74rem; font-weight: 700; color: var(--color-accent); background: rgba(99, 102, 241, 0.12); padding: 4px 10px; border-radius: 999px;">
            {dashboardTitle}
          </span>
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
      </div>

      <!-- DROITE : 2 JAUGES ARRONDIES -->
      <div class="seuils-widget-wrap">
        <div class="seuils-arcs-box">
          <!-- Jauge 1 : Opérations attribuées -->
          <div class="seuil-arc-item">
            <button
              type="button"
              class="seuil-mini-help seuil-arc-help"
              onclick={() => openHelpGuide('accueil')}
              title="Aide sur l'avancement comptable"
              aria-label="Aide sur l'avancement comptable"
            >
              <i class="fa-solid fa-question"></i>
            </button>
            <div class="seuil-arc-svg-wrap">
              <svg viewBox="0 0 130 74" class="seuil-arc-svg" aria-hidden="true">
                <path d="M 15 62 A 50 50 0 0 1 115 62" fill="none" stroke="var(--neu-well)" stroke-width="11" stroke-linecap="round" />
                <path
                  d="M 15 62 A 50 50 0 0 1 115 62"
                  fill="none"
                  stroke={scoreSerenite === 100 ? '#10b981' : '#3b82f6'}
                  stroke-width="11"
                  stroke-linecap="round"
                  stroke-dasharray="157.08"
                  stroke-dashoffset={157.08 * (1 - Math.min(100, Math.max(scoreSerenite > 0 ? 5 : 0, scoreSerenite)) / 100)}
                  style="transition: stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1);"
                />
              </svg>
              <div class="seuil-arc-center">
                <span class="seuil-arc-val tito-num" style="color: {scoreSerenite === 100 ? '#10b981' : '#3b82f6'};">{scoreSerenite}%</span>
                <span class="seuil-arc-cap tito-num">{activeTx.length - pendingTxCount} / {activeTx.length}</span>
              </div>
            </div>
            <div class="seuil-arc-label">opérations <strong>classées</strong></div>
          </div>

          <!-- Jauge 2 : Dépenses justifiées -->
          <div class="seuil-arc-item">
            <button
              type="button"
              class="seuil-mini-help seuil-arc-help"
              onclick={() => activeView.set('books')}
              title="Gérer les justificatifs"
              aria-label="Gérer les justificatifs"
            >
              <i class="fa-solid fa-question"></i>
            </button>
            <div class="seuil-arc-svg-wrap">
              <svg viewBox="0 0 130 74" class="seuil-arc-svg" aria-hidden="true">
                <path d="M 15 62 A 50 50 0 0 1 115 62" fill="none" stroke="var(--neu-well)" stroke-width="11" stroke-linecap="round" />
                <path
                  d="M 15 62 A 50 50 0 0 1 115 62"
                  fill="none"
                  stroke={piecesManquantesCount === 0 ? '#10b981' : '#f59e0b'}
                  stroke-width="11"
                  stroke-linecap="round"
                  stroke-dasharray="157.08"
                  stroke-dashoffset={157.08 * (1 - Math.min(100, Math.max(scoreJustificatifs > 0 ? 5 : 0, scoreJustificatifs)) / 100)}
                  style="transition: stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1);"
                />
              </svg>
              <div class="seuil-arc-center">
                <span class="seuil-arc-val tito-num" style="color: {piecesManquantesCount === 0 ? '#10b981' : '#f59e0b'};">{scoreJustificatifs}%</span>
                <span class="seuil-arc-cap tito-num">{piecesManquantesCount > 0 ? `${piecesManquantesCount} manqu.` : 'Complet'}</span>
              </div>
            </div>
            <div class="seuil-arc-label">dépenses <strong>justifiées</strong></div>
          </div>
        </div>
      </div>
    </div>

    <!-- FRISE DE CALCUL AVEC SMILEYS TITO -->
    <div class="tito-hero-formula" aria-label="Calcul des recettes au résultat">
      <div class="tito-formula-chain tito-num">
        <div class="tito-formula-step">
          <TitoMood mood="happy" size={22} />
          <span class="tito-formula-pill" style="color: var(--color-success);">{recettes.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>Recettes</small></span>
        </div>
        <span class="tito-formula-op">−</span>
        <div class="tito-formula-step">
          <TitoMood mood="ugh" size={22} />
          <span class="tito-formula-pill" style="color: var(--color-warning);">{depenses.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>Charges</small></span>
        </div>
        <span class="tito-formula-op">=</span>
        {#if accountingModel === 'tpe'}
          <div class="tito-formula-step">
            <TitoMood mood="okay" size={22} />
            <span class="tito-formula-pill">{resultatNetEstime.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>Résultat</small></span>
          </div>
          <span class="tito-formula-op">−</span>
          <div class="tito-formula-step">
            <TitoMood mood="cry" size={22} />
            <span class="tito-formula-pill" style="color: var(--color-warning);">{tvaNetteEstimee.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>TVA</small></span>
          </div>
          <span class="tito-formula-op">=</span>
          <div class="tito-formula-step">
            <TitoMood mood={vraiDisponible >= 0 ? 'proud' : 'cry'} size={22} />
            <span class="tito-formula-pill net">{vraiDisponible.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>Disponible</small></span>
          </div>
        {:else}
          <div class="tito-formula-step">
            <TitoMood mood={resultatNetEstime >= 0 ? 'proud' : 'cry'} size={22} />
            <span class="tito-formula-pill net">{resultatNetEstime.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>{accountingModel === 'bnc' ? 'Bénéfice 2035' : accountingModel === 'sci' ? 'Revenu 2072' : 'Solde'}</small></span>
          </div>
          <span class="tito-formula-op">·</span>
          <div class="tito-formula-step">
            <TitoMood mood="okay" size={22} />
            <span class="tito-formula-pill">{totalBanque.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} <small>En banque</small></span>
          </div>
        {/if}
      </div>
    </div>
  </div>

  <!-- 1. INDICATEURS CLÉS -->
  <div>

    <!-- 1. BLOC GÉNÉRAL INDICATEURS (ENGLOBANT LE TITRE) -->
    <div class="tpe-section-box" style="background: var(--bg-container); border: 1px solid var(--border-container); border-radius: 24px; padding: 20px; box-shadow: var(--neu-raised);">
      <div class="tpe-kpi-header" style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px;">
        <h3 style="font-family: var(--font-title); font-size: 1.05rem; font-weight: 800; color: var(--text-main); margin: 0; display: flex; align-items: center; gap: 8px;">
          <i class="fa-solid fa-sliders" style="color: var(--color-accent); font-size: 0.95rem;"></i> Indicateurs
        </h3>
        <span style="font-size: 0.78rem; color: var(--text-muted); font-weight: 600;">
          Trésorerie et résultat en direct
        </span>
      </div>

      <VuMeterConsole items={[
        {
          id: 'treso',
          label: accountingModel === 'copro' ? 'Trésorerie' : 'Trésorerie',
          value: (accountingModel === 'tpe' ? vraiDisponible : totalBanque).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }),
          pct: totalBanque > 0 ? Math.min(100, Math.max(12, Math.round((totalBanque / Math.max(totalBanque, maxFlux, 100)) * 100))) : 0,
          subtext: $initialBankBalance !== 0 ? `Solde réel (dont ${$initialBankBalance.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} au départ)` : 'Solde de départ non configuré (0,00 €)',
          guideTip: "C'est votre trésorerie disponible en direct. Pensez à définir votre solde initial pour qu'elle corresponde exactement à votre banque.",
          accent: 'indigo',
          icon: 'fa-wallet',
          actionLabel: $initialBankBalance !== 0 ? 'Modifier le solde initial' : 'Définir le solde initial',
          onAction: openInitialBalanceModal,
          recentItems: sortedActiveTx.slice(0, 4).map((t) => ({
            date: formatDateFr(t.date),
            label: t.libelle || 'Opération',
            amount: t.credit > 0 ? `+${Number(t.credit).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}` : `-${Number(t.debit).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}`
          }))
        },
        {
          id: 'recettes',
          label: accountingModel === 'bnc' ? 'Honoraires' : accountingModel === 'sci' ? 'Loyers' : accountingModel === 'copro' ? 'Appels de fonds' : "Chiffre d'affaires",
          value: recettes.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }),
          pct: recettesVuPct,
          subtext: accountingModel === 'bnc' ? 'Recettes professionnelles encaissées' : accountingModel === 'sci' ? 'Total des loyers perçus' : accountingModel === 'copro' ? 'Provisions versées par les copropriétaires' : 'Recettes clients encaissées',
          guideTip: "Toutes vos entrées d'argent classées dans vos recettes.",
          accent: 'emerald',
          icon: 'fa-arrow-trend-up',
          actionLabel: 'Voir mes attributions',
          onAction: () => activeView.set('categorize')
        },
        {
          id: 'depenses',
          label: accountingModel === 'bnc' ? 'Frais pro' : accountingModel === 'sci' ? 'Charges' : accountingModel === 'copro' ? 'Dépenses' : 'Frais & Charges',
          value: depenses.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }),
          pct: depensesVuPct,
          subtext: accountingModel === 'bnc' ? "Charges déductibles de l'exercice" : accountingModel === 'sci' ? 'Entretien, assurances, syndic, taxe foncière' : accountingModel === 'copro' ? 'Entretien, énergie, assurances, travaux' : 'Achats, loyers, salaires et frais payés',
          guideTip: 'Vos charges et dépenses déductibles sur la période.',
          accent: 'coral',
          icon: 'fa-receipt',
          actionLabel: 'Attribuer des dépenses',
          onAction: () => activeView.set('categorize')
        },
        {
          id: 'resultat',
          label: accountingModel === 'bnc' ? 'Bénéfice 2035' : accountingModel === 'sci' ? 'Revenu 2072' : accountingModel === 'copro' ? 'Solde' : 'TVA à reverser',
          value: (accountingModel === 'tpe' ? tvaNetteEstimee : resultatNetEstime).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }),
          pct: accountingModel === 'tpe' ? (tvaNetteEstimee > 0 ? Math.min(100, Math.max(10, Math.round((tvaNetteEstimee / Math.max(recettes, 1)) * 100))) : 0) : (resultatNetEstime !== 0 ? Math.min(100, Math.max(10, Math.round((Math.abs(resultatNetEstime) / maxFlux) * 100))) : 0),
          subtext: accountingModel === 'tpe' ? 'TVA collectée − TVA déductible' : 'Recettes − Charges de la période',
          guideTip: accountingModel === 'tpe' ? 'Montant estimé de TVA à mettre de côté pour les impôts.' : 'Votre résultat net estimé en direct.',
          accent: accountingModel === 'tpe' ? 'amber' : (resultatNetEstime >= 0 ? 'emerald' : 'coral'),
          icon: 'fa-scale-balanced',
          actionLabel: 'Consulter mes Obligations',
          onAction: () => activeView.set('books')
        },
        {
          id: 'justificatifs',
          label: 'Justificatifs',
          value: `${scoreJustificatifs}%`,
          pct: scoreJustificatifs,
          subtext: piecesManquantesCount > 0 ? `${piecesManquantesCount} pièce${piecesManquantesCount > 1 ? 's' : ''} manquante${piecesManquantesCount > 1 ? 's' : ''}` : '100% des dépenses justifiées',
          guideTip: 'En cas de contrôle, chaque dépense doit avoir sa facture. À 100%, vous êtes totalement tranquille.',
          accent: piecesManquantesCount === 0 ? 'emerald' : 'coral',
          icon: 'fa-paperclip',
          actionLabel: 'Gérer mes justificatifs',
          onAction: () => activeView.set('books')
        },
        {
          id: 'serenite',
          label: 'Avancement',
          value: `${scoreSerenite}%`,
          pct: scoreSerenite,
          subtext: activeTx.length === 0 ? 'Importez un relevé CSV pour démarrer' : `${activeTx.length - pendingTxCount} / ${activeTx.length} opérations classées`,
          guideTip: 'Passe à 100% dès que toutes vos opérations importées sont attribuées.',
          accent: pendingTxCount === 0 ? 'emerald' : 'indigo',
          icon: 'fa-sparkles',
          actionLabel: pendingTxCount > 0 ? 'Attribuer maintenant' : 'Importer un relevé',
          onAction: () => activeView.set('categorize')
        }
      ]} />
    </div>
  </div>

  <!-- 2. DERNIÈRES ÉCRITURES BANCAIRES TRAITÉES (SOFT NEUMORPHISM) -->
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
            {txSearch.trim() ? `Recherche parmi les ${activeTx.length} écritures de la structure` : 'Historique complet des mouvements bancaires rapprochés'}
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
                      {tx.compteNom || 'Attribution assistée'} ({tx.compteAttribué})
                    </span>
                  {:else if isUnassigned}
                    <span class="tito-tx-badge pending">
                      À attribuer
                    </span>
                  {:else}
                    <span class="tito-tx-badge muted">
                      {tx.compteNom || 'Attribution assistée'} ({tx.compteAttribué})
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
              <!-- Pastille circulaire directionnelle 32x32px fintech -->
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
                <!-- Ligne 1 : Nom nettoyé + Montant -->
                <div class="mobile-tx-row-top">
                  <span class="mobile-tx-name" title={tx.libelle}>
                    {formatCleanLibelle(tx.libelle)}
                  </span>
                  <span 
                    class="mobile-tx-amount" 
                    style="color: {isCredit ? 'var(--color-success, #34d399)' : 'var(--color-danger, #f87171)'};"
                  >
                    {isCredit ? '+ ' : '- '}{Math.abs(tx.credit || -tx.debit).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}
                  </span>
                </div>

                <!-- Ligne 2 : Date + Badge de compte court (code devant) -->
                <div class="mobile-tx-row-bottom">
                  <span class="mobile-tx-date">
                    {formatDateFr(tx.date)}
                  </span>
                  <span class="mobile-tx-badge attributed">
                    {formatMobileAccountBadge(tx.compteAttribué, tx.compteNom)}
                  </span>
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    {#if showAllTransactions && totalPages > 1}
      <!-- Pagination sous le tableau -->
      <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 14px; padding-top: 10px; border-top: 1px solid #e2e8f0; flex-wrap: wrap; gap: 10px;">
        <span style="font-size: 0.82rem; color: #64748b; font-weight: 600;">
          Page {currentPage} sur {totalPages} · {filteredTx.length} opération{filteredTx.length > 1 ? 's' : ''}
        </span>
        <div style="display: flex; gap: 8px;">
          <button 
            type="button" 
            onclick={() => currentPage = Math.max(1, currentPage - 1)} 
            disabled={currentPage === 1}
            style="padding: 5px 12px; font-size: 0.8rem; font-weight: 700; border-radius: 6px; border: 1px solid #cbd5e1; background: #ffffff; color: {currentPage === 1 ? '#94a3b8' : '#0f172a'}; cursor: {currentPage === 1 ? 'not-allowed' : 'pointer'};"
          >
            Précédent
          </button>
          <button 
            type="button" 
            onclick={() => currentPage = Math.min(totalPages, currentPage + 1)} 
            disabled={currentPage === totalPages}
            style="padding: 5px 12px; font-size: 0.8rem; font-weight: 700; border-radius: 6px; border: 1px solid #cbd5e1; background: #ffffff; color: {currentPage === totalPages ? '#94a3b8' : '#0f172a'}; cursor: {currentPage === totalPages ? 'not-allowed' : 'pointer'};"
          >
            Suivant
          </button>
        </div>
      </div>
    {/if}
  </div>
</div>

{#if showInitialBalanceModal}
  <div 
    class="modal-backdrop" 
    onclick={() => showInitialBalanceModal = false} 
    role="presentation" 
    style="position: fixed; inset: 0; background: rgba(15, 23, 42, 0.65); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 100000; padding: 20px;"
  >
    <div 
      onclick={(e) => e.stopPropagation()} 
      onkeydown={(e) => { if (e.key === 'Escape') showInitialBalanceModal = false; }}
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      style="background: #ffffff; border-radius: 16px; width: 100%; max-width: 480px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25); border: 1px solid #cbd5e1; overflow: hidden; animation: popIn 0.2s ease-out;"
    >
      <div style="padding: 22px 24px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: flex-start; background: #f8fafc;">
        <div>
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
            <i class="fa-solid fa-vault" style="color: #2563eb; font-size: 1.1rem;"></i>
            <h3 style="margin: 0; font-size: 1.12rem; font-weight: 800; color: #0f172a; font-family: var(--font-title);">
              Solde initial de trésorerie
            </h3>
          </div>
          <p style="margin: 0; font-size: 0.82rem; color: #64748b; line-height: 1.4;">
            Solde en compte bancaire au 1er jour de votre exercice comptable (compte 512).
          </p>
        </div>
        <button 
          type="button" 
          onclick={() => showInitialBalanceModal = false}
          style="background: transparent; border: none; font-size: 1.1rem; color: #94a3b8; cursor: pointer; padding: 4px 8px; border-radius: 6px; line-height: 1;"
          aria-label="Fermer"
        >
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div style="padding: 24px;">
        <label for="initial-balance-input-tpe" style="display: block; font-size: 0.85rem; font-weight: 700; color: #334155; margin-bottom: 8px;">
          Montant disponible au départ de l'exercice (€)
        </label>
        <div style="position: relative; margin-bottom: 14px;">
          <input 
            id="initial-balance-input-tpe"
            type="text" 
            bind:value={tempInitialBalance}
            onkeydown={(e) => { if (e.key === 'Enter') saveInitialBalance(); }}
            placeholder="Ex : 15000 ou 40000"
            style="width: 100%; padding: 12px 42px 12px 14px; font-size: 1.05rem; font-weight: 700; border: 1.5px solid #cbd5e1; border-radius: 10px; color: #0f172a; background: #ffffff; box-sizing: border-box;"
          />
          <span style="position: absolute; right: 14px; top: 50%; transform: translateY(-50%); font-weight: 800; color: #64748b; font-size: 1.05rem;">
            €
          </span>
        </div>

        <div style="background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 10px; padding: 12px 14px; font-size: 0.82rem; color: #0369a1; line-height: 1.45;">
          <div style="font-weight: 700; margin-bottom: 3px; display: flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-circle-info"></i> Information comptable universelle
          </div>
          Les fichiers de relevés bancaires importés n'enregistrent que les mouvements de la période. Renseigner votre solde d'ouverture permet d'obtenir une trésorerie en direct 100% fidèle à votre compte bancaire.
        </div>
      </div>

      <div style="padding: 16px 24px; background: #f8fafc; border-top: 1px solid #e2e8f0; display: flex; justify-content: flex-end; gap: 10px;">
        <button 
          type="button" 
          onclick={() => showInitialBalanceModal = false}
          style="padding: 9px 16px; border-radius: 8px; border: 1px solid #cbd5e1; background: #ffffff; color: #475569; font-size: 0.85rem; font-weight: 700; cursor: pointer;"
        >
          Annuler
        </button>
        <button 
          type="button" 
          onclick={saveInitialBalance}
          style="padding: 9px 18px; border-radius: 8px; border: none; background: #2563eb; color: #ffffff; font-size: 0.85rem; font-weight: 700; cursor: pointer; box-shadow: 0 2px 4px rgba(37,99,235,0.25);"
        >
          Enregistrer le solde
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .desktop-tx-table {
    display: block;
  }

  .mobile-tx-cards {
    display: none;
  }

  @media (max-width: 768px) {
    .tpe-kpi-header {
      display: none !important;
    }

    .tpe-section-box {
      background: transparent !important;
      border: none !important;
      padding: 0 !important;
      box-shadow: none !important;
      margin-bottom: 20px !important;
    }

    /* Bascule Tableau -> Liste Fintech unifiée sur mobile */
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

  /* BLOC HERO UNIFIÉ TITO + JAUGES ARRONDIES + TABLEAU SOFT NEUMORPHISM */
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

  .seuil-mini-help {
    appearance: none;
    -webkit-appearance: none;
    padding: 0;
    width: 24px;
    height: 24px;
    min-width: 24px;
    border-radius: 50%;
    border: none;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    color: var(--color-accent);
    font-size: 0.66rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: transform 0.14s ease, box-shadow 0.16s ease;
  }

  .seuil-arc-help {
    position: absolute;
    top: -2px;
    right: -2px;
  }

  .seuil-mini-help:hover {
    box-shadow: var(--neu-raised);
    transform: translateY(-1px);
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
    .seuils-arcs-box {
      grid-template-columns: 1fr;
    }
  }
</style>


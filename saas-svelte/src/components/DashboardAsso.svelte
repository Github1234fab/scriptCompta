<script>
  import { transactions, members, donors, planComptable, activeEntityId, entities, activeView, showToast, formatDateFr, initialBankBalance, updateInitialBankBalance, openHelpGuide } from '../lib/store.js';
  import { Categorizer } from '../lib/categorizer.js';
  import PageHeader from './PageHeader.svelte';
  import KpiCard from './KpiCard.svelte';
  import VuMeterConsole from './VuMeterConsole.svelte';
  import TitoMood from './TitoMood.svelte';
  import HealthStrip from './HealthStrip.svelte';
  import InfoTip from './InfoTip.svelte';

  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0] || { name: 'Mon Association', model: 'asso' });

  let activeTx = $derived($transactions.filter((/** @type {any} */ tx) => !tx.entityId || tx.entityId === $activeEntityId));

  let totalBanque = $derived($initialBankBalance + activeTx.reduce((sum, tx) => {
    if (tx.compteAttribué !== '699' && tx.statut === 'attribue' && tx.compteAttribué !== '530') {
      return sum + (tx.credit - tx.debit);
    }
    return sum;
  }, 0));

  let cotisationsEncaissées = $derived(activeTx.reduce((sum, tx) => {
    const isCotisOuCours = tx.compteAttribué === '756' || tx.compteAttribué === '706' || (tx.compteAttribué && tx.compteAttribué.startsWith('706'));
    if (isCotisOuCours && tx.statut === 'attribue') {
      return sum + tx.credit;
    }
    return sum;
  }, 0));

  let totalRecettes = $derived(activeTx.reduce((sum, tx) => {
    if (tx.compteAttribué !== '699' && tx.statut === 'attribue') {
      const cpt = $planComptable.find((/** @type {any} */ p) => p.compte === tx.compteAttribué);
      const isProduit = (cpt && cpt.type === 'Produit') || (tx.compteAttribué && tx.compteAttribué.startsWith('7'));
      if (isProduit) return sum + ((tx.credit || 0) - (tx.debit || 0));
    }
    return sum;
  }, 0));

  let totalCharges = $derived(activeTx.reduce((sum, tx) => {
    if (tx.compteAttribué !== '699' && tx.statut === 'attribue') {
      const cpt = $planComptable.find((/** @type {any} */ p) => p.compte === tx.compteAttribué);
      const isCharge = (cpt && cpt.type === 'Charge') || (tx.compteAttribué && tx.compteAttribué.startsWith('6'));
      if (isCharge) return sum + ((tx.debit || 0) - (tx.credit || 0));
    }
    return sum;
  }, 0));

  let resultatNet = $derived(totalRecettes - totalCharges);

  let donsEncaissés = $derived(activeTx.reduce((sum, tx) => {
    const isDon = tx.compteAttribué === '754' || (tx.compteAttribué && tx.compteAttribué.startsWith('754'));
    if (isDon && tx.statut === 'attribue') {
      return sum + tx.credit;
    }
    return sum;
  }, 0));

  let resteAEncaisser = $derived($members.reduce((sum, m) => {
    const reste = m.forfait - m.dejaPaye;
    return sum + (reste > 0 ? reste : 0);
  }, 0));

  let retardsCount = $derived($members.filter(m => (m.forfait - m.dejaPaye) > 0).length);

  let pendingTxCount = $derived(activeTx.filter(
    t => t.compteAttribué === '699' || t.statut === 'non_attribue' || t.statut === 'suggere' || t.statut === 'a_attribuer'
  ).length);

  let totalTasksCount = $derived(pendingTxCount + (retardsCount > 0 ? 1 : 0));

  let scoreAttribution = $derived(
    activeTx.length > 0 ? Math.round(((activeTx.length - pendingTxCount) / activeTx.length) * 100) : 100
  );
  let totalCotisAttendu = $derived(cotisationsEncaissées + resteAEncaisser);
  let tauxRecouvrement = $derived(
    totalCotisAttendu > 0 ? Math.round((cotisationsEncaissées / totalCotisAttendu) * 100) : 100
  );

  // Dictionnaire de préservation et correction des sigles, abréviations et particules bancaires
  /** @type {Record<string, string>} */
  const ACRONYMS_AND_WORDS = {
    'sepa': 'SEPA',
    'cb': 'CB',
    'sncf': 'SNCF',
    'edf': 'EDF',
    'gdf': 'GDF',
    'urssaf': 'URSSAF',
    'dgfip': 'DGFiP',
    'cpam': 'CPAM',
    'rib': 'RIB',
    'iban': 'IBAN',
    'bic': 'BIC',
    'sarl': 'SARL',
    'sas': 'SAS',
    'sci': 'SCI',
    'eurl': 'EURL',
    'sa': 'SA',
    'fr': 'FR',
    'plvt': 'Prélèvement',
    'prlvt': 'Prélèvement',
    'magnetiq': 'magnétique',
    'inst': 'instantané',
    'cotis': 'Cotisation',
    'adh': 'Adhésion',
    'm': 'M.',
    'mme': 'Mme',
    'mlle': 'Mlle',
    'mr': 'M.'
  };

  // Helper pour uniformiser l'espacement et la typographie des montants
  /** @param {any} val */
  function formatCurrency(val, withSign = false) {
    const num = Number(val) || 0;
    const parts = Math.abs(num).toFixed(2).split('.');
    const intPartWithSpaces = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
    const formatted = `${intPartWithSpaces},${parts[1]}`;
    if (withSign) {
      const sign = num > 0 ? '+ ' : num < 0 ? '- ' : '';
      return `${sign}${formatted}\u00A0€`;
    }
    const sign = num < 0 ? '- ' : '';
    return `${sign}${formatted}\u00A0€`;
  }

  // Helper pour raccourcir les libellés de badges sur mobile avec le numéro de compte en premier
  /** @param {string|number|null|undefined} [compte] */
  function formatMobileAccountBadge(compte) {
    if (!compte || String(compte) === '699') return 'Non attribué';
    const cpt = String(compte).trim();

    /** @type {Record<string, string>} */
    const SHORT_LABELS = {
      '756': 'Cotisations',
      '706': 'Cours & Ateliers',
      '754': 'Dons',
      '707': 'Ventes',
      '708': 'Prestations',
      '740': 'Subventions',
      '606': 'Fournitures',
      '6061': 'Électricité & Eau',
      '6063': 'Petit matériel',
      '6064': 'Fournitures bureau',
      '6068': 'Fournitures diverses',
      '613': 'Locations',
      '615': 'Entretien',
      '616': 'Assurances',
      '618': 'Documentation',
      '622': 'Honoraires',
      '623': 'Publicité & Com',
      '625': 'Déplacements',
      '6251': 'Voyages & Dépl.',
      '6256': 'Repas & Missions',
      '6257': 'Réceptions',
      '626': 'Télécom & Poste',
      '627': 'Frais bancaires',
      '628': 'Divers',
      '641': 'Salaires',
      '645': 'Cotisations soc.',
      '6453': 'Mutuelle',
      '651': 'Logiciels & SaaS',
      '658': 'Charges diverses',
      '681': 'Amortissements',
      '487': 'Reports',
      '512': 'Banque',
      '530': 'Espèces'
    };

    if (SHORT_LABELS[cpt]) {
      return `${cpt} · ${SHORT_LABELS[cpt]}`;
    }

    for (const prefix of ['6453', '625', '606', '756', '706', '754', '627', '651']) {
      if (cpt.startsWith(prefix) && SHORT_LABELS[prefix]) {
        return `${cpt} · ${SHORT_LABELS[prefix]}`;
      }
    }

    const full = Categorizer.obtenirLibelleCompte(cpt) || '';
    const shortText = full.length > 15 ? full.slice(0, 14).trim() + '…' : full;
    return shortText ? `${cpt} · ${shortText}` : cpt;
  }

  // Helper pour nettoyer les libellés bancaires bruts (SEPA, CB, virements) façon app fintech
  /** @param {any} raw */
  function formatCleanLibelle(raw) {
    if (!raw) return 'Opération bancaire';
    let s = String(raw).trim();

    // 1. Découpage pipe si présent
    if (s.includes('|')) {
      const parts = s.split('|').map(p => p.trim()).filter(Boolean);
      s = parts[0] || s;
    }

    // 2. Détection ciblée des marchands ou types d'opérations usuels
    const upper = s.toUpperCase();
    if (upper.includes('AMZN') || upper.includes('AMAZON')) {
      return 'Amazon';
    }
    if (upper.includes('LEROY MERLIN')) {
      const matchLM = s.match(/leroy\s+merlin(?:\s+([a-zA-ZÀ-ÿ-]+))?/i);
      if (matchLM && matchLM[1] && !/^(cb|du|fr|paiement|vourles)/i.test(matchLM[1])) {
        return `Leroy Merlin ${matchLM[1].charAt(0).toUpperCase() + matchLM[1].slice(1).toLowerCase()}`;
      }
      if (/vourles/i.test(s)) return 'Leroy Merlin Vourles';
      return 'Leroy Merlin';
    }
    if (/frais\s+(?:de\s+)?pr[eé]l[eè]vement/i.test(s)) {
      return 'Frais prélèvement SEPA';
    }
    if (/frais\s+tenue\s+de\s+compte/i.test(s)) {
      return 'Frais tenue de compte';
    }
    if (/frais\s+bancaire/i.test(s)) {
      return 'Frais bancaires';
    }
    if (/cotisation\s+(?:carte|bancaire)/i.test(s)) {
      return 'Cotisation bancaire';
    }

    // 3. Supprimer préfixes bancaires courants
    s = s.replace(/^(?:PRLV\s+SEPA|PRLV|PRELEVEMENT\s+SEPA|PRELEVEMENT\s+SDD|PRELEVEMENT|VIR\s+INST|VIR\s+SEPA|VIREMENT\s+SEPA|VIREMENT\s+INST|VIREMENT|PAIEMENT\s+PAR\s+CARTE\s+DU|PAIEMENT\s+PAR\s+CARTE|PAIEMENT\s+CB\s+DU|PAIEMENT\s+CB|ACHAT\s+CB|CB\s+DU|CB|CHEQUE\s+N°|CHEQUE)\s*[:-]?\s*/i, '');

    // 4. Supprimer les préfixes de civilité complexes (ex: M OU MME, M/MME, M ET MME, MLLE, MME, M., MR)
    s = s.replace(/^(?:M(?:R|\.)?\s*(?:OU|ET|\/)\s*MME\.?|MME\.?|MLLE\.?|MR?\.?)\s+/i, '');

    // 5. Règle clé des tirets : isoler l'entité propre (ex: Rose Trujillo - Virement... -> Rose Trujillo)
    if (/[-–—]/.test(s)) {
      const parts = s.split(/\s*[-–—]\s*/);
      if (parts.length >= 2) {
        const p0 = parts[0].trim();
        const p1 = parts[1].trim();
        // Si p1 est une méthode ou détail (Virement..., Prélèvement..., Vir..., etc.)
        if (/^(?:vir|prlv|virement|prelevement|cotis|adh|loyer|fact|ref|paiement|cb|sepa|achat|don)\b/i.test(p1) || p0.length >= 3) {
          s = p0;
        } else if (/^(?:vir|prlv|virement|prelevement)\b/i.test(p0) && p1.length >= 3) {
          s = p1;
        }
      }
    }

    // 6. Supprimer les chaînes techniques SEPA et résidus bancaires
    s = s.replace(/\s+(?:BILU|MKTP|PAYMENTS|EU|FR)\b.*$/i, '');
    s = s.replace(/\s+(?:VIR|VIREM|VIREMENT|PRLV|PRELEVEMENT)\b.*$/i, '');
    s = s.replace(/[-/]\s*\d{6,}[A-Z0-9_-]*/i, '');
    s = s.replace(/\s+\d+\s+EURO\s+[\d,.]+/i, '');
    s = s.replace(/\s+(TAUX|DEVISE|CHANGE).*$/i, '');
    s = s.replace(/\s+(REF|ID|EMETTEUR|MANDAT|ICS)\s*[:=]\s*[A-Z0-9]+/i, '');
    s = s.replace(/\s+\d{2}\/\d{2}(\/\d{2,4})?$/i, '');

    // Nettoyer les tirets et espaces orphelins
    s = s.replace(/^[-–—\s]+|[-–—\s]+$/g, '').trim();

    if (!s) return raw;

    // 7. Découpage en mots avec traitement Title Case et mapping d'exceptions
    const words = s.split(/\s+/);
    const cleanedWords = words.map((w, idx) => {
      const bare = w.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (ACRONYMS_AND_WORDS[bare]) {
        return ACRONYMS_AND_WORDS[bare];
      }
      if (idx > 0 && ['de', 'du', 'des', 'le', 'la', 'les', 'et', 'en', 'au', 'aux', 'pour', 'sur', 'par', 'ou'].includes(bare)) {
        return bare;
      }
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    });

    return cleanedWords.join(' ');
  }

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
        const cat = t.compteAttribué ? Categorizer.obtenirLibelleCompte(t.compteAttribué).toLowerCase() : '';
        const compte = String(t.compteAttribué || '');
        const nom = (t.compteNom || '').toLowerCase();
        const clean = formatCleanLibelle(t.libelle).toLowerCase();

        const textMatch = lib.includes(q) || cat.includes(q) || compte.includes(q) || nom.includes(q) || clean.includes(q);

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
    showToast(`Solde initial de trésorerie défini à ${formatCurrency(val)}`);
  }

  function toggleShowAll() {
    showAllTransactions = !showAllTransactions;
    currentPage = 1;
    txSearch = '';
  }
</script>

<div class="dashboard-asso-page">
  <!-- BLOC UNIFIÉ TITO : EN-TÊTE + TÂCHES COMPACT + 2 JAUGES ARRONDIES + FRISE SMILEYS -->
  <div class="tito-hero-unified">
    <div class="tito-hero-top">
      <div class="tito-hero-left">
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
          <h1 style="margin: 0; font-family: var(--font-title); font-size: 1.55rem; font-weight: 800; color: var(--text-main); letter-spacing: -0.02em;">
            {activeEntity.name}
          </h1>
          <span style="font-size: 0.74rem; font-weight: 700; color: var(--color-accent); background: rgba(99, 102, 241, 0.12); padding: 4px 10px; border-radius: 999px;">
            Association Loi 1901
          </span>
          {#if retardsCount > 0}
            <button
              type="button"
              class="tito-mini-tasks-pill has-pending"
              onclick={() => activeView.set('activity')}
              title="Voir les adhésions en attente de règlement"
            >
              <span class="tito-tasks-dot"></span>
              <span class="tito-num" style="font-weight: 700;">{retardsCount}</span>
              <span>adhésion{retardsCount > 1 ? 's' : ''} en attente</span>
              <i class="fa-solid fa-arrow-right" style="font-size: 0.65rem;"></i>
            </button>
          {/if}
        </div>
        <div class="hero-strip-row">
          <HealthStrip />

          <!-- 2 BOUTONS DÔMES TACTILES DE STATUT -->
          <div class="status-pads" role="group" aria-label="Indicateurs de suivi">
            <button
              type="button"
              class="status-pad-item"
              class:is-ok={scoreAttribution === 100}
              class:is-warn={scoreAttribution < 100}
              onclick={() => activeView.set('categorize')}
              title={activeTx.length === 0 ? 'Aucune opération importée' : `${activeTx.length - pendingTxCount} / ${activeTx.length} opérations classées`}
            >
              <span class="status-pad-bezel">
                <span class="status-pad-cap">
                  <span class="status-pad-val tito-num">{scoreAttribution}%</span>
                </span>
              </span>
              <span class="status-pad-label">Classement</span>
            </button>

            <button
              type="button"
              class="status-pad-item"
              class:is-ok={tauxRecouvrement >= 90}
              class:is-warn={tauxRecouvrement < 90}
              onclick={() => activeView.set('activity')}
              title={resteAEncaisser > 0 ? `${Math.round(resteAEncaisser).toLocaleString('fr-FR')} € dus` : 'Cotisations à jour'}
            >
              <span class="status-pad-bezel">
                <span class="status-pad-cap">
                  <span class="status-pad-val tito-num">{tauxRecouvrement}%</span>
                </span>
              </span>
              <span class="status-pad-label">Cotisations</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- 1. INDICATEURS CLÉS (SANS REDITE DU NOM DE STRUCTURE) -->
  <section class="dashboard-section section-kpis">
    <div class="asso-section-box kpis-box" style="background: var(--bg-container, #f8fafc); border: 1.5px solid var(--border-container, #e2e8f0); border-radius: 16px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.03);">
      <div class="kpi-header-row" style="display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; margin-bottom: 14px;">
        <h3 style="font-family: var(--font-title); font-size: 1.05rem; font-weight: 800; color: var(--text-main, #0f172a); margin: 0;">
          Indicateurs
        </h3>
        <span class="kpi-header-subtitle" style="font-size: 0.8rem; color: #64748b; font-weight: 600;">
          Trésorerie et cotisations en direct
        </span>
      </div>

      <VuMeterConsole items={[
        {
          id: 'treso',
          label: 'Trésorerie',
          value: formatCurrency(totalBanque),
          pct: totalBanque > 0 ? Math.min(100, Math.max(12, Math.round((totalBanque / Math.max(totalBanque, totalCharges, cotisationsEncaissées, 100)) * 100))) : 0,
          subtext: Number($initialBankBalance) > 0 ? `Solde réel (dont ${formatCurrency($initialBankBalance)} au départ)` : 'Solde de départ non configuré (0,00 €)',
          guideTip: "C'est l'argent réellement disponible sur le compte de l'association aujourd'hui.",
          accent: 'indigo',
          icon: 'fa-wallet',
          actionLabel: $initialBankBalance !== 0 ? 'Modifier le solde initial' : 'Définir le solde initial',
          onAction: openInitialBalanceModal,
          recentItems: sortedActiveTx.slice(0, 4).map((t) => ({
            date: formatDateFr(t.date),
            label: formatCleanLibelle(t.libelle),
            amount: t.credit > 0 ? `+${formatCurrency(t.credit)}` : `-${formatCurrency(t.debit)}`
          }))
        },
        {
          id: 'cotisations',
          label: 'Cotisations',
          value: formatCurrency(cotisationsEncaissées),
          pct: cotisationsEncaissées > 0 ? Math.min(100, Math.max(10, Math.round((cotisationsEncaissées / Math.max(cotisationsEncaissées, totalCharges, 1)) * 100))) : 0,
          subtext: 'Adhésions et stages encaissés',
          guideTip: 'Total des adhésions, cotisations et règlements de cours perçus (comptes 756 et 706).',
          accent: 'emerald',
          icon: 'fa-arrow-trend-up',
          actionLabel: 'Gérer les recettes',
          onAction: () => activeView.set('activity')
        },
        {
          id: 'depenses',
          label: 'Dépenses',
          value: formatCurrency(totalCharges),
          pct: totalCharges > 0 ? Math.min(100, Math.max(10, Math.round((totalCharges / Math.max(cotisationsEncaissées, totalCharges, 1)) * 100))) : 0,
          subtext: 'Achats, salles, intervenants et frais',
          guideTip: "Ensemble des charges et dépenses de fonctionnement payées sur l'exercice.",
          accent: 'coral',
          icon: 'fa-receipt',
          actionLabel: 'Voir les attributions',
          onAction: () => activeView.set('categorize')
        },
        {
          id: 'resultat',
          label: resultatNet >= 0 ? 'Excédent' : 'Déficit',
          value: formatCurrency(resultatNet, true),
          pct: resultatNet !== 0 ? Math.min(100, Math.max(10, Math.round((Math.abs(resultatNet) / Math.max(cotisationsEncaissées, totalCharges, 1)) * 100))) : 0,
          subtext: 'Recettes − Dépenses',
          guideTip: "Différence exacte entre vos recettes réelles et vos dépenses — c'est le chiffre clé de votre bilan d'AG.",
          accent: resultatNet >= 0 ? 'emerald' : 'coral',
          icon: 'fa-scale-balanced',
          actionLabel: "Voir mes documents d'AG",
          onAction: () => activeView.set('books')
        },
        {
          id: 'recouvrer',
          label: 'À recouvrer',
          value: formatCurrency(resteAEncaisser),
          pct: resteAEncaisser > 0 ? Math.min(100, Math.max(12, Math.round((resteAEncaisser / Math.max(cotisationsEncaissées + resteAEncaisser, 1)) * 100))) : 0,
          subtext: retardsCount > 0 ? `${retardsCount} en retard` : 'Aucune en attente',
          guideTip: 'Montant total restant dû par les adhérents sur la saison en cours.',
          accent: resteAEncaisser > 0 ? 'amber' : 'emerald',
          icon: 'fa-users',
          actionLabel: 'Suivre les adhérents',
          onAction: () => activeView.set('activity')
        },
        {
          id: 'dons',
          label: 'Dons & Mécénat',
          value: formatCurrency(donsEncaissés),
          pct: donsEncaissés > 0 ? Math.min(100, Math.max(12, Math.round((donsEncaissés / Math.max(cotisationsEncaissées + donsEncaissés, 1)) * 100))) : 0,
          subtext: 'Dons manuels et mécénat (CERFA)',
          guideTip: 'Recettes issues de la générosité du public et dons déductibles (reçus fiscaux CERFA).',
          accent: 'indigo',
          icon: 'fa-hand-holding-heart',
          actionLabel: 'Gérer les dons',
          onAction: () => activeView.set('activity')
        }
      ]} />
    </div>
  </section>

  <!-- 2. DERNIERS MOUVEMENTS DE TRÉSORERIE (SOFT NEUMORPHISM) -->
  <section class="dashboard-section section-tx">
    <div class="asso-section-box asso-tx-box tito-tx-section">
    <div class="tito-tx-header">
      <div>
        <h2 class="tito-tx-title">
          <i class="fa-solid fa-list-check" style="color: var(--color-accent); font-size: 0.88rem;"></i>
          {#if showAllTransactions}
            Mouvements de trésorerie ({txSearch.trim() ? `${filteredTx.length} résultat${filteredTx.length > 1 ? 's' : ''}` : `${activeTx.length} opérations`})
          {:else}
            Derniers mouvements de trésorerie
          {/if}
        </h2>
        <span class="tx-section-subtitle tito-tx-sub">
          {#if showAllTransactions}
            {txSearch.trim() ? `Recherche parmi les ${activeTx.length} opérations de l'association` : 'Historique complet des opérations bancaires et comptables'}
          {:else}
            Encaissements d'adhésions, dons et règlements de l'association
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
                Aucune opération ne correspond à votre recherche.
              </td>
            </tr>
          {:else}
            {#each displayedTx as tx}
              {@const isAttributed = tx.compteAttribué && tx.compteAttribué !== '699'}
              <tr>
                <td class="tito-tx-date">{formatDateFr(tx.date)}</td>
                <td class="tito-tx-label" title={tx.libelle}>{formatCleanLibelle(tx.libelle)}</td>
                <td>
                  {#if isAttributed}
                    <span class="tito-tx-badge attributed">
                      {Categorizer.obtenirLibelleCompte(tx.compteAttribué)} ({tx.compteAttribué})
                    </span>
                  {:else}
                    <span class="tito-tx-badge pending">
                      À attribuer
                    </span>
                  {/if}
                </td>
                <td class="tito-tx-amount tito-num" style="color: {tx.credit > 0 ? 'var(--color-success)' : 'var(--text-main)'};">
                  {formatCurrency(tx.credit > 0 ? tx.credit : -tx.debit, true)}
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
        <div style="text-align: center; padding: 28px 14px; color: var(--text-muted); font-size: 0.88rem; background: var(--bg-card); border-radius: 12px; border: 1px solid var(--border-color);">
          Aucune opération ne correspond à votre recherche.
        </div>
      {:else}
        <div class="mobile-tx-list">
          {#each displayedTx as tx}
            {@const isAttributed = tx.compteAttribué && tx.compteAttribué !== '699'}
            {@const isCredit = tx.credit > 0}
            <div class="mobile-tx-item" title={tx.libelle}>
              <!-- Pastille circulaire directionnelle 32x32px fintech -->
              <div 
                class="mobile-tx-icon-pill" 
                style="background: {isCredit ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.10)'}; color: {isCredit ? '#10b981' : '#ef4444'};"
                aria-hidden="true"
              >
                {#if isCredit}
                  <!-- Entrée : Flèche verticale vers le haut -->
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="12" y1="19" x2="12" y2="5"></line>
                    <polyline points="5 12 12 5 19 12"></polyline>
                  </svg>
                {:else}
                  <!-- Sortie : Flèche verticale vers le bas -->
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19"></line>
                    <polyline points="19 12 12 19 5 12"></polyline>
                  </svg>
                {/if}
              </div>

              <!-- Contenu textuel sur 2 lignes -->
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
                    {formatCurrency(isCredit ? tx.credit : -tx.debit, true)}
                  </span>
                </div>

                <!-- Ligne 2 : Date + Badge de compte court (code devant) -->
                <div class="mobile-tx-row-bottom">
                  <span class="mobile-tx-date">
                    {formatDateFr(tx.date)}
                  </span>
                  {#if isAttributed}
                    <span class="mobile-tx-badge attributed">
                      {formatMobileAccountBadge(tx.compteAttribué)}
                    </span>
                  {:else}
                    <span class="mobile-tx-badge unassigned">
                      Non attribué
                    </span>
                  {/if}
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
</section>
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
            Solde en compte bancaire au 1er jour de votre exercice comptable (à-nouveaux du compte 512).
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
        <label for="initial-balance-input" style="display: block; font-size: 0.85rem; font-weight: 700; color: #334155; margin-bottom: 8px;">
          Montant disponible au départ de l'exercice (€)
        </label>
        <div style="position: relative; margin-bottom: 14px;">
          <input 
            id="initial-balance-input"
            type="text" 
            bind:value={tempInitialBalance}
            onkeydown={(e) => { if (e.key === 'Enter') saveInitialBalance(); }}
            placeholder="Ex : 40000 ou 39775,50"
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
          Les relevés bancaires importés (CSV) n'enregistrent que les flux de la période. Renseigner votre solde de départ permet au logiciel de calculer votre trésorerie réelle exacte à tout instant.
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
  .dashboard-asso-page {
    padding: 20px 24px;
    box-sizing: border-box;
    width: 100%;
    max-width: 100%;
  }

  .dashboard-section {
    margin-bottom: 28px;
  }

  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
    gap: 14px;
  }

  .desktop-tx-table {
    display: block;
  }

  .mobile-tx-cards {
    display: none;
  }

  @media (max-width: 768px) {
    .dashboard-asso-page {
      padding: 0 2px !important;
    }

    /* 1. Espacement généreux entre les 3 grandes sections : 34px de pause visuelle */
    .dashboard-section {
      margin-bottom: 34px !important;
    }

    /* 2. Suppression de la boîte englobante des indicateurs sur mobile */
    .asso-section-box.kpis-box {
      padding: 0 !important;
      border-radius: 0 !important;
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      margin-bottom: 0 !important;
    }

    .asso-section-box.asso-tx-box {
      padding: 0 !important;
      border-radius: 0 !important;
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      margin-bottom: 0 !important;
    }

    .asso-tasks-box {
      padding: 18px 20px !important;
      border-radius: 14px !important;
      border: 1px solid var(--border-color, #e2e8f0) !important;
      background: var(--bg-card, #ffffff) !important;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.03);
    }

    /* Évite la surcharge des sous-titres sur mobile pour faire remonter les KPI */
    .kpi-header-row,
    .tx-section-subtitle {
      display: none !important;
    }

    /* 3. Grille KPIs 2x2 sur mobile avec Chiffre Roi en pleine largeur */
    .kpi-grid {
      display: grid !important;
      grid-template-columns: 1fr 1fr !important;
      gap: 12px !important;
    }

    .kpi-item-roi {
      grid-column: 1 / -1 !important;
    }

    .kpi-item-cell {
      min-width: 0 !important;
    }

    .kpi-item-dons.hide-on-mobile-zero {
      display: none !important;
    }

    .kpi-item-dons {
      grid-column: 1 / -1 !important;
    }

    .asso-tasks-grid {
      grid-template-columns: 1fr !important;
      gap: 12px !important;
    }

    .task-card {
      flex-direction: column !important;
      align-items: flex-start !important;
      gap: 12px !important;
    }

    .task-card button {
      width: 100% !important;
      text-align: center !important;
      justify-content: center !important;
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

    /* 4. Alignement strict sans retour à la ligne du montant */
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
    }

    .mobile-tx-badge.attributed {
      background: rgba(56, 189, 248, 0.12);
      color: #38bdf8;
      border: 1px solid rgba(56, 189, 248, 0.3);
    }

    .mobile-tx-badge.unassigned {
      background: rgba(245, 158, 11, 0.12);
      color: #f59e0b;
      border: 1px solid rgba(245, 158, 11, 0.3);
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
    margin-bottom: 22px;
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
    flex: 0 0 auto;
    margin-left: auto;
    min-width: 0;
  }

  .seuils-arcs-box {
    display: inline-grid;
    grid-template-columns: auto auto;
    gap: 28px;
    width: fit-content;
    padding: 14px 24px 12px 24px;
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
    width: fit-content;
    max-width: 100%;
    margin: 12px 0 0 0;
    padding: 10px 18px;
    border-radius: 999px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
  }

  .tito-formula-chain {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 16px;
    font-size: 0.92rem;
    font-weight: 600;
  }

  .tito-formula-step {
    display: inline-flex;
    flex-direction: row;
    align-items: center;
    gap: 9px;
    padding: 6px 14px 6px 10px;
    border-radius: 999px;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
  }

  .tito-formula-step.is-result {
    background: rgba(16, 185, 129, 0.1);
    border: 1px solid rgba(16, 185, 129, 0.25);
  }

  .tito-formula-chain small {
    font-family: var(--font-body);
    font-size: 0.68rem;
    font-weight: 600;
    color: var(--text-muted);
    display: block;
    margin: 2px 0 0 0;
    text-align: left;
  }

  .tito-formula-op {
    color: var(--text-light);
    font-weight: 700;
    font-size: 1rem;
    line-height: 1;
  }

  .tito-formula-pill {
    padding: 0;
    background: transparent;
    box-shadow: none;
    color: var(--color-accent);
    line-height: 1.18;
    text-align: left;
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

  .tito-tx-amount {
    text-align: right;
    font-size: 0.85rem;
    font-weight: 600;
    white-space: nowrap;
  }

  @media (max-width: 640px) {
    .seuils-widget-wrap {
      margin-left: 0;
      width: 100%;
    }

    .seuils-arcs-box {
      width: 100%;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      padding: 12px 10px;
    }

    .seuil-arc-svg-wrap {
      width: 100px;
      height: 58px;
    }

    .seuil-arc-label {
      font-size: 0.68rem;
    }

    .tito-tx-section {
      padding: 14px 10px !important;
      border-radius: 18px !important;
    }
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
    .mobile-tx-cat-badge {
      font-size: 0.64rem !important;
      padding: 1px 6px !important;
    }
  }
  .hero-strip-row {
    display: flex;
    align-items: center;
    gap: 24px;
    flex-wrap: wrap;
    margin-top: 12px;
  }

  /* Boutons dômes tactiles de statut (identiques aux boutons régime Micro) */
  .status-pads {
    display: flex;
    align-items: center;
    gap: 18px;
    flex-shrink: 0;
  }

  .status-pad-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
    padding: 0 !important;
    cursor: pointer;
    font-family: inherit;
    -webkit-tap-highlight-color: transparent;
  }

  .status-pad-bezel {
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

  .status-pad-cap {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s cubic-bezier(0.34, 1.35, 0.64, 1);
    overflow: hidden;
  }

  .status-pad-val {
    position: relative;
    z-index: 1;
    font-size: 0.66rem;
    font-weight: 800;
    color: var(--text-muted);
    letter-spacing: -0.02em;
    transition: color 0.18s ease;
  }

  .status-pad-label {
    font-size: 0.7rem;
    font-weight: 700;
    color: var(--text-muted);
    transition: color 0.18s ease;
  }

  .status-pad-item:hover .status-pad-cap {
    transform: translateY(-1px);
  }

  .status-pad-item:active .status-pad-cap {
    transform: scale(0.94);
  }

  /* État OK : dôme lumineux glossy vert émeraude */
  .status-pad-item.is-ok .status-pad-bezel {
    border-color: rgba(16, 185, 129, 0.45);
    box-shadow: var(--neu-inset), 0 0 14px rgba(16, 185, 129, 0.35);
  }

  .status-pad-item.is-ok .status-pad-cap {
    background: radial-gradient(circle at 35% 28%, #6ee7b7 0%, #10b981 48%, #047857 100%);
    box-shadow:
      inset 0 2px 4px rgba(255, 255, 255, 0.55),
      inset 0 -3px 6px rgba(6, 78, 59, 0.45),
      0 3px 10px rgba(16, 185, 129, 0.45);
  }

  .status-pad-item.is-ok .status-pad-val {
    color: #ffffff;
    text-shadow: 0 1px 2px rgba(6, 78, 59, 0.45);
  }

  .status-pad-item.is-ok .status-pad-label {
    color: #059669;
  }

  /* État en attente : dôme lumineux glossy ambre/orange */
  .status-pad-item.is-warn .status-pad-bezel {
    border-color: rgba(245, 158, 11, 0.45);
    box-shadow: var(--neu-inset), 0 0 14px rgba(245, 158, 11, 0.35);
  }

  .status-pad-item.is-warn .status-pad-cap {
    background: radial-gradient(circle at 35% 28%, #fcd34d 0%, #f59e0b 48%, #b45309 100%);
    box-shadow:
      inset 0 2px 4px rgba(255, 255, 255, 0.55),
      inset 0 -3px 6px rgba(120, 53, 15, 0.45),
      0 3px 10px rgba(217, 119, 6, 0.45);
  }

  .status-pad-item.is-warn .status-pad-val {
    color: #ffffff;
    text-shadow: 0 1px 2px rgba(120, 53, 15, 0.45);
  }

  .status-pad-item.is-warn .status-pad-label {
    color: #d97706;
  }
</style>




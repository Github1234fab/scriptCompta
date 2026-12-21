<script>
  import {
    transactions,
    entities,
    activeEntityId,
    initialBankBalance
  } from '../lib/store.js';

  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0]);
  let accountingModel = $derived(activeEntity?.model || 'micro');

  let activeTx = $derived(
    $transactions.filter((/** @type {any} */ t) => !t.entityId || t.entityId === $activeEntityId)
  );

  // Recettes (comptes 7xx)
  let totalRecettes = $derived(
    activeTx
      .filter((/** @type {any} */ t) => String(t.compteAttribué || '').startsWith('7'))
      .reduce((acc, /** @type {any} */ t) => acc + (Number(t.credit) || 0) - (Number(t.debit) || 0), 0)
  );

  // Dépenses / Charges (comptes 6xx hors 699)
  let totalCharges = $derived(
    activeTx
      .filter((/** @type {any} */ t) => {
        const c = String(t.compteAttribué || '');
        return c.startsWith('6') && c !== '699';
      })
      .reduce((acc, /** @type {any} */ t) => acc + (Number(t.debit) || 0) - (Number(t.credit) || 0), 0)
  );

  let resultatNet = $derived(totalRecettes - totalCharges);

  // Solde bancaire réel
  let totalBanque = $derived(
    (Number($initialBankBalance) || 0) +
      activeTx.reduce((acc, /** @type {any} */ t) => acc + (Number(t.credit) || 0) - (Number(t.debit) || 0), 0)
  );

  // URSSAF estimée pour micro-entreprise : régime piloté par le tableau de bord
  // (microActivity), avec repli sur l'ancien champ microRegime puis Services BIC (21,2 %).
  let urssafRate = $derived.by(() => {
    const k = activeEntity?.microActivity || activeEntity?.microRegime || 'services_bic';
    if (k === 'services_bnc') return 0.258;
    if (k === 'vente_bic') return 0.123;
    return 0.212;
  });

  let urssafEstimee = $derived(Math.max(0, totalRecettes) * urssafRate);
  let revenuNetMicro = $derived(resultatNet - urssafEstimee);

  /** @param {number} val @param {boolean} [showSign] */
  function fmt(val, showSign = false) {
    const sign = showSign && val > 0 ? '+' : '';
    return sign + val.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  }
</script>

<div class="header-health-strip tito-num" aria-label="Santé financière en direct">
  {#if accountingModel === 'micro'}
    <span class="hs-pill" title="Chiffre d'affaires encaissé">
      <span class="hs-lbl">CA</span>
      <span class="hs-val" style="color: var(--color-success);">{fmt(totalRecettes)}</span>
    </span>
    <span class="hs-op">−</span>
    <span class="hs-pill" title="Frais professionnels">
      <span class="hs-lbl">Frais</span>
      <span class="hs-val" style="color: var(--color-warning);">{fmt(totalCharges)}</span>
    </span>
    <span class="hs-op">−</span>
    <span class="hs-pill" title="URSSAF estimée">
      <span class="hs-lbl">URSSAF</span>
      <span class="hs-val" style="color: var(--color-warning);">{fmt(urssafEstimee)}</span>
    </span>
    <span class="hs-op">=</span>
    <span class="hs-pill is-result" title="Revenu net estimé">
      <span class="hs-lbl">Net</span>
      <span class="hs-val" style="color: {revenuNetMicro >= 0 ? 'var(--color-success)' : 'var(--color-danger)'};">{fmt(revenuNetMicro, true)}</span>
    </span>
  {:else}
    <span class="hs-pill" title="Total des recettes">
      <span class="hs-lbl">Recettes</span>
      <span class="hs-val" style="color: var(--color-success);">{fmt(totalRecettes)}</span>
    </span>
    <span class="hs-op">−</span>
    <span class="hs-pill" title="Total des dépenses">
      <span class="hs-lbl">Dépenses</span>
      <span class="hs-val" style="color: var(--color-warning);">{fmt(totalCharges)}</span>
    </span>
    <span class="hs-op">=</span>
    <span class="hs-pill is-result" title={resultatNet >= 0 ? 'Excédent / Résultat' : 'Déficit'}>
      <span class="hs-lbl">{accountingModel === 'asso' ? (resultatNet >= 0 ? 'Excédent' : 'Déficit') : 'Résultat'}</span>
      <span class="hs-val" style="color: {resultatNet >= 0 ? 'var(--color-success)' : 'var(--color-danger)'};">{fmt(resultatNet, true)}</span>
    </span>
    <span class="hs-op">·</span>
    <span class="hs-pill" title="Solde en banque">
      <span class="hs-lbl">Banque</span>
      <span class="hs-val" style="color: var(--color-accent);">{fmt(totalBanque)}</span>
    </span>
  {/if}
</div>

<style>
  .header-health-strip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 8px;
    padding: 6px 10px;
    border-radius: 18px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
    font-size: 0.78rem;
    font-weight: 600;
    max-width: 100%;
  }

  .hs-pill {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 6px 12px;
    border-radius: 14px;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    line-height: 1.15;
    white-space: nowrap;
  }

  .hs-pill.is-result {
    background: rgba(16, 185, 129, 0.1);
    border: 1px solid rgba(16, 185, 129, 0.24);
  }

  .hs-val {
    font-weight: 700;
    font-size: 0.84rem;
  }

  .hs-lbl {
    font-family: var(--font-body);
    font-size: 0.66rem;
    font-weight: 600;
    color: var(--text-muted);
  }

  .hs-op {
    color: var(--text-main);
    font-weight: 800;
    font-size: 1.25rem;
    line-height: 1;
  }

  @media (max-width: 640px) {
    .header-health-strip {
      gap: 5px;
      padding: 5px 8px;
      border-radius: 14px;
    }
    .hs-pill {
      padding: 4px 8px;
      border-radius: 10px;
    }
    .hs-val {
      font-size: 0.76rem;
    }
    .hs-op {
      font-size: 1rem;
    }
  }

  /* Mobile étroit : la formule devient une grille 2×2 de pastilles.
     Les opérateurs sont masqués pour ne jamais se retrouver orphelins en fin de ligne. */
  @media (max-width: 520px) {
    .header-health-strip {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
      width: 100%;
    }

    .hs-pill {
      width: 100%;
    }

    .hs-op {
      display: none;
    }
  }
</style>

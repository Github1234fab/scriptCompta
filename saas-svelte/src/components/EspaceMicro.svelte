<script>
  import Sales from './Sales.svelte';
  import { activeEntityId, entities, activeGestionSubTab } from '../lib/store.js';

  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0] || { name: 'Ma Structure' });

  $effect(() => {
    activeGestionSubTab.set('sales');
  });

  const REGIME_SLIDER_OPTIONS = [
    { key: 'vente_bic', short: 'Vente', pct: '12,3%' },
    { key: 'services_bic', short: 'Services', pct: '21,2%' },
    { key: 'services_bnc', short: 'Libéral', pct: '25,8%' }
  ];

  let selectedRegimeKey = $state('services_bic');

  $effect(() => {
    const k = activeEntity?.microActivity || activeEntity?.microRegime;
    if (k && REGIME_SLIDER_OPTIONS.some((o) => o.key === k)) {
      selectedRegimeKey = k;
    }
  });

  /** @param {string} key */
  function selectMicroRegime(key) {
    selectedRegimeKey = key;
    // Les deux champs sont écrits : microActivity (source du tableau de bord) et microRegime (ancien nom).
    entities.update((list) =>
      list.map((/** @type {any} */ e) =>
        e.id === $activeEntityId ? { ...e, microActivity: key, microRegime: key } : e
      )
    );
  }
</script>

<!-- Bandeau Soft Neumorphism : Titre + 3 Boutons Poussoirs Statut Micro -->
<div class="micro-header-card">
  <div class="micro-header-top">
    <h2 style="margin: 0; font-size: 1.25rem; font-weight: 800; color: var(--text-main); font-family: var(--font-title);">
      Gestion
    </h2>

    <!-- 3 boutons poussoirs tactiles (ON lumineux / OFF mat) : Statut Micro-entreprise -->
    <div class="tito-dome-pads regime-pads" role="radiogroup" aria-label="Statut micro-entreprise">
      {#each REGIME_SLIDER_OPTIONS as opt}
        {@const isActive = selectedRegimeKey === opt.key}
        <button
          type="button"
          role="radio"
          aria-checked={isActive}
          onclick={() => selectMicroRegime(opt.key)}
          class="tito-dome-item is-clickable {isActive ? 'is-on' : ''}"
        >
          <span class="tito-dome-bezel">
            <span class="tito-dome-cap">
              <span class="tito-dome-val">{opt.pct}</span>
            </span>
          </span>
          <span class="tito-dome-label">{opt.short}</span>
        </button>
      {/each}
    </div>
  </div>
</div>

<Sales />

<style>
  .micro-header-card {
    background: var(--bg-card);
    border-radius: 22px;
    padding: 16px 20px;
    margin-bottom: 18px;
    box-shadow: var(--neu-raised);
    border: 1px solid var(--border-color);
  }

  .micro-header-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
  }

  /* Espacement resserré des 3 dômes du bandeau Gestion */
  .regime-pads {
    --dome-gap: 14px;
  }

  @media (max-width: 768px) {
    .regime-pads {
      --dome-gap: 10px;
    }
  }

  /* Valeurs longues (12,3 % · 21,2 % · 25,8 %) : taille réduite pour laisser respirer le bord du dôme */
  .regime-pads .tito-dome-val {
    font-size: 0.57rem;
    letter-spacing: -0.03em;
  }
</style>

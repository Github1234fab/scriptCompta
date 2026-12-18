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
    if (activeEntity?.microRegime && REGIME_SLIDER_OPTIONS.some((o) => o.key === activeEntity.microRegime)) {
      selectedRegimeKey = activeEntity.microRegime;
    }
  });

  /** @param {string} key */
  function selectMicroRegime(key) {
    selectedRegimeKey = key;
    entities.update((list) =>
      list.map((/** @type {any} */ e) => (e.id === $activeEntityId ? { ...e, microRegime: key } : e))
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
    <div class="regime-pads" role="radiogroup" aria-label="Statut micro-entreprise">
      {#each REGIME_SLIDER_OPTIONS as opt}
        {@const isActive = selectedRegimeKey === opt.key}
        <button
          type="button"
          role="radio"
          aria-checked={isActive}
          onclick={() => selectMicroRegime(opt.key)}
          class="regime-pad-item {isActive ? 'is-on' : ''}"
        >
          <span class="regime-pad-bezel">
            <span class="regime-pad-cap">
              <span class="regime-pad-pct">{opt.pct}</span>
            </span>
          </span>
          <span class="regime-pad-label">{opt.short}</span>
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

  /* 3 boutons poussoirs tactiles (ON lumineux / OFF mat) */
  .regime-pads {
    display: inline-flex;
    align-items: center;
    gap: 14px;
  }

  .regime-pad-item {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    background: transparent;
    border: none;
    padding: 0;
    cursor: pointer;
    outline: none;
  }

  .regime-pad-bezel {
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

  .regime-pad-cap {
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

  .regime-pad-pct {
    position: relative;
    z-index: 1;
    font-size: 0.66rem;
    font-weight: 800;
    color: var(--text-muted);
    letter-spacing: -0.02em;
    transition: color 0.18s ease;
  }

  .regime-pad-label {
    font-size: 0.7rem;
    font-weight: 700;
    color: var(--text-muted);
    transition: color 0.18s ease;
  }

  .regime-pad-item:hover .regime-pad-cap {
    transform: translateY(-1px);
  }

  .regime-pad-item:active .regime-pad-cap {
    transform: scale(0.94);
  }

  /* État ON : dôme lumineux glossy indigo/violet */
  .regime-pad-item.is-on .regime-pad-bezel {
    border-color: rgba(99, 102, 241, 0.45);
    box-shadow: var(--neu-inset), 0 0 14px rgba(99, 102, 241, 0.35);
  }

  .regime-pad-item.is-on .regime-pad-cap {
    background: radial-gradient(circle at 35% 28%, #a78bfa 0%, #6366f1 48%, #4338ca 100%);
    box-shadow:
      inset 0 2px 4px rgba(255, 255, 255, 0.55),
      inset 0 -3px 6px rgba(30, 27, 75, 0.45),
      0 3px 10px rgba(79, 70, 229, 0.45);
  }

  .regime-pad-item.is-on .regime-pad-pct {
    color: #ffffff;
    text-shadow: 0 1px 2px rgba(30, 27, 75, 0.45);
  }

  .regime-pad-item.is-on .regime-pad-label {
    color: #4f46e5;
    font-weight: 800;
  }

  @media (max-width: 768px) {
    .regime-pads {
      gap: 10px;
    }
  }
</style>

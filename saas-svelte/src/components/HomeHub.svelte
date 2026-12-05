<script>
  import {
    activeView,
    activeEntityId,
    entities,
    transactions
  } from '../lib/store.js';

  let activeEntity = $derived(
    $entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0] || { name: 'Ma structure', model: 'micro' }
  );
  let accountingModel = $derived(activeEntity?.model || 'micro');

  let activeTx = $derived(
    $transactions.filter((/** @type {any} */ tx) => !tx.entityId || tx.entityId === $activeEntityId)
  );
  let pendingTxCount = $derived(
    activeTx.filter(
      (/** @type {any} */ t) =>
        t.compteAttribué === '699' || t.statut === 'non_attribue' || t.statut === 'suggere' || t.statut === 'a_attribuer'
    ).length
  );

  function goTo(/** @type {string} */ view) {
    activeView.set(view);
  }
</script>

<div class="home-hub">
  <h1 class="hub-title">Que voulez-vous faire aujourd’hui ?</h1>

  <div class="hub-tiles-grid">
    <!-- 1. IMPORT CSV -->
    <button type="button" class="hub-tile" onclick={() => goTo('categorize')}>
      <div class="hub-tile-icon" style="color: #6366f1;">
        <i class="fa-solid fa-cloud-arrow-up"></i>
      </div>
      <div class="hub-tile-label">Importer un relevé CSV</div>
    </button>

    <!-- 2. DOCUMENTS OBLIGATOIRES -->
    <button type="button" class="hub-tile" onclick={() => goTo('books')}>
      <div class="hub-tile-icon" style="color: #0ea5e9;">
        <i class="fa-solid fa-file-shield"></i>
      </div>
      <div class="hub-tile-label">Exporter des documents</div>
    </button>

    <!-- 3. GESTION -->
    <button
      type="button"
      class="hub-tile"
      onclick={() => goTo(accountingModel === 'asso' && pendingTxCount === 0 ? 'activity' : 'categorize')}
    >
      <div class="hub-tile-icon" style="color: #f59e0b;">
        <i class="fa-solid fa-wand-magic-sparkles"></i>
      </div>
      <div class="hub-tile-label">Gérer</div>
    </button>

    <!-- 4. TABLEAU DE BORD -->
    <button type="button" class="hub-tile" onclick={() => goTo('dashboard')}>
      <div class="hub-tile-icon" style="color: #10b981;">
        <i class="fa-solid fa-sliders"></i>
      </div>
      <div class="hub-tile-label">Tableau de bord</div>
    </button>
  </div>
</div>

<style>
  .home-hub {
    max-width: 980px;
    min-height: calc(100vh - 150px);
    margin: 0 auto;
    padding: 24px 12px 48px 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 40px;
  }

  .hub-title {
    margin: 0;
    font-family: var(--font-title);
    font-size: 2rem;
    font-weight: 800;
    letter-spacing: -0.025em;
    color: var(--text-main);
    text-align: center;
  }

  .hub-tiles-grid {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 22px;
  }

  .hub-tile {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 18px;
    padding: 36px 20px;
    min-height: 210px;
    border-radius: 26px;
    background: var(--bg-card);
    border: 1.5px solid var(--border-color);
    box-shadow: var(--neu-raised);
    cursor: pointer;
    transition: transform 0.18s ease, box-shadow 0.22s ease, border-color 0.18s ease;
  }

  .hub-tile:hover {
    transform: translateY(-5px);
    border-color: var(--border-hover);
    box-shadow: var(--shadow-md);
  }

  .hub-tile:active {
    transform: translateY(0) scale(0.97);
    box-shadow: var(--neu-inset);
  }

  .hub-tile-icon {
    width: 62px;
    height: 62px;
    border-radius: 20px;
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.55rem;
  }

  .hub-tile-label {
    font-family: var(--font-title);
    font-size: 1.08rem;
    font-weight: 700;
    color: var(--text-main);
    line-height: 1.3;
  }

  .hub-tile-count {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--color-warning);
    background: rgba(245, 158, 11, 0.14);
    padding: 3px 10px;
    border-radius: 999px;
  }

  @media (max-width: 960px) {
    .hub-tiles-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .home-hub {
      justify-content: flex-start;
      padding: 20px 10px 180px 10px;
      gap: 20px;
      min-height: auto;
    }
    .hub-title {
      font-size: 1.35rem;
    }
    .hub-tiles-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .hub-tile {
      min-height: 126px;
      padding: 18px 12px;
      gap: 10px;
      border-radius: 20px;
    }
    .hub-tile-icon {
      width: 48px;
      height: 48px;
      border-radius: 15px;
      font-size: 1.25rem;
    }
    .hub-tile-label {
      font-size: 0.9rem;
    }
  }
</style>

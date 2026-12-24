<script>
  import {
    activeView,
    activeEntityId,
    entities,
    transactions,
    openTitoChat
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
  <h1 class="hub-title">Que voulez-vous faire ?</h1>

  <div class="hub-tiles-grid">
    <!-- 1. TABLEAU DE BORD -->
    <button type="button" class="hub-tile" onclick={() => goTo('dashboard')}>
      <div class="hub-tile-icon" style="color: #10b981;">
        <i class="fa-solid fa-sliders"></i>
      </div>
      <div class="hub-tile-label">Tableau de bord</div>
    </button>

    <!-- 2. IMPORT CSV -->
    <button type="button" class="hub-tile" onclick={() => goTo('categorize')}>
      <div class="hub-tile-icon" style="color: #6366f1;">
        <i class="fa-solid fa-cloud-arrow-up"></i>
      </div>
      <div class="hub-tile-label">Importer un relevé CSV</div>
    </button>

    <!-- 3. OPÉRATIONS CLASSÉES -->
    <button type="button" class="hub-tile" onclick={() => goTo('operations')}>
      <div class="hub-tile-icon" style="color: #8b5cf6;">
        <i class="fa-solid fa-list-check"></i>
      </div>
      <div class="hub-tile-label">Opérations classées</div>
    </button>

    <!-- 4. GESTION -->
    <button
      type="button"
      class="hub-tile"
      onclick={() => goTo('activity')}
    >
      <div class="hub-tile-icon" style="color: #f59e0b;">
        <i class="fa-solid fa-wand-magic-sparkles"></i>
      </div>
      <div class="hub-tile-label">Gérer les opérations</div>
    </button>

    <!-- 5. DOCUMENTS & EXPORTS -->
    <button type="button" class="hub-tile" onclick={() => goTo('books')}>
      <div class="hub-tile-icon" style="color: #0ea5e9;">
        <i class="fa-solid fa-file-shield"></i>
      </div>
      <div class="hub-tile-label">Exporter les documents</div>
    </button>

    <!-- 6. QUESTIONS (chat Tito) -->
    <button
      type="button"
      class="hub-tile"
      onclick={() => openTitoChat()}
      title="Posez vos questions à Tito"
    >
      <div class="hub-tile-icon" style="color: #ec4899;">
        <i class="fa-regular fa-comment-dots"></i>
      </div>
      <div class="hub-tile-label">Questions</div>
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
    grid-template-columns: repeat(3, minmax(0, 1fr));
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

  @media (max-width: 960px) {
    .hub-tiles-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .home-hub {
      justify-content: flex-start;
      padding: 14px 10px 76px 10px;
      gap: 16px;
      min-height: calc(100dvh - 104px);
      height: calc(100dvh - 104px);
      box-sizing: border-box;
    }
    .hub-title {
      font-size: 1.35rem;
      flex-shrink: 0;
    }
    .hub-tiles-grid {
      flex: 1;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: repeat(3, minmax(0, 1fr));
      gap: 14px;
    }
    .hub-tile {
      height: 100%;
      min-height: 0;
      padding: 18px 12px;
      gap: 12px;
      border-radius: 22px;
    }
    .hub-tile-icon {
      width: 54px;
      height: 54px;
      border-radius: 17px;
      font-size: 1.35rem;
    }
    .hub-tile-label {
      font-size: 0.96rem;
    }
  }
</style>

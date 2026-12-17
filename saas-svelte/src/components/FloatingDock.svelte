<script>
  import {
    activeView,
    activeEntityId,
    entities,
    transactions,
    openTitoChat,
    openVideoDrawer
  } from '../lib/store.js';

  /** @type {{ switchView: (view: string) => void }} */
  let { switchView } = $props();

  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0]);
  let accountingModel = $derived(activeEntity?.model || 'micro');

  let pendingTxBadgeCount = $derived($transactions.filter(
    (/** @type {any} */ t) => (!t.entityId || t.entityId === $activeEntityId) && (t.compteAttribué === '699' || t.statut === 'non_attribue' || t.statut === 'suggere')
  ).length);

  let isDashboard = $derived($activeView === 'dashboard');
  let isCategorize = $derived($activeView === 'categorize' || $activeView === 'import' || $activeView === 'justificatifs' || $activeView === 'pieces');
  let isOperations = $derived($activeView === 'operations');
  let isActivity = $derived($activeView === 'activity' || $activeView === 'workspace_asso' || $activeView === 'members' || $activeView === 'sales' || $activeView === 'donations');
  let isBooks = $derived($activeView === 'books' || $activeView === 'recettes');
</script>

<nav class="tito-floating-dock" aria-label="Navigation principale">
  <button
    type="button"
    class="dock-item"
    class:active={$activeView === 'home'}
    onclick={() => switchView('home')}
    title="Accueil"
  >
    <span class="dock-icon"><i class="fa-solid fa-house"></i></span>
    <span class="dock-label-wrap"><span class="dock-label">Accueil</span></span>
  </button>

  <button
    type="button"
    id="tour-dashboard"
    class="dock-item"
    class:active={isDashboard}
    onclick={() => switchView('dashboard')}
    title="Tableau de bord"
  >
    <span class="dock-icon"><i class="fa-solid fa-sliders"></i></span>
    <span class="dock-label-wrap"><span class="dock-label">Tableau de bord</span></span>
  </button>

  <button
    type="button"
    id="tour-categorize"
    class="dock-item"
    class:active={isCategorize}
    onclick={() => switchView('categorize')}
    title="Import de relevés bancaires"
  >
    <span class="dock-icon"><i class="fa-solid fa-file-import"></i></span>
    <span class="dock-label-wrap"><span class="dock-label">Import</span></span>
    {#if pendingTxBadgeCount > 0}
      <span class="dock-badge tito-num">{pendingTxBadgeCount}</span>
    {/if}
  </button>

  <button
    type="button"
    id="tour-operations"
    class="dock-item"
    class:active={isOperations}
    onclick={() => switchView('operations')}
    title="Opérations classées"
  >
    <span class="dock-icon"><i class="fa-solid fa-list-check"></i></span>
    <span class="dock-label-wrap"><span class="dock-label">Opérations</span></span>
  </button>

  {#if accountingModel === 'asso'}
    <button
      type="button"
      id="tour-activity"
      class="dock-item"
      class:active={isActivity}
      onclick={() => switchView('activity')}
      title="Gestion"
    >
      <span class="dock-icon"><i class="fa-solid fa-piggy-bank"></i></span>
      <span class="dock-label-wrap"><span class="dock-label">Gestion</span></span>
    </button>
  {/if}

  <button
    type="button"
    id="tour-books"
    class="dock-item"
    class:active={isBooks}
    onclick={() => switchView('books')}
    title="Obligation"
  >
    <span class="dock-icon"><i class="fa-solid fa-scale-balanced"></i></span>
    <span class="dock-label-wrap"><span class="dock-label">Obligation</span></span>
  </button>

  <span class="dock-divider" aria-hidden="true"></span>

  <button
    type="button"
    class="dock-item dock-utility"
    onclick={() => openVideoDrawer()}
    title="Tutoriels vidéo"
    aria-label="Tutoriels vidéo"
  >
    <span class="dock-icon"><i class="fa-solid fa-circle-play"></i></span>
    <span class="dock-label-wrap"><span class="dock-label">Tutoriels vidéo</span></span>
  </button>

  <button
    type="button"
    class="dock-item dock-utility"
    onclick={() => openTitoChat()}
    title="Posez vos questions"
    aria-label="Posez vos questions"
  >
    <span class="dock-icon"><i class="fa-solid fa-comment-dots"></i></span>
    <span class="dock-label-wrap"><span class="dock-label">Questions</span></span>
  </button>
</nav>

<style>
  .tito-floating-dock {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 5px 7px;
    border-radius: 999px;
    background: var(--bg-container);
    border: 1px solid var(--border-container);
    box-shadow: var(--neu-inset);
    max-width: 100%;
    flex-wrap: wrap;
  }

  .dock-item {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 36px;
    padding: 0 11px;
    border-radius: 999px;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-family: var(--font-title, 'Outfit', sans-serif);
    font-size: 0.8rem;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease, padding 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .dock-item:hover {
    color: var(--text-main);
    background: var(--bg-container);
    box-shadow: var(--neu-raised-sm);
    padding: 0 14px;
  }

  .dock-item.active {
    background: linear-gradient(135deg, #6366f1, #4f46e5);
    color: #ffffff;
    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
    padding: 0 14px;
  }

  .dock-item.dock-utility {
    color: var(--color-accent, #6366f1);
  }

  .dock-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.94rem;
    flex-shrink: 0;
  }

  .dock-label-wrap {
    display: inline-grid;
    grid-template-columns: 0fr;
    opacity: 0;
    margin-left: 0;
    transition:
      grid-template-columns 0.28s cubic-bezier(0.22, 1, 0.36, 1),
      opacity 0.22s ease,
      margin-left 0.28s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .dock-label {
    overflow: hidden;
    white-space: nowrap;
  }

  .dock-item:hover .dock-label-wrap,
  .dock-item.active .dock-label-wrap {
    grid-template-columns: 1fr;
    opacity: 1;
    margin-left: 7px;
  }

  .dock-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    margin-left: 5px;
    border-radius: 999px;
    background: #f59e0b;
    color: #ffffff;
    font-size: 0.68rem;
    font-weight: 700;
    line-height: 1;
    box-shadow: 0 2px 6px rgba(245, 158, 11, 0.35);
  }

  .dock-item.active .dock-badge {
    background: #ffffff;
    color: #4f46e5;
    box-shadow: none;
  }

  .dock-divider {
    width: 1px;
    height: 20px;
    background: var(--border-color);
    margin: 0 3px;
    flex-shrink: 0;
  }

  @media (max-width: 780px) {
    .tito-floating-dock {
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
      padding: 4px 6px;
      gap: 2px;
    }
    .tito-floating-dock::-webkit-scrollbar {
      display: none;
    }
    .dock-item {
      padding: 0 9px;
      height: 34px;
    }
    .dock-item:hover .dock-label-wrap,
    .dock-item.active .dock-label-wrap {
      grid-template-columns: 0fr;
      opacity: 0;
      margin-left: 0;
    }
  }
</style>

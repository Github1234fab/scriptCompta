<script>
  /**
   * Console de Vumètres Verticaux Soft Neumorphism (Tito)
   * Affiche 4 à 6 colonnes verticales tactiles côte à côte façon table de mixage douce.
   * Cliquer sur n'importe quel vumètre ouvre un panneau de détail épuré juste en dessous.
   */

  /**
   * @typedef {{
   *   id: string,
   *   label: string,
   *   value: string | number,
   *   pct?: number,
   *   subtext?: string,
   *   guideTip?: string,
   *   accent?: 'indigo' | 'emerald' | 'coral' | 'amber',
   *   icon?: string,
   *   emoji?: string,
   *   actionLabel?: string,
   *   onAction?: (() => void) | null,
   *   recentItems?: Array<{ date?: string, label: string, amount: string }>
   * }} VuItem
   */

  /** @type {{ items: VuItem[] }} */
  let { items = [] } = $props();

  let selectedId = $state(/** @type {string | null} */ (null));

  let selectedItem = $derived(items.find((it) => it.id === selectedId) || null);

  const ACCENTS = {
    indigo: {
      gradient: 'linear-gradient(0deg, #6366f1 0%, #8b5cf6 100%)',
      color: '#6366f1',
      glow: 'rgba(99, 102, 241, 0.30)'
    },
    emerald: {
      gradient: 'linear-gradient(0deg, #059669 0%, #34d399 100%)',
      color: '#10b981',
      glow: 'rgba(16, 185, 129, 0.30)'
    },
    coral: {
      gradient: 'linear-gradient(0deg, #f97316 0%, #fbbf24 100%)',
      color: '#f59e0b',
      glow: 'rgba(245, 158, 11, 0.30)'
    },
    amber: {
      gradient: 'linear-gradient(0deg, #d97706 0%, #fbbf24 100%)',
      color: '#d97706',
      glow: 'rgba(245, 158, 11, 0.28)'
    }
  };

  /** @param {string} id */
  function toggleSelect(id) {
    selectedId = selectedId === id ? null : id;
  }
</script>

<div class="vu-console">
  <!-- GRILLE DES VUMÈTRES VERTICAUX -->
  <div class="vu-columns-grid">
    {#each items as item (item.id)}
      {@const theme = ACCENTS[item.accent || 'indigo'] || ACCENTS.indigo}
      {@const safePct = Math.min(100, Math.max(0, Math.round(item.pct || 0)))}
      {@const isSelected = selectedId === item.id}

      <button
        type="button"
        class="vu-col-card {isSelected ? 'selected' : ''}"
        onclick={() => toggleSelect(item.id)}
        aria-expanded={isSelected}
        title="Cliquer pour voir le détail"
      >
        <!-- ICÔNE / SMILEY + TITRE EN HAUT -->
        <div class="vu-col-header">
          <div
            class="neu-icon-well"
            style="color: {theme.color}; width: {item.emoji ? '42px' : '32px'}; height: {item.emoji ? '42px' : '32px'}; border-radius: {item.emoji ? '14px' : '10px'}; font-size: {item.emoji ? '1.35rem' : '0.8rem'};"
          >
            {#if item.emoji}
              <span role="img" aria-label={item.label} style="line-height: 1;">{item.emoji}</span>
            {:else}
              <i class="fa-solid {item.icon || 'fa-chart-simple'}"></i>
            {/if}
          </div>
          <div class="vu-col-label">{item.label}</div>
        </div>

        <!-- TUBE VUMÈTRE VERTICAL CREUSÉ -->
        <div class="vu-tube-stage">
          <div class="vu-tube-track">
            <div
              class="vu-tube-fill"
              style="height: {safePct}%; background: {theme.gradient}; box-shadow: 0 0 12px {theme.glow};"
            ></div>
          </div>
          <div class="vu-tube-ticks" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span>
          </div>
        </div>

        <!-- CHIFFRE FREDOKA EN BAS -->
        {#key String(item.value)}
          <div
            class="vu-col-value tito-num tito-num-pop"
            style="color: {item.accent === 'emerald' ? 'var(--color-success)' : 'var(--text-main)'};"
          >
            {item.value}
          </div>
        {/key}
      </button>
    {/each}
  </div>

  <!-- PANNEAU DE DÉTAIL PARTAGÉ SOUS LA CONSOLE (OUVERT AU CLIC) -->
  {#if selectedItem}
    <div class="vu-detail-panel">
      <div class="vu-detail-head">
        <div>
          <div class="vu-detail-title">
            {selectedItem.label} — <span class="tito-num">{selectedItem.value}</span>
          </div>
          {#if selectedItem.subtext}
            <div class="vu-detail-sub">{selectedItem.subtext}</div>
          {/if}
        </div>
        <button
          type="button"
          class="vu-detail-close"
          onclick={() => { selectedId = null; }}
          aria-label="Fermer le détail"
        >
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      {#if selectedItem.guideTip}
        <div class="vu-detail-tip">
          <span class="vu-tip-dot"></span>
          <span>{selectedItem.guideTip}</span>
        </div>
      {/if}

      {#if selectedItem.recentItems && selectedItem.recentItems.length > 0}
        <div class="vu-detail-list">
          {#each selectedItem.recentItems.slice(0, 5) as row}
            <div class="vu-detail-row">
              <span class="vu-row-date">{row.date || ''}</span>
              <span class="vu-row-name">{row.label}</span>
              <span class="vu-row-amt tito-num">{row.amount}</span>
            </div>
          {/each}
        </div>
      {/if}

      {#if selectedItem.actionLabel && selectedItem.onAction}
        <div class="vu-detail-actions">
          <button
            type="button"
            class="vu-detail-action-btn"
            onclick={() => selectedItem?.onAction && selectedItem.onAction()}
          >
            <span>{selectedItem.actionLabel}</span>
            <i class="fa-solid fa-arrow-right" style="font-size: 0.72rem;"></i>
          </button>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .vu-console {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .vu-columns-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 16px;
  }

  .vu-col-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 20px 14px 18px 14px;
    border-radius: 22px;
    background: var(--bg-card);
    border: 1.5px solid var(--border-color);
    box-shadow: var(--neu-raised-sm);
    cursor: pointer;
    text-align: center;
    transition: transform 0.18s ease, box-shadow 0.2s ease, border-color 0.18s ease;
  }

  .vu-col-card:hover {
    transform: translateY(-3px);
    box-shadow: var(--neu-raised);
    border-color: var(--border-hover);
  }

  .vu-col-card.selected {
    border-color: rgba(99, 102, 241, 0.5);
    box-shadow: var(--neu-inset);
    transform: translateY(0);
  }

  .vu-col-value {
    font-size: 1.24rem;
    font-weight: 600;
    line-height: 1.15;
    white-space: nowrap;
  }

  /* TUBE VERTICAL CREUSÉ + GRADUATIONS */
  .vu-tube-stage {
    display: flex;
    align-items: stretch;
    justify-content: center;
    gap: 7px;
    height: 136px;
  }

  .vu-tube-track {
    width: 28px;
    height: 100%;
    border-radius: 999px;
    background: var(--neu-well);
    box-shadow: var(--neu-inset);
    padding: 4px;
    box-sizing: border-box;
    display: flex;
    align-items: flex-end;
    overflow: hidden;
  }

  .vu-tube-fill {
    width: 100%;
    min-height: 8px;
    border-radius: 999px;
    transition: height 0.7s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .vu-tube-ticks {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 6px 0;
  }

  .vu-tube-ticks span {
    width: 6px;
    height: 2px;
    border-radius: 2px;
    background: var(--text-light);
    opacity: 0.4;
  }

  .vu-col-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: 100%;
  }

  .vu-col-label {
    font-family: var(--font-title);
    font-size: 0.85rem;
    font-weight: 700;
    color: var(--text-main);
    line-height: 1.25;
  }

  /* PANNEAU DE DÉTAIL SOUS LA CONSOLE */
  .vu-detail-panel {
    padding: 18px 20px;
    border-radius: 20px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    box-shadow: var(--neu-inset);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .vu-detail-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .vu-detail-title {
    font-family: var(--font-title);
    font-size: 1rem;
    font-weight: 800;
    color: var(--text-main);
  }

  .vu-detail-sub {
    font-size: 0.78rem;
    color: var(--text-muted);
    margin-top: 2px;
  }

  .vu-detail-close {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: 1px solid var(--border-color);
    background: var(--bg-container);
    box-shadow: var(--neu-raised-sm);
    color: var(--text-muted);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .vu-detail-tip {
    display: flex;
    align-items: center;
    gap: 9px;
    font-size: 0.84rem;
    color: var(--text-secondary);
    line-height: 1.45;
  }

  .vu-tip-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #ef4444;
    flex-shrink: 0;
  }

  .vu-detail-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .vu-detail-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px;
    border-radius: 12px;
    background: var(--bg-container);
    border: 1px solid var(--border-color);
    font-size: 0.82rem;
  }

  .vu-row-date {
    color: var(--text-muted);
    font-size: 0.74rem;
    flex-shrink: 0;
  }

  .vu-row-name {
    flex: 1;
    color: var(--text-main);
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .vu-row-amt {
    font-weight: 600;
    color: var(--text-main);
    white-space: nowrap;
  }

  .vu-detail-actions {
    display: flex;
    justify-content: flex-end;
  }

  .vu-detail-action-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 8px 15px;
    border-radius: 12px;
    background: var(--bg-container);
    border: 1px solid var(--border-color);
    box-shadow: var(--neu-raised-sm);
    color: var(--color-accent);
    font-weight: 700;
    font-size: 0.8rem;
    cursor: pointer;
  }

  @media (max-width: 640px) {
    .vu-columns-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
    .vu-tube-stage {
      height: 105px;
    }
    .vu-col-value {
      font-size: 1.06rem;
    }
  }
</style>

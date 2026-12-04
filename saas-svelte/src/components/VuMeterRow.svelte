<script>
  /**
   * Vumètre Neumorphique Cliquable (Console Tito)
   * Remplace les cartes KPI classiques par un instrument tactile lisible et vivant :
   * - Titre + pastille icône à gauche
   * - Jauge vumètre horizontale creusée (inset) animée au centre
   * - Gros chiffre en police Fredoka à droite
   * - Clic sur la ligne -> déplie le panneau de détail (explication Tito + opérations + action)
   */

  /**
   * @type {{
   *   label: string,
   *   value: string | number,
   *   pct?: number,
   *   subtext?: string,
   *   guideTip?: string,
   *   accent?: 'indigo' | 'emerald' | 'coral' | 'amber',
   *   icon?: string,
   *   actionLabel?: string,
   *   onAction?: (() => void) | null,
   *   recentItems?: Array<{ date?: string, label: string, amount: string }>,
   * }}
   */
  let {
    label,
    value,
    pct = 0,
    subtext = '',
    guideTip = '',
    accent = 'indigo',
    icon = 'fa-chart-simple',
    actionLabel = '',
    onAction = null,
    recentItems = []
  } = $props();

  let expanded = $state(false);

  const ACCENTS = {
    indigo: {
      gradient: 'linear-gradient(90deg, #6366f1 0%, #8b5cf6 100%)',
      color: '#6366f1',
      glow: 'rgba(99, 102, 241, 0.28)'
    },
    emerald: {
      gradient: 'linear-gradient(90deg, #10b981 0%, #34d399 100%)',
      color: '#10b981',
      glow: 'rgba(16, 185, 129, 0.28)'
    },
    coral: {
      gradient: 'linear-gradient(90deg, #f59e0b 0%, #f97316 100%)',
      color: '#f59e0b',
      glow: 'rgba(245, 158, 11, 0.28)'
    },
    amber: {
      gradient: 'linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%)',
      color: '#d97706',
      glow: 'rgba(245, 158, 11, 0.25)'
    }
  };

  let theme = $derived(ACCENTS[accent] || ACCENTS.indigo);
  let safePct = $derived(Math.min(100, Math.max(0, Math.round(pct || 0))));
  let valueKey = $derived(String(value));
</script>

<div class="vu-row-shell {expanded ? 'expanded' : ''}">
  <button
    type="button"
    class="vu-row-btn"
    onclick={() => { expanded = !expanded; }}
    aria-expanded={expanded}
    title="Cliquer pour voir le détail"
  >
    <!-- GAUCHE : ICÔNE + TITRE -->
    <div class="vu-left">
      <div class="neu-icon-well" style="color: {theme.color};">
        <i class="fa-solid {icon}"></i>
      </div>
      <div class="vu-title-col">
        <span class="vu-label">{label}</span>
        {#if subtext}
          <span class="vu-subtext">{subtext}</span>
        {/if}
      </div>
    </div>

    <!-- CENTRE : VUMÈTRE NEUMORPHIQUE CREUSÉ -->
    <div class="vu-center">
      <div class="vu-track">
        <div
          class="vu-fill"
          style="width: {safePct}%; background: {theme.gradient}; box-shadow: 0 0 10px {theme.glow};"
        ></div>
      </div>
      <div class="vu-ticks" aria-hidden="true">
        <span></span><span></span><span></span><span></span><span></span>
      </div>
    </div>

    <!-- DROITE : CHIFFRE FREDOKA + CHEVRON -->
    <div class="vu-right">
      {#key valueKey}
        <span
          class="vu-value tito-num tito-num-pop"
          style="color: {accent === 'emerald' ? 'var(--color-success)' : 'var(--text-main)'};"
        >
          {value}
        </span>
      {/key}
      <span class="vu-chevron {expanded ? 'open' : ''}">
        <i class="fa-solid fa-chevron-down"></i>
      </span>
    </div>
  </button>

  <!-- TIROIR DE DÉTAIL AU CLIC -->
  {#if expanded}
    <div class="vu-detail-drawer">
      {#if guideTip}
        <div class="vu-guide-note">
          <span class="vu-guide-dot"></span>
          <span><strong>Tito explique :</strong> {guideTip}</span>
        </div>
      {/if}

      {#if recentItems && recentItems.length > 0}
        <div class="vu-items-list">
          {#each recentItems.slice(0, 5) as item}
            <div class="vu-item-line">
              <span class="vu-item-date">{item.date || ''}</span>
              <span class="vu-item-label">{item.label}</span>
              <span class="vu-item-amount tito-num">{item.amount}</span>
            </div>
          {/each}
        </div>
      {:else}
        <div class="vu-empty-note">Aucune opération enregistrée dans ce compteur pour le moment.</div>
      {/if}

      {#if actionLabel && onAction}
        <div class="vu-detail-actions">
          <button
            type="button"
            class="vu-action-btn"
            onclick={(e) => { e.stopPropagation(); onAction(); }}
          >
            {actionLabel}
            <i class="fa-solid fa-arrow-right" style="font-size: 0.72rem;"></i>
          </button>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .vu-row-shell {
    border-radius: 20px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    box-shadow: var(--neu-raised-sm);
    overflow: hidden;
    transition: box-shadow 0.2s ease, transform 0.16s ease, border-color 0.18s ease;
  }

  .vu-row-shell:hover {
    box-shadow: var(--neu-raised);
    border-color: var(--border-hover);
  }

  .vu-row-shell.expanded {
    border-color: rgba(99, 102, 241, 0.35);
    box-shadow: var(--neu-raised);
  }

  .vu-row-btn {
    width: 100%;
    border: none;
    background: transparent;
    padding: 16px 20px;
    display: grid;
    grid-template-columns: minmax(190px, 1.15fr) minmax(160px, 1.4fr) auto;
    align-items: center;
    gap: 20px;
    cursor: pointer;
    text-align: left;
  }

  .vu-left {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .vu-title-col {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .vu-label {
    font-family: var(--font-title);
    font-size: 0.96rem;
    font-weight: 800;
    color: var(--text-main);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .vu-subtext {
    font-size: 0.74rem;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .vu-center {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .vu-track {
    width: 100%;
    height: 16px;
    border-radius: 999px;
    background: var(--neu-well);
    box-shadow: var(--neu-inset);
    padding: 3px;
    box-sizing: border-box;
    overflow: hidden;
  }

  .vu-fill {
    height: 100%;
    min-width: 6px;
    border-radius: 999px;
    transition: width 0.65s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .vu-ticks {
    display: flex;
    justify-content: space-between;
    padding: 0 6px;
  }

  .vu-ticks span {
    width: 2px;
    height: 4px;
    border-radius: 2px;
    background: var(--text-light);
    opacity: 0.35;
  }

  .vu-right {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 14px;
    min-width: 135px;
  }

  .vu-value {
    font-size: 1.42rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .vu-chevron {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--bg-container);
    box-shadow: var(--neu-raised-sm);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.7rem;
    color: var(--text-muted);
    transition: transform 0.2s ease, color 0.15s ease;
    flex-shrink: 0;
  }

  .vu-chevron.open {
    transform: rotate(180deg);
    color: var(--color-accent);
    box-shadow: var(--neu-inset);
  }

  /* TIROIR DÉTAIL */
  .vu-detail-drawer {
    padding: 14px 20px 18px 20px;
    border-top: 1px solid var(--border-subtle);
    background: var(--bg-container);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .vu-guide-note {
    display: flex;
    align-items: center;
    gap: 9px;
    font-size: 0.82rem;
    color: var(--text-secondary);
    background: var(--bg-card);
    padding: 10px 14px;
    border-radius: 12px;
    box-shadow: var(--neu-inset);
  }

  .vu-guide-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #ef4444;
    flex-shrink: 0;
  }

  .vu-items-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .vu-item-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px;
    border-radius: 10px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    font-size: 0.82rem;
  }

  .vu-item-date {
    color: var(--text-muted);
    font-size: 0.75rem;
    flex-shrink: 0;
  }

  .vu-item-label {
    flex: 1;
    color: var(--text-main);
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .vu-item-amount {
    font-weight: 600;
    color: var(--text-main);
    white-space: nowrap;
  }

  .vu-empty-note {
    font-size: 0.8rem;
    color: var(--text-muted);
    font-style: italic;
  }

  .vu-detail-actions {
    display: flex;
    justify-content: flex-end;
  }

  .vu-action-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 8px 14px;
    border-radius: 12px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    box-shadow: var(--neu-raised-sm);
    color: var(--color-accent);
    font-weight: 700;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .vu-action-btn:hover {
    border-color: var(--border-hover);
  }

  @media (max-width: 768px) {
    .vu-row-btn {
      grid-template-columns: 1fr auto;
      gap: 12px;
      padding: 14px 16px;
    }
    .vu-center {
      grid-column: 1 / -1;
      order: 3;
    }
    .vu-right {
      min-width: auto;
    }
    .vu-value {
      font-size: 1.22rem;
    }
  }
</style>

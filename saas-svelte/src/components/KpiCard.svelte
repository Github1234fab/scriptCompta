<script>
  import InfoTip from './InfoTip.svelte';

  /**
   * @type {{
   *   label: string,
   *   value: string | number,
   *   subtext?: string,
   *   bgColor?: string,
   *   borderColor?: string,
   *   textColor?: string,
   *   subtextColor?: string,
   *   progressBarPct?: number | null,
   *   ringPct?: number | null,
   *   accent?: 'indigo' | 'emerald' | 'coral' | 'amber' | 'auto',
   *   icon?: string,
   *   actionLabel?: string,
   *   onAction?: (() => void) | null,
   *   infoTip?: string,
   *   mobileLabel?: string
   * }}
   */
  let {
    label,
    value,
    subtext = '',
    bgColor = 'var(--bg-card, #f6f9fd)',
    borderColor = 'var(--border-color, rgba(255,255,255,0.88))',
    textColor = 'var(--text-main, #0f172a)',
    subtextColor = 'var(--text-muted, #64748b)',
    progressBarPct = null,
    ringPct = null,
    accent = 'auto',
    icon = '',
    actionLabel = '',
    onAction = null,
    infoTip = '',
    mobileLabel = ''
  } = $props();

  // Détection sémantique douce et sobre (sans fête à la couleur)
  let resolvedAccent = $derived.by(() => {
    if (accent && accent !== 'auto') return accent;
    const l = (label || '').toLowerCase();
    if (l.includes('recette') || l.includes('honoraire') || l.includes('loyer') || l.includes('appel') || l.includes('cotisation') || l.includes('chiffre')) {
      return 'emerald';
    }
    if (l.includes('frais') || l.includes('charge') || l.includes('dépense')) {
      return 'coral';
    }
    if (l.includes('justificatif') || l.includes('pièce') || l.includes('sérénité')) {
      return 'indigo';
    }
    return 'indigo';
  });

  let resolvedIcon = $derived.by(() => {
    if (icon) return icon;
    const l = (label || '').toLowerCase();
    if (l.includes('trésorerie')) return 'fa-wallet';
    if (l.includes('recette') || l.includes('honoraire') || l.includes('loyer') || l.includes('appel') || l.includes('chiffre')) return 'fa-arrow-trend-up';
    if (l.includes('frais') || l.includes('charge') || l.includes('dépense')) return 'fa-receipt';
    if (l.includes('bénéfice') || l.includes('résultat') || l.includes('revenu') || l.includes('solde')) return 'fa-scale-balanced';
    if (l.includes('justificatif') || l.includes('pièce')) return 'fa-paperclip';
    if (l.includes('sérénité') || l.includes('progression')) return 'fa-sparkles';
    return 'fa-chart-simple';
  });

  const PALETTE = {
    indigo: {
      stroke: '#6366f1',
      gradient: 'linear-gradient(90deg, #6366f1 0%, #8b5cf6 100%)',
      iconColor: '#6366f1',
      valueTint: 'var(--text-main, #0f172a)'
    },
    emerald: {
      stroke: '#10b981',
      gradient: 'linear-gradient(90deg, #10b981 0%, #34d399 100%)',
      iconColor: '#10b981',
      valueTint: 'var(--color-success, #059669)'
    },
    coral: {
      stroke: '#f59e0b',
      gradient: 'linear-gradient(90deg, #f59e0b 0%, #f97316 100%)',
      iconColor: '#f59e0b',
      valueTint: 'var(--text-main, #0f172a)'
    },
    amber: {
      stroke: '#f59e0b',
      gradient: 'linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%)',
      iconColor: '#d97706',
      valueTint: 'var(--text-main, #0f172a)'
    }
  };

  let theme = $derived(PALETTE[resolvedAccent] || PALETTE.indigo);

  // Calcul géométrique de l'anneau circulaire sculpté (SVG)
  const RING_R = 23;
  const RING_CIRC = 2 * Math.PI * RING_R;
  let safeRingPct = $derived(
    ringPct !== null && ringPct !== undefined ? Math.min(100, Math.max(0, Math.round(ringPct))) : null
  );
  let ringOffset = $derived(
    safeRingPct !== null ? RING_CIRC * (1 - safeRingPct / 100) : RING_CIRC
  );

  // Valeur clé pour déclencher le micro-pop à chaque changement de chiffre
  let valueKey = $derived(String(value));
</script>

<div
  class="kpi-card neu-kpi-card"
  style="background: {bgColor}; border: 1px solid {borderColor};"
>
  <div class="kpi-card-top">
    <div style="min-width: 0; flex: 1;">
      <h3 class="kpi-card-title" style="color: {textColor};">
        {#if mobileLabel}
          <span class="label-desktop">{label}</span>
          <span class="label-mobile">{mobileLabel}</span>
        {:else}
          <span>{label}</span>
        {/if}
        {#if infoTip}
          <span class="infotip-desktop"><InfoTip text={infoTip} /></span>
        {/if}
      </h3>

      {#if subtext}
        <span class="kpi-card-subtext" style="color: {subtextColor};">
          {subtext}
        </span>
      {/if}

      {#if actionLabel && onAction}
        <div style="margin-top: 8px;">
          <button
            type="button"
            onclick={onAction}
            class="kpi-card-action-btn"
          >
            {#if actionLabel.toLowerCase().includes('définir')}
              <i class="fa-solid fa-plus" style="font-size: 0.65rem;"></i>
            {:else}
              <i class="fa-solid fa-pen" style="font-size: 0.65rem;"></i>
            {/if}
            {actionLabel}
          </button>
        </div>
      {/if}
    </div>

    {#if safeRingPct !== null}
      <!-- ANNEAU CIRCULAIRE SCULPTÉ (STYLE SOFT NEUMORPHISM) -->
      <div class="neu-ring-wrap" title={`${safeRingPct}%`}>
        <svg class="neu-ring-svg" viewBox="0 0 60 60" aria-hidden="true">
          <circle
            class="neu-ring-track"
            cx="30"
            cy="30"
            r={RING_R}
            fill="none"
            stroke-width="6"
          />
          <circle
            class="neu-ring-progress"
            cx="30"
            cy="30"
            r={RING_R}
            fill="none"
            stroke={theme.stroke}
            stroke-width="6"
            stroke-linecap="round"
            stroke-dasharray={RING_CIRC}
            stroke-dashoffset={ringOffset}
            transform="rotate(-90 30 30)"
          />
        </svg>
        <span class="neu-ring-label tito-num">{safeRingPct}%</span>
      </div>
    {:else}
      <div class="neu-icon-well" style="color: {theme.iconColor};" aria-hidden="true">
        <i class="fa-solid {resolvedIcon}"></i>
      </div>
    {/if}
  </div>

  <!-- VALEUR CHIFFRÉE (FONT FREDOKA LUDIQUE + VUMÈTRE SCULPTÉ OPTIONNEL) -->
  <div class="kpi-card-bottom">
    {#key valueKey}
      <span
        class="kpi-card-value tito-num tito-num-pop"
        style="color: {resolvedAccent === 'emerald' ? theme.valueTint : textColor};"
      >
        {value}
      </span>
    {/key}

    {#if progressBarPct !== null && progressBarPct !== undefined}
      <div class="neu-vu-track" style="margin-top: 8px;">
        <div
          class="neu-vu-fill"
          style="width: {Math.min(100, Math.max(0, progressBarPct))}%; background: {theme.gradient};"
        ></div>
      </div>
    {/if}
  </div>
</div>

<style>
  .neu-kpi-card {
    border-radius: 20px;
    padding: 18px 20px;
    box-shadow: var(--neu-raised-sm);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 14px;
    min-height: 112px;
    transition: transform 0.18s ease, box-shadow 0.22s ease;
  }

  .neu-kpi-card:hover {
    transform: translateY(-2px);
    box-shadow: var(--neu-raised);
  }

  .kpi-card-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .kpi-card-title {
    margin: 0 0 4px 0;
    font-size: 0.94rem;
    font-weight: 700;
    font-family: var(--font-title);
    letter-spacing: -0.01em;
    line-height: 1.25;
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .kpi-card-subtext {
    font-size: 0.75rem;
    font-weight: 500;
    display: inline-block;
    line-height: 1.35;
  }

  .kpi-card-action-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--color-accent, #6366f1);
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    box-shadow: var(--neu-raised-sm);
    border-radius: 999px;
    padding: 4px 10px;
    cursor: pointer;
  }

  .kpi-card-action-btn:hover {
    border-color: var(--border-hover);
  }

  .kpi-card-action-btn:active {
    box-shadow: var(--neu-inset);
  }

  .kpi-card-bottom {
    display: flex;
    flex-direction: column;
  }

  .kpi-card-value {
    display: block;
    font-size: 1.48rem;
    font-weight: 600;
    font-family: var(--font-numeric, 'Fredoka', 'Outfit', sans-serif);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    line-height: 1.15;
    white-space: nowrap;
  }

  /* Anneau circulaire sculpté */
  .neu-ring-wrap {
    position: relative;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .neu-ring-svg {
    width: 52px;
    height: 52px;
  }

  .neu-ring-track {
    stroke: var(--neu-well, #e6ecf5);
  }

  .neu-ring-progress {
    transition: stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .neu-ring-label {
    position: absolute;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--text-main);
  }

  .label-mobile {
    display: none;
  }
  .label-desktop {
    display: inline;
  }
  .infotip-desktop {
    display: inline-flex;
  }

  @media (max-width: 768px) {
    .label-mobile {
      display: inline !important;
    }
    .label-desktop {
      display: none !important;
    }
    .infotip-desktop {
      display: none !important;
    }
    .neu-kpi-card {
      padding: 15px 16px !important;
      min-height: 92px !important;
      gap: 10px !important;
      border-radius: 16px !important;
    }
    .kpi-card-title {
      font-size: 0.86rem !important;
    }
    .kpi-card-subtext {
      font-size: 0.72rem !important;
    }
    .kpi-card-value {
      font-size: 1.24rem !important;
    }
    .neu-ring-wrap {
      width: 46px;
      height: 46px;
    }
    .neu-ring-svg {
      width: 42px;
      height: 42px;
    }
  }
</style>

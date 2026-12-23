<script>
  import { onMount } from 'svelte';
  import {
    activeView,
    activeEntityId,
    entities,
    transactions,
    initialBankBalance,
    titoGuideEnabled,
    categorizeSearchJump,
    titoLiveStatus,
    activeGestionSubTab,
    titoNotifications,
    markTitoNotificationsRead,
    dismissTitoNotification,
    clearTitoNotifications
  } from '../lib/store.js';
  import { Categorizer } from '../lib/categorizer.js';

  let dismissedForView = $state('');
  let mobileOpenForView = $state('');
  let isMobile = $state(typeof window !== 'undefined' ? window.innerWidth <= 768 : false);
  let showDeepDiag = $state(false);
  let showDuplicatesList = $state(false);
  let notifOpen = $state(false); // Panneau Tito agrandi (sinon semi-ouvert)
  let showOpacitySlider = $state(false);
  const OPACITY_KEY = 'tito_panel_opacity';
  let panelOpacity = $state((() => {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(OPACITY_KEY) : null;
      const v = raw ? parseFloat(raw) : 1;
      return Number.isFinite(v) ? Math.min(1, Math.max(0.35, v)) : 1;
    } catch {
      return 1;
    }
  })());

  $effect(() => {
    try {
      localStorage.setItem(OPACITY_KEY, String(panelOpacity));
    } catch {
      /* stockage indisponible : l'opacité reste pour la session */
    }
  });

  onMount(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const update = () => (isMobile = mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  });

  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0]);
  let accountingModel = $derived(activeEntity?.model || 'micro');

  let activeTx = $derived(
    $transactions.filter((/** @type {any} */ t) => !t.entityId || t.entityId === $activeEntityId)
  );

  let pendingCount = $derived(
    activeTx.filter(
      (/** @type {any} */ t) =>
        t.compteAttribué === '699' || t.statut === 'non_attribue' || t.statut === 'suggere'
    ).length
  );

  // Analyse financière intelligente en direct
  let insights = $derived.by(() => {
    const recettes = activeTx
      .filter((/** @type {any} */ t) => String(t.compteAttribué || '').startsWith('7'))
      .reduce((acc, /** @type {any} */ t) => acc + (Number(t.credit) || 0) - (Number(t.debit) || 0), 0);

    const chargesTx = activeTx.filter((/** @type {any} */ t) => {
      const c = String(t.compteAttribué || '');
      return c.startsWith('6') && c !== '699';
    });
    const charges = chargesTx.reduce((acc, /** @type {any} */ t) => acc + (Number(t.debit) || 0) - (Number(t.credit) || 0), 0);
    const resultat = recettes - charges;

    // Top poste de dépense
    /** @type {Record<string, number>} */
    const byCat = {};
    for (const t of chargesTx) {
      const code = String(t.compteAttribué || '');
      const amt = (Number(t.debit) || 0) - (Number(t.credit) || 0);
      if (amt > 0) byCat[code] = (byCat[code] || 0) + amt;
    }
    let topCode = '';
    let topAmt = 0;
    for (const [code, amt] of Object.entries(byCat)) {
      if (amt > topAmt) {
        topAmt = amt;
        topCode = code;
      }
    }
    const topLabel = topCode ? Categorizer.obtenirLibelleCompte(topCode) : '';
    const topPct = charges > 0 ? Math.round((topAmt / charges) * 100) : 0;

    // Détection rapide de doublons potentiels (même date + même montant débit > 5 €)
    const seen = new Map();
    /** @type {Array<{ date: string, label: string, amount: number }>} */
    const duplicates = [];
    for (const t of activeTx) {
      const d = Number(t.debit) || 0;
      if (d <= 5) continue;
      const dateStr = String(t.date || '').slice(0, 10);
      const key = `${dateStr}_${d.toFixed(2)}`;
      if (seen.has(key)) {
        duplicates.push({
          date: dateStr,
          label: String(t.libelle || 'Opération').slice(0, 34),
          amount: d
        });
      } else {
        seen.set(key, true);
      }
    }
    const duplicateCount = duplicates.length;

    // Proximité seuil TVA micro
    let tvaPct = 0;
    if (accountingModel === 'micro') {
      const k = activeEntity?.microActivity || activeEntity?.microRegime || 'services_bic';
      const seuil = k === 'vente_bic' ? 85000 : 37500;
      tvaPct = seuil > 0 ? Math.round((Math.max(0, recettes) / seuil) * 100) : 0;
    }

    const banque =
      (Number($initialBankBalance) || 0) +
      activeTx.reduce((acc, /** @type {any} */ t) => acc + (Number(t.credit) || 0) - (Number(t.debit) || 0), 0);

    return { recettes, charges, resultat, banque, topLabel, topAmt, topPct, duplicateCount, duplicates, tvaPct };
  });

  // Notifications (ex-toast) : tout arrive ici, en pastilles colorées
  let notifications = $derived($titoNotifications);
  let unreadCount = $derived(notifications.filter((n) => !n.read).length);
  let hasAlert = $derived(insights.duplicateCount > 0);

  /** @param {string} t */
  function notifIcon(t) {
    return t === 'success'
      ? 'fa-circle-check'
      : t === 'error'
        ? 'fa-circle-exclamation'
        : t === 'warning'
          ? 'fa-triangle-exclamation'
          : 'fa-circle-info';
  }

  /** @param {Event} e */
  function onOpacityInput(e) {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const v = Number(input?.value || 100) / 100;
    panelOpacity = Math.min(1, Math.max(0.35, v));
  }

  /** @param {number} ts */
  function notifTime(ts) {
    try {
      return new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  /** @param {{ date: string, label: string, amount: number }} dup */
  function jumpToDuplicate(dup) {
    const cleanWord = dup.label.trim().split(/\s+/).slice(0, 2).join(' ');
    categorizeSearchJump.set(cleanWord || dup.label);
    activeView.set('categorize');
  }

  /** @param {number} n @param {boolean} [sign] */
  function fmtEur(n, sign = false) {
    const s = sign && n > 0 ? '+' : '';
    return s + n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' €';
  }

  let contextKey = $derived(
    $activeView === 'activity' || $activeView === 'workspace_asso'
      ? `${$activeView}:${$activeGestionSubTab}`
      : $activeView
  );

  // Réouvrir la bulle automatiquement sur desktop (et la replier sur mobile) quand on change d'écran ou d'onglet Gestion
  $effect(() => {
    if (contextKey) {
      if (dismissedForView && dismissedForView !== contextKey) {
        dismissedForView = '';
      }
      if (mobileOpenForView && mobileOpenForView !== contextKey) {
        mobileOpenForView = '';
      }
      showDeepDiag = false;
    }
  });

  let manualOpen = $state(false);

  // Guide actif : la bulle suit la logique par écran. Guide coupé : seul l'avatar (notifications) reste, ouvert à la demande.
  let isBubbleOpen = $derived(
    $titoGuideEnabled
      ? (isMobile ? mobileOpenForView === contextKey : dismissedForView !== contextKey)
      : manualOpen
  );

  function toggleBubble() {
    if (!$titoGuideEnabled) {
      manualOpen = !manualOpen;
      return;
    }
    if (isMobile) {
      mobileOpenForView = isBubbleOpen ? '' : contextKey;
    } else {
      dismissedForView = isBubbleOpen ? contextKey : '';
    }
  }

  function closeBubble() {
    if (!$titoGuideEnabled) {
      manualOpen = false;
      return;
    }
    if (isMobile) {
      mobileOpenForView = '';
    } else {
      dismissedForView = contextKey;
    }
  }

  // À l'ouverture du panneau, les notifications sont considérées comme lues
  $effect(() => {
    if (isBubbleOpen && unreadCount > 0) {
      markTitoNotificationsRead();
    }
  });

  let guide = $derived.by(() => {
    const view = $activeView;
    if (view === 'home') {
      return {
        title: 'Bonjour, je suis Tito !',
        text: 'Choisissez une action pour commencer : importer un relevé bancaire, consulter votre tableau de bord ou exporter vos documents.',
        ctaLabel: pendingCount > 0 ? `Classer ${pendingCount} opération${pendingCount > 1 ? 's' : ''}` : null,
        ctaView: 'categorize',
        hasDiag: false
      };
    }
    if (view === 'dashboard') {
      let summary = '';
      if (activeTx.length === 0) {
        summary = `Bienvenue sur ${activeEntity?.name || 'votre espace'}. Importez votre premier relevé CSV pour que j’analyse automatiquement votre santé financière.`;
      } else {
        const resTxt =
          insights.resultat >= 0
            ? `Votre résultat est positif (${fmtEur(insights.resultat, true)})`
            : `Vos dépenses dépassent vos recettes de ${fmtEur(Math.abs(insights.resultat))}`;
        const topTxt = insights.topLabel
          ? ` Votre premier poste de dépense est « ${insights.topLabel} » (${insights.topPct} %).`
          : '';
        const tvaTxt =
          accountingModel === 'micro' && insights.tvaPct >= 75
            ? ` Attention : vous êtes à ${insights.tvaPct} % du seuil de TVA.`
            : '';
        summary = `${resTxt}.${topTxt}${tvaTxt}`;
      }
      return {
        title: 'Diagnostic Tito en direct',
        text: summary,
        ctaLabel: pendingCount > 0 ? `Classer ${pendingCount} opération${pendingCount > 1 ? 's' : ''}` : null,
        ctaView: 'categorize',
        hasDiag: activeTx.length > 0
      };
    }
    if (view === 'operations') {
      return {
        title: 'Vos opérations classées',
        text: pendingCount > 0
          ? `Retrouvez ici toutes vos opérations classées : filtrez par compte, recherchez, ou modifiez une ventilation. Il reste ${pendingCount} opération${pendingCount > 1 ? 's' : ''} à classer.`
          : 'Retrouvez ici toutes vos opérations classées : filtrez par compte, recherchez, ou modifiez une ventilation.',
        ctaLabel: pendingCount > 0 ? `Classer ${pendingCount} opération${pendingCount > 1 ? 's' : ''}` : null,
        ctaView: 'categorize',
        hasDiag: false
      };
    }
    if (view === 'categorize' || view === 'import' || view === 'justificatifs' || view === 'pieces') {
      const dupHint =
        insights.duplicateCount > 0
          ? ` J’ai aussi repéré ${insights.duplicateCount} doublon${insights.duplicateCount > 1 ? 's' : ''} potentiel${insights.duplicateCount > 1 ? 's' : ''} (même date et même montant).`
          : '';
      return {
        title: 'Import & attribution',
        text: pendingCount > 0
          ? `Validez mes propositions ou classez les opérations restantes. Plus vous validez, plus j’apprends vos habitudes.${dupHint}`
          : `Bravo, toutes vos opérations sont classées ! Vous pouvez importer un nouveau relevé CSV à tout moment.${dupHint}`,
        ctaLabel: pendingCount === 0 ? 'Voir mes documents' : null,
        ctaView: 'books',
        hasDiag: false
      };
    }
    if (view === 'activity' || view === 'workspace_asso' || view === 'members' || view === 'sales' || view === 'donations') {
      const sub = view === 'members' || view === 'sales' || view === 'donations' ? view : $activeGestionSubTab;

      if (sub === 'members') {
        return {
          title: 'Adhésions & activités',
          text: "Pointez vos adhésions (756) et activités (706) : « Importer adhérents / tarifs » attend un fichier à 2 colonnes (Nom ; Tarif).",
          ctaLabel: null,
          ctaView: null,
          hasDiag: false
        };
      }
      if (sub === 'donations') {
        return {
          title: 'Dons & mécénat',
          text: 'Générez un reçu fiscal (Cerfa) en un clic pour chaque donateur.',
          ctaLabel: null,
          ctaView: null,
          hasDiag: false
        };
      }
      if (sub === 'sales') {
        return {
          title: 'Ventes & manifestations',
          text: "Créez un dossier avec le bouton +, ajoutez ou importez vos ventes, puis rapprochez-les de votre relevé bancaire.",
          ctaLabel: null,
          ctaView: null,
          hasDiag: false
        };
      }
      if (sub === 'ca') {
        return {
          title: "Chiffre d'affaires & URSSAF",
          text: 'Sélectionnez votre régime pour estimer instantanément vos cotisations URSSAF et suivre vos plafonds de CA et de franchise TVA.',
          ctaLabel: null,
          ctaView: null,
          hasDiag: false
        };
      }
      if (sub === 'recettes') {
        return {
          title: 'Livre des recettes',
          text: 'Consultez toutes vos recettes encaissées et attribuées, classées chronologiquement pour votre déclaration.',
          ctaLabel: null,
          ctaView: null,
          hasDiag: false
        };
      }
      if (sub === 'achats') {
        return {
          title: 'Registre des achats',
          text: "Retrouvez l'ensemble de vos dépenses professionnelles attribuées pour suivre votre trésorerie réelle.",
          ctaLabel: null,
          ctaView: null,
          hasDiag: false
        };
      }
      if (sub === 'tresorerie') {
        return {
          title: 'Trésorerie & Prévisionnel',
          text: "Visualisez l'évolution de votre trésorerie et anticipez vos prochains encaissements et décaissements.",
          ctaLabel: null,
          ctaView: null,
          hasDiag: false
        };
      }
      if (sub === 'echeances') {
        return {
          title: 'TVA & Échéances',
          text: 'Gardez un œil sur vos prochaines échéances fiscales et sociales pour ne rien manquer.',
          ctaLabel: null,
          ctaView: null,
          hasDiag: false
        };
      }
      if (sub === 'pieces') {
        return {
          title: 'Pièces manquantes',
          text: "Repérez en un coup d'œil les opérations qui attendent encore leur justificatif.",
          ctaLabel: null,
          ctaView: null,
          hasDiag: false
        };
      }
      return {
        title: 'Espace Gestion',
        text: 'Pilotez ici votre activité en temps réel à partir de vos opérations déjà classées.',
        ctaLabel: null,
        ctaView: null,
        hasDiag: false
      };
    }
    if (view === 'books' || view === 'recettes') {
      return {
        title: 'Vos documents & exports',
        text: 'Sélectionnez votre exercice en haut, puis visualisez ou exportez vos documents comptables prêts à être transmis.',
        ctaLabel: null,
        ctaView: null,
        hasDiag: false
      };
    }
    return {
      title: 'Tito vous accompagne',
      text: 'Naviguez librement depuis la barre en haut : vos chiffres se mettent à jour automatiquement.',
      ctaLabel: null,
      ctaView: null,
      hasDiag: false
    };
  });
</script>

{#if $titoGuideEnabled || unreadCount > 0 || hasAlert}
  <aside class="tito-companion" aria-label="Guide Tito">
    {#if isBubbleOpen}
      <div class="tito-bubble" class:is-large={notifOpen} style="opacity: {panelOpacity};">
        <div class="tito-bubble-head">
          <div style="display: flex; flex-direction: column; gap: 2px; min-width: 0;">
            <span class="tito-bubble-role">Tito · {$titoGuideEnabled ? 'guide & notifications' : 'notifications'}</span>
            <span class="tito-bubble-title">
              {#if $titoLiveStatus?.busy}
                <i class="fa-solid fa-circle-notch fa-spin" style="margin-right: 6px; color: var(--color-accent, #4f46e5);"></i>
              {/if}
              {$titoLiveStatus?.title || ($titoGuideEnabled ? guide.title : 'Notifications Tito')}
            </span>
          </div>
          <div class="tito-bubble-tools">
            <button
              type="button"
              class="tito-bubble-tool"
              onclick={() => (showOpacitySlider = !showOpacitySlider)}
              aria-pressed={showOpacitySlider}
              title="Régler l'opacité du panneau"
              aria-label="Régler l'opacité du panneau"
            >
              <i class="fa-solid fa-circle-half-stroke"></i>
            </button>
            <button
              type="button"
              class="tito-bubble-tool"
              onclick={() => (notifOpen = !notifOpen)}
              title={notifOpen ? 'Réduire le panneau' : 'Agrandir le panneau'}
              aria-label={notifOpen ? 'Réduire le panneau' : 'Agrandir le panneau'}
            >
              <i class="fa-solid {notifOpen ? 'fa-compress' : 'fa-expand'}"></i>
            </button>
            <button
              type="button"
              class="tito-bubble-close"
              onclick={closeBubble}
              title="Réduire la bulle"
              aria-label="Réduire la bulle"
            >
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        </div>

        {#if showOpacitySlider}
          <div class="tito-opacity-row">
            <i class="fa-solid fa-circle-half-stroke" aria-hidden="true"></i>
            <input
              type="range"
              min="35"
              max="100"
              step="5"
              value={Math.round(panelOpacity * 100)}
              style="--pct: {Math.round(panelOpacity * 100)}%;"
              oninput={onOpacityInput}
              aria-label="Opacité du panneau Tito"
            />
            <span class="tito-num">{Math.round(panelOpacity * 100)}%</span>
          </div>
        {/if}

        {#if notifications.length > 0}
          <div class="tito-notifs" class:is-large={notifOpen}>
            {#each (notifOpen ? notifications : notifications.slice(0, 4)) as n (n.id)}
              <div class="tito-notif {n.type}">
                <i class="fa-solid {notifIcon(n.type)}" aria-hidden="true"></i>
                <span class="tito-notif-text">{n.text}</span>
                <span class="tito-notif-time">{notifTime(n.ts)}</span>
                <button
                  type="button"
                  class="tito-notif-x"
                  onclick={() => dismissTitoNotification(n.id)}
                  title="Masquer cette notification"
                  aria-label="Masquer cette notification"
                >
                  <i class="fa-solid fa-xmark"></i>
                </button>
              </div>
            {/each}
            {#if !notifOpen && notifications.length > 4}
              <button type="button" class="tito-notif-more" onclick={() => (notifOpen = true)}>
                Voir les {notifications.length} notifications
              </button>
            {/if}
            {#if notifOpen && notifications.length > 1}
              <button type="button" class="tito-notif-more" onclick={clearTitoNotifications}>
                Tout effacer
              </button>
            {/if}
          </div>
        {/if}

        {#if $titoGuideEnabled}
          <p class="tito-bubble-text">{$titoLiveStatus?.text || guide.text}</p>
        {/if}

        {#if (guide.hasDiag && showDeepDiag) || ($activeView === 'categorize' && showDuplicatesList)}
          <div class="tito-diag-box">
            {#if guide.hasDiag && showDeepDiag}
              <div class="tito-diag-row">
                <span>Trésorerie banque</span>
                <strong class="tito-num">{fmtEur(insights.banque)}</strong>
              </div>
              {#if insights.topLabel}
                <div class="tito-diag-row">
                  <span>Poste n°1</span>
                  <strong class="tito-num">{fmtEur(insights.topAmt)} ({insights.topPct}%)</strong>
                </div>
              {/if}
            {/if}
            <div class="tito-diag-row">
              <span>Doublons potentiels</span>
              {#if insights.duplicateCount > 0}
                <button
                  type="button"
                  onclick={() => (showDuplicatesList = !showDuplicatesList)}
                  style="background: rgba(217, 119, 6, 0.12); border: none; border-radius: 999px; padding: 2px 8px; color: #d97706; font-weight: 700; font-size: 0.72rem; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;"
                  title="Afficher les doublons détectés"
                >
                  <span class="tito-num">{insights.duplicateCount} détecté{insights.duplicateCount > 1 ? 's' : ''}</span>
                  <i class="fa-solid fa-chevron-{showDuplicatesList ? 'up' : 'down'}" style="font-size: 0.6rem;"></i>
                </button>
              {:else}
                <strong class="tito-num" style="color: #10b981;">Aucun</strong>
              {/if}
            </div>

            {#if showDuplicatesList && insights.duplicates.length > 0}
              <div style="margin-top: 4px; padding-top: 6px; border-top: 1px solid var(--border-container); display: flex; flex-direction: column; gap: 5px; max-height: 120px; overflow-y: auto;">
                {#each insights.duplicates as dup}
                  <button
                    type="button"
                    onclick={() => jumpToDuplicate(dup)}
                    style="display: flex; align-items: center; justify-content: space-between; gap: 6px; background: var(--bg-card); border: none; border-radius: 8px; padding: 5px 8px; cursor: pointer; text-align: left; font-size: 0.7rem; color: var(--text-main);"
                    title="Afficher directement dans Mon relevé"
                  >
                    <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1;">
                      <span style="color: var(--text-muted);">{dup.date}</span> · {dup.label}
                    </span>
                    <strong class="tito-num" style="color: #d97706; flex-shrink: 0;">-{dup.amount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €</strong>
                  </button>
                {/each}
              </div>
            {/if}
          </div>
        {/if}

        {#if $titoGuideEnabled}
        <div class="tito-bubble-foot">
          {#if guide.hasDiag}
            <button
              type="button"
              class="tito-bubble-secondary"
              onclick={() => (showDeepDiag = !showDeepDiag)}
            >
              <i class="fa-solid fa-wand-magic-sparkles" style="font-size: 0.68rem;"></i>
              <span>{showDeepDiag ? 'Masquer détails' : 'Détails IA'}</span>
            </button>
          {:else if $activeView === 'categorize' && insights.duplicateCount > 0}
            <button
              type="button"
              class="tito-bubble-secondary"
              style="color: #d97706;"
              onclick={() => (showDuplicatesList = !showDuplicatesList)}
            >
              <i class="fa-solid fa-copy" style="font-size: 0.68rem;"></i>
              <span>{showDuplicatesList ? 'Masquer doublons' : `Voir ${insights.duplicateCount} doublon${insights.duplicateCount > 1 ? 's' : ''}`}</span>
            </button>
          {/if}
          {#if guide.ctaLabel && guide.ctaView && guide.ctaView !== $activeView}
            <button
              type="button"
              class="tito-bubble-cta"
              onclick={() => activeView.set(guide.ctaView)}
            >
              <span>{guide.ctaLabel}</span>
              <i class="fa-solid fa-arrow-right" style="font-size: 0.68rem;"></i>
            </button>
          {/if}
        </div>
        {/if}
      </div>
    {/if}

    <button
      type="button"
      class="tito-avatar-btn"
      onclick={toggleBubble}
      title={isBubbleOpen ? 'Réduire le guide Tito' : 'Afficher le conseil de Tito'}
      aria-label={isBubbleOpen ? 'Réduire le guide Tito' : 'Afficher le conseil de Tito'}
    >
      <img src="/tito-avatar.jpg" alt="Tito" class="tito-avatar-img" />
      {#if !isBubbleOpen && (unreadCount > 0 || hasAlert)}
        <span
          class="tito-avatar-badge"
          class:is-alert={hasAlert || notifications.some((n) => !n.read && (n.type === 'error' || n.type === 'warning'))}
          aria-hidden="true"
        >
          {#if unreadCount > 0}{unreadCount > 9 ? '9+' : unreadCount}{:else}!{/if}
        </span>
      {/if}
    </button>
  </aside>
{/if}

<style>
  .tito-companion {
    position: fixed;
    bottom: 20px;
    right: 20px;
    z-index: 850;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 10px;
    pointer-events: none;
  }

  .tito-bubble {
    pointer-events: auto;
    width: 420px;
    max-width: calc(100vw - 32px);
    background: var(--bg-modal);
    border: 1.5px solid rgba(99, 102, 241, 0.32);
    border-radius: 20px 20px 6px 20px;
    padding: 18px 22px;
    box-shadow: 0 16px 36px rgba(15, 23, 42, 0.22);
    animation: titoBubbleIn 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  :global([data-theme="dark"]) .tito-bubble {
    border: 1.5px solid rgba(226, 232, 240, 0.35);
    box-shadow:
      0 20px 44px rgba(0, 0, 0, 0.6),
      0 0 0 1px rgba(255, 255, 255, 0.08);
  }

  /* ⚠️ Ne pas mettre `opacity` dans le keyframe « to » : avec fill-mode: both,
     il écraserait définitivement l'opacité réglée par l'utilisateur (style inline). */
  @keyframes titoBubbleIn {
    from {
      opacity: 0;
      transform: translateY(8px) scale(0.96);
    }
    to {
      transform: translateY(0) scale(1);
    }
  }

  .tito-bubble-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }

  .tito-bubble-title {
    font-family: var(--font-title, 'Outfit', sans-serif);
    font-size: 0.86rem;
    font-weight: 800;
    color: var(--text-main);
  }

  /* Rôle de la bulle Tito : guide contextuel (le toast, lui, sert de retour d'action) */
  .tito-bubble-role {
    font-size: 0.6rem;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--color-accent);
  }

  .tito-bubble-close {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: none;
    background: var(--bg-container);
    color: var(--text-muted);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.72rem;
    transition: color 0.15s ease, background-color 0.15s ease;
  }

  .tito-bubble-close:hover {
    color: var(--text-main);
  }

  .tito-bubble-text {
    margin: 0 0 10px 0;
    font-size: 0.78rem;
    line-height: 1.58;
    color: var(--text-muted);
    white-space: pre-line;
  }

  .tito-diag-box {
    background: var(--bg-container);
    box-shadow: var(--neu-inset);
    border-radius: 12px;
    padding: 8px 10px;
    margin-bottom: 10px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .tito-diag-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.73rem;
    color: var(--text-muted);
  }

  .tito-diag-row strong {
    color: var(--text-main);
    font-weight: 700;
  }

  .tito-bubble-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .tito-bubble-secondary {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    border-radius: 999px;
    border: none;
    background: var(--bg-container);
    box-shadow: var(--neu-raised-sm);
    color: var(--color-accent, #6366f1);
    font-family: var(--font-title);
    font-size: 0.72rem;
    font-weight: 700;
    cursor: pointer;
  }

  .tito-bubble-cta {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 11px;
    border-radius: 999px;
    border: none;
    background: linear-gradient(135deg, #6366f1, #4f46e5);
    color: #ffffff;
    font-family: var(--font-title);
    font-size: 0.73rem;
    font-weight: 700;
    cursor: pointer;
    box-shadow: 0 3px 10px rgba(79, 70, 229, 0.28);
    transition: transform 0.15s ease;
  }

  .tito-bubble-cta:hover {
    transform: translateY(-1px);
  }

  /* Panneau agrandi (état « grand ») */
  .tito-bubble.is-large {
    width: 470px;
    max-height: min(72vh, 640px);
    overflow-y: auto;
  }

  .tito-bubble-tools {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .tito-bubble-tool {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: none;
    background: var(--bg-container);
    color: var(--text-muted);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.68rem;
    transition: color 0.15s ease, background-color 0.15s ease;
  }

  .tito-bubble-tool:hover {
    color: var(--text-main);
  }

  .tito-bubble-tool[aria-pressed="true"] {
    color: var(--color-accent);
  }

  /* Curseur d'opacité du panneau */
  .tito-opacity-row {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 10px;
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--text-muted);
  }

  /* Curseur d'opacité : piste et pouce maison pour que le pouce touche
     exactement les bords à 35 % et à 100 % (le range natif est rentré de
     la moitié de la largeur du pouce). */
  .tito-opacity-row input[type="range"] {
    flex: 1;
    min-width: 0;
    height: 20px;
    margin: 0 -7px;
    background: transparent;
    -webkit-appearance: none;
    appearance: none;
    cursor: pointer;
  }

  .tito-opacity-row input[type="range"]::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 999px;
    background: linear-gradient(
      to right,
      var(--color-accent, #4f46e5) 0%,
      var(--color-accent, #4f46e5) var(--pct, 100%),
      var(--bg-container) var(--pct, 100%),
      var(--bg-container) 100%
    );
  }

  .tito-opacity-row input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 14px;
    height: 14px;
    margin-top: -5px;
    border-radius: 50%;
    background: var(--color-accent, #4f46e5);
    border: 2px solid var(--bg-modal);
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.28);
  }

  .tito-opacity-row input[type="range"]::-moz-range-track {
    height: 4px;
    border-radius: 999px;
    background: var(--bg-container);
  }

  .tito-opacity-row input[type="range"]::-moz-range-progress {
    height: 4px;
    border-radius: 999px;
    background: var(--color-accent, #4f46e5);
  }

  .tito-opacity-row input[type="range"]::-moz-range-thumb {
    width: 14px;
    height: 14px;
    border: 2px solid var(--bg-modal);
    border-radius: 50%;
    background: var(--color-accent, #4f46e5);
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.28);
  }

  /* Notifications (ex-toast) en pastilles colorées */
  .tito-notifs {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 10px;
    max-height: 140px;
    overflow-y: auto;
  }

  .tito-notifs.is-large {
    max-height: 320px;
  }

  .tito-notif {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    padding: 6px 8px;
    border-radius: 10px;
    font-size: 0.74rem;
    font-weight: 600;
    line-height: 1.35;
    border: 1px solid transparent;
    background: var(--bg-container);
    color: var(--text-main);
  }

  .tito-notif > i {
    font-size: 0.72rem;
    margin-top: 2px;
    flex-shrink: 0;
  }

  .tito-notif.success {
    background: rgba(16, 185, 129, 0.12);
    border-color: rgba(16, 185, 129, 0.3);
    color: #047857;
  }

  .tito-notif.error {
    background: rgba(239, 68, 68, 0.12);
    border-color: rgba(239, 68, 68, 0.32);
    color: #b91c1c;
  }

  .tito-notif.warning {
    background: rgba(245, 158, 11, 0.14);
    border-color: rgba(245, 158, 11, 0.34);
    color: #b45309;
  }

  .tito-notif.info {
    background: rgba(99, 102, 241, 0.1);
    border-color: rgba(99, 102, 241, 0.28);
    color: #4338ca;
  }

  :global([data-theme="dark"]) .tito-notif.success { color: #6ee7b7; }
  :global([data-theme="dark"]) .tito-notif.error { color: #fca5a5; }
  :global([data-theme="dark"]) .tito-notif.warning { color: #fcd34d; }
  :global([data-theme="dark"]) .tito-notif.info { color: #a5b4fc; }

  .tito-notif-text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .tito-notif-time {
    font-size: 0.62rem;
    font-weight: 600;
    color: var(--text-muted);
    flex-shrink: 0;
    margin-top: 2px;
    opacity: 0.85;
  }

  .tito-notif-x {
    background: transparent;
    border: none;
    color: inherit;
    opacity: 0.55;
    cursor: pointer;
    padding: 0 2px;
    font-size: 0.66rem;
    flex-shrink: 0;
  }

  .tito-notif-x:hover {
    opacity: 1;
  }

  .tito-notif-more {
    background: transparent;
    border: none;
    color: var(--color-accent);
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 0.72rem;
    cursor: pointer;
    padding: 2px 0;
    text-align: left;
  }

  .tito-avatar-btn {
    position: relative;
    pointer-events: auto;
    width: 72px;
    height: 72px;
    padding: 0;
    overflow: visible;
    border-radius: 50%;
    border: 2.5px solid var(--bg-modal);
    background: var(--bg-modal);
    box-shadow:
      var(--neu-raised),
      0 10px 26px rgba(15, 23, 42, 0.2);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease;
  }

  .tito-avatar-img {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
    display: block;
  }

  /* Pastille de l'avatar : nombre de notifications non lues, ou « ! » s'il y a une alerte */
  .tito-avatar-badge {
    position: absolute;
    top: -4px;
    right: -4px;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--color-accent, #4f46e5);
    color: #ffffff;
    font-size: 0.66rem;
    font-weight: 800;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 2px solid var(--bg-modal);
    box-shadow: 0 2px 6px rgba(79, 70, 229, 0.45);
  }

  .tito-avatar-badge.is-alert {
    background: #ef4444;
    box-shadow: 0 2px 6px rgba(239, 68, 68, 0.5);
  }

  .tito-avatar-btn:hover {
    transform: translateY(-2px) scale(1.05);
  }

  @media (max-width: 768px) {
    .tito-companion {
      bottom: 14px;
      right: 14px;
    }
    .tito-avatar-btn {
      width: 50px;
      height: 50px;
    }
  }
</style>

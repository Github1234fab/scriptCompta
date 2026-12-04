<script>
  import { onMount } from 'svelte';
  import { 
    activeView, 
    activeEntityId, 
    entities, 
    showCreateEntityModal, 
    updateActiveEntityId, 
    transactions, 
    isPremium, 
    isAdmin,
    showUpgradeModal, 
    showCancelModal,
    FREE_TIER_MAX_TRANSACTIONS,
    MANAGEMENT_MODELS,
    showToast,
    openHelpGuide,
    openTitoChat,
    openVideoDrawer,
    openDeleteStructureModal,
    isMobileSidebarOpen,
    closeMobileSidebar
  } from '../lib/store.js';
  import { currentUser } from '../lib/auth.js';
  import { updateUserPlan } from '../lib/firestoreService.js';

  /** @type {{ switchView: (view: string) => void, handleResetDb: () => void, startTour?: () => void }} */
  let { switchView, handleResetDb, startTour } = $props();

  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0]);
  let accountingModel = $derived(activeEntity?.model || 'micro');
  let currentModelConfig = $derived(MANAGEMENT_MODELS[accountingModel] || MANAGEMENT_MODELS.micro);

  // Popover switcher d'organisation en haut
  let showOrgDropdown = $state(false);

  let activityLabel = $derived(currentModelConfig?.activityMenu?.label || 'Mon Activité');
  let activityIcon = $derived(currentModelConfig?.activityMenu?.icon || 'fa-briefcase');
  let booksLabel = $derived(currentModelConfig?.booksMenu?.label || 'Documents, Déclarations & Pièces à fournir');
  let booksIcon = $derived(currentModelConfig?.booksMenu?.icon || 'fa-file-invoice');

  let pendingTxBadgeCount = $derived($transactions.filter(
    (/** @type {any} */ t) => (!t.entityId || t.entityId === $activeEntityId) && (t.compteAttribué === '699' || t.statut === 'non_attribue' || t.statut === 'suggere')
  ).length);

  onMount(() => {
    /** @param {any} e */
    function handleDocClick(e) {
      if (!e.target?.closest?.('#org-switcher-container')) {
        showOrgDropdown = false;
      }
    }
    window.addEventListener('click', handleDocClick);
    return () => window.removeEventListener('click', handleDocClick);
  });

  /** @param {string} view */
  function handleNav(view) {
    switchView(view);
    closeMobileSidebar();
  }
</script>

<aside 
  class="app-sidebar {$isMobileSidebarOpen ? 'mobile-open' : ''}" 
  style="background: var(--bg-sidebar); border-right: 1px solid var(--sidebar-border); display: flex; flex-direction: column; width: 250px; min-width: 250px; max-width: 250px; height: 100vh; position: relative; box-sizing: border-box; overflow-x: hidden; flex-shrink: 0; transition: background-color 0.2s ease;"
>
  <!-- SIDEBAR HEADER : LOGO & SWITCHER D'ORGANISATION (HAUT DE SIDEBAR) -->
  <div style="padding: 16px 14px 14px 14px; border-bottom: 1px solid var(--sidebar-divider); display: flex; flex-direction: column; gap: 12px; position: relative; flex-shrink: 0;" id="org-switcher-container">
    
    <!-- Bouton de fermeture mobile discret flottant en haut à droite -->
    <button 
      type="button" 
      class="mobile-sidebar-close-btn"
      onclick={closeMobileSidebar}
      aria-label="Fermer le menu de navigation"
      title="Fermer le menu"
    >
      <i class="fa-solid fa-xmark"></i>
    </button>

    <!-- Logo brand Tito officiel (point du i + flèche rouge français) -->
    <div style="display: flex; align-items: center; justify-content: center; padding: 6px 0 4px 0;">
      <span style="position: relative; display: inline-flex; align-items: baseline; font-family: var(--font-numeric, 'Fredoka', 'Outfit', sans-serif); font-size: 2rem; font-weight: 700; letter-spacing: -0.04em; color: var(--sidebar-logo-color); user-select: none; line-height: 1;">
        T<span style="position: relative; display: inline-block;">ı<svg width="16" height="14" viewBox="0 0 18 16" fill="none" style="position: absolute; top: -4px; left: -1px; overflow: visible;" aria-hidden="true"><circle cx="4.5" cy="9.5" r="3.4" fill="#ef4444"/><path d="M8.5 5.2L15.2 2.4L12.6 9.2L11.2 6.4L8.5 5.2Z" fill="#ef4444"/></svg></span>to
      </span>
    </div>

    <!-- SWITCHER D'ORGANISATION CLAIR & RECONNAISSABLE -->
    <button 
      type="button"
      class="org-switcher-btn {showOrgDropdown ? 'open' : ''}"
      onclick={(e) => {
        e.stopPropagation();
        showOrgDropdown = !showOrgDropdown;
      }}
      title="Changer de structure ou en créer une nouvelle"
      aria-expanded={showOrgDropdown}
    >
      <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 4px;">
        <div style="width: 100%; font-weight: 700; font-size: 0.86rem; color: var(--sidebar-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.2;">
          {activeEntity ? activeEntity.name : 'Ma structure'}
        </div>
        <span class="org-type-pill">
          {currentModelConfig ? currentModelConfig.title : 'Gestion'}
        </span>
      </div>

      <!-- Icône universelle de sélecteur (double flèche) dans une pastille -->
      <span class="org-switcher-caret" aria-hidden="true">
        <i class="fa-solid fa-sort"></i>
      </span>
    </button>

    <!-- POPOVER DU SWITCHER DE STRUCTURES -->
    {#if showOrgDropdown}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div 
        onclick={(e) => e.stopPropagation()}
        style="position: absolute; top: calc(100% + 4px); left: 14px; right: 14px; background: var(--sidebar-popover-bg); border: 1px solid var(--sidebar-popover-border); border-radius: 10px; box-shadow: var(--sidebar-popover-shadow); z-index: 1000; overflow: hidden; animation: fadeIn 0.15s ease-out;"
      >
        <div style="padding: 8px 10px 4px 10px; font-size: 0.65rem; font-weight: 700; text-transform: uppercase; color: var(--sidebar-muted); letter-spacing: 0.05em;">
          Mes structures
        </div>

        <div style="max-height: 200px; overflow-y: auto; padding: 4px; display: flex; flex-direction: column; gap: 2px;">
          {#each $entities as entity}
            {@const isSelected = entity.id === $activeEntityId}
            <div 
              class="org-popover-row {isSelected ? 'selected' : ''}"
            >
              <button 
                type="button"
                onclick={() => {
                  updateActiveEntityId(entity.id);
                  showOrgDropdown = false;
                  closeMobileSidebar();
                  const m = MANAGEMENT_MODELS[entity.model] || MANAGEMENT_MODELS.micro;
                  showToast(`Structure active : ${entity.name} (${m.title})`);
                }}
                style="flex: 1; min-width: 0; padding: 6px 4px; border: none; background: transparent; display: flex; align-items: center; justify-content: space-between; gap: 8px; cursor: pointer; text-align: left;"
              >
                <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
                  <div style="width: 22px; height: 22px; border-radius: 4px; background: {isSelected ? '#2563eb' : 'var(--sidebar-avatar-bg)'}; color: {isSelected ? '#ffffff' : 'var(--sidebar-avatar-color)'}; font-size: 0.7rem; font-weight: 800; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                    {entity.name.charAt(0).toUpperCase()}
                  </div>
                  <div style="min-width: 0;">
                    <div style="font-weight: 700; font-size: 0.78rem; color: var(--sidebar-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                      {entity.name}
                    </div>
                    <div style="font-size: 0.65rem; color: var(--sidebar-muted); line-height: 1.1;">
                      {MANAGEMENT_MODELS[entity.model]?.badge || entity.model}
                    </div>
                  </div>
                </div>
                {#if isSelected}
                  <i class="fa-solid fa-check" style="font-size: 0.72rem; color: var(--sidebar-logo-accent);"></i>
                {/if}
              </button>

              <button
                type="button"
                title="Supprimer la structure {entity.name}"
                onclick={(e) => {
                  e.stopPropagation();
                  showOrgDropdown = false;
                  closeMobileSidebar();
                  openDeleteStructureModal(entity);
                }}
                style="background: transparent; border: none; color: var(--sidebar-muted); padding: 6px; border-radius: 4px; cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0; transition: all 0.15s ease;"
                onmouseenter={(e) => { /** @type {HTMLElement} */ (e.currentTarget).style.color = '#ef4444'; /** @type {HTMLElement} */ (e.currentTarget).style.background = 'rgba(239, 68, 68, 0.15)'; }}
                onmouseleave={(e) => { /** @type {HTMLElement} */ (e.currentTarget).style.color = 'var(--sidebar-muted)'; /** @type {HTMLElement} */ (e.currentTarget).style.background = 'transparent'; }}
              >
                <i class="fa-regular fa-trash-can" style="font-size: 0.72rem;"></i>
              </button>
            </div>
          {/each}
        </div>

        <!-- Action Créer une nouvelle structure -->
        <div style="border-top: 1px solid var(--sidebar-divider); padding: 6px;">
          <button 
            type="button"
            onclick={() => {
              showOrgDropdown = false;
              $showCreateEntityModal = true;
            }}
            style="width: 100%; padding: 8px 10px; border-radius: 6px; border: none; background: transparent; color: var(--sidebar-avatar-color); font-weight: 700; font-size: 0.76rem; display: flex; align-items: center; gap: 8px; cursor: pointer; transition: background 0.12s;"
            onmouseenter={(e) => /** @type {HTMLElement} */ (e.currentTarget).style.background = 'rgba(59, 130, 246, 0.12)'}
            onmouseleave={(e) => /** @type {HTMLElement} */ (e.currentTarget).style.background = 'transparent'}
          >
            <i class="fa-solid fa-plus" style="font-size: 0.72rem;"></i>
            <span>Créer une nouvelle structure</span>
          </button>
        </div>
      </div>
    {/if}

  </div>
  
  <!-- MENU PRINCIPAL -->
  <nav class="sidebar-nav-container" style="flex: 1 1 0%; min-height: 0; padding: 14px 12px; overflow-y: auto; -webkit-overflow-scrolling: touch;">
    <ul class="sidebar-menu" style="list-style: none; padding: 0; margin: 0;">
      
      <!-- 1. ACCUEIL (ÉCRAN D'INTRO GUIDÉ) -->
      <li>
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <span 
           id="menu-home" 
           class="menu-item {$activeView === 'home' ? 'active' : ''}" 
           data-tooltip="Accueil"
           title="Accueil"
           onclick={() => handleNav('home')}>
          <i class="fa-solid fa-house"></i>
          <span class="menu-label-text">Accueil</span>
        </span>
      </li>

      <!-- 2. TABLEAU DE BORD (VUMÈTRES) -->
      <li>
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <span 
           id="menu-dashboard" 
           class="menu-item {$activeView === 'dashboard' ? 'active' : ''}" 
           data-tooltip="Tableau de bord"
           title="Tableau de bord"
           onclick={() => handleNav('dashboard')}>
          <i class="fa-solid fa-sliders"></i>
          <span class="menu-label-text">Tableau de bord</span>
        </span>
      </li>

      <!-- 3. MON RELEVÉ -->
      <li>
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <span 
           id="menu-categorize" 
           class="menu-item {$activeView === 'categorize' || $activeView === 'import' || $activeView === 'justificatifs' || $activeView === 'pieces' ? 'active' : ''}" 
           data-tooltip="Mon relevé"
           title="Mon relevé"
           onclick={() => handleNav('categorize')}>
          <i class="fa-solid fa-file-lines"></i>
          <span class="menu-label-text">Mon relevé</span>
          {#if pendingTxBadgeCount > 0}
            <span class="badge" id="pending-tx-badge" style="margin-left: auto; background: #f59e0b; color: #ffffff; font-size: 0.62rem; padding: 2px 7px; border-radius: 10px; font-weight: 800; min-width: 18px; text-align: center; flex-shrink: 0;">{pendingTxBadgeCount}</span>
          {/if}
        </span>
      </li>

      <!-- 3. GESTION DES ADHÉRENTS & DONS (Modèle Association) -->
      {#if accountingModel === 'asso'}
        <li>
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <span 
             id="menu-activity" 
             class="menu-item {$activeView === 'activity' || $activeView === 'workspace_asso' || $activeView === 'members' || $activeView === 'sales' || $activeView === 'donations' ? 'active' : ''}" 
             data-tooltip={activityLabel}
             title={activityLabel}
             onclick={() => handleNav('activity')}>
            <i class="fa-solid {activityIcon}"></i>
            <span class="menu-label-text">{activityLabel}</span>
          </span>
        </li>
      {/if}

      <!-- 4. OBLIGATION (REGISTRES, DÉCLARATIONS & JUSTIFICATIFS) -->
      <li>
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <span 
           id="menu-books" 
           class="menu-item {$activeView === 'books' || $activeView === 'livre_recettes' ? 'active' : ''}" 
           data-tooltip={booksLabel || 'Obligation'}
           title={booksLabel || 'Obligation'}
           onclick={() => handleNav('books')}>
          <i class="fa-solid fa-scale-balanced"></i>
          <span class="menu-label-text">{booksLabel || 'Obligation'}</span>
        </span>
      </li>

    </ul>
  </nav>

  <!-- BLOC BAS DE SIDEBAR : AIDE & RESSOURCES (FOND DISTINCT) -->
  <div style="flex-shrink: 0; padding: 14px 12px 16px 12px; border-top: 1px solid var(--sidebar-dock-border); background: var(--sidebar-dock-bg); display: flex; flex-direction: column; gap: 7px; box-sizing: border-box;">
    <span style="font-size: 0.65rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: var(--sidebar-muted); padding: 0 4px 2px 4px;">
      Aide & Ressources
    </span>

    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <span 
       class="menu-item sidebar-help-item" 
       data-tooltip="Tutoriels vidéo"
       title="Ouvrir le tiroir des tutoriels vidéo express"
       onclick={() => {
         closeMobileSidebar();
         openVideoDrawer($activeView === 'categorize' || $activeView === 'books' || $activeView === 'activity' ? $activeView : 'dashboard');
       }}>
      <i class="fa-solid fa-circle-play"></i>
      <span class="menu-label-text" style="font-weight: 700;">Tutoriels vidéo</span>
    </span>

    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <span 
       class="menu-item sidebar-chat-item" 
       data-tooltip="Posez vos questions"
       title="Posez vos questions à l'équipe Tito"
       onclick={() => {
         closeMobileSidebar();
         openTitoChat(null);
       }}>
      <i class="fa-regular fa-comment-dots"></i>
      <span class="menu-label-text" style="font-weight: 700;">Posez vos questions</span>
    </span>
  </div>
</aside>

<style>
  .org-switcher-btn {
    width: 100%;
    background: var(--sidebar-switcher-bg);
    border: none;
    border-radius: 14px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    cursor: pointer;
    text-align: left;
    transition: all 0.18s ease;
    outline: none;
    box-shadow: var(--neu-raised-sm);
  }

  .org-switcher-btn:hover {
    box-shadow: var(--neu-raised);
  }

  .org-switcher-btn.open {
    box-shadow: var(--neu-inset);
  }

  .org-switcher-caret {
    width: 24px;
    height: 24px;
    border-radius: 6px;
    background: var(--sidebar-avatar-bg);
    color: var(--sidebar-logo-accent);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.7rem;
    flex-shrink: 0;
    transition: background 0.15s ease, transform 0.15s ease;
  }

  .org-switcher-btn.open .org-switcher-caret {
    background: var(--sidebar-logo-accent);
    color: #ffffff;
  }

  .org-type-pill {
    display: inline-block;
    max-width: 100%;
    font-size: 0.63rem;
    font-weight: 700;
    line-height: 1.2;
    padding: 2px 7px;
    border-radius: 9999px;
    background: var(--sidebar-avatar-bg);
    color: var(--sidebar-logo-accent);
    border: 1px solid rgba(56, 189, 248, 0.25);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .org-popover-row {
    width: 100%;
    border-radius: 6px;
    background: transparent;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    padding: 2px 4px;
    transition: background 0.12s;
  }

  .org-popover-row:hover {
    background: var(--sidebar-popover-item-hover);
  }

  .org-popover-row.selected {
    background: var(--sidebar-popover-item-active);
  }

  .sidebar-help-item {
    color: var(--sidebar-help-btn-text) !important;
    background: var(--sidebar-help-btn-bg) !important;
    border: none !important;
    box-shadow: var(--neu-raised-sm) !important;
  }

  .sidebar-chat-item {
    color: var(--sidebar-chat-btn-text) !important;
    background: var(--sidebar-chat-btn-bg) !important;
    border: none !important;
    box-shadow: var(--neu-raised-sm) !important;
  }

  .sidebar-chat-item i {
    color: var(--sidebar-chat-btn-text) !important;
  }

  .mobile-sidebar-close-btn {
    display: none;
    position: absolute;
    top: 14px;
    right: 14px;
    z-index: 100;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: var(--sidebar-switcher-bg);
    border: 1px solid var(--sidebar-switcher-border);
    color: var(--sidebar-text);
    font-size: 0.95rem;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .mobile-sidebar-close-btn:hover {
    background: var(--sidebar-item-hover-bg);
  }

  .mobile-sidebar-spacer {
    display: none;
  }

  @media (max-width: 1024px) {
    .app-sidebar {
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      bottom: 0 !important;
      height: 100vh !important;
      height: 100dvh !important;
      max-height: 100dvh !important;
      width: min(300px, 85vw) !important;
      min-width: 0 !important;
      max-width: 320px !important;
      z-index: 99999 !important;
      transform: translateX(-100%) !important;
      transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1) !important;
      box-shadow: none !important;
      display: flex !important;
      flex-direction: column !important;
      overflow: hidden !important;
    }

    .app-sidebar.mobile-open {
      transform: translateX(0) !important;
      box-shadow: 0 0 50px rgba(0, 0, 0, 0.8) !important;
    }

    .mobile-sidebar-close-btn {
      display: flex !important;
    }

    .sidebar-bottom-panel {
      flex-shrink: 0 !important;
      margin-top: auto !important;
    }
  }
</style>

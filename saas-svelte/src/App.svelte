<script>
  import { onMount, tick } from 'svelte';
  import { 
    activeView, 
    activeEntityId, 
    entities, 
    transactions, 
    showToast,
    updateActiveEntityId,
    updateEntities,
    showCreateEntityModal,
    resetAllStores,
    appTheme,
    isMobileSidebarOpen,
    closeMobileSidebar
  } from './lib/store.js';

  // Import components
  import HomeHub from './components/HomeHub.svelte';
  import TitoCompanion from './components/TitoCompanion.svelte';
  import Glossary from './components/Glossary.svelte';
  import DashboardMicro from './components/DashboardMicro.svelte';
  import DashboardTPE from './components/DashboardTPE.svelte';
  import DashboardAsso from './components/DashboardAsso.svelte';
  import OnboardingModal from './components/OnboardingModal.svelte';
  import WelcomeScreen from './components/WelcomeScreen.svelte';
  import AuthScreen from './components/AuthScreen.svelte';
  import UpgradeModal from './components/UpgradeModal.svelte';
  import CancelSubscriptionModal from './components/CancelSubscriptionModal.svelte';
  import HelpGuideModal from './components/HelpGuideModal.svelte';
  import CguModal from './components/CguModal.svelte';
  import DeleteStructureModal from './components/DeleteStructureModal.svelte';
  import ConfirmDialog from './components/ConfirmDialog.svelte';
  import TitoChatDrawer from './components/TitoChatDrawer.svelte';
  import VideoTutorialDrawer from './components/VideoTutorialDrawer.svelte';
  import Header from './components/Header.svelte';
  import { currentUser, authInitialized } from './lib/auth.js';
  import { ensureUserProfile, listenUserStructures, listenUserProfile } from './lib/firestoreService.js';
  import { verifyStripePayment } from './lib/billing.js';
  import { userProfile } from './lib/store.js';

  // Synchronisation du thème sombre/clair global
  $effect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', $appTheme);
    }
  });

  // State for creating a new entity
  let entityNameInput = $state('');
  let entityModelInput = $state('all');

  /**
   * Confirmation de retour de paiement Stripe (modale plein écran).
   * @type {{ status: 'verifying' | 'success' | 'pending', amountTotal?: number, currency?: string } | null}
   */
  let paymentReturn = $state(null);

  /**
   * Montant en centimes → texte « 99,90 € ».
   * @param {number} cents
   * @param {string} [currency]
   */
  function formatAmount(cents, currency = 'eur') {
    try {
      return (Number(cents) / 100).toLocaleString('fr-FR', { style: 'currency', currency: (currency || 'eur').toUpperCase() });
    } catch {
      return `${(Number(cents) / 100).toFixed(2)} €`;
    }
  }

  let isFirstLaunch = $derived($entities.length === 0);

  // Synchronisation utilisateur Firestore
  $effect(() => {
    /** @type {any} */
    const user = $currentUser;
    if (user?.uid) {
      ensureUserProfile(user.uid, user.email || '', user.displayName || '');
      
      // Retour de paiement Stripe : vérification côté serveur (fonction Netlify stripe-verify).
      // Aucune activation sur un simple paramètre d'URL : il faut une session de paiement
      // réellement payée chez Stripe (le webhook Stripe révoque en cas de remboursement).
      if (typeof window !== 'undefined') {
        const urlParams = new URLSearchParams(window.location.search);
        const paymentParam = urlParams.get('payment') || '';
        const sessionId = urlParams.get('session_id') || '';
        // Tolérant : accepte `payment=success` (même suivi d'une URL collée par erreur dans le lien Stripe)
        // ou la seule présence d'un session_id Stripe.
        if (paymentParam.startsWith('success') || sessionId) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        // Sans `session_id`, il n'y a rien à vérifier auprès de Stripe : aucune activation,
        // aucun message (un `?payment=success` tapé à la main ne doit rien affirmer).
        if (sessionId) {
          paymentReturn = { status: 'verifying' };
          verifyStripePayment(sessionId).then((result) => {
            if (result?.ok) {
              userProfile.update(p => ({ ...p, plan: 'premium', subscriptionStatus: 'active' }));
              paymentReturn = { status: 'success', amountTotal: result.amountTotal, currency: result.currency };
              showToast('Félicitations ! Votre accès Illimité est désormais actif.');
            } else {
              paymentReturn = { status: 'pending' };
              showToast("Paiement reçu. Votre accès Illimité s'active dans quelques secondes (contactez-nous si ce n'est pas le cas).");
            }
          });
        }
      }

      // Écoute du profil / plan d'abonnement
      const unsubProfile = listenUserProfile(user.uid, (data) => {
        if (data) userProfile.set(data);
      });

      // Écoute des structures
      const unsubStructures = listenUserStructures(user.uid, (remoteStructures) => {
        if (remoteStructures && remoteStructures.length > 0) {
          // Extraire uniquement les métadonnées de structure pour éviter de polluer le store des structures
          const sanitized = remoteStructures.map(s => ({
            id: s.id,
            name: s.name,
            model: s.model,
            microActivity: s.microActivity
          }));
          updateEntities(sanitized);
          if (!$activeEntityId || !remoteStructures.some(s => s.id === $activeEntityId)) {
            updateActiveEntityId(remoteStructures[0].id);
          }
        } else {
          // L'utilisateur n'a aucune structure dans Firestore (nouveau compte ou compte réinitialisé)
          updateEntities([]);
          updateActiveEntityId('');
        }
      });

      return () => {
        unsubProfile();
        unsubStructures();
      };
    }
  });

  // Active entity details
  let activeEntity = $derived($entities.find((/** @type {any} */ e) => e.id === $activeEntityId) || $entities[0] || { id: 'default', name: 'Ma Structure', model: 'all' });
  let accountingModel = $derived(activeEntity ? (activeEntity.model || 'all') : 'all');

  // ─────────────────────────────────────────────────────────────
  // Code-splitting : les vues lourdes sont chargées à la demande.
  // Chacune part dans son propre chunk JS ; le bundle initial ne
  // contient que le shell (HomeHub, dashboards, header, modales).
  // ─────────────────────────────────────────────────────────────
  /** @type {Record<string, () => Promise<any>>} */
  const LAZY_VIEW_LOADERS = {
    categorize: () => import('./components/Categorize.svelte'),
    books: () => import('./components/Books.svelte'),
    espaceAsso: () => import('./components/EspaceAsso.svelte'),
    espaceTPE: () => import('./components/EspaceTPE.svelte'),
    espaceMicro: () => import('./components/EspaceMicro.svelte')
  };

  /** @type {Record<string, any>} */
  let lazyViews = $state({});
  /** @type {Record<string, boolean>} */
  let lazyErrors = $state({});
  /** Anti-doublon : évite de lancer deux imports simultanés pour la même vue. */
  const lazyRequested = new Set();
  let lazyRetryTick = $state(0);

  /** Nom de la vue lourde requise par l'écran courant ('' si rien à charger). */
  const neededLazyView = $derived.by(() => {
    const view = $activeView;
    if (view === 'categorize' || view === 'import' || view === 'justificatifs' || view === 'pieces' || view === 'operations') {
      return 'categorize';
    }
    if (view === 'books' || view === 'recettes') {
      return 'books';
    }
    if (
      view === 'activity' || view === 'workspace_asso' || view === 'workspace_micro' ||
      view === 'workspace_tpe' || view === 'members' || view === 'sales' || view === 'donations'
    ) {
      if (accountingModel === 'asso') return 'espaceAsso';
      if (accountingModel === 'micro') return 'espaceMicro';
      return 'espaceTPE';
    }
    return '';
  });

  $effect(() => {
    lazyRetryTick; // dépendance : « Réessayer » relance l'import
    const name = neededLazyView;
    if (!name || lazyRequested.has(name) || lazyViews[name]) return;
    lazyRequested.add(name);
    lazyErrors[name] = false;
    LAZY_VIEW_LOADERS[name]()
      .then((mod) => {
        lazyViews[name] = mod.default;
      })
      .catch((err) => {
        // Échec (chunk 404 après un déploiement, coupure réseau…) : on autorise un nouvel essai.
        lazyRequested.delete(name);
        lazyErrors[name] = true;
        console.error(`[Tito] Chargement de la vue « ${name} » impossible :`, err);
      });
  });

  /** @param {string} name */
  function retryLazyView(name) {
    lazyRequested.delete(name);
    lazyErrors[name] = false;
    lazyRetryTick++;
  }

  const CategorizeView = $derived(typeof lazyViews.categorize === 'function' ? lazyViews.categorize : null);
  const BooksView = $derived(typeof lazyViews.books === 'function' ? lazyViews.books : null);
  const EspaceAssoView = $derived(typeof lazyViews.espaceAsso === 'function' ? lazyViews.espaceAsso : null);
  const EspaceTPEView = $derived(typeof lazyViews.espaceTPE === 'function' ? lazyViews.espaceTPE : null);
  const EspaceMicroView = $derived(typeof lazyViews.espaceMicro === 'function' ? lazyViews.espaceMicro : null);

  // Tour Guide states
  let tourActive = $state(false);
  let tourStep = $state(0);
  let popoverTop = $state(0);
  let popoverLeft = $state(0);
  let popoverAbove = $state(false);

  let tourSteps = $derived(([
    {
      targetId: 'tour-dashboard',
      view: 'dashboard',
      title: 'Accueil · Panorama instantané',
      text: "Votre tableau de bord en direct. Suivez votre solde de trésorerie au centime près et visualisez en un clin d'œil le résultat de votre exercice (excédent ou déficit)."
    },
    {
      targetId: 'tour-categorize',
      view: 'categorize',
      title: 'Import & Attribution',
      text: "Importez vos relevés bancaires en CSV. Tito classe automatiquement vos opérations dans les bons comptes comptables et mémorise vos choix dans des règles apprises."
    },
    {
      targetId: 'tour-operations',
      view: 'operations',
      title: 'Vos opérations classées',
      text: "Retrouvez ici toutes vos opérations déjà classées : filtrez par compte, recherchez, modifiez un compte ou ventilez une opération sur plusieurs comptes."
    },
    ...(accountingModel === 'asso' ? [{
      targetId: 'tour-activity',
      view: 'activity',
      title: 'Gestion des recettes',
      text: "Pilotez vos adhésions, cotisations et forfaits : visualisez les encaissements sous les comptes 756/706 ou importez votre propre fichier CSV pour le suivi des paiements."
    }] : []),
    {
      targetId: 'tour-books',
      view: 'books',
      title: 'Vos documents légaux',
      text: "Registres, FEC, synthèses de déclaration, annexes : tous vos documents légaux sont générés automatiquement, prêts pour votre expert-comptable ou votre assemblée générale."
    }
  ]).map((step, index) => ({ ...step, title: `${index + 1}. ${step.title}` })));

  // Count pending transactions
  let pendingTxBadgeCount = $derived($transactions.filter(
    t => t.compteAttribué === '699' || t.statut === 'non_attribue' || t.statut === 'suggere'
  ).length);

  /** @param {string} view */
  function switchView(view) {
    $activeView = view;
  }

  function handleResetDb() {
    if (confirm("Voulez-vous vraiment réinitialiser toutes les données de l'application ? Cela effacera tout votre historique de tri, vos élèves, vos boutique et vos dons.")) {
      resetAllStores();
      showToast("Application réinitialisée. Veuillez configurer votre premier espace.");
    }
  }

  /** @param {string} modelKey */
  function setEntityModel(modelKey) {
    if (!activeEntity) return;
    activeEntity.model = modelKey;
    entities.set([...$entities]);
    localStorage.setItem('saas_compta_entities', JSON.stringify($entities));
    /** @type {Record<string, string>} */
    const labels = {
      micro: 'Micro-entreprise / Indépendant',
      tpe: 'Société / TPE (SASU, SARL...)',
      asso: 'Association (Loi 1901)',
      all: 'Modèle Complet (Hybride)'
    };
    showToast(`Profil configuré : ${labels[modelKey] || modelKey}`);
  }

  /** @param {any} e */
  function handleCreateEntity(e) {
    e.preventDefault();
    if (!entityNameInput.trim()) return;

    const newId = 'entity_' + Date.now();
    const newEntity = {
      id: newId,
      name: entityNameInput.trim(),
      model: entityModelInput
    };

    updateEntities([...$entities, newEntity]);
    updateActiveEntityId(newId);

    // Reset and close
    entityNameInput = '';
    entityModelInput = 'all';
    $showCreateEntityModal = false;

    showToast(`Structure "${newEntity.name}" créée avec succès !`);
  }

  function handleCancelEntity() {
    entityNameInput = '';
    entityModelInput = 'all';
    $showCreateEntityModal = false;
  }

  // Tour methods
  async function startTour() {
    tourStep = 0;
    tourActive = true;
    const step = tourSteps[0];
    if (step?.view) {
      $activeView = step.view;
    }
    await tick();
    setTimeout(() => positionTourPopover(), 50);
  }

  function stopTour() {
    tourActive = false;
    document.querySelectorAll('.tour-highlight').forEach(el => el.classList.remove('tour-highlight'));
  }

  async function nextTourStep() {
    if (tourStep < tourSteps.length - 1) {
      tourStep++;
      const step = tourSteps[tourStep];
      if (step?.view) {
        $activeView = step.view;
      }
      await tick();
      setTimeout(() => positionTourPopover(), 50);
    } else {
      stopTour();
    }
  }

  async function prevTourStep() {
    if (tourStep > 0) {
      tourStep--;
      const step = tourSteps[tourStep];
      if (step?.view) {
        $activeView = step.view;
      }
      await tick();
      setTimeout(() => positionTourPopover(), 50);
    }
  }

  function positionTourPopover() {
    if (!tourActive || !tourSteps[tourStep]) return;
    const step = tourSteps[tourStep];
    const target = document.getElementById(step.targetId);

    // Remove old highlights
    document.querySelectorAll('.tour-highlight').forEach(el => el.classList.remove('tour-highlight'));

    if (!target) {
      // Cible introuvable (ex. écran masqué) : on centre l'infobulle pour que le guide reste utilisable
      popoverLeft = Math.max(16, Math.round((window.innerWidth - 340) / 2));
      popoverTop = window.scrollY + 120;
      popoverAbove = false;
      return;
    }

    target.classList.add('tour-highlight');
    const rect = target.getBoundingClientRect();

    // Positionner l'infobulle à droite de l'onglet de la barre latérale
    popoverLeft = Math.max(16, rect.right + 16);
    popoverTop = Math.max(20, Math.min(window.innerHeight - 260, rect.top - 10)) + window.scrollY;
    popoverAbove = false;
  }

  // Monitor resize for tour popover
  function handleResize() {
    if (tourActive) {
      positionTourPopover();
    }
  }

  onMount(() => {
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  });
  // Label dynamique de l'onglet Mon Activité selon le profil
  let activityLabel = $derived(
    accountingModel === 'asso' ? 'Adhérents & Cotisations' :
    accountingModel === 'micro' ? 'Suivi CA & Urssaf' :
    accountingModel === 'tpe' ? 'Pilotage Trésorerie & TVA' :
    accountingModel === 'sci' ? 'Gestion Locative & Associés' :
    accountingModel === 'copro' ? 'Copropriétaires & Charges' :
    accountingModel === 'bnc' ? 'Registre & Frais pro' : 'Mon Activité'
  );

  let activityIcon = $derived(
    accountingModel === 'asso' ? 'fa-users' :
    accountingModel === 'micro' ? 'fa-rocket' :
    accountingModel === 'tpe' ? 'fa-building' :
    accountingModel === 'sci' ? 'fa-house-user' :
    accountingModel === 'copro' ? 'fa-building-circle-check' :
    accountingModel === 'bnc' ? 'fa-briefcase' : 'fa-list-check'
  );
</script>

<!-- Écran d'attente pendant le chargement du chunk d'une vue (code-splitting) -->
{#snippet viewLoading()}
  <div class="view-loading" aria-busy="true" aria-live="polite">
    <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>
    <span>Chargement de la vue…</span>
  </div>
{/snippet}

<!-- Si le chunk d'une vue ne peut pas être chargé (mise à jour du site, réseau…) -->
{#snippet viewLoadError(name = '')}
  <div class="view-loading" role="alert" style="flex-direction: column; gap: 10px;">
    <i class="fa-solid fa-triangle-exclamation" style="font-size: 1.4rem; color: #f59e0b;" aria-hidden="true"></i>
    <span style="text-align: center; max-width: 460px;">
      Impossible de charger cette vue pour l’instant. Le site vient peut-être d’être mis à jour : réessayez ou rechargez la page.
    </span>
    <button
      type="button"
      onclick={() => retryLazyView(name)}
      style="padding: 8px 16px; border-radius: 8px; border: none; background: var(--color-accent, #4f46e5); color: #ffffff; font-weight: 700; font-size: 0.84rem; cursor: pointer;"
    >
      Réessayer
    </button>
  </div>
{/snippet}

{#if !$authInitialized}
  <div style="min-height: 100vh; display: flex; align-items: center; justify-content: center; background: var(--bg-main, #eef2f9); color: var(--text-main, #1e293b); font-family: inherit;">
    <div style="display: flex; flex-direction: column; align-items: center; gap: 14px;">
      <i class="fa-solid fa-spinner fa-spin" style="font-size: 2rem; color: var(--color-accent, #4f46e5);"></i>
      <span style="font-size: 0.95rem; font-weight: 600; letter-spacing: 0.02em;">Chargement de votre session...</span>
    </div>
  </div>
{:else if !$currentUser}
  <AuthScreen />
{:else if isFirstLaunch}
  <WelcomeScreen />
{:else}
  <div class="app-container" class:is-home-hub={$activeView === 'home'}>
    <!-- MAIN CONTENT CONTAINER -->
    <main class="app-content" style="max-width: 1280px; width: 100%; margin: 0 auto;">
      
      <!-- TOP HEADER BAR -->
      <Header {startTour} {switchView} />

      <!-- CONTENT RENDER AREA -->
      {#key $activeView}
        <div class="tito-screen-transition">
          {#if $activeView === 'home'}
            <HomeHub />
          {:else if $activeView === 'dashboard'}
            {#if accountingModel === 'micro'}
              <DashboardMicro />
            {:else if accountingModel === 'tpe'}
              <DashboardTPE />
            {:else if accountingModel === 'asso'}
              <DashboardAsso />
            {:else}
              <DashboardTPE />
            {/if}
          {:else if $activeView === 'categorize' || $activeView === 'import' || $activeView === 'justificatifs' || $activeView === 'pieces' || $activeView === 'operations'}
            {#if CategorizeView}
              <CategorizeView initialTab={$activeView === 'operations' ? 'categorized' : 'pending'} />
            {:else if lazyErrors[neededLazyView]}
              {@render viewLoadError(neededLazyView)}
            {:else}
              {@render viewLoading()}
            {/if}
          {:else if $activeView === 'activity' || $activeView === 'workspace_asso' || $activeView === 'workspace_micro' || $activeView === 'workspace_tpe' || $activeView === 'members' || $activeView === 'sales' || $activeView === 'donations'}
            {#if accountingModel === 'asso'}
              {#if EspaceAssoView}
                <EspaceAssoView />
              {:else if lazyErrors[neededLazyView]}
                {@render viewLoadError(neededLazyView)}
              {:else}
                {@render viewLoading()}
              {/if}
            {:else if accountingModel === 'micro'}
              {#if EspaceMicroView}
                <EspaceMicroView />
              {:else if lazyErrors[neededLazyView]}
                {@render viewLoadError(neededLazyView)}
              {:else}
                {@render viewLoading()}
              {/if}
            {:else}
              {#if EspaceTPEView}
                <EspaceTPEView />
              {:else if lazyErrors[neededLazyView]}
                {@render viewLoadError(neededLazyView)}
              {:else}
                {@render viewLoading()}
              {/if}
            {/if}
          {:else if $activeView === 'books' || $activeView === 'recettes'}
            {#if BooksView}
              <BooksView />
            {:else if lazyErrors[neededLazyView]}
              {@render viewLoadError(neededLazyView)}
            {:else}
              {@render viewLoading()}
            {/if}
          {:else if $activeView === 'glossary'}
            <Glossary />
          {/if}
        </div>
      {/key}

    </main>
  </div>
{/if}

<!-- Les notifications (ex-toast) sont désormais affichées dans le panneau Tito (TitoCompanion). -->

<!-- MODAL : ONBOARDING "QUE GÉREZ-VOUS ?" (Création ou ajout de structure) -->
{#if $currentUser && !isFirstLaunch}
  <OnboardingModal />
{/if}

<!-- CONFIRMATION DE RETOUR DE PAIEMENT STRIPE -->
{#if paymentReturn}
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="payment-return-title"
    style="position: fixed; inset: 0; z-index: 10000050; background: rgba(7, 12, 24, 0.82); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; padding: 20px;"
  >
    <div style="width: 100%; max-width: 460px; background: var(--bg-card); border: 1.5px solid var(--border-color); border-radius: 22px; box-shadow: 0 24px 60px rgba(15, 23, 42, 0.35); padding: 32px 26px; text-align: center; color: var(--text-main);">
      {#if paymentReturn.status === 'verifying'}
        <h2 id="payment-return-title" style="margin: 0 0 8px 0; font-family: var(--font-title); font-size: 1.3rem; font-weight: 800;">Vérification de votre paiement…</h2>
        <p style="margin: 0; font-size: 0.88rem; color: var(--text-muted); line-height: 1.5;">
          Nous confirmons votre paiement auprès de Stripe. Quelques secondes…
        </p>
      {:else if paymentReturn.status === 'success'}
        <h2 id="payment-return-title" style="margin: 0 0 8px 0; font-family: var(--font-title); font-size: 1.35rem; font-weight: 800;">Paiement confirmé</h2>
        <p style="margin: 0 0 6px 0; font-size: 0.92rem; color: var(--text-main); line-height: 1.5;">
          Merci ! Votre abonnement <strong>Tito Illimité</strong> est actif{paymentReturn.amountTotal ? ` — ${formatAmount(paymentReturn.amountTotal, paymentReturn.currency)} encaissés` : ''}.
        </p>
        <p style="margin: 0 0 22px 0; font-size: 0.84rem; color: var(--text-muted); line-height: 1.5;">
          Écritures illimitées, exports officiels et multi-structures sont débloqués.
        </p>
      {:else}
        <h2 id="payment-return-title" style="margin: 0 0 8px 0; font-family: var(--font-title); font-size: 1.3rem; font-weight: 800;">Paiement reçu — activation en cours</h2>
        <p style="margin: 0 0 22px 0; font-size: 0.9rem; color: var(--text-muted); line-height: 1.5;">
          Votre paiement est bien arrivé. L'accès Illimité s'active automatiquement dans quelques secondes (rechargez la page si besoin).
        </p>
      {/if}
      {#if paymentReturn.status !== 'verifying'}
        <button
          type="button"
          onclick={() => (paymentReturn = null)}
          style="background: linear-gradient(135deg, #6366f1, #4f46e5); color: #ffffff; border: none; padding: 12px 26px; border-radius: 999px; font-family: var(--font-title); font-size: 0.92rem; font-weight: 800; cursor: pointer; box-shadow: 0 4px 14px rgba(79, 70, 229, 0.32);"
        >
          {paymentReturn.status === 'success' ? 'Accéder à Tito' : 'Fermer'}
        </button>
      {/if}
    </div>
  </div>
{/if}

<!-- MODAL : SURCLASSEMENT VERS FORMULE ILLIMITÉE -->
<UpgradeModal />

<!-- MODAL : GESTION & RÉSILIATION D'ABONNEMENT -->
<CancelSubscriptionModal />

<!-- PASTILLE & TIROIR COPILOTE PÉDAGOGIQUE "DEMANDER À TITO" (ACTIF SUR TOUS LES ÉCRANS) -->
{#if $currentUser && !isFirstLaunch}
  <TitoChatDrawer />
  <VideoTutorialDrawer />
{/if}



<!-- ONBOARDING TOUR OVERLAY AND POPOVER -->
{#if tourActive}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="tour-overlay active" id="tour-overlay" onclick={stopTour}></div>
  
  <div class="tour-popover" id="tour-popover" style="display: block; top: {popoverTop}px; left: {popoverLeft}px; z-index: 10001; position: absolute;">
    <!-- Bouton de fermeture à tout moment -->
    <button 
      type="button" 
      onclick={stopTour} 
      aria-label="Fermer le guide"
      title="Fermer le guide"
      style="position: absolute; top: 14px; right: 14px; background: transparent; border: none; color: #94a3b8; font-size: 1rem; cursor: pointer; padding: 4px 6px; line-height: 1; border-radius: 6px; transition: all 0.15s ease;"
      onmouseenter={(e) => { e.currentTarget.style.color = '#ffffff'; e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; }}
      onmouseleave={(e) => { e.currentTarget.style.color = '#94a3b8'; e.currentTarget.style.background = 'transparent'; }}
    >
      <i class="fa-solid fa-xmark"></i>
    </button>

    <h4 class="tour-popover-title">{tourSteps[tourStep].title}</h4>
    <p class="tour-popover-text">{tourSteps[tourStep].text}</p>
    <div class="tour-popover-actions">
      <span class="tour-popover-steps">Étape {tourStep + 1} / {tourSteps.length}</span>
      <div style="display: flex; gap: 8px;">
        <button class="btn btn-secondary btn-sm" onclick={prevTourStep} disabled={tourStep === 0}>Précédent</button>
        <button class="btn btn-primary btn-sm" onclick={nextTourStep}>
          {tourStep === tourSteps.length - 1 ? 'Terminer' : 'Suivant'}
        </button>
      </div>
    </div>
  </div>
{/if}

<DeleteStructureModal />
<ConfirmDialog />
<HelpGuideModal {startTour} />
<CguModal />
{#if $currentUser && !isFirstLaunch}
  <TitoCompanion />
{/if}

<style>
  .tito-screen-transition {
    animation: titoScreenEnter 220ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .view-loading {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 56px 16px;
    color: var(--text-muted);
    font-size: 0.9rem;
    font-weight: 600;
  }

  .view-loading i {
    color: var(--color-accent);
  }

  @keyframes titoScreenEnter {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .tito-screen-transition {
      animation: none;
    }
  }
</style>

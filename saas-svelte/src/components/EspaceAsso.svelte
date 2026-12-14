<script>
  import Members from './Members.svelte';
  import Donations from './Donations.svelte';
  import Sales from './Sales.svelte';
  import { openHelpGuide, activeGestionSubTab } from '../lib/store.js';

  let activeTab = $state('members'); // 'members', 'donations', or 'sales'

  $effect(() => {
    activeGestionSubTab.set(activeTab);
  });

  /** @param {'members' | 'donations' | 'sales'} tab */
  function handleActivateTab(tab) {
    activeTab = tab;
  }
</script>

<!-- BLOC UNIFIÉ GESTION (COMPACT FAÇON BLOC TITO) -->
<div class="gestion-hero-unified">
  <div class="gestion-hero-top">
    <div style="display: flex; align-items: center; gap: 10px;">
      <h1 style="margin: 0; font-family: var(--font-title); font-size: 1.55rem; font-weight: 800; color: var(--text-main); letter-spacing: -0.02em;">
        Gestion
      </h1>
      <button
        type="button"
        onclick={() => openHelpGuide('recettes')}
        title="Guide d'utilisation"
        aria-label="Guide d'utilisation"
        class="gestion-mini-help"
      >
        <i class="fa-solid fa-question"></i>
      </button>
    </div>

    <!-- SÉLECTEUR RADIO TACTILE 3 REGISTRES -->
    <div class="gestion-radio-group" role="tablist" aria-label="Registre associatif">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'members'}
        class="gestion-radio-btn {activeTab === 'members' ? 'active' : ''}"
        onclick={() => handleActivateTab('members')}
      >
        <i class="fa-solid fa-users"></i>
        <span>Adhésions & Activités</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'donations'}
        class="gestion-radio-btn {activeTab === 'donations' ? 'active' : ''}"
        onclick={() => handleActivateTab('donations')}
      >
        <i class="fa-solid fa-hand-holding-heart"></i>
        <span>Dons & Mécénat</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'sales'}
        class="gestion-radio-btn {activeTab === 'sales' ? 'active' : ''}"
        onclick={() => handleActivateTab('sales')}
      >
        <i class="fa-solid fa-store"></i>
        <span>Ventes & Manifestations</span>
      </button>
    </div>
  </div>
</div>

<!-- TABLEAU DE GESTION SÉLECTIONNÉ -->
<div id="registre-content-area">
  {#if activeTab === 'members'}
    <Members />
  {:else if activeTab === 'donations'}
    <Donations />
  {:else if activeTab === 'sales'}
    <Sales />
  {/if}
</div>

<style>
  .gestion-hero-unified {
    background: var(--bg-container);
    border: 1px solid var(--border-container);
    border-radius: 24px;
    padding: 18px 24px;
    box-shadow: var(--neu-raised);
    margin-bottom: 20px;
  }

  .gestion-hero-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
  }

  .gestion-mini-help {
    appearance: none;
    -webkit-appearance: none;
    padding: 0;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: none;
    background: var(--bg-card);
    box-shadow: var(--neu-raised-sm);
    color: var(--color-accent);
    font-size: 0.7rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: transform 0.14s ease, box-shadow 0.16s ease;
  }

  .gestion-mini-help:hover {
    box-shadow: var(--neu-raised);
    transform: translateY(-1px);
  }

  .gestion-radio-group {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    padding: 5px;
    border-radius: 999px;
    background: var(--neu-well);
    box-shadow: var(--neu-inset);
  }

  .gestion-radio-btn {
    appearance: none;
    border: none;
    background: transparent;
    color: var(--text-muted);
    padding: 8px 16px;
    border-radius: 999px;
    font-family: var(--font-title);
    font-size: 0.8rem;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    cursor: pointer;
    transition: all 0.16s ease;
    white-space: nowrap;
  }

  .gestion-radio-btn:hover {
    color: var(--text-main);
  }

  .gestion-radio-btn.active {
    background: var(--bg-card);
    color: var(--color-accent);
    box-shadow: var(--neu-raised-sm);
  }
</style>

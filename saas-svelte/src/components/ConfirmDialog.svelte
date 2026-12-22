<script>
  import { confirmDialog } from '../lib/store.js';

  let dlg = $derived($confirmDialog);

  /** @param {boolean} confirmed */
  function close(confirmed) {
    const current = $confirmDialog;
    confirmDialog.set(null);
    if (current?.resolve) current.resolve(confirmed);
  }

  /** @param {KeyboardEvent} e */
  function handleKeydown(e) {
    if (e.key === 'Escape' && $confirmDialog) close(false);
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if dlg}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="confirm-backdrop" onclick={() => close(false)}>
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div
      class="confirm-card"
      role="alertdialog"
      tabindex="-1"
      aria-modal="true"
      aria-labelledby="confirm-title"
      onclick={(e) => e.stopPropagation()}
    >
      <div class="confirm-icon" class:is-danger={dlg.danger}>
        <i class="fa-solid {dlg.danger ? 'fa-triangle-exclamation' : 'fa-circle-question'}"></i>
      </div>
      <h3 id="confirm-title" class="confirm-title">{dlg.title}</h3>
      <p class="confirm-message">{dlg.message}</p>
      <div class="confirm-actions">
        <button type="button" class="confirm-btn cancel" onclick={() => close(false)}>
          {dlg.cancelLabel}
        </button>
        <button type="button" class="confirm-btn ok" class:is-danger={dlg.danger} onclick={() => close(true)}>
          {dlg.confirmLabel}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .confirm-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.5);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    z-index: 10000000;
  }

  .confirm-card {
    background: var(--bg-modal);
    border: 1px solid var(--border-color);
    border-radius: 20px;
    padding: 24px;
    width: 100%;
    max-width: 440px;
    box-shadow: 0 24px 60px rgba(2, 6, 14, 0.45);
    color: var(--text-main);
    display: flex;
    flex-direction: column;
    gap: 10px;
    animation: confirmAppear 0.16s ease-out;
  }

  @keyframes confirmAppear {
    from { opacity: 0; transform: scale(0.97) translateY(6px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }

  .confirm-icon {
    width: 42px;
    height: 42px;
    border-radius: 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 1.1rem;
    color: var(--color-primary);
    background: rgba(99, 102, 241, 0.12);
    border: 1px solid rgba(99, 102, 241, 0.28);
  }

  .confirm-icon.is-danger {
    color: var(--color-danger);
    background: var(--color-danger-bg);
    border-color: rgba(239, 68, 68, 0.35);
  }

  .confirm-title {
    margin: 2px 0 0 0;
    font-family: var(--font-title);
    font-size: 1.08rem;
    font-weight: 800;
    color: var(--text-main);
  }

  .confirm-message {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.5;
    color: var(--text-secondary);
    white-space: pre-line;
  }

  .confirm-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 10px;
    flex-wrap: wrap;
  }

  .confirm-btn {
    padding: 9px 18px;
    border-radius: 999px;
    font-size: 0.84rem;
    font-weight: 700;
    cursor: pointer;
    border: 1px solid var(--border-color);
    background: var(--bg-card);
    color: var(--text-main);
    transition: all 0.15s ease;
  }

  .confirm-btn.cancel:hover {
    border-color: var(--border-hover);
  }

  .confirm-btn.ok {
    border: none;
    background: var(--color-primary);
    color: #ffffff;
  }

  .confirm-btn.ok.is-danger {
    background: #dc2626;
    color: #ffffff;
  }

  .confirm-btn.ok:hover {
    filter: brightness(1.05);
  }
</style>

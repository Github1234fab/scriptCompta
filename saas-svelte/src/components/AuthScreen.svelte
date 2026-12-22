<script>
  import { onMount } from 'svelte';
  import { 
    loginWithEmail, 
    registerWithEmail, 
    sendResetPassword,
    authLoading, 
    authError 
  } from '../lib/auth.js';
  import { showToast, openCguModal } from '../lib/store.js';

  function getInitialMode() {
    if (typeof window !== 'undefined') {
      const modeParam = new URLSearchParams(window.location.search).get('mode');
      if (modeParam === 'register' || modeParam === 'signup') return 'register';
      if (modeParam === 'login') return 'login';
    }
    return 'login';
  }

  let mode = $state(getInitialMode()); // 'login' | 'register'
  let email = $state('');
  let password = $state('');
  let displayName = $state('');
  let localError = $state('');
  let showPassword = $state(false);
  let isSendingReset = $state(false);
  let resetInfo = $state('');

  // Sécurité et robustesse du mot de passe
  let hasMinLength = $derived(password.length >= 8);
  let hasUpper = $derived(/[A-Z]/.test(password));
  let hasLower = $derived(/[a-z]/.test(password));
  let hasNumber = $derived(/[0-9]/.test(password));
  let hasSpecial = $derived(/[^A-Za-z0-9]/.test(password));

  let passwordStrengthScore = $derived(
    [hasMinLength, hasUpper, hasLower, hasNumber, hasSpecial].filter(Boolean).length
  );

  let isPasswordValid = $derived(
    hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial
  );

  let strengthLabel = $derived.by(() => {
    if (!password) return '';
    if (passwordStrengthScore <= 2) return 'Faible';
    if (passwordStrengthScore <= 4) return 'Moyen';
    return 'Robuste';
  });

  let strengthClass = $derived.by(() => {
    if (!password) return '';
    if (passwordStrengthScore <= 2) return 'weak';
    if (passwordStrengthScore <= 4) return 'medium';
    return 'strong';
  });

  onMount(() => {
    clearErrors();
  });

  function clearErrors() {
    localError = '';
    resetInfo = '';
    authError.set(null);
  }

  /** Envoie l'e-mail de réinitialisation du mot de passe */
  async function handleForgotPassword() {
    clearErrors();
    if (!email.trim()) {
      localError = 'Indiquez d’abord votre adresse e-mail, puis cliquez à nouveau sur « Mot de passe oublié ? ».';
      return;
    }
    isSendingReset = true;
    try {
      await sendResetPassword(email.trim());
      resetInfo = `Un e-mail de réinitialisation vient d’être envoyé à ${email.trim()}. Regardez aussi dans vos spams.`;
      showToast('E-mail de réinitialisation envoyé.');
    } catch (err) {
      const code = /** @type {any} */ (err)?.code || '';
      if (code === 'auth/network-request-failed') {
        localError = 'Pas de connexion internet. Vérifiez votre réseau puis réessayez.';
      } else if (code === 'auth/user-not-found') {
        localError = 'Aucun compte ne correspond à cette adresse e-mail.';
      } else if (code === 'auth/invalid-email') {
        localError = 'L’adresse e-mail saisie n’est pas valide.';
      } else if (code === 'auth/too-many-requests') {
        localError = 'Trop de tentatives. Réessayez dans quelques minutes.';
      } else {
        localError = 'Impossible d’envoyer l’e-mail pour le moment. Réessayez plus tard.';
      }
    } finally {
      isSendingReset = false;
    }
  }

  /** @param {'login' | 'register'} newMode */
  function switchMode(newMode) {
    mode = newMode;
    showPassword = false;
    password = '';
    clearErrors();
  }

  /** @param {any} e */
  async function handleSubmit(e) {
    e.preventDefault();
    clearErrors();

    if (!email || !password) {
      localError = 'Veuillez remplir tous les champs.';
      return;
    }

    if (mode === 'register' && !isPasswordValid) {
      localError = 'Le mot de passe ne respecte pas les critères de sécurité exigés.';
      return;
    }

    try {
      if (mode === 'register') {
        await registerWithEmail(email, password, displayName);
        showToast('Compte créé avec succès ! Bienvenue sur ScriptCompta.');
      } else {
        await loginWithEmail(email, password);
        showToast('Connexion réussie !');
      }
    } catch (err) {
      localError = /** @type {any} */ (err)?.message || 'Une erreur est survenue.';
    }
  }
</script>

<div class="auth-page-wrapper">
  <div class="auth-card">
    
    <!-- BRANDING -->
    <div class="auth-header">
      <div style="display: flex; align-items: center; justify-content: center; gap: 12px; margin-bottom: 10px;">
        <img src="/tito-avatar.jpg" alt="Tito" style="width: 48px; height: 48px; border-radius: 50%; object-fit: cover; border: 2px solid #6366f1; box-shadow: 0 4px 12px rgba(79, 70, 229, 0.22);" />
        <span style="position: relative; display: inline-flex; align-items: baseline; font-family: var(--font-numeric, 'Fredoka', 'Outfit', sans-serif); font-size: 2.1rem; font-weight: 700; letter-spacing: -0.04em; color: var(--text-main); user-select: none; line-height: 1;">
          T<span style="position: relative; display: inline-block;">ı<svg width="16" height="14" viewBox="0 0 18 16" fill="none" style="position: absolute; top: -3px; left: 0.5px; overflow: visible;" aria-hidden="true"><circle cx="4.5" cy="9.5" r="3.4" fill="#ef4444"/><path d="M8.5 5.2L15.2 2.4L12.6 9.2L11.2 6.4L8.5 5.2Z" fill="#ef4444"/></svg></span>to
        </span>
      </div>
      <h1 class="auth-title">
        {mode === 'login' ? 'Connexion à votre espace' : 'Créer votre compte'}
      </h1>
      <p class="auth-subtitle">
        {mode === 'login' 
          ? 'Accédez à votre comptabilité sans jargon, simple et synchronisée.' 
          : 'Démarrez gratuitement en quelques secondes sans engagement.'}
      </p>
    </div>

    <!-- TABS LOGIN / REGISTER -->
    <div class="auth-tabs">
      <button 
        type="button" 
        class="tab-btn" 
        class:active={mode === 'login'}
        onclick={() => switchMode('login')}
      >
        Se connecter
      </button>
      <button 
        type="button" 
        class="tab-btn" 
        class:active={mode === 'register'}
        onclick={() => switchMode('register')}
      >
        Créer un compte
      </button>
    </div>

    {#if localError || $authError}
      <div class="auth-error-box">
        <i class="fa-solid fa-circle-exclamation"></i>
        <span>{localError || $authError}</span>
      </div>
    {/if}

    {#if resetInfo}
      <div class="auth-info-box">
        <i class="fa-solid fa-circle-check"></i>
        <span>{resetInfo}</span>
      </div>
    {/if}

    <form onsubmit={handleSubmit} class="auth-form">
      {#if mode === 'register'}
        <div class="form-group">
          <label for="auth-name" class="input-label">Nom ou Raison sociale (optionnel)</label>
          <input 
            type="text" 
            id="auth-name"
            bind:value={displayName}
            oninput={clearErrors}
            placeholder="ex: Thomas Martin"
            class="auth-input"
          />
        </div>
      {/if}

      <div class="form-group">
        <label for="auth-email" class="input-label">Adresse e-mail</label>
        <input 
          type="email" 
          id="auth-email"
          bind:value={email}
          oninput={clearErrors}
          required
          autocomplete="email"
          placeholder="nom@exemple.fr"
          class="auth-input"
        />
      </div>

      <div class="form-group">
        <label for="auth-pwd" class="input-label">Mot de passe</label>
        <div class="password-input-wrapper">
          <input 
            type={showPassword ? 'text' : 'password'} 
            id="auth-pwd"
            bind:value={password}
            oninput={clearErrors}
            required
            minlength={mode === 'register' ? 8 : 6}
            autocomplete={mode === 'register' ? 'new-password' : 'current-password'}
            placeholder="••••••••"
            class="auth-input password-input"
          />
          <button 
            type="button" 
            class="toggle-password-btn"
            onclick={() => showPassword = !showPassword}
            aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            title={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          >
            <i class="fa-regular {showPassword ? 'fa-eye-slash' : 'fa-eye'}"></i>
          </button>
        </div>

        {#if mode === 'login'}
          <div class="forgot-row">
            <button type="button" class="link-btn" onclick={handleForgotPassword} disabled={isSendingReset}>
              {isSendingReset ? 'Envoi en cours…' : 'Mot de passe oublié ?'}
            </button>
          </div>
        {/if}

        {#if mode === 'register'}
          <div class="password-security-panel">
            {#if password.length > 0}
              <div class="strength-meter-row">
                <div class="strength-bar-track">
                  <div 
                    class="strength-bar-fill {strengthClass}" 
                    style="width: {(passwordStrengthScore / 5) * 100}%;"
                  ></div>
                </div>
                <span class="strength-badge {strengthClass}">Sécurité : {strengthLabel}</span>
              </div>
            {/if}

            <div class="password-requirements">
              <div class="requirement-item" class:valid={hasMinLength}>
                <i class="fa-solid {hasMinLength ? 'fa-circle-check' : 'fa-circle-dot'}"></i>
                <span>Au moins 8 caractères</span>
              </div>
              <div class="requirement-item" class:valid={hasUpper && hasLower}>
                <i class="fa-solid {(hasUpper && hasLower) ? 'fa-circle-check' : 'fa-circle-dot'}"></i>
                <span>Majuscules et minuscules</span>
              </div>
              <div class="requirement-item" class:valid={hasNumber}>
                <i class="fa-solid {hasNumber ? 'fa-circle-check' : 'fa-circle-dot'}"></i>
                <span>Au moins un chiffre (0-9)</span>
              </div>
              <div class="requirement-item" class:valid={hasSpecial}>
                <i class="fa-solid {hasSpecial ? 'fa-circle-check' : 'fa-circle-dot'}"></i>
                <span>Au moins un symbole (@, #, $, !, %, etc.)</span>
              </div>
            </div>
          </div>
        {/if}
      </div>

      <button 
        type="submit" 
        class="submit-btn" 
        disabled={$authLoading || (mode === 'register' && !isPasswordValid)}
      >
        {#if $authLoading}
          <i class="fa-solid fa-spinner fa-spin"></i> Chargement...
        {:else if mode === 'login'}
          Accéder à mon espace ➔
        {:else}
          Créer mon compte sécurisé ➔
        {/if}
      </button>
    </form>

    <div class="auth-footer">
      {#if mode === 'login'}
        <span>Pas encore de compte ?</span>
        <button type="button" class="link-btn" onclick={() => switchMode('register')}>
          Créer un compte gratuit
        </button>
      {:else}
        <span>Déjà un compte ?</span>
        <button type="button" class="link-btn" onclick={() => switchMode('login')}>
          Se connecter
        </button>
      {/if}
    </div>

    <div style="margin-top: 14px; text-align: center; font-size: 0.74rem; color: #94a3b8; line-height: 1.4;">
      En continuant, vous acceptez nos 
      <button 
        type="button" 
        onclick={openCguModal} 
        style="background: transparent; border: none; color: #38bdf8; text-decoration: underline; cursor: pointer; padding: 0; font-size: inherit; font-family: inherit; font-weight: 600;"
      >
        Conditions Générales d'Utilisation (CGU)
      </button>
    </div>

  </div>
</div>

<style>
  .auth-page-wrapper {
    min-height: 100vh;
    width: 100%;
    background: #2b3240;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 30px 20px;
    box-sizing: border-box;
    font-family: inherit;
  }

  .auth-card {
    max-width: 480px;
    width: 100%;
    background: #ffffff;
    border-radius: 20px;
    padding: 36px 36px 32px 36px;
    box-shadow: 0 20px 45px -10px rgba(0, 0, 0, 0.35);
    box-sizing: border-box;
  }

  .auth-header {
    margin-bottom: 22px;
    text-align: left;
  }

  .auth-title {
    font-size: 1.55rem;
    font-weight: 800;
    color: #0f172a;
    margin: 0 0 6px 0;
    letter-spacing: -0.02em;
    line-height: 1.25;
  }

  .auth-subtitle {
    font-size: 0.88rem;
    color: #64748b;
    line-height: 1.45;
    margin: 0;
  }

  .auth-tabs {
    display: flex;
    background: #f1f5f9;
    padding: 4px;
    border-radius: 10px;
    margin-bottom: 22px;
    gap: 4px;
  }

  .tab-btn {
    flex: 1;
    padding: 8px 12px;
    font-size: 0.85rem;
    font-weight: 700;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    background: transparent;
    color: #64748b;
    transition: all 0.18s ease;
  }

  .tab-btn.active {
    background: #ffffff;
    color: #0f172a;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
  }

  .auth-error-box {
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: #b91c1c;
    padding: 10px 14px;
    border-radius: 8px;
    font-size: 0.82rem;
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 18px;
  }

  .auth-info-box {
    background: #ecfdf5;
    border: 1px solid #a7f3d0;
    color: #047857;
    padding: 10px 14px;
    border-radius: 8px;
    font-size: 0.82rem;
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 18px;
  }

  .forgot-row {
    display: flex;
    justify-content: flex-end;
    margin-top: 6px;
  }

  .auth-form {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .input-label {
    font-size: 0.84rem;
    font-weight: 700;
    color: #0f172a;
  }

  .auth-input {
    width: 100%;
    padding: 11px 14px;
    font-size: 0.9rem;
    color: #0f172a;
    background: #ffffff;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    box-sizing: border-box;
    outline: none;
    transition: border-color 0.2s, box-shadow 0.2s;
  }

  .auth-input:focus {
    border-color: #2563eb;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
  }

  .password-input-wrapper {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
  }

  .password-input {
    padding-right: 44px;
  }

  .toggle-password-btn {
    position: absolute;
    right: 6px;
    background: transparent;
    border: none;
    padding: 8px 10px;
    color: #64748b;
    cursor: pointer;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.95rem;
    transition: color 0.15s ease, background 0.15s ease;
  }

  .toggle-password-btn:hover {
    color: #0f172a;
    background: #f1f5f9;
  }

  .password-security-panel {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 4px;
    padding: 10px 12px;
    background: #f8fafc;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
  }

  .strength-meter-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 6px;
    border-bottom: 1px solid #edf2f7;
  }

  .strength-bar-track {
    flex: 1;
    height: 5px;
    background: #e2e8f0;
    border-radius: 999px;
    overflow: hidden;
  }

  .strength-bar-fill {
    height: 100%;
    transition: width 0.25s ease, background-color 0.25s ease;
    border-radius: 999px;
  }

  .strength-bar-fill.weak {
    background-color: #ef4444;
  }

  .strength-bar-fill.medium {
    background-color: #f59e0b;
  }

  .strength-bar-fill.strong {
    background-color: #10b981;
  }

  .strength-badge {
    font-size: 0.73rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  .strength-badge.weak {
    color: #b91c1c;
  }

  .strength-badge.medium {
    color: #d97706;
  }

  .strength-badge.strong {
    color: #047857;
  }

  .password-requirements {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .requirement-item {
    font-size: 0.76rem;
    color: #64748b;
    display: flex;
    align-items: center;
    gap: 7px;
    line-height: 1.35;
    transition: color 0.15s ease;
  }

  .requirement-item.valid {
    color: #15803d;
    font-weight: 600;
  }

  .requirement-item i {
    font-size: 0.72rem;
    flex-shrink: 0;
    color: #cbd5e1;
  }

  .requirement-item.valid i {
    color: #16a34a;
  }

  .submit-btn {
    margin-top: 6px;
    width: 100%;
    padding: 12px;
    background: #090d16;
    color: #ffffff;
    font-size: 0.92rem;
    font-weight: 700;
    border-radius: 8px;
    border: none;
    cursor: pointer;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    transition: background 0.18s ease, transform 0.12s ease;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .submit-btn:hover:not(:disabled) {
    background: #1e293b;
    transform: translateY(-1px);
  }

  .submit-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .auth-footer {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid #f1f5f9;
    text-align: center;
    font-size: 0.82rem;
    color: #64748b;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .link-btn {
    background: none;
    border: none;
    color: #2563eb;
    font-weight: 700;
    cursor: pointer;
    padding: 0;
    font-size: inherit;
  }

  .link-btn:hover {
    text-decoration: underline;
  }
</style>

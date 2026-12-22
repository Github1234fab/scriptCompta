<script>
  /**
   * Custom Tito 3D-clay SVG mood faces — unified warm honey-clay character.
   * @type {{ mood?: 'happy' | 'ugh' | 'okay' | 'cry' | 'proud', size?: number }}
   */
  let { mood = 'happy', size = 32 } = $props();
</script>

<span class="tito-mood" style="width: {size}px; height: {size}px;" aria-hidden="true">
  <svg viewBox="0 0 40 40" width={size} height={size} fill="none">
    <defs>
      <radialGradient id="tm-base-{mood}" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#fef3c7" />
        <stop offset="52%" stop-color="#fcd34d" />
        <stop offset="100%" stop-color="#f59e0b" />
      </radialGradient>
    </defs>

    <!-- Sphère argile 3D unifiée -->
    <circle cx="20" cy="20" r="18" fill="url(#tm-base-{mood})" />
    <!-- Reflet doux haut-gauche -->
    <ellipse cx="13.5" cy="10.4" rx="5.5" ry="2.7" transform="rotate(-24 13.5 10.4)" fill="#ffffff" opacity="0.52" />

    {#if mood === 'happy'}
      <!-- Content (CA encaissé) : yeux rieurs ^ ^, joues rosées, grand sourire -->
      <ellipse cx="10.5" cy="22.5" rx="2.6" ry="1.5" fill="#f43f5e" opacity="0.22" />
      <ellipse cx="29.5" cy="22.5" rx="2.6" ry="1.5" fill="#f43f5e" opacity="0.22" />
      <path d="M11.5 18.2 C12.6 15.2, 15.6 15.2, 16.7 18.2" stroke="#5c3317" stroke-width="2.3" stroke-linecap="round" />
      <path d="M23.3 18.2 C24.4 15.2, 27.4 15.2, 28.5 18.2" stroke="#5c3317" stroke-width="2.3" stroke-linecap="round" />
      <path d="M13 23.2 C14.5 29.2, 25.5 29.2, 27 23.2 Z" fill="#5c3317" />
      <path d="M16.2 26.8 C18.2 28.3, 21.8 28.3, 23.8 26.8 C22.4 25.4, 17.6 25.4, 16.2 26.8 Z" fill="#fb7185" />

    {:else if mood === 'ugh'}
      <!-- Légèrement contrarié / moue "bof" (Frais pro) : yeux un peu blasés, petite bouche de travers -->
      <circle cx="14.5" cy="18.2" r="2.1" fill="#5c3317" />
      <circle cx="25.5" cy="18.2" r="2.1" fill="#5c3317" />
      <path d="M11.6 15.2 L16.8 16.2" stroke="#5c3317" stroke-width="1.9" stroke-linecap="round" />
      <path d="M28.4 15.2 L23.2 16.2" stroke="#5c3317" stroke-width="1.9" stroke-linecap="round" />
      <path d="M15 26.2 C18 25.4, 21.8 25.2, 25 24.4" stroke="#5c3317" stroke-width="2.2" stroke-linecap="round" />

    {:else if mood === 'okay'}
      <!-- Assez content (Avant URSSAF) : yeux brillants, petit sourire serein -->
      <circle cx="14.5" cy="17.8" r="2.3" fill="#5c3317" />
      <circle cx="13.8" cy="17" r="0.75" fill="#ffffff" />
      <circle cx="25.5" cy="17.8" r="2.3" fill="#5c3317" />
      <circle cx="24.8" cy="17" r="0.75" fill="#ffffff" />
      <ellipse cx="10.8" cy="22.4" rx="2.4" ry="1.4" fill="#f43f5e" opacity="0.18" />
      <ellipse cx="29.2" cy="22.4" rx="2.4" ry="1.4" fill="#f43f5e" opacity="0.18" />
      <path d="M14.5 24.4 C16.5 27.4, 23.5 27.4, 25.5 24.4" stroke="#5c3317" stroke-width="2.3" stroke-linecap="round" />

    {:else if mood === 'cry'}
      <!-- Qui pleure (URSSAF) : sourcils penchés, grosses coulées de larmes bien visibles, bouche triste -->
      <path d="M10.2 19.2 L10.2 31.8 C10.2 34.4, 16.4 34.4, 16.4 31.8 L16.4 19.2 Z" fill="#0ea5e9" opacity="0.92" />
      <path d="M23.6 19.2 L23.6 31.8 C23.6 34.4, 29.8 34.4, 29.8 31.8 L29.8 19.2 Z" fill="#0ea5e9" opacity="0.92" />
      <!-- Petits reflets brillants sur les larmes -->
      <path d="M12.1 21.5 L12.1 29.5" stroke="#bae6fd" stroke-width="1.4" stroke-linecap="round" opacity="0.85" />
      <path d="M25.5 21.5 L25.5 29.5" stroke="#bae6fd" stroke-width="1.4" stroke-linecap="round" opacity="0.85" />
      <path d="M10.2 18.4 C11.8 16.4, 15 16.4, 16.6 18.4" stroke="#5c3317" stroke-width="2.3" stroke-linecap="round" />
      <path d="M23.4 18.4 C25 16.4, 28.2 16.4, 29.8 18.4" stroke="#5c3317" stroke-width="2.3" stroke-linecap="round" />
      <path d="M10.8 14.4 L15.8 13" stroke="#5c3317" stroke-width="1.9" stroke-linecap="round" />
      <path d="M29.2 14.4 L24.2 13" stroke="#5c3317" stroke-width="1.9" stroke-linecap="round" />
      <path d="M16.4 28.6 C17.8 24.8, 22.2 24.8, 23.6 28.6" stroke="#5c3317" stroke-width="2.3" stroke-linecap="round" />

    {:else if mood === 'proud'}
      <!-- Content de lui (Revenu net) : lunettes de soleil stylées, sourire fier -->
      <rect x="7.8" y="14.2" width="10.8" height="7.4" rx="3.4" fill="#0f172a" />
      <rect x="21.4" y="14.2" width="10.8" height="7.4" rx="3.4" fill="#0f172a" />
      <path d="M18.4 17.2 L21.6 17.2" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round" />
      <path d="M10.4 19.6 L13.4 15.8" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity="0.55" />
      <path d="M24 19.6 L27 15.8" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity="0.55" />
      <path d="M14.5 25.8 C17.8 29.2, 23.8 28.4, 26.8 24.4" stroke="#5c3317" stroke-width="2.4" stroke-linecap="round" />
    {/if}
  </svg>
</span>

<style>
  .tito-mood {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    filter: drop-shadow(0 3px 5px rgba(15, 23, 42, 0.14));
    transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .tito-mood:hover {
    transform: translateY(-2px) scale(1.1);
  }
</style>

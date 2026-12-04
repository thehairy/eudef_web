<script setup lang="ts">
/* Schmale Fußzeile wie Login.dc.html (Login, Impressum, Datenschutz). Die Landingpage hat die große Fußzeile aus Main.dc.html. */
const year = new Date().getFullYear()
</script>

<template>
  <footer style="border-top: 1px solid var(--line); background: var(--bg-deep)">
    <div
      class="c-dim t-12 pt-wrap g-12"
      style="max-width: 1440px; margin: 0 auto; padding: 20px 32px; box-sizing: border-box; justify-content: space-between"
    >
      <span>© {{ year }} EUDEF – European Defence Force</span>
      <span class="pt-flex g-20"><NuxtLink
        to="/impressum"
        style="color: var(--ink-muted)"
      >Impressum</NuxtLink><NuxtLink
        to="/datenschutz"
        style="color: var(--ink-muted)"
      >Datenschutz</NuxtLink></span>
    </div>
  </footer>
</template>

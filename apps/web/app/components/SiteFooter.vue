<script setup lang="ts">
/* Schmale Fußzeile wie Login.dc.html (Login, Impressum, Datenschutz). Die Landingpage hat die große Fußzeile aus Main.dc.html. */
const year = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-t-line bg-bg-deep">
    <div
      class="text-ink-dim text-[12px] flex flex-wrap gap-3 max-w-[1440px] my-0 mx-auto py-5 px-8 box-border justify-between"
    >
      <span>© {{ year }} EUDEF – European Defence Force</span>
      <span class="flex gap-5"><NuxtLink
        class="text-ink-muted"
        to="/impressum"
      >Impressum</NuxtLink><NuxtLink
        class="text-ink-muted"
        to="/datenschutz"
      >Datenschutz</NuxtLink></span>
    </div>
  </footer>
</template>

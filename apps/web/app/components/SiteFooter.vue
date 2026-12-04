<script setup lang="ts">
const config = useRuntimeConfig()
const year = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-line bg-bg-deep">
    <div class="mx-auto flex max-w-(--content-max) flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 type-caption text-ink-dim sm:px-8">
      <span>© {{ year }} EUDEF – European Defence Force</span>
      <NuxtLink
        to="/impressum"
        class="hover:text-ink"
      >Impressum</NuxtLink>
      <NuxtLink
        to="/datenschutz"
        class="hover:text-ink"
      >Datenschutz</NuxtLink>
      <a
        v-if="config.public.discordInvite"
        :href="config.public.discordInvite"
        target="_blank"
        rel="noopener noreferrer"
        class="hover:text-ink"
      >Discord</a>
      <span class="ml-auto">Community-Projekt. Arma 3 ist eine Marke von Bohemia Interactive.</span>
    </div>
  </footer>
</template>

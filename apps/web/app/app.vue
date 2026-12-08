<template>
  <UApp :locale="de">
    <!-- Entwicklerportal › 08: Band „Du siehst das Portal als …“ auf jeder Seite, solange eine Ansicht läuft -->
    <ViewAsBanner />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>

<script setup lang="ts">
import { de } from '@nuxt/ui/locale'

/* Persönliche Akzentfarbe (Blau ist Standard, siehe main.css) */
const { me } = useAuth()
useSiteSeo()
useHead({
  htmlAttrs: {
    'data-accent': computed(() => {
      const accent = me.value && 'settings' in me.value ? me.value.settings?.accent : undefined
      return accent && accent !== 'blue' ? accent : undefined
    }),
  },
})
</script>

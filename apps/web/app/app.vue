<template>
  <UApp :locale="de">
    <!-- Entwicklerportal › 08: Band „Du siehst das Portal als …“ auf jeder Seite, solange eine Ansicht läuft -->
    <ViewAsBanner />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <ClientOnly><AppIdle /></ClientOnly>
  </UApp>
</template>

<script setup lang="ts">
import { de } from '@nuxt/ui/locale'
import interLatin400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url'
import rajdhaniLatin700 from '@fontsource/rajdhani/files/rajdhani-latin-700-normal.woff2?url'

/* Persönliche Akzentfarbe (Blau ist Standard, siehe main.css) */
const { me } = useAuth()
useSiteSeo()
useHead({
  /* Fließtext und Überschriften gleich mitladen, damit beim ersten Aufruf kaum die Ersatzschrift aufblitzt */
  link: [interLatin400, rajdhaniLatin700].map(href => ({ rel: 'preload', as: 'font', type: 'font/woff2', href, crossorigin: '' })),
  htmlAttrs: {
    'data-accent': computed(() => {
      const accent = me.value && 'settings' in me.value ? me.value.settings?.accent : undefined
      return accent && accent !== 'blue' ? accent : undefined
    }),
  },
})
</script>

<template>
  <UApp :locale="de">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>

<script setup lang="ts">
import { de } from '@nuxt/ui/locale'

/* Persönliche Akzentfarbe (Blau ist Standard, siehe main.css) */
const { me } = useAuth()
useHead({
  htmlAttrs: {
    'data-accent': computed(() => {
      const accent = me.value && 'settings' in me.value ? me.value.settings?.accent : undefined
      return accent && accent !== 'blue' ? accent : undefined
    }),
  },
})
</script>

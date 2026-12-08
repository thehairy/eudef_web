<script setup lang="ts">
/* Alte Adresse der AAR-Statistik (Adminpanel, bis 08.12.2026): leitet auf 02.2 Statistik weiter, Filter bleiben */
definePageMeta({ layout: 'portal' })
const route = useRoute()
await navigateTo({ path: '/portal/statistik', query: route.query }, { replace: true })
</script>

<template>
  <div />
</template>

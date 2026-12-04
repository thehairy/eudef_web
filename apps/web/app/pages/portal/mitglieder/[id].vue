<script setup lang="ts">
/* Fremdes Dossier per Klick auf einen Namen (DO-01) */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Dossier · EUDEF', robots: 'noindex' })
const route = useRoute()
const id = computed(() => Number(route.params.id))
</script>

<template>
  <MemberDossier :member-id="id" />
</template>

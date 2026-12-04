<script setup lang="ts">
/* Fremdes Dossier per Klick auf einen Namen (DO-01) */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Dossier · EUDEF', robots: 'noindex' })
const route = useRoute()
const id = computed(() => Number(route.params.id))
</script>

<template>
  <div class="flex flex-col gap-4">
    <NuxtLink
      to="/portal/mitglieder"
      class="type-body-s text-ink-soft hover:text-ink"
    >
      ← Mitglieder
    </NuxtLink>
    <MemberDossier :member-id="id" />
  </div>
</template>

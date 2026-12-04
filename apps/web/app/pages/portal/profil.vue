<script setup lang="ts">
/* „Mein Profil“ öffnet das eigene Dossier (DO-01); Urlaub beantragt man hier (MG-06) */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Mein Profil · EUDEF', robots: 'noindex' })
const { me } = useAuth()
const id = computed(() => (me.value && 'member' in me.value && me.value.member ? me.value.member.id : null))
</script>

<template>
  <MemberDossier
    v-if="id"
    :member-id="id"
  />
</template>

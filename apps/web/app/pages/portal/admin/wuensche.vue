<script setup lang="ts">
/* Frühere Adresse des Ticket-Boards (Adminpanel › Wünsche): jetzt Entwicklerportal › 09 Tickets, ?t=<Nummer> bleibt */
definePageMeta({ layout: 'portal' })
const route = useRoute()
await navigateTo({ path: '/entwickler/tickets', query: route.query }, { replace: true, redirectCode: 301 })
</script>

<template>
  <div />
</template>

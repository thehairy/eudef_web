<script setup lang="ts">
/*
 * Vergangenes Event: Gehört der Einsatz zu einer Mission aus dem Portal, leitet die Seite auf die Einsatzseite der
 * Mission (Reiter „03 After Action Report“) weiter, damit Slotliste, Briefing, Bilder und Bingo als Reiter erreichbar
 * bleiben; `?feedback=1` (Dashboard „Feedback geben“) und `?anwaerter=1` werden mitgenommen. Nur Einsätze ohne Mission (z. B. Import)
 * zeigen den Bericht hier als eigene Seite.
 */
definePageMeta({ layout: 'portal' })
const route = useRoute()
const id = computed(() => Number(route.params.id))
/* Derselbe Schlüssel wie in EventReport: die Daten werden nur einmal geladen */
const { data: ev } = await useFetch<{ title: string, missionId: number | null }>(() => `/api/events/${id.value}`, { key: `event-${id.value}` })
if (ev.value?.missionId) {
  await navigateTo({ path: `/portal/missionen/${ev.value.missionId}`, query: { tab: 'aar', ...(route.query.feedback ? { feedback: String(route.query.feedback) } : {}), ...(route.query.anwaerter ? { anwaerter: String(route.query.anwaerter) } : {}) } }, { replace: true })
}
useSeoMeta({ title: () => `${ev.value?.title ?? 'Einsatz'} · EUDEF`, robots: 'noindex' })
</script>

<template>
  <PortalPage
    title="Einsatz"
    :crumb="ev ? `Missionen / ${ev.title}` : 'Missionen / Einsatz'"
  >
    <EuButton
      to="/portal/missionen"
      variant="ghost"
      size="s"
      class="mb-4"
    >
      <EuGlyph name="arrow-left" /> Alle Missionen
    </EuButton>
    <EventReport
      :event-id="id"
    />
  </PortalPage>
</template>

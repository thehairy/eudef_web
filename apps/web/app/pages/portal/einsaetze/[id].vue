<script setup lang="ts">
/* Vergangenes Event: Kopf, Feedback, Nachbearbeitung, Bericht und Besetzung stehen in EventReport (auch im AAR-Reiter der Einsatzseite) */
definePageMeta({ layout: 'portal' })
const route = useRoute()
const id = computed(() => Number(route.params.id))
/* Titel aus den Daten, die EventReport unter demselben Schlüssel lädt */
const { data: ev } = useNuxtData<{ title: string }>(`event-${id.value}`)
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
      ← Alle Missionen
    </EuButton>
    <EventReport
      :event-id="id"
    />
  </PortalPage>
</template>

<script setup lang="ts">
/* Unterpunkte des Adminpanels, die mit späteren Ausbaustufen kommen (06.1 bis 06.5) */
import { ADMIN_AREAS } from '@eudef/domain'

definePageMeta({ layout: 'portal' })
const route = useRoute()
const area = computed(() => ADMIN_AREAS.find(a => a.key === route.params.bereich))
const LATER: Record<string, string> = {
  slotvorlagen: 'Missionen & Slotlisten',
  rollen: 'Missionen & Slotlisten',
  katalog: 'Missionen & Slotlisten',
  raenge: 'Beförderung & Sanktionen',
  sanktionen: 'Beförderung & Sanktionen',
}
/* Seitentitel wie in der Demo */
const TITLE: Record<string, string> = {
  slotvorlagen: 'Slotvorlagen & Begrenzungen',
  rollen: 'Rollen & Bereiche',
  katalog: 'Karten, Loadouts & Funkgeräte',
  raenge: 'Ränge & Beförderung',
  sanktionen: 'Sanktionen',
}
useSeoMeta({ title: () => `${area.value?.label ?? 'Adminpanel'} · EUDEF`, robots: 'noindex' })
</script>

<template>
  <PortalPage :title="area ? (TITLE[area.key] ?? area.label) : 'Nicht gefunden'">
    <p
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      <template v-if="area && LATER[area.key]">
        Dieser Bereich folgt mit der Ausbaustufe „{{ LATER[area.key] }}“.
      </template>
      <template v-else>
        Diesen Bereich gibt es nicht.
      </template>
    </p>
  </PortalPage>
</template>

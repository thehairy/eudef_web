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
useSeoMeta({ title: () => `${area.value?.label ?? 'Adminpanel'} · EUDEF`, robots: 'noindex' })
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader
      :no="`${area?.no ?? '06'} · ADMINPANEL`"
      :title="area?.label ?? 'Nicht gefunden'"
    />
    <p class="eu-card p-5 type-body-s text-ink-muted">
      <template v-if="area && LATER[area.key]">
        Dieser Bereich folgt mit der Ausbaustufe „{{ LATER[area.key] }}“.
      </template>
      <template v-else>
        Diesen Bereich gibt es nicht.
      </template>
    </p>
  </div>
</template>

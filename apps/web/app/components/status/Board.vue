<script setup lang="ts">
/** Ganze Statusseite: Gesamtstatus, Dienste, Meldungen. Für 05.3 (Mitglieder) und /status (öffentlich). */
import { isGameserverKey, type OverallState } from '@eudef/domain'
import type { NoticeData } from './Notices.vue'
import type { ServiceData } from './Service.vue'
import { fmtWhen } from '~/utils/format'

const props = defineProps<{
  data: { checkedAt: string | null, overall: OverallState, services: ServiceData[], notices: NoticeData[], publicPage: boolean }
  audience: 'public' | 'member' | 'manager'
}>()

const banner = computed(() => {
  const d = props.data
  const bad = (st: string) => d.services.filter(s => s.state === st).map(s => s.label)
  const names = (list: string[]) => list.join(', ').replace(/, ([^,]*)$/, ' und $1')
  const offGame = d.services.some(s => isGameserverKey(s.key) && s.state === 'off')
  switch (d.overall) {
    case 'down': return { state: 'down' as const, title: `Störung: ${names(bad('down'))}`, sub: d.services.length > bad('down').length ? 'Alle anderen Dienste laufen.' : 'Kein Dienst erreichbar.' }
    case 'maint': return { state: 'maint' as const, title: `Wartung: ${names(bad('maint'))}`, sub: 'Details in den Meldungen unten.' }
    case 'slow': return { state: 'slow' as const, title: 'Teilweise eingeschränkt', sub: `${names(bad('slow'))} ${bad('slow').length > 1 ? 'antworten' : 'antwortet'} langsam. Alles andere läuft normal.` }
    case 'partial-unknown': return { state: 'unknown' as const, title: 'Betriebsbereit – eine Prüfung fehlt', sub: `${names(bad('unknown'))} lässt sich gerade nicht prüfen. Alle geprüften Dienste laufen.` }
    case 'unknown': return { state: 'unknown' as const, title: d.services.length ? 'Zustand unbekannt' : 'Noch keine Prüfung', sub: d.services.length ? 'Die Prüfungen liefern gerade kein Ergebnis.' : 'Die erste Prüfung läuft im nächsten Minutentakt.' }
    default: return { state: 'ok' as const, title: 'Alle Systeme betriebsbereit', sub: offGame ? 'Gameserver planmäßig aus – heute kein Einsatz.' : `${names(d.services.map(s => s.label))} antworten normal.` }
  }
})
</script>

<template>
  <div class="flex flex-col gap-5">
    <div
      class="flex flex-wrap items-center gap-x-6 gap-y-3.5 rounded-md border border-l-4 border-line bg-surface-200 px-5.5 py-4.5"
      :class="{
        'border-l-ok-text': banner.state === 'ok',
        'border-l-warn': banner.state === 'slow',
        'border-l-danger': banner.state === 'down',
        'border-l-accent': banner.state === 'maint',
        'border-l-ink-dim': banner.state === 'unknown',
      }"
      data-testid="status-banner"
      :data-state="data.overall"
    >
      <StatusDot
        :state="banner.state"
        size="l"
      />
      <div class="min-w-0">
        <h2 class="m-0 font-display text-[24px] leading-[1.1] font-bold uppercase">
          {{ banner.title }}
        </h2>
        <p class="mt-1 mb-0 text-[13px] text-ink-muted">
          {{ banner.sub }}
        </p>
      </div>
      <div class="ml-auto flex flex-col items-end gap-1 font-mono text-[11px] tracking-[0.04em] text-ink-dim">
        <span v-if="data.checkedAt">Zuletzt geprüft {{ fmtWhen(data.checkedAt) }}</span>
        <span>Prüfung jede Minute</span>
      </div>
    </div>

    <div
      v-if="data.services.length"
      class="grid grid-cols-1 gap-4 min-[1000px]:grid-cols-2"
    >
      <StatusService
        v-for="s in data.services"
        :key="s.key"
        :service="s"
        :audience="audience"
      />
    </div>

    <EuCard data-testid="status-notices">
      <template #head>
        <EuLabel>MELDUNGEN · STÖRUNGEN &amp; WARTUNGEN</EuLabel>
      </template>
      <template #aside>
        <slot name="notices-aside" />
      </template>
      <StatusNotices :notices="data.notices" />
    </EuCard>

    <div class="flex flex-wrap gap-x-4.5 gap-y-1.5 text-[12px] text-ink-dim">
      <template v-if="audience === 'public'">
        <span>Mitglieder sehen im Portal (Statussymbol oben rechts) Adressen, Spielerzahlen und Details.</span>
        <span>Störung bemerkt? Sag im Discord Bescheid.</span>
      </template>
      <template v-else>
        <span>Die Prüfung läuft auf dem Portal-Server. Ist das Portal selbst weg, kann es das nicht anzeigen.</span>
        <span v-if="data.publicPage">Öffentliche Fassung ohne Adressen und Namen: <NuxtLink
          to="/status"
          class="text-accent-text"
        >/status</NuxtLink></span>
      </template>
    </div>
  </div>
</template>

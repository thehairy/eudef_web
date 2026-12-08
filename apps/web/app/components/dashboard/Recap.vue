<script setup lang="ts">
/*
 * Dashboard-Zeitachse, oberster Abschnitt „Rückblick“: gedämpft, bei jedem Aufruf nur eine Zeile, aufklappbar.
 * Neuigkeiten seit dem letzten Besuch, letzter Einsatz mit AAR (DB-04), eigene Zahlen der letzten 30 Tage
 * und die Mitgliederzahlen der Einheit (DB-03).
 */
import type { DashboardTasks } from '../../../server/lib/dashboard'

const props = defineProps<{
  lastAar: DashboardTasks['lastAar'] | null | undefined
  stats: { label: string, value: string | number, sub: string }[]
}>()

const { data } = await useFetch('/api/dashboard/recap', { key: 'dash-recap' })

// Immer eingeklappt beim Aufruf (Wunsch 07.12.2026), damit „Jetzt“ ohne Scrollen sichtbar ist
const open = ref(false)
function toggle() {
  open.value = !open.value
}

const KIND: Record<string, { code: string, cls: string }> = {
  promotion: { code: 'BEF', cls: 'text-gold-text' },
  join: { code: 'NEU', cls: 'text-ok-text' },
  aar: { code: 'AAR', cls: 'text-accent-text' },
  mission: { code: 'MIS', cls: 'text-accent-text' },
  milestone: { code: 'AUS', cls: 'text-accent-olive-text' },
  modset: { code: 'MOD', cls: 'text-ink-soft' },
  changelog: { code: 'POR', cls: 'text-ink-soft' },
}
const whenFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' })
const sinceText = computed(() => {
  if (!data.value) return ''
  return data.value.firstVisit ? 'letzte 7 Tage' : `seit ${whenFmt.format(new Date(data.value.since)).replaceAll(',', '')}`
})
const items = computed(() => (data.value?.items ?? []).map(i => ({ ...i, ...KIND[i.kind]!, day: dayFmt.format(new Date(i.at)).replace(',', '') })))
const summary = computed(() => {
  const n = data.value?.freshCount ?? 0
  const news = n ? `${n} ${n === 1 ? 'Neuigkeit' : 'Neuigkeiten'} seit deinem letzten Besuch` : 'Nichts Neues seit deinem letzten Besuch'
  return props.lastAar ? `${news} · letzter Einsatz ${props.lastAar.title}` : news
})
const me = computed(() => data.value?.me)
const peak = computed(() => Math.max(1, ...(me.value?.perWeek ?? [])))
</script>

<template>
  <DashboardTimelineRow
    label="Rückblick"
    :sub="sinceText"
    tone="past"
  >
    <div
      class="flex flex-col gap-2.5 text-ink-muted"
      data-testid="dash-recap"
    >
      <div class="flex flex-wrap items-center gap-2.5 text-[14px]">
        <span>{{ summary }}</span>
        <button
          type="button"
          class="ml-auto min-h-9 cursor-pointer rounded-sm border-0 bg-transparent px-2.5 text-[13px] font-semibold text-ink-muted hover:text-ink"
          :aria-expanded="open"
          aria-controls="dash-recap-body"
          data-testid="dash-recap-toggle"
          @click="toggle"
        >
          {{ open ? 'Einklappen' : 'Aufklappen' }}
        </button>
      </div>
      <div
        v-show="open"
        id="dash-recap-body"
        class="flex flex-col gap-3"
      >
        <div class="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] items-start gap-3">
          <div class="rounded-md border border-line bg-surface-100 px-4 py-3">
            <EuLabel class="text-ink-dim">
              SEIT DEINEM LETZTEN BESUCH
            </EuLabel>
            <ul
              v-if="items.length"
              class="m-0 mt-1 list-none p-0"
              data-testid="dash-recap-items"
            >
              <li
                v-for="(i, n) in items"
                :key="n"
                class="grid grid-cols-[28px_minmax(0,1fr)_auto] items-start gap-2.5 border-b border-line py-1.75 text-[13px] last:border-b-0"
                :data-fresh="i.fresh"
              >
                <span
                  class="grid h-5.5 place-items-center rounded-xs bg-surface-300 font-mono text-[9px]"
                  :class="i.cls"
                  aria-hidden="true"
                >{{ i.code }}</span>
                <NuxtLink
                  v-if="i.to"
                  :to="i.to"
                  class="no-underline hover:underline"
                  :class="i.fresh ? 'text-ink-soft' : 'text-ink-dim'"
                >{{ i.text }}</NuxtLink>
                <span
                  v-else
                  :class="i.fresh ? 'text-ink-soft' : 'text-ink-dim'"
                >{{ i.text }}</span>
                <span class="whitespace-nowrap font-mono text-[11px] text-ink-dim">{{ i.day }}</span>
              </li>
            </ul>
            <p
              v-else
              class="m-0 mt-2 text-[13px] text-ink-dim"
            >
              Ruhige Tage, nichts Neues.
            </p>
          </div>

          <div
            v-if="lastAar"
            class="flex flex-col gap-2 rounded-md border border-line bg-surface-100 px-4 py-3"
            data-testid="dash-last-aar"
          >
            <EuLabel class="text-ink-dim">
              LETZTER EINSATZ · AFTER ACTION REPORT
            </EuLabel>
            <span class="text-[15px] font-semibold text-ink-soft">{{ lastAar.title }}</span>
            <span class="font-mono text-[12px]">{{ lastAar.date }} · {{ lastAar.map }} · {{ lastAar.count }} Teilnehmer</span>
            <NuxtLink
              :to="`/portal/einsaetze/${lastAar.id}`"
              class="mt-auto font-mono text-[12px] text-accent-text no-underline hover:underline"
            >
              AAR öffnen <EuGlyph name="arrow-right" />
            </NuxtLink>
          </div>

          <NuxtLink
            v-if="data?.galleryWeek"
            :to="`/portal/missionen/${data.galleryWeek.missionId}?tab=bilder&bild=${data.galleryWeek.id}`"
            class="flex flex-col gap-2 overflow-hidden rounded-md border border-line bg-surface-100 text-ink-muted no-underline hover:border-line-strong"
            data-testid="dash-gallery-week"
          >
            <img
              :src="data.galleryWeek.thumb"
              :alt="data.galleryWeek.title || 'Bild der Woche'"
              class="block aspect-video w-full object-cover"
              loading="lazy"
            >
            <span class="flex flex-col gap-1 px-4 pb-3">
              <EuLabel class="text-gold-text">BILD DER WOCHE · KW {{ data.galleryWeek.weekNo }}</EuLabel>
              <span class="text-[15px] font-semibold text-ink-soft">{{ data.galleryWeek.title || 'Ohne Titel' }}</span>
              <span class="font-mono text-[12px]">{{ data.galleryWeek.missionTitle }}{{ data.galleryWeek.by ? ` · von ${data.galleryWeek.by}` : '' }} · {{ data.galleryWeek.votes }} {{ data.galleryWeek.votes === 1 ? 'Stimme' : 'Stimmen' }}</span>
            </span>
          </NuxtLink>

          <div
            v-if="me"
            class="flex flex-col gap-2.5 rounded-md border border-line bg-surface-100 px-4 py-3"
            data-testid="dash-recap-me"
          >
            <EuLabel class="text-ink-dim">
              DU · LETZTE 30 TAGE
            </EuLabel>
            <div class="grid grid-cols-3 gap-2">
              <div>
                <div class="font-mono text-[22px] text-ink-soft">
                  {{ me.hours.toLocaleString('de-DE') }}
                </div>
                <EuLabel class="text-ink-dim">
                  STUNDEN
                </EuLabel>
              </div>
              <div>
                <div class="font-mono text-[22px] text-ink-soft">
                  {{ me.operations }}
                </div>
                <EuLabel class="text-ink-dim">
                  EINSÄTZE
                </EuLabel>
              </div>
              <div>
                <div class="font-mono text-[22px] text-ink-soft">
                  {{ me.feedback }}
                </div>
                <EuLabel class="text-ink-dim">
                  FEEDBACKS
                </EuLabel>
              </div>
            </div>
            <div
              class="flex h-7 items-end gap-0.75"
              role="img"
              :aria-label="`Einsatzstunden je Woche, letzte 10 Wochen: ${me.perWeek.join(', ')}`"
            >
              <span
                v-for="(h, n) in me.perWeek"
                :key="n"
                class="flex-1 rounded-t-[1px]"
                :class="h ? 'bg-accent/45' : 'bg-line-strong'"
                :style="{ height: `${h ? Math.max(8, Math.round((h / peak) * 100)) : 6}%` }"
              />
            </div>
          </div>
        </div>
        <EuStats
          min="200px"
          class="opacity-90"
          data-testid="dash-stats"
        >
          <EuStat
            v-for="st in stats"
            :key="st.label"
            :label="st.label"
            :value="st.value"
            :sub="st.sub"
          />
        </EuStats>
      </div>
    </div>
  </DashboardTimelineRow>
</template>

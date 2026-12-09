<script setup lang="ts">
/** Meldungen: laufend, geplant, vorbei (30 Tage), je mit Verlauf; in der Leitung mit Knöpfen über den Slot */
import { NOTICE_KIND_LABEL, type NoticeKind, type NoticePhase, type StatusState } from '@eudef/domain'

export interface NoticeData {
  id: number
  kind: NoticeKind
  title: string
  body: string
  services: string[]
  /** Namen der Dienste (Gameserver mit ihrem Namen) */
  serviceLabels: string[]
  startsAt: string
  endsAt: string | null
  resolvedAt: string | null
  endedAt: string | null
  phase: NoticePhase
  auto: boolean
  discordPost: boolean
  notifyAll: boolean
  author: string | null
  updates: { id: number, at: string, text: string, author: string | null }[]
}

defineProps<{ notices: NoticeData[] }>()

const dtf = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' })
const tf = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
const day = (iso: string) => dtf.format(new Date(iso)).replace(',', '')
const time = (iso: string) => tf.format(new Date(iso))
function when(n: NoticeData) {
  const end = n.endedAt ?? (n.kind !== 'incident' ? n.endsAt : null)
  const start = `${day(n.startsAt)} ${time(n.startsAt)}`
  const endTxt = end ? (day(end) === day(n.startsAt) ? time(end) : `${day(end)} ${time(end)}`) : ''
  if (n.phase === 'planned') return `geplant · ${start}${endTxt ? `–${endTxt}` : ''}`
  if (n.phase === 'active') return `seit ${start} · läuft${n.endsAt && n.kind !== 'incident' ? ` bis ca. ${time(n.endsAt)}` : ''}`
  return `${start}${endTxt ? `–${endTxt}` : ''}`
}
function chip(n: NoticeData): { state: StatusState, text: string } {
  if (n.phase === 'past') return { state: 'ok', text: n.kind === 'incident' ? 'Behoben' : 'Beendet' }
  if (n.phase === 'planned') return { state: 'maint', text: 'Geplant' }
  if (n.kind === 'incident') return { state: 'down', text: 'Störung' }
  if (n.kind === 'maintenance') return { state: 'maint', text: 'Wartung' }
  return { state: 'off', text: NOTICE_KIND_LABEL.info }
}
function duration(n: NoticeData) {
  if (n.phase !== 'past' || !n.endedAt) return ''
  const min = Math.max(1, Math.round((new Date(n.endedAt).getTime() - new Date(n.startsAt).getTime()) / 60_000))
  return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`
}
</script>

<template>
  <p
    v-if="!notices.length"
    class="m-0 px-5 py-4 text-[14px] text-ink-muted"
  >
    Keine Störungen oder Wartungen in den letzten 30 Tagen.
  </p>
  <ul
    v-else
    class="m-0 list-none p-0"
  >
    <li
      v-for="n in notices"
      :key="n.id"
      class="grid grid-cols-1 gap-x-5 gap-y-1 border-t border-line px-5 py-3.5 first:border-t-0 sm:grid-cols-[170px_minmax(0,1fr)]"
      :data-testid="`notice-${n.id}`"
      :data-phase="n.phase"
    >
      <div class="font-mono text-[11px] leading-[1.6] tracking-[0.03em] text-ink-dim">
        {{ when(n) }}
      </div>
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink">
          <StatusChip
            :state="chip(n).state"
            :text="chip(n).text"
          />
          <span>{{ n.title }}</span>
          <span
            v-for="(k, i) in n.services"
            :key="k"
            class="rounded-xs border border-line-strong px-1.5 font-mono text-[10px] leading-[1.7] font-medium tracking-[0.06em] text-ink-muted"
          >{{ n.serviceLabels[i] ?? k }}</span>
          <span
            v-if="duration(n)"
            class="rounded-xs border border-line-strong px-1.5 font-mono text-[10px] leading-[1.7] font-medium text-ink-muted"
          >{{ duration(n) }}</span>
        </div>
        <p
          v-if="n.body"
          class="mt-1 mb-0 text-[13px] whitespace-pre-line text-ink-muted"
        >
          {{ n.body }}
        </p>
        <ul
          v-if="n.updates.length"
          class="mt-2 mb-0 flex list-none flex-col gap-1 border-l border-line-strong py-0 pr-0 pl-3 text-[13px] text-ink-soft"
        >
          <li
            v-for="u in n.updates"
            :key="u.id"
          >
            <b class="mr-1.5 font-mono text-[11px] font-medium text-ink-dim">{{ time(u.at) }}</b>{{ u.author ? `${u.author}: ` : '' }}{{ u.text }}
          </li>
        </ul>
        <div
          v-if="n.author"
          class="mt-1 text-[11px] text-ink-dim"
        >
          {{ n.auto ? 'automatisch erkannt' : `eingetragen von ${n.author}` }}
        </div>
        <slot
          name="actions"
          :notice="n"
        />
      </div>
    </li>
  </ul>
</template>

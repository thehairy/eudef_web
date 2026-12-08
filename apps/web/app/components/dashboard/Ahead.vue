<script setup lang="ts">
/*
 * Dashboard-Zeitachse, unten „Kommt noch“: Wochenstreifen mit den nächsten 7 Tagen (Einsätze und Fristen), darunter
 * die gewählte Mission (Standard: die nächste) mit Kartenmotiv, Countdown (DB-01) und direkter Rückmeldung
 * Ja/Später/Nein, dann der eigene Anmeldestatus für alle anstehenden Missionen (DB-02) und die Fristen.
 *
 * Rückmeldung vom Dashboard: ohne Kommentar, der bisherige bleibt stehen. „Nein“ fragt nur bei Manövern nach einem
 * Grund, weil dort eine Absage ohne Grund als unentschuldigt zählt; sonst sagt es direkt ab. Pflicht-DLC wird wie auf
 * der Einsatzseite vorher bestätigt: das „Ja“ geht erst mit „Ja, habe ich“ an den Server.
 */
import { berlinDate, weekAhead } from '@eudef/domain'
import { apiError } from '~/utils/format'

const props = defineProps<{
  aars: { id: number, title: string, deadline: string | Date | null }[]
}>()

const { upcoming, next, tiles, now, refresh } = useNextMission()
const toast = useToast()
const at = computed(() => new Date(now.value ?? Date.now()))

const dayHead = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
const when = (v: string | Date) => `${dayFmt.format(new Date(v)).replace(',', '')} · ${timeFmt.format(new Date(v))}`
const short = (v: string | Date) => `${dayHead.format(new Date(v)).replace(',', '')} ${timeFmt.format(new Date(v))}`

/** Fristen: AAR, den die Person schreibt, und Anmeldungen, die noch öffnen */
const dues = computed(() => [
  ...props.aars.filter(a => a.deadline).map(a => ({ key: `aar-${a.id}`, at: new Date(a.deadline!), text: `AAR ${a.title}`, cls: 'text-danger-text', to: `/portal/missionen/${a.id}?tab=aar` })),
  ...upcoming.value.filter(m => m.signupOpensAt && new Date(m.signupOpensAt) > at.value)
    .map(m => ({ key: `open-${m.id}`, at: new Date(m.signupOpensAt!), text: `Anmeldung öffnet: ${m.title}`, cls: 'text-warn-text', to: `/portal/missionen/${m.id}` })),
].sort((a, b) => a.at.getTime() - b.at.getTime()))

const days = computed(() => {
  const list = weekAhead(at.value)
  return list.map((d, i) => ({
    iso: d,
    head: `${dayHead.format(new Date(`${d}T12:00:00Z`)).replace(',', '').toUpperCase()}${i === 0 ? ' · HEUTE' : ''}`,
    today: i === 0,
    events: upcoming.value.filter(m => berlinDate(new Date(m.startsAt)) === d),
    dues: dues.value.filter(x => berlinDate(x.at) === d),
  }))
})
const weekLabel = computed(() => {
  const d = days.value
  return d.length ? `${d[0]!.iso.slice(8)}.–${d[6]!.iso.slice(8)}.${d[6]!.iso.slice(5, 7)}.` : ''
})

const selId = ref<number | null>(null)
const sel = computed(() => upcoming.value.find(m => m.id === selId.value) ?? next.value)
const isNext = computed(() => !!sel.value && sel.value.id === next.value?.id)
const selIn = computed(() => {
  if (!sel.value) return ''
  const h = Math.round((new Date(sel.value.startsAt).getTime() - at.value.getTime()) / 36e5)
  return h < 48 ? `in ${h} h` : `in ${Math.round(h / 24)} Tagen`
})

/* Rückmeldung */
const SIGNUP_LABEL: Record<string, string> = { yes: 'Ja', later: 'Später', no: 'Nein', reserve: 'Reserve', leave: 'Urlaub' }
const busy = ref(false)
const asking = ref<null | 'no'>(null)
const reason = ref('')
const dlcAsk = ref<string[] | null>(null)
watch(() => sel.value?.id, () => {
  asking.value = null
  dlcAsk.value = null
  reason.value = ''
})
async function signup(status: 'yes' | 'later' | 'no', opts: { comment?: string, dlcConfirmed?: boolean } = {}) {
  const m = sel.value
  if (!m) return
  busy.value = true
  try {
    await $fetch(`/api/missions/${m.id}/signup`, { method: 'POST', body: { status, ...opts } })
    asking.value = null
    dlcAsk.value = null
    reason.value = ''
    toast.add({ title: status === 'yes' ? 'Zugesagt.' : status === 'later' ? 'Als „Später“ gemeldet.' : 'Abgesagt.', color: 'success' })
    await refresh()
  }
  catch (e) {
    const err = apiError(e)
    if (status === 'yes' && err.confirm?.length) dlcAsk.value = err.confirm
    else toast.add({ title: err.message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
/** Nur bei Manövern fragt „Nein“ nach einem Grund; sonst sagt es direkt ab */
function answer(status: 'yes' | 'later' | 'no') {
  const m = sel.value
  if (!m) return
  dlcAsk.value = null
  if (status === 'no' && m.type === 'drill') {
    asking.value = 'no'
    return
  }
  asking.value = null
  // Pflicht-DLC wie auf der Einsatzseite erst bestätigen lassen: gespeichert wird das „Ja“ erst mit „Ja, habe ich“
  if (status === 'yes' && m.missingDlcs?.length) {
    dlcAsk.value = m.missingDlcs
    return
  }
  void signup(status)
}
function sayNo() {
  const r = reason.value.trim()
  void signup('no', r ? { comment: r } : {})
}

const myMissions = computed(() => upcoming.value.map(m => ({
  id: m.id,
  title: m.title,
  type: m.type,
  date: dayFmt.format(new Date(m.startsAt)).replace(',', ''),
  slot: m.mySlot || 'kein Slot',
  status: m.signup ? SIGNUP_LABEL[m.signup]! : m.mine ? 'Ja' : 'Offen',
})))
</script>

<template>
  <DashboardTimelineRow
    label="Kommt noch"
    :sub="weekLabel"
    tone="future"
    last
  >
    <div class="flex flex-col gap-3.5">
      <div class="overflow-x-auto">
        <ol
          class="m-0 grid min-w-190 list-none grid-cols-7 overflow-hidden rounded-md border border-line p-0"
          aria-label="Die nächsten 7 Tage"
          data-testid="ahead-week"
        >
          <li
            v-for="d in days"
            :key="d.iso"
            class="flex min-h-34 flex-col gap-1.5 border-l border-line p-2 first:border-l-0"
            :class="d.today ? 'bg-surface-300' : 'bg-surface-200'"
            :data-testid="`ahead-day-${d.iso}`"
          >
            <span
              class="font-mono text-[11px] tracking-[0.08em]"
              :class="d.today ? 'text-accent-text' : 'text-ink-dim'"
            >{{ d.head }}</span>
            <button
              v-for="m in d.events"
              :key="m.id"
              type="button"
              class="flex cursor-pointer flex-col gap-0.5 rounded-sm border bg-bg px-1.5 py-1 text-left text-[12px] text-ink"
              :class="sel?.id === m.id ? 'border-accent' : 'border-line-strong hover:border-ink-dim'"
              :aria-pressed="sel?.id === m.id"
              :data-testid="`ahead-ev-${m.id}`"
              @click="selId = m.id"
            >
              <span class="flex flex-wrap items-center gap-1">
                <EuTypeChip
                  :type="m.type"
                  size="s"
                />
                <span class="font-mono text-[10px] text-ink-muted">{{ timeFmt.format(new Date(m.startsAt)) }}</span>
              </span>
              <strong class="line-clamp-2 font-semibold">{{ m.title }}</strong>
              <span
                class="font-mono text-[10px]"
                :class="m.signup === 'yes' || m.mine ? 'text-ok-text' : m.signup === 'later' ? 'text-warn-text' : m.signup === 'no' ? 'text-ink-dim' : 'text-ink-dim'"
              >{{ m.mine ? `JA · ${m.mySlot}` : (m.signup ? SIGNUP_LABEL[m.signup]! : 'Offen').toUpperCase() }}</span>
            </button>
            <NuxtLink
              v-for="x in d.dues"
              :key="x.key"
              :to="x.to"
              class="rounded-xs border border-dashed border-line-strong px-1.5 py-0.5 font-mono text-[10px] no-underline"
              :class="x.cls"
            >FRIST {{ timeFmt.format(x.at) }} · {{ x.text }}</NuxtLink>
          </li>
        </ol>
      </div>

      <EuCard
        aria-label="Nächster Einsatz"
        class="flex flex-col"
        data-testid="next-mission"
      >
        <div
          v-if="sel"
          class="flex flex-wrap items-stretch"
        >
          <div class="relative min-h-32 flex-[1_1_220px] overflow-hidden border-r border-line max-[760px]:border-r-0 max-[760px]:border-b">
            <EuMapArt
              :name="sel.map"
              :biome="sel.biome"
              :image="sel.image"
              :width="440"
              :height="260"
              class="absolute inset-0 h-full"
              data-testid="next-mission-art"
            />
            <EuLabel class="absolute bottom-2.5 left-3 rounded-xs bg-[rgba(15,17,21,0.7)] px-2 py-0.75 text-ink">
              {{ sel.map || '–' }}
            </EuLabel>
          </div>
          <div class="flex flex-[999_1_420px] flex-col gap-3.5 p-5">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <EuLabel class="text-ink-dim">
                  {{ isNext ? 'NÄCHSTER EINSATZ' : 'AUSGEWÄHLT' }}
                </EuLabel>
                <EuTypeChip :type="sel.type" />
                <span
                  v-if="sel.eventNo"
                  class="font-mono text-[12px] font-medium text-ink-soft"
                >#{{ sel.eventNo }}</span>
              </div>
              <h3 class="m-0 mt-1.5 font-display text-[30px] font-bold uppercase leading-none">
                {{ sel.title }}
              </h3>
              <p class="m-0 mt-1.5 text-[14px] text-ink-muted">
                {{ when(sel.startsAt) }} · {{ sel.map || '–' }} · Hauptzeus {{ sel.zeus || '–' }} · {{ sel.slots.filled }} / {{ sel.slots.total }} geslottet<template v-if="sel.mine">
                  · du: {{ sel.mySlot }}
                </template>
              </p>
            </div>
            <EuCountdown
              v-if="isNext"
              :tiles="tiles"
              role="timer"
              aria-label="Countdown bis Missionsbeginn"
            />
            <p
              v-else
              class="m-0 font-mono text-[13px] text-ink-soft"
            >
              Beginnt {{ selIn }}
            </p>
            <div class="flex flex-wrap items-center gap-2.5">
              <div
                class="inline-flex overflow-hidden rounded-sm border border-line-strong"
                role="group"
                aria-label="Deine Rückmeldung"
              >
                <button
                  v-for="b in ([['yes', 'Ja'], ['later', 'Später'], ['no', 'Nein']] as const)"
                  :key="b[0]"
                  type="button"
                  class="min-h-9 cursor-pointer border-0 border-l border-line-strong px-3.5 text-[13px] font-semibold first:border-l-0 disabled:cursor-not-allowed disabled:opacity-50"
                  :class="sel.signup === b[0]
                    ? (b[0] === 'yes' ? 'bg-ok-text/15 text-ok-text' : b[0] === 'later' ? 'bg-warn-soft text-warn-text' : 'bg-danger-soft text-danger-text')
                    : 'bg-transparent text-ink-muted hover:text-ink'"
                  :aria-pressed="sel.signup === b[0]"
                  :disabled="busy || sel.pending"
                  :data-testid="`dash-signup-${b[0]}`"
                  @click="answer(b[0])"
                >
                  {{ b[1] }}
                </button>
              </div>
              <EuButton
                variant="primary"
                :to="`/portal/missionen/${sel.id}`"
              >
                Zum Briefing &amp; Slotten
              </EuButton>
              <EuButton to="/portal/modset">
                Modset-Preset laden
              </EuButton>
            </div>
            <form
              v-if="asking === 'no'"
              class="flex flex-wrap items-center gap-2"
              data-testid="dash-signup-no-form"
              @submit.prevent="sayNo"
            >
              <EuInput
                v-model="reason"
                class="min-w-0 flex-[1_1_260px]"
                maxlength="512"
                placeholder="Grund (sonst gilt das Fehlen als unentschuldigt)"
                aria-label="Grund für die Absage"
              />
              <EuButton
                type="submit"
                variant="danger"
                size="s"
                :disabled="busy"
              >
                Absagen
              </EuButton>
              <EuButton
                variant="ghost"
                size="s"
                @click="asking = null"
              >
                Abbrechen
              </EuButton>
            </form>
            <EuNotice
              v-if="dlcAsk"
              variant="warn"
              class="flex flex-wrap items-center justify-between gap-3"
            >
              <span>Diese Mission braucht {{ dlcAsk.join(', ') }}. Besitzt du das?</span>
              <span class="flex gap-2">
                <EuButton
                  size="s"
                  variant="warn"
                  :disabled="busy"
                  data-testid="dash-dlc-yes"
                  @click="signup('yes', { dlcConfirmed: true })"
                >
                  Ja, habe ich
                </EuButton>
                <EuButton
                  size="s"
                  variant="ghost"
                  @click="dlcAsk = null"
                >
                  Abbrechen
                </EuButton>
              </span>
            </EuNotice>
          </div>
        </div>
        <div
          v-else
          class="flex flex-col gap-4 p-5"
        >
          <p class="m-0 text-[14px] text-ink-muted">
            Gerade ist keine Mission veröffentlicht.
          </p>
          <EuCountdown
            :tiles="tiles"
            role="timer"
            aria-label="Countdown bis Missionsbeginn"
          />
        </div>
      </EuCard>

      <div class="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-3">
        <EuCard
          aria-label="Dein Anmeldestatus"
          data-testid="my-signups"
        >
          <EuCardHead>
            <EuLabel>DEIN ANMELDESTATUS</EuLabel>
            <NuxtLink
              to="/portal/missionen"
              class="font-mono text-[12px] text-accent-text no-underline hover:underline"
            >Alle Missionen <EuGlyph name="arrow-right" /></NuxtLink>
          </EuCardHead>
          <ul
            v-if="myMissions.length"
            class="m-0 list-none p-0"
          >
            <li
              v-for="r in myMissions"
              :key="r.id"
              class="border-b border-line last:border-b-0"
            >
              <NuxtLink
                :to="`/portal/missionen/${r.id}`"
                class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3 text-ink no-underline hover:bg-surface-300"
                :data-testid="`my-signup-${r.id}`"
              >
                <span class="flex min-w-0 flex-col">
                  <span class="font-semibold">{{ r.title }}</span>
                  <span class="font-mono text-[12px] text-ink-muted">{{ r.date }} · {{ r.slot }}</span>
                </span>
                <EuStatusChip :status="r.status" />
              </NuxtLink>
            </li>
          </ul>
          <p
            v-else
            class="m-0 px-5 py-3.5 text-[13px] text-ink-dim"
          >
            Gerade steht keine Mission an.
          </p>
        </EuCard>

        <EuCard
          aria-label="Fristen"
          data-testid="dash-dues"
        >
          <EuCardHead>
            <EuLabel>FRISTEN</EuLabel>
          </EuCardHead>
          <ul
            v-if="dues.length"
            class="m-0 list-none p-0"
          >
            <li
              v-for="x in dues"
              :key="x.key"
              class="border-b border-line last:border-b-0"
            >
              <NuxtLink
                :to="x.to"
                class="flex items-center gap-3 px-5 py-2.5 text-[13px] text-ink no-underline hover:bg-surface-300"
              >
                <span
                  class="w-28 shrink-0 font-mono text-[12px]"
                  :class="x.cls"
                >{{ short(x.at) }}</span>
                <span class="min-w-0">{{ x.text }}</span>
              </NuxtLink>
            </li>
          </ul>
          <p
            v-else
            class="m-0 px-5 py-3.5 text-[13px] text-ink-dim"
          >
            Keine Fristen offen.
          </p>
        </EuCard>
      </div>
    </div>
  </DashboardTimelineRow>
</template>

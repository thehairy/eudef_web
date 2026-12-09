<script setup lang="ts">
/*
 * Dashboard-Zeitachse, Mitte „Jetzt“: hervorgehobene Karte, deren Inhalt vom Moment abhängt (Regeln in
 * @eudef/domain dashboardMoment). Normaler Tag: nur Kopfzeile. Bis 3 h vor Beginn: Countdown und Bereitschaft.
 * Während des Einsatzes (bis die Mission beendet ist, auch überzogen): Laufzeit und Trupps aus den In-Game-Channels.
 * Bis 12 h nach dem Beenden: Nachbereitung mit AAR.
 * Darunter immer „Wartet auf dich“ (Aufgaben-Karten der Seite als Slot) und „Wer ist da“.
 *
 * Bereitschaft: Slot und TeamSpeak prüft das Portal selbst; Modset und Briefing kann es nicht sehen, die hakt die
 * Person selbst ab (nur in diesem Browser gespeichert).
 */
import { berlinDate, daysBetween, dashboardMoment } from '@eudef/domain'
import { fmtWhen } from '~/utils/format'

const props = defineProps<{
  aars: { id: number, deadline: string | Date | null, overdue: boolean }[]
}>()

const { me } = useAuth()
const myId = computed(() => (me.value && 'member' in me.value ? me.value.member?.id ?? null : null))
const { all, next, tiles, now } = useNextMission()
const { data: ts } = await useTeamspeakPresence()
const config = useRuntimeConfig()

const at = computed(() => new Date(now.value ?? Date.now()))
const moment = computed(() => dashboardMoment(all.value, at.value))
const mission = computed(() => all.value.find(m => m.id === moment.value.missionId) ?? null)

const pad = (n: number) => String(n).padStart(2, '0')
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const clock = computed(() => (now.value === null ? '' : `${dayFmt.format(at.value).replace(',', '')} · ${timeFmt.format(at.value)}`))
const span = (ms: number) => {
  const min = Math.max(0, Math.floor(ms / 6e4))
  return min >= 60 ? `${Math.floor(min / 60)} h ${pad(min % 60)} min` : `${min} min`
}
const inDays = (d: Date | string) => {
  const n = daysBetween(berlinDate(at.value), berlinDate(new Date(d)))
  return n <= 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`
}

/* TeamSpeak: wer wo ist, eigene Erkennung über die verknüpfte Identität */
const tsOn = computed(() => (ts.value?.enabled ? ts.value : null))
const myTs = computed(() => {
  const all = [...(tsOn.value?.ingame ?? []), ...(tsOn.value?.others ?? [])]
  return myId.value ? all.find(p => p.memberId === myId.value) ?? null : null
})
const tsJoin = computed(() => {
  const addr = String(config.public.teamspeakAddress || '')
  const [host, port] = addr.split(':')
  return host ? `ts3server://${host}${port ? `?port=${port}` : ''}` : ''
})
const tsAddress = computed(() => String(config.public.teamspeakAddress || ''))
/* Arma-3-Server der Mission (Verbindungen › Gameserver); Passwort und Verbinden stehen auf der Missionsseite */
const gameServer = computed(() => mission.value?.server ?? null)

/* Bereitschaft vor dem Einsatz */
const ticked = ref<string[]>([])
const readyKey = computed(() => (mission.value ? `eudef.dash.ready.${mission.value.id}` : ''))
watch(readyKey, (k) => {
  if (!import.meta.client || !k) return
  try {
    ticked.value = JSON.parse(localStorage.getItem(k) ?? '[]') as string[]
  }
  catch {
    ticked.value = []
  }
}, { immediate: true })
function tick(id: string) {
  ticked.value = ticked.value.includes(id) ? ticked.value.filter(x => x !== id) : [...ticked.value, id]
  localStorage.setItem(readyKey.value, JSON.stringify(ticked.value))
}
const ready = computed(() => {
  const m = mission.value
  if (!m) return []
  const tsKnown = !!tsOn.value
  return [
    {
      id: 'slot',
      auto: true,
      done: m.mine,
      text: m.mine ? `Slot: ${m.mySlot}` : m.signup === 'yes' ? 'Zugesagt, aber noch kein Slot' : 'Noch kein Slot',
      detail: m.mine ? 'eingeteilt' : `${m.slots.filled} / ${m.slots.total} belegt`,
      action: m.mine ? null : { label: 'Slotten', to: `/portal/missionen/${m.id}` },
    },
    {
      id: 'ts',
      auto: tsKnown,
      done: tsKnown ? !!myTs.value : ticked.value.includes('ts'),
      text: 'Im TeamSpeak',
      detail: myTs.value ? `erkannt: ${myTs.value.channel || 'TeamSpeak'}` : tsKnown ? 'nicht erkannt – verbunden und im Profil verknüpft?' : tsAddress.value,
      action: myTs.value || !tsJoin.value ? null : { label: 'Verbinden', href: tsJoin.value },
    },
    {
      id: 'modset',
      auto: false,
      done: ticked.value.includes('modset'),
      text: `Modset ${m.modsetVersion ? `v${m.modsetVersion}` : '(aktuell)'} geladen`,
      detail: 'Preset im Launcher laden',
      action: { label: 'Preset holen', to: '/portal/modset' },
    },
    {
      id: 'brief',
      auto: false,
      done: ticked.value.includes('brief'),
      text: 'Briefing gelesen',
      detail: 'Auftrag, Phasen, Funk',
      action: { label: 'Lesen', to: `/portal/missionen/${m.id}?tab=brief` },
    },
  ]
})

/* Laufender Einsatz: Trupps = In-Game-Channels */
const squads = computed(() => {
  const map = new Map<string, { name: string, people: string[], mine: boolean }>()
  for (const p of tsOn.value?.ingame ?? []) {
    const key = p.channel || 'Im Einsatz'
    const sq = map.get(key) ?? { name: key, people: [], mine: false }
    sq.people.push(p.name)
    if (myId.value && p.memberId === myId.value) sq.mine = true
    map.set(key, sq)
  }
  return [...map.values()]
})
const ingameCount = computed(() => tsOn.value?.ingame.length ?? 0)

/* Läuft über das geplante Ende hinaus, bis die Leitung beendet (bzw. automatisch nach Einstellung) */
const overtime = computed(() => {
  const m = mission.value
  if (!m || moment.value.kind !== 'live') return ''
  const min = Math.floor((at.value.getTime() - new Date(m.endsAt).getTime()) / 6e4)
  return min > 0 ? `${Math.floor(min / 60)}:${pad(min % 60)}` : ''
})

/* Danach: AAR-Frist, wenn die Person ihn schreibt */
const myAar = computed(() => (mission.value ? props.aars.find(a => a.id === mission.value!.id) ?? null : null))

const head = computed(() => {
  const m = mission.value
  const t = at.value.getTime()
  switch (moment.value.kind) {
    case 'pre': return { text: 'Gleich geht es los: Bereitschaft prüfen.', right: `Beginn ${timeFmt.format(new Date(m!.startsAt))}` }
    case 'live': return { text: `${m!.title} läuft${ingameCount.value ? `, ${ingameCount.value} im Einsatz` : ''}.`, right: `seit ${span(t - new Date(m!.startsAt).getTime())}` }
    case 'post': return { text: `Einsatz beendet um ${timeFmt.format(new Date(m!.endsAt))}. Gut gemacht.`, right: m!.title }
    default: return next.value
      ? { text: `Nächster Einsatz ${inDays(next.value.startsAt)}: ${next.value.title}.`, right: '' }
      : { text: 'Gerade ist kein Einsatz geplant.', right: '' }
  }
})
/* Feature-Schalter (07) dashboard.who: „Wer ist da“ ausblendbar */
const whoOn = useFeature('dashboard.who')
</script>

<template>
  <DashboardTimelineRow
    label="Jetzt"
    :sub="clock"
    tone="now"
  >
    <StatusAlert />
    <div
      class="overflow-hidden rounded-md border-2 border-accent bg-surface-200"
      data-testid="dash-now"
      :data-moment="moment.kind"
    >
      <div class="flex flex-wrap items-center gap-3 border-b border-line bg-accent-soft px-5 py-3.5">
        <span
          v-if="moment.kind === 'live'"
          class="rounded-xs bg-danger px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.12em] text-ink"
        >LIVE</span>
        <strong class="text-[17px]">{{ head.text }}</strong>
        <span
          v-if="head.right"
          class="ml-auto font-mono text-[13px] text-ink-soft"
        >{{ head.right }}</span>
      </div>

      <!-- Vor dem Einsatz -->
      <div
        v-if="moment.kind === 'pre' && mission"
        class="flex flex-wrap gap-6 border-b border-line p-5"
        data-testid="dash-ready"
      >
        <div class="flex flex-[999_1_380px] flex-col gap-3">
          <div class="flex flex-wrap items-center gap-4">
            <EuCountdown
              :tiles="tiles.slice(1, 3)"
              role="timer"
              aria-label="Countdown bis Missionsbeginn"
            />
            <div class="min-w-0">
              <div class="font-display text-[24px] font-bold uppercase leading-none">
                {{ mission.title }}
              </div>
              <div class="mt-1 font-mono text-[12px] text-ink-muted">
                {{ mission.map || '–' }} · Hauptzeus {{ mission.zeus || '–' }} · {{ mission.slots.filled }} / {{ mission.slots.total }}
              </div>
            </div>
          </div>
          <EuLabel>BEREITSCHAFT</EuLabel>
          <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
            <li
              v-for="r in ready"
              :key="r.id"
              class="flex items-center gap-3 rounded-md border px-3 py-2"
              :class="r.done ? 'border-ok-text/40 bg-bg' : 'border-line bg-bg'"
              :data-testid="`ready-${r.id}`"
              :data-done="r.done"
            >
              <button
                v-if="!r.auto"
                type="button"
                class="grid size-6 shrink-0 cursor-pointer place-items-center rounded-xs border font-mono text-[13px]"
                :class="r.done ? 'border-ok-text bg-ok-text/10 text-ok-text' : 'border-line-strong bg-transparent text-ink-dim'"
                :aria-pressed="r.done"
                :aria-label="`${r.text} abhaken`"
                @click="tick(r.id)"
              >
                <EuGlyph
                  v-if="r.done"
                  name="check"
                />
              </button>
              <span
                v-else
                class="grid size-6 shrink-0 place-items-center rounded-xs border font-mono text-[13px]"
                :class="r.done ? 'border-ok-text bg-ok-text/10 text-ok-text' : 'border-warn/60 text-warn-text'"
                aria-hidden="true"
              ><EuGlyph
                v-if="r.done"
                name="check"
              /><template v-else>!</template></span>
              <span class="min-w-0 flex-1 text-[14px]">
                {{ r.text }}
                <span class="block font-mono text-[11px] text-ink-dim">{{ r.detail }}</span>
              </span>
              <template v-if="r.action && !r.done">
                <EuButton
                  v-if="'href' in r.action"
                  size="s"
                  :href="r.action.href"
                >
                  {{ r.action.label }}
                </EuButton>
                <EuButton
                  v-else
                  size="s"
                  :to="r.action.to"
                >
                  {{ r.action.label }}
                </EuButton>
              </template>
            </li>
          </ul>
        </div>
        <div class="flex flex-[1_1_240px] flex-col gap-2.5 border-l border-line pl-5 max-[760px]:border-l-0 max-[760px]:pl-0">
          <EuLabel>VERBINDEN</EuLabel>
          <dl class="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
            <template v-if="tsAddress">
              <dt class="text-ink-muted">
                TeamSpeak
              </dt>
              <dd class="m-0 font-mono">
                {{ tsAddress }}
              </dd>
            </template>
            <template v-if="gameServer">
              <dt class="text-ink-muted">
                Server
              </dt>
              <dd
                class="m-0"
                data-testid="dash-server"
              >
                {{ gameServer.name }} <span class="font-mono text-ink-dim">{{ gameServer.address }}</span>
              </dd>
            </template>
          </dl>
          <div class="mt-auto flex flex-wrap gap-2">
            <EuButton
              v-if="tsJoin"
              size="s"
              :href="tsJoin"
            >
              TeamSpeak öffnen
            </EuButton>
            <EuButton
              size="s"
              variant="primary"
              :to="`/portal/missionen/${mission.id}`"
            >
              Zur Mission
            </EuButton>
          </div>
        </div>
      </div>

      <!-- Einsatz läuft -->
      <div
        v-else-if="moment.kind === 'live' && mission"
        class="flex flex-col gap-3.5 border-b border-line p-5"
        data-testid="dash-live"
      >
        <p class="m-0 font-mono text-[12px] text-ink-muted">
          Ende geplant {{ timeFmt.format(new Date(mission.endsAt)) }}<span
            v-if="overtime"
            class="text-gold-text"
            data-testid="dash-overtime"
          > (überzogen +{{ overtime }})</span> · {{ mission.map || '–' }} · Hauptzeus {{ mission.zeus || '–' }}<template v-if="mission.mine">
            · du: {{ mission.mySlot }}
          </template>
        </p>
        <div
          v-if="squads.length"
          class="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2"
        >
          <div
            v-for="q in squads"
            :key="q.name"
            class="rounded-md border bg-bg px-3 py-2"
            :class="q.mine ? 'border-accent' : 'border-line'"
          >
            <div class="flex items-baseline justify-between gap-2">
              <strong class="truncate text-[14px]">{{ q.name }}</strong>
              <span class="font-mono text-[12px] text-ink-muted">{{ q.people.length }}</span>
            </div>
            <p class="m-0 mt-1 text-[12px] text-ink-muted">
              {{ q.people.join(', ') }}<template v-if="q.mine">
                · <span class="text-accent-text">du bist hier</span>
              </template>
            </p>
          </div>
        </div>
        <p
          v-else
          class="m-0 text-[13px] text-ink-dim"
        >
          {{ tsOn?.ingameConfigured ? 'Gerade ist niemand in den In-Game-Channels.' : 'Trupps erscheinen hier, sobald die TeamSpeak-Anbindung In-Game-Channels kennt.' }}
        </p>
        <div class="flex flex-wrap items-center gap-2.5">
          <span
            v-if="squads.length"
            class="text-[13px] text-ink-muted"
          >Trupps und Anwesenheit kommen aus den In-Game-Channels des TeamSpeak.</span>
          <EuButton
            size="s"
            class="ml-auto"
            :to="`/portal/missionen/${mission.id}`"
          >
            Zur Mission
          </EuButton>
        </div>
      </div>

      <!-- Danach -->
      <div
        v-else-if="moment.kind === 'post' && mission"
        class="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line p-5"
        data-testid="dash-post"
      >
        <div class="flex gap-6">
          <div>
            <div class="font-mono text-[26px] leading-none">
              {{ span(new Date(mission.endsAt).getTime() - new Date(mission.startsAt).getTime()) }}
            </div>
            <EuLabel class="text-ink-dim">
              EINSATZDAUER
            </EuLabel>
          </div>
          <div>
            <div class="font-mono text-[26px] leading-none">
              {{ mission.slots.filled }}
            </div>
            <EuLabel class="text-ink-dim">
              GESLOTTET
            </EuLabel>
          </div>
        </div>
        <div
          v-if="myAar"
          class="flex min-w-0 flex-[1_1_320px] flex-wrap items-center gap-3"
        >
          <span class="min-w-0 flex-1 text-[14px]">
            <EuLabel :class="myAar.overdue ? 'text-danger-text' : 'text-warn-text'">AAR{{ myAar.deadline ? ` · FRIST ${fmtWhen(myAar.deadline)}` : '' }}</EuLabel>
            <span class="block">Du schreibst den AAR. Danach geben alle Feedback, und die Stunden werden gutgeschrieben.</span>
          </span>
          <EuButton
            variant="primary"
            :to="`/portal/missionen/${mission.id}?tab=aar`"
          >
            AAR schreiben
          </EuButton>
        </div>
        <p
          v-else
          class="m-0 flex-[1_1_320px] text-[14px] text-ink-muted"
        >
          Der AAR kommt vom Zeus. Danach gibst du Feedback, und deine Stunden werden gutgeschrieben.<template v-if="next">
            Nächster Einsatz: {{ next.title }}, {{ inDays(next.startsAt) }}.
          </template>
        </p>
      </div>

      <div class="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-px bg-line">
        <section
          aria-label="Wartet auf dich"
          class="flex flex-col gap-3 bg-surface-200 px-5 py-4"
          data-testid="dash-todo"
        >
          <EuLabel>WARTET AUF DICH</EuLabel>
          <div class="flex flex-col gap-3">
            <slot />
            <p
              class="m-0 hidden text-[13px] text-ink-dim only:block"
              data-testid="dash-todo-empty"
            >
              Alles erledigt. Nichts wartet auf dich.
            </p>
          </div>
        </section>
        <div
          v-if="whoOn"
          class="bg-surface-200 px-5 py-4"
        >
          <DashboardWhoIsHere />
        </div>
      </div>
      <StatusStrip />
    </div>
  </DashboardTimelineRow>
</template>

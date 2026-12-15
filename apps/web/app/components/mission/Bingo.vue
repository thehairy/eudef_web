<script setup lang="ts">
/*
 * Reiter „Bingo“ der Einsatzseite (Opt-in, server/lib/bingo.ts). Vor dem Beginn: wer mitspielt, Karte verdeckt.
 * Während der Mission: eigene Karte, Feld anklicken = für sich abhaken (bei anderen bleibt es offen, BUG-24), nochmal
 * anklicken = zurücknehmen. Danach: Endstand. Die Bingo-Verwaltung öffnet über „Abhakungen verwalten“ eine
 * Seitenleiste mit allen Karten (BingoManageDrawer).
 */
import { apiError, fmtWhen } from '~/utils/format'

type Cell = { i: number, ref: string, text: string, kind: 'free' | 'field' | 'person' | 'auto' | 'gone', on: boolean, mine: boolean, byAdmin: boolean, win: boolean, at: string | null }
type State = {
  missionId: number
  phase: 'off' | 'pre' | 'live' | 'over'
  startsAt: string
  endsAt: string
  dealtAt: string | null
  playerCount: number
  manage: boolean
  spectator: boolean
  poolProblem: string | null
  card: Cell[] | null
  me: { best: number, rank: number | null, bingoAt: string | null } | null
  players: { id: number, callsign: string, best: number, rank: number | null, bingoAt: string | null, me: boolean }[]
  waiting: { id: number, callsign: string, me: boolean }[]
  feed: { id: number, ref: string, text: string, by: string, auto: boolean, mine: boolean, setBy: string | null, at: string, bingoFor: string[] }[]
}

const props = defineProps<{ missionId: number }>()
const toast = useToast()
const { data, refresh, error } = await useFetch<State>(() => `/api/missions/${props.missionId}/bingo`, { key: `bingo-${props.missionId}` })

const view = ref<'card' | 'pool'>('card')
const busy = ref(false)
const manageOpen = ref(false)

const time = (iso: string | null) => (iso ? new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '')

/* Live-Aktualisierung: Abhakungen, Plätze und Karten anderer erscheinen sofort (jede Änderung an der Mission zählt),
 * dazu ein ruhiger Takt für automatische Felder, die nur die Zeit auslöst */
useLiveRefresh(() => [`mission:${props.missionId}`], () => refresh(), {
  paused: busy,
  fallbackMs: 60_000,
})

async function act(body: Record<string, unknown>) {
  busy.value = true
  try {
    data.value = await $fetch<State>(`/api/missions/${props.missionId}/bingo`, { method: 'POST', body })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refresh()
  }
  finally {
    busy.value = false
  }
}

function clickCell(c: Cell) {
  if (!data.value || data.value.phase !== 'live' || c.kind === 'free' || c.kind === 'gone' || c.kind === 'auto') return
  if (!c.on) return act({ action: 'report', ref: c.ref })
  const own = data.value.feed.find(f => f.ref === c.ref && f.mine)
  if (own) return act({ action: 'withdraw', reportId: own.id })
}

const live = computed(() => data.value?.phase === 'live')
const winners = computed(() => (data.value?.players ?? []).filter(p => p.rank != null))
const banner = computed(() => {
  const w = winners.value
  if (!w.length || data.value?.phase === 'pre') return ''
  const first = w[0]!
  const rest = w.slice(1, 3).map(p => `${p.rank}. ${p.callsign}`).join(', ')
  return `${first.me ? 'Du hast' : `${first.callsign} hat`} um ${time(first.bingoAt)} Uhr als Erster eine Reihe voll.${rest ? ` Danach: ${rest}.` : live.value ? ' Die Runde läuft weiter für Platz 2 und 3.' : ''}`
})

const missing = computed(() => {
  const card = data.value?.card
  if (!card || (data.value?.me?.best ?? 0) !== 4 || data.value?.me?.rank) return null
  const LINES = [
    ...[0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4].map(c => r * 5 + c)),
    ...[0, 1, 2, 3, 4].map(c => [0, 1, 2, 3, 4].map(r => r * 5 + c)),
    [0, 6, 12, 18, 24], [4, 8, 12, 16, 20],
  ]
  for (const l of LINES) {
    const off = l.filter(i => !card[i]!.on)
    if (off.length === 1 && card[off[0]!]!.kind !== 'gone') return card[off[0]!]!.text
  }
  return null
})

function cellClass(c: Cell) {
  if (c.win) return 'border-accent bg-accent text-on-accent'
  if (c.kind === 'free') return 'border-dashed border-line-strong text-ink-muted'
  if (c.kind === 'gone') return 'border-dashed border-line text-ink-dim line-through'
  if (c.on) return 'border-accent bg-accent-soft text-ink shadow-[inset_0_0_0_2px_var(--color-accent)]'
  return 'border-line-strong bg-surface-100 text-ink-soft hover:border-line-control hover:bg-surface-200'
}
const kindLabel = (c: Cell) => (c.kind === 'auto' ? 'AUTO' : c.kind === 'person' ? 'PERSON' : c.kind === 'free' ? 'FREI' : c.on && c.at ? `${time(c.at)}${c.byAdmin ? ' · V' : ''}` : '')
</script>

<template>
  <div
    class="flex flex-col gap-4"
    data-testid="bingo-tab"
  >
    <EuNotice
      v-if="error"
      variant="plain"
    >
      {{ apiError(error).message }}
    </EuNotice>
    <template v-else-if="data">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div
          class="inline-flex overflow-hidden rounded-md border border-line-control"
          role="group"
          aria-label="Bingo-Ansicht"
        >
          <button
            v-for="v in ([['card', data.phase === 'over' ? 'Endstand' : 'Meine Karte'], ['pool', 'Feldpool']] as const)"
            :key="v[0]"
            type="button"
            class="min-h-9 cursor-pointer border-0 bg-transparent px-3.5 text-[13px] font-semibold text-ink-muted aria-pressed:bg-surface-300 aria-pressed:text-ink"
            :aria-pressed="view === v[0]"
            :data-testid="`bingo-view-${v[0]}`"
            @click="view = v[0]"
          >
            {{ v[1] }}
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-2.5 text-[12px] text-ink-muted">
          <EuChip
            v-if="live"
            size="s"
            variant="free"
          >
            Runde läuft
          </EuChip>
          <span
            class="font-mono"
            data-testid="bingo-status"
          >{{ data.phase === 'pre' ? `Karten kommen zum Beginn · ${fmtWhen(data.startsAt)}` : data.phase === 'live' ? `${data.playerCount} Mitspieler · ${data.feed.length} Abhakungen` : 'Runde beendet' }}</span>
          <EuButton
            v-if="data.manage && data.phase !== 'pre'"
            size="s"
            variant="ghost"
            aria-haspopup="dialog"
            data-testid="bingo-manage-open"
            @click="manageOpen = true"
          >
            Abhakungen verwalten
          </EuButton>
          <EuButton
            v-if="!data.spectator"
            size="s"
            variant="ghost"
            to="/portal/konto"
          >
            Bingo-Einstellungen
          </EuButton>
        </div>
      </div>

      <BingoPool
        v-if="view === 'pool'"
        :locked="data.phase !== 'pre'"
      />

      <template v-else>
        <p
          v-if="banner"
          role="status"
          class="m-0 flex flex-wrap items-center gap-3 rounded-md border border-gold-line bg-[rgba(224,164,58,0.12)] px-4 py-3 text-gold-text"
          data-testid="bingo-banner"
        >
          <strong class="font-display text-[24px] uppercase leading-none tracking-[0.04em]">Bingo!</strong>
          <span>{{ banner }}</span>
        </p>

        <div class="flex flex-wrap items-start gap-5">
          <EuCard class="min-w-0 flex-[999_1_520px]">
            <EuCardHead>
              <EuLabel>DEINE KARTE</EuLabel>
              <span class="text-[12px] text-ink-muted">{{ data.phase === 'pre' ? 'verdeckt bis zum Beginn' : data.me?.rank ? `BINGO · Platz ${data.me.rank}` : data.me ? `beste Reihe ${data.me.best}/5` : '' }}</span>
            </EuCardHead>
            <div class="flex flex-col gap-3 px-5 py-4">
              <EuNotice
                v-if="data.spectator && data.phase !== 'pre'"
                variant="plain"
                data-testid="bingo-spectator"
              >
                Du spielst in dieser Runde nicht mit. Über „Abhakungen verwalten“ siehst und korrigierst du die Karten aller.
              </EuNotice>
              <EuNotice
                v-if="data.poolProblem"
                variant="warn"
              >
                {{ data.poolProblem }} Schlagt im Feldpool weitere Felder vor.
              </EuNotice>
              <div
                v-if="data.card"
                class="grid grid-cols-5 gap-1.5 sm:gap-2"
                data-testid="bingo-card"
              >
                <button
                  v-for="c in data.card"
                  :key="c.i"
                  type="button"
                  class="relative flex min-h-22 w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-md border p-1 text-center text-[10px] font-semibold leading-tight sm:aspect-square sm:min-h-16 sm:p-2 sm:text-[13px]"
                  :class="[cellClass(c), live && !c.on && c.kind !== 'gone' && c.kind !== 'auto' ? 'cursor-pointer' : 'cursor-default']"
                  :aria-pressed="c.on"
                  :aria-label="`${c.text}${c.on ? ', abgehakt' : live && c.kind !== 'auto' && c.kind !== 'gone' ? ', abhaken' : ''}`"
                  :title="c.byAdmin ? 'Von der Bingo-Verwaltung abgehakt' : undefined"
                  :disabled="busy || !live || c.kind === 'free'"
                  data-testid="bingo-cell"
                  @click="clickCell(c)"
                >
                  <span class="hidden font-mono text-[9px] font-medium uppercase tracking-[0.1em] opacity-80 sm:block">{{ kindLabel(c) }}</span>
                  <span class="hyphens-auto break-words [overflow-wrap:anywhere]">{{ c.text }}</span>
                </button>
              </div>
              <div
                v-else-if="!data.spectator"
                class="grid grid-cols-5 gap-2"
                aria-hidden="true"
              >
                <span
                  v-for="i in 25"
                  :key="i"
                  class="grid min-h-22 place-items-center sm:aspect-square sm:min-h-16 rounded-md border border-line-strong bg-surface-100 font-display text-[26px] text-ink-dim"
                >?</span>
              </div>
              <p class="m-0 text-[13px] text-ink-dim">
                <template v-if="data.phase === 'pre'">
                  Jeder bekommt zum Beginn eine eigene, zufällige Karte aus dem Feldpool, die Mitte ist frei. Felder über
                  dich kommen nie auf deine Karte, Felder über Leute, die nicht mitspielen, sind in der Runde nicht dabei.
                </template>
                <template v-else-if="live">
                  Feld anklicken = auf deiner Karte abhaken, nochmal anklicken = zurücknehmen. Jeder hakt nur für
                  sich ab: Was andere abhaken, bleibt bei dir offen. AUTO-Felder setzt das Portal für alle.
                  <strong
                    v-if="missing"
                    class="text-ink"
                  >Dir fehlt in einer Reihe nur noch: {{ missing }}.</strong>
                </template>
                <template v-else>
                  Endstand. Mit „V“ markierte Felder hat die Bingo-Verwaltung abgehakt.
                </template>
              </p>
            </div>
          </EuCard>

          <div class="flex min-w-0 flex-[1_1_380px] flex-col gap-5 lg:max-w-[480px]">
            <EuCard data-testid="bingo-players">
              <EuCardHead>
                <EuLabel>MITSPIELER</EuLabel>
                <span class="text-[12px] text-ink-muted">{{ data.phase === 'pre' ? `${data.waiting.length} dabei` : 'beste Reihe' }}</span>
              </EuCardHead>
              <p
                v-if="data.phase === 'pre' && !data.waiting.length"
                class="m-0 px-5 py-3 text-[13px] text-ink-dim"
              >
                Noch niemand mit „Ja“ und Bingo an.
              </p>
              <div
                v-for="p in data.phase === 'pre' ? data.waiting.map(w => ({ ...w, best: 0, rank: null, bingoAt: null })) : data.players"
                :key="p.id"
                class="flex items-center justify-between gap-3 border-t border-line px-5 py-2.5 text-[14px]"
                data-testid="bingo-player"
              >
                <span class="flex min-w-0 flex-col items-start gap-1">
                  <strong class="break-all">{{ p.callsign }}{{ p.me ? ' (du)' : '' }}</strong>
                  <EuChip
                    v-if="p.rank"
                    size="s"
                    variant="gold"
                  >
                    Bingo · {{ p.rank }}. Platz · {{ time(p.bingoAt) }}
                  </EuChip>
                </span>
                <span
                  v-if="data.phase !== 'pre'"
                  class="flex shrink-0 gap-0.75"
                  role="img"
                  :aria-label="`beste Reihe ${p.best} von 5`"
                ><i
                  v-for="n in 5"
                  :key="n"
                  class="h-2 w-4 rounded-xs"
                  :class="n <= p.best ? 'bg-accent' : 'bg-surface-300'"
                /></span>
              </div>
            </EuCard>

            <EuCard
              v-if="data.phase !== 'pre'"
              data-testid="bingo-feed"
            >
              <EuCardHead>
                <EuLabel>ABHAKUNGEN</EuLabel>
                <span class="text-[12px] text-ink-muted">{{ data.feed.length }}</span>
              </EuCardHead>
              <p
                v-if="!data.feed.length"
                class="m-0 px-5 py-3 text-[13px] text-ink-dim"
              >
                Noch nichts abgehakt.
              </p>
              <div
                v-for="f in data.feed"
                :key="f.id"
                class="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-2.5 border-t border-line px-5 py-2.5 text-[14px]"
                :class="f.bingoFor.length ? 'bg-[rgba(224,164,58,0.08)]' : ''"
                data-testid="bingo-feed-row"
              >
                <span class="font-mono text-[12px] text-ink-dim">{{ time(f.at) }}</span>
                <span class="min-w-0">
                  <strong>{{ f.text }}</strong>
                  <span class="block text-[12px] text-ink-muted">
                    {{ f.auto ? 'automatisch vom Portal, für alle' : f.mine ? 'von dir abgehakt' : `${f.by} hat abgehakt` }}<template v-if="f.setBy"> · gesetzt von {{ f.setBy }}</template><template v-if="f.bingoFor.length"> · BINGO für {{ f.bingoFor.join(', ') }}</template>
                  </span>
                </span>
                <span>
                  <EuButton
                    v-if="live && f.mine"
                    size="s"
                    variant="ghost"
                    :disabled="busy"
                    @click="act({ action: 'withdraw', reportId: f.id })"
                  >
                    Zurücknehmen
                  </EuButton>
                </span>
              </div>
            </EuCard>
          </div>
        </div>
      </template>
      <BingoManageDrawer
        v-if="manageOpen && data.manage"
        :mission-id="missionId"
        @close="manageOpen = false; refresh()"
      />
    </template>
  </div>
</template>

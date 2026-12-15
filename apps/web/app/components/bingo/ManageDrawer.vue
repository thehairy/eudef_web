<script setup lang="ts">
/*
 * Reiter „Bingo“ › Abhakungen verwalten (Seitenleiste rechts, nur Bingo-Verwaltung: Superuser und Recht bingo.manage).
 * Alle Karten der Runde mit Abhakungen, wer sie gesetzt hat und wann. Ein Feld anklicken = für die Person abhaken oder
 * ihre Abhakung zurücknehmen; geht ab der Kartenausgabe, auch nach dem Ende (Endstand korrigieren). AUTO-Felder setzt
 * das Portal für alle, die bleiben hier unberührt. Jede Änderung steht im Protokoll (bingo.mark.set/remove).
 */
import { apiError } from '~/utils/format'

type Cell = { i: number, ref: string, text: string, kind: 'free' | 'field' | 'person' | 'auto' | 'gone', on: boolean, win: boolean, reportId: number | null, at: string | null, by: string | null }
type Player = { id: number, callsign: string, best: number, rank: number | null, bingoAt: string | null, marked: number, cells: Cell[] }
type Manage = { missionId: number, phase: 'off' | 'pre' | 'live' | 'over', editable: boolean, players: Player[] }

const props = defineProps<{ missionId: number }>()
const emit = defineEmits<{ close: [] }>()
const toast = useToast()

const url = computed(() => `/api/missions/${props.missionId}/bingo-manage`)
const { data, refresh, error } = await useFetch<Manage>(url, { key: `bingo-manage-${props.missionId}` })
const busy = ref(false)
const open = ref<number | null>(null)
const query = ref('')

useLiveRefresh(() => [`mission:${props.missionId}`], () => refresh(), { paused: busy, fallbackMs: 60_000 })

const time = (iso: string | null) => (iso ? new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '')
const players = computed(() => {
  const q = query.value.trim().toLocaleLowerCase('de')
  return (data.value?.players ?? []).filter(p => !q || p.callsign.toLocaleLowerCase('de').includes(q))
})
const editableCell = (c: Cell) => !!data.value?.editable && c.kind !== 'free' && c.kind !== 'auto' && c.kind !== 'gone'

async function toggle(p: Player, c: Cell) {
  if (!editableCell(c) || busy.value) return
  busy.value = true
  try {
    data.value = await $fetch<Manage>(url.value, { method: 'POST', body: { memberId: p.id, ref: c.ref, on: !c.on } })
    toast.add({ title: c.on ? `Bei ${p.callsign} zurückgenommen: ${c.text}` : `Für ${p.callsign} abgehakt: ${c.text}`, color: 'success' })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refresh()
  }
  finally {
    busy.value = false
  }
}

function cellClass(c: Cell) {
  if (c.win) return 'border-accent bg-accent text-on-accent'
  if (c.kind === 'free') return 'border-dashed border-line-strong text-ink-muted'
  if (c.kind === 'gone') return 'border-dashed border-line text-ink-dim line-through'
  if (c.on) return 'border-accent bg-accent-soft text-ink'
  return 'border-line-strong bg-surface-100 text-ink-soft hover:border-line-control hover:bg-surface-200'
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-40 bg-black/40"
      @click="emit('close')"
    />
    <aside
      class="fixed inset-y-0 right-0 z-50 flex w-[min(620px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100"
      role="dialog"
      aria-label="Bingo-Abhakungen verwalten"
      data-testid="bingo-manage"
    >
      <div class="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface-100 px-5 py-3">
        <div class="flex min-w-0 flex-1 flex-col">
          <EuLabel>BINGO-VERWALTUNG</EuLabel>
          <b class="font-display text-[20px] text-ink">Abhakungen aller Mitspieler</b>
        </div>
        <EuButton
          size="s"
          aria-label="Schließen"
          data-testid="bingo-manage-close"
          @click="emit('close')"
        >
          <EuGlyph name="x" />
        </EuButton>
      </div>

      <div class="flex flex-col gap-4 px-5 py-4">
        <EuNotice
          v-if="error"
          variant="plain"
        >
          {{ apiError(error).message }}
        </EuNotice>
        <template v-else-if="data">
          <p class="m-0 text-[13px] text-ink-muted">
            Feld anklicken = für die Person abhaken oder zurücknehmen. Bingo und Plätze rechnen sich sofort neu, die
            Änderung steht im Protokoll. AUTO-Felder setzt das Portal für alle.
            <template v-if="data.phase === 'over'">
              Die Runde ist beendet: Korrekturen ändern den Endstand, ein schon gesendeter Discord-Post bleibt.
            </template>
          </p>
          <EuNotice
            v-if="!data.editable"
            variant="plain"
          >
            Die Karten werden zum Missionsbeginn ausgeteilt.
          </EuNotice>
          <EuInput
            v-if="data.players.length > 6"
            v-model="query"
            placeholder="Mitspieler suchen"
            aria-label="Mitspieler suchen"
          />
          <p
            v-if="!data.players.length"
            class="m-0 text-[13px] text-ink-dim"
          >
            In dieser Runde hat niemand eine Karte.
          </p>
          <EuCard
            v-for="p in players"
            :key="p.id"
            data-testid="bingo-manage-player"
          >
            <button
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent px-4 py-3 text-left text-ink"
              :aria-expanded="open === p.id"
              @click="open = open === p.id ? null : p.id"
            >
              <span class="flex min-w-0 flex-col items-start gap-1">
                <strong class="break-all text-[15px]">{{ p.callsign }}</strong>
                <span class="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted">
                  <span>{{ p.marked }} abgehakt · beste Reihe {{ p.best }}/5</span>
                  <EuChip
                    v-if="p.rank"
                    size="s"
                    variant="gold"
                  >
                    Bingo · {{ p.rank }}. Platz · {{ time(p.bingoAt) }}
                  </EuChip>
                </span>
              </span>
              <EuGlyph :name="open === p.id ? 'chevron-up' : 'chevron-down'" />
            </button>
            <div
              v-if="open === p.id"
              class="flex flex-col gap-2 border-t border-line px-4 py-3"
            >
              <div
                class="grid grid-cols-5 gap-1.5"
                data-testid="bingo-manage-card"
              >
                <button
                  v-for="c in p.cells"
                  :key="c.i"
                  type="button"
                  class="relative flex min-h-18 w-full flex-col items-center justify-center gap-0.5 overflow-hidden rounded-md border p-1 text-center text-[10px] font-semibold leading-tight sm:text-[11px]"
                  :class="[cellClass(c), editableCell(c) ? 'cursor-pointer' : 'cursor-default']"
                  :aria-pressed="c.on"
                  :aria-label="`${c.text}${c.on ? `, abgehakt ${c.by ?? ''}` : ', offen'}`"
                  :title="c.on && c.by ? `${time(c.at)} Uhr · ${c.by}` : undefined"
                  :disabled="busy || !editableCell(c)"
                  data-testid="bingo-manage-cell"
                  @click="toggle(p, c)"
                >
                  <span class="font-mono text-[9px] font-medium uppercase tracking-[0.08em] opacity-80">{{ c.kind === 'auto' ? 'AUTO' : c.kind === 'free' ? 'FREI' : c.on && c.at ? time(c.at) : '' }}</span>
                  <span class="hyphens-auto break-words [overflow-wrap:anywhere]">{{ c.text }}</span>
                </button>
              </div>
              <ul class="m-0 flex list-none flex-col gap-1 p-0 text-[12px] text-ink-muted">
                <li
                  v-for="c in p.cells.filter(x => x.on && x.at)"
                  :key="c.i"
                >
                  <span class="font-mono text-ink-dim">{{ time(c.at) }}</span> {{ c.text }} · {{ c.by }}
                </li>
              </ul>
            </div>
          </EuCard>
        </template>
      </div>
    </aside>
  </Teleport>
</template>

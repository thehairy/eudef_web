<script setup lang="ts">
/*
 * Entwicklerportal › 02 Deploy: Dialog „Deploy-PR anlegen“ bzw. „Deploy-PR mergen“. Beim Anlegen Titel und die
 * erzeugte Beschreibung, beim Mergen was live geht. Bringt der Deploy eine Migration mit, muss eine Datenbank-Sicherung
 * bestätigt sein (Knopf „Sicherung herunterladen“ hakt sie ab, oder Plesk; prüft auch der Server). Gemergt wird immer per Merge-Commit, nie per Squash.
 * Beim Anlegen lassen sich offene Tickets aus dem Ticket-Board verbinden: „Schließt“ (Umgesetzt, sobald die gewählten
 * PRs live sind) oder „Bearbeitet“ (bleibt offen). Vorausgewählt sind Tickets, die schon mit einem PR dieses Deploys
 * verknüpft sind, deren Nummer in einem PR steht oder die aus dem Backlog mitkommen; Wort-Treffer sind nur Vorschläge.
 */
import { deployPullBody, deployPullTitle, suggestTickets, ticketsReferenced } from '@eudef/domain'
import type { DeployDone } from '~/utils/deploy'
import { apiError } from '~/utils/format'

interface Pull { number: number, title: string, migrations: string[], changelog: 'open' | 'taken' | 'internal' | null, refs?: string[] }
const props = defineProps<{
  mode: 'create' | 'merge'
  waiting: Pull[]
  migrations: string[]
  branches: { branch: string, liveBranch: string, packageBranch: string }
  open: { number: number, title: string, url: string, checks: 'none' | 'running' | 'ok' | 'failed', failedChecks: string[] } | null
  /** Tickets aus dem Backlog (?tickets=1,2,3): vorausgewählt unter „Schließt“ */
  presetTickets?: number[]
}>()
const emit = defineEmits<{ close: [], done: [result: DeployDone] }>()

/* Tickets */
interface Ticket { id: number, key: string, formerKey: string | null, title: string, status: string, pulls: number[] }
/** `why`: woher die Auswahl kommt (nur Anzeige) */
interface TicketPick { id: number, mode: 'close' | 'work', pulls: number[], why: string }
const waitingNums = props.waiting.map(p => p.number)
const { data: allTickets } = useLazyFetch<Ticket[]>('/api/dev/deploy/tickets', { default: () => [], server: false, immediate: props.mode === 'create' })
const picks = ref<TicketPick[]>([])
const nums = (list: readonly number[]) => list.map(n => `#${n}`).join(', ')
const union = (a: readonly number[], b: readonly number[]) => [...new Set([...a, ...b])].sort((x, y) => x - y)
/*
 * Vorauswahl unter „Schließt“: Tickets, die schon mit einem PR des Deploys verknüpft sind, deren Nummer in Titel oder
 * Beschreibung eines PRs steht (sicher erkannt) und die aus dem Backlog („Nächster Deploy“) mitgegeben wurden.
 * Treffer nur über Wörter im Titel kommen nie automatisch, sondern stehen unten als Vorschlag zum Anhaken.
 */
let suggested = false
const presetMissing = ref(0)
watch(allTickets, (list) => {
  if (suggested || !list.length) return
  suggested = true
  const refs = ticketsReferenced(props.waiting.map(p => ({ number: p.number, refs: p.refs ?? [] })), list)
  const preset = new Set(props.presetTickets ?? [])
  presetMissing.value = [...preset].filter(id => !list.some(t => t.id === id)).length
  const out: TicketPick[] = []
  for (const t of list) {
    const linked = t.pulls.filter(n => waitingNums.includes(n))
    const found = refs.get(t.id) ?? []
    if (!linked.length && !found.length && !preset.has(t.id)) continue
    let pulls = union(linked, found)
    if (!pulls.length && waitingNums.length === 1) pulls = [...waitingNums]
    const why = [
      found.length ? `erkannt in ${nums(found)}` : '',
      linked.length ? `verknüpft mit ${nums(linked)}` : '',
      preset.has(t.id) ? 'aus „Nächster Deploy“' : '',
    ].filter(Boolean).join(' · ')
    out.push({ id: t.id, mode: 'close', pulls, why })
  }
  picks.value = out
}, { immediate: true })
const ticketOf = (id: number) => allTickets.value.find(t => t.id === id)
const others = computed(() => allTickets.value.filter(t => !picks.value.some(p => p.id === t.id)))
function addTicket(v: unknown) {
  const id = Number(v)
  if (!id || picks.value.some(p => p.id === id)) return
  const linked = ticketOf(id)?.pulls.filter(n => waitingNums.includes(n)) ?? []
  picks.value = [...picks.value, { id, mode: 'close', pulls: linked.length ? linked : waitingNums.length === 1 ? [...waitingNums] : [], why: '' }]
}
/* Vorschläge über gemeinsame Wörter in PR- und Ticket-Titel: nur anzeigen, Übernehmen per Haken */
const suggestions = computed(() => suggestTickets(props.waiting, others.value).map(s => ({ ...s, ticket: ticketOf(s.id)! })))
function takeSuggestion(s: { id: number, pulls: number[] }) {
  if (picks.value.some(p => p.id === s.id)) return
  picks.value = [...picks.value, { id: s.id, mode: 'close', pulls: [...s.pulls], why: `Vorschlag aus ${nums(s.pulls)}` }]
}
function togglePull(p: TicketPick, n: number) {
  p.pulls = p.pulls.includes(n) ? p.pulls.filter(x => x !== n) : [...p.pulls, n].sort((a, b) => a - b)
}
const ticketsOk = computed(() => picks.value.every(p => p.mode === 'work' || p.pulls.length > 0))

const title = ref(deployPullTitle(props.waiting.map(p => p.number)))
const body = computed(() => deployPullBody(props.branches, props.waiting, picks.value.map(p => ({ key: ticketOf(p.id)?.key ?? '?', mode: p.mode }))))
const forMembers = computed(() => props.waiting.filter(p => p.changelog === 'open'))
const backup = ref(false)
const notes = ref(forMembers.value.length > 0)
const force = ref(false)
const busy = ref(false)
const failed = computed(() => props.mode === 'merge' && props.open?.checks === 'failed')
const ready = computed(() => (!props.migrations.length || backup.value) && (!failed.value || force.value) && (props.mode === 'merge' || (!!title.value.trim() && ticketsOk.value)))

const toast = useToast()
async function submit() {
  if (!ready.value || busy.value) return
  busy.value = true
  try {
    const res = await $fetch<DeployDone>('/api/dev/deploy', {
      method: 'POST',
      body: props.mode === 'create'
        ? { op: 'create', title: title.value.trim(), backup: backup.value, notes: notes.value, tickets: picks.value.map(p => ({ id: p.id, mode: p.mode, pulls: p.pulls })) }
        : { op: 'merge', number: props.open!.number, backup: backup.value, force: force.value },
    })
    emit('done', res)
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !busy.value) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
const CHECK = 'mt-0.5 size-4 shrink-0 accent-[var(--accent)]'
</script>

<template>
  <div
    class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
    @click.self="!busy && emit('close')"
  >
    <form
      class="flex w-[min(640px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5"
      role="dialog"
      aria-modal="true"
      :aria-label="mode === 'create' ? 'Deploy-PR anlegen' : 'Deploy-PR mergen'"
      data-testid="deploy-dialog"
      @submit.prevent="submit"
    >
      <div class="flex items-center justify-between gap-3">
        <h2 class="m-0 font-display text-[22px] font-bold uppercase">
          {{ mode === 'create' ? 'Deploy-PR anlegen' : `Deploy-PR #${open?.number} mergen` }}
        </h2>
        <EuButton
          size="icon"
          variant="ghost"
          aria-label="Schließen"
          :disabled="busy"
          @click="emit('close')"
        >
          ×
        </EuButton>
      </div>

      <template v-if="mode === 'create'">
        <EuField label="Titel">
          <EuInput
            v-model="title"
            maxlength="200"
            data-testid="deploy-title"
          />
        </EuField>
        <div class="flex flex-col gap-1.5">
          <EuLabel>BESCHREIBUNG (WIRD ERZEUGT)</EuLabel>
          <pre
            class="m-0 max-h-[260px] overflow-auto rounded-md border border-line bg-bg px-3 py-2.5 font-mono text-[12px] leading-[1.55] whitespace-pre-wrap text-ink-soft"
            data-testid="deploy-body"
          >{{ body }}</pre>
        </div>
      </template>
      <template v-else>
        <p class="m-0 text-[14px] text-ink-soft">
          Geht live, sobald der Workflow das Paket gebaut und Plesk es geholt hat (meist 3 bis 5 Minuten):
        </p>
        <ul class="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-ink-soft">
          <li
            v-for="p in waiting"
            :key="p.number"
          >
            <span class="font-mono text-accent-text">#{{ p.number }}</span> {{ p.title }}
          </li>
        </ul>
        <EuNotice
          v-if="failed"
          variant="danger"
        >
          Checks sind rot: {{ open?.failedChecks.join(', ') || 'siehe GitHub' }}.
        </EuNotice>
      </template>

      <EuNotice variant="info">
        <b>Merge-Methode ist fest „Merge-Commit“</b>, nie Squash (sonst laufen {{ branches.branch }} und {{ branches.liveBranch }} auseinander). Das Portal mergt nur über diesen Knopf, nicht automatisch.
      </EuNotice>

      <div
        v-if="migrations.length"
        class="flex flex-col gap-2.5 rounded-md border border-line bg-surface-200 p-3"
      >
        <DevBackupButton
          compact
          @done="backup = true"
        />
        <label class="flex cursor-pointer items-start gap-2.5 text-[14px] text-ink">
          <input
            v-model="backup"
            type="checkbox"
            :class="CHECK"
            data-testid="deploy-backup"
          >
          <span>Datenbank-Sicherung liegt vor: heruntergeladen oder in Plesk angelegt (Migration {{ migrations.join(', ') }} läuft beim Start automatisch)</span>
        </label>
      </div>
      <label
        v-if="mode === 'create' && forMembers.length"
        class="flex cursor-pointer items-start gap-2.5 text-[14px] text-ink"
      >
        <input
          v-model="notes"
          type="checkbox"
          :class="CHECK"
          data-testid="deploy-notes"
        >
        <span>Patchnotes „Für Mitglieder“ als Entwurf in der Redaktion vorbereiten ({{ forMembers.map(p => `#${p.number}`).join(', ') }})</span>
      </label>
      <div
        v-if="mode === 'create'"
        class="flex flex-col gap-2"
        data-testid="deploy-tickets"
      >
        <EuLabel>TICKETS</EuLabel>
        <p class="m-0 text-[12.5px] text-ink-muted">
          <b class="text-ink-soft">Schließt</b>: wird „Umgesetzt“, sobald die gewählten PRs live sind (eine Nachricht an die
          Person). <b class="text-ink-soft">Bearbeitet</b>: bleibt offen, Neu oder Eingeplant wird „In Arbeit“.
        </p>
        <div
          v-for="p in picks"
          :key="p.id"
          class="flex flex-col gap-1.5 rounded-md border border-line bg-bg px-3 py-2"
          data-testid="deploy-ticket"
          :data-key="ticketOf(p.id)?.key"
        >
          <div class="flex items-center gap-2 text-[13px]">
            <b class="font-mono text-accent-text">{{ ticketOf(p.id)?.key }}</b>
            <span class="min-w-0 flex-1 truncate text-ink">{{ ticketOf(p.id)?.title }}</span>
            <div
              class="flex shrink-0 overflow-hidden rounded-md border border-line-control"
              role="radiogroup"
              :aria-label="`${ticketOf(p.id)?.key}: was macht der Deploy?`"
            >
              <button
                v-for="m in (['close', 'work'] as const)"
                :key="m"
                type="button"
                role="radio"
                :aria-checked="p.mode === m"
                class="cursor-pointer border-0 px-2.5 py-1 text-[12px]"
                :class="p.mode === m ? 'bg-accent text-on-accent' : 'bg-bg text-ink-soft'"
                :data-testid="`deploy-ticket-mode-${m}`"
                @click="p.mode = m"
              >
                {{ m === 'close' ? 'Schließt' : 'Bearbeitet' }}
              </button>
            </div>
            <EuButton
              size="icon"
              variant="ghost"
              :aria-label="`${ticketOf(p.id)?.key} entfernen`"
              data-testid="deploy-ticket-remove"
              @click="picks = picks.filter(x => x.id !== p.id)"
            >
              ×
            </EuButton>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 text-[12px]">
            <span class="text-ink-muted">PRs:</span>
            <button
              v-for="n in waitingNums"
              :key="n"
              type="button"
              class="cursor-pointer rounded-full border px-2 py-0.5 font-mono"
              :class="p.pulls.includes(n) ? 'border-accent bg-accent/15 text-accent-text' : 'border-line-control bg-bg text-ink-dim'"
              :aria-pressed="p.pulls.includes(n)"
              data-testid="deploy-ticket-pull"
              :data-number="n"
              @click="togglePull(p, n)"
            >
              #{{ n }}
            </button>
            <span
              v-if="p.mode === 'close' && !p.pulls.length"
              class="text-danger-text"
            >Zum Schließen mindestens einen PR wählen</span>
            <span
              v-if="p.why"
              class="ml-auto text-ink-dim"
              data-testid="deploy-ticket-why"
            >{{ p.why }}</span>
          </div>
        </div>
        <p
          v-if="presetMissing"
          class="m-0 text-[12.5px] text-ink-dim"
        >
          {{ presetMissing === 1 ? '1 Ticket' : `${presetMissing} Tickets` }} aus „Nächster Deploy“ {{ presetMissing === 1 ? 'ist' : 'sind' }} nicht mehr offen.
        </p>
        <div
          v-if="suggestions.length"
          class="flex flex-col gap-1 rounded-md border border-dashed border-line-strong px-3 py-2"
          data-testid="deploy-ticket-suggestions"
        >
          <span class="text-[12px] text-ink-muted">Vorschläge (ähnliche Wörter im PR-Titel, nur per Haken übernehmen):</span>
          <label
            v-for="s in suggestions"
            :key="s.id"
            class="flex cursor-pointer items-start gap-2 text-[13px]"
            data-testid="deploy-ticket-suggestion"
            :data-key="s.ticket.key"
          >
            <input
              type="checkbox"
              :class="CHECK"
              :aria-label="`${s.ticket.key} übernehmen`"
              @change="takeSuggestion(s)"
            >
            <span class="min-w-0 flex-1">
              <b class="font-mono text-accent-text">{{ s.ticket.key }}</b> {{ s.ticket.title }}
              <span class="block text-[12px] text-ink-dim">Vorschlag: passt zu {{ s.pulls.map(n => `#${n}`).join(', ') }}</span>
            </span>
          </label>
        </div>
        <EuInput
          v-if="others.length"
          :model-value="''"
          as="select"
          size="s"
          aria-label="Ticket hinzufügen"
          data-testid="deploy-ticket-add"
          @update:model-value="addTicket"
        >
          <option value="">
            + Ticket hinzufügen …
          </option>
          <option
            v-for="t in others"
            :key="t.id"
            :value="t.id"
          >
            {{ t.key }} · {{ t.title }}
          </option>
        </EuInput>
        <p
          v-else-if="!picks.length"
          class="m-0 text-[12.5px] text-ink-dim"
        >
          Keine offenen Tickets.
        </p>
      </div>
      <label
        v-if="failed"
        class="flex cursor-pointer items-start gap-2.5 text-[14px] text-danger-text"
      >
        <input
          v-model="force"
          type="checkbox"
          :class="CHECK"
          data-testid="deploy-force"
        >
        <span>Trotz roter Checks mergen</span>
      </label>

      <div class="flex flex-wrap justify-end gap-2">
        <EuButton
          :disabled="busy"
          @click="emit('close')"
        >
          Abbrechen
        </EuButton>
        <EuButton
          type="submit"
          variant="primary"
          :disabled="!ready || busy"
          data-testid="deploy-submit"
        >
          {{ busy ? 'Einen Moment …' : mode === 'create' ? 'PR auf GitHub anlegen' : 'Mergen (Merge-Commit)' }}
        </EuButton>
      </div>
    </form>
  </div>
</template>

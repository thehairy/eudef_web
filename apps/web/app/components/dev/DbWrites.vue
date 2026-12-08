<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › Änderungen: wer schreiben darf (Freigabeliste, pflegbar von denen, die drauf
 * stehen; leer = der erste Superuser trägt sich ein) und die letzten 50 Änderungen mit Grund und „Rückgängig“
 * (nur im Schreibmodus, nur wenn die Zeilen seither niemand geändert hat).
 */
import { apiError, fmtWhen } from '~/utils/format'

interface Access {
  writer: boolean
  mode: { until: string, reason: string } | null
  writers: { id: number, callsign: string }[]
  canManage: boolean
  candidates: { id: number, callsign: string }[]
  limits: { maxRows: number, confirmFrom: number, modeMinutes: number }
}
const props = defineProps<{ access: Access }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const { labelOf } = useDbConnectionList()

interface Write {
  id: number
  at: string
  callsign: string | null
  connection: string
  table: string
  kind: string
  statement: string
  reason: string
  rows: number
  undoOf: number | null
  undoneAt: string | null
  undoneBy: string | null
  canUndo: boolean
}
const { data: writes, refresh } = useLazyFetch<Write[]>('/api/dev/db/write/log', { default: () => [] })
watch(() => props.access.mode, () => void refresh())

const adding = ref('')
const addable = computed(() => props.access.candidates.filter(c => !props.access.writers.some(w => w.id === c.id)))
async function setWriters(ids: number[]) {
  try {
    await $fetch('/api/dev/db/write/writers', { method: 'PUT', body: { ids } })
    adding.value = ''
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
const ids = computed(() => props.access.writers.map(w => w.id))

const undoing = ref<number | null>(null)
async function undo(w: Write) {
  undoing.value = w.id
  try {
    const res = await $fetch<{ undoId: number, rows: number }>(`/api/dev/db/write/log/${w.id}/undo`, { method: 'POST' })
    toast.add({ title: `Änderung #${w.id} zurückgenommen (${res.rows} ${res.rows === 1 ? 'Zeile' : 'Zeilen'}).`, color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    undoing.value = null
  }
}
const KIND = { update: 'UPDATE', delete: 'DELETE', insert: 'INSERT', edit: 'Datagrid', undo: 'Rückgängig', raw: 'Frei', ddl: 'Struktur' } as Record<string, string>
/** Freie Anweisungen und Struktur haben keinen Vorher-Stand */
const NO_UNDO = new Set(['undo', 'raw', 'ddl'])
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-5 min-[1200px]:grid-cols-[minmax(0,1fr)_320px]">
    <EuCard data-testid="db-writes">
      <EuCardHead>
        <EuLabel>ÄNDERUNGEN</EuLabel>
        <span class="text-[12px] text-ink-muted">die letzten 50, einfache Änderungen mit Vorher/Nachher (180 Tage)</span>
      </EuCardHead>
      <p
        v-if="!writes.length"
        class="m-0 px-5 py-4 text-[13px] text-ink-muted"
      >
        Noch keine Änderungen über das Portal.
      </p>
      <ul
        v-else
        class="m-0 list-none p-0"
      >
        <li
          v-for="w in writes"
          :key="w.id"
          class="flex flex-col gap-1 border-b border-line px-5 py-3 last:border-b-0"
          :data-kind="w.kind"
          data-testid="db-write-entry"
        >
          <div class="flex flex-wrap items-center gap-2 text-[13px]">
            <b class="font-mono text-ink">#{{ w.id }}</b>
            <EuChip
              size="s"
              :variant="w.kind === 'delete' || w.kind === 'ddl' ? 'danger' : w.kind === 'raw' ? 'reserve' : w.kind === 'undo' ? 'muted' : 'ok'"
            >
              {{ KIND[w.kind] ?? w.kind }}
            </EuChip>
            <EuChip
              v-if="w.connection !== 'portal'"
              size="s"
              variant="muted"
              data-testid="db-write-conn"
            >
              {{ labelOf(w.connection) }}
            </EuChip>
            <span class="font-mono text-ink">{{ w.table }}</span>
            <span class="text-ink-muted">· {{ w.rows }} {{ w.rows === 1 ? 'Zeile' : 'Zeilen' }} · {{ w.callsign ?? '–' }} · {{ fmtWhen(w.at) }}</span>
            <span class="flex-1" />
            <EuChip
              v-if="w.undoneAt"
              size="s"
              variant="dim"
              data-testid="db-write-undone"
            >
              zurückgenommen{{ w.undoneBy ? ` von ${w.undoneBy}` : '' }}
            </EuChip>
            <span
              v-else-if="w.kind === 'raw' || w.kind === 'ddl'"
              class="text-[12px] text-ink-dim"
              data-testid="db-write-no-undo"
            >ohne Rückgängig</span>
            <EuButton
              v-else-if="!NO_UNDO.has(w.kind)"
              size="s"
              :disabled="!w.canUndo || undoing === w.id"
              :title="w.canUndo ? undefined : 'Nur im Schreibmodus'"
              data-testid="db-write-undo"
              @click="undo(w)"
            >
              <EuGlyph name="undo" /> Rückgängig
            </EuButton>
          </div>
          <code class="font-mono text-[12px] break-all whitespace-pre-wrap text-ink-soft">{{ w.statement }}</code>
          <span class="text-[12px] text-ink-muted">Grund: {{ w.reason }}</span>
        </li>
      </ul>
    </EuCard>

    <EuCard data-testid="db-writers">
      <EuCardHead>
        <EuLabel>DARF SCHREIBEN</EuLabel>
      </EuCardHead>
      <div class="flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-muted">
        <p class="m-0">
          Nur diese Personen können den Schreibmodus starten. {{ access.writers.length ? 'Ändern dürfen die Liste nur sie selbst.' : 'Die Liste ist leer: Der erste Superuser, der sich einträgt, verwaltet sie danach.' }}
        </p>
        <div class="flex flex-wrap gap-2">
          <EuChip
            v-for="w in access.writers"
            :key="w.id"
            variant="ok"
            data-testid="db-writer"
          >
            {{ w.callsign }}
            <button
              v-if="access.canManage"
              type="button"
              class="cursor-pointer border-0 bg-transparent p-0 text-inherit"
              :aria-label="`${w.callsign} entfernen`"
              data-testid="db-writer-remove"
              @click="setWriters(ids.filter(i => i !== w.id))"
            >
              <EuGlyph name="x" />
            </button>
          </EuChip>
          <span v-if="!access.writers.length">niemand</span>
        </div>
        <div
          v-if="access.canManage && addable.length"
          class="flex gap-2"
        >
          <EuInput
            v-model="adding"
            as="select"
            size="s"
            class="flex-1"
            aria-label="Superuser hinzufügen"
            data-testid="db-writer-pick"
          >
            <option value="">
              Superuser wählen …
            </option>
            <option
              v-for="c in addable"
              :key="c.id"
              :value="String(c.id)"
            >
              {{ c.callsign }}
            </option>
          </EuInput>
          <EuButton
            size="s"
            :disabled="!adding"
            data-testid="db-writer-add"
            @click="setWriters([...ids, Number(adding)])"
          >
            Hinzufügen
          </EuButton>
        </div>
        <p class="m-0 text-[12px]">
          Je Änderung höchstens {{ access.limits.maxRows.toLocaleString('de-DE') }} Zeilen; ab {{ access.limits.confirmFrom }} Zeilen oder ohne WHERE den Tabellennamen eintippen. Struktur (CREATE, ALTER, DROP …) ändert nur eine Migration.
        </p>
      </div>
    </EuCard>
  </div>
</template>

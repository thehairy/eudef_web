<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › Protokoll: jede Abfrage aus Datagrid und SQL-Konsole, auch Abgelehntes und
 * Gesperrtes, neueste zuerst. Filter nach Art, Person und Text; 100 je Seite, „Ältere laden“ hängt an. Im Portal nicht
 * löschbar, der Tagesjob db:log-prune kürzt nach 180 Tagen.
 */
import { DB_LOG_KINDS, DB_LOG_LABEL, type DbLogKind } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'
import { DB_CONN_LABEL, type DbConn } from '~/composables/useDbConnection'

const props = withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })
const emit = defineEmits<{ all: [] }>()

interface Entry {
  id: number
  at: string
  memberId: number | null
  callsign: string | null
  connection: string
  kind: string
  statement: string
  tableName: string | null
  rows: number | null
  durationMs: number | null
  note: string | null
}
interface LogPage { entries: Entry[], more: boolean, people: { id: number, callsign: string }[] }

const kind = ref('')
const member = ref('')
const q = ref('')
const qDebounced = ref('')
let qTimer: ReturnType<typeof setTimeout> | undefined
watch(q, (v) => {
  clearTimeout(qTimer)
  qTimer = setTimeout(() => (qDebounced.value = v), 300)
})
const entries = ref<Entry[]>([])
const people = ref<LogPage['people']>([])
const more = ref(false)
const loading = ref(false)
const error = ref('')
const open = ref<number | null>(null)

async function load(append = false) {
  loading.value = true
  error.value = ''
  try {
    const query: Record<string, string | number> = {}
    if (kind.value) query.kind = kind.value
    if (member.value) query.member = member.value
    if (qDebounced.value.trim()) query.q = qDebounced.value.trim()
    if (append && entries.value.length) query.before = entries.value.at(-1)!.id
    const page = await $fetch<LogPage>('/api/dev/db/log', { query })
    entries.value = append ? [...entries.value, ...page.entries] : page.entries
    more.value = page.more
    people.value = page.people
  }
  catch (e) {
    error.value = apiError(e).message
  }
  finally {
    loading.value = false
  }
}
watch([kind, member, qDebounced], () => load())
onMounted(() => load())
defineExpose({ reload: () => load() })

const shown = computed(() => (props.compact ? entries.value.slice(0, 6) : entries.value))
const label = (k: string) => DB_LOG_LABEL[k as DbLogKind] ?? k
function variant(k: string) {
  if (k === 'blocked' || k === 'error') return 'danger' as const
  if (k === 'refused') return 'pending' as const
  if (k === 'browse') return 'muted' as const
  return 'ok' as const
}
</script>

<template>
  <EuCard data-testid="db-log">
    <EuCardHead>
      <EuLabel>{{ compact ? 'ZULETZT' : 'PROTOKOLL' }}</EuLabel>
      <span class="text-[12px] text-ink-muted">alle Abfragen, 180 Tage, nicht löschbar</span>
      <span class="flex-1" />
      <EuButton
        v-if="compact"
        size="s"
        variant="ghost"
        data-testid="db-log-all"
        @click="emit('all')"
      >
        Ganzes Protokoll <EuGlyph name="arrow-right" />
      </EuButton>
    </EuCardHead>
    <div
      v-if="!compact"
      class="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3"
    >
      <EuInput
        v-model="kind"
        as="select"
        size="s"
        aria-label="Art"
        data-testid="db-log-kind"
      >
        <option value="">
          Alle Arten
        </option>
        <option
          v-for="k in DB_LOG_KINDS"
          :key="k"
          :value="k"
        >
          {{ DB_LOG_LABEL[k] }}
        </option>
      </EuInput>
      <EuInput
        v-model="member"
        as="select"
        size="s"
        aria-label="Person"
        data-testid="db-log-member"
      >
        <option value="">
          Alle Personen
        </option>
        <option
          v-for="p in people"
          :key="p.id"
          :value="String(p.id)"
        >
          {{ p.callsign }}
        </option>
      </EuInput>
      <EuInput
        v-model="q"
        size="s"
        class="w-64"
        placeholder="In Anweisungen suchen …"
        aria-label="Im Protokoll suchen"
        data-testid="db-log-search"
      />
    </div>
    <p
      v-if="error"
      class="m-0 px-4 py-3 text-[13px] text-danger-text"
    >
      {{ error }}
    </p>
    <p
      v-else-if="!loading && !shown.length"
      class="m-0 px-4 py-5 text-[13px] text-ink-muted"
      data-testid="db-log-empty"
    >
      Noch keine Abfragen{{ kind || member || q ? ' zu diesem Filter' : '' }}.
    </p>
    <ul
      v-else
      class="m-0 list-none p-0"
    >
      <li
        v-for="e in shown"
        :key="e.id"
        class="border-b border-line last:border-b-0"
        :data-kind="e.kind"
        data-testid="db-log-entry"
      >
        <button
          type="button"
          class="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 border-0 bg-transparent px-4 py-2.5 text-left hover:bg-surface-100 min-[900px]:grid-cols-[150px_110px_96px_minmax(0,1fr)_auto]"
          :aria-expanded="open === e.id"
          @click="open = open === e.id ? null : e.id"
        >
          <span class="font-mono text-[11.5px] text-ink-dim">{{ fmtWhen(e.at) }}</span>
          <span class="text-[13px] text-ink">{{ e.callsign ?? '–' }}</span>
          <span class="flex flex-wrap gap-1">
            <EuChip
              size="s"
              :variant="variant(e.kind)"
            >{{ label(e.kind) }}</EuChip>
            <EuChip
              v-if="e.connection !== 'portal'"
              size="s"
              variant="muted"
              data-testid="db-log-conn"
            >{{ DB_CONN_LABEL[e.connection as DbConn] ?? e.connection }}</EuChip>
          </span>
          <code
            class="min-w-0 truncate font-mono text-[12px] text-ink-soft"
            :class="open === e.id ? 'whitespace-pre-wrap break-all' : ''"
            data-testid="db-log-sql"
          >{{ e.statement }}</code>
          <span class="font-mono text-[11px] whitespace-nowrap text-ink-dim">
            {{ e.rows != null ? `${e.rows} Z.` : '' }}{{ e.durationMs != null ? ` · ${e.durationMs} ms` : '' }}
          </span>
        </button>
        <p
          v-if="e.note && (open === e.id || e.kind === 'refused' || e.kind === 'blocked' || e.kind === 'error')"
          class="m-0 px-4 pb-2.5 text-[12px] text-ink-muted min-[900px]:pl-[372px]"
          data-testid="db-log-note"
        >
          {{ e.note }}
        </p>
      </li>
    </ul>
    <div
      v-if="!compact && more"
      class="border-t border-line px-4 py-3"
    >
      <EuButton
        size="s"
        :disabled="loading"
        data-testid="db-log-more"
        @click="load(true)"
      >
        Ältere laden
      </EuButton>
    </div>
  </EuCard>
</template>

<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › SQL-Konsole. Eine Anweisung je Lauf (SELECT, WITH, SHOW, EXPLAIN, DESCRIBE),
 * Strg+Enter, „Erklären“ setzt EXPLAIN davor. Der Server prüft, führt über den Lese-Benutzer aus und schreibt alles ins
 * Protokoll, auch Abgelehntes. Im Schreibmodus gehen Änderungen erst als Probelauf; einfache UPDATE/DELETE/INSERT mit
 * Vorher/Nachher und Rückgängig, alles andere als freie Anweisung (nur Zeilenzahl, ohne Rückgängig). Bei weiteren
 * Verbindungen auch CREATE/ALTER/DROP: nur geprüft, dann mit eingetipptem Datenbanknamen ausgeführt. Kopfzeile,
 * Hinweiszeile und Rahmen zeigen, dass geändert werden kann. Rechts gespeicherte Abfragen (eigene und geteilte), der
 * eigene Verlauf dieser Sitzung und die Regeln.
 */
import { classifySql, type DbCell, DB_WRITE, dbToCsv } from '@eudef/domain'
import type { DbQueryRefusal, DbQueryResult } from '../../../server/lib/db-console'
import type { DbWriteResult } from '../../../server/lib/db-write'
import { apiError } from '~/utils/format'

const props = defineProps<{ user: string, mode: 'ro-user' | 'read-only-tx', label: string, completion: Record<string, string[]>, limits: { timeoutMs: number, maxRows: number }, writeActive?: boolean, writer?: boolean }>()
const emit = defineEmits<{ schemaChanged: [] }>()
const toast = useToast()
const { conn, withConn } = useDbConnection()
const isPortal = computed(() => conn.value === 'portal')

/* Entwurf je Verbindung getrennt merken */
const SQL_KEY = conn.value === 'portal' ? 'eudef-dev-sql' : `eudef-dev-sql-${conn.value}`
const sqlText = ref('')
onMounted(() => {
  sqlText.value = sessionStorage.getItem(SQL_KEY) ?? (conn.value === 'portal' ? 'SELECT id, callsign, rank_id, joined_on\nFROM member\nORDER BY id\nLIMIT 50' : 'SHOW TABLES')
})
watch(sqlText, v => sessionStorage.setItem(SQL_KEY, v))

const running = ref(false)
const result = ref<DbQueryResult | DbQueryRefusal | null>(null)
const ranMode = ref<'run' | 'explain'>('run')
interface HistoryItem { sql: string, ok: boolean, at: number }
const history = ref<HistoryItem[]>([])

/* Schreibmodus: Änderungen gehen erst als Probelauf (Struktur: nur geprüft), dann auf Knopfdruck echt */
const sqlClass = computed(() => classifySql(sqlText.value).cls)
const isWrite = computed(() => sqlClass.value === 'data' || sqlClass.value === 'structure')
const isStructure = computed(() => sqlClass.value === 'structure')
const SIMPLE = new Set(['update', 'delete', 'insert'])
const write = ref<DbWriteResult | null>(null)
const writeSql = ref('')
const confirmText = ref('')
async function dryRun() {
  running.value = true
  result.value = null
  try {
    writeSql.value = sqlText.value
    confirmText.value = ''
    write.value = await $fetch<DbWriteResult>('/api/dev/db/write/run', { method: 'POST', query: withConn({}), body: { sql: sqlText.value, dryRun: true } })
  }
  catch (e) {
    write.value = { ok: false, verdict: 'error', reason: apiError(e).message }
  }
  finally {
    running.value = false
  }
}
async function commitWrite() {
  if (!write.value?.ok) return
  running.value = true
  try {
    const expect = write.value.tested ? write.value.rows : undefined
    write.value = await $fetch<DbWriteResult>('/api/dev/db/write/run', { method: 'POST', query: withConn({}), body: { sql: writeSql.value, dryRun: false, expect, confirm: confirmText.value } })
    if (write.value.ok) {
      toast.add({ title: write.value.kind === 'ddl' ? `Ausgeführt (Änderung #${write.value.writeId}).` : `Geändert: ${write.value.rows} ${write.value.rows === 1 ? 'Zeile' : 'Zeilen'} (Änderung #${write.value.writeId}).`, color: 'success' })
      if (write.value.kind === 'ddl') emit('schemaChanged')
    }
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    running.value = false
  }
}
async function undoWrite() {
  if (!write.value?.ok || !write.value.writeId) return
  try {
    await $fetch(`/api/dev/db/write/log/${write.value.writeId}/undo`, { method: 'POST' })
    toast.add({ title: `Änderung #${write.value.writeId} zurückgenommen.`, color: 'success' })
    write.value = null
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}

async function run(mode: 'run' | 'explain' = 'run') {
  if (running.value || !sqlText.value.trim()) return
  if (mode === 'run' && props.writeActive && isWrite.value) return dryRun()
  write.value = null
  running.value = true
  ranMode.value = mode
  try {
    result.value = await $fetch<DbQueryResult | DbQueryRefusal>('/api/dev/db/query', { method: 'POST', query: withConn({}), body: { sql: sqlText.value, mode } })
    history.value = [{ sql: sqlText.value, ok: result.value.ok, at: Date.now() }, ...history.value.filter(h => h.sql !== sqlText.value)].slice(0, 15)
  }
  catch (e) {
    result.value = { ok: false, verdict: 'error', reason: apiError(e).message, logId: 0 }
  }
  finally {
    running.value = false
  }
}

/* Gespeicherte Abfragen */
interface Saved { id: number, name: string, statement: string, shared: boolean, mine: boolean, callsign: string | null }
const { data: saved, refresh: refreshSaved } = useLazyFetch<Saved[]>('/api/dev/db/saved', { query: withConn({}), default: () => [] })
const saving = ref(false)
const form = reactive({ name: '', shared: false, id: 0 })
function openSave(s?: Saved) {
  form.name = s?.name ?? ''
  form.shared = s?.shared ?? false
  form.id = s?.mine ? s.id : 0
  saving.value = true
}
async function save() {
  try {
    const body = { name: form.name, sql: sqlText.value, shared: form.shared }
    if (form.id) await $fetch(`/api/dev/db/saved/${form.id}`, { method: 'PUT', body })
    else await $fetch('/api/dev/db/saved', { method: 'POST', query: withConn({}), body })
    saving.value = false
    toast.add({ title: 'Abfrage gespeichert.', color: 'success' })
    await refreshSaved()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
async function remove(s: Saved) {
  try {
    await $fetch(`/api/dev/db/saved/${s.id}`, { method: 'DELETE' })
    await refreshSaved()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}

function exportCsv() {
  if (!result.value?.ok) return
  const body = dbToCsv(result.value.columns.map(c => c.name), result.value.rows)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([`\uFEFF${body}`], { type: 'text/csv;charset=utf-8' }))
  a.download = 'abfrage.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}
const cell = (v: DbCell) => (v === null ? 'NULL' : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v) ? v.replace('T', ' ').replace(/\.\d{3}Z$|Z$/, '') : String(v))
const VERDICT = { refused: 'ABGELEHNT', blocked: 'GESPERRT', error: 'FEHLER' } as const
const rowsText = (n: number) => `${n.toLocaleString('de-DE')} ${n === 1 ? 'Zeile' : 'Zeilen'}`
type WriteOk = Extract<DbWriteResult, { ok: true }>
const writeTitle = (w: WriteOk) => (w.dryRun ? (w.tested ? 'PROBELAUF · NICHTS GEÄNDERT' : 'GEPRÜFT · NOCH NICHT AUSGEFÜHRT') : `${w.kind === 'ddl' ? 'AUSGEFÜHRT' : 'GEÄNDERT'} · #${w.writeId}`)
const writeMeta = (w: WriteOk) => [`${w.verb}${w.table ? ` ${w.table}` : ''}`, w.kind === 'ddl' || (w.dryRun && !w.tested) ? '' : rowsText(w.rows), `${w.ms} ms`].filter(Boolean).join(' · ')
const confirmLabel = (w: WriteOk) => SIMPLE.has(w.kind)
  ? `Viele Zeilen oder ohne WHERE: zum Bestätigen „${w.confirmWord}“ eintippen`
  : `${w.tested ? 'Viele Zeilen oder ohne WHERE' : 'Ohne Probelauf'}: zum Bestätigen den Datenbanknamen „${w.confirmWord}“ eintippen`
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-5 min-[1200px]:grid-cols-[minmax(0,1fr)_320px]">
    <div class="flex min-w-0 flex-col gap-5">
      <EuCard
        :class="writeActive ? 'border-danger-text' : ''"
        data-testid="sql-card"
        :data-write="writeActive ? 'on' : 'off'"
      >
        <EuCardHead>
          <EuLabel>ABFRAGE</EuLabel>
          <EuChip
            v-if="writeActive"
            size="s"
            variant="danger"
            data-testid="sql-write-mode"
          >
            SCHREIBMODUS
          </EuChip>
          <span
            class="text-[12px] text-ink-muted"
            data-testid="sql-head"
          >
            <template v-if="writeActive">liest als <b class="font-mono text-ink">{{ user }}</b> · ändert als <b class="text-ink">{{ conn === 'portal' ? 'Portal-Benutzer' : user }}</b> · {{ label }}</template>
            <template v-else>läuft als <b class="font-mono text-ink">{{ user }}</b> · READ ONLY · {{ label }}</template>
          </span>
          <span class="flex-1" />
          <EuButton
            size="s"
            :disabled="!sqlText.trim()"
            data-testid="sql-save-open"
            @click="openSave()"
          >
            Speichern …
          </EuButton>
        </EuCardHead>
        <ClientOnly>
          <DevSqlEditor
            v-model="sqlText"
            :completion="completion"
            testid="sql-input"
            @run="run('run')"
          />
          <template #fallback>
            <div class="min-h-[180px]" />
          </template>
        </ClientOnly>
        <div class="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
          <EuButton
            variant="primary"
            :disabled="running"
            data-testid="sql-run"
            @click="run('run')"
          >
            <EuGlyph name="play" />{{ writeActive && isWrite ? (isStructure ? 'Prüfen' : 'Probelauf') : 'Ausführen' }} <small class="font-mono text-[11px] opacity-80">Strg+Enter</small>
          </EuButton>
          <EuButton
            :disabled="running"
            data-testid="sql-explain"
            @click="run('explain')"
          >
            Erklären (EXPLAIN)
          </EuButton>
          <span
            v-if="running"
            class="text-[12px] text-ink-muted"
          >läuft …</span>
          <span
            v-if="writeActive && isPortal"
            class="text-[12px] text-ink-dim"
            data-testid="sql-hint"
          >Lesen sofort · Ändern erst als Probelauf · max. {{ DB_WRITE.maxRows.toLocaleString('de-DE') }} Zeilen je Änderung · CREATE/ALTER/DROP nur per Migration</span>
          <span
            v-else-if="writeActive"
            class="text-[12px] text-ink-dim"
            data-testid="sql-hint"
          >Lesen sofort · Ändern erst als Probelauf · CREATE/ALTER/DROP ohne Probelauf, mit Bestätigung · freie Anweisungen ohne Rückgängig</span>
          <span
            v-else-if="isStructure && isPortal"
            class="text-[12px] text-warn-text"
            data-testid="sql-hint"
          >Die Struktur der Portal-Datenbank ändert nur eine Migration</span>
          <span
            v-else-if="isWrite"
            class="text-[12px] text-warn-text"
            data-testid="sql-hint"
          >Ändern geht nur im Schreibmodus{{ writer ? ': oben „Schreibmodus …“ starten' : ' (freigegebene Personen)' }}</span>
          <span
            v-else
            class="text-[12px] text-ink-dim"
            data-testid="sql-hint"
          >Nur SELECT/SHOW/EXPLAIN/DESCRIBE · eine Anweisung je Lauf · Zeitlimit {{ limits.timeoutMs / 1000 }} s · max. {{ limits.maxRows.toLocaleString('de-DE') }} Zeilen</span>
        </div>
        <div
          v-if="saving"
          class="flex flex-wrap items-end gap-3 border-t border-line px-4 py-3"
          data-testid="sql-save-form"
        >
          <EuField
            label="Name"
            size="s"
            class="min-w-60 flex-1"
          >
            <EuInput
              v-model="form.name"
              size="s"
              maxlength="120"
              data-testid="sql-save-name"
            />
          </EuField>
          <EuCheckLabel
            v-model="form.shared"
            class="pb-1.5"
            data-testid="sql-save-shared"
          >
            für alle Superuser
          </EuCheckLabel>
          <EuButton
            size="s"
            variant="primary"
            :disabled="!form.name.trim()"
            data-testid="sql-save"
            @click="save"
          >
            {{ form.id ? 'Ändern' : 'Speichern' }}
          </EuButton>
          <EuButton
            size="s"
            variant="ghost"
            @click="saving = false"
          >
            Abbrechen
          </EuButton>
        </div>
      </EuCard>

      <EuCard
        v-if="write"
        :class="write.ok && !write.dryRun ? 'border-ok-text' : write.ok ? 'border-warn' : ''"
        data-testid="sql-write"
        :data-state="!write.ok ? 'refused' : !write.dryRun ? 'done' : write.tested ? 'dryrun' : 'check'"
        :data-kind="write.ok ? write.kind : undefined"
      >
        <template v-if="write.ok">
          <EuCardHead>
            <EuLabel>{{ writeTitle(write) }}</EuLabel>
            <span
              class="text-[12px] text-ink-muted"
              data-testid="sql-write-meta"
            >{{ writeMeta(write) }}</span>
            <EuChip
              v-if="!SIMPLE.has(write.kind)"
              size="s"
              :variant="write.kind === 'ddl' ? 'danger' : 'reserve'"
              data-testid="sql-write-raw"
            >
              {{ write.kind === 'ddl' ? 'STRUKTUR' : 'FREIE ANWEISUNG' }} · OHNE RÜCKGÄNGIG
            </EuChip>
            <span class="flex-1" />
            <EuButton
              v-if="!write.dryRun && write.canUndo"
              size="s"
              data-testid="sql-write-undo"
              @click="undoWrite"
            >
              <EuGlyph name="undo" /> Rückgängig
            </EuButton>
          </EuCardHead>
          <DevDbWritePreview
            v-if="write.preview && write.preview.rows.length"
            :preview="write.preview"
          />
          <p
            v-else-if="write.preview || (write.tested && !write.rows)"
            class="m-0 px-5 py-3 text-[13px] text-ink-muted"
          >
            Keine Zeile betroffen.
          </p>
          <p
            v-else-if="write.tested && write.dryRun"
            class="m-0 px-5 py-3 text-[13px] text-ink-soft"
            data-testid="sql-write-count"
          >
            Der Probelauf hat {{ rowsText(write.rows) }} geändert und wieder zurückgerollt. Bei freien Anweisungen gibt es kein Vorher/Nachher.
          </p>
          <p
            v-if="write.note"
            class="m-0 border-t border-line px-5 py-3 text-[13px] text-warn-text"
            data-testid="sql-write-note"
          >
            {{ write.note }}
          </p>
          <ul
            v-if="write.warnings.length"
            class="m-0 list-none border-t border-line px-5 py-3 font-mono text-[12px] text-warn-text"
            data-testid="sql-write-warnings"
          >
            <li
              v-for="(w, i) in write.warnings"
              :key="i"
            >
              {{ w }}
            </li>
          </ul>
          <div
            v-if="write.dryRun && (write.rows || !write.tested)"
            class="flex flex-wrap items-end gap-3 border-t border-line px-5 py-3"
          >
            <EuField
              v-if="write.needsConfirm"
              :label="confirmLabel(write)"
              size="s"
              class="min-w-72"
            >
              <EuInput
                v-model="confirmText"
                size="s"
                autocomplete="off"
                data-testid="sql-write-confirm"
              />
            </EuField>
            <EuButton
              :variant="write.tested ? 'primary' : 'danger'"
              :disabled="running || (write.needsConfirm && confirmText.trim() !== write.confirmWord)"
              data-testid="sql-write-commit"
              @click="commitWrite"
            >
              {{ write.tested ? `Jetzt ändern (${rowsText(write.rows)})` : 'Jetzt ausführen' }}
            </EuButton>
            <span class="text-[12px] text-ink-muted">{{ write.tested ? 'Ändert sich bis dahin die Zeilenzahl, passiert nichts.' : 'Wirkt sofort und lässt sich nicht zurücknehmen.' }}</span>
          </div>
        </template>
        <div
          v-else
          class="flex flex-col gap-1.5 px-5 py-4"
          data-testid="sql-write-refused"
          :data-verdict="write.verdict"
        >
          <EuChip
            size="s"
            :variant="write.verdict === 'error' ? 'reserve' : 'danger'"
            class="w-fit"
          >
            {{ VERDICT[write.verdict] }}
          </EuChip>
          <p
            class="m-0 text-[14px] text-ink"
            data-testid="sql-write-reason"
          >
            {{ write.reason }}
          </p>
        </div>
      </EuCard>
      <EuCard
        v-else-if="result"
        data-testid="sql-result"
      >
        <template v-if="result.ok">
          <EuCardHead>
            <EuLabel>{{ ranMode === 'explain' ? 'PLAN' : 'ERGEBNIS' }}</EuLabel>
            <span
              class="text-[12px] text-ink-muted"
              data-testid="sql-result-meta"
            >{{ result.rows.length.toLocaleString('de-DE') }} {{ result.rows.length === 1 ? 'Zeile' : 'Zeilen' }} · {{ result.ms }} ms · Protokoll #{{ result.logId }}</span>
            <EuChip
              v-if="result.truncated"
              size="s"
              variant="reserve"
              data-testid="sql-truncated"
            >
              Nach {{ limits.maxRows.toLocaleString('de-DE') }} Zeilen abgeschnitten
            </EuChip>
            <span class="flex-1" />
            <EuButton
              size="s"
              :disabled="!result.rows.length"
              @click="exportCsv"
            >
              CSV
            </EuButton>
          </EuCardHead>
          <div class="max-h-[60vh] overflow-auto">
            <table class="w-full border-collapse text-left text-[12.5px]">
              <thead class="sticky top-0 bg-surface-100">
                <tr class="border-b border-line">
                  <th
                    v-for="c in result.columns"
                    :key="c.name"
                    class="px-3 py-2 font-mono font-medium whitespace-nowrap text-ink"
                  >
                    {{ c.name }}<small
                      v-if="c.protected"
                      class="ml-1 font-normal text-ink-dim"
                    >geschützt</small>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(r, i) in result.rows"
                  :key="i"
                  class="border-b border-line"
                  data-testid="sql-row"
                >
                  <td
                    v-for="(v, k) in r"
                    :key="k"
                    class="max-w-[360px] truncate px-3 py-1.5 font-mono"
                    :class="v === null ? 'text-ink-dim italic' : 'text-ink-soft'"
                    :title="v === null ? 'NULL' : String(v)"
                  >
                    {{ cell(v) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
        <div
          v-else
          class="flex flex-col gap-1.5 px-5 py-4"
          data-testid="sql-refused"
          :data-verdict="result.verdict"
        >
          <div class="flex items-center gap-2">
            <EuChip
              size="s"
              :variant="result.verdict === 'error' ? 'reserve' : 'danger'"
            >
              {{ VERDICT[result.verdict] }}
            </EuChip>
            <span
              v-if="result.logId"
              class="text-[12px] text-ink-dim"
            >Protokoll #{{ result.logId }}</span>
          </div>
          <p
            class="m-0 text-[14px] text-ink"
            data-testid="sql-reason"
          >
            {{ result.reason }}
          </p>
        </div>
      </EuCard>
      <EuCard
        v-else
        class="px-5 py-4 text-[13px] text-ink-muted"
      >
        Noch nichts ausgeführt. Rechts eine gespeicherte Abfrage wählen oder selbst schreiben, dann <b class="text-ink">Ausführen</b>.
      </EuCard>
    </div>

    <div class="flex flex-col gap-5">
      <EuCard>
        <EuCardHead>
          <EuLabel>GESPEICHERTE ABFRAGEN</EuLabel>
        </EuCardHead>
        <ul class="m-0 list-none p-0">
          <li
            v-for="s in saved"
            :key="s.id"
            class="group flex items-start gap-2 border-b border-line px-4 py-2.5 last:border-b-0"
            data-testid="sql-saved"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 cursor-pointer flex-col border-0 bg-transparent p-0 text-left"
              data-testid="sql-saved-load"
              @click="sqlText = s.statement"
            >
              <span class="text-[13.5px] font-semibold text-ink">{{ s.name }}</span>
              <span class="text-[11.5px] text-ink-dim">{{ s.mine ? 'du' : s.callsign ?? 'unbekannt' }}{{ s.shared ? ' · geteilt' : '' }}</span>
            </button>
            <template v-if="s.mine">
              <EuButton
                size="s"
                variant="ghost"
                :aria-label="`${s.name} mit aktueller Abfrage überschreiben`"
                title="Mit der aktuellen Abfrage überschreiben"
                @click="openSave(s)"
              >
                <EuGlyph name="pencil" />
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                :aria-label="`${s.name} löschen`"
                data-testid="sql-saved-delete"
                @click="remove(s)"
              >
                <EuGlyph name="x" />
              </EuButton>
            </template>
          </li>
          <li
            v-if="!saved?.length"
            class="px-4 py-3 text-[13px] text-ink-muted"
          >
            Noch keine. „Speichern …“ legt die aktuelle Abfrage ab.
          </li>
        </ul>
      </EuCard>
      <EuCard>
        <EuCardHead>
          <EuLabel>MEIN VERLAUF</EuLabel>
          <span class="text-[12px] text-ink-dim">{{ history.length }}</span>
        </EuCardHead>
        <ul class="m-0 list-none p-0">
          <li
            v-for="h in history"
            :key="h.at"
            class="border-b border-line last:border-b-0"
          >
            <button
              type="button"
              class="w-full cursor-pointer truncate border-0 bg-transparent px-4 py-2 text-left font-mono text-[12px]"
              :class="h.ok ? 'text-ink-soft' : 'text-danger-text'"
              :title="h.sql"
              @click="sqlText = h.sql"
            >
              {{ h.sql.replace(/\s+/g, ' ') }}
            </button>
          </li>
          <li
            v-if="!history.length"
            class="px-4 py-3 text-[13px] text-ink-muted"
          >
            Noch nichts ausgeführt.
          </li>
        </ul>
      </EuCard>
      <EuCard class="flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft">
        <EuLabel>REGELN</EuLabel>
        <p class="m-0">
          Lesen läuft über {{ mode === 'ro-user' ? 'einen eigenen DB-Benutzer, der nur lesen darf' : isPortal ? 'den Portal-Benutzer in einer Transaktion READ ONLY' : 'den Benutzer dieser Verbindung in einer Transaktion READ ONLY' }}. Das ist die harte Grenze, nicht die Textprüfung.
        </p>
        <p class="m-0">
          <b class="text-ink">Ändern</b> nur im Schreibmodus (freigegebene Personen), erst Probelauf, dann „Jetzt ändern“. Einfache UPDATE, DELETE, INSERT auf eine Tabelle lassen sich danach zurücknehmen; alles andere (Joins, INSERT … SELECT, REPLACE …) ist eine freie Anweisung ohne Rückgängig.
        </p>
        <p
          v-if="isPortal"
          class="m-0"
        >
          <b class="text-ink">CREATE, ALTER, DROP, TRUNCATE</b> bleiben in der Portal-Datenbank gesperrt: Ihre Struktur ändert nur eine Migration.
        </p>
        <p
          v-else
          class="m-0"
        >
          <b class="text-ink">CREATE, ALTER, DROP, TRUNCATE</b>, Prozeduren und Wartung gehen hier im Schreibmodus: ohne Probelauf, mit eingetipptem Datenbanknamen, nicht rückgängig zu machen. Vorher sichern, wenn Daten dranhängen.
        </p>
        <p class="m-0">
          Immer gesperrt: Benutzer und Rechte, ganze Datenbanken anlegen oder löschen, Dateien auf dem Server, SET, USE und Transaktionsbefehle. Eine Anweisung je Lauf.
        </p>
        <p class="m-0">
          Spalten mit Geheimnissen (Tokens, Sitzungs-IDs, IPs, Push-Schlüssel) lassen sich nicht abfragen. Auf Tabellen mit solchen Spalten bitte Spalten einzeln nennen statt <code>*</code>.
        </p>
        <p class="m-0">
          Alles landet im <b class="text-ink">Protokoll</b> (Abgelehntes und Gesperrtes auch).
        </p>
      </EuCard>
    </div>
  </div>
</template>

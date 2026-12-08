<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › Schema (nur lesen): „Struktur“ zeigt je Tabelle Spalten, Beziehungen (wer zeigt
 * hierher, worauf zeigt sie), Indizes und CREATE TABLE; „Größen“ und „Migrationen“ sind die bisherigen Ansichten aus
 * 06 Datenbank (Belegung je Tabelle mit Wachstum, Journal gegen __drizzle_migrations).
 */
import type { DbTableDetail, DbTableInfo } from '../../../server/lib/db-console'
import type { DbUsage } from '../../../server/lib/db-usage'
import { apiError } from '~/utils/format'

const props = defineProps<{ tables: readonly DbTableInfo[], usage: DbUsage | null }>()
const emit = defineEmits<{ browse: [table: string] }>()

const route = useRoute()
const { withConn } = useDbConnection()
const router = useRouter()
type Seg = 'struktur' | 'groessen' | 'migrationen'
const SEGS: { key: Seg, label: string }[] = [
  { key: 'struktur', label: 'Struktur' },
  { key: 'groessen', label: 'Größen' },
  { key: 'migrationen', label: 'Migrationen' },
]
// Größen und Migrationen gibt es nur für die Portal-Datenbank (usage = null bei weiteren Verbindungen)
const seg = computed<Seg>(() => (props.usage && SEGS.some(s => s.key === route.query.seg) ? route.query.seg as Seg : 'struktur'))
const table = computed(() => (typeof route.query.t === 'string' && props.tables.some(t => t.name === route.query.t) ? route.query.t : props.tables.find(t => t.name === 'member')?.name ?? props.tables[0]?.name ?? null))
function go(q: { seg?: Seg, t?: string }) {
  const next: Record<string, string> = { tab: 'schema' }
  const s = q.seg ?? seg.value
  if (s !== 'struktur') next.seg = s
  const t = q.t ?? table.value
  if (t) next.t = t
  void router.replace({ query: withConn(next) })
}

const detail = ref<DbTableDetail | null>(null)
const error = ref('')
const showCreate = ref(false)
watch(table, async (t) => {
  showCreate.value = false
  if (!t) return
  error.value = ''
  try {
    detail.value = await $fetch<DbTableDetail>(`/api/dev/db/tables/${encodeURIComponent(t)}`, { query: withConn({}) })
  }
  catch (e) {
    detail.value = null
    error.value = apiError(e).message
  }
}, { immediate: true })

const fmtSize = (b: number) => (b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(2).replace('.', ',')} MB`)
</script>

<template>
  <div class="flex flex-col gap-5">
    <div
      v-if="usage"
      class="flex w-fit overflow-hidden rounded-md border border-line-control"
      role="tablist"
      aria-label="Schema"
    >
      <button
        v-for="s in SEGS"
        :key="s.key"
        type="button"
        role="tab"
        :aria-selected="seg === s.key"
        class="cursor-pointer border-0 px-3.5 py-1.5 text-[13px]"
        :class="seg === s.key ? 'bg-accent text-on-accent' : 'bg-bg text-ink-soft'"
        :data-testid="`db-seg-${s.key}`"
        @click="go({ seg: s.key })"
      >
        {{ s.label }}
      </button>
    </div>

    <template v-if="seg === 'struktur'">
      <div class="grid grid-cols-[minmax(0,1fr)] gap-5 min-[1100px]:grid-cols-[260px_minmax(0,1fr)]">
        <DevDbTableList
          :tables="tables"
          :selected="table"
          @select="t => go({ t })"
        />
        <div class="flex min-w-0 flex-col gap-5">
          <p
            v-if="error"
            class="m-0 text-[13px] text-danger-text"
          >
            {{ error }}
          </p>
          <template v-if="detail">
            <EuCard
              class="flex flex-wrap items-center gap-3 px-5 py-4"
              data-testid="db-schema-head"
            >
              <b class="font-mono text-[16px] text-ink">{{ detail.table.name }}</b>
              <EuChip size="s">
                {{ detail.table.area }}
              </EuChip>
              <span class="text-[12px] text-ink-muted">{{ detail.table.engine }} · {{ detail.table.collation }} · ≈ {{ detail.table.rows.toLocaleString('de-DE') }} Zeilen · {{ fmtSize(detail.table.bytes) }}</span>
              <span class="flex-1" />
              <EuButton
                size="s"
                data-testid="db-schema-browse"
                @click="emit('browse', detail.table.name)"
              >
                Daten ansehen
              </EuButton>
              <EuButton
                size="s"
                :aria-pressed="showCreate"
                data-testid="db-schema-create"
                @click="showCreate = !showCreate"
              >
                CREATE TABLE {{ showCreate ? 'ausblenden' : 'anzeigen' }}
              </EuButton>
            </EuCard>
            <EuCard v-if="showCreate">
              <pre
                class="m-0 overflow-x-auto p-4 font-mono text-[12px] text-ink-soft"
                data-testid="db-schema-create-sql"
              >{{ detail.createSql }}</pre>
            </EuCard>
            <EuCard>
              <EuCardHead>
                <EuLabel>SPALTEN ({{ detail.columns.length }})</EuLabel>
              </EuCardHead>
              <div class="overflow-x-auto">
                <table class="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr class="font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase">
                      <th class="px-5 py-2 font-normal">
                        Name
                      </th>
                      <th class="px-3 py-2 font-normal">
                        Typ
                      </th>
                      <th class="px-3 py-2 font-normal">
                        Null
                      </th>
                      <th class="px-3 py-2 font-normal">
                        Standard
                      </th>
                      <th class="px-3 py-2 font-normal">
                        Schlüssel
                      </th>
                      <th class="px-5 py-2 font-normal">
                        Extra
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="c in detail.columns"
                      :key="c.name"
                      class="border-t border-line"
                      data-testid="db-schema-col"
                    >
                      <td class="px-5 py-2 font-mono font-medium text-ink">
                        {{ c.name }}<small
                          v-if="c.protected"
                          class="ml-1.5 font-normal text-ink-dim"
                        ><EuGlyph name="lock" /> geschützt</small>
                      </td>
                      <td class="px-3 py-2 font-mono text-[12px] text-ink-soft">
                        {{ c.type }}
                      </td>
                      <td class="px-3 py-2 text-ink-muted">
                        {{ c.nullable ? 'ja' : '–' }}
                      </td>
                      <td class="px-3 py-2 font-mono text-[12px] text-ink-muted">
                        {{ c.default ?? (c.nullable ? 'NULL' : '') }}
                      </td>
                      <td class="px-3 py-2">
                        <EuChip
                          v-if="c.key"
                          size="s"
                          :variant="c.key === 'PRI' ? 'ok' : 'muted'"
                        >
                          {{ c.key === 'PRI' ? 'Primär' : c.key === 'UNI' ? 'Eindeutig' : 'Index' }}
                        </EuChip>
                      </td>
                      <td class="px-5 py-2 font-mono text-[12px] text-ink-muted">
                        {{ c.extra }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </EuCard>
            <EuCard>
              <EuCardHead>
                <EuLabel>BEZIEHUNGEN</EuLabel>
                <span class="text-[12px] text-ink-muted">{{ detail.outgoing.length }} ausgehend · {{ detail.incoming.length }} eingehend</span>
              </EuCardHead>
              <div class="grid gap-5 p-5 min-[900px]:grid-cols-2">
                <div class="flex flex-col gap-1.5">
                  <span class="text-[12px] text-ink-muted"><b class="font-mono text-ink">{{ detail.table.name }}</b> zeigt auf</span>
                  <button
                    v-for="f in detail.outgoing"
                    :key="f.name"
                    type="button"
                    class="flex cursor-pointer items-center justify-between gap-3 rounded-xs border border-line bg-bg px-3 py-1.5 text-left font-mono text-[12px] text-ink-soft hover:border-accent"
                    data-testid="db-rel-out"
                    @click="go({ t: f.refTable })"
                  >
                    <span>{{ f.column }}</span><span class="text-ink">→ {{ f.refTable }}.{{ f.refColumn }}</span>
                  </button>
                  <span
                    v-if="!detail.outgoing.length"
                    class="text-[12px] text-ink-dim"
                  >nichts</span>
                </div>
                <div class="flex flex-col gap-1.5">
                  <span class="text-[12px] text-ink-muted">auf <b class="font-mono text-ink">{{ detail.table.name }}</b> zeigen</span>
                  <div class="flex max-h-80 flex-col gap-1.5 overflow-y-auto">
                    <button
                      v-for="f in detail.incoming"
                      :key="f.name"
                      type="button"
                      class="flex cursor-pointer items-center justify-between gap-3 rounded-xs border border-line bg-bg px-3 py-1.5 text-left font-mono text-[12px] text-ink-soft hover:border-accent"
                      data-testid="db-rel-in"
                      @click="go({ t: f.table })"
                    >
                      <span class="text-ink">{{ f.table }}</span><span>{{ f.column }} → {{ f.refColumn }}</span>
                    </button>
                  </div>
                  <span
                    v-if="!detail.incoming.length"
                    class="text-[12px] text-ink-dim"
                  >niemand</span>
                </div>
              </div>
            </EuCard>
            <EuCard>
              <EuCardHead>
                <EuLabel>INDIZES ({{ detail.indexes.length }})</EuLabel>
              </EuCardHead>
              <table class="w-full border-collapse text-left text-[13px]">
                <tbody>
                  <tr
                    v-for="i in detail.indexes"
                    :key="i.name"
                    class="border-t border-line first:border-t-0"
                  >
                    <td class="px-5 py-2 font-mono text-ink">
                      {{ i.name }}
                    </td>
                    <td class="px-3 py-2 text-ink-muted">
                      {{ i.unique ? 'eindeutig' : '–' }}
                    </td>
                    <td class="px-5 py-2 font-mono text-[12px] text-ink-soft">
                      {{ i.columns.join(', ') }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </EuCard>
          </template>
        </div>
      </div>
    </template>
    <template v-else-if="usage">
      <DevDbTables
        v-if="seg === 'groessen'"
        :data="usage"
      />
      <DevDbMigrations
        v-else
        :data="usage"
      />
    </template>
  </div>
</template>

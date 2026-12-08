<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank (nur Superuser). Datenbank-Werkzeug Stufe 1: nur lesen bis auf die Kontingente.
 * Reiter: Übersicht (Speicher gegen Kontingent + zuletzt gelaufene Abfragen), Daten (Datagrid je Tabelle mit Filtern,
 * Sortierung, Bezügen), Datensatz (alles zu einem Mitglied, einer Mission oder einer anderen Zeile), SQL-Konsole (nur lesende Anweisungen über den Lese-Benutzer), Schema (Struktur, Größen,
 * Migrationen), Protokoll (jede Abfrage, 180 Tage), Änderungen (Schreibmodus für freigegebene Personen: Probelauf,
 * Bestätigung, Rückgängig), Verbindungen (Stufe 3: weitere MySQL-Datenbanken wie Arma 3 und den Lese-Benutzer im
 * Portal hinterlegen). Oben die Wahl der Verbindung (Portal oder eine weitere, ?c=<schlüssel>); Protokoll, Änderungen
 * und Verbindungen gelten für alle.
 * Alte Links ?tab=speicher|tabellen|migrationen landen weiter richtig.
 */
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Datenbank · Entwicklerportal · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
type Tab = 'uebersicht' | 'daten' | 'datensatz' | 'sql' | 'schema' | 'protokoll' | 'aenderungen' | 'verbindungen'
const TABS = [
  { key: 'uebersicht' as const, label: 'Übersicht' },
  { key: 'daten' as const, label: 'Daten' },
  { key: 'datensatz' as const, label: 'Datensatz' },
  { key: 'sql' as const, label: 'SQL-Konsole' },
  { key: 'schema' as const, label: 'Schema' },
  { key: 'protokoll' as const, label: 'Protokoll' },
  { key: 'aenderungen' as const, label: 'Änderungen' },
  { key: 'verbindungen' as const, label: 'Verbindungen' },
]
const { conn, withConn } = useDbConnection()
/** Frühere Reiter von 06 Datenbank → neuer Ort */
const OLD_TABS: Record<string, Record<string, string>> = {
  speicher: {},
  tabellen: { tab: 'schema', seg: 'groessen' },
  migrationen: { tab: 'schema', seg: 'migrationen' },
}
const oldTab = typeof route.query.tab === 'string' ? OLD_TABS[route.query.tab] : undefined
if (oldTab) await router.replace({ query: oldTab })

const tab = computed<Tab>({
  get: () => (TABS.some(t => t.key === route.query.tab) ? route.query.tab as Tab : 'uebersicht'),
  set: t => void router.replace({ query: withConn(t === 'uebersicht' ? {} : { tab: t }) }),
})
const openTable = (t: 'daten' | 'schema', table: string, f?: string) => router.replace({ query: withConn(f ? { tab: t, t: table, f } : { tab: t, t: table }) })
const openBundle = (table: string, id: string) => router.replace({ query: withConn({ tab: 'datensatz', root: table, id }) })
/** Verbindung wechseln: Reiter bleibt, tabellenbezogene Angaben fallen weg */
function pickConn(c: string) {
  const q: Record<string, string> = tab.value === 'uebersicht' ? {} : { tab: tab.value }
  void router.replace({ query: c === 'portal' ? q : { ...q, c } })
}

const infoQuery = computed(() => withConn({}))
const [{ data: info, error: infoError, refresh: refreshInfo }, { data, error, refresh }] = await Promise.all([
  useFetch('/api/dev/db/info', { query: infoQuery }),
  useFetch('/api/dev/database'),
  useFetch<DbConnectionsView>('/api/dev/db/connections', { key: DB_CONNECTIONS_KEY }),
])
const { list: conns, refresh: refreshConns } = useDbConnectionList()
async function onConnectionsChanged() {
  await Promise.all([refreshConns(), refreshInfo()])
}
const { refresh: refreshStatus } = useDevStatus()
// Schreiben (Stufe 2): Freigabeliste und eigener Schreibmodus
const { data: access, refresh: refreshAccess } = await useFetch('/api/dev/db/write')
const writeActive = computed(() => !!access.value?.mode)
async function onQuotaSaved() {
  await refresh()
  void refreshStatus()
}
const fault = computed(() => infoError.value ?? (conn.value === 'portal' && error.value && !data.value ? error.value : null))
const usage = computed(() => (conn.value === 'portal' ? data.value ?? null : null))
</script>

<template>
  <PortalPage title="Datenbank">
    <div class="flex flex-col gap-5">
      <div
        class="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-ink-muted"
        data-testid="db-connection"
      >
        <div
          class="flex w-fit max-w-full flex-wrap overflow-hidden rounded-md border border-line-control"
          role="tablist"
          aria-label="Verbindung"
        >
          <button
            v-for="c in conns"
            :key="c.key"
            type="button"
            role="tab"
            :aria-selected="conn === c.key"
            class="cursor-pointer border-0 px-3.5 py-1.5 text-[13px]"
            :class="conn === c.key ? 'bg-accent text-on-accent' : 'bg-bg text-ink-soft'"
            :data-testid="`db-pick-${c.key}`"
            @click="pickConn(c.key)"
          >
            {{ c.label }}
          </button>
        </div>
        <template v-if="info">
          <span class="font-mono text-[12px]">{{ info.flavor === 'mariadb' ? 'MariaDB' : 'MySQL' }} {{ info.version }} · {{ info.database }}</span>
          <span>Nur lesen als <b
            class="font-mono text-ink"
            data-testid="db-connection-user"
          >{{ info.user }}</b>{{ writeActive ? ` · Schreiben als ${conn === 'portal' ? 'Portal-Benutzer' : 'derselbe Benutzer'}` : '' }}</span>
        </template>
      </div>
      <DevDbWriteBar
        v-if="access"
        :writer="access.writer"
        :mode="access.mode"
        @changed="refreshAccess"
      />
      <EuNotice
        v-if="conn === 'portal' && info?.mode === 'read-only-tx' && tab !== 'verbindungen'"
        variant="warn"
        title="Kein eigener Lese-Benutzer"
        data-testid="db-ro-warning"
      >
        Abfragen laufen über den Portal-Benutzer in einer READ-ONLY-Transaktion; das sperrt Schreiben, aber ein Benutzer
        nur mit SELECT-Recht ist sicherer. Hinterlegen lässt er sich im Reiter <a
          href="?tab=verbindungen"
          class="text-accent-text"
          @click.prevent="tab = 'verbindungen'"
        >Verbindungen</a>.
      </EuNotice>
      <EuTabs
        v-model="tab"
        :items="TABS"
        label="Datenbank"
        testid-prefix="db-tab-"
      />
      <DevDbWrites
        v-if="tab === 'aenderungen' && access"
        :access="access"
        @changed="refreshAccess"
      />
      <DevDbConnections
        v-else-if="tab === 'verbindungen'"
        @changed="onConnectionsChanged"
      />
      <DevDbLog v-else-if="tab === 'protokoll'" />
      <p
        v-else-if="fault"
        class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
        data-testid="db-error"
      >
        {{ apiError(fault).message }}
        <EuButton
          v-if="conn !== 'portal'"
          size="s"
          class="ml-2"
          data-testid="db-conn-setup"
          @click="tab = 'verbindungen'"
        >
          Verbindung einrichten
        </EuButton>
      </p>
      <div
        v-else-if="info"
        :key="conn"
        class="contents"
      >
        <div
          v-if="tab === 'uebersicht'"
          class="flex flex-col gap-5"
        >
          <EuCard
            v-if="conn === 'portal'"
            class="px-5 py-4"
          >
            <h2 class="m-0 mb-2.5 font-mono text-[12px] font-normal tracking-[0.06em] text-accent-text uppercase">
              Sicherung
            </h2>
            <DevBackupButton />
          </EuCard>
          <DevDbStorage
            v-if="usage"
            :data="usage"
            @saved="onQuotaSaved"
          />
          <DevDbLog
            compact
            @all="tab = 'protokoll'"
          />
        </div>
        <DevDbBrowse
          v-else-if="tab === 'daten'"
          :tables="info.tables"
          :ops="info.filterOps"
          :write-active="writeActive"
          @schema="t => openTable('schema', t)"
          @bundle="openBundle"
        />
        <DevDbBundle
          v-else-if="tab === 'datensatz'"
          :tables="info.tables"
          @browse="(t, f) => openTable('daten', t, f)"
        />
        <DevDbConsole
          v-else-if="tab === 'sql'"
          :user="info.user"
          :mode="info.mode"
          :label="info.label"
          :completion="info.completion"
          :limits="info.limits"
          :write-active="writeActive"
          :writer="!!access?.writer"
          @schema-changed="refreshInfo()"
        />
        <DevDbSchema
          v-else-if="tab === 'schema'"
          :tables="info.tables"
          :usage="usage"
          @browse="t => openTable('daten', t)"
        />
      </div>
    </div>
  </PortalPage>
</template>

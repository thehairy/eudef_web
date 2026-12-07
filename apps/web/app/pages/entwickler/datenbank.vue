<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank (nur Superuser). Datenbank-Werkzeug Stufe 1: nur lesen bis auf die Kontingente.
 * Reiter: Übersicht (Speicher gegen Kontingent + zuletzt gelaufene Abfragen), Daten (Datagrid je Tabelle mit Filtern,
 * Sortierung, Bezügen), Datensatz (alles zu einem Mitglied, einer Mission oder einer anderen Zeile), SQL-Konsole (nur lesende Anweisungen über den Lese-Benutzer), Schema (Struktur, Größen,
 * Migrationen), Protokoll (jede Abfrage, 180 Tage), Änderungen (Schreibmodus für freigegebene Personen: Probelauf,
 * Bestätigung, Rückgängig). Alte Links ?tab=speicher|tabellen|migrationen landen weiter richtig.
 */
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Datenbank · Entwicklerportal · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
type Tab = 'uebersicht' | 'daten' | 'datensatz' | 'sql' | 'schema' | 'protokoll' | 'aenderungen'
const TABS = [
  { key: 'uebersicht' as const, label: 'Übersicht' },
  { key: 'daten' as const, label: 'Daten' },
  { key: 'datensatz' as const, label: 'Datensatz' },
  { key: 'sql' as const, label: 'SQL-Konsole' },
  { key: 'schema' as const, label: 'Schema' },
  { key: 'protokoll' as const, label: 'Protokoll' },
  { key: 'aenderungen' as const, label: 'Änderungen' },
]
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
  set: t => void router.replace({ query: t === 'uebersicht' ? {} : { tab: t } }),
})
const openTable = (t: 'daten' | 'schema', table: string, f?: string) => router.replace({ query: f ? { tab: t, t: table, f } : { tab: t, t: table } })
const openBundle = (table: string, id: string) => router.replace({ query: { tab: 'datensatz', root: table, id } })

const [{ data: info, error: infoError }, { data, error, refresh }] = await Promise.all([
  useFetch('/api/dev/db/info'),
  useFetch('/api/dev/database'),
])
const { refresh: refreshStatus } = useDevStatus()
// Schreiben (Stufe 2): Freigabeliste und eigener Schreibmodus
const { data: access, refresh: refreshAccess } = await useFetch('/api/dev/db/write')
const writeActive = computed(() => !!access.value?.mode)
async function onQuotaSaved() {
  await refresh()
  void refreshStatus()
}
const fault = computed(() => infoError.value ?? (error.value && !data.value ? error.value : null))
</script>

<template>
  <PortalPage title="Datenbank">
    <div class="flex flex-col gap-5">
      <div
        v-if="info"
        class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-muted"
        data-testid="db-connection"
      >
        <EuChip
          size="s"
          variant="ok"
        >
          Portal
        </EuChip>
        <span class="font-mono text-[12px]">{{ info.flavor === 'mariadb' ? 'MariaDB' : 'MySQL' }} {{ info.version }} · {{ info.database }}</span>
        <span>Nur lesen als <b
          class="font-mono text-ink"
          data-testid="db-connection-user"
        >{{ info.user }}</b>{{ writeActive ? ' · Schreiben als Portal-Benutzer' : '' }}</span>
      </div>
      <DevDbWriteBar
        v-if="access"
        :writer="access.writer"
        :mode="access.mode"
        @changed="refreshAccess"
      />
      <EuNotice
        v-if="info?.mode === 'read-only-tx'"
        variant="warn"
        title="Kein eigener Lese-Benutzer"
        data-testid="db-ro-warning"
      >
        NUXT_DATABASE_RO_URL ist nicht gesetzt. Abfragen laufen über den Portal-Benutzer in einer READ-ONLY-Transaktion;
        das sperrt Schreiben, aber ein Benutzer nur mit SELECT-Recht ist sicherer (siehe docs/betrieb-netcup.md).
      </EuNotice>
      <EuTabs
        v-model="tab"
        :items="TABS"
        label="Datenbank"
        testid-prefix="db-tab-"
      />
      <p
        v-if="fault"
        class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
        data-testid="db-error"
      >
        {{ apiError(fault).message }}
      </p>
      <template v-else-if="info">
        <div
          v-if="tab === 'uebersicht'"
          class="flex flex-col gap-5"
        >
          <DevDbStorage
            v-if="data"
            :data="data"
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
          :completion="info.completion"
          :limits="info.limits"
          :write-active="writeActive"
        />
        <DevDbSchema
          v-else-if="tab === 'schema'"
          :tables="info.tables"
          :usage="data ?? null"
          @browse="t => openTable('daten', t)"
        />
        <DevDbWrites
          v-else-if="tab === 'aenderungen' && access"
          :access="access"
          @changed="refreshAccess"
        />
        <DevDbLog v-else />
      </template>
    </div>
  </PortalPage>
</template>

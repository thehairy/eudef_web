<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank (nur Superuser), nur lesen bis auf die Kontingente.
 * Reiter „Speicher“: Belegung je Bereich gegen das von Hand eingetragene Kontingent, Wachstum aus den Tagesmessungen
 * mit Prognose, Server. Reiter „Migrationen“: Journal im Code gegen __drizzle_migrations. Reiter „Tabellen“: alle
 * Tabellen mit Zeilen (geschätzt), Daten, Index, Wachstum; sortier- und durchsuchbar.
 */
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Datenbank · Entwicklerportal · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
type Tab = 'speicher' | 'migrationen' | 'tabellen'
const TABS = [
  { key: 'speicher' as const, label: 'Speicher' },
  { key: 'migrationen' as const, label: 'Migrationen' },
  { key: 'tabellen' as const, label: 'Tabellen' },
]
const tab = ref<Tab>(TABS.some(t => t.key === route.query.tab) ? route.query.tab as Tab : 'speicher')
watch(tab, t => router.replace({ query: t === 'speicher' ? {} : { tab: t } }))

const { data, error, refresh } = await useFetch('/api/dev/database')
const { refresh: refreshStatus } = useDevStatus()
async function onQuotaSaved() {
  await refresh()
  void refreshStatus()
}
</script>

<template>
  <PortalPage title="Datenbank">
    <div class="flex flex-col gap-5">
      <EuTabs
        v-model="tab"
        :items="TABS"
        label="Datenbank"
        testid-prefix="db-tab-"
      />
      <p
        v-if="error && !data"
        class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
        data-testid="db-error"
      >
        {{ apiError(error).message }}
      </p>
      <template v-else-if="data">
        <DevDbStorage
          v-if="tab === 'speicher'"
          :data="data"
          @saved="onQuotaSaved"
        />
        <DevDbMigrations
          v-else-if="tab === 'migrationen'"
          :data="data"
        />
        <DevDbTables
          v-else
          :data="data"
        />
      </template>
    </div>
  </PortalPage>
</template>

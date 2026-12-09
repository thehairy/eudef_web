<script setup lang="ts">
/*
 * Adminpanel › Shop › Credits (Punkteshop Paket 2, nur Superuser): Reiter Regeln (Hauptschalter, Quellen, Sätze,
 * Zusätze, Serien, Beträge, globale Events, Slot-Gebühr) und Konten (Stände, Kontoauszug, manuelle Buchung).
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Credits · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const { data, refresh, error } = await useFetch('/api/admin/credits')
type Tab = 'regeln' | 'konten'
const tabs: { key: Tab, label: string }[] = [{ key: 'regeln', label: 'Regeln' }, { key: 'konten', label: 'Konten' }]
const tab = ref<Tab>(tabs.some(t => t.key === route.query.reiter) ? route.query.reiter as Tab : 'regeln')
watch(tab, t => void router.replace({ query: { ...route.query, reiter: t } }))
</script>

<template>
  <PortalPage title="Credits">
    <div class="flex flex-col gap-5">
      <EuNotice
        v-if="error"
        variant="danger"
        title="Nicht geladen"
      >
        {{ error.statusCode === 403 ? 'Nur Superuser.' : error.message }}
      </EuNotice>
      <template v-else-if="data">
        <EuTabs
          v-model="tab"
          :items="tabs"
          label="Credits"
          testid-prefix="credits-tab-"
        />
        <CreditsSettings
          v-if="tab === 'regeln'"
          :settings="data.settings"
          :min-rank="data.minRank"
          :ranks="data.ranks"
          :roles="data.roles"
          @saved="refresh()"
        />
        <CreditsAccounts
          v-else
          :currency="data.settings.currency"
          :accounts="data.accounts"
          @booked="refresh()"
        />
      </template>
    </div>
  </PortalPage>
</template>

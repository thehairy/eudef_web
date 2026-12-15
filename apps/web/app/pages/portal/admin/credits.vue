<script setup lang="ts">
/*
 * Adminpanel › Shop › Credits (Punkteshop Paket 2, nur Superuser): Reiter Regeln (Hauptschalter, Quellen, Sätze,
 * Zusätze, Serien, Beträge, globale Events, Slot-Pfand), Meilensteine (Regeln), Konten (Stände, Kontoauszug, manuelle
 * Buchung), Regler (Paket 6: Gebühren, Verfall, Zinsen, Inflationsindex, Preisautomatik, Vorschläge), Festgeld (FED-13: Laufzeiten, Grundzins, Inflationskopplung, Übersicht) und Statistik
 * (Umlauf, Mittelwert/Median, Zu- und Abfluss je Quelle und Monat; seit Paket 6 erweitert).
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Credits · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const { data, refresh, error } = await useFetch('/api/admin/credits')
type Tab = 'regeln' | 'meilensteine' | 'konten' | 'regler' | 'festgeld' | 'statistik'
const tabs: { key: Tab, label: string }[] = [
  { key: 'regeln', label: 'Regeln' },
  { key: 'meilensteine', label: 'Meilensteine' },
  { key: 'konten', label: 'Konten' },
  { key: 'regler', label: 'Regler' },
  { key: 'festgeld', label: 'Festgeld' },
  { key: 'statistik', label: 'Statistik' },
]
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
        <CreditsMilestones v-else-if="tab === 'meilensteine'" />
        <CreditsRegulators v-else-if="tab === 'regler'" />
        <CreditsDepositSettings v-else-if="tab === 'festgeld'" />
        <CreditsStats v-else-if="tab === 'statistik'" />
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

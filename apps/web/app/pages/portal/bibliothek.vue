<script setup lang="ts">
/*
 * 08.1 Meine Bibliothek (Punkteshop). Paket 2: Reiter Kontoauszug mit Buchungen und Vormerkungen und Meilensteine mit eigenem Fortschritt; die Bibliothek der
 * gekauften Items folgt mit dem Katalog (Paket 3). Sichtbar mit dem Feature-Schalter shop.credits.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Meine Bibliothek · EUDEF', robots: 'noindex' })

const on = useFeature('shop.credits')
const route = useRoute()
const router = useRouter()
type Tab = 'konto' | 'meilensteine'
const tabs: { key: Tab, label: string }[] = [{ key: 'konto', label: 'Kontoauszug' }, { key: 'meilensteine', label: 'Meilensteine' }]
const tab = ref<Tab>(tabs.some(t => t.key === route.query.reiter) ? route.query.reiter as Tab : 'konto')
watch(tab, t => void router.replace({ query: { ...route.query, reiter: t } }))
</script>

<template>
  <PortalPage
    title="Meine Bibliothek"
    crumb="Shop / Meine Bibliothek"
  >
    <div class="flex max-w-[1100px] flex-col gap-5">
      <EuNotice
        v-if="!on"
        variant="info"
        title="Noch nicht freigeschaltet"
        data-testid="library-off"
      >
        Der Punkteshop ist noch nicht für dich freigeschaltet.
      </EuNotice>
      <template v-else>
        <EuTabs
          v-model="tab"
          :items="tabs"
          label="Meine Bibliothek"
          testid-prefix="library-tab-"
        />
        <CreditsStatement
          v-if="tab === 'konto'"
          url="/api/credits/statement"
        />
        <CreditsMyMilestones v-else />
      </template>
    </div>
  </PortalPage>
</template>

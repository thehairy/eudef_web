<script setup lang="ts">
/*
 * 08.1 Meine Bibliothek (Punkteshop): Reiter Items (gekaufte Items mit Stand, Abos, Rückgabe; Schalter shop.catalog),
 * Anfragen (individuelle Items und Dienstleistungen verhandeln und verfolgen; Schalter shop.requests),
 * Geschenke (annehmen, ablehnen, Credits verschenken; Schalter shop.gifts), Kontoauszug (Buchungen und Vormerkungen)
 * Festgeld (Credits für eine Laufzeit anlegen, sobald im Adminpanel an) und Meilensteine mit eigenem Fortschritt (Schalter shop.credits), Spenden (Schalter shop.donations) und Marktplatz
 * (eigene Angebote und Aufträge an mich; Schalter shop.market).
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Meine Bibliothek · EUDEF', robots: 'noindex' })

const credits = useFeature('shop.credits')
const donations = useFeature('shop.donations')
const on = computed(() => credits.value || donations.value)
const shop = useFeature('shop.catalog')
const requests = useFeature('shop.requests')
const gifts = useFeature('shop.gifts')
const market = useFeature('shop.market')
const { summary } = useCredits()
const route = useRoute()
const router = useRouter()
type Tab = 'items' | 'anfragen' | 'marktplatz' | 'geschenke' | 'konto' | 'festgeld' | 'meilensteine' | 'spenden'
const tabs = computed(() => [
  ...(shop.value ? [{ key: 'items' as const, label: 'Items' }] : []),
  ...(shop.value && requests.value ? [{ key: 'anfragen' as const, label: 'Anfragen' }] : []),
  ...(shop.value && requests.value && market.value ? [{ key: 'marktplatz' as const, label: 'Marktplatz' }] : []),
  ...(gifts.value ? [{ key: 'geschenke' as const, label: 'Geschenke' }] : []),
  ...(credits.value ? [{ key: 'konto' as const, label: 'Kontoauszug' }] : []),
  ...(credits.value && summary.value?.deposits ? [{ key: 'festgeld' as const, label: 'Festgeld' }] : []),
  ...(credits.value ? [{ key: 'meilensteine' as const, label: 'Meilensteine' }] : []),
  ...(donations.value ? [{ key: 'spenden' as const, label: 'Spenden' }] : []),
])
const tab = ref<Tab>(tabs.value.some(t => t.key === route.query.reiter) ? route.query.reiter as Tab : tabs.value[0]?.key ?? 'konto')
watch(tab, t => void router.replace({ query: { ...route.query, reiter: t } }))
// „Festgeld“ erscheint erst mit dem Kontostand (useCredits); ein Link dorthin soll trotzdem dort landen
const wanted = route.query.reiter
watch(tabs, (list) => {
  if (typeof wanted === 'string' && tab.value !== wanted && list.some(t => t.key === wanted)) tab.value = wanted as Tab
})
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
        <ShopLibrary
          v-if="tab === 'items'"
          url="/api/shop/library"
        />
        <ShopRequests
          v-else-if="tab === 'anfragen'"
          role="buyer"
        />
        <ShopMarket v-else-if="tab === 'marktplatz'" />
        <ShopGifts v-else-if="tab === 'geschenke'" />
        <CreditsStatement
          v-else-if="tab === 'konto'"
          url="/api/credits/statement"
        />
        <CreditsDeposits v-else-if="tab === 'festgeld'" />
        <ShopDonations
          v-else-if="tab === 'spenden'"
          place="library"
        />
        <CreditsMyMilestones v-else-if="tab === 'meilensteine'" />
      </template>
    </div>
  </PortalPage>
</template>

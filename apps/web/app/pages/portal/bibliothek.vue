<script setup lang="ts">
/*
 * 08.1 Meine Bibliothek (Punkteshop): Reiter Items (gekaufte Items mit Stand, Abos, Rückgabe; Schalter shop.catalog),
 * Anfragen (individuelle Items und Dienstleistungen verhandeln und verfolgen; Schalter shop.requests),
 * Geschenke (annehmen, ablehnen, Credits verschenken; Schalter shop.gifts), Kontoauszug (Buchungen und Vormerkungen)
 * und Meilensteine mit eigenem Fortschritt. Sichtbar mit dem Schalter shop.credits.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Meine Bibliothek · EUDEF', robots: 'noindex' })

const on = useFeature('shop.credits')
const shop = useFeature('shop.catalog')
const requests = useFeature('shop.requests')
const gifts = useFeature('shop.gifts')
const route = useRoute()
const router = useRouter()
type Tab = 'items' | 'anfragen' | 'geschenke' | 'konto' | 'meilensteine'
const tabs = computed(() => [
  ...(shop.value ? [{ key: 'items' as const, label: 'Items' }] : []),
  ...(shop.value && requests.value ? [{ key: 'anfragen' as const, label: 'Anfragen' }] : []),
  ...(gifts.value ? [{ key: 'geschenke' as const, label: 'Geschenke' }] : []),
  { key: 'konto' as const, label: 'Kontoauszug' },
  { key: 'meilensteine' as const, label: 'Meilensteine' },
])
const tab = ref<Tab>(tabs.value.some(t => t.key === route.query.reiter) ? route.query.reiter as Tab : tabs.value[0]!.key)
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
        <ShopLibrary
          v-if="tab === 'items'"
          url="/api/shop/library"
        />
        <ShopRequests
          v-else-if="tab === 'anfragen'"
          role="buyer"
        />
        <ShopGifts v-else-if="tab === 'geschenke'" />
        <CreditsStatement
          v-else-if="tab === 'konto'"
          url="/api/credits/statement"
        />
        <CreditsMyMilestones v-else />
      </template>
    </div>
  </PortalPage>
</template>

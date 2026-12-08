<script setup lang="ts">
/*
 * 05.2 Skilltree: das LMS (NUXT_PUBLIC_SKILLTREE_URL, Standard https://lms.eudef.eu) eingebettet, damit man im Portal
 * bleibt. Die Anmeldung läuft im LMS selbst. Falls der Browser das Einbetten oder dessen Login-Cookie blockiert,
 * öffnet der Knopf oben das LMS in einem neuen Tab.
 * Reiter „Lernansicht“: die offizielle Lernansicht des LMS für das eigene, verknüpfte Konto, ohne Anmeldung im LMS
 * (vorerst neben der Vollansicht, Entscheidung 07.12.2026).
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Skilltree · EUDEF', robots: 'noindex' })

const config = useRuntimeConfig()
const url = computed(() => String(config.public.skilltreeUrl || ''))

type Tab = 'lms' | 'lernen'
const route = useRoute()
const router = useRouter()
const TABS = [{ key: 'lms', label: 'Skilltree' }, { key: 'lernen', label: 'Lernansicht (neu)' }] as const
const tab = computed<Tab>({
  get: () => (route.query.tab === 'lernen' ? 'lernen' : 'lms'),
  set: v => void router.replace({ query: { ...route.query, tab: v === 'lms' ? undefined : v } }),
})
/* Beide Ansichten erst beim ersten Öffnen laden und danach stehen lassen: kein Neuaufbau beim Reiterwechsel */
const seen = ref(new Set<Tab>([tab.value]))
watch(tab, v => void (seen.value = new Set([...seen.value, v])))
</script>

<template>
  <PortalPage
    title="Skilltree"
    crumb="Lexikon / Skilltree"
  >
    <div class="flex flex-col gap-4">
      <EuTabs
        v-model="tab"
        :items="TABS"
        label="Skilltree-Ansicht"
        testid-prefix="skilltree-tab-"
      />
      <SkilltreeDisplay
        v-if="seen.has('lernen')"
        v-show="tab === 'lernen'"
      />
      <div
        v-if="tab === 'lms'"
        class="flex flex-wrap items-center justify-between gap-3"
      >
        <p class="m-0 text-[14px] text-ink-soft">
          Ausbildungsstand und Fortschritt im Skilltree. Die Anmeldung erfolgt im Skilltree selbst.
        </p>
        <EuButton
          v-if="url"
          :href="url"
          target="_blank"
          rel="noopener"
          size="s"
          data-testid="skilltree-open"
        >
          In neuem Tab öffnen <EuGlyph name="external" />
        </EuButton>
      </div>
      <iframe
        v-if="seen.has('lms') && url"
        v-show="tab === 'lms'"
        :src="url"
        title="Skilltree"
        class="block w-full h-[calc(100vh-220px)] min-h-[560px] rounded-md border border-line bg-surface-100"
        allow="fullscreen; clipboard-write"
        referrerpolicy="strict-origin-when-cross-origin"
        data-testid="skilltree-frame"
      />
      <p
        v-else-if="tab === 'lms'"
        class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
      >
        Für den Skilltree ist noch keine Adresse hinterlegt.
      </p>
    </div>
  </PortalPage>
</template>

<script setup lang="ts">
/*
 * 05.2 Skilltree: das LMS (NUXT_PUBLIC_SKILLTREE_URL, Standard https://lms.eudef.eu) eingebettet, damit man im Portal
 * bleibt. Die Anmeldung läuft im LMS selbst. Falls der Browser das Einbetten oder dessen Login-Cookie blockiert,
 * öffnet der Knopf oben das LMS in einem neuen Tab.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Skilltree · EUDEF', robots: 'noindex' })

const config = useRuntimeConfig()
const url = computed(() => String(config.public.skilltreeUrl || ''))
</script>

<template>
  <PortalPage
    title="Skilltree"
    crumb="Lexikon / Skilltree"
  >
    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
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
          In neuem Tab öffnen ↗
        </EuButton>
      </div>
      <iframe
        v-if="url"
        :src="url"
        title="Skilltree"
        class="block w-full h-[calc(100vh-220px)] min-h-[560px] rounded-md border border-line bg-surface-100"
        allow="fullscreen; clipboard-write"
        referrerpolicy="strict-origin-when-cross-origin"
        data-testid="skilltree-frame"
      />
      <p
        v-else
        class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
      >
        Für den Skilltree ist noch keine Adresse hinterlegt.
      </p>
    </div>
  </PortalPage>
</template>

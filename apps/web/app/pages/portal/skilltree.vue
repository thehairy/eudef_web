<script setup lang="ts">
/*
 * 05.2 Skilltree: die Lernansicht des LMS (SkilltreeDisplay) für das eigene, verknüpfte Konto, ohne Anmeldung im LMS.
 * Das frühere iFrame des ganzen LMS ist entfallen (Wunsch 08.12.2026); der Knopf oben öffnet das LMS in einem neuen
 * Tab. Adresse: die im Adminpanel hinterlegte, sonst NUXT_PUBLIC_SKILLTREE_URL. Alte Links mit ?tab=… landen hier.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Skilltree · EUDEF', robots: 'noindex' })

const config = useRuntimeConfig()
const url = ref(String(config.public.skilltreeUrl || ''))
const setUrl = (u: string) => void (u && (url.value = u))
</script>

<template>
  <PortalPage
    title="Skilltree"
    crumb="Lexikon / Skilltree"
  >
    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="m-0 text-[14px] text-ink-soft">
          Lernen, Quizze und Selbstmeldungen direkt im Portal. Alles Weitere, etwa Ranglisten, findest du im Skilltree selbst.
        </p>
        <EuButton
          v-if="url"
          :href="url"
          target="_blank"
          rel="noopener"
          size="s"
          data-testid="skilltree-open"
        >
          Skilltree öffnen <EuGlyph name="external" />
        </EuButton>
      </div>
      <SkilltreeDisplay @url="setUrl" />
    </div>
  </PortalPage>
</template>

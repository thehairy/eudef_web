<script setup lang="ts">
/*
 * 05.3 Serverstatus: Zustand von TeamSpeak, Gameserver, Skilltree und Portal, Verlauf 30 Tage, Meldungen.
 * Aktualisiert sich jede Minute von selbst (die Prüfung läuft im Minutentakt auf dem Server).
 */
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Serverstatus · EUDEF', robots: 'noindex' })

const { data, error, refresh } = await useFetch('/api/status')
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => refresh(), 60_000)
})
onBeforeUnmount(() => clearInterval(timer))
const manager = computed(() => Boolean(data.value?.manager))
</script>

<template>
  <PortalPage
    title="Serverstatus"
    crumb="Lexikon & Technik / Serverstatus"
  >
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <StatusBoard
      v-else-if="data"
      :data="data"
      :audience="manager ? 'manager' : 'member'"
    >
      <template
        v-if="manager"
        #notices-aside
      >
        <EuButton
          size="s"
          to="/portal/admin/status"
        >
          Meldung schreiben
        </EuButton>
      </template>
    </StatusBoard>
  </PortalPage>
</template>

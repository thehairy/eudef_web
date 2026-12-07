<script setup lang="ts">
/*
 * Öffentliche Statusseite (ohne Login), nur wenn im Adminpanel unter Verbindungen › Status eingeschaltet:
 * Zustand, Verlauf und Meldungen von TeamSpeak, Gameserver, Skilltree und Portal – ohne Adressen, Namen und Fehlertexte.
 */
useSeoMeta({ title: 'Serverstatus · EUDEF', description: 'Aktueller Zustand von TeamSpeak, Gameserver, Skilltree und Portal der EUDEF.' })

const { data, error, refresh } = await useFetch('/api/public/status')
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => refresh(), 60_000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <SiteHeader />
    <main class="mx-auto w-full max-w-[1120px] flex-1 px-4 py-12 sm:px-8">
      <p class="type-label text-accent-text">
        EUDEF
      </p>
      <h1 class="mt-1 mb-8 type-heading-xl uppercase">
        Serverstatus
      </h1>
      <p
        v-if="error"
        class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
        data-testid="status-public-off"
      >
        Die Statusseite ist nicht öffentlich. Mitglieder finden sie im Portal über das Statussymbol oben rechts.
      </p>
      <StatusBoard
        v-else-if="data"
        :data="data"
        audience="public"
      />
    </main>
    <SiteFooter />
  </div>
</template>

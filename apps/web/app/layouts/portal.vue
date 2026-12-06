<script setup lang="ts">
/*
 * Portal-Layout wie in der Demo (Panel.dc.html): Sidebar 248px (ab 900px sticky), Inhalt daneben.
 * Seitenkopf und Innenabstand liefert <PortalPage>. Die Middleware sorgt dafür, dass hier nur Angemeldete landen.
 */
const { me } = useAuth()
/* Online-Status (grün/gelb/grau) in Mitgliederliste und Dashboard */
usePresenceHeartbeat()
</script>

<template>
  <div
    class="text-ink text-[15px] flex flex-wrap min-h-[100vh] bg-bg font-sans leading-[1.5]"
  >
    <aside
      class="eu-side flex-[1_1_248px] box-border bg-surface-100 border-r border-r-line py-5.5 px-4.5 flex flex-col gap-6"
    >
      <PortalNav
        v-if="me && me.state !== 'anonymous'"
        :me="me"
      />
    </aside>
    <main
      class="flex flex-[999_1_560px] min-w-0 flex-col"
    >
      <slot />
    </main>
    <NotificationAckGate />
  </div>
</template>

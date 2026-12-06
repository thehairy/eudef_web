<script setup lang="ts">
/*
 * Portal-Layout wie in der Demo (Panel.dc.html): Sidebar 248px (ab 900px sticky), Inhalt daneben.
 * Unter 900px (Handy, schmales Tablet): Kopfleiste mit Logo und Menüknopf, die Navigation ist eingeklappt
 * und fährt bei Bedarf von links herein. Sie schließt sich beim Seitenwechsel, mit Esc und per Tipp daneben.
 * Seitenkopf und Innenabstand liefert <PortalPage>. Die Middleware sorgt dafür, dass hier nur Angemeldete landen.
 */
const { me } = useAuth()
/* Online-Status (grün/gelb/grau) in Mitgliederliste und Dashboard */
usePresenceHeartbeat()

const route = useRoute()
const menuOpen = ref(false)
const isMember = computed(() => me.value?.state === 'member')
watch(() => route.fullPath, () => {
  menuOpen.value = false
})
/* Tipp auf einen Link schließt die Navigation, auch wenn er zur aktuellen Seite führt */
function onSideClick(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('a')) menuOpen.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && menuOpen.value) menuOpen.value = false
}
/* Seite hinter der offenen Navigation nicht mitscrollen; ab 900px gibt es keine Schublade, also nichts sperren */
const wide = import.meta.client ? window.matchMedia('(min-width: 900px)') : null
function onWide() {
  if (wide?.matches) menuOpen.value = false
}
watch(menuOpen, (open) => {
  if (import.meta.client) document.documentElement.classList.toggle('overflow-hidden', open)
})
onMounted(() => {
  window.addEventListener('keydown', onKey)
  wide?.addEventListener('change', onWide)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  wide?.removeEventListener('change', onWide)
  document.documentElement.classList.remove('overflow-hidden')
})
</script>

<template>
  <div
    class="text-ink text-[15px] flex flex-wrap max-[899px]:content-start min-h-[100vh] bg-bg font-sans leading-[1.5]"
  >
    <!-- Kopfleiste nur auf schmalen Bildschirmen -->
    <div
      class="sticky top-0 z-40 flex h-14 w-full items-center justify-between gap-3 border-b border-line bg-surface-100 px-4 box-border min-[900px]:hidden"
      data-testid="mobile-bar"
    >
      <NuxtLink
        class="flex items-center gap-2.5 no-underline text-ink"
        :to="isMember ? '/portal' : '/'"
      >
        <img
          class="block w-9 h-9"
          src="/img/logo/eudef-emblem-hd.webp"
          alt=""
          width="36"
          height="36"
        >
        <span class="flex flex-col leading-[1.05]">
          <span class="font-display font-bold text-[19px] tracking-[0.08em]">EUDEF</span>
          <span class="font-mono text-ink-muted text-[10px] tracking-[0.08em]">EINSATZPORTAL</span>
        </span>
      </NuxtLink>
      <button
        v-if="me && me.state !== 'anonymous'"
        type="button"
        class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line-control bg-bg text-ink hover:border-accent"
        :aria-expanded="menuOpen"
        aria-controls="portal-side"
        :aria-label="menuOpen ? 'Menü schließen' : 'Menü öffnen'"
        data-testid="menu-toggle"
        @click="menuOpen = !menuOpen"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <template v-if="menuOpen"><path d="M18 6 6 18M6 6l12 12" /></template>
          <template v-else><path d="M4 7h16M4 12h16M4 17h16" /></template>
        </svg>
      </button>
    </div>
    <div
      v-if="menuOpen"
      class="fixed inset-x-0 top-14 bottom-0 z-30 bg-[rgba(11,13,16,0.72)] min-[900px]:hidden"
      aria-hidden="true"
      data-testid="menu-backdrop"
      @click="menuOpen = false"
    />
    <aside
      id="portal-side"
      class="eu-side flex-[1_1_248px] box-border bg-surface-100 border-r border-r-line py-5.5 px-4.5 flex flex-col gap-6 max-[899px]:fixed max-[899px]:top-14 max-[899px]:bottom-0 max-[899px]:left-0 max-[899px]:z-40 max-[899px]:w-[min(320px,86vw)] max-[899px]:overflow-y-auto max-[899px]:overscroll-contain max-[899px]:transition-[translate,visibility] max-[899px]:duration-200 max-[899px]:ease-out"
      :class="menuOpen ? '' : 'max-[899px]:-translate-x-full max-[899px]:invisible'"
      data-testid="portal-side"
      @click="onSideClick"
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

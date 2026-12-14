<script setup lang="ts">
/*
 * Portal-Layout wie in der Demo (Panel.dc.html): Sidebar 248px (ab 900px sticky), Inhalt daneben.
 * Unter 900px (Handy, schmales Tablet): Kopfleiste mit Logo und Menüknopf, die Navigation ist eingeklappt
 * und fährt bei Bedarf von links herein. Sie schließt sich beim Seitenwechsel, mit Esc und per Tipp daneben.
 * Feature-Schalter portal.mobilehead: oben nur Emblem, Titel, Glocke und Menü; die übrigen Knöpfe stehen als Schnellzugriff
 * oben in der Navigation (#mobile-quick, gefüllt von <PortalPage>), ein Punkt am Menüknopf meldet neue Tickets oder eine Störung.
 * Seitenkopf und Innenabstand liefert <PortalPage>. Die Middleware sorgt dafür, dass hier nur Angemeldete landen.
 */
import { headerStatus, type HeaderStatusInput } from '@eudef/domain'

const { me } = useAuth()
/* Online-Status (grün/gelb/grau) in Mitgliederliste und Dashboard */
usePresenceHeartbeat()
/* Push-Abo dieses Geräts beim Server auffrischen (Portal als App, Konto → „App & Push“) */
const pwa = usePwa()

/* currentRoute des Routers ändert sich zusammen mit der Adresse; useRoute() erst, wenn die neue Seite geladen ist */
const router = useRouter()
const menuOpen = ref(false)
const isMember = computed(() => me.value?.state === 'member')
const mobileHead = useFeature('portal.mobilehead')
const quick = computed(() => mobileHead.value && isMember.value)
/* Punkt am Menüknopf: neue Tickets (Zahl lädt die Seitenleiste) oder Störung/Wartung (Daten des Statusknopfs, ohne eigene Abfrage) */
const ticketCount = useState('portal-wish-count', () => 0)
const { data: statusData } = useNuxtData<HeaderStatusInput>('status-summary')
const menuAlert = computed(() => {
  if (!quick.value) return ''
  const parts: string[] = []
  if (ticketCount.value > 0) parts.push(`${ticketCount.value} neue Tickets`)
  const d = statusData.value
  if (d?.services?.length) {
    const st = headerStatus({ services: d.services, notices: d.notices, planned: d.planned ?? [] }, new Date())
    if (st && ['down', 'slow', 'maint'].includes(st.state)) parts.push(st.sentence)
  }
  return parts.join(' · ')
})
/* Entwicklerportal (/entwickler): gelbe Kante oben, damit man es nie mit dem Einsatzportal verwechselt */
const dev = computed(() => /^\/entwickler(?:\/|$)/.test(router.currentRoute.value.path))
watch(() => router.currentRoute.value.fullPath, () => {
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
  // Als Mitglied ansehen (08): kein Push-Abo dieses Geräts für das Mitglied melden
  if (me.value?.state === 'member' && !me.value.viewAs) void pwa.sync()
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
    :class="dev ? 'shadow-[inset_0_3px_0_var(--warn)]' : ''"
    :data-portal="dev ? 'entwickler' : 'einsatz'"
  >
    <!-- Kopfleiste nur auf schmalen Bildschirmen: Emblem, Seitentitel mit Countdown, Feedback, Glocke, Menü.
         Titel und Knöpfe liefert <PortalPage> per Teleport in #mobile-title und #mobile-actions. -->
    <div
      class="sticky top-0 z-40 w-full min-[900px]:hidden"
      data-testid="mobile-head"
    >
      <div
        class="flex h-15 w-full items-center gap-2.5 border-b border-line bg-surface-100 px-3 box-border"
        :class="dev ? 'shadow-[inset_0_3px_0_var(--warn)]' : ''"
        data-testid="mobile-bar"
      >
        <NuxtLink
          class="flex shrink-0 items-center no-underline text-ink"
          :to="dev ? '/entwickler' : isMember ? '/portal' : '/'"
          :aria-label="dev ? 'EUDEF Entwicklerportal' : 'EUDEF Einsatzportal'"
        >
          <img
            class="block w-8 h-8"
            src="/img/logo/eudef-emblem-hd.webp"
            alt="EUDEF-Emblem"
            width="32"
            height="32"
          >
        </NuxtLink>
        <div
          id="mobile-title"
          class="flex min-w-0 flex-1 flex-col"
        />
        <div
          id="mobile-actions"
          class="flex shrink-0 items-center gap-2"
        />
        <button
          v-if="me && me.state !== 'anonymous'"
          type="button"
          class="relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line-control bg-bg text-ink hover:border-accent"
          :aria-expanded="menuOpen"
          aria-controls="portal-side"
          :aria-label="menuOpen ? 'Menü schließen' : menuAlert ? `Menü öffnen (${menuAlert})` : 'Menü öffnen'"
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
          <span
            v-if="menuAlert && !menuOpen"
            class="absolute -top-1 -right-1 size-3 rounded-full border-2 border-surface-100 bg-accent"
            aria-hidden="true"
            data-testid="menu-alert"
          />
        </button>
      </div>
      <!-- Streifen mit dem Countdown (aus <PortalPage>) -->
      <div id="mobile-strip" />
    </div>
    <div
      v-if="menuOpen"
      class="fixed inset-x-0 top-15 bottom-0 z-[45] bg-[rgba(11,13,16,0.72)] min-[900px]:hidden"
      aria-hidden="true"
      data-testid="menu-backdrop"
      @click="menuOpen = false"
    />
    <aside
      id="portal-side"
      class="eu-side flex-[1_1_248px] box-border bg-surface-100 border-r border-r-line py-5.5 px-4.5 flex flex-col gap-6 max-[899px]:fixed max-[899px]:top-15 max-[899px]:bottom-0 max-[899px]:left-0 max-[899px]:z-50 max-[899px]:w-[min(320px,86vw)] max-[899px]:overflow-y-auto max-[899px]:overscroll-contain max-[899px]:transition-[translate,visibility] max-[899px]:duration-200 max-[899px]:ease-out"
      :class="[menuOpen ? '' : 'max-[899px]:-translate-x-full max-[899px]:invisible', dev ? 'min-[900px]:shadow-[inset_0_3px_0_var(--warn)]' : '']"
      data-testid="portal-side"
      @click="onSideClick"
    >
      <!-- Handy (portal.mobilehead): Schnellzugriff mit Status, Entwickler, Wunsch, Feedback, Credits aus <PortalPage> -->
      <section
        v-if="quick"
        class="min-[900px]:hidden"
        aria-label="Schnellzugriff"
        data-testid="mobile-quick"
      >
        <EuLabel
          as="p"
          class="m-0 mb-2"
        >
          SCHNELLZUGRIFF
        </EuLabel>
        <div
          id="mobile-quick"
          class="grid grid-cols-2 gap-2"
        />
      </section>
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

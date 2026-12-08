<script setup lang="ts">
/*
 * Kopf der öffentlichen Seiten wie in der Demo: Main.dc.html (Landingpage: Navigation, Discord, Member-Login)
 * bzw. Login.dc.html (nur „← Zur Startseite“). „Zum Portal“ statt „Member-Login“, wenn angemeldet.
 */
defineProps<{ links?: boolean, sticky?: boolean, menu?: { href: string, label: string }[] }>()
const { me } = useAuth()
const config = useRuntimeConfig()
const loggedIn = computed(() => !!me.value && me.value.state !== 'anonymous')
/* Auf dem Handy (unter 768px) sind Navigation und Knöpfe hinter einem Menüknopf eingeklappt */
const menuOpen = ref(false)
/* currentRoute des Routers ändert sich zusammen mit der Adresse; useRoute() erst, wenn die neue Seite geladen ist */
const router = useRouter()
watch(() => router.currentRoute.value.fullPath, () => {
  menuOpen.value = false
})
/* Sprungmarken (#einsaetze) wechseln die Seite nicht: Menü beim Tipp auf einen Link schließen */
function onMenuClick(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('a')) menuOpen.value = false
}
</script>

<template>
  <header
    class="border-b border-line bg-[rgba(15,17,21,0.94)]"
    :class="sticky ? 'sticky top-0 z-20 backdrop-blur-[8px]' : ''"
  >
    <div
      class="flex flex-wrap items-center max-w-[1440px] my-0 mx-auto py-3 px-4 sm:py-3.5 sm:px-8 box-border justify-between gap-y-3 gap-x-8"
    >
      <NuxtLink
        class="flex items-center gap-3 no-underline text-ink"
        to="/"
      >
        <img
          class="block w-12 h-12"
          src="/img/logo/eudef-emblem-hd.webp"
          alt="EUDEF-Emblem"
          width="48"
          height="48"
        >
        <span
          class="flex flex-col leading-[1.05]"
        >
          <span class="font-display font-bold text-[24px] tracking-[0.08em]">EUDEF</span>
          <span
            class="font-mono text-ink-muted text-[11px] tracking-[0.06em]"
          >European Defence Force</span>
        </span>
      </NuxtLink>
      <button
        v-if="links"
        type="button"
        class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line-control bg-bg text-ink hover:border-accent md:hidden"
        :aria-expanded="menuOpen"
        aria-controls="site-menu"
        :aria-label="menuOpen ? 'Menü schließen' : 'Menü öffnen'"
        data-testid="site-menu-toggle"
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
      <div
        v-if="links"
        id="site-menu"
        class="contents max-md:w-full max-md:flex-col max-md:gap-3 max-md:pb-2"
        :class="menuOpen ? 'max-md:flex' : 'max-md:hidden'"
        @click="onMenuClick"
      >
        <nav
          aria-label="Hauptnavigation"
          class="text-[14px] flex flex-wrap font-medium gap-y-1 gap-x-7 max-md:flex-col max-md:gap-0"
        >
          <template v-if="menu">
            <a
              v-for="m in menu"
              :key="m.href"
              class="no-underline py-2.5 px-0 max-md:py-3 max-md:border-b max-md:border-line"
              :href="m.href"
            >{{ m.label }}</a>
          </template>
          <template v-else>
            <a
              class="no-underline py-2.5 px-0 max-md:py-3 max-md:border-b max-md:border-line"
              href="#ueber"
            >Über uns</a>
            <a
              class="no-underline py-2.5 px-0 max-md:py-3 max-md:border-b max-md:border-line"
              href="#einsaetze"
            >Einsätze</a>
            <a
              class="no-underline py-2.5 px-0 max-md:py-3 max-md:border-b max-md:border-line"
              href="#technik"
            >Modset &amp; Technik</a>
            <a
              class="no-underline py-2.5 px-0 max-md:py-3 max-md:border-b max-md:border-line"
              href="/portal/lexikon"
            >Lexikon</a>
          </template>
        </nav>
        <div class="flex flex-wrap gap-2.5 max-md:flex-col max-md:[&>*]:w-full">
          <EuButton
            v-if="config.public.discordInvite"
            variant="primary"
            :href="config.public.discordInvite"
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            ><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
            Discord
          </EuButton>
          <EuButton
            to="/portal"
            class="border-line-strong bg-transparent"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            ><rect
              x="4"
              y="11"
              width="16"
              height="10"
              rx="1"
            /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            {{ loggedIn ? 'Zum Portal' : 'Member-Login' }}
          </EuButton>
        </div>
      </div>
      <NuxtLink
        v-else
        class="inline-flex items-center gap-2 min-h-11 text-[14px] font-medium no-underline"
        to="/"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        ><path d="M19 12H5" /><path d="M12 19l-7-7 7-7" /></svg>
        Zur Startseite
      </NuxtLink>
    </div>
  </header>
</template>

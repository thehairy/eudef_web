<script setup lang="ts">
/*
 * Kopf der öffentlichen Seiten wie in der Demo: Main.dc.html (Landingpage: Navigation, Discord, Member-Login)
 * bzw. Login.dc.html (nur „← Zur Startseite“). „Zum Portal“ statt „Member-Login“, wenn angemeldet.
 */
defineProps<{ links?: boolean, sticky?: boolean, menu?: { href: string, label: string }[] }>()
const { me } = useAuth()
const config = useRuntimeConfig()
const loggedIn = computed(() => !!me.value && me.value.state !== 'anonymous')
</script>

<template>
  <header
    class="border-b border-line bg-[rgba(15,17,21,0.94)]"
    :class="sticky ? 'sticky top-0 z-20 backdrop-blur-[8px]' : ''"
  >
    <div
      class="flex flex-wrap items-center max-w-[1440px] my-0 mx-auto py-3.5 px-8 box-border justify-between gap-y-3 gap-x-8"
    >
      <NuxtLink
        class="flex items-center gap-3 no-underline text-ink"
        to="/"
      >
        <img
          class="block w-12 h-12"
          src="/img/logo/eudef-emblem-hd.webp"
          alt=""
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
      <template v-if="links">
        <nav
          aria-label="Hauptnavigation"
          class="text-[14px] flex flex-wrap font-medium gap-y-1 gap-x-7"
        >
          <template v-if="menu">
            <a
              v-for="m in menu"
              :key="m.href"
              class="no-underline py-2.5 px-0"
              :href="m.href"
            >{{ m.label }}</a>
          </template>
          <template v-else>
            <a
              class="no-underline py-2.5 px-0"
              href="#ueber"
            >Über uns</a>
            <a
              class="no-underline py-2.5 px-0"
              href="#einsaetze"
            >Einsätze</a>
            <a
              class="no-underline py-2.5 px-0"
              href="#technik"
            >Modset &amp; Technik</a>
            <a
              class="no-underline py-2.5 px-0"
              href="/portal/lexikon"
            >Lexikon</a>
          </template>
        </nav>
        <div class="flex flex-wrap gap-2.5">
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
      </template>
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

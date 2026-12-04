<script setup lang="ts">
/*
 * Kopf der öffentlichen Seiten wie in der Demo: Main.dc.html (Landingpage: Navigation, Discord, Member-Login)
 * bzw. Login.dc.html (nur „← Zur Startseite“). „Zum Portal“ statt „Member-Login“, wenn angemeldet.
 */
const props = defineProps<{ links?: boolean, sticky?: boolean }>()
const { me } = useAuth()
const config = useRuntimeConfig()
const loggedIn = computed(() => !!me.value && me.value.state !== 'anonymous')
const headerStyle = computed(() => `${props.sticky ? 'position: sticky; top: 0; z-index: 20; backdrop-filter: blur(8px); ' : ''}background: rgba(15,17,21,0.94)`)
const btn = 'display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 18px; border-radius: 4px; font-weight: 600; font-size: 14px; text-decoration: none'
</script>

<template>
  <header
    class="pt-divider"
    :style="headerStyle"
  >
    <div
      class="pt-wrap pt-center"
      style="max-width: 1440px; margin: 0 auto; padding: 14px 32px; box-sizing: border-box; justify-content: space-between; gap: 12px 32px"
    >
      <NuxtLink
        to="/"
        style="display: flex; align-items: center; gap: 12px; text-decoration: none; color: var(--ink)"
      >
        <img
          src="/img/logo/eudef-emblem-hd.webp"
          alt=""
          width="48"
          height="48"
          style="display: block; width: 48px; height: 48px"
        >
        <span
          class="pt-col"
          style="line-height: 1.05"
        >
          <span style="font-family: var(--font-display); font-weight: 700; font-size: 24px; letter-spacing: 0.08em">EUDEF</span>
          <span
            class="eu-mono c-muted t-11"
            style="letter-spacing: 0.06em"
          >European Defence Force</span>
        </span>
      </NuxtLink>
      <template v-if="links">
        <nav
          aria-label="Hauptnavigation"
          class="t-14 pt-wrap fw-500"
          style="gap: 4px 28px"
        >
          <a
            href="#ueber"
            style="text-decoration: none; padding: 10px 0"
          >Über uns</a>
          <a
            href="#einsaetze"
            style="text-decoration: none; padding: 10px 0"
          >Einsätze</a>
          <a
            href="#technik"
            style="text-decoration: none; padding: 10px 0"
          >Modset &amp; Technik</a>
          <a
            href="#lexikon"
            style="text-decoration: none; padding: 10px 0"
          >Lexikon</a>
        </nav>
        <div class="pt-wrap g-10">
          <a
            v-if="config.public.discordInvite"
            :href="config.public.discordInvite"
            target="_blank"
            rel="noopener noreferrer"
            :style="`${btn}; background: var(--accent); color: var(--bg)`"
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
          </a>
          <NuxtLink
            to="/portal"
            :style="`${btn}; border: 1px solid var(--line-strong); color: var(--ink)`"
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
          </NuxtLink>
        </div>
      </template>
      <NuxtLink
        v-else
        to="/"
        style="display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-size: 14px; font-weight: 500; text-decoration: none"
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

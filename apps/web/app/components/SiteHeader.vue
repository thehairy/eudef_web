<script setup lang="ts">
/* Kopf der öffentlichen Seiten. „Zum Portal“, wenn angemeldet, sonst „Member-Login“. */
defineProps<{ links?: boolean }>()
const { me } = useAuth()
const config = useRuntimeConfig()
const loggedIn = computed(() => !!me.value && me.value.state !== 'anonymous')
</script>

<template>
  <header class="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
    <div class="mx-auto flex min-h-16 max-w-(--content-max) flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-8">
      <NuxtLink
        to="/"
        class="flex items-center gap-3"
      >
        <img
          src="/img/logo/eudef-emblem-hd.webp"
          alt=""
          width="40"
          height="40"
        >
        <span class="flex flex-col">
          <span class="font-display text-[20px] font-bold leading-none tracking-[0.08em]">EUDEF</span>
          <span class="type-tag text-ink-dim">EUROPEAN DEFENCE FORCE</span>
        </span>
      </NuxtLink>
      <nav
        v-if="links"
        aria-label="Seite"
        class="order-3 flex w-full flex-wrap gap-x-6 gap-y-1 type-body-s text-ink-soft md:order-none md:w-auto"
      >
        <a
          href="#ueber-uns"
          class="hover:text-ink"
        >Über uns</a>
        <a
          href="#einsaetze"
          class="hover:text-ink"
        >Einsätze</a>
        <a
          href="#technik"
          class="hover:text-ink"
        >Modset &amp; Technik</a>
        <NuxtLink
          to="/portal/lexikon"
          class="hover:text-ink"
        >Lexikon</NuxtLink>
        <a
          v-if="config.public.discordInvite"
          :href="config.public.discordInvite"
          target="_blank"
          rel="noopener noreferrer"
          class="hover:text-ink"
        >Discord</a>
      </nav>
      <div class="ml-auto">
        <UButton
          to="/portal"
          :label="loggedIn ? 'Zum Portal' : 'Member-Login'"
        />
      </div>
    </div>
  </header>
</template>

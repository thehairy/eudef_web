<script setup lang="ts">
/* Platzhalter der Landingpage. Die echte Seite (SSR) entsteht in Phase 3. */
useSeoMeta({
  title: 'EUDEF · European Defence Force',
  description: 'Taktisches MilSim mit Fokus auf Spielspaß.',
})
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-(--content-max) flex-col justify-center gap-8 px-8">
    <img
      src="/img/logo/eudef-emblem-hd.webp"
      alt="Wappen der European Defence Force"
      width="160"
      height="160"
    >
    <p class="type-label tracking-[0.14em] text-accent-text">
      ARMA 3 · MILSIM
    </p>
    <h1 class="type-display-hero text-[clamp(48px,7vw,92px)] uppercase">
      European Defence Force
    </h1>
    <p class="type-subline text-[clamp(24px,3vw,36px)] text-ink-soft">
      Taktisches MilSim mit Fokus auf Spielspaß.
    </p>
    <div>
      <UButton
        to="/portal"
        size="xl"
        label="Member-Login"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
/** Besatzung und Passagiere mit kleinen Symbolen (Briefing-Karte); beide 0 = „unbemannt“, beide leer = nichts */
const props = defineProps<{ crew: number | null, passengers: number | null }>()
const none = computed(() => props.crew === null && props.passengers === null)
const unmanned = computed(() => !none.value && !props.crew && !props.passengers)
</script>

<template>
  <span
    v-if="!none"
    class="flex flex-wrap gap-x-3 gap-y-0.5 whitespace-nowrap text-ink-soft"
    data-testid="vehicle-seats"
  >
    <span
      v-if="unmanned"
      class="text-ink-muted"
    >unbemannt</span>
    <template v-else>
      <span
        v-if="crew !== null"
        class="inline-flex items-center gap-1"
        title="Besatzung: Fahrer, Kommandant, Richtschütze …"
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
          class="text-ink-dim"
        ><circle
          cx="12"
          cy="12"
          r="9"
        /><circle
          cx="12"
          cy="12"
          r="2"
        /><path d="M12 3v7M5 15l5-2M19 15l-5-2" /></svg>
        <b class="font-mono font-medium text-ink">{{ crew }}</b> Besatzung
      </span>
      <span
        v-if="passengers !== null"
        class="inline-flex items-center gap-1"
        title="Passagiere: freie Plätze für aufgesessene Soldaten"
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
          class="text-ink-dim"
        ><circle
          cx="9"
          cy="7"
          r="3"
        /><path d="M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6" /><circle
          cx="17"
          cy="8"
          r="2.5"
        /><path d="M16 14c3 0 5 2.2 5 5" /></svg>
        <template v-if="passengers"><b class="font-mono font-medium text-ink">{{ passengers }}</b> Passagiere</template>
        <span
          v-else
          class="text-ink-muted"
        >keine Passagiere</span>
      </span>
    </template>
  </span>
</template>

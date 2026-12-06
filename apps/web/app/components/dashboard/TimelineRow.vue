<script setup lang="ts">
/*
 * Ein Abschnitt der Dashboard-Zeitachse: links Beschriftung, in der Mitte die durchgehende Linie mit Marke,
 * rechts der Inhalt. `past` gedämpft (Rückblick), `now` hervorgehoben (Jetzt), `future` neutral (Kommt noch).
 * Unter 760px entfällt die Linie, die Beschriftung steht über dem Inhalt.
 */
defineProps<{ label: string, sub?: string, tone: 'past' | 'now' | 'future', last?: boolean }>()
</script>

<template>
  <section
    :aria-label="label"
    class="grid grid-cols-[110px_28px_minmax(0,1fr)] gap-x-4 max-[760px]:grid-cols-1"
  >
    <div class="text-right max-[760px]:pb-2 max-[760px]:text-left">
      <h2
        class="m-0 font-display font-bold uppercase"
        :class="tone === 'now' ? 'text-[34px] leading-none text-accent-text' : tone === 'past' ? 'text-[18px] leading-tight text-ink-dim' : 'text-[18px] leading-tight text-ink'"
      >
        {{ label }}
      </h2>
      <p
        v-if="sub"
        class="m-0 font-mono text-[11px]"
        :class="tone === 'now' ? 'text-ink-soft' : 'text-ink-dim'"
      >
        {{ sub }}
      </p>
    </div>
    <div
      class="relative flex justify-center max-[760px]:hidden"
      aria-hidden="true"
    >
      <span
        class="absolute top-0 w-0.5 bg-line"
        :class="last ? 'h-3' : 'bottom-0'"
      />
      <span
        v-if="tone === 'now'"
        class="relative mt-1.5 size-5 rounded-full border-4 border-bg bg-accent ring-2 ring-accent"
      />
      <span
        v-else
        class="relative mt-2 size-3.5 rounded-full border-2 bg-bg"
        :class="tone === 'past' ? 'border-line-strong' : 'border-accent-text'"
      />
    </div>
    <div
      class="min-w-0"
      :class="last ? '' : tone === 'now' ? 'pb-8' : 'pb-7'"
    >
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
/** Einklappbarer Kartenkopf im Briefing-Baukasten (Bibliothek, Anlagen, Platzhalter): Pfeil, Mono-Titel, Zusatz rechts */
const open = defineModel<boolean>({ required: true })
defineProps<{ title: string, extra?: string, testid?: string }>()
</script>

<template>
  <button
    type="button"
    class="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent px-5 py-3.5 text-left text-ink-dim hover:text-ink aria-expanded:border-b aria-expanded:border-line"
    :aria-expanded="open"
    :data-testid="testid"
    @click="open = !open"
  >
    <span class="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em]">
      <EuGlyph
        :name="open ? 'chevron-down' : 'chevron-right'"
        class="text-accent-text"
      />{{ title }}
    </span>
    <span
      v-if="extra"
      class="text-[12px] text-ink-muted"
    >{{ extra }}</span>
  </button>
</template>

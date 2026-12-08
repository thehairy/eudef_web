<script setup lang="ts">
/** Discord-Markdown als Bausteine (keine HTML-Einspeisung), für die Nachrichten-Vorschau */
import type { MdBlock } from '~/utils/discord-markdown'

defineProps<{ blocks: MdBlock[], block: Record<MdBlock['kind'], string> }>()
</script>

<template>
  <div class="break-words whitespace-pre-wrap">
    <div
      v-for="(b, bi) in blocks"
      :key="bi"
      :class="block[b.kind]"
    >
      <template
        v-for="(s, si) in b.inlines"
        :key="si"
      >
        <a
          v-if="s.href"
          :href="s.href"
          target="_blank"
          rel="noopener noreferrer"
          class="text-accent-text hover:underline"
          :class="{ 'font-semibold': s.bold, 'italic': s.italic }"
        >{{ s.text }}</a>
        <code
          v-else-if="s.code"
          class="rounded-sm bg-surface-300 px-1 font-mono text-[0.85em]"
        >{{ s.text }}</code>
        <span
          v-else
          :class="{
            'font-semibold text-ink': s.bold,
            'italic': s.italic,
            'underline': s.underline,
            'line-through': s.strike,
            'rounded-sm bg-surface-300 px-1': s.chip,
          }"
        >{{ s.text }}</span>
      </template>
    </div>
  </div>
</template>

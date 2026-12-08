<script setup lang="ts">
/** Link-Knopf in der Nachrichten-Vorschau (grau mit Pfeil wie in Discord) */
import type { DcLinkButton } from '@eudef/domain'

defineProps<{ button: DcLinkButton }>()
</script>

<template>
  <a
    :href="button.url"
    target="_blank"
    rel="noopener noreferrer"
    class="inline-flex min-h-8 items-center gap-1.5 rounded-sm bg-surface-300 px-4 text-[14px] font-medium text-ink no-underline hover:bg-line"
  >
    <span v-if="button.emoji?.name">{{ button.emoji.name }}</span>
    {{ button.label }}
    <span
      aria-hidden="true"
      class="text-[12px] text-ink-muted"
    ><EuGlyph name="external" /></span>
  </a>
</template>

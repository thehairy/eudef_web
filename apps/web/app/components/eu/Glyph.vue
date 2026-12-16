<script setup lang="ts">
/**
 * Kleines Symbol im Text (Pfeil, Haken, Kreuz …) als Icon statt Unicode-Zeichen.
 * Die Schriften des Design Systems (Rajdhani, Inter, JetBrains Mono, je latin + latin-ext) enthalten
 * diese Zeichen nicht; der Browser nähme sonst eine Systemschrift, die je nach Gerät anders aussieht.
 * Größe 1em, sitzt auf der Grundlinie und erbt die Textfarbe. Rein dekorativ (aria-hidden):
 * steht das Symbol allein in einem Knopf, braucht der Knopf ein aria-label.
 */
const ICONS = {
  'arrow-right': 'i-lucide-arrow-right',
  'arrow-left': 'i-lucide-arrow-left',
  'external': 'i-lucide-arrow-up-right',
  'x': 'i-lucide-x',
  'check': 'i-lucide-check',
  'chevron-down': 'i-lucide-chevron-down',
  'chevron-right': 'i-lucide-chevron-right',
  'chevron-up': 'i-lucide-chevron-up',
  'chevron-left': 'i-lucide-chevron-left',
  'triangle-up': 'i-lucide-triangle',
  'refresh': 'i-lucide-refresh-cw',
  'undo': 'i-lucide-undo-2',
  'pencil': 'i-lucide-pencil',
  'expand': 'i-lucide-maximize-2',
  'minimize': 'i-lucide-minimize-2',
  'star': 'i-lucide-star',
  'play': 'i-lucide-play',
  'pause': 'i-lucide-pause',
  'warning': 'i-lucide-triangle-alert',
  'heart': 'i-lucide-heart',
  'circle': 'i-lucide-circle',
  'clock': 'i-lucide-clock',
  'info': 'i-lucide-info',
  'link': 'i-lucide-link',
  'key': 'i-lucide-key-round',
  'lock': 'i-lucide-lock',
  'message': 'i-lucide-message-circle',
  'megaphone': 'i-lucide-megaphone',
  'eye': 'i-lucide-eye',
  'eye-off': 'i-lucide-eye-off',
  'list-checks': 'i-lucide-list-checks',
  'ban': 'i-lucide-ban',
  'grip': 'i-lucide-grip-vertical',
  'plus': 'i-lucide-plus',
  'paperclip': 'i-lucide-paperclip',
  'filter': 'i-lucide-filter',
  'bell': 'i-lucide-bell',
  'settings': 'i-lucide-settings',
  'copy': 'i-lucide-copy',
  'calendar': 'i-lucide-calendar',
  'trash': 'i-lucide-trash-2',
  'arrow-up': 'i-lucide-arrow-up',
  'indent': 'i-lucide-corner-down-right',
  'outdent': 'i-lucide-corner-up-left',
} as const

export type GlyphName = keyof typeof ICONS

defineOptions({ inheritAttrs: false })
defineProps<{ name: GlyphName }>()
const { rest, cls } = useEuAttrs(() => 'inline-block size-[1em] shrink-0 align-[-0.125em]')
</script>

<template>
  <UIcon
    :name="ICONS[name]"
    aria-hidden="true"
    v-bind="rest"
    :class="cls"
  />
</template>

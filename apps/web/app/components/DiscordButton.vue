<script setup lang="ts">
/* Einziger Ort mit Discord-Blurple (Design System „DiscordButton“). Immer ein Link, Symbol nur dekorativ. */
withDefaults(defineProps<{ href: string, label: string, size?: 's' | 'm' | 'l', block?: boolean, external?: boolean }>(), {
  size: 'm',
  block: false,
  external: false,
})
defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <a
    :href="href"
    :target="external ? '_blank' : undefined"
    :rel="external ? 'noopener noreferrer' : undefined"
    class="inline-flex items-center justify-center gap-2 rounded-md border border-discord bg-discord font-semibold text-on-discord hover:brightness-110"
    :class="[
      size === 'l' ? 'min-h-(--control-l) px-[26px] text-base' : size === 's' ? 'min-h-(--control-s) px-3 text-[13px]' : 'min-h-(--control-m) px-[18px] text-sm',
      block && 'w-full',
    ]"
    @click="$emit('click', $event)"
  >
    <img
      src="/img/discord/discord-symbol-white.svg"
      alt=""
      :width="size === 's' ? 18 : 24"
      :height="size === 's' ? 14 : 18"
      class="block flex-none"
    >
    <span>{{ label }}</span>
  </a>
</template>

<script setup lang="ts">
/* Thema eines Repos als farbiger Chip (Entwicklerportal › GitHub, Redaktion): Farbe aus GITHUB_THEME_HEX */
import { themeHex } from '~/utils/github-theme'

const props = defineProps<{ theme: string, color: string, title?: string }>()
const hex = computed(() => themeHex(props.color))
</script>

<template>
  <span
    class="inline-flex items-center self-center rounded-xs border px-1.5 font-mono text-[10px] leading-[1.7] tracking-[0.06em] whitespace-nowrap uppercase"
    :style="{ color: hex, borderColor: `color-mix(in srgb, ${hex} 55%, transparent)`, background: `color-mix(in srgb, ${hex} 13%, transparent)` }"
    :title="title"
    data-testid="theme-chip"
  >{{ theme }}</span>
</template>

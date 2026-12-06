<script setup lang="ts">
/**
 * Kartenmotiv (MI-04): hochgeladenes Kartenbild aus 06.3, sonst erzeugtes SVG nach Gelände wie in der Demo;
 * Rahmenfarbe oben = Art des Events
 */
import { mapArtUrl } from '@eudef/domain'

const props = defineProps<{ name: string, biome?: string | null, image?: string | null, width?: number, height?: number, alt?: string }>()
const src = computed(() => props.image || mapArtUrl(props.name || 'Karte', props.biome, props.width ?? 640, props.height ?? 160))
</script>

<template>
  <img
    :src="src"
    :alt="alt ?? ''"
    :loading="image ? 'lazy' : undefined"
    class="block w-full object-cover"
    :width="width ?? 640"
    :height="height ?? 160"
  >
</template>

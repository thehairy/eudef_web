<script setup lang="ts">
/** Kartenmotiv nach Gelände (MI-04): erzeugtes SVG wie in der Demo; Rahmenfarbe oben = Art des Events */
import { mapArtUrl } from '@eudef/domain'

const props = defineProps<{ name: string, biome?: string | null, width?: number, height?: number, alt?: string }>()
const src = computed(() => mapArtUrl(props.name || 'Karte', props.biome, props.width ?? 640, props.height ?? 160))
</script>

<template>
  <img
    :src="src"
    :alt="alt ?? ''"
    class="block w-full object-cover"
    :width="width ?? 640"
    :height="height ?? 160"
  >
</template>

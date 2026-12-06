<script setup lang="ts">
/*
 * Alle Bausteine einer Landingpage in Reihenfolge (öffentliche Seite und Vorschau im Editor 06.10).
 * Eine Info-Leiste direkt unter dem Kopfbereich sitzt im Bild; Live-Bausteine ohne Daten blenden sich aus.
 */
import type { LandingBlock } from '@eudef/domain'
import { landingBlockEmpty, type LandingSources } from '~/utils/landing'

const props = defineProps<{ blocks: readonly LandingBlock[], src: LandingSources }>()

const hero = computed(() => (props.blocks[0]?.type === 'hero' ? props.blocks[0] : null))
const attachedFacts = computed(() => {
  const next = hero.value ? props.blocks[1] : undefined
  return next?.type === 'facts' && next.variant === 'leiste' ? next : null
})
const rest = computed(() => props.blocks
  .slice((hero.value ? 1 : 0) + (attachedFacts.value ? 1 : 0))
  .filter(b => b.type !== 'hero' && !landingBlockEmpty(b, props.src)))
const missionsAnchor = computed(() => rest.value.find(b => b.type === 'missions')?.id ?? null)
</script>

<template>
  <div>
    <LandingHero
      v-if="hero"
      :block="hero"
      :facts="attachedFacts"
      :missions-anchor="missionsAnchor"
    />
    <LandingSection
      v-for="b in rest"
      :key="b.id"
      :block="b"
      :src="src"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * Bewaffnung eines Fahrzeugs als Pills (Briefing-Karten und -Tabelle): Menge fett vorn („20× HE“), eingerückte
 * Munition hängt mit ▸ an ihrer Waffe (WUN-71). `custom` zeigt den Chip „Für diese Mission“ davor (Tabelle).
 */
import { armGroups, type VehicleArm } from '@eudef/domain'

const props = defineProps<{ arms: readonly VehicleArm[], custom?: boolean }>()
const groups = computed(() => armGroups(props.arms))
const pill = 'inline-flex max-w-full items-center gap-1 truncate rounded-full border border-line-strong px-2 py-px text-[11.5px] leading-[1.3] text-ink-soft'
</script>

<template>
  <span
    v-if="arms.length || custom"
    class="flex flex-wrap items-center gap-1"
    data-testid="vehicle-arms"
  >
    <EuChip
      v-if="custom"
      size="s"
      variant="pending"
      data-testid="vehicle-arms-custom"
    >Für diese Mission</EuChip>
    <span
      v-for="(g, gi) in groups"
      :key="gi"
      class="inline-flex max-w-full flex-wrap items-center gap-1"
    >
      <span
        v-if="g.arm"
        :class="[pill, 'bg-surface-200']"
      ><b
        v-if="g.arm.q"
        class="font-mono font-medium text-ink"
      >{{ g.arm.q }}×</b>{{ g.arm.n }}</span>
      <EuGlyph
        v-if="g.arm && g.subs.length"
        name="chevron-right"
        class="text-[11px] text-ink-dim"
      />
      <span
        v-for="(m, mi) in g.subs"
        :key="mi"
        :class="pill"
      ><b
        v-if="m.q"
        class="font-mono font-medium text-ink"
      >{{ m.q }}×</b>{{ m.n }}</span>
    </span>
  </span>
</template>

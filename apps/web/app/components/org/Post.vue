<script setup lang="ts">
/** Ein Posten im Organigramm: Titel, Besetzung „Ist/Soll“ und darunter die Inhaber (OrgHolders). */
import type { OrgHolder } from './Holders.vue'

const props = defineProps<{ title: string, target: number, holders: OrgHolder[] }>()
const vacant = computed(() => Math.max(0, props.target - props.holders.length))
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5">
    <div class="flex items-baseline justify-between gap-2">
      <span class="min-w-0 text-[12.5px] font-medium leading-tight text-ink-soft">{{ title }}</span>
      <span
        v-if="target > 0"
        class="flex-none font-mono text-[10.5px] tracking-[0.06em]"
        :class="vacant ? 'text-[#80D8F8]' : 'text-ink-dim'"
        :title="`${holders.length} von ${target} besetzt`"
      >{{ holders.length }}/{{ target }}</span>
    </div>
    <OrgHolders
      :holders="holders"
      :vacant="vacant"
    />
  </div>
</template>

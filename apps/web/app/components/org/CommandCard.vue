<script setup lang="ts">
/* Mockup: Führungskarte */
import type { OrgPostView } from '~/composables/useOrgTree'

defineProps<{ name: string, echelon: string | null, posts: OrgPostView[] }>()
</script>

<template>
  <div class="rounded-md border border-line-strong bg-surface-100">
    <div class="flex items-center gap-4 border-b border-line px-5 pb-3.5 pt-6">
      <OrgSymbol
        kind="inf"
        size="l"
        :echelon="echelon"
      />
      <div class="min-w-0">
        <h2 class="m-0 font-display text-[26px] font-bold uppercase leading-none">
          {{ name }}
        </h2>
        <EuLabel>FÜHRUNG</EuLabel>
      </div>
    </div>
    <div class="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-6 gap-y-4 px-5 py-4">
      <OrgPost
        v-for="p in posts"
        :key="p.key"
        v-bind="p"
      />
    </div>
  </div>
</template>

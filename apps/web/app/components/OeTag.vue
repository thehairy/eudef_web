<script setup lang="ts">
import { chip, S } from '~/utils/format'

/* OE-Kennzeichen wie in der Demo; „Ohne Zuordnung“ = „—“ gestrichelt */
const props = defineProps<{ unit: { short: string, color: string, kind?: string } | null }>()
const none = computed(() => !props.unit || props.unit.kind === 'unassigned')
</script>

<template>
  <span :style="`font-family: var(--font-mono); font-size: 11px; padding: 2px 7px; border-radius: 3px; white-space: nowrap; ${none ? S.dim : chip(unit!.color)}`">{{ none ? '—' : unit!.short }}</span>
</template>

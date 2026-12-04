<script setup lang="ts">
import { chip } from '~/utils/format'

/* OE-Kennzeichen wie in der Demo; „Ohne Zuordnung“ = „—“ gestrichelt */
const props = defineProps<{ unit: { short: string, color: string, kind?: string } | null }>()
const none = computed(() => !props.unit || props.unit.kind === 'unassigned')
</script>

<template>
  <EuChip
    :variant="none ? 'dim' : undefined"
    class="rounded-sm normal-case tracking-normal"
    :style="none ? undefined : chip(unit!.color)"
  >
    {{ none ? '—' : unit!.short }}
  </EuChip>
</template>

<script setup lang="ts">
import { STATUS_STYLE } from '~/utils/format'

/* Status-Kennzeichen wie in der Demo (Mono, Versalien, Stil je Status) */
defineProps<{ status: string }>()
</script>

<template>
  <span
    data-testid="status"
    :style="`font-family: var(--font-mono); font-size: 11px; padding: 3px 7px; border-radius: 2px; white-space: nowrap; ${STATUS_STYLE[status] ?? STATUS_STYLE.Offen}`"
  >{{ status.toUpperCase() }}</span>
</template>

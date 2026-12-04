<script setup lang="ts">
import { STATUS_CLASS } from '~/utils/format'

defineProps<{ status: string }>()
</script>

<template>
  <span
    class="type-tag inline-flex items-center gap-1.5"
    :class="STATUS_CLASS[status] ?? 'text-ink-muted'"
    data-testid="status"
  >
    <span
      class="inline-block size-1.5 rounded-full bg-current"
      aria-hidden="true"
    />
    {{ status }}
  </span>
</template>

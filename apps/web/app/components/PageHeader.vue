<script setup lang="ts">
defineProps<{ no: string, title: string, lead?: string }>()
</script>

<template>
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div>
      <p class="type-label text-ink-dim">
        {{ no }}
      </p>
      <h1 class="type-heading-l mt-1 uppercase">
        {{ title }}
      </h1>
      <p
        v-if="lead"
        class="type-body-s mt-1 max-w-[70ch] text-ink-muted"
      >
        {{ lead }}
      </p>
    </div>
    <slot />
  </header>
</template>

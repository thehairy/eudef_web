<script setup lang="ts">
definePageMeta({ layout: 'portal' })

const { data: health } = await useFetch('/api/health')
</script>

<template>
  <div class="flex flex-col gap-6">
    <header>
      <p class="type-label text-ink-dim">
        01 · DASHBOARD
      </p>
      <h1 class="type-heading-l mt-1 uppercase">
        Dashboard
      </h1>
    </header>

    <UCard>
      <p class="type-label text-ink-dim">
        STAND
      </p>
      <p class="type-body mt-2 text-ink-muted">
        Phase 1: Fundament. Dashboard, Login und Module folgen in den nächsten Phasen.
      </p>
      <p
        class="type-data mt-4"
        data-testid="db-status"
      >
        Datenbank:
        <span :class="health?.database === 'ok' ? 'text-ok-text' : 'text-danger-text'">
          {{ health?.database === 'ok' ? 'verbunden' : 'nicht erreichbar' }}
        </span>
      </p>
    </UCard>
  </div>
</template>

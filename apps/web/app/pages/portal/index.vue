<script setup lang="ts">
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Dashboard · EUDEF', robots: 'noindex' })

const { me } = useAuth()
const member = computed(() => (me.value && me.value.state === 'member' ? me.value.member : null))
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
        WILLKOMMEN
      </p>
      <p
        class="mt-2 font-display text-2xl font-bold text-accent-text"
        data-testid="welcome-callsign"
      >
        {{ member?.callsign }}
      </p>
      <p class="type-body mt-2 text-ink-muted">
        Login und Konto stehen. Missionen, Mitglieder und die Dashboard-Karten folgen in den nächsten Ausbaustufen.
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

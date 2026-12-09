<script setup lang="ts">
/** Dashboard „Jetzt“: eine Zeile mit allen geprüften Diensten, Link zu 05.3 Serverstatus */
import { isGameserverKey } from '@eudef/domain'

const { data } = useStatusSummary()
function text(s: { key: string, label: string, state: string, online: number | null, players: number | null, max: number | null }) {
  if (s.state === 'down') return `${s.label} · weg`
  if (s.state === 'maint') return `${s.label} · Wartung`
  if (s.state === 'off') return `${s.label} · aus`
  if (s.state === 'unknown') return `${s.label} · ?`
  if (s.state === 'slow') return `${s.label} · ${s.key === 'portal' ? 'gestört' : 'langsam'}`
  if (s.key === 'teamspeak' && s.online !== null) return `${s.label} · ${s.online} online`
  if (isGameserverKey(s.key) && s.players !== null) return `${s.label} · ${s.players}${s.max ? `/${s.max}` : ''}`
  return s.label
}
</script>

<template>
  <NuxtLink
    v-if="data && data.services.length"
    to="/portal/status"
    class="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line px-5.5 py-2.5 text-[13px] text-ink-soft no-underline hover:bg-surface-300"
    data-testid="dash-status"
  >
    <EuLabel>SERVER</EuLabel>
    <span
      v-for="s in data.services"
      :key="s.key"
      class="inline-flex items-center gap-1.5"
      :data-state="s.state"
    >
      <StatusDot :state="s.state" />{{ text(s) }}
    </span>
    <span class="ml-auto font-mono text-[11px] tracking-[0.08em] text-accent-text">STATUS <EuGlyph name="arrow-right" /></span>
  </NuxtLink>
</template>

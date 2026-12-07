<script setup lang="ts">
/** 05 Lexikon & Technik: Statuszeile in den Kacheln TeamSpeak und Gameserver, Link zu 05.3 Serverstatus */
import { STATUS_STATE_LABEL, type StatusServiceKey } from '@eudef/domain'

const props = defineProps<{ service: StatusServiceKey }>()
const { data } = useStatusSummary()
const s = computed(() => data.value?.services.find(x => x.key === props.service) ?? null)
const extra = computed(() => {
  const v = s.value
  if (!v || v.state !== 'ok') return ''
  if (v.key === 'teamspeak' && v.online !== null) return ` · ${v.online} online`
  if (v.key === 'gameserver' && v.players !== null) return ` · ${v.players}${v.max ? `/${v.max}` : ''}${v.map ? ` · ${v.map}` : ''}`
  return ''
})
</script>

<template>
  <NuxtLink
    v-if="s"
    to="/portal/status"
    class="inline-flex items-center gap-1.5 self-start font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase no-underline hover:text-ink"
    :data-testid="`lex-status-${service}`"
    :data-state="s.state"
  >
    <StatusDot :state="s.state" />{{ STATUS_STATE_LABEL[s.state] }}{{ extra }}
  </NuxtLink>
</template>

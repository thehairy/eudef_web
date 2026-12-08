<script setup lang="ts">
/** Hinweis über der Dashboard-Karte, wenn ein Dienst ausgefallen ist, eine Wartung läuft oder etwas langsam ist */
import { STATUS_SERVICE_LABEL, type StatusServiceKey, type StatusState } from '@eudef/domain'
import { fmtWhen } from '~/utils/format'

const { data } = useStatusSummary()
const tf = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
const alert = computed((): { state: StatusState, text: string } | null => {
  const d = data.value
  if (!d) return null
  const down = d.services.filter(s => s.state === 'down')
  if (down.length) return { state: 'down', text: `Störung: ${down.map(s => s.label).join(', ')} nicht erreichbar seit ${fmtWhen(down[0]!.since)}.` }
  const maint = d.notices.find(n => n.kind === 'maintenance')
  if (maint) return { state: 'maint', text: `Wartung: ${maint.title}${maint.endsAt ? ` bis ca. ${tf.format(new Date(maint.endsAt))}` : ''} (${maint.services.map(k => STATUS_SERVICE_LABEL[k as StatusServiceKey] ?? k).join(', ')}).` }
  const inc = d.notices.find(n => n.kind === 'incident')
  if (inc) return { state: 'down', text: `Störung: ${inc.title}.` }
  const slow = d.services.filter(s => s.state === 'slow')
  if (slow.length) return { state: 'slow', text: `${slow.map(s => s.label).join(', ')} ${slow.length > 1 ? 'antworten' : 'antwortet'} gerade langsam.` }
  return null
})
</script>

<template>
  <div
    v-if="alert"
    class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-md border border-l-4 px-4.5 py-3 text-[14px] text-ink"
    :class="{
      'border-danger bg-danger-soft': alert.state === 'down',
      'border-accent bg-accent-soft': alert.state === 'maint',
      'border-warn bg-warn-soft': alert.state === 'slow',
    }"
    role="status"
    data-testid="dash-status-alert"
  >
    <StatusDot :state="alert.state" />
    <span>{{ alert.text }}</span>
    <NuxtLink
      to="/portal/status"
      class="ml-auto font-mono text-[12px] tracking-[0.06em] text-accent-text no-underline"
    >ZUM STATUS <EuGlyph name="arrow-right" /></NuxtLink>
  </div>
</template>

<script setup lang="ts">
/* „Nächste Einsätze“ (Baustein „missions“): live aus dem Einsatzportal, als Karten oder kompakte Liste */
import type { LandingBlock } from '@eudef/domain'
import type { LandingMission } from '~/utils/landing'

const props = defineProps<{ block: LandingBlock, missions: LandingMission[] }>()

const TYPE_LABEL: Record<string, string> = { main_event: 'Hauptevent', off_duty: 'Offduty', drill: 'Manöver', training: 'Ausbildung' }
const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
function when(value: string | Date) {
  const d = new Date(value)
  return `${dayFmt.format(d).replace(',', '').toUpperCase()} · ${timeFmt.format(d)}`
}
const pct = (m: LandingMission) => (m.slots.total ? Math.round(m.slots.taken / m.slots.total * 100) : 0)
const shown = computed(() => props.missions.slice(0, Math.max(1, Number(props.block.f.count) || 3)))
const typeLabel = (t: string) => (TYPE_LABEL[t] ?? t).toUpperCase()
/* Mitglieder gehen zur Mission (Briefing & Slotten), alle anderen zur Gastansicht */
const { me } = useAuth()
const member = computed(() => me.value?.state === 'member')
const href = (m: LandingMission) => (member.value ? `/portal/missionen/${m.id}` : `/einsatz/${m.id}`)
const cta = computed(() => (member.value ? 'Zum Briefing & Slotten' : 'Einsatz ansehen'))
</script>

<template>
  <div>
    <div
      v-if="shown.length && block.variant === 'karten'"
      class="gap-5 grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))]"
      data-testid="missions"
    >
      <EuCard
        v-for="m in shown"
        :key="m.id"
        as="article"
        class="flex flex-col"
      >
        <div class="border-b border-line flex items-center gap-2 justify-between py-4 px-5">
          <span class="flex flex-wrap gap-1.5"><span class="font-mono text-[11px] font-medium tracking-[0.1em] py-1 px-2 rounded-xs bg-accent text-bg">{{ typeLabel(m.type) }}</span><span
            v-for="d in m.dlcs"
            :key="d"
            class="font-mono text-warn-text text-[11px] font-medium tracking-[0.1em] py-0.75 px-1.75 rounded-xs border border-warn"
          >{{ d.toUpperCase() }} NÖTIG</span></span>
          <span class="font-mono text-ink-soft text-[13px] whitespace-nowrap">{{ when(m.startsAt) }}</span>
        </div>
        <div class="flex flex-col gap-4 p-5 grow">
          <h3 class="font-display font-bold uppercase m-0 text-[28px] leading-[1.05]">
            {{ m.title }}
          </h3>
          <dl class="text-[14px] m-0 grid grid-cols-[120px_1fr] gap-y-1.5 gap-x-3">
            <dt class="text-ink-dim">
              Karte
            </dt><dd class="m-0">
              {{ m.map || '–' }}
            </dd>
            <dt class="text-ink-dim">
              Hauptzeus
            </dt><dd class="m-0">
              {{ m.zeus ?? '–' }}
            </dd>
            <dt class="text-ink-dim">
              Missionsbauer
            </dt><dd class="m-0">
              {{ m.builder ?? '–' }}
            </dd>
          </dl>
          <EuProgress
            class="mt-auto"
            label="Freigegebene Slots"
            :value="`${m.slots.taken} / ${m.slots.total} belegt`"
            :percent="pct(m)"
          />
          <EuButton
            variant="accent"
            class="flex"
            :to="href(m)"
          >
            {{ cta }}
          </EuButton>
        </div>
      </EuCard>
    </div>
    <ul
      v-else-if="shown.length"
      class="m-0 flex list-none flex-col gap-px overflow-hidden rounded-md border border-line bg-line p-0"
      data-testid="missions"
    >
      <li
        v-for="m in shown"
        :key="m.id"
      >
        <article class="flex flex-wrap items-center gap-x-5 gap-y-2 bg-surface-200 px-5 py-4">
          <span class="font-mono text-[11px] font-medium tracking-[0.1em] py-1 px-2 rounded-xs bg-accent text-bg">{{ typeLabel(m.type) }}</span>
          <h3 class="m-0 min-w-[200px] flex-1 font-display text-[22px] font-bold uppercase leading-[1.1]">
            {{ m.title }}
          </h3>
          <span class="font-mono text-[13px] text-ink-soft">{{ when(m.startsAt) }}</span>
          <span class="text-[13px] text-ink-muted">{{ m.map || '–' }} · {{ m.slots.taken }} / {{ m.slots.total }} belegt</span>
          <EuButton
            variant="accent"
            size="s"
            :to="href(m)"
          >
            {{ cta }}
          </EuButton>
        </article>
      </li>
    </ul>
    <p
      v-else
      class="m-0 rounded-md border border-line bg-surface-200 p-6 text-ink-soft whitespace-pre-line"
      data-testid="missions-empty"
    >
      {{ block.f.empty || 'Gerade ist keine Mission veröffentlicht.' }}
    </p>
  </div>
</template>

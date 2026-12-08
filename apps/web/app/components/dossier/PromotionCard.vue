<script setup lang="ts">
/*
 * Karte „Beförderung“ im Reiter Übersicht (DO-04, ZR-07, ZR-11): nächster Rang, Status-Chip,
 * frühestes und reguläres Datum, je messbarer Anforderung ein Balken (Demo `pr.promo`).
 */
import type { DossierData } from '~/types/dossier'
import { fmtDay } from '~/utils/format'

const props = defineProps<{ promotion: DossierData['promotion'] }>()

type ChipVariant = 'ok' | 'pending' | 'muted' | 'dim'
const CHIP: Record<string, ChipVariant> = { faellig: 'ok', ernennung: 'pending', pruefen: 'pending', bald: 'muted', arbeit: 'dim', ende: 'dim' }
const p = computed(() => props.promotion)
const de = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
const reqs = computed(() => (p.value?.reqs ?? []).filter(q => !q.manual && q.need != null).map(q => ({
  label: q.label,
  value: `${q.have == null ? '—' : q.unit === 'h' ? `${de(q.have)} h` : q.have} / ${de(q.need!)}${q.unit === 'h' ? ' h' : q.unit === 'n' ? ' Events' : ' Tage'}`,
  percent: q.need ? Math.min(100, Math.round(((q.have ?? 0) / q.need) * 100)) : 100,
  met: q.met,
})))
const extra = computed(() => (p.value?.reqs ?? []).filter(q => q.manual || q.need == null))
</script>

<template>
  <EuCard
    aria-label="Beförderung"
    data-testid="promotion-card"
  >
    <EuCardHead>
      <EuLabel>BEFÖRDERUNG</EuLabel>
      <EuChip
        v-if="p"
        size="s"
        :variant="CHIP[p.status] ?? 'dim'"
        data-testid="promotion-chip"
      >
        {{ p.chip }}
      </EuChip>
    </EuCardHead>
    <div class="flex flex-col gap-3.5 px-5 py-4">
      <p class="m-0 text-[14px]">
        <template v-if="p?.next">
          Nächster Rang: {{ p.next }}<template v-if="p.appointment">
            (Ernennung)
          </template>
        </template>
        <template v-else>
          Kein weiterer Rang in dieser Laufbahn.
        </template>
      </p>
      <p class="m-0 text-[12px] text-ink-muted">
        Rangtabelle {{ p?.track ?? '—' }}<template v-if="p?.next">
          · frühestens {{ p.earliest ? fmtDay(p.earliest) : '—' }} · regulär {{ p.regular ? fmtDay(p.regular) : '—' }}
        </template>
      </p>
      <EuProgress
        v-for="q in reqs"
        :key="q.label"
        :label="q.label"
        :value="q.value"
        :percent="q.percent"
        :open="!q.met"
      />
      <p
        v-for="q in extra"
        :key="q.short"
        class="m-0 text-[13px] text-warn-text"
      >
        {{ q.label }}
      </p>
    </div>
  </EuCard>
</template>

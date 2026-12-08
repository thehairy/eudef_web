<script setup lang="ts">
/*
 * 03.3 Beförderungen (Wunsch 06.12.2026), aufgebaut wie der Reiter „Beförderungen“ der alten Demo:
 * Kacheln als Filter, darüber offene AAR-Vorschläge und Vormerkungen, darunter der Stand aller Mitglieder
 * mit Anforderungen, was noch fehlt, frühestem und regulärem Datum. „Vormerken“ = Ja (wie in der Verwaltung
 * des Profils), „Ablehnen“ = Nein mit Pflicht-Begründung, sichtbar bis zur nächsten Beförderung.
 */
import { DEFAULT_PROMOTION_AREA_LABELS, promotionReqTags } from '@eudef/domain'
import { apiError, fmtDay } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Beförderungen · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/promotions/overview')
type Row = NonNullable<typeof data.value>['rows'][number]
/* Kürzel und Namen der Bereiche aus 06.2 */
const L = computed(() => data.value?.labels ?? DEFAULT_PROMOTION_AREA_LABELS)
const tags = computed(() => promotionReqTags(L.value))

const ACTIONABLE = ['faellig', 'ernennung', 'pruefen']
const PRIO: Record<string, number> = { faellig: 0, ernennung: 1, pruefen: 2, bald: 3, arbeit: 4, ende: 5 }
type ChipVariant = 'ok' | 'pending' | 'muted' | 'dim' | 'danger'
const CHIP: Record<string, ChipVariant> = { faellig: 'ok', ernennung: 'pending', pruefen: 'pending', bald: 'muted', arbeit: 'dim', ende: 'dim' }

type FilterKey = 'act' | 'plan' | 'bald' | 'arbeit' | 'rej' | 'all'
const FILTERS: { key: FilterKey, label: string, sub: string, test: (r: Row) => boolean }[] = [
  { key: 'act', label: 'HANDLUNGSBEDARF', sub: 'fällig, prüfen oder Ernennung', test: r => ACTIONABLE.includes(r.status) && !r.plan && !r.rejection },
  { key: 'plan', label: 'VORGEMERKT', sub: 'Zeus spricht sie aus', test: r => !!r.plan },
  { key: 'bald', label: 'BALD MÖGLICH', sub: 'nur Wartezeit offen', test: r => r.status === 'bald' && !r.plan && !r.rejection },
  { key: 'arbeit', label: 'IN ARBEIT', sub: 'Stunden fehlen noch', test: r => r.status === 'arbeit' && !r.plan && !r.rejection },
  { key: 'rej', label: 'ABGELEHNT', sub: 'mit Begründung', test: r => !!r.rejection },
  { key: 'all', label: 'ALLE MITGLIEDER', sub: 'inkl. Endrang', test: () => true },
]

const route = useRoute()
const router = useRouter()
const filter = computed<FilterKey>(() => (FILTERS.some(f => f.key === route.query.filter) ? route.query.filter as FilterKey : 'act'))
function pick(key: FilterKey) {
  router.replace({ query: { ...route.query, filter: key === 'act' ? undefined : key } })
}
const query = ref('')
const rows = computed(() => data.value?.rows ?? [])
const counts = computed(() => Object.fromEntries(FILTERS.map(f => [f.key, rows.value.filter(f.test).length])) as Record<FilterKey, number>)
const shown = computed(() => {
  const f = FILTERS.find(x => x.key === filter.value)!
  const q = query.value.trim().toLowerCase()
  return rows.value
    .filter(f.test)
    .filter(r => !q || [r.callsign, r.rank?.name, r.next?.name, r.career, r.orgUnit?.name].some(v => v?.toLowerCase().includes(q)))
    .sort((a, b) => (PRIO[a.status] ?? 9) - (PRIO[b.status] ?? 9) || a.callsign.localeCompare(b.callsign, 'de'))
})

const canDecide = computed(() => !!data.value?.can.decide)
const canAct = (r: Row) => canDecide.value && !!r.next && ACTIONABLE.includes(r.status) && !r.plan && !r.rejection
const canWithdraw = (r: Row) => canDecide.value && !!r.plan && (r.plan.kind === 'regular' || !!data.value?.can.direct)

/* Ablehnen: Begründung in einer Zeile unter der Person */
const rejecting = ref<number | null>(null)
const reason = ref('')
function startReject(r: Row) {
  rejecting.value = r.id
  reason.value = ''
}

const busy = ref<number | null>(null)
async function act(r: Row, body: Record<string, unknown>) {
  busy.value = r.id
  try {
    const res = await $fetch<{ text: string }>(`/api/promotions/overview/${r.id}`, { method: 'POST', body })
    toast.add({ title: res.text, color: 'success' })
    rejecting.value = null
    await Promise.all([refresh(), refreshNuxtData('dash-promotions')])
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
function reject(r: Row) {
  if (!reason.value.trim()) {
    toast.add({ title: 'Bitte eine Begründung angeben.', color: 'error' })
    return
  }
  act(r, { action: 'reject', reason: reason.value })
}
</script>

<template>
  <PortalPage
    title="Beförderungen"
    crumb="03.3 MITGLIEDER"
  >
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Keine Berechtigung.
    </EuCard>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
      data-testid="promotion-overview"
    >
      <EuStats min="160px">
        <EuStat
          v-for="f in FILTERS"
          :key="f.key"
          as="button"
          type="button"
          :label="f.label"
          :value="counts[f.key]"
          :sub="f.sub"
          :aria-pressed="filter === f.key"
          :data-testid="`promo-filter-${f.key}`"
          class="cursor-pointer border-0 text-left text-ink hover:bg-surface-300 aria-pressed:bg-surface-300 aria-pressed:shadow-[inset_0_-2px_0_var(--accent)]"
          @click="pick(f.key)"
        />
      </EuStats>

      <PromotionDashboardPanels />

      <EuNotice v-if="!canDecide">
        Vormerken und ablehnen kann nur, wer „Beförderungsübersicht: vormerken &amp; ablehnen“ oder „Ränge ändern“ hat. Du siehst den Stand aller Mitglieder.
      </EuNotice>

      <div class="flex flex-wrap items-center justify-end gap-2.5">
        <label class="flex items-center gap-2 text-[13px] text-ink-muted">Suchen
          <EuInput
            v-model="query"
            type="search"
            placeholder="Name, Rang, Laufbahn oder OE"
            class="w-[260px] px-3"
            data-testid="promo-search"
          />
        </label>
      </div>

      <!-- relative: die sr-only-Spaltenüberschrift darf das Dokument nicht verbreitern (Handy) -->
      <EuCard
        class="relative overflow-x-auto"
        aria-label="Beförderungsstand"
        data-testid="promo-table"
      >
        <template #head>
          <EuLabel>BEFÖRDERUNGSSTAND</EuLabel>
        </template>
        <template #aside>
          <span class="font-mono text-[12px] text-ink-muted">{{ shown.length }} von {{ rows.length }}</span>
        </template>
        <table class="w-full min-w-[1120px] border-collapse text-[14px]">
          <thead>
            <tr class="text-left font-mono text-[11px] tracking-[0.08em] text-ink-dim">
              <th
                v-for="h in ['NAME', 'LAUFBAHN', 'RANG → NÄCHSTER', 'ANFORDERUNGEN · FEHLT', 'FRÜHESTENS · REGULÄR', 'STATUS']"
                :key="h"
                scope="col"
                class="px-3 py-3 font-medium first:pl-5"
              >
                {{ h }}
              </th>
              <th
                scope="col"
                class="py-3 pl-3 pr-5"
              >
                <span class="sr-only">Entscheidung</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <template
              v-for="r in shown"
              :key="r.id"
            >
              <tr
                class="border-t border-line align-top"
                data-testid="promo-row"
                :data-member="r.callsign"
              >
                <td class="px-5 py-3">
                  <NuxtLink
                    :to="`/portal/mitglieder/${r.id}`"
                    class="inline-flex min-h-7 items-center font-semibold text-ink underline decoration-line-strong underline-offset-4"
                  >{{ r.callsign }}</NuxtLink>
                  <div
                    v-if="r.orgUnit"
                    class="mt-1"
                  >
                    <OeTag :unit="r.orgUnit" />
                  </div>
                </td>
                <td class="px-3 py-3 text-[13px] text-ink-muted">
                  {{ r.track }}
                </td>
                <td class="px-3 py-3">
                  <EuRankBadge :rank="r.rank" />
                  <div
                    v-if="r.next"
                    class="mt-1 flex items-center gap-2 text-accent-text"
                  >
                    <EuGlyph name="arrow-right" />
                    <EuRankBadge :rank="r.next" />
                    <span
                      v-if="r.appointment"
                      class="text-[12px] text-ink-muted"
                    >(Ernennung)</span>
                  </div>
                  <div
                    v-else
                    class="mt-1 text-[13px] text-ink-dim"
                  >
                    Endrang
                  </div>
                </td>
                <td class="px-3 py-2.5">
                  <span class="flex max-w-[400px] flex-wrap gap-1">
                    <EuChip
                      v-for="q in r.reqs"
                      :key="q.short"
                      size="s"
                      class="normal-case"
                      :variant="q.manual ? 'pending' : q.met ? 'ok' : 'muted'"
                      :title="q.label"
                    >{{ q.short }}</EuChip>
                  </span>
                  <p
                    v-if="r.missing.length"
                    class="m-0 mt-1.5 text-[12px] text-ink-muted"
                    data-testid="promo-missing"
                  >
                    Fehlt: {{ r.missing.join(' · ') }}
                  </p>
                </td>
                <td class="whitespace-nowrap px-3 py-3 font-mono text-[12px] text-ink-soft">
                  {{ r.next && r.earliest ? fmtDay(r.earliest) : '—' }}<br>
                  <span class="text-ink-dim">{{ r.next && r.regular ? `regulär ${fmtDay(r.regular)}` : '' }}</span>
                </td>
                <td class="px-3 py-3">
                  <span class="flex flex-col items-start gap-1">
                    <EuChip
                      size="s"
                      :variant="CHIP[r.status] ?? 'dim'"
                    >{{ r.chip }}</EuChip>
                    <EuChip
                      v-if="r.plan"
                      size="s"
                      variant="ok"
                      class="border-dashed border-accent"
                      data-testid="promo-planned"
                    >VORGEMERKT</EuChip>
                    <EuChip
                      v-if="r.rejection"
                      size="s"
                      variant="danger"
                      data-testid="promo-rejected"
                    >ABGELEHNT</EuChip>
                    <NuxtLink
                      v-if="r.aarRequest?.operationId"
                      :to="`/portal/einsaetze/${r.aarRequest.operationId}`"
                      class="text-[12px] text-gold-text"
                    >AAR-Vorschlag offen</NuxtLink>
                  </span>
                  <p
                    v-if="r.plan"
                    class="m-0 mt-1 text-[12px] text-ink-muted"
                  >
                    {{ r.plan.to }} · von {{ r.plan.by }} am {{ r.plan.created }}
                  </p>
                  <p
                    v-if="r.rejection"
                    class="m-0 mt-1 max-w-[260px] text-[12px] text-ink-muted"
                    data-testid="promo-rejection-text"
                  >
                    von {{ r.rejection.by }} am {{ r.rejection.at }}: {{ r.rejection.reason }}
                  </p>
                </td>
                <td class="py-2 pl-3 pr-5 text-right">
                  <span class="inline-flex flex-wrap justify-end gap-1.5">
                    <template v-if="canAct(r)">
                      <EuButton
                        size="s"
                        variant="primary"
                        :disabled="busy === r.id"
                        title="Der Zeus spricht sie bei einer Mission aus"
                        data-testid="promo-plan"
                        @click="act(r, { action: 'plan' })"
                      >{{ r.appointment ? 'Ernennung vormerken' : 'Vormerken' }}</EuButton>
                      <EuButton
                        size="s"
                        variant="danger"
                        :disabled="busy === r.id"
                        data-testid="promo-reject"
                        @click="startReject(r)"
                      >Ablehnen</EuButton>
                    </template>
                    <EuButton
                      v-if="canWithdraw(r)"
                      size="s"
                      variant="danger"
                      :disabled="busy === r.id"
                      data-testid="promo-withdraw"
                      @click="act(r, { action: 'withdraw', planId: r.plan!.id })"
                    >Zurückziehen</EuButton>
                    <EuButton
                      v-if="canDecide && r.rejection"
                      size="s"
                      :disabled="busy === r.id"
                      data-testid="promo-clear"
                      @click="act(r, { action: 'clear' })"
                    >Ablehnung aufheben</EuButton>
                  </span>
                </td>
              </tr>
              <tr
                v-if="rejecting === r.id"
                class="bg-surface-100"
              >
                <td
                  colspan="7"
                  class="px-5 py-3"
                >
                  <form
                    class="flex flex-wrap items-center gap-2"
                    @submit.prevent="reject(r)"
                  >
                    <label
                      :for="`reject-${r.id}`"
                      class="text-[13px] text-ink-muted"
                    >Begründung (Pflicht)</label>
                    <EuInput
                      :id="`reject-${r.id}`"
                      v-model="reason"
                      maxlength="512"
                      placeholder="z. B. Führungsverhalten noch nicht ausreichend"
                      class="min-w-[320px] flex-1 px-3"
                      data-testid="promo-reject-reason"
                    />
                    <EuButton
                      type="submit"
                      size="s"
                      variant="danger"
                      :disabled="busy === r.id"
                      data-testid="promo-reject-confirm"
                    >
                      Ablehnen
                    </EuButton>
                    <EuButton
                      size="s"
                      @click="rejecting = null"
                    >
                      Abbrechen
                    </EuButton>
                  </form>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
        <p
          v-if="!shown.length"
          class="m-0 px-5 py-4 text-ink-dim"
        >
          Keine Mitglieder in dieser Auswahl.
        </p>
      </EuCard>
      <p class="m-0 text-[13px] text-ink-dim">
        Kürzel: <span class="font-mono">{{ tags.step }}</span> {{ L.ki.name }} seit letzter Beförderung · <span class="font-mono">{{ tags.total }}</span> {{ L.ki.name }} gesamt ·
        <span class="font-mono">{{ tags.lead }} / {{ tags.platoonLead }} / {{ tags.missionSupport }}</span> Stunden {{ L.lead.name }}, {{ L.platoonLead.name }}, {{ L.missionSupport.name }} · <span class="font-mono">T</span> Tage seit letzter Beförderung.
        Grün = erfüllt, grau = offen, gelb = von Hand prüfen. Eine Ablehnung gilt bis zur nächsten Beförderung oder bis jemand sie aufhebt.
        Außer der Reihe befördern oder degradieren geht weiter über die Verwaltung im Profil.
      </p>
    </div>
  </PortalPage>
</template>

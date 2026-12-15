<script setup lang="ts">
import {
  CREDIT_EVENT_TYPES, CREDIT_SWITCHES, type CreditsConfig, type CreditSwitch, type CreditsSettings, creditSourceLabel, EVENT_TYPES, type EventType,
  operationCredits, RANK_BONUS_BASES, type RankBonusBase, rankBonusAmount, rankBonusPct,
} from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

/*
 * Adminpanel › Shop › Credits, Reiter Regeln (nur Superuser): Hauptschalter, Währungsname, Konto ab Rang und alle Regeln.
 * Geänderte Regeln legen beim Speichern einen neuen Stand an; Einsätze rechnen mit dem Stand, mit dem sie zuerst
 * abgerechnet wurden (eine AAR-Änderung bucht trotzdem die Differenz nach).
 */
const props = defineProps<{
  settings: CreditsSettings
  minRank: { id: number, name: string } | null
  ranks: { id: number, name: string, track: string, key: number }[]
  roles: { id: number, name: string }[]
}>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}
const cfg = ref<CreditsConfig>(clone(props.settings.config))
const head = reactive({ currency: props.settings.currency, minRankId: props.settings.minRankId ? String(props.settings.minRankId) : '' })
watch(() => props.settings, (s) => {
  cfg.value = clone(s.config)
  head.currency = s.currency
  head.minRankId = s.minRankId ? String(s.minRankId) : ''
})
const dirty = computed(() => JSON.stringify(cfg.value) !== JSON.stringify(props.settings.config)
  || head.currency.trim() !== props.settings.currency || (head.minRankId ? Number(head.minRankId) : null) !== props.settings.minRankId)

const SWITCH_HINT: Record<CreditSwitch, string> = {
  participation: 'gewertete AAR-Stunden × Satz',
  event: 'Aufschlag eines globalen Events',
  role: 'Liste unten',
  streak: 'N Einsätze in Folge',
  milestone: 'Regeln unter Meilensteine',
  promotion: 'Einmalbetrag beim Erreichen eines Rangs',
  rankBonus: 'dauerhaft % ab Rang',
  aar: 'AAR geschrieben',
  feedback: 'Feedbackbogen abgegeben',
  review: 'Anwärter bewertet',
  slot: 'Vormerkung beim Einslotten, fällig bei unentschuldigtem Fehlen',
}
const typeLabel = (t: EventType) => EVENT_TYPES.find(x => x.key === t)?.label ?? t
const num = (v: unknown) => {
  const n = Number(String(v).replace(',', '.'))
  return Number.isFinite(n) ? Math.round(n) : 0
}

function addBonus() {
  cfg.value.roleBonus.push({ kind: 'role', roleId: props.roles[0]?.id ?? null, mode: 'pct', value: 10 })
}
function addEvent() {
  const d = new Date().toISOString().slice(0, 10)
  cfg.value.events.push({ id: `ev${Date.now().toString(36)}`, title: '', from: d, to: d, factor: 200, types: [] })
}
function toggleType(list: EventType[], t: EventType) {
  const i = list.indexOf(t)
  if (i >= 0) list.splice(i, 1)
  else list.push(t)
}
const rankAmount = (id: number) => cfg.value.promotion.ranks[String(id)]
function setRankAmount(id: number, v: string) {
  const k = String(id)
  if (v.trim() === '') delete cfg.value.promotion.ranks[k]
  else cfg.value.promotion.ranks[k] = Math.max(0, num(v))
}

/* Dauerhafter Rang-Zuschlag (WUN-70): Stufen „ab Rang“, sortiert nach Rangfolge; ohne Schalter shop.rankbonus ausgeblendet */
const rankBonusOn = useFeature('shop.rankbonus')
const switches = computed(() => CREDIT_SWITCHES.filter(k => k !== 'rankBonus' || rankBonusOn.value))
const keyOfRank = (id: number) => props.ranks.find(r => r.id === id)?.key
const bonus = computed(() => cfg.value.promotion.bonus)
const sortedSteps = computed(() => bonus.value.steps.map((st, i) => ({ st, i, key: keyOfRank(st.rankId) ?? -1 })).sort((a, z) => a.key - z.key))
/** Bereich einer Stufe: von ihrem Rang bis vor die nächste Stufe */
function stepRange(pos: number) {
  const cur = sortedSteps.value[pos]!
  const next = sortedSteps.value[pos + 1]
  const from = props.ranks.findIndex(r => r.id === cur.st.rankId)
  if (from < 0) return ''
  const to = next ? props.ranks.findIndex(r => r.id === next.st.rankId) - 1 : props.ranks.length - 1
  const a = props.ranks[from]!
  if (bonus.value.stack === 'sum') return `ab ${a.name} · ${a.track} zusätzlich`
  if (to <= from) return `gilt für ${a.name} · ${a.track}`
  return `gilt für ${a.name} bis ${props.ranks[to]!.name} (${to - from + 1} Ränge)`
}
function addStep() {
  const used = new Set(bonus.value.steps.map(st => st.rankId))
  const top = sortedSteps.value.length ? props.ranks.findIndex(r => r.id === sortedSteps.value[sortedSteps.value.length - 1]!.st.rankId) : 6
  const free = props.ranks.slice(Math.max(0, top + 3)).find(r => !used.has(r.id)) ?? props.ranks.find(r => !used.has(r.id))
  if (free) bonus.value.steps.push({ rankId: free.id, pct: 5 })
}
const BONUS_BASE: Record<RankBonusBase, [string, string]> = {
  participation: ['Teilnahme', 'Stunden × Satz'],
  event: ['Globales Event', 'den Event-Aufschlag'],
  role: ['Rollen-Zusatz', 'Missionsbauer, Zeus, Rollen'],
  streak: ['Serie', 'Serien-Bonus'],
  amounts: ['Feste Beträge', 'AAR, Feedbackbogen, Bewertung'],
  milestone: ['Meilensteine', 'Meilenstein-Regeln'],
}
/** „Zusammen mit einem globalen Event“ ist derselbe Haken wie „Globales Event“ */
const eventMode = computed({
  get: () => (bonus.value.applies.event ? 'mul' : 'add'),
  set: (v: string) => { bonus.value.applies.event = v === 'mul' },
})

/* Vorschau: ein Einsatz mit den Regeln, wie sie gerade im Formular stehen */
const pv = reactive({ rankId: '', type: 'main_event' as EventType, hours: '3', event: false, builder: false })
watch(() => props.ranks, (list) => {
  if (!pv.rankId && list.length) pv.rankId = String((list[8] ?? list[0])!.id)
}, { immediate: true })
const preview = computed(() => {
  const c: CreditsConfig = {
    ...cfg.value,
    sources: { ...cfg.value.sources, rankBonus: true },
    rates: Object.fromEntries(CREDIT_EVENT_TYPES.map(t => [t, num(cfg.value.rates[t])])) as Record<EventType, number>,
    roleBonus: cfg.value.roleBonus.map(b => ({ ...b, value: num(b.value) })),
    events: pv.event ? [{ id: 'pv', title: 'Jahrestag', from: '2000-01-01', to: '2999-12-31', factor: 200, types: [] }] : [],
    promotion: { ...cfg.value.promotion, bonus: { ...bonus.value, steps: bonus.value.steps.map(st => ({ rankId: st.rankId, pct: num(st.pct) })) } },
  }
  const hours = Math.max(0, Number(pv.hours.replace(',', '.')) || 0)
  const parts = operationCredits({ ...c, types: { ...c.types, [pv.type]: true } }, {
    type: pv.type, day: '2026-01-01', participated: true, hours, offDutyOff: false, roleId: null, builder: pv.builder, zeus: false,
  })
  const label = { participation: 'Teilnahme', event: 'Globales Event', role: 'Rollen-Zusatz' } as const
  const lines: { label: string, note: string, amount: number, bonus: boolean }[] = parts.map(p => ({ label: label[p.source], note: p.note, amount: p.amount, bonus: false }))
  const rank = props.ranks.find(r => String(r.id) === pv.rankId)
  const { pct } = rankBonusPct(c, rank?.key, keyOfRank)
  const amounts = Object.fromEntries(parts.map(p => [p.source, p.amount]))
  const { base, amount } = rankBonusAmount(c, pct, amounts)
  if (amount && rank) {
    const on = RANK_BONUS_BASES.filter(k => c.promotion.bonus.applies[k] && parts.some(p => p.source === k)).map(k => (k === 'event' ? 'Event' : BONUS_BASE[k][0]))
    lines.push({ label: 'Rang-Zuschlag', note: `${rank.name} +${pct} % auf ${on.join(' + ')} (${base})`, amount, bonus: true })
  }
  return { lines, sum: lines.reduce((a, l) => a + l.amount, 0), pct }
})

const busy = ref('')
async function save(extra: { enabled?: boolean } = {}) {
  busy.value = extra.enabled === undefined ? 'save' : 'toggle'
  try {
    await $fetch('/api/admin/credits/settings', {
      method: 'PATCH',
      body: {
        ...extra,
        currency: head.currency.trim() || 'Credits',
        minRankId: head.minRankId ? Number(head.minRankId) : null,
        config: {
          ...cfg.value,
          rates: Object.fromEntries(CREDIT_EVENT_TYPES.map(t => [t, num(cfg.value.rates[t])])),
          slotFee: Object.fromEntries(CREDIT_EVENT_TYPES.map(t => [t, num(cfg.value.slotFee[t])])),
          streak: Object.fromEntries(CREDIT_EVENT_TYPES.map(t => [t, { n: num(cfg.value.streak[t].n), amount: num(cfg.value.streak[t].amount) }])),
          roleBonus: cfg.value.roleBonus.map(b => ({ ...b, roleId: b.kind === 'role' ? Number(b.roleId) : null, value: num(b.value) })),
          promotion: {
            default: num(cfg.value.promotion.default),
            ranks: cfg.value.promotion.ranks,
            bonus: { ...bonus.value, steps: bonus.value.steps.map(st => ({ rankId: Number(st.rankId), pct: num(st.pct) })) },
          },
          amounts: { aar: num(cfg.value.amounts.aar), feedback: num(cfg.value.amounts.feedback), review: num(cfg.value.amounts.review) },
          events: cfg.value.events.map(e => ({ ...e, title: e.title.trim(), factor: num(e.factor) })),
        },
      },
    })
    toast.add({ title: extra.enabled === undefined ? 'Gespeichert.' : extra.enabled ? 'Credits sind an.' : 'Credits sind aus.', color: 'success' })
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = ''
  }
}

const run = ref<null | { opened: number, operations: number, entries: number, sum: number, slotCharged: number, holdsPlaced: number, holdsReleased: number, milestones: number }>(null)
async function runNow() {
  busy.value = 'run'
  try {
    run.value = await $fetch('/api/admin/credits/run', { method: 'POST' })
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = ''
  }
}
</script>

<template>
  <div class="flex max-w-[1100px] flex-col gap-5">
    <EuCard>
      <EuCardHead>
        <EuLabel>HAUPTSCHALTER</EuLabel>
        <EuChip
          :variant="settings.enabled ? 'ok' : 'muted'"
          data-testid="credits-state"
        >
          {{ settings.enabled ? 'An' : 'Aus' }}
        </EuChip>
      </EuCardHead>
      <div class="flex flex-col gap-3 px-5 py-4 text-[14px]">
        <p class="m-0 text-ink-soft">
          <template v-if="settings.enabled">
            Credits werden gebucht, seit {{ fmtWhen(settings.since) }}. Einsätze davor zählen nicht. Regelstand {{ settings.rev }}.
          </template>
          <template v-else-if="settings.since">
            Ausgeschaltet. Beim Wiedereinschalten bleibt der Start {{ fmtWhen(settings.since) }}; ausgelassene Einsätze werden dann nachgebucht.
          </template>
          <template v-else>
            Noch nie eingeschaltet. Mit dem Einschalten beginnt die Zählung: Alle starten bei 0, nichts wird rückwirkend gutgeschrieben.
          </template>
          Wer Kontostand und Kontoauszug sieht, regelt der Feature-Schalter „Punkteshop: Credits“ im Entwicklerportal.
        </p>
        <div class="flex flex-wrap gap-2">
          <EuButton
            :variant="settings.enabled ? 'secondary' : 'primary'"
            :disabled="!!busy"
            data-testid="credits-toggle"
            @click="save({ enabled: !settings.enabled })"
          >
            {{ settings.enabled ? 'Ausschalten' : 'Einschalten' }}
          </EuButton>
          <EuButton
            :disabled="!settings.enabled || !!busy"
            data-testid="credits-run"
            @click="runNow"
          >
            Jetzt abrechnen
          </EuButton>
        </div>
        <p
          v-if="run"
          class="m-0 text-[13px] text-ink-muted"
          data-testid="credits-run-result"
        >
          {{ run.operations }} Einsätze geprüft, {{ run.entries }} Buchungen ({{ run.sum >= 0 ? '+' : '' }}{{ run.sum }}), {{ run.opened }} Konten eröffnet,
          Slot-Pfand {{ run.holdsPlaced }}× vorgemerkt, {{ run.holdsReleased }}× zurück, {{ run.slotCharged }}× einbehalten, {{ run.milestones }} Meilensteine ausgezahlt.
        </p>
      </div>
    </EuCard>

    <EuCard>
      <EuCardHead><EuLabel>ALLGEMEIN</EuLabel></EuCardHead>
      <div class="flex flex-wrap gap-4 px-5 py-4">
        <EuField
          label="Name der Währung"
          class="w-56"
        >
          <EuInput
            v-model="head.currency"
            maxlength="24"
            data-testid="credits-currency"
          />
        </EuField>
        <EuField
          label="Konto ab Rang"
          :hint="head.minRankId ? undefined : `Standard: ${minRank?.name ?? 'Jäger'}`"
          class="w-72"
        >
          <EuInput
            v-model="head.minRankId"
            as="select"
            data-testid="credits-min-rank"
          >
            <option value="">
              Standard (Jäger)
            </option>
            <option
              v-for="r in ranks"
              :key="r.id"
              :value="String(r.id)"
            >
              {{ r.name }} · {{ r.track }}
            </option>
          </EuInput>
        </EuField>
      </div>
    </EuCard>

    <EuCard>
      <EuCardHead><EuLabel>QUELLEN</EuLabel></EuCardHead>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-x-6 gap-y-2.5 px-5 py-4">
        <EuCheckLabel
          v-for="k in switches"
          :key="k"
          v-model="cfg.sources[k]"
          :data-testid="`credits-source-${k}`"
        >
          <span><b class="font-semibold text-ink">{{ creditSourceLabel(k) }}</b> <span class="text-ink-muted">· {{ SWITCH_HINT[k] }}</span></span>
        </EuCheckLabel>
      </div>
    </EuCard>

    <EuCard>
      <EuCardHead><EuLabel>JE EVENTTYP</EuLabel></EuCardHead>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-[13px]">
          <thead>
            <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
              <th class="px-5 py-2.5 font-medium">
                Eventtyp
              </th>
              <th class="px-3 py-2.5 font-medium">
                Satz je Stunde
              </th>
              <th class="px-3 py-2.5 font-medium">
                Serie: Einsätze
              </th>
              <th class="px-3 py-2.5 font-medium">
                Serie: Betrag
              </th>
              <th class="px-5 py-2.5 font-medium">
                Slot-Pfand
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="t in CREDIT_EVENT_TYPES"
              :key="t"
              class="border-t border-line"
            >
              <td class="px-5 py-2">
                <EuCheckLabel
                  v-model="cfg.types[t]"
                  :data-testid="`credits-type-${t}`"
                >
                  {{ typeLabel(t) }}
                </EuCheckLabel>
              </td>
              <td class="px-3 py-2">
                <EuInput
                  v-model="cfg.rates[t]"
                  size="s"
                  inputmode="numeric"
                  class="w-20"
                  :data-testid="`credits-rate-${t}`"
                />
              </td>
              <td class="px-3 py-2">
                <EuInput
                  v-model="cfg.streak[t].n"
                  size="s"
                  inputmode="numeric"
                  class="w-20"
                  title="0 = keine Serie"
                />
              </td>
              <td class="px-3 py-2">
                <EuInput
                  v-model="cfg.streak[t].amount"
                  size="s"
                  inputmode="numeric"
                  class="w-20"
                />
              </td>
              <td class="px-5 py-2">
                <EuInput
                  v-model="cfg.slotFee[t]"
                  size="s"
                  inputmode="numeric"
                  class="w-20"
                  :data-testid="`credits-fee-${t}`"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="m-0 border-t border-line px-5 py-3 text-[13px] text-ink-muted">
        Teilnahme: gewertete Stunden aus dem AAR (nach Zeitstaffel) × Satz, kaufmännisch gerundet je Einsatz. Offduty zählt nur mit „Offduty-Zeiten werten“.
        Serie: Unentschuldigtes Fehlen setzt zurück, entschuldigtes pausiert; 0 Einsätze = aus. Slot-Pfand: beim Einslotten vorgemerkt (auch bei 0 {{ settings.currency }}),
        zurück bei Teilnahme, entschuldigtem Fehlen oder rechtzeitigem Ausslotten; einbehalten bei unentschuldigtem Fehlen, auch ins Minus.
      </p>
    </EuCard>

    <EuCard>
      <EuCardHead>
        <EuLabel>ROLLEN-ZUSATZ</EuLabel>
        <EuButton
          size="s"
          data-testid="credits-bonus-add"
          @click="addBonus"
        >
          Hinzufügen
        </EuButton>
      </EuCardHead>
      <p
        v-if="!cfg.roleBonus.length"
        class="m-0 px-5 py-4 text-[14px] text-ink-muted"
      >
        Keine Zusätze.
      </p>
      <ul
        v-else
        class="m-0 list-none p-0"
      >
        <li
          v-for="(b, i) in cfg.roleBonus"
          :key="i"
          class="flex flex-wrap items-end gap-3 px-5 py-3"
          :class="i ? 'border-t border-line' : ''"
          data-testid="credits-bonus"
        >
          <EuField
            label="Für"
            size="s"
          >
            <EuInput
              v-model="b.kind"
              as="select"
              size="s"
            >
              <option value="role">
                Slot-Rolle
              </option>
              <option value="builder">
                Missionsbauer
              </option>
              <option value="zeus">
                Zeus
              </option>
            </EuInput>
          </EuField>
          <EuField
            v-if="b.kind === 'role'"
            label="Rolle"
            size="s"
            class="min-w-52"
          >
            <EuInput
              v-model="b.roleId"
              as="select"
              size="s"
            >
              <option
                v-for="r in roles"
                :key="r.id"
                :value="r.id"
              >
                {{ r.name }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="Art"
            size="s"
          >
            <EuInput
              v-model="b.mode"
              as="select"
              size="s"
            >
              <option value="pct">
                % auf die Teilnahme
              </option>
              <option value="fixed">
                fester Betrag
              </option>
            </EuInput>
          </EuField>
          <EuField
            :label="b.mode === 'pct' ? 'Prozent' : settings.currency"
            size="s"
          >
            <EuInput
              v-model="b.value"
              size="s"
              inputmode="numeric"
              class="w-20"
            />
          </EuField>
          <EuButton
            size="s"
            variant="ghost"
            @click="cfg.roleBonus.splice(i, 1)"
          >
            Entfernen
          </EuButton>
        </li>
      </ul>
    </EuCard>

    <EuCard>
      <EuCardHead><EuLabel>FESTE BETRÄGE</EuLabel></EuCardHead>
      <div class="flex flex-wrap gap-4 px-5 py-4">
        <EuField
          label="AAR geschrieben"
          class="w-40"
        >
          <EuInput
            v-model="cfg.amounts.aar"
            inputmode="numeric"
          />
        </EuField>
        <EuField
          label="Feedbackbogen abgegeben"
          class="w-48"
        >
          <EuInput
            v-model="cfg.amounts.feedback"
            inputmode="numeric"
          />
        </EuField>
        <EuField
          label="Anwärter bewertet (je Bewertung)"
          class="w-56"
        >
          <EuInput
            v-model="cfg.amounts.review"
            inputmode="numeric"
          />
        </EuField>
      </div>
    </EuCard>

    <EuCard>
      <EuCardHead><EuLabel>BEFÖRDERUNG</EuLabel></EuCardHead>
      <div class="flex flex-col gap-3 px-5 py-4">
        <p
          v-if="rankBonusOn"
          class="m-0 mt-0.5 font-mono text-[11px] tracking-[0.12em] text-ink-dim"
        >
          1 · EINMALBETRAG <span class="font-sans tracking-normal">(wie bisher)</span>
        </p>
        <EuField
          label="Betrag je erreichtem Rang (Standard)"
          hint="Einmal je Rang und Person; die Rücknahme einer Degradierung zahlt nichts."
          class="w-80"
        >
          <EuInput
            v-model="cfg.promotion.default"
            inputmode="numeric"
            data-testid="credits-promo-default"
          />
        </EuField>
        <details>
          <summary class="cursor-pointer text-[13px] text-ink-muted">
            Betrag je Rang abweichend festlegen ({{ Object.keys(cfg.promotion.ranks).length }} abweichend)
          </summary>
          <div class="mt-3 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-2">
            <EuField
              v-for="r in ranks"
              :key="r.id"
              :label="`${r.name} · ${r.track}`"
              size="s"
            >
              <EuInput
                :value="rankAmount(r.id) ?? ''"
                size="s"
                inputmode="numeric"
                :placeholder="String(cfg.promotion.default)"
                @change="setRankAmount(r.id, ($event.target as HTMLInputElement).value)"
              />
            </EuField>
          </div>
        </details>
      </div>
      <div
        v-if="rankBonusOn"
        class="flex flex-col gap-3 border-t border-line px-5 pt-3.5 pb-4"
        data-testid="credits-rank-bonus"
      >
        <p class="m-0 flex flex-wrap items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-ink-dim">
          2 · DAUERHAFTER RANG-ZUSCHLAG <FeatureBeta flag="shop.rankbonus" />
        </p>
        <p class="m-0 text-[13px] text-ink-muted">
          Wer einen Rang hält, bekommt bei jedem Einsatz den Zuschlag seiner Stufe obendrauf – solange er den Rang hat. Maßgeblich ist der Rang am Tag des Einsatzes; eine spätere Beförderung ändert alte Einsätze nicht.
        </p>
        <div>
          <div class="flex items-center justify-between">
            <span class="text-[13px] text-ink">Stufen</span>
            <EuButton
              size="s"
              data-testid="credits-rank-bonus-add"
              :disabled="bonus.steps.length >= ranks.length"
              @click="addStep"
            >
              Stufe hinzufügen
            </EuButton>
          </div>
          <p
            v-if="!bonus.steps.length"
            class="m-0 py-3 text-[13px] text-ink-muted"
          >
            Keine Stufen. Ohne Stufe gibt es keinen Zuschlag.
          </p>
          <div
            v-for="(row, pos) in sortedSteps"
            :key="row.i"
            class="flex flex-wrap items-end gap-3 border-t border-line py-2.5"
            data-testid="credits-rank-bonus-step"
          >
            <EuField
              label="Ab Rang"
              class="w-72"
            >
              <EuInput
                :value="String(row.st.rankId)"
                as="select"
                data-testid="credits-rank-bonus-rank"
                @change="row.st.rankId = Number(($event.target as HTMLSelectElement).value)"
              >
                <option
                  v-for="r in ranks"
                  :key="r.id"
                  :value="String(r.id)"
                  :disabled="r.id !== row.st.rankId && bonus.steps.some(x => x.rankId === r.id)"
                >
                  {{ r.name }} · {{ r.track }}
                </option>
              </EuInput>
            </EuField>
            <EuField
              label="Zuschlag in %"
              class="w-30"
            >
              <EuInput
                v-model="row.st.pct"
                inputmode="numeric"
                data-testid="credits-rank-bonus-pct"
              />
            </EuField>
            <span class="min-w-[200px] flex-1 pb-3 text-[12px] text-ink-dim">{{ stepRange(pos) }}</span>
            <EuButton
              size="s"
              variant="ghost"
              class="mb-1"
              @click="bonus.steps.splice(row.i, 1)"
            >
              Entfernen
            </EuButton>
          </div>
        </div>
        <EuField
          label="Mehrere Stufen erreicht"
          class="w-[420px] max-w-full"
        >
          <EuInput
            v-model="bonus.stack"
            as="select"
            data-testid="credits-rank-bonus-stack"
          >
            <option value="max">
              Nur die höchste erreichte Stufe gilt
            </option>
            <option value="sum">
              Stufen addieren sich
            </option>
          </EuInput>
        </EuField>
        <div class="flex flex-col gap-2">
          <span class="text-[13px] text-ink">Zuschlag gilt auf</span>
          <div class="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-x-6 gap-y-2.5">
            <EuCheckLabel
              v-for="k in RANK_BONUS_BASES"
              :key="k"
              v-model="bonus.applies[k]"
              :data-testid="`credits-rank-bonus-on-${k}`"
            >
              <span><b class="font-semibold text-ink">{{ BONUS_BASE[k][0] }}</b> <span class="text-ink-muted">· {{ BONUS_BASE[k][1] }}</span></span>
            </EuCheckLabel>
          </div>
        </div>
        <EuField
          label="Zusammen mit einem globalen Event"
          hint="Entspricht dem Haken „Globales Event“ oben."
          class="w-[420px] max-w-full"
        >
          <EuInput
            v-model="eventMode"
            as="select"
          >
            <option value="add">
              Zuschlag nur auf den Grundbetrag (addiert)
            </option>
            <option value="mul">
              Zuschlag auch auf den Event-Aufschlag
            </option>
          </EuInput>
        </EuField>
        <div
          class="rounded-md border border-line bg-bg px-3.5 py-3"
          data-testid="credits-rank-bonus-preview"
        >
          <p class="m-0 mb-2 font-mono text-[11px] tracking-[0.12em] text-ink-dim">
            VORSCHAU · KONTOAUSZUG EINES EINSATZES
          </p>
          <div class="mb-2.5 flex flex-wrap items-end gap-3">
            <EuField
              label="Rang zum Einsatz"
              size="s"
              class="w-72"
            >
              <EuInput
                v-model="pv.rankId"
                as="select"
                size="s"
                data-testid="credits-rank-bonus-pv-rank"
              >
                <option
                  v-for="r in ranks"
                  :key="r.id"
                  :value="String(r.id)"
                >
                  {{ r.name }} · {{ r.track }}
                </option>
              </EuInput>
            </EuField>
            <EuField
              label="Eventtyp"
              size="s"
            >
              <EuInput
                v-model="pv.type"
                as="select"
                size="s"
              >
                <option
                  v-for="t in CREDIT_EVENT_TYPES"
                  :key="t"
                  :value="t"
                >
                  {{ typeLabel(t) }}
                </option>
              </EuInput>
            </EuField>
            <EuField
              label="Stunden"
              size="s"
              class="w-[90px]"
            >
              <EuInput
                v-model="pv.hours"
                size="s"
                inputmode="decimal"
              />
            </EuField>
            <EuCheckLabel
              v-model="pv.event"
              class="pb-1.5"
            >
              Globales Event 200 %
            </EuCheckLabel>
            <EuCheckLabel
              v-model="pv.builder"
              class="pb-1.5"
            >
              Missionsbauer
            </EuCheckLabel>
          </div>
          <table class="w-full border-collapse text-[13px]">
            <tbody>
              <tr
                v-for="(l, i) in preview.lines"
                :key="i"
                class="border-t border-line"
              >
                <td
                  class="w-40 py-1.5"
                  :class="l.bonus ? 'font-semibold text-accent-text' : 'text-ink'"
                >
                  {{ l.label }}
                </td>
                <td class="py-1.5 text-ink-muted">
                  {{ l.note }}
                </td>
                <td class="py-1.5 text-right font-mono text-ink">
                  +{{ l.amount }}
                </td>
              </tr>
              <tr class="border-t border-line-control">
                <td class="py-1.5 font-semibold text-ink">
                  Summe
                </td>
                <td class="py-1.5 text-ink-dim">
                  {{ preview.pct ? 'mit Zuschlag' : 'Rang hat keinen Zuschlag' }}
                </td>
                <td
                  class="py-1.5 text-right font-mono font-semibold text-ink"
                  data-testid="credits-rank-bonus-pv-sum"
                >
                  {{ preview.sum }} {{ settings.currency }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </EuCard>

    <EuCard>
      <EuCardHead>
        <EuLabel>GLOBALE EVENTS</EuLabel>
        <EuButton
          size="s"
          data-testid="credits-event-add"
          @click="addEvent"
        >
          Hinzufügen
        </EuButton>
      </EuCardHead>
      <p
        v-if="!cfg.events.length"
        class="m-0 px-5 py-4 text-[14px] text-ink-muted"
      >
        Keine Events. Ein Event erhöht die Teilnahme in einem Zeitraum, z. B. 200 % am Jahrestag. Überschneiden sich mehrere, gilt der höchste Faktor.
      </p>
      <ul
        v-else
        class="m-0 list-none p-0"
      >
        <li
          v-for="(e, i) in cfg.events"
          :key="e.id"
          class="flex flex-wrap items-end gap-3 px-5 py-3"
          :class="i ? 'border-t border-line' : ''"
          data-testid="credits-event"
        >
          <EuField
            label="Titel"
            size="s"
            class="min-w-52 flex-1"
          >
            <EuInput
              v-model="e.title"
              size="s"
              maxlength="80"
            />
          </EuField>
          <EuField
            label="Von"
            size="s"
          >
            <EuInput
              v-model="e.from"
              type="date"
              size="s"
            />
          </EuField>
          <EuField
            label="Bis"
            size="s"
          >
            <EuInput
              v-model="e.to"
              type="date"
              size="s"
            />
          </EuField>
          <EuField
            label="Faktor %"
            size="s"
          >
            <EuInput
              v-model="e.factor"
              size="s"
              inputmode="numeric"
              class="w-20"
            />
          </EuField>
          <div class="flex flex-wrap gap-3 pb-2">
            <EuCheckLabel
              v-for="t in CREDIT_EVENT_TYPES"
              :key="t"
              :model-value="!e.types.length || e.types.includes(t)"
              @update:model-value="e.types.length ? toggleType(e.types, t) : (e.types = CREDIT_EVENT_TYPES.filter(x => x !== t))"
            >
              {{ typeLabel(t) }}
            </EuCheckLabel>
          </div>
          <EuButton
            size="s"
            variant="ghost"
            @click="cfg.events.splice(i, 1)"
          >
            Entfernen
          </EuButton>
        </li>
      </ul>
    </EuCard>

    <div class="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-line bg-bg py-3">
      <EuButton
        variant="primary"
        :disabled="!dirty || !!busy"
        data-testid="credits-save"
        @click="save()"
      >
        Regeln speichern
      </EuButton>
      <span class="text-[13px] text-ink-muted">
        {{ dirty ? 'Ungespeicherte Änderungen. Neue Regeln gelten für Einsätze, die danach abgerechnet werden.' : 'Alles gespeichert.' }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { addCalendarDays, berlinDate, depositInterest, formatCredits, formatGermanDate } from '@eudef/domain'
import { apiError } from '~/utils/format'

/*
 * Meine Bibliothek › Festgeld (FED-13): Credits für eine Laufzeit anlegen (Satz fest ab dem Anlegen, an die Inflation
 * gekoppelt), laufende Anlagen mit Fortschritt und vorzeitigem Auflösen, Satzverlauf der letzten Monate, Abgeschlossenes.
 */
const { data, refresh, error } = await useFetch('/api/credits/deposits')
const { refresh: refreshHead } = useCredits()
const toast = useToast()

const pick = ref(0)
const amount = ref('500')
const renew = ref(false)
watch(data, (d) => {
  if (!d) return
  if (!d.tiers.some(t => t.days === pick.value)) pick.value = (d.tiers.find(t => t.days === 30) ?? d.tiers[0])?.days ?? 0
}, { immediate: true })

const cur = computed(() => data.value?.currency ?? 'Credits')
const pct = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
const n = (v: number) => formatCredits(v)
const today = berlinDate(new Date())
const tier = computed(() => data.value?.tiers.find(t => t.days === pick.value) ?? null)
const value = computed(() => Math.round(Number(amount.value.trim().replace(/\./g, '').replace(',', '.')) || 0))
const due = computed(() => (tier.value ? addCalendarDays(today, tier.value.days) : today))
const gain = computed(() => (tier.value ? depositInterest(value.value, tier.value.pct) : 0))

/** Gleiche Prüfung wie der Server, damit der Knopf schon vorher sagt, was fehlt */
const problem = computed(() => {
  const d = data.value
  if (!d) return ''
  const st = d.settings
  if (!d.creditsEnabled || !st.enabled) return 'Festgeld ist zurzeit ausgeschaltet.'
  if (!tier.value) return 'Bitte eine Laufzeit wählen.'
  if (!(value.value > 0)) return 'Bitte einen Betrag angeben.'
  if (value.value < st.minAmount) return `Mindestens ${n(st.minAmount)} ${cur.value}.`
  if (value.value > d.summary.available) return `Du hast nur ${n(Math.max(0, d.summary.available))} ${cur.value} verfügbar.`
  if (st.maxTotal && d.summary.running + value.value > st.maxTotal) return `Höchstens ${n(st.maxTotal)} ${cur.value} gleichzeitig im Festgeld (noch ${n(Math.max(0, st.maxTotal - d.summary.running))} möglich).`
  if (st.maxCount && d.summary.count >= st.maxCount) return `Höchstens ${st.maxCount} ${st.maxCount === 1 ? 'Anlage' : 'Anlagen'} gleichzeitig.`
  return ''
})
const earlyText = computed(() => {
  const st = data.value?.settings
  if (!st) return ''
  if (st.early === 'no') return 'Vorzeitig auflösen ist nicht möglich.'
  if (st.early === 'forfeit') return 'Vorzeitig auflösen geht, dann verfallen die Zinsen.'
  return `Vorzeitig auflösen kostet ${pct(st.earlyFeePct)} % des Betrags, Zinsen verfallen.`
})
const factorText = computed(() => {
  const f = data.value?.factor ?? 1
  return f > 1 ? 'darum liegen die Sätze höher als der Grundzins' : f < 1 ? 'darum liegen die Sätze niedriger als der Grundzins' : 'die Sätze entsprechen dem Grundzins'
})
const maxHist = computed(() => Math.max(...(data.value?.history ?? []).map(h => h.pct), 0.1))

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)
}
const progress = (d: { startedOn: string, days: number }) => Math.round(Math.min(1, Math.max(0, daysBetween(d.startedOn, today) / d.days)) * 100)
const left = (d: { dueOn: string }) => Math.max(0, daysBetween(today, d.dueOn))
const endDay = (d: { status: string, dueOn: string, endedAt: string | null }) => (d.status === 'early' && d.endedAt ? berlinDate(new Date(d.endedAt)) : d.dueOn)

type Open = NonNullable<typeof data.value>['open'][number]
const dialog = ref<null | { kind: 'create' } | { kind: 'end', d: Open }>(null)
const busy = ref(false)
async function confirm() {
  const dlg = dialog.value
  if (!dlg || busy.value) return
  busy.value = true
  try {
    if (dlg.kind === 'create') {
      await $fetch('/api/credits/deposits', { method: 'POST', body: { amount: value.value, days: pick.value, renew: renew.value } })
      toast.add({ title: 'Festgeld angelegt.', color: 'success' })
    }
    else {
      await $fetch(`/api/credits/deposits/${dlg.d.id}/end`, { method: 'POST' })
      toast.add({ title: 'Festgeld aufgelöst.', color: 'success' })
    }
    dialog.value = null
    await Promise.all([refresh(), refreshHead()])
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !busy.value) dialog.value = null
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="flex flex-col gap-4">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Festgeld nicht geladen"
    >
      {{ apiError(error).message }}
    </EuNotice>
    <template v-else-if="data">
      <EuStats min="180px">
        <EuStat
          label="Verfügbar"
          :value="n(data.summary.available)"
          :sub="cur"
          data-testid="deposit-available"
        />
        <EuStat
          label="Im Festgeld"
          :value="n(data.summary.running)"
          :sub="`${data.summary.count} ${data.summary.count === 1 ? 'Anlage' : 'Anlagen'} · gesperrt`"
          data-testid="deposit-running"
        />
        <EuStat
          label="Zinsen erwartet"
          sub="bei Fälligkeit"
          data-testid="deposit-expected"
        >
          <span class="text-ok-text">{{ formatCredits(data.summary.expected, { sign: true }) }}</span>
        </EuStat>
        <EuStat
          label="Kontostand"
          :value="n(data.summary.balance)"
          sub="inkl. Festgeld"
        />
      </EuStats>

      <EuCard data-testid="deposit-create">
        <EuCardHead>
          <EuLabel>FESTGELD ANLEGEN</EuLabel>
          <EuChip
            size="s"
            :variant="data.settings.enabled && data.creditsEnabled ? 'ok' : 'muted'"
          >
            {{ data.settings.enabled && data.creditsEnabled ? 'An' : 'Aus' }}
          </EuChip>
        </EuCardHead>
        <div class="flex flex-col gap-4 px-5 py-4">
          <p class="m-0 text-[14px] text-ink-soft">
            {{ cur }} für eine feste Laufzeit anlegen. Bis zum Ende sind sie gesperrt (nicht für Käufe, Geschenke oder den Marktplatz),
            danach kommen sie mit Zinsen zurück. Der Zinssatz gilt fest ab dem Anlegen.
            <template v-if="data.settings.source === 'none'">
              Die Zinssätze sind fest.
            </template>
            <template v-else-if="data.value == null">
              Die Sätze entsprechen dem Grundzins.
            </template>
            <template v-else-if="data.settings.source === 'index'">
              Inflationsindex heute <b class="text-ink">{{ pct(data.value) }}</b>: {{ cur }} haben gegenüber der Basis {{ pct(Math.abs(Math.round((data.value - 100) * 10) / 10)) }} %
              {{ data.value >= 100 ? 'an Wert verloren' : 'an Wert gewonnen' }}, {{ factorText }}.
            </template>
            <template v-else-if="data.settings.source === 'prices'">
              Shop-Preise heute bei <b class="text-ink">{{ pct(data.value) }}</b> gegenüber der Basis (100), {{ factorText }}.
            </template>
            <template v-else>
              Geldmenge heute bei <b class="text-ink">{{ pct(data.value) }}</b> gegenüber vor 30 Tagen (100), {{ factorText }}.
            </template>
          </p>
          <fieldset class="m-0 border-0 p-0">
            <legend class="mb-1.5 text-[13px] text-ink-muted">
              Laufzeit
            </legend>
            <div class="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2.5">
              <label
                v-for="t in data.tiers"
                :key="t.days"
                class="relative flex cursor-pointer flex-col gap-0.5 rounded-md border border-line-control bg-bg px-3.5 py-3 has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
                data-testid="deposit-tier"
              >
                <input
                  v-model="pick"
                  type="radio"
                  name="deposit-tier"
                  class="absolute opacity-0"
                  :value="t.days"
                >
                <span class="font-display text-[22px] font-bold leading-none text-ink">{{ t.days }} Tage</span>
                <span class="font-mono text-[15px] font-medium text-accent-text">{{ pct(t.pct) }} %</span>
                <span class="text-[12px] text-ink-dim">≈ {{ pct(t.monthly) }} % im Monat</span>
              </label>
            </div>
          </fieldset>
          <div class="flex flex-wrap items-end gap-3">
            <EuField
              label="Betrag"
              :hint="`mind. ${n(data.settings.minAmount)} · verfügbar ${n(data.summary.available)}`"
              class="w-40"
            >
              <EuInput
                v-model="amount"
                inputmode="numeric"
                data-testid="deposit-amount"
              />
            </EuField>
            <div class="flex gap-1.5 pb-6">
              <EuButton
                v-for="q in [100, 500, 1000]"
                :key="q"
                size="s"
                @click="amount = String(q)"
              >
                {{ n(q) }}
              </EuButton>
              <EuButton
                size="s"
                data-testid="deposit-all"
                @click="amount = String(data.summary.maxAmount)"
              >
                Alles
              </EuButton>
            </div>
          </div>
          <EuCheckLabel
            v-if="data.settings.allowRenew"
            v-model="renew"
            data-testid="deposit-renew"
          >
            Am Ende automatisch neu anlegen (Betrag + Zinsen, gleiche Laufzeit, Zinssatz von dann)
          </EuCheckLabel>
          <div
            class="rounded-md border border-line bg-surface-100 px-3.5 py-3 text-[14px] text-ink-soft"
            aria-live="polite"
            data-testid="deposit-preview"
          >
            <span
              v-if="problem"
              class="text-[13px] text-warn-text"
            >{{ problem }}</span>
            <template v-else-if="tier">
              Du legst <b class="text-ink">{{ n(value) }} {{ cur }}</b> für <b class="text-ink">{{ tier.days }} Tage</b> zu <b class="text-ink">{{ pct(tier.pct) }} %</b> an.
              Am <b class="text-ink">{{ formatGermanDate(due) }}</b> bekommst du <b class="text-ink">{{ n(value + gain) }}</b> zurück, also
              <b class="text-ok-text">{{ formatCredits(gain, { sign: true }) }}</b>. {{ earlyText }}
            </template>
          </div>
          <div>
            <EuButton
              variant="primary"
              :disabled="!!problem"
              data-testid="deposit-go"
              @click="dialog = { kind: 'create' }"
            >
              Festgeld anlegen
            </EuButton>
          </div>
        </div>
      </EuCard>

      <EuCard>
        <EuCardHead>
          <EuLabel>LAUFENDE ANLAGEN</EuLabel>
          <span class="text-[12px] text-ink-dim">{{ data.summary.count }} von {{ data.settings.maxCount || '∞' }}</span>
        </EuCardHead>
        <p
          v-if="!data.open.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Kein laufendes Festgeld.
        </p>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-5 py-2.5 font-medium">
                  Angelegt
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Betrag
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Laufzeit
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Zinssatz
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Zinsen
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Fällig
                </th>
                <th class="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="d in data.open"
                :key="d.id"
                class="border-t border-line align-middle"
                data-testid="deposit-open"
              >
                <td class="whitespace-nowrap px-5 py-2.5 text-ink-muted">
                  {{ formatGermanDate(d.startedOn) }}
                </td>
                <td class="px-3 py-2.5 text-right font-mono tabular-nums">
                  {{ n(d.amount) }}
                </td>
                <td class="px-3 py-2.5">
                  {{ d.days }} Tage<span
                    v-if="d.renew"
                    class="text-ink-dim"
                  > · verlängert sich</span>
                </td>
                <td class="px-3 py-2.5 text-right font-mono tabular-nums">
                  {{ pct(d.pct) }} %
                </td>
                <td class="px-3 py-2.5 text-right font-mono tabular-nums text-ok-text">
                  {{ formatCredits(d.interest, { sign: true }) }}
                </td>
                <td class="px-3 py-2.5">
                  <div class="flex flex-col gap-1">
                    <span>{{ formatGermanDate(d.dueOn) }} <span class="text-ink-dim">· noch {{ left(d) }} {{ left(d) === 1 ? 'Tag' : 'Tage' }}</span></span>
                    <div class="h-1.5 min-w-[90px] overflow-hidden rounded-[3px] bg-surface-300">
                      <div
                        class="h-full bg-accent"
                        :style="{ width: `${progress(d)}%` }"
                      />
                    </div>
                  </div>
                </td>
                <td class="px-5 py-2.5 text-right">
                  <EuButton
                    size="s"
                    :disabled="data.settings.early === 'no'"
                    :title="data.settings.early === 'no' ? 'Vorzeitig auflösen ist ausgeschaltet' : undefined"
                    data-testid="deposit-end"
                    @click="dialog = { kind: 'end', d }"
                  >
                    Auflösen
                  </EuButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>

      <EuCard v-if="data.history.length">
        <EuCardHead><EuLabel>ZINSSATZ {{ data.historyDays }} TAGE · LETZTE MONATE</EuLabel></EuCardHead>
        <div class="flex flex-col gap-2 px-5 py-4">
          <div
            v-for="h in data.history"
            :key="h.label"
            class="flex items-center gap-2.5 text-[13px]"
          >
            <span class="w-[74px] flex-none font-mono text-ink-muted">{{ h.label }}</span>
            <span class="h-[18px] flex-1 overflow-hidden rounded-[3px] bg-surface-300">
              <span
                class="block h-full border-r-2 border-accent bg-accent/55"
                :style="{ width: `${Math.round(h.pct / maxHist * 100)}%` }"
              />
            </span>
            <span class="w-16 flex-none text-right font-mono text-ink">{{ pct(h.pct) }} %</span>
          </div>
          <p class="m-0 mt-1 text-[12px] text-ink-dim">
            Folgt dem Inflationsindex ({{ data.history[0]!.label }} {{ pct(data.history[0]!.value) }} → {{ data.history[data.history.length - 1]!.label }} {{ pct(data.history[data.history.length - 1]!.value) }}).
          </p>
        </div>
      </EuCard>

      <EuCard v-if="data.done.length">
        <EuCardHead><EuLabel>ABGESCHLOSSEN</EuLabel></EuCardHead>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-5 py-2.5 font-medium">
                  Zeitraum
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Betrag
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Zinssatz
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Ende
                </th>
                <th class="px-5 py-2.5 text-right font-medium">
                  Zinsen
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="d in data.done"
                :key="d.id"
                class="border-t border-line"
                data-testid="deposit-done"
              >
                <td class="whitespace-nowrap px-5 py-2.5 text-ink-muted">
                  {{ formatGermanDate(d.startedOn) }} – {{ formatGermanDate(endDay(d)) }}
                </td>
                <td class="px-3 py-2.5 text-right font-mono tabular-nums">
                  {{ n(d.amount) }}
                </td>
                <td class="px-3 py-2.5 text-right font-mono tabular-nums">
                  {{ pct(d.pct) }} %
                </td>
                <td class="px-3 py-2.5">
                  {{ d.status === 'paid' ? 'fällig' : 'vorzeitig aufgelöst' }}
                </td>
                <td
                  class="px-5 py-2.5 text-right font-mono tabular-nums"
                  :class="d.status === 'paid' && d.interest ? 'text-ok-text' : d.fee ? 'text-warn-text' : 'text-ink-dim'"
                >
                  {{ d.status === 'paid' ? formatCredits(d.interest, { sign: true }) : formatCredits(-d.fee) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>

      <Teleport to="body">
        <div
          v-if="dialog"
          class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
          @click.self="!busy && (dialog = null)"
        >
          <div
            class="flex w-[min(460px,100%)] flex-col gap-3 rounded-lg border border-line-strong bg-surface-200 p-5"
            role="dialog"
            aria-modal="true"
            :aria-label="dialog.kind === 'create' ? 'Festgeld anlegen' : 'Vorzeitig auflösen'"
            data-testid="deposit-dialog"
          >
            <h2 class="m-0 font-display text-[22px] font-bold uppercase leading-[1.1]">
              {{ dialog.kind === 'create' ? 'Festgeld anlegen' : 'Vorzeitig auflösen' }}
            </h2>
            <div
              v-if="dialog.kind === 'create' && tier"
              class="flex flex-col gap-2 text-[14px] text-ink-soft"
            >
              <p class="m-0">
                {{ n(value) }} {{ cur }} für {{ tier.days }} Tage zu {{ pct(tier.pct) }} % anlegen?
              </p>
              <p class="m-0">
                Gesperrt bis <b class="text-ink">{{ formatGermanDate(due) }}</b>. Danach bekommst du <b class="text-ink">{{ n(value + gain) }}</b> {{ cur }} zurück ({{ formatCredits(gain, { sign: true }) }}).
              </p>
            </div>
            <p
              v-else-if="dialog.kind === 'end'"
              class="m-0 text-[14px] text-ink-soft"
            >
              Du bekommst <b class="text-ink">{{ n(dialog.d.amount - dialog.d.earlyFee) }}</b> {{ cur }} sofort zurück<template v-if="dialog.d.earlyFee">
                (Gebühr {{ n(dialog.d.earlyFee) }})
              </template>. Die Zinsen ({{ formatCredits(dialog.d.interest, { sign: true }) }}) verfallen.
            </p>
            <div class="flex flex-wrap justify-end gap-2">
              <EuButton
                :disabled="busy"
                @click="dialog = null"
              >
                Abbrechen
              </EuButton>
              <EuButton
                variant="primary"
                :disabled="busy"
                data-testid="deposit-confirm"
                @click="confirm"
              >
                {{ dialog.kind === 'create' ? 'Verbindlich anlegen' : 'Auflösen' }}
              </EuButton>
            </div>
          </div>
        </div>
      </Teleport>
    </template>
  </div>
</template>

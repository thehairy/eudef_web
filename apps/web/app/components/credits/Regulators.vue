<script setup lang="ts">
import { formatCredits, formatGermanDate, productTypeLabel, type RegulatorTarget } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

/*
 * Adminpanel › Shop › Credits, Reiter Regler (Punkteshop Paket 6, nur Superuser): Vorschläge, Gebühren (aus den
 * Shop-Einstellungen), Verfall, Zinsen, Inflationsindex mit Bezugs-Item, Preisautomatik je Produkt und die letzten
 * Monatsabschlüsse. Verfall und Zinsen laufen einmal im Monat auf das verfügbare Guthaben.
 */
const { data, refresh, error } = await useFetch('/api/admin/credits/regulators')
const toast = useToast()

const form = reactive({
  decay: { enabled: false, pct: '', allowance: '' },
  interest: { enabled: false, pct: '', maxBalance: '', cap: '' },
  productId: '',
  auto: { enabled: false, maxStepPct: '', roundTo: '' },
  fees: { giftFeePct: '', marketFeePct: '' },
})
const str = (n: number) => String(n).replace('.', ',')
function fill() {
  const d = data.value
  if (!d) return
  const st = d.settings
  Object.assign(form.decay, { enabled: st.decay.enabled, pct: str(st.decay.pct), allowance: String(st.decay.allowance) })
  Object.assign(form.interest, { enabled: st.interest.enabled, pct: str(st.interest.pct), maxBalance: String(st.interest.maxBalance), cap: String(st.interest.cap) })
  form.productId = st.index.productId ? String(st.index.productId) : ''
  Object.assign(form.auto, { enabled: st.autoPrice.enabled, maxStepPct: String(st.autoPrice.maxStepPct), roundTo: String(st.autoPrice.roundTo) })
  Object.assign(form.fees, { giftFeePct: String(d.fees.giftFeePct), marketFeePct: String(d.fees.marketFeePct) })
}
watch(data, fill, { immediate: true })

const dec = (v: string) => {
  const n = Number(v.trim().replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
const whole = (v: string) => Math.max(0, Math.round(dec(v)))
const body = computed(() => ({
  decay: { enabled: form.decay.enabled, pct: dec(form.decay.pct), allowance: whole(form.decay.allowance) },
  interest: { enabled: form.interest.enabled, pct: dec(form.interest.pct), maxBalance: whole(form.interest.maxBalance), cap: whole(form.interest.cap) },
  index: { productId: form.productId ? Number(form.productId) : null },
  autoPrice: { enabled: form.auto.enabled, maxStepPct: whole(form.auto.maxStepPct), roundTo: Math.max(1, whole(form.auto.roundTo)) },
}))
const saved = computed(() => {
  const st = data.value?.settings
  if (!st) return null
  return {
    decay: { enabled: st.decay.enabled, pct: st.decay.pct, allowance: st.decay.allowance },
    interest: { enabled: st.interest.enabled, pct: st.interest.pct, maxBalance: st.interest.maxBalance, cap: st.interest.cap },
    index: { productId: st.index.productId },
    autoPrice: st.autoPrice,
  }
})
const feesBody = computed(() => ({ giftFeePct: Math.min(100, whole(form.fees.giftFeePct)), marketFeePct: Math.min(100, whole(form.fees.marketFeePct)) }))
const feesDirty = computed(() => !!data.value && (feesBody.value.giftFeePct !== data.value.fees.giftFeePct || feesBody.value.marketFeePct !== data.value.fees.marketFeePct))
const dirty = computed(() => feesDirty.value || JSON.stringify(body.value) !== JSON.stringify(saved.value))

const busy = ref('')
async function act(key: string, fn: () => Promise<unknown>, ok: string) {
  busy.value = key
  try {
    await fn()
    toast.add({ title: ok, color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = ''
  }
}
function save(rebase = false) {
  return act(rebase ? 'rebase' : 'save', async () => {
    if (feesDirty.value) await $fetch('/api/admin/shop/settings', { method: 'PATCH', body: feesBody.value })
    await $fetch('/api/admin/credits/regulators', { method: 'PATCH', body: { ...body.value, ...(rebase ? { rebase: true } : {}) } })
  }, rebase ? 'Basis neu gesetzt: Index 100.' : 'Gespeichert.')
}
const toggleAuto = (productId: number, on: boolean) =>
  act(`auto-${productId}`, () => $fetch('/api/admin/credits/regulators/auto', { method: 'POST', body: { productId, on } }), on ? 'Preisautomatik an.' : 'Preisautomatik aus.')
const applyPrice = (productId: number, price: number) =>
  act(`price-${productId}`, () => $fetch('/api/admin/credits/regulators/price', { method: 'POST', body: { productId, price } }), `Preis auf ${formatCredits(price)} gesetzt.`)

function goTo(target: RegulatorTarget) {
  document.getElementById(`reg-${target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const cur = computed(() => data.value?.currency ?? 'Credits')
const num = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
const accounts = (n: number) => `${n} ${n === 1 ? 'Konto' : 'Konten'}`
const refChanged = computed(() => !!data.value && (form.productId ? Number(form.productId) : null) !== data.value.settings.index.productId)
const referenceOptions = computed(() => {
  const list = [...(data.value?.references ?? [])]
  const p = data.value?.index.product
  if (p && !list.some(x => x.id === p.id)) list.unshift(p)
  return list
})
</script>

<template>
  <div class="flex max-w-[1100px] flex-col gap-5">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Nicht geladen"
    >
      {{ error.message }}
    </EuNotice>
    <template v-else-if="data">
      <EuNotice
        v-if="!data.creditsEnabled"
        variant="warn"
        title="Credits sind aus"
      >
        Solange Credits aus sind, gibt es keinen Monatsabschluss: kein Verfall, keine Zinsen, keine Preisautomatik.
      </EuNotice>
      <p class="m-0 text-[14px] text-ink-soft">
        Verfall und Zinsen laufen einmal im Monat (Monatsabschluss am 1. gegen 5 Uhr) auf das verfügbare Guthaben, also Kontostand minus
        Vormerkungen. Eingeschaltet gilt ab dem ersten Monat, der danach endet. Nächster Abschluss: <b class="text-ink">{{ formatGermanDate(data.preview.nextClose) }}</b>.
        Vorschläge ändern nichts von selbst.
      </p>

      <EuCard data-testid="reg-suggestions">
        <EuCardHead>
          <EuLabel>VORSCHLÄGE</EuLabel>
          <EuChip
            size="s"
            :variant="data.suggestions.some(x => x.level === 'warn') ? 'pending' : 'muted'"
          >
            {{ data.suggestions.length }}
          </EuChip>
        </EuCardHead>
        <p
          v-if="!data.suggestions.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          data-testid="reg-suggestions-empty"
        >
          Nichts Auffälliges. Vorschläge erscheinen bei einem Index ab 115 oder bis 85, wenn kaum Credits abfließen, wenn wenige Konten viel halten
          oder wenn sich ein Produkt nicht oder sehr gut verkauft.
        </p>
        <ul
          v-else
          class="m-0 flex list-none flex-col p-0"
        >
          <li
            v-for="sg in data.suggestions"
            :key="sg.key"
            class="flex flex-wrap items-start gap-3 border-t border-line px-5 py-3 first:border-t-0"
            data-testid="reg-suggestion"
            :data-key="sg.key"
          >
            <EuChip
              size="s"
              :variant="sg.level === 'warn' ? 'pending' : 'muted'"
            >
              {{ sg.level === 'warn' ? 'Achtung' : 'Hinweis' }}
            </EuChip>
            <div class="flex min-w-0 flex-1 flex-col gap-0.5 text-[14px]">
              <b class="font-semibold text-ink">{{ sg.title }}</b>
              <span class="text-ink-soft">{{ sg.text }}</span>
            </div>
            <EuButton
              v-if="sg.productId != null && sg.price != null"
              size="s"
              :disabled="!!busy"
              data-testid="reg-suggestion-apply"
              @click="applyPrice(sg.productId, sg.price)"
            >
              Preis {{ formatCredits(sg.price) }} übernehmen
            </EuButton>
            <EuButton
              v-else-if="sg.target"
              size="s"
              variant="ghost"
              @click="goTo(sg.target)"
            >
              Zum Regler
            </EuButton>
          </li>
        </ul>
      </EuCard>

      <EuCard id="reg-fees">
        <EuCardHead><EuLabel>GEBÜHREN</EuLabel></EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-4">
          <p class="m-0 text-[13px] text-ink-muted">
            Gebühren verschwinden aus dem Umlauf (Senke). Dieselben Werte stehen in den Shop-Einstellungen.
          </p>
          <div class="flex flex-wrap gap-4">
            <EuField
              label="Geschenkgebühr (%)"
              :hint="`zahlt der Schenker auf verschenkte ${cur}; 90 Tage: ${formatCredits(data.fees.giftFees90)}`"
              class="w-64"
            >
              <EuInput
                v-model="form.fees.giftFeePct"
                inputmode="numeric"
                data-testid="reg-fee-gift"
              />
            </EuField>
            <EuField
              label="Marktplatzgebühr (%)"
              :hint="`auf den Anteil des Anbieters; 90 Tage: ${formatCredits(data.fees.marketFees90)}`"
              class="w-64"
            >
              <EuInput
                v-model="form.fees.marketFeePct"
                inputmode="numeric"
                data-testid="reg-fee-market"
              />
            </EuField>
          </div>
        </div>
      </EuCard>

      <div class="grid gap-5 md:grid-cols-2">
        <EuCard id="reg-decay">
          <EuCardHead>
            <EuLabel>VERFALL</EuLabel>
            <EuChip
              size="s"
              :variant="data.settings.decay.enabled ? 'ok' : 'muted'"
            >
              {{ data.settings.decay.enabled ? 'An' : 'Aus' }}
            </EuChip>
          </EuCardHead>
          <div class="flex flex-col gap-3 px-5 py-4">
            <EuCheckLabel
              v-model="form.decay.enabled"
              data-testid="reg-decay-enabled"
            >
              Monatlich einen Teil über dem Freibetrag abziehen
            </EuCheckLabel>
            <div class="flex flex-wrap gap-4">
              <EuField
                label="Prozent im Monat"
                class="w-36"
              >
                <EuInput
                  v-model="form.decay.pct"
                  inputmode="decimal"
                  data-testid="reg-decay-pct"
                />
              </EuField>
              <EuField
                label="Freibetrag"
                hint="bis hier verfällt nichts"
                class="w-40"
              >
                <EuInput
                  v-model="form.decay.allowance"
                  inputmode="numeric"
                  data-testid="reg-decay-allowance"
                />
              </EuField>
            </div>
            <p
              class="m-0 text-[13px] text-ink-muted"
              data-testid="reg-decay-preview"
            >
              Mit den gespeicherten Werten jetzt: {{ accounts(data.preview.decay.count) }}, −{{ formatCredits(data.preview.decay.sum) }} {{ cur }}<template v-if="!data.settings.decay.enabled">
                (wenn eingeschaltet)
              </template>.
              <template v-if="data.settings.decay.since">
                An seit {{ fmtWhen(data.settings.decay.since) }}.
              </template>
            </p>
          </div>
        </EuCard>

        <EuCard id="reg-interest">
          <EuCardHead>
            <EuLabel>ZINSEN</EuLabel>
            <EuChip
              size="s"
              :variant="data.settings.interest.enabled ? 'ok' : 'muted'"
            >
              {{ data.settings.interest.enabled ? 'An' : 'Aus' }}
            </EuChip>
          </EuCardHead>
          <div class="flex flex-col gap-3 px-5 py-4">
            <EuCheckLabel
              v-model="form.interest.enabled"
              data-testid="reg-interest-enabled"
            >
              Monatlich Zinsen auf das Guthaben gutschreiben
            </EuCheckLabel>
            <div class="flex flex-wrap gap-4">
              <EuField
                label="Prozent im Monat"
                class="w-36"
              >
                <EuInput
                  v-model="form.interest.pct"
                  inputmode="decimal"
                  data-testid="reg-interest-pct"
                />
              </EuField>
              <EuField
                label="Verzinst bis"
                hint="0 = alles"
                class="w-32"
              >
                <EuInput
                  v-model="form.interest.maxBalance"
                  inputmode="numeric"
                  data-testid="reg-interest-max"
                />
              </EuField>
              <EuField
                label="Höchstens je Monat"
                hint="0 = keine Grenze"
                class="w-36"
              >
                <EuInput
                  v-model="form.interest.cap"
                  inputmode="numeric"
                  data-testid="reg-interest-cap"
                />
              </EuField>
            </div>
            <p
              class="m-0 text-[13px] text-ink-muted"
              data-testid="reg-interest-preview"
            >
              Mit den gespeicherten Werten jetzt: {{ accounts(data.preview.interest.count) }}, +{{ formatCredits(data.preview.interest.sum) }} {{ cur }}<template v-if="!data.settings.interest.enabled">
                (wenn eingeschaltet)
              </template>.
              <template v-if="data.settings.interest.since">
                An seit {{ fmtWhen(data.settings.interest.since) }}.
              </template>
            </p>
          </div>
        </EuCard>
      </div>

      <EuCard id="reg-index">
        <EuCardHead><EuLabel>INFLATIONSINDEX</EuLabel></EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-4">
          <p class="m-0 text-[13px] text-ink-muted">
            Der Index vergleicht, wie oft sich das Bezugs-Item vom Umlauf je Konto kaufen lässt, mit dem Stand bei der Basis (100).
            Über 100 heißt: mehr {{ cur }} im Verhältnis zum Preis, die Währung ist weniger wert. Das Bezugs-Item bleibt fest im Preis.
          </p>
          <EuField
            label="Bezugs-Item"
            class="max-w-md"
          >
            <EuInput
              v-model="form.productId"
              as="select"
              data-testid="reg-index-product"
            >
              <option value="">
                keins
              </option>
              <option
                v-for="p in referenceOptions"
                :key="p.id"
                :value="String(p.id)"
              >
                {{ p.name }} · {{ formatCredits(p.price) }} {{ cur }}
              </option>
            </EuInput>
          </EuField>
          <p
            v-if="refChanged"
            class="m-0 text-[13px] text-ink-muted"
          >
            Ein neues Bezugs-Item setzt den Index beim Speichern auf 100.
          </p>
          <template v-else-if="data.index.product">
            <EuStats data-testid="reg-index">
              <EuStat
                label="Index"
                :value="data.index.index != null ? num(data.index.index) : '–'"
                :sub="data.index.base ? `Basis ${fmtWhen(data.index.base.at)}` : 'Basis fehlt noch'"
                data-testid="reg-index-value"
              />
              <EuStat
                label="Umlauf je Konto"
                :value="num(data.measure.perAccount)"
                :sub="data.index.base ? `bei der Basis ${num(data.index.base.perAccount)}` : `${data.measure.accounts} Konten`"
              />
              <EuStat
                label="Bezugs-Item"
                :value="formatCredits(data.index.product.price)"
                :sub="data.index.base ? `bei der Basis ${formatCredits(data.index.base.price)}` : data.index.product.name"
              />
              <EuStat
                label="Kaufkraft"
                :value="data.index.power != null ? `${num(data.index.power)}×` : '–'"
                sub="Bezugs-Item je Konto"
              />
            </EuStats>
            <p
              v-if="!data.index.base"
              class="m-0 text-[13px] text-ink-muted"
            >
              Die Basis wird gesetzt, sobald Credits im Umlauf sind (spätestens beim nächsten Monatsabschluss).
            </p>
            <div>
              <EuButton
                size="s"
                variant="ghost"
                :disabled="!!busy || dirty"
                :title="dirty ? 'Erst speichern' : undefined"
                data-testid="reg-index-rebase"
                @click="save(true)"
              >
                Basis neu setzen (Index 100)
              </EuButton>
            </div>
          </template>
        </div>
      </EuCard>

      <EuCard id="reg-autoPrice">
        <EuCardHead>
          <EuLabel>PREISAUTOMATIK</EuLabel>
          <EuChip
            size="s"
            :variant="data.settings.autoPrice.enabled ? 'ok' : 'muted'"
          >
            {{ data.settings.autoPrice.enabled ? 'An' : 'Aus' }}
          </EuChip>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-4">
          <EuCheckLabel
            v-model="form.auto.enabled"
            data-testid="reg-auto-enabled"
          >
            Preise beim Monatsabschluss dem Index nachführen (nur ausgewählte Produkte)
          </EuCheckLabel>
          <div class="flex flex-wrap gap-4">
            <EuField
              label="Höchstens je Monat (%)"
              hint="0 = keine Grenze"
              class="w-44"
            >
              <EuInput
                v-model="form.auto.maxStepPct"
                inputmode="numeric"
                data-testid="reg-auto-step"
              />
            </EuField>
            <EuField
              label="Runden auf"
              :hint="`${cur}; kleine Preise auf 1`"
              class="w-40"
            >
              <EuInput
                v-model="form.auto.roundTo"
                inputmode="numeric"
                data-testid="reg-auto-round"
              />
            </EuField>
          </div>
          <p class="m-0 text-[13px] text-ink-muted">
            Neuer Preis = Ausgangspreis × Index heute ÷ Index beim Einschalten, immer zwischen Mindest- und Höchstpreis. Ein Preis von Hand im Katalog
            gilt als neuer Ausgangspreis.
          </p>
        </div>
        <p
          v-if="!data.products.length"
          class="m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"
          data-testid="reg-auto-empty"
        >
          Nur Produkte mit Mindest- und Höchstpreis lassen sich automatisch bepreisen. Die Grenzen stehen im Katalog am Produkt.
        </p>
        <div
          v-else
          class="overflow-x-auto border-t border-line"
        >
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-5 py-2.5 font-medium">
                  Produkt
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Preis
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Spanne
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Ausgang
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Nächster Abschluss
                </th>
                <th class="px-5 py-2.5 font-medium" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="p in data.products"
                :key="p.id"
                class="border-t border-line"
                data-testid="reg-auto-product"
              >
                <td class="px-5 py-2">
                  <span class="font-semibold text-ink">{{ p.name }}</span>
                  <span class="ml-2 text-ink-dim">{{ productTypeLabel(p.type) }}</span>
                  <EuChip
                    v-if="p.reference"
                    size="s"
                    variant="gold"
                    class="ml-2"
                  >
                    Bezugs-Item
                  </EuChip>
                </td>
                <td class="px-3 py-2 text-right font-mono tabular-nums">
                  {{ formatCredits(p.price) }}
                </td>
                <td class="px-3 py-2 text-right font-mono whitespace-nowrap text-ink-muted tabular-nums">
                  {{ formatCredits(p.minPrice ?? 0) }}–{{ formatCredits(p.maxPrice ?? 0) }}
                </td>
                <td class="px-3 py-2 text-right font-mono whitespace-nowrap text-ink-muted tabular-nums">
                  <template v-if="p.autoPrice && p.basePrice != null">
                    {{ formatCredits(p.basePrice) }} bei {{ p.baseIndex != null ? num(p.baseIndex) : '–' }}
                  </template>
                  <template v-else>
                    ·
                  </template>
                </td>
                <td
                  class="px-3 py-2 text-right font-mono tabular-nums"
                  data-testid="reg-auto-next"
                >
                  <template v-if="p.autoPrice && p.next != null">
                    <span :class="p.next > p.price ? 'text-danger-text' : p.next < p.price ? 'text-accent-text' : 'text-ink-muted'">{{ formatCredits(p.next) }}</span>
                  </template>
                  <span
                    v-else
                    class="text-ink-dim"
                  >·</span>
                </td>
                <td class="px-5 py-2 text-right">
                  <EuButton
                    v-if="!p.reference"
                    size="s"
                    :variant="p.autoPrice ? 'ghost' : 'secondary'"
                    :disabled="!!busy"
                    data-testid="reg-auto-toggle"
                    @click="toggleAuto(p.id, !p.autoPrice)"
                  >
                    {{ p.autoPrice ? 'Automatik aus' : 'Automatik an' }}
                  </EuButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>

      <div class="sticky bottom-3 z-10 flex justify-end">
        <EuButton
          variant="primary"
          :disabled="!dirty || !!busy"
          data-testid="reg-save"
          @click="save()"
        >
          Regler speichern
        </EuButton>
      </div>

      <EuCard>
        <EuCardHead><EuLabel>MONATSABSCHLÜSSE</EuLabel></EuCardHead>
        <p
          v-if="!data.periods.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Noch kein Monatsabschluss.
        </p>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table
            class="w-full border-collapse text-[13px]"
            data-testid="reg-periods"
          >
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-5 py-2.5 font-medium">
                  Monat
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Konten
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Umlauf
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Median
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Zinsen
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Verfall
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Index
                </th>
                <th class="px-5 py-2.5 text-right font-medium">
                  Preise
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="p in data.periods"
                :key="p.period"
                class="border-t border-line font-mono tabular-nums"
              >
                <td class="px-5 py-2 font-sans font-semibold">
                  {{ p.label }}
                </td>
                <td class="px-3 py-2 text-right">
                  {{ p.accounts }}
                </td>
                <td class="px-3 py-2 text-right">
                  {{ formatCredits(p.total) }}
                </td>
                <td class="px-3 py-2 text-right">
                  {{ formatCredits(p.median) }}
                </td>
                <td class="px-3 py-2 text-right text-accent-text">
                  {{ p.interestSum ? `+${formatCredits(p.interestSum)}` : '·' }}
                </td>
                <td class="px-3 py-2 text-right text-danger-text">
                  {{ p.decaySum ? `−${formatCredits(p.decaySum)}` : '·' }}
                </td>
                <td class="px-3 py-2 text-right">
                  {{ p.index != null ? num(p.index) : '–' }}
                </td>
                <td class="px-5 py-2 text-right">
                  {{ p.priceChanges || '·' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>
    </template>
  </div>
</template>

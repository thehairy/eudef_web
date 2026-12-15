<script setup lang="ts">
import { DEPOSIT_SOURCE_LABEL, type DepositLink, type DepositSource, depositFactor, depositInterest, depositMonthly, depositRate, formatCredits, formatGermanDate } from '@eudef/domain'
import { apiError } from '~/utils/format'

/*
 * Adminpanel › Shop › Credits, Reiter Festgeld (FED-13, nur Superuser): Grenzen und vorzeitiges Auflösen, Laufzeiten mit
 * Grundzins (Vergleich mit dem Monatszins der Regler), Kopplung an die Inflation mit Simulator, Übersicht aller Anlagen.
 * Gespeichertes gilt für neue Anlagen; laufende behalten ihren Satz.
 */
const { data, refresh, error } = await useFetch('/api/admin/credits/deposits')
const toast = useToast()

const form = reactive({
  enabled: false, minAmount: '', maxTotal: '', maxCount: '', early: 'fee' as 'no' | 'forfeit' | 'fee', earlyFeePct: '', allowRenew: true,
  tiers: [] as { days: string, pct: string }[],
  source: 'index' as DepositSource, direction: 'up' as 'up' | 'down', strength: '', min: '', max: '', excludeFromIndex: true,
})
const str = (n: number) => String(n).replace('.', ',')
function fill() {
  const st = data.value?.settings
  if (!st) return
  Object.assign(form, {
    enabled: st.enabled, minAmount: String(st.minAmount), maxTotal: String(st.maxTotal), maxCount: String(st.maxCount), early: st.early,
    earlyFeePct: str(st.earlyFeePct), allowRenew: st.allowRenew, tiers: st.tiers.map(t => ({ days: String(t.days), pct: str(t.pct) })),
    source: st.link.source, direction: st.link.direction, strength: String(st.link.strength), min: str(st.link.min), max: str(st.link.max),
    excludeFromIndex: st.link.excludeFromIndex,
  })
  sim.value = Math.round(data.value?.values[st.link.source].value ?? 100)
}
const sim = ref(100)
watch(data, fill, { immediate: true })

const dec = (v: string) => {
  const n = Number(v.trim().replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
const whole = (v: string) => Math.max(0, Math.round(dec(v)))
const body = computed(() => ({
  enabled: form.enabled,
  minAmount: Math.max(1, whole(form.minAmount)),
  maxTotal: whole(form.maxTotal),
  maxCount: whole(form.maxCount),
  early: form.early,
  earlyFeePct: Math.min(100, Math.max(0, dec(form.earlyFeePct))),
  allowRenew: form.allowRenew,
  tiers: form.tiers.map(t => ({ days: Math.max(1, whole(t.days)), pct: Math.max(0, Math.round(dec(t.pct) * 10) / 10) })),
  link: { source: form.source, direction: form.direction, strength: whole(form.strength), min: Math.max(0, dec(form.min)), max: Math.max(0, dec(form.max)), excludeFromIndex: form.excludeFromIndex },
}))
const saved = computed(() => {
  const st = data.value?.settings
  if (!st) return null
  const { priceBase: _pb, ...link } = st.link
  return { enabled: st.enabled, minAmount: st.minAmount, maxTotal: st.maxTotal, maxCount: st.maxCount, early: st.early, earlyFeePct: st.earlyFeePct, allowRenew: st.allowRenew, tiers: st.tiers, link }
})
const dirty = computed(() => JSON.stringify(body.value) !== JSON.stringify(saved.value))

const link = computed<DepositLink>(() => ({ ...body.value.link, priceBase: null }))
const nowValue = computed(() => (form.source === 'none' ? null : data.value?.values[form.source].value ?? null))
const factorNow = computed(() => depositFactor(nowValue.value, link.value))
const rateAt = (pct: number, v: number | null) => depositRate(pct, v, link.value)
const simMax = computed(() => Math.max(...body.value.tiers.map(t => t.pct * Math.max(1, link.value.max)), 1))
const fac = (f: number) => (Math.round(f * 100) / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 })
const pct = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
const cur = computed(() => data.value?.currency ?? 'Credits')

const SOURCES: { key: DepositSource, text: string }[] = [
  { key: 'index', text: 'Umlauf je Konto im Verhältnis zum Preis des Bezugs-Items (gibt es schon unter Regler). Misst die Kaufkraft der Credits.' },
  { key: 'prices', text: 'Durchschnittspreis aller Katalog-Produkte gegen die Basis. Bewegt sich nur, wenn Preise geändert werden (von Hand oder Preisautomatik).' },
  { key: 'money', text: 'Umlauf heute gegen den Umlauf vor 30 Tagen. Reagiert schnell, schwankt aber nach Abrechnungen stark.' },
  { key: 'none', text: 'Die Grundzinsen gelten immer, unabhängig von der Inflation.' },
]

function addTier() {
  const last = form.tiers[form.tiers.length - 1]
  form.tiers.push(last ? { days: String(whole(last.days) * 2), pct: str(Math.round(dec(last.pct) * 20) / 10) } : { days: '30', pct: '3' })
}

const busy = ref(false)
async function save() {
  busy.value = true
  try {
    await $fetch('/api/admin/credits/deposits', { method: 'PATCH', body: body.value })
    toast.add({ title: 'Gespeichert. Gilt für neue Anlagen, laufende behalten ihren Satz.', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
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
        Solange Credits aus sind, kann niemand Festgeld anlegen. Fällige Anlagen werden trotzdem ausgezahlt.
      </EuNotice>
      <p class="m-0 text-[14px] text-ink-soft">
        Mitglieder legen {{ cur }} für eine feste Laufzeit an (Meine Bibliothek › Festgeld). Die {{ cur }} sind bis zum Ende gesperrt und kommen dann
        mit Zinsen zurück. Der Zinssatz wird beim Anlegen aus Grundzins und Inflation berechnet und gilt fest für die ganze Laufzeit. Fällige
        Anlagen zahlt ein Job täglich gegen 4 Uhr aus.
      </p>

      <EuCard>
        <EuCardHead>
          <EuLabel>FESTGELD</EuLabel>
          <EuChip
            size="s"
            :variant="data.settings.enabled ? 'ok' : 'muted'"
          >
            {{ data.settings.enabled ? 'An' : 'Aus' }}
          </EuChip>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-4">
          <EuCheckLabel
            v-model="form.enabled"
            data-testid="dep-enabled"
          >
            Mitglieder können {{ cur }} als Festgeld anlegen
          </EuCheckLabel>
          <div class="flex flex-wrap gap-4">
            <EuField
              label="Mindestbetrag"
              hint="je Anlage"
              class="w-36"
            >
              <EuInput
                v-model="form.minAmount"
                inputmode="numeric"
                data-testid="dep-min"
              />
            </EuField>
            <EuField
              label="Höchstens angelegt"
              hint="je Mitglied gleichzeitig; 0 = keine Grenze"
              class="w-40"
            >
              <EuInput
                v-model="form.maxTotal"
                inputmode="numeric"
                data-testid="dep-max"
              />
            </EuField>
            <EuField
              label="Anlagen gleichzeitig"
              hint="0 = keine Grenze"
              class="w-40"
            >
              <EuInput
                v-model="form.maxCount"
                inputmode="numeric"
                data-testid="dep-count"
              />
            </EuField>
          </div>
          <div class="flex flex-wrap items-start gap-4">
            <EuField
              label="Vorzeitig auflösen"
              class="w-72"
            >
              <EuInput
                v-model="form.early"
                as="select"
                data-testid="dep-early"
              >
                <option value="no">
                  Nicht möglich
                </option>
                <option value="forfeit">
                  Möglich, Zinsen verfallen
                </option>
                <option value="fee">
                  Möglich, Zinsen verfallen + Gebühr
                </option>
              </EuInput>
            </EuField>
            <EuField
              v-if="form.early === 'fee'"
              label="Gebühr (%)"
              hint="auf den Betrag; Senke"
              class="w-32"
            >
              <EuInput
                v-model="form.earlyFeePct"
                inputmode="decimal"
                data-testid="dep-fee"
              />
            </EuField>
          </div>
          <EuCheckLabel
            v-model="form.allowRenew"
            data-testid="dep-renew"
          >
            Mitglieder dürfen „automatisch neu anlegen“ wählen
          </EuCheckLabel>
        </div>
      </EuCard>

      <EuCard>
        <EuCardHead><EuLabel>LAUFZEITEN UND GRUNDZINS</EuLabel></EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-4">
          <p class="m-0 text-[13px] text-ink-muted">
            Der Grundzins gilt für die ganze Laufzeit bei Index 100.
            <template v-if="data.monthly.enabled">
              Zum Vergleich der normale Monatszins aus den Reglern: {{ pct(data.monthly.pct) }} % im Monat<template v-if="data.monthly.maxBalance">
                , verzinst bis {{ formatCredits(data.monthly.maxBalance) }}
              </template><template v-if="data.monthly.cap">
                , höchstens {{ formatCredits(data.monthly.cap) }} je Monat
              </template>.
            </template>
            <template v-else>
              Der normale Monatszins aus den Reglern ist aus.
            </template>
            Festgeld sollte im Monat mehr bringen, sonst lohnt das Sperren nicht.
          </p>
        </div>
        <div class="overflow-x-auto border-t border-line">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-5 py-2.5 font-medium">
                  Laufzeit (Tage)
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Grundzins (%)
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  ≈ im Monat
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Heute
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Beispiel 500
                </th>
                <th class="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(t, i) in form.tiers"
                :key="i"
                class="border-t border-line align-middle"
                data-testid="dep-tier"
              >
                <td class="px-5 py-2">
                  <EuInput
                    v-model="t.days"
                    inputmode="numeric"
                    class="w-24"
                    :aria-label="`Laufzeit ${i + 1} in Tagen`"
                    data-testid="dep-tier-days"
                  />
                </td>
                <td class="px-3 py-2">
                  <EuInput
                    v-model="t.pct"
                    inputmode="decimal"
                    class="w-24"
                    :aria-label="`Grundzins ${i + 1} in Prozent`"
                    data-testid="dep-tier-pct"
                  />
                </td>
                <td class="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">
                  {{ pct(depositMonthly(dec(t.pct), whole(t.days))) }} %
                  <EuChip
                    v-if="data.monthly.enabled && depositMonthly(dec(t.pct), whole(t.days)) <= data.monthly.pct"
                    size="s"
                    variant="pending"
                  >
                    unter Monatszins
                  </EuChip>
                </td>
                <td class="px-3 py-2 text-right font-mono tabular-nums text-accent-text">
                  {{ pct(rateAt(dec(t.pct), nowValue)) }} %
                </td>
                <td class="px-3 py-2 font-mono tabular-nums text-ok-text">
                  {{ formatCredits(depositInterest(500, rateAt(dec(t.pct), nowValue)), { sign: true }) }}
                </td>
                <td class="px-5 py-2 text-right">
                  <EuButton
                    size="s"
                    variant="ghost"
                    data-testid="dep-tier-remove"
                    @click="form.tiers.splice(i, 1)"
                  >
                    Entfernen
                  </EuButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="border-t border-line px-5 py-3">
          <EuButton
            size="s"
            data-testid="dep-tier-add"
            @click="addTier"
          >
            + Laufzeit
          </EuButton>
        </div>
      </EuCard>

      <EuCard>
        <EuCardHead>
          <EuLabel>KOPPLUNG AN DIE INFLATION</EuLabel>
          <EuChip
            v-if="form.source === 'none'"
            size="s"
          >
            Aus
          </EuChip>
          <span
            v-else
            class="font-mono text-[12px] text-accent-text"
            data-testid="dep-factor"
          >Faktor heute ×{{ fac(factorNow) }}</span>
        </EuCardHead>
        <div class="flex flex-col gap-4 px-5 py-4">
          <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
            <legend class="mb-1.5 text-[13px] text-ink-muted">
              Was gilt als Inflation?
            </legend>
            <label
              v-for="src in SOURCES"
              :key="src.key"
              class="flex cursor-pointer items-start gap-2.5 rounded-md border border-line px-3 py-2.5 has-checked:border-accent has-checked:bg-accent-soft"
              data-testid="dep-source"
            >
              <input
                v-model="form.source"
                type="radio"
                name="dep-source"
                :value="src.key"
                class="mt-[3px] size-[18px] flex-none [accent-color:var(--accent)]"
              >
              <span class="flex flex-col gap-0.5 text-[13px] text-ink-muted">
                <b class="text-[14px] font-semibold text-ink">{{ DEPOSIT_SOURCE_LABEL[src.key] }}<EuChip
                  v-if="src.key === 'index'"
                  size="s"
                  variant="ok"
                  class="ml-1.5 align-[2px]"
                >Vorschlag</EuChip></b>
                <span>{{ src.text }}</span>
                <span class="font-mono text-[12px] text-accent-text">{{ data.values[src.key].text }}</span>
              </span>
            </label>
          </fieldset>
          <template v-if="form.source !== 'none'">
            <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
              <legend class="mb-1.5 text-[13px] text-ink-muted">
                Richtung
              </legend>
              <label class="flex cursor-pointer items-start gap-2.5 rounded-md border border-line px-3 py-2.5 has-checked:border-accent has-checked:bg-accent-soft">
                <input
                  v-model="form.direction"
                  type="radio"
                  name="dep-dir"
                  value="up"
                  class="mt-[3px] size-[18px] flex-none [accent-color:var(--accent)]"
                  data-testid="dep-dir-up"
                >
                <span class="flex flex-col gap-0.5 text-[13px] text-ink-muted">
                  <b class="text-[14px] font-semibold text-ink">Zins steigt mit der Inflation<EuChip
                    size="s"
                    variant="ok"
                    class="ml-1.5 align-[2px]"
                  >Vorschlag</EuChip></b>
                  <span>Wie bei einer Bank: Wer anlegt, bekommt den Wertverlust ausgeglichen. Lockt bei Inflation {{ cur }} aus dem Umlauf.</span>
                </span>
              </label>
              <label class="flex cursor-pointer items-start gap-2.5 rounded-md border border-line px-3 py-2.5 has-checked:border-accent has-checked:bg-accent-soft">
                <input
                  v-model="form.direction"
                  type="radio"
                  name="dep-dir"
                  value="down"
                  class="mt-[3px] size-[18px] flex-none [accent-color:var(--accent)]"
                  data-testid="dep-dir-down"
                >
                <span class="flex flex-col gap-0.5 text-[13px] text-ink-muted">
                  <b class="text-[14px] font-semibold text-ink">Zins sinkt mit der Inflation</b>
                  <span>Bremse: Bei viel Geld im Umlauf werden weniger neue {{ cur }} als Zinsen geschaffen.</span>
                </span>
              </label>
            </fieldset>
            <div class="flex flex-wrap gap-4">
              <EuField
                label="Stärke (%)"
                hint="100 = Index 110 → ×1,1"
                class="w-32"
              >
                <EuInput
                  v-model="form.strength"
                  inputmode="numeric"
                  data-testid="dep-strength"
                />
              </EuField>
              <EuField
                label="Untergrenze (×)"
                hint="vom Grundzins"
                class="w-32"
              >
                <EuInput
                  v-model="form.min"
                  inputmode="decimal"
                  data-testid="dep-fmin"
                />
              </EuField>
              <EuField
                label="Obergrenze (×)"
                hint="vom Grundzins"
                class="w-32"
              >
                <EuInput
                  v-model="form.max"
                  inputmode="decimal"
                  data-testid="dep-fmax"
                />
              </EuField>
            </div>
            <div class="rounded-md border border-dashed border-line-strong px-3 py-2.5 font-mono text-[13px] break-words text-ink-soft">
              Zinssatz = Grundzins × (1 {{ form.direction === 'up' ? '+' : '−' }} {{ fac(body.link.strength / 100) }} × (Wert − 100) ÷ 100), zwischen ×{{ fac(body.link.min) }} und ×{{ fac(body.link.max) }}, auf eine Nachkommastelle
            </div>
            <EuCheckLabel
              v-if="form.source === 'index'"
              v-model="form.excludeFromIndex"
              data-testid="dep-exclude"
            >
              Festgeld zählt nicht zum Umlauf im Index (Anlegen senkt den Index, das bremst sich selbst)
            </EuCheckLabel>
            <div class="flex flex-col gap-2 rounded-md border border-line bg-surface-100 px-4 py-3">
              <label
                for="dep-sim"
                class="text-[13px] text-ink-muted"
              >Ausprobieren: Wert <b class="font-mono text-ink">{{ sim }}</b> → Faktor ×{{ fac(depositFactor(sim, link)) }}</label>
              <input
                id="dep-sim"
                v-model.number="sim"
                type="range"
                min="70"
                max="150"
                step="1"
                class="h-7 w-full max-w-[420px] [accent-color:var(--accent)]"
                data-testid="dep-sim"
              >
              <div
                v-for="t in body.tiers"
                :key="t.days"
                class="flex items-center gap-2.5 text-[13px]"
                data-testid="dep-sim-row"
              >
                <span class="w-[74px] flex-none font-mono text-ink-muted">{{ t.days }} Tage</span>
                <span class="h-[18px] flex-1 overflow-hidden rounded-[3px] bg-surface-300">
                  <span
                    class="block h-full border-r-2 border-accent bg-accent/55"
                    :style="{ width: `${Math.round(rateAt(t.pct, sim) / simMax * 100)}%` }"
                  />
                </span>
                <span class="w-16 flex-none text-right font-mono text-ink">{{ pct(rateAt(t.pct, sim)) }} %</span>
              </div>
            </div>
          </template>
          <div class="flex flex-wrap items-start gap-3 rounded-md border border-line px-4 py-3">
            <EuChip
              size="s"
              variant="pending"
            >
              Achtung
            </EuChip>
            <div class="flex min-w-0 flex-1 flex-col gap-0.5 text-[14px]">
              <b class="font-semibold text-ink">Zinsen sind neue {{ cur }}</b>
              <span class="text-ink-soft">Jede Auszahlung erhöht den Umlauf. Steigt der Zins mit der Inflation, kann sich das hochschaukeln (mehr Zinsen → mehr Umlauf →
                höherer Index → mehr Zinsen). Dagegen helfen Obergrenze, Höchstbetrag und Festgeld aus dem Umlauf herausrechnen. Fällig in 30 Tagen:
                {{ formatCredits(data.overview.interest30, { sign: true }) }} {{ cur }}.</span>
            </div>
          </div>
        </div>
      </EuCard>

      <EuCard>
        <EuCardHead><EuLabel>ÜBERBLICK</EuLabel></EuCardHead>
        <div class="px-5 py-4">
          <EuStats min="180px">
            <EuStat
              label="Angelegt"
              :value="formatCredits(data.overview.total)"
              :sub="`${data.overview.count} ${data.overview.count === 1 ? 'Anlage' : 'Anlagen'} · ${data.overview.members} ${data.overview.members === 1 ? 'Mitglied' : 'Mitglieder'}`"
              data-testid="dep-total"
            />
            <EuStat
              label="Anteil am Umlauf"
              :value="`${data.overview.share} %`"
              sub="vom gesamten Kontostand"
            />
            <EuStat
              label="Zinsen offen"
              :sub="`davon ${formatCredits(data.overview.interest30, { sign: true })} in 30 Tagen`"
            >
              <span class="text-ok-text">{{ formatCredits(data.overview.interest, { sign: true }) }}</span>
            </EuStat>
            <EuStat
              label="Ø Laufzeit"
              :value="`${data.overview.avgDays} T`"
              sub="gewichtet nach Anzahl"
            />
          </EuStats>
        </div>
        <p
          v-if="!data.rows.length"
          class="m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"
        >
          Noch kein Festgeld angelegt.
        </p>
        <div
          v-else
          class="overflow-x-auto border-t border-line"
        >
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-5 py-2.5 font-medium">
                  Mitglied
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
                <th class="px-5 py-2.5 font-medium">
                  Fällig
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in data.rows"
                :key="r.id"
                class="border-t border-line"
                data-testid="dep-row"
              >
                <td class="px-5 py-2 font-semibold text-ink">
                  {{ r.callsign }}
                </td>
                <td class="px-3 py-2 text-right font-mono tabular-nums">
                  {{ formatCredits(r.amount) }}
                </td>
                <td class="px-3 py-2">
                  {{ r.days }} Tage <span class="text-ink-dim">ab {{ formatGermanDate(r.startedOn) }}</span>
                </td>
                <td class="px-3 py-2 text-right font-mono tabular-nums">
                  {{ pct(r.pct) }} %
                </td>
                <td class="px-3 py-2 text-right font-mono tabular-nums text-ok-text">
                  {{ formatCredits(r.interest, { sign: true }) }}
                </td>
                <td class="px-5 py-2">
                  {{ formatGermanDate(r.dueOn) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>

      <div class="sticky bottom-3 z-10 flex justify-end">
        <EuButton
          variant="primary"
          :disabled="busy || !dirty"
          data-testid="dep-save"
          @click="save"
        >
          Festgeld speichern
        </EuButton>
      </div>
    </template>
  </div>
</template>

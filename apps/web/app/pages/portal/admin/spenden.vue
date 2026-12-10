<script setup lang="ts">
import { DONATION_METHODS, DONATION_PERIOD_LABELS, DONATION_PERIODS, type DonationPeriod, donationMethodLabel, EVENT_TYPES, formatEuro, parseEuro, periodLabel, suggestedFee } from '@eudef/domain'
import { apiError, fmtDay } from '~/utils/format'

/*
 * Adminpanel › Shop › Spenden (Punkteshop Paket 6, nur Superuser): Eingänge eintragen (Mitglied, Betrag, Gebühr, Datum,
 * Zustimmung zur Nennung), Spendenziel je Zeitraum und die Einstellungen (Knöpfe, Orte, Ziel, Mindestbetrag, Gebühr,
 * Credits-Bonus). Ein erreichtes Ziel trägt den Bonus als globales Event in die Credits-Regeln ein.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Spenden · Shop · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const toast = useToast()
const period = ref('')
const { data, refresh, error } = await useFetch('/api/admin/donations', { query: computed(() => (period.value ? { period: period.value } : {})) })

type Tab = 'eingaenge' | 'ziele' | 'einstellungen'
const tabs: { key: Tab, label: string }[] = [
  { key: 'eingaenge', label: 'Eingänge' },
  { key: 'ziele', label: 'Spendenziel' },
  { key: 'einstellungen', label: 'Einstellungen' },
]
const tab = ref<Tab>(tabs.some(t => t.key === route.query.reiter) ? route.query.reiter as Tab : 'eingaenge')
watch(tab, t => void router.replace({ query: { ...route.query, reiter: t } }))

const euro = (c: number) => formatEuro(c)
const toEuroInput = (c: number) => (c / 100).toFixed(2).replace('.', ',')
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date())

/* ------------------------------------------------------------------ Eingänge */
const editing = ref<number | null>(null)
const f = reactive({ memberId: '', amount: '', fee: '', receivedOn: today(), method: 'paypal', reference: '', named: false, note: '' })
function resetForm() {
  editing.value = null
  Object.assign(f, { memberId: '', amount: '', fee: '', receivedOn: today(), method: 'paypal', reference: '', named: false, note: '' })
}
function edit(d: NonNullable<typeof data.value>['donations'][number]) {
  editing.value = d.id
  Object.assign(f, {
    memberId: d.memberId ? String(d.memberId) : '', amount: toEuroInput(d.amount), fee: toEuroInput(d.fee), receivedOn: d.receivedOn, method: d.method,
    reference: d.reference ?? '', named: d.named, note: d.note,
  })
}
function suggest() {
  const a = parseEuro(f.amount)
  if (a && data.value) f.fee = toEuroInput(suggestedFee(a, data.value.settings.fee))
}
const busy = ref<string | null>(null)
async function saveDonation() {
  const amount = parseEuro(f.amount)
  const fee = f.fee.trim() ? parseEuro(f.fee) : 0
  if (amount == null || fee == null) {
    toast.add({ title: 'Bitte Betrag und Gebühr in Euro angeben, z. B. 12,50.', color: 'error' })
    return
  }
  busy.value = 'donation'
  try {
    const body = {
      memberId: f.memberId ? Number(f.memberId) : null, amount, fee, receivedOn: f.receivedOn, method: f.method as 'paypal' | 'transfer' | 'other',
      reference: f.reference, named: f.named && !!f.memberId, note: f.note,
    }
    const res = await (editing.value ? $fetch(`/api/admin/donations/${editing.value}`, { method: 'PATCH', body }) : $fetch('/api/admin/donations', { method: 'POST', body }))
    toast.add({ title: 'Gespeichert.', description: res.bonus ? 'Der Credits-Bonus in den Credits-Regeln wurde angepasst.' : undefined, color: 'success' })
    resetForm()
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
const askDelete = ref<number | null>(null)
async function remove(id: number) {
  busy.value = `del${id}`
  try {
    await $fetch(`/api/admin/donations/${id}`, { method: 'DELETE' })
    toast.add({ title: 'Gelöscht.', color: 'success' })
    askDelete.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}

/* ------------------------------------------------------------------ Einstellungen */
const sf = reactive({
  enabled: false, recipient: '', hint: '', buttons: [] as { label: string, url: string }[], places: { dashboard: true, shop: true, landing: false },
  period: 'month' as DonationPeriod, goal: '', overrides: [] as { key: string, amount: string }[], minAmount: '', feePct: '', feeFixed: '',
  bonusEnabled: false, bonusFactor: '200', bonusTypes: [] as string[], publicSum: true, showNames: true,
})
watch(() => data.value?.settings, (v) => {
  if (!v) return
  Object.assign(sf, {
    enabled: v.enabled, recipient: v.recipient, hint: v.hint, buttons: v.buttons.map(b => ({ ...b })), places: { ...v.places },
    period: v.goal.period, goal: toEuroInput(v.goal.amount), overrides: Object.entries(v.goal.overrides).map(([key, a]) => ({ key, amount: toEuroInput(a) })),
    minAmount: toEuroInput(v.minAmount), feePct: String(v.fee.pct).replace('.', ','), feeFixed: toEuroInput(v.fee.fixed),
    bonusEnabled: v.bonus.enabled, bonusFactor: String(v.bonus.factor), bonusTypes: [...v.bonus.types], publicSum: v.publicSum, showNames: v.showNames,
  })
}, { immediate: true })
const periodName = (k: string) => (/^\d{4}(?:-(?:\d{2}|Q[1-4]))?$/.test(k.trim()) ? periodLabel(k.trim()) : '')
const periodHint = computed(() => ({ month: 'z. B. 2027-01', quarter: 'z. B. 2027-Q1', year: 'z. B. 2027' })[sf.period])
function toggleType(k: string) {
  const i = sf.bonusTypes.indexOf(k)
  if (i >= 0) sf.bonusTypes.splice(i, 1)
  else sf.bonusTypes.push(k)
}
async function saveSettings() {
  const goal = parseEuro(sf.goal || '0')
  const min = parseEuro(sf.minAmount || '0')
  const fixed = parseEuro(sf.feeFixed || '0')
  const pct = Number(sf.feePct.replace(',', '.'))
  const overrides: Record<string, number> = {}
  for (const o of sf.overrides) {
    const a = parseEuro(o.amount || '0')
    if (!o.key.trim() || a == null) continue
    overrides[o.key.trim()] = a
  }
  if (goal == null || min == null || fixed == null || !Number.isFinite(pct)) {
    toast.add({ title: 'Bitte Beträge in Euro angeben, z. B. 150 oder 0,35.', color: 'error' })
    return
  }
  busy.value = 'settings'
  try {
    await $fetch('/api/admin/donations/settings', {
      method: 'PATCH',
      body: {
        enabled: sf.enabled, recipient: sf.recipient, hint: sf.hint, buttons: sf.buttons.filter(b => b.label.trim() || b.url.trim()), places: sf.places,
        goal: { period: sf.period, amount: goal, overrides }, minAmount: min, fee: { pct, fixed },
        bonus: { enabled: sf.bonusEnabled, factor: Math.trunc(Number(sf.bonusFactor) || 100), types: sf.bonusTypes as ('main_event' | 'off_duty' | 'drill' | 'training')[] },
        publicSum: sf.publicSum, showNames: sf.showNames,
      },
    })
    toast.add({ title: 'Einstellungen gespeichert.', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
</script>

<template>
  <PortalPage title="Spenden">
    <div class="flex flex-col gap-5">
      <EuNotice
        v-if="error"
        variant="danger"
        title="Nicht geladen"
      >
        {{ apiError(error).message }}
      </EuNotice>
      <template v-else-if="data">
        <EuTabs
          v-model="tab"
          :items="tabs"
          label="Spenden"
          testid-prefix="donations-tab-"
        />
        <EuNotice
          v-if="!data.settings.enabled"
          variant="info"
          title="Spenden sind aus"
        >
          Mitglieder sehen weder Ziel noch Knöpfe, bis sie unter Einstellungen eingeschaltet sind (und der Feature-Schalter
          shop.donations für sie gilt). Eintragen geht trotzdem.
        </EuNotice>

        <!-- Eingänge -->
        <template v-if="tab === 'eingaenge'">
          <EuCard>
            <EuCardHead><EuLabel>{{ editing ? 'SPENDE BEARBEITEN' : 'SPENDE EINTRAGEN' }}</EuLabel></EuCardHead>
            <form
              class="flex flex-col gap-3 px-5 py-4"
              data-testid="donation-form"
              @submit.prevent="saveDonation"
            >
              <div class="flex flex-wrap items-start gap-3">
                <EuField
                  label="Mitglied"
                  class="w-56"
                >
                  <EuInput
                    v-model="f.memberId"
                    as="select"
                    data-testid="donation-member"
                  >
                    <option value="">
                      nicht zugeordnet
                    </option>
                    <option
                      v-for="m in data.members"
                      :key="m.id"
                      :value="String(m.id)"
                    >
                      {{ m.callsign }}
                    </option>
                  </EuInput>
                </EuField>
                <EuField
                  label="Betrag (€)"
                  class="w-32"
                >
                  <EuInput
                    v-model="f.amount"
                    inputmode="decimal"
                    required
                    data-testid="donation-amount"
                    @blur="!f.fee && suggest()"
                  />
                </EuField>
                <EuField
                  label="Gebühr (€)"
                  class="w-32"
                  :hint="`Vorschlag: ${data.settings.fee.pct} % + ${euro(data.settings.fee.fixed)}`"
                >
                  <EuInput
                    v-model="f.fee"
                    inputmode="decimal"
                    data-testid="donation-fee"
                  />
                </EuField>
                <EuField
                  label="Eingang am"
                  class="w-44"
                >
                  <EuInput
                    v-model="f.receivedOn"
                    type="date"
                    required
                    data-testid="donation-date"
                  />
                </EuField>
                <EuField
                  label="Weg"
                  class="w-36"
                >
                  <EuInput
                    v-model="f.method"
                    as="select"
                  >
                    <option
                      v-for="m in DONATION_METHODS"
                      :key="m.key"
                      :value="m.key"
                    >
                      {{ m.label }}
                    </option>
                  </EuInput>
                </EuField>
                <EuField
                  label="Referenz (optional)"
                  class="w-56"
                  hint="z. B. Transaktionsnummer"
                >
                  <EuInput
                    v-model="f.reference"
                    class="font-mono"
                    :maxlength="64"
                    data-testid="donation-reference"
                  />
                </EuField>
              </div>
              <EuField label="Notiz (nur für Superuser)">
                <EuInput
                  v-model="f.note"
                  :maxlength="500"
                />
              </EuField>
              <EuCheckLabel
                v-model="f.named"
                :disabled="!f.memberId"
                data-testid="donation-named-admin"
              >
                Mitglied hat der Nennung zugestimmt (sonst anonym; das Mitglied kann es selbst ändern)
              </EuCheckLabel>
              <div class="flex gap-2">
                <EuButton
                  type="submit"
                  variant="primary"
                  :disabled="!!busy"
                  data-testid="donation-save"
                >
                  {{ editing ? 'Speichern' : 'Eintragen' }}
                </EuButton>
                <EuButton
                  v-if="editing"
                  variant="ghost"
                  @click="resetForm"
                >
                  Abbrechen
                </EuButton>
              </div>
            </form>
          </EuCard>

          <div class="flex flex-wrap items-end gap-3">
            <EuField
              label="Zeitraum"
              size="s"
            >
              <EuInput
                v-model="period"
                as="select"
                size="s"
                data-testid="donations-period"
              >
                <option value="">
                  Alle
                </option>
                <option
                  v-for="p in data.periods"
                  :key="p.key"
                  :value="p.key"
                >
                  {{ p.label }}
                </option>
              </EuInput>
            </EuField>
            <span class="ml-auto text-[12px] text-ink-dim">{{ data.donations.length }} Eingänge, zusammen {{ euro(data.donations.reduce((a, d) => a + d.amount, 0)) }}</span>
          </div>
          <EuCard data-testid="donations-list">
            <p
              v-if="!data.donations.length"
              class="m-0 px-5 py-4 text-[14px] text-ink-muted"
            >
              Noch keine Spenden.
            </p>
            <section
              v-for="d in data.donations"
              :key="d.id"
              class="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line px-5 py-3 last:border-b-0"
              data-testid="donation-row"
            >
              <span class="w-24 text-[13px] text-ink-muted">{{ fmtDay(d.receivedOn) }}</span>
              <b class="w-40 text-[14px] text-ink">{{ d.callsign ?? 'nicht zugeordnet' }}</b>
              <span class="font-mono text-[14px] text-ink tabular-nums">{{ euro(d.amount) }}</span>
              <span class="text-[12px] text-ink-muted">Gebühr {{ euro(d.fee) }} · zählt {{ euro(d.counted) }} · {{ donationMethodLabel(d.method) }}<template v-if="d.reference">
                · <span class="font-mono">{{ d.reference }}</span>
              </template></span>
              <EuChip
                size="s"
                :variant="d.named ? 'ok' : 'dim'"
              >
                {{ d.named ? 'genannt' : 'anonym' }}
              </EuChip>
              <span class="ml-auto flex gap-1.5">
                <EuButton
                  size="s"
                  variant="ghost"
                  data-testid="donation-edit"
                  @click="edit(d)"
                >
                  Bearbeiten
                </EuButton>
                <EuButton
                  v-if="askDelete !== d.id"
                  size="s"
                  variant="ghost"
                  data-testid="donation-delete"
                  @click="askDelete = d.id"
                >
                  Löschen
                </EuButton>
                <EuButton
                  v-else
                  size="s"
                  variant="danger"
                  :disabled="!!busy"
                  data-testid="donation-delete-confirm"
                  @click="remove(d.id)"
                >
                  Wirklich löschen
                </EuButton>
              </span>
              <p
                v-if="d.note"
                class="m-0 w-full text-[12px] text-ink-dim"
              >
                {{ d.note }}
              </p>
            </section>
          </EuCard>
        </template>

        <!-- Spendenziel -->
        <template v-else-if="tab === 'ziele'">
          <EuCard data-testid="donations-goal">
            <EuCardHead>
              <EuLabel>AKTUELL: {{ data.goal.label.toUpperCase() }}</EuLabel>
              <EuChip
                size="s"
                :variant="data.goal.reached ? 'ok' : 'pending'"
              >
                {{ data.goal.reached ? 'erreicht' : `${data.goal.pct} %` }}
              </EuChip>
            </EuCardHead>
            <div class="flex flex-col gap-3 px-5 py-4 text-[14px] text-ink-soft">
              <p class="m-0">
                <b class="font-mono text-ink">{{ euro(data.goal.counted) }}</b> von {{ data.goal.goal ? euro(data.goal.goal) : 'kein Ziel' }}
                aus {{ data.goal.count }} {{ data.goal.count === 1 ? 'Spende' : 'Spenden' }}.
              </p>
              <div
                class="h-2.5 overflow-hidden rounded-full bg-bg-deep"
                role="progressbar"
                :aria-valuenow="Math.min(100, data.goal.pct)"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-label="Spendenziel"
              >
                <div
                  class="h-full rounded-full"
                  :class="data.goal.reached ? 'bg-ok-text' : 'bg-accent'"
                  :style="{ width: `${Math.min(100, data.goal.pct)}%` }"
                />
              </div>
              <p
                v-if="data.goal.bonus"
                class="m-0 text-[13px]"
                data-testid="donations-goal-bonus"
              >
                <template v-if="data.goal.bonus.active">
                  Credits-Bonus läuft: {{ data.goal.bonus.active.title }} bis {{ fmtDay(data.goal.bonus.active.to) }}.
                </template>
                <template v-if="data.goal.bonus.planned">
                  Geplant: {{ data.goal.bonus.planned.title }} ab {{ fmtDay(data.goal.bonus.planned.from) }} ({{ data.goal.bonus.factor }} %).
                </template>
                <template v-if="!data.goal.bonus.active && !data.goal.bonus.planned">
                  Noch kein Bonus. Wird das Ziel erreicht, gibt es im Folgezeitraum {{ data.goal.bonus.factor }} % auf die Teilnahme.
                </template>
                Steht unter Shop › Credits › Regeln bei den globalen Events.
              </p>
            </div>
          </EuCard>
          <EuCard>
            <EuCardHead><EuLabel>ZEITRÄUME</EuLabel></EuCardHead>
            <p
              v-if="!data.periods.length"
              class="m-0 px-5 py-4 text-[14px] text-ink-muted"
            >
              Noch keine Spenden.
            </p>
            <div
              v-for="p in data.periods"
              :key="p.key"
              class="flex flex-wrap items-center gap-4 border-b border-line px-5 py-2.5 text-[14px] last:border-b-0"
              data-testid="donations-period-row"
            >
              <span class="w-36">{{ p.label }}</span>
              <span class="font-mono tabular-nums">{{ euro(p.counted) }}</span>
              <span class="text-ink-muted">von {{ p.goal ? euro(p.goal) : '—' }}</span>
              <EuChip
                v-if="p.goal"
                size="s"
                :variant="p.reached ? 'ok' : 'dim'"
              >
                {{ p.reached ? 'erreicht' : `${p.pct} %` }}
              </EuChip>
            </div>
          </EuCard>
        </template>

        <!-- Einstellungen -->
        <EuCard
          v-else
          data-testid="donations-settings"
        >
          <fieldset class="m-0 flex flex-col gap-5 border-0 px-5 py-4">
            <EuCheckLabel
              v-model="sf.enabled"
              data-testid="donations-enabled"
            >
              Spenden einschalten (Ziel und Knöpfe für Mitglieder)
            </EuCheckLabel>
            <div class="flex flex-wrap items-start gap-3">
              <EuField
                label="Empfänger"
                class="w-72"
                hint="Wer das Geld bekommt; muss auch in Impressum und Datenschutz stehen."
              >
                <EuInput
                  v-model="sf.recipient"
                  :maxlength="120"
                  data-testid="donations-recipient"
                />
              </EuField>
              <EuField
                label="Hinweis bei den Knöpfen"
                class="min-w-72 flex-1"
              >
                <EuInput
                  v-model="sf.hint"
                  :maxlength="300"
                />
              </EuField>
            </div>

            <section class="flex flex-col gap-2 border-t border-line pt-4">
              <EuLabel>KNÖPFE</EuLabel>
              <p class="m-0 text-[12px] text-ink-muted">
                Jeder Knopf öffnet einen Link in einem neuen Tab, z. B. https://www.paypal.me/name/5 für 5 €.
              </p>
              <div
                v-for="(btn, bi) in sf.buttons"
                :key="bi"
                class="flex flex-wrap items-end gap-2"
              >
                <EuField
                  label="Beschriftung"
                  class="w-48"
                  size="s"
                >
                  <EuInput
                    v-model="btn.label"
                    size="s"
                    :maxlength="40"
                    data-testid="donations-button-label"
                  />
                </EuField>
                <EuField
                  label="Link"
                  class="min-w-72 flex-1"
                  size="s"
                >
                  <EuInput
                    v-model="btn.url"
                    size="s"
                    :maxlength="300"
                    placeholder="https …"
                    data-testid="donations-button-url"
                  />
                </EuField>
                <EuButton
                  size="s"
                  variant="ghost"
                  @click="sf.buttons.splice(bi, 1)"
                >
                  Entfernen
                </EuButton>
              </div>
              <EuButton
                v-if="sf.buttons.length < 6"
                size="s"
                class="self-start"
                data-testid="donations-button-add"
                @click="sf.buttons.push({ label: '', url: '' })"
              >
                + Knopf
              </EuButton>
            </section>

            <section class="flex flex-col gap-2 border-t border-line pt-4">
              <EuLabel>WO</EuLabel>
              <div class="flex flex-wrap gap-4">
                <EuCheckLabel v-model="sf.places.dashboard">
                  Dashboard
                </EuCheckLabel>
                <EuCheckLabel v-model="sf.places.shop">
                  Shop
                </EuCheckLabel>
                <EuCheckLabel v-model="sf.places.landing">
                  Startseite (Baustein „Spendenziel“ im Landingpage-Editor)
                </EuCheckLabel>
              </div>
              <p class="m-0 text-[12px] text-ink-muted">
                Unter Meine Bibliothek › Spenden sieht jedes Mitglied seine eigenen Spenden.
              </p>
            </section>

            <section class="flex flex-col gap-3 border-t border-line pt-4">
              <EuLabel>SPENDENZIEL</EuLabel>
              <div class="flex flex-wrap items-start gap-3">
                <EuField
                  label="Zeitraum"
                  class="w-40"
                >
                  <EuInput
                    v-model="sf.period"
                    as="select"
                    data-testid="donations-goal-period"
                  >
                    <option
                      v-for="p in DONATION_PERIODS"
                      :key="p"
                      :value="p"
                    >
                      {{ DONATION_PERIOD_LABELS[p] }}
                    </option>
                  </EuInput>
                </EuField>
                <EuField
                  label="Ziel je Zeitraum (€)"
                  class="w-44"
                  hint="0 = kein Ziel"
                >
                  <EuInput
                    v-model="sf.goal"
                    inputmode="decimal"
                    data-testid="donations-goal-amount"
                  />
                </EuField>
                <EuField
                  label="Mindestbetrag (€)"
                  class="w-44"
                  hint="Ab hier zählt der volle Betrag, darunter nach Gebühren."
                >
                  <EuInput
                    v-model="sf.minAmount"
                    inputmode="decimal"
                    data-testid="donations-min"
                  />
                </EuField>
                <EuField
                  label="Gebühr (%)"
                  class="w-28"
                >
                  <EuInput
                    v-model="sf.feePct"
                    inputmode="decimal"
                  />
                </EuField>
                <EuField
                  label="+ fest (€)"
                  class="w-28"
                  hint="nur Vorschlag beim Eintragen"
                >
                  <EuInput
                    v-model="sf.feeFixed"
                    inputmode="decimal"
                  />
                </EuField>
              </div>
              <div class="flex flex-col gap-2">
                <span class="text-[13px] text-ink-muted">Abweichendes Ziel für einzelne Zeiträume</span>
                <div
                  v-for="(o, i) in sf.overrides"
                  :key="i"
                  class="flex flex-wrap items-end gap-2"
                >
                  <EuField
                    label="Zeitraum"
                    class="w-36"
                    size="s"
                    :hint="periodHint"
                  >
                    <EuInput
                      v-model="o.key"
                      size="s"
                      class="font-mono"
                      :maxlength="7"
                    />
                  </EuField>
                  <EuField
                    label="Ziel (€)"
                    class="w-32"
                    size="s"
                    :hint="periodName(o.key)"
                  >
                    <EuInput
                      v-model="o.amount"
                      size="s"
                      inputmode="decimal"
                    />
                  </EuField>
                  <EuButton
                    size="s"
                    variant="ghost"
                    @click="sf.overrides.splice(i, 1)"
                  >
                    Entfernen
                  </EuButton>
                </div>
                <EuButton
                  size="s"
                  class="self-start"
                  @click="sf.overrides.push({ key: '', amount: '' })"
                >
                  + Abweichendes Ziel
                </EuButton>
              </div>
              <div class="flex flex-wrap gap-4">
                <EuCheckLabel v-model="sf.publicSum">
                  Summe öffentlich (Mitglieder und Startseite)
                </EuCheckLabel>
                <EuCheckLabel v-model="sf.showNames">
                  Spender mit Zustimmung beim Ziel nennen
                </EuCheckLabel>
              </div>
            </section>

            <section class="flex flex-col gap-3 border-t border-line pt-4">
              <EuLabel>CREDITS-BONUS</EuLabel>
              <EuNotice
                variant="warn"
                title="Bohemia-Regeln"
              >
                Bohemia erlaubt keine Belohnungen für Geld, die an Spielinhalte gekoppelt sind. Credits kaufen Arsenal-Items;
                die Kopplung ist bewusst so entschieden und hier abschaltbar.
              </EuNotice>
              <EuCheckLabel
                v-model="sf.bonusEnabled"
                data-testid="donations-bonus-enabled"
              >
                Erreichtes Ziel schaltet im Folgezeitraum einen Credits-Bonus für alle frei
              </EuCheckLabel>
              <div class="flex flex-wrap items-start gap-3">
                <EuField
                  label="Faktor auf die Teilnahme (%)"
                  class="w-56"
                  hint="200 = doppelte Credits"
                >
                  <EuInput
                    v-model="sf.bonusFactor"
                    inputmode="numeric"
                    data-testid="donations-bonus-factor"
                  />
                </EuField>
                <div class="flex flex-col gap-1.5">
                  <span class="text-[13px] text-ink-muted">Eventtypen (keiner = alle)</span>
                  <div class="flex flex-wrap gap-1.5">
                    <EuButton
                      v-for="t in EVENT_TYPES"
                      :key="t.key"
                      size="s"
                      :variant="sf.bonusTypes.includes(t.key) ? 'primary' : 'secondary'"
                      :aria-pressed="sf.bonusTypes.includes(t.key)"
                      @click="toggleType(t.key)"
                    >
                      {{ t.label }}
                    </EuButton>
                  </div>
                </div>
              </div>
            </section>

            <EuButton
              variant="primary"
              size="s"
              class="self-start"
              :disabled="!!busy"
              data-testid="donations-settings-save"
              @click="saveSettings"
            >
              Speichern
            </EuButton>
          </fieldset>
        </EuCard>
      </template>
    </div>
  </PortalPage>
</template>

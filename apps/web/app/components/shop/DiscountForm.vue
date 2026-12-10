<script setup lang="ts">
import { apiError } from '~/utils/format'
import { berlinLocal, localToIso } from '~/utils/mission'

/*
 * Adminpanel › Shop › Aktionen & Gutscheine: Formular für ein Event (Rabatt in Prozent für Produkte, Tags und Typen),
 * eine Aktion (Sonderpreis oder Prozent für einzelne Produkte, optional Stückzahl) oder einen Gutschein (Code, Prozent
 * oder fester Betrag, Einlösungen, Zielgruppe). Nie unter dem Mindestpreis eines Produkts; das prüft der Preis selbst.
 */
type Kind = 'event' | 'offer' | 'coupon'
interface Item {
  id: number
  title: string
  mode: string
  value: number
  productIds: number[]
  tagIds: number[]
  types: string[]
  startsAt: string | null
  endsAt: string | null
  active: boolean
  stock?: number | null
  code?: string
  memberIds?: number[]
  maxTotal?: number | null
  maxPerMember?: number | null
}
const props = defineProps<{
  kind: Kind
  item: Item | null
  products: { id: number, name: string, type: string, price: number, minPrice: number | null }[]
  tags: { id: number, name: string }[]
  members: { id: number, callsign: string }[]
  currency: string
}>()
const emit = defineEmits<{ saved: [], cancel: [] }>()
const toast = useToast()

const TYPES = [
  { key: 'permanent', label: 'Dauerhaft' },
  { key: 'subscription', label: 'Abo' },
  { key: 'seasonal', label: 'Saisonal' },
  { key: 'custom', label: 'Individuell' },
] as const
const it = props.item
const f = reactive({
  title: it?.title ?? '',
  code: it?.code ?? '',
  mode: it?.mode ?? (props.kind === 'offer' ? 'price' : 'pct'),
  value: String(it?.value ?? (props.kind === 'offer' ? '' : 10)),
  productIds: [...(it?.productIds ?? [])],
  tagIds: [...(it?.tagIds ?? [])],
  types: [...(it?.types ?? [])] as string[],
  memberIds: [...(it?.memberIds ?? [])],
  startsAt: berlinLocal(it?.startsAt ?? null),
  endsAt: berlinLocal(it?.endsAt ?? null),
  stock: it?.stock?.toString() ?? '',
  maxTotal: it?.maxTotal?.toString() ?? '',
  maxPerMember: it?.maxPerMember?.toString() ?? (props.kind === 'coupon' && !it ? '1' : ''),
  active: it?.active ?? true,
})
function toggle<T>(list: T[], v: T) {
  const i = list.indexOf(v)
  if (i >= 0) list.splice(i, 1)
  else list.push(v)
}
const toInt = (v: string) => (v.trim() === '' ? null : Math.trunc(Number(v.replace(',', '.'))))
const productOpts = computed(() => props.products.map(p => ({ value: p.id, label: `${p.name} (${p.price.toLocaleString('de-DE')}${p.minPrice != null ? `, min. ${p.minPrice.toLocaleString('de-DE')}` : ''})` })))
const memberOpts = computed(() => props.members.map(m => ({ value: m.id, label: m.callsign })))
const label = computed(() => ({ event: 'EVENT', offer: 'AKTION', coupon: 'GUTSCHEIN' })[props.kind])

const busy = ref(false)
async function save() {
  busy.value = true
  const common = {
    title: f.title, mode: f.mode, value: toInt(f.value) ?? 0, productIds: f.productIds, tagIds: f.tagIds, types: f.types,
    startsAt: localToIso(f.startsAt), endsAt: localToIso(f.endsAt), active: f.active,
  }
  try {
    if (props.kind === 'coupon') {
      const body = { ...common, mode: f.mode as 'pct' | 'fixed', code: f.code, memberIds: f.memberIds, maxTotal: toInt(f.maxTotal), maxPerMember: toInt(f.maxPerMember) }
      await (it ? $fetch(`/api/admin/shop/coupons/${it.id}`, { method: 'PATCH', body }) : $fetch('/api/admin/shop/coupons', { method: 'POST', body }))
    }
    else {
      const body = { ...common, kind: props.kind, mode: (props.kind === 'event' ? 'pct' : f.mode) as 'pct' | 'price', stock: props.kind === 'offer' ? toInt(f.stock) : null }
      await (it ? $fetch(`/api/admin/shop/discounts/${it.id}`, { method: 'PATCH', body }) : $fetch('/api/admin/shop/discounts', { method: 'POST', body }))
    }
    toast.add({ title: 'Gespeichert.', color: 'success' })
    emit('saved')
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
  <EuCard>
    <EuCardHead><EuLabel>{{ item ? `${label} BEARBEITEN` : `NEUES ${label}` }}</EuLabel></EuCardHead>
    <form
      class="flex flex-col gap-4 px-5 py-4"
      data-testid="discount-form"
      @submit.prevent="save"
    >
      <div class="flex flex-wrap items-end gap-3">
        <EuField
          v-if="kind === 'coupon'"
          label="Code"
          class="w-52"
          hint="3–32 Zeichen, Groß/Klein egal"
        >
          <EuInput
            v-model="f.code"
            class="font-mono uppercase"
            :maxlength="32"
            required
            data-testid="discount-code"
          />
        </EuField>
        <EuField
          :label="kind === 'coupon' ? 'Name (nur intern, optional)' : 'Name'"
          class="min-w-60 flex-1"
        >
          <EuInput
            v-model="f.title"
            :maxlength="128"
            :required="kind !== 'coupon'"
            :placeholder="kind === 'event' ? 'z. B. Weihnachten' : kind === 'offer' ? 'z. B. Nur 10 Stück' : ''"
            data-testid="discount-title"
          />
        </EuField>
      </div>
      <div class="flex flex-wrap items-start gap-3">
        <EuField
          v-if="kind !== 'event'"
          label="Art"
          class="w-48"
        >
          <EuInput
            v-model="f.mode"
            as="select"
            data-testid="discount-mode"
          >
            <option value="pct">
              Rabatt in Prozent
            </option>
            <option :value="kind === 'offer' ? 'price' : 'fixed'">
              {{ kind === 'offer' ? 'Sonderpreis' : 'fester Betrag' }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          :label="f.mode === 'pct' ? 'Rabatt (%)' : kind === 'offer' ? `Sonderpreis (${currency})` : `Betrag (${currency})`"
          class="w-40"
        >
          <EuInput
            v-model="f.value"
            inputmode="numeric"
            required
            data-testid="discount-value"
          />
        </EuField>
        <EuField
          label="Beginn"
          class="w-56"
          :hint="kind === 'event' ? 'Pflicht' : 'leer = sofort'"
        >
          <EuInput
            v-model="f.startsAt"
            type="datetime-local"
            data-testid="discount-start"
          />
        </EuField>
        <EuField
          label="Ende"
          class="w-56"
          :hint="kind === 'event' ? 'Pflicht' : 'leer = offen'"
        >
          <EuInput
            v-model="f.endsAt"
            type="datetime-local"
            data-testid="discount-end"
          />
        </EuField>
        <EuField
          v-if="kind === 'offer'"
          label="Stückzahl"
          class="w-36"
          hint="leer = unbegrenzt"
        >
          <EuInput
            v-model="f.stock"
            inputmode="numeric"
            data-testid="discount-stock"
          />
        </EuField>
        <template v-if="kind === 'coupon'">
          <EuField
            label="Einlösungen gesamt"
            class="w-44"
            hint="leer = unbegrenzt"
          >
            <EuInput
              v-model="f.maxTotal"
              inputmode="numeric"
            />
          </EuField>
          <EuField
            label="je Mitglied"
            class="w-32"
            hint="leer = unbegrenzt"
          >
            <EuInput
              v-model="f.maxPerMember"
              inputmode="numeric"
            />
          </EuField>
        </template>
      </div>

      <section class="flex flex-col gap-3 border-t border-line pt-4">
        <EuLabel>GILT FÜR</EuLabel>
        <p class="m-0 text-[12px] text-ink-dim">
          {{ kind === 'offer'
            ? 'Eine Aktion gilt für die gewählten Produkte.'
            : 'Nichts gewählt = alle Produkte (außer Dienstleistungen). Mehrere Felder müssen alle passen, z. B. „Abo“ und Tag „Uniform“.' }}
        </p>
        <EuChipSelect
          v-model="f.productIds"
          label="Produkte"
          :options="productOpts"
          add="Produkt"
          :empty="kind === 'offer' ? 'Bitte wählen' : 'alle'"
          testid="discount-products"
        />
        <template v-if="kind !== 'offer'">
          <div class="flex flex-col gap-1.5">
            <span class="text-[13px] text-ink-muted">Produkttypen</span>
            <div class="flex flex-wrap gap-1.5">
              <EuButton
                v-for="t in TYPES"
                :key="t.key"
                size="s"
                :variant="f.types.includes(t.key) ? 'primary' : 'secondary'"
                :aria-pressed="f.types.includes(t.key)"
                :data-testid="`discount-type-${t.key}`"
                @click="toggle(f.types, t.key)"
              >
                {{ t.label }}
              </EuButton>
            </div>
          </div>
          <div
            v-if="tags.length"
            class="flex flex-col gap-1.5"
          >
            <span class="text-[13px] text-ink-muted">Tags</span>
            <div class="flex flex-wrap gap-1.5">
              <EuButton
                v-for="t in tags"
                :key="t.id"
                size="s"
                :variant="f.tagIds.includes(t.id) ? 'primary' : 'secondary'"
                :aria-pressed="f.tagIds.includes(t.id)"
                :data-testid="`discount-tag-${t.id}`"
                @click="toggle(f.tagIds, t.id)"
              >
                {{ t.name }}
              </EuButton>
            </div>
          </div>
        </template>
        <EuChipSelect
          v-if="kind === 'coupon'"
          v-model="f.memberIds"
          label="Nur für diese Mitglieder"
          :options="memberOpts"
          add="Mitglied"
          empty="alle, die den Shop nutzen dürfen"
        />
      </section>

      <EuCheckLabel v-model="f.active">
        Aktiv
      </EuCheckLabel>
      <div class="flex gap-2 border-t border-line pt-4">
        <EuButton
          type="submit"
          variant="primary"
          :disabled="busy"
          data-testid="discount-save"
        >
          Speichern
        </EuButton>
        <EuButton
          variant="ghost"
          @click="emit('cancel')"
        >
          Abbrechen
        </EuButton>
      </div>
    </form>
  </EuCard>
</template>

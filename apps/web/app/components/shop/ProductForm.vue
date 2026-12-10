<script setup lang="ts">
import { PRODUCT_TYPES, type ProductDraft, WEAPON_POOLS } from '@eudef/domain'
import { apiError } from '~/utils/format'

/*
 * Adminpanel › Shop › Katalog: Formular eines Produkts. Klassennamen per Suche in den Waffenklassen-Tabellen der
 * Arma-DB oder frei eingetragen. Änderungen gelten für neue Käufe; gekaufte Items behalten ihren Stand.
 */
const props = defineProps<{
  id: number | null
  initial: ProductDraft | null
  tags: { id: number, name: string }[]
  products: { id: number, name: string }[]
  currency: string
}>()
const emit = defineEmits<{ saved: [id: number], cancel: [] }>()
const toast = useToast()

const blank = (): ProductDraft => ({
  name: '', description: '', type: 'permanent', tagIds: [], classNames: [], scope: 'alle', scopeClasses: [], alwaysAllowed: false, price: 100,
  minPrice: null, maxPrice: null, limitPerMember: null, stock: null, requiresProductId: null, requiresMode: 'own', confirm: false, confirmDays: 3,
  returnable: false, returnDays: 7, refundMode: 'pct', refundValue: 100, periodDays: 30, trialDays: 0, trialOnce: true, resumeMode: 'auto',
  availableFrom: null, availableTo: null, hiddenOutside: true,
})
const d = ref<ProductDraft>(JSON.parse(JSON.stringify(props.initial ?? blank())) as ProductDraft)
if (d.value.periodDays == null) d.value.periodDays = 30
/* Zahlenfelder als Text (leer = keine Grenze) */
const n = reactive({
  price: String(d.value.price), minPrice: d.value.minPrice?.toString() ?? '', maxPrice: d.value.maxPrice?.toString() ?? '',
  limitPerMember: d.value.limitPerMember?.toString() ?? '', stock: d.value.stock?.toString() ?? '',
})
const toInt = (v: string) => (v.trim() === '' ? null : Math.trunc(Number(v.replace(',', '.'))))

const classInput = ref('')
const search = ref<{ connected: boolean, rows: { klassenname: string | null, bezeichnung: string | null, key: string, stufe: number }[] } | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
watch(classInput, (v) => {
  clearTimeout(timer)
  if (v.trim().length < 2) {
    search.value = null
    return
  }
  timer = setTimeout(async () => {
    try {
      search.value = await $fetch('/api/admin/shop/classes', { query: { q: v.trim() } })
    }
    catch {
      search.value = null
    }
  }, 250)
})
function addClass(name: string) {
  const c = name.trim()
  if (c && !d.value.classNames.some(x => x.toLowerCase() === c.toLowerCase())) d.value.classNames.push(c)
  classInput.value = ''
  search.value = null
}
function togglePool(p: string) {
  const i = d.value.scopeClasses.indexOf(p)
  if (i >= 0) d.value.scopeClasses.splice(i, 1)
  else d.value.scopeClasses.push(p)
}
function toggleTag(id: number) {
  const i = d.value.tagIds.indexOf(id)
  if (i >= 0) d.value.tagIds.splice(i, 1)
  else d.value.tagIds.push(id)
}

const busy = ref(false)
async function save() {
  busy.value = true
  const body: ProductDraft = {
    ...d.value,
    price: toInt(n.price) ?? 0,
    minPrice: toInt(n.minPrice),
    maxPrice: toInt(n.maxPrice),
    limitPerMember: toInt(n.limitPerMember),
    stock: toInt(n.stock),
    periodDays: d.value.type === 'subscription' ? d.value.periodDays : null,
    availableFrom: d.value.availableFrom || null,
    availableTo: d.value.availableTo || null,
  }
  try {
    const res = props.id == null
      ? await $fetch('/api/admin/shop/products', { method: 'POST', body })
      : await $fetch(`/api/admin/shop/products/${props.id}`, { method: 'PATCH', body })
    toast.add({ title: 'Gespeichert.', color: 'success' })
    emit('saved', res.id)
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const arma = computed(() => d.value.type !== 'service')
</script>

<template>
  <EuCard>
    <EuCardHead><EuLabel>{{ id == null ? 'NEUES PRODUKT' : 'PRODUKT BEARBEITEN' }}</EuLabel></EuCardHead>
    <form
      class="flex flex-col gap-5 px-5 py-4"
      data-testid="product-form"
      @submit.prevent="save"
    >
      <section class="flex flex-col gap-3">
        <div class="flex flex-wrap gap-3">
          <EuField
            label="Name"
            class="min-w-64 flex-1"
          >
            <EuInput
              v-model="d.name"
              maxlength="128"
              required
              data-testid="product-name"
            />
          </EuField>
          <EuField
            label="Typ"
            class="w-48"
          >
            <EuInput
              v-model="d.type"
              as="select"
              data-testid="product-type"
            >
              <option
                v-for="t in PRODUCT_TYPES"
                :key="t.key"
                :value="t.key"
              >
                {{ t.label }}
              </option>
            </EuInput>
          </EuField>
        </div>
        <EuField label="Beschreibung (wie im Shop angezeigt)">
          <EuInput
            v-model="d.description"
            as="textarea"
            rows="3"
            maxlength="4000"
            data-testid="product-description"
          />
        </EuField>
        <div
          v-if="tags.length"
          class="flex flex-wrap items-center gap-2"
        >
          <EuLabel>TAGS</EuLabel>
          <EuButton
            v-for="t in tags"
            :key="t.id"
            size="s"
            :variant="d.tagIds.includes(t.id) ? 'primary' : 'ghost'"
            :aria-pressed="d.tagIds.includes(t.id)"
            @click="toggleTag(t.id)"
          >
            {{ t.name }}
          </EuButton>
        </div>
      </section>

      <section
        v-if="arma"
        class="flex flex-col gap-3 border-t border-line pt-4"
      >
        <EuLabel>ARMA</EuLabel>
        <div class="flex flex-wrap gap-2">
          <EuChip
            v-for="(c, i) in d.classNames"
            :key="c"
            data-testid="product-class"
          >
            <span class="normal-case">{{ c }}</span>
            <button
              type="button"
              class="cursor-pointer border-0 bg-transparent p-0 text-ink-muted"
              :aria-label="`${c} entfernen`"
              @click="d.classNames.splice(i, 1)"
            >
              ×
            </button>
          </EuChip>
          <span
            v-if="!d.classNames.length"
            class="text-[13px] text-ink-muted"
          >Noch kein Klassenname{{ d.type === 'custom' ? ' (bei Individuell gibt ihn der Käufer an)' : '' }}.</span>
        </div>
        <div class="relative flex max-w-[620px] gap-2">
          <EuInput
            v-model="classInput"
            placeholder="Klassenname suchen oder eintragen"
            class="flex-1"
            data-testid="product-class-input"
            @keydown.enter.prevent="addClass(classInput)"
          />
          <EuButton
            :disabled="!classInput.trim()"
            data-testid="product-class-add"
            @click="addClass(classInput)"
          >
            Hinzufügen
          </EuButton>
          <ul
            v-if="search && search.rows.length"
            class="absolute top-full left-0 z-10 m-0 mt-1 max-h-64 w-full list-none overflow-y-auto rounded-md border border-line bg-surface-200 p-0 shadow-lg"
          >
            <li
              v-for="r in search.rows"
              :key="`${r.key}-${r.klassenname}`"
            >
              <button
                type="button"
                class="flex w-full cursor-pointer justify-between gap-3 border-0 bg-transparent px-3 py-2 text-left text-[13px] text-ink hover:bg-surface-100"
                @click="addClass(r.klassenname ?? '')"
              >
                <span class="font-mono">{{ r.klassenname }}</span>
                <span class="text-ink-muted">{{ r.bezeichnung }} · {{ r.key }}</span>
              </button>
            </li>
          </ul>
        </div>
        <p
          v-if="search && !search.connected"
          class="m-0 text-[12px] text-ink-muted"
        >
          Keine Verbindung zur Arma-DB: Klassennamen frei eintragen.
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <EuField
            label="Waffenklassen"
            class="w-56"
          >
            <EuInput
              v-model="d.scope"
              as="select"
            >
              <option value="alle">
                Alle
              </option>
              <option value="nur">
                Nur bestimmte
              </option>
              <option value="ausser">
                Alle außer bestimmten
              </option>
            </EuInput>
          </EuField>
          <div
            v-if="d.scope !== 'alle'"
            class="flex flex-wrap gap-1.5 pt-5"
          >
            <EuButton
              v-for="p in WEAPON_POOLS"
              :key="p"
              size="s"
              :variant="d.scopeClasses.includes(p) ? 'primary' : 'ghost'"
              @click="togglePool(p)"
            >
              {{ p }}
            </EuButton>
          </div>
          <EuCheckLabel
            v-model="d.alwaysAllowed"
            class="pt-5"
          >
            immer erlaubt (auch in Missionen ohne Spieler-Items)
          </EuCheckLabel>
        </div>
      </section>

      <section class="flex flex-col gap-3 border-t border-line pt-4">
        <EuLabel>PREIS UND GRENZEN</EuLabel>
        <div class="flex flex-wrap gap-3">
          <EuField
            :label="`Preis (${currency})`"
            class="w-36"
          >
            <EuInput
              v-model="n.price"
              inputmode="numeric"
              required
              data-testid="product-price"
            />
          </EuField>
          <EuField
            label="Mindestpreis"
            class="w-36"
          >
            <EuInput
              v-model="n.minPrice"
              inputmode="numeric"
              placeholder="keiner"
            />
          </EuField>
          <EuField
            label="Höchstpreis"
            class="w-36"
          >
            <EuInput
              v-model="n.maxPrice"
              inputmode="numeric"
              placeholder="keiner"
            />
          </EuField>
          <EuField
            label="Je Mitglied höchstens"
            class="w-44"
          >
            <EuInput
              v-model="n.limitPerMember"
              inputmode="numeric"
              placeholder="unbegrenzt"
            />
          </EuField>
          <EuField
            label="Gesamtstückzahl"
            class="w-40"
          >
            <EuInput
              v-model="n.stock"
              inputmode="numeric"
              placeholder="unbegrenzt"
              data-testid="product-stock"
            />
          </EuField>
        </div>
        <div class="flex flex-wrap gap-3">
          <EuField
            label="Voraussetzung"
            class="min-w-64"
          >
            <EuInput
              :model-value="d.requiresProductId == null ? '' : String(d.requiresProductId)"
              as="select"
              @update:model-value="v => d.requiresProductId = v ? Number(v) : null"
            >
              <option value="">
                keine
              </option>
              <option
                v-for="p in products.filter(x => x.id !== id)"
                :key="p.id"
                :value="String(p.id)"
              >
                {{ p.name }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            v-if="d.requiresProductId != null"
            label="Bedingung"
            class="w-60"
          >
            <EuInput
              v-model="d.requiresMode"
              as="select"
            >
              <option value="own">
                gerade besitzen
              </option>
              <option value="bought">
                schon einmal gekauft
              </option>
            </EuInput>
          </EuField>
        </div>
      </section>

      <section class="flex flex-col gap-3 border-t border-line pt-4">
        <EuLabel>BESTÄTIGUNG UND RÜCKGABE</EuLabel>
        <div class="flex flex-wrap items-end gap-3">
          <EuCheckLabel
            v-model="d.confirm"
            class="pb-2.5"
            data-testid="product-confirm"
          >
            Kauf muss bestätigt werden
          </EuCheckLabel>
          <EuField
            v-if="d.confirm"
            label="Frist (Tage), danach abgelehnt"
            class="w-56"
          >
            <EuInput
              v-model.number="d.confirmDays"
              type="number"
              min="1"
            />
          </EuField>
        </div>
        <div class="flex flex-wrap items-end gap-3">
          <EuCheckLabel
            v-model="d.returnable"
            class="pb-2.5"
            data-testid="product-returnable"
          >
            Rückgabe erlaubt
          </EuCheckLabel>
          <template v-if="d.returnable">
            <EuField
              label="binnen Tagen"
              class="w-32"
            >
              <EuInput
                v-model.number="d.returnDays"
                type="number"
                min="1"
              />
            </EuField>
            <EuField
              label="Erstattung"
              class="w-40"
            >
              <EuInput
                v-model="d.refundMode"
                as="select"
              >
                <option value="pct">
                  in Prozent
                </option>
                <option value="fixed">
                  fester Betrag
                </option>
              </EuInput>
            </EuField>
            <EuField
              :label="d.refundMode === 'pct' ? 'Prozent' : currency"
              class="w-32"
            >
              <EuInput
                v-model.number="d.refundValue"
                type="number"
                min="0"
              />
            </EuField>
          </template>
        </div>
      </section>

      <section
        v-if="d.type === 'subscription'"
        class="flex flex-col gap-3 border-t border-line pt-4"
      >
        <EuLabel>ABO</EuLabel>
        <div class="flex flex-wrap items-end gap-3">
          <EuField
            label="Laufzeit (Tage), Preis gilt je Laufzeit"
            class="w-64"
          >
            <EuInput
              v-model.number="d.periodDays"
              type="number"
              min="1"
              data-testid="product-period"
            />
          </EuField>
          <EuField
            label="Testphase (Tage, 0 = keine)"
            class="w-56"
          >
            <EuInput
              v-model.number="d.trialDays"
              type="number"
              min="0"
            />
          </EuField>
          <EuCheckLabel
            v-model="d.trialOnce"
            class="pb-2.5"
          >
            Testphase nur einmal je Mitglied
          </EuCheckLabel>
          <EuField
            label="Nach Pause"
            class="w-60"
          >
            <EuInput
              v-model="d.resumeMode"
              as="select"
            >
              <option value="auto">
                automatisch fortsetzen
              </option>
              <option value="click">
                per Klick fortsetzen
              </option>
            </EuInput>
          </EuField>
        </div>
      </section>

      <section
        v-if="d.type === 'seasonal'"
        class="flex flex-col gap-3 border-t border-line pt-4"
      >
        <EuLabel>SAISON</EuLabel>
        <div class="flex flex-wrap items-end gap-3">
          <EuField
            label="Erhältlich ab"
            class="w-44"
          >
            <EuInput
              :model-value="d.availableFrom ?? ''"
              type="date"
              data-testid="product-from"
              @update:model-value="v => d.availableFrom = v ? String(v) : null"
            />
          </EuField>
          <EuField
            label="bis einschließlich"
            class="w-44"
          >
            <EuInput
              :model-value="d.availableTo ?? ''"
              type="date"
              data-testid="product-to"
              @update:model-value="v => d.availableTo = v ? String(v) : null"
            />
          </EuField>
          <EuCheckLabel
            v-model="d.hiddenOutside"
            class="pb-2.5"
          >
            außerhalb unsichtbar (sonst „ab … erhältlich“)
          </EuCheckLabel>
        </div>
      </section>

      <div class="flex gap-2 border-t border-line pt-4">
        <EuButton
          type="submit"
          variant="primary"
          :disabled="busy"
          data-testid="product-save"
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

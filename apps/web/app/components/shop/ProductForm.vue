<script setup lang="ts">
import { DEFAULT_REQUEST_TERMS, PERIOD_OPTION_LIMITS, PRODUCT_TYPES, type ProductDraft, type RequestTerms, subscriptionTerms } from '@eudef/domain'
import { apiError } from '~/utils/format'

/*
 * Adminpanel › Shop › Katalog: Formular eines Produkts. Klassennamen per Suche in den Waffenklassen-Tabellen der
 * Arma-DB oder frei eingetragen. Preis, Laufzeit und Rückgabe gelten für neue Käufe; Name, Klassennamen, Waffenklassen
 * und „immer erlaubt“ ziehen bei gekauften Items nach (WUN-34). Neue Produkte speichern sich automatisch als Entwurf
 * (BUG-14, wie „Mission erstellen“).
 */
const props = defineProps<{
  id: number | null
  initial: ProductDraft | null
  tags: { id: number, name: string }[]
  products: { id: number, name: string }[]
  currency: string
  /** Adresse des Produktbilds (nur beim Bearbeiten) */
  image?: string | null
  /** Wählbare zuständige Personen für Dienstleistungen (Recht „Dienstleistungen verwalten“) */
  providers?: { id: number, callsign: string }[]
  /** Neues Produkt aus diesem Entwurf (BUG-14); `initial` ist dann sein Stand */
  draftId?: number | null
}>()
const emit = defineEmits<{ saved: [id: number], cancel: [], image: [], draft: [state: { id: number | null, body: ProductDraft }] }>()
const toast = useToast()

const blank = (): ProductDraft => ({
  name: '', description: '', type: 'permanent', tagIds: [], classNames: [], scope: 'alle', scopeClasses: [], alwaysAllowed: false, price: 100,
  minPrice: null, maxPrice: null, limitPerMember: null, stock: null, requiresProductId: null, requiresMode: 'own', confirm: false, confirmDays: 3,
  returnable: false, returnDays: 7, refundMode: 'pct', refundValue: 100, periodDays: 30, trialDays: 0, trialOnce: true, resumeMode: 'auto',
  availableFrom: null, availableTo: null, hiddenOutside: true,
})
const d = ref<ProductDraft>(JSON.parse(JSON.stringify(props.initial ?? blank())) as ProductDraft)
if (d.value.periodDays == null) d.value.periodDays = 30
if (!d.value.periodOptions) d.value.periodOptions = []
/* WUN-35: weitere Abo-Laufzeiten; Vorschau rechnet wie der Server (subscriptionTerms) */
const termOptions = computed(() => (d.value.periodOptions ?? []).filter(o => Number.isInteger(o.days) && o.days > 0 && Number.isInteger(o.pct)))
const termPreview = computed(() => subscriptionTerms({ type: 'subscription', price: toInt(n.price) ?? 0, periodDays: d.value.periodDays, periodOptions: termOptions.value }))
function addTerm() {
  const main = d.value.periodDays ?? 30
  const used = new Set([main, ...(d.value.periodOptions ?? []).map(o => o.days)])
  const days = [30, 90, 180, 365, 7, 14, 60].find(x => !used.has(x)) ?? main * 2
  d.value.periodOptions = [...(d.value.periodOptions ?? []), { days, pct: days > main ? -10 : 10 }]
}
const perDay = (price: number, days: number) => (days ? (price / days).toLocaleString('de-DE', { maximumFractionDigits: 2 }) : '–')
const pctText = (pct: number) => (pct === 0 ? '±0 %' : `${pct > 0 ? '+' : '−'}${Math.abs(pct)} %`)
/* Anfrage-Bedingungen (Individuell und Dienstleistung); leere Runden/Frist = Shop-Einstellung */
const terms = reactive<RequestTerms>(JSON.parse(JSON.stringify(d.value.terms ?? DEFAULT_REQUEST_TERMS)) as RequestTerms)
const tn = reactive({ maxRounds: terms.maxRounds?.toString() ?? '', deadlineDays: terms.deadlineDays?.toString() ?? '', providerId: terms.providerId?.toString() ?? '' })
const isRequest = computed(() => d.value.type === 'custom' || d.value.type === 'service')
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
const weaponClasses = useWeaponClasses()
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

/* Produktbild: erst nach dem ersten Speichern (braucht die ID) */
const imageUrl = ref<string | null>(props.image ?? null)
const imageBusy = ref(false)
async function uploadImage(e: Event) {
  const el = e.target as HTMLInputElement
  const f = el.files?.[0]
  el.value = ''
  if (!f || props.id == null) return
  if (!/^image\/(?:png|jpeg|webp)$/.test(f.type)) {
    toast.add({ title: 'Bitte ein Bild wählen (PNG, JPG oder WebP).', color: 'error' })
    return
  }
  if (f.size > 3 * 1024 * 1024) {
    toast.add({ title: 'Das Bild ist größer als 3 MB.', color: 'error' })
    return
  }
  const buf = new Uint8Array(await f.arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  imageBusy.value = true
  try {
    const r = await $fetch(`/api/admin/shop/products/${props.id}/image`, { method: 'POST', body: { data: btoa(bin) } })
    imageUrl.value = r.image
    toast.add({ title: 'Bild gespeichert.', color: 'success' })
    emit('image')
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
  }
  finally {
    imageBusy.value = false
  }
}
async function removeImage() {
  if (props.id == null) return
  imageBusy.value = true
  try {
    await $fetch(`/api/admin/shop/products/${props.id}/image`, { method: 'DELETE' })
    imageUrl.value = null
    toast.add({ title: 'Bild entfernt.', color: 'success' })
    emit('image')
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
  }
  finally {
    imageBusy.value = false
  }
}

const busy = ref(false)
/** Was gespeichert würde (auch der Stand eines Entwurfs) */
function buildBody(): ProductDraft {
  return {
    ...d.value,
    price: toInt(n.price) ?? 0,
    minPrice: toInt(n.minPrice),
    maxPrice: toInt(n.maxPrice),
    limitPerMember: toInt(n.limitPerMember),
    stock: toInt(n.stock),
    periodDays: d.value.type === 'subscription' ? d.value.periodDays : null,
    periodOptions: d.value.type === 'subscription' ? (d.value.periodOptions ?? []).map(o => ({ days: Number(o.days), pct: Number(o.pct) || 0 })) : [],
    availableFrom: d.value.availableFrom || null,
    availableTo: d.value.availableTo || null,
    terms: isRequest.value
      ? { ...terms, maxRounds: toInt(tn.maxRounds), deadlineDays: toInt(tn.deadlineDays), providerId: d.value.type === 'service' && tn.providerId ? Number(tn.providerId) : null }
      : undefined,
  }
}
async function save() {
  busy.value = true
  const body = buildBody()
  try {
    if (draftTimer) clearTimeout(draftTimer)
    draftTimer = null
    if (draftRun) await draftRun
    const res = props.id == null
      ? await $fetch('/api/admin/shop/products', { method: 'POST', body: { ...body, draftId: draftId.value ?? undefined } })
      : await $fetch(`/api/admin/shop/products/${props.id}`, { method: 'PATCH', body })
    if (props.id == null) {
      // Der Server hat den Entwurf gelöscht
      done = true
      draftId.value = null
    }
    const followed = 'followed' in res ? res.followed : 0
    toast.add({
      title: 'Gespeichert.',
      description: followed ? `${followed} gekaufte${followed === 1 ? 's Item' : ' Items'} angepasst, im Spiel nach dem nächsten Abgleich.` : undefined,
      color: 'success',
    })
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

/*
 * BUG-14: Entwurf eines neuen Produkts wie bei „Mission erstellen“: 1,5 s nach der letzten Änderung speichern, sofort beim
 * Verlassen der Seite oder des Reiters, beim Schließen des Tabs per keepalive. Bloßes Öffnen legt keinen Entwurf an.
 */
const draftId = ref<number | null>(props.draftId ?? null)
const draftSaving = ref(false)
const draftSavedAt = ref<Date | null>(null)
const draftError = ref('')
let savedSig = JSON.stringify(buildBody())
let draftTimer: ReturnType<typeof setTimeout> | null = null
let draftRun: Promise<void> | null = null
/** Produkt angelegt oder Entwurf verworfen: nichts mehr speichern */
let done = false
async function saveDraft() {
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = null
  if (props.id != null || done) return
  if (draftRun) await draftRun
  const body = buildBody()
  const sig = JSON.stringify(body)
  if (sig === savedSig || done) return
  draftSaving.value = true
  draftRun = (async () => {
    try {
      const data = { draft: JSON.parse(sig) as ProductDraft }
      const r = draftId.value
        ? await $fetch(`/api/admin/shop/product-drafts/${draftId.value}`, { method: 'PUT', body: { data } })
        : await $fetch('/api/admin/shop/product-drafts', { method: 'POST', body: { data } })
      savedSig = sig
      draftError.value = ''
      draftSavedAt.value = new Date(r.updatedAt)
      draftId.value = r.id
      emit('draft', { id: r.id, body })
    }
    catch (e) {
      draftError.value = apiError(e).message
    }
    finally {
      draftSaving.value = false
      draftRun = null
    }
  })()
  await draftRun
}
if (props.id == null) {
  watch([d, n, terms, tn], () => {
    if (draftTimer) clearTimeout(draftTimer)
    draftTimer = setTimeout(saveDraft, 1500)
  }, { deep: true })
  onBeforeRouteLeave(() => {
    void saveDraft()
  })
  const flush = () => {
    if (done || !draftTimer) return
    const sig = JSON.stringify(buildBody())
    if (sig === savedSig) return
    const body = JSON.stringify({ data: { draft: JSON.parse(sig) as unknown } })
    void fetch(draftId.value ? `/api/admin/shop/product-drafts/${draftId.value}` : '/api/admin/shop/product-drafts', {
      method: draftId.value ? 'PUT' : 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true, credentials: 'same-origin',
    })
  }
  onMounted(() => {
    window.addEventListener('pagehide', flush)
    // Was Felder beim Aufbau selbst setzen, ist noch keine Änderung
    void nextTick(() => {
      if (!draftTimer) return
      clearTimeout(draftTimer)
      draftTimer = null
      savedSig = JSON.stringify(buildBody())
    })
  })
  onBeforeUnmount(() => {
    window.removeEventListener('pagehide', flush)
    // Reiter gewechselt oder Abbrechen: Stand mitgeben (die Seite öffnet ihn wieder) und speichern
    if (!done) {
      emit('draft', { id: draftId.value, body: buildBody() })
      void saveDraft()
    }
  })
}
const draftTime = computed(() => (draftSavedAt.value ? new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(draftSavedAt.value) : ''))
const discardAsk = ref(false)
async function discardDraft() {
  if (draftTimer) clearTimeout(draftTimer)
  draftTimer = null
  done = true
  if (draftRun) await draftRun
  if (draftId.value) await $fetch(`/api/admin/shop/product-drafts/${draftId.value}`, { method: 'DELETE' }).catch(() => null)
  draftId.value = null
  toast.add({ title: 'Entwurf verworfen.', color: 'success' })
  emit('draft', { id: null, body: blank() })
  emit('cancel')
}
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
        <div class="flex flex-wrap items-center gap-3">
          <EuLabel>BILD</EuLabel>
          <img
            v-if="imageUrl"
            :src="imageUrl"
            alt="Produktbild"
            class="h-20 w-36 rounded-md border border-line object-cover"
            data-testid="product-image"
          >
          <template v-if="id != null">
            <label
              class="inline-flex min-h-8.5 cursor-pointer items-center rounded-md border border-line-control px-3 text-[13px] font-semibold text-ink"
              :class="{ 'pointer-events-none opacity-60': imageBusy }"
            >
              {{ imageUrl ? 'Bild ersetzen' : 'Bild hochladen' }}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="sr-only"
                data-testid="product-image-file"
                @change="uploadImage"
              >
            </label>
            <EuButton
              v-if="imageUrl"
              size="s"
              variant="ghost"
              class="text-danger-text"
              :disabled="imageBusy"
              @click="removeImage"
            >
              Bild entfernen
            </EuButton>
            <span class="text-[12px] text-ink-dim">PNG, JPG oder WebP bis 3 MB, am besten 16:9</span>
          </template>
          <span
            v-else
            class="text-[12px] text-ink-dim"
          >Ein Bild lässt sich nach dem ersten Speichern hochladen.</span>
        </div>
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
              v-for="p in weaponClasses.withSelected(d.scopeClasses)"
              :key="p"
              size="s"
              :variant="!weaponClasses.known(p) ? 'danger' : d.scopeClasses.includes(p) ? 'primary' : 'ghost'"
              :title="weaponClasses.known(p) ? undefined : 'Diese Waffenklasse gibt es nicht mehr. Zum Entfernen anklicken.'"
              :data-testid="`product-pool-${p}`"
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
        <p
          v-if="id != null && ['permanent', 'subscription', 'seasonal'].includes(d.type)"
          class="m-0 text-[12px] text-ink-muted"
          data-testid="product-follow-hint"
        >
          Name, Klassennamen, Waffenklassen und „immer erlaubt“ gelten auch für bereits gekaufte Items und offene
          Geschenke (im Spiel nach dem nächsten Abgleich). Preis, Laufzeit und Rückgabe bleiben beim Stand des Kaufs.
        </p>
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
            label="Hauptlaufzeit (Tage), der Preis gilt für sie"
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
        <div
          class="flex flex-col gap-2"
          data-testid="product-terms"
        >
          <span class="text-[12px] text-ink-muted">
            Weitere Laufzeiten: Preis der Hauptlaufzeit anteilig nach Tagen, dann der Faktor (−20 = 20 % günstiger je Tag,
            +25 = 25 % teurer), auf ganze {{ currency }} gerundet. Mitglieder wählen beim Kauf; Verlängerungen bleiben bei
            der gewählten Laufzeit.
          </span>
          <div
            v-for="(o, i) in d.periodOptions"
            :key="i"
            class="flex flex-wrap items-end gap-2"
          >
            <EuField
              label="Tage"
              class="w-28"
            >
              <EuInput
                v-model.number="o.days"
                type="number"
                min="1"
                :data-testid="`product-term-days-${i}`"
              />
            </EuField>
            <EuField
              label="Faktor (%)"
              class="w-28"
            >
              <EuInput
                v-model.number="o.pct"
                type="number"
                :min="PERIOD_OPTION_LIMITS.pctMin"
                :max="PERIOD_OPTION_LIMITS.pctMax"
                :data-testid="`product-term-pct-${i}`"
              />
            </EuField>
            <EuButton
              size="s"
              variant="ghost"
              :data-testid="`product-term-remove-${i}`"
              @click="d.periodOptions!.splice(i, 1)"
            >
              Entfernen
            </EuButton>
          </div>
          <div>
            <EuButton
              size="s"
              variant="secondary"
              :disabled="(d.periodOptions?.length ?? 0) >= PERIOD_OPTION_LIMITS.count"
              data-testid="product-term-add"
              @click="addTerm"
            >
              Laufzeit hinzufügen
            </EuButton>
          </div>
          <table
            v-if="termPreview.length > 1"
            class="w-full max-w-xl border-collapse text-[13px]"
            data-testid="product-term-preview"
          >
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="py-1.5 pr-3 font-medium">
                  Vorschau
                </th>
                <th class="py-1.5 pr-3 font-medium">
                  Faktor
                </th>
                <th class="py-1.5 pr-3 text-right font-medium">
                  Preis
                </th>
                <th class="py-1.5 text-right font-medium">
                  je Tag
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="t in termPreview"
                :key="t.days"
                class="border-t border-line"
                data-testid="product-term-row"
              >
                <td class="py-1.5 pr-3">
                  {{ t.days }} Tage<span
                    v-if="t.main"
                    class="text-ink-muted"
                  > · Hauptlaufzeit</span>
                </td>
                <td class="py-1.5 pr-3 font-mono text-ink-soft">
                  {{ t.main ? '–' : pctText(t.pct) }}
                </td>
                <td class="py-1.5 pr-3 text-right font-mono tabular-nums">
                  {{ t.price.toLocaleString('de-DE') }} {{ currency }}
                </td>
                <td class="py-1.5 text-right font-mono text-ink-soft tabular-nums">
                  {{ perDay(t.price, t.days) }}
                </td>
              </tr>
            </tbody>
          </table>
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

      <section
        v-if="isRequest"
        class="flex flex-col gap-3 border-t border-line pt-4"
        data-testid="product-terms"
      >
        <EuLabel>{{ d.type === 'custom' ? 'ANFRAGE UND PRÜFUNG' : 'ANFRAGE UND VERHANDLUNG' }}</EuLabel>
        <p class="m-0 text-[12px] text-ink-dim">
          {{ d.type === 'custom'
            ? 'Der Preis oben ist der Festpreis. Bis zur Freischaltung sind die Credits nur vorgemerkt. Die Ablehnungsgebühr wird nur fällig, wenn der Prüfer sie beim Ablehnen ankreuzt oder der Käufer die Frist verstreichen lässt.'
            : 'Der Preis oben ist der Richtpreis (VHB). Die Anfragegebühr wird sofort abgebucht und nicht erstattet; der vereinbarte Preis wird bei Zustimmung abgebucht.' }}
        </p>
        <div class="flex flex-wrap items-end gap-3">
          <EuField
            v-if="d.type === 'custom'"
            :label="`Ablehnungsgebühr (${currency})`"
            class="w-52"
          >
            <EuInput
              v-model.number="terms.rejectionFee"
              type="number"
              min="0"
              data-testid="product-rejection-fee"
            />
          </EuField>
          <template v-else>
            <EuField
              :label="`Anfragegebühr (${currency})`"
              class="w-52"
            >
              <EuInput
                v-model.number="terms.requestFee"
                type="number"
                min="0"
                data-testid="product-request-fee"
              />
            </EuField>
            <EuField
              label="Erstattung bei Storno in Planung (%)"
              class="w-64"
              hint="In Arbeit gibt es nichts zurück."
            >
              <EuInput
                v-model.number="terms.planningRefundPct"
                type="number"
                min="0"
                max="100"
              />
            </EuField>
          </template>
          <EuField
            label="Verhandlungsrunden"
            class="w-44"
            hint="Leer = Shop-Einstellung"
          >
            <EuInput
              v-model="tn.maxRounds"
              inputmode="numeric"
              data-testid="product-rounds"
            />
          </EuField>
          <EuField
            label="Antwortfrist (Tage)"
            class="w-44"
            hint="Leer = Shop-Einstellung"
          >
            <EuInput
              v-model="tn.deadlineDays"
              inputmode="numeric"
            />
          </EuField>
        </div>
        <template v-if="d.type === 'service'">
          <div class="flex flex-wrap items-end gap-3">
            <EuField
              label="Zuständig"
              class="w-64"
              hint="Leer = jeder mit „Dienstleistungen verwalten“"
            >
              <EuInput
                v-model="tn.providerId"
                as="select"
                data-testid="product-provider"
              >
                <option value="">
                  alle Bearbeiter
                </option>
                <option
                  v-for="m in providers ?? []"
                  :key="m.id"
                  :value="String(m.id)"
                >
                  {{ m.callsign }}
                </option>
              </EuInput>
            </EuField>
            <EuCheckLabel
              v-model="terms.linkItem"
              class="pb-2.5"
            >
              Beim Abschluss ein Item in die Spieler-Items legen können
            </EuCheckLabel>
          </div>
          <div class="flex flex-wrap items-end gap-3">
            <EuField
              label="Priorität hoch: Aufschlag"
              class="w-52"
            >
              <EuInput
                v-model="terms.prioHigh.mode"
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
              :label="terms.prioHigh.mode === 'pct' ? 'Prozent' : currency"
              class="w-28"
              hint="0 = nicht wählbar"
            >
              <EuInput
                v-model.number="terms.prioHigh.value"
                type="number"
                min="0"
                data-testid="product-prio-high"
              />
            </EuField>
            <EuField
              label="Priorität niedrig: Abschlag"
              class="w-52"
            >
              <EuInput
                v-model="terms.prioLow.mode"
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
              :label="terms.prioLow.mode === 'pct' ? 'Prozent' : currency"
              class="w-28"
              hint="0 = nicht wählbar"
            >
              <EuInput
                v-model.number="terms.prioLow.value"
                type="number"
                min="0"
              />
            </EuField>
          </div>
        </template>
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
          {{ id == null && draftId ? 'Schließen (Entwurf bleibt)' : 'Abbrechen' }}
        </EuButton>
        <template v-if="id == null && draftId">
          <EuButton
            v-if="!discardAsk"
            variant="ghost"
            data-testid="product-draft-discard"
            @click="discardAsk = true"
          >
            Entwurf verwerfen
          </EuButton>
          <EuButton
            v-else
            variant="danger"
            data-testid="product-draft-discard-confirm"
            @click="discardDraft"
          >
            Wirklich verwerfen
          </EuButton>
        </template>
        <span
          v-if="id == null"
          class="ml-auto self-center text-[12px]"
          :class="draftError ? 'text-danger-text' : 'text-ink-muted'"
          data-testid="product-draft-state"
        >{{ draftError ? `Entwurf nicht gespeichert: ${draftError}` : draftSaving ? 'Entwurf wird gespeichert …' : draftTime ? `Entwurf gespeichert ${draftTime} Uhr` : 'Wird beim Bearbeiten automatisch als Entwurf gespeichert.' }}</span>
      </div>
    </form>
  </EuCard>
</template>

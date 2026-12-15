<script setup lang="ts">
import { PRODUCT_TYPES, type ProductDraft, priceText, productTypeLabel, type RefundStep } from '@eudef/domain'
import { apiError } from '~/utils/format'

/*
 * Adminpanel › Shop › Katalog (Punkteshop Paket 3, Recht „Katalog verwalten“): Produkte anlegen, bearbeiten,
 * aktivieren und deaktivieren (Käufer behalten das Item oder verlieren es mit Erstattung nach Besitzdauer), Tags
 * pflegen und die Shop-Einstellungen (lesen mit dem Recht, ändern nur Superuser).
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Katalog · Shop · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { me } = useAuth()
const isSuperuser = computed(() => !!(me.value && me.value.state === 'member' && me.value.member?.isSuperuser))
const { data, refresh, error } = await useFetch('/api/admin/shop/products')

type Tab = 'produkte' | 'tags' | 'einstellungen'
const tabs: { key: Tab, label: string }[] = [
  { key: 'produkte', label: 'Produkte' },
  { key: 'tags', label: 'Tags' },
  { key: 'einstellungen', label: 'Einstellungen' },
]
const tab = ref<Tab>(tabs.some(t => t.key === route.query.reiter) ? route.query.reiter as Tab : 'produkte')
watch(tab, t => void router.replace({ query: { ...route.query, reiter: t } }))
const cur = computed(() => data.value?.currency ?? 'Credits')

/* ------------------------------------------------------------------ Produkte */
const search = ref('')
const typeFilter = ref('')
const statusFilter = ref<'' | 'active' | 'disabled'>('')
const shown = computed(() => {
  const t = search.value.trim().toLowerCase()
  return (data.value?.products ?? []).filter(p => (!t || p.draft.name.toLowerCase().includes(t) || p.draft.classNames.some(c => c.toLowerCase().includes(t)))
    && (!typeFilter.value || p.draft.type === typeFilter.value) && (!statusFilter.value || p.status === statusFilter.value))
})
const tagName = (id: number) => data.value?.tags.find(t => t.id === id)?.name ?? '?'
const productOptions = computed(() => (data.value?.products ?? []).map(p => ({ id: p.id, name: p.draft.name })))

/** null = Liste, 0 = neues Produkt, sonst die ID in Bearbeitung */
const editing = ref<number | null>(null)
const editProduct = computed(() => (editing.value ? data.value?.products.find(p => p.id === editing.value) ?? null : null))
/*
 * BUG-14: Entwürfe neuer Produkte. Das Formular speichert selbst; die Seite merkt sich den letzten Stand (Reiterwechsel)
 * und den Entwurf in der Adresse (?entwurf=<id>), damit Zurück-Navigation und Neuladen ihn wieder öffnen.
 */
const newDraft = ref<{ id: number | null, body: ProductDraft | null }>({ id: null, body: null })
const { data: drafts, refresh: refreshDrafts } = await useFetch('/api/admin/shop/product-drafts', { default: () => [] })
const editDraft = computed(() => (editing.value === 0 ? newDraft.value.body : editProduct.value?.draft ?? null))
function startNew() {
  newDraft.value = { id: null, body: null }
  editing.value = 0
}
async function resumeDraft(id: number) {
  try {
    const r = await $fetch(`/api/admin/shop/product-drafts/${id}`)
    newDraft.value = { id: r.id, body: r.data.draft as unknown as ProductDraft }
    editing.value = 0
    tab.value = 'produkte'
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    void router.replace({ query: { ...route.query, entwurf: undefined } })
  }
}
function onDraft(st: { id: number | null, body: ProductDraft }) {
  // Nach Schließen oder Speichern meldet das Formular beim Abbau noch einmal: dann nichts mehr übernehmen
  if (editing.value !== 0) return
  newDraft.value = st
  if (st.id && route.query.entwurf !== String(st.id)) void router.replace({ query: { ...route.query, entwurf: String(st.id) } })
  if (!st.id && route.query.entwurf) void router.replace({ query: { ...route.query, entwurf: undefined } })
}
function closeForm() {
  editing.value = null
  void refreshDrafts()
  if (route.query.entwurf) void router.replace({ query: { ...route.query, entwurf: undefined } })
}
const askDraftDelete = ref<number | null>(null)
async function deleteDraft(id: number) {
  await $fetch(`/api/admin/shop/product-drafts/${id}`, { method: 'DELETE' }).catch(() => null)
  askDraftDelete.value = null
  toast.add({ title: 'Entwurf gelöscht.', color: 'success' })
  await refreshDrafts()
}
if (Number(route.query.entwurf) > 0) await resumeDraft(Number(route.query.entwurf))
const draftTime = (iso: string | Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
/** Neues Produkt bleibt danach im Formular offen, damit sich gleich ein Bild hochladen lässt */
async function saved(id: number) {
  await refresh()
  if (editing.value === 0) {
    newDraft.value = { id: null, body: null }
    void refreshDrafts()
    if (route.query.entwurf) void router.replace({ query: { ...route.query, entwurf: undefined } })
  }
  editing.value = editing.value === 0 ? id : null
}

/* WUN-65: Item vergeben (Schalter shop.grants, Recht „Käufe bestätigen und erstatten“); undefined = zu, null = ohne Vorauswahl */
const grantsOn = useFeature('shop.grants')
const canGrant = computed(() => grantsOn.value && !!(me.value && me.value.state === 'member' && (me.value.member?.isSuperuser || me.value.member?.permissions.includes('shop.purchases'))))
const granting = ref<number | null | undefined>(undefined)
function startGrant(id: number | null) {
  editing.value = null
  granting.value = id
  if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' })
}

const busy = ref<string | null>(null)
const askDisable = ref<number | null>(null)
async function setStatus(id: number, active: boolean, keep?: boolean) {
  busy.value = `status-${id}`
  try {
    const r = await $fetch(`/api/admin/shop/products/${id}/status`, { method: 'POST', body: { active, keep } })
    toast.add({
      title: active ? 'Produkt aktiv.' : r.ended ? `Deaktiviert, ${r.ended} Item(s) beendet, ${r.refunded} ${cur.value} erstattet.` : 'Produkt deaktiviert.',
      color: 'success',
    })
    askDisable.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}

/* ------------------------------------------------------------------ Tags */
const tagDrafts = ref<{ id: number | null, name: string }[]>([])
const removedTags = ref<number[]>([])
watch(() => data.value?.tags, (list) => {
  tagDrafts.value = (list ?? []).map(t => ({ id: t.id, name: t.name }))
  removedTags.value = []
}, { immediate: true })
function moveTag(i: number, dir: -1 | 1) {
  const j = i + dir
  if (j < 0 || j >= tagDrafts.value.length) return
  const list = [...tagDrafts.value]
  ;[list[i], list[j]] = [list[j]!, list[i]!]
  tagDrafts.value = list
}
function dropTag(i: number) {
  const [t] = tagDrafts.value.splice(i, 1)
  if (t?.id != null) removedTags.value.push(t.id)
}
async function saveTags() {
  busy.value = 'tags'
  try {
    await $fetch('/api/admin/shop/tags', { method: 'PUT', body: { tags: tagDrafts.value.filter(t => t.name.trim() || t.id != null), removed: removedTags.value } })
    toast.add({ title: 'Tags gespeichert.', color: 'success' })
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
const { data: st, refresh: refreshSettings } = await useFetch('/api/admin/shop/settings')
const sf = reactive({
  minRankId: '' as string, requireSteam: true, cartReminderHours: '24', renewNoticeDays: '3', removalRefund: [] as RefundStep[],
  requestRounds: '3', requestDeadlineDays: '7', requestReminderHours: '24',
  giftCreditsMonthly: '500', giftFeePct: '0', giftExpiryDays: '14',
})
watch(() => st.value?.settings, (v) => {
  if (!v) return
  sf.minRankId = v.minRankId == null ? '' : String(v.minRankId)
  sf.requireSteam = v.requireSteam
  sf.cartReminderHours = String(v.cartReminderHours)
  sf.renewNoticeDays = String(v.renewNoticeDays)
  sf.removalRefund = v.removalRefund.map(x => ({ ...x }))
  sf.requestRounds = String(v.requestRounds)
  sf.requestDeadlineDays = String(v.requestDeadlineDays)
  sf.requestReminderHours = String(v.requestReminderHours)
  sf.giftCreditsMonthly = String(v.giftCreditsMonthly)
  sf.giftFeePct = String(v.giftFeePct)
  sf.giftExpiryDays = String(v.giftExpiryDays)
}, { immediate: true })
async function saveSettings() {
  busy.value = 'settings'
  try {
    await $fetch('/api/admin/shop/settings', {
      method: 'PATCH',
      body: {
        minRankId: sf.minRankId ? Number(sf.minRankId) : null,
        requireSteam: sf.requireSteam,
        cartReminderHours: Math.trunc(Number(sf.cartReminderHours) || 0),
        renewNoticeDays: Math.trunc(Number(sf.renewNoticeDays) || 0),
        removalRefund: sf.removalRefund.map(x => ({ days: Math.trunc(Number(x.days) || 0), pct: Math.trunc(Number(x.pct) || 0) })),
        requestRounds: Math.max(1, Math.trunc(Number(sf.requestRounds) || 0)),
        requestDeadlineDays: Math.max(1, Math.trunc(Number(sf.requestDeadlineDays) || 0)),
        requestReminderHours: Math.trunc(Number(sf.requestReminderHours) || 0),
        giftCreditsMonthly: Math.trunc(Number(sf.giftCreditsMonthly) || 0),
        giftFeePct: Math.min(100, Math.trunc(Number(sf.giftFeePct) || 0)),
        giftExpiryDays: Math.max(1, Math.trunc(Number(sf.giftExpiryDays) || 0)),
      },
    })
    toast.add({ title: 'Einstellungen gespeichert.', color: 'success' })
    await refreshSettings()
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
  <PortalPage title="Katalog">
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
          label="Katalog"
          testid-prefix="catalog-tab-"
        />

        <!-- Produkte -->
        <template v-if="tab === 'produkte'">
          <ShopGrantForm
            v-if="granting !== undefined && editing === null"
            :key="`grant-${granting}`"
            :products="data.products"
            :product-id="granting"
            :currency="cur"
            @done="granting = undefined; refresh()"
            @cancel="granting = undefined"
          />
          <ShopProductForm
            v-if="editing !== null"
            :id="editing || null"
            :key="editing"
            :initial="editDraft"
            :tags="data.tags"
            :products="productOptions.filter(p => p.id !== editing)"
            :currency="cur"
            :image="editProduct?.image ?? null"
            :providers="data.providers"
            :draft-id="editing === 0 ? newDraft.id : null"
            @saved="saved"
            @cancel="closeForm"
            @image="refresh()"
            @draft="onDraft"
          />
          <template v-else>
            <p class="m-0 max-w-225 text-[14px] leading-normal text-ink-soft">
              Produkte erscheinen unter <NuxtLink
                to="/portal/shop"
                class="text-accent-text"
              >08 Shop</NuxtLink>, solange sie aktiv und in ihrer Saison sind. Preis, Laufzeit und Rückgabe gelten für neue
              Käufe; Name, Klassennamen, Waffenklassen und „immer erlaubt“ ziehen bei gekauften Items nach. Wer ein Produkt
              deaktiviert, entscheidet, ob Käufer es behalten. Neue Produkte speichern sich beim Bearbeiten als Entwurf.
            </p>
            <div class="flex flex-wrap items-end gap-3">
              <EuField
                label="Suche"
                size="s"
                class="min-w-56 flex-1"
              >
                <EuInput
                  v-model="search"
                  size="s"
                  placeholder="Name oder Klassenname"
                  data-testid="catalog-search"
                />
              </EuField>
              <EuField
                label="Typ"
                size="s"
              >
                <EuInput
                  v-model="typeFilter"
                  as="select"
                  size="s"
                >
                  <option value="">
                    Alle
                  </option>
                  <option
                    v-for="t in PRODUCT_TYPES"
                    :key="t.key"
                    :value="t.key"
                  >
                    {{ t.label }}
                  </option>
                </EuInput>
              </EuField>
              <EuField
                label="Status"
                size="s"
              >
                <EuInput
                  v-model="statusFilter"
                  as="select"
                  size="s"
                >
                  <option value="">
                    Alle
                  </option>
                  <option value="active">
                    Aktiv
                  </option>
                  <option value="disabled">
                    Deaktiviert
                  </option>
                </EuInput>
              </EuField>
              <EuButton
                v-if="canGrant"
                size="s"
                data-testid="catalog-grant"
                @click="startGrant(null)"
              >
                Item vergeben
              </EuButton>
              <EuButton
                variant="primary"
                size="s"
                data-testid="catalog-new"
                @click="startNew"
              >
                Neues Produkt
              </EuButton>
            </div>
            <EuCard
              v-if="drafts.length"
              data-testid="catalog-drafts"
            >
              <EuCardHead>
                <EuLabel>MEINE ENTWÜRFE</EuLabel>
                <span class="text-[12px] text-ink-dim">nur für dich sichtbar</span>
              </EuCardHead>
              <ul class="m-0 flex list-none flex-col p-0">
                <li
                  v-for="dr in drafts"
                  :key="dr.id"
                  class="flex flex-wrap items-center gap-2.5 border-b border-line px-5 py-2.5 text-[13px] last:border-b-0"
                  data-testid="catalog-draft"
                >
                  <b class="text-ink">{{ dr.name || 'Ohne Namen' }}</b>
                  <EuChip
                    v-if="dr.type"
                    size="s"
                  >
                    {{ productTypeLabel(dr.type) }}
                  </EuChip>
                  <span class="text-ink-muted">zuletzt {{ draftTime(dr.updatedAt) }} Uhr</span>
                  <span class="ml-auto flex gap-2">
                    <EuButton
                      size="s"
                      variant="primary"
                      data-testid="catalog-draft-resume"
                      @click="resumeDraft(dr.id)"
                    >
                      Fortsetzen
                    </EuButton>
                    <EuButton
                      v-if="askDraftDelete !== dr.id"
                      size="s"
                      variant="ghost"
                      @click="askDraftDelete = dr.id"
                    >
                      Löschen
                    </EuButton>
                    <EuButton
                      v-else
                      size="s"
                      variant="danger"
                      data-testid="catalog-draft-delete"
                      @click="deleteDraft(dr.id)"
                    >
                      Wirklich löschen
                    </EuButton>
                  </span>
                </li>
              </ul>
            </EuCard>
            <EuCard data-testid="catalog-products">
              <EuCardHead>
                <EuLabel>PRODUKTE</EuLabel>
                <span class="text-[12px] text-ink-dim">{{ shown.length }} von {{ data.products.length }}</span>
              </EuCardHead>
              <p
                v-if="!shown.length"
                class="m-0 px-5 py-4 text-[14px] text-ink-muted"
                data-testid="catalog-empty"
              >
                {{ data.products.length ? 'Kein Produkt passt zum Filter.' : 'Noch kein Produkt. Mit „Neues Produkt“ das erste anlegen.' }}
              </p>
              <section
                v-for="p in shown"
                :key="p.id"
                class="flex flex-col gap-2 border-b border-line px-5 py-3.5 last:border-b-0"
                data-testid="catalog-product"
              >
                <div class="flex flex-wrap items-center gap-2.5">
                  <img
                    v-if="p.image"
                    :src="p.image"
                    alt=""
                    class="h-9 w-16 rounded border border-line object-cover"
                  >
                  <b class="text-[15px] text-ink">{{ p.draft.name }}</b>
                  <EuChip size="s">
                    {{ productTypeLabel(p.draft.type) }}
                  </EuChip>
                  <EuChip
                    size="s"
                    :variant="p.status === 'active' ? 'ok' : 'dim'"
                    data-testid="catalog-product-status"
                  >
                    {{ p.status === 'active' ? 'Aktiv' : 'Deaktiviert' }}
                  </EuChip>
                  <EuChip
                    v-for="t in p.draft.tagIds"
                    :key="t"
                    size="s"
                    variant="free"
                  >
                    {{ tagName(t) }}
                  </EuChip>
                  <EuChip
                    v-if="p.autoPrice"
                    size="s"
                    variant="rule"
                    title="Der Preis folgt dem Inflationsindex (Credits › Regler). Ein Preis von Hand gilt als neuer Ausgangspreis."
                    data-testid="catalog-auto-price"
                  >
                    Preisautomatik
                  </EuChip>
                  <span class="ml-auto font-mono text-[13px] text-ink">{{ priceText(p.draft, cur) }}</span>
                </div>
                <div class="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
                  <span>{{ p.sold }} verkauft</span>
                  <span>{{ p.owners }} im Besitz</span>
                  <span v-if="p.draft.stock != null">Bestand {{ Math.max(0, p.draft.stock - p.sold) }} von {{ p.draft.stock }}</span>
                  <span v-if="p.draft.limitPerMember != null">max. {{ p.draft.limitPerMember }} je Mitglied</span>
                  <span v-if="p.draft.confirm">mit Bestätigung ({{ p.draft.confirmDays }} T)</span>
                  <span v-if="p.season">{{ p.season }}</span>
                  <span
                    v-if="p.draft.classNames.length"
                    class="font-mono"
                  >{{ p.draft.classNames.join(', ') }}</span>
                </div>
                <div class="flex flex-wrap gap-2">
                  <EuButton
                    size="s"
                    variant="ghost"
                    data-testid="catalog-edit"
                    @click="editing = p.id"
                  >
                    Bearbeiten
                  </EuButton>
                  <EuButton
                    v-if="canGrant && ['permanent', 'subscription', 'seasonal'].includes(p.draft.type)"
                    size="s"
                    variant="ghost"
                    data-testid="catalog-grant-product"
                    @click="startGrant(p.id)"
                  >
                    Vergeben
                  </EuButton>
                  <EuButton
                    v-if="p.status !== 'active'"
                    size="s"
                    variant="ghost"
                    :disabled="!!busy"
                    data-testid="catalog-enable"
                    @click="setStatus(p.id, true)"
                  >
                    Aktivieren
                  </EuButton>
                  <template v-else-if="askDisable !== p.id">
                    <EuButton
                      size="s"
                      variant="ghost"
                      :disabled="!!busy"
                      data-testid="catalog-disable"
                      @click="askDisable = p.id"
                    >
                      Deaktivieren
                    </EuButton>
                  </template>
                  <template v-else>
                    <span class="self-center text-[13px] text-ink-soft">Käufer ({{ p.owners }}) …</span>
                    <EuButton
                      size="s"
                      variant="ghost"
                      :disabled="!!busy"
                      data-testid="catalog-disable-keep"
                      @click="setStatus(p.id, false, true)"
                    >
                      behalten das Item
                    </EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      class="text-danger-text"
                      :disabled="!!busy"
                      data-testid="catalog-disable-lose"
                      @click="setStatus(p.id, false, false)"
                    >
                      verlieren es (Erstattung nach Besitzdauer)
                    </EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      @click="askDisable = null"
                    >
                      Abbrechen
                    </EuButton>
                  </template>
                </div>
              </section>
            </EuCard>
          </template>
        </template>

        <!-- Tags -->
        <EuCard
          v-else-if="tab === 'tags'"
          data-testid="catalog-tags"
        >
          <EuCardHead>
            <EuLabel>TAGS</EuLabel>
            <span class="text-[12px] text-ink-dim">Reihenfolge wie im Shop</span>
          </EuCardHead>
          <div class="flex flex-col gap-2 px-5 py-4">
            <div
              v-for="(t, i) in tagDrafts"
              :key="t.id ?? `neu-${i}`"
              class="flex items-center gap-2"
            >
              <EuInput
                v-model="t.name"
                size="s"
                maxlength="48"
                class="max-w-80 flex-1"
                data-testid="catalog-tag-name"
              />
              <EuButton
                size="s"
                variant="ghost"
                :disabled="i === 0"
                aria-label="Nach oben"
                @click="moveTag(i, -1)"
              >
                <EuGlyph name="chevron-up" />
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                :disabled="i === tagDrafts.length - 1"
                aria-label="Nach unten"
                @click="moveTag(i, 1)"
              >
                <EuGlyph name="chevron-down" />
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                class="text-danger-text"
                :aria-label="`${t.name} entfernen`"
                @click="dropTag(i)"
              >
                Entfernen
              </EuButton>
            </div>
            <div class="flex flex-wrap gap-2 pt-2">
              <EuButton
                size="s"
                variant="ghost"
                data-testid="catalog-tag-add"
                @click="tagDrafts.push({ id: null, name: '' })"
              >
                Tag hinzufügen
              </EuButton>
              <EuButton
                size="s"
                variant="primary"
                :disabled="!!busy"
                data-testid="catalog-tags-save"
                @click="saveTags"
              >
                Speichern
              </EuButton>
            </div>
            <p class="m-0 text-[12px] text-ink-dim">
              Ein entfernter Tag verschwindet von allen Produkten. Produkttypen (Dauerhaft, Abo, Saisonal …) sind feste Filter
              und brauchen keinen Tag.
            </p>
          </div>
        </EuCard>

        <!-- Einstellungen -->
        <EuCard
          v-else-if="st"
          data-testid="catalog-settings"
        >
          <EuCardHead>
            <EuLabel>SHOP-EINSTELLUNGEN</EuLabel>
            <span
              v-if="!isSuperuser"
              class="text-[12px] text-ink-dim"
            >Nur Superuser können ändern</span>
          </EuCardHead>
          <fieldset
            class="m-0 flex flex-col gap-4 border-0 px-5 py-4"
            :disabled="!isSuperuser"
          >
            <div class="flex flex-wrap gap-3">
              <EuField
                label="Shop ab Rang"
                class="w-64"
                hint="Leer = Credits ab Rang"
              >
                <EuInput
                  v-model="sf.minRankId"
                  as="select"
                  data-testid="shop-setting-rank"
                >
                  <option value="">
                    wie Credits
                  </option>
                  <option
                    v-for="r in st.ranks"
                    :key="r.id"
                    :value="String(r.id)"
                  >
                    {{ r.name }}{{ r.track ? ` (${r.track})` : '' }}
                  </option>
                </EuInput>
              </EuField>
              <EuField
                label="Erinnerung Warenkorb nach (Std.)"
                class="w-56"
                hint="0 = keine Erinnerung"
              >
                <EuInput
                  v-model="sf.cartReminderHours"
                  inputmode="numeric"
                />
              </EuField>
              <EuField
                label="Abo-Hinweis vor Ablauf (Tage)"
                class="w-56"
                hint="0 = kein Hinweis"
              >
                <EuInput
                  v-model="sf.renewNoticeDays"
                  inputmode="numeric"
                />
              </EuField>
            </div>
            <div class="flex flex-col gap-2">
              <EuLabel>ANFRAGEN (INDIVIDUELLE ITEMS UND DIENSTLEISTUNGEN)</EuLabel>
              <p class="m-0 text-[12px] text-ink-dim">
                Standardwerte; ein Produkt kann eigene Runden und Fristen haben. Läuft die Frist beim Käufer ab, wird die
                Anfrage abgelehnt (bei individuellen Items mit Ablehnungsgebühr), beim Bearbeiter ohne Gebühr.
              </p>
              <div class="flex flex-wrap gap-3">
                <EuField
                  label="Verhandlungsrunden"
                  class="w-44"
                >
                  <EuInput
                    v-model="sf.requestRounds"
                    inputmode="numeric"
                    data-testid="shop-setting-rounds"
                  />
                </EuField>
                <EuField
                  label="Antwortfrist (Tage)"
                  class="w-44"
                >
                  <EuInput
                    v-model="sf.requestDeadlineDays"
                    inputmode="numeric"
                  />
                </EuField>
                <EuField
                  label="Erinnerung vor Fristende (Std.)"
                  class="w-56"
                  hint="0 = keine Erinnerung"
                >
                  <EuInput
                    v-model="sf.requestReminderHours"
                    inputmode="numeric"
                  />
                </EuField>
              </div>
            </div>
            <div class="flex flex-col gap-2">
              <EuLabel>GESCHENKE</EuLabel>
              <p class="m-0 text-[12px] text-ink-dim">
                Die Credits des Schenkers sind vorgemerkt, bis der Beschenkte annimmt. Ablehnen, Ablauf und Zurückziehen geben
                alles zurück, auch die Gebühr.
              </p>
              <div class="flex flex-wrap gap-3">
                <EuField
                  label="Credits je Monat verschenken"
                  class="w-56"
                  hint="0 = keine Grenze"
                >
                  <EuInput
                    v-model="sf.giftCreditsMonthly"
                    inputmode="numeric"
                    data-testid="shop-setting-gift-monthly"
                  />
                </EuField>
                <EuField
                  label="Gebühr auf Credits (%)"
                  class="w-44"
                  hint="zahlt der Schenker"
                >
                  <EuInput
                    v-model="sf.giftFeePct"
                    inputmode="numeric"
                  />
                </EuField>
                <EuField
                  label="Unbeantwortet abgelehnt nach (Tage)"
                  class="w-64"
                >
                  <EuInput
                    v-model="sf.giftExpiryDays"
                    inputmode="numeric"
                  />
                </EuField>
              </div>
            </div>
            <EuCheckLabel v-model="sf.requireSteam">
              Kaufen nur mit verknüpftem Steam-Konto (Items landen per SteamID in der Arma-DB)
            </EuCheckLabel>
            <div class="flex flex-col gap-2">
              <EuLabel>ERSTATTUNG BEIM ENTFERNEN NACH BESITZDAUER</EuLabel>
              <p class="m-0 text-[12px] text-ink-dim">
                Gilt, wenn ein Produkt mit „Käufer verlieren es“ deaktiviert wird, und als Vorschlag beim Entfernen durch
                Superuser. Nach der letzten Stufe gibt es nichts zurück.
              </p>
              <div
                v-for="(r, i) in sf.removalRefund"
                :key="i"
                class="flex items-center gap-2 text-[13px] text-ink-soft"
              >
                bis
                <EuInput
                  v-model.number="r.days"
                  size="s"
                  inputmode="numeric"
                  class="w-20"
                />
                Tage Besitz:
                <EuInput
                  v-model.number="r.pct"
                  size="s"
                  inputmode="numeric"
                  class="w-20"
                />
                %
                <EuButton
                  size="s"
                  variant="ghost"
                  class="text-danger-text"
                  @click="sf.removalRefund.splice(i, 1)"
                >
                  Entfernen
                </EuButton>
              </div>
              <EuButton
                v-if="sf.removalRefund.length < 10"
                size="s"
                variant="ghost"
                class="self-start"
                @click="sf.removalRefund.push({ days: (sf.removalRefund.at(-1)?.days ?? 0) + 30, pct: 0 })"
              >
                Stufe hinzufügen
              </EuButton>
            </div>
            <EuButton
              v-if="isSuperuser"
              variant="primary"
              size="s"
              class="self-start"
              :disabled="!!busy"
              data-testid="shop-settings-save"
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

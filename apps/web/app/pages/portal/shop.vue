<script setup lang="ts">
import { PRODUCT_TYPES, priceText, productTypeLabel, scopeText } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

/*
 * 08 Shop (Punkteshop Paket 3): Katalog mit Suche, Typ- und Tag-Filter, Details je Produkt und Warenkorb. Gekauft wird
 * der ganze Korb oder nichts; Produkte mit Bestätigungspflicht werden vorgemerkt. Individuelle Items und
 * Dienstleistungen laufen als Anfrage (Schalter shop.requests). Sichtbar mit dem Feature-Schalter shop.catalog.
 * Paket 5: Preise nach Event bzw. Aktion (durchgestrichener Listenpreis), Verschenken (shop.gifts) und Gutschein im
 * Warenkorb (shop.coupons).
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Shop · EUDEF', robots: 'noindex' })

const on = useFeature('shop.catalog')
const requestsOn = useFeature('shop.requests')
const giftsOn = useFeature('shop.gifts')
const couponsOn = useFeature('shop.coupons')
const gifting = ref<number | null>(null)
const giftable = (p: { type: string, confirm: boolean, buyable: boolean }) => ['permanent', 'subscription', 'seasonal'].includes(p.type) && !p.confirm && p.buyable
const num = (n: number) => n.toLocaleString('de-DE')
const asking = ref<number | null>(null)
const isRequest = (t: string) => t === 'custom' || t === 'service'
const toast = useToast()
const route = useRoute()
const { refresh: refreshBalance } = useCredits()
const { data, refresh, error } = await useFetch('/api/shop', { immediate: on.value })
/**
 * Gutschein: eingetippt (couponInput) und angewandt (coupon); der Warenkorb rechnet ihn ein, solange er gilt.
 * Der Browser merkt ihn sich je Mitglied (WUN-33), damit er Seiten- und Tab-Wechsel übersteht. Vergessen wird er,
 * wenn er nicht mehr gilt (abgelaufen, aufgebraucht, …), beim Entfernen und nach dem Kauf. Passt er gerade auf nichts
 * im Warenkorb, bleibt er gemerkt.
 */
const { me } = useAuth()
const couponKey = computed(() => (me.value && 'member' in me.value && me.value.member ? `eu-shop-coupon:${me.value.member.id}` : null))
function rememberCoupon(code: string | null) {
  if (!import.meta.client || !couponKey.value) return
  try {
    if (code) localStorage.setItem(couponKey.value, code)
    else localStorage.removeItem(couponKey.value)
  }
  catch { /* Speicher gesperrt (privater Modus): dann eben nur bis zum Seitenwechsel */ }
}
function rememberedCoupon(): string | null {
  if (!import.meta.client || !couponKey.value) return null
  try {
    return localStorage.getItem(couponKey.value)
  }
  catch {
    return null
  }
}
const coupon = ref<string | null>(rememberedCoupon())
const couponInput = ref(coupon.value ?? '')
const { data: cart, refresh: refreshCart } = await useFetch('/api/shop/cart', { immediate: on.value, query: computed(() => (coupon.value ? { coupon: coupon.value } : {})) })
function applyCoupon() {
  coupon.value = couponInput.value.trim() || null
}
function dropCoupon() {
  coupon.value = null
  couponInput.value = ''
  rememberCoupon(null)
}
watch(() => [cart.value?.coupon?.code, cart.value?.couponValid] as const, ([code, valid]) => {
  if (code) rememberCoupon(code)
  else if (coupon.value && valid === false) rememberCoupon(null)
}, { immediate: true })

const q = ref('')
const type = ref('')
const tagId = ref<number | null>(null)
const sort = ref<'name' | 'price' | 'priceDesc'>('name')
const open = ref<number | null>(null)
const cartOpen = ref(route.query.warenkorb === '1')

const shown = computed(() => {
  const term = q.value.trim().toLowerCase()
  // „Marktplatz“ = Angebote von Mitgliedern (Paket 6)
  const list = (data.value?.products ?? []).filter(p => (!type.value || (type.value === 'market' ? !!p.seller : p.type === type.value))
    && (tagId.value == null || p.tagIds.includes(tagId.value))
    && (!term || [p.name, p.description, ...p.classNames, p.seller?.callsign ?? ''].some(x => x.toLowerCase().includes(term))))
  return [...list].sort((a, b) => sort.value === 'name' ? a.name.localeCompare(b.name, 'de') : sort.value === 'price' ? a.price - b.price : b.price - a.price)
})
const tagName = (id: number) => data.value?.tags.find(t => t.id === id)?.name ?? ''
const inCart = (id: number) => (cart.value?.lines ?? []).some(l => l.productId === id)
const cur = computed(() => data.value?.currency ?? 'Credits')
const blocked = computed(() => !!data.value && (!data.value.access.rankOk || !data.value.access.steamOk))

/* WUN-35: Abo-Laufzeit je Produkt (Auswahl auf der Karte; im Warenkorb die dort gewählte) */
type ShopProduct = NonNullable<typeof data.value>['products'][number]
const termPick = reactive<Record<number, number>>({})
function termOf(p: ShopProduct) {
  if (!p.terms.length) return null
  const days = termPick[p.id] ?? p.cartDays ?? p.terms.find(t => t.main)!.days
  return p.terms.find(t => t.days === days) ?? p.terms.find(t => t.main)!
}
/** Preis, Listenpreis und Tage, wie sie die Karte zeigt (gewählte Laufzeit) */
function shownPrice(p: ShopProduct) {
  const t = termOf(p)
  return t ? { price: t.price, listPrice: t.listPrice, periodDays: t.days } : { price: p.price, listPrice: p.listPrice, periodDays: p.periodDays }
}
async function pickTerm(p: ShopProduct, days: number) {
  termPick[p.id] = days
  if (inCart(p.id)) await add(p.id, days)
}

const busy = ref(false)
async function add(id: number, periodDays?: number | null) {
  busy.value = true
  try {
    const p = data.value?.products.find(x => x.id === id)
    const days = periodDays ?? (p ? termOf(p)?.days ?? null : null)
    cart.value = await $fetch('/api/shop/cart', { method: 'POST', body: { productId: id, periodDays: days } })
    if (coupon.value) await refreshCart()
    cartOpen.value = true
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
async function remove(id: number) {
  try {
    cart.value = await $fetch(`/api/shop/cart/${id}`, { method: 'DELETE' })
    if (coupon.value) await refreshCart()
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
const confirmBuy = ref(false)
async function buy() {
  if (!cart.value) return
  if (!confirmBuy.value) {
    confirmBuy.value = true
    return
  }
  busy.value = true
  try {
    const res = await $fetch('/api/shop/checkout', {
      method: 'POST',
      body: { productIds: cart.value.lines.map(l => l.productId), coupon: cart.value.coupon?.code, total: cart.value.total },
    })
    toast.add({
      title: 'Gekauft.',
      description: res.pending ? `${res.pending} Item${res.pending === 1 ? '' : 's'} wartet auf Bestätigung, die Credits sind vorgemerkt.` : 'Die Items kommen mit dem nächsten Abgleich ins Arsenal.',
      color: 'success',
    })
    confirmBuy.value = false
    cartOpen.value = false
    dropCoupon()
    await Promise.all([refresh(), refreshCart(), refreshBalance()])
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refreshCart()
  }
  finally {
    busy.value = false
  }
}
watch(() => [cart.value?.lines.length, cart.value?.total], () => {
  confirmBuy.value = false
})
</script>

<template>
  <PortalPage
    title="Shop"
    crumb="Shop"
  >
    <div class="flex max-w-[1200px] flex-col gap-5">
      <EuNotice
        v-if="!on"
        variant="info"
        title="Noch nicht freigeschaltet"
        data-testid="shop-off"
      >
        Der Shop ist noch nicht für dich freigeschaltet.
      </EuNotice>
      <EuNotice
        v-else-if="error"
        variant="danger"
        title="Nicht geladen"
      >
        {{ error.message }}
      </EuNotice>
      <template v-else-if="data">
        <EuNotice
          v-if="!data.access.rankOk"
          variant="info"
          title="Noch nicht kaufbar"
          data-testid="shop-rank"
        >
          Kaufen kannst du ab dem Rang {{ data.access.minRank ?? 'aus den Einstellungen' }}. Stöbern geht schon.
        </EuNotice>
        <EuNotice
          v-else-if="!data.access.steamOk"
          variant="warn"
          title="Steam-Konto fehlt"
          data-testid="shop-steam"
        >
          Die Items landen per SteamID im Arsenal. Bitte zuerst unter
          <NuxtLink
            to="/portal/konto"
            class="underline"
          >Konto</NuxtLink> dein Steam-Konto verknüpfen.
        </EuNotice>

        <div class="flex flex-wrap items-end gap-3">
          <EuField
            label="Suche"
            class="min-w-60 flex-1"
          >
            <EuInput
              v-model="q"
              type="search"
              placeholder="Name, Beschreibung oder Klassenname"
              data-testid="shop-search"
            />
          </EuField>
          <EuField
            label="Typ"
            class="w-44"
          >
            <EuInput
              v-model="type"
              as="select"
              data-testid="shop-type"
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
              <option
                v-if="data?.products.some(p => p.seller)"
                value="market"
              >
                Marktplatz
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="Sortierung"
            class="w-44"
          >
            <EuInput
              v-model="sort"
              as="select"
            >
              <option value="name">
                Name
              </option>
              <option value="price">
                Preis aufsteigend
              </option>
              <option value="priceDesc">
                Preis absteigend
              </option>
            </EuInput>
          </EuField>
          <EuButton
            :variant="cartOpen ? 'primary' : 'secondary'"
            :aria-pressed="cartOpen"
            data-testid="shop-cart-toggle"
            @click="cartOpen = !cartOpen"
          >
            Warenkorb ({{ cart?.lines.length ?? 0 }})
          </EuButton>
        </div>
        <div
          v-if="data.tags.length"
          class="flex flex-wrap gap-2"
        >
          <EuButton
            size="s"
            :variant="tagId == null ? 'primary' : 'ghost'"
            @click="tagId = null"
          >
            Alle Tags
          </EuButton>
          <EuButton
            v-for="t in data.tags"
            :key="t.id"
            size="s"
            :variant="tagId === t.id ? 'primary' : 'ghost'"
            :data-testid="`shop-tag-${t.id}`"
            @click="tagId = tagId === t.id ? null : t.id"
          >
            {{ t.name }}
          </EuButton>
        </div>

        <div class="grid items-start gap-5 min-[1100px]:grid-cols-[1fr_340px]">
          <div
            class="flex flex-col gap-3"
            :class="cartOpen ? '' : 'min-[1100px]:col-span-2'"
          >
            <p
              v-if="!shown.length"
              class="m-0 text-[14px] text-ink-muted"
              data-testid="shop-empty"
            >
              {{ data.products.length ? 'Nichts gefunden.' : 'Im Katalog ist noch nichts.' }}
            </p>
            <div class="grid gap-3 min-[700px]:grid-cols-2">
              <EuCard
                v-for="p in shown"
                :key="p.id"
                class="flex flex-col"
                data-testid="shop-product"
              >
                <img
                  v-if="p.image"
                  :src="p.image"
                  :alt="p.name"
                  loading="lazy"
                  class="aspect-[16/9] w-full rounded-t-md object-cover"
                  data-testid="shop-product-image"
                >
                <button
                  type="button"
                  class="flex cursor-pointer flex-col gap-2 border-0 bg-transparent px-5 pt-4 pb-3 text-left text-ink"
                  :aria-expanded="open === p.id"
                  @click="open = open === p.id ? null : p.id"
                >
                  <div class="flex items-start justify-between gap-3">
                    <span class="text-[15px] font-semibold">{{ p.name }}</span>
                    <span
                      class="shrink-0 text-right font-mono text-[13px] text-accent-text tabular-nums"
                      data-testid="shop-product-price"
                    ><s
                      v-if="shownPrice(p).price < shownPrice(p).listPrice"
                      class="mr-1.5 text-ink-dim"
                      data-testid="shop-product-list-price"
                    >{{ num(shownPrice(p).listPrice) }}</s>{{ priceText({ ...p, ...shownPrice(p) }, cur) }}{{ p.type === 'service' ? ' VHB' : '' }}</span>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    <EuChip size="s">
                      {{ productTypeLabel(p.type) }}
                    </EuChip>
                    <EuChip
                      v-if="p.seller"
                      size="s"
                      variant="rule"
                      data-testid="shop-product-seller"
                    >
                      Marktplatz · von {{ p.seller.callsign }}
                    </EuChip>
                    <EuChip
                      v-if="p.discount && p.price < p.listPrice"
                      size="s"
                      variant="gold"
                      data-testid="shop-product-discount"
                    >
                      {{ p.discount.title || (p.discount.kind === 'offer' ? 'Aktion' : 'Event') }} −{{ Math.round((1 - p.price / p.listPrice) * 100) }} %{{ p.discount.left != null ? ` · noch ${p.discount.left}` : '' }}
                    </EuChip>
                    <EuChip
                      v-for="t in p.tagIds"
                      :key="t"
                      size="s"
                      variant="dim"
                    >
                      {{ tagName(t) }}
                    </EuChip>
                    <EuChip
                      v-if="p.owned"
                      size="s"
                      variant="ok"
                    >
                      {{ p.ownedStatus === 'pending' ? 'wartet' : 'im Besitz' }}
                    </EuChip>
                    <EuChip
                      v-if="p.trialDays"
                      size="s"
                      variant="gold"
                    >
                      {{ p.trialDays }} Tage gratis testen
                    </EuChip>
                    <EuChip
                      v-if="p.season"
                      size="s"
                      variant="pending"
                    >
                      {{ p.season }}
                    </EuChip>
                    <EuChip
                      v-if="p.left !== null"
                      size="s"
                      :variant="p.left ? 'muted' : 'danger'"
                    >
                      {{ p.left ? `noch ${p.left}` : 'ausverkauft' }}
                    </EuChip>
                  </div>
                  <p class="m-0 line-clamp-2 text-[13px] text-ink-muted">
                    {{ p.description }}
                  </p>
                </button>
                <div
                  v-if="open === p.id"
                  class="flex flex-col gap-1.5 border-t border-line px-5 py-3 text-[13px] text-ink-soft"
                  data-testid="shop-product-details"
                >
                  <p class="m-0 whitespace-pre-line">
                    {{ p.description }}
                  </p>
                  <div v-if="p.discount && p.price < p.listPrice">
                    <span class="text-ink-muted">{{ p.discount.kind === 'offer' ? 'Aktion' : 'Event' }}:</span> {{ p.discount.title }}, statt {{ num(p.listPrice) }} {{ cur }}{{ p.discount.endsAt ? `, bis ${fmtWhen(p.discount.endsAt)}` : '' }}{{ p.discount.left != null ? `, noch ${p.discount.left} Stück zu diesem Preis` : '' }}
                  </div>
                  <div v-if="p.classNames.length">
                    <span class="text-ink-muted">Klassennamen:</span> <span class="font-mono text-[12px]">{{ p.classNames.join(', ') }}</span>
                  </div>
                  <div v-if="p.type !== 'service'">
                    <span class="text-ink-muted">Im Arsenal:</span> {{ scopeText(p.scope, p.scopeClasses) }}{{ p.alwaysAllowed ? ', auch in Missionen ohne Spieler-Items' : '' }}
                  </div>
                  <div v-if="p.type === 'service' && p.request?.fee">
                    <span class="text-ink-muted">Anfragegebühr:</span> {{ p.request.fee.toLocaleString('de-DE') }} {{ cur }} (nicht erstattet)
                  </div>
                  <div v-if="p.type === 'custom' && p.request?.rejectionFee">
                    <span class="text-ink-muted">Ablehnungsgebühr:</span> {{ p.request.rejectionFee.toLocaleString('de-DE') }} {{ cur }}
                  </div>
                  <div v-if="p.periodDays">
                    <span class="text-ink-muted">Abo:</span> {{ shownPrice(p).periodDays }} Tage, verlängert sich automatisch in derselben Laufzeit (abschaltbar)
                  </div>
                  <div v-if="p.terms.length">
                    <span class="text-ink-muted">Laufzeiten:</span> {{ p.terms.map(t => `${t.days} Tage ${num(t.price)} ${cur}`).join(' · ') }}
                  </div>
                  <div v-if="p.confirm">
                    <span class="text-ink-muted">Bestätigung:</span> Der Kauf wird geprüft; bis dahin sind die Credits vorgemerkt.
                  </div>
                  <div v-if="p.type !== 'service'">
                    <span class="text-ink-muted">Rückgabe:</span> {{ p.returnable ? `binnen ${p.returnDays} Tagen, Erstattung ${p.refund}` : 'nicht möglich' }}
                  </div>
                  <div v-if="p.limitPerMember">
                    <span class="text-ink-muted">Kaufgrenze:</span> höchstens {{ p.limitPerMember }}× je Mitglied
                  </div>
                  <div v-if="p.requires">
                    <span class="text-ink-muted">Voraussetzung:</span> „{{ p.requires.name }}“ {{ p.requires.mode === 'own' ? 'besitzen' : 'schon einmal gekauft haben' }}
                  </div>
                </div>
                <ShopRequestNew
                  v-if="asking === p.id"
                  :product="p"
                  :currency="cur"
                  @cancel="asking = null"
                />
                <div
                  v-else-if="gifting === p.id"
                  class="border-t border-line px-5 py-4"
                >
                  <ShopGiftForm
                    kind="item"
                    :product="p"
                    :currency="cur"
                    @sent="gifting = null"
                    @cancel="gifting = null"
                  />
                </div>
                <div
                  v-else
                  class="mt-auto flex justify-end gap-2 border-t border-line px-5 py-2.5"
                >
                  <EuButton
                    v-if="giftsOn && giftable(p)"
                    size="s"
                    variant="ghost"
                    :disabled="blocked || p.left === 0"
                    data-testid="shop-gift"
                    @click="gifting = p.id"
                  >
                    Verschenken
                  </EuButton>
                  <EuInput
                    v-if="p.terms.length && p.buyable && !p.owned"
                    :model-value="termOf(p)?.days"
                    as="select"
                    size="s"
                    class="w-48"
                    aria-label="Laufzeit"
                    data-testid="shop-term"
                    @update:model-value="v => pickTerm(p, Number(v))"
                  >
                    <option
                      v-for="t in p.terms"
                      :key="t.days"
                      :value="t.days"
                    >
                      {{ t.days }} Tage · {{ num(t.price) }} {{ cur }}
                    </option>
                  </EuInput>
                  <template v-if="isRequest(p.type)">
                    <span
                      v-if="!requestsOn"
                      class="self-center text-[12px] text-ink-muted"
                    >Anfragen sind noch nicht freigeschaltet</span>
                    <NuxtLink
                      v-else-if="p.seller?.mine"
                      to="/portal/bibliothek?reiter=marktplatz"
                      class="self-center text-[12px] text-accent-text underline"
                      data-testid="shop-own-offer"
                    >Dein Angebot</NuxtLink>
                    <EuButton
                      v-else
                      size="s"
                      variant="primary"
                      :disabled="!data.access.rankOk || (p.type === 'custom' && !data.access.steamOk) || p.left === 0"
                      data-testid="shop-request"
                      @click="asking = p.id"
                    >
                      Anfragen
                    </EuButton>
                  </template>
                  <span
                    v-else-if="!p.buyable"
                    class="self-center text-[12px] text-ink-muted"
                  >gerade nicht kaufbar</span>
                  <EuButton
                    v-else-if="inCart(p.id)"
                    size="s"
                    variant="ghost"
                    @click="remove(p.id)"
                  >
                    Aus dem Warenkorb
                  </EuButton>
                  <EuButton
                    v-else
                    size="s"
                    variant="primary"
                    :disabled="busy || p.owned || blocked"
                    data-testid="shop-add"
                    @click="add(p.id)"
                  >
                    In den Warenkorb
                  </EuButton>
                </div>
              </EuCard>
            </div>
          </div>

          <EuCard
            v-if="cartOpen && cart"
            class="min-[1100px]:sticky min-[1100px]:top-4"
            data-testid="shop-cart"
          >
            <EuCardHead><EuLabel>WARENKORB</EuLabel></EuCardHead>
            <p
              v-if="!cart.lines.length"
              class="m-0 px-5 py-4 text-[13px] text-ink-muted"
            >
              Leer.
            </p>
            <ul
              v-else
              class="m-0 flex list-none flex-col p-0"
            >
              <li
                v-for="l in cart.lines"
                :key="l.productId"
                class="flex flex-col gap-1 border-b border-line px-5 py-2.5 text-[13px]"
                data-testid="shop-cart-line"
              >
                <div class="flex items-start justify-between gap-2">
                  <span class="font-semibold">{{ l.name }}</span>
                  <span class="font-mono tabular-nums"><s
                    v-if="!l.trialDays && l.price < l.listPrice"
                    class="mr-1 text-ink-dim"
                  >{{ num(l.listPrice) }}</s>{{ num(l.price) }}</span>
                </div>
                <span
                  v-if="l.discountNote"
                  class="text-[12px] text-gold-text"
                  data-testid="shop-cart-line-discount"
                >{{ l.discountNote }}</span>
                <div class="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-muted">
                  <span>
                    {{ productTypeLabel(l.type) }}<template v-if="l.periodDays && !l.terms.length"> · {{ l.periodDays }} Tage</template><template v-if="l.trialDays"> · {{ l.trialDays }} Tage Testphase, danach {{ l.listPrice.toLocaleString('de-DE') }}</template><template v-if="l.confirm"> · wird geprüft</template>
                  </span>
                  <EuInput
                    v-if="l.terms.length"
                    :model-value="l.periodDays"
                    as="select"
                    size="s"
                    class="w-44"
                    aria-label="Laufzeit"
                    data-testid="shop-cart-term"
                    @update:model-value="v => add(l.productId, Number(v))"
                  >
                    <option
                      v-for="t in l.terms"
                      :key="t.days"
                      :value="t.days"
                    >
                      {{ t.days }} Tage · {{ num(t.price) }}
                    </option>
                  </EuInput>
                  <button
                    type="button"
                    class="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-ink-muted underline"
                    @click="remove(l.productId)"
                  >
                    entfernen
                  </button>
                </div>
                <span
                  v-if="l.error"
                  class="text-[12px] text-danger-text"
                  data-testid="shop-cart-line-error"
                >{{ l.error }}</span>
              </li>
            </ul>
            <div class="flex flex-col gap-2 px-5 py-3 text-[13px]">
              <form
                v-if="couponsOn && cart.lines.length"
                class="flex flex-col gap-1.5 border-b border-line pb-3"
                data-testid="shop-coupon"
                @submit.prevent="applyCoupon"
              >
                <div
                  v-if="cart.coupon"
                  class="flex items-center justify-between gap-2"
                >
                  <span>Gutschein <b class="font-mono">{{ cart.coupon.code }}</b></span>
                  <span class="flex items-center gap-2">
                    <span
                      class="font-mono text-gold-text tabular-nums"
                      data-testid="shop-coupon-off"
                    >−{{ num(cart.coupon.off) }}</span>
                    <button
                      type="button"
                      class="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-ink-muted underline"
                      data-testid="shop-coupon-remove"
                      @click="dropCoupon"
                    >
                      entfernen
                    </button>
                  </span>
                </div>
                <div
                  v-else
                  class="flex gap-2"
                >
                  <EuInput
                    v-model="couponInput"
                    size="s"
                    class="flex-1 font-mono uppercase"
                    placeholder="Gutschein-Code"
                    :maxlength="40"
                    aria-label="Gutschein-Code"
                    data-testid="shop-coupon-input"
                  />
                  <EuButton
                    type="submit"
                    size="s"
                    :disabled="!couponInput.trim()"
                    data-testid="shop-coupon-apply"
                  >
                    Einlösen
                  </EuButton>
                </div>
                <span
                  v-if="cart.couponError"
                  class="text-[12px] text-danger-text"
                  data-testid="shop-coupon-error"
                >{{ cart.couponError }} <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-ink-muted underline"
                  @click="dropCoupon"
                >ohne Gutschein weiter</button></span>
              </form>
              <div
                v-if="cart.discount > 0"
                class="flex justify-between"
              >
                <span class="text-ink-muted">Du sparst</span><span
                  class="font-mono text-gold-text tabular-nums"
                  data-testid="shop-cart-discount"
                >{{ num(cart.discount) }} {{ cur }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-ink-muted">Summe</span><span
                  class="font-mono font-semibold tabular-nums"
                  data-testid="shop-cart-total"
                >{{ cart.total.toLocaleString('de-DE') }} {{ cur }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-ink-muted">Verfügbar</span><span class="font-mono tabular-nums">{{ cart.available.toLocaleString('de-DE') }} {{ cur }}</span>
              </div>
              <p
                v-for="(e, i) in cart.errors.filter(x => !x.includes('leer'))"
                :key="i"
                class="m-0 text-[12px] text-danger-text"
                data-testid="shop-cart-error"
              >
                {{ e }}
              </p>
              <EuButton
                variant="primary"
                :disabled="busy || !cart.ok"
                data-testid="shop-buy"
                @click="buy"
              >
                {{ confirmBuy ? `Jetzt für ${cart.total.toLocaleString('de-DE')} ${cur} kaufen` : 'Kaufen' }}
              </EuButton>
              <p
                v-if="confirmBuy"
                class="m-0 text-[12px] text-ink-muted"
              >
                Der ganze Warenkorb wird in einer Buchung gekauft. Noch einmal tippen zum Bestätigen.
              </p>
            </div>
          </EuCard>
        </div>
        <ShopDonations place="shop" />
      </template>
    </div>
  </PortalPage>
</template>

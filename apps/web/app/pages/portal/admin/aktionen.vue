<script setup lang="ts">
import { DISCOUNT_STATE_LABELS, discountText, productTypeLabel } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

/*
 * Adminpanel › Shop › Aktionen & Gutscheine (Punkteshop Paket 5, nur Superuser): Events (Rabatt-Zeitraum für Gruppen
 * von Produkten), Aktionen (begrenztes Angebot nach Stückzahl oder Zeit) und Gutscheine (Code im Warenkorb). Bei
 * mehreren Rabatten gilt der beste, nie unter dem Mindestpreis; ein Gutschein kommt im Warenkorb noch obendrauf.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Aktionen & Gutscheine · Shop · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/shop/discounts')
const cur = computed(() => data.value?.currency ?? 'Credits')

type Tab = 'events' | 'aktionen' | 'gutscheine'
const tabs: { key: Tab, label: string }[] = [
  { key: 'events', label: 'Events' },
  { key: 'aktionen', label: 'Aktionen' },
  { key: 'gutscheine', label: 'Gutscheine' },
]
const tab = ref<Tab>(tabs.some(t => t.key === route.query.reiter) ? route.query.reiter as Tab : 'events')
watch(tab, (t) => {
  editing.value = null
  void router.replace({ query: { ...route.query, reiter: t } })
})
const kind = computed(() => (tab.value === 'events' ? 'event' : tab.value === 'aktionen' ? 'offer' : 'coupon'))

const discounts = computed(() => (data.value?.discounts ?? []).filter(d => d.kind === kind.value))
const coupons = computed(() => data.value?.coupons ?? [])
const rows = computed(() => (kind.value === 'coupon' ? coupons.value : discounts.value))

/** null = Liste, 0 = neu, sonst die ID in Bearbeitung */
const editing = ref<number | null>(null)
const editItem = computed(() => (editing.value ? rows.value.find(r => r.id === editing.value) ?? null : null))
async function saved() {
  editing.value = null
  await refresh()
}

const STATE_CHIP: Record<string, 'ok' | 'pending' | 'reserve' | 'dim'> = { live: 'ok', planned: 'pending', soldout: 'reserve', off: 'dim', ended: 'dim' }
const productName = (id: number) => data.value?.products.find(p => p.id === id)?.name ?? `#${id}`
const tagName = (id: number) => data.value?.tags.find(t => t.id === id)?.name ?? '?'
const memberName = (id: number) => data.value?.members.find(m => m.id === id)?.callsign ?? `#${id}`
function targetText(r: { productIds: number[], tagIds: number[], types: string[] }) {
  const parts: string[] = []
  if (r.productIds.length) parts.push(r.productIds.map(productName).join(', '))
  if (r.types.length) parts.push(r.types.map(productTypeLabel).join(' / '))
  if (r.tagIds.length) parts.push(`Tag ${r.tagIds.map(tagName).join(' / ')}`)
  return parts.length ? parts.join(' · ') : 'alle Produkte'
}
function periodText(r: { startsAt: string | null, endsAt: string | null }) {
  if (r.startsAt && r.endsAt) return `${fmtWhen(r.startsAt)} bis ${fmtWhen(r.endsAt)}`
  if (r.endsAt) return `bis ${fmtWhen(r.endsAt)}`
  if (r.startsAt) return `ab ${fmtWhen(r.startsAt)}`
  return 'ohne Zeitraum'
}
const valueText = (r: { mode: string, value: number }) => (r.mode === 'fixed' ? `−${r.value.toLocaleString('de-DE')} ${cur.value}` : discountText({ kind: 'event', mode: r.mode as 'pct' | 'price', value: r.value }, cur.value))

const busy = ref<string | null>(null)
const askDelete = ref<number | null>(null)
async function remove(id: number) {
  busy.value = `del${id}`
  try {
    await $fetch(kind.value === 'coupon' ? `/api/admin/shop/coupons/${id}` : `/api/admin/shop/discounts/${id}`, { method: 'DELETE' })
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
const openRedemptions = ref<number | null>(null)

const INTRO: Record<Tab, string> = {
  events: 'Ein Event senkt die Preise für einen Zeitraum, z. B. „Weihnachten: 20 % auf alle Uniformen“. Gelten mehrere Events oder Aktionen, zahlt das Mitglied den niedrigsten Preis, nie weniger als den Mindestpreis eines Produkts. Events gelten auch beim Verlängern von Abos und für individuelle Items.',
  aktionen: 'Eine Aktion ist ein begrenztes Angebot für einzelne Produkte: Sonderpreis oder Prozent, optional mit Stückzahl und Zeitraum. Ist die Stückzahl verkauft, gilt wieder der normale Preis.',
  gutscheine: 'Ein Gutschein ist ein Code, den das Mitglied im Warenkorb eingibt. Er kommt zu Events und Aktionen dazu, je Kauf gilt ein Gutschein. Ein fester Betrag wird auf die teuersten Produkte zuerst verteilt.',
}
</script>

<template>
  <PortalPage title="Aktionen & Gutscheine">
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
          label="Aktionen & Gutscheine"
          testid-prefix="discounts-tab-"
        />
        <ShopDiscountForm
          v-if="editing !== null"
          :key="`${kind}-${editing}`"
          :kind="kind"
          :item="editItem"
          :products="data.products"
          :tags="data.tags"
          :members="data.members"
          :currency="cur"
          @saved="saved"
          @cancel="editing = null"
        />
        <template v-else>
          <div class="flex flex-wrap items-start gap-4">
            <p class="m-0 max-w-225 flex-1 text-[14px] leading-normal text-ink-soft">
              {{ INTRO[tab] }}
            </p>
            <EuButton
              variant="primary"
              data-testid="discount-new"
              @click="editing = 0"
            >
              {{ tab === 'events' ? 'Neues Event' : tab === 'aktionen' ? 'Neue Aktion' : 'Neuer Gutschein' }}
            </EuButton>
          </div>
          <EuCard data-testid="discount-list">
            <p
              v-if="!rows.length"
              class="m-0 px-5 py-4 text-[14px] text-ink-muted"
            >
              {{ tab === 'events' ? 'Noch keine Events.' : tab === 'aktionen' ? 'Noch keine Aktionen.' : 'Noch keine Gutscheine.' }}
            </p>
            <section
              v-for="r in rows"
              :key="r.id"
              class="flex flex-col gap-2 border-b border-line px-5 py-3 last:border-b-0"
              data-testid="discount-row"
            >
              <div class="flex flex-wrap items-center gap-2.5">
                <b
                  v-if="'code' in r"
                  class="font-mono text-[15px] text-ink"
                >{{ r.code }}</b>
                <b
                  v-if="r.title"
                  :class="'code' in r ? 'text-[13px] font-normal text-ink-muted' : 'text-[15px] text-ink'"
                >{{ r.title }}</b>
                <EuChip
                  size="s"
                  :variant="STATE_CHIP[r.state] ?? 'dim'"
                  data-testid="discount-state"
                >
                  {{ DISCOUNT_STATE_LABELS[r.state] }}
                </EuChip>
                <span class="font-mono text-[14px] text-accent-text">{{ valueText(r) }}</span>
                <span class="ml-auto flex gap-1.5">
                  <EuButton
                    size="s"
                    variant="ghost"
                    data-testid="discount-edit"
                    @click="editing = r.id"
                  >
                    Bearbeiten
                  </EuButton>
                  <EuButton
                    v-if="askDelete !== r.id"
                    size="s"
                    variant="ghost"
                    data-testid="discount-delete"
                    @click="askDelete = r.id"
                  >
                    Löschen
                  </EuButton>
                  <template v-else>
                    <EuButton
                      size="s"
                      variant="danger"
                      :disabled="!!busy"
                      data-testid="discount-delete-confirm"
                      @click="remove(r.id)"
                    >
                      Wirklich löschen
                    </EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      @click="askDelete = null"
                    >
                      Nein
                    </EuButton>
                  </template>
                </span>
              </div>
              <div class="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
                <span>{{ periodText(r) }}</span>
                <span>gilt für {{ targetText(r) }}</span>
                <span v-if="'stock' in r && r.stock != null">{{ r.sold }} von {{ r.stock }} verkauft</span>
                <span v-else-if="'sold' in r && r.sold">{{ r.sold }} verkauft</span>
                <template v-if="'code' in r">
                  <span>{{ r.used }}{{ r.maxTotal != null ? ` von ${r.maxTotal}` : '' }} eingelöst</span>
                  <span v-if="r.maxPerMember != null">je Mitglied {{ r.maxPerMember }}×</span>
                  <span v-if="r.memberIds.length">nur für {{ r.memberIds.map(memberName).join(', ') }}</span>
                  <button
                    v-if="r.redemptions.length"
                    type="button"
                    class="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-accent-text"
                    data-testid="coupon-redemptions-toggle"
                    @click="openRedemptions = openRedemptions === r.id ? null : r.id"
                  >
                    {{ openRedemptions === r.id ? 'Einlösungen ausblenden' : 'Einlösungen zeigen' }}
                  </button>
                </template>
              </div>
              <ul
                v-if="'code' in r && openRedemptions === r.id"
                class="m-0 flex list-none flex-col gap-1 border-l-2 border-line py-1 pl-3"
                data-testid="coupon-redemptions"
              >
                <li
                  v-for="x in r.redemptions"
                  :key="x.id"
                  class="flex flex-wrap gap-3 text-[12px] text-ink-soft"
                >
                  <span>{{ fmtWhen(x.at) }}</span>
                  <span>{{ x.callsign }}</span>
                  <span class="font-mono">−{{ x.amount.toLocaleString('de-DE') }} {{ cur }}</span>
                </li>
              </ul>
            </section>
          </EuCard>
        </template>
      </template>
    </div>
  </PortalPage>
</template>

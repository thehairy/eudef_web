<script setup lang="ts">
import { apiError, fmtWhen } from '~/utils/format'

/*
 * Adminpanel › Shop › Marktplatz (Punkteshop Paket 6). Freigaben und Angebote: „Dienstleistungen verwalten“ gibt
 * Angebote von Mitgliedern frei oder lehnt sie mit Begründung ab (auch freigegebene lassen sich so sperren).
 * Aufträge: alle Marktplatz-Aufträge mit verwahrtem Betrag; Streit klärt, wer laut Einstellung darf (Standard „Käufe
 * bestätigen und erstatten“), nie die Beteiligten. Einstellungen (Gebühr, Höchstpreis, Regeln, Streitklärung): Superuser.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Marktplatz · Shop · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/shop/market')
const cur = computed(() => data.value?.currency ?? 'Credits')
const num = (n: number) => n.toLocaleString('de-DE')

const CLOSED = ['done', 'rejected', 'cancelled']
type Tab = 'freigaben' | 'angebote' | 'auftraege' | 'einstellungen'
const pending = computed(() => (data.value?.offers ?? []).filter(o => o.marketStatus === 'pending'))
const disputes = computed(() => (data.value?.requests ?? []).filter(r => r.dispute && !CLOSED.includes(r.status)))
const tabs = computed(() => [
  { key: 'freigaben' as const, label: `Freigaben${pending.value.length ? ` (${pending.value.length})` : ''}` },
  { key: 'angebote' as const, label: 'Angebote' },
  { key: 'auftraege' as const, label: `Aufträge${disputes.value.length ? ` · ${disputes.value.length} Streit` : ''}` },
  ...(data.value?.canSettings ? [{ key: 'einstellungen' as const, label: 'Einstellungen' }] : []),
])
const tab = ref<Tab>(['freigaben', 'angebote', 'auftraege', 'einstellungen'].includes(String(route.query.reiter)) ? route.query.reiter as Tab : route.query.anfrage ? 'auftraege' : 'freigaben')
watch(tab, t => void router.replace({ query: { ...route.query, reiter: t, anfrage: t === 'auftraege' ? route.query.anfrage : undefined } }))

const OFFER_CHIP: Record<string, 'ok' | 'pending' | 'danger'> = { pending: 'pending', approved: 'ok', rejected: 'danger' }
const REQ_CHIP: Record<string, 'ok' | 'pending' | 'reserve' | 'dim' | 'danger' | 'gold'> = {
  open: 'pending', planning: 'reserve', working: 'reserve', prerelease: 'gold', done: 'ok', rejected: 'danger', cancelled: 'dim',
}

/* ------------------------------------------------------------------ Freigeben / Ablehnen */
const notes = reactive<Record<number, string>>({})
const rejecting = ref<number | null>(null)
const busy = ref<string | null>(null)
async function review(id: number, approve: boolean) {
  busy.value = `${approve ? 'a' : 'r'}${id}`
  try {
    await $fetch(`/api/admin/shop/market/offers/${id}/review`, { method: 'POST', body: { approve, note: notes[id] ?? '' } })
    toast.add({ title: approve ? 'Freigegeben.' : 'Abgelehnt.', color: 'success' })
    rejecting.value = null
    notes[id] = ''
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}

/* ------------------------------------------------------------------ Aufträge */
const onlyDisputes = ref(false)
const hideClosed = ref(true)
const selected = ref<number | null>(Number(route.query.anfrage) || null)
watch(selected, id => void router.replace({ query: { ...route.query, anfrage: id ?? undefined } }))
const requests = computed(() => (data.value?.requests ?? []).filter(r => (!onlyDisputes.value || (r.dispute && !CLOSED.includes(r.status)))
  && (!hideClosed.value || !CLOSED.includes(r.status) || r.id === selected.value)))

/* ------------------------------------------------------------------ Einstellungen */
const sf = reactive({ marketFeePct: '10', marketMaxPrice: '1000', marketRules: '', marketMediator: 'shop.purchases' })
watch(() => data.value?.settings, (v) => {
  if (!v) return
  Object.assign(sf, { marketFeePct: String(v.marketFeePct), marketMaxPrice: String(v.marketMaxPrice), marketRules: v.marketRules, marketMediator: v.marketMediator })
}, { immediate: true })
async function saveSettings() {
  busy.value = 'settings'
  try {
    await $fetch('/api/admin/shop/settings', {
      method: 'PATCH',
      body: {
        marketFeePct: Math.min(100, Math.max(0, Math.trunc(Number(sf.marketFeePct) || 0))),
        marketMaxPrice: Math.max(1, Math.trunc(Number(sf.marketMaxPrice) || 0)),
        marketRules: sf.marketRules,
        marketMediator: sf.marketMediator,
      },
    })
    toast.add({ title: 'Gespeichert.', color: 'success' })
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
  <PortalPage title="Marktplatz">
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
          label="Marktplatz"
          testid-prefix="market-admin-tab-"
        />
        <div
          class="grid gap-3 min-[700px]:grid-cols-3"
          data-testid="market-totals"
        >
          <EuCard class="px-5 py-3">
            <EuLabel>VERWAHRT</EuLabel>
            <div
              class="font-mono text-[20px] text-ink tabular-nums"
              data-testid="market-escrow"
            >
              {{ num(data.escrow) }} {{ cur }}
            </div>
            <p class="m-0 text-[12px] text-ink-muted">
              bezahlt, aber noch nicht abgeschlossen
            </p>
          </EuCard>
          <EuCard class="px-5 py-3">
            <EuLabel>AUSGEZAHLT</EuLabel>
            <div class="font-mono text-[20px] text-ink tabular-nums">
              {{ num(data.payouts) }} {{ cur }}
            </div>
            <p class="m-0 text-[12px] text-ink-muted">
              an Anbieter, nach Gebühr
            </p>
          </EuCard>
          <EuCard class="px-5 py-3">
            <EuLabel>GEBÜHREN</EuLabel>
            <div class="font-mono text-[20px] text-ink tabular-nums">
              {{ num(data.fees) }} {{ cur }}
            </div>
            <p class="m-0 text-[12px] text-ink-muted">
              {{ data.settings.marketFeePct }} %, verlassen den Umlauf
            </p>
          </EuCard>
        </div>

        <!-- Freigaben und Angebote -->
        <EuCard
          v-if="tab === 'freigaben' || tab === 'angebote'"
          data-testid="market-admin-offers"
        >
          <EuCardHead>
            <EuLabel>{{ tab === 'freigaben' ? 'WARTEN AUF FREIGABE' : 'ALLE ANGEBOTE' }}</EuLabel>
          </EuCardHead>
          <p
            v-if="!(tab === 'freigaben' ? pending : data.offers).length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            {{ tab === 'freigaben' ? 'Nichts zu prüfen.' : 'Noch keine Angebote.' }}
          </p>
          <section
            v-for="o in (tab === 'freigaben' ? pending : data.offers)"
            :key="o.id"
            class="flex flex-col gap-1.5 border-b border-line px-5 py-3 last:border-b-0"
            data-testid="market-admin-offer"
          >
            <div class="flex flex-wrap items-center gap-2.5">
              <b class="text-[15px] text-ink">{{ o.name }}</b>
              <span class="text-[13px] text-ink-muted">von {{ o.seller?.callsign ?? 'gelöscht' }}</span>
              <span class="font-mono text-[13px] text-accent-text tabular-nums">{{ num(o.price) }} {{ cur }} VHB</span>
              <EuChip
                size="s"
                :variant="OFFER_CHIP[o.marketStatus] ?? 'muted'"
              >
                {{ o.marketStatusLabel }}
              </EuChip>
              <EuChip
                v-if="!o.active"
                size="s"
                variant="dim"
              >
                Pausiert
              </EuChip>
              <span class="ml-auto text-[12px] text-ink-muted">{{ fmtWhen(o.updatedAt) }}</span>
            </div>
            <p class="m-0 whitespace-pre-line text-[13px] text-ink-soft">
              {{ o.description }}
            </p>
            <p class="m-0 text-[12px] text-ink-muted">
              Storno in Planung: {{ o.refundPct }} % zurück · {{ o.requests.open }} laufend, {{ o.requests.total }} insgesamt
              <template v-if="o.reviewedBy">
                · zuletzt geprüft von {{ o.reviewedBy }}{{ o.marketNote ? `: ${o.marketNote}` : '' }}
              </template>
            </p>
            <div
              v-if="data.canReview"
              class="flex flex-wrap items-start gap-2"
            >
              <EuButton
                v-if="o.marketStatus !== 'approved'"
                size="s"
                variant="primary"
                :disabled="busy === `a${o.id}`"
                data-testid="market-approve"
                @click="review(o.id, true)"
              >
                Freigeben
              </EuButton>
              <template v-if="o.marketStatus !== 'rejected'">
                <EuButton
                  v-if="rejecting !== o.id"
                  size="s"
                  variant="ghost"
                  class="text-danger-text"
                  data-testid="market-reject"
                  @click="rejecting = o.id"
                >
                  {{ o.marketStatus === 'approved' ? 'Sperren' : 'Ablehnen' }}
                </EuButton>
                <template v-else>
                  <EuInput
                    v-model="notes[o.id]"
                    placeholder="Begründung für den Anbieter"
                    class="min-w-64 flex-1"
                    data-testid="market-reject-note"
                  />
                  <EuButton
                    size="s"
                    variant="danger"
                    :disabled="busy === `r${o.id}` || (notes[o.id] ?? '').trim().length < 3"
                    data-testid="market-reject-confirm"
                    @click="review(o.id, false)"
                  >
                    {{ o.marketStatus === 'approved' ? 'Sperren' : 'Ablehnen' }}
                  </EuButton>
                </template>
              </template>
            </div>
          </section>
        </EuCard>

        <!-- Aufträge -->
        <template v-else-if="tab === 'auftraege'">
          <div class="flex flex-wrap items-center gap-4">
            <EuCheckLabel
              v-model="onlyDisputes"
              data-testid="market-only-disputes"
            >
              Nur Streitfälle
            </EuCheckLabel>
            <EuCheckLabel v-model="hideClosed">
              Erledigtes ausblenden
            </EuCheckLabel>
            <span class="text-[12px] text-ink-muted">Streit klärt: {{ data.mediatorLabel }}{{ data.canMediate ? ' (du)' : '' }}</span>
          </div>
          <div class="grid items-start gap-5 min-[1100px]:grid-cols-[380px_1fr]">
            <div class="flex flex-col gap-2">
              <p
                v-if="!requests.length"
                class="m-0 text-[14px] text-ink-muted"
              >
                Keine Aufträge.
              </p>
              <button
                v-for="x in requests"
                :key="x.id"
                type="button"
                class="flex cursor-pointer flex-col gap-1 rounded-md border bg-surface-100 px-4 py-3 text-left text-ink"
                :class="selected === x.id ? 'border-accent' : 'border-line'"
                :aria-current="selected === x.id"
                data-testid="market-request-row"
                @click="selected = selected === x.id ? null : x.id"
              >
                <div class="flex items-start justify-between gap-2">
                  <span class="text-[14px] font-semibold">{{ x.title }}</span>
                  <EuChip
                    size="s"
                    :variant="x.dispute && !CLOSED.includes(x.status) ? 'danger' : REQ_CHIP[x.status] ?? 'muted'"
                    class="shrink-0"
                  >
                    {{ x.statusLabel }}
                  </EuChip>
                </div>
                <div class="text-[12px] text-ink-muted">
                  {{ x.productName }} · {{ x.buyer.callsign }} → {{ x.provider?.callsign ?? 'gelöscht' }}
                </div>
                <div class="flex flex-wrap gap-x-3 font-mono text-[12px] text-ink-soft tabular-nums">
                  <span v-if="x.paid">bezahlt {{ num(x.paid) }}</span>
                  <span v-if="x.escrow">verwahrt {{ num(x.escrow) }}</span>
                  <span v-if="x.payout">ausgezahlt {{ num(x.payout) }}</span>
                  <span v-if="x.refunded">zurück {{ num(x.refunded) }}</span>
                </div>
              </button>
            </div>
            <ShopRequestThread
              v-if="selected"
              :id="selected"
              :key="selected"
              role="mediator"
              @changed="refresh()"
            />
            <p
              v-else-if="requests.length"
              class="m-0 hidden text-[14px] text-ink-muted min-[1100px]:block"
            >
              Auftrag links auswählen.
            </p>
          </div>
        </template>

        <!-- Einstellungen -->
        <EuCard
          v-else-if="tab === 'einstellungen' && data.canSettings"
          data-testid="market-settings"
        >
          <EuCardHead><EuLabel>EINSTELLUNGEN</EuLabel></EuCardHead>
          <form
            class="flex flex-col gap-4 px-5 py-4"
            @submit.prevent="saveSettings"
          >
            <div class="flex flex-wrap items-start gap-3">
              <EuField
                label="Marktplatzgebühr (%)"
                class="w-52"
              >
                <EuInput
                  v-model="sf.marketFeePct"
                  inputmode="numeric"
                  data-testid="market-fee"
                />
              </EuField>
              <EuField
                :label="`Höchstpreis (${cur})`"
                class="w-52"
              >
                <EuInput
                  v-model="sf.marketMaxPrice"
                  inputmode="numeric"
                  data-testid="market-max"
                />
              </EuField>
              <EuField
                label="Streit klärt"
                class="w-72"
              >
                <EuInput
                  v-model="sf.marketMediator"
                  as="select"
                  data-testid="market-mediator"
                >
                  <option
                    v-for="m in data.mediators"
                    :key="m.key"
                    :value="m.key"
                  >
                    {{ m.label }}
                  </option>
                </EuInput>
              </EuField>
            </div>
            <EuField label="Was angeboten werden darf (sehen Anbieter und Prüfer)">
              <EuInput
                v-model="sf.marketRules"
                as="textarea"
                rows="3"
                :maxlength="2000"
                data-testid="market-rules-input"
              />
            </EuField>
            <p class="m-0 text-[12px] text-ink-muted">
              Die Gebühr gilt für neue Aufträge (Stand beim Anfragen) und fällt nur auf den Teil, den der Anbieter bekommt. Der
              Höchstpreis gilt für Angebote und für jeden Preis, den ein Anbieter vorschlägt.
            </p>
            <EuButton
              type="submit"
              size="s"
              variant="primary"
              class="self-start"
              :disabled="busy === 'settings'"
              data-testid="market-settings-save"
            >
              Speichern
            </EuButton>
          </form>
        </EuCard>
      </template>
    </div>
  </PortalPage>
</template>

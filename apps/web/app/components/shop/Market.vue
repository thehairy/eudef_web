<script setup lang="ts">
import { apiError, fmtWhen } from '~/utils/format'

/*
 * 08.1 Meine Bibliothek › Marktplatz (Punkteshop Paket 6, Schalter shop.market). Angebote: eigene Dienstleistungen
 * einstellen (Recht „Auf dem Marktplatz anbieten“), ändern, pausieren, löschen; jedes erscheint erst nach Freigabe.
 * Aufträge: Anfragen an mich als Anbieter, mit Treuhand und Streit (gleicher Ablauf wie Dienstleistungen).
 */
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { data, refresh, error } = await useFetch('/api/shop/market/offers')
const cur = computed(() => data.value?.currency ?? 'Credits')
const num = (n: number) => n.toLocaleString('de-DE')

type Sub = 'angebote' | 'auftraege'
const sub = ref<Sub>(route.query.anfrage || route.query.teil === 'auftraege' ? 'auftraege' : 'angebote')
watch(sub, s => void router.replace({ query: { ...route.query, teil: s, anfrage: s === 'auftraege' ? route.query.anfrage : undefined } }))
const subs = [{ key: 'angebote' as const, label: 'Meine Angebote' }, { key: 'auftraege' as const, label: 'Aufträge an mich' }]

const CHIP: Record<string, 'ok' | 'pending' | 'danger'> = { pending: 'pending', approved: 'ok', rejected: 'danger' }

/* Formular: neu (id null) oder ändern */
const editing = ref<number | 'new' | null>(null)
const f = reactive({ name: '', description: '', price: '', refundPct: '50' })
function edit(o?: { id: number, name: string, description: string, price: number, refundPct: number }) {
  editing.value = o ? o.id : 'new'
  Object.assign(f, o ? { name: o.name, description: o.description, price: String(o.price), refundPct: String(o.refundPct) } : { name: '', description: '', price: '', refundPct: '50' })
}
const busy = ref(false)
async function save() {
  busy.value = true
  try {
    const body = { name: f.name, description: f.description, price: Math.trunc(Number(f.price) || 0), refundPct: Math.min(100, Math.max(0, Math.trunc(Number(f.refundPct) || 0))) }
    const res = editing.value === 'new'
      ? await $fetch('/api/shop/market/offers', { method: 'POST', body })
      : await $fetch(`/api/shop/market/offers/${editing.value}`, { method: 'PATCH', body })
    toast.add({ title: 'Gespeichert.', description: res.review ? 'Das Angebot erscheint, sobald es freigegeben ist.' : undefined, color: 'success' })
    editing.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
async function toggle(id: number, active: boolean) {
  try {
    await $fetch(`/api/shop/market/offers/${id}/active`, { method: 'POST', body: { active } })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
const removing = ref<number | null>(null)
async function remove(id: number) {
  try {
    await $fetch(`/api/shop/market/offers/${id}`, { method: 'DELETE' })
    toast.add({ title: 'Gelöscht.', color: 'success' })
    removing.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
</script>

<template>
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
        v-model="sub"
        :items="subs"
        label="Marktplatz"
        testid-prefix="market-tab-"
      />

      <template v-if="sub === 'angebote'">
        <EuCard data-testid="market-rules">
          <EuCardHead>
            <EuLabel>SO FUNKTIONIERT DER MARKTPLATZ</EuLabel>
          </EuCardHead>
          <div class="flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft">
            <p
              v-if="data.rules"
              class="m-0 whitespace-pre-line text-ink"
            >
              {{ data.rules }}
            </p>
            <ul class="m-0 flex flex-col gap-1 pl-4 text-ink-muted">
              <li>Jedes Angebot erscheint erst nach Freigabe, nach Änderungen an Inhalt oder Preis wieder.</li>
              <li>Du machst das erste Angebot, der Käufer stimmt zu oder verhandelt. Bezahlt wird bei der Einigung; das Portal verwahrt den Betrag bis zum Abschluss.</li>
              <li>Beim Abschluss bekommst du den Betrag abzüglich {{ data.feePct }} % Marktplatzgebühr. Höchstpreis je Angebot: {{ num(data.maxPrice) }} {{ cur }}.</li>
              <li>Storniert der Käufer in der Planung, bekommt er den Erstattungsanteil deines Angebots zurück, du den Rest; später bekommst du alles. Stornierst du, bekommt er alles zurück.</li>
            </ul>
          </div>
        </EuCard>

        <EuNotice
          v-if="!data.canOffer"
          variant="info"
          title="Noch kein Anbieter"
          data-testid="market-no-right"
        >
          Um Angebote einzustellen, brauchst du das Recht „Auf dem Marktplatz anbieten“.
        </EuNotice>

        <EuCard
          v-if="data.canOffer || data.offers.length"
          data-testid="market-offers"
        >
          <EuCardHead>
            <EuLabel>MEINE ANGEBOTE</EuLabel>
            <EuButton
              v-if="data.canOffer && editing !== 'new'"
              size="s"
              variant="primary"
              class="ml-auto"
              data-testid="market-new"
              @click="edit()"
            >
              Neues Angebot
            </EuButton>
          </EuCardHead>
          <form
            v-if="editing != null"
            class="flex flex-col gap-3 border-b border-line bg-bg-deep px-5 py-4"
            data-testid="market-form"
            @submit.prevent="save"
          >
            <EuField label="Name">
              <EuInput
                v-model="f.name"
                :maxlength="128"
                placeholder="z. B. Uniform-Reskin"
                data-testid="market-name"
              />
            </EuField>
            <EuField label="Beschreibung (was genau, wie lange ungefähr, was du vom Käufer brauchst)">
              <EuInput
                v-model="f.description"
                as="textarea"
                rows="4"
                :maxlength="4000"
                data-testid="market-description"
              />
            </EuField>
            <div class="flex flex-wrap items-start gap-3">
              <EuField
                :label="`Richtpreis (${cur}, VHB)`"
                class="w-52"
              >
                <EuInput
                  v-model="f.price"
                  inputmode="numeric"
                  data-testid="market-price"
                />
              </EuField>
              <EuField
                label="Erstattung bei Storno in Planung (%)"
                class="w-72"
              >
                <EuInput
                  v-model="f.refundPct"
                  inputmode="numeric"
                  data-testid="market-refund"
                />
              </EuField>
            </div>
            <div class="flex gap-2">
              <EuButton
                type="submit"
                size="s"
                variant="primary"
                :disabled="busy"
                data-testid="market-save"
              >
                {{ editing === 'new' ? 'Zur Freigabe einreichen' : 'Speichern' }}
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                @click="editing = null"
              >
                Abbrechen
              </EuButton>
            </div>
          </form>
          <p
            v-if="!data.offers.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            Noch keine Angebote.
          </p>
          <section
            v-for="o in data.offers"
            :key="o.id"
            class="flex flex-col gap-1.5 border-b border-line px-5 py-3 last:border-b-0"
            data-testid="market-offer"
          >
            <div class="flex flex-wrap items-center gap-2.5">
              <b class="text-[15px] text-ink">{{ o.name }}</b>
              <span class="font-mono text-[13px] text-accent-text tabular-nums">{{ num(o.price) }} {{ cur }} VHB</span>
              <EuChip
                size="s"
                :variant="CHIP[o.marketStatus] ?? 'muted'"
                data-testid="market-offer-status"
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
              <span class="text-[12px] text-ink-muted">{{ o.requests.open }} laufend · {{ o.requests.total }} insgesamt</span>
            </div>
            <p class="m-0 line-clamp-2 text-[13px] text-ink-soft">
              {{ o.description }}
            </p>
            <p
              v-if="o.marketNote"
              class="m-0 text-[12px]"
              :class="o.marketStatus === 'rejected' ? 'text-danger-text' : 'text-ink-muted'"
              data-testid="market-offer-note"
            >
              {{ o.reviewedBy }}: {{ o.marketNote }}
            </p>
            <p
              v-else-if="o.reviewedAt"
              class="m-0 text-[12px] text-ink-muted"
            >
              {{ o.marketStatus === 'approved' ? 'Freigegeben' : 'Geprüft' }} von {{ o.reviewedBy }} am {{ fmtWhen(o.reviewedAt) }}
            </p>
            <div class="flex flex-wrap gap-2">
              <EuButton
                size="s"
                variant="ghost"
                data-testid="market-offer-edit"
                @click="edit(o)"
              >
                Bearbeiten
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                data-testid="market-offer-toggle"
                @click="toggle(o.id, !o.active)"
              >
                {{ o.active ? 'Pausieren' : 'Wieder anbieten' }}
              </EuButton>
              <template v-if="!o.requests.total">
                <EuButton
                  v-if="removing !== o.id"
                  size="s"
                  variant="ghost"
                  class="text-danger-text"
                  @click="removing = o.id"
                >
                  Löschen
                </EuButton>
                <EuButton
                  v-else
                  size="s"
                  variant="danger"
                  @click="remove(o.id)"
                >
                  Wirklich löschen
                </EuButton>
              </template>
            </div>
          </section>
        </EuCard>
      </template>

      <ShopRequests
        v-else
        role="seller"
      />
    </template>
  </div>
</template>

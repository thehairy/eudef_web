<script setup lang="ts">
import { CLOSED_STATUSES, ITEM_STATUSES, PRODUCT_TYPES } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

/*
 * Bibliothek der gekauften Items: Stand, Ablauf, Sortieren und Filtern (Datum, Name, Status, Typ, Tag, Ablauf), Schalter
 * „Erledigtes ausblenden“ (Standard an). Für das Mitglied selbst mit Aktionen (Abo verlängern, automatische Verlängerung,
 * zurückgeben); in der Verwaltung (`admin`) mit Erstatten und – nur Superuser – ganz Entfernen.
 */
const props = defineProps<{ url: string, admin?: boolean, superuser?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
/* Mitglied und Verwaltung liefern dieselbe Form (libraryView) */
const { data, refresh, error } = await useFetch(() => props.url as '/api/shop/library')
const { refresh: refreshBalance } = useCredits()

const hideClosed = ref(true)
const status = ref('')
const type = ref('')
const tag = ref('')
const sort = ref<'date' | 'name' | 'status' | 'expires'>('date')
const tags = computed(() => [...new Set((data.value?.items ?? []).flatMap(i => i.tags))].sort((a, b) => a.localeCompare(b, 'de')))
const shown = computed(() => {
  const list = (data.value?.items ?? []).filter(i => (!hideClosed.value || !CLOSED_STATUSES.includes(i.status as never))
    && (!status.value || i.status === status.value) && (!type.value || i.type === type.value) && (!tag.value || i.tags.includes(tag.value)))
  const order = ITEM_STATUSES.map(s => s.key as string)
  return [...list].sort((a, b) => {
    if (sort.value === 'name') return a.name.localeCompare(b.name, 'de')
    if (sort.value === 'status') return order.indexOf(a.status) - order.indexOf(b.status)
    if (sort.value === 'expires') return (a.expiresAt ?? '9999').localeCompare(b.expiresAt ?? '9999')
    return b.boughtAt.localeCompare(a.boughtAt)
  })
})
const CHIP: Record<string, 'ok' | 'pending' | 'reserve' | 'muted' | 'dim' | 'danger'> = {
  active: 'ok', pending: 'pending', paused: 'reserve', expired: 'dim', returned: 'dim', removed: 'danger', rejected: 'danger', unavailable: 'dim',
}
const cur = computed(() => data.value?.currency ?? 'Credits')

const busy = ref<string | null>(null)
async function act(key: string, fn: () => Promise<unknown>, ok: string) {
  busy.value = key
  try {
    await fn()
    toast.add({ title: ok, color: 'success' })
    await Promise.all([refresh(), refreshBalance()])
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
const confirmReturn = ref<number | null>(null)
function giveBack(id: number) {
  if (confirmReturn.value !== id) {
    confirmReturn.value = id
    return
  }
  confirmReturn.value = null
  void act(`ret${id}`, () => $fetch(`/api/shop/items/${id}/return`, { method: 'POST' }), 'Zurückgegeben.')
}
const adminForm = reactive<{ id: number | null, mode: 'refund' | 'remove', amount: string, reason: string }>({ id: null, mode: 'refund', amount: '', reason: '' })
function startAdmin(id: number, mode: 'refund' | 'remove', max: number) {
  Object.assign(adminForm, { id, mode, amount: String(max), reason: '' })
}
function submitAdmin() {
  const id = adminForm.id!
  void act(`adm${id}`, () => $fetch(`/api/admin/shop/items/${id}/${adminForm.mode}`, { method: 'POST', body: { amount: Math.trunc(Number(adminForm.amount) || 0), reason: adminForm.reason } }), adminForm.mode === 'refund' ? 'Erstattet.' : 'Entfernt.')
    .then(() => {
      adminForm.id = null
    })
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Nicht geladen"
    >
      {{ error.message }}
    </EuNotice>
    <template v-else-if="data">
      <div class="flex flex-wrap items-end gap-3">
        <EuField
          label="Status"
          class="w-48"
        >
          <EuInput
            v-model="status"
            as="select"
            data-testid="library-status"
          >
            <option value="">
              Alle
            </option>
            <option
              v-for="s in ITEM_STATUSES"
              :key="s.key"
              :value="s.key"
            >
              {{ s.label }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          label="Typ"
          class="w-40"
        >
          <EuInput
            v-model="type"
            as="select"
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
          v-if="tags.length"
          label="Tag"
          class="w-40"
        >
          <EuInput
            v-model="tag"
            as="select"
          >
            <option value="">
              Alle
            </option>
            <option
              v-for="t in tags"
              :key="t"
              :value="t"
            >
              {{ t }}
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
            data-testid="library-sort"
          >
            <option value="date">
              Neueste zuerst
            </option>
            <option value="name">
              Name
            </option>
            <option value="status">
              Status
            </option>
            <option value="expires">
              Ablauf
            </option>
          </EuInput>
        </EuField>
        <EuCheckLabel
          v-model="hideClosed"
          class="pb-2.5"
          data-testid="library-hide-closed"
        >
          Erledigtes ausblenden
        </EuCheckLabel>
      </div>

      <EuCard>
        <p
          v-if="!shown.length"
          class="m-0 p-5 text-[14px] text-ink-muted"
          data-testid="library-empty"
        >
          {{ data.items.length ? 'Nichts passt zum Filter.' : 'Noch keine Käufe.' }}
          <NuxtLink
            v-if="!admin && !data.items.length"
            to="/portal/shop"
            class="underline"
          >Zum Shop</NuxtLink>
        </p>
        <ul
          v-else
          class="m-0 flex list-none flex-col p-0"
        >
          <li
            v-for="i in shown"
            :key="i.id"
            class="flex flex-col gap-2 border-t border-line px-5 py-3.5 first:border-t-0"
            data-testid="library-item"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-semibold">{{ i.name }}</span>
                  <EuChip
                    size="s"
                    :variant="CHIP[i.status] ?? 'muted'"
                    data-testid="library-item-status"
                  >
                    {{ i.statusLabel }}
                  </EuChip>
                  <EuChip
                    v-if="i.disabledAt"
                    size="s"
                    variant="danger"
                    :title="i.disabledNote"
                    data-testid="library-item-disabled"
                  >
                    Deaktiviert
                  </EuChip>
                  <EuChip
                    size="s"
                    variant="dim"
                  >
                    {{ i.typeLabel }}
                  </EuChip>
                  <EuChip
                    v-if="i.trial"
                    size="s"
                    variant="gold"
                  >
                    Testphase
                  </EuChip>
                </div>
                <div class="mt-1 text-[12px] text-ink-muted">
                  <template v-if="i.giftFrom">
                    <span data-testid="library-gift-from">Geschenk von {{ i.giftFrom }}</span>, {{ fmtWhen(i.boughtAt) }}
                  </template>
                  <template v-else-if="i.grantedBy">
                    <span data-testid="library-granted-by">Vergeben von {{ i.grantedBy }}</span>, {{ fmtWhen(i.boughtAt) }}<template v-if="i.grantNote">
                      · {{ i.grantNote }}
                    </template>
                  </template>
                  <template v-else>
                    Gekauft {{ fmtWhen(i.boughtAt) }} · {{ i.price.toLocaleString('de-DE') }} {{ cur }}<template v-if="i.discountNote">
                      ({{ i.discountNote }})
                    </template>
                  </template>
                  <template v-if="i.refunded">
                    · {{ i.refunded.toLocaleString('de-DE') }} erstattet
                  </template>
                  <template v-if="i.status === 'pending' && i.confirmBy">
                    · Bestätigung bis {{ fmtWhen(i.confirmBy) }}
                  </template>
                  <template v-if="i.expiresAt && ['active', 'paused'].includes(i.status)">
                    · {{ i.status === 'paused' ? 'pausiert seit Ablauf' : i.autoRenew ? 'verlängert sich am' : 'läuft ab am' }} {{ fmtWhen(i.expiresAt) }}
                  </template>
                  <template v-if="i.endedAt && !['active', 'paused', 'pending'].includes(i.status)">
                    · beendet {{ fmtWhen(i.endedAt) }}
                  </template>
                </div>
                <div
                  v-if="i.disabledAt"
                  class="mt-0.5 text-[12px] text-danger-text"
                >
                  Deaktiviert seit {{ fmtWhen(i.disabledAt) }}, nicht im Arsenal<template v-if="i.disabledNote">
                    : {{ i.disabledNote }}
                  </template>
                </div>
                <div class="mt-0.5 font-mono text-[11px] text-ink-dim">
                  {{ i.classNames.join(', ') }}<span
                    v-if="i.scopeText"
                    class="font-sans"
                    data-testid="library-item-scope"
                  > · im Arsenal {{ i.scopeText }}</span>
                </div>
              </div>
              <div
                v-if="!admin"
                class="flex flex-wrap items-center gap-2"
              >
                <EuCheckLabel
                  v-if="i.canToggle"
                  :model-value="i.autoRenew"
                  data-testid="library-autorenew"
                  @update:model-value="v => act(`ar${i.id}`, () => $fetch(`/api/shop/items/${i.id}/auto-renew`, { method: 'POST', body: { on: v } }), v ? 'Automatische Verlängerung an.' : 'Automatische Verlängerung aus.')"
                >
                  automatisch verlängern
                </EuCheckLabel>
                <EuButton
                  v-if="i.canRenew"
                  size="s"
                  :disabled="!!busy"
                  data-testid="library-renew"
                  @click="act(`rn${i.id}`, () => $fetch(`/api/shop/items/${i.id}/renew`, { method: 'POST' }), 'Verlängert.')"
                >
                  {{ i.status === 'active' ? 'Jetzt verlängern' : 'Fortsetzen' }} ({{ i.renewPrice?.toLocaleString('de-DE') }})
                </EuButton>
                <EuButton
                  v-if="i.returnRefund !== null"
                  size="s"
                  variant="ghost"
                  :disabled="!!busy"
                  data-testid="library-return"
                  @click="giveBack(i.id)"
                >
                  {{ confirmReturn === i.id ? `Wirklich zurückgeben (+${i.returnRefund})?` : 'Zurückgeben' }}
                </EuButton>
              </div>
              <div
                v-else-if="['active', 'paused', 'expired', 'pending'].includes(i.status)"
                class="flex flex-wrap gap-2"
              >
                <EuButton
                  v-if="i.status !== 'pending'"
                  size="s"
                  data-testid="library-admin-refund"
                  @click="startAdmin(i.id, 'refund', i.price - i.refunded)"
                >
                  Erstatten
                </EuButton>
                <EuButton
                  v-if="superuser"
                  size="s"
                  variant="danger"
                  data-testid="library-admin-remove"
                  @click="startAdmin(i.id, 'remove', 0)"
                >
                  Ganz entfernen
                </EuButton>
              </div>
            </div>
            <form
              v-if="admin && adminForm.id === i.id"
              class="flex flex-wrap items-end gap-3 rounded-md border border-line bg-surface-100 px-3 py-2.5"
              @submit.prevent="submitAdmin"
            >
              <EuField
                :label="`Erstattung (höchstens ${i.price - i.refunded})`"
                class="w-48"
              >
                <EuInput
                  v-model="adminForm.amount"
                  inputmode="numeric"
                  data-testid="library-admin-amount"
                />
              </EuField>
              <EuField
                label="Grund (Pflicht, steht im Kaufprotokoll)"
                class="min-w-64 flex-1"
              >
                <EuInput
                  v-model="adminForm.reason"
                  maxlength="512"
                  data-testid="library-admin-reason"
                />
              </EuField>
              <EuButton
                type="submit"
                :variant="adminForm.mode === 'remove' ? 'danger' : 'primary'"
                :disabled="!!busy || adminForm.reason.trim().length < 3"
                data-testid="library-admin-submit"
              >
                {{ adminForm.mode === 'remove' ? 'Entfernen' : 'Erstatten' }}
              </EuButton>
              <EuButton
                variant="ghost"
                @click="adminForm.id = null"
              >
                Abbrechen
              </EuButton>
            </form>
          </li>
        </ul>
      </EuCard>
    </template>
  </div>
</template>

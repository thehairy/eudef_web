<script setup lang="ts">
import { ITEM_STATUSES, productTypeLabel } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

/*
 * Adminpanel › Shop › Käufe (Punkteshop Paket 3, Recht „Käufe bestätigen und erstatten“): offene Käufe bestätigen oder
 * mit Begründung ablehnen, alle Käufe mit Filtern, Bibliothek eines Mitglieds (Erstatten; ganz Entfernen nur Superuser)
 * und das Kaufprotokoll, das niemand löschen kann.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Käufe · Shop · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { me } = useAuth()
const isSuperuser = computed(() => !!(me.value && me.value.state === 'member' && me.value.member?.isSuperuser))

type Tab = 'offen' | 'alle' | 'bibliothek' | 'protokoll'
const tabs: { key: Tab, label: string }[] = [
  { key: 'offen', label: 'Offen' },
  { key: 'alle', label: 'Alle Käufe' },
  { key: 'bibliothek', label: 'Bibliothek' },
  { key: 'protokoll', label: 'Protokoll' },
]
const tab = ref<Tab>(tabs.some(t => t.key === route.query.reiter) ? route.query.reiter as Tab : 'offen')
watch(tab, t => void router.replace({ query: { ...route.query, reiter: t } }))

const status = ref<string>('')
const member = ref<string>('')
const page = ref(1)
const query = computed(() => ({
  status: tab.value === 'offen' ? 'open' : status.value || undefined,
  member: member.value ? Number(member.value) : undefined,
  page: tab.value === 'offen' ? 1 : page.value,
}))
watch([status, member], () => {
  page.value = 1
})
const { data, refresh, error } = await useFetch('/api/admin/shop/purchases', { query })
const cur = computed(() => data.value?.currency ?? 'Credits')
const pages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.pageSize)) : 1))
const CHIP: Record<string, 'ok' | 'pending' | 'reserve' | 'muted' | 'dim' | 'danger'> = {
  active: 'ok', pending: 'pending', paused: 'reserve', expired: 'dim', returned: 'dim', removed: 'danger', rejected: 'danger', unavailable: 'dim',
}

const busy = ref<string | null>(null)
async function act(key: string, fn: () => Promise<unknown>, ok: string) {
  busy.value = key
  try {
    await fn()
    toast.add({ title: ok, color: 'success' })
    await refresh()
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    busy.value = null
  }
}
const confirmItem = (id: number) => act(`ok${id}`, () => $fetch(`/api/admin/shop/items/${id}/confirm`, { method: 'POST' }), 'Bestätigt.')
const rejecting = reactive<{ id: number | null, reason: string }>({ id: null, reason: '' })
async function reject() {
  const id = rejecting.id!
  if (await act(`no${id}`, () => $fetch(`/api/admin/shop/items/${id}/reject`, { method: 'POST', body: { reason: rejecting.reason } }), 'Abgelehnt, Credits sind wieder frei.')) {
    rejecting.id = null
    rejecting.reason = ''
  }
}

/* Bibliothek eines Mitglieds */
const libMember = ref<string>(typeof route.query.mitglied === 'string' ? route.query.mitglied : '')
function openLibrary(id: number) {
  libMember.value = String(id)
  tab.value = 'bibliothek'
}

/* Protokoll */
const logPage = ref(1)
const { data: log, refresh: refreshLog } = await useFetch('/api/admin/shop/log', { query: { page: logPage }, immediate: false, watch: [logPage] })
watch(tab, (t) => {
  if (t === 'protokoll') void refreshLog()
}, { immediate: true })
const ACTION: Record<string, string> = {
  'bought': 'Gekauft', 'ordered': 'Bestellt (wartet)', 'confirmed': 'Bestätigt', 'rejected': 'Abgelehnt', 'rejected.auto': 'Abgelehnt (Frist)',
  'renewed': 'Verlängert', 'paused': 'Pausiert', 'resumed': 'Fortgesetzt', 'expired': 'Abgelaufen', 'returned': 'Zurückgegeben',
  'refunded': 'Erstattet', 'removed': 'Entfernt', 'unavailable': 'Nicht mehr erhältlich', 'autorenew.on': 'Auto-Verlängerung an',
  'autorenew.off': 'Auto-Verlängerung aus', 'product.modified': 'Produkt geändert', 'request.modified': 'Item geändert',
  'item.disabled': 'Item deaktiviert', 'item.enabled': 'Item wieder aktiv',
}
</script>

<template>
  <PortalPage title="Käufe">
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
          :items="tabs.map(t => t.key === 'offen' && data!.pending ? { ...t, label: `Offen (${data!.pending})` } : t)"
          label="Käufe"
          testid-prefix="purchases-tab-"
        />

        <!-- Offen und Alle Käufe -->
        <template v-if="tab === 'offen' || tab === 'alle'">
          <p
            v-if="tab === 'offen'"
            class="m-0 max-w-225 text-[14px] leading-normal text-ink-soft"
          >
            Käufe von Produkten mit Bestätigung. Die Credits sind beim Mitglied vorgemerkt und werden erst beim Bestätigen
            abgebucht; Ablehnen gibt sie frei. Läuft die Frist ab, lehnt das Portal automatisch ab.
          </p>
          <div
            v-else
            class="flex flex-wrap items-end gap-3"
          >
            <EuField
              label="Status"
              size="s"
            >
              <EuInput
                v-model="status"
                as="select"
                size="s"
                data-testid="purchases-status"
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
              label="Mitglied"
              size="s"
            >
              <EuInput
                v-model="member"
                as="select"
                size="s"
                data-testid="purchases-member"
              >
                <option value="">
                  Alle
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
            <span class="ml-auto text-[12px] text-ink-dim">{{ data.total }} Käufe</span>
          </div>

          <EuCard data-testid="purchases-list">
            <p
              v-if="!data.items.length"
              class="m-0 px-5 py-4 text-[14px] text-ink-muted"
              data-testid="purchases-empty"
            >
              {{ tab === 'offen' ? 'Nichts offen.' : 'Keine Käufe für diesen Filter.' }}
            </p>
            <section
              v-for="i in data.items"
              :key="i.id"
              class="flex flex-col gap-2 border-b border-line px-5 py-3 last:border-b-0"
              data-testid="purchase-row"
            >
              <div class="flex flex-wrap items-center gap-2.5">
                <b class="text-[15px] text-ink">{{ i.name }}</b>
                <EuChip size="s">
                  {{ productTypeLabel(i.type) }}
                </EuChip>
                <EuChip
                  size="s"
                  :variant="CHIP[i.status] ?? 'muted'"
                >
                  {{ i.statusLabel }}
                </EuChip>
                <EuChip
                  v-if="i.disabledAt"
                  size="s"
                  variant="danger"
                  :title="i.disabledNote"
                >
                  Deaktiviert
                </EuChip>
                <EuChip
                  v-if="i.trial"
                  size="s"
                  variant="free"
                >
                  Testphase
                </EuChip>
                <EuChip
                  v-if="i.granted"
                  size="s"
                  variant="gold"
                  :title="i.grantNote"
                  data-testid="purchase-granted"
                >
                  Vergeben
                </EuChip>
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-accent-text"
                  data-testid="purchase-member"
                  @click="openLibrary(i.memberId)"
                >
                  {{ i.callsign }}
                </button>
                <span class="ml-auto font-mono text-[13px] text-ink">{{ i.price.toLocaleString('de-DE') }} {{ cur }}</span>
              </div>
              <div class="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
                <span>{{ i.granted ? 'vergeben' : 'gekauft' }} {{ fmtWhen(i.boughtAt) }}<template v-if="i.granted && i.grantNote">: {{ i.grantNote }}</template></span>
                <span v-if="i.confirmBy && i.status === 'pending'">Frist bis {{ fmtWhen(i.confirmBy) }}</span>
                <span v-if="i.expiresAt">läuft bis {{ fmtWhen(i.expiresAt) }}</span>
                <span v-if="i.endedAt">beendet {{ fmtWhen(i.endedAt) }}</span>
                <span v-if="i.refunded">{{ i.refunded.toLocaleString('de-DE') }} {{ cur }} erstattet</span>
                <span
                  v-if="i.classNames.length"
                  class="font-mono"
                >{{ i.classNames.join(', ') }}</span>
              </div>
              <div
                v-if="i.status === 'pending'"
                class="flex flex-wrap items-center gap-2"
              >
                <EuButton
                  size="s"
                  variant="primary"
                  :disabled="!!busy"
                  data-testid="purchase-confirm"
                  @click="confirmItem(i.id)"
                >
                  Bestätigen
                </EuButton>
                <template v-if="rejecting.id !== i.id">
                  <EuButton
                    size="s"
                    variant="ghost"
                    :disabled="!!busy"
                    data-testid="purchase-reject"
                    @click="rejecting.id = i.id; rejecting.reason = ''"
                  >
                    Ablehnen
                  </EuButton>
                </template>
                <form
                  v-else
                  class="flex flex-1 flex-wrap items-center gap-2"
                  @submit.prevent="reject"
                >
                  <EuInput
                    v-model="rejecting.reason"
                    size="s"
                    class="min-w-64 flex-1"
                    placeholder="Begründung (sieht das Mitglied)"
                    maxlength="512"
                    data-testid="purchase-reject-reason"
                  />
                  <EuButton
                    type="submit"
                    size="s"
                    variant="ghost"
                    class="text-danger-text"
                    :disabled="!!busy || rejecting.reason.trim().length < 3"
                    data-testid="purchase-reject-submit"
                  >
                    Ablehnen
                  </EuButton>
                  <EuButton
                    size="s"
                    variant="ghost"
                    @click="rejecting.id = null"
                  >
                    Abbrechen
                  </EuButton>
                </form>
              </div>
            </section>
          </EuCard>
          <div
            v-if="tab === 'alle' && pages > 1"
            class="flex items-center gap-2 text-[13px] text-ink-muted"
          >
            <EuButton
              size="s"
              variant="ghost"
              :disabled="page <= 1"
              @click="page--"
            >
              Zurück
            </EuButton>
            Seite {{ page }} von {{ pages }}
            <EuButton
              size="s"
              variant="ghost"
              :disabled="page >= pages"
              @click="page++"
            >
              Weiter
            </EuButton>
          </div>
        </template>

        <!-- Bibliothek eines Mitglieds -->
        <template v-else-if="tab === 'bibliothek'">
          <EuField
            label="Mitglied"
            class="w-72"
          >
            <EuInput
              v-model="libMember"
              as="select"
              data-testid="purchases-library-member"
            >
              <option value="">
                Bitte wählen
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
          <p
            v-if="!libMember"
            class="m-0 text-[14px] text-ink-muted"
          >
            Hier stehen alle, die schon einmal gekauft haben. Erstatten beendet ein Item und bucht den Betrag zurück;
            ganz Entfernen dürfen nur Superuser. Beides steht im Kaufprotokoll.
          </p>
          <ShopLibrary
            v-else
            :key="libMember"
            :url="`/api/admin/shop/library/${libMember}`"
            admin
            :superuser="isSuperuser"
            @changed="refresh()"
          />
        </template>

        <!-- Protokoll -->
        <EuCard
          v-else
          data-testid="purchases-log"
        >
          <EuCardHead>
            <EuLabel>KAUFPROTOKOLL</EuLabel>
            <span class="text-[12px] text-ink-dim">nicht löschbar</span>
          </EuCardHead>
          <p
            v-if="!log?.rows.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            Noch keine Einträge.
          </p>
          <div
            v-else
            class="overflow-x-auto"
          >
            <table class="w-full border-collapse text-[13px]">
              <thead>
                <tr class="text-left font-mono text-[11px] tracking-[0.06em] text-ink-dim uppercase">
                  <th class="px-5 py-2 font-medium">
                    Zeit
                  </th>
                  <th class="px-2 py-2 font-medium">
                    Was
                  </th>
                  <th class="px-2 py-2 font-medium">
                    Item
                  </th>
                  <th class="px-2 py-2 font-medium">
                    Mitglied
                  </th>
                  <th class="px-2 py-2 text-right font-medium">
                    Betrag
                  </th>
                  <th class="px-2 py-2 font-medium">
                    Von
                  </th>
                  <th class="px-5 py-2 font-medium">
                    Notiz
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="r in log.rows"
                  :key="r.id"
                  class="border-t border-line text-ink-soft"
                  data-testid="purchases-log-row"
                >
                  <td class="px-5 py-2 whitespace-nowrap">
                    {{ fmtWhen(r.at) }}
                  </td>
                  <td class="px-2 py-2">
                    {{ ACTION[r.action] ?? r.action }}
                  </td>
                  <td class="px-2 py-2 text-ink">
                    {{ r.item }}
                  </td>
                  <td class="px-2 py-2">
                    {{ r.member }}
                  </td>
                  <td class="px-2 py-2 text-right font-mono">
                    {{ r.amount ? r.amount.toLocaleString('de-DE') : '' }}
                  </td>
                  <td class="px-2 py-2">
                    {{ r.actor }}
                  </td>
                  <td class="px-5 py-2">
                    {{ r.note }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div
            v-if="log && (logPage > 1 || log.rows.length >= 100)"
            class="flex items-center gap-2 px-5 py-3 text-[13px] text-ink-muted"
          >
            <EuButton
              size="s"
              variant="ghost"
              :disabled="logPage <= 1"
              @click="logPage--"
            >
              Neuer
            </EuButton>
            Seite {{ logPage }}
            <EuButton
              size="s"
              variant="ghost"
              :disabled="log.rows.length < 100"
              @click="logPage++"
            >
              Älter
            </EuButton>
          </div>
        </EuCard>
      </template>
    </div>
  </PortalPage>
</template>

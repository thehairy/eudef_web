<script setup lang="ts">
import { fmtWhen } from '~/utils/format'

/*
 * Anfragen-Liste mit geöffneter Anfrage daneben. Käufer (`buyer`): eigene Anfragen unter Meine Bibliothek › Anfragen.
 * Verwaltung (`provider` mit `kind`): Adminpanel › Shop › Individuelle Items bzw. Dienstleistungen, aktive nach Priorität
 * und Frist sortiert. Die offene Anfrage steht in der Adresse (?anfrage=<id>), damit Glocke und Discord dorthin verlinken.
 */
const props = defineProps<{ role: 'buyer' | 'provider', kind?: 'custom' | 'service' }>()
const route = useRoute()
const router = useRouter()

type Filter = 'active' | 'mine' | 'closed'
const filter = ref<Filter>('active')
const url = computed(() => (props.role === 'buyer' ? '/api/shop/requests' : '/api/admin/shop/requests'))
const query = computed(() => (props.role === 'buyer' ? {} : { kind: props.kind, filter: filter.value }))
interface Row {
  id: number
  kind: string
  status: string
  statusLabel: string
  title: string
  productName: string
  priority: string
  priorityLabel: string
  buyer: { callsign: string }
  provider: { callsign: string } | null
  dueAt: string | null
  updatedAt: string
  myTurn?: boolean
  providerTurn?: boolean
}
const { data, refresh, error } = await useFetch<{ currency: string, open?: number, requests: Row[] }>(url, { query })

const selected = ref<number | null>(Number(route.query.anfrage) || null)
watch(selected, id => void router.replace({ query: { ...route.query, anfrage: id ?? undefined } }))
watch(() => route.query.anfrage, (v) => {
  selected.value = Number(v) || null
})
const CLOSED = ['done', 'rejected', 'cancelled']
const hideClosed = ref(props.role === 'buyer')
const rows = computed(() => (data.value?.requests ?? []).filter(x => !hideClosed.value || !CLOSED.includes(x.status) || x.id === selected.value))
const CHIP: Record<string, 'ok' | 'pending' | 'reserve' | 'muted' | 'dim' | 'danger' | 'gold'> = {
  open: 'pending', planning: 'reserve', working: 'reserve', prerelease: 'gold', done: 'ok', rejected: 'danger', cancelled: 'dim',
}
const turn = (x: Row) => (props.role === 'buyer' ? x.myTurn : x.providerTurn && !CLOSED.includes(x.status))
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
      <div class="flex flex-wrap items-center gap-2">
        <template v-if="role === 'provider'">
          <EuButton
            v-for="o in ([['active', 'Aktiv'], ...(kind === 'service' ? [['mine', 'Meine']] : []), ['closed', 'Abgeschlossen']] as [Filter, string][])"
            :key="o[0]"
            size="s"
            :variant="filter === o[0] ? 'primary' : 'ghost'"
            :data-testid="`requests-filter-${o[0]}`"
            @click="filter = o[0]"
          >
            {{ o[1] }}{{ o[0] === 'active' && data.open ? ` (${data.open} warten)` : '' }}
          </EuButton>
        </template>
        <EuCheckLabel
          v-else
          v-model="hideClosed"
        >
          Erledigtes ausblenden
        </EuCheckLabel>
        <EuButton
          size="s"
          variant="ghost"
          class="ml-auto"
          @click="refresh()"
        >
          Neu laden
        </EuButton>
      </div>
      <div class="grid items-start gap-5 min-[1100px]:grid-cols-[360px_1fr]">
        <div class="flex flex-col gap-2">
          <p
            v-if="!rows.length"
            class="m-0 text-[14px] text-ink-muted"
            data-testid="requests-empty"
          >
            {{ role === 'buyer' ? 'Noch keine Anfragen. Individuelle Items und Dienstleistungen fragst du im Shop an.' : 'Keine Anfragen.' }}
          </p>
          <button
            v-for="x in rows"
            :key="x.id"
            type="button"
            class="flex cursor-pointer flex-col gap-1 rounded-md border bg-surface-100 px-4 py-3 text-left text-ink"
            :class="selected === x.id ? 'border-accent' : 'border-line'"
            :aria-current="selected === x.id"
            data-testid="request-row"
            @click="selected = selected === x.id ? null : x.id"
          >
            <div class="flex items-start justify-between gap-2">
              <span class="text-[14px] font-semibold">{{ x.title }}</span>
              <EuChip
                size="s"
                :variant="CHIP[x.status] ?? 'muted'"
                class="shrink-0"
              >
                {{ x.statusLabel }}
              </EuChip>
            </div>
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-muted">
              <span>{{ x.productName }}</span>
              <span v-if="role === 'provider'">· {{ x.buyer.callsign }}</span>
              <span v-else-if="x.provider">· {{ x.provider.callsign }}</span>
              <EuChip
                v-if="x.priority !== 'normal'"
                size="s"
                :variant="x.priority === 'high' ? 'danger' : 'dim'"
              >
                {{ x.priorityLabel }}
              </EuChip>
              <EuChip
                v-if="turn(x)"
                size="s"
                variant="gold"
              >
                {{ role === 'buyer' ? 'Du bist am Zug' : 'wartet' }}
              </EuChip>
            </div>
            <span
              v-if="x.dueAt && !CLOSED.includes(x.status)"
              class="text-[12px] text-ink-dim"
            >Antwort bis {{ fmtWhen(x.dueAt) }}</span>
          </button>
        </div>
        <ShopRequestThread
          v-if="selected"
          :id="selected"
          :key="selected"
          :role="role"
          @changed="refresh()"
        />
        <p
          v-else-if="rows.length"
          class="m-0 hidden text-[14px] text-ink-muted min-[1100px]:block"
        >
          Anfrage links auswählen.
        </p>
      </div>
    </template>
  </div>
</template>

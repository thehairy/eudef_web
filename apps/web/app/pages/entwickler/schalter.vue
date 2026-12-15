<script setup lang="ts">
/*
 * Entwicklerportal › 07 Feature-Schalter (nur Superuser): Neues geht hinter einem Schalter live und wird stufenweise
 * freigegeben, Aus → Superuser → Tester → Alle. Die Schalter legt der Code an (@eudef/domain FEATURE_FLAGS), hier
 * wird nur umgestellt; das wirkt sofort, ohne Deploy, und steht im Verlauf. Dazu die Tester-Liste (sieht Schalter in
 * der Stufe „Tester“) und je Schalter die Rückmeldungen zur Beta (FED-Tickets im Ticket-Board).
 */
import {
  deployWhen, FEATURE_PAGES, FEATURE_SORTS, FEATURE_STAGE_FILTERS, FEATURE_STAGE_LABEL, FEATURE_STAGE_TEXT, FEATURE_STAGES, type FeatureSort,
  type FeatureStage, type FeatureStageFilter, featureListView, isBetaStage,
} from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Feature-Schalter · Entwicklerportal · EUDEF', robots: 'noindex' })

const { data, error, refresh } = await useFetch('/api/dev/flags')
const { refresh: refreshMe } = useAuth()
const toast = useToast()
const busy = ref('')

async function send(id: string, body: Record<string, unknown>, done: string) {
  busy.value = id
  try {
    await $fetch('/api/dev/flags', { method: 'POST', body })
    toast.add({ title: done, color: 'success' })
    await refresh()
    // eigene Sicht (useFeature, BETA) gleich mitziehen
    void refreshMe()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = ''
  }
}

type Flag = NonNullable<typeof data.value>['flags'][number]
function setStage(f: Flag, stage: FeatureStage) {
  if (f.stage === stage || busy.value) return
  void send(`stage-${f.key}`, { op: 'stage', key: f.key, stage }, `${f.key} → ${FEATURE_STAGE_LABEL[stage]}`)
}
function addTester(memberId: number) {
  const m = data.value?.candidates.find(c => c.id === memberId)
  void send(`tester-${memberId}`, { op: 'tester-add', memberId }, `${m?.callsign ?? 'Person'} ist jetzt Tester.`)
}
function removeTester(t: { id: number, callsign: string }) {
  void send(`tester-${t.id}`, { op: 'tester-remove', memberId: t.id }, `${t.callsign} ist kein Tester mehr.`)
}

const candidateOptions = computed(() => (data.value?.candidates ?? []).map(m => ({ value: m.id, label: m.callsign })))
const now = new Date()
const when = (iso: string) => deployWhen(iso, now)
const SEG = {
  off: 'aria-pressed:bg-surface-300 aria-pressed:text-ink',
  su: 'aria-pressed:bg-warn-soft aria-pressed:text-warn-text',
  test: 'aria-pressed:bg-accent-soft aria-pressed:text-accent-text',
  all: 'aria-pressed:bg-ok-text/15 aria-pressed:text-ok-text',
} as const satisfies Record<FeatureStage, string>
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/*
 * Werkzeugleiste: Suche, Stufe/Zustand, Seite, Sortierung, Gruppierung nach Seite. Der Stand steht in der Adresse
 * (?q=…&stufe=…&seite=…&sort=…&gruppe=0), damit Neuladen und Links ihn behalten.
 */
const route = useRoute()
const router = useRouter()
const qs = (k: string) => (typeof route.query[k] === 'string' ? route.query[k] : '')
const pick = <T extends string>(v: string, allowed: Record<T, string>, fallback: T): T => (v in allowed ? (v as T) : fallback)
const search = ref(qs('q'))
const stageFilter = ref<FeatureStageFilter>(pick(qs('stufe'), FEATURE_STAGE_FILTERS, ''))
const pageFilter = ref(qs('seite'))
const sort = ref<FeatureSort>(pick(qs('sort'), FEATURE_SORTS, 'title'))
const grouped = ref(qs('gruppe') !== '0')
watch([search, stageFilter, pageFilter, sort, grouped], () => {
  const query: Record<string, string> = {}
  if (search.value.trim()) query.q = search.value.trim()
  if (stageFilter.value) query.stufe = stageFilter.value
  if (pageFilter.value) query.seite = pageFilter.value
  if (sort.value !== 'title') query.sort = sort.value
  if (!grouped.value) query.gruppe = '0'
  void router.replace({ query })
})
const filtered = computed(() => !!(search.value.trim() || stageFilter.value || pageFilter.value))
function resetFilters() {
  search.value = ''
  stageFilter.value = ''
  pageFilter.value = ''
}
const pageOptions = computed(() => {
  const present = new Set<string>((data.value?.flags ?? []).map(f => f.area))
  return FEATURE_PAGES.filter(p => present.has(p)).map(p => ({ value: p, label: `${p} (${data.value!.flags.filter(f => f.area === p).length})` }))
})
const groups = computed(() => featureListView(data.value?.flags ?? [], {
  q: search.value, stage: stageFilter.value, page: pageFilter.value, sort: sort.value, group: grouped.value,
}))
const shown = computed(() => groups.value.reduce((n, g) => n + g.rows.length, 0))
</script>

<template>
  <PortalPage title="Feature-Schalter">
    <p
      v-if="error && !data"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-[760px] text-[14px] text-ink-soft">
        Neues geht hinter einen Schalter live und wird stufenweise freigegeben: <b class="text-ink">Aus → Superuser → Tester → Alle</b>.
        Der Server prüft den Schalter (nicht nur die Anzeige). Schalter legt der Code an; hier wird nur umgestellt.
      </p>

      <div class="grid items-start gap-4 min-[1100px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <EuCard data-testid="flags">
          <EuCardHead>
            <EuLabel>SCHALTER ({{ filtered ? `${shown} von ${data.flags.length}` : data.flags.length }})</EuLabel>
            <span class="text-[12px] text-ink-dim">wirkt sofort, ohne Deploy</span>
          </EuCardHead>
          <div
            class="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3"
            data-testid="flags-toolbar"
          >
            <EuInput
              v-model="search"
              size="s"
              type="search"
              class="min-w-[200px] flex-1"
              placeholder="Suchen: Name, Schlüssel, Beschreibung"
              aria-label="Schalter durchsuchen"
              data-testid="flags-search"
            />
            <EuInput
              v-model="stageFilter"
              as="select"
              size="s"
              aria-label="Nach Stufe filtern"
              data-testid="flags-stage"
            >
              <option
                v-for="(label, k) in FEATURE_STAGE_FILTERS"
                :key="k"
                :value="k"
              >
                {{ label }}
              </option>
            </EuInput>
            <EuInput
              v-model="pageFilter"
              as="select"
              size="s"
              aria-label="Nach Seite filtern"
              data-testid="flags-page"
            >
              <option value="">
                Jede Seite
              </option>
              <option
                v-for="o in pageOptions"
                :key="o.value"
                :value="o.value"
              >
                {{ o.label }}
              </option>
            </EuInput>
            <EuInput
              v-model="sort"
              as="select"
              size="s"
              aria-label="Sortieren"
              data-testid="flags-sort"
            >
              <option
                v-for="(label, k) in FEATURE_SORTS"
                :key="k"
                :value="k"
              >
                Sortieren: {{ label }}
              </option>
            </EuInput>
            <EuCheckLabel
              v-model="grouped"
              data-testid="flags-group"
            >
              Nach Seite gruppieren
            </EuCheckLabel>
          </div>
          <p
            v-if="!groups.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
            data-testid="flags-empty"
          >
            Kein Schalter passt zur Auswahl.
            <button
              type="button"
              class="cursor-pointer border-0 bg-transparent p-0 font-sans text-[14px] text-accent-text hover:underline"
              @click="resetFilters"
            >
              Filter zurücksetzen
            </button>
          </p>
          <section
            v-for="g in groups"
            :key="g.page ?? 'alle'"
            class="border-t border-line first-of-type:border-t-0"
            :data-page="g.page ?? ''"
            data-testid="flag-group"
          >
            <h3
              v-if="g.page"
              class="m-0 flex items-baseline gap-2 border-b border-line bg-surface-200 px-5 py-2 font-mono text-[11px] font-medium tracking-[0.08em] text-ink-muted uppercase"
            >
              {{ g.page }}
              <span class="text-ink-dim">{{ g.rows.length }}</span>
            </h3>
            <div
              v-for="f in g.rows"
              :key="f.key"
              class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-line px-5 py-4 first:border-t-0 max-[800px]:grid-cols-[minmax(0,1fr)]"
              :data-flag="f.key"
              :data-stage="f.stage"
              data-testid="flag-row"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink">
                  {{ f.title }}
                  <EuChip size="s">
                    {{ f.key }}
                  </EuChip>
                  <EuChip
                    v-if="isBetaStage(f.stage)"
                    variant="reserve"
                    size="s"
                  >
                    BETA
                  </EuChip>
                </div>
                <div class="mt-0.5 text-[13px] leading-[1.45] text-ink-muted">
                  {{ f.description }}
                </div>
                <div class="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12px] text-ink-dim">
                  <span v-if="!g.page">{{ f.area }}</span>
                  <a
                    v-if="f.pr && data.repoUrl"
                    :href="`${data.repoUrl}/pull/${f.pr}`"
                    target="_blank"
                    rel="noopener"
                    class="text-ink-dim"
                  >PR #{{ f.pr }}</a>
                  <span
                    v-if="f.changedAt"
                    :title="fmtWhen(f.changedAt)"
                    data-testid="flag-since"
                  >{{ FEATURE_STAGE_LABEL[f.stage] }} seit {{ when(f.changedAt) }} · {{ f.changedBy }}</span>
                  <span
                    v-else
                    data-testid="flag-since"
                  >Standard aus dem Code ({{ FEATURE_STAGE_LABEL[f.defaultStage] }}), noch nie umgestellt</span>
                  <span>{{ FEATURE_STAGE_TEXT[f.stage] }}</span>
                  <NuxtLink
                    v-if="f.feedback.total"
                    to="/entwickler/tickets"
                    class="text-accent-text"
                    data-testid="flag-feedback"
                  >{{ pl(f.feedback.total, 'Rückmeldung', 'Rückmeldungen') }}{{ f.feedback.open ? ` (${f.feedback.open} offen)` : '' }}</NuxtLink>
                  <span v-else-if="isBetaStage(f.stage)">noch keine Rückmeldung</span>
                  <span
                    v-if="f.cleanup"
                    class="text-warn-text"
                  >Seit 14 Tagen für alle ohne offene Rückmeldung → Schalter im Code ausbauen?</span>
                </div>
              </div>
              <div
                class="inline-flex flex-none overflow-hidden rounded-xs border border-line-control"
                role="group"
                :aria-label="`Stufe für ${f.title}`"
              >
                <button
                  v-for="st in FEATURE_STAGES"
                  :key="st"
                  type="button"
                  class="cursor-pointer border-0 border-l border-line-control bg-transparent px-2.75 py-1.75 text-[12px] font-semibold whitespace-nowrap text-ink-muted first:border-l-0 hover:text-ink disabled:cursor-wait"
                  :class="SEG[st]"
                  :aria-pressed="f.stage === st"
                  :disabled="busy === `stage-${f.key}`"
                  :data-testid="`flag-stage-${st}`"
                  @click="setStage(f, st)"
                >
                  {{ FEATURE_STAGE_LABEL[st] }}
                </button>
              </div>
            </div>
          </section>
        </EuCard>

        <div class="flex flex-col gap-4">
          <EuCard data-testid="flag-testers">
            <EuCardHead>
              <EuLabel>TESTER ({{ data.testers.length }})</EuLabel>
            </EuCardHead>
            <div class="flex flex-col gap-3 px-5 py-4">
              <div
                v-if="data.testers.length"
                class="flex flex-wrap gap-1.5"
              >
                <span
                  v-for="t in data.testers"
                  :key="t.id"
                  class="inline-flex items-center gap-1.5 rounded-xs border border-line-strong bg-surface-200 py-0.75 pr-1 pl-2 text-[12px] text-ink-soft"
                  :title="`Tester seit ${fmtWhen(t.addedAt)}`"
                  data-testid="flag-tester"
                >
                  {{ t.callsign }}
                  <button
                    type="button"
                    class="cursor-pointer border-0 bg-transparent px-1 text-ink-dim hover:text-danger-text"
                    :aria-label="`${t.callsign} entfernen`"
                    :disabled="busy === `tester-${t.id}`"
                    data-testid="flag-tester-remove"
                    @click="removeTester(t)"
                  >×</button>
                </span>
              </div>
              <p
                v-else
                class="m-0 text-[13px] text-ink-muted"
              >
                Noch keine Tester. In der Stufe „Tester“ sehen den Schalter dann nur Superuser.
              </p>
              <EuSearchAdd
                :options="candidateOptions"
                placeholder="+ Person hinzufügen …"
                label="Tester hinzufügen (Callsign suchen)"
                testid="flag-tester-add"
                @add="addTester"
              />
              <span class="text-[12px] leading-[1.45] text-ink-dim">
                Tester sehen an neuen Teilen „BETA“ und einen Knopf „Rückmeldung“. Die Rückmeldung landet als FED-Ticket unter 09 Tickets.
                Superuser sehen Schalter in der Stufe „Tester“ ohnehin.
              </span>
            </div>
          </EuCard>

          <EuCard data-testid="flag-history">
            <EuCardHead>
              <EuLabel>VERLAUF</EuLabel>
            </EuCardHead>
            <p
              v-if="!data.history.length"
              class="m-0 px-5 py-4 text-[13px] text-ink-muted"
            >
              Noch nichts umgestellt.
            </p>
            <ul
              v-else
              class="m-0 flex list-none flex-col p-0"
            >
              <li
                v-for="(h, i) in data.history"
                :key="i"
                class="flex items-baseline gap-3 border-t border-line px-5 py-2 text-[13px] text-ink-soft first:border-t-0"
                data-testid="flag-history-entry"
              >
                <time
                  class="w-[86px] shrink-0 font-mono text-[11px] text-ink-dim"
                  :datetime="h.at"
                  :title="fmtWhen(h.at)"
                >{{ when(h.at) }}</time>
                <span class="min-w-0"><b class="text-ink">{{ h.by }}</b>: {{ h.text }}</span>
              </li>
            </ul>
          </EuCard>
        </div>
      </div>
    </div>
  </PortalPage>
</template>

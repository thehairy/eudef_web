<script setup lang="ts">
/*
 * Entwicklerportal › 03 GitHub › Änderungen (bisher 07.1 GitHub-Changelog): jede Änderung aus allen eingetragenen
 * Repos, zuletzt übernommene oben, nach Tagen gruppiert. Repo-Karten oben filtern; jede Änderung trägt das Thema ihres
 * Repos. Portal-PRs mit Umfang und Migrationen, PRs mit aufklappbaren Commits, Commit-Repos je Commit ein Eintrag.
 * „Noch nicht live“ = noch nicht im Release-Zweig (Portal: ausgerollter Zweig), ohne Release-Zweig gleich live.
 * „In Entwurf übernehmen“ legt einen Punkt im neuesten Changelog-Entwurf an. Gestapelte PRs tragen „STACK 2/3“.
 * Portal-PRs tragen ihren Testvermerk („GETESTET“/„FEHLERHAFT“, ggf. „älterer Stand“), gesetzt in der Schublade;
 * Filter „Test“ zeigt nur ungetestete, getestete oder fehlerhafte Portal-PRs.
 * „Aktualisieren“ fragt GitHub sofort neu statt nach bis zu 10 Minuten (je Repo höchstens alle 30 Sekunden).
 */
import { berlinDate, formatGermanDate, PULL_TEST_FILTER_LABEL, PULL_TEST_FILTERS, type PullTestFilter } from '@eudef/domain'
import { apiError, fmtSlotTime, fmtWhen } from '~/utils/format'
import { stackRows } from '~/utils/github-stacks'
import { themeHex } from '~/utils/github-theme'

interface RepoView { key: string, repo: string, url: string, theme: string, color: string, releaseBranch: string, branch: string, source: 'pulls' | 'commits' }
const props = defineProps<{ repos: RepoView[] }>()
const emit = defineEmits<{ manage: [] }>()

const search = ref('')
const q = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => (q.value = v.trim()), 300)
})

const repo = ref('all')
const filter = ref<'all' | 'pending' | 'migration' | 'nochangelog'>('all')
const FILTERS = [
  { key: 'all', label: 'Alle' },
  { key: 'pending', label: 'Noch nicht live' },
  { key: 'migration', label: 'Mit Migration' },
  { key: 'nochangelog', label: 'Nicht im Changelog' },
] as const
/* Testvermerk (nur Portal-PRs), wirkt auf offene und gemergte PRs; „älter“ zählt als ungetestet */
const test = ref<PullTestFilter>('all')
const { data, error, pending, refresh } = useFetch('/api/dev/github/changes', { query: { q, filter, repo, test } })
/* Gesamtzahlen je Repo für die Karten (ohne Filter), getrennt von der gefilterten Liste */
const { data: totals, refresh: refreshTotals } = useFetch('/api/dev/github/changes', { query: { repo: 'all' }, pick: ['states'] })

const repoOf = (key: string) => props.repos.find(r => r.key === key)
const stateOf = (key: string) => totals.value?.states.find(s => s.key === key) ?? null
function cardSub(r: RepoView) {
  const st = stateOf(r.key)
  if (!st) return 'lädt …'
  if (st.error) return st.error
  if (st.pendingCount) return `${st.pendingCount} ${r.releaseBranch ? `nicht in ${r.releaseBranch}` : 'nicht live'}`
  return r.releaseBranch ? `alles in ${r.releaseBranch}` : 'live beim Merge'
}

const toast = useToast()
const taking = ref<string | null>(null)
async function take(c: { key: string, repo: string, ref: string, label: string }) {
  taking.value = c.key
  try {
    await $fetch('/api/dev/github/take', { method: 'POST', body: { repo: c.repo, ref: c.ref } })
    toast.add({ title: `${c.label} steht jetzt im neuesten Changelog-Entwurf.`, color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    taking.value = null
  }
}

/* Manuell aktualisieren: am Zwischenspeicher vorbei, aufgeklappte Commits werden neu geladen */
const refreshing = ref(false)
async function refreshNow() {
  refreshing.value = true
  const before = data.value?.fetchedAt
  try {
    const r = await $fetch('/api/dev/github/changes', { query: { q: q.value, filter: filter.value, repo: repo.value, test: test.value, refresh: 1 } })
    data.value = r
    for (const k of Object.keys(commits)) delete commits[k]
    void refreshTotals()
    if (r.stale) toast.add({ title: 'GitHub ist gerade nicht erreichbar, es bleibt beim letzten Stand.', color: 'warning' })
    else if (r.fetchedAt === before) toast.add({ title: 'Der Stand ist erst wenige Sekunden alt. In 30 Sekunden geht es wieder.', color: 'neutral' })
    else toast.add({ title: `Aktualisiert, Stand ${r.fetchedAt ? fmtSlotTime(r.fetchedAt) : '–'}.`, color: 'success' })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    refreshing.value = false
  }
}
defineExpose({ refresh: async () => Promise.all([refresh(), refreshTotals()]) })

/* PR im Detail (nur Portal-Repo), Nummer in der Adresse (?pr=12), damit sich der Link teilen lässt */
const route = useRoute()
const router = useRouter()
const detail = computed(() => {
  const n = Number(route.query.pr)
  return Number.isInteger(n) && n > 0 ? n : null
})
function openDetail(n: number | null) {
  const query = { ...route.query }
  if (n) query.pr = String(n)
  else delete query.pr
  void router.replace({ query })
}
async function onMerged() {
  await Promise.all([refresh(), refreshTotals()])
}
type Change = NonNullable<typeof data.value>['changes'][number]

const extra = ref<Change[]>([])
const page = ref(1)
const hasMore = ref(false)
const loading = ref(false)
const moreError = ref('')
watch(data, (d) => {
  extra.value = []
  page.value = 1
  moreError.value = ''
  hasMore.value = d?.hasMore ?? false
}, { immediate: true })

async function loadMore() {
  loading.value = true
  moreError.value = ''
  try {
    const next = await $fetch('/api/dev/github/changes', { query: { page: page.value + 1, q: q.value, filter: filter.value, repo: repo.value, test: test.value } })
    page.value += 1
    extra.value.push(...next.changes)
    hasMore.value = next.hasMore
  }
  catch (e) {
    moreError.value = apiError(e).message
  }
  finally {
    loading.value = false
  }
}

const all = computed<Change[]>(() => {
  const seen = new Set<string>()
  return [...(data.value?.changes ?? []), ...extra.value].filter(c => !seen.has(c.key) && seen.add(c.key))
})
const days = computed(() => {
  const groups: { day: string, list: Change[] }[] = []
  for (const c of all.value) {
    const day = berlinDate(new Date(c.at))
    const last = groups.at(-1)
    if (last?.day === day) last.list.push(c)
    else groups.push({ day, list: [c] })
  }
  // Gestapelte PRs eines Tages als Block, oberster PR zuerst
  return groups.map(g => ({ day: g.day, rows: stackRows(g.list) }))
})
const openRows = computed(() => stackRows(data.value?.open ?? []))
const errors = computed(() => (data.value?.states ?? []).filter(s => s.error))
const pendingSub = computed(() => {
  const parts = (data.value?.states ?? []).filter(s => s.pendingCount).map(s => `${repoOf(s.key)?.theme ?? s.key} ${s.pendingCount}`)
  return parts.length ? parts.join(' · ') : 'alles live'
})

/* Stack-Block: Kopfzeile und linke Akzentkante, letzte Zeile schließt den Block mit normaler Trennlinie */
const STACK_ROW = 'border-l-2 border-l-accent bg-surface-300/40 pl-[18px]'
function stackHead(h: { number: number, size: number, shown: number }) {
  return h.shown < h.size ? `Stack #${h.number} · ${h.shown} von ${h.size} PRs` : `Stack #${h.number} · ${h.size} PRs`
}
function notLive(c: Change) {
  const r = repoOf(c.repo)
  return r?.releaseBranch && c.repo !== 'portal' ? `Nicht in ${r.releaseBranch}` : 'Noch nicht live'
}

/* Commits je PR erst beim Aufklappen laden */
interface PullCommit { sha: string, shortSha: string, url: string, title: string, author: string, date: string }
type CommitState = { state: 'loading' } | { state: 'error', message: string } | { state: 'ok', list: PullCommit[] }
const commits = reactive<Record<string, CommitState>>({})
async function openCommits(c: Change, ev: Event) {
  if (!(ev.target as HTMLDetailsElement).open || commits[c.key] || !c.number) return
  commits[c.key] = { state: 'loading' }
  try {
    const r = await $fetch<{ commits: PullCommit[] }>('/api/dev/github/commits', { query: { repo: c.repo, number: c.number } })
    commits[c.key] = { state: 'ok', list: r.commits }
  }
  catch (e) {
    commits[c.key] = { state: 'error', message: apiError(e).message }
  }
}
</script>

<template>
  <p
    v-if="error && !data"
    class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    data-testid="github-error"
  >
    {{ apiError(error).message }}
  </p>
  <div
    v-else-if="data"
    class="flex flex-col gap-4"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="m-0 text-[14px] text-ink-soft">
        Jede Änderung aus allen eingetragenen Repos, die zuletzt übernommenen oben. Die Redaktion (07.1 im Einsatzportal) verweist weiter darauf.
      </p>
      <div class="flex flex-wrap gap-2">
        <EuButton
          size="s"
          :disabled="refreshing || pending"
          data-testid="github-refresh"
          @click="refreshNow"
        >
          <span
            :class="refreshing ? 'animate-spin' : ''"
            aria-hidden="true"
          ><EuGlyph name="refresh" /></span>
          {{ refreshing ? 'Aktualisiert …' : 'Aktualisieren' }}
        </EuButton>
        <EuButton
          v-if="data.deployUrl && stateOf('portal')?.pendingCount"
          to="/entwickler/deploy"
          size="s"
          data-testid="github-deploy"
        >
          Zum Deploy ({{ stateOf('portal')?.pendingCount }} warten) <EuGlyph name="arrow-right" />
        </EuButton>
        <EuButton
          size="s"
          data-testid="github-manage"
          @click="emit('manage')"
        >
          Repos verwalten
        </EuButton>
      </div>
    </div>

    <div
      class="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2.5"
      role="group"
      aria-label="Repo"
    >
      <button
        type="button"
        class="flex cursor-pointer flex-col gap-1 rounded-md border border-l-[3px] border-line border-l-line-strong bg-surface-200 px-3.5 py-3 text-left font-sans text-[13px] text-ink-soft hover:border-line-strong aria-pressed:border-accent aria-pressed:bg-surface-300 aria-pressed:shadow-[0_0_0_1px_var(--accent)]"
        :aria-pressed="repo === 'all'"
        data-testid="github-repo-all"
        @click="repo = 'all'"
      >
        <span class="flex items-center gap-2 text-[15px] text-ink"><b class="font-semibold">Alle Repos</b><span class="ml-auto font-display text-[20px] leading-none font-semibold">{{ totals?.states.reduce((n, s) => n + s.total, 0) ?? '–' }}</span></span>
        <span class="truncate font-mono text-[12px] text-ink-muted">{{ repos.length }} {{ repos.length === 1 ? 'Repo' : 'Repos' }}</span>
        <span class="text-[12px] text-ink-dim">{{ totals?.states.reduce((n, s) => n + s.week, 0) ?? 0 }} Änderungen diese Woche</span>
      </button>
      <button
        v-for="r in repos"
        :key="r.key"
        type="button"
        class="flex cursor-pointer flex-col gap-1 rounded-md border border-l-[3px] border-line bg-surface-200 px-3.5 py-3 text-left font-sans text-[13px] text-ink-soft hover:border-line-strong aria-pressed:border-accent aria-pressed:bg-surface-300 aria-pressed:shadow-[0_0_0_1px_var(--accent)]"
        :style="{ borderLeftColor: themeHex(r.color) }"
        :aria-pressed="repo === r.key"
        data-testid="github-repo-card"
        @click="repo = r.key"
      >
        <span class="flex items-center gap-2 text-[15px] text-ink">
          <span
            class="inline-block size-2.25 shrink-0 rounded-full"
            :style="{ background: themeHex(r.color) }"
          />
          <b class="truncate font-semibold">{{ r.theme }}</b>
          <span class="ml-auto font-display text-[20px] leading-none font-semibold">{{ stateOf(r.key)?.total ?? '–' }}</span>
        </span>
        <span class="truncate font-mono text-[12px] text-ink-muted">{{ r.repo }}</span>
        <span
          class="text-[12px]"
          :class="stateOf(r.key)?.error ? 'text-danger-text' : 'text-ink-dim'"
        >{{ cardSub(r) }}</span>
      </button>
    </div>

    <EuStats min="180px">
      <EuStat
        v-if="data.pendingCount !== null"
        label="NOCH NICHT LIVE"
        :value="data.pendingCount"
        :sub="pendingSub"
        data-testid="github-pending"
      />
      <EuStat
        label="NICHT IM CHANGELOG"
        :value="data.notInChangelog"
        sub="offen im Eingang"
        data-testid="github-not-in-changelog"
      />
      <EuStat
        :label="q ? 'TREFFER' : 'DIESE WOCHE'"
        :value="q ? data.total : data.weekCount"
        sub="Änderungen"
      />
      <EuStat
        v-if="data.liveSince && (repo === 'all' || repo === 'portal')"
        label="PORTAL LIVE SEIT"
        :value="fmtWhen(data.liveSince)"
        sub="letzter Deploy"
        data-testid="github-live-since"
      />
      <EuStat
        label="STAND"
        :value="data.fetchedAt ? fmtSlotTime(data.fetchedAt) : '–'"
        :sub="data.stale ? 'GitHub nicht erreichbar, letzter Stand' : 'alle 10 Minuten oder per „Aktualisieren“'"
      />
    </EuStats>
    <p
      v-if="!data.hasToken"
      class="m-0 text-[12px] text-ink-dim"
    >
      Ohne NUXT_GITHUB_TOKEN lädt das Portal Umfang (+/−, Dateien) und Migrationen gedrosselt nach: ein PR alle 10 Minuten, damit das Abfragelimit von GitHub reicht. Mit Token geht es sofort.
    </p>

    <EuNotice
      v-if="data.stale"
      variant="warn"
    >
      GitHub war gerade nicht erreichbar. Angezeigt wird der letzte bekannte Stand.
    </EuNotice>
    <EuNotice
      v-for="s in errors"
      :key="s.key"
      variant="warn"
      data-testid="github-repo-error"
    >
      {{ repoOf(s.key)?.theme ?? s.key }} ({{ repoOf(s.key)?.repo }}): {{ s.error }}
    </EuNotice>

    <div class="flex flex-wrap items-end gap-3">
      <div
        class="flex flex-wrap gap-2"
        role="group"
        aria-label="Filter"
      >
        <EuButton
          v-for="f in FILTERS"
          :key="f.key"
          size="s"
          :aria-pressed="filter === f.key"
          :data-testid="`github-filter-${f.key}`"
          @click="filter = f.key"
        >
          {{ f.label }}
        </EuButton>
      </div>
      <div
        class="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Testvermerk"
        title="Nur PRs des Portal-Repos. Ein Vermerk auf einem älteren Stand zählt als ungetestet."
      >
        <span class="font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase">Test</span>
        <EuButton
          v-for="t in PULL_TEST_FILTERS"
          :key="t"
          size="s"
          :aria-pressed="test === t"
          :data-testid="`github-test-filter-${t}`"
          @click="test = t"
        >
          {{ PULL_TEST_FILTER_LABEL[t] }}<span
            v-if="data?.testCounts"
            class="ml-1.5 text-ink-dim"
          >{{ data.testCounts[t] }}</span>
        </EuButton>
      </div>
      <EuField
        label="Suche"
        class="ml-auto w-full max-w-[340px]"
      >
        <EuInput
          v-model="search"
          type="search"
          placeholder="Titel, Nummer, Commit, Autor, Thema …"
          data-testid="github-search"
        />
      </EuField>
    </div>

    <section
      v-if="data.open.length"
      class="rounded-md border border-line bg-surface-200"
      data-testid="github-open"
    >
      <h2 class="m-0 flex flex-wrap items-baseline gap-3 border-b border-line px-5 py-3 font-mono text-[12px] font-normal tracking-[0.06em] text-warn-text">
        IN ARBEIT / IM TEST
        <span class="text-ink-dim">{{ data.open.length }} offene PRs, noch nicht gemergt</span>
      </h2>
      <ul class="m-0 flex list-none flex-col p-0">
        <template
          v-for="{ pull: o, head, inStack, last } in openRows"
          :key="o.key"
        >
          <li
            v-if="head"
            :class="STACK_ROW"
            class="px-5 pt-3 pb-0 font-mono text-[11px] tracking-[0.08em] text-accent-text uppercase"
            data-testid="github-stack-head"
          >
            {{ stackHead(head) }}
          </li>
          <li
            class="px-5 py-3"
            :class="[inStack && STACK_ROW, inStack && !last ? 'border-b border-b-surface-300' : 'border-b border-line last:border-b-0']"
            data-testid="github-open-pull"
          >
            <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
              <GithubThemeChip
                v-if="repoOf(o.repo)"
                :theme="repoOf(o.repo)!.theme"
                :color="repoOf(o.repo)!.color"
                :title="repoOf(o.repo)!.repo"
              />
              <span class="text-[15px] font-semibold text-ink">{{ o.title }}</span>
              <EuChip
                :variant="o.draft ? 'dim' : 'pending'"
                size="s"
              >
                {{ o.draft ? 'In Arbeit' : 'Im Test' }}
              </EuChip>
              <EuChip
                v-if="o.stack"
                size="s"
                :title="`Gestapelter PR: Teil ${o.stack.position} von ${o.stack.size} in Stack #${o.stack.number}`"
                data-testid="github-stack"
              >
                Stack {{ o.stack.position }}/{{ o.stack.size }}
              </EuChip>
              <DevPullTestChip
                v-if="o.test"
                :test="o.test"
              />
              <span class="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[12px] text-ink-muted">
                <a
                  :href="o.url"
                  target="_blank"
                  rel="noopener"
                  class="text-accent-text no-underline hover:underline"
                >#{{ o.number }}</a>
                <span>{{ o.author }}</span>
                <span v-if="o.updatedAt">geändert {{ fmtWhen(o.updatedAt) }}</span>
                <EuButton
                  v-if="o.repo === 'portal'"
                  size="s"
                  data-testid="github-open-detail"
                  @click="openDetail(o.number)"
                >
                  Details & Mergen
                </EuButton>
              </span>
            </div>
            <details
              v-if="o.body.length"
              class="mt-1.5 text-[13px] text-ink-soft"
            >
              <summary class="cursor-pointer text-ink-muted select-none">
                Beschreibung
              </summary>
              <div class="mt-2 flex flex-col gap-1.5 leading-normal">
                <p
                  v-for="(b, bi) in o.body"
                  :key="bi"
                  class="m-0"
                  :class="b.kind === 'h' ? 'mt-1 font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase' : b.kind === 'li' ? 'pl-4 -indent-3' : ''"
                >
                  {{ b.kind === 'li' ? '• ' : '' }}{{ b.text }}
                </p>
              </div>
            </details>
          </li>
        </template>
      </ul>
    </section>

    <p
      v-if="!days.length"
      class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
    >
      {{ q || filter !== 'all' || test !== 'all' ? 'Keine Änderungen für diesen Filter.' : 'Noch keine Änderungen.' }}
    </p>

    <section
      v-for="g in days"
      :key="g.day"
      class="rounded-md border border-line bg-surface-200"
      :class="pending && 'opacity-60'"
      data-testid="github-day"
    >
      <h2 class="m-0 border-b border-line px-5 py-3 font-mono text-[12px] font-normal tracking-[0.06em] text-accent-text">
        {{ formatGermanDate(g.day) }}
      </h2>
      <ul class="m-0 flex list-none flex-col p-0">
        <template
          v-for="{ pull: c, head, inStack, last } in g.rows"
          :key="c.key"
        >
          <li
            v-if="head"
            :class="STACK_ROW"
            class="px-5 pt-3 pb-0 font-mono text-[11px] tracking-[0.08em] text-accent-text uppercase"
            data-testid="github-stack-head"
          >
            {{ stackHead(head) }}
          </li>
          <li
            class="px-5 py-3"
            :class="[inStack && STACK_ROW, inStack && !last ? 'border-b border-b-surface-300' : 'border-b border-line last:border-b-0']"
            :data-testid="c.kind === 'pull' ? 'github-pull' : 'github-commit'"
          >
            <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
              <GithubThemeChip
                v-if="repoOf(c.repo)"
                :theme="repoOf(c.repo)!.theme"
                :color="repoOf(c.repo)!.color"
                :title="repoOf(c.repo)!.repo"
              />
              <span class="text-[15px] font-semibold text-ink">{{ c.title }}</span>
              <EuChip
                v-if="c.live === false"
                variant="pending"
                size="s"
                :title="c.repo === 'portal' ? 'Gemergt, noch nicht ausgerollt' : 'Noch nicht im Release-Zweig'"
                data-testid="github-not-live"
              >
                {{ notLive(c) }}
              </EuChip>
              <EuChip
                v-if="c.stack"
                size="s"
                :title="`Gestapelter PR: Teil ${c.stack.position} von ${c.stack.size} in Stack #${c.stack.number}`"
                data-testid="github-stack"
              >
                Stack {{ c.stack.position }}/{{ c.stack.size }}
              </EuChip>
              <DevPullTestChip
                v-if="c.test"
                :test="c.test"
              />
              <EuChip
                v-for="m in c.info?.migrations ?? []"
                :key="m"
                variant="danger"
                size="s"
                :title="`Neue Migration ${m}`"
                data-testid="github-migration"
              >
                DB {{ m.slice(0, 4) }}
              </EuChip>
              <span class="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[12px] text-ink-muted">
                <span
                  v-if="c.kind === 'commit'"
                  class="text-ink-dim"
                >Commit</span>
                <a
                  :href="c.url"
                  target="_blank"
                  rel="noopener"
                  class="text-accent-text no-underline hover:underline"
                >{{ c.label }}</a>
                <span>{{ c.author }}</span>
                <span>{{ fmtSlotTime(c.at) }}</span>
              </span>
            </div>
            <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-ink-muted">
              <span
                v-if="c.info"
                class="font-mono"
                data-testid="github-size"
              ><span class="text-ok-text">+{{ c.info.additions }}</span> <span class="text-danger-text">−{{ c.info.deletions }}</span> · {{ c.info.changedFiles }} Dateien</span>
              <span
                v-else-if="c.kind === 'commit'"
                class="font-mono"
              >direkt auf {{ repoOf(c.repo)?.branch }}</span>
              <span class="flex-1" />
              <EuButton
                v-if="c.kind === 'pull' && c.repo === 'portal'"
                size="s"
                variant="ghost"
                data-testid="github-pull-detail"
                @click="openDetail(c.number)"
              >
                Details
              </EuButton>
              <NuxtLink
                v-if="c.changelog?.status === 'taken' && c.changelog.entryId"
                :to="`/portal/changelog/redaktion?id=${c.changelog.entryId}`"
                class="no-underline"
                data-testid="github-in-changelog"
              >
                <EuChip
                  variant="ok"
                  size="s"
                >
                  {{ c.changelog.edition ? `Im Changelog · ${c.changelog.edition}` : 'Im Changelog-Entwurf' }}
                </EuChip>
              </NuxtLink>
              <EuChip
                v-else-if="c.changelog?.status === 'internal'"
                size="s"
              >
                Intern
              </EuChip>
              <EuButton
                v-else
                size="s"
                :disabled="taking === c.key"
                data-testid="github-take"
                @click="take(c)"
              >
                In Entwurf übernehmen
              </EuButton>
            </div>
            <div class="mt-1.5 flex flex-col gap-1.5 text-[13px] text-ink-soft">
              <details v-if="c.body.length">
                <summary class="cursor-pointer text-ink-muted select-none">
                  Beschreibung
                </summary>
                <div class="mt-2 flex flex-col gap-1.5 leading-normal">
                  <template
                    v-for="(b, bi) in c.body"
                    :key="bi"
                  >
                    <h3
                      v-if="b.kind === 'h'"
                      class="m-0 mt-1 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase"
                    >
                      {{ b.text }}
                    </h3>
                    <p
                      v-else-if="b.kind === 'li'"
                      class="m-0 pl-4 -indent-3"
                    >
                      • {{ b.text }}
                    </p>
                    <p
                      v-else
                      class="m-0"
                    >
                      {{ b.text }}
                    </p>
                  </template>
                </div>
              </details>
              <details
                v-if="c.kind === 'pull'"
                data-testid="github-commits"
                @toggle="openCommits(c, $event)"
              >
                <summary class="cursor-pointer text-ink-muted select-none">
                  Commits
                </summary>
                <template v-if="commits[c.key]">
                  <p
                    v-if="commits[c.key]!.state === 'loading'"
                    class="m-0 mt-2 text-ink-muted"
                  >
                    Lädt …
                  </p>
                  <p
                    v-else-if="commits[c.key]!.state === 'error'"
                    class="m-0 mt-2 text-danger-text"
                  >
                    {{ (commits[c.key] as { message: string }).message }}
                  </p>
                  <ul
                    v-else
                    class="m-0 mt-2 flex list-none flex-col gap-1 p-0"
                  >
                    <li
                      v-for="cm in (commits[c.key] as { list: PullCommit[] }).list"
                      :key="cm.sha"
                      class="flex flex-wrap items-baseline gap-x-2.5"
                    >
                      <a
                        :href="cm.url"
                        target="_blank"
                        rel="noopener"
                        class="font-mono text-[12px] text-ink-muted no-underline hover:underline"
                      >{{ cm.shortSha }}</a>
                      <span>{{ cm.title }}</span>
                    </li>
                  </ul>
                </template>
              </details>
            </div>
          </li>
        </template>
      </ul>
    </section>

    <div
      v-if="hasMore || moreError"
      class="flex flex-wrap items-center justify-center gap-3"
    >
      <EuButton
        v-if="hasMore"
        :disabled="loading"
        data-testid="github-more"
        @click="loadMore"
      >
        {{ loading ? 'Lädt …' : 'Ältere laden' }}
      </EuButton>
      <span
        v-if="moreError"
        class="text-[13px] text-danger-text"
      >{{ moreError }}</span>
    </div>

    <template v-if="detail">
      <div
        class="fixed inset-0 z-40 bg-black/50"
        aria-hidden="true"
        @click="openDetail(null)"
      />
      <DevPullDrawer
        :number="detail"
        @close="openDetail(null)"
        @merged="onMerged"
        @reviewed="refresh"
      />
    </template>
  </div>
</template>

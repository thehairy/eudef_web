<script setup lang="ts">
/*
 * 07.1 GitHub-Changelog, nur für Superuser: je gemergtem Pull Request ein Eintrag, zuletzt gemergte oben, nach Tagen
 * gruppiert. Je PR Titel, Nummer, Autor und Uhrzeit, aufklappbar die Beschreibung und die einzelnen Commits.
 * Deploy-PRs (main → netcup) und Merge-Commits erscheinen nicht. Was gemergt, aber noch nicht ausgerollt ist,
 * trägt „NOCH NICHT LIVE“. Oben der letzte Deploy und offene PRs in den Entwicklungszweig („In Arbeit“ = Entwurf,
 * „Im Test“ = bereit zur Prüfung). Je PR Umfang und neue Migrationen (mit NUXT_GITHUB_TOKEN) und der Stand im Changelog;
 * „In Entwurf übernehmen“ legt einen Punkt im neuesten Changelog-Entwurf an. Gestapelte PRs tragen „STACK 2/3“.
 * „Aktualisieren“ fragt GitHub sofort neu statt nach bis zu 10 Minuten (Server: höchstens alle 30 Sekunden).
 */
import { berlinDate, formatGermanDate } from '@eudef/domain'
import { apiError, fmtSlotTime, fmtWhen } from '~/utils/format'
import { stackRows } from '~/utils/github-stacks'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'GitHub-Changelog · EUDEF', robots: 'noindex' })

const search = ref('')
const q = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => (q.value = v.trim()), 300)
})

const filter = ref<'all' | 'pending' | 'migration' | 'nochangelog'>('all')
const FILTERS = [
  { key: 'all', label: 'Alle' },
  { key: 'pending', label: 'Noch nicht live' },
  { key: 'migration', label: 'Mit Migration' },
  { key: 'nochangelog', label: 'Nicht im Changelog' },
] as const
const { data, error, pending, refresh } = await useFetch('/api/github/pulls', { query: { q, filter } })
const toast = useToast()
const taking = ref<number | null>(null)
async function take(n: number) {
  taking.value = n
  try {
    await $fetch(`/api/github/pulls/${n}/take`, { method: 'POST' })
    toast.add({ title: `#${n} steht jetzt im neuesten Changelog-Entwurf.`, color: 'success' })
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
    const r = await $fetch('/api/github/pulls', { query: { q: q.value, filter: filter.value, refresh: 1 } })
    data.value = r
    for (const k of Object.keys(commits)) delete commits[Number(k)]
    if (r.stale) toast.add({ title: 'GitHub ist gerade nicht erreichbar, es bleibt beim letzten Stand.', color: 'warning' })
    else if (r.fetchedAt === before) toast.add({ title: 'Der Stand ist erst wenige Sekunden alt. In 30 Sekunden geht es wieder.', color: 'neutral' })
    else toast.add({ title: `Aktualisiert, Stand ${fmtSlotTime(r.fetchedAt)}.`, color: 'success' })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    refreshing.value = false
  }
}
type PullEntry = NonNullable<typeof data.value>['pulls'][number]

const extra = ref<PullEntry[]>([])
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
    const next = await $fetch('/api/github/pulls', { query: { page: page.value + 1, q: q.value, filter: filter.value } })
    page.value += 1
    extra.value.push(...next.pulls)
    hasMore.value = next.hasMore
  }
  catch (e) {
    moreError.value = apiError(e).message
  }
  finally {
    loading.value = false
  }
}

const all = computed<PullEntry[]>(() => {
  const seen = new Set<number>()
  return [...(data.value?.pulls ?? []), ...extra.value].filter(p => !seen.has(p.number) && seen.add(p.number))
})
const days = computed(() => {
  const groups: { day: string, pulls: PullEntry[] }[] = []
  for (const p of all.value) {
    const day = berlinDate(new Date(p.mergedAt))
    const last = groups.at(-1)
    if (last?.day === day) last.pulls.push(p)
    else groups.push({ day, pulls: [p] })
  }
  // Gestapelte PRs eines Tages als Block, oberster PR zuerst
  return groups.map(g => ({ day: g.day, rows: stackRows(g.pulls) }))
})
const openRows = computed(() => stackRows(data.value?.open ?? []))

/* Stack-Block: Kopfzeile und linke Akzentkante, letzte Zeile schließt den Block mit normaler Trennlinie */
const STACK_ROW = 'border-l-2 border-l-accent bg-surface-300/40 pl-[18px]'
function stackHead(h: { number: number, size: number, shown: number }) {
  return h.shown < h.size ? `Stack #${h.number} · ${h.shown} von ${h.size} PRs` : `Stack #${h.number} · ${h.size} PRs`
}

/* Commits je PR erst beim Aufklappen laden */
interface PullCommit { sha: string, shortSha: string, url: string, title: string, author: string, date: string }
type CommitState = { state: 'loading' } | { state: 'error', message: string } | { state: 'ok', list: PullCommit[] }
const commits = reactive<Record<number, CommitState>>({})
async function openCommits(n: number, ev: Event) {
  if (!(ev.target as HTMLDetailsElement).open || commits[n]) return
  commits[n] = { state: 'loading' }
  try {
    const r = await $fetch<{ commits: PullCommit[] }>(`/api/github/pulls/${n}/commits`)
    commits[n] = { state: 'ok', list: r.commits }
  }
  catch (e) {
    commits[n] = { state: 'error', message: apiError(e).message }
  }
}
</script>

<template>
  <PortalPage
    title="GitHub-Changelog"
    crumb="Changelog / GitHub"
  >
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
          Jede Änderung am Portal-Code als Pull Request, wie sie auf GitHub steht – die zuletzt übernommenen oben. Nur für Superuser sichtbar.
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
            >↻</span>
            {{ refreshing ? 'Aktualisiert …' : 'Aktualisieren' }}
          </EuButton>
          <EuButton
            v-if="data.deployUrl && data.pendingCount"
            :href="data.deployUrl"
            target="_blank"
            rel="noopener"
            size="s"
            data-testid="github-deploy"
          >
            Deploy-PR anlegen ↗
          </EuButton>
          <EuButton
            :href="data.repoUrl"
            target="_blank"
            rel="noopener"
            size="s"
          >
            Repo auf GitHub ↗
          </EuButton>
        </div>
      </div>

      <EuStats min="180px">
        <EuStat
          v-if="data.liveSince"
          label="LIVE SEIT"
          :value="fmtWhen(data.liveSince)"
          sub="letzter Deploy"
          data-testid="github-live-since"
        />
        <EuStat
          v-if="data.pendingCount !== null"
          label="NOCH NICHT LIVE"
          :value="data.pendingCount"
          sub="gemergt, noch nicht ausgerollt"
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
          :sub="q ? 'gemergte Pull Requests' : 'gemergte Pull Requests'"
        />
        <EuStat
          label="STAND"
          :value="fmtSlotTime(data.fetchedAt)"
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
        GitHub war gerade nicht erreichbar. Angezeigt wird der Stand von {{ fmtWhen(data.fetchedAt) }}.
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
        <EuField
          label="Suche"
          class="ml-auto w-full max-w-[340px]"
        >
          <EuInput
            v-model="search"
            type="search"
            placeholder="Titel, Beschreibung, PR-Nummer, Autor …"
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
          <span class="text-ink-dim">{{ data.open.length }} offene PRs, noch nicht in main gemergt</span>
        </h2>
        <ul class="m-0 flex list-none flex-col p-0">
          <template
            v-for="{ pull: o, head, inStack, last } in openRows"
            :key="o.number"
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
                <span class="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[12px] text-ink-muted">
                  <a
                    :href="o.url"
                    target="_blank"
                    rel="noopener"
                    class="text-accent-text no-underline hover:underline"
                  >#{{ o.number }}</a>
                  <span>{{ o.author }}</span>
                  <span v-if="o.updatedAt">geändert {{ fmtWhen(o.updatedAt) }}</span>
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
        v-else-if="data.openError"
        class="m-0 text-[13px] text-ink-muted"
      >
        Offene PRs: {{ data.openError }}
      </p>

      <p
        v-if="!days.length"
        class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
      >
        {{ q ? 'Keine Treffer.' : 'Noch keine Änderungen.' }}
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
            v-for="{ pull: p, head, inStack, last } in g.rows"
            :key="p.number"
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
              data-testid="github-pull"
            >
              <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                <span class="text-[15px] font-semibold text-ink">{{ p.title }}</span>
                <EuChip
                  v-if="p.live === false"
                  variant="pending"
                  size="s"
                >
                  Noch nicht live
                </EuChip>
                <EuChip
                  v-if="p.stack"
                  size="s"
                  :title="`Gestapelter PR: Teil ${p.stack.position} von ${p.stack.size} in Stack #${p.stack.number}`"
                  data-testid="github-stack"
                >
                  Stack {{ p.stack.position }}/{{ p.stack.size }}
                </EuChip>
                <EuChip
                  v-for="m in p.info?.migrations ?? []"
                  :key="m"
                  variant="danger"
                  size="s"
                  :title="`Neue Migration ${m}`"
                  data-testid="github-migration"
                >
                  DB {{ m.slice(0, 4) }}
                </EuChip>
                <span class="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[12px] text-ink-muted">
                  <a
                    :href="p.url"
                    target="_blank"
                    rel="noopener"
                    class="text-accent-text no-underline hover:underline"
                  >#{{ p.number }}</a>
                  <span>{{ p.author }}</span>
                  <span>{{ fmtSlotTime(p.mergedAt) }}</span>
                </span>
              </div>
              <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-ink-muted">
                <span
                  v-if="p.info"
                  class="font-mono"
                  data-testid="github-size"
                ><span class="text-ok-text">+{{ p.info.additions }}</span> <span class="text-danger-text">−{{ p.info.deletions }}</span> · {{ p.info.changedFiles }} Dateien</span>
                <span class="flex-1" />
                <NuxtLink
                  v-if="p.changelog?.status === 'taken' && p.changelog.entryId"
                  :to="`/portal/changelog/redaktion?id=${p.changelog.entryId}`"
                  class="no-underline"
                  data-testid="github-in-changelog"
                >
                  <EuChip
                    variant="ok"
                    size="s"
                  >
                    {{ p.changelog.edition ? `Im Changelog · ${p.changelog.edition}` : 'Im Changelog-Entwurf' }}
                  </EuChip>
                </NuxtLink>
                <EuChip
                  v-else-if="p.changelog?.status === 'internal'"
                  size="s"
                >
                  Intern
                </EuChip>
                <EuButton
                  v-else
                  size="s"
                  :disabled="taking === p.number"
                  data-testid="github-take"
                  @click="take(p.number)"
                >
                  In Entwurf übernehmen
                </EuButton>
              </div>
              <div class="mt-1.5 flex flex-col gap-1.5 text-[13px] text-ink-soft">
                <details v-if="p.body.length">
                  <summary class="cursor-pointer text-ink-muted select-none">
                    Beschreibung
                  </summary>
                  <div class="mt-2 flex flex-col gap-1.5 leading-normal">
                    <template
                      v-for="(b, bi) in p.body"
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
                  data-testid="github-commits"
                  @toggle="openCommits(p.number, $event)"
                >
                  <summary class="cursor-pointer text-ink-muted select-none">
                    Commits
                  </summary>
                  <template v-if="commits[p.number]">
                    <p
                      v-if="commits[p.number]!.state === 'loading'"
                      class="m-0 mt-2 text-ink-muted"
                    >
                      Lädt …
                    </p>
                    <p
                      v-else-if="commits[p.number]!.state === 'error'"
                      class="m-0 mt-2 text-danger-text"
                    >
                      {{ (commits[p.number] as { message: string }).message }}
                    </p>
                    <ul
                      v-else
                      class="m-0 mt-2 flex list-none flex-col gap-1 p-0"
                    >
                      <li
                        v-for="c in (commits[p.number] as { list: PullCommit[] }).list"
                        :key="c.sha"
                        class="flex flex-wrap items-baseline gap-x-2.5"
                      >
                        <a
                          :href="c.url"
                          target="_blank"
                          rel="noopener"
                          class="font-mono text-[12px] text-ink-muted no-underline hover:underline"
                        >{{ c.shortSha }}</a>
                        <span>{{ c.title }}</span>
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
    </div>
  </PortalPage>
</template>

<script setup lang="ts">
/*
 * 07.1 GitHub-Changelog, nur für Superuser: je gemergtem Pull Request ein Eintrag, zuletzt gemergte oben, nach Tagen
 * gruppiert. Je PR Titel, Nummer, Autor und Uhrzeit, aufklappbar die Beschreibung und die einzelnen Commits.
 * Deploy-PRs (main → netcup) und Merge-Commits erscheinen nicht. Was gemergt, aber noch nicht ausgerollt ist,
 * trägt „NOCH NICHT LIVE“.
 */
import { berlinDate, formatGermanDate } from '@eudef/domain'
import { apiError, fmtSlotTime, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'GitHub-Changelog · EUDEF', robots: 'noindex' })

const search = ref('')
const q = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => (q.value = v.trim()), 300)
})

const { data, error, pending } = await useFetch('/api/github/pulls', { query: { q } })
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
    const next = await $fetch('/api/github/pulls', { query: { page: page.value + 1, q: q.value } })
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
  return groups
})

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
        <EuButton
          :href="data.repoUrl"
          target="_blank"
          rel="noopener"
          size="s"
        >
          Repo auf GitHub ↗
        </EuButton>
      </div>

      <EuStats min="200px">
        <EuStat
          :label="q ? 'TREFFER' : 'ÄNDERUNGEN'"
          :value="data.total"
          sub="gemergte Pull Requests"
        />
        <EuStat
          v-if="data.pendingCount !== null"
          label="NOCH NICHT LIVE"
          :value="data.pendingCount"
          sub="gemergt, noch nicht ausgerollt"
          data-testid="github-pending"
        />
        <EuStat
          label="STAND"
          :value="fmtSlotTime(data.fetchedAt)"
          :sub="data.stale ? 'GitHub nicht erreichbar, letzter Stand' : 'wird alle 10 Minuten aktualisiert'"
        />
      </EuStats>

      <EuNotice
        v-if="data.stale"
        variant="warn"
      >
        GitHub war gerade nicht erreichbar. Angezeigt wird der Stand von {{ fmtWhen(data.fetchedAt) }}.
      </EuNotice>

      <EuField label="Suche">
        <EuInput
          v-model="search"
          type="search"
          placeholder="Titel, Beschreibung, PR-Nummer, Autor …"
          data-testid="github-search"
        />
      </EuField>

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
          <li
            v-for="p in g.pulls"
            :key="p.number"
            class="border-b border-line px-5 py-3 last:border-b-0"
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

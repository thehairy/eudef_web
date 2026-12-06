<script setup lang="ts">
/*
 * 07.1 GitHub-Changelog, nur für Superuser: alle Commits des Portal-Repos (Entwicklungszweig), neueste oben, nach Tagen
 * gruppiert. Je Commit Titel, PR, Kurz-SHA, Autor und Uhrzeit, aufklappbar die ganze Beschreibung. Was auf dem
 * Entwicklungszweig liegt, aber noch nicht ausgerollt ist, trägt „NOCH NICHT LIVE“.
 */
import { berlinDate, formatGermanDate } from '@eudef/domain'
import { apiError, fmtSlotTime, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'GitHub-Changelog · EUDEF', robots: 'noindex' })

const { data, error } = await useFetch('/api/github/commits')
type CommitEntry = NonNullable<typeof data.value>['commits'][number]

const extra = ref<CommitEntry[]>([])
const page = ref(1)
const hasMore = ref(false)
const loading = ref(false)
const moreError = ref('')
watch(data, (d) => {
  if (d) hasMore.value = d.hasMore
}, { immediate: true })

async function loadMore() {
  loading.value = true
  moreError.value = ''
  try {
    const next = await $fetch('/api/github/commits', { query: { page: page.value + 1 } })
    page.value += 1
    extra.value.push(...next.commits)
    hasMore.value = next.hasMore
  }
  catch (e) {
    moreError.value = apiError(e).message
  }
  finally {
    loading.value = false
  }
}

const search = ref('')
const all = computed<CommitEntry[]>(() => {
  const seen = new Set<string>()
  return [...(data.value?.commits ?? []), ...extra.value].filter(c => !seen.has(c.sha) && seen.add(c.sha))
})
const shown = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return all.value
  return all.value.filter(c =>
    `${c.title}\n${c.body}\n${c.author}\n${c.shortSha}\n${c.pr ? `#${c.pr}` : ''}`.toLowerCase().includes(q))
})
const days = computed(() => {
  const groups: { day: string, commits: CommitEntry[] }[] = []
  for (const c of shown.value) {
    const day = berlinDate(new Date(c.date))
    const last = groups.at(-1)
    if (last?.day === day) last.commits.push(c)
    else groups.push({ day, commits: [c] })
  }
  return groups
})
</script>

<template>
  <PortalPage
    title="GitHub-Changelog"
    crumb="Changelog / GitHub"
  >
    <p
      v-if="error"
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
          Alle Änderungen am Portal-Code, wie sie auf GitHub stehen – die neuesten oben. Nur für Superuser sichtbar.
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
          label="GELADEN"
          :value="all.length"
          :sub="hasMore ? 'weitere auf GitHub' : 'alle Commits'"
        />
        <EuStat
          v-if="data.pendingCount !== null"
          label="NOCH NICHT LIVE"
          :value="data.pendingCount"
          sub="im Code, noch nicht ausgerollt"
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

      <EuField label="Suche in geladenen Commits">
        <EuInput
          v-model="search"
          type="search"
          placeholder="Titel, Text, PR-Nummer, Autor …"
          data-testid="github-search"
        />
      </EuField>

      <p
        v-if="!days.length"
        class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
      >
        {{ all.length ? 'Keine Treffer in den geladenen Commits.' : 'Noch keine Commits.' }}
      </p>

      <section
        v-for="g in days"
        :key="g.day"
        class="rounded-md border border-line bg-surface-200"
        data-testid="github-day"
      >
        <h2 class="m-0 border-b border-line px-5 py-3 font-mono text-[12px] font-normal tracking-[0.06em] text-accent-text">
          {{ formatGermanDate(g.day) }}
        </h2>
        <ul class="m-0 flex list-none flex-col p-0">
          <li
            v-for="c in g.commits"
            :key="c.sha"
            class="border-b border-line px-5 py-3 last:border-b-0"
            data-testid="github-commit"
          >
            <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
              <span class="text-[15px] font-semibold text-ink">{{ c.title }}</span>
              <EuChip
                v-if="c.live === false"
                variant="pending"
                size="s"
              >
                Noch nicht live
              </EuChip>
              <span class="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[12px] text-ink-muted">
                <a
                  v-if="c.prUrl"
                  :href="c.prUrl"
                  target="_blank"
                  rel="noopener"
                  class="text-accent-text no-underline hover:underline"
                >#{{ c.pr }}</a>
                <a
                  :href="c.url"
                  target="_blank"
                  rel="noopener"
                  class="text-ink-muted no-underline hover:underline"
                >{{ c.shortSha }}</a>
                <span>{{ c.author }}</span>
                <span>{{ fmtSlotTime(c.date) }}</span>
              </span>
            </div>
            <details
              v-if="c.body"
              class="mt-1.5 text-[13px] text-ink-soft"
            >
              <summary class="cursor-pointer text-ink-muted select-none">
                Beschreibung
              </summary>
              <p class="m-0 mt-2 whitespace-pre-line leading-normal">
                {{ c.body }}
              </p>
            </details>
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
          {{ loading ? 'Lädt …' : 'Ältere Commits laden' }}
        </EuButton>
        <span
          v-if="moreError"
          class="text-[13px] text-danger-text"
        >{{ moreError }}</span>
      </div>
    </div>
  </PortalPage>
</template>

<script setup lang="ts">
/*
 * Entwicklerportal › 03 GitHub (nur Superuser; bisher 07.1 GitHub-Changelog im Einsatzportal).
 * Reiter „Änderungen“: alle Repos in einer Liste mit Thema-Chip, Live-Stand und Stand im Changelog.
 * Reiter „Repositories“: Portal-Repo (fest) und weitere Repos mit Thema, Quelle, Release-Zweig, Eingang und Zugriff.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'GitHub · Entwicklerportal · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
type Tab = 'aenderungen' | 'repos'
const tab = ref<Tab>(route.query.tab === 'repos' ? 'repos' : 'aenderungen')
watch(tab, t => router.replace({ query: t === 'repos' ? { tab: t } : {} }))
const TABS = [
  { key: 'aenderungen' as const, label: 'Änderungen' },
  { key: 'repos' as const, label: 'Repositories' },
]
const { data: repos, refresh: refreshRepos } = await useFetch('/api/dev/github/repos', { pick: ['repos'] })
const changes = ref<{ refresh: () => Promise<unknown> } | null>(null)
async function onReposChanged() {
  await refreshRepos()
  await changes.value?.refresh()
}
</script>

<template>
  <PortalPage title="GitHub">
    <div class="flex flex-col gap-5">
      <EuTabs
        v-model="tab"
        :items="TABS"
        label="GitHub"
        testid-prefix="github-tab-"
      />
      <DevGithubChanges
        v-if="tab === 'aenderungen'"
        ref="changes"
        :repos="repos?.repos ?? []"
        @manage="tab = 'repos'"
      />
      <DevGithubRepos
        v-else
        @changed="onReposChanged"
      />
    </div>
  </PortalPage>
</template>

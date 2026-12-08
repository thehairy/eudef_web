<script setup lang="ts">
/*
 * Eingang (07.1 Redaktion): Jede gemergte Änderung aus allen Repos (Portal-PRs, dazu Mods, Server-Skripte … aus dem
 * Entwicklerportal) mit einem Vorschlag für Mitglieder und dem Thema ihres Repos. Übernehmen hängt sie als Punkt an die
 * gewählte Ausgabe, „Zu Punkt“ nimmt sie in einen bestehenden Punkt auf, „Intern“ blendet sie aus. Oben filtern nach Repo.
 */
import { CHANGELOG_AREAS, CHANGELOG_LIMITS, CHANGELOG_TYPES, CHANGELOG_VISIBILITY, CHANGELOG_VISIBILITY_LABELS, type ChangelogItem, type ChangelogType, type ChangelogVisibility, changelogPlainText } from '@eudef/domain'
import { changelogTypeLabel } from '~/utils/changelog'
import { apiError, fmtWhen } from '~/utils/format'
import { themeHex } from '~/utils/github-theme'

interface InboxPr {
  /** „p:12“ (Portal-PR) bzw. „c:5“ (Änderung eines weiteren Repos) */
  key: string
  repo: string
  label: string
  number: number | null
  change: number | null
  title: string
  author: string
  url: string
  mergedAt: string
  suggestion: string
  type: ChangelogType
  area: string
  visibility: ChangelogVisibility
  fromSection: boolean
  status: 'open' | 'taken' | 'internal'
  entry: { edition: string | null, title: string, status: string | null } | null
}

const props = defineProps<{
  open: InboxPr[]
  decided: InboxPr[]
  /** Ausgaben, an die man anhängen kann (Entwürfe zuerst) */
  targets: { id: number, title: string, status: string, items: ChangelogItem[] }[]
  targetId: number | null
  githubReady: boolean
  repos: { key: string, theme: string, color: string, repo: string }[]
}>()
const emit = defineEmits<{ changed: [entryId?: number], target: [id: number | null] }>()
const toast = useToast()

const edits = reactive<Record<string, { type: ChangelogType, area: string, text: string, visibility: ChangelogVisibility, index: string }>>({})
function editOf(p: InboxPr) {
  if (!edits[p.key]) edits[p.key] = { type: p.type, area: p.area, text: p.suggestion, visibility: p.visibility, index: '' }
  return edits[p.key]!
}
const refOf = (p: InboxPr) => (p.change ? { change: p.change } : { number: p.number! })
const repoOf = (key: string) => props.repos.find(r => r.key === key)

/* Filter nach Repo: nur Repos mit offenen Einträgen; „Alle“ zuerst */
const repoFilter = ref('all')
const repoTabs = computed(() => {
  const counts = new Map<string, number>()
  for (const p of props.open) counts.set(p.repo, (counts.get(p.repo) ?? 0) + 1)
  return props.repos.filter(r => counts.has(r.key)).map(r => ({ ...r, n: counts.get(r.key)! }))
})
const shown = computed(() => (repoFilter.value === 'all' ? props.open : props.open.filter(p => p.repo === repoFilter.value)))
watch(repoTabs, (tabs) => {
  if (repoFilter.value !== 'all' && !tabs.some(r => r.key === repoFilter.value)) repoFilter.value = 'all'
})
function allInternal() {
  const list = shown.value
  return act({ op: 'internal', numbers: list.filter(p => p.number).map(p => p.number), changes: list.filter(p => p.change).map(p => p.change) }, 'Alle gezeigten als intern markiert.')
}
const target = computed({
  get: () => props.targetId,
  set: v => emit('target', v),
})
const targetItems = computed(() => props.targets.find(t => t.id === target.value)?.items ?? [])

const busy = ref(false)
async function act(body: Record<string, unknown>, ok: string) {
  busy.value = true
  try {
    const r = await $fetch<{ entryId?: number }>('/api/admin/changelog/inbox', { method: 'POST', body })
    toast.add({ title: ok, color: 'success' })
    emit('changed', r.entryId)
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
function take(p: InboxPr) {
  const e = editOf(p)
  return act({ op: 'take', ...refOf(p), entryId: target.value ?? undefined, item: { type: e.type, area: e.area, text: e.text, visibility: e.visibility } }, `${p.label} übernommen.`)
}
function attach(p: InboxPr) {
  const e = editOf(p)
  if (target.value === null || e.index === '') return
  return act({ op: 'attach', ...refOf(p), entryId: target.value, index: Number(e.index) }, `${p.label} zum Punkt hinzugefügt.`)
}
async function sync() {
  busy.value = true
  try {
    const r = await $fetch<{ added: number }>('/api/admin/changelog/inbox', { method: 'POST', body: { op: 'sync' } })
    toast.add({ title: r.added ? `${r.added} neue Änderungen im Eingang.` : 'Keine neuen Änderungen.', color: 'success' })
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div
    class="flex flex-col gap-4"
    data-testid="changelog-inbox"
  >
    <div class="flex flex-wrap items-end gap-3">
      <p class="m-0 flex-[1_1_360px] text-[14px] text-ink-soft">
        Jede gemergte Änderung aus allen Repos landet hier. Den Satz für Mitglieder liefert der Abschnitt „Für Mitglieder“ der Beschreibung, sonst der Titel. Anpassen, übernehmen oder als intern markieren.
      </p>
      <EuField
        label="Übernehmen in"
        size="s"
        class="w-[260px]"
      >
        <EuInput
          v-model="target"
          as="select"
          size="s"
          data-testid="inbox-target"
        >
          <option :value="null">
            Neuester Entwurf (sonst neuer)
          </option>
          <option
            v-for="t in targets"
            :key="t.id"
            :value="t.id"
          >
            {{ t.title }}{{ t.status === 'published' ? ' (veröffentlicht)' : '' }}
          </option>
        </EuInput>
      </EuField>
      <EuButton
        size="s"
        :disabled="busy || !githubReady"
        @click="sync"
      >
        Jetzt abgleichen
      </EuButton>
      <EuButton
        v-if="shown.length > 1"
        size="s"
        variant="ghost"
        :disabled="busy"
        @click="allInternal"
      >
        Alle als intern
      </EuButton>
    </div>
    <div
      v-if="repoTabs.length > 1"
      class="flex flex-wrap gap-2"
      role="group"
      aria-label="Repo"
    >
      <EuButton
        size="s"
        :aria-pressed="repoFilter === 'all'"
        data-testid="inbox-repo-all"
        @click="repoFilter = 'all'"
      >
        Alle · {{ open.length }}
      </EuButton>
      <EuButton
        v-for="r in repoTabs"
        :key="r.key"
        size="s"
        :aria-pressed="repoFilter === r.key"
        data-testid="inbox-repo"
        @click="repoFilter = r.key"
      >
        <span
          class="inline-block size-2 rounded-full"
          :style="{ background: themeHex(r.color) }"
        />
        {{ r.theme }} · {{ r.n }}
      </EuButton>
    </div>

    <EuNotice v-if="!githubReady">
      GitHub ist nicht eingerichtet (NUXT_GITHUB_REPO), der Eingang bleibt leer.
    </EuNotice>
    <p
      v-else-if="!open.length"
      class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
      data-testid="inbox-empty"
    >
      Der Eingang ist leer. Neue Änderungen kommen im Minutentakt dazu.
    </p>

    <EuCard
      v-for="p in shown"
      :key="p.key"
      data-testid="inbox-pr"
    >
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line px-5 py-3">
        <GithubThemeChip
          v-if="repoOf(p.repo)"
          :theme="repoOf(p.repo)!.theme"
          :color="repoOf(p.repo)!.color"
          :title="repoOf(p.repo)!.repo"
        />
        <a
          :href="p.url"
          target="_blank"
          rel="noopener"
          class="font-mono text-[13px] text-accent-text no-underline hover:underline"
        >{{ p.label }}</a>
        <span class="text-[14px] font-semibold">{{ p.title }}</span>
        <EuChip
          v-if="p.fromSection"
          size="s"
          variant="ok"
        >
          Für Mitglieder
        </EuChip>
        <span class="ml-auto font-mono text-[12px] text-ink-muted">{{ p.author }} · {{ fmtWhen(p.mergedAt) }}</span>
      </div>
      <div class="flex flex-col gap-2.5 px-5 py-3.5">
        <div class="flex flex-wrap items-end gap-2.5">
          <EuField
            label="Art"
            size="s"
            class="w-[140px]"
          >
            <EuInput
              v-model="editOf(p).type"
              as="select"
              size="s"
            >
              <option
                v-for="t in CHANGELOG_TYPES"
                :key="t"
                :value="t"
              >
                {{ changelogTypeLabel(t) }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="Bereich"
            size="s"
            class="w-[170px]"
          >
            <EuInput
              v-model="editOf(p).area"
              size="s"
              list="inbox-areas"
              :maxlength="CHANGELOG_LIMITS.area"
            />
          </EuField>
          <EuField
            label="Sichtbar für"
            size="s"
            class="w-[150px]"
          >
            <EuInput
              v-model="editOf(p).visibility"
              as="select"
              size="s"
            >
              <option
                v-for="v in CHANGELOG_VISIBILITY"
                :key="v"
                :value="v"
              >
                {{ CHANGELOG_VISIBILITY_LABELS[v] }}
              </option>
            </EuInput>
          </EuField>
        </div>
        <EuInput
          v-model="editOf(p).text"
          as="textarea"
          rows="2"
          :maxlength="CHANGELOG_LIMITS.text"
          :aria-label="`Satz für Mitglieder zu ${p.label}`"
          data-testid="inbox-text"
        />
        <div class="flex flex-wrap items-center gap-2">
          <EuButton
            size="s"
            variant="primary"
            :disabled="busy || !editOf(p).text.trim()"
            data-testid="inbox-take"
            @click="take(p)"
          >
            Übernehmen
          </EuButton>
          <template v-if="target !== null && targetItems.length">
            <EuInput
              v-model="editOf(p).index"
              as="select"
              size="s"
              class="max-w-[260px]"
              :aria-label="`Punkt für ${p.label}`"
            >
              <option value="">
                Zu Punkt hinzufügen …
              </option>
              <option
                v-for="(it, ix) in targetItems"
                :key="ix"
                :value="String(ix)"
              >
                {{ ix + 1 }}. {{ changelogPlainText(it.text).slice(0, 50) }}
              </option>
            </EuInput>
            <EuButton
              size="s"
              :disabled="busy || editOf(p).index === ''"
              @click="attach(p)"
            >
              Zusammenfassen
            </EuButton>
          </template>
          <span class="flex-1" />
          <EuButton
            size="s"
            variant="ghost"
            :disabled="busy"
            data-testid="inbox-internal"
            @click="act({ op: 'internal', ...(p.change ? { changes: [p.change] } : { numbers: [p.number] }) }, `${p.label} als intern markiert.`)"
          >
            Intern, nicht zeigen
          </EuButton>
        </div>
      </div>
    </EuCard>
    <datalist id="inbox-areas">
      <option
        v-for="a in CHANGELOG_AREAS"
        :key="a"
        :value="a"
      />
    </datalist>

    <details
      v-if="decided.length"
      class="rounded-md border border-line bg-surface-200"
    >
      <summary class="cursor-pointer px-5 py-3 text-[13px] text-ink-muted select-none">
        Erledigt ({{ decided.length }})
      </summary>
      <ul class="m-0 flex list-none flex-col p-0">
        <li
          v-for="p in decided"
          :key="p.key"
          class="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-5 py-2.5 text-[13px]"
          data-testid="inbox-decided"
        >
          <GithubThemeChip
            v-if="repoOf(p.repo)"
            :theme="repoOf(p.repo)!.theme"
            :color="repoOf(p.repo)!.color"
          />
          <a
            :href="p.url"
            target="_blank"
            rel="noopener"
            class="font-mono text-accent-text no-underline hover:underline"
          >{{ p.label }}</a>
          <span class="min-w-0 flex-1 truncate">{{ p.title }}</span>
          <EuChip
            size="s"
            :variant="p.status === 'taken' ? 'ok' : 'muted'"
          >
            {{ p.status === 'taken' ? (p.entry?.edition ? `Ausgabe ${p.entry.edition}` : `In „${p.entry?.title ?? '?'}“`) : 'Intern' }}
          </EuChip>
          <EuButton
            size="s"
            variant="ghost"
            :disabled="busy"
            @click="act({ op: 'reopen', ...refOf(p) }, `${p.label} ist wieder im Eingang.`)"
          >
            Zurück in den Eingang
          </EuButton>
        </li>
      </ul>
    </details>
  </div>
</template>

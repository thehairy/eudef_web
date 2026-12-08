<script setup lang="ts">
/*
 * Redaktion › „+ Änderung verknüpfen“: Suche über alle Repos (Portal-PRs, Mods, Server-Skripte …), auch über
 * Änderungen, die im Eingang schon erledigt sind. Haken setzen bzw. entfernen und übernehmen; was die Suche gerade
 * nicht zeigt, bleibt verknüpft. Die Verweise sieht nur die Redaktion; „Sobald live“ wartet auf alle verknüpften.
 */
import { apiError, fmtWhen } from '~/utils/format'

export interface ChangeRef { id: number, repo: string, kind: 'pull' | 'commit', label: string, title: string, url: string, live: boolean }

const props = defineProps<{
  index: number
  prs: number[]
  changes: number[]
  repos: { key: string, theme: string, color: string }[]
}>()
const emit = defineEmits<{ close: [], apply: [v: { prs: number[], changes: number[], refs: ChangeRef[] }] }>()

const search = ref('')
const q = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => (q.value = v.trim()), 250)
})
const repo = ref('all')
const { data, error, pending } = useFetch('/api/admin/changelog/changes', { query: { q, repo } })
type Entry = NonNullable<typeof data.value>['changes'][number]
const repoOf = (key: string) => props.repos.find(r => r.key === key)

/* Auswahl je Eintrag; ohne Eintrag gilt der Stand des Punkts */
const sel = reactive<Record<string, boolean>>({})
function linked(e: Entry) {
  if (e.repo === 'portal') return e.number !== null && props.prs.includes(e.number)
  return e.change !== null && props.changes.includes(e.change)
}
function checked(e: Entry) {
  return sel[e.key] ?? linked(e)
}
const seen = new Map<string, Entry>()
watch(data, (d) => {
  for (const e of d?.changes ?? []) seen.set(e.key, e)
}, { immediate: true })

const toast = useToast()
const busy = ref(false)
async function apply() {
  busy.value = true
  try {
    const prs = new Set(props.prs)
    const changes = new Set(props.changes)
    const refs: ChangeRef[] = []
    for (const [key, on] of Object.entries(sel)) {
      const e = seen.get(key)
      if (!e || on === linked(e)) continue
      if (e.repo === 'portal') {
        if (!on) prs.delete(e.number!)
        else {
          // Im Eingang sicherstellen, damit der PR dort als übernommen gilt
          if (!e.known) await $fetch('/api/admin/changelog/changes', { method: 'POST', body: { repo: e.repo, ref: e.ref } })
          prs.add(e.number!)
        }
        continue
      }
      if (!on) {
        if (e.change) changes.delete(e.change)
        continue
      }
      let id = e.change
      if (!id) {
        const r = await $fetch<{ change?: number }>('/api/admin/changelog/changes', { method: 'POST', body: { repo: e.repo, ref: e.ref } })
        id = r.change ?? null
      }
      if (!id) continue
      changes.add(id)
      refs.push({ id, repo: e.repo, kind: e.kind, label: e.label, title: e.title, url: e.url, live: e.live === true })
    }
    emit('apply', { prs: [...prs], changes: [...changes], refs })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div
    class="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4"
    @click.self="emit('close')"
  >
    <div
      class="flex max-h-[min(720px,92vh)] w-[min(720px,100%)] flex-col gap-3.5 rounded-lg border border-line-control bg-surface-100 p-5"
      role="dialog"
      aria-modal="true"
      :aria-label="`Änderung verknüpfen, Punkt ${index + 1}`"
      data-testid="link-dialog"
    >
      <div class="flex items-center justify-between gap-3">
        <h2 class="m-0 font-display text-[22px] font-bold uppercase">
          Änderung verknüpfen · Punkt {{ index + 1 }}
        </h2>
        <EuButton
          size="icon"
          variant="ghost"
          aria-label="Schließen"
          @click="emit('close')"
        >
          ×
        </EuButton>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <EuInput
          v-model="search"
          type="search"
          class="flex-[1_1_240px]"
          placeholder="Suche: Titel, #Nummer, Commit, Thema …"
          data-testid="link-search"
        />
        <div
          class="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Repo"
        >
          <EuButton
            size="s"
            :aria-pressed="repo === 'all'"
            @click="repo = 'all'"
          >
            Alle
          </EuButton>
          <EuButton
            v-for="r in repos"
            :key="r.key"
            size="s"
            :aria-pressed="repo === r.key"
            @click="repo = r.key"
          >
            {{ r.theme }}
          </EuButton>
        </div>
      </div>
      <p
        v-if="error"
        class="m-0 text-[13px] text-danger-text"
      >
        {{ apiError(error).message }}
      </p>
      <p
        v-for="e in data?.errors ?? []"
        :key="e.key"
        class="m-0 text-[12px] text-warn-text"
      >
        {{ repoOf(e.key)?.theme ?? e.key }}: {{ e.error }}
      </p>
      <div
        class="min-h-[160px] overflow-y-auto rounded-md border border-line"
        :class="pending && 'opacity-60'"
      >
        <p
          v-if="data && !data.changes.length"
          class="m-0 p-4 text-[14px] text-ink-muted"
        >
          Keine Treffer.
        </p>
        <label
          v-for="e in data?.changes ?? []"
          :key="e.key"
          class="flex cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-line px-3.5 py-2.5 text-[13px] first:border-t-0 hover:bg-surface-200"
          data-testid="link-row"
        >
          <input
            type="checkbox"
            class="m-0 size-4.5 [accent-color:var(--accent)]"
            :checked="checked(e)"
            @change="sel[e.key] = ($event.target as HTMLInputElement).checked"
          >
          <GithubThemeChip
            v-if="repoOf(e.repo)"
            :theme="repoOf(e.repo)!.theme"
            :color="repoOf(e.repo)!.color"
          />
          <span class="font-mono text-accent-text">{{ e.label }}</span>
          <span class="min-w-0 flex-1 truncate text-ink">{{ e.title }}</span>
          <span class="text-[12px] text-ink-dim">{{ fmtWhen(e.at) }}{{ e.live === false ? ' · noch nicht live' : '' }}</span>
        </label>
      </div>
      <p class="m-0 text-[12px] text-ink-dim">
        Gesucht wird in allen eingetragenen Repos (gemergte PRs, bei Commit-Repos die letzten 100 Commits). Die Verweise sieht nur die Redaktion; „Sobald live“ wartet auf alle verknüpften.
      </p>
      <div class="flex justify-end gap-2.5">
        <EuButton @click="emit('close')">
          Abbrechen
        </EuButton>
        <EuButton
          variant="primary"
          :disabled="busy"
          data-testid="link-apply"
          @click="apply"
        >
          Übernehmen
        </EuButton>
      </div>
    </div>
  </div>
</template>

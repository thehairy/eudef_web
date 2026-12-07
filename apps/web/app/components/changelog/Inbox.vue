<script setup lang="ts">
/*
 * Eingang (07.2 Redaktion): Jeder gemergte PR mit einem Vorschlag für Mitglieder. Übernehmen hängt ihn als Punkt an die
 * gewählte Ausgabe, „Zu Punkt“ nimmt ihn in einen bestehenden Punkt auf, „Intern“ blendet ihn aus.
 */
import { CHANGELOG_AREAS, CHANGELOG_LIMITS, CHANGELOG_TYPES, CHANGELOG_VISIBILITY, CHANGELOG_VISIBILITY_LABELS, type ChangelogItem, type ChangelogType, type ChangelogVisibility, changelogPlainText } from '@eudef/domain'
import { changelogTypeLabel } from '~/utils/changelog'
import { apiError, fmtWhen } from '~/utils/format'

interface InboxPr {
  number: number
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
}>()
const emit = defineEmits<{ changed: [entryId?: number], target: [id: number | null] }>()
const toast = useToast()

const edits = reactive<Record<number, { type: ChangelogType, area: string, text: string, visibility: ChangelogVisibility, index: string }>>({})
function editOf(p: InboxPr) {
  if (!edits[p.number]) edits[p.number] = { type: p.type, area: p.area, text: p.suggestion, visibility: p.visibility, index: '' }
  return edits[p.number]!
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
  return act({ op: 'take', number: p.number, entryId: target.value ?? undefined, item: { type: e.type, area: e.area, text: e.text, visibility: e.visibility } }, `#${p.number} übernommen.`)
}
function attach(p: InboxPr) {
  const e = editOf(p)
  if (target.value === null || e.index === '') return
  return act({ op: 'attach', number: p.number, entryId: target.value, index: Number(e.index) }, `#${p.number} zum Punkt hinzugefügt.`)
}
async function sync() {
  busy.value = true
  try {
    const r = await $fetch<{ added: number }>('/api/admin/changelog/inbox', { method: 'POST', body: { op: 'sync' } })
    toast.add({ title: r.added ? `${r.added} neue PRs im Eingang.` : 'Keine neuen PRs.', color: 'success' })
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
        Jeder gemergte PR landet hier. Den Satz für Mitglieder liefert der Abschnitt „Für Mitglieder“ der PR-Beschreibung, sonst der Titel. Anpassen, übernehmen oder als intern markieren.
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
        v-if="open.length > 1"
        size="s"
        variant="ghost"
        :disabled="busy"
        @click="act({ op: 'internal', numbers: open.map(p => p.number) }, 'Alle offenen als intern markiert.')"
      >
        Alle als intern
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
      Der Eingang ist leer. Neue PRs kommen im Minutentakt dazu.
    </p>

    <EuCard
      v-for="p in open"
      :key="p.number"
      data-testid="inbox-pr"
    >
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line px-5 py-3">
        <a
          :href="p.url"
          target="_blank"
          rel="noopener"
          class="font-mono text-[13px] text-accent-text no-underline hover:underline"
        >#{{ p.number }}</a>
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
          :aria-label="`Satz für Mitglieder zu #${p.number}`"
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
              :aria-label="`Punkt für #${p.number}`"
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
            @click="act({ op: 'internal', numbers: [p.number] }, `#${p.number} als intern markiert.`)"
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
          :key="p.number"
          class="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-5 py-2.5 text-[13px]"
          data-testid="inbox-decided"
        >
          <a
            :href="p.url"
            target="_blank"
            rel="noopener"
            class="font-mono text-accent-text no-underline hover:underline"
          >#{{ p.number }}</a>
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
            @click="act({ op: 'reopen', number: p.number }, `#${p.number} ist wieder im Eingang.`)"
          >
            Zurück in den Eingang
          </EuButton>
        </li>
      </ul>
    </details>
  </div>
</template>

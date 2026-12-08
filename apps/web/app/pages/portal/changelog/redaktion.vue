<script setup lang="ts">
/*
 * 07.1 Redaktion (Recht „Changelog pflegen“): Ausgaben schreiben und veröffentlichen, Eingang aus GitHub (alle Repos,
 * die im Entwicklerportal unter 03 GitHub eingetragen sind).
 * Links die Ausgaben (Entwürfe, geplante, wartende, veröffentlichte), in der Mitte der Editor, rechts Veröffentlichen:
 * sofort, geplant oder sobald alle verknüpften PRs live sind; Kanäle Glocke, Discord und „Wichtig“ (Bestätigung beim Login).
 */
import { formatGermanDate } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Changelog-Redaktion · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const toast = useToast()
const { data, error, refresh } = await useFetch('/api/admin/changelog')

type Tab = 'ausgaben' | 'eingang'
const tab = ref<Tab>(route.query.tab === 'eingang' ? 'eingang' : 'ausgaben')
const tabs = computed(() => [
  { key: 'ausgaben' as const, label: 'Ausgaben' },
  { key: 'eingang' as const, label: `Eingang${data.value?.inbox.open.length ? ` (${data.value.inbox.open.length})` : ''}` },
])

const all = computed(() => [...(data.value?.drafts ?? []), ...(data.value?.published ?? [])])
const busy = ref(false)
const selectedId = ref<number | null>(route.query.id ? Number(route.query.id) : null)
watchEffect(() => {
  if (busy.value || (selectedId.value && all.value.some(e => e.id === selectedId.value))) return
  selectedId.value = all.value[0]?.id ?? null
})
watch([selectedId, tab], ([id, t]) => {
  router.replace({ query: { ...(id ? { id: String(id) } : {}), ...(t === 'eingang' ? { tab: t } : {}) } })
})
const selected = computed(() => all.value.find(e => e.id === selectedId.value) ?? null)
const editorEntry = computed(() => selected.value
  ? { id: selected.value.id, title: selected.value.title, summary: selected.value.summary, coverImage: selected.value.coverImage, items: selected.value.items }
  : null)
const editor = ref<{ dirty: boolean, save: () => Promise<boolean> } | null>(null)

/* Eingang: Ziel der Übernahme */
const inboxTarget = ref<number | null>(null)
const targets = computed(() => all.value.filter(e => e.status !== 'published').concat(all.value.filter(e => e.status === 'published').slice(0, 5)))

const STATUS: Record<string, { label: string, variant: 'pending' | 'ok' | 'muted' | 'gold' }> = {
  draft: { label: 'Entwurf', variant: 'muted' },
  scheduled: { label: 'Geplant', variant: 'gold' },
  waiting_live: { label: 'Wartet auf Live', variant: 'pending' },
  published: { label: 'Veröffentlicht', variant: 'ok' },
}

async function send(body: Record<string, unknown>, ok: string, before?: (r: { id?: number, status?: string }) => void) {
  busy.value = true
  try {
    const r = await $fetch<{ id?: number, status?: string }>('/api/admin/changelog', { method: 'POST', body })
    toast.add({ title: ok, color: 'success' })
    before?.(r)
    await refresh()
    return r
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return null
  }
  finally {
    busy.value = false
  }
}
async function create() {
  /* Auswahl vor dem Nachladen umstellen, damit der Editor nie kurz die vorige Ausgabe zeigt */
  await send({ op: 'create' }, 'Neue Ausgabe angelegt.', (r) => {
    if (r.id) {
      selectedId.value = r.id
      tab.value = 'ausgaben'
    }
  })
}
async function onInboxChanged(entryId?: number) {
  await refresh()
  if (entryId) {
    selectedId.value = entryId
    inboxTarget.value = entryId
  }
}

/* Veröffentlichen */
const mode = ref<'now' | 'scheduled' | 'live'>('now')
const at = ref('')
const channels = reactive({ bell: true, discord: true, important: false })
watch(selected, (e) => {
  if (!e) return
  mode.value = e.publishMode ?? 'now'
  channels.bell = e.channels.bell
  channels.discord = e.channels.discord && !!data.value?.discordReady
  channels.important = e.channels.important
  at.value = e.publishAt ? toLocalInput(new Date(e.publishAt)) : ''
}, { immediate: true })
function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const hasPrs = computed(() => !!selected.value?.items.some(i => i.prs.length || i.changes.length))
async function publish() {
  const e = selected.value
  if (!e) return
  if (editor.value?.dirty && !(await editor.value.save())) return
  const body = { op: 'publish', id: e.id, publish: { mode: mode.value, publishAt: mode.value === 'scheduled' && at.value ? new Date(at.value).toISOString() : undefined, channels: { ...channels } } }
  const r = await send(body, mode.value === 'scheduled' ? 'Geplant.' : 'Gespeichert.')
  if (r?.status === 'published') toast.add({ title: 'Veröffentlicht.', color: 'success' })
  if (r?.status === 'waiting_live') toast.add({ title: 'Wartet, bis alle verknüpften Änderungen live sind.', color: 'success' })
}
const confirmDelete = ref(false)
watch(selectedId, () => (confirmDelete.value = false))
</script>

<template>
  <PortalPage
    title="Changelog-Redaktion"
    crumb="Changelog / Redaktion"
  >
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
      data-testid="changelog-editor-error"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <EuTabs
          v-model="tab"
          :items="tabs"
          label="Redaktion"
          testid-prefix="changelog-tab"
        />
        <div class="flex flex-wrap gap-2">
          <EuButton
            size="s"
            to="/portal/changelog"
          >
            Changelog ansehen
          </EuButton>
          <EuButton
            size="s"
            variant="primary"
            :disabled="busy"
            data-testid="changelog-create"
            @click="create"
          >
            + Neue Ausgabe
          </EuButton>
        </div>
      </div>

      <ChangelogInbox
        v-if="tab === 'eingang'"
        :open="data.inbox.open"
        :decided="data.inbox.decided"
        :targets="targets"
        :target-id="inboxTarget"
        :github-ready="data.githubReady"
        :repos="data.repos"
        @target="inboxTarget = $event"
        @changed="onInboxChanged"
      />

      <div
        v-else
        class="flex flex-wrap items-start gap-5"
      >
        <nav
          aria-label="Ausgaben"
          class="flex max-w-full min-w-[220px] flex-[1_1_220px] flex-col gap-1.5 xl:max-w-[260px]"
        >
          <p
            v-if="!all.length"
            class="m-0 text-[13px] text-ink-muted"
          >
            Noch keine Ausgabe.
          </p>
          <button
            v-for="e in all"
            :key="e.id"
            type="button"
            class="flex cursor-pointer flex-col gap-1 rounded-md border px-3 py-2.5 text-left font-sans"
            :class="e.id === selectedId ? 'border-accent bg-accent-soft text-ink' : 'border-line bg-surface-200 text-ink-soft hover:border-line-control'"
            :aria-current="e.id === selectedId ? 'true' : undefined"
            data-testid="changelog-list-entry"
            @click="selectedId = e.id"
          >
            <span class="flex flex-wrap items-center gap-1.5">
              <EuChip
                size="s"
                :variant="STATUS[e.status]!.variant"
              >{{ STATUS[e.status]!.label }}</EuChip>
              <span class="font-mono text-[11px] text-ink-dim">{{ e.edition ?? formatGermanDate(e.date) }}</span>
            </span>
            <span class="text-[14px] font-semibold">{{ e.title }}</span>
            <span class="text-[12px] text-ink-muted">{{ e.items.length }} Punkte</span>
          </button>
        </nav>

        <div class="min-w-0 flex-[999_1_520px]">
          <ChangelogEditor
            v-if="editorEntry"
            ref="editor"
            :entry="editorEntry"
            :repo-url="data.repoUrl"
            :repos="data.repos"
            :change-refs="data.changeRefs"
            @saved="refresh(); toast.add({ title: 'Gespeichert.', color: 'success' })"
          >
            <template #item-actions>
              <EuButton
                size="s"
                data-testid="changelog-open-inbox"
                @click="inboxTarget = selectedId; tab = 'eingang'"
              >
                Aus GitHub übernehmen{{ data.inbox.open.length ? ` · ${data.inbox.open.length} offen` : '' }}
              </EuButton>
            </template>
          </ChangelogEditor>
          <p
            v-else
            class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
          >
            Lege eine neue Ausgabe an.
          </p>
        </div>

        <aside
          v-if="selected"
          class="flex min-w-[280px] flex-[1_1_300px] flex-col gap-4 xl:max-w-[340px]"
          data-testid="changelog-publish"
        >
          <EuCard v-if="selected.status === 'draft'">
            <div class="border-b border-line px-4 py-3 font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase">
              Veröffentlichen
            </div>
            <fieldset class="m-0 flex flex-col gap-2.5 border-0 px-4 py-3">
              <legend class="sr-only">
                Zeitpunkt
              </legend>
              <label class="flex cursor-pointer items-start gap-2.5 text-[14px]">
                <input
                  v-model="mode"
                  type="radio"
                  value="now"
                  class="mt-0.5 size-4.5 [accent-color:var(--accent)]"
                >
                <span>Sofort<span class="block text-[12px] text-ink-muted">beim Klick auf „Veröffentlichen“</span></span>
              </label>
              <label class="flex cursor-pointer items-start gap-2.5 text-[14px]">
                <input
                  v-model="mode"
                  type="radio"
                  value="scheduled"
                  class="mt-0.5 size-4.5 [accent-color:var(--accent)]"
                >
                <span>Geplant<span class="block text-[12px] text-ink-muted">zu einem Zeitpunkt</span></span>
              </label>
              <EuInput
                v-if="mode === 'scheduled'"
                v-model="at"
                type="datetime-local"
                size="s"
                aria-label="Zeitpunkt"
                data-testid="changelog-publish-at"
              />
              <label class="flex cursor-pointer items-start gap-2.5 text-[14px]">
                <input
                  v-model="mode"
                  type="radio"
                  value="live"
                  class="mt-0.5 size-4.5 [accent-color:var(--accent)]"
                >
                <span>Sobald live<span class="block text-[12px] text-ink-muted">{{ hasPrs ? 'wartet, bis alle verknüpften Änderungen live sind' : 'ohne verknüpfte Änderungen: sofort' }}</span></span>
              </label>
            </fieldset>
            <div class="flex flex-col gap-2.5 border-t border-line px-4 py-3">
              <EuCheckLabel v-model="channels.bell">
                Glocke: Systemnachricht an alle, die einen Punkt sehen dürfen
              </EuCheckLabel>
              <EuCheckLabel
                v-model="channels.discord"
                :disabled="!data.discordReady"
              >
                Discord #changelog{{ data.discordReady ? ' (nur Punkte für alle)' : ' – unter Verbindungen → Discord nicht eingerichtet' }}
              </EuCheckLabel>
              <EuCheckLabel v-model="channels.important">
                Wichtig: muss beim nächsten Login bestätigt werden
              </EuCheckLabel>
            </div>
            <div class="px-4 pb-4">
              <EuButton
                variant="primary"
                class="w-full"
                :disabled="busy || !selected.items.length"
                data-testid="changelog-publish-button"
                @click="publish"
              >
                {{ mode === 'scheduled' ? 'Planen' : mode === 'live' && hasPrs ? 'Veröffentlichen, sobald live' : 'Veröffentlichen' }}
              </EuButton>
            </div>
          </EuCard>

          <EuCard
            v-else
            class="flex flex-col gap-3 px-4 py-4 text-[14px]"
          >
            <EuChip
              :variant="STATUS[selected.status]!.variant"
              class="self-start"
            >
              {{ STATUS[selected.status]!.label }}
            </EuChip>
            <p
              v-if="selected.status === 'scheduled' && selected.publishAt"
              class="m-0"
            >
              Erscheint {{ fmtWhen(selected.publishAt) }}.
            </p>
            <p
              v-else-if="selected.status === 'waiting_live'"
              class="m-0"
            >
              Erscheint, sobald alle verknüpften PRs ausgerollt sind (Abgleich jede Minute).
            </p>
            <template v-else>
              <p class="m-0">
                Ausgabe {{ selected.edition }}, veröffentlicht {{ selected.publishedAt ? fmtWhen(selected.publishedAt) : '' }}.
              </p>
              <p
                v-if="selected.discordPostedAt"
                class="m-0 text-[13px] text-ink-muted"
              >
                Auf Discord gepostet {{ fmtWhen(selected.discordPostedAt) }}.
              </p>
              <EuButton
                v-if="data.discordReady"
                size="s"
                variant="discord"
                :disabled="busy"
                data-testid="changelog-discord"
                @click="send({ op: 'discord', id: selected.id }, 'Wird in der nächsten Minute auf Discord gepostet.')"
              >
                {{ selected.discordPostedAt ? 'Erneut auf Discord' : 'Auf Discord posten' }}
              </EuButton>
              <p class="m-0 text-[12px] text-ink-dim">
                Änderungen erscheinen sofort im Portal, ohne neue Benachrichtigung.
              </p>
            </template>
            <EuButton
              size="s"
              :disabled="busy"
              data-testid="changelog-back-to-draft"
              @click="send({ op: selected.status === 'published' ? 'unpublish' : 'unschedule', id: selected.id }, 'Zurück zum Entwurf.')"
            >
              Zurück zum Entwurf
            </EuButton>
          </EuCard>

          <EuButton
            v-if="!confirmDelete"
            size="s"
            variant="danger"
            class="self-start"
            @click="confirmDelete = true"
          >
            Ausgabe löschen
          </EuButton>
          <EuButton
            v-else
            size="s"
            variant="danger"
            class="self-start"
            :disabled="busy"
            data-testid="changelog-delete"
            @click="send({ op: 'delete', id: selected.id }, 'Ausgabe gelöscht.')"
          >
            Wirklich löschen? PRs gehen zurück in den Eingang
          </EuButton>
        </aside>
      </div>
    </div>
  </PortalPage>
</template>

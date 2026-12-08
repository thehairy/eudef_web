<script setup lang="ts">
/*
 * Eine Ausgabe bearbeiten (07.1 Redaktion): Titel, Zusammenfassung, Titelbild und Punkte. Je Punkt Art, Bereich, Text
 * mit kleiner Formatierung (fett, kursiv, Link, Portal-Seite), Sichtbarkeit, optional ein Bild. Verknüpfte Änderungen
 * (Portal-PRs und Änderungen weiterer Repos aus dem Entwicklerportal) stehen mit Thema-Chip dabei; „+ Änderung
 * verknüpfen“ sucht über alle Repos. Speichern schickt alles auf einmal.
 */
import {
  CHANGELOG_AREAS, CHANGELOG_LIMITS, CHANGELOG_TYPES, CHANGELOG_VISIBILITY, CHANGELOG_VISIBILITY_LABELS,
  type ChangelogItem,
} from '@eudef/domain'
import type { ChangeRef } from './LinkDialog.vue'
import { changelogImageUrl, changelogTypeLabel, uploadChangelogImage } from '~/utils/changelog'
import { apiError } from '~/utils/format'

export interface EditorEntry {
  id: number
  title: string
  summary: string
  coverImage: string | null
  items: ChangelogItem[]
}

const props = defineProps<{
  entry: EditorEntry
  repoUrl?: string
  /** Repos mit Thema und Farbe (Portal: key „portal“) */
  repos?: { key: string, theme: string, color: string }[]
  /** Verweise auf Änderungen weiterer Repos, nach ID */
  changeRefs?: Record<number, ChangeRef>
}>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()

const draft = ref<EditorEntry>(structuredClone(toRaw(props.entry)))
const base = ref(JSON.stringify(props.entry))
/* Neu geladene Daten übernehmen, aber nie ungespeicherte Eingaben überschreiben (z. B. ein Nachladen kurz nach „Neu“) */
watch(() => props.entry, (e) => {
  const next = JSON.stringify(e)
  if (e.id !== draft.value.id || JSON.stringify(draft.value) === base.value) draft.value = structuredClone(toRaw(e))
  base.value = next
})
const dirty = computed(() => JSON.stringify(draft.value) !== base.value)
defineExpose({ dirty, save })

const busy = ref(false)
async function save() {
  busy.value = true
  try {
    const d = draft.value
    await $fetch('/api/admin/changelog', {
      method: 'POST',
      body: { op: 'save', id: d.id, entry: { title: d.title, summary: d.summary, coverImage: d.coverImage, items: d.items } },
    })
    emit('saved')
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    busy.value = false
  }
}

function addItem() {
  draft.value.items.push({ type: 'new', area: 'Portal', text: '', visibility: 'all', prs: [], changes: [], image: null })
}
function move(i: number, d: -1 | 1) {
  const items = draft.value.items
  const j = i + d
  if (j < 0 || j >= items.length) return
  ;[items[i], items[j]] = [items[j]!, items[i]!]
}
function remove(i: number) {
  draft.value.items.splice(i, 1)
}

/* Verknüpfte Änderungen: Chips je Verweis, „+ Änderung verknüpfen“ öffnet die Suche über alle Repos */
const added = reactive<Record<number, ChangeRef>>({})
const refOf = (id: number) => added[id] ?? props.changeRefs?.[id] ?? null
const repoOf = (key: string) => props.repos?.find(r => r.key === key)
const linking = ref<number | null>(null)
function applyLinks(v: { prs: number[], changes: number[], refs: ChangeRef[] }) {
  const it = linking.value === null ? null : draft.value.items[linking.value]
  if (it) {
    it.prs = v.prs
    it.changes = v.changes
  }
  for (const r of v.refs) added[r.id] = r
  linking.value = null
}

/* Formatierung an der Auswahl im Textfeld einfügen */
const areas = ref<Record<number, HTMLTextAreaElement | null>>({})
function setArea(i: number, el: unknown) {
  areas.value[i] = el as HTMLTextAreaElement | null
}
function wrap(i: number, kind: 'bold' | 'italic' | 'link' | 'page') {
  const el = areas.value[i]
  const item = draft.value.items[i]
  if (!el || !item) return
  const { selectionStart: a, selectionEnd: b, value } = el
  const sel = value.slice(a, b) || (kind === 'bold' ? 'fett' : kind === 'italic' ? 'kursiv' : 'Text')
  const ins = kind === 'bold' ? `**${sel}**` : kind === 'italic' ? `*${sel}*` : kind === 'link' ? `[${sel}](https://)` : `[${sel}](/portal/)`
  item.text = value.slice(0, a) + ins + value.slice(b)
  nextTick(() => {
    el.focus()
    const caret = kind === 'link' || kind === 'page' ? a + ins.length - 1 : a + ins.length
    el.setSelectionRange(caret, caret)
  })
}

const uploading = ref<string | null>(null)
async function pickImage(e: Event, target: 'cover' | number) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (!f) return
  uploading.value = String(target)
  try {
    const key = await uploadChangelogImage(f)
    if (target === 'cover') draft.value.coverImage = key
    else if (draft.value.items[target]) draft.value.items[target].image = key
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
  }
  finally {
    uploading.value = null
    input.value = ''
  }
}
</script>

<template>
  <div
    class="flex flex-col gap-4"
    data-testid="changelog-editor"
  >
    <EuCard class="flex flex-col gap-3.5 px-5 py-4">
      <EuField label="Titel">
        <EuInput
          v-model="draft.title"
          :maxlength="CHANGELOG_LIMITS.title"
          data-testid="changelog-title"
        />
      </EuField>
      <EuField
        label="Zusammenfassung"
        hint="Ein Satz; steht auch oben im Discord-Post und in der Glocke."
      >
        <EuInput
          v-model="draft.summary"
          :maxlength="CHANGELOG_LIMITS.summary"
          data-testid="changelog-summary"
        />
      </EuField>
      <EuField label="Titelbild (optional, PNG/JPG/WebP bis 3 MB)">
        <div class="flex flex-wrap items-center gap-3">
          <img
            v-if="draft.coverImage"
            :src="changelogImageUrl(draft.coverImage)"
            alt="Titelbild"
            class="h-20 w-36 rounded-sm border border-line object-cover"
          >
          <label class="inline-flex min-h-8.5 cursor-pointer items-center rounded-md border border-line-control px-3 text-[13px] font-semibold text-ink">
            {{ uploading === 'cover' ? 'Lädt hoch …' : draft.coverImage ? 'Anderes Bild' : 'Bild wählen' }}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              class="sr-only"
              data-testid="changelog-cover-input"
              @change="pickImage($event, 'cover')"
            >
          </label>
          <EuButton
            v-if="draft.coverImage"
            size="s"
            variant="ghost"
            @click="draft.coverImage = null"
          >
            Entfernen
          </EuButton>
        </div>
      </EuField>
    </EuCard>

    <EuCard>
      <div class="flex flex-wrap items-center justify-between gap-2.5 border-b border-line px-5 py-3">
        <span class="font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase">Punkte · {{ draft.items.length }}</span>
        <div class="flex flex-wrap gap-2">
          <slot name="item-actions" />
          <EuButton
            size="s"
            variant="primary"
            data-testid="changelog-add-item"
            @click="addItem"
          >
            + Punkt
          </EuButton>
        </div>
      </div>
      <p
        v-if="!draft.items.length"
        class="m-0 px-5 py-4 text-[14px] text-ink-muted"
      >
        Noch keine Punkte. Lege einen an oder übernimm PRs aus dem Eingang.
      </p>
      <ol class="m-0 flex list-none flex-col p-0">
        <li
          v-for="(it, i) in draft.items"
          :key="i"
          class="flex flex-col gap-2.5 border-t border-line px-5 py-3.5 first:border-t-0"
          data-testid="changelog-edit-item"
        >
          <div class="flex flex-wrap items-end gap-2.5">
            <EuField
              label="Art"
              size="s"
              class="w-[140px]"
            >
              <EuInput
                v-model="it.type"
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
                v-model="it.area"
                size="s"
                list="changelog-areas"
                :maxlength="CHANGELOG_LIMITS.area"
              />
            </EuField>
            <EuField
              label="Sichtbar für"
              size="s"
              class="w-[150px]"
            >
              <EuInput
                v-model="it.visibility"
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
            <span class="flex-1" />
            <EuButton
              size="icon"
              variant="ghost"
              :disabled="i === 0"
              :aria-label="`Punkt ${i + 1} nach oben`"
              @click="move(i, -1)"
            >
              ↑
            </EuButton>
            <EuButton
              size="icon"
              variant="ghost"
              :disabled="i === draft.items.length - 1"
              :aria-label="`Punkt ${i + 1} nach unten`"
              @click="move(i, 1)"
            >
              ↓
            </EuButton>
            <EuButton
              size="icon"
              variant="danger"
              :aria-label="`Punkt ${i + 1} löschen`"
              @click="remove(i)"
            >
              ×
            </EuButton>
          </div>
          <div>
            <div class="flex gap-0.5 rounded-t-md border border-b-0 border-line-control bg-surface-100 p-1">
              <button
                type="button"
                class="h-7.5 min-w-8 cursor-pointer rounded-sm border-0 bg-transparent text-[13px] font-semibold text-ink-muted hover:bg-surface-300"
                aria-label="Fett"
                @click="wrap(i, 'bold')"
              >
                B
              </button>
              <button
                type="button"
                class="h-7.5 min-w-8 cursor-pointer rounded-sm border-0 bg-transparent text-[13px] text-ink-muted italic hover:bg-surface-300"
                aria-label="Kursiv"
                @click="wrap(i, 'italic')"
              >
                I
              </button>
              <button
                type="button"
                class="h-7.5 min-w-8 cursor-pointer rounded-sm border-0 bg-transparent text-[13px] text-ink-muted hover:bg-surface-300"
                aria-label="Link"
                @click="wrap(i, 'link')"
              >
                <EuGlyph name="external" />
              </button>
              <button
                type="button"
                class="h-7.5 cursor-pointer rounded-sm border-0 bg-transparent px-2 text-[12px] text-ink-muted hover:bg-surface-300"
                aria-label="Portal-Seite verlinken"
                @click="wrap(i, 'page')"
              >
                Seite
              </button>
            </div>
            <textarea
              :ref="(el: unknown) => setArea(i, el)"
              v-model="it.text"
              rows="2"
              :maxlength="CHANGELOG_LIMITS.text"
              :aria-label="`Text von Punkt ${i + 1}`"
              class="box-border block w-full resize-y rounded-b-md border border-line-control bg-bg px-3 py-2 text-[14px] leading-normal text-ink"
              data-testid="changelog-item-text"
            />
          </div>
          <div class="flex flex-wrap items-center gap-2.5 text-[13px]">
            <span class="text-ink-dim">Vorschau:</span>
            <ChangelogText
              :text="it.text || '…'"
              class="min-w-0 flex-1 text-ink-soft"
            />
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <img
              v-if="it.image"
              :src="changelogImageUrl(it.image)"
              alt="Bild zum Punkt"
              class="h-14 w-24 rounded-sm border border-line object-cover"
            >
            <label class="inline-flex min-h-8 cursor-pointer items-center rounded-md border border-dashed border-line-strong px-2.5 text-[12px] text-ink-muted">
              {{ uploading === String(i) ? 'Lädt hoch …' : it.image ? 'Anderes Bild' : '+ Bild' }}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="sr-only"
                @change="pickImage($event, i)"
              >
            </label>
            <EuButton
              v-if="it.image"
              size="s"
              variant="ghost"
              @click="it.image = null"
            >
              Bild entfernen
            </EuButton>
          </div>
          <div
            class="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted"
            data-testid="changelog-item-refs"
          >
            <span v-if="it.prs.length || it.changes.length">aus</span>
            <span
              v-for="n in it.prs"
              :key="`p${n}`"
              class="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface-100 py-0.5 pr-1 pl-1.5"
              data-testid="changelog-ref"
            >
              <GithubThemeChip
                v-if="repoOf('portal')"
                :theme="repoOf('portal')!.theme"
                :color="repoOf('portal')!.color"
              />
              <a
                v-if="repoUrl"
                :href="`${repoUrl}/pull/${n}`"
                target="_blank"
                rel="noopener"
                class="font-mono text-accent-text no-underline hover:underline"
              >#{{ n }}</a>
              <span
                v-else
                class="font-mono"
              >#{{ n }}</span>
              <button
                type="button"
                class="cursor-pointer border-0 bg-transparent px-1 text-[14px] leading-none text-ink-dim hover:text-danger-text"
                :aria-label="`#${n} von Punkt ${i + 1} lösen`"
                @click="it.prs = it.prs.filter(x => x !== n)"
              >
                ×
              </button>
            </span>
            <span
              v-for="id in it.changes"
              :key="`c${id}`"
              class="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface-100 py-0.5 pr-1 pl-1.5"
              :title="refOf(id)?.title"
              data-testid="changelog-ref"
            >
              <template v-if="refOf(id)">
                <GithubThemeChip
                  v-if="repoOf(refOf(id)!.repo)"
                  :theme="repoOf(refOf(id)!.repo)!.theme"
                  :color="repoOf(refOf(id)!.repo)!.color"
                />
                <a
                  :href="refOf(id)!.url"
                  target="_blank"
                  rel="noopener"
                  class="font-mono text-accent-text no-underline hover:underline"
                >{{ refOf(id)!.label }}</a>
                <span
                  v-if="!refOf(id)!.live"
                  class="text-warn-text"
                >noch nicht live</span>
              </template>
              <span
                v-else
                class="text-ink-dim"
              >Änderung aus entferntem Repo</span>
              <button
                type="button"
                class="cursor-pointer border-0 bg-transparent px-1 text-[14px] leading-none text-ink-dim hover:text-danger-text"
                :aria-label="`Verweis von Punkt ${i + 1} lösen`"
                @click="it.changes = it.changes.filter(x => x !== id)"
              >
                ×
              </button>
            </span>
            <button
              type="button"
              class="cursor-pointer rounded-sm border border-dashed border-line-strong bg-transparent px-2 py-1 text-[12px] text-ink-muted hover:border-accent hover:text-accent-text"
              data-testid="changelog-link"
              @click="linking = i"
            >
              + Änderung verknüpfen
            </button>
          </div>
        </li>
      </ol>
      <ChangelogLinkDialog
        v-if="linking !== null && draft.items[linking]"
        :index="linking"
        :prs="draft.items[linking]!.prs"
        :changes="draft.items[linking]!.changes"
        :repos="repos ?? []"
        @close="linking = null"
        @apply="applyLinks"
      />
      <datalist id="changelog-areas">
        <option
          v-for="a in CHANGELOG_AREAS"
          :key="a"
          :value="a"
        />
      </datalist>
    </EuCard>
    <p class="m-0 text-[12px] text-ink-dim">
      Formatierung: **fett**, *kursiv*, [Text](https://…) oder [Text](/portal/…) für eine Seite im Portal. Punkte erscheinen nach Art sortiert.
    </p>
    <div class="flex flex-wrap items-center justify-end gap-3">
      <span
        v-if="dirty"
        class="text-[13px] text-warn-text"
      >Ungespeicherte Änderungen</span>
      <EuButton
        variant="primary"
        :disabled="busy || !dirty"
        data-testid="changelog-save"
        @click="save"
      >
        Speichern
      </EuButton>
    </div>
  </div>
</template>

<script setup lang="ts">
/*
 * 06.10 Landingpage (Recht landing.edit): Baukasten für die öffentliche Startseite.
 * Links die Bibliothek, in der Mitte die Bausteine mit Reitern Inhalt/Layout/Sichtbarkeit und die Prüfliste,
 * rechts die Vorschau mit den echten Bausteinen. Jede Änderung landet nach kurzer Pause im Entwurf (Autosave);
 * öffentlich wird erst mit „Veröffentlichen“, Fehler der Prüfliste sperren. Jede Veröffentlichung ist eine Version.
 */
import {
  LANDING_BACKGROUNDS, LANDING_BG_STRENGTHS, LANDING_BLOCK_TYPES, LANDING_GROUPS, LANDING_MAX_BLOCKS, landingBlockTitle, landingIssues, landingSpec,
  newLandingBlock, normalizeLandingPage, visibleLandingBlocks,
  type LandingBlock, type LandingBlockType, type LandingPage,
} from '@eudef/domain'
import { apiError } from '~/utils/format'
import { landingMenu, type LandingLiveData, type LandingSources } from '~/utils/landing'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Landingpage · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/landing')

/* ---------- Arbeitsstand ---------- */
const page = ref<LandingPage | null>(null)
const published = ref('')
// Neu geladener Stand vom Server ist schon gespeichert: der nächste Lauf des Autosave-Watchers entfällt
let fresh = false
function load() {
  if (!data.value) return
  fresh = true
  page.value = normalizeLandingPage(JSON.parse(JSON.stringify(data.value.draft)))
  published.value = JSON.stringify(normalizeLandingPage(data.value.published))
}

const blocks = computed(() => page.value?.blocks ?? [])
const today = computed(() => data.value?.today ?? '')
const issues = computed(() => (page.value ? landingIssues(page.value, today.value) : []))
const errors = computed(() => issues.value.filter(i => i.level === 'error'))
const unpublished = computed(() => !!page.value && JSON.stringify(page.value) !== published.value)

/* ---------- Autosave ---------- */
const saving = ref(false)
const savedAt = ref<Date | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null
let pending: Promise<void> | null = null
async function saveNow() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (!page.value) return
  saving.value = true
  const run = $fetch('/api/admin/landing/draft', { method: 'PUT', body: { page: page.value } })
    .then(() => {
      savedAt.value = new Date()
    })
    .catch((e) => {
      toast.add({ title: `Entwurf nicht gespeichert: ${apiError(e).message}`, color: 'error' })
    })
    .finally(() => {
      saving.value = false
    })
  pending = run
  await run
}
watch(page, () => {
  if (fresh) {
    fresh = false
    return
  }
  if (timer) clearTimeout(timer)
  timer = setTimeout(saveNow, 800)
}, { deep: true })
// Erst nach dem Autosave-Watcher registrieren, damit dieser das Laden sieht und überspringt
watch(data, load, { immediate: true })
onBeforeUnmount(() => {
  if (timer) saveNow()
})
const timeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
const dateTimeFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const status = computed(() => {
  if (saving.value) return 'Speichert …'
  if (savedAt.value) return `Entwurf gespeichert ${timeFmt.format(savedAt.value)}`
  if (unpublished.value && data.value?.draftSavedAt) return `Entwurf von ${dateTimeFmt.format(new Date(data.value.draftSavedAt))}${data.value.draftSavedBy ? ` (${data.value.draftSavedBy})` : ''}`
  return 'Entspricht der öffentlichen Seite'
})

/* ---------- Auswahl und Bausteine ---------- */
const open = ref<string | null>(null)
const selected = ref<string | null>(null)
function toggle(id: string) {
  open.value = open.value === id ? null : id
  selected.value = id
}
function focusBlock(id: string) {
  open.value = id
  selected.value = id
  nextTick(() => document.getElementById(`landing-edit-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}

const full = computed(() => blocks.value.length >= LANDING_MAX_BLOCKS)
const has = (t: LandingBlockType) => blocks.value.some(b => b.type === t)
function canAdd(t: LandingBlockType) {
  const spec = landingSpec(t)
  return !full.value && !spec.fixed && !(spec.live && has(t))
}
function addBlock(t: LandingBlockType) {
  if (!page.value || !canAdd(t)) return
  const b = newLandingBlock(t, blocks.value.map(x => x.id))
  const at = selected.value ? blocks.value.findIndex(x => x.id === selected.value) : -1
  page.value.blocks.splice(at >= 0 ? at + 1 : blocks.value.length, 0, b)
  focusBlock(b.id)
}
function move(i: number, d: -1 | 1) {
  const j = i + d
  if (!page.value || i < 1 || j < 1 || j >= blocks.value.length) return
  const [b] = page.value.blocks.splice(i, 1)
  page.value.blocks.splice(j, 0, b!)
}
function duplicate(i: number) {
  const src = blocks.value[i]
  if (!page.value || !src || !canAdd(src.type)) return
  const copy: LandingBlock = { ...JSON.parse(JSON.stringify(src)), id: newLandingBlock(src.type, blocks.value.map(x => x.id)).id, menu: '' }
  page.value.blocks.splice(i + 1, 0, copy)
  focusBlock(copy.id)
}
function remove(i: number) {
  if (!page.value || i < 1) return
  const [b] = page.value.blocks.splice(i, 1)
  if (b && open.value === b.id) open.value = null
  if (b && selected.value === b.id) selected.value = null
}
const issuesOf = (id: string) => issues.value.filter(x => x.blockId === id)

/* ---------- Bibliothek ---------- */
const search = ref('')
const library = computed(() => {
  const q = search.value.trim().toLowerCase()
  return LANDING_GROUPS.map(g => ({
    group: g,
    types: LANDING_BLOCK_TYPES.filter((t) => {
      const s = landingSpec(t)
      return s.group === g && !s.fixed && (!q || `${s.name} ${s.desc}`.toLowerCase().includes(q))
    }),
  })).filter(g => g.types.length)
})

/* ---------- Vorschau ---------- */
const view = reactive({ member: false, phone: false })
const previewScroller = ref<HTMLElement | null>(null)
const [{ data: missions }, { data: featured }, { data: live }] = await Promise.all([
  useFetch('/api/public/missions', { default: () => [] }),
  useFetch('/api/public/featured-mods', { default: () => [] }),
  useFetch<LandingLiveData>('/api/public/landing-live', { default: () => ({ org: [], online: null }) }),
])
const src = computed<LandingSources>(() => ({ missions: missions.value, featured: featured.value, live: live.value }))
const previewBlocks = computed(() => (page.value ? visibleLandingBlocks(page.value, { member: view.member, today: today.value }) : []))
const previewMenu = computed(() => landingMenu(previewBlocks.value))

/* ---------- Veröffentlichen, Verwerfen, Versionen ---------- */
const busy = ref(false)
const confirmDiscard = ref(false)
async function publish() {
  busy.value = true
  try {
    // Nur speichern, was noch aussteht (ein wiederhergestellter Entwurf behält so seinen Vermerk)
    if (timer) await saveNow()
    await pending
    await $fetch('/api/admin/landing/publish', { method: 'POST' })
    toast.add({ title: 'Landingpage veröffentlicht.', color: 'success' })
    savedAt.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
async function discard() {
  if (!confirmDiscard.value) {
    confirmDiscard.value = true
    return
  }
  busy.value = true
  try {
    if (timer) clearTimeout(timer)
    timer = null
    await pending
    await $fetch('/api/admin/landing/draft', { method: 'DELETE' })
    toast.add({ title: 'Entwurf verworfen.', color: 'success' })
    savedAt.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
    confirmDiscard.value = false
  }
}
async function restore(id: number) {
  busy.value = true
  try {
    if (timer) clearTimeout(timer)
    timer = null
    await pending
    await $fetch(`/api/admin/landing/versions/${id}/restore`, { method: 'POST' })
    toast.add({ title: 'Version als Entwurf geladen. Erst „Veröffentlichen“ macht sie öffentlich.', color: 'success' })
    savedAt.value = null
    await refresh()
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
  <PortalPage
    title="Landingpage"
  >
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Dafür fehlt das Recht „Landingpage bearbeiten“.
    </EuCard>
    <div
      v-else-if="data && page"
      class="flex flex-col gap-5"
      data-testid="admin-landing"
    >
      <!-- Kopfzeile: Stand und Aktionen -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3 text-[14px] text-ink-soft">
          <EuChip
            :variant="unpublished ? 'pending' : 'ok'"
            data-testid="landing-state"
          >
            {{ unpublished ? 'Entwurf · nicht veröffentlicht' : 'Veröffentlicht' }}
          </EuChip>
          <span data-testid="landing-save-status">{{ status }}</span>
          <a
            href="/"
            target="_blank"
            rel="noopener"
            class="text-[13px]"
          >Öffentliche Seite <EuGlyph name="external" /></a>
        </div>
        <div class="flex flex-wrap gap-2">
          <EuButton
            v-if="unpublished"
            :variant="confirmDiscard ? 'danger' : 'secondary'"
            :disabled="busy"
            data-testid="landing-discard"
            @click="discard"
          >
            {{ confirmDiscard ? 'Wirklich verwerfen?' : 'Entwurf verwerfen' }}
          </EuButton>
          <EuButton
            variant="primary"
            :disabled="busy || !unpublished || errors.length > 0"
            :title="errors.length ? 'Erst die Fehler in der Prüfliste beheben' : undefined"
            data-testid="landing-publish"
            @click="publish"
          >
            Veröffentlichen
          </EuButton>
        </div>
      </div>

      <div class="grid items-start gap-5 xl:grid-cols-[260px_minmax(420px,560px)_minmax(0,1fr)]">
        <!-- Bibliothek + Versionen -->
        <div class="flex flex-col gap-5">
          <EuCard label="BIBLIOTHEK">
            <template #aside>
              <span class="font-mono text-[11px] text-ink-dim">{{ blocks.length }} / {{ LANDING_MAX_BLOCKS }}</span>
            </template>
            <div class="flex flex-col gap-3 px-4 py-3.5">
              <EuInput
                v-model="search"
                size="s"
                placeholder="Baustein suchen …"
                aria-label="Baustein suchen"
              />
              <p class="m-0 text-[12px] text-ink-dim">
                Neue Bausteine kommen unter den ausgewählten, sonst ans Ende.
              </p>
              <div
                v-for="g in library"
                :key="g.group"
                class="flex flex-col gap-1.5"
              >
                <EuLabel>{{ g.group.toUpperCase() }}</EuLabel>
                <button
                  v-for="t in g.types"
                  :key="t"
                  type="button"
                  class="cursor-pointer rounded-md border border-line-control bg-bg px-3 py-2 text-left text-ink disabled:cursor-not-allowed disabled:opacity-50"
                  :disabled="!canAdd(t)"
                  :data-testid="`landing-add-${t}`"
                  @click="addBlock(t)"
                >
                  <span class="block text-[13px] font-semibold">+ {{ landingSpec(t).name }}</span>
                  <span class="block text-[12px] text-ink-muted">{{ landingSpec(t).live && has(t) ? 'schon auf der Seite' : landingSpec(t).desc }}</span>
                </button>
              </div>
              <p
                v-if="full"
                class="m-0 text-[12px] text-warn-text"
              >
                Höchstens {{ LANDING_MAX_BLOCKS }} Bausteine je Seite.
              </p>
            </div>
          </EuCard>

          <EuCard label="VERSIONEN">
            <ul
              class="m-0 flex list-none flex-col p-0"
              data-testid="landing-versions"
            >
              <li
                v-for="(ver, i) in data.versions"
                :key="ver.id"
                class="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5 text-[13px] last:border-b-0"
              >
                <span>
                  <span class="font-mono text-[12px] text-ink-dim">V{{ ver.id }}</span>
                  {{ dateTimeFmt.format(new Date(ver.at)) }}
                  <span class="block text-[12px] text-ink-muted">{{ ver.by ?? '–' }}<template v-if="ver.note"> · {{ ver.note }}</template></span>
                </span>
                <EuChip
                  v-if="i === 0"
                  variant="ok"
                  size="s"
                >
                  Öffentlich
                </EuChip>
                <EuButton
                  v-else
                  size="s"
                  :disabled="busy"
                  @click="restore(ver.id)"
                >
                  Wiederherstellen
                </EuButton>
              </li>
              <li
                v-if="!data.versions.length"
                class="px-4 py-3 text-[13px] text-ink-muted"
              >
                Noch keine Version. Bis zur ersten Veröffentlichung zeigt die Startseite den Startstand.
              </li>
            </ul>
          </EuCard>
        </div>

        <!-- Prüfliste + Bausteine -->
        <div class="flex flex-col gap-5">
          <EuCard
            label="PRÜFLISTE"
            data-testid="landing-issues"
          >
            <template #aside>
              <EuChip
                :variant="errors.length ? 'danger' : issues.length ? 'pending' : 'ok'"
                size="s"
              >
                {{ errors.length ? `${errors.length} Fehler` : issues.length ? `${issues.length} Hinweise` : 'Alles in Ordnung' }}
              </EuChip>
            </template>
            <ul
              v-if="issues.length"
              class="m-0 flex list-none flex-col p-0"
            >
              <li
                v-for="(it, i) in issues"
                :key="i"
                class="flex items-start justify-between gap-3 border-b border-line px-4 py-2.5 text-[13px] last:border-b-0"
                :data-testid="`landing-issue-${it.level}`"
              >
                <span :class="it.level === 'error' ? 'text-danger-text' : 'text-warn-text'">
                  {{ it.level === 'error' ? 'Fehler' : 'Hinweis' }}:
                  <span class="text-ink-soft">{{ it.text }}</span>
                </span>
                <EuButton
                  size="s"
                  variant="ghost"
                  class="shrink-0"
                  @click="focusBlock(it.blockId)"
                >
                  Zum Baustein
                </EuButton>
              </li>
            </ul>
            <p
              v-else
              class="m-0 px-4 py-3 text-[13px] text-ink-muted"
            >
              Keine Fehler und keine Hinweise.
            </p>
          </EuCard>

          <EuCard
            label="HINTERGRUND"
            data-testid="landing-background"
          >
            <template #aside>
              <span class="text-[12px] text-ink-muted">Hinter der Seite beim Scrollen</span>
            </template>
            <div
              v-if="page"
              class="flex flex-col gap-4 px-4 py-3.5"
            >
              <div
                role="radiogroup"
                aria-label="Hintergrund-Effekt"
                class="grid gap-2 sm:grid-cols-3"
              >
                <button
                  v-for="o in LANDING_BACKGROUNDS"
                  :key="o.key"
                  type="button"
                  role="radio"
                  :aria-checked="page.bg.fx === o.key"
                  class="cursor-pointer rounded-md border border-line-control bg-bg px-3 py-2.5 text-left text-ink aria-checked:border-accent aria-checked:bg-accent-soft"
                  :data-testid="`landing-bg-${o.key}`"
                  @click="page.bg.fx = o.key"
                >
                  <span class="block text-[13px] font-semibold">{{ o.label }}</span>
                  <span class="block text-[12px] text-ink-muted">{{ o.desc }}</span>
                </button>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-3">
                <span class="text-[13px] text-ink-soft">Stärke</span>
                <span class="flex gap-1.5">
                  <EuButton
                    v-for="s in LANDING_BG_STRENGTHS"
                    :key="s.key"
                    size="s"
                    :aria-pressed="page.bg.k === s.key"
                    :disabled="page.bg.fx === 'none'"
                    :data-testid="`landing-bg-k${s.key}`"
                    @click="page.bg.k = s.key"
                  >{{ s.label }}</EuButton>
                </span>
              </div>
              <EuCheckLabel
                v-model="page.bg.reveal"
                data-testid="landing-bg-reveal"
              >
                Abschnitte beim Scrollen einblenden
              </EuCheckLabel>
              <EuCheckLabel
                v-model="page.bg.glass"
                :disabled="page.bg.fx === 'none'"
                data-testid="landing-bg-glass"
              >
                Karten leicht durchsichtig (Glas), damit der Hintergrund durchscheint
              </EuCheckLabel>
            </div>
          </EuCard>

          <EuCard label="BAUSTEINE">
            <ol class="m-0 flex list-none flex-col p-0">
              <li
                v-for="(b, i) in blocks"
                :id="`landing-edit-${b.id}`"
                :key="b.id"
                class="scroll-mt-4 border-b border-line last:border-b-0"
                :class="selected === b.id ? 'bg-surface-100' : ''"
                :data-testid="`landing-edit-${b.type}`"
              >
                <div class="flex items-center gap-2 px-3 py-2.5">
                  <EuCheck
                    :checked="b.on"
                    :disabled="i === 0"
                    :aria-label="`${landingBlockTitle(b)} sichtbar`"
                    data-testid="landing-on"
                    @change="b.on = ($event.target as HTMLInputElement).checked"
                  />
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 cursor-pointer flex-col items-start border-0 bg-transparent p-0 text-left text-ink"
                    :aria-expanded="open === b.id"
                    data-testid="landing-open"
                    @click="toggle(b.id)"
                  >
                    <span class="flex w-full flex-wrap items-center gap-1.5">
                      <span
                        class="truncate text-[14px] font-semibold"
                        :class="b.on ? '' : 'text-ink-dim line-through'"
                      >{{ landingBlockTitle(b) }}</span>
                      <EuChip
                        v-if="issuesOf(b.id).some(x => x.level === 'error')"
                        variant="danger"
                        size="s"
                      >Fehler</EuChip>
                      <EuChip
                        v-else-if="issuesOf(b.id).length"
                        variant="pending"
                        size="s"
                      >Hinweis</EuChip>
                    </span>
                    <span class="flex flex-wrap gap-1.5 text-[12px] text-ink-muted">
                      <span>{{ landingSpec(b.type).name }}</span>
                      <span v-if="landingSpec(b.type).live">· live</span>
                      <span v-if="b.aud !== 'all'">· {{ b.aud === 'guest' ? 'nur Gäste' : 'nur Mitglieder' }}</span>
                      <span v-if="b.from || b.to">· {{ b.from || '…' }} bis {{ b.to || '…' }}</span>
                      <span v-if="b.menu">· Menü „{{ b.menu }}“</span>
                    </span>
                  </button>
                  <span
                    v-if="i > 0"
                    class="flex shrink-0 gap-0.5"
                  >
                    <EuButton
                      size="s"
                      variant="ghost"
                      :disabled="i <= 1"
                      aria-label="Nach oben"
                      data-testid="landing-up"
                      @click="move(i, -1)"
                    >↑</EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      :disabled="i === blocks.length - 1"
                      aria-label="Nach unten"
                      data-testid="landing-down"
                      @click="move(i, 1)"
                    >↓</EuButton>
                  </span>
                  <span
                    v-else
                    class="shrink-0 font-mono text-[11px] text-ink-dim"
                  >FEST</span>
                </div>
                <template v-if="open === b.id">
                  <LandingEditorBlock :block="b" />
                  <div
                    v-if="i > 0"
                    class="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3"
                  >
                    <EuButton
                      size="s"
                      :disabled="!canAdd(b.type)"
                      @click="duplicate(i)"
                    >
                      Duplizieren
                    </EuButton>
                    <EuButton
                      size="s"
                      variant="danger"
                      data-testid="landing-remove"
                      @click="remove(i)"
                    >
                      Entfernen
                    </EuButton>
                  </div>
                </template>
              </li>
            </ol>
          </EuCard>
        </div>

        <!-- Vorschau -->
        <EuCard
          label="VORSCHAU"
          class="overflow-hidden xl:sticky xl:top-4"
        >
          <template #aside>
            <span class="flex flex-wrap gap-1.5">
              <EuButton
                size="s"
                :aria-pressed="!view.member"
                @click="view.member = false"
              >Gast</EuButton>
              <EuButton
                size="s"
                :aria-pressed="view.member"
                data-testid="landing-preview-member"
                @click="view.member = true"
              >Mitglied</EuButton>
              <EuButton
                size="s"
                :aria-pressed="!view.phone"
                @click="view.phone = false"
              >Breit</EuButton>
              <EuButton
                size="s"
                :aria-pressed="view.phone"
                @click="view.phone = true"
              >Handy</EuButton>
            </span>
          </template>
          <div
            ref="previewScroller"
            class="max-h-[calc(100dvh-6rem)] overflow-auto bg-bg-deep"
          >
            <div
              class="mx-auto bg-bg font-sans text-[16px] leading-[1.55] text-ink"
              :class="[view.phone ? 'max-w-[390px] border-x border-line' : '', { 'lfx-reveal': page?.bg.reveal, 'lfx-glass': page?.bg.glass && page?.bg.fx !== 'none' }]"
              data-testid="landing-preview"
              data-landing-root
            >
              <LandingBackdrop
                v-if="page"
                :bg="page.bg"
                :scroller="previewScroller"
              />
              <div class="relative z-1">
                <SiteHeader
                  links
                  :menu="previewMenu"
                />
                <LandingBlocks
                  :blocks="previewBlocks"
                  :src="src"
                />
                <div class="h-24" />
              </div>
            </div>
          </div>
        </EuCard>
      </div>
    </div>
  </PortalPage>
</template>

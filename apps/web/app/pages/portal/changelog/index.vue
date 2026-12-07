<script setup lang="ts">
/*
 * 07 Changelog (Patchnotes): veröffentlichte Ausgaben, neueste oben. Je Ausgabe Datum, Nummer, Titel, Zusammenfassung,
 * optional ein Titelbild, und Punkte nach Art (Neu, Verbessert, Behoben, Entfällt) mit Bereich. Filter nach Bereich, Art
 * und Suche; was seit dem letzten Besuch erschien, ist markiert. Pflegen in 07.2 Redaktion (changelog.edit).
 */
import { CHANGELOG_TYPES, CHANGELOG_VISIBILITY_LABELS, type ChangelogType, changelogPlainText, formatGermanDate } from '@eudef/domain'
import { changelogImageUrl, changelogTypeLabel } from '~/utils/changelog'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Changelog · EUDEF', robots: 'noindex' })

const { data, error } = await useFetch('/api/changelog')

const PAGE = 15
const shown = ref(PAGE)
const area = ref<string>('')
const type = ref<ChangelogType | ''>('')
const search = ref('')

// Besuch vermerken, sobald die Seite steht; die Markierungen bleiben bis zum nächsten Besuch
onMounted(() => {
  $fetch('/api/changelog/seen', { method: 'POST' }).catch(() => {})
})

const seenAt = computed(() => data.value?.seenAt ? new Date(data.value.seenAt).getTime() : null)
const isNew = (publishedAt: string | null) => seenAt.value !== null && !!publishedAt && new Date(publishedAt).getTime() > seenAt.value
const newCount = computed(() => (data.value?.entries ?? []).filter(e => isNew(e.publishedAt)).length)

const areas = computed(() => [...new Set((data.value?.entries ?? []).flatMap(e => e.items.map(i => i.area)))].sort((a, b) => a.localeCompare(b, 'de')))
const filtering = computed(() => !!area.value || !!type.value || !!search.value.trim())

const entries = computed(() => {
  const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return (data.value?.entries ?? []).map((e) => {
    const items = e.items.filter((i) => {
      if (area.value && i.area !== area.value) return false
      if (type.value && i.type !== type.value) return false
      if (!words.length) return true
      const hay = `${e.title} ${e.summary} ${i.area} ${changelogPlainText(i.text)}`.toLowerCase()
      return words.every(w => hay.includes(w))
    })
    return { ...e, items, fresh: isNew(e.publishedAt) }
  }).filter(e => e.items.length)
})
const visible = computed(() => entries.value.slice(0, shown.value))
const resetFilters = () => {
  area.value = ''
  type.value = ''
  search.value = ''
}
</script>

<template>
  <PortalPage title="Changelog">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="m-0 text-[14px] text-ink-soft">
          Was sich im Portal geändert hat, als Ausgaben – die neuesten oben.
        </p>
        <EuButton
          v-if="data.canEdit"
          size="s"
          to="/portal/changelog/redaktion"
          data-testid="changelog-editor-link"
        >
          Redaktion
        </EuButton>
      </div>

      <div
        v-if="newCount"
        class="flex flex-wrap items-center gap-3 rounded-md border border-line border-l-[3px] border-l-accent bg-surface-200 px-4 py-3"
        data-testid="changelog-unread"
      >
        <span
          class="size-2 shrink-0 rounded-full bg-accent"
          aria-hidden="true"
        />
        <p class="m-0 flex-1 text-[14px]">
          <strong>{{ newCount === 1 ? '1 Ausgabe' : `${newCount} Ausgaben` }} seit deinem letzten Besuch</strong>
          <span class="text-ink-muted"> ({{ new Date(data.seenAt!).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }) }})</span>.
          Neue Ausgaben sind blau markiert.
        </p>
      </div>

      <div
        v-if="data.entries.length"
        class="flex flex-col gap-2.5"
        role="group"
        aria-label="Filter"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="w-16 font-mono text-[11px] tracking-[0.08em] text-ink-dim uppercase">Bereich</span>
          <EuButton
            size="s"
            :aria-pressed="!area"
            @click="area = ''"
          >
            Alle
          </EuButton>
          <EuButton
            v-for="a in areas"
            :key="a"
            size="s"
            :aria-pressed="area === a"
            data-testid="changelog-area"
            @click="area = area === a ? '' : a"
          >
            {{ a }}
          </EuButton>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="w-16 font-mono text-[11px] tracking-[0.08em] text-ink-dim uppercase">Art</span>
          <EuButton
            size="s"
            :aria-pressed="!type"
            @click="type = ''"
          >
            Alle
          </EuButton>
          <EuButton
            v-for="t in CHANGELOG_TYPES"
            :key="t"
            size="s"
            :aria-pressed="type === t"
            @click="type = type === t ? '' : t"
          >
            {{ changelogTypeLabel(t) }}
          </EuButton>
          <span class="flex-1" />
          <EuInput
            v-model="search"
            type="search"
            size="s"
            aria-label="Changelog durchsuchen"
            placeholder="Suchen, z. B. Slot, Urlaub …"
            class="w-full max-w-[280px]"
            data-testid="changelog-search"
          />
        </div>
      </div>

      <p
        v-if="!data.entries.length"
        class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
      >
        Noch keine Ausgaben.
      </p>
      <p
        v-else-if="!entries.length"
        class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
      >
        Keine Punkte für diesen Filter.
        <button
          type="button"
          class="cursor-pointer border-0 bg-transparent p-0 text-accent-text underline"
          @click="resetFilters"
        >
          Filter zurücksetzen
        </button>
      </p>

      <div class="flex flex-wrap items-start gap-6">
        <nav
          v-if="entries.length > 1"
          aria-label="Ausgaben"
          class="sticky top-4 hidden max-w-[240px] min-w-[200px] flex-[1_1_200px] flex-col gap-0.5 xl:flex"
        >
          <span class="mb-1.5 font-mono text-[11px] tracking-[0.08em] text-ink-dim uppercase">Ausgaben</span>
          <a
            v-for="e in visible"
            :key="e.id"
            :href="`#ausgabe-${e.id}`"
            class="flex items-baseline gap-2 rounded-sm px-2.5 py-1.5 text-[13px] text-ink-soft no-underline hover:bg-surface-200 hover:text-ink"
          >
            <span class="font-mono text-[11px] text-ink-dim">{{ formatGermanDate(e.date).slice(0, 6) }}</span>
            <span class="flex-1 truncate">{{ e.title }}</span>
            <span
              v-if="e.fresh"
              class="size-2 shrink-0 rounded-full bg-accent"
              aria-label="neu"
            />
          </a>
        </nav>

        <ol class="m-0 flex min-w-0 flex-[999_1_560px] list-none flex-col gap-4 p-0">
          <li
            v-for="e in visible"
            :id="`ausgabe-${e.id}`"
            :key="e.id"
            class="scroll-mt-4 overflow-hidden rounded-md border border-line bg-surface-200"
            :class="e.fresh && 'border-l-[3px] border-l-accent'"
            data-testid="changelog-entry"
          >
            <img
              v-if="e.coverImage"
              :src="changelogImageUrl(e.coverImage)"
              alt=""
              class="block max-h-[320px] w-full border-b border-line object-cover"
            >
            <div class="flex flex-col gap-1.5 border-b border-line px-5 pt-4 pb-3">
              <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span class="font-mono text-[12px] text-accent-text">{{ formatGermanDate(e.date) }}</span>
                <span
                  v-if="e.edition"
                  class="font-mono text-[12px] text-ink-dim"
                >Ausgabe {{ e.edition }}</span>
                <EuChip
                  v-if="e.fresh"
                  variant="ok"
                  size="s"
                >
                  Neu für dich
                </EuChip>
              </div>
              <h2 class="m-0 font-display text-[22px] leading-[1.15] font-bold uppercase">
                {{ e.title }}
              </h2>
              <p
                v-if="e.summary"
                class="m-0 text-[14px] text-ink-soft"
              >
                {{ e.summary }}
              </p>
            </div>
            <ul class="m-0 flex list-none flex-col px-5 pt-1 pb-3">
              <li
                v-for="(i, ix) in e.items"
                :key="ix"
                class="grid grid-cols-1 items-start gap-x-3 gap-y-1.5 border-t border-dashed border-surface-300 py-2.5 text-[14px] leading-normal text-ink-soft first:border-t-0 sm:grid-cols-[84px_minmax(0,1fr)_auto]"
                data-testid="changelog-item"
              >
                <ChangelogTypeBadge :type="i.type" />
                <div class="flex min-w-0 flex-col gap-2">
                  <ChangelogText :text="i.text" />
                  <a
                    v-if="i.image"
                    :href="changelogImageUrl(i.image)"
                    target="_blank"
                    rel="noopener"
                    class="block w-fit"
                  >
                    <img
                      :src="changelogImageUrl(i.image)"
                      alt="Bild zum Punkt (groß öffnen)"
                      class="block max-h-[220px] max-w-full rounded-sm border border-line object-contain"
                      loading="lazy"
                    >
                  </a>
                </div>
                <span class="flex flex-wrap gap-1 sm:justify-end">
                  <EuChip size="s">{{ i.area }}</EuChip>
                  <EuChip
                    v-if="i.visibility !== 'all'"
                    size="s"
                    variant="gold"
                  >nur {{ CHANGELOG_VISIBILITY_LABELS[i.visibility] }}</EuChip>
                </span>
              </li>
            </ul>
          </li>
        </ol>
      </div>
      <EuButton
        v-if="entries.length > shown"
        class="self-center"
        data-testid="changelog-more"
        @click="shown += PAGE"
      >
        Ältere Ausgaben zeigen
      </EuButton>
      <p
        v-if="filtering && entries.length"
        class="m-0 text-[12px] text-ink-dim"
      >
        Gefiltert: Ausgaben ohne passenden Punkt sind ausgeblendet.
      </p>
    </div>
  </PortalPage>
</template>

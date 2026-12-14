<script setup lang="ts">
/**
 * Further Reading im Briefing (WUN-60): weiterführende Links mit Titel, z. B. ein PDF in der EUDEF-Cloud oder ein
 * Google-Dokument. Erlaubt sind nur https-Links auf cloud.eudef.eu und *.google.com; der Server prüft beim Speichern
 * noch einmal. Eigenständiger Abschnitt (später ein Baustein des Briefing-Baukastens). Schalter briefing.reading.
 * Ansicht: `links`. Bearbeiten: `v-model` auf die Liste im Entwurf des Briefings.
 * `bare`: ohne eigene Karte, als Inhalt des Baukasten-Bausteins „Weiterführendes“ (WUN-62).
 */
import { type BriefingLink, READING_HOSTS_TEXT, READING_MAX_LINKS, readingLinkError } from '@eudef/domain'

defineProps<{ links?: BriefingLink[], editing?: boolean, bare?: boolean }>()
const EuCardC = resolveComponent('EuCard')
const model = defineModel<BriefingLink[]>()

/* Als Konstante: ein „//“ direkt im Attribut bringt die Typprüfung der Vorlage (vue-tsc) durcheinander */
const URL_HINT = 'https://cloud.eudef.eu/…'
const rows = computed(() => model.value ?? [])
function add() {
  model.value = [...(model.value ?? []), { title: '', url: '' }]
}
function remove(i: number) {
  model.value = (model.value ?? []).filter((_, j) => j !== i)
}
function move(i: number, d: -1 | 1) {
  const list = [...(model.value ?? [])]
  const j = i + d
  if (j < 0 || j >= list.length) return
  list.splice(j, 0, ...list.splice(i, 1))
  model.value = list
}
/** Fehler erst zeigen, wenn in der Zeile etwas steht */
const errorOf = (l: BriefingLink) => (l.url.trim() || l.title.trim() ? readingLinkError(l.url) : '')
function host(url: string) {
  try {
    return new URL(url).hostname
  }
  catch {
    return ''
  }
}
</script>

<template>
  <component
    :is="bare ? 'div' : EuCardC"
    :data-testid="bare ? 'block-reading' : 'briefing-reading'"
  >
    <template
      v-if="!bare"
      #head
    >
      <span class="flex flex-wrap items-center gap-2"><EuLabel>FURTHER READING</EuLabel><FeatureBeta flag="briefing.reading" /></span>
    </template>
    <div
      v-if="editing"
      class="flex flex-col gap-3"
      :class="bare ? '' : 'px-4 py-3'"
    >
      <p class="m-0 text-[12px] text-ink-muted">
        {{ bare ? 'Links' : 'Zusätzliche Infos, die nicht in den Befehl passen.' }} Erlaubt sind Links auf {{ READING_HOSTS_TEXT }} (https).
        Dateien wie PDF oder Word hängst du unter Anlagen an.
      </p>
      <div
        v-for="(l, i) in rows"
        :key="i"
        class="flex flex-col gap-1.5"
        data-testid="reading-row"
      >
        <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2 max-md:grid-cols-1">
          <EuInput
            v-model="l.title"
            size="s"
            maxlength="200"
            placeholder="Titel, z. B. Hintergrund zur Lage"
            :aria-label="`Titel von Link ${i + 1}`"
            data-testid="reading-title"
          />
          <EuInput
            v-model="l.url"
            size="s"
            inputmode="url"
            maxlength="2000"
            :placeholder="URL_HINT"
            :aria-label="`Adresse von Link ${i + 1}`"
            :aria-invalid="!!errorOf(l)"
            data-testid="reading-url"
          />
          <span class="flex gap-1">
            <EuButton
              size="s"
              variant="ghost"
              :disabled="i === 0"
              :aria-label="`Link ${i + 1} nach oben`"
              @click="move(i, -1)"
            ><EuGlyph name="chevron-up" /></EuButton>
            <EuButton
              size="s"
              variant="ghost"
              :disabled="i === rows.length - 1"
              :aria-label="`Link ${i + 1} nach unten`"
              @click="move(i, 1)"
            ><EuGlyph name="chevron-down" /></EuButton>
            <EuButton
              size="s"
              variant="danger"
              :aria-label="`Link ${i + 1} entfernen`"
              @click="remove(i)"
            ><EuGlyph name="trash" /></EuButton>
          </span>
        </div>
        <p
          v-if="errorOf(l)"
          class="m-0 text-[12px] text-danger-text"
          role="alert"
        >
          {{ errorOf(l) }}
        </p>
      </div>
      <EuButton
        size="s"
        class="self-start"
        :disabled="rows.length >= READING_MAX_LINKS"
        data-testid="reading-add"
        @click="add"
      >
        <EuGlyph name="plus" /> Link hinzufügen
      </EuButton>
    </div>
    <ul
      v-else-if="links?.length"
      class="m-0 flex list-none flex-col gap-1"
      :class="bare ? '' : 'p-2'"
    >
      <li
        v-for="(l, i) in links"
        :key="i"
      >
        <a
          :href="l.url"
          target="_blank"
          rel="noopener noreferrer"
          class="flex items-center gap-3 rounded-sm px-2 py-2 text-ink no-underline hover:bg-surface-300"
          data-testid="reading-link"
        >
          <EuGlyph
            name="link"
            class="text-ink-muted"
          />
          <span class="flex min-w-0 flex-col">
            <span class="text-[14px]">{{ l.title }}</span>
            <span class="truncate font-mono text-[11px] text-ink-dim">{{ host(l.url) }}</span>
          </span>
          <EuGlyph
            name="external"
            class="ml-auto text-ink-dim"
          />
        </a>
      </li>
    </ul>
    <p
      v-else-if="!bare"
      class="m-0 px-4 py-3 text-[13px] text-ink-dim"
    >
      Keine Links hinterlegt.
    </p>
  </component>
</template>

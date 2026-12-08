<script setup lang="ts">
/*
 * SQL-Editor für Entwicklerportal › 06 Datenbank › SQL-Konsole: CodeMirror 6 mit SQL-Hervorhebung (MySQL) und
 * Vervollständigung von Tabellen und Spalten. Wird erst im Browser geladen (dynamischer Import), damit CodeMirror nur
 * auf dieser Seite im Paket landet. Strg/Cmd+Enter führt aus. Bis CodeMirror geladen ist (und in Tests ohne JS-Editor)
 * steht ein normales Textfeld da, das dasselbe v-model bedient.
 */
const props = defineProps<{ completion?: Record<string, string[]>, testid?: string }>()
const emit = defineEmits<{ run: [] }>()
const model = defineModel<string>({ required: true })

const host = ref<HTMLElement | null>(null)
const ready = ref(false)
let view: { destroy: () => void, state: { doc: { toString: () => string, length: number } }, dispatch: (t: unknown) => void, focus: () => void } | null = null

onMounted(async () => {
  const [{ EditorView, keymap, placeholder }, { EditorState }, { basicSetup }, { sql, MySQL }, { HighlightStyle, syntaxHighlighting }, { tags }] = await Promise.all([
    import('@codemirror/view'),
    import('@codemirror/state'),
    import('codemirror'),
    import('@codemirror/lang-sql'),
    import('@codemirror/language'),
    import('@lezer/highlight'),
  ])
  if (!host.value) return
  const style = HighlightStyle.define([
    { tag: tags.keyword, color: 'var(--color-accent-text)' },
    { tag: [tags.string, tags.special(tags.string)], color: 'var(--color-ok-text)' },
    { tag: [tags.number, tags.bool, tags.null], color: 'var(--color-warn-text)' },
    { tag: tags.comment, color: 'var(--color-ink-dim)', fontStyle: 'italic' },
    { tag: [tags.function(tags.variableName), tags.standard(tags.name)], color: 'var(--color-ink)' },
  ])
  const theme = EditorView.theme({
    '&': { backgroundColor: 'transparent', color: 'var(--color-ink-soft)', fontSize: '13px' },
    '.cm-content': { fontFamily: 'var(--font-mono)', padding: '12px 0', caretColor: 'var(--color-ink)' },
    '.cm-gutters': { backgroundColor: 'transparent', border: 'none', color: 'var(--color-ink-dim)' },
    '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'color-mix(in srgb, var(--color-ink) 4%, transparent)' },
    '&.cm-focused': { outline: 'none' },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': { backgroundColor: 'var(--color-accent-soft) !important' },
    '.cm-tooltip': { backgroundColor: 'var(--color-surface-200)', border: '1px solid var(--color-line)', color: 'var(--color-ink)' },
    '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--color-accent-soft)', color: 'var(--color-ink)' },
  }, { dark: true })
  const runKey = keymap.of([{ key: 'Mod-Enter', preventDefault: true, run: () => {
    emit('run')
    return true
  } }])
  const created = new EditorView({
    parent: host.value,
    state: EditorState.create({
      doc: model.value,
      extensions: [
        runKey,
        basicSetup,
        sql({ dialect: MySQL, schema: props.completion ?? {}, upperCaseKeywords: true }),
        syntaxHighlighting(style),
        theme,
        placeholder('SELECT …'),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': 'SQL', 'data-testid': props.testid ? `${props.testid}-cm` : 'sql-cm' }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) model.value = u.state.doc.toString()
        }),
      ],
    }),
  })
  view = created as unknown as typeof view
  ready.value = true
})

// Von außen gesetzt (gespeicherte Abfrage laden): Editor nachziehen
watch(model, (v) => {
  if (!view) return
  const cur = view.state.doc.toString()
  if (cur !== v) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } })
})

onBeforeUnmount(() => view?.destroy())

function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    emit('run')
  }
}
</script>

<template>
  <div class="min-h-[180px]">
    <div
      v-show="ready"
      ref="host"
      class="max-h-[420px] min-h-[180px] overflow-auto"
    />
    <textarea
      v-if="!ready"
      v-model="model"
      class="box-border block min-h-[180px] w-full resize-y border-0 bg-transparent px-4 py-3 font-mono text-[13px] leading-[1.5] text-ink outline-none"
      aria-label="SQL"
      spellcheck="false"
      :data-testid="testid"
      @keydown="onKey"
    />
  </div>
</template>

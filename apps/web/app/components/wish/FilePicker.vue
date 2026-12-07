<script setup lang="ts">
/*
 * Dateien für ein Ticket: ziehen, auswählen oder mit Strg+V einfügen. Jede Datei wird sofort vorab hochgeladen
 * (noch an kein Ticket gehängt); erst Absenden, Nachfragen oder Speichern hängt sie an. Im Board lässt sich je Datei
 * festlegen, ob die einreichende Person sie sieht.
 */
import { fmtBytes } from '@eudef/domain'
import { type StagedFile, uploadStaged, WISH_FILES } from '~/utils/wishes'

const props = withDefaults(defineProps<{ max?: number, withInternal?: boolean, hint?: string }>(), { max: WISH_FILES.maxPerMessage, withInternal: false, hint: '' })
const files = defineModel<StagedFile[]>({ required: true })
const over = ref(false)
const input = ref<HTMLInputElement | null>(null)
let n = 0

async function add(list: FileList | File[] | null | undefined) {
  for (const file of Array.from(list ?? [])) {
    if (files.value.length >= props.max) break
    const f = reactive<StagedFile>({ tmp: `f${++n}`, id: null, name: file.name || 'eingefuegt.png', bytes: file.size, mime: file.type, internal: false, error: '', preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : '' })
    files.value = [...files.value, f]
    await uploadStaged(file, f)
  }
}

function remove(f: StagedFile) {
  if (f.id) $fetch(`/api/wishes/files/${f.id}`, { method: 'DELETE' }).catch(() => {})
  if (f.preview) URL.revokeObjectURL(f.preview)
  files.value = files.value.filter(x => x.tmp !== f.tmp)
}

function onDrop(e: DragEvent) {
  over.value = false
  add(e.dataTransfer?.files)
}
function onPick(e: Event) {
  const el = e.target as HTMLInputElement
  add(el.files)
  el.value = ''
}
/* Strg+V mit einem Bild in der Zwischenablage: als Datei übernehmen (Text einfügen bleibt unberührt) */
function onPaste(e: ClipboardEvent) {
  const list = e.clipboardData?.files
  if (!list?.length) return
  e.preventDefault()
  add(list)
}
onMounted(() => document.addEventListener('paste', onPaste))
onBeforeUnmount(() => {
  document.removeEventListener('paste', onPaste)
  for (const f of files.value) if (f.preview) URL.revokeObjectURL(f.preview)
})

const busy = computed(() => files.value.some(f => !f.id && !f.error))
defineExpose({ busy, clear: () => (files.value = []) })
</script>

<template>
  <div
    class="flex flex-col gap-2"
    data-testid="wish-files"
  >
    <ul
      v-if="files.length"
      class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2 p-0"
    >
      <li
        v-for="f in files"
        :key="f.tmp"
        class="flex flex-col gap-1 rounded-sm border border-dashed bg-bg p-1.5 text-[12px]"
        :class="f.error ? 'border-danger-text' : 'border-accent'"
        data-testid="wish-staged-file"
      >
        <img
          v-if="f.preview"
          :src="f.preview"
          alt=""
          class="h-16 w-full rounded-xs object-cover"
        >
        <span
          v-else
          class="grid h-16 place-items-center rounded-xs bg-surface-300 font-mono text-[10px] tracking-[0.08em] text-ink-dim"
        >{{ (f.name.split('.').pop() || '').toUpperCase().slice(0, 4) }}</span>
        <span class="truncate text-ink-soft">{{ f.name }}</span>
        <span
          v-if="f.error"
          class="text-danger-text"
        >{{ f.error }}</span>
        <span
          v-else
          class="text-ink-dim"
        >{{ f.id ? fmtBytes(f.bytes) : 'lädt hoch …' }}</span>
        <EuButton
          v-if="withInternal && !f.error"
          size="s"
          class="min-h-7 text-[11px]"
          :aria-pressed="!f.internal"
          data-testid="wish-file-visibility"
          @click="f.internal = !f.internal"
        >
          {{ f.internal ? 'Nur intern' : 'Für Person sichtbar' }}
        </EuButton>
        <EuButton
          size="s"
          variant="ghost"
          class="min-h-7 text-[11px]"
          :aria-label="`${f.name} entfernen`"
          @click="remove(f)"
        >
          Entfernen
        </EuButton>
      </li>
    </ul>
    <div
      v-if="files.length < max"
      class="flex flex-col items-center gap-1.5 rounded-sm border border-dashed p-3 text-center text-[13px] text-ink-muted"
      :class="over ? 'border-accent bg-accent-soft' : 'border-line-control'"
      @dragover.prevent="over = true"
      @dragleave="over = false"
      @drop.prevent="onDrop"
    >
      <span>{{ hint || 'Dateien hierher ziehen, mit Strg+V einfügen oder' }}</span>
      <EuButton
        size="s"
        @click="input?.click()"
      >
        Dateien auswählen
      </EuButton>
      <input
        ref="input"
        type="file"
        multiple
        class="sr-only"
        :accept="WISH_FILES.accept"
        aria-label="Dateien auswählen"
        data-testid="wish-file-input"
        @change="onPick"
      >
      <span class="text-[11px] text-ink-dim">Bilder, PDF, TXT/LOG · bis {{ WISH_FILES.maxBytes / 1024 / 1024 }} MB je Datei · höchstens {{ max }}</span>
    </div>
  </div>
</template>

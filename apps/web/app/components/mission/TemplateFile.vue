<script setup lang="ts">
/**
 * Slotvorlagen als JSON-Datei exportieren und importieren (02.1 Meine Vorlagen, 06.1 Slotvorlagen).
 * Export: der aktuelle Stand im Editor, auch ungespeichert. Import: die Datei wird nur in den Editor geladen,
 * gespeichert wird wie sonst mit „Vorlage speichern“ bzw. „Speichern“.
 */
import type { StoredGroup } from '@eudef/db'
import { type ListRadio, readSlotTemplateFile, slotTemplateFileName, type SlotTemplateLists, type SlotTemplateType, toSlotTemplateFile } from '@eudef/domain'

const props = defineProps<{
  lists: SlotTemplateLists
  type: SlotTemplateType
  /** Was „Exportieren“ speichert; null blendet den Knopf aus */
  current?: { name: string, groups: StoredGroup[], radio?: ListRadio | null } | null
  importLabel?: string
  exportLabel?: string
  /** Nur Export (z. B. je Preset) */
  noImport?: boolean
}>()
const emit = defineEmits<{ import: [file: { type: SlotTemplateType, name: string, groups: StoredGroup[], radio: ListRadio | null }] }>()
const toast = useToast()

function exportFile() {
  if (!props.current) return
  const file = toSlotTemplateFile(props.current.name, props.current.groups, props.lists, props.type, new Date(), props.current.radio)
  const blob = new Blob([`${JSON.stringify(file, null, 2)}\n`], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = slotTemplateFileName(props.current.name, props.type)
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const input = ref<HTMLInputElement | null>(null)
const warnings = ref<string[]>([])
const MAX_BYTES = 1024 * 1024
async function importFile(e: Event) {
  const el = e.target as HTMLInputElement
  const f = el.files?.[0]
  el.value = ''
  if (!f) return
  warnings.value = []
  if (f.size > MAX_BYTES) {
    toast.add({ title: 'Die Datei ist größer als 1 MB.', color: 'error' })
    return
  }
  let raw: unknown
  try {
    raw = JSON.parse(await f.text())
  }
  catch {
    toast.add({ title: 'Die Datei ist kein gültiges JSON.', color: 'error' })
    return
  }
  const r = readSlotTemplateFile(raw, props.lists)
  if (!r.ok) {
    toast.add({ title: r.error, color: 'error' })
    return
  }
  warnings.value = r.warnings
  emit('import', { type: r.type, name: r.name, groups: r.groups as StoredGroup[], radio: r.radio })
  toast.add({ title: `„${r.name}“ geladen. Prüfen und speichern.`, color: r.warnings.length ? 'warning' : 'success' })
}
</script>

<template>
  <div class="contents">
    <EuButton
      v-if="current"
      size="s"
      data-testid="template-export"
      @click="exportFile"
    >
      {{ exportLabel ?? 'Als JSON exportieren' }}
    </EuButton>
    <input
      v-if="!noImport"
      ref="input"
      type="file"
      accept="application/json,.json"
      class="hidden"
      data-testid="template-import-file"
      @change="importFile"
    >
    <EuButton
      v-if="!noImport"
      size="s"
      data-testid="template-import"
      @click="input?.click()"
    >
      {{ importLabel ?? 'JSON importieren …' }}
    </EuButton>
    <EuNotice
      v-if="warnings.length"
      as="div"
      variant="warn"
      title="Beim Import angepasst"
      class="basis-full"
      data-testid="template-import-warnings"
    >
      <ul class="m-0 pl-4">
        <li
          v-for="w in warnings"
          :key="w"
        >
          {{ w }}
        </li>
      </ul>
    </EuNotice>
  </div>
</template>

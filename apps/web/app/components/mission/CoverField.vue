<script setup lang="ts">
/**
 * Eigenes Missionsbild (WUN-44): ersetzt das Kartenbild auf dem Dashboard, in Listen, auf der Missionsseite, in der
 * Gastansicht und im Discord-Platzhalter {karte_bild}. Speichert sofort (nicht erst mit dem Formular).
 * `api` liefert die Adresse (Mission oder Entwurf) und legt den Entwurf bei Bedarf erst an; null = abbrechen.
 */
import { apiError } from '~/utils/format'

const props = defineProps<{
  /** Aktuelles eigenes Bild, null = keins */
  image: string | null
  /** Vorschau ohne eigenes Bild: Kartenbild bzw. Kartenmotiv */
  map: { name: string, biome?: string | null, image?: string | null }
  api: () => Promise<string | null>
}>()
const emit = defineEmits<{ changed: [image: string | null] }>()
const toast = useToast()
const input = ref<HTMLInputElement | null>(null)
const busy = ref(false)

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result).replace(/^data:[^,]*,/, ''))
    fr.onerror = () => reject(fr.error)
    fr.readAsDataURL(file)
  })
}
async function run(body: { data: string } | null) {
  busy.value = true
  try {
    const url = await props.api()
    if (!url) return
    const r = await $fetch<{ image: string | null }>(url, body ? { method: 'POST', body } : { method: 'DELETE' })
    emit('changed', r.image)
    toast.add({ title: r.image ? 'Missionsbild gespeichert.' : 'Missionsbild entfernt, wieder Kartenbild.', color: 'success' })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
async function pick(e: Event) {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = ''
  if (!file) return
  if (file.size > 3 * 1024 * 1024) {
    toast.add({ title: 'Das Bild ist größer als 3 MB.', color: 'error' })
    return
  }
  await run({ data: await readBase64(file) })
}
</script>

<template>
  <div
    class="flex flex-wrap items-start gap-4"
    data-testid="mission-cover"
  >
    <div class="relative h-[130px] w-[220px] shrink-0 overflow-hidden rounded-md border border-line bg-bg">
      <EuMapArt
        :name="map.name"
        :biome="map.biome"
        :image="image ?? map.image"
        :width="440"
        :height="260"
        :alt="image ? 'Missionsbild' : ''"
        class="absolute inset-0 h-full"
        data-testid="mission-cover-preview"
      />
      <EuLabel
        v-if="!image"
        class="absolute bottom-2 left-2.5 rounded-xs bg-[rgba(15,17,21,0.7)] px-2 py-0.75 text-ink"
      >
        KARTENBILD
      </EuLabel>
    </div>
    <div class="flex min-w-[220px] flex-1 flex-col gap-2 text-[13px]">
      <span class="text-ink-muted">Missionsbild (optional)</span>
      <p class="m-0 text-[12px] text-ink-muted">
        Ersetzt das Kartenbild auf dem Dashboard, in den Listen und in der Gastansicht. PNG, JPG oder WebP, max. 3 MB, am besten im Querformat.
      </p>
      <input
        ref="input"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        class="hidden"
        data-testid="mission-cover-file"
        @change="pick"
      >
      <div class="flex flex-wrap gap-2">
        <EuButton
          size="s"
          :disabled="busy"
          @click="input?.click()"
        >
          {{ image ? 'Anderes Bild' : 'Eigenes Bild hochladen' }}
        </EuButton>
        <EuButton
          v-if="image"
          size="s"
          variant="danger"
          :disabled="busy"
          data-testid="mission-cover-remove"
          @click="run(null)"
        >
          Entfernen
        </EuButton>
      </div>
    </div>
  </div>
</template>

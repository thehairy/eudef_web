<script setup lang="ts">
/**
 * Missionen › Karten & Loadouts › Fahrzeugarten (Schalter catalog.vehicle-kinds): Arten umbenennen, anlegen, sortieren,
 * löschen (nur ohne Fahrzeuge im Katalog) und je Art ein Platzhalterbild für Fahrzeuge ohne eigenes Bild.
 */
import type { VehicleKindView } from '@eudef/domain'
import { apiError } from '~/utils/format'

const toast = useToast()
const vk = useVehicleKinds()
const busy = ref(false)
const fresh = ref('')

async function call(url: string, method: 'POST' | 'PUT' | 'DELETE', body: Record<string, unknown> | undefined, ok: string) {
  busy.value = true
  try {
    await $fetch(url, { method, body })
    toast.add({ title: ok, color: 'success' })
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    await vk.refresh()
    busy.value = false
  }
}
function rename(k: VehicleKindView, e: Event) {
  const name = (e.target as HTMLInputElement).value.trim()
  if (!name || name === k.name) return
  return call(`/api/admin/catalog/vehicle-kinds/${k.key}`, 'PUT', { name }, `„${name}“ gespeichert.`)
}
async function add() {
  const name = fresh.value.trim()
  if (!name) return
  if (await call('/api/admin/catalog/vehicle-kinds', 'POST', { name }, `„${name}“ angelegt.`)) fresh.value = ''
}
function move(i: number, dir: -1 | 1) {
  const keys = vk.kinds.value.map(k => k.key)
  const j = i + dir
  if (j < 0 || j >= keys.length) return
  ;[keys[i], keys[j]] = [keys[j]!, keys[i]!]
  return call('/api/admin/catalog/vehicle-kinds/order', 'PUT', { keys }, 'Reihenfolge gespeichert.')
}
const confirmDel = ref<string | null>(null)
async function remove(k: VehicleKindView) {
  if (confirmDel.value !== k.key) {
    confirmDel.value = k.key
    return
  }
  confirmDel.value = null
  await call(`/api/admin/catalog/vehicle-kinds/${k.key}`, 'DELETE', undefined, `„${k.name}“ gelöscht.`)
}

/* Platzhalterbild: ein verstecktes Dateifeld */
const fileInput = ref<HTMLInputElement>()
const imageFor = ref<VehicleKindView | null>(null)
function chooseImage(k: VehicleKindView) {
  imageFor.value = k
  fileInput.value?.click()
}
async function uploadImage(e: Event) {
  const el = e.target as HTMLInputElement
  const f = el.files?.[0]
  el.value = ''
  const k = imageFor.value
  if (!f || !k) return
  if (!/^image\/(?:png|jpeg|webp)$/.test(f.type) || f.size > 3 * 1024 * 1024) {
    toast.add({ title: 'Bitte ein Bild wählen (PNG, JPG oder WebP, höchstens 3 MB).', color: 'error' })
    return
  }
  const buf = new Uint8Array(await f.arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  await call(`/api/admin/catalog/vehicle-kinds/${k.key}/image`, 'POST', { data: btoa(bin) }, `Platzhalter für „${k.name}“ gespeichert.`)
}
</script>

<template>
  <EuCard data-testid="catalog-vehicle-kinds">
    <EuCardHead>
      <EuLabel>FAHRZEUGARTEN</EuLabel>
      <span class="text-[12px] text-ink-muted">{{ vk.kinds.value.length }} Arten · Platzhalter gilt für Fahrzeuge ohne eigenes Bild, im Katalog und im Briefing</span>
    </EuCardHead>
    <input
      ref="fileInput"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      class="hidden"
      data-testid="vehicle-kind-image-file"
      @change="uploadImage"
    >
    <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-x-4 p-0 px-4 py-2">
      <li
        v-for="(k, i) in vk.kinds.value"
        :key="k.key"
        class="flex items-center gap-2.5 border-b border-line py-2"
        data-testid="vehicle-kind-row"
      >
        <button
          type="button"
          class="flex h-12 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-sm border border-line bg-bg p-1"
          :title="k.image ? 'Platzhalter ersetzen' : 'Platzhalter hochladen'"
          :aria-label="`Platzhalter für ${k.name}`"
          :disabled="busy"
          @click="chooseImage(k)"
        >
          <BriefingVehicleMotif :kind="k.key" />
        </button>
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <EuInput
            :value="k.name"
            size="s"
            maxlength="64"
            :aria-label="`Name der Art ${k.name}`"
            @change="(e: Event) => rename(k, e)"
          />
          <span class="text-[11px] text-ink-muted">
            {{ k.used ? `${k.used} ${k.used === 1 ? 'Fahrzeug' : 'Fahrzeuge'}` : 'nicht genutzt' }}{{ k.image ? ' · eigener Platzhalter' : '' }}
          </span>
        </div>
        <div class="flex shrink-0 flex-col items-end gap-1">
          <div class="flex gap-1">
            <EuButton
              size="s"
              variant="ghost"
              :disabled="busy || i === 0"
              :aria-label="`${k.name} nach oben`"
              @click="move(i, -1)"
            >
              <EuGlyph name="chevron-up" />
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              :disabled="busy || i === vk.kinds.value.length - 1"
              :aria-label="`${k.name} nach unten`"
              @click="move(i, 1)"
            >
              <EuGlyph name="chevron-down" />
            </EuButton>
          </div>
          <div class="flex gap-1">
            <EuButton
              v-if="k.image"
              size="s"
              variant="ghost"
              :disabled="busy"
              @click="call(`/api/admin/catalog/vehicle-kinds/${k.key}/image`, 'DELETE', undefined, `Platzhalter von „${k.name}“ entfernt.`)"
            >
              Bild weg
            </EuButton>
            <EuButton
              size="s"
              variant="danger"
              :disabled="busy || !!k.used || vk.kinds.value.length <= 1"
              :title="k.used ? 'Erst den Fahrzeugen eine andere Art geben' : undefined"
              @click="remove(k)"
              @blur="confirmDel = null"
            >
              {{ confirmDel === k.key ? 'Wirklich löschen?' : 'Löschen' }}
            </EuButton>
          </div>
        </div>
      </li>
    </ul>
    <form
      class="flex flex-wrap items-end gap-2 px-4 py-3"
      @submit.prevent="add"
    >
      <EuField label="Neue Fahrzeugart">
        <EuInput
          v-model="fresh"
          size="s"
          maxlength="64"
          placeholder="z. B. Schwerer Transporter"
          class="w-64"
          data-testid="vehicle-kind-new"
        />
      </EuField>
      <EuButton
        type="submit"
        size="s"
        variant="accent"
        :disabled="busy || !fresh.trim()"
        data-testid="vehicle-kind-add"
      >
        + Art
      </EuButton>
    </form>
  </EuCard>
</template>

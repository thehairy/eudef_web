<script setup lang="ts">
/*
 * 06.3 Karten, Loadouts & Funkgeräte (wie die Demo): Karten mit Kartenbild bzw. Motiv nach Gelände, Loadouts, DLCs,
 * Funkgeräte mit Standard. Alle Namen lassen sich ändern (Missionen verweisen per ID); Einträge, die Missionen
 * nutzen, lassen sich nicht entfernen.
 */
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Karten & Loadouts · EUDEF', robots: 'noindex' })

type Kind = 'map' | 'loadout' | 'dlc' | 'radio'
const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/catalog')
const busy = ref(false)
async function send(body: Record<string, unknown>, ok: string) {
  busy.value = true
  try {
    await $fetch('/api/admin/catalog', { method: 'POST', body })
    toast.add({ title: ok, color: 'success' })
    await refresh()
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
const fresh = reactive<Record<Kind, string>>({ map: '', loadout: '', dlc: '', radio: '' })
const newBiome = ref('wald')
async function add(kind: Kind) {
  if (!fresh[kind].trim()) return
  if (await send({ op: 'add', kind, name: fresh[kind], biome: kind === 'map' ? newBiome.value : undefined }, `„${fresh[kind].trim()}“ hinzugefügt.`)) fresh[kind] = ''
}
const remove = (kind: Kind, id: number, name: string) => send({ op: 'remove', kind, id }, `„${name}“ entfernt.`)

/* Namen direkt in der Liste ändern; bei Fehler den alten Namen wieder einsetzen */
async function rename(kind: Kind, id: number, old: string, e: Event) {
  const el = e.target as HTMLInputElement
  const name = el.value.trim()
  if (name === old) return
  if (!name || !(await send({ op: 'rename', kind, id, name }, `„${old}“ heißt jetzt „${name}“.`))) el.value = old
}

/* Kartenbild: ein verstecktes Dateifeld für alle Karten */
const fileInput = ref<HTMLInputElement>()
const imageFor = ref<{ id: number, name: string } | null>(null)
function chooseImage(m: { id: number, name: string }) {
  imageFor.value = m
  fileInput.value?.click()
}
async function uploadImage(e: Event) {
  const el = e.target as HTMLInputElement
  const f = el.files?.[0]
  el.value = ''
  const m = imageFor.value
  if (!f || !m) return
  if (!/^image\/(?:png|jpeg|webp)$/.test(f.type)) {
    toast.add({ title: 'Bitte ein Bild wählen (PNG, JPG oder WebP).', color: 'error' })
    return
  }
  if (f.size > 3 * 1024 * 1024) {
    toast.add({ title: 'Das Bild ist größer als 3 MB.', color: 'error' })
    return
  }
  const buf = new Uint8Array(await f.arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  await upload(`/api/admin/catalog/maps/${m.id}/image`, 'POST', { data: btoa(bin) }, `Bild für „${m.name}“ gespeichert.`)
}
const removeImage = (m: { id: number, name: string }) => upload(`/api/admin/catalog/maps/${m.id}/image`, 'DELETE', undefined, `Bild von „${m.name}“ entfernt.`)
async function upload(url: string, method: 'POST' | 'DELETE', body: Record<string, unknown> | undefined, ok: string) {
  busy.value = true
  try {
    await $fetch(url, { method, body })
    toast.add({ title: ok, color: 'success' })
    await refresh()
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const LISTS = computed(() => [
  { kind: 'loadout' as Kind, title: 'LOADOUTS', hint: '', items: data.value?.loadouts ?? [], label: 'Neues Loadout', ph: 'z. B. Wüstentarn', btn: '+ Loadout' },
  { kind: 'dlc' as Kind, title: 'DLCS', hint: 'wählbar für Missionen und Slots', items: data.value?.dlcs ?? [], label: 'Neues DLC', ph: 'z. B. Spearhead 1944', btn: '+ DLC' },
])
</script>

<template>
  <PortalPage title="Karten, Loadouts & Funkgeräte">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <template v-else-if="data">
      <p class="mt-0 mb-5 max-w-225 text-[14px] leading-normal text-ink-soft">
        Diese Listen speisen die Auswahlfelder bei <b class="text-ink">Mission erstellen</b> und
        <b class="text-ink">Event-Details</b>. Karten ohne Eintrag lassen sich dort weiterhin als Freitext angeben.
        Namen lassen sich direkt in der Liste ändern; laufende Missionen zeigen danach den neuen Namen.
        Einträge, die eine Mission nutzt, lassen sich nicht entfernen.
      </p>

      <EuCard class="mb-5">
        <EuCardHead>
          <EuLabel>KARTEN</EuLabel>
          <span class="text-[12px] text-ink-muted">{{ data.maps.length }} Einträge · alphabetisch · Klick aufs Bild lädt ein eigenes hoch (PNG, JPG, WebP bis 3 MB), sonst Motiv nach Gelände</span>
        </EuCardHead>
        <input
          ref="fileInput"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          class="hidden"
          data-testid="map-image-file"
          @change="uploadImage"
        >
        <div class="grid grid-cols-[repeat(auto-fill,minmax(440px,1fr))] border-b border-line max-sm:grid-cols-1">
          <div
            v-for="m in data.maps"
            :key="m.id"
            class="-mb-px -mr-px flex items-center gap-3 border-r border-b border-line px-3.5 py-3"
            data-testid="catalog-map"
          >
            <button
              type="button"
              class="group relative w-32 shrink-0 cursor-pointer overflow-hidden rounded-sm border-0 bg-transparent p-0"
              :aria-label="`Bild für ${m.name} hochladen`"
              :title="m.image ? 'Bild ersetzen' : 'Bild hochladen'"
              :disabled="busy"
              @click="chooseImage(m)"
            >
              <EuMapArt
                :name="m.name"
                :biome="m.biome"
                :image="m.image"
                :width="256"
                :height="128"
                class="h-16"
              />
              <span class="absolute inset-0 flex items-center justify-center bg-[rgba(15,17,21,0.7)] font-mono text-[11px] tracking-[0.08em] text-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                {{ m.image ? 'BILD ERSETZEN' : 'BILD HOCHLADEN' }}
              </span>
            </button>
            <div class="flex min-w-0 flex-1 flex-col gap-1.5">
              <EuInput
                size="s"
                class="w-full font-semibold"
                :value="m.name"
                :aria-label="`Name ${m.name}`"
                :disabled="busy"
                maxlength="64"
                @change="(e: Event) => rename('map', m.id, m.name, e)"
                @keydown.enter.prevent="(e: KeyboardEvent) => (e.target as HTMLInputElement).blur()"
              />
              <div class="flex items-center gap-2">
                <EuInput
                  as="select"
                  size="s"
                  class="min-w-0 flex-1"
                  :value="m.biome ?? ''"
                  :aria-label="`Gelände ${m.name}`"
                  :title="m.image ? 'Gelände gilt nur ohne eigenes Bild' : undefined"
                  :disabled="busy"
                  @change="(e: Event) => send({ op: 'biome', id: m.id, biome: (e.target as HTMLSelectElement).value }, 'Gelände gespeichert.')"
                >
                  <option
                    v-for="b in data.biomes"
                    :key="b.key"
                    :value="b.key"
                  >
                    {{ b.label }}
                  </option>
                </EuInput>
                <EuButton
                  v-if="m.image"
                  size="s"
                  variant="ghost"
                  :aria-label="`Bild von ${m.name} entfernen`"
                  :disabled="busy"
                  @click="removeImage(m)"
                >
                  Bild entfernen
                </EuButton>
              </div>
            </div>
            <span
              v-if="m.used"
              class="size-2.5 shrink-0 rounded-full bg-ink-faint"
              :title="`in Benutzung (${m.used})`"
              aria-label="in Benutzung"
            />
            <EuButton
              v-else
              size="icon"
              variant="danger"
              :aria-label="`${m.name} entfernen`"
              :disabled="busy"
              @click="remove('map', m.id, m.name)"
            >
              ×
            </EuButton>
          </div>
        </div>
        <form
          class="flex flex-wrap items-end gap-3 p-4"
          @submit.prevent="add('map')"
        >
          <EuField label="Neue Karte">
            <EuInput
              v-model="fresh.map"
              placeholder="z. B. Lythium"
              class="w-60 max-w-full"
            />
          </EuField>
          <EuField label="Gelände">
            <EuInput
              v-model="newBiome"
              as="select"
              class="w-48 max-w-full"
            >
              <option
                v-for="b in data.biomes"
                :key="b.key"
                :value="b.key"
              >
                {{ b.label }}
              </option>
            </EuInput>
          </EuField>
          <EuButton
            type="submit"
            :disabled="busy || !fresh.map.trim()"
          >
            + Karte
          </EuButton>
        </form>
      </EuCard>

      <div class="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] items-start gap-5">
        <EuCard
          v-for="l in LISTS"
          :key="l.kind"
        >
          <EuCardHead>
            <EuLabel>{{ l.title }}</EuLabel>
            <span
              v-if="l.hint"
              class="text-[12px] text-ink-muted"
            >{{ l.hint }}</span>
          </EuCardHead>
          <div
            v-for="it in l.items"
            :key="it.id"
            class="flex min-h-12 items-center gap-3 border-b border-line px-5 py-1.5"
          >
            <EuInput
              size="s"
              class="min-w-0 flex-1"
              :value="it.name"
              :aria-label="`Name ${it.name}`"
              :disabled="busy"
              :maxlength="l.kind === 'loadout' ? 128 : 64"
              @change="(e: Event) => rename(l.kind, it.id, it.name, e)"
              @keydown.enter.prevent="(e: KeyboardEvent) => (e.target as HTMLInputElement).blur()"
            />
            <span
              v-if="it.used"
              class="text-[12px] text-ink-muted"
            >in Benutzung</span>
            <EuButton
              v-else
              size="icon"
              variant="danger"
              :aria-label="`${it.name} entfernen`"
              :disabled="busy"
              @click="remove(l.kind, it.id, it.name)"
            >
              ×
            </EuButton>
          </div>
          <form
            class="flex flex-wrap items-end gap-3 p-4"
            @submit.prevent="add(l.kind)"
          >
            <EuField :label="l.label">
              <EuInput
                v-model="fresh[l.kind]"
                :placeholder="l.ph"
                class="w-60 max-w-full"
              />
            </EuField>
            <EuButton
              type="submit"
              :disabled="busy || !fresh[l.kind].trim()"
            >
              {{ l.btn }}
            </EuButton>
          </form>
        </EuCard>

        <EuCard>
          <EuCardHead>
            <EuLabel>FUNKGERÄTE</EuLabel>
            <span class="text-[12px] text-ink-muted">Standard gilt für alle neuen Netze</span>
          </EuCardHead>
          <div
            v-for="r in data.radios"
            :key="r.id"
            class="flex min-h-12 items-center gap-2 border-b border-line px-5 py-1.5"
          >
            <EuInput
              size="s"
              class="min-w-0 flex-1 font-mono"
              :value="r.name"
              :aria-label="`Name ${r.name}`"
              :disabled="busy"
              maxlength="64"
              @change="(e: Event) => rename('radio', r.id, r.name, e)"
              @keydown.enter.prevent="(e: KeyboardEvent) => (e.target as HTMLInputElement).blur()"
            />
            <EuChip
              v-if="r.isDefault"
              variant="ok"
            >
              Standard
            </EuChip>
            <template v-else>
              <EuButton
                size="s"
                :disabled="busy"
                @click="send({ op: 'defaultRadio', id: r.id }, `${r.name} ist jetzt Standard.`)"
              >
                Als Standard
              </EuButton>
              <EuButton
                size="icon"
                variant="danger"
                :aria-label="`${r.name} entfernen`"
                :disabled="busy"
                @click="remove('radio', r.id, r.name)"
              >
                ×
              </EuButton>
            </template>
          </div>
          <form
            class="flex flex-wrap items-end gap-3 p-4"
            @submit.prevent="add('radio')"
          >
            <EuField label="Neues Funkgerät">
              <EuInput
                v-model="fresh.radio"
                placeholder="z. B. AN/PRC-160"
                class="w-60 max-w-full"
              />
            </EuField>
            <EuButton
              type="submit"
              :disabled="busy || !fresh.radio.trim()"
            >
              + Funkgerät
            </EuButton>
          </form>
        </EuCard>
      </div>
    </template>
  </PortalPage>
</template>

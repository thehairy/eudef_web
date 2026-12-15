<script setup lang="ts">
/*
 * 06.3 Karten, Loadouts & Funkgeräte (wie die Demo): Karten mit Kartenbild bzw. Motiv nach Gelände, Loadouts, DLCs,
 * Funkgeräte mit Standard, Fahrzeuge für den Briefing-Baustein „Fahrzeuge & Fuhrpark“ (WUN-59). Alle Namen lassen sich ändern (Missionen verweisen per ID); Einträge, die Missionen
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
  const name = fresh[kind].trim()
  if (!name) return
  if (await send({ op: 'add', kind, name, biome: kind === 'map' ? newBiome.value : undefined }, `„${name}“ hinzugefügt.`)) {
    fresh[kind] = ''
    // Neuer Eintrag: auf seine Seite springen und kurz hervorheben
    paged[kind].reveal(x => x.name === name)
  }
}
const remove = (kind: Kind, id: number, name: string) => send({ op: 'remove', kind, id }, `„${name}“ entfernt.`)

/* Funkgerät: Reichweite, Einstellart, Band; jede Änderung speichert das ganze Gerät */
type Tuning = 'mhz' | 'kanal' | 'preset'
interface RadioRow { id: number, name: string, reach: 'kurz' | 'lang', tuning: Tuning, bandMin: number | null, bandMax: number | null, recMin: number | null, recMax: number | null, blocks: number | null, channels: number | null, stepKhz: number | null, channelLabel: string | null, freeLabel: string | null }
const text = (e: Event) => (e.target as HTMLInputElement).value.trim() || null
const num = (e: Event) => {
  const v = (e.target as HTMLInputElement).value.trim().replace(',', '.')
  return v === '' || !Number.isFinite(Number(v)) ? null : Number(v)
}
/** Ein Wert fehlt noch: Hinweis statt Fehler, geprüft wird erst mit beiden */
const half = (a: number | null, b: number | null) => ((a === null) === (b === null) ? null : `(${a === null ? 'Von' : 'Bis'}-Wert fehlt, noch keine Prüfung)`)
function saveRadio(r: RadioRow, patch: Partial<RadioRow>) {
  const x = { ...r, ...patch }
  return send({ op: 'radioDevice', id: r.id, reach: x.reach, tuning: x.tuning, bandMin: x.bandMin, bandMax: x.bandMax, recMin: x.recMin, recMax: x.recMax, blocks: x.blocks, channels: x.channels, stepKhz: x.stepKhz, channelLabel: x.channelLabel, freeLabel: x.freeLabel }, `${r.name} gespeichert.`)
}

/* Namen direkt in der Liste ändern; bei Fehler den alten Namen wieder einsetzen */
async function rename(kind: Kind, id: number, old: string, e: Event) {
  const el = e.target as HTMLInputElement
  const name = el.value.trim()
  if (name === old) return
  if (!name || !(await send({ op: 'rename', kind, id, name }, `„${old}“ heißt jetzt „${name}“.`))) el.value = old
  // Alphabetisch neu einsortiert: auf der Seite bleiben, auf der der Eintrag jetzt steht
  else paged[kind].reveal(x => x.id === id)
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

/* Seiten + Suche je Liste: Karten 9 (Raster mit 3 Spalten), Loadouts/DLCs 10, Funkgeräte 5 (große Blöcke) */
const paged = {
  map: usePagedList(() => data.value?.maps ?? [], 9, x => x.name),
  loadout: usePagedList(() => data.value?.loadouts ?? [], 10, x => x.name),
  dlc: usePagedList(() => data.value?.dlcs ?? [], 10, x => x.name),
  radio: usePagedList(() => data.value?.radios ?? [], 5, x => x.name),
}
const flashCls = (kind: Kind, id: number) => (paged[kind].flash.value === id ? 'bg-accent-soft shadow-[inset_0_0_0_2px_var(--accent)]' : '')
const LISTS = [
  { kind: 'loadout' as const, title: 'LOADOUTS', hint: '', search: 'Loadouts suchen …', label: 'Neues Loadout', ph: 'z. B. Wüstentarn', btn: '+ Loadout' },
  { kind: 'dlc' as const, title: 'DLCS', hint: 'wählbar für Missionen und Slots', search: 'DLCs suchen …', label: 'Neues DLC', ph: 'z. B. Spearhead 1944', btn: '+ DLC' },
]
/* Fahrzeugarten pflegen: Recht „Katalog bearbeiten“ (liefert der Server als canEdit) */
const vehicleKinds = useVehicleKinds()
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
          <EuInput
            v-model="paged.map.q.value"
            size="s"
            class="ml-auto w-56"
            placeholder="Karten suchen …"
            aria-label="Karten suchen"
          />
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
            v-for="m in paged.map.shown.value"
            :key="m.id"
            class="-mb-px -mr-px flex items-center gap-3 border-r border-b border-line px-3.5 py-3"
            :class="[flashCls('map', m.id), 'transition-[background-color,box-shadow] duration-700']"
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
        <p
          v-if="!paged.map.shown.value.length"
          class="m-0 border-b border-line px-5 py-3.5 text-[13px] text-ink-dim"
        >
          Nichts gefunden.
        </p>
        <CatalogPager
          :page="paged.map.page.value"
          :pages="paged.map.pages.value"
          :from="paged.map.from.value"
          :count="paged.map.hits.value.length"
          :per="paged.map.per"
          :total="paged.map.total.value"
          :filtered="paged.map.filtered.value"
          @go="paged.map.setPage"
        />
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

      <CatalogVehicleKinds
        v-if="vehicleKinds.canEdit.value"
        class="mb-5"
      />
      <CatalogVehicles
        :dlcs="data.dlcs"
        class="mb-5"
      />

      <div class="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] items-start gap-5">
        <EuCard
          v-for="l in LISTS"
          :key="l.kind"
        >
          <EuCardHead>
            <EuLabel>{{ l.title }}</EuLabel>
            <EuInput
              v-model="paged[l.kind].q.value"
              size="s"
              class="ml-auto w-48 max-w-full"
              :placeholder="l.search"
              :aria-label="l.search.replace(' …', '')"
            />
            <span
              v-if="l.hint"
              class="text-[12px] text-ink-muted"
            >{{ l.hint }}</span>
          </EuCardHead>
          <div
            v-for="it in paged[l.kind].shown.value"
            :key="it.id"
            class="flex min-h-12 items-center gap-3 border-b border-line px-5 py-1.5"
            :class="[flashCls(l.kind, it.id), 'transition-[background-color,box-shadow] duration-700']"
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
          <p
            v-if="!paged[l.kind].shown.value.length"
            class="m-0 border-b border-line px-5 py-3.5 text-[13px] text-ink-dim"
          >
            Nichts gefunden.
          </p>
          <CatalogPager
            :page="paged[l.kind].page.value"
            :pages="paged[l.kind].pages.value"
            :from="paged[l.kind].from.value"
            :count="paged[l.kind].hits.value.length"
            :per="paged[l.kind].per"
            :total="paged[l.kind].total.value"
            :filtered="paged[l.kind].filtered.value"
            @go="paged[l.kind].setPage"
          />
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

        <EuCard data-testid="catalog-radios">
          <EuCardHead>
            <EuLabel>FUNKGERÄTE</EuLabel>
            <EuInput
              v-model="paged.radio.q.value"
              size="s"
              class="ml-auto w-48 max-w-full"
              placeholder="Funkgeräte suchen …"
              aria-label="Funkgeräte suchen"
            />
            <span class="text-[12px] text-ink-muted">Band und Empfehlung prüfen den Funkplan, sperren aber nichts</span>
          </EuCardHead>
          <div
            v-for="r in paged.radio.shown.value"
            :key="r.id"
            class="flex flex-col gap-2 border-b border-line px-5 py-3"
            :class="[flashCls('radio', r.id), 'transition-[background-color,box-shadow] duration-700']"
            data-testid="catalog-radio"
          >
            <div class="flex flex-wrap items-center gap-2">
              <EuInput
                size="s"
                class="min-w-40 flex-1 font-mono"
                :value="r.name"
                :aria-label="`Name ${r.name}`"
                :disabled="busy"
                maxlength="64"
                @change="(e: Event) => rename('radio', r.id, r.name, e)"
                @keydown.enter.prevent="(e: KeyboardEvent) => (e.target as HTMLInputElement).blur()"
              />
              <EuInput
                as="select"
                size="s"
                :model-value="r.reach"
                :aria-label="`Reichweite ${r.name}`"
                :disabled="busy"
                @update:model-value="(v: unknown) => saveRadio(r, { reach: v as 'kurz' | 'lang' })"
              >
                <option value="kurz">
                  Shortrange
                </option>
                <option value="lang">
                  Longrange
                </option>
              </EuInput>
              <EuInput
                as="select"
                size="s"
                :model-value="r.tuning"
                :aria-label="`Einstellung ${r.name}`"
                :disabled="busy"
                @update:model-value="(v: unknown) => saveRadio(r, { tuning: v as Tuning })"
              >
                <option value="mhz">
                  MHz
                </option>
                <option value="kanal">
                  Block / Kanal
                </option>
                <option value="preset">
                  Kanal oder frei
                </option>
              </EuInput>
              <span class="font-mono text-[11px] text-ink-dim">{{ r.used ? `${r.used}× genutzt` : 'nicht genutzt' }}</span>
              <EuChip
                v-if="r.isDefault"
                variant="ok"
              >
                Standard {{ r.reach === 'lang' ? 'Longrange' : 'Shortrange' }}
              </EuChip>
              <EuButton
                v-else
                size="s"
                :disabled="busy"
                @click="send({ op: 'defaultRadio', id: r.id }, `${r.name} ist jetzt Standard für ${r.reach === 'lang' ? 'Longrange' : 'Shortrange'}.`)"
              >
                Als Standard
              </EuButton>
              <EuButton
                v-if="!r.isDefault"
                size="icon"
                variant="danger"
                :aria-label="`${r.name} entfernen`"
                :disabled="busy || r.used > 0"
                @click="remove('radio', r.id, r.name)"
              >
                ×
              </EuButton>
            </div>
            <div
              v-if="r.tuning === 'preset'"
              class="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted"
            >
              <EuInput
                size="s"
                class="w-20"
                :value="r.channelLabel ?? ''"
                placeholder="Kanal"
                maxlength="16"
                :aria-label="`Bezeichnung Kanalwahl ${r.name}`"
                :disabled="busy"
                @change="(e: Event) => saveRadio(r, { channelLabel: text(e) })"
              />
              1 bis
              <EuInput
                size="s"
                class="w-16 font-mono"
                inputmode="numeric"
                :value="r.channels ?? ''"
                :aria-label="`Kanäle ${r.name}`"
                :disabled="busy"
                @change="(e: Event) => saveRadio(r, { channels: num(e) })"
              />
              oder frei als
              <EuInput
                size="s"
                class="w-20"
                :value="r.freeLabel ?? ''"
                placeholder="Frei"
                maxlength="16"
                :aria-label="`Bezeichnung freie Frequenz ${r.name}`"
                :disabled="busy"
                @change="(e: Event) => saveRadio(r, { freeLabel: text(e) })"
              />
              mit Frequenz
            </div>
            <div
              v-if="r.tuning !== 'kanal'"
              class="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-ink-muted"
            >
              <span class="flex items-center gap-1.5">
                Band
                <EuInput
                  v-for="f in (['bandMin', 'bandMax'] as const)"
                  :key="f"
                  size="s"
                  class="w-20 font-mono"
                  inputmode="decimal"
                  :value="r[f] ?? ''"
                  :aria-label="`${f === 'bandMin' ? 'Band von' : 'Band bis'} ${r.name}`"
                  :disabled="busy"
                  @change="(e: Event) => saveRadio(r, { [f]: num(e) })"
                />
                MHz <span class="text-ink-dim">{{ half(r.bandMin, r.bandMax) ?? '(sonst rot)' }}</span>
              </span>
              <span class="flex items-center gap-1.5">
                Empfohlen
                <EuInput
                  v-for="f in (['recMin', 'recMax'] as const)"
                  :key="f"
                  size="s"
                  class="w-20 font-mono"
                  inputmode="decimal"
                  :value="r[f] ?? ''"
                  :aria-label="`${f === 'recMin' ? 'Empfohlen von' : 'Empfohlen bis'} ${r.name}`"
                  :disabled="busy"
                  @change="(e: Event) => saveRadio(r, { [f]: num(e) })"
                />
                MHz <span class="text-ink-dim">{{ half(r.recMin, r.recMax) ?? '(sonst gelb)' }}</span>
              </span>
              <span class="flex items-center gap-1.5">
                Raster
                <EuInput
                  size="s"
                  class="w-16 font-mono"
                  inputmode="numeric"
                  :value="r.stepKhz ?? ''"
                  :aria-label="`Raster ${r.name}`"
                  :disabled="busy"
                  @change="(e: Event) => saveRadio(r, { stepKhz: num(e) })"
                />
                kHz <span class="text-ink-dim">(± springt so weit, sonst rot)</span>
              </span>
            </div>
            <div
              v-else
              class="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted"
            >
              <EuInput
                size="s"
                class="w-16 font-mono"
                inputmode="numeric"
                :value="r.blocks ?? ''"
                :aria-label="`Blöcke ${r.name}`"
                :disabled="busy"
                @change="(e: Event) => saveRadio(r, { blocks: num(e) })"
              />
              Blöcke ×
              <EuInput
                size="s"
                class="w-16 font-mono"
                inputmode="numeric"
                :value="r.channels ?? ''"
                :aria-label="`Kanäle ${r.name}`"
                :disabled="busy"
                @change="(e: Event) => saveRadio(r, { channels: num(e) })"
              />
              Kanäle
            </div>
          </div>
          <p
            v-if="!paged.radio.shown.value.length"
            class="m-0 border-b border-line px-5 py-3.5 text-[13px] text-ink-dim"
          >
            Nichts gefunden.
          </p>
          <CatalogPager
            :page="paged.radio.page.value"
            :pages="paged.radio.pages.value"
            :from="paged.radio.from.value"
            :count="paged.radio.hits.value.length"
            :per="paged.radio.per"
            :total="paged.radio.total.value"
            :filtered="paged.radio.filtered.value"
            @go="paged.radio.setPage"
          />
          <p class="m-0 border-b border-line px-5 py-3 text-[12px] text-ink-dim">
            Leere Felder = keine Prüfung. Abweichende Frequenzen bleiben erlaubt, etwa bei anderer Modliste. Standard gilt je Reichweite: neue Teams und Trupps bekommen das Shortrange-Gerät, Longrange-Netze das Longrange-Gerät. „Kanal oder frei“ passt für SEM 52 SL (Kanal 1–12 oder Kanal H) und SEM 70 (AKW 001–999 oder HW): im Funkplan wählt man je Netz Kanal oder freie Frequenz.
          </p>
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

<script setup lang="ts">
/**
 * Missionen › Karten & Loadouts › Fahrzeuge (WUN-59): Fahrzeugkatalog für den Briefing-Baustein „Fahrzeuge & Fuhrpark“.
 * Name, Art, Besatzung, Passagiere, Bewaffnung (Pills mit Freitext), DLC, Bild. Änderungen speichern beim Verlassen des Feldes.
 */
import type { VehicleKind } from '@eudef/domain'
import { apiError } from '~/utils/format'

defineProps<{ dlcs: { id: number, name: string }[] }>()
interface Vehicle { id: number, name: string, kind: VehicleKind, crew: number | null, passengers: number | null, arms: string[], dlcId: number | null, dlc: string | null, image: string | null }
const toast = useToast()
const { data, refresh } = await useFetch<{ vehicles: Vehicle[], canEdit: boolean }>('/api/catalog/vehicles')
const vk = useVehicleKinds()
const busy = ref(false)
const kindFilter = ref<VehicleKind | ''>('')
/* Höchstens 10 je Seite; Suche über Name und Waffen, zusammen mit dem Art-Filter */
const paged = usePagedList(() => data.value?.vehicles ?? [], 10, v => `${v.name} ${v.arms.join(' ')}`, v => !kindFilter.value || v.kind === kindFilter.value)
const q = paged.q
const list = paged.shown
watch(kindFilter, paged.resetPage)
/** Vorschläge fürs Pill-Feld: alle Waffen im Katalog */
const allArms = computed(() => [...new Set((data.value?.vehicles ?? []).flatMap(v => v.arms))].sort((a, b) => a.localeCompare(b, 'de')))

async function call(url: string, method: 'POST' | 'PUT' | 'DELETE', body: Record<string, unknown> | undefined, ok: string) {
  busy.value = true
  try {
    await $fetch(url, { method, body })
    toast.add({ title: ok, color: 'success' })
    await Promise.all([refresh(), vk.refresh()])
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refresh()
    return false
  }
  finally {
    busy.value = false
  }
}
const fields = (v: Pick<Vehicle, 'name' | 'kind' | 'crew' | 'passengers' | 'arms' | 'dlcId'>) => ({ name: v.name, kind: v.kind, crew: v.crew, passengers: v.passengers, arms: v.arms, dlcId: v.dlcId })
function save(v: Vehicle, patch: Partial<Vehicle>) {
  const x = { ...v, ...patch }
  if (JSON.stringify(fields(x)) === JSON.stringify(fields(v))) return
  const done = call(`/api/admin/catalog/vehicles/${v.id}`, 'PUT', fields(x), `${x.name} gespeichert.`)
  // Umbenannt: alphabetisch neu einsortiert, auf seine Seite springen
  if (patch.name !== undefined && patch.name !== v.name) void done.then(ok => ok && paged.reveal(y => y.id === v.id))
  return done
}
const fresh = reactive({ name: '', kind: vk.kinds.value[0]?.key ?? 'rad', crew: '' as string | number, passengers: '' as string | number, arms: [] as string[], dlcId: '' as string | number })
const numOf = (x: string | number) => x === '' || !Number.isFinite(Number(x)) ? null : Math.round(Number(x))
async function add() {
  const name = fresh.name.trim()
  if (!name) return
  const ok = await call('/api/admin/catalog/vehicles', 'POST', { name: fresh.name, kind: fresh.kind, crew: numOf(fresh.crew), passengers: numOf(fresh.passengers), arms: fresh.arms, dlcId: fresh.dlcId === '' ? null : Number(fresh.dlcId) }, `„${fresh.name.trim()}“ hinzugefügt.`)
  if (ok) {
    Object.assign(fresh, { name: '', crew: '', passengers: '', arms: [] })
    kindFilter.value = ''
    paged.reveal(v => v.name === name)
  }
}
const seatsOf = (e: Event) => numOf((e.target as HTMLInputElement).value.trim())

/* Bild: ein verstecktes Dateifeld */
const fileInput = ref<HTMLInputElement>()
const imageFor = ref<Vehicle | null>(null)
function chooseImage(v: Vehicle) {
  imageFor.value = v
  fileInput.value?.click()
}
async function uploadImage(e: Event) {
  const el = e.target as HTMLInputElement
  const f = el.files?.[0]
  el.value = ''
  const v = imageFor.value
  if (!f || !v) return
  if (!/^image\/(?:png|jpeg|webp)$/.test(f.type) || f.size > 3 * 1024 * 1024) {
    toast.add({ title: 'Bitte ein Bild wählen (PNG, JPG oder WebP, höchstens 3 MB).', color: 'error' })
    return
  }
  const buf = new Uint8Array(await f.arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  await call(`/api/admin/catalog/vehicles/${v.id}/image`, 'POST', { data: btoa(bin) }, `Bild für „${v.name}“ gespeichert.`)
}
const confirmDel = ref<number | null>(null)
async function remove(v: Vehicle) {
  if (confirmDel.value !== v.id) {
    confirmDel.value = v.id
    return
  }
  confirmDel.value = null
  await call(`/api/admin/catalog/vehicles/${v.id}`, 'DELETE', undefined, `„${v.name}“ entfernt.`)
}
</script>

<template>
  <EuCard data-testid="catalog-vehicles">
    <EuCardHead>
      <EuLabel>FAHRZEUGE</EuLabel>
      <span class="text-[12px] text-ink-muted">{{ data?.vehicles.length ?? 0 }} Einträge · für den Briefing-Baustein „Fahrzeuge &amp; Fuhrpark“; was fehlt, geht dort als Freitext</span>
    </EuCardHead>
    <input
      ref="fileInput"
      type="file"
      accept="image/png,image/jpeg,image/webp"
      class="hidden"
      data-testid="vehicle-image-file"
      @change="uploadImage"
    >
    <div class="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
      <EuInput
        v-model="q"
        size="s"
        placeholder="Suchen … (auch Waffen, z. B. MG3)"
        aria-label="Fahrzeuge suchen"
        class="w-64"
      />
      <EuButton
        size="s"
        :aria-pressed="kindFilter === ''"
        @click="kindFilter = ''"
      >
        Alle
      </EuButton>
      <EuButton
        v-for="k in vk.kinds.value"
        :key="k.key"
        size="s"
        :aria-pressed="kindFilter === k.key"
        @click="kindFilter = kindFilter === k.key ? '' : k.key"
      >
        {{ k.name }}
      </EuButton>
    </div>
    <p
      class="border-b border-line px-4 py-2 text-[12px] text-ink-muted"
      data-testid="vehicle-arms-qty-hint"
    >
      <b class="font-semibold text-ink-soft">Bewaffnung:</b> Steht am Anfang einer Waffe eine Zahl, gilt sie als Stückzahl.
      „2 MG3“ wird im Briefing zu <b class="font-semibold text-ink-soft">2× MG3</b>. Kaliber deshalb hinten schreiben:
      „Haubitze 25mm“ statt „25mm Haubitze“ (sonst <b class="font-semibold text-ink-soft">25× mm Haubitze</b>).
    </p>
    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-[13px]">
        <thead>
          <tr class="text-left">
            <th
              v-for="h in ['Bild', 'Name', 'Art', 'Besatzung', 'Passagiere', 'Bewaffnung', 'DLC', '']"
              :key="h"
              class="border-b border-line px-3 py-2 font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-ink-muted"
            >
              {{ h }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="v in list"
            :key="v.id"
            class="border-b border-line transition-[background-color,box-shadow] duration-700"
            :class="paged.flash.value === v.id ? 'bg-accent-soft shadow-[inset_0_0_0_2px_var(--accent)]' : ''"
            data-testid="vehicle-row"
          >
            <td class="px-3 py-2">
              <button
                type="button"
                class="flex h-12 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-sm border border-line bg-bg p-1"
                :title="v.image ? 'Bild ersetzen' : 'Bild hochladen'"
                :aria-label="`Bild für ${v.name}`"
                @click="chooseImage(v)"
              >
                <img
                  v-if="v.image"
                  :src="v.image"
                  :alt="v.name"
                  class="h-full w-full object-cover"
                >
                <BriefingVehicleMotif
                  v-else
                  :kind="v.kind"
                />
              </button>
            </td>
            <td class="px-3 py-2">
              <EuInput
                :value="v.name"
                size="s"
                maxlength="128"
                class="w-52"
                :aria-label="`Name ${v.name}`"
                @change="(e: Event) => save(v, { name: (e.target as HTMLInputElement).value })"
              />
            </td>
            <td class="px-3 py-2">
              <EuInput
                as="select"
                size="s"
                :model-value="v.kind"
                :aria-label="`Art ${v.name}`"
                @update:model-value="(k: string | number | null | undefined) => save(v, { kind: k as VehicleKind })"
              >
                <option
                  v-for="k in vk.kinds.value"
                  :key="k.key"
                  :value="k.key"
                >
                  {{ k.name }}
                </option>
              </EuInput>
            </td>
            <td class="px-3 py-2">
              <EuInput
                :value="v.crew ?? ''"
                type="number"
                min="0"
                max="999"
                size="s"
                class="w-16"
                placeholder="–"
                :aria-label="`Besatzung ${v.name}`"
                @change="(e: Event) => save(v, { crew: seatsOf(e) })"
              />
            </td>
            <td class="px-3 py-2">
              <EuInput
                :value="v.passengers ?? ''"
                type="number"
                min="0"
                max="999"
                size="s"
                class="w-16"
                placeholder="–"
                :aria-label="`Passagiere ${v.name}`"
                @change="(e: Event) => save(v, { passengers: seatsOf(e) })"
              />
            </td>
            <td class="px-3 py-2">
              <CatalogArmsInput
                :model-value="v.arms"
                :suggest="allArms"
                :label="`Bewaffnung ${v.name}`"
                @update:model-value="(a: string[]) => save(v, { arms: a })"
              />
            </td>
            <td class="px-3 py-2">
              <EuInput
                as="select"
                size="s"
                :model-value="v.dlcId ?? ''"
                :aria-label="`DLC ${v.name}`"
                @update:model-value="(d: string | number | null | undefined) => save(v, { dlcId: d === '' || d == null ? null : Number(d) })"
              >
                <option value="">
                  kein DLC
                </option>
                <option
                  v-for="d in dlcs"
                  :key="d.id"
                  :value="d.id"
                >
                  {{ d.name }}
                </option>
              </EuInput>
            </td>
            <td class="px-3 py-2 text-right whitespace-nowrap">
              <EuButton
                v-if="v.image"
                size="s"
                variant="ghost"
                :disabled="busy"
                @click="call(`/api/admin/catalog/vehicles/${v.id}/image`, 'DELETE', undefined, `Bild von „${v.name}“ entfernt.`)"
              >
                Bild weg
              </EuButton>
              <EuButton
                size="s"
                variant="danger"
                :disabled="busy"
                @click="remove(v)"
                @blur="confirmDel = null"
              >
                {{ confirmDel === v.id ? 'Wirklich entfernen?' : 'Entfernen' }}
              </EuButton>
            </td>
          </tr>
          <tr v-if="!list.length">
            <td
              colspan="8"
              class="px-3 py-4 text-ink-dim"
            >
              {{ data?.vehicles.length ? 'Nichts gefunden.' : 'Noch keine Fahrzeuge.' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <CatalogPager
      :page="paged.page.value"
      :pages="paged.pages.value"
      :from="paged.from.value"
      :count="paged.hits.value.length"
      :per="paged.per"
      :total="paged.total.value"
      :filtered="paged.filtered.value"
      @go="paged.setPage"
    />
    <form
      class="flex flex-wrap items-end gap-2 px-4 py-3"
      @submit.prevent="add"
    >
      <EuField label="Neues Fahrzeug">
        <EuInput
          v-model="fresh.name"
          size="s"
          maxlength="128"
          placeholder="z. B. Transporthubschrauber"
          class="w-56"
          data-testid="vehicle-new-name"
        />
      </EuField>
      <EuField label="Art">
        <EuInput
          v-model="fresh.kind"
          as="select"
          size="s"
        >
          <option
            v-for="k in vk.kinds.value"
            :key="k.key"
            :value="k.key"
          >
            {{ k.name }}
          </option>
        </EuInput>
      </EuField>
      <EuField label="Besatzung">
        <EuInput
          v-model="fresh.crew"
          type="number"
          min="0"
          max="999"
          size="s"
          class="w-16"
          placeholder="–"
          data-testid="vehicle-new-crew"
        />
      </EuField>
      <EuField label="Passagiere">
        <EuInput
          v-model="fresh.passengers"
          type="number"
          min="0"
          max="999"
          size="s"
          class="w-16"
          placeholder="–"
          data-testid="vehicle-new-passengers"
        />
      </EuField>
      <EuField
        label="Bewaffnung"
        hint="Zahl vorn = Stückzahl"
      >
        <CatalogArmsInput
          v-model="fresh.arms"
          :suggest="allArms"
          label="Bewaffnung des neuen Fahrzeugs"
        />
      </EuField>
      <EuField label="DLC">
        <EuInput
          v-model="fresh.dlcId"
          as="select"
          size="s"
        >
          <option value="">
            kein DLC
          </option>
          <option
            v-for="d in dlcs"
            :key="d.id"
            :value="d.id"
          >
            {{ d.name }}
          </option>
        </EuInput>
      </EuField>
      <EuButton
        type="submit"
        size="s"
        variant="accent"
        :disabled="busy || !fresh.name.trim()"
        data-testid="vehicle-add"
      >
        + Fahrzeug
      </EuButton>
    </form>
    <p class="m-0 px-4 pb-3.5 text-[12px] text-ink-muted">
      <strong class="text-ink-soft">So funktioniert die Bewaffnung:</strong> Waffe tippen, Enter oder Komma übernimmt sie als Pill. Vorschläge kommen aus allen Waffen im Katalog, Freitext geht immer. Anzahl einfach davor schreiben („2× MG3“). Klick auf eine Pill holt sie zum Ändern ins Feld, ✕ entfernt sie, Backspace im leeren Feld nimmt die letzte weg.
    </p>
  </EuCard>
</template>

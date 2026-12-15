<script setup lang="ts">
/**
 * Missionen › Karten & Loadouts › Fahrzeuge (WUN-59): Fahrzeugkatalog für den Briefing-Baustein „Fahrzeuge & Fuhrpark“.
 * Name, Art, Sitze, Bewaffnung, DLC, Bild. Änderungen speichern beim Verlassen des Feldes.
 */
import type { VehicleKind } from '@eudef/domain'
import { apiError } from '~/utils/format'

defineProps<{ dlcs: { id: number, name: string }[] }>()
interface Vehicle { id: number, name: string, kind: VehicleKind, seats: number | null, armament: string, dlcId: number | null, dlc: string | null, image: string | null }
const toast = useToast()
const { data, refresh } = await useFetch<{ vehicles: Vehicle[], canEdit: boolean }>('/api/catalog/vehicles')
const vk = useVehicleKinds()
const busy = ref(false)
const q = ref('')
const kindFilter = ref<VehicleKind | ''>('')
const list = computed(() => (data.value?.vehicles ?? []).filter(v => (!kindFilter.value || v.kind === kindFilter.value) && v.name.toLowerCase().includes(q.value.trim().toLowerCase())))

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
const fields = (v: Pick<Vehicle, 'name' | 'kind' | 'seats' | 'armament' | 'dlcId'>) => ({ name: v.name, kind: v.kind, seats: v.seats, armament: v.armament, dlcId: v.dlcId })
function save(v: Vehicle, patch: Partial<Vehicle>) {
  const x = { ...v, ...patch }
  if (JSON.stringify(fields(x)) === JSON.stringify(fields(v))) return
  return call(`/api/admin/catalog/vehicles/${v.id}`, 'PUT', fields(x), `${x.name} gespeichert.`)
}
const fresh = reactive({ name: '', kind: vk.kinds.value[0]?.key ?? 'rad', seats: '' as string | number, armament: '', dlcId: '' as string | number })
async function add() {
  if (!fresh.name.trim()) return
  const seats = fresh.seats === '' ? null : Number(fresh.seats)
  const ok = await call('/api/admin/catalog/vehicles', 'POST', { name: fresh.name, kind: fresh.kind, seats: Number.isFinite(seats) ? seats : null, armament: fresh.armament, dlcId: fresh.dlcId === '' ? null : Number(fresh.dlcId) }, `„${fresh.name.trim()}“ hinzugefügt.`)
  if (ok) Object.assign(fresh, { name: '', seats: '', armament: '' })
}
const seatsOf = (e: Event) => {
  const s = (e.target as HTMLInputElement).value.trim()
  return s === '' || !Number.isFinite(Number(s)) ? null : Math.round(Number(s))
}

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
        placeholder="Suchen …"
        aria-label="Fahrzeuge suchen"
        class="w-56"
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
    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-[13px]">
        <thead>
          <tr class="text-left">
            <th
              v-for="h in ['Bild', 'Name', 'Art', 'Sitze', 'Bewaffnung', 'DLC', '']"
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
            class="border-b border-line"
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
                :value="v.seats ?? ''"
                type="number"
                min="0"
                max="999"
                size="s"
                class="w-20"
                :aria-label="`Sitze ${v.name}`"
                @change="(e: Event) => save(v, { seats: seatsOf(e) })"
              />
            </td>
            <td class="px-3 py-2">
              <EuInput
                :value="v.armament"
                size="s"
                maxlength="200"
                class="w-48"
                placeholder="–"
                :aria-label="`Bewaffnung ${v.name}`"
                @change="(e: Event) => save(v, { armament: (e.target as HTMLInputElement).value })"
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
              colspan="7"
              class="px-3 py-4 text-ink-dim"
            >
              {{ data?.vehicles.length ? 'Nichts gefunden.' : 'Noch keine Fahrzeuge.' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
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
      <EuField label="Sitze">
        <EuInput
          v-model="fresh.seats"
          type="number"
          min="0"
          max="999"
          size="s"
          class="w-20"
        />
      </EuField>
      <EuField label="Bewaffnung">
        <EuInput
          v-model="fresh.armament"
          size="s"
          maxlength="200"
          class="w-48"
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
  </EuCard>
</template>

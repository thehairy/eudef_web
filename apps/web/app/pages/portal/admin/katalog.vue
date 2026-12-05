<script setup lang="ts">
/*
 * 06.3 Karten, Loadouts & Funkgeräte (wie die Demo): Karten mit Kartenmotiv und Gelände, Loadouts, DLCs,
 * Funkgeräte mit Standard. Einträge, die Missionen nutzen, sind gesperrt.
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
        Einträge, die eine Mission nutzt, sind gesperrt.
      </p>

      <EuCard class="mb-5">
        <EuCardHead>
          <EuLabel>KARTEN</EuLabel>
          <span class="text-[12px] text-ink-muted">{{ data.maps.length }} Einträge · Gelände bestimmt das Kartenmotiv</span>
        </EuCardHead>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] border-b border-line">
          <div
            v-for="m in data.maps"
            :key="m.id"
            class="-mb-px -mr-px flex items-center gap-3 border-r border-b border-line px-3.5 py-2.5"
            data-testid="catalog-map"
          >
            <EuMapArt
              :name="m.name"
              :biome="m.biome"
              :width="192"
              :height="64"
              class="w-24! shrink-0 rounded-sm"
            />
            <div class="min-w-0 flex-1">
              <div class="mb-1 truncate font-semibold">
                {{ m.name }}
              </div>
              <EuInput
                as="select"
                size="s"
                :value="m.biome ?? ''"
                :aria-label="`Gelände ${m.name}`"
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
            <span class="flex-1">{{ it.name }}</span>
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
            <span class="flex-1 font-mono text-[13px]">{{ r.name }}</span>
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

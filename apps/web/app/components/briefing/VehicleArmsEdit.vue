<script setup lang="ts">
/**
 * Bewaffnung eines Fahrzeugs für diese Mission (WUN-71): Standard aus dem Katalog oder eigene Liste mit Menge.
 * „Anpassen“ übernimmt den Standard als Startliste; „20 HE“ oder „6× GBU-12“ im Eingabefeld setzt die Menge mit.
 * Eingerückte Einträge sind Munition der Waffe darüber. Vorschläge: schon in Missionen genutzt (dieses Fahrzeug) und
 * alles aus dem Katalog als Liste beim Tippen.
 */
import { type BriefingVehicle, cleanMissionArms, MISSION_ARMS_MAX, parseArm, vehicleArmsOf } from '@eudef/domain'

const x = defineModel<BriefingVehicle>({ required: true })
const props = defineProps<{
  /** Katalog-Bewaffnung (leer bei Freitext-Fahrzeugen) */
  catalog: readonly string[]
  /** Schon genutzt für dieses Fahrzeug */
  used?: readonly string[]
  /** Alle bekannten Namen für die Vorschlagsliste beim Tippen */
  all?: readonly string[]
}>()

const listId = useId()
const text = ref('')
const custom = computed(() => Array.isArray(x.value.arms))
const std = computed(() => (x.value.std ?? props.catalog).join(' · '))
const list = computed(() => x.value.arms ?? [])
const full = computed(() => list.value.length >= MISSION_ARMS_MAX)
const sugg = computed(() => (props.used ?? []).filter(n => !list.value.some(a => a.n.toLowerCase() === n.toLowerCase())).slice(0, 10))

function useStandard() {
  delete x.value.arms
}
function startCustom() {
  if (!custom.value) x.value.arms = vehicleArmsOf(x.value, props.catalog).list.map(a => ({ ...a }))
}
function add(raw: string) {
  const e = parseArm(raw)
  if (!e.n || full.value) return
  const arr = x.value.arms ?? []
  if (arr.at(-1)?.sub) e.sub = true
  x.value.arms = cleanMissionArms([...arr, e])
  text.value = ''
}
function onAdd() {
  if (text.value.trim()) add(text.value)
}
function move(i: number) {
  const arr = [...list.value]
  const [a] = arr.splice(i, 1)
  arr.splice(i - 1, 0, a!)
  x.value.arms = cleanMissionArms(arr)
}
function toggleSub(i: number) {
  const a = list.value[i]
  if (!a || i === 0) return
  if (a.sub) delete a.sub
  else a.sub = true
}
function remove(i: number) {
  x.value.arms = cleanMissionArms(list.value.filter((_, j) => j !== i))
}
function setQty(i: number, v: string) {
  const a = list.value[i]
  if (!a) return
  const n = Number(v)
  a.q = v.trim() && Number.isInteger(n) && n >= 1 ? Math.min(9999, n) : null
}
function setName(i: number, v: string) {
  const a = list.value[i]
  if (!a) return
  if (!v.trim()) remove(i)
  else a.n = v.replace(/\s+/g, ' ').trim().slice(0, 80)
}
const noCatalog = computed(() => !props.catalog.length && !x.value.std?.length)
</script>

<template>
  <div
    class="col-span-full flex flex-col gap-2.5 rounded-md border border-line-strong bg-surface-100 p-3"
    data-testid="vehicle-arms-edit"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-dim">Bewaffnung in dieser Mission</span>
      <span
        class="inline-flex overflow-hidden rounded-sm border border-line-control"
        role="group"
        aria-label="Bewaffnung"
      >
        <button
          type="button"
          class="min-h-8 cursor-pointer border-0 border-r border-line bg-bg px-3 text-[12px] font-semibold text-ink-muted aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
          :aria-pressed="!custom"
          data-testid="arms-standard"
          @click="useStandard"
        >{{ noCatalog ? 'Keine Angabe' : 'Standard aus dem Katalog' }}</button>
        <button
          type="button"
          class="min-h-8 cursor-pointer border-0 bg-bg px-3 text-[12px] font-semibold text-ink-muted aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
          :aria-pressed="custom"
          data-testid="arms-custom"
          @click="startCustom"
        >Anpassen</button>
      </span>
    </div>
    <p
      v-if="!noCatalog"
      class="m-0 text-[12px] text-ink-muted"
    >
      {{ x.std ? 'Katalog-Stand bei Missionsende' : 'Standard (Adminpanel › Katalog)' }}: <b class="font-medium text-ink-soft">{{ std }}</b>
    </p>
    <p
      v-else-if="!custom"
      class="m-0 text-[12px] text-ink-muted"
    >
      Im Katalog ist keine Bewaffnung hinterlegt. Mit „Anpassen“ trägst du sie für diese Mission ein.
    </p>
    <template v-if="custom">
      <div class="flex flex-col gap-1">
        <div
          v-for="(a, i) in list"
          :key="i"
          class="grid grid-cols-[64px_minmax(0,1fr)_auto_auto_auto] items-center gap-1.5 rounded-sm border border-line bg-bg p-1"
          :class="a.sub ? 'ml-7' : ''"
          data-testid="arm-row"
        >
          <EuInput
            :value="a.q ?? ''"
            type="number"
            min="1"
            max="9999"
            size="s"
            placeholder="–"
            class="text-right font-mono"
            :aria-label="`Menge ${a.n}`"
            @change="setQty(i, ($event.target as HTMLInputElement).value)"
          />
          <EuInput
            :value="a.n"
            size="s"
            maxlength="80"
            :list="listId"
            :aria-label="`Waffe oder Munition ${i + 1}`"
            @change="setName(i, ($event.target as HTMLInputElement).value)"
          />
          <EuButton
            size="icon"
            variant="ghost"
            :disabled="i === 0"
            :title="a.sub ? 'Ausrücken' : 'Als Munition unter die Waffe darüber einrücken'"
            :aria-label="a.sub ? `${a.n} ausrücken` : `${a.n} einrücken`"
            data-testid="arm-sub"
            @click="toggleSub(i)"
          >
            <EuGlyph :name="a.sub ? 'outdent' : 'indent'" />
          </EuButton>
          <EuButton
            size="icon"
            variant="ghost"
            :disabled="i === 0"
            :aria-label="`${a.n} nach oben`"
            @click="move(i)"
          >
            <EuGlyph name="arrow-up" />
          </EuButton>
          <EuButton
            size="icon"
            variant="danger"
            :aria-label="`${a.n} entfernen`"
            data-testid="arm-remove"
            @click="remove(i)"
          >
            <EuGlyph name="x" />
          </EuButton>
        </div>
        <p
          v-if="!list.length"
          class="m-0 text-[12px] text-ink-muted"
        >
          Leer: Das Fahrzeug erscheint im Briefing ohne Bewaffnung.
        </p>
      </div>
      <div class="flex gap-1.5">
        <EuInput
          v-model="text"
          size="s"
          class="min-w-0 flex-1"
          maxlength="90"
          :list="listId"
          :disabled="full"
          :placeholder="full ? `Höchstens ${MISSION_ARMS_MAX} Einträge` : '+ Waffe oder Munition, z. B. „20 HE“ oder „6× GBU-12“, Enter'"
          aria-label="Waffe oder Munition hinzufügen"
          data-testid="arm-add"
          @keydown.enter.prevent="onAdd"
        />
        <EuButton
          size="s"
          :disabled="!text.trim() || full"
          @click="onAdd"
        >
          Hinzufügen
        </EuButton>
      </div>
      <div
        v-if="sugg.length"
        class="flex flex-wrap items-center gap-1"
      >
        <span class="mr-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-dim">Schon genutzt</span>
        <button
          v-for="n in sugg"
          :key="n"
          type="button"
          class="inline-flex cursor-pointer items-center rounded-full border border-dashed border-line-strong bg-transparent px-2 py-0.5 text-[11.5px] leading-[1.3] text-ink-muted hover:border-accent hover:text-accent-text"
          :disabled="full"
          data-testid="arm-suggest"
          @click="add(n)"
        >
          + {{ n }}
        </button>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-dim">
        <span>{{ (x.count ?? 1) > 1 ? `Gilt für jedes der ${x.count} Fahrzeuge. Anders bestückt? Fahrzeug ein zweites Mal hinzufügen.` : 'Menge leer lassen, wenn sie egal ist. Einrücken hängt Munition an die Waffe darüber.' }}</span>
        <EuButton
          size="s"
          variant="ghost"
          data-testid="arms-reset"
          @click="useStandard"
        >
          {{ noCatalog ? 'Liste entfernen' : 'Auf Standard zurücksetzen' }}
        </EuButton>
      </div>
    </template>
    <datalist :id="listId">
      <option
        v-for="n in all ?? []"
        :key="n"
        :value="n"
      />
    </datalist>
  </div>
</template>

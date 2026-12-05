<script setup lang="ts">
/*
 * 06.2 Bereiche & Stundenverteilung (AD-11, AD-25, AD-26): Ausbilder-Faktor, Bereiche mit Kürzel und Name,
 * Weitergabe per Faktor (nicht verkettet). Bereiche in Benutzung sind nicht löschbar. Erst sammeln, dann speichern.
 */
import { areaIssues, fmtHours } from '@eudef/domain'
import { apiError } from '~/utils/format'

const toast = useToast()
const { data, refresh } = await useFetch('/api/admin/areas', { key: 'admin-areas' })

interface DraftArea { key: number, id: number | null, code: string, name: string, color: string, usage: string, free: boolean, transfers: { to: number, factor: string }[] }
const d = reactive<{ trainerFactor: string, areas: DraftArea[], removed: number[] }>({ trainerFactor: '0,5', areas: [], removed: [] })
let seq = 0
function load() {
  const x = data.value
  if (!x) return
  d.trainerFactor = String(x.trainerFactor).replace('.', ',')
  d.areas = x.areas.map(a => ({ key: a.id, id: a.id, code: a.code, name: a.name, color: a.color, usage: a.usage, free: a.free, transfers: a.transfers.map(t => ({ to: t.toAreaId, factor: String(t.factor).replace('.', ',') })) }))
  d.removed = []
  seq = -1
}
watch(data, load, { immediate: true })

const num = (v: string) => Number.parseFloat(v.replace(',', '.'))
const tf = computed(() => num(d.trainerFactor))
const tfBad = computed(() => !(tf.value >= 0 && tf.value <= 2))
const draft = computed(() => d.areas.map(a => ({ id: a.id, code: a.code, name: a.name, color: a.color, transfers: a.transfers.map(t => ({ toAreaId: t.to, factor: num(t.factor) })) })))
const issues = computed(() => areaIssues(draft.value.map(a => ({ ...a, id: a.id ?? 0, transfers: a.transfers }))))
const changed = computed(() => {
  const x = data.value
  if (!x) return false
  return tf.value !== x.trainerFactor || d.removed.length > 0 || JSON.stringify(draft.value) !== JSON.stringify(x.areas.map(a => ({ id: a.id, code: a.code, name: a.name, color: a.color, transfers: a.transfers.map(t => ({ toAreaId: t.toAreaId, factor: t.factor })) })))
})
const label = (key: number) => {
  const a = d.areas.find(x => x.key === key)
  return a ? `${a.code} · ${a.name}` : '—'
}
const example = (a: DraftArea) => {
  if (!a.transfers.length) return ''
  const parts = [`3 h ${a.code}`, ...a.transfers.map(t => `${fmtHours(3 * (num(t.factor) || 0))} ${d.areas.find(x => x.key === t.to)?.code ?? ''}`)]
  return `Beispiel: 3 h ${a.code} → ${parts.join(', ')}`
}
function addRule(a: DraftArea, e: Event) {
  const el = e.target as HTMLSelectElement
  const to = Number(el.value)
  el.value = ''
  if (to && !a.transfers.some(t => t.to === to)) a.transfers.push({ to, factor: '1' })
}
function removeArea(a: DraftArea) {
  if (a.id != null) d.removed.push(a.id)
  d.areas = d.areas.filter(x => x !== a)
  for (const x of d.areas) x.transfers = x.transfers.filter(t => t.to !== a.key)
}
const newArea = reactive({ code: '', name: '', err: '' })
function addArea() {
  if (!newArea.code.trim() || !newArea.name.trim()) {
    newArea.err = 'Kürzel und Name angeben.'
    return
  }
  if (d.areas.some(a => a.code.trim().toLowerCase() === newArea.code.trim().toLowerCase())) {
    newArea.err = 'Das Kürzel gibt es schon.'
    return
  }
  d.areas.push({ key: seq--, id: null, code: newArea.code.trim(), name: newArea.name.trim(), color: '#9AA3B2', usage: 'neu', free: true, transfers: [] })
  Object.assign(newArea, { code: '', name: '', err: '' })
}

const busy = ref(false)
async function save() {
  if (issues.value.length || tfBad.value) return
  busy.value = true
  try {
    // Neue Bereiche: Weitergaben verweisen mit -(Position + 1) auf sie
    const pos = new Map(d.areas.map((a, i) => [a.key, a.id ?? -(i + 1)]))
    await $fetch('/api/admin/areas', {
      method: 'POST',
      body: {
        trainerFactor: tf.value,
        areas: d.areas.map(a => ({ id: a.id, code: a.code, name: a.name, color: a.color, transfers: a.transfers.map(t => ({ toAreaId: pos.get(t.to)!, factor: num(t.factor) })) })),
        removed: d.removed,
      },
    })
    toast.add({ title: 'Bereiche gespeichert. Gilt ab dem nächsten AAR bzw. der nächsten Nachbearbeitung; Stundenkonten rechnen sofort neu.', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div
    class="flex flex-col gap-5"
    data-testid="area-editor"
  >
    <EuCard>
      <div class="flex flex-wrap items-center gap-3 p-5">
        <EuLabel>AUSBILDUNGSZEIT FÜR AUSBILDER</EuLabel>
        <EuField
          label="Faktor"
          class="flex-row items-center gap-2"
        >
          <EuInput
            v-model="d.trainerFactor"
            inputmode="decimal"
            class="w-20 font-mono"
            data-testid="trainer-factor"
          />
        </EuField>
        <span class="text-[12px] text-ink-muted">Erlaubt 0 bis 2, Standard 0,5: Bei 2 h Ausbildung erhält der Ausbilder {{ tfBad ? '—' : fmtHours(2 * tf) }}. Gilt ab dem nächsten AAR bzw. der nächsten Nachbearbeitung einer Ausbildung; der Ausbilder erhält nur diesen Anteil, auch wenn er zusätzlich einen Slot hat.</span>
        <span
          v-if="tfBad"
          class="text-[12px] text-warn-text"
        >Bitte einen Faktor zwischen 0 und 2 angeben, z. B. 0,5.</span>
      </div>
    </EuCard>

    <EuCard>
      <template #head>
        <EuLabel>BEREICHE · STUNDENKONTEN & VERTEILUNG</EuLabel>
      </template>
      <template #aside>
        <span class="text-[12px] text-ink-muted">Faktor 1 = volle Zeit · Weitergabe wird nicht verkettet</span>
      </template>
      <div class="grid gap-4 p-5 md:grid-cols-2 2xl:grid-cols-3">
        <div
          v-for="a in d.areas"
          :key="a.key"
          class="flex flex-col gap-2.5 rounded-md border border-line bg-surface-100 p-4"
          :data-testid="`area-ed-${a.code}`"
        >
          <div class="flex items-center gap-2">
            <span
              class="size-2.5 shrink-0 rounded-full"
              :style="{ background: a.color }"
            />
            <EuInput
              v-model="a.code"
              size="s"
              class="w-20 font-mono"
              aria-label="Kürzel"
            />
            <EuInput
              v-model="a.name"
              size="s"
              class="min-w-0 flex-1"
              aria-label="Name"
            />
            <button
              v-if="a.free"
              type="button"
              class="cursor-pointer border-0 bg-transparent text-[16px] text-danger-text"
              :aria-label="`${a.code} löschen`"
              @click="removeArea(a)"
            >
              ×
            </button>
            <span
              v-else
              class="text-ink-dim"
              title="In Benutzung – nicht löschbar"
            >●</span>
          </div>
          <span class="text-[11px] text-ink-dim">{{ a.usage }}</span>
          <span class="font-mono text-[11px] text-ink-dim">GIBT ZUSÄTZLICH ZEIT AN</span>
          <div
            v-for="(t, i) in a.transfers"
            :key="t.to"
            class="flex items-center gap-2 text-[13px]"
          >
            <span class="flex-1">{{ label(t.to) }}</span>
            <span class="text-ink-muted">×</span>
            <EuInput
              v-model="t.factor"
              size="s"
              inputmode="decimal"
              class="w-16 font-mono"
              :aria-label="`Faktor ${a.code} an ${label(t.to)}`"
            />
            <button
              type="button"
              class="cursor-pointer border-0 bg-transparent text-danger-text"
              :aria-label="`Weitergabe an ${label(t.to)} entfernen`"
              @click="a.transfers.splice(i, 1)"
            >
              ×
            </button>
          </div>
          <span
            v-if="!a.transfers.length"
            class="text-[12px] text-ink-muted"
          >Nur dieser Bereich – keine weitere Gutschrift.</span>
          <EuInput
            as="select"
            size="s"
            value=""
            :aria-label="`Weitergabe von ${a.code} hinzufügen`"
            @change="(e: Event) => addRule(a, e)"
          >
            <option value="">
              + Weitergabe an …
            </option>
            <option
              v-for="b in d.areas.filter(x => x.key !== a.key && !a.transfers.some(t => t.to === x.key))"
              :key="b.key"
              :value="b.key"
            >
              {{ b.code }} · {{ b.name }}
            </option>
          </EuInput>
          <span class="text-[12px] text-ink-soft">{{ example(a) }}</span>
        </div>
      </div>
      <div class="flex flex-wrap items-end gap-2.5 border-t border-line p-5">
        <EuField label="Kürzel">
          <EuInput
            v-model="newArea.code"
            class="w-28"
            placeholder="z. B. Pio"
            data-testid="area-new-code"
          />
        </EuField>
        <EuField label="Name">
          <EuInput
            v-model="newArea.name"
            placeholder="z. B. Pioniere"
            data-testid="area-new-name"
          />
        </EuField>
        <EuButton
          data-testid="area-add"
          @click="addArea"
        >
          + Bereich
        </EuButton>
        <span
          v-if="newArea.err"
          class="text-[13px] text-warn-text"
        >{{ newArea.err }}</span>
      </div>
    </EuCard>

    <div class="flex flex-wrap items-center gap-3">
      <EuButton
        variant="primary"
        :disabled="busy || !changed || !!issues.length || tfBad"
        data-testid="areas-save"
        @click="save"
      >
        Bereiche speichern
      </EuButton>
      <EuButton
        v-if="changed"
        variant="ghost"
        @click="load"
      >
        Änderungen verwerfen
      </EuButton>
      <span
        v-for="(x, i) in issues"
        :key="i"
        class="text-[13px] text-warn-text"
      >{{ x }}</span>
    </div>
  </div>
</template>

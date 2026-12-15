<script setup lang="ts">
/**
 * Bewaffnung als Pills (Fahrzeugkatalog): Waffe tippen, Enter oder Komma übernimmt sie, Freitext geht immer.
 * Vorschläge aus `suggest` (alle Waffen im Katalog). Klick auf eine Pill holt sie zum Ändern ins Feld, ✕ entfernt sie,
 * Backspace im leeren Feld nimmt die letzte weg. Jede Änderung meldet die ganze Liste (v-model).
 */
import { cleanVehicleArms, VEHICLE_ARM_MAX_LEN, VEHICLE_ARMS_MAX } from '@eudef/domain'

const props = defineProps<{ suggest?: readonly string[], label: string, disabled?: boolean }>()
const model = defineModel<string[]>({ required: true })
const text = ref('')
const input = useTemplateRef<HTMLInputElement>('input')
const listId = useId()

function set(next: string[]) {
  const clean = cleanVehicleArms(next)
  if (JSON.stringify(clean) !== JSON.stringify(model.value)) model.value = clean
}
function commit() {
  const parts = text.value.split(/[,;]/).map(x => x.trim()).filter(Boolean)
  text.value = ''
  if (parts.length) set([...model.value, ...parts])
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault()
    commit()
  }
  else if (e.key === 'Backspace' && !text.value && model.value.length) set(model.value.slice(0, -1))
}
/* Vorschlag aus der Liste gewählt (Datalist): sofort übernehmen */
function onInput() {
  if (props.suggest?.includes(text.value.trim())) commit()
}
function edit(i: number) {
  if (props.disabled) return
  const arr = [...model.value]
  const [a] = arr.splice(i, 1)
  set(arr)
  text.value = a ?? ''
  nextTick(() => input.value?.focus())
}
function remove(i: number) {
  set(model.value.filter((_, j) => j !== i))
}
const full = computed(() => model.value.length >= VEHICLE_ARMS_MAX)
</script>

<template>
  <div
    class="box-border flex min-h-8.5 w-full max-w-[420px] min-w-[240px] cursor-text flex-wrap items-center gap-1 rounded-md border border-line-control bg-bg px-1 py-[3px] focus-within:border-accent"
    data-testid="arms-input"
    @click.self="input?.focus()"
  >
    <span
      v-for="(a, i) in model"
      :key="`${i}-${a}`"
      class="inline-flex max-w-full items-center rounded-full border border-line-strong bg-surface-200 text-[11.5px] leading-[1.3] text-ink-soft"
      data-testid="arm-pill"
    >
      <button
        type="button"
        class="cursor-pointer truncate border-0 bg-transparent py-0.5 pr-0.5 pl-2 text-inherit hover:underline"
        title="Ändern"
        :disabled="disabled"
        @click="edit(i)"
      >{{ a }}</button>
      <button
        type="button"
        class="flex h-4.5 w-4.5 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[10px] text-ink-dim hover:bg-danger-soft hover:text-danger-text"
        :aria-label="`${a} entfernen`"
        :disabled="disabled"
        @click="remove(i)"
      >✕</button>
    </span>
    <input
      ref="input"
      v-model="text"
      class="min-w-[90px] flex-[1_1_90px] border-0 bg-transparent px-1 py-[3px] font-sans text-[12.5px] text-ink outline-none placeholder:text-ink-dim"
      :placeholder="full ? 'Liste voll' : model.length ? '+ Waffe' : 'z. B. MG3 – Enter'"
      :aria-label="label"
      :maxlength="VEHICLE_ARM_MAX_LEN"
      :disabled="disabled || full"
      :list="suggest?.length ? listId : undefined"
      @keydown="onKey"
      @input="onInput"
      @blur="commit"
    >
    <datalist
      v-if="suggest?.length"
      :id="listId"
    >
      <option
        v-for="s in suggest"
        :key="s"
        :value="s"
      />
    </datalist>
  </div>
</template>

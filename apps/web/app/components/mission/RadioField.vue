<script setup lang="ts">
/**
 * Funk eines Netzes bearbeiten: Gerät aus dem Katalog, Frequenz (MHz) bzw. Block/Kanal mit ±, Hinweis zum Band.
 * Kanal-Geräte (SEM 52 SL, SEM 70) wählen davor Kanal oder freie Frequenz (Kanal H bzw. HW); ± folgt dem Raster.
 * Hinweise sperren nie: gelb außerhalb der Empfehlung, rot außerhalb des Bands oder bei unlesbarem Wert.
 */
import { checkRadio, defaultDevice, FREE_PREFIX, initialRadioValue, parsePresetValue, type RadioDevice, type RadioReach, type RadioSetting, stepRadioValue } from '@eudef/domain'

const props = withDefaults(defineProps<{
  devices: RadioDevice[]
  label: string
  reach?: RadioReach
  disabled?: boolean
}>(), { reach: 'kurz', disabled: false })
const model = defineModel<RadioSetting | null | undefined>()

const device = computed(() => props.devices.find(d => d.id === model.value?.radioId))
const check = computed(() => checkRadio(device.value, model.value?.value ?? ''))
const options = computed(() => props.devices.toSorted((a, b) => Number(b.reach === props.reach) - Number(a.reach === props.reach)))

function set(patch: Partial<RadioSetting>) {
  const cur = model.value ?? { radioId: defaultDevice(props.devices, props.reach)?.id ?? null, value: '' }
  const next = { ...cur, ...patch }
  model.value = next.radioId === null && !next.value ? null : next
}
const preset = computed(() => device.value?.tuning === 'preset')
/** Kanal-Gerät: Kanal gewählt oder freie Frequenz (leer = Kanal) */
const mode = computed<'channel' | 'free'>(() => {
  const v = model.value?.value ?? ''
  if (!preset.value || !v) return 'channel'
  return v.toUpperCase().startsWith(FREE_PREFIX) || parsePresetValue(device.value, v)?.mhz !== undefined ? 'free' : 'channel'
})
/** Im Feld steht die Frequenz ohne „F:“; gespeichert wird sie mit, solange „frei“ gewählt ist */
const shown = computed(() => {
  const v = model.value?.value ?? ''
  return preset.value && v.toUpperCase().startsWith(FREE_PREFIX) ? v.slice(FREE_PREFIX.length) : v
})
function input(v: unknown) {
  const t = String(v ?? '')
  set({ value: preset.value && mode.value === 'free' && t.trim() ? FREE_PREFIX + t : t })
}
/** Anderes Gerät: bei anderer Einstellart (MHz ↔ Kanal) passt der alte Wert nicht mehr, dann Startwert */
function setDevice(v: unknown) {
  const radioId = v === '' || v === null ? null : Number(v)
  const next = props.devices.find(d => d.id === radioId)
  const keep = !model.value?.value || !next || next.tuning === device.value?.tuning
  set(keep ? { radioId } : { radioId, value: initialRadioValue(next) })
}
function setMode(m: unknown) {
  if (m === 'channel' || m === 'free') set({ value: initialRadioValue(device.value, m) })
}
const placeholder = computed(() => {
  if (device.value?.tuning === 'kanal') return 'Block/Kanal'
  if (preset.value && mode.value === 'channel') return device.value?.channels && device.value.channels >= 100 ? '001' : '1'
  return 'MHz'
})
function step(d: 1 | -1) {
  set({ value: stepRadioValue(device.value, model.value?.value || initialRadioValue(device.value, mode.value), d) })
}
</script>

<template>
  <span
    class="inline-flex flex-wrap items-center gap-1.5"
    data-testid="radio-field"
  >
    <EuInput
      as="select"
      size="s"
      class="w-36"
      :model-value="model?.radioId ?? ''"
      :aria-label="`Gerät ${label}`"
      :disabled="disabled"
      @update:model-value="setDevice"
    >
      <option value="">
        – kein Gerät –
      </option>
      <option
        v-for="d in options"
        :key="d.id"
        :value="d.id"
      >
        {{ d.name }}
      </option>
    </EuInput>
    <EuInput
      v-if="preset && device"
      as="select"
      size="s"
      class="w-28"
      :model-value="mode"
      :aria-label="`Einstellung ${label}`"
      :disabled="disabled"
      @update:model-value="setMode"
    >
      <option value="channel">
        {{ device.channelLabel || 'Kanal' }}
      </option>
      <option value="free">
        {{ device.freeLabel || 'Frei' }}
      </option>
    </EuInput>
    <EuButton
      size="icon"
      :aria-label="`${label} runter`"
      :disabled="disabled"
      @click="step(-1)"
    >−</EuButton>
    <EuInput
      size="s"
      class="w-24 font-mono"
      :model-value="shown"
      :placeholder="placeholder"
      :aria-label="`Frequenz ${label}`"
      :disabled="disabled"
      @update:model-value="input"
    />
    <EuButton
      size="icon"
      :aria-label="`${label} hoch`"
      :disabled="disabled"
      @click="step(1)"
    >+</EuButton>
    <span
      v-if="check.text"
      class="text-[12px]"
      :class="check.level === 'error' ? 'text-danger-text' : 'text-gold-text'"
      data-testid="radio-check"
      :data-level="check.level"
    ><EuGlyph
      v-if="check.level === 'error'"
      name="x"
    /><template v-else>!</template> {{ check.text }}</span>
  </span>
</template>

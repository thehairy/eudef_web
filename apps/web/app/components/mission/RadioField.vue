<script setup lang="ts">
/**
 * Funk eines Netzes bearbeiten: Gerät aus dem Katalog, Frequenz (MHz) bzw. Block/Kanal mit ±, Hinweis zum Band.
 * Hinweise sperren nie: gelb außerhalb der Empfehlung, rot außerhalb des Bands oder bei unlesbarem Wert.
 */
import { checkRadio, defaultDevice, type RadioDevice, type RadioReach, type RadioSetting, stepRadioValue } from '@eudef/domain'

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
function step(d: 1 | -1) {
  set({ value: stepRadioValue(device.value, model.value?.value || (device.value?.tuning === 'kanal' ? '1/1' : String(device.value?.recMin ?? 210)), d) })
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
      @update:model-value="(v: unknown) => set({ radioId: v === '' || v === null ? null : Number(v) })"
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
    <EuButton
      size="icon"
      :aria-label="`${label} runter`"
      :disabled="disabled"
      @click="step(-1)"
    >−</EuButton>
    <EuInput
      size="s"
      class="w-24 font-mono"
      :model-value="model?.value ?? ''"
      :placeholder="device?.tuning === 'kanal' ? 'Block/Kanal' : 'MHz'"
      :aria-label="`Frequenz ${label}`"
      :disabled="disabled"
      @update:model-value="(v: unknown) => set({ value: String(v ?? '') })"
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

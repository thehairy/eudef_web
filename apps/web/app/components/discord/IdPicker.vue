<script setup lang="ts">
/**
 * Discord-ID wählen (06.8 Discord): Nach „Verbindung testen“ eine Auswahl mit Namen vom Server, sonst ein Feld für die
 * nackte ID (Rechtsklick → „ID kopieren“ im Entwicklermodus von Discord). Eine ID, die nicht in der Liste steht, bleibt sichtbar.
 */
const model = defineModel<string>({ required: true })
const props = defineProps<{ options: { id: string, name: string, hint?: string | null }[] | null, empty?: string, label: string }>()
const known = computed(() => props.options?.some(o => o.id === model.value) ?? false)
</script>

<template>
  <EuInput
    v-if="options"
    v-model="model"
    as="select"
    size="s"
    :aria-label="label"
  >
    <option value="">
      {{ empty ?? '— keine —' }}
    </option>
    <option
      v-if="model && !known"
      :value="model"
    >
      Unbekannt ({{ model }})
    </option>
    <option
      v-for="o in options"
      :key="o.id"
      :value="o.id"
    >
      {{ o.hint ? `${o.name} · ${o.hint}` : o.name }}
    </option>
  </EuInput>
  <EuInput
    v-else
    v-model="model"
    size="s"
    inputmode="numeric"
    placeholder="ID"
    :aria-label="label"
  />
</template>

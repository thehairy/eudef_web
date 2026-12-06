<script setup lang="ts">
/** Kleine Auswahl (EuInput als select) mit Optionen als Liste, für den Nachrichten-Editor */
const model = defineModel<string>({ required: true })
defineProps<{ options: readonly { value: string, label: string }[], label: string }>()
</script>

<template>
  <EuInput
    v-model="model"
    as="select"
    size="s"
    :aria-label="label"
  >
    <option
      v-for="o in options"
      :key="o.value"
      :value="o.value"
    >
      {{ o.label }}
    </option>
  </EuInput>
</template>

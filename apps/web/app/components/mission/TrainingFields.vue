<script setup lang="ts">
/** Ausbildung (nur Art „Ausbildung“): Bereich, Ausbilder, Inhalte – wie in der Demo „2 · Ausbildung“ */
import type { DetailsModel } from './DetailsForm.vue'

const training = defineModel<NonNullable<DetailsModel['training']>>({ required: true })
defineProps<{
  lists: { members: { id: number, callsign: string }[], areas: { id: number, code: string, name: string }[] }
}>()
const contents = computed({
  get: () => training.value.contents.join('\n'),
  set: (v: string) => (training.value.contents = v.split('\n')),
})
</script>

<template>
  <div class="grid grid-cols-2 gap-x-4 gap-y-4 max-md:grid-cols-1">
    <EuField label="Bereich der Ausbildung">
      <EuInput
        v-model.number="training.areaId"
        as="select"
      >
        <option
          v-for="a in lists.areas"
          :key="a.id"
          :value="a.id"
        >
          {{ a.name }}
        </option>
      </EuInput>
    </EuField>
    <EuField label="Ausbilder">
      <EuInput
        v-model.number="training.trainerId"
        as="select"
      >
        <option :value="null">
          — wie Hauptzeus
        </option>
        <option
          v-for="m in lists.members"
          :key="m.id"
          :value="m.id"
        >
          {{ m.callsign }}
        </option>
      </EuInput>
    </EuField>
    <EuField
      label="Inhalte (eine Zeile pro Inhalt)"
      class="col-span-2 max-md:col-span-1"
      hint="Teilnehmer erhalten die Zeit als Ausbildungszeit in diesem Bereich, der Ausbilder das 0,5-Fache – keine Einsatzzeit."
    >
      <EuInput
        v-model="contents"
        as="textarea"
        rows="3"
        placeholder="z. B. Verwundetenversorgung nach CABC"
      />
    </EuField>
  </div>
</template>

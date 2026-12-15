<script setup lang="ts">
/**
 * PLANOPS-Links der Lagekarte bearbeiten (Feature-Schalter briefing.tacmap): im 5-Punkte-Editor als eigene Karte,
 * im Briefing-Baukasten im Baustein „Lagekarte“. Fehler sofort zeigen, Speichern prüft der Server noch einmal.
 */
import { type BriefingMap, briefingMapErrors } from '@eudef/domain'

const map = defineModel<BriefingMap>({ required: true })
defineProps<{ builder?: boolean }>()
const errors = computed(() => briefingMapErrors(map.value))
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="m-0 text-[13px] text-ink-muted">
      Karte in PLANOPS zeichnen, dort „Teilen“ öffnen und den Nur-lesen-Link hier einfügen. Mitglieder sehen ein Vorschaubild und können die Live-Karte öffnen.
    </p>
    <EuField label="Nur-lesen-Link">
      <EuInput
        v-model="map.view"
        size="s"
        placeholder="Nur-lesen-Link aus PLANOPS (ViewMap)"
        data-testid="map-view-link"
      />
    </EuField>
    <EuField
      label="Bearbeiten-Link (optional)"
      hint="Sehen nur Zeus, Missionsbauer und wer das Briefing bearbeiten darf."
    >
      <EuInput
        v-model="map.edit"
        size="s"
        placeholder="Bearbeiten-Link aus PLANOPS (EditMap)"
        data-testid="map-edit-link"
      />
    </EuField>
    <EuCheckLabel
      :model-value="!!map.guest"
      @update:model-value="(x: boolean) => (map.guest = x)"
    >
      Vorschaubild auch in der Gastansicht zeigen
    </EuCheckLabel>
    <EuNotice
      v-for="e in errors"
      :key="e"
      variant="warn"
      data-testid="map-error"
    >
      {{ e }}
    </EuNotice>
    <p
      v-if="map.view && !errors.length"
      class="m-0 text-[12px] text-ink-dim"
    >
      {{ builder ? 'Im Baustein „Phasen“' : 'Je Phase unter „3 · Durchführung“' }} lässt sich die passende PLANOPS-Phase eintragen; sie erscheint dann als Umschalter an der Karte.
    </p>
  </div>
</template>

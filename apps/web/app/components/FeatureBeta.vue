<script setup lang="ts">
/*
 * 07 Feature-Schalter: Kennzeichen „BETA“ mit Knopf „Rückmeldung“ an Teilen hinter einem Schalter in Erprobung
 * (Stufe Superuser oder Tester). In den Stufen Aus und Alle zeigt es nichts. Die Rückmeldung wird ein FED-Ticket im
 * Wünsche-Board mit Bezug auf den Schalter. Einbau: <FeatureBeta flag="bereich.name" /> neben die Überschrift des Teils.
 */
import { type FeatureKey, featureFlagDef } from '@eudef/domain'

const props = defineProps<{ flag: FeatureKey }>()
const beta = useFeatureBeta(props.flag)
const open = ref(false)
const title = computed(() => featureFlagDef(props.flag)?.title ?? props.flag)
</script>

<template>
  <span
    v-if="beta"
    class="inline-flex items-center gap-2"
    :data-flag="flag"
    data-testid="feature-beta"
  >
    <EuChip
      variant="reserve"
      size="s"
      :title="`In Erprobung: ${title}`"
    >BETA</EuChip>
    <EuButton
      size="s"
      title="Rückmeldung zur Beta geben"
      data-testid="feature-beta-feedback"
      @click="open = true"
    >
      Rückmeldung
    </EuButton>
    <FeatureFeedbackDialog
      v-if="open"
      :flag="flag"
      @close="open = false"
    />
  </span>
</template>

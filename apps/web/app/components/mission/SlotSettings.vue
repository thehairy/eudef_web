<script setup lang="ts">
/**
 * Slot-Einstellungen einer Mission als drei Kacheln im Kopf der Slotliste (Assistent und Zeus-Modus):
 * Feste Slots verwenden · Slotlimits überschreiten · Spezialevent ohne Slotlimits.
 * Beide Limit-Kacheln darf jeder Ersteller bzw. jede Leitung setzen. „Überschreiten“: echte Verstöße gehen vor dem
 * Veröffentlichen zur Genehmigung (jede neue Abweichung erneut). „Spezialevent“ schließt das Überschreiten ein und wird
 * einmal genehmigt, danach brauchen Verstöße keine Genehmigung mehr; wer selbst genehmigen darf, setzt es direkt.
 * Offduty (`advisory`, WUN-41): Begrenzungen sind nur ein Hinweis, statt der beiden Limit-Kacheln steht eine Info-Kachel.
 */
const fixed = defineModel<boolean>('fixed', { default: true })
const overridden = defineModel<boolean>('overridden', { required: true })
const free = defineModel<boolean>('free', { required: true })
const props = defineProps<{
  /** Kachel „Feste Slots verwenden“ zeigen (nur im Assistenten) */
  showFixed?: boolean
  fixedCount?: number
  /** Darf selbst genehmigen: „Ohne Genehmigung“ gilt dann sofort */
  canApprove: boolean
  /** „Ohne Genehmigung“ ist für diese Mission schon genehmigt (Zeus-Modus) */
  freeApproved?: boolean
  /** Offduty: Begrenzungen nur als Hinweis, keine Limit-Schalter */
  advisory?: boolean
}>()

const changed = computed(() => (props.showFixed && !fixed.value) || (!props.advisory && (overridden.value || free.value)))
const reset = () => {
  fixed.value = true
  overridden.value = false
  free.value = false
}
function setOverridden(on: boolean) {
  overridden.value = on
  if (!on) free.value = false
}
function setFree(on: boolean) {
  free.value = on
  if (on) overridden.value = true
}

const tile = (state: 'std' | 'warn' | 'gold') => [
  'flex cursor-pointer flex-col gap-2 rounded-md border px-3.5 py-3',
  state === 'std' ? 'border-line bg-surface-200' : state === 'warn' ? 'border-warn bg-warn-soft' : 'border-gold-line bg-[rgba(224,164,58,0.10)]',
]
const fixedText = computed(() => {
  const n = props.fixedCount ?? 0
  if (!n) return `Diese Slotliste hat keine festen Inhaber.${fixed.value ? ' Feste Inhaber lassen sich unter „Slots bearbeiten“ eintragen.' : ''}`
  const has = n === 1 ? 'Ein Slot hat' : `${n} Slots haben`
  return `${has} einen festen Inhaber. ${fixed.value ? 'Sie werden beim Veröffentlichen fest eingeteilt.' : 'Ohne Haken startet die Mission ohne diese festen Inhaber; alle Slots sind frei.'}`
})
const overrideText = computed(() => {
  if (free.value) return 'Schon enthalten in „Spezialevent“: Die Begrenzungen werden beim Bauen nicht geprüft.'
  return overridden.value
    ? 'Die Begrenzungen sperren das Speichern nicht mehr. Wird eine echte Grenze überschritten, geht die Mission vor dem Veröffentlichen zur Genehmigung, bei späteren Änderungen jedes Mal neu.'
    : 'Begrenzungen aus den Slotvorlagen (z. B. max. 1 Sanitäter pro Gruppe) werden geprüft; zu viele Slots sperren das Speichern. Haken setzen, um mehr zu bauen und das genehmigen zu lassen.'
})
const overrideChip = computed(() => {
  if (free.value) return { text: 'Durch Spezialevent', variant: 'muted' as const }
  return overridden.value ? { text: 'Mit Genehmigung', variant: 'pending' as const } : { text: 'Geprüft', variant: 'muted' as const }
})
const freeChip = computed(() => {
  if (!free.value) return { text: 'Aus', variant: 'muted' as const }
  if (props.freeApproved || props.canApprove) return { text: 'Keine Genehmigung', variant: 'gold' as const }
  return { text: 'Einmal genehmigen', variant: 'pending' as const }
})
const freeText = computed(() => {
  if (!free.value) return 'Für Spezialevents: Begrenzungen gelten für diese Mission gar nicht. Wird einmal genehmigt, danach brauchen auch spätere Änderungen an den Slots keine Genehmigung mehr.'
  if (props.freeApproved) return 'Genehmigt: Verstöße gegen Begrenzungen brauchen keine Genehmigung mehr. Abweichende Bereiche weiterhin schon.'
  if (props.canApprove) return 'Gilt sofort, weil du selbst genehmigen darfst. Der Missionsverlauf vermerkt es.'
  return 'Die Mission geht vor dem Veröffentlichen einmal zur Genehmigung. Danach brauchen Verstöße gegen Begrenzungen keine Genehmigung mehr.'
})
</script>

<template>
  <div
    class="flex flex-col gap-3 rounded-md border border-line bg-surface-100 px-4 py-3.5"
    data-testid="slot-settings"
  >
    <div class="flex flex-wrap items-center gap-3">
      <EuLabel>SLOT-EINSTELLUNGEN FÜR DIESE MISSION</EuLabel>
      <EuChip
        size="s"
        :variant="changed ? 'reserve' : 'muted'"
      >
        {{ changed ? 'Abweichend vom Standard' : 'Standard' }}
      </EuChip>
      <EuButton
        v-if="changed"
        size="s"
        variant="ghost"
        class="ml-auto"
        @click="reset"
      >
        Standard wiederherstellen
      </EuButton>
    </div>
    <div
      class="grid grid-cols-1 gap-3"
      :class="showFixed && !advisory ? 'lg:grid-cols-3' : 'lg:grid-cols-2'"
    >
      <label
        v-if="showFixed"
        :class="tile(fixed ? 'std' : 'warn')"
      >
        <span class="flex flex-wrap items-center gap-2.5">
          <EuCheck
            :checked="fixed"
            data-testid="use-fixed"
            @change="fixed = ($event.target as HTMLInputElement).checked"
          />
          <strong class="text-[14px] text-ink">Feste Slots verwenden</strong>
          <EuChip
            size="s"
            :variant="fixed ? 'ok' : 'reserve'"
          >{{ fixed ? `${fixedCount ?? 0} fest` : 'Alle frei' }}</EuChip>
        </span>
        <span class="text-[12.5px] leading-[1.45] text-ink-soft">{{ fixedText }}</span>
      </label>
      <div
        v-if="advisory"
        :class="tile('std')"
        class="cursor-default"
        data-testid="limits-advisory"
      >
        <span class="flex flex-wrap items-center gap-2.5">
          <strong class="text-[14px] text-ink">Slotlimits nur als Hinweis</strong>
          <EuChip
            size="s"
            variant="muted"
          >Offduty</EuChip>
        </span>
        <span class="text-[12.5px] leading-[1.45] text-ink-soft">Offdutys werden nicht gewertet: Begrenzungen aus den Slotvorlagen (z. B. max. 1 Sanitäter pro Gruppe) werden nur angezeigt. Mehr Slots sperren nichts und brauchen keine Genehmigung. Abweichende Bereiche brauchen weiterhin eine.</span>
      </div>
      <label
        v-if="!advisory"
        :class="tile(overridden ? 'warn' : 'std')"
      >
        <span class="flex flex-wrap items-center gap-2.5">
          <EuCheck
            :checked="overridden"
            :disabled="free"
            data-testid="limits-override"
            @change="setOverridden(($event.target as HTMLInputElement).checked)"
          />
          <strong class="text-[14px] text-ink">Slotlimits überschreiten</strong>
          <EuChip
            size="s"
            :variant="overrideChip.variant"
          >{{ overrideChip.text }}</EuChip>
        </span>
        <span class="text-[12.5px] leading-[1.45] text-ink-soft">{{ overrideText }}</span>
      </label>
      <label
        v-if="!advisory"
        :class="tile(free ? 'gold' : 'std')"
      >
        <span class="flex flex-wrap items-center gap-2.5">
          <EuCheck
            :checked="free"
            data-testid="limits-free"
            @change="setFree(($event.target as HTMLInputElement).checked)"
          />
          <strong class="text-[14px] text-ink">Spezialevent ohne Slotlimits</strong>
          <EuChip
            size="s"
            :variant="freeChip.variant"
          >{{ freeChip.text }}</EuChip>
        </span>
        <span class="text-[12.5px] leading-[1.45] text-ink-soft">{{ freeText }}</span>
      </label>
    </div>
  </div>
</template>

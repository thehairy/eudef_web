<script setup lang="ts">
/**
 * Slot-Einstellungen einer Mission als drei Kacheln im Kopf der Slotliste (Assistent und Zeus-Modus):
 * Feste Slots verwenden · Slotlimits überschreiben · Ohne Genehmigung (Spezialevents).
 * „Ohne Genehmigung“ darf jede Leitung setzen; es schließt das Überschreiben ein und braucht selbst einmal eine
 * Genehmigung, außer man darf selbst genehmigen. Reines Überschreiben bleibt „Alle Missionen verwalten“ vorbehalten.
 */
const fixed = defineModel<boolean>('fixed', { default: true })
const overridden = defineModel<boolean>('overridden', { required: true })
const free = defineModel<boolean>('free', { required: true })
const props = defineProps<{
  /** Kachel „Feste Slots verwenden“ zeigen (nur im Assistenten) */
  showFixed?: boolean
  fixedCount?: number
  /** Reines Überschreiben (Recht „Alle Missionen verwalten“) */
  canOverride: boolean
  /** Darf selbst genehmigen: „Ohne Genehmigung“ gilt dann sofort */
  canApprove: boolean
  /** „Ohne Genehmigung“ ist für diese Mission schon genehmigt (Zeus-Modus) */
  freeApproved?: boolean
}>()

const changed = computed(() => (props.showFixed && !fixed.value) || overridden.value || free.value)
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
  else if (!props.canOverride) overridden.value = false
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
  if (!props.canOverride && !free.value) return 'Nur mit „Alle Missionen verwalten“. Für Spezialevents geht „Ohne Genehmigung“.'
  if (free.value) return 'Durch „Ohne Genehmigung“ aufgehoben: Die Begrenzungen werden beim Bauen nicht geprüft.'
  return overridden.value
    ? 'Die Begrenzungen werden beim Bauen nicht mehr geprüft. Echte Verstöße brauchen eine Genehmigung.'
    : 'Begrenzungen aus den Slotvorlagen (z. B. max. 1 Sanitäter pro Gruppe) werden geprüft. Überschrittene Maxima sperren das Speichern.'
})
const freeChip = computed(() => {
  if (!free.value) return { text: 'Aus', variant: 'muted' as const }
  if (props.freeApproved || props.canApprove) return { text: 'Keine Genehmigung', variant: 'gold' as const }
  return { text: 'Einmal genehmigen', variant: 'pending' as const }
})
const freeText = computed(() => {
  if (!free.value) return 'Für Spezialevents: Begrenzungen gelten für diese Mission nicht. Das wird einmal genehmigt, danach brauchen Verstöße keine Genehmigung mehr.'
  if (props.freeApproved) return 'Genehmigt: Verstöße gegen Begrenzungen brauchen keine Genehmigung mehr. Bereichsabweichungen weiterhin schon.'
  if (props.canApprove) return 'Gilt sofort, weil du selbst genehmigen darfst. Der Missionsverlauf vermerkt es.'
  return 'Die Mission geht einmal zur Genehmigung. Danach brauchen Verstöße gegen Begrenzungen keine Genehmigung mehr.'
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
      :class="showFixed ? 'lg:grid-cols-3' : 'lg:grid-cols-2'"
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
      <label
        :class="[tile(overridden ? 'warn' : 'std'), !canOverride && 'cursor-not-allowed']"
      >
        <span class="flex flex-wrap items-center gap-2.5">
          <EuCheck
            :checked="overridden"
            :disabled="!canOverride"
            data-testid="limits-override"
            @change="setOverridden(($event.target as HTMLInputElement).checked)"
          />
          <strong class="text-[14px] text-ink">Slotlimits überschreiben</strong>
          <EuChip
            size="s"
            :variant="overridden ? 'reserve' : 'muted'"
          >{{ overridden ? 'Aufgehoben' : 'Geprüft' }}</EuChip>
        </span>
        <span class="text-[12.5px] leading-[1.45] text-ink-soft">{{ overrideText }}</span>
      </label>
      <label :class="tile(free ? 'gold' : 'std')">
        <span class="flex flex-wrap items-center gap-2.5">
          <EuCheck
            :checked="free"
            data-testid="limits-free"
            @change="setFree(($event.target as HTMLInputElement).checked)"
          />
          <strong class="text-[14px] text-ink">Ohne Genehmigung</strong>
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

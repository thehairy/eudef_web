<script setup lang="ts">
/** Eingabe zu einer Frage des Feedbackbogens für ein Ziel (z. B. einen Zeus). Änderungen gehen per `set` an den Bogen. */
import type { FormQuestion } from './FeedbackForm.vue'

type Entry = { value: number | null, text: string, memberId: number | '' }
const props = defineProps<{
  q: FormQuestion
  entry: Entry
  /** Name fürs Vorlesen, z. B. „Zeus Rufname“ */
  label: string
  testid: string
  others: { id: number, callsign: string }[]
  /** Freitext einzeilig (Gruppen-Tabelle) */
  compact?: boolean
}>()
const emit = defineEmits<{ set: [Partial<Entry>] }>()
/** Wählbare Personen: eigene Gruppe (z. B. „Bester Spieler der Gruppe“) oder alle Teilnehmer */
const pickable = computed(() => props.q.choices ? props.q.choices.map(c => ({ id: c.id, callsign: c.name })) : props.others)
function percent(e: Event) {
  const v = (e.target as HTMLInputElement).value
  emit('set', { value: v === '' ? null : Math.max(0, Math.min(100, Math.round(Number(v)))) })
}
</script>

<template>
  <!-- Sterne 1–5 -->
  <EventStars
    v-if="q.type === 'scale'"
    :model-value="entry.value"
    :label="label"
    :testid="testid"
    @update:model-value="v => emit('set', { value: v })"
  />

  <!-- Ja / Nein -->
  <span
    v-else-if="q.type === 'yesno'"
    class="flex gap-1.5"
    role="group"
    :aria-label="label"
  >
    <EuButton
      v-for="[v, l] in ([[1, 'Ja'], [0, 'Nein']] as const)"
      :key="v"
      size="s"
      :aria-pressed="entry.value === v"
      :data-testid="`${testid}-${v ? 'ja' : 'nein'}`"
      @click="emit('set', { value: v })"
    >
      {{ l }}
    </EuButton>
  </span>

  <!-- Auswahl -->
  <EuInput
    v-else-if="q.type === 'choice'"
    :model-value="entry.text"
    as="select"
    class="max-w-[360px]"
    :aria-label="label"
    :data-testid="testid"
    @update:model-value="v => emit('set', { text: String(v ?? '') })"
  >
    <option value="">
      —
    </option>
    <option
      v-for="o in q.options"
      :key="o"
      :value="o"
    >
      {{ o }}
    </option>
  </EuInput>

  <!-- Prozent -->
  <span
    v-else-if="q.type === 'percent'"
    class="flex items-center gap-2"
  >
    <EuInput
      :value="entry.value ?? ''"
      type="number"
      min="0"
      max="100"
      step="5"
      class="w-24"
      :aria-label="label"
      :data-testid="testid"
      @change="percent"
    />
    <span class="text-[14px] text-ink-muted">%</span>
  </span>

  <!-- Freitext -->
  <EuInput
    v-else-if="q.type === 'text' && compact"
    :model-value="entry.text"
    :placeholder="q.required ? '' : 'kurz, nur bei Ausreißern'"
    :aria-label="label"
    :data-testid="testid"
    @update:model-value="v => emit('set', { text: String(v ?? '') })"
  />
  <EuInput
    v-else-if="q.type === 'text'"
    :model-value="entry.text"
    as="textarea"
    rows="2"
    :aria-label="label"
    :data-testid="testid"
    @update:model-value="v => emit('set', { text: String(v ?? '') })"
  />

  <!-- Person + Begründung -->
  <div
    v-else-if="q.type === 'person'"
    class="flex flex-col gap-2"
  >
    <EuInput
      :model-value="entry.memberId"
      as="select"
      :aria-label="label"
      :data-testid="testid"
      @update:model-value="v => emit('set', { memberId: v === '' || v == null ? '' : Number(v) })"
    >
      <option value="">
        —
      </option>
      <option
        v-for="o in pickable"
        :key="o.id"
        :value="o.id"
      >
        {{ o.callsign }}
      </option>
    </EuInput>
    <EuInput
      v-if="entry.memberId !== ''"
      :model-value="entry.text"
      placeholder="Warum? (optional)"
      :aria-label="`${label}: Begründung`"
      :data-testid="`${testid}-why`"
      @update:model-value="v => emit('set', { text: String(v ?? '') })"
    />
  </div>
</template>

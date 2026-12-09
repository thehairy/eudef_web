<script setup lang="ts">
/*
 * Eigenes Feld anlegen oder bearbeiten (Dialog). Ändert nur die lokale Kopie; gespeichert wird mit der Leiste unten.
 * Personen-Felder kann die einreichende Person höchstens sehen, nie ausfüllen (nur Superuser wählbar).
 */
import { TICKET_LIMITS } from '@eudef/domain'
import { newCfgId, TICKET_FIELD_TYPE_LABEL, TICKET_FIELD_TYPES, TICKET_VISIBILITIES, TICKET_VISIBILITY_LABEL, type TicketField, type TicketFieldType } from '~/utils/tickets'

const props = defineProps<{ field: TicketField | null, used: number }>()
const emit = defineEmits<{ close: [], save: [field: TicketField] }>()

const f = ref({
  name: props.field?.name ?? '',
  type: (props.field?.type ?? 'select') as TicketFieldType,
  options: (props.field?.options ?? []).join('\n'),
  kinds: [...(props.field?.kinds ?? ['bug'])],
  required: props.field?.required ?? false,
  member: props.field?.member ?? 'none',
  help: props.field?.help ?? '',
})
const hasOptions = computed(() => f.value.type === 'select' || f.value.type === 'multi')
const visibilities = computed(() => TICKET_VISIBILITIES.filter(v => f.value.type !== 'person' || v !== 'edit'))
watch(() => f.value.type, (t) => {
  if (t === 'person' && f.value.member === 'edit') f.value.member = 'see'
})
const optionList = computed(() => [...new Set(f.value.options.split('\n').map(s => s.trim().slice(0, 80)).filter(Boolean))])
const typeChanged = computed(() => !!props.field && props.field.type !== f.value.type && props.used > 0)

function problem(): string {
  const x = f.value
  if (!x.name.trim()) return 'Bitte einen Namen angeben.'
  if (hasOptions.value && optionList.value.length < 2) return 'Mindestens zwei Optionen, eine je Zeile.'
  if (hasOptions.value && optionList.value.length > TICKET_LIMITS.options) return `Höchstens ${TICKET_LIMITS.options} Optionen.`
  if (!x.kinds.length) return 'Mindestens eine Art wählen.'
  return ''
}
const error = ref('')
function submit() {
  error.value = problem()
  if (error.value) return
  const x = f.value
  emit('save', {
    id: props.field?.id ?? newCfgId('f'),
    name: x.name.trim(),
    type: x.type,
    options: hasOptions.value ? optionList.value : [],
    kinds: x.kinds,
    required: x.required,
    member: x.member,
    help: x.help.trim(),
  })
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
      @click.self="emit('close')"
    >
      <form
        class="flex w-[min(560px,100%)] flex-col gap-3.5 rounded-lg border border-line-control bg-surface-100 p-5"
        role="dialog"
        aria-modal="true"
        :aria-label="field ? 'Feld bearbeiten' : 'Feld anlegen'"
        data-testid="ticket-field-dialog"
        @submit.prevent="submit"
      >
        <h2 class="m-0 font-display text-[20px] font-bold uppercase">
          {{ field ? 'Feld bearbeiten' : 'Feld anlegen' }}
        </h2>
        <EuField label="Name">
          <EuInput
            v-model="f.name"
            :maxlength="TICKET_LIMITS.name"
            placeholder="z. B. Betroffene Mission"
            data-testid="ticket-field-name"
          />
        </EuField>
        <EuField label="Typ">
          <EuInput
            v-model="f.type"
            as="select"
            data-testid="ticket-field-type"
          >
            <option
              v-for="t in TICKET_FIELD_TYPES"
              :key="t"
              :value="t"
            >
              {{ TICKET_FIELD_TYPE_LABEL[t] }}
            </option>
          </EuInput>
        </EuField>
        <p
          v-if="typeChanged"
          class="m-0 text-[12px] text-warn-text"
        >
          {{ used }} Tickets haben schon einen Wert. Werte, die nicht zum neuen Typ passen, zeigt das Ticket nicht mehr an.
        </p>
        <EuField
          v-if="hasOptions"
          label="Optionen (eine je Zeile)"
          :hint="`${optionList.length} Optionen`"
        >
          <EuInput
            v-model="f.options"
            as="textarea"
            rows="4"
            data-testid="ticket-field-options"
          />
        </EuField>
        <div class="flex flex-col gap-1.5 text-[13px] text-ink-muted">
          <span>Für welche Arten?</span>
          <TicketConfigKinds
            v-model="f.kinds"
            long
            label="Für welche Arten?"
          />
        </div>
        <div class="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-3">
          <EuField label="Sichtbarkeit für die Person">
            <EuInput
              v-model="f.member"
              as="select"
              data-testid="ticket-field-member"
            >
              <option
                v-for="v in visibilities"
                :key="v"
                :value="v"
              >
                {{ TICKET_VISIBILITY_LABEL[v] }}
              </option>
            </EuInput>
          </EuField>
          <label class="flex min-h-10 items-center gap-2 text-[14px] text-ink-soft">
            <input
              v-model="f.required"
              type="checkbox"
              class="size-4 [accent-color:var(--accent)]"
              data-testid="ticket-field-required"
            > Pflichtfeld
          </label>
        </div>
        <EuField label="Hilfetext (optional)">
          <EuInput
            v-model="f.help"
            maxlength="200"
            data-testid="ticket-field-help"
          />
        </EuField>
        <p class="m-0 text-[12px] leading-[1.45] text-ink-dim">
          „Person füllt aus“ = erscheint im Formular „Feedback & Wünsche“. Pflicht gilt dann auch dort; intern gilt Pflicht erst beim Wechsel nach „In Arbeit“.
        </p>
        <p
          v-if="error"
          class="m-0 text-[13px] text-danger-text"
          role="alert"
        >
          {{ error }}
        </p>
        <div class="flex justify-end gap-2">
          <EuButton @click="emit('close')">
            Abbrechen
          </EuButton>
          <EuButton
            type="submit"
            variant="primary"
            data-testid="ticket-field-save"
          >
            {{ field ? 'Übernehmen' : 'Anlegen' }}
          </EuButton>
        </div>
      </form>
    </div>
  </Teleport>
</template>

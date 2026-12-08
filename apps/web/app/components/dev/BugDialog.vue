<script setup lang="ts">
/*
 * Entwicklerportal › 05 Fehlerprotokoll: Dialog „BUG-Ticket anlegen“. Titel und Beschreibung sind aus der Fehlergruppe
 * vorausgefüllt (Anzahl, Stand, Ort, Seite, oberste Zeilen des Stacktraces, Rückweg zur Gruppe) und bearbeitbar.
 * Das Ticket landet als BUG-xx im Ticket-Board (Spalte „Neu“), die Gruppe zeigt danach die Ticketnummer.
 */
import { bugTicketDraft } from '@eudef/domain'
import type { ErrorGroupDetail } from '../../../server/lib/errors-log'
import { apiError, fmtWhen } from '~/utils/format'

const props = defineProps<{ group: ErrorGroupDetail }>()
const emit = defineEmits<{ close: [], done: [key: string] }>()

const draft = bugTicketDraft({
  id: props.group.id,
  title: props.group.title,
  where: props.group.location,
  file: props.group.file,
  page: props.group.page,
  count: props.group.count,
  people: props.group.people,
  firstSeen: fmtWhen(props.group.firstSeenAt),
  release: props.group.firstRelease,
  stack: props.group.stackRaw,
})
const title = ref(draft.title)
const body = ref(draft.body)
const priority = ref<'low' | 'mid' | 'high' | 'crit'>('high')
const assignee = ref<'me' | 'none'>('me')
const busy = ref(false)
const ready = computed(() => title.value.trim().length >= 3 && !!body.value.trim())

const toast = useToast()
async function submit() {
  if (!ready.value || busy.value) return
  busy.value = true
  try {
    const res = await $fetch<{ ticket: string | null }>(`/api/dev/errors/${props.group.id}`, {
      method: 'POST',
      body: { op: 'ticket', title: title.value.trim(), body: body.value.trim(), priority: priority.value, assignToMe: assignee.value === 'me' },
    })
    emit('done', res.ticket ?? 'Ticket')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !busy.value) {
    e.stopPropagation()
    emit('close')
  }
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <div
    class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
    @click.self="!busy && emit('close')"
  >
    <form
      class="flex w-[min(640px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5"
      role="dialog"
      aria-modal="true"
      aria-label="BUG-Ticket anlegen"
      data-testid="errors-bug-dialog"
      @submit.prevent="submit"
    >
      <div class="flex items-center justify-between gap-3">
        <h2 class="m-0 font-display text-[22px] font-bold uppercase">
          BUG-Ticket anlegen
        </h2>
        <EuButton
          size="icon"
          variant="ghost"
          aria-label="Schließen"
          :disabled="busy"
          @click="emit('close')"
        >
          <EuGlyph name="x" />
        </EuButton>
      </div>
      <EuField label="Titel">
        <EuInput
          v-model="title"
          maxlength="160"
          data-testid="errors-bug-title"
        />
      </EuField>
      <EuField label="Beschreibung (vorausgefüllt, bearbeitbar)">
        <EuInput
          v-model="body"
          as="textarea"
          rows="10"
          maxlength="5000"
          class="font-mono text-[12px]"
          data-testid="errors-bug-body"
        />
      </EuField>
      <div class="flex flex-wrap items-end gap-3">
        <EuField label="Priorität">
          <EuInput
            v-model="priority"
            as="select"
            data-testid="errors-bug-priority"
          >
            <option value="crit">
              Kritisch
            </option>
            <option value="high">
              Hoch
            </option>
            <option value="mid">
              Mittel
            </option>
            <option value="low">
              Niedrig
            </option>
          </EuInput>
        </EuField>
        <EuField label="Zuständig">
          <EuInput
            v-model="assignee"
            as="select"
          >
            <option value="me">
              ich
            </option>
            <option value="none">
              niemand
            </option>
          </EuInput>
        </EuField>
      </div>
      <p class="m-0 text-[12px] text-ink-dim">
        Landet als BUG-xx unter 09 Tickets (Spalte „Neu“). Die Fehlergruppe zeigt dann die Ticketnummer und zählt neue Vorkommen weiter.
      </p>
      <div class="flex flex-wrap justify-end gap-2">
        <EuButton
          :disabled="busy"
          @click="emit('close')"
        >
          Abbrechen
        </EuButton>
        <EuButton
          type="submit"
          variant="primary"
          :disabled="!ready || busy"
          data-testid="errors-bug-submit"
        >
          {{ busy ? 'Einen Moment …' : 'Ticket anlegen' }}
        </EuButton>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
/*
 * Eigenen Ticket-Kommentar ändern (Board: Notiz/Antwort, Mein Feedback: Nachfrage). Schickt nur den neuen Text; der
 * Eintrag bekommt danach „bearbeitet“. Niemand wird benachrichtigt, außer neu @Erwähnte im Board.
 */
import { apiError } from '~/utils/format'

const props = defineProps<{ body: string, url: string }>()
const emit = defineEmits<{ saved: [], cancel: [] }>()
const toast = useToast()
const text = ref(props.body)
const busy = ref(false)
const dirty = computed(() => !!text.value.trim() && text.value.trim() !== props.body)

async function save() {
  if (!dirty.value) return emit('cancel')
  busy.value = true
  try {
    await $fetch(props.url, { method: 'PATCH', body: { body: text.value } })
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <form
    class="flex flex-col gap-2"
    data-testid="wish-entry-edit"
    @submit.prevent="save"
    @keydown.esc.stop="emit('cancel')"
  >
    <EuInput
      v-model="text"
      as="textarea"
      rows="3"
      maxlength="5000"
      aria-label="Text bearbeiten"
      autofocus
      data-testid="wish-entry-edit-body"
    />
    <div class="flex justify-end gap-2">
      <EuButton
        size="s"
        variant="ghost"
        :disabled="busy"
        @click="emit('cancel')"
      >
        Abbrechen
      </EuButton>
      <EuButton
        type="submit"
        size="s"
        variant="primary"
        :disabled="busy || !dirty"
        data-testid="wish-entry-edit-save"
      >
        Speichern
      </EuButton>
    </div>
  </form>
</template>

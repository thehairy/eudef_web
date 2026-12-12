<script setup lang="ts">
/** Feedback an eine Person (FB-09): Lob oder Kritik/Hinweis, aus der Besetzung eines Events oder dem Dossier */
import { apiError } from '~/utils/format'

const props = defineProps<{ memberId: number, name: string, operationId?: number | null }>()
const emit = defineEmits<{ done: [], cancel: [] }>()
const toast = useToast()
const kind = ref<'praise' | 'criticism'>('praise')
const text = ref('')
const anonymous = ref(false)
const busy = ref(false)
const err = ref('')
async function send() {
  if (!text.value.trim()) {
    err.value = 'Bitte kurz schreiben, worum es geht.'
    return
  }
  busy.value = true
  try {
    await $fetch(`/api/members/${props.memberId}/feedback`, { method: 'POST', body: { kind: kind.value, text: text.value, operationId: props.operationId ?? null, anonymous: anonymous.value } })
    toast.add({ title: `Feedback an ${props.name} gesendet`, color: 'success' })
    text.value = ''
    anonymous.value = false
    err.value = ''
    emit('done')
  }
  catch (e) {
    err.value = apiError(e).message
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <EuCard
    :label="`FEEDBACK AN ${name.toUpperCase()}`"
    data-testid="person-feedback-form"
  >
    <div class="flex flex-col gap-3 p-5">
      <span
        class="flex gap-1.5"
        role="group"
        aria-label="Art"
      >
        <EuButton
          size="s"
          :aria-pressed="kind === 'praise'"
          @click="kind = 'praise'"
        >Lob</EuButton>
        <EuButton
          size="s"
          :aria-pressed="kind === 'criticism'"
          data-testid="pfb-criticism"
          @click="kind = 'criticism'"
        >Kritik / Hinweis</EuButton>
      </span>
      <EuInput
        v-model="text"
        as="textarea"
        rows="3"
        :placeholder="kind === 'praise' ? 'Was war gut?' : 'Was sollte anders laufen?'"
        data-testid="pfb-text"
      />
      <EuCheckLabel
        v-model="anonymous"
        data-testid="pfb-anonymous"
      >
        Anonym abgeben
      </EuCheckLabel>
      <p
        class="m-0 text-[12px] text-ink-dim"
        data-testid="pfb-visibility"
      >
        <template v-if="anonymous">
          {{ name }} sieht nicht, von wem es kommt. Wer „Feedback mit Namen einsehen“ hat, sieht dich weiter als Absender (gegen Missbrauch).
        </template>
        <template v-else>
          Sehen nur {{ name }} und wer „Feedback mit Namen einsehen“ hat – mit dir als Absender.
        </template>
      </p>
      <p
        v-if="err"
        class="m-0 text-[13px] text-warn-text"
        role="alert"
      >
        {{ err }}
      </p>
      <span class="flex gap-2">
        <EuButton
          variant="primary"
          size="s"
          :disabled="busy"
          data-testid="pfb-send"
          @click="send"
        >Senden</EuButton>
        <EuButton
          size="s"
          variant="ghost"
          @click="emit('cancel')"
        >Abbrechen</EuButton>
      </span>
    </div>
  </EuCard>
</template>

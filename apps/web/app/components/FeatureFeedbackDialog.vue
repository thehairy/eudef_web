<script setup lang="ts">
/*
 * 07 Feature-Schalter: Rückmeldung zu einem Teil in Erprobung. Wird ein FED-Ticket im Wünsche-Board (Art Feedback,
 * Bezug auf den Schalter); die Person sieht es danach unter „Feedback & Wünsche“ mit Stand und Antworten.
 */
import { type FeatureKey, featureFlagDef } from '@eudef/domain'
import { apiError } from '~/utils/format'

const props = defineProps<{ flag: FeatureKey }>()
const emit = defineEmits<{ close: [] }>()

const def = computed(() => featureFlagDef(props.flag))
const route = useRoute()
const title = ref('')
const body = ref('')
const busy = ref(false)
const ready = computed(() => title.value.trim().length >= 3 && !!body.value.trim())

const toast = useToast()
async function submit() {
  if (!ready.value || busy.value) return
  busy.value = true
  try {
    const r = await $fetch<{ id: number, key: string }>('/api/features/feedback', {
      method: 'POST',
      body: { flag: props.flag, title: title.value, body: body.value, page: route.fullPath },
    })
    toast.add({ title: `Danke! Deine Rückmeldung ist als ${r.key} angekommen.`, color: 'success' })
    emit('close')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !busy.value) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
      @click.self="!busy && emit('close')"
    >
      <form
        class="flex w-[min(560px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5 text-left"
        role="dialog"
        aria-modal="true"
        aria-label="Rückmeldung zur Beta"
        data-testid="feature-feedback-dialog"
        @submit.prevent="submit"
      >
        <div class="flex items-center justify-between gap-3">
          <h2 class="m-0 font-display text-[22px] font-bold uppercase">
            Rückmeldung zur Beta
          </h2>
          <EuButton
            size="icon"
            variant="ghost"
            aria-label="Schließen"
            :disabled="busy"
            @click="emit('close')"
          >
            ×
          </EuButton>
        </div>
        <p class="m-0 text-[14px] text-ink-soft">
          <b class="text-ink">{{ def?.title ?? flag }}</b> ist neu und noch in Erprobung. Was klappt, was klemmt, was fehlt?
          Deine Rückmeldung landet als Feedback-Ticket (FED) bei den Superusern; Stand und Antworten siehst du unter „Feedback &amp; Wünsche“.
        </p>
        <EuField label="Kurz gesagt">
          <EuInput
            v-model="title"
            maxlength="120"
            placeholder="z. B. Karte zeigt erledigte Tickets"
            data-testid="feature-feedback-title"
          />
        </EuField>
        <EuField label="Was ist dir aufgefallen?">
          <EuInput
            v-model="body"
            as="textarea"
            rows="5"
            maxlength="4500"
            data-testid="feature-feedback-body"
          />
        </EuField>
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
            data-testid="feature-feedback-submit"
          >
            {{ busy ? 'Einen Moment …' : 'Absenden' }}
          </EuButton>
        </div>
      </form>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
/*
 * Von der Aktivitätsprüfung ausklammern (Recht „Inaktive anschreiben & als aktiv markieren“): Person bleibt im Verband,
 * zählt aber nicht als inaktiv, steht nicht in der Liste der Inaktiven und wird nicht angeschrieben.
 */
import { apiError } from '~/utils/format'

const props = defineProps<{ memberId: number, callsign: string }>()
const emit = defineEmits<{ close: [], done: [] }>()

const reason = ref('')
const busy = ref(false)
const toast = useToast()
async function save() {
  if (busy.value) return
  busy.value = true
  try {
    await $fetch(`/api/members/${props.memberId}/activity-exempt`, { method: 'POST', body: { exempt: true, reason: reason.value } })
    toast.add({ title: `${props.callsign} ist ausgeklammert.`, color: 'success' })
    emit('done')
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
        class="flex w-[min(520px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5 text-left"
        role="dialog"
        aria-modal="true"
        aria-label="Ausklammern"
        data-testid="activity-exempt-dialog"
        @submit.prevent="save"
      >
        <div class="flex items-center justify-between gap-3">
          <h2 class="m-0 font-display text-[22px] font-bold uppercase">
            Ausklammern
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
          <b class="text-ink">{{ callsign }}</b> bleibt im Verband, zählt aber nicht mehr als inaktiv: Status „Ausgeklammert“,
          nicht in der Liste der Inaktiven, wird nicht angeschrieben. Wird die Person wieder aktiv, zeigt sie „Aktiv“.
          Zurücknehmen geht im Profil.
        </p>
        <EuField
          label="Grund (optional)"
          hint="Sehen alle mit diesem Recht, z. B. im Profil."
        >
          <EuInput
            v-model="reason"
            maxlength="255"
            placeholder="z. B. Auslandseinsatz bis Sommer, meldet sich selbst"
            data-testid="activity-exempt-reason"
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
            :disabled="busy"
            data-testid="activity-exempt-save"
          >
            {{ busy ? 'Einen Moment …' : 'Ausklammern' }}
          </EuButton>
        </div>
      </form>
    </div>
  </Teleport>
</template>

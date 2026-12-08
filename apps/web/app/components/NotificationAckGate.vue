<script setup lang="ts">
import { NOTIFICATION_KIND_LABEL } from '~/composables/useNotifications'
import { apiError, fmtWhen } from '~/utils/format'

/*
 * Pflicht-Benachrichtigungen („Bestätigung nötig“): liegen über dem ganzen Portal, bis die Person jede einzeln
 * bestätigt hat, die älteste zuerst. Kein Schließen ohne Bestätigen; Seitenwechsel ändert daran nichts.
 */
const { me } = useAuth()
const { data, acknowledge } = useNotifications()
const toast = useToast()
const busy = ref(false)

/* Als Mitglied ansehen (08): Bestätigen geht nicht (nur lesen); stattdessen nur hier im Browser ausblenden */
const { viewAs } = useViewAs()
const hidden = ref<number[]>([])
const current = computed(() => (me.value?.state === 'member' ? data.value.pending.find(n => !hidden.value.includes(n.id)) ?? null : null))
const button = ref<{ $el?: HTMLElement } | null>(null)
watch(current, async (n) => {
  if (!n) return
  await nextTick()
  button.value?.$el?.focus?.()
})

async function confirm() {
  if (!current.value) return
  busy.value = true
  try {
    await acknowledge(current.value.id)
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
  <div
    v-if="current"
    class="fixed inset-0 z-[100] flex items-center justify-center bg-bg-deep/85 p-4"
    data-testid="notification-ack-gate"
  >
    <EuCard
      role="alertdialog"
      aria-modal="true"
      :aria-labelledby="`ack-title-${current.id}`"
      class="flex max-h-[90vh] w-full max-w-[640px] flex-col border-accent bg-surface-100"
    >
      <template #head>
        <EuLabel>{{ NOTIFICATION_KIND_LABEL[current.kind].toUpperCase() }} · BITTE BESTÄTIGEN</EuLabel>
      </template>
      <template #aside>
        <span
          v-if="data.pending.length > 1"
          class="font-mono text-[11px] text-ink-dim"
        >1 von {{ data.pending.length }}</span>
      </template>
      <div class="flex flex-col gap-3 overflow-y-auto px-5 py-4">
        <h2
          :id="`ack-title-${current.id}`"
          class="m-0 font-display text-[24px] leading-[1.15] font-bold uppercase"
        >
          {{ current.title }}
        </h2>
        <p class="m-0 font-mono text-[11px] text-ink-dim">
          {{ fmtWhen(current.createdAt) }}<template v-if="current.by">
            · {{ current.by }}
          </template>
        </p>
        <p class="m-0 text-[15px] leading-normal whitespace-pre-line text-ink-soft">
          {{ current.body }}
        </p>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-2.5 border-t border-line px-5 py-3.5">
        <EuButton
          v-if="viewAs"
          data-testid="notification-ack-skip"
          @click="hidden = [...hidden, current.id]"
        >
          Ausblenden (nur in der Ansicht)
        </EuButton>
        <EuButton
          ref="button"
          variant="primary"
          :disabled="busy"
          data-testid="notification-ack"
          @click="confirm"
        >
          Gelesen und bestätigt
        </EuButton>
      </div>
    </EuCard>
  </div>
</template>

<script setup lang="ts">
/*
 * Dashboard-Karte „Neues Feedback an dich“: Lob oder Kritik, das andere Mitglieder gegeben haben. Erscheint einmal,
 * bis die Person es als gelesen markiert (einzeln oder alle). Danach steht es weiter im Dossier unter „Feedback“.
 */
import type { DashboardTasks } from '../../../server/lib/dashboard'
import { apiError } from '~/utils/format'

defineProps<{ items: DashboardTasks['feedback'] }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const busy = ref(false)

async function markRead(ids: number[]) {
  busy.value = true
  try {
    await $fetch('/api/feedback/read', { method: 'POST', body: { ids } })
    emit('changed')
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
  <section
    v-if="items.length"
    aria-label="Neues Feedback an dich"
    class="flex flex-col gap-2 rounded-md border border-accent bg-surface-200 px-5 pt-3 pb-3.5"
    data-testid="dash-new-feedback"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <EuLabel class="text-accent-text">
        NEUES FEEDBACK AN DICH · {{ items.length }}
      </EuLabel>
      <EuButton
        v-if="items.length > 1"
        size="s"
        variant="ghost"
        :disabled="busy"
        data-testid="dash-feedback-read-all"
        @click="markRead([])"
      >
        Alle als gelesen markieren
      </EuButton>
    </div>
    <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
      <li
        v-for="f in items"
        :key="f.id"
        class="flex flex-wrap items-start gap-x-3 gap-y-1.5 rounded-md border border-line bg-bg px-2.5 py-2"
        data-testid="dash-feedback-item"
      >
        <EuChip
          size="s"
          :variant="f.kind === 'praise' ? 'ok' : 'pending'"
        >
          {{ f.kind === 'praise' ? 'Lob' : 'Kritik / Hinweis' }}
        </EuChip>
        <span class="min-w-0 flex-[1_1_240px] text-[13px]">
          <span class="whitespace-pre-line">{{ f.text }}</span><br>
          <span class="text-[12px] text-ink-muted">
            {{ f.anonymous ? 'Anonym' : `von ${f.from}` }} · {{ f.date }}<template v-if="f.title">
              · <NuxtLink
                v-if="f.operationId"
                :to="`/portal/einsaetze/${f.operationId}`"
                class="text-ink-muted underline underline-offset-3"
              >{{ f.title }}</NuxtLink><template v-else>{{ f.title }}</template>
            </template>
          </span>
        </span>
        <EuButton
          size="s"
          :disabled="busy"
          data-testid="dash-feedback-read"
          @click="markRead([f.id])"
        >
          Gelesen
        </EuButton>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
/*
 * Beförderungsvorschläge aus AARs (ZR-13, AA-12): Freigeben oder Ablehnen mit optionaler Begründung.
 * Im Event alle Vorschläge dieses Events, im Dashboard die offenen aller Events.
 */
import { apiError } from '~/utils/format'

export interface PromotionRequestRow {
  id: number
  memberId: number
  name: string
  from: string
  to: string
  by: string
  at: string
  status: string
  decision: string
  event?: string
  operationId?: number | null
  canDecide?: boolean
}
const props = defineProps<{ list: PromotionRequestRow[], canDecide?: boolean, showEvent?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const reason = reactive<Record<number, string>>({})
const busy = ref<number | null>(null)
const CHIP: Record<string, { text: string, variant: 'pending' | 'ok' | 'danger' }> = {
  pending: { text: 'ZUR FREIGABE', variant: 'pending' },
  approved: { text: 'FREIGEGEBEN', variant: 'ok' },
  rejected: { text: 'ABGELEHNT', variant: 'danger' },
}
async function decide(id: number, approve: boolean) {
  busy.value = id
  try {
    await $fetch(`/api/promotions/requests/${id}/decide`, { method: 'POST', body: { approve, reason: reason[id] ?? '' } })
    toast.add({ title: approve ? 'Freigegeben und in der Dienstakte eingetragen.' : 'Abgelehnt.', color: 'success' })
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
const may = (q: PromotionRequestRow) => (q.canDecide ?? props.canDecide ?? false) && q.status === 'pending'
</script>

<template>
  <ul class="m-0 list-none p-0">
    <li
      v-for="q in list"
      :key="q.id"
      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-t border-line px-5 py-3"
      data-testid="promo-request"
    >
      <span class="flex min-w-0 flex-col gap-0.75">
        <span class="text-[14px]"><NuxtLink
          :to="`/portal/mitglieder/${q.memberId}`"
          class="font-semibold text-ink no-underline"
        >{{ q.name }}</NuxtLink> · {{ q.from }} → <strong class="text-accent-text">{{ q.to }}</strong></span>
        <span class="text-[12px] text-ink-muted">vorgeschlagen von {{ q.by }} am {{ q.at }}<template v-if="showEvent && q.event"> · <NuxtLink
          v-if="q.operationId"
          :to="`/portal/einsaetze/${q.operationId}`"
          class="text-ink-soft"
        >{{ q.event }}</NuxtLink></template></span>
        <span
          v-if="q.decision"
          class="text-[12px] text-ink-soft"
        >{{ q.decision }}</span>
      </span>
      <span class="flex flex-wrap items-center gap-2">
        <EuChip
          size="s"
          :variant="CHIP[q.status]?.variant ?? 'pending'"
        >{{ CHIP[q.status]?.text ?? q.status }}</EuChip>
        <template v-if="may(q)">
          <EuInput
            v-model="reason[q.id]"
            size="s"
            class="w-50"
            :aria-label="`Begründung für ${q.name}`"
            placeholder="Begründung (optional)"
          />
          <EuButton
            size="s"
            variant="primary"
            :disabled="busy === q.id"
            data-testid="promo-approve"
            @click="decide(q.id, true)"
          >Freigeben</EuButton>
          <EuButton
            size="s"
            variant="danger"
            :disabled="busy === q.id"
            @click="decide(q.id, false)"
          >Ablehnen</EuButton>
        </template>
      </span>
    </li>
  </ul>
</template>

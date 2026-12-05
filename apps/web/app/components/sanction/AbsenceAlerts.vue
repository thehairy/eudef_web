<script setup lang="ts">
/*
 * Dashboard-Hinweis „Wiederholtes Fehlen · Sanktionen prüfen“ (AA-21, AA-22): x-mal in Folge oder y-mal in z Monaten
 * unentschuldigt gefehlt. „Zur Kenntnis genommen“ blendet den Hinweis aus, bis neues Fehlen dazukommt.
 */
import { apiError } from '~/utils/format'

const toast = useToast()
const { data, refresh } = await useFetch('/api/sanctions/alerts', { key: 'absence-alerts', default: () => [] })
async function ack(memberId: number, signature: string) {
  try {
    await $fetch('/api/sanctions/alerts/ack', { method: 'POST', body: { memberId, signature } })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
</script>

<template>
  <section
    v-if="data.length"
    aria-label="Wiederholtes Fehlen prüfen"
    class="flex flex-col gap-2 rounded-md border border-danger-line bg-surface-200 px-5 pt-3 pb-3.5"
    data-testid="dash-absence-alerts"
  >
    <div class="flex flex-wrap justify-between gap-2">
      <EuLabel class="text-danger-text">
        WIEDERHOLTES FEHLEN · SANKTIONEN PRÜFEN
      </EuLabel>
      <span class="font-mono text-[11px] text-ink-muted">{{ data.length }}</span>
    </div>
    <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
      <li
        v-for="a in data"
        :key="a.memberId"
        class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-md border border-line bg-bg px-2.5 py-2"
      >
        <span class="min-w-0 flex-[1_1_260px] text-[13px]">
          <span
            v-for="(m, i) in a.msgs"
            :key="i"
            class="block"
          >{{ m }}</span>
          <span class="text-[12px] text-ink-dim">{{ a.last }}</span>
        </span>
        <span class="flex gap-1.5">
          <EuButton
            size="s"
            variant="primary"
            :to="`/portal/mitglieder/${a.memberId}`"
          >Dossier öffnen</EuButton>
          <EuButton
            size="s"
            data-testid="alert-ack"
            @click="ack(a.memberId, a.signature)"
          >Zur Kenntnis genommen</EuButton>
        </span>
      </li>
    </ul>
  </section>
</template>

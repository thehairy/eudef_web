<script setup lang="ts">
/*
 * Dashboard-Karte „Meine Tickets“ hinter dem Feature-Schalter dashboard.tickets (07 Feature-Schalter): die eigenen
 * offenen Tickets aus „Feedback & Wünsche“ mit Nummer, Titel und Stand, jeweils mit Sprung ins Ticket. Steht unter
 * „Wartet auf dich“ und nur, solange es offene Tickets gibt. Ohne Schalter fragt die Karte nichts ab (der Server
 * antwortet dann ohnehin 404).
 */
import { wishKeyClass, WISH_STATUS_LABEL, wishStatusVariant } from '~/utils/wishes'

const on = useFeature('dashboard.tickets')
const { data } = useFetch('/api/wishes/open', { key: 'dash-my-tickets', server: false, immediate: on.value })
</script>

<template>
  <EuCard
    v-if="on && data?.tickets.length"
    aria-label="Meine Tickets"
    class="flex flex-col gap-2 px-5 pt-3 pb-3.5"
    data-testid="dash-my-tickets"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="flex flex-wrap items-center gap-2">
        <EuLabel class="text-ink-muted">MEINE TICKETS</EuLabel>
        <FeatureBeta flag="dashboard.tickets" />
      </span>
      <NuxtLink
        to="/portal/feedback"
        class="font-mono text-[11px] tracking-[0.08em] text-accent-text no-underline"
      >{{ data.total }} OFFEN · FEEDBACK &amp; WÜNSCHE <EuGlyph name="arrow-right" /></NuxtLink>
    </div>
    <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
      <li
        v-for="t in data.tickets"
        :key="t.id"
      >
        <NuxtLink
          :to="`/portal/feedback#${t.key}`"
          class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line bg-bg px-2.5 py-2 text-inherit no-underline hover:border-accent"
          data-testid="dash-my-ticket"
        >
          <span
            class="font-mono text-[12px] font-medium"
            :class="wishKeyClass(t.kind)"
          >{{ t.key }}</span>
          <span class="min-w-0 flex-1 text-[14px] text-ink">{{ t.title }}</span>
          <EuChip
            size="s"
            :variant="wishStatusVariant(t.status)"
          >
            {{ WISH_STATUS_LABEL[t.status] }}
          </EuChip>
        </NuxtLink>
      </li>
    </ul>
  </EuCard>
</template>

<script setup lang="ts">
/*
 * Profil › Feedback: Stand als Anwärter (AAR Schritt 7). Bogen des Rangs, Mentor, gewertete Events seit der letzten
 * Beförderung und je Event die Prüfung mit Kommentar. Die Bögen sehen Prüfende, der Mentor und der Anwärter selbst
 * (nur abgegebene).
 */
import { CANDIDATE_FORMS } from '@eudef/domain'
import { fmtDay } from '~/utils/format'

interface Answer { label: string, text: string }
interface Review { id: number, reviewer: string, kind: string, status: string, answers: Answer[] }
defineProps<{
  c: {
    rank: string
    form: string
    optional: boolean
    mentor: string | null
    counted: number
    need: number | null
    seeReviews: boolean
    events: { operationId: number, title: string, date: string, requested: number, submitted: number, verdict: { counts: boolean, comment: string } | null, reviews: Review[] }[]
  }
  self: boolean
}>()
const formLabel = (f: string) => CANDIDATE_FORMS.find(x => x.key === f)?.label ?? f
const open = ref<number | null>(null)
</script>

<template>
  <EuCard
    aria-label="Anwärter-Bewertung"
    data-testid="dossier-candidate"
  >
    <EuCardHead>
      <EuLabel>ANWÄRTER-BEWERTUNG</EuLabel>
      <span class="text-[13px] text-ink-muted">{{ c.rank }} · {{ formLabel(c.form) }}<template v-if="c.optional"> · freiwillig</template></span>
    </EuCardHead>
    <div class="flex flex-wrap gap-x-8 gap-y-3 px-5 py-4">
      <div class="flex flex-col">
        <span class="font-mono text-[11px] uppercase tracking-[.1em] text-ink-muted">Gewertete Events</span>
        <span
          class="font-display text-[26px] font-bold leading-tight text-ink"
          data-testid="dossier-candidate-counted"
        >{{ c.counted }}<span class="text-[16px] text-ink-muted"> / {{ c.need ?? '–' }}</span></span>
        <span class="text-[12px] text-ink-dim">seit der letzten Beförderung</span>
      </div>
      <div class="flex flex-col">
        <span class="font-mono text-[11px] uppercase tracking-[.1em] text-ink-muted">Mentor</span>
        <span class="text-[15px] text-ink">{{ c.mentor ?? 'Keiner zugewiesen' }}</span>
      </div>
    </div>
    <p
      v-if="!c.events.length"
      class="m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"
    >
      {{ self ? 'Noch keine Bewertung. Nach Hauptevents und Manövern werden deine Bewerter angefragt; im AAR des Events kannst du selbst weitere anfragen.' : 'Noch keine Bewertung.' }}
    </p>
    <ul
      v-else
      class="m-0 flex list-none flex-col p-0"
    >
      <li
        v-for="e in c.events"
        :key="e.operationId"
        class="flex flex-col gap-2 border-t border-line px-5 py-3"
        :data-testid="`dossier-candidate-event-${e.operationId}`"
      >
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <NuxtLink
            :to="`/portal/einsaetze/${e.operationId}`"
            class="text-[14px] text-ink underline-offset-2 hover:underline"
          >
            {{ e.title }}
          </NuxtLink>
          <span class="font-mono text-[12px] text-ink-muted">{{ fmtDay(e.date) }}</span>
          <span class="text-[12px] text-ink-dim">{{ e.submitted }} von {{ e.requested }} abgegeben</span>
          <EuChip
            :variant="e.verdict ? (e.verdict.counts ? 'ok' : 'danger') : 'pending'"
            size="s"
            class="ml-auto"
          >
            {{ e.verdict ? (e.verdict.counts ? 'Zählt' : 'Zählt nicht') : 'In Prüfung' }}
          </EuChip>
        </div>
        <p
          v-if="e.verdict?.comment"
          class="m-0 text-[13px] text-ink-soft"
        >
          {{ e.verdict.comment }}
        </p>
        <template v-if="c.seeReviews && e.reviews.length">
          <EuButton
            size="s"
            variant="ghost"
            class="self-start"
            :aria-expanded="open === e.operationId"
            @click="open = open === e.operationId ? null : e.operationId"
          >
            {{ open === e.operationId ? 'Bögen ausblenden' : 'Bögen anzeigen' }}
          </EuButton>
          <div
            v-if="open === e.operationId"
            class="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3"
          >
            <div
              v-for="r in e.reviews"
              :key="r.id"
              class="flex flex-col gap-1.5 rounded-md border border-line bg-surface-100 px-3.5 py-3"
            >
              <span class="text-[14px] font-semibold text-ink">{{ r.reviewer }} <span class="text-[12px] font-normal text-ink-muted">{{ r.kind }}</span></span>
              <div
                v-for="(a, ai) in r.answers"
                :key="ai"
                class="flex flex-col"
              >
                <span class="text-[12px] text-ink-muted">{{ a.label }}</span>
                <span class="whitespace-pre-line text-[13px] text-ink">{{ a.text }}</span>
              </div>
            </div>
          </div>
        </template>
      </li>
    </ul>
  </EuCard>
</template>

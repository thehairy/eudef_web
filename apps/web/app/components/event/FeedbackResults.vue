<script setup lang="ts">
/*
 * Feedback-Auswertung eines Events je Frage des AAR-Fragenkatalogs (FB-06 bis FB-08): Skalen als Mittelwert (je Zeus
 * einzeln), Ja/Nein und Auswahl als Stimmen, Personen als Stimmen mit Begründungen, Freitexte. Ohne „Feedback mit
 * Namen einsehen“ anonym; vertrauliche Fragen (z. B. schlechtester Spieler) liefert der Server nur mit Recht.
 */
import { AAR_SECTIONS, type AarQuestionType, type AarSection } from '@eudef/domain'

export interface ResultQuestion {
  id: number
  key: string | null
  section: AarSection
  label: string
  type: AarQuestionType
  count: number
  avg: number | null
  /** Ja/Nein: Ja-Anteil in % */
  share?: number | null
  /** Wert des vorausgegangenen Events derselben Art (Schritt 6) */
  prev?: { value: number, title: string, operationId: number } | null
  byTarget: { name: string, avg: number | null, count: number }[]
  counts: { label: string, n: number }[]
  votes: { name: string, n: number }[]
  texts: { who: string, about: string, text: string }[]
}
const props = defineProps<{ questions: ResultQuestion[] }>()

const fmtAvg = (n: number | null | undefined) => (n == null ? '–' : n.toFixed(1).replace('.', ','))
const numbers = computed(() => props.questions.filter(q => (q.type === 'scale' || q.type === 'percent') && !q.byTarget.length))
const perTarget = computed(() => props.questions.filter(q => q.byTarget.length))
const tallies = computed(() => props.questions.filter(q => q.type === 'yesno' || q.type === 'choice'))
/** Unterschied zum vorausgegangenen Event derselben Art: Pfeil, Betrag, Farbe */
function delta(now: number | null | undefined, q: ResultQuestion) {
  if (now == null || !q.prev) return null
  const d = Math.round((now - q.prev.value) * 10) / 10
  const unit = q.type === 'scale' ? '' : ' %'
  if (d === 0) return { icon: null, text: `gleich wie ${q.prev.title}`, cls: 'text-ink-muted', title: q.prev.title }
  return {
    icon: d > 0 ? 'chevron-up' as const : 'chevron-down' as const,
    text: `${d > 0 ? '+' : '−'}${fmtAvg(Math.abs(d))}${unit} ggü. ${q.prev.title}`,
    cls: d > 0 ? 'text-ok-text' : 'text-danger-text',
    title: `Vorheriges Event derselben Art: ${q.prev.title} (${fmtAvg(q.prev.value)}${q.type === 'scale' ? ' / 5' : ' %'})`,
  }
}
const people = computed(() => props.questions.filter(q => q.type === 'person'))
const texts = computed(() => AAR_SECTIONS.flatMap(s => props.questions.filter(q => q.section === s.key && q.type === 'text' && q.texts.length)))
</script>

<template>
  <div class="flex flex-col gap-4">
    <div
      v-if="numbers.length || perTarget.length"
      class="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3"
    >
      <div
        v-for="q in numbers"
        :key="q.id"
        :data-testid="`fbr-${q.key ?? q.id}`"
      >
        <div class="font-mono text-[11px] text-ink-muted">
          Ø {{ q.label }}
        </div>
        <div class="font-display text-[26px] font-semibold">
          {{ fmtAvg(q.avg) }} <span class="text-[14px] text-ink-muted">{{ q.type === 'percent' ? '%' : '/ 5' }}</span>
        </div>
        <div
          v-if="delta(q.avg, q)"
          class="truncate text-[12px]"
          :title="delta(q.avg, q)!.title"
          :data-testid="`fbr-delta-${q.key ?? q.id}`"
        >
          <EuGlyph
            v-if="delta(q.avg, q)!.icon"
            :name="delta(q.avg, q)!.icon!"
            :class="delta(q.avg, q)!.cls"
          />
          <span class="text-ink-muted"> {{ delta(q.avg, q)!.text }}</span>
        </div>
      </div>
      <template
        v-for="q in perTarget"
        :key="q.id"
      >
        <div
          v-for="t in q.byTarget"
          :key="`${q.id}-${t.name}`"
          :data-testid="`fbr-${q.key ?? q.id}`"
        >
          <div class="font-mono text-[11px] text-ink-muted">
            Ø {{ q.label }} · {{ t.name }}
          </div>
          <div class="font-display text-[26px] font-semibold">
            {{ fmtAvg(t.avg) }} <span class="text-[14px] text-ink-muted">{{ q.type === 'percent' ? '%' : '/ 5' }}</span>
          </div>
        </div>
      </template>
    </div>

    <div
      v-if="tallies.length"
      class="flex flex-wrap gap-8"
    >
      <div
        v-for="q in tallies"
        :key="q.id"
        :data-testid="`fbr-${q.key ?? q.id}`"
      >
        <div class="font-mono text-[11px] text-ink-muted">
          {{ q.label.toUpperCase() }}
        </div>
        <div
          v-for="c in q.counts"
          :key="c.label"
          class="flex gap-2 text-[14px]"
        >
          <strong>{{ c.label }}</strong><span class="text-ink-muted">{{ c.n }}</span>
        </div>
        <div
          v-if="q.type === 'yesno' && delta(q.share, q)"
          class="text-[12px]"
          :title="delta(q.share, q)!.title"
          :data-testid="`fbr-delta-${q.key ?? q.id}`"
        >
          <span class="text-ink-muted">Ja {{ fmtAvg(q.share) }} % · </span>
          <EuGlyph
            v-if="delta(q.share, q)!.icon"
            :name="delta(q.share, q)!.icon!"
            :class="delta(q.share, q)!.cls"
          />
          <span class="text-ink-muted"> {{ delta(q.share, q)!.text }}</span>
        </div>
      </div>
    </div>

    <div
      v-if="people.length"
      class="flex flex-wrap gap-8"
    >
      <div
        v-for="q in people"
        :key="q.id"
        :data-testid="`fbr-${q.key ?? q.id}`"
      >
        <div
          class="font-mono text-[11px]"
          :class="q.key === 'worst' ? 'text-danger-text' : q.key === 'best' ? 'text-ok-text' : 'text-ink-muted'"
        >
          {{ q.label.toUpperCase() }}
        </div>
        <div
          v-for="b in q.votes"
          :key="b.name"
          class="flex gap-2 text-[14px]"
        >
          <strong>{{ b.name }}</strong><span class="text-ink-muted">{{ b.n }}</span>
        </div>
        <ul
          v-if="q.texts.length"
          class="m-0 mt-1 flex list-none flex-col gap-1 p-0 text-[12px] text-ink-muted"
        >
          <li
            v-for="(w, i) in q.texts"
            :key="i"
          >
            {{ w.who }} → {{ w.about }}: {{ w.text }}
          </li>
        </ul>
      </div>
    </div>

    <div
      v-for="q in texts"
      :key="q.id"
      class="flex flex-col gap-2"
      :data-testid="`fbr-${q.key ?? q.id}`"
    >
      <div class="font-mono text-[11px] text-ink-muted">
        {{ q.label.toUpperCase() }}
      </div>
      <ul class="m-0 flex list-none flex-col gap-2 p-0">
        <li
          v-for="(t, i) in q.texts"
          :key="i"
          class="flex flex-col gap-0.5 border-t border-line pt-2 text-[14px]"
        >
          <strong class="text-[12px] text-ink-muted">{{ t.who }}</strong>
          <span class="whitespace-pre-line">{{ t.text }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

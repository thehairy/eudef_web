<script setup lang="ts">
/*
 * Feedback-Auswertung eines Events je Frage des AAR-Fragenkatalogs (FB-06 bis FB-08), gegliedert wie der Bogen:
 * oben die Kennzahlen (Ø Mission, Abgaben, ausstehend), dann je Abschnitt die Noten als Balken, Abstimmungen als
 * geteilter Balken, Fragen je Person (Zeus, Führer, Gruppe) als Tabelle mit einer Zeile je Person, Wahl zum
 * besten/schlechtesten Spieler und die Freitexte (eingeklappt ab drei). Ohne „Feedback mit Namen einsehen“ anonym;
 * vertrauliche Fragen liefert der Server nur mit Recht.
 */
import { AAR_SECTIONS, type AarQuestionType, type AarSection, type AarTarget } from '@eudef/domain'

export interface ResultQuestion {
  id: number
  key: string | null
  section: AarSection
  label: string
  type: AarQuestionType
  target?: AarTarget
  count: number
  avg: number | null
  /** Ja/Nein: Ja-Anteil in % */
  share?: number | null
  /** Wert des vorausgegangenen Events derselben Art (Schritt 6) */
  prev?: { value: number, title: string, operationId: number } | null
  byTarget: { name: string, avg: number | null, count: number }[]
  counts: { label: string, n: number }[]
  countsByTarget?: { name: string, counts: { label: string, n: number }[] }[]
  votes: { name: string, n: number }[]
  texts: { who: string, about: string, text: string }[]
}
const props = defineProps<{
  questions: ResultQuestion[]
  count: number
  missionAvg: number | null
  outstanding: string[]
  outstandingCount: number
}>()

const fmtAvg = (n: number | null | undefined) => (n == null ? '–' : n.toFixed(1).replace('.', ','))
const unit = (q: { type: AarQuestionType }) => (q.type === 'percent' ? ' %' : ' / 5')
/** Anteil am Balken: Skala 1–5 bzw. Prozent */
const pct = (q: { type: AarQuestionType }, v: number | null) => (v == null ? 0 : q.type === 'percent' ? v : (v / 5) * 100)
/** Schriftfarbe einer Note: schwach (≤ 2,4 bzw. ≤ 40 %) rot, stark (≥ 4 bzw. ≥ 80 %) grün; die Zahl steht immer dabei */
function tone(type: AarQuestionType, v: number | null) {
  if (v == null) return 'text-ink-muted'
  const [lo, hi] = type === 'percent' ? [40, 80] : [2.4, 4]
  return v <= lo ? 'text-danger-text' : v >= hi ? 'text-ok-text' : 'text-ink'
}

/** Unterschied zum vorausgegangenen Event derselben Art: Pfeil, Betrag, Farbe */
function delta(now: number | null | undefined, q: ResultQuestion) {
  if (now == null || !q.prev) return null
  const d = Math.round((now - q.prev.value) * 10) / 10
  const u = q.type === 'scale' ? '' : ' %'
  if (d === 0) return { icon: null, text: `gleich wie ${q.prev.title}`, cls: 'text-ink-muted', title: q.prev.title }
  return {
    icon: d > 0 ? 'chevron-up' as const : 'chevron-down' as const,
    text: `${d > 0 ? '+' : '−'}${fmtAvg(Math.abs(d))}${u} ggü. ${q.prev.title}`,
    cls: d > 0 ? 'text-ok-text' : 'text-danger-text',
    title: `Vorheriges Event derselben Art: ${q.prev.title} (${fmtAvg(q.prev.value)}${q.type === 'scale' ? ' / 5' : ' %'})`,
  }
}

const TABLE_TITLES: Record<AarTarget, string> = {
  none: '',
  each_zeus: 'Je Zeus',
  lead_up: 'Führer, bewertet von ihren Leuten',
  lead_down: 'Führer, bewertet von ihrer Führung',
  group: 'Je Mitglied der Gruppe',
  area_down: 'Fachbereich, bewertet von der Fachführung',
}
const perTarget = (q: ResultQuestion) => (q.byTarget.length > 0) || (q.countsByTarget?.length ?? 0) > 0
const isTally = (q: ResultQuestion) => q.type === 'yesno' || q.type === 'choice'

/** Fragen je Person einer Ziel-Art als eine Tabelle: Zeile je Person, Spalte je Frage */
function tablesOf(qs: ResultQuestion[]) {
  const by = new Map<AarTarget, ResultQuestion[]>()
  for (const q of qs.filter(perTarget)) {
    const k = q.target ?? 'each_zeus'
    by.set(k, [...(by.get(k) ?? []), q])
  }
  return [...by].map(([target, cols]) => {
    const rows: string[] = []
    for (const q of cols) for (const t of [...q.byTarget.map(x => x.name), ...(q.countsByTarget ?? []).map(x => x.name)]) if (!rows.includes(t)) rows.push(t)
    return { target, title: TABLE_TITLES[target], cols, rows }
  })
}
const cellNum = (q: ResultQuestion, name: string) => q.byTarget.find(x => x.name === name) ?? null
const cellTally = (q: ResultQuestion, name: string) => (q.countsByTarget ?? []).find(x => x.name === name)?.counts.filter(c => c.n) ?? null

const sections = computed(() => AAR_SECTIONS.map((s) => {
  const qs = props.questions.filter(q => q.section === s.key)
  return {
    ...s,
    numbers: qs.filter(q => (q.type === 'scale' || q.type === 'percent') && !perTarget(q)),
    tallies: qs.filter(q => isTally(q) && !perTarget(q) && q.counts.some(c => c.n)),
    tables: tablesOf(qs),
    people: qs.filter(q => q.type === 'person' && (q.votes.length || q.texts.length)),
    texts: qs.filter(q => q.type === 'text' && q.texts.length),
  }
}).filter(s => s.numbers.length || s.tallies.length || s.tables.length || s.people.length || s.texts.length))

/** Geteilter Balken: Segmente in Abstufungen der Akzentfarbe, Rest grau */
const SEG = ['bg-accent', 'bg-accent/60', 'bg-accent/30', 'bg-ink-dim']
const total = (q: ResultQuestion) => q.counts.reduce((a, c) => a + c.n, 0)

/* Lange Listen eingeklappt: Freitexte ab 3, Begründungen immer */
const open = reactive<Record<number, boolean>>({})
const TEXTS_SHOWN = 3
const expected = computed(() => props.count + props.outstandingCount)
</script>

<template>
  <div class="flex flex-col">
    <!-- Kennzahlen -->
    <div
      class="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-px bg-line"
      data-testid="fbr-summary"
    >
      <div class="flex flex-col gap-1 bg-surface-200 px-5 py-4">
        <span class="font-mono text-[11px] uppercase tracking-[.1em] text-ink-muted">Ø Mission</span>
        <span class="font-display text-[30px] font-bold leading-none">{{ fmtAvg(missionAvg) }}<span class="text-[15px] font-semibold text-ink-muted"> / 5</span></span>
      </div>
      <div class="flex flex-col gap-1 bg-surface-200 px-5 py-4">
        <span class="font-mono text-[11px] uppercase tracking-[.1em] text-ink-muted">Abgegeben</span>
        <span class="font-display text-[30px] font-bold leading-none">{{ count }}<span class="text-[15px] font-semibold text-ink-muted"> von {{ expected }}</span></span>
        <EuProgress
          class="mt-1"
          :percent="expected ? (count / expected) * 100 : 0"
        />
      </div>
      <div
        class="flex flex-col gap-1 bg-surface-200 px-5 py-4"
        data-testid="fbr-outstanding"
      >
        <span class="font-mono text-[11px] uppercase tracking-[.1em] text-ink-muted">Noch ausstehend</span>
        <span class="font-display text-[30px] font-bold leading-none">{{ outstandingCount }}</span>
        <span
          v-if="outstanding.length"
          class="text-[12px] leading-snug text-ink-muted"
        >{{ outstanding.join(', ') }}</span>
      </div>
    </div>

    <p
      v-if="!sections.length"
      class="m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"
    >
      Noch keine Antworten.
    </p>

    <!-- Abschnitte wie im Bogen -->
    <section
      v-for="s in sections"
      :key="s.key"
      class="flex flex-col gap-5 border-t border-line px-5 py-4"
      :data-testid="`fbr-section-${s.key}`"
    >
      <EuLabel
        as="h3"
        class="m-0"
      >
        {{ s.label.toUpperCase() }}
      </EuLabel>

      <!-- Noten ohne Personenbezug: Balken -->
      <div
        v-if="s.numbers.length"
        class="flex flex-col gap-2.5"
      >
        <div
          v-for="q in s.numbers"
          :key="q.id"
          class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)_72px_minmax(0,240px)]"
          :data-testid="`fbr-${q.key ?? q.id}`"
        >
          <span class="text-[14px] text-ink-soft">{{ q.label }}</span>
          <span
            class="order-3 col-span-2 h-2 rounded-xs bg-line md:order-none md:col-span-1"
            role="img"
            :aria-label="`${q.label}: ${fmtAvg(q.avg)}${unit(q)}`"
          >
            <span
              class="block h-2 rounded-xs bg-accent"
              :style="{ width: `${pct(q, q.avg)}%` }"
            />
          </span>
          <span
            class="text-right font-mono text-[15px]"
            :class="tone(q.type, q.avg)"
          >{{ fmtAvg(q.avg) }}<span class="text-[12px] text-ink-muted">{{ unit(q) }}</span></span>
          <span
            class="order-4 col-span-2 truncate text-[12px] md:order-none md:col-span-1"
            :title="delta(q.avg, q)?.title"
            :data-testid="delta(q.avg, q) ? `fbr-delta-${q.key ?? q.id}` : undefined"
          >
            <template v-if="delta(q.avg, q)">
              <EuGlyph
                v-if="delta(q.avg, q)!.icon"
                :name="delta(q.avg, q)!.icon!"
                :class="delta(q.avg, q)!.cls"
              />
              <span class="text-ink-muted"> {{ delta(q.avg, q)!.text }}</span>
            </template>
          </span>
        </div>
      </div>

      <!-- Abstimmungen (Ja/Nein, Auswahl): geteilter Balken -->
      <div
        v-if="s.tallies.length"
        class="flex flex-col gap-2.5"
      >
        <div
          v-for="q in s.tallies"
          :key="q.id"
          class="grid grid-cols-[minmax(0,1fr)] items-center gap-x-4 gap-y-1 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)_minmax(0,312px)]"
          :data-testid="`fbr-${q.key ?? q.id}`"
        >
          <span class="text-[14px] text-ink-soft">{{ q.label }}</span>
          <span
            class="flex h-2 gap-0.5 overflow-hidden rounded-xs bg-line"
            role="img"
            :aria-label="`${q.label}: ${q.counts.map(c => `${c.label} ${c.n}`).join(', ')}`"
          >
            <span
              v-for="(c, ci) in q.counts.filter(x => x.n)"
              :key="c.label"
              class="block h-2"
              :class="SEG[Math.min(q.counts.indexOf(c), SEG.length - 1)]"
              :style="{ width: `${(c.n / total(q)) * 100}%` }"
              :title="`${c.label}: ${c.n}`"
              :data-i="ci"
            />
          </span>
          <span class="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px]">
            <span
              v-for="(c, ci) in q.counts"
              :key="c.label"
              class="inline-flex items-center gap-1.5"
              :class="c.n ? 'text-ink' : 'text-ink-dim'"
            >
              <span
                class="inline-block size-2 rounded-[2px]"
                :class="SEG[Math.min(ci, SEG.length - 1)]"
              />{{ c.label }} <span class="font-mono text-ink-muted">{{ c.n }}</span>
            </span>
            <span
              v-if="q.type === 'yesno' && delta(q.share, q)"
              class="text-[12px]"
              :title="delta(q.share, q)!.title"
              :data-testid="`fbr-delta-${q.key ?? q.id}`"
            >
              <EuGlyph
                v-if="delta(q.share, q)!.icon"
                :name="delta(q.share, q)!.icon!"
                :class="delta(q.share, q)!.cls"
              />
              <span class="text-ink-muted"> {{ delta(q.share, q)!.text }}</span>
            </span>
          </span>
        </div>
      </div>

      <!-- Fragen je Person: eine Tabelle je Bezug -->
      <div
        v-for="t in s.tables"
        :key="t.target"
        class="flex flex-col gap-2"
        :data-testid="`fbr-table-${t.target}`"
      >
        <span
          v-if="t.title"
          class="text-[12px] text-ink-muted"
        >{{ t.title }}</span>
        <div class="overflow-x-auto rounded-md border border-line">
          <table class="w-full border-collapse text-[14px]">
            <thead>
              <tr class="bg-surface-100 text-left align-bottom">
                <th class="px-3.5 py-2 text-[12px] font-medium text-ink-muted">
                  Person
                </th>
                <th
                  v-for="q in t.cols"
                  :key="q.id"
                  class="min-w-[96px] max-w-[160px] px-3 py-2 text-right text-[12px] font-medium leading-snug text-ink-muted"
                  :data-testid="`fbr-${q.key ?? q.id}`"
                >
                  {{ q.label }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="name in t.rows"
                :key="name"
                class="border-t border-line"
              >
                <td class="px-3.5 py-2 whitespace-nowrap text-ink">
                  {{ name }}
                </td>
                <td
                  v-for="q in t.cols"
                  :key="q.id"
                  class="px-3 py-2 text-right"
                >
                  <template v-if="isTally(q)">
                    <span
                      v-if="cellTally(q, name)?.length"
                      class="text-[13px] text-ink-soft"
                    >{{ cellTally(q, name)!.map(c => `${c.label} ${c.n}`).join(' · ') }}</span>
                    <span
                      v-else
                      class="text-ink-dim"
                    >–</span>
                  </template>
                  <span
                    v-else
                    class="font-mono text-[14px]"
                    :class="tone(q.type, cellNum(q, name)?.avg ?? null)"
                    :title="cellNum(q, name) ? `${cellNum(q, name)!.count} Bewertungen` : ''"
                  >{{ fmtAvg(cellNum(q, name)?.avg) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Wahl einer Person (bester/schlechtester Spieler) -->
      <div
        v-if="s.people.length"
        class="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3"
      >
        <div
          v-for="q in s.people"
          :key="q.id"
          class="flex flex-col gap-1.5 rounded-md border border-line bg-surface-100 px-4 py-3"
          :data-testid="`fbr-${q.key ?? q.id}`"
        >
          <span
            class="font-mono text-[11px] uppercase tracking-[.1em]"
            :class="q.key === 'worst' ? 'text-danger-text' : q.key === 'best' || q.key === 'best_group' ? 'text-ok-text' : 'text-ink-muted'"
          >{{ q.label }}</span>
          <span
            v-for="b in q.votes"
            :key="b.name"
            class="flex items-baseline justify-between gap-3 text-[14px]"
          >
            <span class="text-ink">{{ b.name }}</span><span class="font-mono text-[13px] text-ink-muted">{{ b.n }}×</span>
          </span>
          <template v-if="q.texts.length">
            <button
              type="button"
              class="mt-1 inline-flex cursor-pointer items-center gap-1 self-start border-0 bg-transparent p-0 text-[12px] text-ink-muted hover:text-ink"
              :aria-expanded="!!open[q.id]"
              @click="open[q.id] = !open[q.id]"
            >
              <EuGlyph :name="open[q.id] ? 'chevron-up' : 'chevron-down'" /> Begründungen ({{ q.texts.length }})
            </button>
            <ul
              v-if="open[q.id]"
              class="m-0 flex list-none flex-col gap-1 p-0 text-[12px] text-ink-muted"
            >
              <li
                v-for="(w, i) in q.texts"
                :key="i"
              >
                {{ w.who }} → {{ w.about }}: {{ w.text }}
              </li>
            </ul>
          </template>
        </div>
      </div>

      <!-- Freitexte: je Frage, ab drei eingeklappt -->
      <div
        v-if="s.texts.length"
        class="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-3"
      >
        <div
          v-for="q in s.texts"
          :key="q.id"
          class="flex flex-col gap-2 rounded-md border border-line bg-surface-100 px-4 py-3"
          :data-testid="`fbr-${q.key ?? q.id}`"
        >
          <span class="flex items-baseline justify-between gap-3">
            <span class="text-[13px] font-semibold text-ink-soft">{{ q.label }}</span>
            <span class="font-mono text-[12px] text-ink-muted">{{ q.texts.length }}</span>
          </span>
          <ul class="m-0 flex list-none flex-col gap-2 p-0">
            <li
              v-for="(t, i) in (open[q.id] ? q.texts : q.texts.slice(0, TEXTS_SHOWN))"
              :key="i"
              class="flex flex-col gap-0.5 border-t border-line pt-2 text-[14px] first:border-t-0 first:pt-0"
            >
              <span class="text-[12px] text-ink-muted">{{ t.who }}<template v-if="t.about"> über {{ t.about }}</template></span>
              <span class="whitespace-pre-line text-ink">{{ t.text }}</span>
            </li>
          </ul>
          <button
            v-if="q.texts.length > TEXTS_SHOWN"
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 self-start border-0 bg-transparent p-0 text-[12px] text-ink-muted hover:text-ink"
            :aria-expanded="!!open[q.id]"
            :data-testid="`fbr-more-${q.key ?? q.id}`"
            @click="open[q.id] = !open[q.id]"
          >
            <EuGlyph :name="open[q.id] ? 'chevron-up' : 'chevron-down'" /> {{ open[q.id] ? 'Weniger zeigen' : `Alle ${q.texts.length} zeigen` }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

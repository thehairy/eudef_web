<script setup lang="ts">
/*
 * Profil › Feedback: Bewertungen aus den Feedbackbögen (AAR Schritt 6), getrennt nach „als Zeus“, „als Führung“ und
 * „als Spieler“. Sichtbar für die Person selbst und alle mit „Feedback mit Namen einsehen“. Die Person selbst sieht
 * Mittelwerte und Freitexte erst ab der Mindestanzahl Bewertungen, damit kleine Trupps anonym bleiben. Keine Namen.
 */
import { STATS_MIN_RATINGS, TRACK_ROLES, type TrackRoleView } from '@eudef/domain'

const props = defineProps<{ views: TrackRoleView[], self: boolean }>()

const FROM: Record<string, string> = {
  each_zeus: 'Teilnehmer',
  lead_up: 'Geführte',
  lead_down: 'Eigene Führung',
  group: 'Eigene Gruppe',
  area_down: 'Fachführung',
}
const fmt = (n: number | null) => (n == null ? '–' : n.toFixed(1).replace('.', ',').replace(/,0$/, ''))
const fmtDate = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
const roleOf = (k: string) => TRACK_ROLES.find(r => r.key === k)!
const anyHidden = computed(() => props.views.some(v => v.rows.some(r => r.hidden)))
</script>

<template>
  <EuCard
    aria-label="Bewertungen aus Feedbackbögen"
    data-testid="dossier-aar-tracking"
  >
    <template #head>
      <EuLabel>BEWERTUNGEN AUS FEEDBACKBÖGEN</EuLabel>
    </template>
    <p class="m-0 border-b border-line px-5 py-3 text-[13px] text-ink-muted">
      Anonyme Mittelwerte aus den Feedbackbögen nach dem AAR. {{ self ? 'Du siehst' : 'Die Person sieht' }} Werte erst ab
      {{ STATS_MIN_RATINGS }} Bewertungen von verschiedenen Leuten. Sichtbar nur für {{ self ? 'dich' : 'die Person' }} und
      die Führung.
    </p>
    <p
      v-if="!views.length"
      class="m-0 px-5 py-4 text-ink-dim"
    >
      Noch keine Bewertungen aus Feedbackbögen.
    </p>
    <section
      v-for="v in views"
      :key="v.role"
      class="border-t border-line first-of-type:border-t-0"
      :data-testid="`track-${v.role}`"
    >
      <div class="flex flex-wrap items-baseline gap-x-3 px-5 pt-3.5">
        <EuLabel>{{ roleOf(v.role).label.toUpperCase() }}</EuLabel>
        <span class="text-[12px] text-ink-dim">{{ roleOf(v.role).hint }} · {{ v.events }} {{ v.events === 1 ? 'Event' : 'Events' }}</span>
      </div>
      <div
        v-if="v.rows.length"
        class="overflow-x-auto"
      >
        <table class="w-full min-w-[560px] table-fixed border-collapse text-[14px]">
          <colgroup>
            <col class="w-[38%]">
            <col class="w-[18%]">
            <col class="w-[15%]">
            <col class="w-[14%]">
            <col class="w-[15%]">
          </colgroup>
          <thead>
            <tr class="text-left font-mono text-[11px] tracking-[0.08em] text-ink-dim">
              <th class="py-2 pl-5 pr-3 font-medium">
                FRAGE
              </th>
              <th class="px-3 py-2 font-medium">
                VON
              </th>
              <th class="px-3 py-2 text-right font-medium">
                Ø GESAMT
              </th>
              <th class="px-3 py-2 text-right font-medium">
                Ø LETZTE 5
              </th>
              <th class="py-2 pl-3 pr-5 text-right font-medium">
                BEWERTUNGEN
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in v.rows"
              :key="`${r.questionId}`"
              class="border-t border-line"
              :data-testid="`track-row-${r.key ?? r.questionId}`"
            >
              <td class="py-2 pl-5 pr-3">
                {{ r.label }}
              </td>
              <td class="px-3 py-2 text-[13px] text-ink-muted">
                {{ FROM[r.from] ?? '' }}
              </td>
              <template v-if="r.hidden">
                <td
                  colspan="2"
                  class="px-3 py-2 text-right text-[12px] text-ink-dim"
                  data-testid="track-hidden"
                >
                  noch zu wenige Bewertungen
                </td>
              </template>
              <template v-else-if="r.unit">
                <td class="px-3 py-2 text-right font-mono">
                  <span class="text-ink">{{ fmt(r.avg) }}</span><span class="text-ink-muted">{{ r.unit === '/5' ? ' / 5' : ' %' }}</span>
                </td>
                <td class="px-3 py-2 text-right font-mono text-ink-muted">
                  {{ fmt(r.recent) }}
                </td>
              </template>
              <td
                v-else
                colspan="2"
                class="px-3 py-2 text-right text-[13px] text-ink-muted"
              >
                {{ r.counts.filter(c => c.n).map(c => `${c.label} ${c.n}`).join(' · ') }}
              </td>
              <td class="py-2 pl-3 pr-5 text-right font-mono text-ink-muted">
                {{ r.n }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="v.votes.length"
        class="flex flex-wrap gap-x-6 gap-y-1 px-5 py-2.5 text-[14px]"
      >
        <span
          v-for="x in v.votes"
          :key="x.key"
          :data-testid="`track-vote-${x.key}`"
        >
          <span class="text-ink-muted">{{ x.label }}:</span> <strong>{{ x.n }}×</strong>
        </span>
      </div>
      <ul
        v-if="v.texts.length"
        class="m-0 flex list-none flex-col gap-2 px-5 pb-3.5 pt-1"
      >
        <li
          v-for="(t, i) in v.texts"
          :key="i"
          class="flex flex-col gap-0.5 border-t border-line pt-2 text-[14px]"
          data-testid="track-text"
        >
          <span class="font-mono text-[11px] text-ink-dim">{{ fmtDate(t.date) }} · {{ t.title }} · {{ t.label }}</span>
          <span class="whitespace-pre-line">{{ t.text }}</span>
        </li>
      </ul>
      <div class="h-1.5" />
    </section>
    <p
      v-if="anyHidden && self"
      class="m-0 border-t border-line px-5 py-2.5 text-[12px] text-ink-dim"
    >
      „Noch zu wenige Bewertungen“: Sobald mindestens {{ STATS_MIN_RATINGS }} verschiedene Leute dich bei dieser Frage
      bewertet haben, erscheint der Mittelwert.
    </p>
  </EuCard>
</template>

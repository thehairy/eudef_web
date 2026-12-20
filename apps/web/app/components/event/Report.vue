<script setup lang="ts">
/*
 * Einsatzbericht (aus der Seite /portal/einsaetze/<id> herausgelöst, damit der AAR-Reiter der Einsatzseite ihn direkt zeigt).
 * Vergangenes Event (AA-23 bis AA-30, FB-01 bis FB-10): Kopf, Pflicht-Feedback, Feedback-Auswertung,
 * Nachbearbeitung mit Änderungsprotokoll, Zusammenfassung und Verlauf, „Beförderungen & Hinweise“,
 * Besetzung wie die Slotliste (Status, zurückgehaltene Stunden, Feedback an Personen) und Fehlen.
 */
import { fmtHours } from '@eudef/domain'
import { apiError, fmtDay, fmtWhen } from '~/utils/format'

const props = defineProps<{ eventId: number, embedded?: boolean }>()
const id = computed(() => props.eventId)
const { data: ev, refresh, error } = await useFetch(() => `/api/events/${id.value}`, { key: `event-${id.value}` })

const editing = ref(false)
const pfb = ref<{ id: number, name: string } | null>(null)
const fbBox = ref<HTMLElement | null>(null)
function openPfb(x: { id: number, name: string }) {
  pfb.value = x
  nextTick(() => fbBox.value?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
}

type Tile = { id: number, role: string, area: string, member: { id: number, callsign: string, rank: string, insignia: string | null } | null, name: string, filled: boolean, absent: boolean, absence: string, absenceStatus: string | null, tag: string, from: string, code: string, held: boolean }
const groups = computed(() => (ev.value?.groups ?? []) as { name: string, side: string, slots: Tile[] }[])
const stats = computed(() => {
  const all = groups.value.flatMap(g => g.slots)
  const present = all.filter(t => t.filled && !t.absent).length
  return [
    { v: present, l: 'anwesend' },
    { v: all.filter(t => t.absent).length, l: 'nicht erschienen' },
    { v: all.filter(t => t.tag).length, l: 'nachgeslottet / umgesetzt' },
    { v: all.filter(t => !t.filled).length, l: 'frei' },
  ]
})
const tileTip = (t: Tile) => [t.role, t.area && `Bereich ${t.area}`, t.tag && (t.from ? `${t.tag} (statt ${t.from})` : t.tag), t.absence, t.held && 'Stunden zurückgehalten, bis das Feedback abgegeben ist'].filter(Boolean).join(' · ')
const tileCls = (t: Tile) => (!t.filled
  ? 'border-dashed border-line-strong text-ink-dim'
  : t.absent
    ? t.absenceStatus === 'unexcused' ? 'border-danger-text/60 bg-danger-soft/40' : 'border-line-strong bg-surface-100 opacity-80'
    : 'border-line bg-surface-100')
const fmtAvg = (n: number | null | undefined) => (n == null ? '–' : n.toFixed(1).replace('.', ','))
const toast = useToast()
/* Auswertung standardmäßig eingeklappt (Wunsch 17.12.2026); der Kopf zeigt Abgaben und Ø Mission */
const resultsOpen = ref(false)
const fbDel = ref<number | null>(null)
const fbBusy = ref(false)
async function deleteFeedback(feedbackId: number) {
  fbBusy.value = true
  try {
    await $fetch(`/api/events/${id.value}/feedback/${feedbackId}`, { method: 'DELETE' })
    toast.add({ title: 'Feedback gelöscht.', color: 'success' })
    fbDel.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    fbBusy.value = false
  }
}
/* „Feedback skippen“ bzw. wieder Pflicht (AAR Schritt 2) */
const reqBusy = ref(false)
async function setRequired(required: boolean) {
  reqBusy.value = true
  try {
    await $fetch(`/api/events/${id.value}/feedback-required`, { method: 'POST', body: { required } })
    toast.add({ title: required ? 'Feedback ist wieder Pflicht.' : 'Feedback übersprungen: freiwillig, die Zeit hängt nicht mehr daran.', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    reqBusy.value = false
  }
}
const participantIds = computed(() => groups.value.flatMap(g => g.slots).filter(t => t.member && !t.absent).map(t => t.member!.id))
</script>

<template>
  <EuNotice
    v-if="error || !ev"
    variant="danger"
  >
    Diesen Einsatz gibt es nicht oder du kannst ihn nicht sehen.
  </EuNotice>
  <div
    v-else
    class="flex flex-col gap-5"
    data-testid="event-page"
  >
    <!-- Kopf: im AAR-Reiter der Einsatzseite steht der Missionskopf schon darüber, dort nur die Kennzahlen -->
    <section
      v-if="embedded"
      class="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-px overflow-hidden rounded-md border border-line bg-line"
      data-testid="event-report-stats"
    >
      <div class="flex flex-col gap-2 bg-surface-200 px-5 py-4">
        <EuLabel>ERGEBNIS</EuLabel>
        <span class="flex flex-wrap gap-1.5">
          <EuChip
            v-if="ev.result"
            :variant="ev.result === 'Nicht erfüllt' ? 'danger' : ev.result === 'Teilweise erfüllt' ? 'pending' : 'ok'"
            data-testid="event-result"
          >
            {{ ev.result }}
          </EuChip>
          <span
            v-else
            class="text-ink-muted"
          >–</span>
          <EuChip
            v-if="ev.abort"
            variant="danger"
            data-testid="event-aborted"
          >
            Abgebrochen
          </EuChip>
        </span>
        <span
          v-if="ev.abort"
          class="text-[12px] text-ink-muted"
        >{{ [ev.abort.reason, ev.type === 'off_duty' ? '' : `Stunden: ${ev.abort.hoursLabel}`].filter(Boolean).join(' · ') || 'ohne Grund' }}</span>
      </div>
      <div class="flex flex-col gap-1 bg-surface-200 px-5 py-4">
        <EuLabel>{{ ev.type === 'training' ? 'AUSBILDUNGSZEIT' : 'EINSATZZEIT' }}</EuLabel>
        <span class="font-display text-[28px] font-bold leading-none">{{ ev.type === 'training' ? fmtHours(ev.trainingHours) : ev.type === 'off_duty' && !ev.offDutyCounted ? 'nicht gewertet' : fmtHours(ev.credit) }}</span>
        <span class="font-mono text-[12px] text-ink-muted">{{ ev.time || '–' }}</span>
      </div>
      <div class="flex flex-col gap-1 bg-surface-200 px-5 py-4">
        <EuLabel>ANWESEND</EuLabel>
        <span class="font-display text-[28px] font-bold leading-none">{{ stats[0]!.v }}</span>
        <span class="font-mono text-[12px] text-ink-muted">{{ stats[1]!.v }} nicht erschienen</span>
      </div>
      <div class="flex flex-col gap-1 bg-surface-200 px-5 py-4">
        <EuLabel>FEEDBACK Ø MISSION</EuLabel>
        <span class="font-display text-[28px] font-bold leading-none">{{ ev.feedback.results ? fmtAvg(ev.feedback.results.missionAvg) : '–' }}</span>
        <span class="font-mono text-[12px] text-ink-muted">{{ ev.feedback.results ? `${ev.feedback.results.count} abgegeben${ev.feedback.required ? '' : ' · freiwillig'}` : 'kein Feedback' }}</span>
      </div>
      <div class="flex flex-col justify-center gap-1 bg-surface-200 px-5 py-4">
        <EuLabel>EINSATZ #{{ ev.eventNo || ev.id }}</EuLabel>
        <span class="font-mono text-[12px] text-ink-muted">{{ fmtDay(ev.date) }}</span>
      </div>
    </section>
    <section
      v-else
      class="rounded-md border border-line bg-surface-200 p-6"
    >
      <div class="mb-2 flex flex-wrap items-center gap-2">
        <EuTypeChip :type="ev.type" />
        <EuChip>Archiviert</EuChip>
        <EuChip
          v-if="ev.result"
          :variant="ev.result === 'Nicht erfüllt' ? 'danger' : ev.result === 'Teilweise erfüllt' ? 'pending' : 'ok'"
          data-testid="event-result"
        >
          {{ ev.result }}
        </EuChip>
        <EuChip
          v-if="ev.abort"
          variant="danger"
          data-testid="event-aborted"
        >
          Abgebrochen
        </EuChip>
        <span
          v-if="ev.eventNo"
          class="font-mono text-[12px] text-ink-dim"
        >#{{ ev.eventNo }}</span>
      </div>
      <h1 class="m-0 font-display text-[28px] font-semibold leading-tight">
        {{ ev.title }}
      </h1>
      <dl class="m-0 mt-4 grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-6 gap-y-3">
        <div
          v-for="[k, v] in ([
            ['Datum', fmtDay(ev.date)],
            ['Uhrzeit', ev.time || '–'],
            ['Karte', ev.map || '–'],
            ['Zeus', ev.zeus.map(z => z.callsign).join(', ') || '–'],
            ['Missionsbauer', ev.builder || '–'],
            ...(ev.abort ? [['Abbruch', [ev.abort.reason, ev.type === 'off_duty' ? '' : `Stunden: ${ev.abort.hoursLabel}`].filter(Boolean).join(' · ') || 'ohne Grund']] : []),
            [ev.type === 'training' ? 'Ausbildungszeit' : 'Einsatzzeit', ev.type === 'training' ? fmtHours(ev.trainingHours) : ev.type === 'off_duty' && !ev.offDutyCounted ? 'nicht gewertet' : fmtHours(ev.credit)],
          ] as [string, string][])"
          :key="k"
        >
          <dt class="font-mono text-[11px] tracking-[0.08em] text-ink-dim">
            {{ k.toUpperCase() }}
          </dt>
          <dd class="m-0 text-[14px]">
            {{ v }}
          </dd>
        </div>
      </dl>
      <EuButton
        v-if="ev.missionId"
        :to="`/portal/missionen/${ev.missionId}`"
        variant="ghost"
        size="s"
        class="mt-3"
      >
        Slotliste & Briefing der Mission <EuGlyph name="arrow-right" />
      </EuButton>
    </section>

    <!-- WUN-47: Faktor im AAR wartet auf Genehmigung bzw. wurde entschieden -->
    <EventFactorRequest
      v-if="ev.factorRequest"
      :operation-id="ev.id"
      :data="ev.factorRequest"
      @changed="refresh"
    />

    <!-- Feedbackbogen (Pflicht oder freiwillig) -->
    <EventFeedbackForm
      v-if="ev.feedback.mine && 'others' in ev.feedback"
      :operation-id="ev.id"
      :form="ev.feedback.form"
      :submitted="ev.feedback.submitted"
      :editable="ev.feedback.editable"
      :edit-until="ev.feedback.editUntil"
      :required="ev.feedback.required"
      :tier="ev.feedback.tier"
      :my-percent="ev.feedback.myPercent"
      :held-hours="ev.feedback.heldHours"
      :off-duty-off="ev.feedback.offDutyOff"
      :others="ev.feedback.others"
      @saved="refresh"
    />

    <!-- Anwärter-Bewertung (Bogen für Bewerter, eigener Stand als Anwärter) -->
    <EventCandidateReviews
      v-if="ev.candidates"
      :data="ev.candidates"
      @saved="refresh"
    />

    <!-- Auswertung -->
    <EuCard
      v-if="ev.feedback.results"
      data-testid="feedback-results"
    >
      <template #head>
        <EuLabel>
          FEEDBACK-AUSWERTUNG · {{ ev.feedback.results.count }} ABGEGEBEN<template v-if="ev.feedback.results.missionAvg != null">
            · Ø {{ fmtAvg(ev.feedback.results.missionAvg) }}
          </template>
        </EuLabel>
      </template>
      <template #aside>
        <span
          v-if="!ev.feedback.results.withNames"
          class="text-[12px] text-ink-muted"
        >anonymisiert</span>
        <EuChip
          v-if="!ev.feedback.required"
          variant="dim"
          data-testid="feedback-optional"
        >
          FREIWILLIG
        </EuChip>
        <EuButton
          v-if="'canToggle' in ev.feedback && ev.feedback.canToggle"
          size="s"
          variant="ghost"
          :disabled="reqBusy"
          data-testid="feedback-skip"
          @click="setRequired(!ev.feedback.required)"
        >
          {{ ev.feedback.required ? 'Feedback skippen' : 'Feedback wieder Pflicht' }}
        </EuButton>
        <EuButton
          size="s"
          :variant="resultsOpen ? 'ghost' : 'secondary'"
          :aria-expanded="resultsOpen"
          data-testid="feedback-results-toggle"
          @click="resultsOpen = !resultsOpen"
        >
          <EuGlyph :name="resultsOpen ? 'chevron-up' : 'chevron-down'" /> {{ resultsOpen ? 'Einklappen' : 'Aufklappen' }}
        </EuButton>
      </template>
      <template v-if="resultsOpen">
        <EuNotice
          v-if="ev.feedback.results.commentsHidden"
          class="mx-5 mt-4"
          variant="info"
          data-testid="feedback-comments-hidden"
        >
          Anonym: Die Kommentare erscheinen, sobald {{ ev.feedback.results.commentsHidden.minCount }} Bögen abgegeben sind
          (noch {{ ev.feedback.results.commentsHidden.missing }}).
        </EuNotice>
        <EventFeedbackResults
          :questions="ev.feedback.results.questions"
          :count="ev.feedback.results.count"
          :mission-avg="ev.feedback.results.missionAvg"
          :outstanding="ev.feedback.results.outstanding"
          :outstanding-count="ev.feedback.results.outstandingCount"
        />
        <div
          v-if="ev.feedback.results.entries.length"
          class="border-t border-line px-5 py-4"
        >
          <div data-testid="feedback-entries">
            <EuLabel
              as="p"
              class="m-0 mb-2"
            >
              ABGABEN · SUPERUSER
            </EuLabel>
            <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
              <li
                v-for="f in ev.feedback.results.entries"
                :key="f.id"
                class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]"
              >
                <strong>{{ f.name }}</strong><span class="font-mono text-[12px] text-ink-muted">{{ fmtWhen(f.at) }}</span>
                <EuButton
                  v-if="fbDel !== f.id"
                  variant="danger"
                  size="s"
                  class="ml-auto"
                  data-testid="feedback-delete"
                  @click="fbDel = f.id"
                >
                  Löschen
                </EuButton>
                <span
                  v-else
                  class="ml-auto flex flex-wrap items-center gap-2"
                >
                  <span class="text-[12px] text-ink-muted">{{ ev.feedback.required ? 'Zurückgehaltene Zeit wird wieder zurückgehalten, bis neu abgegeben ist.' : '' }}</span>
                  <EuButton
                    size="s"
                    @click="fbDel = null"
                  >Abbrechen</EuButton>
                  <EuButton
                    variant="danger"
                    size="s"
                    :disabled="fbBusy"
                    data-testid="feedback-delete-confirm"
                    @click="deleteFeedback(f.id)"
                  >Endgültig löschen</EuButton>
                </span>
              </li>
            </ul>
          </div>
        </div>
      </template>
    </EuCard>

    <!-- Nachbearbeitung -->
    <template v-if="ev.perms.edit && ev.editData">
      <EventEditPanel
        v-if="editing"
        :operation-id="ev.id"
        :type="ev.type"
        :data="ev.editData"
        :credit0="ev.type === 'training' ? ev.trainingHours : ev.credit"
        @saved="editing = false; refresh()"
        @cancel="editing = false"
      />
      <EuCard v-else>
        <div class="flex flex-wrap items-center justify-between gap-3 p-4">
          <span class="text-[13px] text-ink-soft"><EuLabel class="mr-2">KOMPANIEFÜHRUNG</EuLabel>Missionszeit, Teilnehmer, Rollen und Ausbildungszeit dieses Events nachträglich anpassen. Stunden und Dienstakten werden mitkorrigiert.</span>
          <EuButton
            data-testid="event-edit-open"
            @click="editing = true"
          >
            Event nachbearbeiten
          </EuButton>
        </div>
      </EuCard>
    </template>
    <EventDeleteBox
      v-if="ev.perms.delete"
      :impact-url="`/api/events/${ev.id}/delete-impact`"
      :delete-url="`/api/events/${ev.id}`"
    />
    <EuCard
      v-if="ev.promotions.list.length"
      aria-label="Beförderungsvorschläge"
      data-testid="event-promotions"
    >
      <EuCardHead>
        <EuLabel>BEFÖRDERUNGSVORSCHLÄGE · ZUR FREIGABE</EuLabel>
        <span
          v-if="ev.promotions.notApprover"
          class="text-[12px] text-ink-muted"
        >Freigabe nur mit der Funktion „Beförderungen aus AARs freigeben“</span>
      </EuCardHead>
      <PromotionRequestList
        :list="ev.promotions.list"
        @changed="refresh"
      />
    </EuCard>
    <EuCard
      v-if="ev.edits.length && (ev.perms.edit || ev.perms.lead)"
      label="NACHTRÄGLICHE ÄNDERUNGEN"
      data-testid="event-edits"
    >
      <ul class="m-0 flex list-none flex-col gap-2 p-5">
        <li
          v-for="x in ev.edits"
          :key="x.id"
          class="flex flex-wrap gap-x-2.5 text-[13px]"
        >
          <span class="font-mono text-[12px] text-ink-muted">{{ fmtWhen(x.at) }}</span><span class="font-semibold">{{ x.by }}</span><span class="text-ink-soft">{{ x.text }}</span>
        </li>
      </ul>
    </EuCard>

    <!-- Einsatz-Galerie: die drei meistgewählten Bilder, alle im Reiter „04 Bilder“ der Einsatzseite -->
    <EuCard
      v-if="ev.gallery?.total && ev.missionId"
      label="BILDER VOM EINSATZ"
      data-testid="event-gallery"
    >
      <template #aside>
        <NuxtLink
          :to="`/portal/missionen/${ev.missionId}?tab=bilder`"
          class="font-mono text-[12px] text-accent-text no-underline hover:underline"
        >
          Alle {{ ev.gallery.total }} Bilder <EuGlyph name="arrow-right" />
        </NuxtLink>
      </template>
      <div class="grid gap-3 p-4 sm:grid-cols-3">
        <NuxtLink
          v-for="g in ev.gallery.images"
          :key="g.id"
          :to="`/portal/missionen/${ev.missionId}?tab=bilder&bild=${g.id}`"
          class="flex flex-col overflow-hidden rounded-sm border border-line bg-surface-200 text-ink no-underline hover:border-line-strong"
          data-testid="event-gallery-image"
        >
          <img
            :src="g.thumb"
            :alt="g.title || 'Bild ohne Titel'"
            class="block aspect-video w-full object-cover"
            loading="lazy"
          >
          <span class="flex flex-col px-3 py-2">
            <strong class="truncate text-[14px]">{{ g.title || 'Ohne Titel' }}</strong>
            <span class="text-[12px] text-ink-muted">{{ g.by ? `von ${g.by} · ` : '' }}{{ g.votes }} {{ g.votes === 1 ? 'Stimme' : 'Stimmen' }}</span>
          </span>
        </NuxtLink>
      </div>
    </EuCard>

    <!-- Zusammenfassung -->
    <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <EuCard label="ZUSAMMENFASSUNG · HAUPTZEUS">
        <div class="flex flex-col gap-4 p-5">
          <p
            class="m-0 whitespace-pre-line text-[15px] text-ink-soft"
            data-testid="event-summary"
          >
            {{ ev.summary || (ev.hasAar ? 'Keine Zusammenfassung.' : 'Für diesen Einsatz gibt es keinen AAR (aus dem Altbestand übernommen).') }}
          </p>
          <div v-if="ev.timeline.length">
            <EuLabel
              as="p"
              class="m-0 mb-2"
            >
              VERLAUF
            </EuLabel>
            <ol class="m-0 flex list-none flex-col gap-2 border-l border-line-strong pl-4">
              <li
                v-for="(t, i) in ev.timeline"
                :key="i"
                class="flex gap-3 text-[14px]"
              >
                <span class="w-12 shrink-0 font-mono text-[12px] text-accent-text">{{ t.time }}</span><span>{{ t.text }}</span>
              </li>
            </ol>
          </div>
        </div>
      </EuCard>
      <div class="flex flex-col gap-4">
        <EuCard
          v-if="ev.notes.length"
          label="BEFÖRDERUNGEN & HINWEISE"
        >
          <ul class="m-0 flex flex-col gap-1.5 p-5 pl-9 text-[14px]">
            <li
              v-for="(n, i) in ev.notes"
              :key="i"
            >
              {{ n }}
            </li>
          </ul>
        </EuCard>
        <EuCard>
          <div class="grid grid-cols-2 gap-4 p-5">
            <div>
              <div class="font-mono text-[11px] text-ink-dim">
                TEILNEHMER
              </div>
              <div class="font-display text-[28px] font-semibold">
                {{ ev.participantCount }}
              </div>
            </div>
            <div>
              <div class="font-mono text-[11px] text-ink-dim">
                FEEDBACK
              </div>
              <div
                class="font-display text-[28px] font-semibold"
                data-testid="event-fb-count"
              >
                {{ ev.feedback.results ? ev.feedback.results.count : '–' }}
              </div>
            </div>
          </div>
        </EuCard>
      </div>
    </div>

    <!-- Besetzung -->
    <section
      class="flex flex-col gap-4"
      data-testid="event-roster"
    >
      <div class="flex flex-wrap items-baseline gap-3">
        <h2 class="m-0 font-display text-[22px] font-semibold">
          Besetzung
        </h2>
        <span class="flex flex-wrap gap-3 font-mono text-[12px] text-ink-muted">
          <span
            v-for="s in stats"
            :key="s.l"
          ><span class="text-ink">{{ s.v }}</span> {{ s.l }}</span>
        </span>
      </div>
      <div ref="fbBox">
        <PersonFeedbackForm
          v-if="pfb"
          :member-id="pfb.id"
          :name="pfb.name"
          :operation-id="ev.id"
          @done="pfb = null"
          @cancel="pfb = null"
        />
      </div>
      <p
        v-if="!groups.length"
        class="m-0 text-[13px] text-ink-muted"
      >
        Für diesen Einsatz ist keine Besetzung archiviert.
      </p>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
        <EuCard
          v-for="g in groups"
          :key="g.name"
        >
          <template #head>
            <span class="font-display text-[16px] font-semibold">{{ g.name }}</span>
          </template>
          <template #aside>
            <span class="flex items-center gap-2">
              <EuChip
                v-if="g.side"
                size="s"
              >{{ g.side }}</EuChip>
              <span class="font-mono text-[12px] text-ink-soft">{{ g.slots.filter(t => t.filled && !t.absent).length }}/{{ g.slots.length }}</span>
            </span>
          </template>
          <ul class="m-0 grid list-none grid-cols-2 gap-1.5 p-3">
            <li
              v-for="t in g.slots"
              :key="t.id"
              class="flex min-h-14 flex-col gap-0.5 rounded-sm border px-2.5 py-1.5"
              :class="tileCls(t)"
              :title="tileTip(t)"
              :data-testid="`tile-${t.name || t.role}`"
            >
              <span class="flex min-w-0 items-start justify-between gap-1.5">
                <span class="truncate text-[11px] text-ink-muted">{{ t.role }}</span>
                <img
                  v-if="t.filled && t.member?.insignia"
                  :src="t.member.insignia"
                  :alt="t.member.rank"
                  :title="t.member.rank"
                  class="h-5 w-auto max-w-8 shrink-0 object-contain"
                  data-testid="tile-rank"
                >
              </span>
              <span
                v-if="t.filled"
                class="flex min-w-0 items-center gap-1.5"
              >
                <NuxtLink
                  v-if="t.member"
                  :to="`/portal/mitglieder/${t.member.id}`"
                  class="truncate text-[13px] font-semibold text-ink no-underline hover:underline"
                  :class="t.absent ? 'line-through decoration-ink-dim' : ''"
                >{{ t.name }}</NuxtLink>
                <span
                  v-else
                  class="truncate text-[13px] font-semibold"
                >{{ t.name }}</span>
                <svg
                  v-if="t.held"
                  class="size-3 shrink-0 text-gold-text"
                  viewBox="0 0 12 12"
                  fill="currentColor"
                  role="img"
                  aria-label="Stunden zurückgehalten"
                ><title>Stunden zurückgehalten, bis das Feedback abgegeben ist</title><rect
                  x="2"
                  y="1.5"
                  width="3"
                  height="9"
                  rx="0.5"
                /><rect
                  x="7"
                  y="1.5"
                  width="3"
                  height="9"
                  rx="0.5"
                /></svg>
              </span>
              <span
                v-else
                class="text-[12px]"
              >frei</span>
              <span class="flex flex-wrap items-center gap-1">
                <span
                  v-if="t.absent"
                  class="font-mono text-[10px] uppercase"
                  :class="t.absenceStatus === 'unexcused' ? 'text-danger-text' : 'text-ink-muted'"
                >{{ t.absence }}</span>
                <span
                  v-if="t.tag"
                  class="font-mono text-[10px] text-gold-text"
                >{{ t.tag }}</span>
                <button
                  v-if="t.member && !t.absent && t.member.id !== ev.viewerId"
                  type="button"
                  class="ml-auto cursor-pointer border-0 bg-transparent p-0 text-[11px] text-accent-text"
                  :title="`Feedback an ${t.name} geben`"
                  :data-testid="`pfb-${t.name}`"
                  @click="openPfb({ id: t.member.id, name: t.name })"
                >Feedback</button>
              </span>
            </li>
          </ul>
        </EuCard>
      </div>
    </section>

    <EventAbsences
      v-if="ev.hasAar"
      :operation-id="ev.id"
      :rows="ev.absences"
      :can-edit="ev.perms.absences"
      :can-decide="ev.perms.decideOff"
      :members="ev.memberOptions"
      :participants="participantIds"
      @changed="refresh"
    />
  </div>
</template>

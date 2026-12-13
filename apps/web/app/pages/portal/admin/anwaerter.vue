<script setup lang="ts">
/*
 * Adminpanel › Personal › Anwärter (AAR Schritt 7). Je nach Recht:
 * - „Anwärter-Bewertungen prüfen“: offene Bewertungen je Anwärter und Event lesen und „zählt / zählt nicht“ entscheiden
 *   (Akteneintrag BEWERTUNG, Beförderungsvoraussetzung), zuletzt geprüfte Events;
 * - „Mentoren zuweisen“: Mentor je Anwärter;
 * - „Ränge & Beförderungsordnung bearbeiten“: Bogen je Rang (keiner / voll / vereinfacht), Pflicht oder freiwillig,
 *   wer bewerten darf bzw. automatisch angefragt wird, gewertete Events für die Beförderung.
 */
import { CANDIDATE_FORMS, CANDIDATE_REVIEWER_LABELS, CANDIDATE_REVIEWERS, type CandidateReviewerKind } from '@eudef/domain'
import { apiError, fmtDay } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Anwärter · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/candidates', { key: 'admin-candidates' })

const reviewerOptions = CANDIDATE_REVIEWERS.map(k => ({ value: k, label: CANDIDATE_REVIEWER_LABELS[k] }))
const formLabel = (f: string) => CANDIDATE_FORMS.find(x => x.key === f)?.label ?? f

const busy = ref(false)
async function call(url: string, body: Record<string, unknown>, done: string) {
  busy.value = true
  try {
    await $fetch(url, { method: 'POST', body })
    toast.add({ title: done, color: 'success' })
    await refresh()
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    busy.value = false
  }
}

/* Prüfen */
const comments = reactive<Record<string, string>>({})
const keyOf = (g: { aarId: number, candidateId: number }) => `${g.aarId}:${g.candidateId}`
async function decide(g: { aarId: number, candidateId: number, candidate: string }, counts: boolean) {
  const ok = await call('/api/admin/candidates/decide', { aarId: g.aarId, candidateId: g.candidateId, counts, comment: comments[keyOf(g)] ?? '' }, `${g.candidate}: ${counts ? 'zählt' : 'zählt nicht'}`)
  if (ok) delete comments[keyOf(g)]
}
const statusLabel: Record<string, string> = { requested: 'Offen', submitted: 'Abgegeben', declined: 'Abgelehnt' }
const statusVariant: Record<string, 'pending' | 'ok' | 'dim'> = { requested: 'pending', submitted: 'ok', declined: 'dim' }
const showDecided = ref(false)

/* Mentoren */
function setMentor(memberId: number, v: unknown) {
  const mentorId = v === '' || v == null ? null : Number(v)
  return call(`/api/members/${memberId}/mentor`, { mentorId }, mentorId ? 'Mentor zugewiesen' : 'Mentor entfernt')
}

/* Bogen je Rang */
interface RuleEdit { form: 'none' | 'full' | 'simple', optional: boolean, reviewers: CandidateReviewerKind[], required: CandidateReviewerKind[], events: number | null, roles: number[], areas: number[] }
const roleOpts = computed(() => (data.value?.roles ?? []).map(r => ({ value: r.id, label: r.name })))
const areaOpts = computed(() => (data.value?.areas ?? []).map(a => ({ value: a.id, label: `${a.code} · ${a.name}` })))
const rules = reactive<Record<number, RuleEdit>>({})
watch(() => data.value?.ranks, (list) => {
  for (const r of list ?? []) rules[r.id] = { form: r.rule.form, optional: r.rule.optional, reviewers: [...r.rule.reviewers], required: [...r.rule.required], events: r.rule.events, roles: [...r.rule.roles], areas: [...r.rule.areas] }
}, { immediate: true })
const tracks = computed(() => {
  const out: { name: string, ranks: NonNullable<typeof data.value>['ranks'] }[] = []
  for (const r of data.value?.ranks ?? []) {
    let t = out.find(x => x.name === r.track)
    if (!t) out.push(t = { name: r.track, ranks: [] })
    t.ranks.push(r)
  }
  return out
})
const showAllRanks = ref(false)
const shownRanks = (t: (typeof tracks.value)[number]) => (showAllRanks.value ? t.ranks : t.ranks.filter(r => r.rule.form !== 'none'))
const hiddenRanks = computed(() => (data.value?.ranks ?? []).filter(r => r.rule.form === 'none').length)
function saveRule(id: number, name: string) {
  const r = rules[id]!
  return call(`/api/admin/candidates/rank/${id}`, { ...r, required: r.required.filter(k => r.reviewers.includes(k)) }, `Bogen für ${name} gespeichert`)
}
</script>

<template>
  <PortalPage title="Anwärter">
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Nur mit „Anwärter-Bewertungen prüfen“, „Mentoren zuweisen“ oder „Ränge & Beförderungsordnung bearbeiten“.
    </EuCard>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
      data-testid="admin-candidates"
    >
      <p class="m-0 max-w-275 text-[14px] text-ink-soft">
        Anwärter sind Ränge mit einem Bewertungsbogen. Nach Hauptevents und Manövern fragt das Portal die Bewerter aus der
        Regel des Rangs an; bei „freiwillig“ fragt der Anwärter selbst an. Geprüft wird je Event: zählt oder zählt nicht.
        Die Fragen der Bögen stehen unter Missionen › AAR-Fragen im Abschnitt „Anwärter-Bewertung“.
      </p>

      <!-- Offene Prüfungen -->
      <EuCard
        v-if="data.can.decide"
        data-testid="cand-open-list"
      >
        <EuCardHead>
          <EuLabel>ZUR PRÜFUNG</EuLabel>
          <span class="font-mono text-[12px] text-ink-muted">{{ data.open.length }}</span>
        </EuCardHead>
        <p
          v-if="!data.open.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Nichts offen.
        </p>
        <div
          v-for="g in data.open"
          :key="keyOf(g)"
          class="flex flex-col gap-3 border-t border-line px-5 py-4 first-of-type:border-t-0"
          :data-testid="`cand-group-${g.aarId}-${g.candidateId}`"
        >
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span class="text-[16px] font-semibold text-ink">{{ g.candidate }}</span>
            <NuxtLink
              :to="`/portal/einsaetze/${g.operationId}`"
              class="text-[14px] text-ink-soft underline-offset-2 hover:underline"
            >{{ g.title }}</NuxtLink>
            <span class="font-mono text-[12px] text-ink-muted">{{ fmtDay(g.date) }}</span>
            <span
              v-if="g.groupSize"
              class="text-[12px] text-ink-dim"
            >Gruppe mit {{ g.groupSize }} Personen</span>
          </div>
          <div class="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-3">
            <div
              v-for="r in g.reviews"
              :key="r.id"
              class="flex flex-col gap-2 rounded-md border border-line bg-surface-100 px-4 py-3"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[14px] font-semibold text-ink">{{ r.reviewer }}</span>
                <span class="text-[12px] text-ink-muted">{{ r.kind }}</span>
                <EuChip
                  :variant="statusVariant[r.status]"
                  size="s"
                  class="ml-auto"
                >
                  {{ statusLabel[r.status] }}
                </EuChip>
              </div>
              <dl
                v-if="r.answers.length"
                class="m-0 grid grid-cols-[minmax(0,1fr)] gap-1.5"
              >
                <div
                  v-for="(a, ai) in r.answers"
                  :key="ai"
                  class="flex flex-col"
                >
                  <dt class="text-[12px] text-ink-muted">
                    {{ a.label }}
                  </dt>
                  <dd class="m-0 whitespace-pre-line text-[14px] text-ink">
                    {{ a.text }}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
          <div class="flex flex-wrap items-end gap-2">
            <EuInput
              v-model="comments[keyOf(g)]"
              as="textarea"
              rows="2"
              class="min-w-0 max-w-[560px] flex-1"
              placeholder="Kommentar (bei „zählt nicht“ Pflicht); sieht der Anwärter"
              aria-label="Kommentar zur Prüfung"
              :data-testid="`cand-comment-${g.aarId}-${g.candidateId}`"
            />
            <EuButton
              variant="primary"
              :disabled="busy || !g.reviews.some(r => r.status === 'submitted')"
              :data-testid="`cand-counts-${g.aarId}-${g.candidateId}`"
              @click="decide(g, true)"
            >
              Zählt
            </EuButton>
            <EuButton
              variant="danger"
              :disabled="busy"
              :data-testid="`cand-not-${g.aarId}-${g.candidateId}`"
              @click="decide(g, false)"
            >
              Zählt nicht
            </EuButton>
          </div>
        </div>
      </EuCard>

      <!-- Anwärter mit Mentor und Stand -->
      <EuCard data-testid="cand-people">
        <EuCardHead>
          <EuLabel>ANWÄRTER</EuLabel>
          <span class="font-mono text-[12px] text-ink-muted">{{ data.candidates.length }}</span>
        </EuCardHead>
        <p
          v-if="!data.candidates.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Niemand ist in einem Rang mit Bewertungsbogen.
        </p>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table class="w-full min-w-[640px] border-collapse text-[14px]">
            <thead>
              <tr class="text-left font-mono text-[11px] uppercase tracking-[.1em] text-ink-muted">
                <th class="px-5 py-2.5 font-medium">
                  Name
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Rang
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Bogen
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Mentor
                </th>
                <th class="px-5 py-2.5 text-right font-medium">
                  Gewertete Events
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="c in data.candidates"
                :key="c.id"
                class="border-t border-line"
                :data-testid="`cand-person-${c.id}`"
              >
                <td class="px-5 py-2.5">
                  <NuxtLink
                    :to="`/portal/mitglieder/${c.id}`"
                    class="text-ink underline-offset-2 hover:underline"
                  >
                    {{ c.name }}
                  </NuxtLink>
                </td>
                <td class="px-3 py-2.5 text-ink-soft">
                  {{ c.rank }}
                </td>
                <td class="px-3 py-2.5 text-ink-soft">
                  {{ formLabel(c.form) }}<span
                    v-if="c.optional"
                    class="text-ink-dim"
                  > · freiwillig</span>
                </td>
                <td class="px-3 py-2">
                  <EuInput
                    v-if="data.can.mentor"
                    :model-value="c.mentorId ?? ''"
                    as="select"
                    class="max-w-[220px]"
                    :aria-label="`Mentor von ${c.name}`"
                    :data-testid="`cand-mentor-${c.id}`"
                    :disabled="busy"
                    @update:model-value="v => setMentor(c.id, v)"
                  >
                    <option value="">
                      Kein Mentor
                    </option>
                    <option
                      v-for="m in data.members.filter(x => x.id !== c.id)"
                      :key="m.id"
                      :value="m.id"
                    >
                      {{ m.callsign }}
                    </option>
                  </EuInput>
                  <span
                    v-else
                    class="text-ink-soft"
                  >{{ c.mentor ?? '—' }}</span>
                </td>
                <td
                  class="px-5 py-2.5 text-right font-mono text-ink"
                  :data-testid="`cand-counted-${c.id}`"
                >
                  {{ c.counted }}<span class="text-ink-muted"> / {{ c.need ?? '–' }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>

      <!-- Bogen je Rang -->
      <EuCard
        v-if="data.can.ranksEdit"
        data-testid="cand-rules"
      >
        <EuCardHead>
          <EuLabel>BOGEN JE RANG</EuLabel>
          <EuButton
            v-if="hiddenRanks"
            size="s"
            variant="ghost"
            data-testid="cand-rules-all"
            @click="showAllRanks = !showAllRanks"
          >
            {{ showAllRanks ? 'Nur Ränge mit Bogen' : `Alle Ränge zeigen (+${hiddenRanks})` }}
          </EuButton>
        </EuCardHead>
        <template
          v-for="t in tracks"
          :key="t.name"
        >
          <div
            v-if="shownRanks(t).length"
            class="flex flex-col gap-3 border-t border-line px-5 py-4 first-of-type:border-t-0"
          >
            <span class="font-mono text-[11px] uppercase tracking-[.14em] text-ink-muted">{{ t.name }}</span>
            <div
              v-for="r in shownRanks(t)"
              :key="r.id"
              class="grid grid-cols-[minmax(0,1fr)] gap-3 rounded-md border border-line bg-surface-100 px-4 py-3 md:grid-cols-[160px_minmax(0,1fr)]"
              :data-testid="`cand-rule-${r.id}`"
            >
              <div class="flex flex-col gap-2">
                <span class="text-[15px] font-semibold text-ink">{{ r.name }}</span>
                <EuInput
                  v-model="rules[r.id]!.form"
                  as="select"
                  :aria-label="`Bogen für ${r.name}`"
                  :data-testid="`cand-rule-form-${r.id}`"
                >
                  <option
                    v-for="f in CANDIDATE_FORMS"
                    :key="f.key"
                    :value="f.key"
                  >
                    {{ f.label }}
                  </option>
                </EuInput>
              </div>
              <div
                v-if="rules[r.id]!.form !== 'none'"
                class="flex flex-col gap-3"
              >
                <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
                  <EuCheckLabel
                    v-model="rules[r.id]!.optional"
                    :data-testid="`cand-rule-optional-${r.id}`"
                  >
                    Freiwillig (nur auf Anfrage des Anwärters)
                  </EuCheckLabel>
                  <label class="inline-flex items-center gap-2 text-[13px] text-ink-soft">
                    Gewertete Events für die Beförderung
                    <EuInput
                      :value="rules[r.id]!.events ?? ''"
                      type="number"
                      min="0"
                      max="100"
                      class="w-20"
                      :data-testid="`cand-rule-events-${r.id}`"
                      @change="(e: Event) => { const v = (e.target as HTMLInputElement).value; rules[r.id]!.events = v === '' || v === '0' ? null : Number(v) }"
                    />
                  </label>
                </div>
                <EuChipSelect
                  v-model="rules[r.id]!.reviewers"
                  label="Wer bewerten darf"
                  :options="reviewerOptions"
                  add="Bewerter hinzufügen"
                  empty="Niemand"
                  :testid="`cand-rule-reviewers-${r.id}`"
                />
                <EuChipSelect
                  v-if="!rules[r.id]!.optional"
                  v-model="rules[r.id]!.required"
                  label="Nach dem AAR automatisch angefragt"
                  :options="reviewerOptions.filter(o => rules[r.id]!.reviewers.includes(o.value) && o.value !== 'participant')"
                  add="Anfrage hinzufügen"
                  empty="Niemand (dann fragt der Anwärter selbst an)"
                  :testid="`cand-rule-required-${r.id}`"
                />
                <div class="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-3">
                  <EuChipSelect
                    v-model="rules[r.id]!.roles"
                    label="Nur wenn gespielt als Rolle"
                    :options="roleOpts"
                    add="Rolle hinzufügen"
                    empty="Jede Rolle"
                    :testid="`cand-rule-roles-${r.id}`"
                  />
                  <EuChipSelect
                    v-model="rules[r.id]!.areas"
                    label="… oder als Rolle im Bereich"
                    :options="areaOpts"
                    add="Bereich hinzufügen"
                    empty="Jeder Bereich"
                    :testid="`cand-rule-areas-${r.id}`"
                  />
                </div>
                <p
                  v-if="rules[r.id]!.roles.length || rules[r.id]!.areas.length"
                  class="m-0 text-[12px] text-ink-muted"
                >
                  Bewertet wird nur, wer im Event einen passenden Slot gespielt hat. Als Zeus gibt es keine Bewertung.
                </p>
              </div>
              <div class="flex justify-end md:col-span-2">
                <EuButton
                  size="s"
                  :disabled="busy"
                  :data-testid="`cand-rule-save-${r.id}`"
                  @click="saveRule(r.id, r.name)"
                >
                  Speichern
                </EuButton>
              </div>
            </div>
          </div>
        </template>
      </EuCard>

      <!-- Zuletzt geprüft -->
      <EuCard
        v-if="data.can.decide && data.decided.length"
        data-testid="cand-decided"
      >
        <EuCardHead>
          <EuLabel>ZULETZT GEPRÜFT</EuLabel>
          <EuButton
            size="s"
            variant="ghost"
            :aria-expanded="showDecided"
            @click="showDecided = !showDecided"
          >
            {{ showDecided ? 'Einklappen' : `Zeigen (${data.decided.length})` }}
          </EuButton>
        </EuCardHead>
        <ul
          v-if="showDecided"
          class="m-0 flex list-none flex-col p-0"
        >
          <li
            v-for="g in data.decided"
            :key="keyOf(g)"
            class="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line px-5 py-2.5 text-[14px] first:border-t-0"
          >
            <span class="text-ink">{{ g.candidate }}</span>
            <NuxtLink
              :to="`/portal/einsaetze/${g.operationId}`"
              class="text-ink-soft underline-offset-2 hover:underline"
            >{{ g.title }}</NuxtLink>
            <span class="font-mono text-[12px] text-ink-muted">{{ fmtDay(g.date) }}</span>
            <EuChip
              :variant="g.verdict.counts ? 'ok' : 'danger'"
              size="s"
            >
              {{ g.verdict.counts ? 'Zählt' : 'Zählt nicht' }}
            </EuChip>
            <span class="text-[12px] text-ink-dim">{{ g.verdict.by }}</span>
            <span
              v-if="g.verdict.comment"
              class="basis-full text-[13px] text-ink-muted"
            >{{ g.verdict.comment }}</span>
          </li>
        </ul>
      </EuCard>
    </div>
  </PortalPage>
</template>

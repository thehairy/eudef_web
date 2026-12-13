<script setup lang="ts">
/*
 * AAR Schritt 7: Anwärter-Bewertung im AAR eines Events. Bewerter sehen je angefragtem Anwärter den Bogen (voll oder
 * vereinfacht, Fragen aus dem Katalog, Abschnitt „Anwärter-Bewertung“) und können ablehnen. Anwärter sehen, wer
 * angefragt ist, und fragen weitere erlaubte Bewerter selbst an (bei „freiwillig“ der einzige Weg).
 */
import { type AarAnswer, type AarQuestionType, visibleQuestions } from '@eudef/domain'
import { apiError } from '~/utils/format'
import type { FormQuestion } from './FeedbackForm.vue'

interface Q { id: number, key: string | null, label: string, hint: string, type: AarQuestionType, required: boolean, options: string[], ifAnswer: { questionId: number, values: (number | string)[] } | null }
interface Review { id: number, candidate: string, kind: string, status: 'requested' | 'submitted' | 'declined', groupSize: number | null, locked: boolean, form: Q[], answers: AarAnswer[] }
interface Own {
  form: 'none' | 'full' | 'simple'
  optional: boolean
  reviews: { id: number, reviewer: string, kind: string, status: 'requested' | 'submitted' | 'declined' }[]
  canRequest: { id: number, name: string, kind: string }[]
  verdict: { counts: boolean, comment: string } | null
  /** Rolle passte nicht zur Regel des Rangs: Grund statt Anfrage */
  notPlayed: string | null
}
const props = defineProps<{ data: { aarId: number, toReview: Review[], own: Own | null } }>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()
const route = useRoute()

type Entry = { value: number | null, text: string, memberId: number | '' }
const entries = reactive<Record<number, Record<number, Entry>>>({})
function fill(r: Review) {
  const m: Record<number, Entry> = {}
  for (const q of r.form) m[q.id] = { value: null, text: '', memberId: '' }
  for (const a of r.answers) if (m[a.questionId]) Object.assign(m[a.questionId]!, { value: a.value, text: a.text ?? '' })
  entries[r.id] = m
}
watch(() => props.data.toReview, list => list.forEach(fill), { immediate: true })

/* Vom Dashboard bzw. aus der Benachrichtigung (?anwaerter=1): die erste offene Bewertung gleich aufklappen */
const firstOpen = props.data.toReview.find(r => r.status === 'requested' && !r.locked)
const open = ref<number | null>(route.query.anwaerter === '1' && firstOpen ? firstOpen.id : null)
const box = ref<HTMLElement | null>(null)
onMounted(() => {
  if (route.query.anwaerter === '1') box.value?.scrollIntoView({ block: 'start' })
})

const asForm = (q: Q): FormQuestion => ({ ...q, section: 'candidate', target: 'none', targets: [{ id: null, name: '' }] })
function visibleOf(r: Review) {
  const e = entries[r.id] ?? {}
  return visibleQuestions(r.form.map(q => ({ id: q.id, conditions: { ifAnswer: q.ifAnswer }, q })), ({ q }) => {
    const c = q.ifAnswer!
    const parent = r.form.find(x => x.id === c.questionId)!
    const v = parent.type === 'choice' ? e[parent.id]?.text : e[parent.id]?.value
    return v != null && v !== '' && c.values.includes(v)
  })
}
function shown(r: Review) {
  const vis = visibleOf(r)
  return r.form.filter(q => vis.has(q.id))
}
const answered = (q: Q, e?: Entry) => !!e && (q.type === 'text' || q.type === 'choice' ? !!e.text.trim() : e.value != null)
const missingOf = (r: Review) => shown(r).filter(q => q.required && !answered(q, entries[r.id]?.[q.id])).map(q => q.label)

const statusLabel = { requested: 'Offen', submitted: 'Abgegeben', declined: 'Abgelehnt' } as const
const statusVariant = { requested: 'pending', submitted: 'ok', declined: 'dim' } as const
const formLabel = { none: '', full: 'voller Bogen', simple: 'vereinfachter Bogen' } as const

const msg = ref<Record<number, string>>({})
const busy = ref(false)
async function submit(r: Review) {
  const missing = missingOf(r)
  if (missing.length) {
    msg.value[r.id] = `Bitte noch ausfüllen: ${missing.join(', ')}.`
    return
  }
  msg.value[r.id] = ''
  const vis = visibleOf(r)
  const answers = r.form.filter(q => vis.has(q.id)).flatMap((q) => {
    const e = entries[r.id]![q.id]!
    if (e.value == null && !e.text.trim()) return []
    return [{ questionId: q.id, value: e.value, text: e.text }]
  })
  busy.value = true
  try {
    await $fetch(`/api/aar/candidates/reviews/${r.id}`, { method: 'POST', body: { answers } })
    toast.add({ title: `Bewertung für ${r.candidate} gespeichert`, color: 'success' })
    open.value = null
    emit('saved')
  }
  catch (e) {
    msg.value[r.id] = apiError(e).message
  }
  finally {
    busy.value = false
  }
}
async function decline(r: Review) {
  busy.value = true
  try {
    await $fetch(`/api/aar/candidates/reviews/${r.id}/decline`, { method: 'POST' })
    toast.add({ title: 'Anfrage abgelehnt', color: 'success' })
    open.value = null
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const pick = ref<number | ''>('')
async function request() {
  if (pick.value === '') return
  busy.value = true
  try {
    await $fetch('/api/aar/candidates/request', { method: 'POST', body: { aarId: props.data.aarId, reviewerId: pick.value } })
    toast.add({ title: 'Bewertung angefragt', color: 'success' })
    pick.value = ''
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const hintOpen = ref<number | null>(null)
</script>

<template>
  <section
    ref="box"
    class="rounded-md border border-gold-line bg-surface-200"
    data-testid="candidate-reviews"
  >
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5">
      <EuLabel class="text-gold-text">
        ANWÄRTER-BEWERTUNG
      </EuLabel>
      <span class="text-[13px] text-ink-soft">
        <template v-if="data.toReview.some(r => r.status === 'requested' && !r.locked)">Du bist als Bewerter angefragt. Die Bewertung sehen nur Prüfende und der Mentor.</template>
        <template v-else-if="data.toReview.length">Deine Bewertungen zu diesem Event.</template>
        <template v-else>Dein Stand als Anwärter bei diesem Event.</template>
      </span>
    </div>

    <div class="flex flex-col gap-3 p-5">
      <!-- Bögen für die ansehende Person -->
      <div
        v-for="r in data.toReview"
        :key="r.id"
        class="rounded-md border border-line bg-surface-100"
        :data-testid="`cand-review-${r.id}`"
      >
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
          <span class="text-[15px] font-semibold text-ink">{{ r.candidate }}</span>
          <span class="text-[12px] text-ink-muted">{{ r.kind }}<template v-if="r.groupSize"> · Gruppe mit {{ r.groupSize }} Personen</template></span>
          <EuChip
            :variant="statusVariant[r.status]"
            size="s"
            :data-testid="`cand-review-status-${r.id}`"
          >
            {{ r.locked ? 'Geprüft' : statusLabel[r.status] }}
          </EuChip>
          <span class="ml-auto flex gap-2">
            <EuButton
              v-if="r.status === 'requested' && !r.locked && open !== r.id"
              size="s"
              variant="ghost"
              :disabled="busy"
              :data-testid="`cand-decline-${r.id}`"
              @click="decline(r)"
            >
              Ablehnen
            </EuButton>
            <EuButton
              v-if="!r.locked"
              size="s"
              :variant="open === r.id ? 'ghost' : r.status === 'requested' ? 'primary' : 'secondary'"
              :aria-expanded="open === r.id"
              :data-testid="`cand-open-${r.id}`"
              @click="open = open === r.id ? null : r.id"
            >
              {{ open === r.id ? 'Einklappen' : r.status === 'submitted' ? 'Bearbeiten' : 'Bewerten' }}
            </EuButton>
          </span>
        </div>
        <div
          v-if="open === r.id"
          class="flex flex-col gap-5 border-t border-line px-4 py-4"
        >
          <div
            v-for="q in shown(r)"
            :key="q.id"
            class="flex flex-col gap-2"
            :data-testid="`cand-q-${q.key ?? q.id}`"
          >
            <div class="flex flex-wrap items-center gap-2 text-[14px] text-ink">
              <span>{{ q.label }}</span>
              <span
                v-if="!q.required"
                class="text-[12px] text-ink-dim"
              >(optional)</span>
              <button
                v-if="q.hint"
                type="button"
                class="inline-flex size-5 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-transparent font-mono text-[11px] text-ink-muted hover:text-ink"
                :aria-expanded="hintOpen === q.id"
                :aria-label="`Hinweis zu ${q.label}`"
                @click="hintOpen = hintOpen === q.id ? null : q.id"
              >
                i
              </button>
            </div>
            <p
              v-if="q.hint && hintOpen === q.id"
              class="m-0 max-w-[720px] rounded-md bg-surface-200 px-3 py-2 text-[13px] text-ink-muted"
            >
              {{ q.hint }}
            </p>
            <div :class="q.type === 'text' ? 'flex w-full max-w-[720px] flex-col' : ''">
              <EventFeedbackField
                :q="asForm(q)"
                :entry="entries[r.id]![q.id]!"
                :label="`${q.label} ${r.candidate}`"
                :testid="`cand-${q.key ?? q.id}`"
                :others="[]"
                @set="p => Object.assign(entries[r.id]![q.id]!, p)"
              />
            </div>
          </div>
          <p
            v-if="msg[r.id]"
            class="m-0 text-[13px] text-danger-text"
            role="alert"
          >
            {{ msg[r.id] }}
          </p>
          <div class="flex flex-wrap gap-2">
            <EuButton
              variant="primary"
              :disabled="busy"
              :data-testid="`cand-submit-${r.id}`"
              @click="submit(r)"
            >
              {{ r.status === 'submitted' ? 'Änderung speichern' : 'Bewertung abgeben' }}
            </EuButton>
            <EuButton
              v-if="r.status === 'requested'"
              variant="ghost"
              :disabled="busy"
              @click="decline(r)"
            >
              Ablehnen
            </EuButton>
          </div>
        </div>
      </div>

      <!-- Eigener Stand als Anwärter -->
      <div
        v-if="data.own"
        class="flex flex-col gap-3 rounded-md border border-line bg-surface-100 px-4 py-3.5"
        data-testid="cand-own"
      >
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span class="text-[15px] font-semibold text-ink">Deine Bewertung als Anwärter</span>
          <span class="text-[12px] text-ink-muted">{{ formLabel[data.own.form] }} · {{ data.own.optional ? 'freiwillig: du fragst selbst an' : 'Pflicht' }}</span>
          <EuChip
            v-if="data.own.verdict"
            :variant="data.own.verdict.counts ? 'ok' : 'danger'"
            size="s"
            class="ml-auto"
            data-testid="cand-own-verdict"
          >
            {{ data.own.verdict.counts ? 'Zählt' : 'Zählt nicht' }}
          </EuChip>
        </div>
        <p
          v-if="data.own.verdict?.comment"
          class="m-0 text-[13px] text-ink-soft"
        >
          {{ data.own.verdict.comment }}
        </p>
        <ul
          v-if="data.own.reviews.length"
          class="m-0 flex list-none flex-col gap-1.5 p-0"
        >
          <li
            v-for="x in data.own.reviews"
            :key="x.id"
            class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]"
          >
            <span class="text-ink">{{ x.reviewer }}</span>
            <span class="text-[12px] text-ink-muted">{{ x.kind }}</span>
            <EuChip
              :variant="statusVariant[x.status]"
              size="s"
            >
              {{ statusLabel[x.status] }}
            </EuChip>
          </li>
        </ul>
        <p
          v-else-if="!data.own.notPlayed"
          class="m-0 text-[13px] text-ink-muted"
        >
          Noch niemand angefragt.
        </p>
        <p
          v-if="data.own.notPlayed"
          class="m-0 text-[13px] text-ink-muted"
          data-testid="cand-own-not-played"
        >
          {{ data.own.notPlayed }}
        </p>
        <div
          v-if="!data.own.verdict && data.own.canRequest.length"
          class="flex flex-wrap items-center gap-2"
        >
          <EuInput
            v-model="pick"
            as="select"
            class="max-w-[320px]"
            aria-label="Bewerter anfragen"
            data-testid="cand-request-pick"
          >
            <option value="">
              Bewerter wählen …
            </option>
            <option
              v-for="c in data.own.canRequest"
              :key="c.id"
              :value="c.id"
            >
              {{ c.name }} · {{ c.kind }}
            </option>
          </EuInput>
          <EuButton
            size="s"
            :disabled="busy || pick === ''"
            data-testid="cand-request"
            @click="request"
          >
            Bewertung anfragen
          </EuButton>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/*
 * Feedbackbogen nach dem AAR (FB-01 bis FB-05): Die Fragen kommen aus dem AAR-Fragenkatalog (Adminpanel › Missionen ›
 * AAR-Fragen) und hängen von Eventart, Zeus/Teilnehmer, Rolle oder Bereich ab. Folgefragen erscheinen erst, wenn die
 * Frage davor passend beantwortet ist. Bis zur Abgabe wird die Einsatzzeit zurückgehalten; der Bogen ist 7 Tage lang
 * bis 23:59 Uhr bearbeitbar. Ein unfertiger Bogen bleibt im Browser gespeichert.
 */
import { AAR_SECTIONS, type AarAnswer, type AarQuestionType, type AarSection, fmtHours } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

export interface FormQuestion {
  id: number
  key: string | null
  section: AarSection
  label: string
  hint: string
  type: AarQuestionType
  required: boolean
  options: string[]
  ifAnswer: { questionId: number, values: (number | string)[] } | null
  targets: { id: number | null, name: string }[]
}
export interface MyFeedback {
  at: string | Date
  editedAt: string | Date | null
  answers: AarAnswer[]
}
const props = defineProps<{
  operationId: number
  form: FormQuestion[]
  submitted: MyFeedback | null
  editable: boolean
  editUntil: string | Date
  /** Pflicht (Zeit hängt daran); sonst freiwillig, aber mit Pflichtangaben */
  required?: boolean
  /** Zeitstaffel: laufende Stufe, solange der Bogen offen ist */
  tier?: { percent: number, until: string | Date | null, next: number | null } | null
  /** Zeitstaffel: bei der Abgabe festgeschriebener Anteil */
  myPercent?: number | null
  heldHours: number
  offDutyOff: boolean
  others: { id: number, callsign: string }[]
}>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()

/* Eingaben je Frage und Ziel: Schlüssel „Frage:Ziel“ */
type Entry = { value: number | null, text: string, memberId: number | '' }
const keyOf = (q: number, t: number | null) => `${q}:${t ?? ''}`
/** Frage je Person (z. B. jeder Zeus) mit kurzer Antwort */
const perTarget = (q: FormQuestion) => q.type !== 'text' && q.type !== 'person' && q.targets.some(t => t.id != null)
type Target = FormQuestion['targets'][number]
interface Cell { key: string, q: FormQuestion, targets: Target[], sub: string, first: boolean }
/** Raster: Fragen je Person (z. B. jeder Zeus) werden je Person eine eigene Zelle „Zeus · Name“, bündig mit den übrigen */
function cellsOf(qs: FormQuestion[]): Cell[] {
  return qs.flatMap(q => perTarget(q)
    ? q.targets.map((t, i) => ({ key: `${q.id}:${t.id}`, q, targets: [t], sub: t.name, first: i === 0 }))
    : [{ key: String(q.id), q, targets: q.targets, sub: '', first: true }])
}
const blankEntry = (): Entry => ({ value: null, text: '', memberId: '' })
const fx = reactive<Record<string, Entry>>({})
const draftKey = computed(() => `eudef-aar-feedback-${props.operationId}`)

function fill(answers: readonly AarAnswer[]) {
  for (const k of Object.keys(fx)) delete fx[k]
  for (const q of props.form) for (const t of q.targets) fx[keyOf(q.id, t.id)] = blankEntry()
  for (const a of answers) {
    const e = fx[keyOf(a.questionId, a.targetId)]
    if (e) Object.assign(e, { value: a.value, text: a.text ?? '', memberId: a.memberId ?? '' })
  }
}
function load() {
  if (props.submitted) return fill(props.submitted.answers)
  fill([])
  if (!import.meta.client) return
  try {
    const raw = localStorage.getItem(draftKey.value)
    if (raw) fill(JSON.parse(raw) as AarAnswer[])
  }
  catch {
    /* Entwurf unlesbar: leer anfangen */
  }
}
/* Standardmäßig eingeklappt: erst die Infos zum Event, der Bogen öffnet sich per Knopf
   (vom Dashboard „Feedback geben“ mit ?feedback=1 direkt offen) */
const route = useRoute()
const open = ref(!props.submitted && route.query.feedback === '1')
const box = ref<HTMLElement | null>(null)
const msg = ref('')
load()
onMounted(() => {
  if (!props.submitted) load()
  if (open.value) box.value?.scrollIntoView({ block: 'start' })
})
watch(() => [props.submitted, props.form], () => load())
watch(() => props.submitted, () => {
  open.value = false
})

function answers(): AarAnswer[] {
  const out: AarAnswer[] = []
  for (const q of props.form) {
    for (const t of q.targets) {
      const e = fx[keyOf(q.id, t.id)]
      if (!e) continue
      if (e.value == null && !e.text.trim() && e.memberId === '') continue
      out.push({ questionId: q.id, targetId: t.id, value: e.value, text: e.text, memberId: e.memberId === '' ? null : Number(e.memberId) })
    }
  }
  return out
}

/* Unfertigen Bogen im Browser merken (nur vor der ersten Abgabe) */
watch(fx, () => {
  if (props.submitted || !import.meta.client) return
  try {
    localStorage.setItem(draftKey.value, JSON.stringify(answers()))
  }
  catch {
    /* Speicher voll oder gesperrt: ohne Entwurf weiter */
  }
}, { deep: true })

/* Sichtbarkeit von Folgefragen (dieselbe Regel wie auf dem Server) */
const visible = computed(() => {
  const ids = new Set<number>()
  for (const q of props.form) {
    const c = q.ifAnswer
    if (!c) {
      ids.add(q.id)
      continue
    }
    const parent = props.form.find(x => x.id === c.questionId)
    if (!parent) {
      ids.add(q.id)
      continue
    }
    if (!ids.has(parent.id)) continue
    const e = fx[keyOf(parent.id, null)]
    const v = parent.type === 'choice' ? e?.text : e?.value
    if (v != null && v !== '' && c.values.includes(v)) ids.add(q.id)
  }
  return ids
})

const sections = computed(() => AAR_SECTIONS
  .map(s => ({ ...s, questions: props.form.filter(q => q.section === s.key && visible.value.has(q.id)) }))
  .filter(s => s.questions.length))

const answered = (q: FormQuestion, t: { id: number | null }) => {
  const e = fx[keyOf(q.id, t.id)]
  if (!e) return false
  if (q.type === 'text' || q.type === 'choice') return !!e.text.trim()
  if (q.type === 'person') return e.memberId !== ''
  return e.value != null
}
const missing = computed(() => props.form
  .filter(q => q.required && visible.value.has(q.id))
  .flatMap(q => q.targets.filter(t => !answered(q, t)).map(t => (t.id != null ? `${q.label} · ${t.name}` : q.label))))
const requiredCount = computed(() => props.form.filter(q => q.required && visible.value.has(q.id)).reduce((n, q) => n + q.targets.length, 0))

const hintOpen = ref<number | null>(null)
const tid = (q: FormQuestion, t: { id: number | null }) => `fb-${q.key ?? `q${q.id}`}${t.id != null ? `-${t.id}` : ''}`

const busy = ref(false)
async function submit() {
  if (missing.value.length) {
    msg.value = `Bitte noch ausfüllen: ${missing.value.join(', ')}.`
    return
  }
  msg.value = ''
  busy.value = true
  try {
    await $fetch(`/api/events/${props.operationId}/feedback`, { method: 'POST', body: { answers: answers() } })
    if (import.meta.client) localStorage.removeItem(draftKey.value)
    toast.add({ title: props.submitted ? 'Feedback geändert' : (props.heldHours ? `Danke! ${fmtHours(props.heldHours)} gutgeschrieben.` : 'Danke für dein Feedback!'), color: 'success' })
    emit('saved')
  }
  catch (e) {
    msg.value = apiError(e).message
  }
  finally {
    busy.value = false
  }
}
function cancel() {
  load()
  open.value = false
}
</script>

<template>
  <!-- Abgegeben -->
  <EuCard
    v-if="submitted && !open"
    data-testid="feedback-done"
  >
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
      <span class="text-[14px] text-ink-soft">✓ Feedback abgegeben am {{ fmtWhen(submitted.at) }}<span
        v-if="submitted.editedAt"
        class="text-ink-dim"
      > · bearbeitet {{ fmtWhen(submitted.editedAt) }}</span></span>
      <span class="text-[12px] text-ink-dim">{{ editable ? `Bearbeitbar bis ${fmtWhen(editUntil)}.` : 'Die Frist zum Bearbeiten ist abgelaufen.' }}</span>
      <EuButton
        v-if="editable"
        size="s"
        class="ml-auto"
        data-testid="feedback-edit"
        @click="open = true"
      >
        Feedback bearbeiten
      </EuButton>
    </div>
  </EuCard>

  <!-- Bogen -->
  <section
    v-else
    ref="box"
    class="rounded-md border border-gold-line bg-surface-200"
    data-testid="feedback-form"
  >
    <div
      class="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5"
      :class="open && 'border-b border-line'"
    >
      <EuLabel class="text-gold-text">
        {{ submitted ? 'FEEDBACK BEARBEITEN' : required === false ? 'FEEDBACK · FREIWILLIG' : 'FEEDBACK AUSSTEHEND' }}
      </EuLabel>
      <span
        class="text-[13px] text-ink-soft"
        data-testid="feedback-status"
      >
        <template v-if="submitted">Änderungen sind bis {{ fmtWhen(editUntil) }} möglich.<template v-if="myPercent != null"> Gutgeschrieben: {{ myPercent }} % deiner Zeit.</template></template>
        <template v-else-if="tier?.until">Gib bis <strong class="text-ink">{{ fmtWhen(tier.until) }}</strong> ab, dann bekommst du {{ tier.percent }} %<template v-if="heldHours"> ({{ fmtHours(heldHours) }})</template>, danach {{ tier.next ?? 0 }} %. Bis dahin wird deine Zeit zurückgehalten – {{ requiredCount }} Pflichtangaben.</template>
        <template v-else-if="required === false">Freiwillig – deine Zeit bekommst du so oder so. Wenn du ausfüllst: {{ requiredCount }} Pflichtangaben.</template>
        <template v-else>{{ requiredCount }} Pflichtangaben.</template>
        <template v-if="offDutyOff"> Offduty: Es werden keine Zeiten gutgeschrieben.</template>
      </span>
      <EuButton
        v-if="submitted"
        size="s"
        variant="ghost"
        class="ml-auto"
        @click="cancel"
      >
        Abbrechen
      </EuButton>
      <EuButton
        v-else
        size="s"
        :variant="open ? 'ghost' : 'primary'"
        class="ml-auto"
        :aria-expanded="open"
        data-testid="feedback-open"
        @click="open = !open"
      >
        {{ open ? 'Einklappen' : 'Feedback ausfüllen' }}
      </EuButton>
    </div>
    <div
      v-if="open"
      class="flex flex-col gap-6 p-5"
    >
      <p
        v-if="!form.length"
        class="m-0 text-[13px] text-ink-muted"
      >
        Für dich gibt es bei diesem Event keine Fragen. Gib den Bogen trotzdem ab, damit deine Zeit gutgeschrieben wird.
      </p>
      <div
        v-for="s in sections"
        :key="s.key"
        class="flex flex-col gap-4"
        :data-testid="`fb-section-${s.key}`"
      >
        <EuLabel
          as="h3"
          class="m-0 border-b border-line pb-1.5"
        >
          {{ s.label.toUpperCase() }}
        </EuLabel>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-8 gap-y-5">
          <div
            v-for="{ key, q, targets, sub, first } in cellsOf(s.questions)"
            :key="key"
            class="flex flex-col gap-2"
            :class="q.type === 'text' || q.type === 'person' || q.hint && hintOpen === q.id ? 'col-span-full' : ''"
            :data-testid="first ? `fb-q-${q.key ?? q.id}` : undefined"
          >
            <div class="flex flex-wrap items-center gap-2 text-[14px] text-ink">
              <span>{{ q.label }}<span
                v-if="sub"
                class="text-ink-muted"
              > · {{ sub }}</span></span>
              <span
                v-if="!q.required"
                class="text-[12px] text-ink-dim"
              >(optional)</span>
              <button
                v-if="q.hint && first"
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
              class="m-0 max-w-[720px] rounded-md bg-surface-100 px-3 py-2 text-[13px] text-ink-muted"
            >
              {{ q.hint }}
            </p>
            <div class="flex flex-wrap gap-x-8 gap-y-3">
              <div
                v-for="t in targets"
                :key="t.id ?? 0"
                class="flex flex-col gap-1.5"
                :class="q.type === 'text' ? 'w-full max-w-[720px]' : q.type === 'person' ? 'w-full' : ''"
              >
                <!-- Skala 1–5 -->
                <span
                  v-if="q.type === 'scale'"
                  class="flex gap-1.5"
                  role="group"
                  :aria-label="t.id != null ? `${q.label} ${t.name}` : q.label"
                >
                  <EuButton
                    v-for="n in 5"
                    :key="n"
                    size="icon"
                    :aria-pressed="fx[keyOf(q.id, t.id)]?.value === n"
                    :data-testid="`${tid(q, t)}-${n}`"
                    @click="fx[keyOf(q.id, t.id)]!.value = n"
                  >
                    {{ n }}
                  </EuButton>
                </span>

                <!-- Ja / Nein -->
                <span
                  v-else-if="q.type === 'yesno'"
                  class="flex gap-1.5"
                  role="group"
                  :aria-label="q.label"
                >
                  <EuButton
                    v-for="[v, l] in ([[1, 'Ja'], [0, 'Nein']] as const)"
                    :key="v"
                    size="s"
                    :aria-pressed="fx[keyOf(q.id, t.id)]?.value === v"
                    :data-testid="`${tid(q, t)}-${v ? 'ja' : 'nein'}`"
                    @click="fx[keyOf(q.id, t.id)]!.value = v"
                  >
                    {{ l }}
                  </EuButton>
                </span>

                <!-- Auswahl -->
                <EuInput
                  v-else-if="q.type === 'choice'"
                  v-model="fx[keyOf(q.id, t.id)]!.text"
                  as="select"
                  class="max-w-[360px]"
                  :aria-label="q.label"
                  :data-testid="tid(q, t)"
                >
                  <option value="">
                    —
                  </option>
                  <option
                    v-for="o in q.options"
                    :key="o"
                    :value="o"
                  >
                    {{ o }}
                  </option>
                </EuInput>

                <!-- Prozent -->
                <span
                  v-else-if="q.type === 'percent'"
                  class="flex items-center gap-2"
                >
                  <EuInput
                    :value="fx[keyOf(q.id, t.id)]?.value ?? ''"
                    type="number"
                    min="0"
                    max="100"
                    step="5"
                    class="w-24"
                    :aria-label="q.label"
                    :data-testid="tid(q, t)"
                    @change="(e: Event) => { const v = (e.target as HTMLInputElement).value; fx[keyOf(q.id, t.id)]!.value = v === '' ? null : Math.max(0, Math.min(100, Math.round(Number(v)))) }"
                  />
                  <span class="text-[14px] text-ink-muted">%</span>
                </span>

                <!-- Freitext -->
                <EuInput
                  v-else-if="q.type === 'text'"
                  v-model="fx[keyOf(q.id, t.id)]!.text"
                  as="textarea"
                  rows="2"
                  :aria-label="q.label"
                  :data-testid="tid(q, t)"
                />

                <!-- Person + Begründung -->
                <div
                  v-else-if="q.type === 'person'"
                  class="flex flex-col gap-2"
                >
                  <EuInput
                    v-model="fx[keyOf(q.id, t.id)]!.memberId"
                    as="select"
                    :aria-label="q.label"
                    :data-testid="tid(q, t)"
                  >
                    <option value="">
                      —
                    </option>
                    <option
                      v-for="o in others"
                      :key="o.id"
                      :value="o.id"
                    >
                      {{ o.callsign }}
                    </option>
                  </EuInput>
                  <EuInput
                    v-if="fx[keyOf(q.id, t.id)]?.memberId !== ''"
                    v-model="fx[keyOf(q.id, t.id)]!.text"
                    placeholder="Warum? (optional)"
                    :aria-label="`${q.label}: Begründung`"
                    :data-testid="`${tid(q, t)}-why`"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p class="m-0 text-[12px] text-ink-dim">
        Skalen: 1 = schlecht · 5 = sehr gut. Feedback zu einzelnen Personen gibst du unten in der Besetzung über „Feedback“.
      </p>
      <p
        v-if="msg"
        class="m-0 text-[13px] text-gold-text"
        role="alert"
      >
        {{ msg }}
      </p>
      <div>
        <EuButton
          variant="primary"
          :disabled="busy"
          data-testid="fb-submit"
          @click="submit"
        >
          {{ submitted ? 'Änderungen speichern' : 'Feedback abgeben' }}
        </EuButton>
      </div>
    </div>
  </section>
</template>

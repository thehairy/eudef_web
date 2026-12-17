<script setup lang="ts">
/*
 * Feedbackbogen nach dem AAR (FB-01 bis FB-05): Die Fragen kommen aus dem AAR-Fragenkatalog (Adminpanel › Missionen ›
 * AAR-Fragen) und hängen von Eventart, Zeus/Teilnehmer, Rolle oder Bereich ab. Folgefragen erscheinen erst, wenn die
 * Frage davor passend beantwortet ist. Bis zur Abgabe wird die Einsatzzeit zurückgehalten; der Bogen ist 7 Tage lang
 * bis 23:59 Uhr bearbeitbar. Ein unfertiger Bogen bleibt im Browser gespeichert.
 */
import { AAR_SECTIONS, type AarAnswer, type AarQuestionType, type AarSection, type AarTarget, fmtHours, visibleQuestions } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

export interface FormQuestion {
  id: number
  key: string | null
  section: AarSection
  label: string
  hint: string
  type: AarQuestionType
  /** Fehlt bei älteren Antworten = einmal je Bogen */
  target?: AarTarget
  required: boolean
  options: string[]
  ifAnswer: { questionId: number, values: (number | string)[] } | null
  /** `sub`: Beziehung bzw. Rolle („Dein Gruppenführer · GrpFhr.“) */
  targets: { id: number | null, name: string, sub?: string }[]
  /** Person wählen: Auswahl nur aus der eigenen Gruppe (fehlt/null = alle Teilnehmer) */
  choices?: { id: number, name: string }[] | null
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
/** Fragen je Mitglied der eigenen Gruppe: eine Tabelle, Zeile je Person, Spalte je Frage */
const inMatrix = (q: FormQuestion) => q.target === 'group' && q.type !== 'person'
/** Frage je Person (z. B. jeder Zeus, jeder Führer) mit kurzer Antwort */
const perTarget = (q: FormQuestion) => !inMatrix(q) && q.type !== 'text' && q.type !== 'person' && q.targets.some(t => t.id != null)
type Target = FormQuestion['targets'][number]
/** Fragen je Person (z. B. jeder Zeus) kommen nach den allgemeinen Fragen als eigene Gruppe: eine Karte je Person */
const generalOf = (qs: FormQuestion[]) => qs.filter(q => !perTarget(q) && !inMatrix(q))
/** Gibt es Karten oder eine Tabelle, stehen Freitexte danach („Was lief bei der Führung gut?“ nach den Führern) */
/**
 * Auswahlfragen als Knopfzeilen in einer Tabelle, Zeile je Frage (WUN-76):
 * 1. Gemeinsamer Anfang „Titel: …“ (mindestens zwei Fragen, z. B. „Servereinstellungen: Blutverlust“) wird zur
 *    Überschrift, egal ob die Optionen gleich sind. Jede Zeile zeigt ihre eigenen Optionen.
 * 2. Übrige Auswahlfragen mit denselben Optionen (mindestens zwei) bilden eine Tabelle ohne Überschrift,
 *    außer sie haben selbst alle denselben Anfang.
 */
const prefixOf = (label: string) => {
  const i = label.indexOf(': ')
  return i > 0 ? label.slice(0, i).trim() : ''
}
function choiceTables(qs: FormQuestion[]) {
  const choices = generalOf(qs).filter(q => q.type === 'choice' && q.options.length > 0 && !q.targets.some(t => t.id != null))
  const byPrefix = new Map<string, FormQuestion[]>()
  for (const q of choices) {
    const pre = prefixOf(q.label)
    if (pre) byPrefix.set(pre, [...(byPrefix.get(pre) ?? []), q])
  }
  const groups: { title: string, qs: FormQuestion[] }[] = []
  const taken = new Set<number>()
  for (const [pre, rows] of byPrefix) {
    if (rows.length < 2) continue
    groups.push({ title: pre, qs: rows })
    for (const q of rows) taken.add(q.id)
  }
  const byOptions = new Map<string, FormQuestion[]>()
  for (const q of choices) {
    if (taken.has(q.id)) continue
    const k = JSON.stringify(q.options)
    byOptions.set(k, [...(byOptions.get(k) ?? []), q])
  }
  for (const rows of byOptions.values()) {
    if (rows.length < 2) continue
    const pre = prefixOf(rows[0]!.label)
    groups.push({ title: pre && rows.every(q => prefixOf(q.label) === pre) ? pre : '', qs: rows })
  }
  /* Reihenfolge wie die Fragen selbst (erste Frage der Gruppe zählt) */
  const pos = new Map(choices.map((q, i) => [q.id, i]))
  groups.sort((a, b) => pos.get(a.qs[0]!.id)! - pos.get(b.qs[0]!.id)!)
  return groups.map(({ title, qs: rows }) => ({
    title,
    rows: rows.map(q => ({ q, options: q.options, label: title ? q.label.slice(q.label.indexOf(': ') + 2) : q.label })),
  }))
}
const inChoiceTable = (qs: FormQuestion[], q: FormQuestion) => choiceTables(qs).some(g => g.rows.some(r => r.q.id === q.id))
const textsLast = (qs: FormQuestion[]) => qs.some(q => perTarget(q) || inMatrix(q) || inChoiceTable(qs, q))
/** Freitexte ohne Bedingung stehen nach Karten und Tabellen; Folgefragen bleiben bei ihrer Frage */
const lastText = (qs: FormQuestion[], q: FormQuestion) => textsLast(qs) && q.type === 'text' && !q.ifAnswer
const topOf = (qs: FormQuestion[]) => generalOf(qs).filter(q => !lastText(qs, q) && !inChoiceTable(qs, q))
const bottomOf = (qs: FormQuestion[]) => generalOf(qs).filter(q => lastText(qs, q))
/** Überschrift der Karten: bei Führungsfragen „Deine Führer“, sonst die Frage (z. B. „Zeus“) */
const cardsTitle = (qs: FormQuestion[]) => qs.some(q => perTarget(q) && (q.target === 'lead_up' || q.target === 'lead_down')) ? 'Führer' : qs.some(q => perTarget(q) && q.target === 'area_down') ? 'Dein Fachbereich' : qs.find(perTarget)?.label
function matrixOf(qs: FormQuestion[]): { cols: FormQuestion[], rows: Target[] } {
  const cols = qs.filter(inMatrix)
  const rows: Target[] = []
  for (const q of cols) for (const t of q.targets) if (!rows.some(r => r.id === t.id)) rows.push(t)
  return { cols, rows }
}
const hasTarget = (q: FormQuestion, t: Target) => q.targets.some(x => x.id === t.id)
function personCards(qs: FormQuestion[]): { t: Target, qs: FormQuestion[] }[] {
  const out: { t: Target, qs: FormQuestion[] }[] = []
  for (const q of qs.filter(perTarget)) {
    for (const t of q.targets) {
      let c = out.find(o => o.t.id === t.id)
      if (!c) out.push(c = { t, qs: [] })
      c.qs.push(q)
    }
  }
  return out
}
const setEntry = (q: FormQuestion, t: Target, patch: Partial<Entry>) => Object.assign(fx[keyOf(q.id, t.id)]!, patch)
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

/* Sichtbarkeit von Folgefragen (dieselbe Regel wie auf dem Server, unabhängig von der Reihenfolge) */
const visible = computed(() => visibleQuestions(props.form.map(q => ({ id: q.id, conditions: { ifAnswer: q.ifAnswer }, q })), ({ q }) => {
  const c = q.ifAnswer!
  const parent = props.form.find(x => x.id === c.questionId)!
  const e = fx[keyOf(parent.id, null)]
  const v = parent.type === 'choice' ? e?.text : e?.value
  return v != null && v !== '' && c.values.includes(v)
}))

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
      <span class="text-[14px] text-ink-soft"><EuGlyph name="check" /> Feedback abgegeben am {{ fmtWhen(submitted.at) }}<span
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
        <div
          v-if="topOf(s.questions).length"
          class="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-8 gap-y-5"
        >
          <div
            v-for="q in topOf(s.questions)"
            :key="q.id"
            class="flex flex-col gap-2"
            :class="q.type === 'text' || q.type === 'person' || q.hint && hintOpen === q.id ? 'col-span-full' : ''"
            :data-testid="`fb-q-${q.key ?? q.id}`"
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
              class="m-0 max-w-[720px] rounded-md bg-surface-100 px-3 py-2 text-[13px] text-ink-muted"
            >
              {{ q.hint }}
            </p>
            <div
              v-for="t in q.targets"
              :key="t.id ?? 0"
              :class="q.type === 'text' ? 'flex w-full max-w-[720px] flex-col' : q.type === 'person' ? 'flex w-full max-w-[400px] flex-col' : ''"
            >
              <EventFeedbackField
                :q="q"
                :entry="fx[keyOf(q.id, t.id)]!"
                :label="q.label"
                :testid="tid(q, t)"
                :others="others"
                @set="p => setEntry(q, t, p)"
              />
            </div>
          </div>
        </div>

        <!-- Gleichartige Auswahlfragen als Tabelle -->
        <div
          v-for="(g, gi) in choiceTables(s.questions)"
          :key="`ct${gi}`"
          class="flex flex-col gap-3"
          :data-testid="`fb-choices-${s.key}-${gi}`"
        >
          <div
            v-if="g.title"
            class="flex items-center gap-3"
          >
            <span class="font-mono text-[11px] uppercase tracking-[.14em] text-ink-muted">{{ g.title }}</span>
            <span class="h-px flex-1 bg-line" />
          </div>
          <p
            v-for="r in g.rows.filter(x => x.q.hint && hintOpen === x.q.id)"
            :key="r.q.id"
            class="m-0 max-w-[720px] rounded-md bg-surface-100 px-3 py-2 text-[13px] text-ink-muted"
          >
            {{ r.q.hint }}
          </p>
          <div class="overflow-x-auto rounded-md border border-line">
            <table class="w-full min-w-[480px] border-collapse text-[14px]">
              <tbody>
                <tr
                  v-for="r in g.rows"
                  :key="r.q.id"
                  class="border-t border-line first:border-t-0"
                  :data-testid="`fb-q-${r.q.key ?? r.q.id}`"
                >
                  <td class="px-3.5 py-2.5">
                    <span class="flex flex-wrap items-center gap-2 text-ink">
                      {{ r.label }}
                      <span
                        v-if="!r.q.required"
                        class="text-[12px] text-ink-dim"
                      >(optional)</span>
                      <button
                        v-if="r.q.hint"
                        type="button"
                        class="inline-flex size-5 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-transparent font-mono text-[11px] text-ink-muted hover:text-ink"
                        :aria-expanded="hintOpen === r.q.id"
                        :aria-label="`Hinweis zu ${r.q.label}`"
                        @click="hintOpen = hintOpen === r.q.id ? null : r.q.id"
                      >
                        i
                      </button>
                    </span>
                  </td>
                  <td class="px-3.5 py-1.5">
                    <span
                      class="flex flex-wrap justify-end gap-1.5"
                      role="group"
                      :aria-label="r.q.label"
                    >
                      <EuButton
                        v-for="(o, oi) in r.options"
                        :key="o"
                        size="s"
                        :aria-pressed="fx[keyOf(r.q.id, null)]?.text === o"
                        :data-testid="`${tid(r.q, { id: null })}-${oi}`"
                        @click="setEntry(r.q, r.q.targets[0]!, { text: o })"
                      >
                        {{ o }}
                      </EuButton>
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Fragen je Person (Zeus, Ausbilder): eigene Gruppe, eine Karte je Person -->
        <div
          v-if="personCards(s.questions).length"
          class="flex flex-col gap-3"
          :data-testid="`fb-people-${s.key}`"
        >
          <div class="flex items-center gap-3">
            <span class="font-mono text-[11px] uppercase tracking-[.14em] text-ink-muted">{{ cardsTitle(s.questions) }}</span>
            <span class="h-px flex-1 bg-line" />
            <span class="text-[12px] text-ink-dim">jeden einzeln</span>
          </div>
          <p
            v-for="q in s.questions.filter(x => perTarget(x) && x.hint && hintOpen === x.id)"
            :key="q.id"
            class="m-0 max-w-[720px] rounded-md bg-surface-100 px-3 py-2 text-[13px] text-ink-muted"
          >
            {{ q.hint }}
          </p>
          <div class="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3">
            <div
              v-for="c in personCards(s.questions)"
              :key="c.t.id ?? 0"
              class="flex flex-col gap-3 rounded-md border border-line bg-surface-100 px-4 py-3.5"
              :data-testid="`fb-person-${c.t.id}`"
            >
              <div class="flex items-center gap-2.5">
                <span
                  class="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-300 font-mono text-[12px] text-ink-muted"
                  aria-hidden="true"
                >{{ c.t.name.replace(/[^A-Za-zÄÖÜäöü]/g, '').slice(0, 2).toUpperCase() }}</span>
                <span class="flex min-w-0 flex-col">
                  <span class="truncate text-[15px] font-semibold text-ink">{{ c.t.name }}</span>
                  <span
                    v-if="c.t.sub"
                    class="truncate text-[12px] text-ink-muted"
                  >{{ c.t.sub }}</span>
                </span>
                <span
                  v-if="c.qs.every(q => answered(q, c.t))"
                  class="ml-auto font-mono text-[12px] text-ok-text"
                  aria-label="bewertet"
                ><EuGlyph name="check" /></span>
              </div>
              <div
                v-for="q in c.qs"
                :key="q.id"
                class="flex flex-col gap-1"
                :data-testid="`fb-q-${q.key ?? q.id}-${c.t.id}`"
              >
                <div class="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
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
                <EventFeedbackField
                  :q="q"
                  :entry="fx[keyOf(q.id, c.t.id)]!"
                  :label="`${q.label} ${c.t.name}`"
                  :testid="tid(q, c.t)"
                  :others="others"
                  @set="p => setEntry(q, c.t, p)"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- Eigene Gruppe: Tabelle, Zeile je Person, Spalte je Frage (Verhalten, Anmerkung) -->
        <div
          v-if="matrixOf(s.questions).rows.length"
          class="flex flex-col gap-3"
          :data-testid="`fb-matrix-${s.key}`"
        >
          <div class="flex items-center gap-3">
            <span class="font-mono text-[11px] uppercase tracking-[.14em] text-ink-muted">Deine Gruppe</span>
            <span class="h-px flex-1 bg-line" />
            <span class="text-[12px] text-ink-dim">jeden einzeln</span>
          </div>
          <div class="overflow-x-auto rounded-md border border-line">
            <table class="w-full min-w-[560px] border-collapse text-[14px]">
              <thead>
                <tr class="bg-surface-100 text-left">
                  <th class="px-3.5 py-2.5 font-mono text-[11px] font-normal tracking-[.12em] text-ink-muted">
                    PERSON
                  </th>
                  <th
                    v-for="q in matrixOf(s.questions).cols"
                    :key="q.id"
                    class="px-3.5 py-2.5 font-mono text-[11px] font-normal tracking-[.12em] text-ink-muted"
                    :class="q.type === 'text' && 'w-[40%]'"
                  >
                    {{ q.label.toUpperCase() }}<template v-if="!q.required">
                      (OPTIONAL)
                    </template>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="t in matrixOf(s.questions).rows"
                  :key="t.id ?? 0"
                  class="border-t border-line"
                  :data-testid="`fb-row-${t.id}`"
                >
                  <td class="px-3.5 py-2.5">
                    <span class="flex flex-col">
                      <span class="font-semibold text-ink">{{ t.name }}</span>
                      <span
                        v-if="t.sub"
                        class="text-[12px] text-ink-muted"
                      >{{ t.sub }}</span>
                    </span>
                  </td>
                  <td
                    v-for="q in matrixOf(s.questions).cols"
                    :key="q.id"
                    class="px-3.5 py-1.5"
                  >
                    <EventFeedbackField
                      v-if="hasTarget(q, t)"
                      :q="q"
                      :entry="fx[keyOf(q.id, t.id)]!"
                      :label="`${q.label} ${t.name}`"
                      :testid="tid(q, t)"
                      :others="others"
                      compact
                      @set="p => setEntry(q, t, p)"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Freitexte nach Karten und Tabelle -->
        <div
          v-if="bottomOf(s.questions).length"
          class="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-8 gap-y-5"
        >
          <div
            v-for="q in bottomOf(s.questions)"
            :key="q.id"
            class="flex flex-col gap-2"
            :class="q.type === 'text' || q.type === 'person' || q.hint && hintOpen === q.id ? 'col-span-full' : ''"
            :data-testid="`fb-q-${q.key ?? q.id}`"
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
              class="m-0 max-w-[720px] rounded-md bg-surface-100 px-3 py-2 text-[13px] text-ink-muted"
            >
              {{ q.hint }}
            </p>
            <div
              v-for="t in q.targets"
              :key="t.id ?? 0"
              :class="q.type === 'text' ? 'flex w-full max-w-[720px] flex-col' : q.type === 'person' ? 'flex w-full max-w-[400px] flex-col' : ''"
            >
              <EventFeedbackField
                :q="q"
                :entry="fx[keyOf(q.id, t.id)]!"
                :label="q.label"
                :testid="tid(q, t)"
                :others="others"
                @set="p => setEntry(q, t, p)"
              />
            </div>
          </div>
        </div>
      </div>
      <p class="m-0 text-[12px] text-ink-dim">
        Sterne: 1 = schlecht · 5 = sehr gut. Die Bewertung einzelner Führer und Gruppenmitglieder sieht nur die Führung. Lob und Kritik mit Namen gibst du unten in der Besetzung über „Feedback“.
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

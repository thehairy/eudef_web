<script setup lang="ts">
/*
 * Adminpanel › Missionen › AAR-Fragen (Recht „AAR-Fragen bearbeiten“): der Fragenkatalog des Feedbackbogens nach dem
 * AAR. Fragen je Abschnitt sortieren, anlegen, ändern, deaktivieren; Bedingungen (Eventart, wer antwortet, Rolle oder
 * Bereich des eigenen Slots, Folgefrage) und ein Hinweis hinter dem „i“. Fragen mit Antworten lassen sich nicht mehr
 * löschen und den Typ nicht mehr ändern, damit die Auswertung stimmt.
 */
import {
  AAR_QUESTION_TYPE_LABELS, AAR_QUESTION_TYPES, AAR_RESPONDENT_LABELS, AAR_RESPONDENTS, AAR_SECTIONS, AAR_TARGET_LABELS, AAR_TARGETS, LEAD_LEVEL_LABELS, LEAD_LEVELS,
  type AarQuestionInput, type AarSection, EMPTY_CONDITIONS, EVENT_TYPES, type EventType,
} from '@eudef/domain'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'AAR-Fragen · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, error } = await useFetch('/api/admin/aar-questions', { key: 'admin-aar-questions' })
type Q = NonNullable<typeof data.value>['questions'][number]

const sectionLabel = (k: AarSection) => AAR_SECTIONS.find(s => s.key === k)?.label ?? k
const eventLabel = (k: EventType) => EVENT_TYPES.find(e => e.key === k)?.label ?? k
const bySection = computed(() => AAR_SECTIONS.map(s => ({ ...s, questions: (data.value?.questions ?? []).filter(q => q.section === s.key) })))
const questionById = (id: number) => data.value?.questions.find(q => q.id === id)

/** Kurzbeschreibung der Bedingungen einer Frage */
function conditionText(q: Q): string {
  const c = q.conditions
  const parts: string[] = []
  if (c.candidateForms.length) parts.push(c.candidateForms.map(f => (f === 'full' ? 'voller Bogen' : 'vereinfachter Bogen')).join(', '))
  if (c.eventTypes.length) parts.push(c.eventTypes.map(eventLabel).join(', '))
  if (c.respondent !== 'all') parts.push(AAR_RESPONDENT_LABELS[c.respondent])
  if (c.extraBlock) parts.push('nur mit Zusatzblock')
  if (c.hasLead) parts.push('nur wer Führer bewertet')
  if (c.leadLevels.length) parts.push(`nur ${c.leadLevels.map(l => LEAD_LEVEL_LABELS[l]).join(', ')}`)
  const roles = c.roleIds.map(id => data.value?.roles.find(r => r.id === id)?.name ?? `#${id}`)
  const areas = c.areaIds.map(id => data.value?.areas.find(a => a.id === id)?.code ?? `#${id}`)
  if (roles.length || areas.length) parts.push(`Slot: ${[...roles, ...areas].join(', ')}`)
  if (c.ifAnswer) {
    const p = questionById(c.ifAnswer.questionId)
    const vals = c.ifAnswer.values.map(v => (p?.type === 'yesno' ? (v === 1 ? 'Ja' : 'Nein') : String(v))).join(' / ')
    parts.push(`wenn „${p?.label ?? '?'}“ = ${vals}`)
  }
  return parts.join(' · ')
}

/* ---------------------------------------------------------------- Bearbeiten */

const blank = (section: AarSection = 'mission'): AarQuestionInput => ({
  section, label: '', hint: '', type: 'scale', target: 'none', required: true, inStats: true, restricted: false, options: [],
  conditions: structuredClone(EMPTY_CONDITIONS), active: true,
})
const editId = ref<number | 'new' | null>(null)
const form = reactive<AarQuestionInput>(blank())
const optionsText = ref('')
const editing = computed(() => (typeof editId.value === 'number' ? questionById(editId.value) ?? null : null))
const editorEl = ref<{ $el?: HTMLElement } | null>(null)
const showEditor = () => nextTick(() => editorEl.value?.$el?.scrollIntoView({ behavior: 'smooth', block: 'start' }))

function startNew(section: AarSection) {
  Object.assign(form, blank(section))
  optionsText.value = ''
  editId.value = 'new'
  showEditor()
}
function startEdit(q: Q) {
  Object.assign(form, {
    section: q.section, label: q.label, hint: q.hint, type: q.type, target: q.target, required: q.required, inStats: q.inStats,
    restricted: q.restricted, options: [...q.options], conditions: structuredClone(toRaw(q.conditions)), active: q.active,
  } satisfies AarQuestionInput)
  optionsText.value = q.options.join('\n')
  editId.value = q.id
  showEditor()
}

/* Mögliche Elternfragen für „nur wenn …“: Ja/Nein und Auswahl, nicht die Frage selbst */
const parents = computed(() => (data.value?.questions ?? []).filter(q => (q.type === 'yesno' || q.type === 'choice') && q.id !== editId.value
  /* Anwärter-Bögen bestehen nur aus ihrem Abschnitt: Folgefragen nur innerhalb davon */
  && (q.section === 'candidate') === isCand.value))
/** Abschnitt „Anwärter-Bewertung“: ein eigener Bogen je Anwärter, ohne Bezug und Slot-Bedingungen */
const isCand = computed(() => form.section === 'candidate')
const CAND_FORMS = [{ value: 'full' as const, label: 'Voller Bogen' }, { value: 'simple' as const, label: 'Vereinfachter Bogen' }]
const parent = computed(() => (form.conditions.ifAnswer ? questionById(form.conditions.ifAnswer.questionId) : undefined))
const parentValues = computed(() => (parent.value?.type === 'yesno' ? [{ v: 1, l: 'Ja' }, { v: 0, l: 'Nein' }] : (parent.value?.options ?? []).map(o => ({ v: o, l: o }))))
function setParent(e: Event) {
  const id = Number((e.target as HTMLSelectElement).value)
  form.conditions.ifAnswer = id ? { questionId: id, values: [] } : null
}
function toggleValue(v: number | string, on: boolean) {
  const c = form.conditions.ifAnswer
  if (!c) return
  c.values = on ? [...new Set([...c.values, v])] : c.values.filter(x => x !== v)
}

const busy = ref(false)
async function call(url: string, method: 'POST' | 'PUT' | 'DELETE', body: unknown, ok: string) {
  busy.value = true
  try {
    data.value = await $fetch<typeof data.value>(url, { method, body: body as Record<string, unknown> | undefined })
    toast.add({ title: ok, color: 'success' })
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
async function save() {
  const body = { ...toRaw(form), options: form.type === 'choice' ? optionsText.value.split('\n').map(o => o.trim()).filter(Boolean) : [] }
  const ok = editId.value === 'new'
    ? await call('/api/admin/aar-questions', 'POST', body, 'Frage angelegt')
    : await call(`/api/admin/aar-questions/${editId.value}`, 'PUT', body, 'Frage gespeichert')
  if (ok) editId.value = null
}
async function remove(q: Q) {
  if (await call(`/api/admin/aar-questions/${q.id}`, 'DELETE', undefined, 'Frage gelöscht')) editId.value = null
}
async function move(section: AarSection, q: Q, dir: -1 | 1) {
  const ids = (data.value?.questions ?? []).filter(x => x.section === section).map(x => x.id)
  const i = ids.indexOf(q.id)
  const j = i + dir
  if (j < 0 || j >= ids.length) return
  ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
  await call('/api/admin/aar-questions/order', 'POST', { section, ids }, 'Reihenfolge gespeichert')
}
async function toggleActive(q: Q) {
  const body: AarQuestionInput = {
    section: q.section, label: q.label, hint: q.hint, type: q.type, target: q.target, required: q.required, inStats: q.inStats,
    restricted: q.restricted, options: q.options, conditions: q.conditions, active: !q.active,
  }
  await call(`/api/admin/aar-questions/${q.id}`, 'PUT', body, q.active ? 'Frage deaktiviert' : 'Frage aktiviert')
}
</script>

<template>
  <PortalPage title="AAR-Fragen">
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Nur mit der Funktion „AAR-Fragen bearbeiten“.
    </EuCard>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
      data-testid="admin-aar-questions"
    >
      <EventCreditSettings />
      <p class="m-0 max-w-275 text-[14px] text-ink-soft">
        Diese Fragen bilden den Feedbackbogen, den Teilnehmer und Zeus nach dem AAR ausfüllen. Über Bedingungen legst du
        fest, bei welchen Events und für wen eine Frage erscheint. Fragen mit Antworten lassen sich nicht löschen, nur
        deaktivieren; ihr Typ bleibt dann fest.
      </p>

      <EuCard
        v-for="s in bySection"
        :key="s.key"
        :data-testid="`aarq-section-${s.key}`"
      >
        <template #head>
          <EuLabel>{{ s.label.toUpperCase() }} · {{ s.questions.length }}</EuLabel>
        </template>
        <template #aside>
          <EuButton
            size="s"
            :data-testid="`aarq-new-${s.key}`"
            @click="startNew(s.key)"
          >
            + Neue Frage
          </EuButton>
        </template>
        <ul class="m-0 flex list-none flex-col p-0">
          <li
            v-if="!s.questions.length && editId !== 'new'"
            class="px-5 py-3 text-[13px] text-ink-dim"
          >
            Noch keine Fragen.
          </li>
          <li
            v-for="(q, i) in s.questions"
            :key="q.id"
            class="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line px-5 py-3 first:border-t-0"
            :class="q.active ? '' : 'opacity-60'"
            data-testid="aarq-row"
          >
            <div class="flex min-w-0 flex-[1_1_360px] flex-col gap-1">
              <span class="text-[14px] text-ink">{{ q.label }}</span>
              <span class="flex flex-wrap gap-1.5">
                <EuChip size="s">{{ AAR_QUESTION_TYPE_LABELS[q.type] }}</EuChip>
                <EuChip
                  size="s"
                  :variant="q.required ? 'gold' : 'dim'"
                >{{ q.required ? 'Pflicht' : 'optional' }}</EuChip>
                <EuChip
                  v-if="q.target !== 'none'"
                  size="s"
                  variant="rule"
                >{{ AAR_TARGET_LABELS[q.target] }}</EuChip>
                <EuChip
                  v-if="q.restricted"
                  size="s"
                  variant="danger"
                >vertraulich</EuChip>
                <EuChip
                  v-if="!q.active"
                  size="s"
                  variant="dim"
                >inaktiv</EuChip>
                <EuChip
                  v-if="q.answers"
                  size="s"
                  variant="dim"
                >{{ q.answers }} {{ q.answers === 1 ? 'Antwort' : 'Antworten' }}</EuChip>
              </span>
              <span
                v-if="conditionText(q)"
                class="text-[12px] text-ink-muted"
              >Nur {{ conditionText(q) }}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <EuButton
                size="icon"
                variant="ghost"
                :disabled="busy || i === 0"
                :aria-label="`${q.label} nach oben`"
                @click="move(s.key, q, -1)"
              >
                ↑
              </EuButton>
              <EuButton
                size="icon"
                variant="ghost"
                :disabled="busy || i === s.questions.length - 1"
                :aria-label="`${q.label} nach unten`"
                @click="move(s.key, q, 1)"
              >
                ↓
              </EuButton>
              <EuButton
                size="s"
                :disabled="busy"
                data-testid="aarq-toggle"
                @click="toggleActive(q)"
              >
                {{ q.active ? 'Deaktivieren' : 'Aktivieren' }}
              </EuButton>
              <EuButton
                size="s"
                data-testid="aarq-edit"
                @click="startEdit(q)"
              >
                Bearbeiten
              </EuButton>
            </div>
          </li>
        </ul>
      </EuCard>

      <!-- Editor -->
      <EuCard
        v-if="editId !== null"
        ref="editorEl"
        class="scroll-mt-24 border-gold-line"
        data-testid="aarq-editor"
      >
        <template #head>
          <EuLabel>{{ editId === 'new' ? 'NEUE FRAGE' : 'FRAGE BEARBEITEN' }}</EuLabel>
        </template>
        <div class="grid grid-cols-[minmax(0,1fr)] gap-4 p-5 md:grid-cols-2">
          <EuField
            label="Fragetext"
            class="md:col-span-2"
          >
            <EuInput
              v-model="form.label"
              maxlength="255"
              data-testid="aarq-label"
            />
          </EuField>
          <EuField
            label="Hinweis hinter dem „i“ (optional)"
            class="md:col-span-2"
          >
            <EuInput
              v-model="form.hint"
              as="textarea"
              rows="2"
              maxlength="1000"
              data-testid="aarq-hint"
            />
          </EuField>
          <EuField label="Abschnitt">
            <EuInput
              v-model="form.section"
              as="select"
              data-testid="aarq-section"
            >
              <option
                v-for="s in AAR_SECTIONS"
                :key="s.key"
                :value="s.key"
              >
                {{ s.label }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="Typ"
            :hint="editing?.answers ? 'Es gibt schon Antworten – der Typ bleibt fest.' : ''"
          >
            <EuInput
              v-model="form.type"
              as="select"
              :disabled="!!editing?.answers"
              data-testid="aarq-type"
            >
              <option
                v-for="t in AAR_QUESTION_TYPES"
                :key="t"
                :value="t"
              >
                {{ AAR_QUESTION_TYPE_LABELS[t] }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            v-if="form.type === 'choice'"
            label="Optionen (eine je Zeile)"
            class="md:col-span-2"
          >
            <EuInput
              v-model="optionsText"
              as="textarea"
              rows="4"
              data-testid="aarq-options"
            />
          </EuField>
          <EuChipSelect
            v-if="isCand"
            v-model="form.conditions.candidateForms"
            class="md:col-span-2"
            label="In welchem Bogen (leer = in beiden)"
            add="Bogen"
            empty="beide"
            :options="CAND_FORMS"
            testid="aarq-cand-forms"
          />
          <EuField
            v-if="!isCand"
            label="Bezug"
          >
            <EuInput
              v-model="form.target"
              as="select"
              data-testid="aarq-target"
            >
              <option
                v-for="t in AAR_TARGETS"
                :key="t"
                :value="t"
              >
                {{ AAR_TARGET_LABELS[t] }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            v-if="!isCand"
            label="Wer antwortet"
          >
            <EuInput
              v-model="form.conditions.respondent"
              as="select"
              data-testid="aarq-respondent"
            >
              <option
                v-for="r in AAR_RESPONDENTS"
                :key="r"
                :value="r"
              >
                {{ AAR_RESPONDENT_LABELS[r] }}
              </option>
            </EuInput>
          </EuField>
          <div class="flex flex-wrap gap-x-6 gap-y-2 md:col-span-2">
            <EuCheckLabel
              v-model="form.required"
              data-testid="aarq-required"
            >
              Pflicht
            </EuCheckLabel>
            <EuCheckLabel v-model="form.inStats">
              In der Statistik
            </EuCheckLabel>
            <EuCheckLabel v-model="form.restricted">
              Vertraulich (Auswertung nur mit „Schlechtester Spieler einsehen“)
            </EuCheckLabel>
            <EuCheckLabel v-model="form.active">
              Aktiv
            </EuCheckLabel>
          </div>
          <template v-if="!isCand">
            <EuChipSelect
              v-model="form.conditions.eventTypes"
              label="Nur bei diesen Eventarten"
              add="Eventart"
              empty="alle"
              :options="EVENT_TYPES.map(e => ({ value: e.key, label: e.label }))"
              testid="aarq-events"
            />
            <div class="flex flex-col gap-1 self-end">
              <EuCheckLabel
                v-model="form.conditions.extraBlock"
                data-testid="aarq-extra"
              >
                Nur mit Zusatzblock
              </EuCheckLabel>
              <span class="text-[12px] text-ink-muted">Erscheint nur, wenn wer den AAR schreibt den Zusatzblock einschaltet.</span>
            </div>
            <EuChipSelect
              v-model="form.conditions.leadLevels"
              label="Nur Führer dieser Ebene"
              add="Ebene"
              empty="alle"
              :options="LEAD_LEVELS.map(l => ({ value: l, label: LEAD_LEVEL_LABELS[l] }))"
              testid="aarq-lead-levels"
            />
            <div class="flex flex-col gap-1 self-end">
              <EuCheckLabel
                v-model="form.conditions.hasLead"
                data-testid="aarq-has-lead"
              >
                Nur wer Führer bewertet
              </EuCheckLabel>
              <span class="text-[12px] text-ink-muted">Wer im Bogen eigene oder geführte Führer bewertet. Die Führungsebene stellst du je Rolle unter Rollen &amp; Bereiche ein.</span>
            </div>
            <EuChipSelect
              v-model="form.conditions.roleIds"
              label="Nur mit dieser Rolle im Slot"
              add="Rolle"
              empty="egal"
              :options="data.roles.map(r => ({ value: r.id, label: r.name }))"
            />
            <EuChipSelect
              v-model="form.conditions.areaIds"
              label="… oder mit Slot in diesem Bereich"
              add="Bereich"
              empty="egal"
              :options="data.areas.map(a => ({ value: a.id, label: `${a.code} · ${a.name}` }))"
            />
          </template>
          <EuField label="Nur zeigen, wenn diese Frage so beantwortet wurde">
            <EuInput
              :value="form.conditions.ifAnswer?.questionId ?? ''"
              as="select"
              data-testid="aarq-parent"
              @change="setParent"
            >
              <option value="">
                — immer zeigen —
              </option>
              <option
                v-for="p in parents"
                :key="p.id"
                :value="p.id"
              >
                {{ sectionLabel(p.section) }} · {{ p.label }}
              </option>
            </EuInput>
          </EuField>
          <div
            v-if="form.conditions.ifAnswer"
            class="flex flex-wrap items-end gap-x-5 gap-y-2 pb-2"
          >
            <EuCheckLabel
              v-for="pv in parentValues"
              :key="String(pv.v)"
              :model-value="form.conditions.ifAnswer.values.includes(pv.v)"
              @update:model-value="(on: boolean) => toggleValue(pv.v, on)"
            >
              {{ pv.l }}
            </EuCheckLabel>
          </div>
          <div class="flex flex-wrap gap-2 md:col-span-2">
            <EuButton
              variant="primary"
              :disabled="busy"
              data-testid="aarq-save"
              @click="save"
            >
              Speichern
            </EuButton>
            <EuButton
              variant="ghost"
              @click="editId = null"
            >
              Abbrechen
            </EuButton>
            <EuButton
              v-if="editing && !editing.key && !editing.answers"
              variant="danger"
              class="ml-auto"
              :disabled="busy"
              data-testid="aarq-delete"
              @click="remove(editing)"
            >
              Löschen
            </EuButton>
          </div>
        </div>
      </EuCard>
    </div>
  </PortalPage>
</template>

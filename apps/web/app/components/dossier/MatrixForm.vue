<script setup lang="ts">
/*
 * Verwaltung → Sanktion nach Matrix (DO-19, SA-09 bis SA-17): Vergehen und optional Mission wählen; das Portal schlägt die
 * Stufe vor (Eskalation, Rückstufung), zeigt Punkte, Warnung und wer darf (Ebene oder Zeus der Mission), dann Strafen mit
 * Parametern. Nach dem Verhängen steht die Mitteilung zum Kopieren da.
 */
import { apiError } from '~/utils/format'

const props = defineProps<{ memberId: number }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

interface Stage { stage: number, exists: boolean, levelName: string, level: number, minText: string, maxText: string, midText: string, allowed: string[] }
interface FormData {
  myLevel: number
  points: number
  limit: number
  offenses: { id: number, name: string, auto: boolean, stage: number, stages: Stage[] }[]
  penalties: { id: number, code: string, name: string, effect: string }[]
  missions: { value: string, label: string }[]
  areas: { id: number, name: string }[]
  roles: { id: number, name: string }[]
  lowerRanks: { id: number, name: string, track: string, careerChange: boolean }[]
}
interface Proposal { stage: number, cfg: Stage, points: number, add: number, limit: number, may: boolean }

const data = ref<FormData | null>(null)
/** Niedrigere Ränge nach Rangtabelle gruppiert; andere Laufbahnen mit Hinweis auf den Wechsel */
const rankGroups = computed(() => {
  const out: { label: string, ranks: FormData['lowerRanks'] }[] = []
  for (const r of data.value?.lowerRanks ?? []) {
    const label = r.careerChange ? `${r.track} (Laufbahnwechsel)` : r.track
    const g = out.find(x => x.label === label)
    if (g) g.ranks.push(r)
    else out.push({ label, ranks: [r] })
  }
  return out
})
const prop = ref<Proposal | null>(null)
const f = reactive({ off: '', ref: '', why: '' })
interface PenDraft { on: boolean, hours: string, areaId: string, dur: string, mode: 'days' | 'events', weeks: string, noEarly: boolean, roleIds: number[], rankId: string, credits: string }
const pens = reactive<Record<string, PenDraft>>({})
const done = ref('')
const err = ref('')
const busy = ref(false)

async function load() {
  try {
    data.value = await $fetch<FormData>(`/api/members/${props.memberId}/matrix`)
  }
  catch (e) {
    err.value = apiError(e).message
  }
}
onMounted(load)

async function propose() {
  prop.value = null
  for (const k of Object.keys(pens)) delete pens[k]
  if (!f.off) return
  try {
    prop.value = await $fetch<Proposal>(`/api/members/${props.memberId}/matrix`, { query: { offense: f.off, ref: f.ref } })
    for (const code of prop.value.cfg.allowed) {
      pens[code] = { on: false, hours: '', areaId: String(data.value?.areas[0]?.id ?? ''), dur: '', mode: 'days', weeks: '', noEarly: false, roleIds: [], rankId: String(data.value?.lowerRanks[0]?.id ?? ''), credits: '' }
    }
  }
  catch (e) {
    err.value = apiError(e).message
  }
}
watch(() => [f.off, f.ref], () => {
  done.value = ''
  err.value = ''
  propose()
})

const penOf = (code: string) => data.value?.penalties.find(p => p.code === code)
const roleName = (id: number) => data.value?.roles.find(r => r.id === id)?.name ?? String(id)
const num = (s: string) => Number(String(s || '').replace(',', '.')) || 0
const after = computed(() => prop.value ? prop.value.points + prop.value.add : 0)

async function submit() {
  if (!prop.value?.may) return
  const sel = Object.entries(pens).filter(([, v]) => v.on)
  if (!sel.length) {
    err.value = 'Bitte mindestens eine Strafe wählen (oder Verwarnung).'
    return
  }
  const penalties = sel.map(([code, v]) => {
    const eff = penOf(code)?.effect
    const q: Record<string, unknown> = { code }
    if (eff === 'hE' || eff === 'hA') Object.assign(q, { hours: num(v.hours), areaId: Number(v.areaId) || null })
    if (eff === 'ban' || eff === 'noup' || eff === 'roles') Object.assign(q, v.mode === 'events' && eff !== 'roles' ? { events: Math.round(num(v.dur)) } : { days: Math.round(num(v.dur)) })
    if (eff === 'roles') q.roleIds = v.roleIds
    if (eff === 'rlock') Object.assign(q, { weeks: Math.round(num(v.weeks)), noEarly: v.noEarly })
    if (eff === 'degrade') q.rankId = Number(v.rankId)
    if (eff === 'credits') q.credits = Math.round(num(v.credits))
    return q
  })
  busy.value = true
  err.value = ''
  try {
    const r = await $fetch(`/api/members/${props.memberId}/matrix`, { method: 'POST', body: { offenseId: Number(f.off), ref: f.ref, reason: f.why, penalties } })
    done.value = r.message
    toast.add({ title: `Sanktion verhängt (Stufe ${r.stage}).`, color: 'success' })
    f.why = ''
    emit('changed')
    await load()
    await propose()
  }
  catch (e) {
    err.value = apiError(e).message
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <EuCard
    aria-label="Sanktion nach Matrix"
    label="SANKTION NACH MATRIX"
    class="min-w-0 flex-[1_1_100%]"
    data-testid="matrix-form"
  >
    <div class="flex flex-col gap-3 px-4.5 py-4">
      <div
        v-if="done"
        role="status"
        class="flex flex-col gap-2 rounded-md border border-[#2F6B47] bg-[rgba(47,107,71,0.12)] px-3 py-2.5"
      >
        <span class="text-[13px] text-ok-text">Sanktion verhängt. Mitteilung zum Kopieren (z. B. für Discord):</span>
        <EuInput
          as="textarea"
          readonly
          rows="12"
          :value="done"
          class="text-[13px]"
          data-testid="matrix-message"
        />
        <EuButton
          size="s"
          class="self-start"
          @click="done = ''"
        >
          Schließen
        </EuButton>
      </div>
      <template v-if="data">
        <div class="flex flex-wrap items-end gap-2.5">
          <EuField
            label="Vergehen"
            size="s"
            class="min-w-0 flex-[2_1_300px]"
          >
            <EuInput
              v-model="f.off"
              as="select"
              size="s"
              data-testid="matrix-offense"
            >
              <option value="">
                Vergehen wählen …
              </option>
              <option
                v-for="o in data.offenses"
                :key="o.id"
                :value="String(o.id)"
              >
                {{ o.name }}{{ o.auto ? ' (automatisch bei Fehlen)' : '' }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="Mission (optional)"
            size="s"
            class="min-w-0 flex-[1_1_240px]"
          >
            <EuInput
              v-model="f.ref"
              as="select"
              size="s"
            >
              <option value="">
                — keine Mission —
              </option>
              <option
                v-for="m in data.missions"
                :key="m.value"
                :value="m.value"
              >
                {{ m.label }}
              </option>
            </EuInput>
          </EuField>
        </div>
        <template v-if="prop">
          <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
            <span
              class="rounded-xs border border-accent px-2 py-0.5 font-mono text-[12px] text-accent-text"
              data-testid="matrix-stage"
            >Stufe {{ prop.stage }} · +{{ prop.add }} {{ prop.add === 1 ? 'Punkt' : 'Punkte' }} (dann {{ after }} Punkte, Warnung ab {{ prop.limit }})</span>
            <span class="text-[13px] text-ink-soft">Wer darf: mindestens {{ prop.cfg.levelName }}</span>
          </div>
          <dl class="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
            <dt class="text-ink-muted">
              Min
            </dt><dd class="m-0">
              {{ prop.cfg.minText || '—' }}
            </dd>
            <dt class="text-ink-muted">
              Max
            </dt><dd class="m-0">
              {{ prop.cfg.maxText || '—' }}
            </dd>
            <dt class="text-ink-muted">
              Dazwischen
            </dt><dd class="m-0">
              {{ prop.cfg.midText || '—' }}
            </dd>
          </dl>
          <EuNotice
            v-if="after >= prop.limit"
            variant="danger"
            role="alert"
          >
            Mit diesem Eintrag hat das Mitglied {{ after }} Punkte – ab {{ prop.limit }} ist ein Ausschluss vorgesehen. Die Entscheidung trifft die Kompanieführung.
          </EuNotice>
          <p
            v-if="!prop.may"
            role="status"
            class="m-0 rounded-md border border-line-strong px-2.5 py-2 text-[13px] text-ink-soft"
          >
            Für Stufe {{ prop.stage }} braucht es mindestens die Ebene „{{ prop.cfg.levelName }}“.<template v-if="prop.cfg.level === 2">
              Als Zeus der gewählten Mission hast du sie für Vergehen in dieser Mission.
            </template>
          </p>
          <template v-else>
            <p
              v-if="!prop.cfg.allowed.length"
              class="m-0 text-[13px] text-ink-muted"
            >
              Für diese Stufe sind keine Strafen hinterlegt.
            </p>
            <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
              <li
                v-for="code in prop.cfg.allowed"
                :key="code"
                class="flex flex-wrap items-end gap-x-3 gap-y-1.5 rounded-md border px-2.5 py-2"
                :class="pens[code]?.on ? 'border-accent bg-[rgba(74,134,197,0.08)]' : 'border-line'"
              >
                <EuCheckLabel
                  v-if="pens[code]"
                  v-model="pens[code].on"
                  class="min-h-9 flex-[1_1_220px] text-[14px] text-ink"
                  :data-testid="`pen-${code}`"
                >
                  <span class="font-mono text-[12px] text-accent-text">{{ code }}</span> {{ penOf(code)?.name }}
                </EuCheckLabel>
                <span
                  v-if="pens[code]?.on"
                  class="flex flex-wrap items-end gap-2"
                >
                  <EuField
                    v-if="penOf(code)?.effect === 'credits'"
                    label="Credits"
                    size="s"
                  ><EuInput
                    v-model="pens[code].credits"
                    size="s"
                    inputmode="numeric"
                    class="w-24"
                    :data-testid="`pen-${code}-credits`"
                  /></EuField>
                  <template v-if="penOf(code)?.effect === 'hE' || penOf(code)?.effect === 'hA'">
                    <EuField
                      label="Stunden"
                      size="s"
                    ><EuInput
                      v-model="pens[code].hours"
                      size="s"
                      inputmode="decimal"
                      class="w-20"
                    /></EuField>
                    <EuField
                      label="Bereich"
                      size="s"
                    ><EuInput
                      v-model="pens[code].areaId"
                      as="select"
                      size="s"
                    ><option
                      v-for="a in data.areas"
                      :key="a.id"
                      :value="String(a.id)"
                    >{{ a.name }}</option></EuInput></EuField>
                  </template>
                  <template v-if="['ban', 'noup', 'roles'].includes(penOf(code)?.effect ?? '')">
                    <EuField
                      label="Dauer"
                      size="s"
                    ><EuInput
                      v-model="pens[code].dur"
                      size="s"
                      inputmode="numeric"
                      class="w-17.5"
                    /></EuField>
                    <EuField
                      label="in"
                      size="s"
                    ><EuInput
                      v-model="pens[code].mode"
                      as="select"
                      size="s"
                    ><option value="days">Tage</option><option
                      v-if="penOf(code)?.effect !== 'roles'"
                      value="events"
                    >Events</option></EuInput></EuField>
                  </template>
                  <template v-if="penOf(code)?.effect === 'rlock'">
                    <EuField
                      label="Wochen ab heute"
                      size="s"
                    ><EuInput
                      v-model="pens[code].weeks"
                      size="s"
                      inputmode="numeric"
                      class="w-20"
                    /></EuField>
                    <EuCheckLabel
                      v-model="pens[code].noEarly"
                      class="min-h-9"
                    >keine vorzeitige Beförderung bis zur nächsten</EuCheckLabel>
                  </template>
                  <span
                    v-if="penOf(code)?.effect === 'roles'"
                    class="flex flex-wrap items-center gap-1.5"
                  >
                    <EuChip
                      v-for="id in pens[code].roleIds"
                      :key="id"
                    >{{ roleName(id) }}<button
                      type="button"
                      class="min-h-6 min-w-6 cursor-pointer border-0 bg-transparent text-danger-text"
                      :aria-label="`${roleName(id)} entfernen`"
                      @click="pens[code].roleIds = pens[code].roleIds.filter(x => x !== id)"
                    >×</button></EuChip>
                    <EuInput
                      as="select"
                      size="s"
                      aria-label="Rolle hinzufügen"
                      :value="''"
                      @change="(e: Event) => { const v = Number((e.target as HTMLSelectElement).value); if (v) pens[code]!.roleIds.push(v); (e.target as HTMLSelectElement).value = '' }"
                    >
                      <option value="">+ Rolle …</option>
                      <option
                        v-for="r in data.roles.filter(x => !pens[code]!.roleIds.includes(x.id))"
                        :key="r.id"
                        :value="r.id"
                      >{{ r.name }}</option>
                    </EuInput>
                  </span>
                  <EuField
                    v-if="penOf(code)?.effect === 'degrade'"
                    label="Neuer Rang"
                    size="s"
                  ><EuInput
                    v-model="pens[code].rankId"
                    as="select"
                    size="s"
                  ><optgroup
                    v-for="g in rankGroups"
                    :key="g.label"
                    :label="g.label"
                  ><option
                    v-for="r in g.ranks"
                    :key="r.id"
                    :value="String(r.id)"
                  >{{ r.name }}</option></optgroup></EuInput></EuField>
                  <span
                    v-if="penOf(code)?.effect === 'degrade' && data.lowerRanks.find(r => String(r.id) === pens[code]!.rankId)?.careerChange"
                    class="text-[12px] text-warn-text"
                    data-testid="degrade-career-change"
                  >Mit Laufbahnwechsel nach {{ data.lowerRanks.find(r => String(r.id) === pens[code]!.rankId)?.track }}.</span>
                  <span
                    v-if="penOf(code)?.effect === 'expel'"
                    class="text-[12px] text-danger-text"
                  >Entlässt das Mitglied sofort (trägt aus kommenden Missionen aus).</span>
                </span>
              </li>
            </ul>
            <EuField
              label="Begründung / Sachverhalt"
              size="s"
            >
              <EuInput
                v-model="f.why"
                as="textarea"
                rows="2"
              />
            </EuField>
            <div>
              <EuButton
                variant="primary"
                :disabled="busy"
                data-testid="matrix-submit"
                @click="submit"
              >
                Sanktion verhängen
              </EuButton>
            </div>
          </template>
        </template>
      </template>
      <span
        v-if="err"
        role="alert"
        class="text-[13px] text-warn-text"
      >{{ err }}</span>
    </div>
  </EuCard>
</template>

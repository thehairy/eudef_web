<script setup lang="ts">
/*
 * 06.5 Sanktionen (Recht „Sanktionsstaffel bearbeiten“, AD-16), aufgebaut wie die Demo: Wartezeit-Staffel, Stufen für
 * wiederholtes Fehlen in derselben Rolle, Sanktionsmatrix (Vergehen, Stufen, erlaubte und automatische Strafen),
 * Punkte & Abbau, Hinweis-Schwellen, Strafenkatalog und Ebenen. Gespeichert wird beim Verlassen eines Feldes.
 */
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Sanktionen · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/sanctions')
type Data = NonNullable<typeof data.value>
type Offense = Data['offenses'][number]
type Stage = Offense['stages'][number]

async function send(action: Record<string, unknown>, done?: string) {
  try {
    const res = await $fetch('/api/admin/sanctions', { method: 'POST', body: action })
    if (done) toast.add({ title: done, color: 'success' })
    await refresh()
    return res
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refresh()
    return null
  }
}
const val = (e: Event) => (e.target as HTMLInputElement).value
const num = (v: string, d: number) => {
  const n = Number(String(v).replace(',', '.'))
  return String(v).trim() !== '' && Number.isFinite(n) && n >= 0 ? n : d
}
const de = (n: number) => String(n).replace('.', ',')

/* ---------- Staffel und Rollenregel ---------- */
type RoleStage = Data['rules']['roleStages'][number]
function saveRules(patch: { stages?: Data['rules']['stages'], roleStages?: RoleStage[] }) {
  if (!data.value) return
  const r = data.value.rules
  return send({ type: 'rules.save', rules: { stages: patch.stages ?? r.stages, roleStages: patch.roleStages ?? r.roleStages } })
}
function setRoleStage(i: number, patch: Partial<RoleStage>) {
  return saveRules({ roleStages: data.value!.rules.roleStages.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
}
function addRoleStage() {
  const rs = data.value!.rules.roleStages
  const last = rs.at(-1)
  return saveRules({ roleStages: [...rs, last ? { ...last, n: last.n + 1 } : { n: 2, block: true, blockDays: 30, down: true, downDays: 30, downMode: 'step', scope: 'role' }] })
}
const roleStageRange = (i: number) => {
  const st = data.value!.rules.roleStages
  const a = st[i]!.n
  const b = st[i + 1]?.n
  return b == null ? `das ${a}. und jedes weitere` : b - 1 === a ? `das ${a}.` : `das ${a}. bis ${b - 1}.`
}
const dupRoleN = (i: number) => data.value!.rules.roleStages.filter(x => x.n === data.value!.rules.roleStages[i]!.n).length > 1
function setStage(i: number, k: 'n' | 'hours' | 'days', v: string) {
  const st = data.value!.rules.stages.map(x => ({ ...x }))
  st[i]![k] = k === 'hours' ? num(v, st[i]![k]) : Math.round(num(v, st[i]![k]))
  return saveRules({ stages: st })
}
const stageRange = (i: number) => {
  const st = data.value!.rules.stages
  const a = st[i]!.n
  const b = st[i + 1]?.n
  return b == null ? `${a}. und jedes weitere` : b - 1 === a ? `${a}.` : `${a}. bis ${b - 1}.`
}
const dupN = (i: number) => data.value!.rules.stages.filter(x => x.n === data.value!.rules.stages[i]!.n).length > 1
const example = computed(() => {
  const st = data.value?.rules.stages ?? []
  return st.length ? `Beispiel: Ab dem ${st[0]!.n}. Fehlen ${de(st[0]!.hours)} h Wartezeit für ${st[0]!.days} Tage.` : ''
})

/* ---------- Matrix ---------- */
const sel = ref<number | null>(null)
watch(data, (d) => {
  if (d && !d.offenses.some(o => o.id === sel.value)) sel.value = d.offenses[0]?.id ?? null
}, { immediate: true })
const off = computed(() => data.value?.offenses.find(o => o.id === sel.value) ?? null)
const AUTO_OPTS = [
  { v: '', l: '— nein —' },
  { v: 'training_absence', l: 'bei Ausbildung' },
  { v: 'drill_absence', l: 'beim Manöver' },
] as const
const effOf = (code: string) => data.value?.penalties.find(p => p.code === code)?.effect ?? 'none'
const penName = (code: string) => data.value?.penalties.find(p => p.code === code)?.name ?? code
const lowestLevel = computed(() => data.value?.levels.at(-1)?.id ?? 0)
function saveStage(o: Offense, st: Stage, patch: Partial<Stage> & { exists?: boolean }) {
  const x = { ...st, ...patch }
  return send({
    type: 'stage.save', offenseId: o.id, stage: st.stage, exists: x.exists, levelId: x.levelId ?? lowestLevel.value,
    minText: x.minText, maxText: x.maxText, midText: x.midText, allowed: x.allowed,
    auto: x.auto.map(a => ({ code: a.code, ...(a.frac != null ? { frac: a.frac } : {}), ...(a.weeks != null ? { weeks: a.weeks } : {}), ...(a.days != null ? { days: a.days } : {}), ...(a.credits != null ? { credits: a.credits } : {}) })),
  })
}
function addAuto(o: Offense, st: Stage, code: string) {
  if (!code) return
  const eff = effOf(code)
  const p = eff === 'hE' || eff === 'hA' ? { frac: 1 } : eff === 'rlock' ? { weeks: 4 } : eff === 'ban' || eff === 'noup' ? { days: 14 } : eff === 'credits' ? { credits: 50 } : {}
  return saveStage(o, st, { auto: [...st.auto, { code, ...p }] })
}
function setAuto(o: Offense, st: Stage, i: number, k: 'frac' | 'weeks' | 'days' | 'credits', v: string) {
  const auto = st.auto.map(a => ({ ...a }))
  auto[i]![k] = k === 'frac' ? num(v, auto[i]![k] ?? 1) : Math.round(num(v, auto[i]![k] ?? 0))
  return saveStage(o, st, { auto })
}
const newOffense = ref('')
async function addOffense() {
  const r = await send({ type: 'offense.create', name: newOffense.value || 'Neues Vergehen' }, 'Vergehen angelegt.')
  if (r && 'id' in r && r.id) sel.value = r.id
  newOffense.value = ''
}

/* ---------- Punkte, Hinweis ---------- */
function saveMatrix(patch: Partial<Data['matrix']>) {
  return send({ type: 'matrix.save', matrix: { ...data.value!.matrix, ...patch } })
}
function setPoints(i: number, v: string) {
  const p = [...data.value!.matrix.points] as [number, number, number]
  p[i] = Math.round(num(v, p[i] ?? 0))
  return saveMatrix({ points: p })
}
function saveAlert(k: 'streak' | 'count' | 'months', v: string) {
  const a = data.value!.alert
  return send({ type: 'alert.save', alert: { streak: a.streak, count: a.count, months: a.months, [k]: Math.round(num(v, a[k])) } })
}
</script>

<template>
  <PortalPage
    title="Sanktionen"
  >
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Keine Berechtigung.
    </EuCard>
    <div
      v-else-if="data"
      class="grid grid-cols-1 gap-5 lg:grid-cols-2"
      data-testid="admin-sanctions"
    >
      <p class="m-0 max-w-275 text-[14px] text-ink-soft lg:col-span-2">
        Unentschuldigtes Fehlen führt automatisch zu einer Wartezeit beim Slotten: Wer sanktioniert ist, kann sich erst einige Stunden nach Öffnung der Anmeldung einen Slot nehmen. Zu- und Absagen geht immer. Der Zähler sinkt nie von selbst – zurücksetzen kann ihn, wer „Sanktionen verhängen &amp; Zähler zurücksetzen“ hat (im Dossier, Reiter Dienstakte).
      </p>

      <EuCard
        aria-label="Wartezeit-Staffel"
        label="WARTEZEIT NACH UNENTSCHULDIGTEM FEHLEN"
      >
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[14px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.08em] text-ink-dim">
                <th
                  scope="col"
                  class="px-5 py-2.5 font-medium"
                >
                  AB FEHLEN NR.
                </th>
                <th
                  scope="col"
                  class="px-2 py-2.5 font-medium"
                >
                  GILT FÜR
                </th>
                <th
                  scope="col"
                  class="px-2 py-2.5 font-medium"
                >
                  WARTEZEIT (STUNDEN)
                </th>
                <th
                  scope="col"
                  class="px-2 py-2.5 font-medium"
                >
                  GILT (TAGE AB DEM FEHLEN)
                </th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(st, i) in data.rules.stages"
                :key="i"
                class="border-t border-line"
                data-testid="sanc-stage"
              >
                <td class="px-5 py-2">
                  <EuInput
                    size="s"
                    inputmode="numeric"
                    class="w-17.5"
                    aria-label="Ab Fehlen Nr."
                    :value="st.n"
                    @change="setStage(i, 'n', val($event))"
                  />
                </td>
                <td class="px-2 py-2 text-ink-muted">
                  {{ stageRange(i) }}<template v-if="dupN(i)">
                    <br><span class="text-[12px] text-warn-text">Nummer doppelt</span>
                  </template>
                </td>
                <td class="px-2 py-2">
                  <EuInput
                    size="s"
                    inputmode="decimal"
                    class="w-22.5"
                    aria-label="Wartezeit in Stunden"
                    :value="de(st.hours)"
                    @change="setStage(i, 'hours', val($event))"
                  />
                </td>
                <td class="px-2 py-2">
                  <EuInput
                    size="s"
                    inputmode="numeric"
                    class="w-22.5"
                    aria-label="Gilt Tage"
                    :value="st.days"
                    @change="setStage(i, 'days', val($event))"
                  />
                </td>
                <td class="py-2 pr-5 pl-2 text-right">
                  <EuButton
                    v-if="data.rules.stages.length > 1"
                    size="s"
                    variant="danger"
                    aria-label="Stufe entfernen"
                    @click="saveRules({ stages: data.rules.stages.filter((_, j) => j !== i) })"
                  >
                    Entfernen
                  </EuButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="flex flex-col gap-2 px-5 pt-3 pb-4">
          <EuButton
            size="s"
            variant="accent"
            class="self-start"
            @click="saveRules({ stages: [...data.rules.stages, { n: (data.rules.stages.at(-1)?.n ?? 0) + 1, hours: data.rules.stages.at(-1)?.hours ?? 2, days: 30 }] })"
          >
            + Stufe
          </EuButton>
          <span class="text-[12px] text-ink-dim">Es gilt jeweils die höchste erreichte Stufe; nach der letzten Stufe bleibt es bei ihr. {{ example }}</span>
        </div>
      </EuCard>

      <EuCard
        aria-label="Wiederholtes Fehlen in derselben Rolle"
        label="UNENTSCHULDIGTES FEHLEN IM SLOT · STUFEN JE ROLLE"
      >
        <div
          v-for="(rs, i) in data.rules.roleStages"
          :key="i"
          class="flex flex-col gap-2.5 border-b border-line px-5 py-3.5"
          data-testid="sanc-role-stage"
        >
          <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span class="font-mono text-[11px] tracking-[0.1em] text-accent-text">AB FEHLEN NR.</span>
            <EuInput
              size="s"
              inputmode="numeric"
              class="w-17.5"
              aria-label="Ab Fehlen Nr. in der Rolle"
              :value="rs.n"
              @change="setRoleStage(i, { n: Math.max(1, Math.round(num(val($event), rs.n))) })"
            />
            <span class="text-[13px] text-ink-muted">
              gilt für {{ roleStageRange(i) }} Fehlen<template v-if="dupRoleN(i)">
                · <span class="text-warn-text">Nummer doppelt</span>
              </template>
            </span>
            <EuButton
              size="s"
              variant="danger"
              class="ml-auto"
              aria-label="Stufe entfernen"
              @click="saveRules({ roleStages: data.rules.roleStages.filter((_, j) => j !== i) })"
            >
              Entfernen
            </EuButton>
          </div>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
            <EuCheckLabel
              :model-value="rs.block"
              class="min-w-61 text-[14px] text-ink"
              @update:model-value="setRoleStage(i, { block: $event })"
            >
              Rollensperre
            </EuCheckLabel>
            <EuInput
              size="s"
              inputmode="numeric"
              class="w-17.5"
              aria-label="Rollensperre Tage"
              :value="rs.blockDays"
              @change="setRoleStage(i, { blockDays: Math.round(num(val($event), rs.blockDays)) })"
            />
            <span class="text-[13px] text-ink-muted">Tage</span>
          </div>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
            <EuCheckLabel
              :model-value="rs.down"
              class="min-w-61 text-[14px] text-ink"
              @update:model-value="setRoleStage(i, { down: $event })"
            >
              Herabstufung der Slotfreigabe
            </EuCheckLabel>
            <EuInput
              size="s"
              inputmode="numeric"
              class="w-17.5"
              aria-label="Herabstufung Tage"
              :value="rs.downDays"
              @change="setRoleStage(i, { downDays: Math.round(num(val($event), rs.downDays)) })"
            />
            <span class="text-[13px] text-ink-muted">Tage</span>
            <EuInput
              as="select"
              size="s"
              class="w-45"
              aria-label="Wie weit"
              :value="rs.downMode"
              @change="setRoleStage(i, { downMode: val($event) as 'step' | 'revoke' })"
            >
              <option value="step">
                Eine Stufe herab
              </option>
              <option value="revoke">
                Ganz entziehen
              </option>
            </EuInput>
          </div>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span class="min-w-61 text-[14px] text-ink-soft">Betrifft</span>
            <EuInput
              as="select"
              size="s"
              class="w-auto"
              aria-label="Betrifft"
              :value="rs.scope"
              @change="setRoleStage(i, { scope: val($event) as 'role' | 'area' })"
            >
              <option value="role">
                Nur diese Rolle
              </option>
              <option value="area">
                Alle Rollen des Bereichs
              </option>
            </EuInput>
          </div>
        </div>
        <div class="flex flex-col gap-2 px-5 pt-3 pb-4">
          <EuButton
            size="s"
            variant="accent"
            class="self-start"
            @click="addRoleStage"
          >
            + Stufe
          </EuButton>
          <span class="text-[12px] text-ink-dim">Gezählt wird je Rolle; die Rolle kommt aus dem Slot, den die Person hatte (z. B. Sanitäter). Es gilt die höchste erreichte Stufe, nach der letzten bleibt es bei ihr, und jedes weitere Fehlen startet die Frist neu. Herabstufung: eine Stufe = Frei → 1st → 2nd → keine. Fehlen ohne Slot beim Manöver zählt nur für die Wartezeit. Ohne Stufe gibt es keine Rollen-Sanktion. Gesperrte Rollen kann man nicht nehmen; der Zeus kann trotzdem einteilen.</span>
        </div>
      </EuCard>

      <EuCard
        aria-label="Sanktionsmatrix"
        label="SANKTIONSMATRIX · VERGEHEN, STUFEN & STRAFEN"
        class="lg:col-span-2"
        data-testid="admin-matrix"
      >
        <div class="flex flex-wrap items-stretch">
          <ul class="m-0 flex min-w-60 flex-[0_1_300px] list-none flex-col gap-1 border-r border-line p-2.5">
            <li
              v-for="o in data.offenses"
              :key="o.id"
            >
              <button
                type="button"
                class="min-h-9 w-full cursor-pointer rounded-sm border px-2.5 py-1.5 text-left text-[13px]"
                :class="o.id === sel ? 'border-accent bg-accent-soft text-ink' : 'border-line bg-transparent text-ink-soft'"
                :aria-pressed="o.id === sel"
                @click="sel = o.id"
              >
                {{ o.name }}<span
                  v-if="o.autoSource"
                  class="ml-1 font-mono text-[9px] text-gold-text"
                >AUTO</span>
              </button>
            </li>
            <li>
              <form
                class="flex gap-1"
                @submit.prevent="addOffense"
              >
                <EuInput
                  v-model="newOffense"
                  size="s"
                  placeholder="Neues Vergehen"
                  aria-label="Name des neuen Vergehens"
                  class="min-w-0 flex-auto"
                />
                <EuButton
                  type="submit"
                  size="s"
                  variant="accent"
                >
                  + Vergehen
                </EuButton>
              </form>
            </li>
          </ul>
          <div
            v-if="off"
            class="flex min-w-0 flex-[1_1_520px] flex-col gap-3 px-4.5 py-3.5"
          >
            <div class="flex flex-wrap items-end gap-2.5">
              <EuField
                label="Vergehen"
                size="s"
                class="flex-[1_1_320px]"
              >
                <EuInput
                  size="s"
                  :value="off.name"
                  @change="send({ type: 'offense.update', id: off.id, name: val($event), autoSource: off.autoSource })"
                />
              </EuField>
              <EuField
                label="Automatisch bei unentschuldigtem Fehlen"
                size="s"
                class="flex-[1_1_260px]"
              >
                <EuInput
                  as="select"
                  size="s"
                  :value="off.autoSource ?? ''"
                  @change="send({ type: 'offense.update', id: off.id, name: off.name, autoSource: val($event) || null })"
                >
                  <option
                    v-for="o in AUTO_OPTS"
                    :key="o.v"
                    :value="o.v"
                  >
                    {{ o.l }}
                  </option>
                </EuInput>
              </EuField>
              <EuButton
                size="s"
                variant="danger"
                :disabled="off.records > 0"
                :title="off.records ? `Schon ${off.records}× verhängt` : undefined"
                @click="send({ type: 'offense.delete', id: off.id }, 'Vergehen gelöscht.')"
              >
                Vergehen löschen
              </EuButton>
            </div>
            <div
              v-for="st in off.stages"
              :key="st.stage"
              class="flex flex-col gap-2 rounded-md border border-line px-3 py-2.5"
              :class="!st.exists && 'border-dashed'"
              data-testid="matrix-stage-edit"
            >
              <div class="flex flex-wrap items-end gap-2.5">
                <span class="min-w-15 font-mono text-[11px] tracking-[0.1em] text-accent-text">STUFE {{ st.stage }}</span>
                <template v-if="st.exists">
                  <EuField
                    label="Wer darf (mindestens)"
                    size="s"
                  >
                    <EuInput
                      as="select"
                      size="s"
                      :value="st.levelId ?? ''"
                      @change="saveStage(off, st, { levelId: Number(val($event)) })"
                    >
                      <option
                        v-for="l in data.levels"
                        :key="l.id"
                        :value="l.id"
                      >
                        {{ l.name }}
                      </option>
                    </EuInput>
                  </EuField>
                  <EuButton
                    v-if="st.stage > 1"
                    size="s"
                    variant="ghost"
                    class="ml-auto text-danger-text"
                    @click="saveStage(off, st, { exists: false })"
                  >
                    Stufe entfernen
                  </EuButton>
                </template>
                <EuButton
                  v-else
                  size="s"
                  variant="accent"
                  @click="saveStage(off, st, { exists: true })"
                >
                  + Stufe {{ st.stage }}
                </EuButton>
              </div>
              <template v-if="st.exists">
                <div class="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2">
                  <EuField
                    v-for="[k, l] in ([['minText', 'Min'], ['maxText', 'Max'], ['midText', 'Dazwischen']] as const)"
                    :key="k"
                    :label="l"
                    size="s"
                  >
                    <EuInput
                      size="s"
                      :value="st[k]"
                      @change="saveStage(off, st, { [k]: val($event) })"
                    />
                  </EuField>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[12px] text-ink-muted">Erlaubte Strafen:</span>
                  <EuChip
                    v-for="c in st.allowed"
                    :key="c"
                    :title="penName(c)"
                  >
                    {{ c }}<button
                      type="button"
                      class="min-h-6.5 min-w-6.5 cursor-pointer border-0 bg-transparent text-danger-text"
                      :aria-label="`${c} entfernen`"
                      @click="saveStage(off, st, { allowed: st.allowed.filter(x => x !== c), auto: st.auto.filter(x => x.code !== c) })"
                    >
                      ×
                    </button>
                  </EuChip>
                  <EuInput
                    as="select"
                    size="s"
                    aria-label="Erlaubte Strafe hinzufügen"
                    :value="''"
                    @change="(e: Event) => { const v = val(e); if (v) saveStage(off!, st, { allowed: [...st.allowed, v] }) }"
                  >
                    <option value="">
                      + Strafe …
                    </option>
                    <option
                      v-for="p in data.penalties.filter(x => !st.allowed.includes(x.code))"
                      :key="p.code"
                      :value="p.code"
                    >
                      {{ p.code }} · {{ p.name }}
                    </option>
                  </EuInput>
                </div>
                <div
                  v-if="off.autoSource"
                  class="flex flex-wrap items-end gap-2 border-t border-dashed border-line-strong pt-1.5"
                >
                  <span class="flex-[1_1_100%] text-[12px] text-gold-text">Automatisch verhängt:</span>
                  <span
                    v-for="(a, i) in st.auto"
                    :key="a.code"
                    class="inline-flex flex-wrap items-end gap-1.5 rounded-md border border-gold-line px-2 py-1.5"
                  >
                    <span class="text-[12px]">{{ a.code }} · {{ penName(a.code) }}</span>
                    <EuField
                      v-if="effOf(a.code) === 'hE' || effOf(a.code) === 'hA'"
                      label="× Eventzeit"
                      size="s"
                    >
                      <EuInput
                        size="s"
                        inputmode="decimal"
                        class="w-17.5"
                        :value="de(a.frac ?? 1)"
                        @change="setAuto(off, st, i, 'frac', val($event))"
                      />
                    </EuField>
                    <EuField
                      v-if="effOf(a.code) === 'credits'"
                      label="Credits"
                      size="s"
                    >
                      <EuInput
                        size="s"
                        inputmode="numeric"
                        class="w-20"
                        :value="a.credits ?? 0"
                        @change="setAuto(off, st, i, 'credits', val($event))"
                      />
                    </EuField>
                    <EuField
                      v-if="effOf(a.code) === 'rlock'"
                      label="Wochen"
                      size="s"
                    >
                      <EuInput
                        size="s"
                        inputmode="numeric"
                        class="w-17.5"
                        :value="a.weeks ?? 0"
                        @change="setAuto(off, st, i, 'weeks', val($event))"
                      />
                    </EuField>
                    <EuField
                      v-if="effOf(a.code) === 'ban' || effOf(a.code) === 'noup'"
                      label="Tage"
                      size="s"
                    >
                      <EuInput
                        size="s"
                        inputmode="numeric"
                        class="w-17.5"
                        :value="a.days ?? 0"
                        @change="setAuto(off, st, i, 'days', val($event))"
                      />
                    </EuField>
                    <button
                      type="button"
                      class="min-h-6.5 min-w-6.5 cursor-pointer border-0 bg-transparent text-danger-text"
                      aria-label="Entfernen"
                      @click="saveStage(off, st, { auto: st.auto.filter((_, j) => j !== i) })"
                    >×</button>
                  </span>
                  <EuInput
                    as="select"
                    size="s"
                    aria-label="Automatische Strafe hinzufügen"
                    :value="''"
                    @change="(e: Event) => addAuto(off!, st, val(e))"
                  >
                    <option value="">
                      + automatisch …
                    </option>
                    <option
                      v-for="c in st.allowed.filter(x => !st.auto.some(a => a.code === x))"
                      :key="c"
                      :value="c"
                    >
                      {{ c }} · {{ penName(c) }}
                    </option>
                  </EuInput>
                </div>
              </template>
            </div>
          </div>
        </div>
      </EuCard>

      <EuCard
        aria-label="Punkte und Abbau"
        label="PUNKTE & ABBAU"
      >
        <div class="flex flex-wrap items-end gap-3 px-5 py-3.5">
          <EuField
            v-for="(p, i) in data.matrix.points"
            :key="i"
            :label="`Punkte Stufe ${i + 1}`"
            size="s"
          >
            <EuInput
              size="s"
              inputmode="numeric"
              class="w-20"
              :value="p"
              @change="setPoints(i, val($event))"
            />
          </EuField>
          <EuField
            v-for="[k, l] in ([['limit', 'Warnung ab Punkten'], ['decayDays', '1 Punkt Abbau je (Tage)'], ['stageDays', 'Rückstufung nach (Tagen)'], ['escalation', 'Gleiche Stufe × bis nächste Stufe']] as const)"
            :key="k"
            :label="l"
            size="s"
          >
            <EuInput
              size="s"
              inputmode="numeric"
              class="w-22.5"
              :value="data.matrix[k]"
              @change="saveMatrix({ [k]: Math.round(num(val($event), data.matrix[k])) })"
            />
          </EuField>
          <span class="flex-[1_1_100%] text-[12px] text-ink-dim">Punkteabbau: Ab dem ältesten offenen Eintrag fällt alle X Tage genau 1 Punkt weg – immer vom ältesten Eintrag zuerst; ist er aufgebraucht, geht es ohne Pause mit dem nächsten weiter. Die Stufe gilt je Vergehen: Wer z. B. zweimal mit Stufe 1 desselben Vergehens sanktioniert wurde, wird beim nächsten Mal mit Stufe 2 sanktioniert; nach der Rückstufungszeit ohne erneutes gleiches Vergehen geht es eine Stufe zurück. Ab der Warnschwelle zeigt das Dossier einen Hinweis; den Ausschluss beschließt ein Mensch.</span>
        </div>
      </EuCard>

      <EuCard
        aria-label="Hinweis bei wiederholtem Fehlen"
        label="HINWEIS BEI WIEDERHOLTEM FEHLEN (HAUPTEVENTS & OFFDUTYS)"
      >
        <div class="flex flex-wrap items-end gap-3 px-5 py-3.5">
          <EuField
            v-for="[k, l] in ([['streak', 'Unentschuldigt in Folge'], ['count', 'oder insgesamt'], ['months', 'in den letzten (Monaten)']] as const)"
            :key="k"
            :label="l"
            size="s"
          >
            <EuInput
              size="s"
              inputmode="numeric"
              class="w-22.5"
              :value="data.alert[k]"
              @change="saveAlert(k, val($event))"
            />
          </EuField>
          <span class="flex-[1_1_100%] text-[12px] text-ink-dim">Bei Hauptevents und Offdutys gibt es keine automatische Matrix-Strafe – nur die Wartezeit beim Slotten. Wird eine der Schwellen erreicht, erscheint auf dem Dashboard aller, die Sanktionen verhängen dürfen, ein Hinweis zum Prüfen. 0 = aus.</span>
        </div>
      </EuCard>

      <EuCard
        aria-label="Strafenkatalog"
        label="STRAFENKATALOG"
      >
        <ul class="m-0 list-none py-1.5">
          <li
            v-for="p in data.penalties"
            :key="p.id"
            class="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-1.5"
          >
            <span class="min-w-8 font-mono text-[12px] text-accent-text">{{ p.code }}</span>
            <EuInput
              size="s"
              class="flex-[1_1_240px]"
              :aria-label="`Bezeichnung ${p.code}`"
              :value="p.name"
              @change="send({ type: 'penalty.update', id: p.id, name: val($event) })"
            />
            <span class="flex-[1_1_220px] text-[12px] text-ink-muted">{{ p.effectText }}</span>
          </li>
        </ul>
      </EuCard>

      <EuCard
        aria-label="Ebenen"
        label="EBENEN (HÖCHSTE ZUERST)"
      >
        <ul class="m-0 flex list-none flex-col gap-1 px-5 py-2.5 text-[13px]">
          <li
            v-for="l in data.levels"
            :key="l.id"
          >
            <strong>{{ l.name }}</strong> <span class="font-mono text-[11px] text-ink-muted">· Berechtigung {{ l.permission }}</span>
          </li>
          <li class="text-[12px] text-ink-dim">
            Eine höhere Ebene darf alles, was die niedrigeren dürfen. Die Zeus einer Mission (auf einem Zeus-Slot) haben für Vergehen in dieser Mission die Ebene Zeus/Admin.
          </li>
        </ul>
      </EuCard>
    </div>
  </PortalPage>
</template>

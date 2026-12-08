<script setup lang="ts">
/*
 * Ausbildungscenter, je Bereich: Skilltree-Meldungen (Phase 4). LMS-Skill + Bedingungen; das Portal meldet den Skill
 * einmal je verknüpftem Mitglied, sobald die Bedingungen erfüllt sind – auch wer sie beim Speichern schon erfüllt
 * (Entscheidung thehairy 07.12.2026).
 */
import { type RuleCondition, ruleConditionsText } from '@eudef/domain'
import { apiError } from '~/utils/format'

interface Area { id: number, name: string }
interface Role { id: number, name: string, areaId: number, disabled: boolean }
interface Milestone { id: number, name: string, areaId: number }
interface Catalog { projectId: string, name: string, areaId: number | null, skills: { id: string, name: string, subject: string }[], error: string | null }
export interface SkilltreeReportRow {
  id: number
  areaId: number
  lmsProjectId: string
  lmsSkillId: string
  lmsName: string
  conditions: RuleCondition[]
  counts: Record<'ok' | 'approval' | 'error', number>
}

const props = defineProps<{
  area: Area
  areas: Area[]
  roles: Role[]
  milestones: Milestone[]
  reports: SkilltreeReportRow[]
  catalog: Catalog[] | null
  catalogBusy: boolean
}>()
const emit = defineEmits<{ changed: [], needCatalog: [] }>()
const toast = useToast()

const roleName = (id: number) => props.roles.find(r => r.id === id)?.name ?? 'Unbekannte Rolle'
const areaName = (id: number) => props.areas.find(a => a.id === id)?.name ?? 'Unbekannter Bereich'
const milestoneName = (id: number) => props.milestones.find(m => m.id === id)?.name ?? 'Unbekannter Meilenstein'
const labels = { role: roleName, area: areaName, milestone: milestoneName }

/** Editor: id null = neue Meldung */
const edit = ref<{ id: number | null, project: string, skill: string, conditions: RuleCondition[] } | null>(null)
const busy = ref(false)
const project = computed(() => props.catalog?.find(p => p.projectId === edit.value?.project) ?? null)
const subjects = computed(() => {
  const out = new Map<string, { id: string, name: string }[]>()
  for (const k of project.value?.skills ?? []) {
    const list = out.get(k.subject) ?? []
    list.push(k)
    out.set(k.subject, list)
  }
  return [...out.entries()].map(([subject, items]) => ({ subject, items }))
})
function open(r: SkilltreeReportRow | null) {
  emit('needCatalog')
  const firstRole = props.roles.find(x => x.areaId === props.area.id && !x.disabled)
  edit.value = r
    ? { id: r.id, project: r.lmsProjectId, skill: r.lmsSkillId, conditions: structuredClone(toRaw(r.conditions)) }
    : { id: null, project: '', skill: '', conditions: [firstRole ? { kind: 'roleHours', roleId: firstRole.id, hours: 10 } : { kind: 'areaHours', areaId: props.area.id, type: 'operation', hours: 10 }] }
  suggestProject()
}
/** Projekt des Bereichs vorschlagen, sobald die Liste da ist (sie kann schon geladen sein) */
function suggestProject() {
  const c = props.catalog
  if (c && edit.value && !edit.value.project) edit.value.project = (c.find(p => p.areaId === props.area.id) ?? c[0])?.projectId ?? ''
}
watch(() => props.catalog, suggestProject)

async function post(body: Record<string, unknown>, ok: (r: { due?: number } | undefined) => string) {
  busy.value = true
  try {
    const r = await $fetch<{ due?: number } | undefined>('/api/admin/skilltree/reports', { method: 'POST', body })
    toast.add({ title: ok(r ?? undefined), color: 'success' })
    emit('changed')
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
  const e = edit.value
  if (!e || !e.project || !e.skill) return
  const lmsName = project.value?.skills.find(k => k.id === e.skill)?.name ?? e.skill
  const report = { areaId: props.area.id, lmsProjectId: e.project, lmsSkillId: e.skill, lmsName, conditions: e.conditions }
  const ok = await post(e.id === null ? { op: 'add', report } : { op: 'update', id: e.id, report }, r =>
    `Skilltree-Meldung „${lmsName}“ gespeichert.${r?.due ? ` ${r.due} Mitglied(er) erfüllen sie schon und werden in den nächsten Minuten gemeldet.` : ''}`)
  if (ok) edit.value = null
}
const confirmId = ref<number | null>(null)
async function remove(r: SkilltreeReportRow) {
  if (confirmId.value !== r.id) {
    confirmId.value = r.id
    return
  }
  confirmId.value = null
  await post({ op: 'delete', id: r.id }, () => `Skilltree-Meldung „${r.lmsName || r.lmsSkillId}“ gelöscht.`)
}
const syncing = ref(false)
async function sync() {
  syncing.value = true
  try {
    const res = await $fetch<{ status: 'ok' | 'locked' | 'error', result?: { sent: number, approval: number, already?: number, errors: number, deferred: number } | null }>('/api/admin/skilltree/reports/sync', { method: 'POST' })
    if (res.status === 'locked') toast.add({ title: 'Die Meldungen laufen gerade schon.', color: 'warning' })
    else if (res.status === 'error') toast.add({ title: 'Melden an den Skilltree fehlgeschlagen.', color: 'error' })
    else {
      const r = res.result
      toast.add({
        title: r ? `Fertig: ${r.sent} gemeldet, ${r.approval} zur Genehmigung${r.already ? `, ${r.already} hatten ihn schon` : ''}${r.errors ? `, ${r.errors} Fehler` : ''}${r.deferred ? `, ${r.deferred} im nächsten Lauf` : ''}.` : 'Skilltree ist nicht eingerichtet.',
        color: r?.errors ? 'warning' : 'success',
      })
      emit('changed')
    }
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    syncing.value = false
  }
}
const projectName = (id: string) => props.catalog?.find(p => p.projectId === id)?.name ?? id
</script>

<template>
  <div
    class="flex flex-col gap-2 border-b border-line px-4 py-3.5"
    data-testid="tc-reports"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <EuLabel
        as="h4"
        class="m-0"
      >
        SKILLTREE-MELDUNGEN
      </EuLabel>
      <EuButton
        v-if="reports.length"
        size="s"
        variant="ghost"
        :disabled="syncing"
        data-testid="tc-reports-sync"
        @click="sync"
      >
        <template v-if="syncing">
          Meldet …
        </template>
        <template v-else>
          <EuGlyph name="refresh" /> Jetzt melden
        </template>
      </EuButton>
    </div>
    <p class="m-0 text-[12px] text-ink-muted">
      Das Portal meldet den Skill im Skilltree, sobald ein verknüpftes Mitglied die Bedingungen erfüllt – einmal je
      Mitglied, auch wer sie schon vorher erfüllt hat. Den Skill im Skilltree ohne
      Selbstmeldung anlegen, sonst landet jede Meldung als Genehmigungsanfrage.
    </p>
    <div
      v-for="r in reports"
      :key="r.id"
      class="flex flex-col gap-1 rounded-sm border border-line bg-surface-100 px-3 py-2"
      data-testid="tc-report"
    >
      <div class="flex flex-wrap items-center gap-2 text-[13px]">
        <EuChip
          size="s"
          variant="dim"
        >
          SKILLTREE
        </EuChip>
        <b class="text-ink">{{ r.lmsName || r.lmsSkillId }}</b>
        <span class="text-ink-muted">· {{ projectName(r.lmsProjectId) }}</span>
        <span
          class="ml-auto font-mono text-[11px] text-ink-muted"
          data-testid="tc-report-counts"
        >
          {{ r.counts.ok }} gemeldet · {{ r.counts.approval }} Genehmigung<template v-if="r.counts.error"> · <span class="text-warn-text">{{ r.counts.error }} Fehler</span></template>
        </span>
      </div>
      <p class="m-0 text-[12px] text-ink-soft">
        Wenn {{ ruleConditionsText(r.conditions, labels) }}
      </p>
      <div
        v-if="edit?.id !== r.id"
        class="flex flex-wrap gap-2"
      >
        <EuButton
          size="s"
          variant="ghost"
          data-testid="tc-report-edit"
          @click="open(r)"
        >
          Bearbeiten
        </EuButton>
        <EuButton
          size="s"
          variant="danger"
          :disabled="busy"
          data-testid="tc-report-delete"
          @click="remove(r)"
        >
          {{ confirmId === r.id ? 'Wirklich löschen?' : 'Löschen' }}
        </EuButton>
      </div>
    </div>

    <div
      v-if="edit"
      class="flex flex-col gap-2 rounded-sm border border-dashed border-line px-3 py-2.5"
      data-testid="tc-report-editor"
    >
      <span
        v-if="catalogBusy && !catalog"
        class="text-[13px] text-ink-muted"
      >Liste wird aus dem Skilltree geladen …</span>
      <div
        v-else
        class="flex flex-wrap items-center gap-2"
      >
        <span class="text-[13px] text-ink-soft">Skill</span>
        <EuInput
          v-model="edit.project"
          as="select"
          size="s"
          class="w-48"
          aria-label="Skilltree-Projekt"
          data-testid="tc-report-project"
          @change="edit.skill = ''"
        >
          <option
            v-for="p in catalog ?? []"
            :key="p.projectId"
            :value="p.projectId"
          >
            {{ p.name }}
          </option>
        </EuInput>
        <EuInput
          v-model="edit.skill"
          as="select"
          size="s"
          class="w-72 max-w-full"
          aria-label="Skill im Skilltree"
          data-testid="tc-report-skill"
        >
          <option
            value=""
            disabled
          >
            Skill wählen …
          </option>
          <optgroup
            v-for="sg in subjects"
            :key="sg.subject"
            :label="sg.subject"
          >
            <option
              v-for="k in sg.items"
              :key="k.id"
              :value="k.id"
            >
              {{ k.name }}
            </option>
          </optgroup>
        </EuInput>
        <span
          v-if="project?.error"
          class="text-[12px] text-warn-text"
        >{{ project.error }}</span>
      </div>
      <TrainingConditions
        v-model="edit.conditions"
        :areas="areas"
        :roles="roles"
        :milestones="milestones"
        :area-id="area.id"
        testid="tc-report"
      />
      <div class="flex flex-wrap gap-2">
        <EuButton
          size="s"
          variant="primary"
          :disabled="busy || !edit.project || !edit.skill || !edit.conditions.length"
          data-testid="tc-report-save"
          @click="save"
        >
          Speichern
        </EuButton>
        <EuButton
          size="s"
          variant="ghost"
          @click="edit = null"
        >
          Abbrechen
        </EuButton>
      </div>
    </div>
    <div v-else>
      <EuButton
        size="s"
        variant="accent"
        data-testid="tc-report-add"
        @click="open(null)"
      >
        + Skilltree-Meldung
      </EuButton>
    </div>
  </div>
</template>

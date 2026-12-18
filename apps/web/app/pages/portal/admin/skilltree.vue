<script setup lang="ts">
/*
 * Adminpanel › Verbindungen › Skilltree (LMS): Stufe 1 der Anbindung.
 * „Skilltree verwalten“ richtet Adresse und Projekte mit Client-Secret ein (WUN-82). Auch alle mit „Meilensteine vergeben“ bestätigen die
 * Verknüpfungsanfragen der Mitglieder (Konto › Skilltree) und können Verknüpfungen lösen.
 */
import { apiError, fmtDay, fmtWhen } from '~/utils/format'
import { type SkilltreeSyncResult, syncText } from '~/utils/skilltree-sync'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Skilltree · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/skilltree')
const busy = ref<string | null>(null)

async function call<T>(key: string, fn: () => Promise<T>, ok?: (r: T) => string | null): Promise<T | null> {
  busy.value = key
  try {
    const r = await fn()
    const msg = ok?.(r)
    if (msg) toast.add({ title: msg, color: 'success' })
    await refresh()
    return r
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return null
  }
  finally {
    busy.value = null
  }
}

/* Einstellungen (nur mit „Skilltree verwalten“) */
interface ProjectRow { projectId: string, name: string, areaId: number | null, secret: string, clearSecret: boolean, secretState: 'stored' | 'unreadable' | 'missing' }
const form = reactive<{ enabled: boolean, url: string, projects: ProjectRow[] }>({ enabled: false, url: '', projects: [] })
watch(() => data.value?.settings, (st) => {
  if (!st) return
  form.enabled = st.enabled
  form.url = st.url
  form.projects = st.projects.map(p => ({ ...p, secret: '', clearSecret: false }))
}, { immediate: true })
function addProject() {
  form.projects.push({ projectId: '', name: '', areaId: null, secret: '', clearSecret: false, secretState: 'missing' })
}
const removeProject = (i: number) => form.projects.splice(i, 1)
/** Reihenfolge = Reihenfolge im Profil, in der Lernansicht und im Ausbildungscenter (wirkt nach „Speichern“) */
function moveProject(i: number, dir: -1 | 1) {
  const j = i + dir
  if (j < 0 || j >= form.projects.length) return
  const [p] = form.projects.splice(i, 1)
  form.projects.splice(j, 0, p!)
}
const SECRET_STATE: Record<ProjectRow['secretState'], string> = {
  stored: 'gespeichert (verschlüsselt)',
  unreadable: 'nicht lesbar – NUXT_SECRET_KEY geändert? Bitte neu eingeben.',
  missing: 'nicht gesetzt',
}
function saveSettings() {
  const body = {
    enabled: form.enabled,
    url: form.url,
    projects: form.projects.filter(p => p.projectId.trim()).map(p => ({
      projectId: p.projectId,
      name: p.name,
      areaId: p.areaId,
      ...(p.secret ? { secret: p.secret } : p.clearSecret ? { secret: '' } : {}),
    })),
  }
  return call('settings', () => $fetch('/api/admin/skilltree/settings', { method: 'POST', body }), () => 'Skilltree-Anbindung gespeichert.')
}

const testUser = ref('')
const testResult = ref<{ status: string, username: string, projects: { projectId: string, ok: boolean, message: string }[] } | null>(null)
async function test() {
  const r = await call('test', () => $fetch('/api/admin/skilltree/test', { method: 'POST', body: testUser.value ? { username: testUser.value } : {} }))
  if (r) testResult.value = r
}

/* Phase 4: „Meldung testen“ – meldet wirklich ins LMS (Testprojekt) */
interface ReportTest {
  username: string
  ok: boolean
  mode: 'plain' | 'csrf' | null
  result: { skillApplied?: boolean | null, explanation?: string | null, pointsEarned?: number | null, completed?: { type?: string | null, name?: string | null, id?: string | null }[] | null } | null
  attempts: { mode: 'plain' | 'csrf', status: number | null, detail: string }[]
  after: { name: string | null, points: number | null, totalPoints: number | null, achieved: boolean, approval: { requested: boolean, approved: boolean } | null } | null
}
const reportProject = ref('')
const reportSkill = ref('')
const reportResult = ref<ReportTest | null>(null)
const reportProjects = computed(() => (data.value?.settings.projects ?? []).filter(p => p.secretState === 'stored'))
watch(reportProjects, (list) => {
  if (!list.some(p => p.projectId === reportProject.value)) reportProject.value = list.find(p => /test/i.test(p.projectId))?.projectId ?? list[0]?.projectId ?? ''
}, { immediate: true })
async function reportTest() {
  const body = { projectId: reportProject.value, skillId: reportSkill.value, ...(testUser.value ? { username: testUser.value } : {}) }
  const r = await call('report', () => $fetch<ReportTest>('/api/admin/skilltree/report-test', { method: 'POST', body }))
  if (r) reportResult.value = r
}
const MODE: Record<'plain' | 'csrf', string> = { plain: 'nur Token', csrf: 'Token + XSRF' }

/* Anfragen und Verknüpfungen */
const probes = ref<Record<number, { projects: { name: string, level: number, totalLevels: number, points: number, error: string | null }[] }>>({})
async function probe(memberId: number) {
  const r = await call(`probe-${memberId}`, () => $fetch(`/api/admin/skilltree/links/${memberId}/probe`))
  if (r) probes.value = { ...probes.value, [memberId]: r }
}
const confirmLink = (memberId: number, name: string) => call(`confirm-${memberId}`, () => $fetch(`/api/admin/skilltree/links/${memberId}/confirm`, { method: 'POST' }), () => `Verknüpfung von ${name} bestätigt.`)
const removeLink = (memberId: number, name: string, pending: boolean) => call(`remove-${memberId}`, () => $fetch(`/api/admin/skilltree/links/${memberId}`, { method: 'DELETE' }), () => (pending ? `Anfrage von ${name} abgelehnt.` : `Verknüpfung von ${name} gelöst.`))
const fmtPoints = (n: number) => n.toLocaleString('de-DE')

/*
 * BUG-31: „Skills prüfen“ fragt für ein verknüpftes Konto sofort alle Skills/Abzeichen ab, die das Portal nutzt,
 * trägt Neues ein (wie der Job alle 15 Minuten) und zeigt je Freigabe-Regel, warum sie (nicht) greift.
 */
type CheckResult = Awaited<ReturnType<typeof runCheck>>
const runCheck = (memberId: number) => $fetch(`/api/admin/skilltree/links/${memberId}/check`, { method: 'POST' })
const checks = ref<Record<number, NonNullable<CheckResult>>>({})
async function check(memberId: number) {
  const r = await call(`check-${memberId}`, () => runCheck(memberId))
  if (r) checks.value = { ...checks.value, [memberId]: r }
}
const lmsDay = (iso: string) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium' }).format(new Date(iso))
type Goal = NonNullable<CheckResult>['goals'][number]
function goalText(g: Goal) {
  if (g.status === 'granted') return `vergeben${g.grantedAt ? ` am ${fmtWhen(g.grantedAt)}` : ''}`
  if (g.status === 'have') return 'Stufe ist schon vorhanden, die Regel vergibt darum nichts'
  if (g.status === 'blocked') return 'Rolle ist für diese Person verboten oder gesperrt'
  if (g.status === 'rule') return 'erfüllt, gilt als „Regel“ solange die Bedingungen stimmen'
  const open = g.parts.filter(p => !p.met).map(p => p.text)
  return open.length ? `offen: ${open.join(' · ')}` : 'offen'
}
const GOAL_LABEL: Record<Goal['status'], string> = { granted: 'Vergeben', have: 'Schon vorhanden', blocked: 'Gesperrt', rule: 'Regel', open: 'Offen' }
const GOAL_CHIP: Record<Goal['status'], 'ok' | 'pending' | 'muted' | 'danger' | 'rule'> = { granted: 'ok', have: 'muted', blocked: 'danger', rule: 'rule', open: 'pending' }
/*
 * Rücknahmen (Wunsch thehairy 18.12.2026): täglich automatisch (mit Schutz gegen Massenrücknahme); „Jetzt abgleichen“
 * zeigt zusätzlich, was der Skilltree nicht mehr als erreicht meldet, und entfernt es erst nach Bestätigung.
 */
const revoke = computed(() => data.value?.revoke ?? null)
type Preview = NonNullable<Awaited<ReturnType<typeof loadPreview>>>
const loadPreview = () => $fetch('/api/admin/skilltree/revocations')
const preview = ref<Preview | null>(null)
const revKey = (r: Preview['revocations'][number]) => `${r.memberId}|${r.projectId}|${r.kind}:${r.ref}`
const picked = ref<Set<string>>(new Set())
const confirming = ref(false)
function togglePick(key: string, on: boolean) {
  const next = new Set(picked.value)
  if (on) next.add(key)
  else next.delete(key)
  picked.value = next
}
async function applyRevocations() {
  const list = (preview.value?.revocations ?? []).filter(r => picked.value.has(revKey(r)))
  const apply = list.map(r => ({ memberId: r.memberId, projectId: r.projectId, kind: r.kind, ref: r.ref }))
  const r = await call('revoke-apply', () => $fetch('/api/admin/skilltree/revocations', { method: 'POST', body: { apply } }))
  confirming.value = false
  if (!r) return
  toast.add({
    title: `${r.revoked} Eintrag/Einträge entfernt.${r.skipped ? ` ${r.skipped} meldet der Skilltree inzwischen wieder als erreicht – nicht entfernt.` : ''}`,
    color: 'success',
  })
  preview.value = await loadPreview().catch(() => null)
  picked.value = new Set()
}
/* Alle Konten jetzt abgleichen (sonst alle 15 Minuten), danach weggefallene Skills zeigen */
async function syncAll() {
  const r = await call('sync', () => $fetch<{ status: 'ok' | 'locked' | 'error', error?: string, result?: SkilltreeSyncResult | null }>('/api/admin/skilltree/milestones/sync', { method: 'POST' }))
  if (!r) return
  if (r.status === 'locked') toast.add({ title: 'Der Abgleich läuft gerade schon.', color: 'warning' })
  else if (r.status === 'error') toast.add({ title: 'Abgleich mit dem Skilltree fehlgeschlagen.', color: 'error' })
  else toast.add({ title: r.result ? syncText(r.result) : 'Skilltree ist nicht eingerichtet.', color: r.result?.errors ? 'warning' : 'success' })
  const p = await call('sync', () => loadPreview())
  if (!p) return
  preview.value = p
  picked.value = new Set(p.revocations.map(revKey))
  confirming.value = false
  if (p.revocations.length) toast.add({ title: `${p.revocations.length} Eintrag/Einträge meldet der Skilltree nicht mehr als erreicht – bitte unten bestätigen.`, color: 'warning' })
}
/* Gespeicherte Projekte: ihre ID bleibt fest (sonst hinge das Secret am falschen Projekt) */
const savedIds = computed(() => new Set(data.value?.settings.projects.map(p => p.projectId) ?? []))
const projectNames = computed(() => (data.value?.settings.projects ?? []).map(p => p.name || p.projectId).join(', '))
const canEdit = computed(() => !!data.value?.canEditSettings)
const requests = computed(() => data.value?.requests ?? [])
const links = computed(() => data.value?.links ?? [])
const testOk = computed(() => !!testResult.value?.projects.length && testResult.value.projects.every(p => p.ok))
</script>

<template>
  <PortalPage title="Skilltree">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-225 text-[14px] leading-normal text-ink-soft">
        Das Portal liest den Ausbildungsstand aus dem <b class="text-ink">Skilltree</b> (LMS) über dessen offizielle
        Schnittstelle: Je Projekt holt es mit dem <b class="text-ink">Client-Secret</b> ein Token für das verknüpfte Konto
        eines Mitglieds und zeigt Level und Punkte im Profil unter „Ausbildungen“. Mitglieder fragen die Verknüpfung unter
        Konto an; hier bestätigt sie jemand mit „Meilensteine vergeben“, damit niemand fremden Fortschritt einsehen kann.
      </p>

      <EuCard data-testid="st-settings">
        <EuCardHead>
          <EuLabel>VERBINDUNG</EuLabel>
          <span class="flex flex-wrap items-center gap-2">
            <EuChip
              :variant="data.settings.ready ? 'ok' : 'dim'"
              size="s"
              data-testid="st-state"
            >{{ data.settings.ready ? 'An' : data.settings.enabled ? 'Unvollständig' : 'Aus' }}</EuChip>
          </span>
        </EuCardHead>
        <div class="flex flex-col gap-3.5 px-5 py-3.5">
          <form
            v-if="data.canEditSettings"
            class="flex flex-col gap-3.5"
            @submit.prevent="saveSettings"
          >
            <EuCheckLabel
              v-model="form.enabled"
              data-testid="st-enabled"
            >
              Skilltree-Anbindung eingeschaltet (Verknüpfen im Konto, Fortschritt im Profil)
            </EuCheckLabel>
            <EuField
              label="Adresse"
              :hint="data.settings.urlFromEnv ? 'Vorbelegung aus NUXT_PUBLIC_SKILLTREE_URL' : 'dieselbe Adresse wie im Browser, ohne / am Ende'"
              class="max-w-120"
            >
              <EuInput
                v-model="form.url"
                maxlength="255"
                placeholder="https://lms.eudef.eu"
                data-testid="st-url"
              />
            </EuField>

            <div class="flex flex-col gap-2">
              <EuLabel>PROJEKTE</EuLabel>
              <p class="m-0 text-[12px] text-ink-dim">
                Projekt-ID und Client-Secret stehen im Skilltree unter Projekt → Access → Trusted Client
                Properties. Das Secret wird verschlüsselt gespeichert und nie wieder angezeigt. Die Reihenfolge (↑/↓) gilt im Profil,
                in der Lernansicht und im Ausbildungscenter.
              </p>
              <div
                v-for="(p, i) in form.projects"
                :key="i"
                class="grid gap-3 rounded-md border border-line px-3.5 py-3 grid-cols-[repeat(auto-fill,minmax(180px,1fr))]"
                data-testid="st-project"
              >
                <EuField label="Projekt-ID">
                  <EuInput
                    v-model="p.projectId"
                    size="s"
                    maxlength="128"
                    :disabled="savedIds.has(p.projectId)"
                    data-testid="st-project-id"
                  />
                </EuField>
                <EuField label="Name im Portal">
                  <EuInput
                    v-model="p.name"
                    size="s"
                    maxlength="128"
                    placeholder="z. B. Grundausbildung"
                    data-testid="st-project-name"
                  />
                </EuField>
                <EuField
                  label="Client-Secret"
                  :hint="`Stand: ${SECRET_STATE[p.secretState]}`"
                >
                  <EuInput
                    v-model="p.secret"
                    size="s"
                    type="password"
                    autocomplete="new-password"
                    maxlength="512"
                    placeholder="leer lassen = unverändert"
                    data-testid="st-project-secret"
                  />
                </EuField>
                <EuField
                  label="Bereich im Portal"
                  hint="nur für die Farbe im Profil"
                >
                  <EuInput
                    v-model="p.areaId"
                    as="select"
                    size="s"
                  >
                    <option :value="null">
                      –
                    </option>
                    <option
                      v-for="a in data.areas"
                      :key="a.id"
                      :value="a.id"
                    >
                      {{ a.name }}
                    </option>
                  </EuInput>
                </EuField>
                <div class="flex flex-wrap items-end gap-3">
                  <span class="flex gap-1">
                    <EuButton
                      size="s"
                      :disabled="i === 0"
                      :aria-label="`${p.name || p.projectId || 'Projekt'} nach oben`"
                      data-testid="st-project-up"
                      @click="moveProject(i, -1)"
                    >↑</EuButton>
                    <EuButton
                      size="s"
                      :disabled="i === form.projects.length - 1"
                      :aria-label="`${p.name || p.projectId || 'Projekt'} nach unten`"
                      data-testid="st-project-down"
                      @click="moveProject(i, 1)"
                    >↓</EuButton>
                  </span>
                  <EuCheckLabel
                    v-if="p.secretState !== 'missing'"
                    v-model="p.clearSecret"
                  >
                    Secret löschen
                  </EuCheckLabel>
                  <EuButton
                    size="s"
                    variant="danger"
                    @click="removeProject(i)"
                  >
                    Entfernen
                  </EuButton>
                </div>
              </div>
              <div>
                <EuButton
                  size="s"
                  variant="accent"
                  data-testid="st-project-add"
                  @click="addProject"
                >
                  + Projekt
                </EuButton>
              </div>
            </div>
            <div>
              <EuButton
                type="submit"
                variant="primary"
                :disabled="busy === 'settings'"
                data-testid="st-save"
              >
                Speichern
              </EuButton>
            </div>
          </form>
          <p
            v-else
            class="m-0 text-[13px] text-ink-muted"
          >
            Adresse: {{ form.url || '–' }} · Projekte: {{ projectNames || 'keine' }}.
            Einrichten kann die Anbindung nur, wer „Skilltree verwalten“ hat.
          </p>

          <div
            v-if="canEdit"
            class="flex flex-col gap-2 border-t border-line pt-3.5"
          >
            <div class="flex flex-wrap items-end gap-2">
              <EuField
                label="Verbindung testen mit Benutzername"
                hint="leer = deine eigene Verknüpfung"
              >
                <EuInput
                  v-model="testUser"
                  size="s"
                  maxlength="128"
                  class="w-56"
                  data-testid="st-test-user"
                />
              </EuField>
              <EuButton
                size="s"
                :disabled="busy === 'test'"
                data-testid="st-test"
                @click="test"
              >
                Verbindung testen
              </EuButton>
            </div>
            <EuNotice
              v-if="testResult"
              :variant="testOk ? 'info' : 'warn'"
              role="status"
              data-testid="st-test-result"
            >
              Skilltree {{ testResult.status }}<template v-if="testResult.username">
                · Benutzer {{ testResult.username }}
              </template>
              <ul class="m-0 mt-1 pl-4">
                <li
                  v-for="p in testResult.projects"
                  :key="p.projectId"
                >
                  {{ p.projectId }}: {{ p.message }}
                </li>
              </ul>
            </EuNotice>
          </div>

          <div
            v-if="canEdit && reportProjects.length"
            class="flex flex-col gap-2 border-t border-line pt-3.5"
            data-testid="st-report"
          >
            <p class="m-0 text-[13px] text-ink-muted">
              <b class="text-ink">Meldung testen:</b> meldet einen Skill <b>wirklich</b> ins LMS – für den Benutzer oben
              (leer = deine Verknüpfung). Am besten nur im Testprojekt.
            </p>
            <div class="flex flex-wrap items-end gap-2">
              <EuField label="Projekt">
                <EuInput
                  v-model="reportProject"
                  as="select"
                  size="s"
                  class="w-48"
                  data-testid="st-report-project"
                >
                  <option
                    v-for="p in reportProjects"
                    :key="p.projectId"
                    :value="p.projectId"
                  >
                    {{ p.name || p.projectId }}
                  </option>
                </EuInput>
              </EuField>
              <EuField label="Skill-ID (aus dem LMS)">
                <EuInput
                  v-model="reportSkill"
                  size="s"
                  maxlength="128"
                  class="w-56"
                  data-testid="st-report-skill"
                />
              </EuField>
              <EuButton
                size="s"
                :disabled="busy === 'report' || !reportProject || !reportSkill.trim()"
                data-testid="st-report-run"
                @click="reportTest"
              >
                Meldung testen
              </EuButton>
            </div>
            <EuNotice
              v-if="reportResult"
              :variant="reportResult.ok ? 'info' : 'warn'"
              role="status"
              data-testid="st-report-result"
            >
              <template v-if="reportResult.ok">
                Gemeldet für {{ reportResult.username }} ({{ MODE[reportResult.mode!] }}).
                <template v-if="reportResult.result">
                  {{ reportResult.result.skillApplied ? `Angerechnet, +${reportResult.result.pointsEarned ?? 0} Punkte.` : 'Nicht angerechnet.' }}
                  <template v-if="reportResult.result.explanation">
                    LMS: „{{ reportResult.result.explanation }}“
                  </template>
                  <template v-if="reportResult.result.completed?.length">
                    · Abgeschlossen: {{ reportResult.result.completed.map(c => `${c.name ?? c.id} (${c.type ?? '?'})`).join(', ') }}
                  </template>
                </template>
              </template>
              <template v-else>
                Meldung für {{ reportResult.username }} fehlgeschlagen.
              </template>
              <ul class="m-0 mt-1 pl-4 font-mono text-[11px]">
                <li
                  v-for="(a, i) in reportResult.attempts"
                  :key="i"
                  data-testid="st-report-attempt"
                >
                  {{ MODE[a.mode] }}: {{ a.status ?? '–' }} · {{ a.detail || '(leer)' }}
                </li>
              </ul>
              <p
                v-if="reportResult.after"
                class="m-0 mt-1"
                data-testid="st-report-after"
              >
                Stand danach: {{ reportResult.after.name ?? reportSkill }} · {{ reportResult.after.points ?? '?' }} / {{ reportResult.after.totalPoints ?? '?' }} Punkte
                · {{ reportResult.after.achieved ? 'erreicht' : 'nicht erreicht' }}<template v-if="reportResult.after.approval">
                  · Genehmigung {{ reportResult.after.approval.approved ? 'erteilt' : reportResult.after.approval.requested ? 'angefragt' : 'keine Anfrage' }}
                </template>
              </p>
            </EuNotice>
          </div>
        </div>
      </EuCard>

      <EuCard data-testid="st-requests">
        <EuCardHead>
          <EuLabel>VERKNÜPFUNGSANFRAGEN</EuLabel>
          <span class="text-[12px] text-ink-muted">{{ requests.length }} offen</span>
        </EuCardHead>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-3.5 py-2.5 font-medium">
                  Mitglied
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Benutzername im Skilltree
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Im Skilltree
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Angefragt
                </th>
                <th class="px-3.5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in requests"
                :key="r.memberId"
                class="border-t border-line"
                data-testid="st-request-row"
              >
                <td class="px-3.5 py-2">
                  <NuxtLink
                    :to="`/portal/mitglieder/${r.memberId}`"
                    class="text-ink"
                  >{{ r.callsign }}</NuxtLink>
                </td>
                <td class="px-3 py-2 font-mono text-[12px]">
                  {{ r.username }}
                </td>
                <td class="px-3 py-2">
                  <span
                    v-if="probes[r.memberId]"
                    class="text-ink-soft"
                    data-testid="st-probe"
                  >
                    <template
                      v-for="(p, i) in probes[r.memberId]!.projects"
                      :key="p.name"
                    >{{ i ? ' · ' : '' }}{{ p.name }}: {{ p.error ? 'Fehler' : `Level ${p.level}, ${fmtPoints(p.points)} P.` }}</template>
                  </span>
                  <EuButton
                    v-else
                    size="s"
                    variant="ghost"
                    :disabled="busy === `probe-${r.memberId}`"
                    data-testid="st-probe-btn"
                    @click="probe(r.memberId)"
                  >
                    Nachsehen
                  </EuButton>
                </td>
                <td class="px-3 py-2 text-ink-muted">
                  {{ fmtWhen(r.requestedAt) }}
                </td>
                <td class="px-3.5 py-2 text-right whitespace-nowrap">
                  <EuButton
                    size="s"
                    :disabled="busy === `confirm-${r.memberId}`"
                    data-testid="st-confirm"
                    @click="confirmLink(r.memberId, r.callsign)"
                  >
                    Bestätigen
                  </EuButton>
                  <EuButton
                    size="s"
                    variant="danger"
                    class="ml-1"
                    :disabled="busy === `remove-${r.memberId}`"
                    @click="removeLink(r.memberId, r.callsign, true)"
                  >
                    Ablehnen
                  </EuButton>
                </td>
              </tr>
              <tr v-if="!requests.length">
                <td
                  colspan="5"
                  class="border-t border-line px-3.5 py-3 text-ink-dim"
                >
                  Keine offenen Anfragen.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="m-0 border-t border-line px-3.5 py-2.5 text-[12px] text-ink-dim">
          „Nachsehen“ fragt Level und Punkte für diesen Benutzernamen ab. Im Skilltree ist das die E-Mail-Adresse, mit der
          man sich dort anmeldet. Einen Namen, den der Skilltree nicht kennt, meldet er nicht als Fehler: Er hat überall
          0 Punkte. Bestätige nur, wenn du sicher bist, dass das Konto der Person gehört.
        </p>
      </EuCard>

      <EuCard data-testid="st-links">
        <EuCardHead>
          <EuLabel>VERKNÜPFTE KONTEN</EuLabel>
          <span class="text-[12px] text-ink-muted">{{ links.length }}</span>
          <EuButton
            v-if="links.length"
            size="s"
            class="ml-auto"
            :disabled="busy === 'sync'"
            data-testid="st-sync"
            @click="syncAll"
          >
            <EuGlyph name="refresh" /> {{ busy === 'sync' ? 'Gleicht ab …' : 'Jetzt abgleichen' }}
          </EuButton>
        </EuCardHead>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-3.5 py-2.5 font-medium">
                  Mitglied
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Skilltree-Konto
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Bestätigt
                </th>
                <th class="px-3.5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              <template
                v-for="l in links"
                :key="l.memberId"
              >
                <tr
                  class="border-t border-line"
                  data-testid="st-link-row"
                >
                  <td class="px-3.5 py-2">
                    <NuxtLink
                      :to="`/portal/mitglieder/${l.memberId}?tab=ausb`"
                      class="text-ink"
                    >{{ l.callsign }}</NuxtLink>
                  </td>
                  <td class="px-3 py-2 font-mono text-[12px]">
                    {{ l.username }}
                  </td>
                  <td class="px-3 py-2 text-ink-muted">
                    {{ l.confirmedAt ? fmtWhen(l.confirmedAt) : '–' }}<template v-if="l.confirmedBy">
                      · {{ l.confirmedBy }}
                    </template>
                  </td>
                  <td class="px-3.5 py-2 text-right whitespace-nowrap">
                    <EuButton
                      size="s"
                      :disabled="busy === `check-${l.memberId}`"
                      data-testid="st-check-btn"
                      @click="check(l.memberId)"
                    >
                      {{ busy === `check-${l.memberId}` ? 'Prüft …' : 'Skills prüfen' }}
                    </EuButton>
                    <EuButton
                      size="s"
                      variant="danger"
                      class="ml-1"
                      :disabled="busy === `remove-${l.memberId}`"
                      @click="removeLink(l.memberId, l.callsign, false)"
                    >
                      Lösen
                    </EuButton>
                  </td>
                </tr>
                <tr
                  v-if="checks[l.memberId]"
                  data-testid="st-check"
                >
                  <td
                    colspan="4"
                    class="border-t border-line bg-surface-200 px-3.5 py-3"
                  >
                    <div class="flex flex-col gap-3">
                      <p
                        class="m-0 text-[12px] text-ink-muted"
                        data-testid="st-check-summary"
                      >
                        Eben im Skilltree nachgesehen ({{ checks[l.memberId]!.username }}):
                        {{ checks[l.memberId]!.recorded + checks[l.memberId]!.awarded }} neu eingetragen,
                        {{ checks[l.memberId]!.granted }} Freigabe(n) vergeben.
                      </p>
                      <p
                        v-if="!checks[l.memberId]!.items.length"
                        class="m-0 text-ink-dim"
                      >
                        Das Portal nutzt noch keine Skilltree-Skills, weder an Meilensteinen noch in Freigabe-Regeln.
                      </p>
                      <ul
                        v-else
                        class="m-0 flex list-none flex-col gap-1.5 p-0"
                      >
                        <li
                          v-for="i in checks[l.memberId]!.items"
                          :key="`${i.projectId}|${i.kind}:${i.ref}`"
                          class="flex flex-wrap items-center gap-x-2 gap-y-1"
                          data-testid="st-check-item"
                        >
                          <span class="text-ink">{{ i.kind === 'badge' ? 'Abzeichen' : 'Skill' }} „{{ i.name }}“</span>
                          <span class="text-[12px] text-ink-dim">{{ i.project }} · {{ i.uses.join(', ') }}</span>
                          <template v-if="i.error">
                            <EuChip
                              variant="danger"
                              size="s"
                              data-testid="st-check-lms"
                            >
                              Fehler
                            </EuChip>
                            <span class="text-[12px] text-danger-text">{{ i.error }}</span>
                          </template>
                          <EuChip
                            v-else-if="i.lms && !i.lms.known"
                            variant="danger"
                            size="s"
                            data-testid="st-check-lms"
                          >
                            Im Skilltree unbekannt
                          </EuChip>
                          <EuChip
                            v-else-if="i.lms?.at"
                            variant="ok"
                            size="s"
                            data-testid="st-check-lms"
                          >
                            Skilltree: erreicht {{ lmsDay(i.lms.at) }}
                          </EuChip>
                          <EuChip
                            v-else
                            variant="pending"
                            size="s"
                            data-testid="st-check-lms"
                          >
                            Skilltree: offen<template v-if="i.lms?.totalPoints">
                              · {{ fmtPoints(i.lms.points ?? 0) }}/{{ fmtPoints(i.lms.totalPoints) }} Punkte
                            </template>
                          </EuChip>
                          <EuChip
                            :variant="i.stored ? 'ok' : 'dim'"
                            size="s"
                            data-testid="st-check-stored"
                          >
                            Portal: {{ i.fresh ? 'eben eingetragen' : i.stored ? `seit ${fmtDay(i.stored)}` : 'nicht eingetragen' }}
                          </EuChip>
                        </li>
                      </ul>
                      <div
                        v-if="checks[l.memberId]!.goals.length"
                        class="flex flex-col gap-1.5"
                      >
                        <EuLabel>FREIGABE-REGELN MIT SKILLTREE-BEDINGUNG</EuLabel>
                        <div
                          v-for="g in checks[l.memberId]!.goals"
                          :key="`${g.ruleId}-${g.roleId}`"
                          class="flex flex-wrap items-center gap-x-2 gap-y-1"
                          data-testid="st-check-goal"
                        >
                          <span class="text-ink">{{ g.role }} · {{ g.levelLabel }}</span>
                          <EuChip
                            :variant="GOAL_CHIP[g.status]"
                            size="s"
                            data-testid="st-check-goal-status"
                          >
                            {{ GOAL_LABEL[g.status] }}
                          </EuChip>
                          <span class="text-[12px] text-ink-soft">{{ goalText(g) }}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              </template>
              <tr v-if="!links.length">
                <td
                  colspan="4"
                  class="border-t border-line px-3.5 py-3 text-ink-dim"
                >
                  Noch niemand hat sein Skilltree-Konto verknüpft.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="m-0 border-t border-line px-3.5 py-2.5 text-[12px] text-ink-dim">
          Skills und Abzeichen, die Meilensteine oder Freigabe-Regeln nutzen, fragt das Portal alle 15 Minuten für alle
          verknüpften Konten ab. „Jetzt abgleichen“ macht das sofort. „Skills prüfen“ zeigt für ein Konto, was der Skilltree
          meldet, was das Portal davon eingetragen hat und warum eine Regel (noch) nichts vergibt.
        </p>
      </EuCard>

      <EuCard data-testid="st-revoke">
        <EuCardHead>
          <EuLabel>RÜCKNAHMEN IM SKILLTREE</EuLabel>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-3.5 py-3 text-[13px]">
          <p
            class="m-0 text-ink-soft"
            data-testid="st-revoke-state"
          >
            <template v-if="revoke">
              Tägliche Prüfung zuletzt {{ fmtWhen(revoke.at) }}: {{ revoke.items }} eingetragene Skills/Abzeichen bei {{ revoke.checked }} Konten geprüft,
              {{ revoke.revoked }} zurückgenommen<template v-if="revoke.errors">
                , {{ revoke.errors }} nicht abrufbar
              </template>.
            </template>
            <template v-else>
              Die tägliche Prüfung ist noch nicht gelaufen.
            </template>
          </p>
          <EuNotice
            v-if="revoke?.held"
            variant="warn"
            data-testid="st-revoke-held"
          >
            {{ revoke.held }} Rücknahmen angehalten, weil es ungewöhnlich viele auf einmal sind (etwa {{ revoke.heldSample.join(', ') }}).
            War das ein gewollter Umbau im Skilltree: „Jetzt abgleichen“ zeigt die Liste, dort bestätigen. Sonst erst den Skilltree prüfen.
          </EuNotice>
          <EuNotice
            v-if="(preview?.unknown ?? revoke?.unknown ?? []).length"
            variant="info"
            data-testid="st-revoke-unknown"
          >
            Diese Skills/Abzeichen kennt der Skilltree nicht (mehr). Meilensteine und Freigabe-Regeln darauf bitte anpassen:
            {{ (preview?.unknown ?? revoke?.unknown ?? []).map(u => `${u.name} (${u.project})`).join(', ') }}.
          </EuNotice>
          <div
            v-if="preview"
            class="flex flex-col gap-2"
            data-testid="st-revoke-preview"
          >
            <p
              v-if="!preview.revocations.length"
              class="m-0 text-ink-dim"
            >
              Eben abgeglichen: Der Skilltree meldet alle eingetragenen Skills und Abzeichen weiter als erreicht.
            </p>
            <template v-else>
              <EuLabel>NICHT MEHR ERREICHT LAUT SKILLTREE · {{ preview.revocations.length }}</EuLabel>
              <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
                <li
                  v-for="r in preview.revocations"
                  :key="revKey(r)"
                  data-testid="st-revoke-item"
                >
                  <EuCheckLabel
                    :model-value="picked.has(revKey(r))"
                    @update:model-value="togglePick(revKey(r), $event)"
                  >
                    <span class="text-ink">{{ r.callsign }}</span>
                    · {{ r.kind === 'badge' ? 'Abzeichen' : 'Skill' }} „{{ r.name }}“ ({{ r.project }})
                    <span class="text-[12px] text-ink-dim">→ {{ [...(r.rule ? ['Bedingung in Freigabe-Regeln wieder offen'] : []), ...r.milestones.map(m => `Meilenstein „${m}“ wieder offen`)].join(', ') }}</span>
                  </EuCheckLabel>
                </li>
              </ul>
              <div class="flex flex-wrap items-center gap-2">
                <template v-if="!confirming">
                  <EuButton
                    size="s"
                    variant="danger"
                    :disabled="!picked.size"
                    data-testid="st-revoke-apply"
                    @click="confirming = true"
                  >
                    Ausgewählte entfernen ({{ picked.size }})
                  </EuButton>
                </template>
                <template v-else>
                  <span class="text-ink-soft">{{ picked.size }} Eintrag/Einträge wirklich entfernen? Fest vergebene Slotfreigaben bleiben.</span>
                  <EuButton
                    size="s"
                    variant="danger"
                    :disabled="busy === 'revoke-apply'"
                    data-testid="st-revoke-confirm"
                    @click="applyRevocations"
                  >
                    Ja, entfernen
                  </EuButton>
                  <EuButton
                    size="s"
                    @click="confirming = false"
                  >
                    Abbrechen
                  </EuButton>
                </template>
              </div>
            </template>
          </div>
        </div>
        <p class="m-0 border-t border-line px-3.5 py-2.5 text-[12px] text-ink-dim">
          Einmal am Tag (frühmorgens) fragt das Portal alle schon eingetragenen Skills und Abzeichen erneut ab, „Jetzt
          abgleichen“ zeigt es sofort. Meldet der Skilltree einen davon nicht mehr als erreicht, gilt er im Portal wieder als
          offen: Der Meilenstein wird wieder offen (mit Akteneintrag), live berechnete „Regel“-Stufen fallen weg, fest
          vergebene Slotfreigaben bleiben, die Person bekommt eine Glocke. Nimmt die tägliche Prüfung ungewöhnlich viel auf
          einmal zurück, hält sie an und meldet es. Skills, die der Skilltree gar nicht mehr kennt, nimmt das Portal nie zurück.
        </p>
      </EuCard>
    </div>
  </PortalPage>
</template>

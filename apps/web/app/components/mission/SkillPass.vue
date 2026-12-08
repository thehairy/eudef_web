<script setup lang="ts">
/*
 * Ausbildungsmission, Reiter AAR: „bestanden“ je Teilnehmer und LMS-Skill (Skilltree Phase 4). Abhaken mit
 * „Meilensteine vergeben“ (nicht bei sich selbst, außer Superuser); das Portal meldet sofort mit dem Missionsdatum.
 * Zurücknehmen nur, solange nichts im Skilltree angekommen ist.
 */
import { apiError } from '~/utils/format'

const props = defineProps<{ missionId: number }>()
const toast = useToast()

interface Pass { skillId: number, status: 'pending' | 'ok' | 'approval' | 'error', passedAt: string, by: string, detail: string }
interface Data {
  enabled: boolean
  canEdit: boolean
  selfId: number
  isSuperuser: boolean
  afterAar: boolean
  skills: { id: number, name: string, project: string }[]
  members: { id: number, callsign: string, linked: boolean, passes: Pass[] }[]
}
const { data, refresh } = await useFetch<Data>(() => `/api/missions/${props.missionId}/skills`, { key: `mission-skills-${props.missionId}` })

const busy = ref(false)
const STATUS: Record<Pass['status'], { label: string, variant: 'ok' | 'pending' | 'danger' | 'dim' }> = {
  ok: { label: 'IM SKILLTREE', variant: 'ok' },
  approval: { label: 'GENEHMIGUNG', variant: 'pending' },
  pending: { label: 'VORGEMERKT', variant: 'dim' },
  error: { label: 'FEHLER', variant: 'danger' },
}
const passOf = (m: Data['members'][number], skillId: number) => m.passes.find(p => p.skillId === skillId) ?? null
const mayEdit = (m: Data['members'][number]) => !!data.value?.canEdit && (data.value.isSuperuser || m.id !== data.value.selfId)
const locked = (p: Pass | null) => !!p && (p.status === 'ok' || p.status === 'approval')
function title(m: Data['members'][number], p: Pass | null) {
  if (!p) return m.linked ? '' : 'Kein verknüpftes Skilltree-Konto'
  const when = new Date(p.passedAt).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' })
  const base = `Bestanden am ${when}${p.by ? ` (eingetragen von ${p.by})` : ''}`
  if (p.status === 'pending') return `${base}; wird gemeldet, sobald das Skilltree-Konto verknüpft ist`
  return p.detail ? `${base}; Skilltree: ${p.detail}` : base
}

async function post(skillId: number, memberIds: number[], passed: boolean) {
  if (!memberIds.length) return
  busy.value = true
  try {
    const r = await $fetch<{ changed: number, report: { sent: number, approval: number, already: number, errors: number } | null }>(`/api/missions/${props.missionId}/skills`, { method: 'POST', body: { skillId, memberIds, passed } })
    const rep = r.report
    const parts = rep ? [rep.sent && `${rep.sent} eingetragen`, rep.approval && `${rep.approval} zur Genehmigung`, rep.already && `${rep.already} hatten ihn schon`, rep.errors && `${rep.errors} Fehler`].filter(Boolean) : []
    toast.add({
      title: passed ? `Bestanden: ${r.changed} Person(en).${parts.length ? ` Skilltree: ${parts.join(', ')}.` : ''}` : `Zurückgenommen: ${r.changed} Person(en).`,
      color: rep?.errors ? 'warning' : 'success',
    })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
function toggle(m: Data['members'][number], skillId: number) {
  const p = passOf(m, skillId)
  if (locked(p)) return
  void post(skillId, [m.id], !p)
}
function allPassed(skillId: number) {
  const ids = (data.value?.members ?? []).filter(m => mayEdit(m) && !passOf(m, skillId)).map(m => m.id)
  void post(skillId, ids, true)
}
</script>

<template>
  <EuCard
    v-if="data?.skills.length"
    aria-label="Skilltree: bestanden"
    data-testid="skill-pass"
  >
    <EuCardHead>
      <EuLabel>SKILLTREE · BESTANDEN</EuLabel>
      <span
        v-if="!data.enabled"
        class="text-[12px] text-warn-text"
      >Skilltree-Anbindung ist aus – gemeldet wird, sobald sie wieder läuft.</span>
    </EuCardHead>
    <p
      v-if="!data.afterAar"
      class="m-0 px-5 py-4 text-[13px] text-ink-soft"
      data-testid="skill-pass-before"
    >
      Nach dem AAR hakt der Ausbilder hier je Teilnehmer ab, wer bestanden hat:
      <b class="text-ink">{{ data.skills.map(k => k.name).join(', ') }}</b>.
    </p>
    <p
      v-else-if="!data.members.length"
      class="m-0 px-5 py-4 text-[13px] text-ink-soft"
    >
      Keine Teilnehmer im AAR.
    </p>
    <div
      v-else
      class="overflow-x-auto"
    >
      <table class="w-full border-collapse text-[13px]">
        <thead>
          <tr class="border-b border-line text-left">
            <th class="px-5 py-2.5 font-mono text-[11px] font-normal tracking-[0.06em] text-ink-muted">
              TEILNEHMER
            </th>
            <th
              v-for="k in data.skills"
              :key="k.id"
              class="px-3 py-2.5 align-bottom font-normal"
            >
              <div class="flex flex-col gap-1">
                <span class="font-semibold text-ink">{{ k.name }}</span>
                <span class="font-mono text-[11px] text-ink-muted">{{ k.project }}</span>
                <EuButton
                  v-if="data.canEdit"
                  size="s"
                  class="self-start"
                  :disabled="busy"
                  :data-testid="`skill-pass-all-${k.id}`"
                  @click="allPassed(k.id)"
                >
                  Alle bestanden
                </EuButton>
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="m in data.members"
            :key="m.id"
            class="border-b border-line last:border-b-0"
            data-testid="skill-pass-row"
          >
            <td class="px-5 py-2.5 align-top">
              <span class="text-ink">{{ m.callsign }}</span>
              <span
                v-if="!m.linked"
                class="ml-2 font-mono text-[11px] text-ink-muted"
              >ohne Skilltree-Konto</span>
            </td>
            <td
              v-for="k in data.skills"
              :key="k.id"
              class="px-3 py-2.5 align-top"
            >
              <span
                class="flex items-center gap-2"
                :title="title(m, passOf(m, k.id))"
              >
                <EuCheck
                  :checked="!!passOf(m, k.id)"
                  :disabled="busy || !mayEdit(m) || locked(passOf(m, k.id))"
                  :aria-label="`${k.name}: ${m.callsign} ${passOf(m, k.id) ? 'bestanden' : 'nicht bestanden'}`"
                  @click.prevent="mayEdit(m) && toggle(m, k.id)"
                />
                <EuChip
                  v-if="passOf(m, k.id)"
                  size="s"
                  :variant="STATUS[passOf(m, k.id)!.status].variant"
                  data-testid="skill-pass-status"
                >
                  {{ STATUS[passOf(m, k.id)!.status].label }}
                </EuChip>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </EuCard>
</template>

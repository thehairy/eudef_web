<script setup lang="ts">
/**
 * Funkplan im Briefing (Punkt 5): Netze aus der Slotliste mit Gerät, Frequenz bzw. Block/Kanal und Führung.
 * Zeus und Missionsbauer ändern alle Netze, Teamführer die Shortrange-Netze ihres Teams. „↺ Vorlage“ setzt ein Netz
 * auf den Wert der Team-Vorlage zurück. Hinweise zu Band und doppelten Frequenzen sperren nie.
 */
import { checkRadio, formatRadioValue, type ListRadio, radioConflicts, type RadioPlanNet, type RadioSetting } from '@eudef/domain'
import { apiError } from '~/utils/format'
import type { RadioView } from '~/utils/radio'

const props = defineProps<{ missionId: number, radio: RadioView }>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()

const KIND: Record<RadioPlanNet['kind'], string> = { lr: 'Longrange', team: 'Shortrange', squad: 'Shortrange · Trupp' }
const editing = ref(false)
const draft = ref<Record<string, RadioSetting | null>>({})
const busy = ref(false)

const may = (n: RadioPlanNet) => (n.kind === 'lr' ? props.radio.canEditAll : !!n.groupKey && props.radio.editGroups.includes(n.groupKey))
const canEdit = computed(() => props.radio.canEditAll || props.radio.editGroups.length > 0)
function start() {
  draft.value = Object.fromEntries(props.radio.nets.map(n => [n.key, { radioId: n.radioId, value: n.value }]))
  editing.value = true
}
defineExpose({ start })
const dev = (id: number | null | undefined) => props.radio.devices.find(d => d.id === id)
/** Live-Hinweise beim Bearbeiten: doppelte Frequenzen aus dem Entwurf */
const conflicts = computed(() => {
  if (!editing.value) return props.radio.conflicts
  return radioConflicts(props.radio.nets.map((n) => {
    const r = draft.value[n.key]
    const d = dev(r?.radioId)
    return { ...n, radioId: r?.radioId ?? null, value: r?.value ?? '', device: d?.name ?? '', display: formatRadioValue(d, r?.value ?? ''), check: checkRadio(d, r?.value ?? '') }
  }))
})
const same = (a: RadioSetting | null | undefined, b: RadioSetting | null | undefined) => (a?.radioId ?? null) === (b?.radioId ?? null) && (a?.value ?? '') === (b?.value ?? '')
function reset(n: RadioPlanNet) {
  const t = props.radio.template[n.key]
  if (t) draft.value[n.key] = { ...t }
}
function resetAll() {
  for (const n of props.radio.nets) if (may(n)) reset(n)
}

async function save() {
  const changed = props.radio.nets.filter(n => may(n) && !same(draft.value[n.key], n))
  if (!changed.length) {
    editing.value = false
    return
  }
  const body: { nets?: ListRadio['nets'], teams: Record<string, { sr?: RadioSetting | null, squads?: Record<string, RadioSetting | null> }> } = { teams: {} }
  if (changed.some(n => n.kind === 'lr')) {
    body.nets = props.radio.list.nets.map(n => ({ ...n, ...(draft.value[`lr:${n.key}`] ?? { radioId: null, value: '' }) }))
  }
  for (const n of changed) {
    if (n.kind === 'lr' || !n.groupKey) continue
    const t = (body.teams[n.groupKey] ??= {})
    if (n.kind === 'team') t.sr = draft.value[n.key] ?? null
    else (t.squads ??= {})[n.key.split(':')[2]!] = draft.value[n.key] ?? null
  }
  busy.value = true
  try {
    await $fetch(`/api/missions/${props.missionId}/radio`, { method: 'POST', body })
    toast.add({ title: 'Funkplan gespeichert.', color: 'success' })
    editing.value = false
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const reports = computed(() => props.radio.teams.filter(t => !t.zeus && t.reportsToLabel).map(t => `${t.name} → ${t.reportsToLabel}`))
</script>

<template>
  <div
    class="flex flex-col gap-3"
    data-testid="radio-plan"
  >
    <div
      v-if="canEdit"
      class="flex flex-wrap items-center gap-2"
    >
      <span class="text-[12px] text-ink-muted">
        Gerät und Frequenz kommen aus der Team-Vorlage. {{ radio.canEditAll ? 'Du kannst alle Netze ändern.' : 'Du kannst die Netze deines Teams ändern.' }}
      </span>
      <span class="ml-auto flex flex-wrap gap-2">
        <template v-if="editing">
          <EuButton
            v-if="Object.keys(radio.template).length"
            size="s"
            variant="ghost"
            @click="resetAll"
          >Alles auf Vorlage</EuButton>
          <EuButton
            size="s"
            @click="editing = false"
          >Abbrechen</EuButton>
          <EuButton
            size="s"
            variant="primary"
            :disabled="busy"
            data-testid="radio-save"
            @click="save"
          >Funk speichern</EuButton>
        </template>
        <EuButton
          v-else
          size="s"
          data-testid="radio-edit"
          @click="start"
        >Funk anpassen</EuButton>
      </span>
    </div>
    <EuNotice
      v-for="c in conflicts"
      :key="c"
      variant="warn"
      data-testid="radio-conflict"
    >
      ! {{ c }}
    </EuNotice>
    <div class="overflow-x-auto rounded-md border border-line">
      <table class="w-full border-collapse text-[13px]">
        <thead>
          <tr class="text-left">
            <th
              v-for="h in ['Netz', 'Rufname', 'Funkgerät · Frequenz / Kanal', 'Führung']"
              :key="h"
              class="border-b border-line px-3 py-2.5 font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-ink-muted"
            >
              {{ h }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="n in radio.nets"
            :key="n.key"
            class="border-b border-line last:border-b-0"
            data-testid="radio-net"
            :data-net="n.key"
          >
            <td class="px-3 py-2.5">
              <span class="font-semibold">{{ n.name }}</span>
              <span class="block font-mono text-[10px] uppercase tracking-[0.08em] text-ink-dim">{{ KIND[n.kind] }}</span>
            </td>
            <td class="px-3 py-2.5 font-mono text-[12px]">
              {{ n.call || '–' }}
            </td>
            <td class="px-3 py-2.5">
              <span
                v-if="editing && may(n)"
                class="flex flex-wrap items-center gap-2"
              >
                <MissionRadioField
                  v-model="draft[n.key]"
                  :devices="radio.devices"
                  :reach="n.kind === 'lr' ? 'lang' : 'kurz'"
                  :label="n.name"
                />
                <EuButton
                  v-if="radio.template[n.key] && !same(draft[n.key], radio.template[n.key])"
                  size="s"
                  variant="ghost"
                  :aria-label="`${n.name} auf Vorlage`"
                  @click="reset(n)"
                ><EuGlyph
                  name="undo"
                  class="mr-1"
                />Vorlage</EuButton>
              </span>
              <template v-else>
                <span class="whitespace-nowrap font-mono text-[12px] text-ink-soft">{{ n.device || '–' }}</span>
                <span
                  class="ml-2 whitespace-nowrap font-mono text-[12px]"
                  :class="n.display ? '' : 'text-ink-dim'"
                >{{ n.display || '[Frequenz]' }}</span>
                <span
                  v-if="n.check.text"
                  class="block text-[11px]"
                  :class="n.check.level === 'error' ? 'text-danger-text' : 'text-gold-text'"
                  data-testid="radio-check"
                  :data-level="n.check.level"
                ><EuGlyph
                  v-if="n.check.level === 'error'"
                  name="x"
                /><template v-else>!</template> {{ n.check.text }}</span>
              </template>
            </td>
            <td class="px-3 py-2.5">
              {{ n.lead || 'offen' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p
      v-if="reports.length"
      class="m-0 text-[12px] text-ink-muted"
      data-testid="radio-reports"
    >
      Meldet an: {{ reports.join(' · ') }}
    </p>
  </div>
</template>

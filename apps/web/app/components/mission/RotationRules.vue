<script setup lang="ts">
/*
 * Adminpanel › Missionen › Einstellungen › Slot-Rotation: Regeln gegen Dauerbesetzung (Wunsch thehairy 08.12.2026).
 * Je Regel: was als gleich gilt, wie oft hintereinander, welche Eventarten, Folge (Wartezeit, kein Übernehmen,
 * nur vorläufig, gesperrt) und Ausnahmen (Führung, Zeus, feste Slots, Rollen, Bereiche). Eigenes Speichern.
 */
import {
  EVENT_TYPES, type EventType, newRotationRule, ROTATION_ACTION_LABELS, ROTATION_ACTIONS, ROTATION_SCOPE_LABELS, ROTATION_SCOPES,
  ROTATION_OTHER_LABELS, ROTATION_SKIP_LABELS, ROTATION_STREAK_MAX, ROTATION_WAIT_MAX, ROTATION_WINDOW_MAX, type RotationRule, type RotationSettings, rotationSettingsErrors,
} from '@eudef/domain'
import { apiError } from '~/utils/format'

const toast = useToast()
const { data, refresh } = await useFetch('/api/admin/slot-rotation')

const form = reactive<RotationSettings>({ enabled: false, rules: [] })
const clone = (s: RotationSettings): RotationSettings => JSON.parse(JSON.stringify(s))
watch(() => data.value?.settings, (s) => {
  if (s) Object.assign(form, clone(s))
}, { immediate: true })

const dirty = computed(() => !!data.value && JSON.stringify(form) !== JSON.stringify(data.value.settings))
const problems = computed(() => rotationSettingsErrors(form))

const roleOpts = computed(() => (data.value?.roles ?? []).map(r => ({ value: r.id, label: r.name })).sort((a, b) => a.label.localeCompare(b.label, 'de')))
const areaOpts = computed(() => (data.value?.areas ?? []).map(a => ({ value: a.id, label: `${a.code} · ${a.name}` })))
const leadNames = computed(() => (data.value?.roles ?? []).filter(r => r.lead).map(r => r.name))

function add() {
  let n = form.rules.length + 1
  while (form.rules.some(r => r.id === `r${n}`)) n++
  form.rules.push(newRotationRule(`r${n}`))
}
function remove(i: number) {
  form.rules.splice(i, 1)
}
function move(i: number, d: -1 | 1) {
  const j = i + d
  if (j < 0 || j >= form.rules.length) return
  const [x] = form.rules.splice(i, 1)
  form.rules.splice(j, 0, x!)
}
function toggleType(r: RotationRule, t: EventType, on: boolean) {
  r.eventTypes = on ? [...new Set([...r.eventTypes, t])] : r.eventTypes.filter(x => x !== t)
}

const scopeWord: Record<RotationRule['scope'], string> = { slot: 'denselben Slot', role: 'dieselbe Rolle', area: 'im selben Bereich' }
const scopeNoun: Record<RotationRule['scope'], string> = { slot: 'im gleichen Slot', role: 'in der gleichen Rolle', area: 'im gleichen Bereich' }
const scopeOther: Record<RotationRule['scope'], string> = { slot: 'anderem Slot', role: 'anderer Rolle', area: 'anderem Bereich' }
function summary(r: RotationRule): string {
  const plain = r.otherStep === 'reset' && r.skipStep !== 'minus'
  const what = plain
    ? `${r.streak}× hintereinander ${scopeWord[r.scope]}`
    : `Zähler ${r.streak} für ${scopeWord[r.scope]} (+1 gleich, -1 ${[r.otherStep === 'minus' ? 'anderes' : '', r.skipStep === 'minus' ? 'nicht dabei' : ''].filter(Boolean).join(' oder ')})`
  const win = r.windowMissions ? `, nur letzte ${r.windowMissions} Missionen` : ''
  const then = r.action === 'wait'
    ? `dort erst ${r.waitHours} Std. nach Slot-Öffnung slotten`
    : r.action === 'noTakeover'
      ? 'dort niemanden übernehmen'
      : r.action === 'soft' ? 'dort nur vorläufig sitzen (übernehmbar)' : 'dort in der nächsten Mission gar nicht slotten'
  return `${what}${win}: ${then}.`
}

const busy = ref(false)
async function save() {
  if (problems.value.length) return
  busy.value = true
  try {
    const res = await $fetch('/api/admin/slot-rotation', { method: 'POST', body: form })
    if (data.value) data.value = { ...data.value, settings: res.settings }
    toast.add({ title: 'Slot-Rotation gespeichert', color: 'success' })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refresh()
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <EuCard
    v-if="data"
    data-testid="rotation-card"
  >
    <EuCardHead>
      <EuLabel>SLOT-ROTATION</EuLabel>
      <EuChip
        size="s"
        :variant="data.settings.enabled && data.settings.rules.some(r => r.enabled) ? 'ok' : 'dim'"
      >
        {{ data.settings.enabled && data.settings.rules.some(r => r.enabled) ? 'Aktiv' : 'Aus' }}
      </EuChip>
    </EuCardHead>
    <div class="flex flex-col gap-4 px-5 py-4">
      <p class="m-0 max-w-[760px] text-[13px] text-ink-muted">
        Gegen Dauerbesetzung: Wer zu oft denselben Slot, dieselbe Rolle oder denselben Bereich gespielt hat,
        bekommt in der nächsten Mission eine Folge. Gezählt werden die Slots vergangener Missionen
        (Stand am Missionsende). Mehrere Regeln lassen sich stufen, z. B. ab 3× sechs Stunden warten, ab 5× gesperrt.
        Was der Zeus einteilt, ist nie betroffen.
      </p>
      <EuCheckLabel
        v-model="form.enabled"
        data-testid="rotation-enabled"
      >
        Slot-Rotation einschalten
      </EuCheckLabel>

      <div
        v-for="(r, i) in form.rules"
        :key="r.id"
        class="flex flex-col gap-4 rounded-sm border border-line bg-surface-100 p-4"
        :class="!r.enabled || !form.enabled ? 'opacity-70' : ''"
        :data-testid="`rotation-rule-${i}`"
      >
        <div class="flex flex-wrap items-end gap-3">
          <EuField
            label="Name"
            class="min-w-[220px] flex-1"
          >
            <EuInput
              v-model="r.name"
              maxlength="64"
              :data-testid="`rotation-name-${i}`"
            />
          </EuField>
          <EuCheckLabel
            v-model="r.enabled"
            class="pb-2.5"
          >
            Aktiv
          </EuCheckLabel>
          <div class="flex gap-2 pb-0.5">
            <EuButton
              size="s"
              variant="ghost"
              type="button"
              :disabled="i === 0"
              aria-label="Nach oben"
              @click="move(i, -1)"
            >
              <EuGlyph name="chevron-up" />
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              type="button"
              :disabled="i === form.rules.length - 1"
              aria-label="Nach unten"
              @click="move(i, 1)"
            >
              <EuGlyph name="chevron-down" />
            </EuButton>
            <EuButton
              size="s"
              variant="danger"
              type="button"
              :data-testid="`rotation-remove-${i}`"
              @click="remove(i)"
            >
              Entfernen
            </EuButton>
          </div>
        </div>

        <div class="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
          <EuField label="Was gilt als gleich">
            <EuInput
              v-model="r.scope"
              as="select"
              :data-testid="`rotation-scope-${i}`"
            >
              <option
                v-for="sc in ROTATION_SCOPES"
                :key="sc"
                :value="sc"
              >
                {{ ROTATION_SCOPE_LABELS[sc] }}
              </option>
            </EuInput>
          </EuField>
          <EuField label="Folge ab Zählerstand">
            <EuInput
              v-model.number="r.streak"
              type="number"
              min="2"
              :max="ROTATION_STREAK_MAX"
              :data-testid="`rotation-streak-${i}`"
            />
          </EuField>
          <EuField label="Folge">
            <EuInput
              v-model="r.action"
              as="select"
              :data-testid="`rotation-action-${i}`"
            >
              <option
                v-for="a in ROTATION_ACTIONS"
                :key="a"
                :value="a"
              >
                {{ ROTATION_ACTION_LABELS[a] }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            v-if="r.action === 'wait'"
            label="Wartezeit (Stunden nach Slot-Öffnung)"
          >
            <EuInput
              v-model.number="r.waitHours"
              type="number"
              min="1"
              :max="ROTATION_WAIT_MAX"
              :data-testid="`rotation-wait-${i}`"
            />
          </EuField>
        </div>

        <div class="flex flex-col gap-1.5 text-[13px] text-ink-muted">
          <span>Zählt bei</span>
          <div class="flex flex-wrap gap-4">
            <EuCheckLabel
              v-for="t in EVENT_TYPES"
              :key="t.key"
              :model-value="r.eventTypes.includes(t.key)"
              @update:model-value="(on: boolean) => toggleType(r, t.key, on)"
            >
              {{ t.label }}
            </EuCheckLabel>
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <EuLabel>ZÄHLER</EuLabel>
          <p class="m-0 max-w-[760px] text-[12px] text-ink-dim">
            Jede Mission {{ scopeNoun[r.scope] }} zählt +1. Erreicht der Zähler {{ r.streak }}, greift die Folge.
            Hier legst du fest, was die anderen Missionen mit dem Zähler machen.
          </p>
        </div>
        <div class="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
          <EuField :label="`Mission in ${scopeOther[r.scope]}`">
            <EuInput
              v-model="r.otherStep"
              as="select"
              :data-testid="`rotation-other-${i}`"
            >
              <option
                v-for="(label, k) in ROTATION_OTHER_LABELS"
                :key="k"
                :value="k"
              >
                {{ label }}
              </option>
            </EuInput>
          </EuField>
          <EuField label="Mission ohne Slot (nicht dabei)">
            <EuInput
              v-model="r.skipStep"
              as="select"
              :data-testid="`rotation-skip-${i}`"
            >
              <option
                v-for="(label, k) in ROTATION_SKIP_LABELS"
                :key="k"
                :value="k"
              >
                {{ label }}
              </option>
            </EuInput>
          </EuField>
          <EuField label="Nur die letzten X Missionen zählen (0 = alle)">
            <EuInput
              v-model.number="r.windowMissions"
              type="number"
              min="0"
              :max="ROTATION_WINDOW_MAX"
              :data-testid="`rotation-window-${i}`"
            />
          </EuField>
        </div>
        <div class="flex flex-col gap-2">
          <EuCheckLabel v-model="r.countZeusAssigned">
            Vom Zeus eingeteilte Slots zählen mit
          </EuCheckLabel>
        </div>

        <div class="flex flex-col gap-2">
          <EuLabel>AUSNAHMEN</EuLabel>
          <EuCheckLabel
            v-model="r.exceptLeadRoles"
            :title="leadNames.join(', ') || undefined"
          >
            Führungsrollen (Rollen mit Führungsebene oder Fachführung{{ leadNames.length ? `, ${leadNames.length} Rollen` : '' }})
          </EuCheckLabel>
          <EuCheckLabel v-model="r.exceptLeadSlots">
            Führungsgruppen und Gruppenführung im Team
          </EuCheckLabel>
          <EuCheckLabel v-model="r.exceptZeus">
            Zeus-Slots
          </EuCheckLabel>
          <EuCheckLabel v-model="r.exceptFixed">
            Feste Inhaber auf ihrem festen Slot
          </EuCheckLabel>
        </div>

        <div class="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
          <EuChipSelect
            v-model="r.roleIds"
            label="Nur diese Rollen"
            :options="roleOpts"
            add="Rolle"
            empty="Alle Rollen"
          />
          <EuChipSelect
            v-model="r.areaIds"
            label="Nur diese Bereiche"
            :options="areaOpts"
            add="Bereich"
            empty="Alle Bereiche"
          />
          <EuChipSelect
            v-model="r.exceptRoleIds"
            label="Diese Rollen nie"
            :options="roleOpts"
            add="Rolle"
            empty="Keine"
          />
        </div>

        <p
          class="m-0 font-mono text-[12px] text-ink-dim"
          :data-testid="`rotation-summary-${i}`"
        >
          {{ summary(r) }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <EuButton
          type="button"
          size="s"
          variant="ghost"
          :disabled="form.rules.length >= 20"
          data-testid="rotation-add"
          @click="add"
        >
          + Regel hinzufügen
        </EuButton>
        <EuButton
          type="button"
          variant="primary"
          :disabled="busy || !dirty || problems.length > 0"
          data-testid="rotation-save"
          @click="save"
        >
          Slot-Rotation speichern
        </EuButton>
      </div>
      <EuNotice
        v-if="problems.length"
        variant="danger"
      >
        {{ problems.join(' ') }}
      </EuNotice>
    </div>
  </EuCard>
</template>

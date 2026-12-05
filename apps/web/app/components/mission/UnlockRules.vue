<script setup lang="ts">
/**
 * 06.2 Reiter „Bedingte Freigaben“ (AD-10) wie in der Demo: „#n Wenn [Rolle] [Stufen] → dann [Rollen] mindestens [Stufe]“.
 * Die Bedingung ist eine Stufenliste (z. B. nur 2nd UP oder freigeschaltet); „mindestens“ ist eine Vorbelegung.
 * Änderungen werden gesammelt und mit „Regeln speichern“ übernommen.
 */
import { formatLevels, levelsAtLeast, type UnlockCode } from '@eudef/domain'
import { apiError } from '~/utils/format'

interface Rule { ifRoleId: number, ifLevels: UnlockCode[], thenRoleIds: number[], thenLevel: UnlockCode }
const props = defineProps<{
  roles: { id: number, name: string, disabled: boolean }[]
  rules: Rule[]
  version: string
}>()
const emit = defineEmits<{ saved: [] }>()
const toast = useToast()

const draft = ref<Rule[]>([])
const base = ref('')
function load() {
  draft.value = structuredClone(toRaw(props.rules)).map(r => ({ ...r, ifLevels: [...r.ifLevels], thenRoleIds: [...r.thenRoleIds] }))
  base.value = JSON.stringify(draft.value)
}
watch(() => props.rules, load, { immediate: true })
const dirty = computed(() => JSON.stringify(draft.value) !== base.value)

const active = computed(() => props.roles.filter(r => !r.disabled))
const roleName = (id: number) => props.roles.find(r => r.id === id)?.name ?? 'Unbekannte Rolle'
const LEVELS: { code: UnlockCode, label: string }[] = [
  { code: 'X', label: 'Freigeschaltet' },
  { code: '1', label: 'Fest ab 1st UP' },
  { code: '2', label: 'Fest ab 2nd UP' },
]
/** „mindestens …“, wenn die Stufen genau einer Mindeststufe entsprechen, sonst die Aufzählung */
function condText(levels: UnlockCode[]) {
  const f = formatLevels(levels)
  const min = LEVELS.find(l => formatLevels(levelsAtLeast(l.code)) === f)
  if (min) return `mindestens ${min.label}`
  return levels.length ? `genau ${LEVELS.filter(l => levels.includes(l.code)).map(l => l.label).join(' oder ')}` : 'keine Stufe gewählt'
}
function toggleLevel(r: Rule, c: UnlockCode) {
  r.ifLevels = r.ifLevels.includes(c) ? r.ifLevels.filter(x => x !== c) : [...r.ifLevels, c]
}
function setMin(r: Rule, e: Event) {
  const v = (e.target as HTMLSelectElement).value as UnlockCode | ''
  ;(e.target as HTMLSelectElement).value = ''
  if (v) r.ifLevels = levelsAtLeast(v)
}
function addTarget(r: Rule, e: Event) {
  const el = e.target as HTMLSelectElement
  const id = Number(el.value)
  el.value = ''
  if (id && !r.thenRoleIds.includes(id)) r.thenRoleIds = [...r.thenRoleIds, id]
}
function addRule() {
  const first = active.value[0]
  if (!first) return
  draft.value.push({ ifRoleId: first.id, ifLevels: levelsAtLeast('1'), thenRoleIds: [], thenLevel: '2' })
}
const busy = ref(false)
async function save() {
  busy.value = true
  try {
    await $fetch('/api/admin/roles', { method: 'POST', body: { op: 'rules', rules: draft.value, version: props.version } })
    toast.add({ title: 'Bedingte Freigaben gespeichert.', color: 'success' })
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <EuCard>
    <div class="border-b border-line px-5 py-4">
      <EuLabel
        as="p"
        class="m-0 mb-1.5"
      >
        BEDINGTE FREIGABEN
      </EuLabel>
      <p class="m-0 text-[14px] text-ink">
        Hat ein Mitglied die Bedingungsrolle in einer der gewählten Stufen, bekommt es die Folge-Rollen automatisch
        mindestens in der Zielstufe.
      </p>
      <p class="mt-1.5 mb-0 text-[12px] leading-normal text-ink-muted">
        Regeln heben nur an – eine höhere eigene Freigabe bleibt, „Verboten“ gewinnt immer. Sie werden live berechnet:
        Fällt die Bedingung weg (Änderung, Herabstufung oder Rollensperre per Sanktion), fallen auch die abgeleiteten
        Freigaben weg. Regeln können aufeinander aufbauen. Nach einer Änderung hier überschreibt der Import der
        Mitgliederliste die Regeln nur noch mit <code class="font-mono">--force-rules</code>.
      </p>
    </div>
    <p
      v-if="!draft.length"
      class="m-0 border-b border-line px-5 py-4 text-[13px] text-ink-muted"
    >
      Noch keine Regeln.
    </p>
    <div
      v-for="(r, i) in draft"
      :key="i"
      class="flex flex-col gap-2 border-b border-line px-5 py-3.5"
      data-testid="unlock-rule"
    >
      <div class="flex flex-wrap items-center gap-2.5 text-[14px] text-ink-soft">
        <span class="font-mono text-[11px] text-ink-dim">#{{ i + 1 }}</span>
        Wenn
        <EuInput
          v-model.number="r.ifRoleId"
          as="select"
          class="w-50 max-w-full"
          :aria-label="`Regel ${i + 1}: Bedingungsrolle`"
        >
          <option
            v-for="ro in roles"
            :key="ro.id"
            :value="ro.id"
          >
            {{ ro.name }}{{ ro.disabled ? ' (deaktiviert)' : '' }}
          </option>
        </EuInput>
        <span
          role="group"
          :aria-label="`Regel ${i + 1}: Stufen der Bedingung`"
          class="flex gap-1"
        >
          <EuButton
            v-for="l in LEVELS"
            :key="l.code"
            size="s"
            :aria-pressed="r.ifLevels.includes(l.code)"
            @click="toggleLevel(r, l.code)"
          >{{ l.label }}</EuButton>
        </span>
        <EuInput
          as="select"
          size="s"
          class="w-36 max-w-full"
          value=""
          :aria-label="`Regel ${i + 1}: mindestens …`"
          @change="setMin(r, $event)"
        >
          <option value="">
            mindestens …
          </option>
          <option
            v-for="l in LEVELS"
            :key="l.code"
            :value="l.code"
          >
            {{ l.label }}
          </option>
        </EuInput>
      </div>
      <div class="flex flex-wrap items-center gap-2.5 text-[14px] text-ink-soft">
        <span class="font-mono text-[11px] text-ink-dim">→</span>
        dann
        <span
          v-for="t in r.thenRoleIds"
          :key="t"
          class="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface-300 py-1 pr-1 pl-2.5 text-[13px] text-ink"
        >
          {{ roleName(t) }}
          <button
            type="button"
            class="cursor-pointer border-0 bg-transparent px-1 text-danger-text"
            :aria-label="`${roleName(t)} aus Regel ${i + 1} entfernen`"
            @click="r.thenRoleIds = r.thenRoleIds.filter(x => x !== t)"
          >×</button>
        </span>
        <EuInput
          as="select"
          class="w-50 max-w-full"
          value=""
          :aria-label="`Regel ${i + 1}: Rolle hinzufügen`"
          @change="addTarget(r, $event)"
        >
          <option value="">
            + Rolle …
          </option>
          <option
            v-for="ro in active.filter(x => x.id !== r.ifRoleId && !r.thenRoleIds.includes(x.id))"
            :key="ro.id"
            :value="ro.id"
          >
            {{ ro.name }}
          </option>
        </EuInput>
        mindestens
        <EuInput
          v-model="r.thenLevel"
          as="select"
          class="w-40 max-w-full"
          :aria-label="`Regel ${i + 1}: Zielstufe`"
        >
          <option
            v-for="l in LEVELS"
            :key="l.code"
            :value="l.code"
          >
            {{ l.label }}
          </option>
        </EuInput>
        <EuButton
          size="icon"
          variant="danger"
          class="ml-auto"
          :aria-label="`Regel ${i + 1} entfernen`"
          @click="draft.splice(i, 1)"
        >
          ×
        </EuButton>
      </div>
      <p class="m-0 text-[12px] text-ink-muted">
        Wenn {{ roleName(r.ifRoleId) }} {{ condText(r.ifLevels) }}, dann {{ r.thenRoleIds.map(roleName).join(', ') || '…' }}
        mindestens {{ LEVELS.find(l => l.code === r.thenLevel)?.label }}.
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-3 px-5 py-4">
      <EuButton
        variant="accent"
        @click="addRule"
      >
        + Regel
      </EuButton>
      <template v-if="dirty">
        <EuButton
          class="ml-auto"
          @click="load"
        >
          Verwerfen
        </EuButton>
        <EuButton
          variant="primary"
          :disabled="busy"
          data-testid="rules-save"
          @click="save"
        >
          Regeln speichern
        </EuButton>
      </template>
    </div>
  </EuCard>
</template>

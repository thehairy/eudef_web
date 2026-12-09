<script setup lang="ts">
/**
 * Slotvorlagen verwalten: Adminpanel → Missionen (Team-Vorlagen, Presets, Begrenzungen für alle) und 02.1 Meine Vorlagen (eigene Team-Vorlagen und
 * Presets). Team-Vorlagen mit Voreinstellung Aktiv / Bei Bedarf / Aus, Presets für einzelne Teams, Begrenzungen.
 */
import type { StoredGroup } from '@eudef/db'
import { checkLimits, GROUP_KIND_LABELS, type LimitScope, type ListRadio, normalizeListRadio, type RadioDevice, SCOPE_LABELS, SIDES } from '@eudef/domain'
import { apiError } from '~/utils/format'

type Tab = 'sets' | 'presets' | 'limits'
/* `only`: nur dieser Teil, ohne eigene Reiter (im Adminpanel ist jeder Teil eine eigene Seite mit Reiter oben) */
const props = defineProps<{ api: string, admin: boolean, only?: Tab }>()
const toast = useToast()
const { data, refresh, error } = await useFetch<{
  teamSets: { id: number, name: string, isStandard: boolean, disabled: boolean, radio: ListRadio | null, groups: StoredGroup[] }[]
  presets: StoredGroup[]
  sharedPresets: StoredGroup[]
  standard: { id: number, name: string, radio: ListRadio | null, groups: StoredGroup[] } | null
  limits: { id: number, roleIds: number[], perRole: boolean, scope: LimitScope, min: number | null, max: number | null, note: string }[]
  roles: { id: number, name: string, areaId: number, disabled: boolean }[]
  areas: { id: number, code: string, name: string }[]
  dlcs: { id: number, name: string }[]
  members: { id: number, callsign: string }[]
  radios: RadioDevice[]
}>(props.api, { key: props.api })

const TABS = computed(() => [
  { key: 'sets' as Tab, label: 'Team-Vorlagen' },
  { key: 'presets' as Tab, label: 'Presets' },
  { key: 'limits' as Tab, label: 'Begrenzungen' },
])
const tab = ref<Tab>(props.only ?? 'sets')
const lists = computed(() => ({ roles: data.value?.roles ?? [], areas: data.value?.areas ?? [], dlcs: data.value?.dlcs ?? [], members: data.value?.members ?? [], limits: data.value?.limits ?? [], radios: data.value?.radios ?? [] }))
const roleName = (id: number) => data.value?.roles.find(r => r.id === id)?.name ?? '?'
const busy = ref(false)
async function send(body: Record<string, unknown>, ok: string) {
  busy.value = true
  try {
    const r = await $fetch<{ id?: number } | null>(props.api, { method: 'POST', body })
    toast.add({ title: ok, color: 'success' })
    await refresh()
    return r
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return null
  }
  finally {
    busy.value = false
  }
}
const strip = (g: StoredGroup): StoredGroup => ({ ...structuredClone(toRaw(g)), id: undefined, slots: g.slots.map(s => ({ ...structuredClone(toRaw(s)), id: undefined })) })

/* Team-Vorlagen */
const setId = ref<number | null>(null)
const name = ref('')
const groups = ref<StoredGroup[]>([])
/** Longrange-Netze der Vorlage (Funkplan) */
const radio = ref<ListRadio>({ nets: [] })
const baseSig = ref('')
const sig = () => JSON.stringify([name.value, groups.value, radio.value])
function loadSet(id: number | null) {
  const t = data.value?.teamSets.find(x => x.id === id) ?? null
  setId.value = t?.id ?? null
  name.value = t?.name ?? 'Neue Vorlage'
  groups.value = t ? structuredClone(toRaw(t.groups)) : []
  radio.value = normalizeListRadio(t?.radio ? structuredClone(toRaw(t.radio)) : null)
  baseSig.value = sig()
}
watch(data, (d) => {
  if (!d) return
  if (!d.teamSets.some(t => t.id === setId.value)) loadSet(d.teamSets.find(t => t.isStandard)?.id ?? d.teamSets[0]?.id ?? null)
  else loadSet(setId.value)
}, { immediate: true })
const dirty = computed(() => sig() !== baseSig.value)
const current = computed(() => data.value?.teamSets.find(t => t.id === setId.value) ?? null)
function newSet(e: Event) {
  const el = e.target as HTMLSelectElement
  const v = el.value
  el.value = ''
  if (!v) return
  const srcSet = v === '__std' ? data.value?.standard : v === '__empty' ? null : data.value?.teamSets.find(t => String(t.id) === v)
  const src = srcSet?.groups ?? []
  radio.value = normalizeListRadio(srcSet?.radio ? structuredClone(toRaw(srcSet.radio)) : null)
  setId.value = null
  name.value = v === '__empty' ? 'Neue Vorlage' : `Kopie von ${v === '__std' ? data.value?.standard?.name : data.value?.teamSets.find(t => String(t.id) === v)?.name}`
  groups.value = (src ?? []).map(strip)
  baseSig.value = ''
}
const open = ref<number | null>(null)
function move(i: number, d: number) {
  const j = i + d
  if (j < 0 || j >= groups.value.length) return
  ;[groups.value[i], groups.value[j]] = [groups.value[j]!, groups.value[i]!]
}
function addTeam() {
  const used = new Set(groups.value.map(g => g.key))
  let key = 'team'
  for (let n = 2; used.has(key); n++) key = `team${n}`
  groups.value.push({ key, name: 'Neues Team', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [] })
  open.value = groups.value.length - 1
}
/** JSON-Import: als neue, ungespeicherte Vorlage in den Editor */
function importSet(f: { name: string, groups: StoredGroup[], radio?: ListRadio | null }) {
  setId.value = null
  name.value = f.name
  groups.value = f.groups
  radio.value = normalizeListRadio(f.radio ?? null)
  baseSig.value = ''
  open.value = null
}
const delAsk = ref(false)
watch(setId, () => (delAsk.value = false))
async function deleteSet(id: number) {
  delAsk.value = false
  await send({ op: 'deleteSet', id }, 'Vorlage gelöscht.')
}
async function saveSet() {
  const r = await send({ op: 'saveSet', id: setId.value, name: name.value, groups: groups.value, radio: radio.value }, 'Vorlage gespeichert.')
  if (r?.id) loadSet(r.id)
}
/* Verstöße der bearbeiteten Vorlage, in 06.1 wie in 02.1 („Aus“ zählt nicht, Ausbildung ist ausgenommen) */
const limitState = computed(() => (data.value ? checkLimits(groups.value.filter(g => g.mode !== 'off'), data.value.limits, roleName) : []))
const sortedRoles = computed(() => (data.value?.roles ?? []).toSorted((a, b) => a.name.localeCompare(b.name, 'de')))
/** Begrenzung als Satz für die Nur-Lese-Ansicht in 02.1 */
function limitText(l: Limit): string {
  const who = l.roleIds.map(roleName).join(' / ') || '—'
  const range = l.min !== null && l.max !== null ? (l.min === l.max ? `genau ${l.min}` : `${l.min}–${l.max}`) : l.max !== null ? `max. ${l.max}` : `mind. ${l.min}`
  return `${who}: ${range} ${SCOPE_LABELS[l.scope]}${l.perRole && l.roleIds.length > 1 ? ' (je Rolle)' : ''}`
}
const MODES = [{ v: 'on', l: 'Aktiv' }, { v: 'on_demand', l: 'Bei Bedarf' }, { v: 'off', l: 'Aus' }] as const

/* Presets */
const presets = ref<StoredGroup[]>([])
watch(() => data.value?.presets, p => (presets.value = structuredClone(toRaw(p ?? []))), { immediate: true })
const openPreset = ref<number | null>(null)
function addPreset(from: string) {
  const src = from === '__empty' ? null : [...groups.value, ...(data.value?.sharedPresets ?? [])].find(g => g.key === from || String(g.id) === from)
  presets.value.push(src ? strip(src) : { key: 'preset', name: 'Neues Preset', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [] })
  openPreset.value = presets.value.length - 1
}
/** JSON-Import: jedes Team der Datei als neues, ungespeichertes Preset */
function importPresets(f: { groups: StoredGroup[] }) {
  presets.value.push(...f.groups)
  openPreset.value = null
}
/* Trupp-Presets zum Einfügen: eigene und (in 02.1) die für alle */
const truppPresetList = computed(() => [
  ...(data.value?.presets ?? []).filter(p => !p.disabled).map(p => ({ ...p, own: !props.admin })),
  ...(data.value?.sharedPresets ?? []).filter(p => !p.disabled).map(p => ({ ...p, own: false })),
])

/* Begrenzungen */
type Limit = NonNullable<typeof data.value>['limits'][number]
const limits = ref<Omit<Limit, 'id'>[]>([])
watch(() => data.value?.limits, l => (limits.value = structuredClone(toRaw(l ?? [])).map(({ id: _id, ...x }) => x)), { immediate: true })
function addLimit() {
  limits.value.push({ roleIds: [], perRole: false, scope: 'gruppe', min: null, max: 1, note: '' })
}
const num = (v: string) => (v === '' ? null : Math.max(0, Number(v) || 0))
</script>

<template>
  <p
    v-if="error"
    class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
  >
    {{ apiError(error).message }}
  </p>
  <div v-else>
    <EuTabs
      v-if="!only"
      v-model="tab"
      :items="TABS"
      label="Vorlagen"
      class="mb-5"
    />

    <!-- Team-Vorlagen -->
    <EuCard v-if="tab === 'sets'">
      <div class="flex flex-col gap-2 border-b border-line p-5">
        <EuField label="Vorlage">
          <div class="flex flex-wrap gap-3">
            <EuInput
              as="select"
              :value="setId ?? ''"
              class="w-90 max-w-full"
              data-testid="teamset-select"
              @change="(e: Event) => loadSet(Number((e.target as HTMLSelectElement).value) || null)"
            >
              <option
                v-if="setId === null"
                value=""
              >
                {{ name || 'Neue Vorlage' }} (ungespeichert)
              </option>
              <option
                v-for="t in data?.teamSets ?? []"
                :key="t.id"
                :value="t.id"
              >
                {{ t.name }}{{ t.isStandard ? ' (Vorschlag)' : '' }}{{ t.disabled ? ' (deaktiviert)' : '' }}
              </option>
            </EuInput>
            <EuInput
              value=""
              as="select"
              class="w-110 max-w-full"
              aria-label="Neue Team-Vorlage"
              @change="newSet"
            >
              <option value="">
                + Neue Team-Vorlage …
              </option>
              <option value="__empty">
                Leer
              </option>
              <option
                v-if="data?.standard"
                value="__std"
              >
                Kopie von {{ data.standard.name }}
              </option>
              <option
                v-for="t in data?.teamSets ?? []"
                :key="t.id"
                :value="String(t.id)"
              >
                Kopie von {{ t.name }}
              </option>
            </EuInput>
          </div>
        </EuField>
        <p class="m-0 text-[12px] text-ink-muted">
          <template v-if="admin">
            Die Vorlage mit „Vorschlag“ wird bei neuen Missionen vorgeschlagen. Weitere sind bei der Missionserstellung wählbar.
          </template>
          <template v-else>
            Eigene Vorlagen siehst nur du; beim Missionsbau stehen sie neben den Vorlagen für alle.
          </template>
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <EuInput
            v-model="name"
            size="s"
            class="w-72 max-w-full"
            aria-label="Name der Vorlage"
          />
          <EuButton
            v-if="admin && current && !current.isStandard"
            size="s"
            :disabled="busy"
            @click="send({ op: 'standard', id: current.id }, 'Als Vorschlag gesetzt.')"
          >
            Als Vorschlag setzen
          </EuButton>
          <EuButton
            v-if="current && !current.isStandard"
            size="s"
            :disabled="busy"
            data-testid="teamset-toggle"
            @click="send({ op: 'disableSet', id: current.id, disabled: !current.disabled }, current.disabled ? 'Vorlage aktiviert.' : 'Vorlage deaktiviert.')"
          >
            {{ current.disabled ? 'Aktivieren' : 'Deaktivieren' }}
          </EuButton>
          <EuButton
            v-if="current && !current.isStandard"
            size="s"
            variant="danger"
            :disabled="busy"
            @click="delAsk = true"
          >
            Vorlage löschen
          </EuButton>
          <MissionTemplateFile
            :lists="lists"
            type="teamSet"
            :current="{ name, groups, radio }"
            @import="importSet"
          />
        </div>
        <EuNotice
          v-if="current?.disabled"
          variant="warn"
          data-testid="teamset-disabled"
        >
          Deaktiviert: Die Vorlage bleibt gespeichert und bearbeitbar, wird bei der Missionserstellung aber nicht mehr angeboten. Bestehende Missionen und Entwürfe sind nicht betroffen.
        </EuNotice>
        <div
          v-if="delAsk && current"
          role="alertdialog"
          aria-label="Vorlage löschen"
          class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-sm border border-danger bg-danger-soft px-3 py-2.5"
        >
          <span class="flex-[1_1_260px] text-[13px] text-ink">
            „{{ current.name }}“ wirklich löschen? Bestehende Missionen behalten ihre Slots<template v-if="admin">; „Bereich geändert“ wird dort dann gegen „Standard“ geprüft</template>.
          </span>
          <EuButton
            size="s"
            variant="danger"
            :disabled="busy"
            @click="deleteSet(current.id)"
          >
            Ja, löschen
          </EuButton>
          <EuButton
            size="s"
            @click="delAsk = false"
          >
            Abbrechen
          </EuButton>
        </div>
      </div>
      <MissionTemplateRadio
        v-if="data"
        v-model:groups="groups"
        v-model:list="radio"
        :devices="data.radios"
      />
      <EuCardHead>
        <EuLabel>TEAM-VORLAGEN</EuLabel>
        <span
          class="font-mono text-[11px]"
          :class="limitState.length ? 'text-gold-text' : 'text-accent-text'"
          data-testid="limit-summary"
        ><EuGlyph
          v-if="!limitState.length"
          name="check"
          class="mr-1"
        />{{ limitState.length ? `${limitState.length} Begrenzung(en) verletzt` : 'alle Begrenzungen eingehalten' }}</span>
      </EuCardHead>
      <div
        v-if="limitState.length"
        class="flex flex-col gap-1.5 border-b border-line px-5 py-3.5"
        data-testid="limit-violations"
      >
        <EuNotice
          v-for="w in limitState"
          :key="`${w.key}|${w.max}`"
          :variant="w.max ? 'danger' : 'warn'"
        >
          <EuGlyph
            v-if="w.max"
            name="x"
          /><template v-else>
            !
          </template> {{ w.text }}
        </EuNotice>
        <p class="m-0 text-[12px] text-ink-muted">
          Speichern geht trotzdem. Beim Missionsbau mit dieser Vorlage werden die Verstöße erneut angezeigt.
          Teams der Art „Ausbildung“ zählen nicht mit.
        </p>
      </div>
      <div
        v-for="(g, gi) in groups"
        :key="gi"
        class="border-b border-line px-5 py-3.5"
        data-testid="template-team"
      >
        <div class="flex flex-wrap items-center gap-2">
          <EuInput
            v-model="g.name"
            class="w-65 max-w-full font-display text-[16px] font-bold uppercase"
            aria-label="Teamname"
          />
          <span class="font-mono text-[11px] text-ink-muted">{{ g.slots.length }} Slots</span>
          <EuInput
            v-model="g.kind"
            as="select"
            size="s"
            class="w-32 max-w-full"
            aria-label="Art"
          >
            <option
              v-for="(l, k) in GROUP_KIND_LABELS"
              :key="k"
              :value="k"
            >
              {{ l }}
            </option>
          </EuInput>
          <EuInput
            v-model="g.side"
            as="select"
            size="s"
            class="w-32 max-w-full"
            aria-label="Seite"
          >
            <option
              v-for="s in SIDES"
              :key="s.value"
              :value="s.value"
            >
              {{ s.label }}
            </option>
          </EuInput>
          <span class="ml-auto flex flex-wrap gap-1.5">
            <EuButton
              v-for="mo in MODES"
              :key="mo.v"
              size="s"
              :variant="g.mode !== mo.v ? 'secondary' : mo.v === 'on' ? 'primary' : mo.v === 'on_demand' ? 'warn' : 'secondary'"
              :class="g.mode === mo.v && mo.v === 'off' ? 'border-line-strong bg-surface-300' : ''"
              :data-active="g.mode === mo.v || undefined"
              @click="g.mode = mo.v"
            >{{ mo.l }}</EuButton>
            <EuButton
              size="icon"
              aria-label="Nach oben"
              @click="move(gi, -1)"
            >↑</EuButton>
            <EuButton
              size="icon"
              aria-label="Nach unten"
              @click="move(gi, 1)"
            >↓</EuButton>
            <EuButton
              size="s"
              :aria-pressed="open === gi"
              @click="open = open === gi ? null : gi"
            >Slots bearbeiten</EuButton>
            <EuButton
              size="s"
              variant="danger"
              :aria-label="`${g.name} entfernen`"
              @click="groups.splice(gi, 1); open = null"
            >×</EuButton>
          </span>
        </div>
        <p class="m-0 mt-1.5 text-[13px] text-ink-muted">
          {{ g.slots.map(s => roleName(s.roleId)).join(', ') || 'Noch keine Slots' }}
        </p>
        <MissionTeamRadio
          v-if="data && g.mode !== 'off'"
          :groups="groups"
          :index="gi"
          :list="radio"
          :devices="data.radios"
        />
        <MissionSlotListEditor
          v-if="open === gi && data"
          v-model="groups"
          :lists="lists"
          :only="gi"
          :presets="truppPresetList"
          class="mt-3"
        />
      </div>
      <div class="flex flex-wrap items-center gap-3 p-5">
        <EuButton
          variant="accent"
          size="s"
          @click="addTeam"
        >
          + Team
        </EuButton>
        <EuButton
          v-if="dirty"
          class="ml-auto"
          variant="primary"
          :disabled="busy || !name.trim()"
          data-testid="template-save"
          @click="saveSet"
        >
          Vorlage speichern
        </EuButton>
      </div>
    </EuCard>

    <!-- Presets -->
    <EuCard v-else-if="tab === 'presets'">
      <p class="m-0 border-b border-line p-5 text-[13px] text-ink-soft">
        Presets sind einzelne Teams (z. B. „Panzer“, „Heli“), die man beim Missionsbau mit „+ Team hinzufügen“ einfügt.
        Deaktivierte Presets bleiben hier gespeichert, werden beim Missionsbau aber nicht angeboten.
      </p>
      <div
        v-for="(g, gi) in presets"
        :key="gi"
        class="border-b border-line px-5 py-3.5"
        :class="g.disabled ? 'bg-surface-200' : ''"
        data-testid="preset-row"
      >
        <div class="flex flex-wrap items-center gap-2">
          <EuInput
            v-model="g.name"
            class="w-65 max-w-full font-display text-[16px] font-bold uppercase"
            :class="g.disabled ? 'text-ink-muted' : ''"
            aria-label="Name des Presets"
          />
          <span class="font-mono text-[11px] text-ink-muted">{{ g.slots.length }} Slots</span>
          <EuChip
            v-if="g.disabled"
            size="s"
            title="Wird beim Missionsbau nicht angeboten"
          >
            Deaktiviert
          </EuChip>
          <span class="ml-auto flex flex-wrap gap-1.5">
            <EuButton
              size="s"
              :aria-pressed="openPreset === gi"
              @click="openPreset = openPreset === gi ? null : gi"
            >Slots bearbeiten</EuButton>
            <MissionTemplateFile
              :lists="lists"
              type="preset"
              :current="{ name: g.name, groups: [g] }"
              export-label="JSON"
              no-import
            />
            <EuButton
              size="s"
              variant="primary"
              :disabled="busy"
              @click="send({ op: 'savePreset', group: g }, 'Preset gespeichert.')"
            >Speichern</EuButton>
            <EuButton
              v-if="g.id"
              size="s"
              :disabled="busy"
              data-testid="preset-toggle"
              @click="send({ op: 'disablePreset', id: g.id, disabled: !g.disabled }, g.disabled ? 'Preset aktiviert.' : 'Preset deaktiviert.')"
            >{{ g.disabled ? 'Aktivieren' : 'Deaktivieren' }}</EuButton>
            <EuButton
              size="s"
              variant="danger"
              :disabled="busy"
              @click="g.id ? send({ op: 'deletePreset', id: g.id }, 'Preset gelöscht.') : presets.splice(gi, 1)"
            >Löschen</EuButton>
          </span>
        </div>
        <p class="m-0 mt-1.5 text-[13px] text-ink-muted">
          {{ g.slots.map(s => roleName(s.roleId)).join(', ') || 'Noch keine Slots' }}
        </p>
        <MissionSlotListEditor
          v-if="openPreset === gi && data"
          v-model="presets"
          :lists="lists"
          :only="gi"
          standalone
          class="mt-3"
        />
      </div>
      <div class="flex flex-wrap items-center gap-3 p-5">
        <EuInput
          value=""
          as="select"
          size="s"
          class="w-80 max-w-full"
          aria-label="Preset hinzufügen"
          @change="(e: Event) => { const el = e.target as HTMLSelectElement; addPreset(el.value); el.value = '' }"
        >
          <option value="">
            + Preset …
          </option>
          <option value="__empty">
            Leer
          </option>
          <option
            v-for="g in groups"
            :key="g.key"
            :value="g.key"
          >
            Aus Team {{ g.name }}
          </option>
        </EuInput>
        <MissionTemplateFile
          :lists="lists"
          type="preset"
          import-label="Presets aus JSON …"
          @import="importPresets"
        />
      </div>
    </EuCard>

    <!-- Begrenzungen (02.1: nur lesen) -->
    <EuCard v-else-if="!admin">
      <p class="m-0 border-b border-line p-5 text-[13px] text-ink-soft">
        Diese Begrenzungen gelten beim Missionsbau für alle Slotlisten. Rollen über dem Maximum sind dort gesperrt, fehlende Mindestzahlen werden angezeigt.
        Teams der Art „Ausbildung“ sind ausgenommen.
      </p>
      <p
        v-if="!(data?.limits.length)"
        class="m-0 p-5 text-[13px] text-ink-muted"
      >
        Keine Begrenzungen festgelegt.
      </p>
      <ul
        v-else
        class="m-0 list-none p-0"
      >
        <li
          v-for="l in data?.limits ?? []"
          :key="l.id"
          class="border-b border-line px-5 py-3 text-[14px] text-ink last:border-b-0"
          data-testid="limit-readonly"
        >
          {{ limitText(l) }}
          <span
            v-if="l.note"
            class="block text-[12px] text-ink-muted"
          >{{ l.note }}</span>
        </li>
      </ul>
    </EuCard>

    <!-- Begrenzungen -->
    <EuCard v-else>
      <p class="m-0 border-b border-line p-5 text-[13px] text-ink-soft">
        Begrenzungen gelten überall, wo Slots bearbeitet werden: Rollen über dem Maximum sind gesperrt, fehlende Mindestzahlen werden angezeigt.
        „Je Rolle“ zählt jede Rolle einzeln, sonst alle zusammen. Teams der Art „Ausbildung“ sind ausgenommen.
      </p>
      <div
        v-for="(l, li) in limits"
        :key="li"
        class="flex flex-col gap-2 border-b border-line px-5 py-3.5"
        data-testid="limit-row"
      >
        <div class="flex flex-wrap items-center gap-2">
          <EuChip
            v-for="r in l.roleIds"
            :key="r"
            variant="muted"
          >
            {{ roleName(r) }}
            <button
              type="button"
              class="cursor-pointer border-0 bg-transparent p-0 text-ink-muted"
              :aria-label="`${roleName(r)} entfernen`"
              @click="l.roleIds = l.roleIds.filter(x => x !== r)"
            >
              ×
            </button>
          </EuChip>
          <EuInput
            as="select"
            size="s"
            class="w-48 max-w-full"
            aria-label="Rolle hinzufügen"
            value=""
            @change="(e: Event) => { const v = Number((e.target as HTMLSelectElement).value); if (v && !l.roleIds.includes(v)) l.roleIds.push(v); (e.target as HTMLSelectElement).value = '' }"
          >
            <option value="">
              + Rolle …
            </option>
            <option
              v-for="r in sortedRoles"
              :key="r.id"
              :value="r.id"
            >
              {{ r.name }}
            </option>
          </EuInput>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <EuField
            label="Min."
            size="s"
          >
            <EuInput
              size="s"
              type="number"
              min="0"
              class="w-20 max-w-full"
              :value="l.min ?? ''"
              @change="(e: Event) => l.min = num((e.target as HTMLInputElement).value)"
            />
          </EuField>
          <EuField
            label="Max."
            size="s"
          >
            <EuInput
              size="s"
              type="number"
              min="0"
              class="w-20 max-w-full"
              :value="l.max ?? ''"
              @change="(e: Event) => l.max = num((e.target as HTMLInputElement).value)"
            />
          </EuField>
          <EuField
            label="Bereich"
            size="s"
          >
            <EuInput
              v-model="l.scope"
              as="select"
              size="s"
            >
              <option
                v-for="(lab, k) in SCOPE_LABELS"
                :key="k"
                :value="k"
              >
                {{ lab }}
              </option>
            </EuInput>
          </EuField>
          <EuCheckLabel
            v-model="l.perRole"
            class="mt-5"
          >
            je Rolle
          </EuCheckLabel>
          <EuField
            label="Hinweis"
            size="s"
            class="flex-1"
          >
            <EuInput
              v-model="l.note"
              size="s"
            />
          </EuField>
          <EuButton
            size="s"
            variant="danger"
            class="mt-5"
            @click="limits.splice(li, 1)"
          >
            Entfernen
          </EuButton>
        </div>
      </div>
      <div class="flex gap-3 p-5">
        <EuButton
          variant="accent"
          size="s"
          @click="addLimit"
        >
          + Begrenzung
        </EuButton>
        <EuButton
          variant="primary"
          class="ml-auto"
          :disabled="busy"
          data-testid="limits-save"
          @click="send({ op: 'limits', limits }, 'Begrenzungen gespeichert.')"
        >
          Begrenzungen speichern
        </EuButton>
      </div>
    </EuCard>
  </div>
</template>

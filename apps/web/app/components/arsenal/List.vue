<script setup lang="ts">
/*
 * Arsenal, neue Struktur (Feature-Schalter arsenal.tables): Reiter Waffenklassen und Itemklassen, später auch die
 * Items der Arsenale. Eine Tabelle der Arma-DB, gruppiert nach Klasse (beim Arsenal: Typ): mehrere Klassen auf einmal
 * wählen, suchen, nach Stufe und Doppelten filtern, nach Spalten sortieren, hinzufügen (auch viele per Einfügen aus
 * Sheets), in der Zeile bearbeiten, viele Zeilen auf einmal ändern und ganze Klassen umbenennen, kopieren, löschen.
 * Schreibt direkt in die Arma-DB; ohne „Arsenal bearbeiten“ nur lesen.
 */
import { ARSENAL_LISTS, type ArsenalListKind, isArmaClassname, isArsenalName, rowsFromPaste } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

const props = defineProps<{
  kind: ArsenalListKind
  canEdit: boolean
  stageNames: string[]
  /** Arsenal: bekannte Arsenale (Namensliste und Zuordnung) */
  loadouts?: string[]
  /** Arsenal: mit diesem Arsenal-Filter starten („-“ = keinem zugeordnet) */
  initialLoadout?: string
}>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

interface ExtraColumn { name: string, type: 'text' | 'number' | 'enum' | 'other', options?: string[], nullable: boolean }
interface Row {
  id: number
  group: string
  name: string
  beschreibung: string | null
  stufe: number | null
  zuordnung: string[] | null
  createdBy: string | null
  updatedBy: string | null
  updatedAt: string | null
  ncDeleted: boolean
  extra: Record<string, string | number | null>
  alsoIn: string[]
}
type Sort = 'group' | 'name' | 'stage' | 'updated'

const def = computed(() => ARSENAL_LISTS[props.kind])
const groupWord = computed(() => (props.kind === 'loadouts' ? 'Typ' : 'Klasse'))
/* Artikel: ein Typ, eine Klasse */
const newGroupWord = computed(() => (props.kind === 'loadouts' ? 'Neuer Typ' : 'Neue Klasse'))
const oneGroupWord = computed(() => (props.kind === 'loadouts' ? 'genau einen Typ' : 'genau eine Klasse'))
const base = computed(() => `/api/admin/arsenal/lists/${props.kind}`)

const { data: overview, error: overviewError, refresh: refreshOverview } = await useFetch<{ groups: { name: string, count: number }[], total: number, hasStage: boolean, hasZuordnung: boolean, extra: ExtraColumn[] }>(() => base.value)

/* Klassen: mehrere wählbar; neue Klassen gibt es erst mit der ersten Zeile, bis dahin nur hier */
const selected = ref<string[]>([])
const pending = ref<string[]>([])
const groups = computed(() => {
  const list = [...(overview.value?.groups ?? [])]
  for (const p of pending.value) if (!list.some(g => g.name === p)) list.push({ name: p, count: 0 })
  return list.sort((a, b) => a.name.localeCompare(b.name))
})
const single = computed(() => (selected.value.length === 1 ? selected.value[0]! : null))
function toggleGroup(name: string) {
  selected.value = selected.value.includes(name) ? selected.value.filter(g => g !== name) : [...selected.value, name]
}

const search = ref('')
const term = ref('')
let debounce: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(debounce)
  debounce = setTimeout(() => {
    term.value = v.trim()
    page.value = 1
  }, 250)
})
const stage = ref('')
const dupOnly = ref(false)
const loadout = ref(props.initialLoadout ?? '')
const sort = ref<Sort>('group')
const desc = ref(false)
const page = ref(1)
watch([selected, stage, dupOnly, loadout, sort, desc], () => {
  page.value = 1
  editing.value = null
})
function sortBy(s: Sort) {
  if (sort.value === s) desc.value = !desc.value
  else {
    sort.value = s
    desc.value = false
  }
}
const arrow = (s: Sort) => (sort.value === s ? (desc.value ? ' ↓' : ' ↑') : '')
const query = computed(() => ({
  klassen: selected.value.join(',') || undefined,
  q: term.value || undefined,
  stufe: stage.value === '' ? undefined : stage.value,
  doppelt: dupOnly.value ? '1' : undefined,
  arsenal: loadout.value || undefined,
  sort: sort.value,
  ab: desc.value ? '1' : undefined,
  page: page.value,
}))
const { data, error, refresh, status } = await useFetch<{ rows: Row[], total: number, page: number, pageSize: number, extra: ExtraColumn[], hasStage: boolean, hasZuordnung: boolean }>(
  () => `${base.value}/rows`, { query, watch: [query] },
)
const pages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.pageSize)) : 1))
const hasStage = computed(() => !!overview.value?.hasStage)
const showGroup = computed(() => !single.value)

const busy = ref<string | null>(null)
async function call<T>(id: string, fn: () => Promise<T>, ok?: (r: T) => string | null) {
  busy.value = id
  try {
    const r = await fn()
    const msg = ok?.(r)
    if (msg) toast.add({ title: msg, color: 'success' })
    await Promise.all([refresh(), refreshOverview()])
    emit('changed')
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

/* Neue Klasse */
const newGroup = ref<string | null>(null)
const newGroupValid = computed(() => !!newGroup.value && isArsenalName(newGroup.value.trim()))
function createGroup() {
  const name = newGroup.value?.trim() ?? ''
  if (!isArsenalName(name)) return
  if (!groups.value.some(g => g.name === name)) pending.value = [...pending.value, name]
  selected.value = [name]
  newGroup.value = null
}

/* Klasse umbenennen, kopieren, löschen (genau eine gewählt) */
const groupOp = ref<'rename' | 'copy' | 'delete' | null>(null)
const groupTo = ref('')
const singleCount = computed(() => groups.value.find(g => g.name === single.value)?.count ?? 0)
function runGroupOp() {
  const g = single.value
  const op = groupOp.value
  if (!g || !op) return
  if (!singleCount.value) {
    // nur hier angelegt: ohne Zeilen gibt es in der Datenbank nichts zu ändern
    pending.value = op === 'delete' ? pending.value.filter(p => p !== g) : pending.value.map(p => (p === g ? groupTo.value.trim() : p))
    selected.value = op === 'delete' ? [] : [groupTo.value.trim()]
    groupOp.value = null
    return
  }
  const body = op === 'delete' ? { group: g, op: { action: 'delete' as const } } : { group: g, op: { action: op, to: groupTo.value.trim() } }
  return call('group', () => $fetch<{ changed: number, refs?: Usage }>(`${base.value}/group`, { method: 'POST', body }), (r) => {
    groupOp.value = null
    if (op === 'rename') selected.value = [groupTo.value.trim()]
    if (op === 'delete') selected.value = []
    pending.value = pending.value.filter(p => p !== g)
    if (op === 'delete') return `${g} gelöscht (${r.changed} ${r.changed === 1 ? 'Zeile' : 'Zeilen'}).`
    if (op === 'rename') {
      const refs = r.refs ? usageText(r.refs) : ''
      return `${g} heißt jetzt ${groupTo.value.trim()}.${refs ? ` Mitgezogen: ${refs}.` : ''}`
    }
    return `${r.changed} ${r.changed === 1 ? 'Zeile' : 'Zeilen'} nach ${groupTo.value.trim()} kopiert.`
  })
}
watch(single, () => (groupOp.value = null))

/* Waffenklasse löschen: wer nennt sie noch (Shop-Limitierungen, Spieler-Items)? */
interface Usage { products: number, items: number, requests: number, gifts: number, players: number | null }
function usageText(u: Usage) {
  const n = (v: number, one: string, many: string) => (v ? `${v} ${v === 1 ? one : many}` : '')
  return [
    n(u.products, 'Shop-Produkt', 'Shop-Produkte'),
    n(u.items, 'gekauftes Item', 'gekaufte Items'),
    n(u.requests, 'Anfrage', 'Anfragen'),
    n(u.gifts, 'Geschenk', 'Geschenke'),
    n(u.players ?? 0, 'Spieler-Item', 'Spieler-Items'),
  ].filter(Boolean).join(', ')
}
const usage = ref<Usage | null>(null)
watch([groupOp, single], async ([op, g]) => {
  usage.value = null
  if (op !== 'delete' || props.kind !== 'weapons' || !g || !singleCount.value) return
  try {
    usage.value = await $fetch<Usage>(`${base.value}/usage`, { query: { klasse: g } })
  }
  catch {
    usage.value = null
  }
})

/* Hinzufügen: eine Zeile oder viele per Einfügen (Spalten aus Sheets: Name, Beschreibung, Stufe) */
const fresh = reactive({ name: '', beschreibung: '', stufe: 0 })
const many = ref(false)
const pasted = ref('')
const pastedRows = computed(() => rowsFromPaste(pasted.value))
const pastedInvalid = computed(() => pastedRows.value.filter(r => !isArmaClassname(r.name)).map(r => r.name))
const addTarget = computed(() => single.value)
function added(r: { added: number, skipped: string[] }) {
  const g = addTarget.value
  pending.value = pending.value.filter(p => p !== g)
  if (!r.added && r.skipped.length) {
    toast.add({ title: `„${r.skipped[0]}“ gibt es ${props.kind === 'loadouts' ? 'im Arsenal' : `in ${g}`} schon.`, color: 'warning' })
    return null
  }
  return `${r.added} hinzugefügt${r.skipped.length ? `, ${r.skipped.length} gab es schon` : ''}.`
}
function addOne() {
  const g = addTarget.value
  if (!g || !fresh.name.trim()) return
  const row = { name: fresh.name.trim(), beschreibung: fresh.beschreibung.trim() || null, ...(hasStage.value ? { stufe: Number(fresh.stufe) } : {}) }
  return call('add', () => $fetch<{ added: number, skipped: string[] }>(`${base.value}/rows`, { method: 'POST', body: { group: g, rows: [row] } }), (r) => {
    if (r.added) {
      fresh.name = ''
      fresh.beschreibung = ''
    }
    return added(r)
  })
}
function addMany() {
  const g = addTarget.value
  if (!g || !pastedRows.value.length || pastedInvalid.value.length) return
  const rows = pastedRows.value.map(r => ({ name: r.name, beschreibung: r.beschreibung, ...(hasStage.value ? { stufe: r.stufe ?? Number(fresh.stufe) } : {}) }))
  return call('add', () => $fetch<{ added: number, skipped: string[] }>(`${base.value}/rows`, { method: 'POST', body: { group: g, rows } }), (r) => {
    pasted.value = ''
    return added(r)
  })
}

/* Auswahl und Sammelaktionen */
const picked = ref<number[]>([])
watch(data, () => (picked.value = picked.value.filter(id => data.value?.rows.some(r => r.id === id))))
const allPicked = computed(() => !!data.value?.rows.length && data.value.rows.every(r => picked.value.includes(r.id)))
const pick = (id: number, on: boolean) => (picked.value = on ? [...new Set([...picked.value, id])] : picked.value.filter(x => x !== id))
const pickAll = (on: boolean) => (picked.value = on ? (data.value?.rows ?? []).map(r => r.id) : [])
const bulkStage = ref('')
const bulkGroup = ref('')
const confirmBulkDelete = ref(false)
watch(picked, () => (confirmBulkDelete.value = false))
const bulkLoadout = ref('')
function bulk(op: { action: 'delete' } | { action: 'stage', stufe: number } | { action: 'move' | 'copy', group: string } | { action: 'loadout-add' | 'loadout-remove', loadout: string }) {
  const n = picked.value.length
  return call('bulk', () => $fetch<{ changed: number, skipped: string[] }>(`${base.value}/bulk`, { method: 'POST', body: { ids: picked.value, op } }), (r) => {
    picked.value = []
    bulkStage.value = ''
    if ('group' in op) pending.value = pending.value.filter(p => p !== op.group)
    const skip = r.skipped.length ? `, ${r.skipped.length} gab es dort schon` : ''
    if (op.action === 'delete') return `${r.changed} gelöscht.`
    if (op.action === 'stage') return `Stufe ${op.stufe} für ${r.changed} von ${n} gesetzt.`
    if (op.action === 'loadout-add') return `${r.changed} Items ${op.loadout} zugeordnet.`
    if (op.action === 'loadout-remove') return `${r.changed} Items aus ${op.loadout} entfernt.`
    return `${r.changed} ${op.action === 'move' ? 'verschoben' : 'kopiert'}${skip}.`
  })
}

/* Bearbeiten in der Zeile */
const editing = ref<number | null>(null)
const draft = reactive<{ name: string, beschreibung: string, stufe: number, group: string, zuordnung: string[], extra: Record<string, string | number | null> }>({ name: '', beschreibung: '', stufe: 0, group: '', zuordnung: [], extra: {} })
function edit(r: Row) {
  editing.value = r.id
  Object.assign(draft, { name: r.name, beschreibung: r.beschreibung ?? '', stufe: r.stufe ?? 0, group: r.group, zuordnung: [...(r.zuordnung ?? [])], extra: { ...r.extra } })
}
/* Arsenal: Zuordnung in der Zeile per Chip an/aus; bekannte Arsenale plus die, die schon dastehen */
const draftChoices = computed(() => {
  const out = [...(props.loadouts ?? [])]
  for (const z of draft.zuordnung) if (!out.some(n => n.toLowerCase() === z.toLowerCase())) out.push(z)
  return out
})
const inDraft = (n: string) => draft.zuordnung.some(z => z.toLowerCase() === n.toLowerCase())
const toggleDraft = (n: string) => (draft.zuordnung = inDraft(n) ? draft.zuordnung.filter(z => z.toLowerCase() !== n.toLowerCase()) : [...draft.zuordnung, n])
const editableExtra = computed(() => (data.value?.extra ?? []).filter(c => c.type !== 'other'))
function save(r: Row) {
  const extra = Object.fromEntries(editableExtra.value.filter(c => (draft.extra[c.name] ?? null) !== (r.extra[c.name] ?? null)).map(c => [c.name, draft.extra[c.name] === '' ? null : draft.extra[c.name] ?? null]))
  const body = {
    ...(draft.name.trim() !== r.name ? { name: draft.name.trim() } : {}),
    ...(draft.beschreibung.trim() !== (r.beschreibung ?? '') ? { beschreibung: draft.beschreibung.trim() || null } : {}),
    ...(hasStage.value && Number(draft.stufe) !== r.stufe ? { stufe: Number(draft.stufe) } : {}),
    ...(draft.group.trim() !== r.group ? { group: draft.group.trim() } : {}),
    ...(r.zuordnung && draft.zuordnung.join(',') !== r.zuordnung.join(',') ? { zuordnung: draft.zuordnung } : {}),
    ...(Object.keys(extra).length ? { extra } : {}),
  }
  if (!Object.keys(body).length) {
    editing.value = null
    return
  }
  return call(`row-${r.id}`, () => $fetch(`${base.value}/rows/${r.id}`, { method: 'PATCH', body }), () => {
    editing.value = null
    return 'Gespeichert.'
  })
}
const setStage = (r: Row, e: Event) => call(`row-${r.id}`, () => $fetch(`${base.value}/rows/${r.id}`, { method: 'PATCH', body: { stufe: Number((e.target as HTMLSelectElement).value) } }), () => `Stufe von ${r.name} geändert.`)
const confirmDelete = ref<number | null>(null)
const remove = (r: Row) => call(`row-${r.id}`, () => $fetch(`${base.value}/bulk`, { method: 'POST', body: { ids: [r.id], op: { action: 'delete' } } }), () => {
  confirmDelete.value = null
  return `${r.name} gelöscht.`
})
const stageLabel = (n: number | null) => (n === null ? '–' : `${n} · ${props.stageNames[n] ?? n}`)
</script>

<template>
  <div class="flex flex-col gap-4">
    <EuNotice
      v-if="overviewError"
      variant="danger"
      :title="`${def.label} nicht lesbar`"
      data-testid="arsenal-list-error"
    >
      {{ apiError(overviewError).message }}
    </EuNotice>
    <template v-else-if="overview">
      <!-- Klassen: mehrere wählbar -->
      <div
        class="flex flex-wrap items-center gap-1.5"
        :aria-label="`${groupWord} wählen (mehrere möglich)`"
        role="group"
        data-testid="arsenal-groups"
      >
        <button
          type="button"
          :aria-pressed="!selected.length"
          class="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-line-control bg-bg px-3 text-[13px] font-semibold text-ink-muted hover:text-ink aria-pressed:border-accent aria-pressed:text-ink"
          data-testid="arsenal-group-all"
          @click="selected = []"
        >
          Alle<span class="font-mono text-[11px] font-normal text-ink-dim">{{ overview.total }}</span>
        </button>
        <button
          v-for="g in groups"
          :key="g.name"
          type="button"
          :aria-pressed="selected.includes(g.name)"
          class="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border bg-bg px-3 font-mono text-[12px] font-medium text-ink-muted hover:text-ink aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-ink"
          :class="g.count ? 'border-line-control' : 'border-dashed border-line-strong'"
          :title="g.count ? undefined : 'Neu: erscheint in der Datenbank mit der ersten Zeile'"
          :data-testid="`arsenal-group-${g.name}`"
          @click="toggleGroup(g.name)"
        >
          {{ g.name }}<span class="text-[11px] text-ink-dim">{{ g.count }}</span>
        </button>
        <template v-if="canEdit">
          <form
            v-if="newGroup !== null"
            class="flex items-center gap-1.5"
            @submit.prevent="createGroup"
          >
            <EuInput
              v-model="newGroup"
              size="s"
              maxlength="64"
              class="w-44 font-mono"
              :placeholder="kind === 'items' ? 'z. B. Items_Sani' : kind === 'loadouts' ? 'z. B. Grenades' : 'z. B. Schrotflinte'"
              :aria-label="newGroupWord"
              data-testid="arsenal-group-new-name"
            />
            <EuButton
              type="submit"
              size="s"
              :disabled="!newGroupValid"
              data-testid="arsenal-group-new-ok"
            >
              Anlegen
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              @click="newGroup = null"
            >
              Abbrechen
            </EuButton>
          </form>
          <EuButton
            v-else
            size="s"
            variant="ghost"
            data-testid="arsenal-group-new"
            @click="newGroup = ''"
          >
            + {{ newGroupWord }}
          </EuButton>
        </template>
      </div>
      <p
        v-if="newGroup && !newGroupValid"
        class="m-0 -mt-2 text-[12px] text-danger-text"
      >
        Nur Buchstaben, Ziffern und _ (wie die Ordner im Script), höchstens 64 Zeichen.
      </p>

      <!-- Eine Klasse gewählt: umbenennen, kopieren, löschen -->
      <div
        v-if="single && canEdit"
        class="flex flex-wrap items-center gap-2 rounded-sm border border-line bg-surface-200 px-3.5 py-2 text-[13px]"
        data-testid="arsenal-group-bar"
      >
        <span class="font-mono font-semibold text-ink">{{ single }}</span>
        <span class="text-ink-muted">{{ singleCount }} {{ singleCount === 1 ? 'Zeile' : 'Zeilen' }}</span>
        <template v-if="!groupOp">
          <EuButton
            size="s"
            variant="ghost"
            data-testid="arsenal-group-rename"
            @click="groupOp = 'rename'; groupTo = single"
          >
            Umbenennen
          </EuButton>
          <EuButton
            v-if="kind !== 'loadouts' && singleCount"
            size="s"
            variant="ghost"
            data-testid="arsenal-group-copy"
            @click="groupOp = 'copy'; groupTo = `${single}_Kopie`"
          >
            Kopieren
          </EuButton>
          <EuButton
            size="s"
            variant="ghost"
            class="text-danger-text"
            data-testid="arsenal-group-delete"
            @click="groupOp = 'delete'"
          >
            Löschen
          </EuButton>
        </template>
        <form
          v-else
          class="flex flex-wrap items-center gap-2"
          @submit.prevent="runGroupOp"
        >
          <template v-if="groupOp !== 'delete'">
            <span class="text-ink-soft">{{ groupOp === 'rename' ? 'Neuer Name' : 'Kopie heißt' }}</span>
            <EuInput
              v-model="groupTo"
              size="s"
              maxlength="64"
              class="w-48 font-mono"
              aria-label="Name"
              data-testid="arsenal-group-to"
            />
          </template>
          <span
            v-else
            class="text-danger-text"
          >{{ single }} mit {{ singleCount }} {{ singleCount === 1 ? 'Zeile' : 'Zeilen' }} löschen?</span>
          <EuButton
            type="submit"
            size="s"
            :variant="groupOp === 'delete' ? 'danger' : 'primary'"
            :disabled="busy === 'group' || (groupOp !== 'delete' && (!isArsenalName(groupTo.trim()) || groupTo.trim() === single))"
            data-testid="arsenal-group-ok"
          >
            {{ groupOp === 'rename' ? 'Umbenennen' : groupOp === 'copy' ? 'Kopieren' : 'Löschen' }}
          </EuButton>
          <EuButton
            size="s"
            variant="ghost"
            @click="groupOp = null"
          >
            Abbrechen
          </EuButton>
        </form>
        <span
          v-if="groupOp === 'rename' && kind === 'weapons'"
          class="basis-full text-[12px] text-ink-muted"
        >Das Script findet die Klasse dann unter dem neuen Namen. Shop-Limitierungen und Spieler-Items ziehen mit.</span>
        <span
          v-if="groupOp === 'delete' && kind === 'weapons' && usage && usageText(usage)"
          class="basis-full text-[12px] text-warn-text"
          data-testid="arsenal-group-usage"
        >Noch genannt von {{ usageText(usage) }}. Löschen ändert dort nichts; die Limitierung nennt dann eine Klasse, die es nicht mehr gibt.</span>
      </div>

      <!-- Filter -->
      <div class="flex flex-wrap items-end gap-3">
        <EuField
          label="Suche"
          class="min-w-60 flex-1"
        >
          <EuInput
            v-model="search"
            type="search"
            :placeholder="`${def.name} oder Beschreibung`"
            data-testid="arsenal-list-search"
          />
        </EuField>
        <EuField
          v-if="hasStage"
          label="Stufe"
        >
          <EuInput
            v-model="stage"
            as="select"
            class="min-w-48"
            data-testid="arsenal-list-stage"
          >
            <option value="">
              Alle Stufen
            </option>
            <option
              v-for="(n, i) in stageNames"
              :key="i"
              :value="String(i)"
            >
              {{ i }} · {{ n }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          v-if="kind === 'loadouts'"
          label="Arsenal"
        >
          <EuInput
            v-model="loadout"
            as="select"
            class="min-w-48 font-mono"
            data-testid="arsenal-list-loadout"
          >
            <option value="">
              Alle
            </option>
            <option value="-">
              – keinem zugeordnet
            </option>
            <option
              v-for="n in loadouts ?? []"
              :key="n"
              :value="n"
            >
              {{ n }}
            </option>
          </EuInput>
        </EuField>
        <EuCheckLabel
          v-if="kind !== 'loadouts'"
          v-model="dupOnly"
          class="pb-3"
          data-testid="arsenal-list-dup"
        >
          Nur in mehreren Klassen
        </EuCheckLabel>
        <span
          v-if="data"
          class="pb-2.5 text-[13px] text-ink-muted"
          data-testid="arsenal-list-total"
        >{{ data.total }} {{ data.total === 1 ? 'Zeile' : 'Zeilen' }}</span>
      </div>

      <!-- Hinzufügen -->
      <EuCard
        v-if="canEdit && addTarget"
        data-testid="arsenal-list-add"
      >
        <EuCardHead>
          <EuLabel>HINZUFÜGEN · {{ addTarget.toUpperCase() }}</EuLabel>
          <EuCheckLabel
            v-model="many"
            data-testid="arsenal-list-add-many"
          >
            Mehrere einfügen
          </EuCheckLabel>
        </EuCardHead>
        <form
          v-if="!many"
          class="flex flex-wrap items-end gap-3 px-5 py-3.5"
          @submit.prevent="addOne"
        >
          <EuField
            :label="def.name"
            class="min-w-60 flex-1"
          >
            <EuInput
              v-model="fresh.name"
              maxlength="255"
              class="font-mono"
              required
              data-testid="arsenal-list-add-name"
            />
          </EuField>
          <EuField
            label="Beschreibung"
            optional
            class="min-w-60 flex-1"
          >
            <EuInput
              v-model="fresh.beschreibung"
              maxlength="2000"
              data-testid="arsenal-list-add-desc"
            />
          </EuField>
          <EuField
            v-if="hasStage"
            label="Stufe"
          >
            <EuInput
              v-model="fresh.stufe"
              as="select"
              data-testid="arsenal-list-add-stage"
            >
              <option
                v-for="(n, i) in stageNames"
                :key="i"
                :value="i"
              >
                {{ i }} · {{ n }}
              </option>
            </EuInput>
          </EuField>
          <EuButton
            type="submit"
            variant="primary"
            :disabled="busy === 'add' || !fresh.name.trim()"
            data-testid="arsenal-list-add-submit"
          >
            Hinzufügen
          </EuButton>
        </form>
        <div
          v-else
          class="flex flex-col gap-3 px-5 py-3.5"
        >
          <EuField
            :label="`${def.name}-Liste`"
            :hint="hasStage ? 'Aus Google Sheets kopiert: Spalten Name, Beschreibung, Stufe. Sonst Klassennamen mit Komma oder Zeilenumbruch, auch ein SQF-Array.' : 'Aus Google Sheets kopiert: Spalten Name, Beschreibung. Sonst Klassennamen mit Komma oder Zeilenumbruch, auch ein SQF-Array.'"
          >
            <EuInput
              v-model="pasted"
              as="textarea"
              rows="6"
              class="font-mono"
              data-testid="arsenal-list-add-paste"
            />
          </EuField>
          <div class="flex flex-wrap items-end gap-3">
            <EuField
              v-if="hasStage"
              label="Stufe, wo keine steht"
            >
              <EuInput
                v-model="fresh.stufe"
                as="select"
              >
                <option
                  v-for="(n, i) in stageNames"
                  :key="i"
                  :value="i"
                >
                  {{ i }} · {{ n }}
                </option>
              </EuInput>
            </EuField>
            <EuButton
              variant="primary"
              :disabled="busy === 'add' || !pastedRows.length || pastedInvalid.length > 0"
              data-testid="arsenal-list-add-paste-submit"
              @click="addMany"
            >
              {{ pastedRows.length }} hinzufügen
            </EuButton>
            <span
              v-if="pastedInvalid.length"
              class="pb-2.5 text-[13px] text-danger-text"
            >Ungültig: {{ pastedInvalid.slice(0, 5).join(', ') }}{{ pastedInvalid.length > 5 ? ' …' : '' }}</span>
          </div>
        </div>
      </EuCard>
      <p
        v-else-if="canEdit"
        class="m-0 text-[13px] text-ink-muted"
      >
        Zum Hinzufügen {{ oneGroupWord }} wählen.
      </p>

      <!-- Sammelaktionen -->
      <div
        v-if="canEdit && picked.length"
        class="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-sm border border-accent bg-surface-200 px-3.5 py-2 text-[13px]"
        data-testid="arsenal-bulk"
      >
        <b class="text-ink">{{ picked.length }} ausgewählt</b>
        <EuInput
          v-if="hasStage"
          v-model="bulkStage"
          as="select"
          size="s"
          aria-label="Stufe für die Auswahl"
          data-testid="arsenal-bulk-stage"
          @change="bulkStage !== '' && bulk({ action: 'stage', stufe: Number(bulkStage) })"
        >
          <option value="">
            Stufe setzen …
          </option>
          <option
            v-for="(n, i) in stageNames"
            :key="i"
            :value="String(i)"
          >
            {{ i }} · {{ n }}
          </option>
        </EuInput>
        <EuInput
          v-model="bulkGroup"
          as="select"
          size="s"
          :aria-label="`Ziel-${groupWord}`"
          data-testid="arsenal-bulk-group"
        >
          <option value="">
            {{ groupWord }} wählen …
          </option>
          <option
            v-for="g in groups"
            :key="g.name"
            :value="g.name"
          >
            {{ g.name }}
          </option>
        </EuInput>
        <EuButton
          size="s"
          :disabled="!bulkGroup || busy === 'bulk'"
          data-testid="arsenal-bulk-move"
          @click="bulk({ action: 'move', group: bulkGroup })"
        >
          Verschieben
        </EuButton>
        <EuButton
          v-if="kind !== 'loadouts'"
          size="s"
          :disabled="!bulkGroup || busy === 'bulk'"
          data-testid="arsenal-bulk-copy"
          @click="bulk({ action: 'copy', group: bulkGroup })"
        >
          Kopieren
        </EuButton>
        <template v-if="kind === 'loadouts'">
          <EuInput
            v-model="bulkLoadout"
            as="select"
            size="s"
            aria-label="Arsenal für die Auswahl"
            data-testid="arsenal-bulk-loadout"
          >
            <option value="">
              Arsenal wählen …
            </option>
            <option
              v-for="n in loadouts ?? []"
              :key="n"
              :value="n"
            >
              {{ n }}
            </option>
          </EuInput>
          <EuButton
            size="s"
            :disabled="!bulkLoadout || busy === 'bulk'"
            data-testid="arsenal-bulk-loadout-add"
            @click="bulk({ action: 'loadout-add', loadout: bulkLoadout })"
          >
            Zuordnen
          </EuButton>
          <EuButton
            size="s"
            :disabled="!bulkLoadout || busy === 'bulk'"
            data-testid="arsenal-bulk-loadout-remove"
            @click="bulk({ action: 'loadout-remove', loadout: bulkLoadout })"
          >
            Entfernen
          </EuButton>
        </template>
        <EuButton
          v-if="!confirmBulkDelete"
          size="s"
          variant="danger"
          data-testid="arsenal-bulk-delete"
          @click="confirmBulkDelete = true"
        >
          Löschen
        </EuButton>
        <EuButton
          v-else
          size="s"
          variant="danger"
          :disabled="busy === 'bulk'"
          data-testid="arsenal-bulk-delete-ok"
          @click="bulk({ action: 'delete' })"
        >
          Wirklich {{ picked.length }} löschen
        </EuButton>
        <EuButton
          size="s"
          variant="ghost"
          class="ml-auto"
          @click="picked = []"
        >
          Auswahl aufheben
        </EuButton>
      </div>

      <EuNotice
        v-if="error"
        variant="danger"
        data-testid="arsenal-list-rows-error"
      >
        {{ apiError(error).message }}
      </EuNotice>
      <EuCard v-else-if="data">
        <div class="overflow-x-auto">
          <table
            class="w-full border-collapse text-[13px]"
            :class="status === 'pending' ? 'opacity-60' : ''"
            data-testid="arsenal-list-table"
          >
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th
                  v-if="canEdit"
                  class="w-10 py-2.5 pr-1 pl-4"
                >
                  <EuCheck
                    :checked="allPicked"
                    aria-label="Alle auf dieser Seite auswählen"
                    data-testid="arsenal-pick-all"
                    @change="pickAll(($event.target as HTMLInputElement).checked)"
                  />
                </th>
                <th
                  v-if="showGroup"
                  class="px-3 py-2.5 font-medium"
                >
                  <button
                    type="button"
                    class="cursor-pointer uppercase hover:text-ink"
                    @click="sortBy('group')"
                  >
                    {{ groupWord }}{{ arrow('group') }}
                  </button>
                </th>
                <th class="px-3 py-2.5 font-medium">
                  <button
                    type="button"
                    class="cursor-pointer uppercase hover:text-ink"
                    data-testid="arsenal-sort-name"
                    @click="sortBy('name')"
                  >
                    {{ def.name }}{{ arrow('name') }}
                  </button>
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Beschreibung
                </th>
                <th
                  v-if="hasStage"
                  class="px-3 py-2.5 font-medium"
                >
                  <button
                    type="button"
                    class="cursor-pointer uppercase hover:text-ink"
                    data-testid="arsenal-sort-stage"
                    @click="sortBy('stage')"
                  >
                    Stufe{{ arrow('stage') }}
                  </button>
                </th>
                <th
                  v-if="data.hasZuordnung"
                  class="px-3 py-2.5 font-medium"
                >
                  Zuordnung
                </th>
                <th
                  v-for="c in data.extra"
                  :key="c.name"
                  class="px-3 py-2.5 font-medium"
                >
                  {{ c.name }}
                </th>
                <th class="px-3 py-2.5 font-medium">
                  <button
                    type="button"
                    class="cursor-pointer uppercase hover:text-ink"
                    @click="sortBy('updated')"
                  >
                    Geändert{{ arrow('updated') }}
                  </button>
                </th>
                <th
                  v-if="canEdit"
                  class="px-4 py-2.5"
                />
              </tr>
            </thead>
            <tbody>
              <tr v-if="!data.rows.length">
                <td
                  colspan="20"
                  class="border-t border-line px-4 py-4 text-ink-muted"
                >
                  {{ single && !singleCount ? `${single} ist neu: oben die erste Zeile hinzufügen.` : 'Keine Zeilen.' }}
                </td>
              </tr>
              <tr
                v-for="r in data.rows"
                :key="r.id"
                class="border-t border-line align-top"
                :class="[busy === `row-${r.id}` ? 'opacity-60' : '', picked.includes(r.id) ? 'bg-accent-soft' : '']"
                data-testid="arsenal-list-row"
              >
                <td
                  v-if="canEdit"
                  class="py-2 pr-1 pl-4"
                >
                  <EuCheck
                    :checked="picked.includes(r.id)"
                    :aria-label="`${r.name} auswählen`"
                    @change="pick(r.id, ($event.target as HTMLInputElement).checked)"
                  />
                </td>
                <template v-if="editing === r.id">
                  <td
                    v-if="showGroup"
                    class="px-3 py-1.5"
                  >
                    <EuInput
                      v-model="draft.group"
                      as="select"
                      size="s"
                      :aria-label="groupWord"
                    >
                      <option
                        v-for="g in groups"
                        :key="g.name"
                        :value="g.name"
                      >
                        {{ g.name }}
                      </option>
                    </EuInput>
                  </td>
                  <td class="px-3 py-1.5">
                    <EuInput
                      v-model="draft.name"
                      size="s"
                      maxlength="255"
                      class="w-full min-w-56 font-mono"
                      :aria-label="def.name"
                      data-testid="arsenal-list-edit-name"
                    />
                  </td>
                  <td class="px-3 py-1.5">
                    <EuInput
                      v-model="draft.beschreibung"
                      size="s"
                      maxlength="2000"
                      class="w-full min-w-48"
                      aria-label="Beschreibung"
                      data-testid="arsenal-list-edit-desc"
                    />
                  </td>
                  <td
                    v-if="hasStage"
                    class="px-3 py-1.5"
                  >
                    <EuInput
                      v-model="draft.stufe"
                      as="select"
                      size="s"
                      aria-label="Stufe"
                    >
                      <option
                        v-for="(n, i) in stageNames"
                        :key="i"
                        :value="i"
                      >
                        {{ i }} · {{ n }}
                      </option>
                    </EuInput>
                  </td>
                  <td
                    v-if="data.hasZuordnung"
                    class="px-3 py-1.5"
                  >
                    <span
                      class="flex max-w-90 flex-wrap gap-1"
                      data-testid="arsenal-list-edit-loadouts"
                    >
                      <button
                        v-for="n in draftChoices"
                        :key="n"
                        type="button"
                        :aria-pressed="inDraft(n)"
                        class="cursor-pointer rounded-sm border border-dashed border-line-strong px-1.5 py-px font-mono text-[11px] text-ink-dim aria-pressed:border-solid aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
                        @click="toggleDraft(n)"
                      >{{ n }}</button>
                    </span>
                  </td>
                  <td
                    v-for="c in data.extra"
                    :key="c.name"
                    class="px-3 py-1.5"
                  >
                    <EuInput
                      v-if="c.type === 'enum'"
                      v-model="draft.extra[c.name]"
                      as="select"
                      size="s"
                      :aria-label="c.name"
                    >
                      <option
                        v-if="c.nullable"
                        :value="null"
                      >
                        –
                      </option>
                      <option
                        v-for="o in c.options"
                        :key="o"
                        :value="o"
                      >
                        {{ o }}
                      </option>
                    </EuInput>
                    <EuInput
                      v-else-if="c.type !== 'other'"
                      v-model="draft.extra[c.name]"
                      size="s"
                      :type="c.type === 'number' ? 'number' : 'text'"
                      class="w-full min-w-24"
                      :aria-label="c.name"
                    />
                    <span v-else>{{ r.extra[c.name] ?? '–' }}</span>
                  </td>
                  <td class="px-3 py-1.5">
                    <EuInput
                      v-if="!showGroup"
                      v-model="draft.group"
                      as="select"
                      size="s"
                      :aria-label="groupWord"
                      :title="`${groupWord} wechseln`"
                    >
                      <option
                        v-for="g in groups"
                        :key="g.name"
                        :value="g.name"
                      >
                        {{ g.name }}
                      </option>
                    </EuInput>
                  </td>
                  <td class="px-4 py-1.5">
                    <span class="flex justify-end gap-1.5">
                      <EuButton
                        size="s"
                        variant="primary"
                        :disabled="busy === `row-${r.id}` || !draft.name.trim()"
                        data-testid="arsenal-list-edit-save"
                        @click="save(r)"
                      >Speichern</EuButton>
                      <EuButton
                        size="s"
                        variant="ghost"
                        @click="editing = null"
                      >Abbrechen</EuButton>
                    </span>
                  </td>
                </template>
                <template v-else>
                  <td
                    v-if="showGroup"
                    class="px-3 py-2 font-mono text-[12px] text-ink-soft"
                  >
                    {{ r.group }}
                  </td>
                  <td class="px-3 py-2 font-mono text-[12px] break-all text-ink">
                    {{ r.name }}
                    <EuChip
                      v-if="r.ncDeleted"
                      variant="dim"
                      size="s"
                      class="ml-1"
                      title="In NocoDB gelöscht (__nc_deleted); das Script sieht die Zeile trotzdem, falls es nicht filtert"
                    >
                      NocoDB gelöscht
                    </EuChip>
                    <span
                      v-if="r.alsoIn.length"
                      class="mt-0.5 block font-sans text-[11px] text-ink-muted"
                      data-testid="arsenal-list-also"
                    >auch in {{ r.alsoIn.join(', ') }}</span>
                  </td>
                  <td class="px-3 py-2 text-ink-soft">
                    {{ r.beschreibung ?? '' }}
                  </td>
                  <td
                    v-if="hasStage"
                    class="px-3 py-1.5"
                  >
                    <EuInput
                      v-if="canEdit"
                      :value="r.stufe ?? 0"
                      as="select"
                      size="s"
                      :aria-label="`Stufe ${r.name}`"
                      data-testid="arsenal-list-row-stage"
                      @change="setStage(r, $event)"
                    >
                      <option
                        v-for="(n, i) in stageNames"
                        :key="i"
                        :value="i"
                      >
                        {{ i }} · {{ n }}
                      </option>
                    </EuInput>
                    <span v-else>{{ stageLabel(r.stufe) }}</span>
                  </td>
                  <td
                    v-if="data.hasZuordnung"
                    class="px-3 py-2"
                  >
                    <span class="flex max-w-90 flex-wrap gap-1">
                      <span
                        v-for="z in r.zuordnung ?? []"
                        :key="z"
                        class="rounded-sm border border-accent bg-accent-soft px-1.5 py-px font-mono text-[11px] text-accent-text"
                      >{{ z }}</span>
                      <span
                        v-if="!r.zuordnung?.length"
                        class="text-ink-dim"
                      >–</span>
                    </span>
                  </td>
                  <td
                    v-for="c in data.extra"
                    :key="c.name"
                    class="px-3 py-2"
                  >
                    {{ r.extra[c.name] ?? '–' }}
                  </td>
                  <td
                    class="px-3 py-2 text-[12px] whitespace-nowrap text-ink-muted"
                    :title="r.updatedBy ?? r.createdBy ?? undefined"
                  >
                    {{ r.updatedAt ? fmtWhen(r.updatedAt) : '–' }}
                  </td>
                  <td
                    v-if="canEdit"
                    class="px-4 py-1.5"
                  >
                    <span
                      v-if="confirmDelete === r.id"
                      class="flex justify-end gap-1.5"
                    >
                      <EuButton
                        size="s"
                        variant="danger"
                        :disabled="busy === `row-${r.id}`"
                        data-testid="arsenal-list-delete-ok"
                        @click="remove(r)"
                      >Löschen</EuButton>
                      <EuButton
                        size="s"
                        variant="ghost"
                        @click="confirmDelete = null"
                      >Nein</EuButton>
                    </span>
                    <span
                      v-else
                      class="flex justify-end gap-1.5"
                    >
                      <EuButton
                        size="s"
                        variant="ghost"
                        data-testid="arsenal-list-edit"
                        @click="edit(r)"
                      >Bearbeiten</EuButton>
                      <EuButton
                        size="s"
                        variant="ghost"
                        class="text-danger-text"
                        :aria-label="`${r.name} löschen`"
                        data-testid="arsenal-list-delete"
                        @click="confirmDelete = r.id"
                      >Löschen</EuButton>
                    </span>
                  </td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
        <div
          v-if="pages > 1"
          class="flex items-center justify-between border-t border-line px-4 py-2.5 text-[13px]"
        >
          <EuButton
            size="s"
            :disabled="page <= 1"
            @click="page--"
          >
            Zurück
          </EuButton>
          <span class="text-ink-muted">Seite {{ page }} von {{ pages }}</span>
          <EuButton
            size="s"
            :disabled="page >= pages"
            data-testid="arsenal-list-next"
            @click="page++"
          >
            Weiter
          </EuButton>
        </div>
      </EuCard>
    </template>
  </div>
</template>

<script setup lang="ts">
/*
 * Arsenal › Rollen (Schalter arsenal.roles, Wunsch 15.12.2026): welche Waffen- und Itemklassen zu welcher Rolle
 * gehören. Spieler sehen das unter 05.3 Arsenal. Nur zum Nachschauen, das Script liest es nicht. Liste je Bereich mit
 * Bearbeiten (eigene Klassen, „Gleich wie“ eine Ebene tief, „Übernehmen von“, Hinweis), Matrix Rolle × Klasse zum
 * Umschalten, „Für alle Rollen“ (z. B. Klasse Keine und das Arsenal Basis). Klick auf einen Chip filtert die Rollen;
 * Klassen, die es in der Arma-DB nicht (mehr) gibt, sind rot.
 */
import { type ArsenalRoleEntry, type ArsenalRoleKind, type ArsenalRolesSetting, effectiveRoleArsenal } from '@eudef/domain'
import { apiError } from '~/utils/format'

defineProps<{ canEdit: boolean }>()
const toast = useToast()
const { data, error, refresh } = await useFetch('/api/admin/arsenal/roles')

type Kind = ArsenalRoleKind | 'arsenals'
interface Draft { weapons: string[], items: string[], same: number | null, note: string }

const lower = (v: string) => v.toLowerCase()
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const roles = computed(() => (data.value?.roles ?? []).filter(r => !r.disabled))
const roleName = (id: number | null) => roles.value.find(r => r.id === id)?.name ?? (data.value?.roles.find(r => r.id === id)?.name ?? `Rolle #${id}`)
const setting = computed<ArsenalRolesSetting>(() => ({ all: data.value?.all ?? { weapons: [], items: [], arsenals: [] }, roles: (data.value?.map ?? {}) as Record<number, ArsenalRoleEntry> }))
const roleExists = (id: number) => roles.value.some(r => r.id === id)
const eff = (id: number) => effectiveRoleArsenal(setting.value, id, roleExists)
const own = (id: number): ArsenalRoleEntry => setting.value.roles[id] ?? { weapons: [], items: [], same: null, note: '' }

/* Vorhandene Klassen aus der Arma-DB (null = nicht lesbar: dann nichts rot und kein Bearbeiten) */
const known = computed(() => data.value?.classes
  ? { weapons: data.value.classes.weapons, items: data.value.classes.items }
  : null)
const knownSet = computed(() => ({
  weapons: new Set((known.value?.weapons ?? []).map(c => lower(c.name))),
  items: new Set((known.value?.items ?? []).map(c => lower(c.name))),
  arsenals: new Set((data.value?.arsenals ?? []).map(lower)),
}))
const missing = (kind: Kind, name: string) => !!known.value && !knownSet.value[kind].has(lower(name))
const countOf = (kind: ArsenalRoleKind, name: string) => known.value?.[kind].find(c => lower(c.name) === lower(name))?.count ?? null
const canChange = computed(() => !!known.value)

/* Filter */
const view = ref<'list' | 'matrix'>('list')
const q = ref('')
const areaId = ref<number | ''>('')
const onlyEmpty = ref(false)
const filter = ref<{ kind: ArsenalRoleKind, name: string } | null>(null)
const isEmpty = (id: number) => !eff(id).weapons.length && !eff(id).items.length
const shown = computed(() => roles.value.filter((r) => {
  const e = eff(r.id)
  if (areaId.value !== '' && r.areaId !== areaId.value) return false
  if (onlyEmpty.value && !isEmpty(r.id)) return false
  if (filter.value && !e[filter.value.kind].some(x => lower(x) === lower(filter.value!.name))) return false
  const t = q.value.trim().toLowerCase()
  if (t && ![r.name, ...e.weapons, ...e.items, e.from ? roleName(e.from) : ''].some(x => x.toLowerCase().includes(t))) return false
  return true
}))
const emptyCount = computed(() => roles.value.filter(r => isEmpty(r.id)).length)
const byArea = <T extends { areaId: number }>(list: T[]) => (data.value?.areas ?? [])
  .map(a => ({ area: a, roles: list.filter(r => r.areaId === a.id) }))
  .filter(g => g.roles.length)
const badRoles = computed(() => roles.value.filter((r) => {
  const e = eff(r.id)
  return e.weapons.some(n => missing('weapons', n)) || e.items.some(n => missing('items', n))
}))
const allBad = computed(() => [...setting.value.all.weapons.filter(n => missing('weapons', n)), ...setting.value.all.items.filter(n => missing('items', n))])
function filterBy(kind: Kind, name: string) {
  if (kind === 'arsenals') return
  filter.value = { kind, name }
  editId.value = null
}

/* Bearbeiten einer Rolle */
const editId = ref<number | null>(null)
const draft = reactive<Draft>({ weapons: [], items: [], same: null, note: '' })
const busy = ref(false)
function startEdit(id: number) {
  const o = own(id)
  Object.assign(draft, { weapons: [...o.weapons], items: [...o.items], same: o.same, note: o.note })
  editId.value = id
  view.value = 'list'
}
const draftEff = computed(() => (draft.same ? eff(draft.same) : { weapons: draft.weapons, items: draft.items }))
/** Auswahl: alle vorhandenen Klassen und dazu gewählte, die fehlen */
function pickList(kind: ArsenalRoleKind, selected: readonly string[]) {
  const all = (known.value?.[kind] ?? []).map(c => c.name)
  return [...all, ...selected.filter(n => !all.some(a => lower(a) === lower(n)))]
}
function toggle(list: string[], name: string, on: boolean) {
  const i = list.findIndex(x => lower(x) === lower(name))
  if (on && i < 0) list.push(name)
  if (!on && i >= 0) list.splice(i, 1)
}
/* „Gleich wie“ im Auswahlfeld: 0 = eigene Zuordnung (ein leerer Wert zeigt sonst kein Feld an) */
const sameSel = computed({
  get: () => draft.same ?? 0,
  set: (v: string | number | null | undefined) => (draft.same = v ? Number(v) : null),
})
/* „Gleich wie“: Rollen, die selbst übernehmen, gehen nicht (eine Ebene) */
const sameOptions = computed(() => byArea(roles.value.filter(r => r.id !== editId.value)))
const copyFrom = ref<number | ''>('')
watch(copyFrom, (id) => {
  if (id === '') return
  const e = eff(id)
  draft.weapons = [...e.weapons]
  draft.items = [...e.items]
  toast.add({ title: `Klassen von ${roleName(id)} übernommen. Noch nicht gespeichert.`, color: 'neutral' })
  copyFrom.value = ''
})
async function put(id: number, body: Draft) {
  busy.value = true
  try {
    await $fetch(`/api/admin/arsenal/roles/${id}`, { method: 'PUT', body })
    await refresh()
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
async function saveEdit() {
  if (editId.value === null) return
  const id = editId.value
  if (!await put(id, { ...draft, note: draft.note.trim() })) return
  editId.value = null
  const heirs = roles.value.filter(r => own(r.id).same === id).map(r => r.name)
  toast.add({ title: `${roleName(id)} gespeichert.${heirs.length ? ` Gilt auch für ${heirs.join(', ')}.` : ''}`, color: 'success' })
}

/* Matrix: Kästchen schaltet eine Klasse für die Rolle um */
const columns = computed(() => [
  ...(known.value?.weapons ?? []).map(c => ({ kind: 'weapons' as const, name: c.name })),
  ...(known.value?.items ?? []).map(c => ({ kind: 'items' as const, name: c.name })),
])
const firstItem = computed(() => columns.value.findIndex(c => c.kind === 'items'))
const has = (id: number, kind: ArsenalRoleKind, name: string) => eff(id)[kind].some(x => lower(x) === lower(name))
const shortName = (c: { kind: ArsenalRoleKind, name: string }) => (c.kind === 'items' ? c.name.replace(/^Items_/, '').replace(/^Attire_(.+)$/, '$1 (A)') : c.name)
async function toggleCell(id: number, kind: ArsenalRoleKind, name: string) {
  const o = own(id)
  if (o.same) {
    toast.add({ title: `${roleName(id)} übernimmt von ${roleName(o.same)}. In der Liste „Gleich wie“ lösen, dann einzeln setzen.`, color: 'warning' })
    return
  }
  const next = { weapons: [...o.weapons], items: [...o.items], same: null, note: o.note }
  const on = !has(id, kind, name)
  toggle(next[kind], name, on)
  if (await put(id, next)) toast.add({ title: `${roleName(id)}: ${name} ${on ? 'hinzugefügt' : 'entfernt'}.`, color: 'success' })
}

/* Für alle Rollen */
const allEdit = ref(false)
const allDraft = reactive({ weapons: [] as string[], items: [] as string[], arsenals: [] as string[] })
function startAll() {
  Object.assign(allDraft, { weapons: [...setting.value.all.weapons], items: [...setting.value.all.items], arsenals: [...setting.value.all.arsenals] })
  allEdit.value = true
}
const arsenalPicks = computed(() => {
  const all = data.value?.arsenals ?? []
  return [...all, ...allDraft.arsenals.filter(n => !all.some(a => lower(a) === lower(n)))]
})
async function saveAll() {
  busy.value = true
  try {
    await $fetch('/api/admin/arsenal/roles/all', { method: 'PUT', body: allDraft })
    await refresh()
    allEdit.value = false
    toast.add({ title: 'Für alle Rollen gespeichert.', color: 'success' })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const pickCls = (on: boolean, bad: boolean) => [
  'inline-flex cursor-pointer items-center gap-1.5 rounded-[5px] border px-2.25 py-1 font-mono text-[12px] select-none has-disabled:cursor-default',
  bad ? 'border-danger text-danger-text' : on ? 'border-accent bg-accent-soft text-ink' : 'border-line-control bg-bg text-ink-muted',
]
/** Itemklasse in der Auswahl: Vorsilbe klein davor (wie im Mockup) */
const pickParts = (name: string) => {
  const m = /^(Items|Attire)_(.+)$/.exec(name)
  return m ? { pre: `${m[1]}_`, name: m[2]! } : { pre: '', name }
}
const pickInput = 'm-0 size-3.5 cursor-pointer accent-accent disabled:cursor-default'
const linkBtn = 'cursor-pointer border-0 bg-transparent p-0 font-sans text-[13px] font-semibold text-ink-soft hover:text-accent-text'
const capCls = 'mx-0 mt-0 mb-1.5 font-mono text-[10px] font-medium tracking-[0.12em] text-ink-dim uppercase'
const segCls = (on: boolean) => [
  'min-h-10 cursor-pointer border-0 px-3.5 font-sans text-[13px] font-semibold disabled:cursor-default disabled:opacity-60 not-first:border-l not-first:border-line-control',
  on ? 'bg-accent-soft text-accent-text' : 'bg-bg text-ink-muted hover:text-ink',
]
</script>

<template>
  <div class="flex flex-col gap-5">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Rollen nicht lesbar"
      data-testid="arsenal-roles-error"
    >
      {{ apiError(error).message }}
    </EuNotice>
    <template v-else-if="data">
      <p class="m-0 max-w-225 text-[14px] leading-normal text-ink-soft">
        Welche <b class="text-ink">Waffen- und Itemklassen</b> gehören zu welcher Rolle? Spieler sehen das unter
        <b class="text-ink">05.3 Arsenal</b> zusammen mit ihrem Rang. Am Arsenal im Spiel ändert die Zuordnung nichts,
        das Script liest sie nicht.
      </p>
      <EuNotice
        v-if="data.reason"
        variant="warn"
        title="Klassen aus der Arma-DB nicht lesbar"
        data-testid="arsenal-roles-reason"
      >
        {{ data.reason }} Die Zuordnung lässt sich ändern, sobald die Klassen wieder lesbar sind.
      </EuNotice>

      <!-- Für alle Rollen -->
      <EuCard data-testid="arsenal-roles-all">
        <EuCardHead>
          <EuLabel>FÜR ALLE ROLLEN</EuLabel>
          <button
            v-if="canEdit && canChange && !allEdit"
            type="button"
            :class="linkBtn"
            data-testid="arsenal-roles-all-edit"
            @click="startAll"
          >
            Bearbeiten
          </button>
        </EuCardHead>
        <div class="flex flex-col gap-2.25 px-5 py-4">
          <template v-if="allEdit">
            <div>
              <h4 :class="capCls">
                Waffenklassen
              </h4>
              <div class="flex flex-wrap gap-1.5">
                <label
                  v-for="n in pickList('weapons', allDraft.weapons)"
                  :key="n"
                  :class="pickCls(allDraft.weapons.includes(n), missing('weapons', n))"
                >
                  <input
                    type="checkbox"
                    :class="pickInput"
                    :checked="allDraft.weapons.includes(n)"
                    @change="toggle(allDraft.weapons, n, ($event.target as HTMLInputElement).checked)"
                  ><span><small class="text-[10px] text-ink-dim">{{ pickParts(n).pre }}</small>{{ pickParts(n).name }}</span>
                </label>
              </div>
            </div>
            <div>
              <h4 :class="capCls">
                Itemklassen
              </h4>
              <div class="flex flex-wrap gap-1.5">
                <label
                  v-for="n in pickList('items', allDraft.items)"
                  :key="n"
                  :class="pickCls(allDraft.items.includes(n), missing('items', n))"
                >
                  <input
                    type="checkbox"
                    :class="pickInput"
                    :checked="allDraft.items.includes(n)"
                    @change="toggle(allDraft.items, n, ($event.target as HTMLInputElement).checked)"
                  ><span><small class="text-[10px] text-ink-dim">{{ pickParts(n).pre }}</small>{{ pickParts(n).name }}</span>
                </label>
              </div>
            </div>
            <div>
              <h4 :class="capCls">
                Arsenale (Spalte Zuordnung)
              </h4>
              <div class="flex flex-wrap gap-1.5">
                <label
                  v-for="n in arsenalPicks"
                  :key="n"
                  :class="pickCls(allDraft.arsenals.includes(n), false)"
                >
                  <input
                    type="checkbox"
                    :class="pickInput"
                    :checked="allDraft.arsenals.includes(n)"
                    @change="toggle(allDraft.arsenals, n, ($event.target as HTMLInputElement).checked)"
                  >{{ n }}
                </label>
                <span
                  v-if="!arsenalPicks.length"
                  class="text-[13px] text-ink-muted"
                >Noch keine Arsenale (Reiter Arsenale).</span>
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              <EuButton
                size="s"
                variant="primary"
                :disabled="busy"
                data-testid="arsenal-roles-all-save"
                @click="saveAll"
              >
                Speichern
              </EuButton>
              <EuButton
                size="s"
                @click="allEdit = false"
              >
                Abbrechen
              </EuButton>
            </div>
          </template>
          <template v-else>
            <div class="flex flex-wrap items-center gap-1.25">
              <ArsenalClassChip
                v-for="n in data.all.weapons"
                :key="`w${n}`"
                kind="weapons"
                :name="n"
                :missing="missing('weapons', n)"
              />
              <ArsenalClassChip
                v-for="n in data.all.items"
                :key="`i${n}`"
                kind="items"
                :name="n"
                :missing="missing('items', n)"
              />
              <ArsenalClassChip
                v-for="n in data.all.arsenals"
                :key="`a${n}`"
                kind="arsenals"
                :name="n"
              />
              <span
                v-if="!data.all.weapons.length && !data.all.items.length && !data.all.arsenals.length"
                class="text-[13px] text-ink-dim"
              >–</span>
            </div>
            <p class="m-0 text-[13px] leading-normal text-ink-muted">
              Bekommt jede Rolle zusätzlich zu ihrer eigenen Zuordnung, z. B. die klassenunabhängigen Waffen (Klasse Keine)
              und das Basis-Arsenal.
            </p>
          </template>
        </div>
      </EuCard>

      <div
        v-if="badRoles.length || allBad.length"
        class="rounded-md border border-l-3 border-line-strong border-l-danger bg-surface-100 px-3.5 py-2.75 text-[13px] leading-normal text-ink-soft"
        data-testid="arsenal-roles-missing"
      >
        <template v-if="badRoles.length">
          {{ pl(badRoles.length, 'Rolle nennt', 'Rollen nennen') }} eine Klasse, die es nicht gibt:
          <b
            v-for="(r, i) in badRoles"
            :key="r.id"
            class="text-ink"
          >{{ r.name }}{{ i < badRoles.length - 1 ? ', ' : '' }}</b>.
        </template>
        <template v-if="allBad.length">
          „Für alle Rollen“ nennt {{ allBad.join(', ') }}, das gibt es nicht.
        </template>
        Benennst du eine Klasse um, ziehen die Rollen mit; gelöschte Klassen bleiben rot stehen, bis du sie entfernst.
      </div>

      <!-- Filter -->
      <div class="flex flex-wrap items-end gap-3">
        <EuField label="Suche">
          <EuInput
            v-model="q"
            type="search"
            class="min-w-60"
            placeholder="Rolle oder Klasse"
            data-testid="arsenal-roles-search"
          />
        </EuField>
        <EuField label="Bereich">
          <EuInput
            v-model="areaId"
            as="select"
            data-testid="arsenal-roles-area"
          >
            <option value="">
              Alle Bereiche
            </option>
            <option
              v-for="a in data.areas"
              :key="a.id"
              :value="a.id"
            >
              {{ a.code }} · {{ a.name }}
            </option>
          </EuInput>
        </EuField>
        <div
          class="inline-flex overflow-hidden rounded-md border border-line-control"
          role="group"
          aria-label="Ansicht"
        >
          <button
            type="button"
            :class="segCls(view === 'list')"
            :aria-pressed="view === 'list'"
            data-testid="arsenal-roles-view-list"
            @click="view = 'list'"
          >
            Liste
          </button>
          <button
            type="button"
            :class="segCls(view === 'matrix')"
            :aria-pressed="view === 'matrix'"
            :disabled="!canChange"
            data-testid="arsenal-roles-view-matrix"
            @click="view = 'matrix'; editId = null"
          >
            Matrix
          </button>
        </div>
        <EuCheckLabel
          v-model="onlyEmpty"
          class="min-h-10"
        >
          Nur ohne Zuordnung ({{ emptyCount }})
        </EuCheckLabel>
        <span class="ml-auto inline-flex min-h-10 items-center text-[13px] text-ink-dim">{{ pl(shown.length, 'Rolle', 'Rollen') }}</span>
      </div>
      <div
        v-if="filter"
        class="flex flex-wrap items-center gap-2.5 rounded-md border border-accent bg-accent-soft px-3.5 py-2.25 text-[13px] text-ink-soft"
        data-testid="arsenal-roles-filter"
      >
        Rollen mit {{ filter.kind === 'weapons' ? 'Waffenklasse' : 'Itemklasse' }}
        <ArsenalClassChip
          :kind="filter.kind"
          :name="filter.name"
          :missing="missing(filter.kind, filter.name)"
        />
        · {{ pl(shown.length, 'Rolle', 'Rollen') }}
        <button
          type="button"
          :class="linkBtn"
          @click="filter = null"
        >
          Filter lösen
        </button>
      </div>

      <!-- Liste je Bereich -->
      <template v-if="view === 'list'">
        <EuCard v-if="!shown.length">
          <p class="m-0 px-5 py-4 text-[13px] text-ink-muted">
            Keine Rolle passt zum Filter.
          </p>
        </EuCard>
        <EuCard
          v-for="g in byArea(shown)"
          :key="g.area.id"
          data-testid="arsenal-roles-area-card"
        >
          <EuCardHead>
            <span class="inline-flex items-center gap-2.5">
              <span
                class="rounded-xs px-1.5 py-px font-mono text-[11px] font-semibold text-on-accent"
                :style="{ background: g.area.color }"
              >{{ g.area.code }}</span>
              <span class="text-[14px] font-semibold text-ink">{{ g.area.name }}</span>
            </span>
            <span class="text-[12px] text-ink-dim">{{ pl(g.roles.length, 'Rolle', 'Rollen') }}</span>
          </EuCardHead>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-[13px]">
              <thead>
                <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                  <th class="w-[24%] px-3 py-2.25 font-medium">
                    Rolle
                  </th>
                  <th class="w-[28%] px-3 py-2.25 font-medium">
                    Waffenklassen
                  </th>
                  <th class="px-3 py-2.25 font-medium">
                    Itemklassen
                  </th>
                  <th class="px-3 py-2.25" />
                </tr>
              </thead>
              <tbody>
                <template
                  v-for="r in g.roles"
                  :key="r.id"
                >
                  <tr
                    class="border-t border-line align-top"
                    data-testid="arsenal-role-row"
                  >
                    <td class="px-3 py-2.25">
                      <span class="block font-semibold text-ink">{{ r.name }}</span>
                      <span
                        v-if="r.hint"
                        class="mt-0.5 block text-[12px] text-ink-dim"
                      >{{ r.hint }}</span>
                    </td>
                    <td class="px-3 py-2.25">
                      <div class="flex flex-wrap items-center gap-1.25">
                        <ArsenalClassChip
                          v-for="n in eff(r.id).weapons"
                          :key="n"
                          as="button"
                          kind="weapons"
                          :name="n"
                          :missing="missing('weapons', n)"
                          :inherited="!!eff(r.id).from"
                          :title="missing('weapons', n) ? `Die Klasse ${n} gibt es nicht (mehr).` : `Waffenklasse ${n}: ${countOf('weapons', n) ?? '?'} Waffen. Klick filtert.`"
                          @click="filterBy('weapons', n)"
                        />
                        <span
                          v-if="!eff(r.id).weapons.length"
                          class="text-ink-dim"
                        >–</span>
                      </div>
                      <span
                        v-if="eff(r.id).from"
                        class="mt-1.25 block text-[12px] text-ink-muted"
                      >wie <b class="font-semibold text-ink-soft">{{ roleName(eff(r.id).from) }}</b></span>
                    </td>
                    <td class="px-3 py-2.25">
                      <div class="flex flex-wrap items-center gap-1.25">
                        <ArsenalClassChip
                          v-for="n in eff(r.id).items"
                          :key="n"
                          as="button"
                          kind="items"
                          :name="n"
                          :missing="missing('items', n)"
                          :inherited="!!eff(r.id).from"
                          :title="missing('items', n) ? `Die Klasse ${n} gibt es nicht (mehr).` : `${n}: ${countOf('items', n) ?? '?'} Items. Klick filtert.`"
                          @click="filterBy('items', n)"
                        />
                        <span
                          v-if="!eff(r.id).items.length"
                          class="text-ink-dim"
                        >–</span>
                      </div>
                      <span
                        v-if="own(r.id).note"
                        class="mt-1.25 block text-[12px] text-ink-dim"
                      >Hinweis: {{ own(r.id).note }}</span>
                    </td>
                    <td class="px-3 py-2.25 text-right whitespace-nowrap">
                      <button
                        v-if="canEdit && canChange && editId !== r.id"
                        type="button"
                        :class="linkBtn"
                        data-testid="arsenal-role-edit"
                        @click="startEdit(r.id)"
                      >
                        Bearbeiten
                      </button>
                    </td>
                  </tr>
                  <tr
                    v-if="editId === r.id"
                    class="bg-surface-100"
                  >
                    <td
                      colspan="4"
                      class="border-t border-line px-3 py-2.25"
                    >
                      <form
                        class="grid gap-3.5 pt-1.5 pb-1"
                        data-testid="arsenal-role-editor"
                        @submit.prevent="saveEdit"
                      >
                        <div class="flex flex-wrap items-end gap-3">
                          <EuField label="Gleich wie">
                            <EuInput
                              v-model="sameSel"
                              as="select"
                              class="min-w-60"
                              data-testid="arsenal-role-same"
                            >
                              <option :value="0">
                                – eigene Zuordnung –
                              </option>
                              <optgroup
                                v-for="og in sameOptions"
                                :key="og.area.id"
                                :label="`${og.area.code} · ${og.area.name}`"
                              >
                                <option
                                  v-for="o in og.roles"
                                  :key="o.id"
                                  :value="o.id"
                                  :disabled="!!own(o.id).same"
                                >
                                  {{ o.name }}{{ own(o.id).same ? ' (übernimmt selbst)' : '' }}
                                </option>
                              </optgroup>
                            </EuInput>
                          </EuField>
                          <EuField
                            v-if="!draft.same"
                            label="Übernehmen von"
                          >
                            <EuInput
                              v-model="copyFrom"
                              as="select"
                              class="min-w-60"
                              data-testid="arsenal-role-copy"
                            >
                              <option value="">
                                – Rolle wählen –
                              </option>
                              <optgroup
                                v-for="og in sameOptions"
                                :key="og.area.id"
                                :label="`${og.area.code} · ${og.area.name}`"
                              >
                                <option
                                  v-for="o in og.roles"
                                  :key="o.id"
                                  :value="o.id"
                                >
                                  {{ o.name }}
                                </option>
                              </optgroup>
                            </EuInput>
                          </EuField>
                        </div>
                        <p
                          v-if="draft.same"
                          class="m-0 text-[13px] leading-normal text-ink-soft"
                        >
                          Erbt alles von <b class="text-ink">{{ roleName(draft.same) }}</b>. Änderst du {{ roleName(draft.same) }},
                          gilt das hier mit.
                        </p>
                        <div>
                          <h4 :class="capCls">
                            Waffenklassen
                          </h4>
                          <div class="flex flex-wrap gap-1.5">
                            <label
                              v-for="n in pickList('weapons', draftEff.weapons)"
                              :key="n"
                              :class="pickCls(draftEff.weapons.some(x => lower(x) === lower(n)), missing('weapons', n))"
                            >
                              <input
                                type="checkbox"
                                :class="pickInput"
                                :checked="draftEff.weapons.some(x => lower(x) === lower(n))"
                                :disabled="!!draft.same"
                                data-testid="arsenal-role-pick-weapon"
                                @change="toggle(draft.weapons, n, ($event.target as HTMLInputElement).checked)"
                              ><span><small class="text-[10px] text-ink-dim">{{ pickParts(n).pre }}</small>{{ pickParts(n).name }}</span>
                              <small class="text-[10px] text-ink-dim">{{ countOf('weapons', n) ?? 'fehlt' }}</small>
                            </label>
                          </div>
                        </div>
                        <div>
                          <h4 :class="capCls">
                            Itemklassen
                          </h4>
                          <div class="flex flex-wrap gap-1.5">
                            <label
                              v-for="n in pickList('items', draftEff.items)"
                              :key="n"
                              :class="pickCls(draftEff.items.some(x => lower(x) === lower(n)), missing('items', n))"
                            >
                              <input
                                type="checkbox"
                                :class="pickInput"
                                :checked="draftEff.items.some(x => lower(x) === lower(n))"
                                :disabled="!!draft.same"
                                data-testid="arsenal-role-pick-item"
                                @change="toggle(draft.items, n, ($event.target as HTMLInputElement).checked)"
                              ><span><small class="text-[10px] text-ink-dim">{{ pickParts(n).pre }}</small>{{ pickParts(n).name }}</span>
                              <small class="text-[10px] text-ink-dim">{{ countOf('items', n) ?? 'fehlt' }}</small>
                            </label>
                          </div>
                        </div>
                        <EuField
                          label="Hinweis für Spieler"
                          optional
                        >
                          <EuInput
                            v-model="draft.note"
                            maxlength="160"
                            placeholder="z. B. Ghillie nur bei passender Karte"
                            data-testid="arsenal-role-note"
                          />
                        </EuField>
                        <div class="flex flex-wrap items-center gap-2">
                          <EuButton
                            type="submit"
                            size="s"
                            variant="primary"
                            :disabled="busy"
                            data-testid="arsenal-role-save"
                          >
                            Speichern
                          </EuButton>
                          <EuButton
                            size="s"
                            @click="editId = null"
                          >
                            Abbrechen
                          </EuButton>
                          <span class="text-[12px] text-ink-dim">Gilt sofort für die Spieleransicht 05.3 Arsenal.</span>
                        </div>
                      </form>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </EuCard>
      </template>

      <!-- Matrix Rolle × Klasse -->
      <template v-else>
        <p class="m-0 text-[13px] leading-normal text-ink-muted">
          Klick auf ein Kästchen schaltet die Klasse für die Rolle um. Umrandet = geerbt über „Gleich wie“. Klick auf eine
          Spalte filtert die Rollen. <span class="text-[12px] text-ink-dim">(A) = Attire</span>
        </p>
        <div class="max-h-[72vh] w-fit max-w-full overflow-auto rounded-md border border-line">
          <table
            class="border-separate border-spacing-0 text-[12px]"
            data-testid="arsenal-roles-matrix"
          >
            <thead>
              <tr>
                <th class="sticky top-0 left-0 z-30 min-w-47.5 border-r border-b border-r-line-strong border-b-line bg-surface-200 px-3 py-1.5 text-left align-bottom font-mono text-[10px] font-medium tracking-[0.12em] text-ink-muted">
                  ROLLE
                </th>
                <th
                  v-for="(c, ix) in columns"
                  :key="`${c.kind}${c.name}`"
                  class="sticky top-0 z-20 border-b border-line bg-surface-200 p-0 align-bottom"
                  :class="ix === 0 || ix === firstItem ? 'border-l border-l-line-strong' : ''"
                >
                  <button
                    type="button"
                    class="cursor-pointer border-0 bg-transparent px-1.5 py-2.5 font-mono text-[11px] font-medium whitespace-nowrap [writing-mode:vertical-rl] rotate-180 hover:text-ink"
                    :class="c.kind === 'weapons' ? 'text-accent-text' : 'text-ink-muted'"
                    :title="`Filtern: Rollen mit ${c.name}`"
                    @click="filterBy(c.kind, c.name); view = 'list'"
                  >
                    {{ shortName(c) }}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              <template
                v-for="g in byArea(shown)"
                :key="g.area.id"
              >
                <tr>
                  <td
                    :colspan="columns.length + 1"
                    class="sticky left-0 border-b border-line bg-surface-100 px-3 py-1.5"
                  >
                    <span class="inline-flex items-center gap-2">
                      <span
                        class="rounded-xs px-1.5 py-px font-mono text-[11px] font-semibold tracking-[0.06em] text-on-accent"
                        :style="{ background: g.area.color }"
                      >{{ g.area.code }}</span>
                      <span class="text-[14px] font-semibold text-ink">{{ g.area.name }}</span>
                    </span>
                  </td>
                </tr>
                <tr
                  v-for="r in g.roles"
                  :key="r.id"
                  data-testid="arsenal-matrix-row"
                >
                  <td class="sticky left-0 z-10 min-w-47.5 border-r border-b border-r-line-strong border-b-line bg-surface-200 px-3 py-1.5 text-left whitespace-nowrap">
                    <span class="block text-[13px] font-semibold text-ink">{{ r.name }}</span>
                    <span
                      v-if="eff(r.id).from"
                      class="mt-0.5 block text-[12px] text-ink-dim"
                    >wie {{ roleName(eff(r.id).from) }}</span>
                  </td>
                  <td
                    v-for="(c, ix) in columns"
                    :key="`${c.kind}${c.name}`"
                    class="border-b border-line p-0 text-center"
                    :class="ix === 0 || ix === firstItem ? 'border-l border-l-line-strong' : ''"
                  >
                    <button
                      type="button"
                      class="inline-flex size-7.5 cursor-pointer items-center justify-center border-0 bg-transparent hover:bg-surface-300 disabled:cursor-default disabled:hover:bg-transparent"
                      :disabled="!canEdit || busy"
                      :title="`${r.name} · ${c.name}`"
                      :aria-label="`${r.name}: ${c.name} ${has(r.id, c.kind, c.name) ? 'entfernen' : 'hinzufügen'}`"
                      :aria-pressed="has(r.id, c.kind, c.name)"
                      data-testid="arsenal-matrix-cell"
                      @click="toggleCell(r.id, c.kind, c.name)"
                    >
                      <span
                        class="block size-3.5 rounded-[3px]"
                        :class="has(r.id, c.kind, c.name) ? (eff(r.id).from ? 'border-2 border-accent opacity-55' : 'border border-accent bg-accent') : 'border border-line-strong'"
                      />
                    </button>
                  </td>
                </tr>
              </template>
            </tbody>
            <tfoot>
              <tr>
                <td class="sticky bottom-0 left-0 z-20 border-t border-r border-t-line-strong border-r-line-strong bg-surface-200 px-3 py-1.25 text-left font-mono text-[10px] text-ink-dim">
                  Rollen je Klasse
                </td>
                <td
                  v-for="(c, ix) in columns"
                  :key="`${c.kind}${c.name}`"
                  class="sticky bottom-0 z-10 border-t border-line-strong bg-surface-200 py-1.25 text-center font-mono text-[10px] text-ink-dim"
                  :class="ix === 0 || ix === firstItem ? 'border-l border-l-line-strong' : ''"
                >
                  {{ roles.filter(r => has(r.id, c.kind, c.name)).length }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </template>
    </template>
  </div>
</template>

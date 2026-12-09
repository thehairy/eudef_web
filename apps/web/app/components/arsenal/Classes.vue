<script setup lang="ts">
/*
 * Arsenal › Waffenklassen: Zeilen je Waffenklassen-Tabelle der Arma-DB (Klassenname, Bezeichnung, Stufe, Zusatzspalten),
 * Suche über alle Waffenklassen, hinzufügen (auch viele auf einmal per Einfügen), bearbeiten, verschieben, löschen.
 * Schreibt direkt in die Arma-DB; ohne „Arsenal bearbeiten“ nur lesen.
 */
import { ARSENAL_CLASSES, type ArsenalClassKey, classnamesFromPaste, isArmaClassname } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

const props = defineProps<{ canEdit: boolean, stageNames: string[] }>()
const toast = useToast()

type Key = ArsenalClassKey | 'alle'
interface ExtraColumn { name: string, type: 'text' | 'number' | 'enum' | 'other', options?: string[], nullable: boolean }
interface Row {
  key: ArsenalClassKey
  id: number
  klassenname: string | null
  bezeichnung: string | null
  stufe: number
  createdBy: string | null
  updatedBy: string | null
  updatedAt: string | null
  ncDeleted: boolean
  extra: Record<string, string | number | null>
  alsoIn: ArsenalClassKey[]
}

const { data: overview, error: overviewError, refresh: refreshOverview } = await useFetch('/api/admin/arsenal/tables')
const key = ref<Key>('Allgemein')
/* Erste eingerichtete Waffenklasse vorwählen */
watch(() => overview.value?.classes, (list) => {
  if (!list || key.value === 'alle') return
  if (!list.find(c => c.key === key.value)?.ready) key.value = list.find(c => c.ready)?.key ?? 'alle'
}, { immediate: true })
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
const stage = ref<string>('')
const page = ref(1)
watch([key, stage], () => {
  page.value = 1
  editing.value = null
})
const query = computed(() => ({ q: term.value || undefined, stufe: stage.value === '' ? undefined : stage.value, page: page.value }))
const { data, error, refresh, status } = await useFetch<{ key: Key | null, extra: ExtraColumn[], rows: Row[], total: number, page: number, pageSize: number }>(
  () => `/api/admin/arsenal/tables/${key.value}`, { query, watch: [query] },
)
const labelOf = (k: ArsenalClassKey) => ARSENAL_CLASSES.find(c => c.key === k)?.label ?? k
const stageLabel = (n: number) => `${n} · ${props.stageNames[n] ?? n}`
const pages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.pageSize)) : 1))
const readyClasses = computed(() => (overview.value?.classes ?? []).filter(c => c.ready))

const busy = ref<string | null>(null)
async function call<T>(id: string, fn: () => Promise<T>, ok?: (r: T) => string | null) {
  busy.value = id
  try {
    const r = await fn()
    const msg = ok?.(r)
    if (msg) toast.add({ title: msg, color: 'success' })
    await Promise.all([refresh(), refreshOverview()])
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

/* Hinzufügen: eine Zeile oder viele per Einfügen */
const fresh = reactive({ klassenname: '', bezeichnung: '', stufe: 0 })
const many = ref(false)
const pasted = ref('')
const pastedNames = computed(() => classnamesFromPaste(pasted.value))
const pastedInvalid = computed(() => pastedNames.value.filter(n => !isArmaClassname(n)))
function addOne() {
  const k = key.value
  if (k === 'alle' || !fresh.klassenname.trim()) return
  return call('add', () => $fetch(`/api/admin/arsenal/tables/${k}`, { method: 'POST', body: { rows: [{ klassenname: fresh.klassenname.trim(), bezeichnung: fresh.bezeichnung.trim() || null, stufe: Number(fresh.stufe) }] } }), (r) => {
    if (r.skipped.length) {
      toast.add({ title: `„${r.skipped[0]}“ gibt es in ${labelOf(k)} schon.`, color: 'warning' })
      return null
    }
    fresh.klassenname = ''
    fresh.bezeichnung = ''
    return 'Hinzugefügt.'
  })
}
function addMany() {
  const k = key.value
  if (k === 'alle' || !pastedNames.value.length || pastedInvalid.value.length) return
  return call('add', () => $fetch(`/api/admin/arsenal/tables/${k}`, { method: 'POST', body: { rows: pastedNames.value.map(n => ({ klassenname: n, stufe: Number(fresh.stufe) })) } }), (r) => {
    pasted.value = ''
    return `${r.added} hinzugefügt${r.skipped.length ? `, ${r.skipped.length} gab es schon` : ''}.`
  })
}

/* Bearbeiten in der Zeile */
const editing = ref<number | null>(null)
const draft = reactive<{ klassenname: string, bezeichnung: string, stufe: number, extra: Record<string, string | number | null> }>({ klassenname: '', bezeichnung: '', stufe: 0, extra: {} })
function edit(r: Row) {
  editing.value = r.id
  Object.assign(draft, { klassenname: r.klassenname ?? '', bezeichnung: r.bezeichnung ?? '', stufe: r.stufe, extra: { ...r.extra } })
}
const editableExtra = computed(() => (data.value?.extra ?? []).filter(c => c.type !== 'other'))
function save(r: Row) {
  const extra = Object.fromEntries(editableExtra.value.filter(c => (draft.extra[c.name] ?? null) !== (r.extra[c.name] ?? null)).map(c => [c.name, draft.extra[c.name] === '' ? null : draft.extra[c.name] ?? null]))
  const body = {
    ...(draft.klassenname.trim() !== (r.klassenname ?? '') ? { klassenname: draft.klassenname.trim() } : {}),
    ...(draft.bezeichnung.trim() !== (r.bezeichnung ?? '') ? { bezeichnung: draft.bezeichnung.trim() || null } : {}),
    ...(Number(draft.stufe) !== r.stufe ? { stufe: Number(draft.stufe) } : {}),
    ...(Object.keys(extra).length ? { extra } : {}),
  }
  if (!Object.keys(body).length) {
    editing.value = null
    return
  }
  return call(`row-${r.id}`, () => $fetch(`/api/admin/arsenal/tables/${r.key}/${r.id}`, { method: 'PATCH', body }), () => {
    editing.value = null
    return 'Gespeichert.'
  })
}
const setStage = (r: Row, e: Event) => call(`row-${r.id}`, () => $fetch(`/api/admin/arsenal/tables/${r.key}/${r.id}`, { method: 'PATCH', body: { stufe: Number((e.target as HTMLSelectElement).value) } }), () => `Stufe von ${r.klassenname} geändert.`)
function move(r: Row, e: Event) {
  const el = e.target as HTMLSelectElement
  const to = el.value as ArsenalClassKey
  el.value = ''
  if (!to) return
  return call(`row-${r.id}`, () => $fetch(`/api/admin/arsenal/tables/${r.key}/${r.id}`, { method: 'PATCH', body: { moveTo: to } }), () => `${r.klassenname} nach ${labelOf(to)} verschoben.`)
}
const confirmDelete = ref<number | null>(null)
const remove = (r: Row) => call(`row-${r.id}`, () => $fetch(`/api/admin/arsenal/tables/${r.key}/${r.id}`, { method: 'DELETE' }), () => {
  confirmDelete.value = null
  return `${r.klassenname ?? 'Zeile'} gelöscht.`
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <EuNotice
      v-if="overviewError"
      variant="danger"
      title="Waffenklassen nicht lesbar"
      data-testid="arsenal-classes-error"
    >
      {{ apiError(overviewError).message }}
    </EuNotice>
    <template v-else>
      <div
        class="flex flex-wrap gap-1.5"
        role="tablist"
        aria-label="Waffenklasse"
      >
        <button
          v-for="c in overview?.classes ?? []"
          :key="c.key"
          type="button"
          role="tab"
          :aria-selected="key === c.key"
          :disabled="!c.ready"
          :title="c.ready ? undefined : 'Tabelle nicht eingerichtet'"
          :data-testid="`arsenal-class-${c.key}`"
          class="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-line-control bg-bg px-3 text-[13px] font-semibold text-ink-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 aria-selected:border-accent aria-selected:text-ink"
          @click="key = c.key"
        >
          {{ c.label }}<span class="font-mono text-[11px] font-normal text-ink-dim">{{ c.count }}</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="key === 'alle'"
          data-testid="arsenal-class-alle"
          class="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border border-dashed border-line-control bg-bg px-3 text-[13px] font-semibold text-ink-muted hover:text-ink aria-selected:border-accent aria-selected:text-ink"
          @click="key = 'alle'"
        >
          In allen suchen
        </button>
      </div>

      <div class="flex flex-wrap items-end gap-3">
        <EuField
          label="Suche"
          class="min-w-60 flex-1"
        >
          <EuInput
            v-model="search"
            type="search"
            placeholder="Klassenname oder Bezeichnung"
            data-testid="arsenal-search"
          />
        </EuField>
        <EuField label="Stufe">
          <EuInput
            v-model="stage"
            as="select"
            class="min-w-48"
            data-testid="arsenal-stage-filter"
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
        <span
          v-if="data"
          class="pb-2.5 text-[13px] text-ink-muted"
          data-testid="arsenal-total"
        >{{ data.total }} {{ data.total === 1 ? 'Zeile' : 'Zeilen' }}</span>
      </div>

      <EuCard
        v-if="canEdit && key !== 'alle'"
        data-testid="arsenal-add"
      >
        <EuCardHead>
          <EuLabel>HINZUFÜGEN · {{ labelOf(key).toUpperCase() }}</EuLabel>
          <EuCheckLabel
            v-model="many"
            data-testid="arsenal-add-many"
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
            label="Klassenname"
            class="min-w-60 flex-1"
          >
            <EuInput
              v-model="fresh.klassenname"
              maxlength="255"
              class="font-mono"
              required
              data-testid="arsenal-add-name"
            />
          </EuField>
          <EuField
            label="Bezeichnung (optional)"
            class="min-w-60 flex-1"
          >
            <EuInput
              v-model="fresh.bezeichnung"
              maxlength="2000"
              data-testid="arsenal-add-label"
            />
          </EuField>
          <EuField label="Stufe">
            <EuInput
              v-model="fresh.stufe"
              as="select"
              data-testid="arsenal-add-stage"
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
            :disabled="busy === 'add' || !fresh.klassenname.trim()"
            data-testid="arsenal-add-submit"
          >
            Hinzufügen
          </EuButton>
        </form>
        <div
          v-else
          class="flex flex-col gap-3 px-5 py-3.5"
        >
          <EuField
            label="Klassennamen"
            hint="Liste mit Komma oder Zeilenumbruch, auch ein SQF-Array mit Anführungszeichen"
          >
            <EuInput
              v-model="pasted"
              as="textarea"
              rows="5"
              class="font-mono"
              data-testid="arsenal-add-paste"
            />
          </EuField>
          <div class="flex flex-wrap items-end gap-3">
            <EuField label="Stufe für alle">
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
              :disabled="busy === 'add' || !pastedNames.length || pastedInvalid.length > 0"
              data-testid="arsenal-add-paste-submit"
              @click="addMany"
            >
              {{ pastedNames.length }} hinzufügen
            </EuButton>
            <span
              v-if="pastedInvalid.length"
              class="pb-2.5 text-[13px] text-danger-text"
            >Ungültig: {{ pastedInvalid.slice(0, 5).join(', ') }}{{ pastedInvalid.length > 5 ? ' …' : '' }}</span>
          </div>
        </div>
      </EuCard>

      <EuNotice
        v-if="error"
        variant="danger"
        data-testid="arsenal-rows-error"
      >
        {{ apiError(error).message }}
      </EuNotice>
      <p
        v-else-if="key === 'alle' && !term && stage === ''"
        class="m-0 text-[13px] text-ink-muted"
      >
        Suchbegriff eingeben oder Stufe wählen, um alle Waffenklassen zu durchsuchen.
      </p>
      <EuCard v-else-if="data">
        <div class="overflow-x-auto">
          <table
            class="w-full border-collapse text-[13px]"
            :class="status === 'pending' ? 'opacity-60' : ''"
          >
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-4 py-2.5 font-medium">
                  Klassenname
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Bezeichnung
                </th>
                <th
                  v-if="key === 'alle'"
                  class="px-3 py-2.5 font-medium"
                >
                  Waffenklasse
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Stufe
                </th>
                <th
                  v-for="c in data.extra"
                  :key="c.name"
                  class="px-3 py-2.5 font-medium"
                >
                  {{ c.name }}
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Geändert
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
                  Keine Zeilen.
                </td>
              </tr>
              <tr
                v-for="r in data.rows"
                :key="`${r.key}-${r.id}`"
                class="border-t border-line align-top"
                :class="busy === `row-${r.id}` ? 'opacity-60' : ''"
                data-testid="arsenal-row"
              >
                <template v-if="editing === r.id">
                  <td class="px-4 py-1.5">
                    <EuInput
                      v-model="draft.klassenname"
                      size="s"
                      maxlength="255"
                      class="w-full min-w-56 font-mono"
                      aria-label="Klassenname"
                      data-testid="arsenal-edit-name"
                    />
                  </td>
                  <td class="px-3 py-1.5">
                    <EuInput
                      v-model="draft.bezeichnung"
                      size="s"
                      maxlength="2000"
                      class="w-full min-w-48"
                      aria-label="Bezeichnung"
                      data-testid="arsenal-edit-label"
                    />
                  </td>
                  <td
                    v-if="key === 'alle'"
                    class="px-3 py-1.5"
                  >
                    {{ labelOf(r.key) }}
                  </td>
                  <td class="px-3 py-1.5">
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
                  <td class="px-3 py-1.5" />
                  <td class="px-4 py-1.5">
                    <span class="flex justify-end gap-1.5">
                      <EuButton
                        size="s"
                        variant="primary"
                        :disabled="busy === `row-${r.id}`"
                        data-testid="arsenal-edit-save"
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
                  <td class="px-4 py-2 font-mono break-all">
                    {{ r.klassenname ?? '–' }}
                    <span class="mt-1 flex flex-wrap gap-1">
                      <EuChip
                        v-for="k in r.alsoIn"
                        :key="k"
                        variant="pending"
                        size="s"
                        :title="`Derselbe Klassenname steht auch in ${labelOf(k)}`"
                      >auch {{ labelOf(k) }}</EuChip>
                      <EuChip
                        v-if="r.ncDeleted"
                        variant="dim"
                        size="s"
                        title="In NocoDB als gelöscht markiert (__nc_deleted)"
                      >NocoDB gelöscht</EuChip>
                    </span>
                  </td>
                  <td class="px-3 py-2 text-ink-soft">
                    {{ r.bezeichnung ?? '' }}
                  </td>
                  <td
                    v-if="key === 'alle'"
                    class="px-3 py-2"
                  >
                    {{ labelOf(r.key) }}
                  </td>
                  <td class="px-3 py-1.5 whitespace-nowrap">
                    <EuInput
                      v-if="canEdit"
                      as="select"
                      size="s"
                      :value="r.stufe"
                      :disabled="busy === `row-${r.id}`"
                      :aria-label="`Stufe ${r.klassenname}`"
                      data-testid="arsenal-row-stage"
                      @change="setStage(r, $event)"
                    >
                      <option
                        v-for="(n, i) in stageNames"
                        :key="i"
                        :value="i"
                        :selected="i === r.stufe"
                      >
                        {{ i }} · {{ n }}
                      </option>
                    </EuInput>
                    <span v-else>{{ stageLabel(r.stufe) }}</span>
                  </td>
                  <td
                    v-for="c in data.extra"
                    :key="c.name"
                    class="px-3 py-2"
                  >
                    {{ r.extra[c.name] ?? '–' }}
                  </td>
                  <td class="px-3 py-2 whitespace-nowrap text-ink-muted">
                    {{ r.updatedAt ? fmtWhen(r.updatedAt) : '–' }}
                    <span class="block text-[12px]">{{ r.updatedBy ?? r.createdBy ?? '' }}</span>
                  </td>
                  <td
                    v-if="canEdit"
                    class="px-4 py-1.5"
                  >
                    <span
                      v-if="confirmDelete === r.id"
                      class="flex items-center justify-end gap-1.5 whitespace-nowrap"
                    >
                      <span class="text-[12px] text-ink-muted">Löschen?</span>
                      <EuButton
                        size="s"
                        variant="danger"
                        :disabled="busy === `row-${r.id}`"
                        data-testid="arsenal-row-delete-yes"
                        @click="remove(r)"
                      >Ja</EuButton>
                      <EuButton
                        size="s"
                        variant="ghost"
                        @click="confirmDelete = null"
                      >Nein</EuButton>
                    </span>
                    <span
                      v-else
                      class="flex flex-wrap justify-end gap-1.5"
                    >
                      <EuButton
                        size="s"
                        data-testid="arsenal-row-edit"
                        @click="edit(r)"
                      >Bearbeiten</EuButton>
                      <EuInput
                        as="select"
                        size="s"
                        class="w-36"
                        :aria-label="`${r.klassenname} verschieben`"
                        data-testid="arsenal-row-move"
                        @change="move(r, $event)"
                      >
                        <option value="">
                          Verschieben …
                        </option>
                        <option
                          v-for="c in readyClasses.filter(x => x.key !== r.key)"
                          :key="c.key"
                          :value="c.key"
                        >
                          {{ c.label }}
                        </option>
                      </EuInput>
                      <EuButton
                        size="s"
                        variant="ghost"
                        data-testid="arsenal-row-delete"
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
          class="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[13px]"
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
            data-testid="arsenal-next-page"
            @click="page++"
          >
            Weiter
          </EuButton>
        </div>
      </EuCard>
    </template>
  </div>
</template>

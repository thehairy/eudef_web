<script setup lang="ts">
/*
 * Arsenal, neue Struktur, Reiter Arsenale: persönliche Arsenale (Spalte Zuordnung der Tabelle Arsenal). Übersicht mit
 * Namensliste und Notiz, Arsenal anlegen, umbenennen, kopieren, löschen und die Matrix Typ × Arsenal, in der ein Klick
 * einen ganzen Typ zuordnet oder entzieht. Unter „Items“ die Tabelle selbst mit Filter nach Arsenal.
 */
import { isArsenalName } from '@eudef/domain'
import { apiError } from '~/utils/format'

defineProps<{ canEdit: boolean, stageNames: string[] }>()
const toast = useToast()

interface Overview {
  loadouts: { name: string, note: string, count: number, listed: boolean }[]
  types: { name: string, total: number, counts: Record<string, number> }[]
  unassigned: number
  total: number
}
const { data, error, refresh } = await useFetch<Overview>('/api/admin/arsenal/loadouts')
const names = computed(() => (data.value?.loadouts ?? []).map(l => l.name))

const view = ref<'uebersicht' | 'items'>('uebersicht')
const itemsFilter = ref('')
function showItems(name: string) {
  itemsFilter.value = name
  view.value = 'items'
}

const busy = ref<string | null>(null)
async function call<T>(id: string, fn: () => Promise<T>, ok?: (r: T) => string | null) {
  busy.value = id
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

/* Neues Arsenal (nur Namensliste, Items ordnet man danach zu) */
const fresh = reactive({ name: '', note: '' })
const freshValid = computed(() => isArsenalName(fresh.name.trim()))
const addLoadout = () => call('add', () => $fetch('/api/admin/arsenal/loadouts', { method: 'POST', body: { name: fresh.name.trim(), note: fresh.note } }), () => {
  const n = fresh.name.trim()
  fresh.name = ''
  fresh.note = ''
  return `${n} angelegt. Jetzt in der Matrix oder unter Items zuordnen.`
})

/* Notiz, umbenennen, kopieren, löschen */
const op = ref<{ name: string, action: 'note' | 'rename' | 'copy' | 'delete', value: string } | null>(null)
const start = (name: string, action: 'note' | 'rename' | 'copy' | 'delete', value = '') => (op.value = { name, action, value })
function runOp() {
  const o = op.value
  if (!o) return
  if (o.action === 'note') {
    return call(`l-${o.name}`, () => $fetch('/api/admin/arsenal/loadouts', { method: 'POST', body: { name: o.name, note: o.value } }), () => {
      op.value = null
      return 'Notiz gespeichert.'
    })
  }
  const body = o.action === 'delete' ? { name: o.name, op: { action: 'delete' as const } } : { name: o.name, op: { action: o.action, to: o.value.trim() } }
  return call(`l-${o.name}`, () => $fetch('/api/admin/arsenal/loadouts/change', { method: 'POST', body }), (r) => {
    op.value = null
    if (o.action === 'delete') return `${o.name} gelöscht, aus ${r.changed} Items entfernt.`
    if (o.action === 'rename') return `${o.name} heißt jetzt ${o.value.trim()} (${r.changed} Items).`
    return `${o.value.trim()} als Kopie von ${o.name} angelegt (${r.changed} Items).`
  })
}

/* Matrix: Zelle voll → entziehen, sonst ganzen Typ zuordnen */
function cell(typ: { name: string, total: number, counts: Record<string, number> }, loadout: string) {
  const n = typ.counts[loadout] ?? 0
  const on = n < typ.total
  return call(`m-${typ.name}-${loadout}`, () => $fetch('/api/admin/arsenal/loadouts/type', { method: 'POST', body: { typ: typ.name, loadout, on } }), r => (on ? `${typ.name}: ${r.changed} Items ${loadout} zugeordnet.` : `${typ.name}: ${r.changed} Items aus ${loadout} entfernt.`))
}
const cellClass = (n: number, total: number) => (n === 0
  ? 'border-dashed border-line-strong text-ink-dim'
  : n === total ? 'border-accent bg-accent-soft text-accent-text' : 'border-warn text-warn-text')
</script>

<template>
  <div class="flex flex-col gap-4">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Arsenale nicht lesbar"
      data-testid="arsenal-loadouts-error"
    >
      {{ apiError(error).message }}
    </EuNotice>
    <template v-else-if="data">
      <div
        class="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Ansicht"
      >
        <button
          v-for="v in [{ key: 'uebersicht' as const, label: 'Übersicht & Matrix' }, { key: 'items' as const, label: `Items (${data.total})` }]"
          :key="v.key"
          type="button"
          :aria-pressed="view === v.key"
          class="inline-flex min-h-9 cursor-pointer items-center rounded-md border border-line-control bg-bg px-3 text-[13px] font-semibold text-ink-muted hover:text-ink aria-pressed:border-accent aria-pressed:text-ink"
          :data-testid="`arsenal-loadouts-view-${v.key}`"
          @click="itemsFilter = ''; view = v.key"
        >
          {{ v.label }}
        </button>
        <span class="ml-2 text-[13px] text-ink-muted">{{ data.loadouts.length }} {{ data.loadouts.length === 1 ? 'Arsenal' : 'Arsenale' }} · {{ data.unassigned }} {{ data.unassigned === 1 ? 'Item' : 'Items' }} ohne Zuordnung</span>
      </div>

      <template v-if="view === 'uebersicht'">
        <EuCard data-testid="arsenal-loadouts">
          <EuCardHead>
            <EuLabel>ARSENALE</EuLabel>
          </EuCardHead>
          <p class="m-0 px-5 pt-3.5 text-[13px] text-ink-soft">
            Die Zuordnung steht in der Arma-DB als kommagetrennte Liste je Item. Die Namen hier kommen aus der Liste
            des Portals und aus der Zuordnung; was nur in der Zuordnung steht, ist meist ein Tippfehler.
          </p>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-[13px]">
              <thead>
                <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                  <th class="px-5 py-2.5 font-medium">
                    Arsenal
                  </th>
                  <th class="px-3 py-2.5 font-medium">
                    Notiz
                  </th>
                  <th class="px-3 py-2.5 text-right font-medium">
                    Items
                  </th>
                  <th class="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody>
                <tr v-if="!data.loadouts.length">
                  <td
                    colspan="4"
                    class="border-t border-line px-5 py-4 text-ink-muted"
                  >
                    Noch keine Arsenale.
                  </td>
                </tr>
                <tr
                  v-for="l in data.loadouts"
                  :key="l.name"
                  class="border-t border-line align-top"
                  :class="busy === `l-${l.name}` ? 'opacity-60' : ''"
                  data-testid="arsenal-loadout-row"
                >
                  <td class="px-5 py-2 font-mono text-[12px] font-semibold text-ink">
                    {{ l.name }}
                    <EuChip
                      v-if="!l.listed"
                      variant="pending"
                      size="s"
                      class="ml-1"
                      title="Steht nur in der Zuordnung, nicht in der Liste des Portals"
                    >
                      nicht in der Liste
                    </EuChip>
                  </td>
                  <td class="px-3 py-2 text-ink-soft">
                    <form
                      v-if="op?.name === l.name && op.action === 'note'"
                      class="flex items-center gap-1.5"
                      @submit.prevent="runOp"
                    >
                      <EuInput
                        v-model="op.value"
                        size="s"
                        maxlength="200"
                        class="w-full min-w-48"
                        aria-label="Notiz"
                      />
                      <EuButton
                        type="submit"
                        size="s"
                        variant="primary"
                      >
                        Speichern
                      </EuButton>
                    </form>
                    <template v-else>
                      {{ l.note || '' }}
                    </template>
                  </td>
                  <td class="px-3 py-2 text-right tabular-nums">
                    {{ l.count }}
                  </td>
                  <td class="px-5 py-1.5">
                    <form
                      v-if="op?.name === l.name && (op.action === 'rename' || op.action === 'copy' || op.action === 'delete')"
                      class="flex flex-wrap items-center justify-end gap-1.5"
                      @submit.prevent="runOp"
                    >
                      <EuInput
                        v-if="op.action !== 'delete'"
                        v-model="op.value"
                        size="s"
                        maxlength="64"
                        class="w-40 font-mono"
                        :aria-label="op.action === 'rename' ? 'Neuer Name' : 'Name der Kopie'"
                        data-testid="arsenal-loadout-to"
                      />
                      <span
                        v-else
                        class="text-danger-text"
                      >Aus {{ l.count }} Items entfernen?</span>
                      <EuButton
                        type="submit"
                        size="s"
                        :variant="op.action === 'delete' ? 'danger' : 'primary'"
                        :disabled="!!busy || (op.action !== 'delete' && !isArsenalName(op.value.trim()))"
                        data-testid="arsenal-loadout-ok"
                      >
                        {{ op.action === 'rename' ? 'Umbenennen' : op.action === 'copy' ? 'Kopieren' : 'Löschen' }}
                      </EuButton>
                      <EuButton
                        size="s"
                        variant="ghost"
                        @click="op = null"
                      >
                        Abbrechen
                      </EuButton>
                    </form>
                    <span
                      v-else
                      class="flex flex-wrap justify-end gap-1.5"
                    >
                      <EuButton
                        size="s"
                        variant="ghost"
                        data-testid="arsenal-loadout-items"
                        @click="showItems(l.name)"
                      >Items</EuButton>
                      <template v-if="canEdit">
                        <EuButton
                          size="s"
                          variant="ghost"
                          @click="start(l.name, 'note', l.note)"
                        >Notiz</EuButton>
                        <EuButton
                          size="s"
                          variant="ghost"
                          data-testid="arsenal-loadout-rename"
                          @click="start(l.name, 'rename', l.name)"
                        >Umbenennen</EuButton>
                        <EuButton
                          size="s"
                          variant="ghost"
                          data-testid="arsenal-loadout-copy"
                          @click="start(l.name, 'copy', `${l.name}_Kopie`)"
                        >Kopieren</EuButton>
                        <EuButton
                          size="s"
                          variant="ghost"
                          class="text-danger-text"
                          data-testid="arsenal-loadout-delete"
                          @click="start(l.name, 'delete')"
                        >Löschen</EuButton>
                      </template>
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <form
            v-if="canEdit"
            class="flex flex-wrap items-end gap-3 border-t border-line px-5 py-3.5"
            @submit.prevent="addLoadout"
          >
            <EuField
              label="Neues Arsenal"
              hint="Buchstaben, Ziffern und _, z. B. MB_Alpha"
            >
              <EuInput
                v-model="fresh.name"
                maxlength="64"
                class="w-56 font-mono"
                data-testid="arsenal-loadout-new-name"
              />
            </EuField>
            <EuField
              label="Notiz"
              optional
              class="min-w-60 flex-1"
            >
              <EuInput
                v-model="fresh.note"
                maxlength="200"
                placeholder="z. B. für wen oder wofür"
              />
            </EuField>
            <EuButton
              type="submit"
              :disabled="!freshValid || busy === 'add'"
              data-testid="arsenal-loadout-new-ok"
            >
              Anlegen
            </EuButton>
          </form>
        </EuCard>

        <EuCard
          v-if="data.types.length && data.loadouts.length"
          data-testid="arsenal-matrix"
        >
          <EuCardHead>
            <EuLabel>TYP × ARSENAL</EuLabel>
          </EuCardHead>
          <p class="m-0 px-5 pt-3.5 text-[13px] text-ink-soft">
            Jede Zelle zeigt, wie viele Items des Typs im Arsenal sind. {{ canEdit ? 'Ein Klick ordnet den ganzen Typ zu; ist er schon ganz drin, entfernt der Klick ihn.' : '' }}
          </p>
          <div class="overflow-x-auto px-5 py-3.5">
            <table class="border-collapse text-[12px]">
              <thead>
                <tr class="text-left font-mono text-[10px] tracking-[0.08em] text-ink-muted">
                  <th class="py-1.5 pr-4 font-medium uppercase">
                    Typ
                  </th>
                  <th
                    v-for="l in data.loadouts"
                    :key="l.name"
                    class="px-1 py-1.5 text-center font-medium"
                  >
                    {{ l.name }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="t in data.types"
                  :key="t.name"
                  class="border-t border-line"
                  data-testid="arsenal-matrix-row"
                >
                  <td class="py-1 pr-4 font-mono whitespace-nowrap">
                    {{ t.name || '–' }} <span class="text-ink-dim">{{ t.total }}</span>
                  </td>
                  <td
                    v-for="l in data.loadouts"
                    :key="l.name"
                    class="px-1 py-1 text-center"
                  >
                    <button
                      type="button"
                      class="min-h-8 min-w-14 rounded-sm border px-1.5 font-mono tabular-nums enabled:cursor-pointer disabled:cursor-default"
                      :class="[cellClass(t.counts[l.name] ?? 0, t.total), busy === `m-${t.name}-${l.name}` ? 'opacity-50' : '']"
                      :disabled="!canEdit || !!busy"
                      :title="canEdit ? ((t.counts[l.name] ?? 0) === t.total ? `${t.name} aus ${l.name} entfernen` : `Alle ${t.total} ${t.name} zu ${l.name}`) : undefined"
                      :data-testid="`arsenal-cell-${t.name}-${l.name}`"
                      @click="cell(t, l.name)"
                    >
                      {{ t.counts[l.name] ?? 0 }}/{{ t.total }}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </EuCard>
      </template>

      <ArsenalList
        v-else
        :key="itemsFilter"
        kind="loadouts"
        :can-edit="canEdit"
        :stage-names="stageNames"
        :loadouts="names"
        :initial-loadout="itemsFilter"
        @changed="refresh"
      />
    </template>
  </div>
</template>

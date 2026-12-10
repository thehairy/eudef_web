<script setup lang="ts">
import { CREDIT_EVENT_TYPES, CREDIT_RULE_KINDS, type CreditRuleKind, EVENT_TYPES, type EventType, formatCredits } from '@eudef/domain'
import { apiError } from '~/utils/format'

/*
 * Adminpanel › Shop › Credits, Reiter Meilensteine (nur Superuser): Regeln mit UND-Bedingungen, einmalig oder
 * wiederkehrend. Was beim Anlegen schon erreicht ist, zahlt nichts; geänderte Bedingungen beginnen neu.
 */
interface Cond { kind: CreditRuleKind, value: string, areaId: string, type: string, milestoneId: string }
interface Draft { name: string, amount: string, repeat: boolean, active: boolean, conditions: Cond[] }

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/credits/rules')

const typeLabel = (t: string) => EVENT_TYPES.find(x => x.key === t)?.label ?? t
const kindOf = (k: string) => CREDIT_RULE_KINDS.find(x => x.key === k)!
const emptyCond = (): Cond => ({ kind: 'hours_area', value: '100', areaId: '', type: 'main_event', milestoneId: '' })
const blank = (): Draft => ({ name: '', amount: '50', repeat: true, active: true, conditions: [emptyCond()] })

const editing = ref<number | 'new' | null>(null)
const d = ref<Draft>(blank())
const busy = ref(false)

function startNew() {
  d.value = blank()
  editing.value = 'new'
}
function startEdit(r: NonNullable<typeof data.value>['rules'][number]) {
  d.value = {
    name: r.name,
    amount: String(r.amount),
    repeat: r.repeat,
    active: r.active,
    conditions: r.conditions.map(c => ({
      kind: c.kind, value: String(c.value).replace('.', ','), areaId: c.areaId ? String(c.areaId) : '', type: c.type ?? 'main_event', milestoneId: c.milestoneId ? String(c.milestoneId) : '',
    })),
  }
  editing.value = r.id
}
const num = (v: string) => Number(v.replace(',', '.'))

async function save() {
  busy.value = true
  const body = {
    name: d.value.name,
    amount: Math.trunc(num(d.value.amount)),
    repeat: d.value.repeat,
    active: d.value.active,
    conditions: d.value.conditions.map((c) => {
      const needs = kindOf(c.kind).needs
      return {
        kind: c.kind,
        value: c.kind === 'milestone' ? 1 : num(c.value),
        ...(needs === 'area' && c.areaId ? { areaId: Number(c.areaId) } : {}),
        ...(needs === 'type' ? { type: c.type as EventType } : {}),
        ...(needs === 'milestone' && c.milestoneId ? { milestoneId: Number(c.milestoneId) } : {}),
      }
    }),
  }
  try {
    const res = editing.value === 'new'
      ? await $fetch('/api/admin/credits/rules', { method: 'POST', body })
      : await $fetch(`/api/admin/credits/rules/${editing.value}`, { method: 'PATCH', body })
    toast.add({
      title: 'Gespeichert.',
      description: res.restart ? 'Die Regel beginnt bei der aktuellen Stufe aller Konten. Erst die nächste Schwelle zahlt aus.' : undefined,
      color: 'success',
    })
    editing.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const confirmDel = ref<number | null>(null)
async function remove(id: number) {
  if (confirmDel.value !== id) {
    confirmDel.value = id
    return
  }
  try {
    await $fetch(`/api/admin/credits/rules/${id}`, { method: 'DELETE' })
    toast.add({ title: 'Regel gelöscht. Gebuchte Credits bleiben.', color: 'success' })
    confirmDel.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}

const original = computed(() => (typeof editing.value === 'number' ? data.value?.rules.find(r => r.id === editing.value) : null))
const logicChanged = computed(() => {
  const o = original.value
  if (!o) return false
  const cur = d.value.conditions.map(c => `${c.kind}|${c.kind === 'milestone' ? 1 : num(c.value)}|${kindOf(c.kind).needs === 'area' ? c.areaId : ''}|${kindOf(c.kind).needs === 'type' ? c.type : ''}|${kindOf(c.kind).needs === 'milestone' ? c.milestoneId : ''}`).join(';')
  const old = o.conditions.map(c => `${c.kind}|${c.value}|${c.areaId ?? ''}|${c.type ?? ''}|${c.milestoneId ?? ''}`).join(';')
  return cur !== old || o.repeat !== d.value.repeat
})
</script>

<template>
  <div class="flex max-w-[1100px] flex-col gap-5">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Nicht geladen"
    >
      {{ error.message }}
    </EuNotice>
    <template v-else-if="data">
      <EuNotice
        v-if="!data.sourceOn"
        variant="warn"
        title="Quelle „Meilensteine“ ist aus"
        data-testid="credits-ms-source-off"
      >
        Regeln laufen still mit und zahlen nichts aus, bis die Quelle unter Regeln eingeschaltet ist.
      </EuNotice>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="m-0 max-w-[760px] text-[13px] text-ink-muted">
          Bedingungen gelten mit UND. Wiederkehrend zahlt jede weitere Schwelle erneut (alle 100 h …). Was jemand beim
          Anlegen schon erreicht hat, zählt als erreicht und zahlt nichts. Geprüft wird nach jedem abgerechneten AAR und nachts.
        </p>
        <EuButton
          v-if="editing === null"
          variant="primary"
          data-testid="credits-ms-new"
          @click="startNew"
        >
          Neue Regel
        </EuButton>
      </div>

      <EuCard v-if="editing !== null">
        <EuCardHead><EuLabel>{{ editing === 'new' ? 'NEUE REGEL' : 'REGEL BEARBEITEN' }}</EuLabel></EuCardHead>
        <form
          class="flex flex-col gap-4 px-5 py-4"
          @submit.prevent="save"
        >
          <div class="flex flex-wrap items-end gap-3">
            <EuField
              label="Name"
              class="min-w-64 flex-1"
            >
              <EuInput
                v-model="d.name"
                maxlength="128"
                placeholder="z. B. Alle 100 h Kern-Infanterie"
                required
                data-testid="credits-ms-name"
              />
            </EuField>
            <EuField
              :label="`Betrag (${data.currency})`"
              class="w-36"
            >
              <EuInput
                v-model="d.amount"
                inputmode="numeric"
                required
                data-testid="credits-ms-amount"
              />
            </EuField>
            <EuCheckLabel
              v-model="d.repeat"
              class="pb-2.5"
              data-testid="credits-ms-repeat"
            >
              wiederkehrend
            </EuCheckLabel>
            <EuCheckLabel
              v-model="d.active"
              class="pb-2.5"
            >
              aktiv
            </EuCheckLabel>
          </div>
          <div class="flex flex-col gap-2">
            <EuLabel>BEDINGUNGEN (UND)</EuLabel>
            <div
              v-for="(c, i) in d.conditions"
              :key="i"
              class="flex flex-wrap items-end gap-3 rounded-md border border-line bg-surface-100 px-3 py-2.5"
              data-testid="credits-ms-cond"
            >
              <EuField
                label="Art"
                class="min-w-56"
              >
                <EuInput
                  v-model="c.kind"
                  as="select"
                  :data-testid="`credits-ms-kind-${i}`"
                >
                  <option
                    v-for="k in CREDIT_RULE_KINDS"
                    :key="k.key"
                    :value="k.key"
                  >
                    {{ k.label }}
                  </option>
                </EuInput>
              </EuField>
              <EuField
                v-if="kindOf(c.kind).needs === 'area'"
                label="Bereich"
                class="min-w-48"
              >
                <EuInput
                  v-model="c.areaId"
                  as="select"
                  required
                  :data-testid="`credits-ms-area-${i}`"
                >
                  <option
                    value=""
                    disabled
                  >
                    Bitte wählen
                  </option>
                  <option
                    v-for="a in data.areas"
                    :key="a.id"
                    :value="String(a.id)"
                  >
                    {{ a.name }}
                  </option>
                </EuInput>
              </EuField>
              <EuField
                v-if="kindOf(c.kind).needs === 'type'"
                label="Eventtyp"
                class="min-w-40"
              >
                <EuInput
                  v-model="c.type"
                  as="select"
                >
                  <option
                    v-for="t in CREDIT_EVENT_TYPES"
                    :key="t"
                    :value="t"
                  >
                    {{ typeLabel(t) }}
                  </option>
                </EuInput>
              </EuField>
              <EuField
                v-if="kindOf(c.kind).needs === 'milestone'"
                label="Ausbildungs-Meilenstein"
                class="min-w-56"
              >
                <EuInput
                  v-model="c.milestoneId"
                  as="select"
                  required
                >
                  <option
                    value=""
                    disabled
                  >
                    Bitte wählen
                  </option>
                  <option
                    v-for="m in data.milestones"
                    :key="m.id"
                    :value="String(m.id)"
                  >
                    {{ data.areas.find(a => a.id === m.areaId)?.name ?? '' }} · {{ m.name }}
                  </option>
                </EuInput>
              </EuField>
              <EuField
                v-if="c.kind !== 'milestone'"
                :label="`Schwelle (${kindOf(c.kind).unit})`"
                class="w-32"
              >
                <EuInput
                  v-model="c.value"
                  inputmode="decimal"
                  required
                  :data-testid="`credits-ms-value-${i}`"
                />
              </EuField>
              <EuButton
                v-if="d.conditions.length > 1"
                size="s"
                variant="ghost"
                @click="d.conditions.splice(i, 1)"
              >
                Entfernen
              </EuButton>
            </div>
            <div>
              <EuButton
                v-if="d.conditions.length < 8"
                size="s"
                data-testid="credits-ms-add-cond"
                @click="d.conditions.push(emptyCond())"
              >
                Bedingung hinzufügen
              </EuButton>
            </div>
          </div>
          <EuNotice
            v-if="logicChanged"
            variant="warn"
            title="Regel beginnt neu"
          >
            Geänderte Bedingungen setzen alle Stufen auf den heutigen Stand. Bereits gezahlte Credits bleiben; erst die
            nächste Schwelle nach dem neuen Stand zahlt wieder aus.
          </EuNotice>
          <div class="flex gap-2">
            <EuButton
              type="submit"
              variant="primary"
              :disabled="busy"
              data-testid="credits-ms-save"
            >
              Speichern
            </EuButton>
            <EuButton
              variant="ghost"
              @click="editing = null"
            >
              Abbrechen
            </EuButton>
          </div>
        </form>
      </EuCard>

      <EuCard>
        <p
          v-if="!data.rules.length"
          class="m-0 p-5 text-[14px] text-ink-muted"
          data-testid="credits-ms-empty"
        >
          Noch keine Meilenstein-Regeln.
        </p>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-5 py-2.5 font-medium">
                  Regel
                </th>
                <th
                  class="px-3 py-2.5 text-right font-medium"
                  title="Personen mit Auszahlung / geprüfte Konten"
                >
                  Personen
                </th>
                <th class="px-3 py-2.5 text-right font-medium">
                  Ausgezahlt
                </th>
                <th class="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in data.rules"
                :key="r.id"
                class="border-t border-line"
                :class="r.active ? '' : 'opacity-60'"
                data-testid="credits-ms-rule"
              >
                <td class="px-5 py-2.5">
                  <div class="font-semibold">
                    {{ r.name }}
                    <EuChip
                      v-if="!r.active"
                      class="ml-1"
                    >
                      ruht
                    </EuChip>
                  </div>
                  <div class="text-ink-muted">
                    {{ r.text }}
                  </div>
                </td>
                <td class="px-3 py-2.5 text-right font-mono tabular-nums">
                  {{ r.members }} / {{ r.tracked }}
                </td>
                <td class="px-3 py-2.5 text-right font-mono tabular-nums">
                  {{ formatCredits(r.paid) }}
                </td>
                <td class="px-5 py-2.5 text-right whitespace-nowrap">
                  <EuButton
                    size="s"
                    data-testid="credits-ms-edit"
                    @click="startEdit(r)"
                  >
                    Bearbeiten
                  </EuButton>
                  <EuButton
                    size="s"
                    variant="ghost"
                    class="ml-1"
                    data-testid="credits-ms-delete"
                    @click="remove(r.id)"
                  >
                    {{ confirmDel === r.id ? 'Wirklich löschen?' : 'Löschen' }}
                  </EuButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>
    </template>
  </div>
</template>

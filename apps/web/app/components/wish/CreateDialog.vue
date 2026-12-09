<script setup lang="ts">
/*
 * Ticket direkt im Ticket-Board anlegen (Entwicklerportal › 09 Tickets), ohne Umweg über „Feedback“: Art, Preset,
 * Titel, Komponente, Priorität, Epic, Release, Fälligkeit, Schätzung, Labels, Beschreibung (Vorlage), weitere Felder,
 * Stand, Zuständig und Dateien. Was angezeigt wird, steuert die Ticket-Konfiguration (`data.config`). Die anlegende
 * Person gilt als Einreichende; niemand wird benachrichtigt. Browser und Bildschirm gehen hier nicht mit.
 */
import type { TicketFieldValue } from '@eudef/domain'
import { apiError } from '~/utils/format'
import { fieldsForKind, presetsFor, TICKET_VISIBILITY_LABEL, type TicketField } from '~/utils/tickets'
import type { BoardData } from '~/utils/wish-types'
import {
  type StagedFile, WISH_KIND_OPTIONS, WISH_KIND_PREFIX, WISH_PRIORITIES, WISH_PRIORITY_LABEL, WISH_STATUS_LABEL, type WishKind,
  type WishPriority, wishKeyClass,
} from '~/utils/wishes'

/* `data` bringt Konfiguration, Epics und Releases; ohne `data` nur die Grundfelder (alte Aufrufe mit `superusers`) */
const props = defineProps<{ data?: BoardData, superusers?: { id: number, name: string }[], myId: number | null }>()
const emit = defineEmits<{ close: [], created: [key: string] }>()
const toast = useToast()

const sus = computed(() => props.superusers ?? props.data?.superusers ?? [])
const cfg = computed(() => props.data?.config ?? null)
const sysOn = (k: 'component' | 'labels' | 'epic' | 'release' | 'due' | 'points') => !!cfg.value?.sys[k].on
const tplOf = (k: WishKind) => cfg.value?.templates[k] ?? ''

const START = ['new', 'planned', 'progress'] as const
const d = reactive({
  kind: 'wish' as WishKind,
  title: '',
  body: tplOf('wish'),
  status: 'new' as (typeof START)[number],
  priority: 'mid' as WishPriority,
  assigneeIds: sus.value.some(s => s.id === props.myId) ? [props.myId!] : [] as number[],
  files: [] as StagedFile[],
  preset: '',
  component: '',
  epicId: '' as number | '',
  releaseId: '' as number | '',
  dueOn: '',
  points: '',
  labels: [] as string[],
})

const presets = computed(() => (cfg.value ? presetsFor(cfg.value, d.kind, d.component || null) : []))
const chosen = computed(() => presets.value.find(p => p.id === d.preset) ?? null)
const autoProgress = computed(() => presets.value.find(p => p.auto === 'progress' && p.id !== d.preset) ?? null)
const autoCreate = computed(() => presets.value.filter(p => p.auto === 'create' && p.id !== d.preset))
const epics = computed(() => (props.data?.epics ?? []).filter(e => !e.closed))
const releases = computed(() => (props.data?.releases ?? []).filter(r => r.state !== 'live'))
const fields = computed(() => (cfg.value ? fieldsForKind(cfg.value, d.kind) : []))

/* Beschreibung: Vorlage der Art bzw. des Presets ersetzen, solange niemand etwas geändert hat */
const untouched = () => {
  const b = d.body.trim()
  return !b || b === tplOf(d.kind).trim() || (cfg.value?.presets ?? []).some(p => p.body && b === p.body.trim())
}
watch(() => d.kind, (k, old) => {
  const keep = !untouched() && d.body.trim() !== tplOf(old).trim()
  if (!keep) d.body = tplOf(k)
})
watch(presets, (list) => {
  if (d.preset && !list.some(p => p.id === d.preset)) d.preset = ''
})
function pickPreset(id: string) {
  const wasUntouched = untouched()
  d.preset = id
  const p = chosen.value
  if (p?.priority) d.priority = p.priority
  if (wasUntouched) d.body = p?.body || tplOf(d.kind)
}
function toggleLabel(l: string) {
  d.labels = d.labels.includes(l) ? d.labels.filter(x => x !== l) : [...d.labels, l]
}

/* Werte der weiteren Felder je Feld-ID */
const vals = reactive<Record<string, string>>({})
const multi = reactive<Record<string, string[]>>({})
const flag = reactive<Record<string, boolean>>({})
function toggleMulti(id: string, o: string, on: boolean) {
  const cur = multi[id] ?? []
  multi[id] = on ? [...cur, o] : cur.filter(x => x !== o)
}
function fieldValue(f: TicketField): TicketFieldValue | null {
  if (f.type === 'multi') return multi[f.id]?.length ? f.options.filter(o => multi[f.id]!.includes(o)) : null
  if (f.type === 'bool') return flag[f.id] ? true : null
  const v = String(vals[f.id] ?? '').trim()
  if (!v) return null
  if (f.type === 'number' || f.type === 'person') return Number(v.replace(',', '.'))
  return v
}
/* Auswahl: Optionen bzw. Superuser (Wert als Text, beim Senden Zahl) */
const choices = (f: TicketField) => (f.type === 'person' ? sus.value.map(su => ({ value: String(su.id), label: su.name })) : f.options.map(o => ({ value: o, label: o })))
/* Platzhalter für Links (als Konstante: ein „//“ im Template-Ausdruck verwirrt vue-tsc) */
const LINK_HINT = 'https://…'
const inputType = (t: TicketField['type']) => (t === 'number' ? 'number' : t === 'date' ? 'date' : t === 'link' ? 'url' : 'text')

const busy = ref(false)
const uploading = computed(() => d.files.some(f => !f.id && !f.error))
const ready = computed(() => d.title.trim().length >= 3 && !!d.body.trim() && !uploading.value && !busy.value)
const dirty = computed(() => !!d.title.trim() || !untouched() || d.files.length > 0)

async function save() {
  if (!ready.value) return
  const miss = fields.value.filter(f => f.required && fieldValue(f) === null).map(f => f.name)
  if (miss.length) {
    toast.add({ title: `Pflichtfeld fehlt: ${miss.join(', ')}`, color: 'error' })
    return
  }
  const values: Record<string, TicketFieldValue> = {}
  for (const f of fields.value) {
    const v = fieldValue(f)
    if (v !== null) values[f.id] = v
  }
  const pts = String(d.points).trim()
  busy.value = true
  try {
    const r = await $fetch<{ id: number, key: string }>('/api/admin/wishes', {
      method: 'POST',
      body: {
        kind: d.kind, title: d.title, body: d.body, status: d.status, priority: d.priority, assigneeIds: d.assigneeIds,
        fileIds: d.files.filter(f => f.id).map(f => f.id),
        component: sysOn('component') && d.component ? d.component : null,
        labels: sysOn('labels') ? d.labels : [],
        epicId: sysOn('epic') && d.epicId ? d.epicId : null,
        releaseId: sysOn('release') && d.releaseId ? d.releaseId : null,
        dueOn: sysOn('due') && d.dueOn ? d.dueOn : null,
        points: sysOn('points') && pts ? Math.round(Number(pts)) : null,
        fields: values,
        presetIds: chosen.value ? [chosen.value.id] : [],
      },
    })
    toast.add({ title: `${r.key} angelegt.`, color: 'success' })
    emit('created', r.key)
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const askClose = ref(false)
function tryClose() {
  if (dirty.value && !askClose.value) askClose.value = true
  else emit('close')
}
defineExpose({ tryClose })
</script>

<template>
  <div
    class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
    @click.self="tryClose"
  >
    <form
      class="flex w-[min(720px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Neues Ticket"
      data-testid="wish-create-dialog"
      @submit.prevent="save"
    >
      <div class="flex items-center gap-3">
        <EuLabel>NEUES TICKET</EuLabel>
        <span class="flex-1" />
        <EuButton
          size="s"
          aria-label="Schließen"
          @click="tryClose"
        >
          Schließen ✕
        </EuButton>
      </div>
      <EuNotice
        v-if="askClose"
        variant="warn"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="flex-1">Entwurf verwerfen?</span>
          <EuButton
            size="s"
            @click="askClose = false"
          >
            Weiter schreiben
          </EuButton>
          <EuButton
            size="s"
            variant="danger"
            @click="emit('close')"
          >
            Verwerfen
          </EuButton>
        </div>
      </EuNotice>

      <div
        class="grid grid-cols-1 gap-2 sm:grid-cols-3"
        role="radiogroup"
        aria-label="Art"
      >
        <button
          v-for="k in WISH_KIND_OPTIONS"
          :key="k.key"
          type="button"
          role="radio"
          :aria-checked="d.kind === k.key"
          class="flex cursor-pointer items-center gap-2 rounded-md border bg-bg px-3.5 py-2.5 text-left font-sans text-[14px] font-semibold text-ink"
          :class="d.kind === k.key ? 'border-accent shadow-[inset_0_0_0_1px_var(--accent)]' : 'border-line-control hover:border-line-strong'"
          :data-testid="`wish-create-kind-${k.key}`"
          @click="d.kind = k.key"
        >
          {{ k.label }}<span
            class="ml-auto font-mono text-[10px]"
            :class="wishKeyClass(k.key)"
          >{{ WISH_KIND_PREFIX[k.key] }}</span>
        </button>
      </div>
      <div
        v-if="presets.length"
        class="flex flex-col gap-1.5 text-[13px] text-ink-muted"
      >
        <span>Preset</span>
        <div
          class="flex flex-wrap gap-1.5"
          role="radiogroup"
          aria-label="Preset"
        >
          <EuButton
            size="s"
            role="radio"
            :aria-checked="!d.preset"
            :variant="!d.preset ? 'primary' : 'secondary'"
            data-testid="wish-create-preset-none"
            @click="pickPreset('')"
          >
            keins
          </EuButton>
          <EuButton
            v-for="p in presets"
            :key="p.id"
            size="s"
            role="radio"
            :aria-checked="d.preset === p.id"
            :variant="d.preset === p.id ? 'primary' : 'secondary'"
            :data-testid="`wish-create-preset-${p.id}`"
            @click="pickPreset(p.id)"
          >
            {{ p.name }} <span class="font-mono text-[10px] opacity-70">{{ p.items.length }}</span>
          </EuButton>
        </div>
        <p
          v-if="chosen"
          class="m-0 text-[12px] text-ink-dim"
          data-testid="wish-create-preset-preview"
        >
          Checkliste: {{ chosen.items.map(it => it.t + (it.req ? ' *' : '')).join(' · ') }}{{ chosen.note ? ` (${chosen.note})` : '' }}
        </p>
        <p
          v-if="autoProgress"
          class="m-0 text-[12px] text-ink-dim"
        >
          „{{ autoProgress.name }}“ kommt automatisch beim Wechsel nach „In Arbeit“.
        </p>
        <p
          v-if="autoCreate.length"
          class="m-0 text-[12px] text-ink-dim"
        >
          Beim Anlegen kommt automatisch dazu: {{ autoCreate.map(p => `„${p.name}“`).join(', ') }}.
        </p>
      </div>
      <EuField label="Titel">
        <EuInput
          v-model="d.title"
          required
          minlength="3"
          maxlength="160"
          :placeholder="d.kind === 'bug' ? 'z. B. Slot lässt sich nicht tauschen' : 'Kurz zusammengefasst'"
          data-testid="wish-create-title"
        />
      </EuField>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
        <EuField
          v-if="sysOn('component') && cfg"
          label="Komponente"
          size="s"
        >
          <EuInput
            v-model="d.component"
            as="select"
            size="s"
            data-testid="wish-create-component"
          >
            <option value="">
              keine
            </option>
            <option
              v-for="c in cfg.components"
              :key="c.id"
              :value="c.id"
            >
              {{ c.name }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          label="Stand"
          size="s"
        >
          <EuInput
            v-model="d.status"
            as="select"
            size="s"
            data-testid="wish-create-status"
          >
            <option
              v-for="st in START"
              :key="st"
              :value="st"
            >
              {{ WISH_STATUS_LABEL[st] }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          label="Priorität"
          size="s"
        >
          <EuInput
            v-model="d.priority"
            as="select"
            size="s"
            data-testid="wish-create-priority"
          >
            <option
              v-for="p in WISH_PRIORITIES"
              :key="p"
              :value="p"
            >
              {{ WISH_PRIORITY_LABEL[p] }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          v-if="sysOn('epic')"
          label="Epic"
          size="s"
        >
          <EuInput
            v-model="d.epicId"
            as="select"
            size="s"
            data-testid="wish-create-epic"
          >
            <option value="">
              keins
            </option>
            <option
              v-for="e in epics"
              :key="e.id"
              :value="e.id"
            >
              {{ e.key }} · {{ e.title }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          v-if="sysOn('release')"
          label="Release"
          size="s"
        >
          <EuInput
            v-model="d.releaseId"
            as="select"
            size="s"
            data-testid="wish-create-release"
          >
            <option value="">
              Backlog
            </option>
            <option
              v-for="r in releases"
              :key="r.id"
              :value="r.id"
            >
              {{ r.name }}{{ r.state === 'next' ? ' (nächstes Update)' : '' }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          v-if="sysOn('due')"
          label="Fällig"
          size="s"
        >
          <EuInput
            v-model="d.dueOn"
            type="date"
            size="s"
            data-testid="wish-create-due"
          />
        </EuField>
        <EuField
          v-if="sysOn('points')"
          label="Schätzung (Punkte)"
          size="s"
        >
          <EuInput
            v-model="d.points"
            type="number"
            min="0"
            max="999"
            step="1"
            size="s"
            data-testid="wish-create-points"
          />
        </EuField>
      </div>
      <div
        v-if="sysOn('labels') && cfg?.labels.length"
        class="flex flex-col gap-1.5 text-[13px] text-ink-muted"
      >
        <span>Labels</span>
        <div
          class="flex flex-wrap gap-1.5"
          data-testid="wish-create-labels"
        >
          <button
            v-for="l in cfg.labels"
            :key="l"
            type="button"
            class="cursor-pointer rounded-xs border px-2 py-0.5 font-mono text-[11px]"
            :class="d.labels.includes(l) ? 'border-accent bg-accent-soft text-accent-text' : 'border-line-strong text-ink-muted hover:text-ink'"
            :aria-pressed="d.labels.includes(l)"
            @click="toggleLabel(l)"
          >
            #{{ l }}
          </button>
        </div>
      </div>
      <EuField label="Beschreibung">
        <EuInput
          v-model="d.body"
          as="textarea"
          rows="6"
          required
          maxlength="5000"
          :placeholder="d.kind === 'bug' ? 'Was passiert, wie lässt es sich nachstellen, was wäre richtig?' : 'Worum geht es, was soll am Ende gehen?'"
          data-testid="wish-create-body"
        />
      </EuField>
      <div
        v-if="fields.length"
        class="flex flex-col gap-2"
      >
        <EuLabel>WEITERE FELDER</EuLabel>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <template
            v-for="f in fields"
            :key="f.id"
          >
            <fieldset
              v-if="f.type === 'multi'"
              class="m-0 flex flex-col gap-1 border-0 p-0 text-[12px] text-ink-muted"
              :data-testid="`wish-create-field-${f.id}`"
            >
              <legend class="mb-1 flex items-center gap-1.5 p-0">
                {{ f.name }}{{ f.required ? ' *' : '' }}<EuGlyph
                  v-if="f.member !== 'none'"
                  name="eye"
                  class="text-accent-text"
                  :title="TICKET_VISIBILITY_LABEL[f.member]"
                /><span
                  v-if="f.member !== 'none'"
                  class="sr-only"
                >({{ TICKET_VISIBILITY_LABEL[f.member] }})</span>
              </legend>
              <div class="flex flex-wrap gap-x-3 gap-y-1.5">
                <label
                  v-for="o in f.options"
                  :key="o"
                  class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-soft"
                >
                  <EuCheck
                    class="size-4"
                    :checked="(multi[f.id] ?? []).includes(o)"
                    @change="toggleMulti(f.id, o, ($event.target as HTMLInputElement).checked)"
                  />
                  {{ o }}
                </label>
              </div>
              <span
                v-if="f.help"
                class="text-[12px] text-ink-dim"
              >{{ f.help }}</span>
            </fieldset>
            <div
              v-else-if="f.type === 'bool'"
              class="flex flex-col justify-end gap-1"
              :data-testid="`wish-create-field-${f.id}`"
            >
              <EuCheckLabel v-model="flag[f.id]">
                {{ f.name }}{{ f.required ? ' *' : '' }}<EuGlyph
                  v-if="f.member !== 'none'"
                  name="eye"
                  class="text-accent-text"
                  :title="TICKET_VISIBILITY_LABEL[f.member]"
                /><span
                  v-if="f.member !== 'none'"
                  class="sr-only"
                >({{ TICKET_VISIBILITY_LABEL[f.member] }})</span>
              </EuCheckLabel>
              <span
                v-if="f.help"
                class="text-[12px] text-ink-dim"
              >{{ f.help }}</span>
            </div>
            <EuField
              v-else
              size="s"
              :hint="f.help"
              :class="f.type === 'long' ? 'sm:col-span-2' : ''"
              :data-testid="`wish-create-field-${f.id}`"
            >
              <template #label>
                <span class="flex items-center gap-1.5">{{ f.name }}{{ f.required ? ' *' : '' }}<EuGlyph
                  v-if="f.member !== 'none'"
                  name="eye"
                  class="text-accent-text"
                  :title="TICKET_VISIBILITY_LABEL[f.member]"
                /><span
                  v-if="f.member !== 'none'"
                  class="sr-only"
                >({{ TICKET_VISIBILITY_LABEL[f.member] }})</span></span>
              </template>
              <EuInput
                v-if="f.type === 'select' || f.type === 'person'"
                v-model="vals[f.id]"
                as="select"
                size="s"
              >
                <option value="">
                  {{ f.type === 'person' ? 'niemand' : 'bitte wählen' }}
                </option>
                <option
                  v-for="o in choices(f)"
                  :key="o.value"
                  :value="o.value"
                >
                  {{ o.label }}
                </option>
              </EuInput>
              <EuInput
                v-else-if="f.type === 'long'"
                v-model="vals[f.id]"
                as="textarea"
                rows="3"
                maxlength="2000"
              />
              <EuInput
                v-else
                v-model="vals[f.id]"
                size="s"
                :type="inputType(f.type)"
                :maxlength="f.type === 'text' ? 300 : f.type === 'link' ? 500 : undefined"
                :step="f.type === 'number' ? 'any' : undefined"
                :placeholder="f.type === 'link' ? LINK_HINT : undefined"
              />
            </EuField>
          </template>
        </div>
        <p class="m-0 flex items-center gap-1.5 text-[12px] text-ink-dim">
          <EuGlyph
            name="eye"
            class="text-accent-text"
          /> = die einreichende Person sieht den Wert unter „Feedback & Wünsche“.
        </p>
      </div>
      <EuField
        label="Zuständig"
        size="s"
      >
        <WishAssignees
          v-model="d.assigneeIds"
          :superusers="sus"
          :my-id="myId"
          testid="wish-create-assignee"
        />
      </EuField>
      <div class="flex flex-col gap-1.5">
        <span class="text-[13px] text-ink-muted">Dateien (optional)</span>
        <WishFilePicker
          v-model="d.files"
          hint="Screenshot hierher ziehen, mit Strg+V einfügen oder"
        />
      </div>
      <p class="m-0 text-[12px] text-ink-muted">
        <template v-if="sysOn('component')">
          Komponente mit Standard-Zuständigen trägt diese ein (Regel).
        </template>
        Anlegende = Einreichende, keine Nachricht. Du siehst das Ticket auch unter „Feedback & Wünsche“.
      </p>
      <div class="flex justify-end gap-2">
        <EuButton @click="tryClose">
          Abbrechen
        </EuButton>
        <EuButton
          type="submit"
          variant="primary"
          :disabled="!ready"
          data-testid="wish-create-submit"
        >
          {{ uploading ? 'Lädt hoch …' : 'Ticket anlegen' }}
        </EuButton>
      </div>
    </form>
  </div>
</template>

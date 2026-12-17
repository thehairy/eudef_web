<script setup lang="ts">
/*
 * Feedback & Wünsche zum Portal: Jedes Mitglied reicht einen Wunsch (WUN), einen Fehler (BUG) oder Feedback (FED)
 * ein, auch mit Dateien (Knopf „Feedback“ im Seitenkopf, merkt sich die Seite, von der man kam), und sieht die eigenen
 * Tickets mit Stand, Verlauf und Dateien, ohne Interna; die Liste zeigt erst nur offene Tickets (Filter Offen/Erledigt/Alle
 * oder ein einzelner Stand, nicht gespeichert), mit Suche und 10 Tickets je Seite. Fehler (BUG) bringen Browser und Bildschirmgröße mit. Offene Tickets lassen sich ergänzen (Nachfrage).
 * Felder mit „Person füllt aus“, Vorlagen und „Welcher Bereich?“ kommen aus der Ticket-Konfiguration (09 Tickets).
 * Alle Tickets sehen nur Superuser im Ticket-Board (Entwicklerportal › 09 Tickets).
 */
import { deviceGuess, fmtBytes, type TicketFieldType, type TicketFieldValue } from '@eudef/domain'
import { collectClient } from '~/utils/client-info'
import { apiError, fmtWhen } from '~/utils/format'
import {
  type StagedFile, WISH_KIND_OPTIONS, WISH_KIND_PREFIX, WISH_STATUS_LABEL, WISH_STATUSES, type WishKind, type WishStatus, wishKeyClass, wishStatusVariant,
} from '~/utils/wishes'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Feedback & Wünsche · EUDEF', robots: 'noindex' })

interface MyWish {
  id: number
  key: string
  formerKey: string | null
  kind: WishKind
  title: string
  body: string
  page: string | null
  status: WishStatus
  createdAt: string
  statusChangedAt: string | null
  canReply: boolean
  /** Rückfrage: das Team wartet auf deine Antwort */
  waiting?: boolean
  ship: 'live' | 'ready' | null
  /** was die Person zusätzlich sieht: Bereich, sichtbare Felder, „Kommt mit“ */
  facts: { label: string, value: string }[]
  entries: { id: number, type: 'comment' | 'event', body: string, createdAt: string, editedAt: string | null, by: string, mine: boolean }[]
  files: { id: number, name: string, mime: string, bytes: number, mine: boolean }[]
}
interface FormField { id: string, name: string, type: TicketFieldType, options: string[], required: boolean, help: string }
interface WishForm {
  fields: Record<WishKind, FormField[]>
  templates: Record<WishKind, string>
  components: { id: string, name: string }[]
}

const route = useRoute()
const toast = useToast()
/** eigene Nachfrage, die gerade bearbeitet wird */
const editingEntry = ref<number | null>(null)
const { data, refresh } = await useFetch<{ wishes: MyWish[], next: Record<WishKind, string>, form: WishForm }>('/api/wishes')

const from = computed(() => {
  const v = typeof route.query.von === 'string' ? route.query.von : ''
  return /^\/(?:portal|entwickler)(?:[/?#]|$)/.test(v) && !v.startsWith('/portal/feedback') ? v : ''
})
const tplOf = (k: WishKind) => data.value?.form?.templates[k] ?? ''
const draft = reactive({ kind: 'wish' as WishKind, title: '', body: tplOf('wish'), withPage: true, files: [] as StagedFile[], component: '' })
const sending = ref(false)
const uploading = computed(() => draft.files.some(f => !f.id && !f.error))

/* Felder aus der Konfiguration: Werte je Feld-ID (bleiben beim Wechsel der Art erhalten, gesendet werden nur die der Art) */
const fields = computed(() => data.value?.form?.fields[draft.kind] ?? [])
const components = computed(() => data.value?.form?.components ?? [])
const text = reactive<Record<string, string>>({})
const multi = reactive<Record<string, string[]>>({})
const flag = reactive<Record<string, boolean>>({})
function toggleMulti(id: string, o: string, on: boolean) {
  const cur = multi[id] ?? []
  multi[id] = on ? [...cur, o] : cur.filter(x => x !== o)
}
function fieldValue(f: FormField): TicketFieldValue | null {
  if (f.type === 'multi') return multi[f.id]?.length ? [...multi[f.id]!] : null
  if (f.type === 'bool') return flag[f.id] ? true : null
  const v = (text[f.id] ?? '').trim()
  if (!v) return null
  if (f.type === 'number') return Number(v.replace(',', '.'))
  return v
}
/* Platzhalter für Links (als Konstante: ein „//“ im Template-Ausdruck verwirrt vue-tsc) */
const LINK_HINT = 'https://…'
const inputType = (t: TicketFieldType) => (t === 'number' ? 'number' : t === 'date' ? 'date' : t === 'link' ? 'url' : 'text')

/* Gerät aus dem Browser vorbelegen (nur bei Fehlern, nur wenn leer) */
function prefillDevice() {
  if (draft.kind !== 'bug') return
  const f = fields.value.find(x => x.id === 'device')
  if (!f || (text[f.id] ?? '').trim()) return
  const g = deviceGuess(collectClient())
  if (g && (f.type !== 'select' || f.options.includes(g))) text[f.id] = g
}
onMounted(prefillDevice)

/* Vorlage der Beschreibung: ersetzen, solange die Person nichts geändert hat */
watch(() => draft.kind, (k, old) => {
  if (!draft.body.trim() || draft.body === tplOf(old)) draft.body = tplOf(k)
  prefillDevice()
})

const problem = ref('')
function check(): string {
  const tpl = tplOf(draft.kind)
  if (tpl && draft.body.trim() === tpl.trim()) return 'Bitte die Beschreibung ausfüllen (die Vorlage ist noch unverändert).'
  const miss = fields.value.filter(f => f.required && fieldValue(f) === null).map(f => f.name)
  return miss.length ? `Bitte noch ausfüllen: ${miss.join(', ')}.` : ''
}

async function submit() {
  problem.value = check()
  if (problem.value) return
  sending.value = true
  try {
    const values: Record<string, TicketFieldValue> = {}
    for (const f of fields.value) {
      const v = fieldValue(f)
      if (v !== null) values[f.id] = v
    }
    const r = await $fetch<{ id: number, key: string }>('/api/wishes', {
      method: 'POST',
      body: {
        kind: draft.kind, title: draft.title, body: draft.body, page: draft.withPage ? from.value : '', fileIds: draft.files.filter(f => f.id).map(f => f.id),
        client: draft.kind === 'bug' ? collectClient() : null, fields: values, component: components.value.length && draft.component ? draft.component : null,
      },
    })
    toast.add({ title: `Danke! Dein Ticket ${r.key} ist angekommen.`, color: 'success' })
    draft.title = ''
    draft.body = tplOf(draft.kind)
    draft.files = []
    draft.component = ''
    for (const f of fields.value) {
      delete text[f.id]
      delete multi[f.id]
      delete flag[f.id]
    }
    prefillDevice()
    await refresh()
    openId.value = r.id
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    sending.value = false
  }
}
watch([() => draft.kind, () => draft.body, text, multi, flag], () => {
  if (problem.value) problem.value = check()
})

/* Filter „Meine Tickets“: Standard nur offene, nicht gespeichert */
type ListFilter = 'open' | 'closed' | 'all' | WishStatus
const listFilter = ref<ListFilter>('open')
const isClosed = (w: MyWish) => w.status === 'done' || w.status === 'declined'
const matches = (w: MyWish, f: ListFilter) => (f === 'all' ? true : f === 'open' ? !isClosed(w) : f === 'closed' ? isClosed(w) : w.status === f)
const myWishes = computed(() => data.value?.wishes ?? [])
const filterCount = (f: ListFilter) => myWishes.value.filter(w => matches(w, f)).length
const listSearch = ref('')
const hit = (w: MyWish, q: string) => !q || [w.key, w.formerKey ?? '', w.title].some(x => x.toLowerCase().includes(q))
const shownWishes = computed(() => {
  const q = listSearch.value.trim().toLowerCase()
  return myWishes.value.filter(w => matches(w, listFilter.value) && hit(w, q))
})
const PAGE_SIZE = 10
const page = ref(1)
const pages = computed(() => Math.max(1, Math.ceil(shownWishes.value.length / PAGE_SIZE)))
const pageWishes = computed(() => shownWishes.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))
watch([listFilter, listSearch], () => (page.value = 1))
watch(pages, n => page.value > n && (page.value = n))
const MAIN_FILTERS: { key: ListFilter, label: string }[] = [{ key: 'open', label: 'Offen' }, { key: 'closed', label: 'Erledigt' }, { key: 'all', label: 'Alle' }]
/** einzelne Stände, nur die, die bei mir vorkommen */
const statusFilters = computed(() => WISH_STATUSES.filter(st => filterCount(st) > 0))

/* Aufgeklapptes Ticket; Sprung aus einer Benachrichtigung (#BUG-7, alt: #w12) */
const openId = ref<number | null>(null)
function fromHash() {
  const h = decodeURIComponent(route.hash.replace(/^#/, '')).toUpperCase()
  if (!h) return
  const w = data.value?.wishes.find(x => x.key === h || x.formerKey === h || `W${x.id}` === h)
  if (!w) return
  if (!matches(w, listFilter.value)) listFilter.value = 'all'
  if (!hit(w, listSearch.value.trim().toLowerCase())) listSearch.value = ''
  nextTick(() => {
    page.value = Math.floor(shownWishes.value.indexOf(w) / PAGE_SIZE) + 1
  })
  openId.value = w.id
  nextTick(() => document.getElementById(w.key)?.scrollIntoView({ block: 'start' }))
}
onMounted(fromHash)
watch(() => route.hash, fromHash)

const FLOW: WishStatus[] = ['new', 'planned', 'progress', 'done']
const stepState = (w: MyWish, st: WishStatus) => {
  const i = FLOW.indexOf(w.status)
  const j = FLOW.indexOf(st)
  return j === i ? 'now' : i >= 0 && j < i ? 'past' : 'future'
}

/* Nachfragen */
const replies = reactive<Record<number, { body: string, files: StagedFile[], busy: boolean }>>({})
const reply = (id: number) => (replies[id] ??= { body: '', files: [], busy: false })
async function sendReply(w: MyWish) {
  const r = reply(w.id)
  r.busy = true
  try {
    await $fetch(`/api/wishes/${w.id}/reply`, { method: 'POST', body: { body: r.body, fileIds: r.files.filter(f => f.id).map(f => f.id) } })
    r.body = ''
    r.files = []
    toast.add({ title: 'Nachricht ist im Ticket.', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    r.busy = false
  }
}
const fileUrl = (id: number) => `/api/wishes/files/${id}`
</script>

<template>
  <PortalPage
    title="Feedback & Wünsche"
    crumb="Feedback"
  >
    <div class="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
      <EuCard label="NEUER EINTRAG">
        <template #aside>
          <span
            v-if="data?.next"
            class="font-mono text-[12px] font-medium"
            :class="wishKeyClass(draft.kind)"
            data-testid="wish-next-key"
          >wird {{ data.next[draft.kind] }}</span>
        </template>
        <form
          class="flex flex-col gap-4 px-5 py-4"
          data-testid="wish-form"
          @submit.prevent="submit"
        >
          <p class="m-0 text-[14px] text-ink-soft">
            Dir fehlt etwas im Portal, etwas klemmt oder du hast eine Idee? Schreib es hier rein. Jeder Eintrag bekommt
            eine Nummer und landet direkt bei den Superusern; du siehst rechts, was daraus geworden ist.
          </p>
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
              :aria-checked="draft.kind === k.key"
              class="flex cursor-pointer flex-col items-start gap-0.5 rounded-md border bg-bg px-3.5 py-3 text-left font-sans text-ink"
              :class="draft.kind === k.key ? 'border-accent shadow-[inset_0_0_0_1px_var(--accent)]' : 'border-line-control hover:border-line-strong'"
              :data-testid="`wish-kind-${k.key}`"
              @click="draft.kind = k.key"
            >
              <span class="flex w-full items-center gap-2 text-[14px] font-semibold">{{ k.label }}<span
                class="ml-auto font-mono text-[10px]"
                :class="wishKeyClass(k.key)"
              >{{ WISH_KIND_PREFIX[k.key] }}</span></span>
              <span class="text-[12px] text-ink-muted">{{ k.hint }}</span>
            </button>
          </div>
          <EuField label="Titel">
            <EuInput
              v-model="draft.title"
              required
              minlength="3"
              maxlength="160"
              :placeholder="draft.kind === 'bug' ? 'z. B. Slot lässt sich nicht tauschen' : draft.kind === 'wish' ? 'z. B. Kalenderansicht für Missionen' : 'Kurz zusammengefasst'"
              data-testid="wish-title"
            />
          </EuField>
          <EuField
            v-if="components.length"
            data-testid="wish-component"
          >
            <template #label>
              <span>Welcher Bereich? <span class="text-ink-dim">(optional)</span></span>
            </template>
            <EuInput
              v-model="draft.component"
              as="select"
            >
              <option value="">
                Weiß ich nicht
              </option>
              <option
                v-for="c in components"
                :key="c.id"
                :value="c.id"
              >
                {{ c.name }}
              </option>
            </EuInput>
          </EuField>
          <template
            v-for="f in fields"
            :key="f.id"
          >
            <!-- Auswahl: bis 5 Optionen als Knöpfe, sonst Liste; Mehrfachauswahl als Haken -->
            <fieldset
              v-if="(f.type === 'select' && f.options.length <= 5) || f.type === 'multi'"
              class="m-0 flex flex-col gap-1.5 border-0 p-0 text-[13px] text-ink-muted"
              :data-testid="`wish-field-${f.id}`"
            >
              <legend class="mb-1.5 p-0">
                {{ f.name }}<span
                  v-if="f.required"
                  class="text-danger-text"
                > *</span>
              </legend>
              <div class="flex flex-wrap gap-x-4 gap-y-2">
                <label
                  v-for="o in f.options"
                  :key="o"
                  class="inline-flex cursor-pointer items-center gap-2 text-[14px] text-ink-soft"
                >
                  <input
                    v-if="f.type === 'select'"
                    v-model="text[f.id]"
                    type="radio"
                    class="m-0 size-4 cursor-pointer [accent-color:var(--accent)]"
                    :name="`wish-field-${f.id}`"
                    :value="o"
                  >
                  <EuCheck
                    v-else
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
              class="flex flex-col gap-1"
              :data-testid="`wish-field-${f.id}`"
            >
              <EuCheckLabel v-model="flag[f.id]">
                {{ f.name }}<span
                  v-if="f.required"
                  class="text-danger-text"
                > *</span>
              </EuCheckLabel>
              <span
                v-if="f.help"
                class="text-[12px] text-ink-dim"
              >{{ f.help }}</span>
            </div>
            <EuField
              v-else
              :hint="f.help"
              :data-testid="`wish-field-${f.id}`"
            >
              <template #label>
                <span>{{ f.name }}<span
                  v-if="f.required"
                  class="text-danger-text"
                > *</span></span>
              </template>
              <EuInput
                v-if="f.type === 'select'"
                v-model="text[f.id]"
                as="select"
              >
                <option value="">
                  bitte wählen
                </option>
                <option
                  v-for="o in f.options"
                  :key="o"
                  :value="o"
                >
                  {{ o }}
                </option>
              </EuInput>
              <EuInput
                v-else-if="f.type === 'long'"
                v-model="text[f.id]"
                as="textarea"
                rows="3"
                maxlength="2000"
              />
              <EuInput
                v-else
                v-model="text[f.id]"
                :type="inputType(f.type)"
                :maxlength="f.type === 'text' ? 300 : f.type === 'link' ? 500 : undefined"
                :step="f.type === 'number' ? 'any' : undefined"
                :placeholder="f.type === 'link' ? LINK_HINT : undefined"
              />
            </EuField>
          </template>
          <EuField
            label="Beschreibung"
            :hint="draft.kind === 'bug' ? 'Was hast du gemacht, was ist passiert, was hättest du erwartet? Ein Screenshot hilft sehr.' : 'Je genauer, desto leichter lässt es sich umsetzen.'"
          >
            <EuInput
              v-model="draft.body"
              as="textarea"
              rows="7"
              required
              maxlength="5000"
              data-testid="wish-body"
            />
          </EuField>
          <div class="flex flex-col gap-1.5">
            <span class="text-[13px] text-ink-muted">Dateien (optional)</span>
            <WishFilePicker
              v-model="draft.files"
              :hint="draft.kind === 'bug' ? 'Screenshot hierher ziehen, mit Strg+V einfügen oder' : ''"
            />
          </div>
          <EuCheckLabel
            v-if="from"
            v-model="draft.withPage"
          >
            Seite mitschicken: <span class="font-mono text-[12px] text-ink-muted">{{ from }}</span>
          </EuCheckLabel>
          <p
            v-if="draft.kind === 'bug'"
            class="m-0 text-[12px] text-ink-muted"
            data-testid="wish-client-hint"
          >
            Bei Fehlern schicken wir Browser, Betriebssystem und Bildschirmgröße mit, damit wir ihn nachstellen können.
          </p>
          <EuNotice
            v-if="problem"
            variant="warn"
            data-testid="wish-problem"
          >
            {{ problem }}
          </EuNotice>
          <div class="flex justify-end">
            <EuButton
              type="submit"
              variant="primary"
              :disabled="sending || uploading || draft.title.trim().length < 3 || !draft.body.trim()"
              data-testid="wish-submit"
            >
              {{ uploading ? 'Lädt hoch …' : 'Absenden' }}
            </EuButton>
          </div>
        </form>
      </EuCard>

      <EuCard label="MEINE TICKETS">
        <template #aside>
          <span class="font-mono text-[11px] text-ink-dim">{{ data?.wishes.length ?? 0 }}</span>
        </template>
        <div
          v-if="myWishes.length"
          class="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3"
          data-testid="my-wish-filter"
        >
          <div
            class="inline-flex flex-wrap overflow-hidden rounded-sm border border-line-control"
            role="group"
            aria-label="Tickets filtern"
          >
            <button
              v-for="f in MAIN_FILTERS"
              :key="f.key"
              type="button"
              class="min-h-8 px-2.5 text-[12px] font-semibold"
              :class="listFilter === f.key ? 'bg-surface-300 text-ink' : 'text-ink-muted'"
              :aria-pressed="listFilter === f.key"
              :data-testid="`my-wish-filter-${f.key}`"
              @click="listFilter = f.key"
            >
              {{ f.label }} <span class="font-mono font-normal text-ink-dim">{{ filterCount(f.key) }}</span>
            </button>
          </div>
          <div
            class="inline-flex flex-wrap overflow-hidden rounded-sm border border-line-control"
            role="group"
            aria-label="Nach Stand filtern"
          >
            <button
              v-for="st in statusFilters"
              :key="st"
              type="button"
              class="min-h-8 px-2.5 text-[12px] font-semibold"
              :class="listFilter === st ? 'bg-surface-300 text-ink' : 'text-ink-muted'"
              :aria-pressed="listFilter === st"
              :data-testid="`my-wish-filter-${st}`"
              @click="listFilter = st"
            >
              {{ WISH_STATUS_LABEL[st] }} <span class="font-mono font-normal text-ink-dim">{{ filterCount(st) }}</span>
            </button>
          </div>
          <EuInput
            v-model="listSearch"
            size="s"
            type="search"
            placeholder="Suchen: Titel oder WUN-12"
            aria-label="Meine Tickets durchsuchen"
            class="min-w-0 flex-[1_1_180px]"
            data-testid="my-wish-search"
          />
        </div>
        <p
          v-if="!myWishes.length"
          class="m-0 px-5 py-6 text-[14px] text-ink-muted"
        >
          Du hast noch nichts eingereicht.
        </p>
        <p
          v-else-if="!shownWishes.length"
          class="m-0 px-5 py-6 text-[14px] text-ink-muted"
          data-testid="my-wish-none"
        >
          {{ listFilter === 'open' ? 'Keine offenen Tickets. Erledigte findest du unter „Erledigt“.' : 'Keine Tickets in dieser Auswahl.' }}
        </p>
        <ol
          v-else
          class="m-0 flex list-none flex-col p-0"
        >
          <li
            v-for="w in pageWishes"
            :id="w.key"
            :key="w.id"
            class="scroll-mt-4 border-b border-line last:border-b-0"
            data-testid="my-wish"
          >
            <button
              type="button"
              class="flex w-full flex-wrap items-center gap-2.5 px-5 py-3.5 text-left"
              :aria-expanded="openId === w.id"
              @click="openId = openId === w.id ? null : w.id"
            >
              <span
                class="font-mono text-[13px] font-medium"
                :class="wishKeyClass(w.kind)"
                data-testid="my-wish-key"
              >{{ w.key }}</span>
              <span class="min-w-0 flex-[1_1_200px] text-[15px] font-semibold">{{ w.title }}</span>
              <EuChip
                v-if="w.waiting"
                size="s"
                variant="gold"
                data-testid="my-wish-waiting"
              >
                WARTET AUF DEINE ANTWORT
              </EuChip>
              <EuChip
                v-else
                size="s"
                :variant="wishStatusVariant(w.status)"
                data-testid="my-wish-status"
              >
                {{ WISH_STATUS_LABEL[w.status] }}
              </EuChip>
              <span
                v-if="w.facts?.length"
                class="basis-full text-[12px] text-ink-muted"
                data-testid="my-wish-facts"
              >
                <template
                  v-for="(x, i) in w.facts"
                  :key="x.label"
                >{{ i ? ' · ' : '' }}{{ x.label }}: <b class="font-medium text-ink-soft">{{ x.value }}</b></template>
              </span>
            </button>
            <div
              v-if="openId === w.id"
              class="flex flex-col gap-3 px-5 pb-4"
            >
              <p
                v-if="w.formerKey"
                class="m-0 text-[12px] text-ink-dim"
              >
                Früher {{ w.formerKey }}
              </p>
              <ol
                v-if="w.status !== 'declined'"
                class="m-0 flex list-none flex-wrap p-0"
                aria-label="Fortschritt"
              >
                <li
                  v-for="st in FLOW"
                  :key="st"
                  class="border border-line-strong px-2.5 py-1.5 font-mono text-[11px]"
                  :class="stepState(w, st) === 'now' ? 'bg-accent-soft text-ink' : stepState(w, st) === 'past' ? 'text-ink' : 'text-ink-dim'"
                  :aria-current="stepState(w, st) === 'now' ? 'step' : undefined"
                >
                  {{ WISH_STATUS_LABEL[st] }}
                </li>
              </ol>
              <p
                v-if="w.ship"
                class="m-0 flex items-center gap-2 rounded-sm border border-line bg-bg px-3 py-2 text-[13px]"
                data-testid="my-wish-ship"
              >
                <span class="flex-1">{{ w.ship === 'live' ? 'Die Umsetzung ist live.' : 'Die Umsetzung ist fertig und kommt mit dem nächsten Update.' }}</span>
                <EuChip
                  size="s"
                  :variant="w.ship === 'live' ? 'free' : 'gold'"
                >
                  {{ w.ship === 'live' ? 'LIVE' : 'FERTIG' }}
                </EuChip>
              </p>
              <p class="m-0 text-[13px] whitespace-pre-line text-ink-muted">
                {{ w.body }}
              </p>
              <ul
                v-if="w.files.length"
                class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2 p-0"
              >
                <li
                  v-for="f in w.files"
                  :key="f.id"
                >
                  <a
                    :href="fileUrl(f.id)"
                    target="_blank"
                    rel="noopener"
                    class="flex flex-col gap-1 rounded-sm border border-line bg-bg p-1.5 text-[12px] text-ink-soft no-underline"
                    data-testid="my-wish-file"
                  >
                    <img
                      v-if="f.mime.startsWith('image/')"
                      :src="fileUrl(f.id)"
                      alt=""
                      loading="lazy"
                      class="h-14 w-full rounded-xs object-cover"
                    >
                    <span
                      v-else
                      class="grid h-14 place-items-center rounded-xs bg-surface-300 font-mono text-[10px] text-ink-dim"
                    >{{ (f.name.split('.').pop() || '').toUpperCase().slice(0, 4) }}</span>
                    <span class="truncate">{{ f.name }}</span>
                    <span class="text-ink-dim">{{ f.mine ? 'von dir' : 'vom Team' }} · {{ fmtBytes(f.bytes) }}</span>
                  </a>
                </li>
              </ul>
              <ol
                v-if="w.entries.length"
                class="m-0 list-none p-0"
              >
                <li
                  v-for="e in w.entries"
                  :key="e.id"
                  class="border-t border-line py-2 text-[14px]"
                  data-testid="my-wish-entry"
                >
                  <p
                    v-if="e.type === 'event'"
                    class="m-0 text-[13px] text-ink-muted"
                  >
                    {{ e.body }} · <span class="font-mono text-[11px]">{{ fmtWhen(e.createdAt) }}</span>
                  </p>
                  <div
                    v-else
                    class="rounded-sm border px-3 py-2"
                    :class="e.mine ? 'border-line bg-surface-100' : 'border-line border-l-2 border-l-accent bg-surface-200'"
                    data-testid="my-wish-reply"
                  >
                    <div class="mb-1 flex items-baseline gap-2 font-mono text-[11px] text-ink-dim">
                      <span class="min-w-0 flex-1">{{ e.by }} · {{ fmtWhen(e.createdAt) }}<span
                        v-if="e.editedAt"
                        :title="`Bearbeitet ${fmtWhen(e.editedAt)}`"
                        data-testid="my-wish-edited"
                      > · bearbeitet</span></span>
                      <button
                        v-if="e.mine && w.canReply && editingEntry !== e.id"
                        type="button"
                        class="shrink-0 font-sans text-[12px] font-semibold text-ink-muted hover:text-ink"
                        aria-label="Nachricht bearbeiten"
                        data-testid="my-wish-edit-open"
                        @click="editingEntry = e.id"
                      >
                        Bearbeiten
                      </button>
                    </div>
                    <WishEntryEdit
                      v-if="editingEntry === e.id"
                      :body="e.body"
                      :url="`/api/wishes/${w.id}/entries/${e.id}`"
                      @saved="editingEntry = null; refresh()"
                      @cancel="editingEntry = null"
                    />
                    <div
                      v-else
                      class="whitespace-pre-line text-ink-soft"
                    >
                      {{ e.body }}
                    </div>
                  </div>
                </li>
              </ol>
              <form
                v-if="w.canReply"
                class="flex flex-col gap-2"
                :class="w.waiting ? 'rounded-sm border border-warn bg-warn-soft p-3' : ''"
                @submit.prevent="sendReply(w)"
              >
                <p
                  v-if="w.waiting"
                  class="m-0 text-[13px] text-ink"
                  data-testid="my-wish-question"
                >
                  <b>Rückfrage an dich.</b> Das Team braucht noch eine Antwort von dir (letzte Nachricht oben). Sobald du antwortest, geht es weiter.
                </p>
                <EuField :label="w.waiting ? 'Deine Antwort' : 'Nachfragen oder ergänzen'">
                  <EuInput
                    v-model="reply(w.id).body"
                    as="textarea"
                    rows="2"
                    maxlength="5000"
                    placeholder="z. B. Passiert auch auf dem Tablet."
                    data-testid="my-wish-reply-body"
                  />
                </EuField>
                <WishFilePicker
                  v-model="reply(w.id).files"
                />
                <div class="flex justify-end">
                  <EuButton
                    type="submit"
                    size="s"
                    variant="primary"
                    :disabled="reply(w.id).busy || reply(w.id).files.some(f => !f.id && !f.error) || (!reply(w.id).body.trim() && !reply(w.id).files.some(f => f.id))"
                    data-testid="my-wish-reply-send"
                  >
                    Antworten
                  </EuButton>
                </div>
              </form>
            </div>
          </li>
        </ol>
        <nav
          v-if="pages > 1"
          class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3"
          aria-label="Seiten"
          data-testid="my-wish-pager"
        >
          <EuButton
            size="s"
            :disabled="page <= 1"
            data-testid="my-wish-prev"
            @click="page--"
          >
            <EuGlyph name="chevron-left" /> Zurück
          </EuButton>
          <span class="flex flex-wrap items-center gap-1">
            <button
              v-for="n in pages"
              :key="n"
              type="button"
              class="min-h-8 min-w-8 rounded-sm font-mono text-[12px]"
              :class="page === n ? 'bg-surface-300 font-semibold text-ink' : 'text-ink-muted hover:text-ink'"
              :aria-current="page === n ? 'page' : undefined"
              :data-testid="`my-wish-page-${n}`"
              @click="page = n"
            >
              {{ n }}
            </button>
          </span>
          <EuButton
            size="s"
            :disabled="page >= pages"
            data-testid="my-wish-next"
            @click="page++"
          >
            Weiter <EuGlyph name="chevron-right" />
          </EuButton>
        </nav>
      </EuCard>
    </div>
  </PortalPage>
</template>

<script setup lang="ts">
/**
 * Briefing / OPORD nach dem 5-Punkte-Befehl (ME-24 bis ME-26): Ansicht mit ersetzten Platzhaltern und Funknetzen,
 * Bearbeiten mit Textbausteinen, Phasen-Vorlagen und offenen Platzhaltern. Anlagen: Lagekarte/Operationsskizze als Bild (ME-33),
 * mit Schalter briefing.reading auch Dokumente und der Abschnitt „Further Reading“ mit Links (WUN-60).
 */
import {
  BRIEFING_DOC_MAX_BYTES, BRIEFING_IMAGE_MAX_BYTES, type Briefing, briefingFileAccept, briefingFileType, briefingIssues, type BriefingTemplates, DEFAULT_LAYOUT_BY_TYPE, defaultBriefingTemplates, type EventType, layoutBlocks, layoutSkeleton,
  legacyToBlocks, newBlock, openPlaceholders, BRIEFING_REASON_MAX, phasesFromTemplate, resolvePlaceholders, varMap, type VehicleKind, type BriefingBlock, type BriefingBlockType, BRIEFING_BLOCK_MAX,
} from '@eudef/domain'
import type { CatalogVehicleView, Snippet } from '~/components/briefing/BlockEdit.vue'
import { apiError, fmtWhen } from '~/utils/format'
import { fmtBytes } from '~/utils/gallery-image'
import type { RadioView } from '~/utils/radio'

interface Net { key: string, net: string, radio: string, channel: string, lead: string }
const props = defineProps<{
  missionId: number
  canEdit: boolean
  data: Briefing
  vars: { title: string, items: { name: string, value: string }[] }[]
  open: { manual: string[], pending: string[] }
  nets: Net[]
  /** Funkplan aus der Slotliste (neue Missionen); ohne ihn gelten `nets` und die Felder im Briefing */
  radio?: RadioView | null
  teams: { key: string, name: string }[]
  updatedAt: string | Date | null
  /** Letzte Änderung mit Grund (FED-15), nur für die Leitung */
  lastChange?: { at: string | Date, text: string, items: string[] } | null
  /** „Stand: 2nd UP“ im Kopf der Ansicht */
  stand?: string
  /** Wie viele UPs schon veröffentlicht sind (0–2) */
  upsPassed?: number
  /** Fest eingetragene Modset-Version; leer = aktuelle */
  modsetVersion?: string
  /** Entwurf im Assistenten: immer im Bearbeiten-Modus, Änderungen gehen per `update` nach außen */
  draft?: boolean
  /** Lagekarte / Operationsskizze (ME-33), seit WUN-60 auch Dokumente (mime); `ref` = Upload-ID, darauf verweisen Bild-Bausteine */
  attachments?: { id: number, ref?: number, title: string, url: string, mime?: string, bytes?: number }[]
  /** Im Assistenten (WUN-45): liefert die Anlagen-Adresse des Entwurfs und legt ihn bei Bedarf erst an; null = abbrechen */
  attachmentsApi?: () => Promise<string | null>
  /** Missionstyp: Standard-Aufbau im Baukasten, Prüfliste (Hauptevent braucht einen Auftrag) */
  eventType?: EventType | null
  /** Ablauf des Abends mit Uhrzeit (Baustein „Zeitplan“) */
  schedule?: { time: string, title: string, text: string }[]
  /** Im Briefing genutzte Katalog-Fahrzeuge (WUN-59) */
  vehicles?: CatalogVehicleView[]
  /** Baustein-Arten, die der Betrachter nicht sieht (WUN-62): Seitenspalte zeigt Kette/Karte dann auch nicht */
  withheld?: string[]
  /** Leitung: sieht alle Bausteine, eingeschränkte markiert */
  seesAll?: boolean
}>()
const emit = defineEmits<{ saved: [], update: [b: Briefing] }>()
const toast = useToast()

/* Anlagen (ME-33): Bild wählen, als Base64 hochladen; der Server prüft Typ und Größe. Mit briefing.reading auch Dokumente */
const readingOn = useFeature('briefing.reading')
const fileAccept = computed(() => briefingFileAccept(readingOn.value))
const isImage = (a: { mime?: string }) => !a.mime || a.mime.startsWith('image/')
const imageAtts = computed(() => (props.attachments ?? []).filter(isImage))
const docAtts = computed(() => (props.attachments ?? []).filter(a => !isImage(a)))
const fileInput = ref<HTMLInputElement | null>(null)
const attTitle = ref('')
const attBusy = ref(false)
function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result).replace(/^data:[^,]*,/, ''))
    fr.onerror = () => reject(fr.error)
    fr.readAsDataURL(file)
  })
}
const attBase = async () => (props.attachmentsApi ? props.attachmentsApi() : `/api/missions/${props.missionId}/attachments`)
async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  // Typ erkennt erst der Server am Inhalt; hier nur die grobe Größe nach Endung/Typ des Browsers
  const image = file.type.startsWith('image/')
  if (file.size > (image || !readingOn.value ? BRIEFING_IMAGE_MAX_BYTES : BRIEFING_DOC_MAX_BYTES)) {
    toast.add({ title: image || !readingOn.value ? 'Das Bild ist größer als 3 MB.' : 'Die Datei ist größer als 10 MB.', color: 'error' })
    return
  }
  attBusy.value = true
  try {
    const title = attTitle.value.trim() || file.name.replace(/\.[^.]+$/, '')
    const base = await attBase()
    if (!base) return
    await $fetch(base, { method: 'POST', body: { title, name: file.name, data: await readBase64(file) } })
    attTitle.value = ''
    toast.add({ title: 'Anlage hochgeladen.', color: 'success' })
    emit('saved')
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
  }
  finally {
    attBusy.value = false
  }
}
async function removeAtt(id: number) {
  attBusy.value = true
  try {
    const base = await attBase()
    if (!base) return
    await $fetch(`${base}/${id}`, { method: 'DELETE' })
    emit('saved')
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
  }
  finally {
    attBusy.value = false
  }
}

const values = computed(() => new Map(props.vars.flatMap(g => g.items).filter(i => i.value).map(i => [i.name.toLowerCase(), i.value])))
const r = (t: string | undefined) => resolvePlaceholders(t ?? '', values.value)

const edit = ref<Briefing | null>(null)
/* „Funk anpassen“ im Funkzettel: zur Tabelle unter Punkt 5 springen und dort bearbeiten */
const radioPlan = useTemplateRef<{ start: () => void, $el: HTMLElement }>('radioPlan')
function editRadio() {
  radioPlan.value?.start()
  nextTick(() => radioPlan.value?.$el?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}
/** Im Assistenten wie in der Demo einspaltig, Platzhalterliste aufklappbar */
const varsOpen = ref(!props.draft)
const busy = ref(false)
/** Änderungsgrund (FED-15): steht im Missionsverlauf, der Hauptzeus bekommt ihn in die Glocke */
const reason = ref('')
/*
 * Briefing-Baukasten (WUN-62, Feature-Schalter briefing.builder): Bisherige Briefings öffnen als 5-Punkte-Vorlage mit
 * ihren Texten, leere mit der Standard-Vorlage des Missionstyps (Adminpanel › Briefing-Vorlagen, sonst eingebaut).
 */
const builderOn = useFeature('briefing.builder')
const hasLegacy = (b: Briefing) => ['feind', 'zivil', 'gelaende', 'auftrag', 'absicht', 'sanitaet', 'versorgung', 'codes'].some(k => !!b[k as keyof Briefing])
  || !!b.phasen?.length || Object.values(b.tasks ?? {}).some(Boolean)
const defaultLayoutKey = () => (props.eventType ? tpl.value.global.layoutDefaults?.[props.eventType] ?? DEFAULT_LAYOUT_BY_TYPE[props.eventType] : 'opord')
const layoutsFor = () => ({ global: tpl.value.global.layouts ?? [], own: tpl.value.own.layouts ?? [], defaults: tpl.value.global.layoutDefaults ?? {} })
/** Im Baukasten-Modus: Ansicht und Editor aus Bausteinen. Lesen können ihn alle, der Schalter gilt nur fürs Bearbeiten */
const blockMode = computed(() => (edit.value ? builderOn.value && !!edit.value.blocks : !!props.data.blocks))
/*
 * Baukasten bearbeiten, Layout nach Mockup v2 (15.12.2026):
 * - Kompakt im Seitenlayout (ab 760 px Breite): links Prüfliste + Bausteine, rechts Bibliothek (einklappbar), Live-Vorschau,
 *   Anlagen und Platzhalter (eingeklappt). Schmaler einspaltig mit Reitern Bearbeiten/Vorschau.
 * - Vollbild (Knopf, Esc schließt): über der ganzen Seite, drei Spalten Bibliothek · Bausteine · Vorschau. Wird nicht gespeichert.
 */
const bEdit = computed(() => blockMode.value && !!edit.value?.blocks)
const builderOpen = ref<string | null>(null)
const builder = useTemplateRef<{ add: (t: BriefingBlockType) => void }>('builder')
const full = ref(false)
const libOpen = ref(false)
const libFullOpen = ref(true)
const attOpen = ref(false)
const phOpen = ref(false)
const isFull = computed(() => full.value && bEdit.value)
watch(isFull, (f) => {
  if (import.meta.client) document.documentElement.style.overflow = f ? 'hidden' : ''
  if (f) editTab.value = 'edit'
})
watch(bEdit, (b) => {
  if (!b) full.value = false
})
function onFullKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && isFull.value) full.value = false
}
onMounted(() => window.addEventListener('keydown', onFullKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onFullKey)
  if (isFull.value) document.documentElement.style.overflow = ''
})
const bGrid = computed(() => (isFull.value
  ? `${libFullOpen.value ? 'grid-cols-[300px_minmax(0,1fr)_minmax(0,1fr)]' : 'grid-cols-[44px_minmax(0,1fr)_minmax(0,1fr)]'} max-[1100px]:grid-cols-[260px_minmax(0,1fr)] items-start`
  : 'grid-cols-1 @min-[760px]:grid-cols-2'))
/** Kopfzeilen über die ganze Breite */
const fullRow = computed(() => (bEdit.value ? 'col-span-full' : ''))
/** Einspaltig löst sich die rechte Spalte auf: Bibliothek über, Anlagen und Platzhalter unter den Bausteinen */
const sideLow = 'order-3'
const mainCol = computed(() => (bEdit.value ? 'col-span-full order-2' : ''))
/** Prüfliste + Bausteine: kompakt links (einspaltig nach der Bibliothek), im Vollbild die mittlere Spalte */
const editCol = computed(() => (!bEdit.value ? '' : isFull.value ? 'order-2' : 'order-2 @min-[760px]:order-1'))
const asideCls = computed(() => (isFull.value ? 'order-1 sticky top-0 self-start' : '@min-[760px]:order-2 @max-[759px]:contents'))
/** Gebaut im Baukasten, aber der Schalter gilt für diese Person nicht: alter Editor würde die Bausteine überschreiben */
const lockedForOld = computed(() => !builderOn.value && !!props.data.blocks)
/* Fahrzeugkatalog (WUN-59): beim Bearbeiten ganz laden; „In den Katalog übernehmen“ mit Recht „Katalog bearbeiten“ */
const vehicleCat = ref<{ vehicles: CatalogVehicleView[], canEdit: boolean } | null>(null)
async function loadVehicles() {
  try {
    vehicleCat.value = await $fetch('/api/catalog/vehicles')
  }
  catch {
    vehicleCat.value = null
  }
}
const vehiclesShown = computed(() => vehicleCat.value?.vehicles ?? props.vehicles ?? [])
async function addToCatalog(name: string, kind: VehicleKind): Promise<number | null> {
  try {
    const r = await $fetch<{ id: number }>('/api/admin/catalog/vehicles', { method: 'POST', body: { name, kind, crew: null, passengers: null, arms: [], dlcId: null } })
    await loadVehicles()
    toast.add({ title: `„${name}“ steht jetzt im Fahrzeugkatalog.`, color: 'success' })
    return r.id
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
    return null
  }
}
const missionDlcs = computed(() => (v('DLC') && v('DLC') !== 'kein DLC' ? v('DLC').split(', ') : []))
function start() {
  const loaded = loadTemplates()
  if (builderOn.value) void loadVehicles()
  edit.value = structuredClone(toRaw(props.data))
  edit.value.phasen ??= []
  edit.value.tasks ??= {}
  edit.value.nets ??= {}
  edit.value.radio ??= {}
  edit.value.map ??= { view: '' }
  edit.value.reading ??= []
  if (builderOn.value && !edit.value.blocks) {
    if (hasLegacy(edit.value)) edit.value.blocks = legacyToBlocks(edit.value)
    else {
      const first = layoutBlocks(defaultLayoutKey(), layoutsFor())
      edit.value.blocks = first
      const before = JSON.stringify(first.map(b => [b.t, b.d]))
      // Standard aus dem Adminpanel kennt man erst nach dem Laden: noch unberührt → ersetzen
      void loaded.then(() => {
        const cur = edit.value?.blocks
        if (cur && JSON.stringify(cur.map(b => [b.t, b.d])) === before) edit.value!.blocks = withReading(layoutBlocks(defaultLayoutKey(), layoutsFor()))
      })
    }
  }
  if (edit.value.blocks) edit.value.blocks = withReading(edit.value.blocks)
}
/** Further Reading (WUN-60) ohne Baustein: im Baukasten als Baustein „Weiterführendes“ übernehmen */
function withReading(blocks: BriefingBlock[]): BriefingBlock[] {
  const links = edit.value?.reading ?? []
  if (!links.length || blocks.some(b => b.t === 'lesen') || blocks.length >= BRIEFING_BLOCK_MAX) return blocks
  return [...blocks, newBlock('lesen', { links: links.map(l => ({ ...l })) })]
}
/* Lagekarte (PLANOPS): Fehler sofort zeigen, Speichern prüft der Server noch einmal. */
const mapDraft = computed(() => edit.value?.map ?? null)
function setMapPhase(p: { mapPhase?: number | null }, v: string | number | null | undefined) {
  const n = v === '' || v === null || v === undefined ? null : Number(v)
  p.mapPhase = n !== null && Number.isInteger(n) && n >= 0 && n <= 99 ? n : null
}
async function save() {
  busy.value = true
  try {
    // Baukasten: Further Reading kommt nur noch aus dem Baustein „Weiterführendes“
    const data = blockMode.value && edit.value ? { ...edit.value, reading: [] } : edit.value
    await $fetch(`/api/missions/${props.missionId}/briefing`, { method: 'POST', body: { data, reason: reason.value.trim() || undefined } })
    edit.value = null
    reason.value = ''
    toast.add({ title: 'Briefing gespeichert.', color: 'success' })
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
/** Baustein im gezeigten Stand vorhanden und eingeblendet (Seitenspalte zeigt ihn dann nicht doppelt) */
const hasBlock = (t: string) => blockMode.value && (!!shown.value.blocks?.some(b => b.t === t && b.on) || !!props.withheld?.includes(t))
/** Phasen für die Lagekarte: im Baukasten aus dem Baustein, sonst aus dem Briefing */
const mapPhases = computed(() => shown.value.blocks?.find(b => b.t === 'phasen' && b.on)?.d.phases ?? shown.value.phasen ?? [])

/** Fehler der Prüfliste sperren das Speichern (der Server prüft noch einmal) */
const builderErrors = computed(() => (blockMode.value && edit.value?.blocks ? briefingIssues(edit.value.blocks, { type: props.eventType ?? null }).filter(i => i.level === 'error') : []))

/* Aufbau als eigene Vorlage sichern (nur Aufbau, keine Texte) */
async function saveLayout(name: string) {
  const blocks = edit.value?.blocks
  if (!blocks) return
  const own = structuredClone(toRaw(tpl.value.own))
  const list = (own.layouts ??= [])
  const entry = { name, blocks: layoutSkeleton(blocks) }
  const i = list.findIndex(l => l.name === name)
  if (i >= 0) list[i] = entry
  else list.push(entry)
  try {
    const r = await $fetch<{ templates: BriefingTemplates }>('/api/briefing-templates/own', { method: 'PUT', body: { templates: own } })
    tpl.value = { ...tpl.value, own: r.templates }
    toast.add({ title: `Aufbau als eigene Vorlage „${name}“ gesichert.`, color: 'success' })
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
  }
}

type TextKey = 'feind' | 'zivil' | 'gelaende' | 'auftrag' | 'absicht' | 'sanitaet' | 'versorgung' | 'codes'
function block(k: TextKey, text: string) {
  if (!edit.value) return
  const cur = edit.value[k] ?? ''
  edit.value[k] = cur ? `${cur}\n${text}` : text
}

/*
 * Textbausteine und Phasen-Vorlagen: für alle (Adminpanel) und eigene. Laden erst beim Bearbeiten;
 * ohne Antwort gelten die Vorgaben, damit die Knöpfe nie leer sind.
 */
const tpl = ref<{ global: BriefingTemplates, own: BriefingTemplates, canEditGlobal: boolean }>({ global: defaultBriefingTemplates(), own: { blocks: [], phases: [] }, canEditGlobal: false })
async function loadTemplates() {
  try {
    tpl.value = await $fetch('/api/briefing-templates')
  }
  catch {
    // Vorgaben bleiben stehen
  }
}
/** Textbausteine je Feld für den Baukasten */
const snippets = computed<Record<string, Snippet[]>>(() => {
  const out: Record<string, Snippet[]> = {}
  for (const [list, own] of [[tpl.value.global.blocks, false], [tpl.value.own.blocks, true]] as const) {
    for (const b of list) (out[b.field] ??= []).push({ label: b.label, text: b.text, own })
  }
  return out
})
const phaseTemplates = computed(() => [
  ...tpl.value.global.phases.map((t, i) => ({ key: `global:${i}`, label: t.name, phases: t.phases })),
  ...tpl.value.own.phases.map((t, i) => ({ key: `own:${i}`, label: `${t.name} (eigene)`, phases: t.phases })),
])
const blocksFor = (k: TextKey) => [
  ...tpl.value.global.blocks.filter(b => b.field === k).map(b => ({ ...b, own: false })),
  ...tpl.value.own.blocks.filter(b => b.field === k).map(b => ({ ...b, own: true })),
]
/**
 * Phasen-Vorlage übernehmen. Der Wert kommt aus dem <select> selbst: Mit v-model sähe der Handler noch den alten
 * Wert (EuInput setzt das Modell erst nach dem @change des Aufrufers), dann passierte beim ersten Mal nichts und
 * danach erschien die vorher gewählte Vorlage.
 */
function phaseTemplate(e: Event) {
  const el = e.target as HTMLSelectElement
  const [scope, idx] = el.value.split(':')
  el.value = ''
  if (!edit.value || !scope) return
  const t = (scope === 'own' ? tpl.value.own : tpl.value.global).phases[Number(idx)]
  if (t) edit.value.phasen = phasesFromTemplate(t)
}

/* Aktuelle Phasen als eigene Vorlage sichern */
const phaseSaveName = ref<string | null>(null)
async function savePhasesAsOwn() {
  const name = phaseSaveName.value?.trim()
  const phases = edit.value?.phasen?.filter(p => p.name.trim() || p.trigger.trim() || p.text.trim()) ?? []
  if (!name || !phases.length) return
  const own = structuredClone(toRaw(tpl.value.own))
  const i = own.phases.findIndex(t => t.name === name)
  const entry = { name, phases: phasesFromTemplate({ name, phases }) }
  if (i >= 0) own.phases[i] = entry
  else own.phases.push(entry)
  try {
    const r = await $fetch<{ templates: BriefingTemplates }>('/api/briefing-templates/own', { method: 'PUT', body: { templates: own } })
    tpl.value = { ...tpl.value, own: r.templates }
    phaseSaveName.value = null
    toast.add({ title: `Phasen als eigene Vorlage „${name}“ gespeichert.`, color: 'success' })
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
  }
}

/* Bausteine verwalten (eigene / für alle) direkt im Editor */
type TplTab = 'own' | 'global'
const tplOpen = ref(false)
const tplTab = ref<TplTab>('own')
const TPL_TABS = computed<{ key: TplTab, label: string }[]>(() => [
  { key: 'own', label: 'Meine Bausteine' },
  ...(tpl.value.canEditGlobal ? [{ key: 'global' as const, label: 'Für alle' }] : []),
])

/** Hinweise für leere Felder (Ansicht) und Eingabehilfe (Bearbeiten), wie in der Demo */
const HINT: Record<TextKey, string> = {
  feind: 'Stärke, Ausrüstung, Verhalten, wahrscheinliche Absicht',
  zivil: 'Zivilbevölkerung, NGOs, ROE-relevante Besonderheiten',
  gelaende: 'Tageszeit, Wetter, Sichtweite',
  auftrag: 'Wer – macht was – wann – wo – wozu. Ein Satz.',
  absicht: 'Absicht der Führung und gewünschter Endzustand',
  sanitaet: 'CCP / Evakuierung',
  versorgung: 'Munition, Nachschub, Resupply-Verfahren',
  codes: 'Codewörter, Erkennungszeichen, Meldewesen',
}
const v = (name: string) => values.value.get(name.toLowerCase()) ?? ''
/** Kommandokette aus den Führungs-Platzhaltern (Hauptzeus, Zugführer, Führer je Gruppe) */
const chain = computed(() => {
  const lead = props.vars.find(g => g.title === 'Führung')?.items ?? []
  return lead.filter(i => i.name === 'Hauptzeus' || i.name === 'Zugführer' || i.name.startsWith('Führer '))
    .map(i => ({ label: i.name.startsWith('Führer ') ? `${i.name.slice(7)} – Führer` : i.name, value: i.value }))
})
const updates = computed(() => [['1st UP', v('1st UP')], ['2nd UP', v('2nd UP')]].filter(([, d]) => d))

const SECTIONS: { n: string, title: string, fields: { k: TextKey, label: string }[] }[] = [
  { n: '1', title: 'Lage', fields: [{ k: 'feind', label: 'Feindlage' }, { k: 'zivil', label: 'Zivile Lage' }, { k: 'gelaende', label: 'Gelände, Zeit & Wetter' }] },
  { n: '2', title: 'Auftrag', fields: [{ k: 'auftrag', label: 'Auftrag' }] },
  { n: '3', title: 'Durchführung', fields: [{ k: 'absicht', label: 'Absicht der Führung' }] },
  { n: '4', title: 'Einsatzunterstützung', fields: [{ k: 'sanitaet', label: 'Sanitätsdienst' }, { k: 'versorgung', label: 'Versorgung' }] },
  { n: '5', title: 'Führung & Fernmeldewesen', fields: [{ k: 'codes', label: 'Codewörter & Erkennung' }] },
]

/* Bearbeiten | Vorschau; die Vorschau zeigt den ungespeicherten Stand */
type EditTab = 'edit' | 'preview'
const EDIT_TABS: { key: EditTab, label: string }[] = [{ key: 'edit', label: 'Bearbeiten' }, { key: 'preview', label: 'Vorschau' }]
const editTab = ref<EditTab>('edit')
const preview = computed(() => !!edit.value && editTab.value === 'preview')
/** In der Ansicht: gespeicherter Stand, in der Vorschau der Entwurf */
const shown = computed<Briefing>(() => (preview.value && edit.value ? edit.value : props.data))
/** Offene Platzhalter live aus dem Entwurf (Zähler „noch von Hand auszufüllen“) */
const openNow = computed(() => (edit.value ? openPlaceholders(edit.value, varMap(props.vars)) : props.open))

function movePhase(i: number, d: number) {
  const list = edit.value?.phasen
  const j = i + d
  if (!list || j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
}

/*
 * Platzhalter an der Cursorposition des zuletzt fokussierten Feldes einsetzen (wie in der Demo).
 * Felder tragen ihren Pfad in data-bf: „feind“, „phase.0.text“, „task.alpha“.
 */
const focused = ref<HTMLTextAreaElement | HTMLInputElement | null>(null)
const varHint = ref(false)
function onFocusIn(e: FocusEvent) {
  const el = e.target as HTMLElement
  if ((el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) && el.dataset.bf) {
    focused.value = el
    varHint.value = false
  }
}
function setField(path: string, val: string) {
  const b = edit.value
  if (!b) return
  if (path.startsWith('blocks.')) {
    // Baukasten: Pfad wie „blocks.3.d.rows.0.text“
    const parts = path.split('.')
    let o: unknown = b
    for (const p of parts.slice(0, -1)) o = (o as Record<string, unknown> | undefined)?.[p]
    if (o && typeof o === 'object') (o as Record<string, unknown>)[parts.at(-1)!] = val
    return
  }
  const [a, x, y] = path.split('.')
  if (a === 'phase') {
    const ph = b.phasen?.[Number(x)]
    if (ph && (y === 'name' || y === 'trigger' || y === 'text')) ph[y] = val
  }
  else if (a === 'task') (b.tasks ??= {})[x!] = val
  else b[a as TextKey] = val
}
function insertVar(name: string) {
  const el = focused.value
  if (!el || !el.isConnected || !el.dataset.bf) {
    varHint.value = true
    return
  }
  const tok = `[${name}]`
  const val = el.value
  const a = el.selectionStart ?? val.length
  const b = el.selectionEnd ?? val.length
  setField(el.dataset.bf, val.slice(0, a) + tok + val.slice(b))
  const pos = a + tok.length
  nextTick(() => {
    el.focus()
    el.setSelectionRange(pos, pos)
  })
}

/* Assistent: sofort bearbeiten. Steht am Ende, weil start() Vorlagen (tpl) und Fahrzeuge braucht, die weiter oben erst
   angelegt werden – vorher lief es in „Cannot access … before initialization“ (leerer Briefing-Kasten, Baukasten an) */
if (props.draft) {
  start()
  watch(edit, (b) => {
    if (b) emit('update', structuredClone(toRaw(b)))
  }, { deep: true })
}
</script>

<template>
  <!--
    Ansicht: Lagekarte und Anlagen links (mitlaufend), Befehl rechts. Bearbeiten: Befehl links, Platzhalter rechts.
    Baukasten bearbeiten (wie im Mockup): Kopfzeilen über die ganze Breite, links Bibliothek, Anlagen und Platzhalter,
    rechts Prüfliste und Bausteine. Die mittlere Spalte löst sich dafür auf (contents), ihre Teile liegen direkt im Raster.
  -->
  <Teleport
    to="body"
    :disabled="!isFull"
  >
    <div
      class="@container"
      :class="isFull ? 'fixed inset-0 z-[60] overflow-y-auto bg-bg px-6 pt-4 pb-6 font-sans text-[15px] leading-[1.5] text-ink' : ''"
      :role="isFull ? 'dialog' : undefined"
      :aria-modal="isFull ? 'true' : undefined"
      :aria-label="isFull ? 'Briefing-Baukasten im Vollbild' : undefined"
      :data-testid="isFull ? 'briefing-fullscreen' : undefined"
    >
      <div
        class="grid gap-5"
        :class="bEdit ? ['gap-4', bGrid] : draft ? 'grid-cols-1' : edit ? 'grid-cols-[minmax(0,1fr)_300px] max-lg:grid-cols-1' : 'grid-cols-[400px_minmax(0,1fr)] max-xl:grid-cols-1'"
      >
        <div
          :class="bEdit ? 'contents' : ['flex min-w-0 flex-col gap-4', !draft && !edit ? 'xl:col-start-2 xl:row-start-1' : '']"
        >
          <div
            v-if="edit || (canEdit && !draft)"
            class="flex flex-wrap items-center justify-between gap-3"
            :class="[fullRow, isFull ? 'hidden' : '']"
          >
            <p
              v-if="edit"
              class="m-0 flex items-center gap-2 text-[13px] text-ink-muted"
            >
              <template v-if="blockMode">
                Briefing-Baukasten <FeatureBeta flag="briefing.builder" />. Platzhalter wie [Karte] werden beim Anzeigen ersetzt.
              </template>
              <template v-else>
                5-Punkte-Befehl. Platzhalter wie [Karte] werden beim Anzeigen ersetzt.
              </template>
            </p>
            <span v-else />
            <span
              v-if="canEdit && !draft"
              class="flex gap-2"
            >
              <EuButton
                v-if="!edit && !lockedForOld"
                size="s"
                variant="accent"
                data-testid="briefing-edit"
                @click="start"
              >Briefing bearbeiten</EuButton>
              <span
                v-else-if="!edit"
                class="text-[12px] text-ink-muted"
              >Im Briefing-Baukasten gebaut, bearbeiten nur dort.</span>
              <template v-else>
                <EuInput
                  v-model="reason"
                  :maxlength="BRIEFING_REASON_MAX"
                  placeholder="Grund der Änderung (optional)"
                  aria-label="Grund der Änderung (optional), sieht der Hauptzeus"
                  title="Steht im Missionsverlauf; der Hauptzeus bekommt ihn mit den Änderungen in die Glocke"
                  class="h-8 w-[min(380px,60vw)] text-[12px]"
                  data-testid="briefing-reason"
                />
                <EuButton
                  size="s"
                  variant="ghost"
                  @click="edit = null"
                >Abbrechen</EuButton>
                <EuButton
                  size="s"
                  variant="primary"
                  :disabled="busy || builderErrors.length > 0"
                  :title="builderErrors.length ? builderErrors.map(e => e.text).join(' ') : undefined"
                  data-testid="briefing-save"
                  @click="save"
                >Speichern</EuButton>
              </template>
            </span>
          </div>

          <details
            v-if="lastChange && canEdit && !edit && !draft"
            class="rounded-sm border border-line bg-surface-200 px-3 py-2 text-[12px] text-ink-soft"
            :class="fullRow"
            data-testid="briefing-last-change"
          >
            <summary class="cursor-pointer">
              <span class="mr-1.5 font-mono text-ink-dim">{{ fmtWhen(lastChange.at) }}</span>{{ lastChange.text }}
              <span
                v-if="lastChange.items.length"
                class="text-ink-muted"
              > · {{ lastChange.items.length }} Änderung{{ lastChange.items.length === 1 ? '' : 'en' }}</span>
            </summary>
            <ul
              v-if="lastChange.items.length"
              class="m-0 mt-1.5 pl-4"
            >
              <li
                v-for="(x, n) in lastChange.items"
                :key="n"
              >
                {{ x }}
              </li>
            </ul>
          </details>

          <div
            v-if="bEdit && edit?.blocks"
            class="flex flex-wrap items-end justify-between gap-3"
            :class="[fullRow, isFull ? 'border-b border-line pb-3.5' : '']"
          >
            <span
              v-if="isFull"
              class="flex flex-col gap-0.5"
            >
              <EuLabel>BRIEFING-BAUKASTEN · VOLLBILD</EuLabel>
              <strong class="font-display text-[20px] uppercase leading-tight">{{ v('Mission') || 'Mission' }}</strong>
            </span>
            <span
              class="flex flex-wrap items-center gap-3"
              :class="isFull ? 'flex-1 justify-end' : 'w-full justify-between'"
            >
              <BriefingLayoutBar
                v-model="edit.blocks"
                :layouts="layoutsFor()"
                :event-type="eventType"
                @save-layout="saveLayout"
                @applied="builderOpen = null"
              />
              <span class="flex flex-wrap items-center gap-2">
                <span
                  v-if="draft"
                  class="text-[12px] text-ink-muted"
                >Entwurf automatisch gespeichert</span>
                <EuButton
                  size="s"
                  variant="ghost"
                  :aria-expanded="tplOpen"
                  data-testid="briefing-templates-toggle"
                  @click="tplOpen = !tplOpen; editTab = 'edit'"
                >
                  <EuGlyph :name="tplOpen ? 'chevron-down' : 'chevron-right'" /> Textbausteine verwalten
                </EuButton>
                <EuButton
                  size="s"
                  :variant="isFull ? 'secondary' : 'primary'"
                  :title="isFull ? 'Zurück zur Seite (Esc)' : 'Baukasten über den ganzen Bildschirm öffnen'"
                  data-testid="briefing-fullscreen-toggle"
                  @click="full = !full"
                >
                  <EuGlyph :name="isFull ? 'minimize' : 'expand'" /> {{ isFull ? 'Vollbild verlassen' : 'Vollbild' }}
                </EuButton>
              </span>
            </span>
          </div>
          <EuTabs
            v-if="edit"
            v-model="editTab"
            :items="EDIT_TABS"
            label="Briefing"
            testid-prefix="briefing-tab-"
            :class="[fullRow, bEdit && !preview ? (isFull ? 'hidden' : '@min-[760px]:hidden') : '']"
          />
          <div
            v-if="edit && (openNow.manual.length || openNow.pending.length)"
            role="status"
            class="flex flex-col gap-1.5 rounded-sm border border-gold-line bg-warn-soft px-3 py-2.5 text-[12px]"
            :class="fullRow"
            data-testid="briefing-open"
          >
            <span
              v-if="openNow.manual.length"
              class="flex flex-wrap items-baseline gap-x-3 gap-y-1"
            >
              <span class="font-semibold text-gold-text">{{ openNow.manual.length === 1 ? '1 Platzhalter' : `${openNow.manual.length} Platzhalter` }} noch von Hand auszufüllen</span>
              <span class="font-mono text-gold-text">{{ openNow.manual.slice(0, 12).join('  ') }}{{ openNow.manual.length > 12 ? `  … +${openNow.manual.length - 12}` : '' }}</span>
            </span>
            <span
              v-if="openNow.pending.length"
              class="flex flex-wrap items-baseline gap-x-3 gap-y-1"
            >
              <span class="text-ink-soft">Noch ohne Wert, wird automatisch gefüllt, sobald gesetzt:</span>
              <span class="font-mono text-ink-muted">{{ openNow.pending.join('  ') }}</span>
            </span>
          </div>

          <div
            v-if="edit && !preview && (!bEdit || tplOpen)"
            class="flex flex-col gap-3"
            :class="fullRow"
          >
            <span v-if="!bEdit">
              <EuButton
                size="s"
                variant="ghost"
                :aria-expanded="tplOpen"
                data-testid="briefing-templates-toggle"
                @click="tplOpen = !tplOpen"
              >
                <EuGlyph :name="tplOpen ? 'chevron-down' : 'chevron-right'" /> Textbausteine &amp; Phasen-Vorlagen verwalten
              </EuButton>
            </span>
            <div
              v-if="tplOpen"
              class="flex flex-col gap-3 rounded-md border border-line bg-surface-200 p-4"
            >
              <EuTabs
                v-model="tplTab"
                :items="TPL_TABS"
                label="Bausteine"
                testid-prefix="briefing-templates-tab-"
              />
              <MissionBriefingTemplates
                :key="tplTab"
                :scope="tplTab"
                @saved="loadTemplates"
              />
            </div>
          </div>

          <div
            v-if="edit && !preview"
            class="flex min-w-0 flex-col gap-4"
            :class="editCol"
            @focusin="onFocusIn"
          >
            <!-- Im Baukasten steht der PLANOPS-Link im Baustein „Lagekarte“; ein bestehender Link ohne den Baustein bleibt hier bearbeitbar -->
            <EuCard
              v-for="(md, mi) in mapDraft && (!bEdit || (mapDraft.view && !edit.blocks?.some(b => b.t === 'karte'))) ? [mapDraft] : []"
              :key="mi"
              data-testid="briefing-map-edit"
            >
              <template #head>
                <EuLabel>LAGEKARTE · PLANOPS</EuLabel>
              </template>
              <MissionBriefingMapEdit
                :model-value="md"
                class="p-4"
              />
            </EuCard>
            <BriefingBuilder
              v-if="blockMode && edit.blocks"
              ref="builder"
              v-model="edit.blocks"
              v-model:open="builderOpen"
              :teams="teams"
              :attachments="attachments"
              :snippets="snippets"
              :phase-templates="phaseTemplates"
              :event-type="eventType"
              :map-view="!!mapDraft?.view"
              :draft="draft"
              :vehicle-catalog="vehicleCat?.vehicles ?? []"
              :add-to-catalog="vehicleCat?.canEdit ? addToCatalog : null"
              :mission-dlcs="missionDlcs"
            >
              <template #karte>
                <MissionBriefingMapEdit
                  v-if="mapDraft"
                  :model-value="mapDraft"
                  builder
                />
              </template>
            </BriefingBuilder>
            <template v-else>
              <EuCard
                v-for="sec in SECTIONS"
                :key="sec.n"
              >
                <template #head>
                  <EuLabel>{{ sec.n }} · {{ sec.title.toUpperCase() }}</EuLabel>
                </template>
                <div class="flex flex-col gap-4 p-4">
                  <div
                    v-for="f in sec.fields"
                    :key="f.k"
                  >
                    <div class="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <p class="m-0 text-[13px] font-semibold text-ink-soft">
                        {{ f.label }}
                      </p>
                      <span
                        v-if="edit && blocksFor(f.k).length"
                        class="flex flex-wrap gap-1.5"
                      >
                        <EuButton
                          v-for="(x, bi) in blocksFor(f.k)"
                          :key="bi"
                          size="s"
                          :class="x.own ? 'border-dashed' : ''"
                          :title="x.own ? 'Eigener Baustein' : undefined"
                          @click="block(f.k, x.text)"
                        >
                          + {{ x.label }}
                        </EuButton>
                      </span>
                    </div>
                    <EuInput
                      v-if="edit"
                      v-model="edit[f.k]"
                      as="textarea"
                      rows="3"
                      class="w-full min-h-[86px] [field-sizing:content]"
                      :data-bf="f.k"
                      :placeholder="HINT[f.k]"
                      :aria-label="f.label"
                    />
                    <p
                      v-else
                      class="m-0 whitespace-pre-line text-[14px]"
                      :class="data[f.k] ? 'text-ink' : 'text-ink-dim'"
                    >
                      {{ data[f.k] ? r(data[f.k]) : 'Noch nicht ausgefüllt.' }}
                    </p>
                  </div>

                  <template v-if="sec.n === '3'">
                    <div>
                      <p class="m-0 mb-1 text-[13px] font-semibold text-ink-soft">
                        Phasen
                      </p>
                      <template v-if="edit">
                        <div
                          v-for="(p, i) in edit.phasen"
                          :key="i"
                          class="mb-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2"
                        >
                          <EuInput
                            v-model="p.name"
                            size="s"
                            placeholder="Name"
                            aria-label="Phase"
                            :data-bf="`phase.${i}.name`"
                          />
                          <EuInput
                            v-model="p.trigger"
                            size="s"
                            placeholder="Auslöser"
                            aria-label="Auslöser"
                            :data-bf="`phase.${i}.trigger`"
                          />
                          <span class="flex gap-1">
                            <EuButton
                              size="icon"
                              aria-label="Phase nach oben"
                              :disabled="i === 0"
                              @click="movePhase(i, -1)"
                            >↑</EuButton>
                            <EuButton
                              size="icon"
                              aria-label="Phase nach unten"
                              :disabled="i === edit.phasen!.length - 1"
                              @click="movePhase(i, 1)"
                            >↓</EuButton>
                            <EuButton
                              size="icon"
                              variant="danger"
                              aria-label="Phase entfernen"
                              @click="edit.phasen!.splice(i, 1)"
                            >×</EuButton>
                          </span>
                          <EuInput
                            v-model="p.text"
                            as="textarea"
                            rows="2"
                            class="col-span-3 min-h-[65px] [field-sizing:content]"
                            aria-label="Ablauf der Phase"
                            placeholder="Was passiert in dieser Phase? Wer macht was?"
                            :data-bf="`phase.${i}.text`"
                          />
                          <label
                            v-if="mapDraft?.view"
                            class="col-span-3 flex items-center gap-2 text-[12px] text-ink-muted"
                          >
                            PLANOPS-Phase
                            <EuInput
                              :model-value="p.mapPhase ?? ''"
                              type="number"
                              min="0"
                              max="99"
                              size="s"
                              class="w-20"
                              :aria-label="`PLANOPS-Phase für Phase ${i + 1}`"
                              @update:model-value="(x: string | number | null | undefined) => setMapPhase(p, x)"
                            />
                            <span class="text-ink-dim">leer = Gesamtkarte</span>
                          </label>
                        </div>
                        <div class="flex flex-wrap gap-2">
                          <EuButton
                            size="s"
                            variant="ghost"
                            @click="edit.phasen!.push({ name: '', trigger: '', text: '' })"
                          >
                            + Phase
                          </EuButton>
                          <EuInput
                            as="select"
                            size="s"
                            value=""
                            aria-label="Phasen-Vorlage"
                            data-testid="briefing-phase-template"
                            @change="phaseTemplate"
                          >
                            <option value="">
                              Vorlage übernehmen …
                            </option>
                            <optgroup
                              v-if="tpl.global.phases.length"
                              label="Für alle"
                            >
                              <option
                                v-for="(t, ti) in tpl.global.phases"
                                :key="ti"
                                :value="`global:${ti}`"
                              >
                                {{ t.name }} ({{ t.phases.length }})
                              </option>
                            </optgroup>
                            <optgroup
                              v-if="tpl.own.phases.length"
                              label="Meine"
                            >
                              <option
                                v-for="(t, ti) in tpl.own.phases"
                                :key="ti"
                                :value="`own:${ti}`"
                              >
                                {{ t.name }} ({{ t.phases.length }})
                              </option>
                            </optgroup>
                          </EuInput>
                          <EuButton
                            v-if="phaseSaveName === null && edit.phasen!.length"
                            size="s"
                            variant="ghost"
                            @click="phaseSaveName = ''"
                          >
                            Als eigene Vorlage sichern
                          </EuButton>
                          <span
                            v-else-if="phaseSaveName !== null"
                            class="flex flex-wrap gap-2"
                          >
                            <EuInput
                              v-model="phaseSaveName"
                              size="s"
                              maxlength="60"
                              placeholder="Name der Vorlage"
                              aria-label="Name der eigenen Phasen-Vorlage"
                              @keydown.enter.prevent="savePhasesAsOwn"
                            />
                            <EuButton
                              size="s"
                              variant="accent"
                              :disabled="!phaseSaveName.trim()"
                              @click="savePhasesAsOwn"
                            >Sichern</EuButton>
                            <EuButton
                              size="s"
                              variant="ghost"
                              @click="phaseSaveName = null"
                            >Abbrechen</EuButton>
                          </span>
                        </div>
                      </template>
                      <ol
                        v-else-if="data.phasen?.length"
                        class="m-0 flex flex-col gap-2 pl-5 text-[14px]"
                      >
                        <li
                          v-for="(p, i) in data.phasen"
                          :key="i"
                        >
                          <strong>{{ r(p.name) }}</strong> <span class="text-ink-muted">({{ r(p.trigger) }})</span> – {{ r(p.text) }}
                        </li>
                      </ol>
                      <p
                        v-else
                        class="m-0 text-[14px] text-ink-dim"
                      >
                        Keine Phasen.
                      </p>
                    </div>
                    <div>
                      <p class="m-0 mb-1 text-[13px] font-semibold text-ink-soft">
                        Aufträge je Team
                      </p>
                      <div
                        v-for="t in teams"
                        :key="t.key"
                        class="mb-2"
                      >
                        <template v-if="edit">
                          <EuField :label="t.name">
                            <EuInput
                              v-model="edit.tasks![t.key]"
                              size="s"
                              :data-bf="`task.${t.key}`"
                            />
                          </EuField>
                        </template>
                        <p
                          v-else-if="data.tasks?.[t.key]"
                          class="m-0 text-[14px]"
                        >
                          <strong>{{ t.name }}:</strong> {{ r(data.tasks[t.key]) }}
                        </p>
                      </div>
                    </div>
                  </template>

                  <p
                    v-if="sec.n === '5' && radio"
                    class="m-0 text-[13px] text-ink-muted"
                  >
                    Funknetze, Geräte und Frequenzen kommen aus der Slotliste. Ändern direkt in der Ansicht unter „5. Führung &amp; Fernmeldewesen“ mit „Funk anpassen“.
                  </p>
                  <template v-else-if="sec.n === '5'">
                    <table class="w-full border-collapse text-[13px]">
                      <thead>
                        <tr class="text-left">
                          <th
                            v-for="h in ['Netz', 'Funkgerät', 'Kanal / Frequenz', 'Führer']"
                            :key="h"
                            class="border-b border-line py-2 pr-3 font-mono text-[11px] font-normal uppercase tracking-[0.12em] text-ink-muted"
                          >
                            {{ h }}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr
                          v-for="n in nets"
                          :key="n.key"
                          class="border-b border-line last:border-b-0"
                        >
                          <td class="py-2 pr-3">
                            {{ n.net }}
                          </td>
                          <td class="py-2 pr-3">
                            <EuInput
                              v-if="edit"
                              v-model="edit.radio![n.key]"
                              size="s"
                              :placeholder="n.radio"
                              :aria-label="`Funkgerät ${n.net}`"
                            />
                            <template v-else>
                              {{ n.radio || '–' }}
                            </template>
                          </td>
                          <td class="py-2 pr-3 font-mono">
                            <EuInput
                              v-if="edit"
                              v-model="edit.nets![n.key]"
                              size="s"
                              :aria-label="`Kanal ${n.net}`"
                            />
                            <template v-else>
                              {{ n.channel || '–' }}
                            </template>
                          </td>
                          <td class="py-2 text-ink-soft">
                            {{ n.lead }}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </template>
                </div>
              </EuCard>
            </template>
          </div>

          <!-- Ansicht wie in der Demo: ein Befehl, nummerierte Abschnitte, leere Felder als [Hinweis] -->
          <EuCard
            v-if="(!edit || preview) && blockMode"
            data-testid="briefing-view"
            :class="mainCol"
          >
            <EuCardHead>
              <EuLabel>BRIEFING · {{ (v('Mission') || 'Mission').toUpperCase() }}</EuLabel>
              <span
                v-if="stand"
                class="font-mono text-[11px] text-ink-muted"
              >Stand: {{ stand }}</span>
            </EuCardHead>
            <div class="p-5">
              <BriefingBlocksView
                :blocks="shown.blocks ?? []"
                :vars="vars"
                :teams="teams"
                :mission-id="missionId"
                :schedule="schedule"
                :attachments="attachments"
                :preview="preview"
                :draft="draft"
                :vehicles="vehiclesShown"
                :mark-vis="!!seesAll || !!edit"
              >
                <template #funk>
                  <MissionRadioPlan
                    v-if="radio"
                    ref="radioPlan"
                    :mission-id="missionId"
                    :radio="radio"
                    @saved="emit('saved')"
                  />
                  <BriefingNetsTable
                    v-else-if="nets.length"
                    :nets="nets"
                  />
                </template>
                <template
                  v-if="shown.map?.view && !draft"
                  #karte
                >
                  <MissionBriefingMap
                    :mission-id="missionId"
                    :map="shown.map"
                    :phases="mapPhases"
                    :can-edit="canEdit"
                  />
                </template>
              </BriefingBlocksView>
            </div>
          </EuCard>
          <EuCard
            v-else-if="!edit || preview"
            data-testid="briefing-view"
          >
            <EuCardHead>
              <EuLabel>OPERATION ORDER · 5-PUNKTE-BEFEHL</EuLabel>
              <span
                v-if="stand"
                class="font-mono text-[11px] text-ink-muted"
              >Stand: {{ stand }}</span>
            </EuCardHead>
            <div class="flex flex-col p-5">
              <section class="border-b border-line pb-4">
                <h3 class="m-0 mb-3 font-display text-[20px] font-bold uppercase">
                  <span class="text-accent-text">1.</span> Lage
                </h3>
                <dl class="m-0 grid grid-cols-[150px_minmax(0,1fr)] gap-x-4 gap-y-2 text-[14px] max-sm:grid-cols-1">
                  <dt class="text-ink-muted">
                    a) Feindlage
                  </dt>
                  <dd class="m-0 whitespace-pre-line">
                    <span v-if="shown.feind">{{ r(shown.feind) }}</span><span
                      v-else
                      class="text-ink-dim"
                    >[{{ HINT.feind }}]</span>
                  </dd>
                  <dt class="text-ink-muted">
                    b) Eigene Lage
                  </dt>
                  <dd class="m-0">
                    {{ v('Eigene Kräfte') || '–' }}
                  </dd>
                  <dt class="text-ink-muted">
                    c) Zivile Lage
                  </dt>
                  <dd class="m-0 whitespace-pre-line">
                    <span v-if="shown.zivil">{{ r(shown.zivil) }}</span><span
                      v-else
                      class="text-ink-dim"
                    >[{{ HINT.zivil }}]</span>
                  </dd>
                  <dt class="text-ink-muted">
                    d) Gelände &amp; Wetter
                  </dt>
                  <dd class="m-0 whitespace-pre-line">
                    {{ v('Karte') }}<template v-if="v('Karte')">
                      ·
                    </template><span v-if="shown.gelaende">{{ r(shown.gelaende) }}</span><span
                      v-else
                      class="text-ink-dim"
                    >[{{ HINT.gelaende }}]</span>
                  </dd>
                </dl>
              </section>

              <section class="border-b border-line py-4">
                <h3 class="m-0 mb-3 font-display text-[20px] font-bold uppercase">
                  <span class="text-accent-text">2.</span> Auftrag
                </h3>
                <p
                  class="m-0 whitespace-pre-line border-l-[3px] border-accent bg-bg px-4 py-3 text-[16px]"
                  :class="shown.auftrag ? 'text-ink' : 'text-ink-dim'"
                >
                  {{ shown.auftrag ? r(shown.auftrag) : `[${HINT.auftrag}]` }}
                </p>
              </section>

              <section class="border-b border-line py-4">
                <h3 class="m-0 mb-3 font-display text-[20px] font-bold uppercase">
                  <span class="text-accent-text">3.</span> Durchführung
                </h3>
                <dl class="m-0 grid grid-cols-[150px_minmax(0,1fr)] gap-x-4 gap-y-2 text-[14px] max-sm:grid-cols-1">
                  <dt class="text-ink-muted">
                    a) Absicht
                  </dt>
                  <dd class="m-0 whitespace-pre-line">
                    <span v-if="shown.absicht">{{ r(shown.absicht) }}</span><span
                      v-else
                      class="text-ink-dim"
                    >[{{ HINT.absicht }}]</span>
                  </dd>
                </dl>
                <p class="mt-3 mb-1.5 text-[14px] text-ink-muted">
                  b) Phasen
                </p>
                <!-- Phasen als Leiste nebeneinander, jede mit Auslöser und Text -->
                <ol
                  v-if="shown.phasen?.length"
                  class="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2 p-0"
                >
                  <li
                    v-for="(ph, i) in shown.phasen"
                    :key="i"
                    class="flex flex-col gap-1 rounded-md border border-line border-t-[3px] border-t-accent bg-bg px-3 py-2.5"
                  >
                    <span class="font-mono text-[11px] tracking-[0.08em] text-accent-text">PHASE {{ String(i + 1).padStart(2, '0') }}</span>
                    <strong class="text-[14px] uppercase">{{ r(ph.name) }}</strong>
                    <span
                      v-if="ph.trigger"
                      class="text-[12px] text-ink-muted"
                    >{{ r(ph.trigger) }}</span>
                    <span
                      v-if="ph.text"
                      class="whitespace-pre-line text-[13px] text-ink-soft"
                    >{{ r(ph.text) }}</span>
                  </li>
                </ol>
                <p
                  v-else
                  class="m-0 rounded-md border border-line px-3 py-2.5 text-[14px] text-ink-dim"
                >
                  [Phase 1 – Verlegen · Phase 2 – Durchführen · Phase 3 – Ausweichen/Exfil]
                </p>
                <template v-if="teams.length">
                  <p class="mt-3 mb-1.5 text-[14px] text-ink-muted">
                    c) Aufträge an Teileinheiten
                  </p>
                  <dl class="m-0 grid grid-cols-[150px_minmax(0,1fr)] rounded-md border border-line text-[14px]">
                    <template
                      v-for="t in teams"
                      :key="t.key"
                    >
                      <dt class="border-b border-line px-3 py-2.5 font-display text-[15px] font-bold uppercase [&:nth-last-child(2)]:border-b-0">
                        {{ t.name }}
                      </dt>
                      <dd
                        class="m-0 whitespace-pre-line border-b border-line px-3 py-2.5 last:border-b-0"
                        :class="shown.tasks?.[t.key] ? '' : 'text-ink-dim'"
                      >
                        {{ shown.tasks?.[t.key] ? r(shown.tasks[t.key]) : `[Auftrag für ${t.name}]` }}
                      </dd>
                    </template>
                  </dl>
                </template>
              </section>

              <section class="border-b border-line py-4">
                <h3 class="m-0 mb-3 font-display text-[20px] font-bold uppercase">
                  <span class="text-accent-text">4.</span> Einsatzunterstützung
                </h3>
                <dl class="m-0 grid grid-cols-[150px_minmax(0,1fr)] gap-x-4 gap-y-2 text-[14px] max-sm:grid-cols-1">
                  <template v-if="v('Loadout')">
                    <dt class="text-ink-muted">
                      Loadout
                    </dt>
                    <dd class="m-0">
                      {{ v('Loadout') }}
                    </dd>
                  </template>
                  <dt class="text-ink-muted">
                    Sanitätsdienst
                  </dt>
                  <dd class="m-0 whitespace-pre-line">
                    <span v-if="shown.sanitaet">{{ r(shown.sanitaet) }}</span><span
                      v-else
                      class="text-ink-dim"
                    >[{{ HINT.sanitaet }}]</span>
                  </dd>
                  <dt class="text-ink-muted">
                    Versorgung
                  </dt>
                  <dd class="m-0 whitespace-pre-line">
                    <span v-if="shown.versorgung">{{ r(shown.versorgung) }}</span><span
                      v-else
                      class="text-ink-dim"
                    >[{{ HINT.versorgung }}]</span>
                  </dd>
                </dl>
              </section>

              <section class="pt-4">
                <h3 class="m-0 mb-3 font-display text-[20px] font-bold uppercase">
                  <span class="text-accent-text">5.</span> Führung &amp; Fernmeldewesen
                </h3>
                <MissionRadioPlan
                  v-if="radio"
                  ref="radioPlan"
                  :mission-id="missionId"
                  :radio="radio"
                  @saved="emit('saved')"
                />
                <div
                  v-else
                  class="overflow-x-auto rounded-md border border-line"
                >
                  <table class="w-full border-collapse text-[13px]">
                    <thead>
                      <tr class="text-left">
                        <th
                          v-for="h in ['Netz', 'Funkgerät', 'Frequenz / Kanal', 'Führung']"
                          :key="h"
                          class="border-b border-line px-3 py-2.5 font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-ink-muted"
                        >
                          {{ h }}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="n in nets"
                        :key="n.key"
                        class="border-b border-line last:border-b-0"
                      >
                        <td class="px-3 py-2.5 font-semibold">
                          {{ n.net }}
                        </td>
                        <td class="px-3 py-2.5 font-mono text-[11px] text-ink-soft">
                          {{ n.radio || '–' }}
                        </td>
                        <td
                          class="px-3 py-2.5 font-mono text-[11px]"
                          :class="n.channel ? '' : 'text-ink-dim'"
                        >
                          {{ n.channel || '[CH]' }}
                        </td>
                        <td class="px-3 py-2.5">
                          {{ n.lead }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p
                  class="mt-3 mb-0 whitespace-pre-line text-[14px]"
                  :class="shown.codes ? 'text-ink' : 'text-ink-dim'"
                >
                  {{ shown.codes ? r(shown.codes) : `[${HINT.codes}]` }}
                </p>
              </section>
            </div>
          </EuCard>
          <!-- Live-Vorschau: im Vollbild dritte Spalte, kompakt rechts unter der Bibliothek (in der Seitenspalte) -->
          <EuCard
            v-if="bEdit && !preview && edit?.blocks && isFull"
            class="sticky top-0 order-3 max-h-[calc(100vh-1rem)] self-start overflow-y-auto max-[1100px]:static max-[1100px]:col-span-full max-[1100px]:max-h-none"
            data-testid="briefing-live-preview"
          >
            <EuCardHead>
              <EuLabel>VORSCHAU</EuLabel>
              <span class="text-[12px] text-ink-muted">Live, mit Sichtbarkeits-Markierung</span>
            </EuCardHead>
            <div class="p-5">
              <BriefingBlocksView
                :blocks="edit.blocks"
                :vars="vars"
                :teams="teams"
                :mission-id="missionId"
                :schedule="schedule"
                :attachments="attachments"
                preview
                :draft="draft"
                :vehicles="vehiclesShown"
                mark-vis
              >
                <template #funk>
                  <BriefingNetsTable
                    v-if="nets.length"
                    :nets="nets"
                  />
                </template>
              </BriefingBlocksView>
            </div>
          </EuCard>
          <!-- Im Baukasten steht Further Reading im Baustein „Weiterführendes“ (ohne Baustein bleibt der Abschnitt) -->
          <MissionBriefingReading
            v-if="readingOn && edit && !preview && !blockMode"
            v-model="edit.reading"
            editing
          />
          <MissionBriefingReading
            v-else-if="(!edit || preview) && shown.reading?.length && !hasBlock('lesen')"
            :links="shown.reading"
            :class="mainCol"
          />
        </div>

        <aside
          class="flex min-w-0 flex-col gap-4"
          :class="bEdit ? asideCls : draft ? 'order-first' : edit ? '' : 'xl:sticky xl:top-36 xl:col-start-1 xl:row-start-1 xl:max-h-[calc(100vh-160px)] xl:self-start xl:overflow-y-auto'"
        >
          <template v-if="bEdit && !preview && edit?.blocks">
            <!-- Vollbild: eingeklappte Bibliothek als schmale Leiste -->
            <button
              v-if="isFull && !libFullOpen"
              type="button"
              class="flex w-11 cursor-pointer flex-col items-center gap-2.5 rounded-md border border-dashed border-line-strong bg-surface-200 py-3 text-ink-muted hover:border-accent hover:text-accent-text"
              title="Bibliothek öffnen"
              data-testid="builder-library-rail"
              @click="libFullOpen = true"
            >
              <EuGlyph name="chevron-right" />
              <span class="font-mono text-[11px] uppercase tracking-[0.12em] [writing-mode:vertical-rl]">Bibliothek · {{ edit.blocks.length }} / {{ BRIEFING_BLOCK_MAX }}</span>
            </button>
            <BriefingLibrary
              v-else-if="isFull"
              v-model:open="libFullOpen"
              :blocks="edit.blocks"
              :has-open="!!builderOpen"
              max-h="max-h-[calc(100vh-330px)]"
              @add="t => builder?.add(t)"
            />
            <BriefingLibrary
              v-else
              v-model:open="libOpen"
              class="order-1"
              :blocks="edit.blocks"
              :has-open="!!builderOpen"
              grid
              max-h="max-h-[340px] @max-[759px]:max-h-[360px]"
              @add="t => builder?.add(t)"
            />
            <!-- Kompakt: Live-Vorschau unter der Bibliothek, läuft beim Scrollen mit (einspaltig über den Reiter „Vorschau“) -->
            <EuCard
              v-if="!isFull"
              class="sticky z-10 order-2 overflow-y-auto @max-[759px]:hidden"
              :class="draft ? 'top-3 max-h-[calc(100vh-1.5rem)]' : 'top-36 max-h-[calc(100vh-10rem)]'"
              data-testid="briefing-live-preview"
            >
              <EuCardHead>
                <EuLabel>VORSCHAU</EuLabel>
                <span class="text-[12px] text-ink-muted">Live, mit Sichtbarkeits-Markierung</span>
              </EuCardHead>
              <div class="p-5">
                <BriefingBlocksView
                  :blocks="edit.blocks"
                  :vars="vars"
                  :teams="teams"
                  :mission-id="missionId"
                  :schedule="schedule"
                  :attachments="attachments"
                  preview
                  :draft="draft"
                  :vehicles="vehiclesShown"
                  mark-vis
                >
                  <template #funk>
                    <BriefingNetsTable
                      v-if="nets.length"
                      :nets="nets"
                    />
                  </template>
                </BriefingBlocksView>
              </div>
            </EuCard>
          </template>
          <template v-if="!draft && !bEdit">
            <EuCard
              v-if="!hasBlock('kette')"
              label="KOMMANDOKETTE"
            >
              <div
                v-for="c in chain"
                :key="c.label"
                class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-[14px] last:border-b-0"
              >
                <span class="text-ink-soft">{{ c.label }}</span>
                <span :class="c.value ? 'font-semibold' : 'text-ink-muted'">{{ c.value || 'offen' }}</span>
              </div>
            </EuCard>
            <EuCard
              v-if="updates.length"
              label="BRIEFING-UPDATES"
            >
              <div
                v-for="([l, d], i) in updates"
                :key="l"
                class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 text-[13px] last:border-b-0"
              >
                <span><span class="font-mono text-accent-text">{{ l }}</span> {{ d }}</span>
                <span class="font-mono text-[10px] text-ink-muted">{{ (upsPassed ?? 0) > i ? 'veröffentlicht' : 'geplant' }}</span>
              </div>
            </EuCard>
            <div
              v-if="radio?.card && !edit"
              class="-order-3"
            >
              <MissionRadioCard
                :card="radio.card"
                :can-edit="radio.canEditAll || radio.editGroups.length > 0"
                @edit="editRadio"
              />
            </div>
            <div
              v-if="data.map && !hasBlock('karte')"
              :class="edit ? '' : '-order-2'"
            >
              <MissionBriefingMap
                :mission-id="missionId"
                :map="data.map"
                :phases="blockMode ? mapPhases : data.phasen ?? []"
                :can-edit="canEdit"
              />
            </div>
          </template>
          <EuCard
            v-if="!(isFull && !libFullOpen)"
            :label="bEdit ? undefined : 'ANLAGEN'"
            data-testid="briefing-attachments"
            :class="bEdit ? sideLow : edit ? '' : '-order-1'"
          >
            <BriefingFold
              v-if="bEdit"
              v-model="attOpen"
              title="Anlagen"
              :extra="`${attachments?.length ?? 0} ${attachments?.length === 1 ? 'Datei' : 'Dateien'}`"
              testid="briefing-attachments-toggle"
            />
            <template v-if="!bEdit || attOpen">
              <div
                class="flex flex-col gap-2.5 px-4 pt-3"
                :class="draft ? 'pb-3' : ''"
              >
                <figure
                  v-for="a in imageAtts"
                  :key="a.id"
                  class="m-0 flex flex-col gap-1.5"
                  data-testid="briefing-attachment"
                >
                  <a
                    :href="a.url"
                    target="_blank"
                    rel="noopener"
                    class="block overflow-hidden rounded-md border border-line bg-bg"
                  >
                    <img
                      :src="a.url"
                      :alt="a.title"
                      loading="lazy"
                      class="block w-full object-contain"
                      :class="bEdit ? 'max-h-28' : edit ? 'max-h-60' : 'max-h-[420px]'"
                    >
                  </a>
                  <figcaption class="flex items-center justify-between gap-2 text-[12px] text-ink-muted">
                    <span>{{ a.title }}</span>
                    <EuButton
                      v-if="canEdit"
                      size="s"
                      variant="danger"
                      :disabled="attBusy"
                      :aria-label="`Anlage ${a.title} entfernen`"
                      @click="removeAtt(a.id)"
                    >
                      Entfernen
                    </EuButton>
                  </figcaption>
                </figure>
                <ul
                  v-if="docAtts.length"
                  class="m-0 flex list-none flex-col gap-1 p-0"
                  data-testid="briefing-docs"
                >
                  <li
                    v-for="a in docAtts"
                    :key="a.id"
                    class="flex items-center gap-2 rounded-sm border border-line bg-bg px-2.5 py-2"
                    data-testid="briefing-doc"
                  >
                    <EuGlyph
                      name="paperclip"
                      class="text-ink-muted"
                    />
                    <a
                      :href="a.url"
                      target="_blank"
                      rel="noopener"
                      class="flex min-w-0 flex-1 flex-col text-ink no-underline hover:underline"
                    >
                      <span class="truncate text-[13px]">{{ a.title }}</span>
                      <span class="font-mono text-[11px] text-ink-dim">{{ briefingFileType(a.mime ?? '')?.label ?? 'Datei' }}{{ a.bytes ? ` · ${fmtBytes(a.bytes)}` : '' }}</span>
                    </a>
                    <EuButton
                      v-if="canEdit"
                      size="s"
                      variant="danger"
                      :disabled="attBusy"
                      :aria-label="`Anlage ${a.title} entfernen`"
                      @click="removeAtt(a.id)"
                    >
                      Entfernen
                    </EuButton>
                  </li>
                </ul>
                <div
                  v-if="!attachments?.length && !canEdit && !data.map"
                  class="flex h-24 items-center justify-center rounded-md border border-dashed border-line-strong font-mono text-[11px] text-ink-dim"
                >
                  Keine Lagekarte hinterlegt
                </div>
                <div
                  v-if="canEdit"
                  class="flex flex-col gap-2 rounded-md border border-dashed border-line-strong p-3"
                >
                  <EuInput
                    v-model="attTitle"
                    size="s"
                    aria-label="Titel der Anlage"
                    :placeholder="readingOn ? 'Titel, z. B. Lagekarte oder Hintergrund-PDF' : 'Titel, z. B. Lagekarte oder Operationsskizze'"
                  />
                  <input
                    ref="fileInput"
                    type="file"
                    :accept="fileAccept"
                    class="hidden"
                    data-testid="attachment-file"
                    @change="upload"
                  >
                  <EuButton
                    size="s"
                    class="self-start"
                    :disabled="attBusy"
                    @click="fileInput?.click()"
                  >
                    {{ readingOn ? 'Datei hochladen' : 'Bild hochladen (PNG, JPG, WebP, max. 3 MB)' }}
                  </EuButton>
                  <p
                    v-if="readingOn"
                    class="m-0 text-[11px] text-ink-dim"
                  >
                    Bilder (PNG, JPG, WebP, GIF) bis 3 MB, PDF, Word, Excel, PowerPoint und OpenDocument bis 10 MB.
                  </p>
                </div>
              </div>
              <EuButton
                v-if="!draft"
                variant="ghost"
                size="s"
                :to="modsetVersion ? `/portal/modset?version=${encodeURIComponent(modsetVersion)}` : '/portal/modset'"
                class="mx-4 my-2 self-start text-[14px] font-normal"
              >
                Modset-Preset (HTML){{ modsetVersion ? ` ${modsetVersion}` : '' }} <EuGlyph name="arrow-right" />
              </EuButton>
            </template>
          </EuCard>
          <EuCard
            v-if="canEdit && !(isFull && !libFullOpen)"
            :label="bEdit ? undefined : 'PLATZHALTER'"
            :class="bEdit ? sideLow : ''"
          >
            <BriefingFold
              v-if="bEdit"
              v-model="phOpen"
              title="Platzhalter"
              extra="Klick fügt ein"
              testid="briefing-vars-toggle"
            />
            <EuButton
              v-if="draft && !bEdit"
              size="s"
              variant="ghost"
              class="mx-4 my-2 self-start"
              :aria-expanded="varsOpen"
              @click="varsOpen = !varsOpen"
            >
              <EuGlyph :name="varsOpen ? 'chevron-down' : 'chevron-right'" /> Automatische Platzhalter anzeigen
            </EuButton>
            <div
              v-if="bEdit ? phOpen : varsOpen"
              class="flex flex-col gap-3 p-4 text-[12px]"
            >
              <p
                v-if="edit && !preview"
                class="m-0 text-ink-muted"
                :class="varHint ? 'text-gold-text' : ''"
              >
                {{ varHint ? 'Erst in ein Textfeld klicken, dann den Platzhalter wählen.' : 'Klick auf einen Platzhalter fügt ihn an der Cursorposition ein.' }}
              </p>
              <template v-else>
                <EuNotice
                  v-if="open.manual.length"
                  variant="warn"
                >
                  Noch selbst zu ersetzen: {{ open.manual.join(' ') }}
                </EuNotice>
                <p
                  v-if="open.pending.length"
                  class="m-0 text-ink-muted"
                >
                  Füllt sich noch: {{ open.pending.join(' ') }}
                </p>
              </template>
              <div
                v-for="g in vars"
                :key="g.title"
              >
                <EuLabel
                  as="p"
                  class="m-0 mb-1"
                >
                  {{ g.title.toUpperCase() }}
                </EuLabel>
                <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
                  <template
                    v-for="i in g.items"
                    :key="i.name"
                  >
                    <dt class="font-mono text-ink-dim">
                      <button
                        v-if="edit && !preview"
                        type="button"
                        class="cursor-pointer border-0 bg-transparent p-0 font-mono text-accent-text hover:underline"
                        :title="`[${i.name}] an der Cursorposition einfügen`"
                        @mousedown.prevent
                        @click="insertVar(i.name)"
                      >
                        [{{ i.name }}]
                      </button>
                      <template v-else>
                        [{{ i.name }}]
                      </template>
                    </dt>
                    <dd class="m-0 truncate text-ink-soft">
                      {{ i.value || '—' }}
                    </dd>
                  </template>
                </dl>
              </div>
            </div>
          </EuCard>
        </aside>
      </div>
    </div>
  </Teleport>
</template>

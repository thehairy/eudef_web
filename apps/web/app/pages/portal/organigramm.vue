<script setup lang="ts">
/*
 * 03.1 Organigramm wie in der Demo (Baum mit NATO-Zeichen, MG-12 bis MG-14): füllt sich aus den Dienstposten.
 * Führung oben links/rechts verteilt, darunter je Abteilung eine Spalte fester Breite an einer Sammelschiene,
 * egal wie viele Abteilungen es gibt (die Schiene setzt sich aus den Spalten zusammen). Ist der Bereich schmal,
 * hängt alles untereinander an einem Stamm links. Zoom (Knöpfe, Strg/⌘ + Mausrad, Touchpad), Verschieben mit der Maus,
 * Ansicht „Ausführlich“ oder „Kompakt“ (gleicher Baum, kleinere Zeichen, Schrift und Abstände).
 */
import type { OrgNodeView } from '~/components/OrgNode.vue'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Organigramm · EUDEF', robots: 'noindex' })

const { data } = await useFetch('/api/org/chart')
type Dept = NonNullable<typeof data.value>[number]
type Slot = Dept['lead'][number]
type Holder = Slot['holders'][number]

const view = useCookie<'full' | 'compact'>('eu-org-view', { default: () => 'full', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
const compact = computed(() => view.value === 'compact')

const node = (n: Partial<OrgNodeView> & Pick<OrgNodeView, 'key' | 'l1'>): OrgNodeView =>
  ({ adm: true, inf: false, vac: false, insignia: null, rankName: '', ech: '', l2: '', to: null, kids: [], ...n })
const label = (h: Holder) => `${h.rank?.abbr ?? ''} ${h.callsign}`.trim()
const summary = (ks: OrgNodeView[]) => `${ks.filter(x => !x.vac).length} besetzt · ${ks.filter(x => x.vac).length} vakant`

/* Knoten je Posten: alle Inhaber, danach „vakant“ bis zur Soll-Stärke (Demo postNodes).
   `unique`: wer schon oben steht, erscheint nicht noch einmal. */
function postNodes(slots: Pick<Slot, 'title' | 'post' | 'target' | 'holders'>[], unique = false): OrgNodeView[] {
  const out: OrgNodeView[] = []
  const seen = new Set<number>()
  slots.forEach((sl, si) => {
    const title = sl.title || sl.post
    const holders = unique ? sl.holders.filter(h => !seen.has(h.id) && seen.add(h.id)) : sl.holders
    const open = Math.max(0, sl.target - sl.holders.length)
    for (const h of holders) {
      out.push(node({ key: `h${si}-${h.id}`, adm: !h.rank?.insignia, insignia: h.rank?.insignia ?? null, rankName: h.rank?.name ?? '', l1: label(h), l2: title, to: `/portal/mitglieder/${h.id}` }))
    }
    for (let k = 0; k < open; k++) out.push(node({ key: `v${si}-${k}`, vac: true, l1: 'vakant', l2: title }))
  })
  return out
}

const command = computed(() => data.value?.find(d => d.kind === 'command') ?? null)
const cmdNodes = computed(() => (command.value ? postNodes(command.value.lead, true) : []))

const cols = computed(() => (data.value ?? []).filter(d => d.kind !== 'command').map((d) => {
  let items = postNodes(d.lead)
  for (const sec of d.sections) {
    const ks = postNodes(sec.slots)
    if (!sec.name) items = items.concat(ks)
    else items.push(node({ key: `s${sec.id}`, l1: sec.name, l2: summary(ks), kids: ks }))
  }
  for (const u of d.units) {
    const strength = `${u.strength} ${u.strength === 1 ? 'Mitglied' : 'Mitglieder'}`
    const lead = u.leadPost ? postNodes([{ title: u.leadPost, post: u.leadPost, target: 1, holders: u.lead }]) : []
    items.push(node({ key: `u${u.id}`, adm: false, inf: true, ech: '•••', l1: u.name, l2: strength, to: `/portal/oes?oe=${u.id}`, kids: lead }))
  }
  const head = node({ key: `d${d.id}`, adm: d.kind !== 'oe', inf: d.kind === 'oe', l1: d.staffCode || d.code, l2: d.name })
  return { id: d.id, head, items }
}))

/* ------------------------------------------------------------------ Zoom und Verschieben */
const viewport = ref<HTMLElement>()
const chart = ref<HTMLElement>()
const zoom = ref(1)
const MIN = 0.4
const MAX = 1.6
const clamp = (z: number) => Math.min(MAX, Math.max(MIN, z))
/**
 * Zoom auf `z`; der Punkt (ax, ay) im sichtbaren Ausschnitt (Standard: Mitte) bleibt, wo er ist.
 * Zeichnet sofort (Stil direkt am Element) und setzt die Scroll-Position im selben Frame, damit nichts springt.
 */
function setZoom(z: number, ax?: number, ay?: number) {
  const vp = viewport.value
  const el = chart.value
  const next = clamp(z)
  if (!vp || !el) return (zoom.value = next)
  const x = ax ?? vp.clientWidth / 2
  const y = ay ?? vp.clientHeight / 2
  const cx = (vp.scrollLeft + x) / zoom.value
  const cy = (vp.scrollTop + y) / zoom.value
  el.style.zoom = String(next)
  zoom.value = next
  vp.scrollLeft = cx * next - x
  vp.scrollTop = cy * next - y
}
const step = (dir: 1 | -1) => setZoom(Math.round((zoom.value + dir * 0.1) * 10) / 10)
/*
 * Breiter Baum braucht Spalten fester Breite (w-60 bzw. kompakt w-52, Lücke 28 px). Passt er selbst mit 45 % nicht
 * in den Bereich (Tablet, Handy, sehr viele Abteilungen), hängt alles untereinander am Stamm (ohne Container-Query).
 */
const stacked = ref(false)
const naturalWidth = () => Math.max(720, cols.value.length * ((compact.value ? 208 : 240) + 28) - 28 + 40)
/** Einpassen: ganze Breite sichtbar, höchstens 100 % */
function fit() {
  const vp = viewport.value
  if (!vp) return
  const z = (vp.clientWidth - 2) / naturalWidth()
  stacked.value = z < 0.45
  zoom.value = stacked.value ? 1 : clamp(Math.min(1, z))
  if (chart.value) chart.value.style.zoom = String(zoom.value)
  nextTick(() => (vp.scrollLeft = 0))
}
/* Strg/⌘ + Mausrad bzw. Zwei-Finger-Zoom am Touchpad: stufenlos zur Mausposition, höchstens einmal je Frame */
let pending = 0
let frame = 0
function wheel(e: WheelEvent) {
  if (!e.ctrlKey && !e.metaKey) return
  e.preventDefault()
  pending += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
  const rect = viewport.value!.getBoundingClientRect()
  const ax = e.clientX - rect.left
  const ay = e.clientY - rect.top
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    setZoom(zoom.value * Math.exp(-pending * 0.0015), ax, ay)
    pending = 0
  })
}
/* Verschieben mit gedrückter Maustaste (nur Maus, nicht auf Links); kein Markieren von Text dabei */
const dragging = ref(false)
let drag: { x: number, y: number, l: number, t: number, id: number } | null = null
function down(e: PointerEvent) {
  const vp = viewport.value
  if (stacked.value || e.pointerType !== 'mouse' || e.button !== 0 || (e.target as HTMLElement).closest('a,button') || !vp) return
  e.preventDefault()
  drag = { x: e.clientX, y: e.clientY, l: vp.scrollLeft, t: vp.scrollTop, id: e.pointerId }
}
function move(e: PointerEvent) {
  const vp = viewport.value
  if (!drag || !vp) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (!dragging.value && Math.hypot(dx, dy) < 4) return
  if (!dragging.value) {
    dragging.value = true
    vp.setPointerCapture(drag.id)
  }
  vp.scrollLeft = drag.l - dx
  vp.scrollTop = drag.t - dy
}
function up() {
  if (drag && viewport.value?.hasPointerCapture(drag.id)) viewport.value.releasePointerCapture(drag.id)
  drag = null
  dragging.value = false
}
let ro: ResizeObserver | null = null
let lastWidth = 0
onMounted(() => {
  nextTick(fit)
  // Bei geänderter Breite (Fenster, Drehen) neu einpassen
  ro = new ResizeObserver(() => {
    const w = viewport.value?.clientWidth ?? 0
    if (Math.abs(w - lastWidth) > 40) {
      lastWidth = w
      fit()
    }
  })
  if (viewport.value) ro.observe(viewport.value)
})
onBeforeUnmount(() => ro?.disconnect())
watch(view, () => nextTick(fit))

/* ------------------------------------------------------------------ Linien */
// Spalte: schmal Abzweig vom Stamm links, breit Stich nach oben und Schienenstück über Spalte + halbe Lücke (gap-7)
const colCls = 'relative min-w-0 flex-none pt-6 before:absolute before:-left-7 before:top-[39px] before:w-7 before:border-t before:border-line-control after:absolute after:-left-7 after:top-0 after:bottom-0 after:border-l after:border-line-control last:after:bottom-auto last:after:h-[39px] @xl/org:pt-0 @xl/org:before:left-[23px] @xl/org:before:-top-6 @xl/org:before:h-6 @xl/org:before:w-0 @xl/org:before:border-l @xl/org:before:border-t-0 @xl/org:after:-left-3.5 @xl/org:after:-right-3.5 @xl/org:after:-top-6 @xl/org:after:bottom-auto @xl/org:after:h-0 @xl/org:after:border-l-0 @xl/org:after:border-t @xl/org:first:after:left-[23px] @xl/org:last:after:right-[calc(100%-23px)] @xl/org:last:after:h-0'
// Ast im Baum einer Spalte: Abzweig auf Höhe der Zeichenmitte, senkrechte Linie bis zum nächsten Ast.
// Die Linie unter dem Abteilungskopf (immer volle Größe) liegt bei 23 px, unter kompakten Knoten bei 17 px.
const ulTop = 'm-0 list-none p-0 pl-[34px]'
const ulCls = computed(() => ['m-0 list-none p-0', compact.value ? 'pl-[28px]' : 'pl-[34px]'])
const liCls = computed(() => compact.value
  ? 'relative pt-1.5 before:absolute before:-left-[11px] before:top-[17px] before:w-[11px] before:border-t before:border-line-control after:absolute after:-left-[11px] after:top-0 after:bottom-0 after:border-l after:border-line-control last:after:bottom-auto last:after:h-[18px]'
  : 'relative pt-2.5 before:absolute before:-left-[11px] before:top-[25px] before:w-[11px] before:border-t before:border-line-control after:absolute after:-left-[11px] after:top-0 after:bottom-0 after:border-l after:border-line-control last:after:bottom-auto last:after:h-[26px]')
// Führung: schmal untereinander rechts vom Stamm, breit abwechselnd links/rechts davon
const cmdCls = (k: number) => ['relative before:absolute before:-left-7 before:top-1/2 before:w-7 before:border-t before:border-line-control',
  k % 2 === 0 ? '@xl/org:justify-self-end @xl/org:before:left-auto @xl/org:before:-right-7 @xl/org:[&>div]:flex-row-reverse @xl/org:[&>div]:text-right' : '']
</script>

<template>
  <PortalPage title="Organigramm">
    <div class="flex flex-col gap-4.5">
      <p class="m-0 max-w-[900px] text-[14px] text-ink-soft">
        Das Organigramm füllt sich automatisch aus den <strong>Dienstposten</strong> im Profil (Verwaltung › Laufbahn &amp; Dienstposten). Gestrichelt = vakant: Für diesen Posten ist eine Besetzung vorgesehen, aber niemand hat den Dienstposten.
      </p>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <span class="flex items-center gap-1.5">
          <EuLabel>ANSICHT</EuLabel>
          <EuButton
            size="s"
            :aria-pressed="!compact"
            @click="view = 'full'"
          >▦ Ausführlich</EuButton>
          <EuButton
            size="s"
            :aria-pressed="compact"
            @click="view = 'compact'"
          >☰ Kompakt</EuButton>
        </span>
        <span
          class="flex items-center gap-1.5"
          data-testid="org-zoom"
        >
          <EuLabel>ZOOM</EuLabel>
          <EuButton
            size="s"
            aria-label="Verkleinern"
            :disabled="zoom <= MIN"
            @click="step(-1)"
          >−</EuButton>
          <EuButton
            size="s"
            class="min-w-16 font-mono"
            title="Auf 100 % zurücksetzen"
            @click="setZoom(1)"
          >{{ Math.round(zoom * 100) }} %</EuButton>
          <EuButton
            size="s"
            aria-label="Vergrößern"
            :disabled="zoom >= MAX"
            @click="step(1)"
          >+</EuButton>
          <EuButton
            size="s"
            @click="fit"
          >Einpassen</EuButton>
        </span>
      </div>
      <section
        ref="viewport"
        aria-label="Organigramm"
        class="min-w-0 overflow-auto rounded-md border border-line bg-surface-200 md:max-h-[calc(100dvh-260px)] md:min-h-[420px]"
        :class="[!stacked && '@container/org cursor-grab', dragging && 'cursor-grabbing select-none']"
        data-testid="org-chart"
        @wheel="wheel"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
      >
        <div
          ref="chart"
          class="box-border px-5 pb-8 pt-7 @xl/org:w-max @xl/org:min-w-full"
          :style="{ zoom }"
        >
          <!-- Führung -->
          <div
            v-if="command"
            class="relative flex flex-col items-start gap-3.5 pt-4 @xl/org:items-center @xl/org:pb-6"
          >
            <div
              class="absolute bottom-0 left-[32px] top-[58px] border-l border-line-control @xl/org:left-1/2"
              aria-hidden="true"
            />
            <OrgNode
              big
              :node="node({ key: 'top', adm: false, inf: true, ech: command.echelon ?? '', l1: command.name })"
            />
            <ul class="relative z-1 m-0 grid w-full list-none gap-3.5 p-0 pl-[60px] @xl/org:max-w-[680px] @xl/org:grid-cols-2 @xl/org:gap-x-14 @xl/org:pl-0">
              <li
                v-for="(n, k) in cmdNodes"
                :key="n.key"
                :class="cmdCls(k)"
              >
                <OrgNode
                  :node="n"
                  :compact="compact"
                />
              </li>
            </ul>
          </div>

          <!-- Abteilungen -->
          <ul class="relative m-0 flex list-none flex-col p-0 pl-[60px] @xl/org:flex-row @xl/org:justify-center @xl/org:gap-7 @xl/org:pl-0 @xl/org:pt-6">
            <li
              v-for="c in cols"
              :key="c.id"
              :class="[colCls, compact ? '@xl/org:w-52' : '@xl/org:w-60']"
            >
              <OrgNode :node="c.head" />
              <ul :class="ulTop">
                <li
                  v-for="i in c.items"
                  :key="i.key"
                  :class="[liCls, i.vac && 'before:border-dashed']"
                >
                  <OrgNode
                    :node="i"
                    :compact="compact"
                  />
                  <ul
                    v-if="i.kids.length"
                    :class="ulCls"
                  >
                    <li
                      v-for="k in i.kids"
                      :key="k.key"
                      :class="[liCls, k.vac && 'before:border-dashed']"
                    >
                      <OrgNode
                        :node="k"
                        :compact="compact"
                      />
                    </li>
                  </ul>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </PortalPage>
</template>

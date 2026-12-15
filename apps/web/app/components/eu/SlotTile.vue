<script setup lang="ts">
/**
 * Slot-Kachel wie in der Demo (Einsatzseite › Slotliste): Rolle, Inhaber mit Rangabzeichen, Freigabe-Pille,
 * DLC und Stunden bei freien Slots, gesperrt mit Grund, Übernehmen mit Rückfrage, Austragen mit zweitem Klick
 * (4 s). Im Zeus-Modus öffnet ein Klick die Bearbeitung. Lange Bedingungen gesperrter Slots bekommen so viele
 * Zeilen, wie unter dem Rollennamen Platz ist (FED-16), der Rest steht mit „…“ im Tooltip.
 */
export interface SlotTileData {
  key: string
  role: string
  note: string
  state: 'free' | 'taken' | 'lock'
  sub: string
  hours: string
  dlcs: string[]
  needDlcs: string[]
  buddyTeam: { n: number, label: string, color: string } | null
  occupant: { id: number, callsign: string, rank: string, insignia: string | null } | null
  mine: boolean
  /** Gast ohne Mitgliedskonto (vom Zeus per Freitext eingetragen) */
  guest?: boolean
  holder: { chip: string, fest: boolean, info: string } | null
  noUnlock: boolean
  conditionLost: boolean
  myUnlock: { label: string, tone: 'ok' | 'pending' | 'danger' | 'muted' }
  action: 'join' | 'take' | 'leave' | null
  label: string
}

const props = defineProps<{ tile: SlotTileData, zeus?: boolean, editing?: boolean, busy?: boolean }>()
const emit = defineEmits<{ join: [dlcConfirmed: boolean], take: [dlcConfirmed: boolean], leave: [], edit: [] }>()

const ask = ref<null | 'leave' | 'take' | 'dlc'>(null)
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

const act = computed(() => (props.zeus ? 'edit' : props.tile.action))
const taken = computed(() => !!props.tile.occupant)
const color = computed(() => {
  if (props.tile.occupant) return props.tile.holder?.fest ? 'slt-c-fest' : 'slt-c-prov'
  return props.tile.state === 'lock' ? 'slt-c-lock' : 'slt-c-free'
})
const cls = computed(() => [
  'slt',
  color.value,
  ask.value === 'leave' ? 'slt--ask' : '',
  taken.value && props.tile.noUnlock ? 'slt--nf' : '',
  taken.value ? 'slt--taken' : props.tile.state === 'lock' ? 'slt--lock' : 'slt--free',
  act.value === 'take' ? 'slt--take' : '',
  !taken.value && (props.tile.state === 'lock' || props.zeus) ? 'slt--sub' : '',
  props.tile.note && !props.zeus ? 'slt--note' : '',
  props.tile.buddyTeam ? 'slt--bt' : '',
  props.tile.conditionLost ? 'slt--cl' : '',
  props.tile.mine ? 'slt--me' : '',
  props.editing ? 'slt-edit' : '',
])
const btVar = computed(() => (props.tile.buddyTeam ? { '--bt': props.tile.buddyTeam.color } : undefined))
const showDetails = computed(() => !taken.value && props.tile.state === 'free' && !props.zeus)
const tip = computed(() => (showDetails.value ? [props.tile.myUnlock.label, ...(props.tile.dlcs.length ? [`DLC: ${props.tile.dlcs.join(', ')}`] : []), ...(props.tile.hours ? [props.tile.hours] : [])].join(' · ') : [props.tile.holder?.info, (taken.value || props.tile.state === 'lock') && props.tile.sub ? `Bedingung: ${props.tile.sub}` : ''].filter(Boolean).join(' · ')))

/* Bedingungstext darf nur bis knapp unter den Rollennamen wachsen: Zeilenzahl aus dem freien Raum, neu bei jeder
 * Größenänderung (Breite, Schrift geladen, Listenansicht). Ohne JS gilt die sichere Vorgabe aus demo.css. */
const root = ref<HTMLElement | null>(null)
const nmEl = ref<HTMLElement | null>(null)
const subEl = ref<HTMLElement | null>(null)
let ro: ResizeObserver | null = null
function fitSub() {
  const t = root.value
  const nm = nmEl.value
  const sub = subEl.value
  if (!t || !nm || !sub) return
  const cs = getComputedStyle(sub)
  const lh = parseFloat(cs.lineHeight)
  if (!lh) return
  const bottom = t.getBoundingClientRect().top + t.clientTop + t.clientHeight - parseFloat(cs.bottom)
  const free = bottom - nm.getBoundingClientRect().bottom
  sub.style.setProperty('-webkit-line-clamp', String(Math.max(1, Math.floor(free / lh))))
}
watch([root, nmEl, subEl], ([t, nm, sub]) => {
  ro?.disconnect()
  ro = null
  if (!t || !nm || !sub || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(() => fitSub())
  ro.observe(t)
  ro.observe(nm)
  fitSub()
}, { flush: 'post' })
watch(() => props.tile.sub, () => nextTick(fitSub))
onBeforeUnmount(() => ro?.disconnect())
const aria = computed(() => {
  const s = props.tile
  if (props.zeus) return `${s.role} bearbeiten`
  if (ask.value === 'leave') return `${s.role}: erneut klicken zum Austragen`
  if (s.action === 'leave') return `${s.role}, dein Slot – austragen`
  if (s.action === 'take') return `${s.role}, besetzt von ${s.occupant?.callsign} – übernehmen`
  if (s.action === 'join') return `${s.role}, frei – eintragen. ${s.myUnlock.label}${s.hours ? `, ${s.hours}` : ''}`
  return s.role
})

function click() {
  if (props.busy) return
  const a = act.value
  if (a === 'edit') return emit('edit')
  if (a === 'leave') {
    if (ask.value === 'leave') {
      ask.value = null
      return emit('leave')
    }
    ask.value = 'leave'
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (ask.value === 'leave') ask.value = null
    }, 4000)
    return
  }
  if (a === 'take') {
    ask.value = 'take'
    return
  }
  if (a === 'join') {
    if (props.tile.needDlcs.length) {
      ask.value = 'dlc'
      return
    }
    emit('join', false)
  }
}
function confirm() {
  const k = ask.value
  ask.value = null
  if (k === 'take') emit('take', props.tile.needDlcs.length > 0)
  else if (k === 'dlc') emit('join', true)
}
</script>

<template>
  <div
    v-if="ask === 'take' || ask === 'dlc'"
    class="slt slt--q"
    :class="ask === 'take' ? 'slt--qt' : ''"
    role="group"
    :aria-label="ask === 'take' ? `Slot von ${tile.occupant?.callsign} übernehmen?` : 'DLC benötigt'"
  >
    <span class="slt-q">{{ ask === 'take' ? `Von ${tile.occupant?.callsign} übernehmen?` : `${tile.needDlcs.join(' & ')} vorhanden?` }}</span>
    <span
      v-if="ask === 'take' && tile.needDlcs.length"
      class="slt-qs"
    >Benötigt {{ tile.needDlcs.join(' & ') }}</span>
    <span class="slt-qb">
      <button
        type="button"
        class="border border-accent bg-accent text-bg"
        @click="confirm"
      >{{ ask === 'dlc' ? 'Ja' : tile.needDlcs.length ? 'Ja, übernehmen' : 'Übernehmen' }}</button>
      <button
        type="button"
        class="border border-line-strong bg-bg text-ink-soft"
        @click="ask = null"
      >{{ ask === 'dlc' ? 'Nein' : 'Abbrechen' }}</button>
    </span>
  </div>
  <component
    :is="act ? 'button' : 'div'"
    v-else
    ref="root"
    :type="act ? 'button' : undefined"
    :class="cls"
    :style="btVar"
    :title="tip || undefined"
    :aria-label="act ? aria : undefined"
    :aria-expanded="zeus ? editing : undefined"
    :data-testid="`slot-${tile.key}`"
    :data-state="tile.state"
    @click="act ? click() : undefined"
  >
    <span
      ref="nmEl"
      class="slt-nm"
    >{{ tile.role }}</span>
    <span
      v-if="taken && ask !== 'leave'"
      class="slt-who"
    >
      <img
        v-if="tile.occupant?.insignia"
        :src="tile.occupant.insignia"
        :alt="tile.occupant.rank"
        width="40"
        height="17"
        class="slt-ins"
      >
      <span class="overflow-hidden text-ellipsis">{{ tile.occupant?.callsign }}</span>
      <span
        v-if="tile.mine"
        class="text-[12px] text-ink-soft"
      >(du)</span>
      <span
        v-if="tile.guest"
        class="text-[12px] text-ink-soft"
        data-testid="slot-guest"
      >(Gast)</span>
    </span>
    <span
      v-if="showDetails"
      class="slt-dt"
    >
      <span
        v-if="tile.note"
        class="slt-dnt"
      >{{ tile.note }}</span>
      <span :class="['slt-pill', `slt-pill--${tile.myUnlock.tone}`]">{{ tile.myUnlock.label }}</span>
      <span
        v-if="tile.dlcs.length"
        class="slt-pill slt-pill--rule"
      >DLC: {{ tile.dlcs.join(', ') }}</span>
      <span
        v-if="tile.hours"
        class="slt-pill slt-pill--hrs"
      >{{ tile.hours }}</span>
    </span>
    <span
      v-if="ask === 'leave'"
      class="slt-who slt-lv"
    >Austragen?</span>
    <span
      v-if="!taken && (tile.state === 'lock' || zeus)"
      ref="subEl"
      class="slt-sub"
    >{{ tile.state === 'lock' ? tile.sub : 'frei' }}</span>
    <template v-if="tile.note && !zeus">
      <span class="slt-ni">
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        ><path d="M4 5h16v11H9l-5 4z" /></svg>
      </span>
      <span class="slt-nt">{{ tile.note }}</span>
    </template>
    <template v-if="act === 'take'">
      <span class="slt-tb">
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        ><path d="M7 4L3 8l4 4" /><path d="M3 8h13" /><path d="M17 20l4-4-4-4" /><path d="M21 16H8" /></svg>
      </span>
      <span class="slt-tk">Übernehmen</span>
    </template>
  </component>
</template>

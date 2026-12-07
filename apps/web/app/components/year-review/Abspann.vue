<script setup lang="ts">
/*
 * Jahresrückblick, Design „Abspann“: Story mit Folien, die alle sechs Sekunden weiterlaufen, am Ende ein
 * Filmplakat. Rechts tippen = weiter, links = zurück. Folien ohne Daten entfallen; Vergleiche nur als Durchschnitt
 * der Einheit, Lob-Zitate ohne Absender.
 */
import { fmtDec } from '@eudef/domain'
import type { YearReviewData } from '~/types/year-review'

const props = defineProps<{ review: YearReviewData }>()
defineEmits<{ close: [] }>()

interface Slide {
  bg: string
  fg: string
  ey?: string
  mega?: string
  big?: string
  avg?: string
  sub?: string
  chips?: string[]
  rows?: { l: string, v: string }[]
  cmp?: { l: string, du: string, a: string, w: string, wa: string }[]
  quotes?: string[]
  frames?: { l: string, bg: string }[]
  sides?: { n: number, c: string }[]
  radio?: string
  poster?: boolean
}

const FRAME_COLORS = ['#a16207', '#4d7c0f', '#365314', '#3f6212', '#57534e', '#14532d', '#78350f', '#1e3a8a']
const SIDE_COLOR: Record<string, string> = { BLUFOR: '#1d4ed8', OPFOR: '#b91c1c', INDFOR: '#15803d', ZIVIL: '#7c3aed' }

const slides = computed<Slide[]>(() => {
  const r = props.review
  const a = r.avg
  const out: Slide[] = []
  out.push({ bg: '#000', fg: '#fff', ey: 'EUDEF präsentiert', mega: String(r.year), sub: `Ein Jahr mit ${r.me.callsign}.\nRechts tippen: weiter. Links tippen: zurück.` })
  out.push({ bg: '#e8590c', fg: '#fff', ey: 'Akt I · Die Zahlen', mega: `${fmtDec(r.totals.hours)} h`, avg: a ? `Einheit Ø ${fmtDec(a.hours)} h` : undefined, sub: [`Im Feld.${r.totals.days ? ` Am Stück wären das ${r.totals.days}.` : ''}`, r.totals.training ? `Dazu ${fmtDec(r.totals.training)} Stunden Ausbildung.` : ''].filter(Boolean).join('\n') })
  out.push({
    bg: '#1c1c1c',
    fg: '#fff',
    ey: 'Akt I · Die Zahlen',
    mega: String(r.totals.operations),
    avg: a ? `Einheit Ø ${fmtDec(a.operations)}` : undefined,
    sub: r.totals.first && r.totals.last ? `Einsätze. Der erste am ${r.totals.first.date}, der letzte am ${r.totals.last.date}.` : 'Einsätze.',
    chips: [...r.byType.map(t => `${t.count} ${t.label}`), ...(r.totals.aborted ? [`${r.totals.aborted} ${r.totals.aborted === 1 ? 'Abbruch' : 'Abbrüche'} überlebt`] : [])],
  })
  if (!r.short && r.totals.mainTotal) out.push({ bg: '#1d4ed8', fg: '#fff', ey: 'Akt I · Die Zahlen', mega: `${r.totals.mainShare} %`, avg: a ? `Einheit Ø ${a.mainShare} %` : undefined, sub: `Bei ${r.totals.mainAttended} von ${r.totals.mainTotal} Hauptevents warst du dabei.${r.streak.length > 1 ? `\nDavon ${r.streak.length} am Stück, vom ${r.streak.from} bis ${r.streak.to}.` : ''}` })
  if (r.arma?.callsign) out.push({ bg: '#14532d', fg: '#d9f99d', ey: 'Akt II · Im Funk', big: r.arma.callsign.name, sub: `Dein Rufname des Jahres. ${r.arma.callsign.count} ${r.arma.callsign.count === 1 ? 'Einsatz' : 'Einsätze'} lang.`, radio: `„Hier ${r.arma.callsign.name}. Kontakt, Nordost, 300. Kommen.“` })
  if (r.roles[0]) out.push({ bg: '#f5c542', fg: '#111', ey: 'Akt II · Die Rolle', big: r.roles[0].name, avg: `${r.rolesCount} ${r.rolesCount === 1 ? 'Rolle' : 'Rollen'}${a ? ` · Einheit Ø ${fmtDec(a.roles)}` : ''}`, sub: 'Deine Paraderolle.', rows: r.roles.slice(0, 5).map(x => ({ l: x.name, v: `${x.count}×` })) })
  if (!r.short) out.push({ bg: '#7c3aed', fg: '#fff', ey: 'Akt II · Dein Typ', big: r.type.label, sub: r.type.text })
  if (r.comrades?.top[0]) out.push({ bg: '#111', fg: '#fff', ey: 'Akt III · Die Crew', big: r.comrades.top[0].name, sub: `${r.comrades.top[0].count} Einsätze Schulter an Schulter im selben Trupp.`, rows: r.comrades.top.slice(1).map(x => ({ l: x.name, v: String(x.count) })) })
  if (r.comrades?.newFaces) out.push({ bg: '#0e7490', fg: '#fff', ey: 'Akt III · Neue Gesichter', mega: String(r.comrades.newFaces), sub: `${r.comrades.newFaces === 1 ? 'Neues Mitglied hatte seinen' : 'Neue Mitglieder hatten ihren'} allerersten Einsatz in deinem Trupp.\nInsgesamt warst du mit ${r.comrades.distinct} verschiedenen Leuten im Trupp${a ? ` (Einheit Ø ${fmtDec(a.comrades)})` : ''}.` })
  if (r.comrades?.zeus[0]) out.push({ bg: '#0f766e', fg: '#fff', ey: 'Akt III · Regie', big: r.comrades.zeus[0].name, sub: `${r.comrades.zeus[0].count} Mal dein Zeus.${r.comrades.zeus.length > 1 ? ` Danach ${r.comrades.zeus.slice(1).map(z => `${z.name} (${z.count})`).join(' und ')}.` : ''}` })
  if (r.maps.length) out.push({ bg: '#292524', fg: '#fff', ey: 'Akt IV · Drehorte', big: `${r.maps.length} ${r.maps.length === 1 ? 'Karte' : 'Karten'}`, avg: a ? `Einheit Ø ${fmtDec(a.maps)}` : undefined, sub: `${r.maps[0]!.name} führt mit ${r.maps[0]!.count} Einsätzen und ${fmtDec(r.maps[0]!.hours)} Stunden.`, frames: r.maps.slice(0, 6).map((m, i) => ({ l: `${m.name} ${m.count}×`, bg: FRAME_COLORS[i % FRAME_COLORS.length]! })) })
  const ar = r.arma
  if (ar && ar.sides.length > 1) {
    const op = ar.sides.find(x => x.side === 'OPFOR')
    out.push({ bg: '#7f1d1d', fg: '#fff', ey: 'Akt IV · Die Seiten', big: op ? `${op.count}× der Böse` : `${ar.sides.length} Seiten`, sub: `${ar.sides.map(x => `${x.count} Mal ${x.side}`).join(', ')}.${op ? ' Wir sagen es niemandem.' : ''}`, sides: ar.sides.map(x => ({ n: x.count, c: SIDE_COLOR[x.side] ?? '#444' })) })
  }
  if (ar && (ar.modsets.length || ar.dlcs.length)) out.push({ bg: '#3f3f46', fg: '#fff', ey: 'Akt IV · Ausrüstung', big: ar.modsets.length ? `${ar.modsets.length} ${ar.modsets.length === 1 ? 'Modset' : 'Modsets'}` : `${ar.dlcs.length} DLCs`, sub: [ar.modsets.length > 1 ? `Modset-Versionen von ${ar.modsets[0]} bis ${ar.modsets.at(-1)} mitgemacht.` : ar.modsets.length ? `Modset ${ar.modsets[0]}.` : '', ar.dlcs.length ? `Und ${ar.dlcs.reduce((x, d) => x + d.count, 0)} Einsätze mit DLC:` : ''].filter(Boolean).join(' '), chips: ar.dlcs.map(d => `${d.name} ${d.count}×`) })
  if (ar?.latest) out.push({ bg: '#0b1026', fg: '#c7d2fe', ey: 'Akt IV · Spätschicht', mega: ar.latest.time, sub: `Dein spätester Feierabend. Nach ${ar.latest.title}.${ar.lateNights > 1 ? `\n${ar.lateNights} Mal erst nach Mitternacht.` : ''}\nWir hoffen, der Wecker war gnädig.` })
  if (r.strongestMonth && !r.short) out.push({ bg: '#be123c', fg: '#fff', ey: 'Akt V · Höhepunkt', mega: r.strongestMonth.name, sub: `${fmtDec(r.strongestMonth.hours)} Stunden in ${r.strongestMonth.operations} Einsätzen. Dein stärkster Monat.${r.strongestMonth.avg != null ? `\nDie Einheit kam da auf Ø ${fmtDec(r.strongestMonth.avg)} Stunden pro Kopf.` : ''}` })
  if (r.bestOp) out.push({ bg: '#a16207', fg: '#fff', ey: 'Akt V · Einsatz des Jahres', big: r.bestOp.title, avg: `Bewertung ${fmtDec(r.bestOp.rating)}${r.chapters.compare ? ` · Einheit Ø ${fmtDec(r.bestOp.avg)}` : ''}`, sub: [r.bestOp.date.split('-').reverse().join('.'), r.bestOp.map, r.bestOp.duration].filter(Boolean).join(', ') + '.', radio: r.bestOp.summary ? `AAR: „${r.bestOp.summary.length > 160 ? `${r.bestOp.summary.slice(0, 157)}…` : r.bestOp.summary}“` : undefined })
  if (r.rating.avgRating != null || r.rating.quotes.length) out.push({ bg: '#fafaf9', fg: '#111', ey: 'Die Kritiken', big: r.rating.avgRating != null ? `${'★'.repeat(Math.round(r.rating.avgRating))}${'☆'.repeat(5 - Math.round(r.rating.avgRating))} ${fmtDec(r.rating.avgRating)}` : 'Die Kritiken', sub: r.rating.avgRating != null ? 'Ø Bewertung der Einsätze, in denen du dabei warst.' : undefined, quotes: r.rating.quotes.slice(0, 3) })
  if (r.rating.bestNamed) out.push({ bg: '#f5c542', fg: '#111', ey: 'Publikumspreis', mega: `${r.rating.bestNamed}×`, avg: a ? `Einheit Ø ${fmtDec(a.bestNamed)}×` : undefined, sub: 'Als bester Spieler genannt.' })
  if (a) {
    const pair = (l: string, du: number, av: number, u = '') => {
      const mx = Math.max(du, av, 0.1) * 1.1
      return { l, du: `${fmtDec(du)}${u}`, a: `${fmtDec(av)}${u}`, w: `${Math.round(du / mx * 100)}%`, wa: `${Math.round(av / mx * 100)}%` }
    }
    out.push({ bg: '#111827', fg: '#fff', ey: 'Du und die Einheit', big: 'Im Vergleich', cmp: [pair('Einsätze', r.totals.operations, a.operations), pair('Stunden', r.totals.hours, a.hours, ' h'), pair('Rollen', r.rolesCount, a.roles), pair('Karten', r.maps.length, a.maps), pair('Lob-Einträge', r.rating.praise, a.praise)] })
  }
  const z = r.zeus
  if (z) out.push({ bg: '#450a0a', fg: '#fecaca', ey: 'Bonus-Akt · Hinter der Kamera', big: `${z.operations} × Zeus`, avg: z.rating != null ? `Deine Note ${fmtDec(z.rating)}${r.chapters.compare && z.avgRating != null ? ` · Ø aller Zeus ${fmtDec(z.avgRating)}` : ''}` : undefined, sub: `${z.players} Spieler hast du bespielt${z.built ? `, ${z.built} ${z.built === 1 ? 'Mission' : 'Missionen'} selbst gebaut` : ''}.` })
  if (r.career.entries.length || r.me.rank) out.push({ bg: '#1e3a8a', fg: '#fff', ey: 'Fortsetzung', big: r.me.rank ?? 'Laufbahn', sub: r.career.entries.length ? r.career.entries.slice(-4).map(e => `${e.date.slice(8, 10)}.${e.date.slice(5, 7)}. ${e.text}`).join('\n') : undefined })
  if (r.unit) out.push({ bg: '#000', fg: '#fff', ey: 'Das Ensemble', big: `Die Einheit ${r.year}`, rows: [{ l: 'Einsätze', v: String(r.unit.operations) }, { l: 'Stunden', v: fmtDec(r.unit.hours) }, { l: 'Neue Gesichter', v: String(r.unit.newMembers) }, { l: 'Beförderungen', v: String(r.unit.promotions) }, { l: 'Feedbacks', v: String(r.unit.feedbacks) }] })
  out.push({ bg: 'radial-gradient(ellipse at 50% 30%, #3b2f12, #000 70%)', fg: '#fff', poster: true })
  return out
})

const poster = computed(() => {
  const r = props.review
  return {
    stats: [`${fmtDec(r.totals.hours)} Stunden`, `${r.totals.operations} Einsätze`, r.maps.length ? `${r.maps.length} Drehorte` : '', r.arma?.modsets.length ? `${r.arma.modsets.length} Modset-Fassungen` : ''].filter(Boolean).join(' · '),
    cast: r.comrades?.top.slice(0, 4).map(c => c.name).join(' · ') ?? '',
    directors: r.comrades?.zeus.map(z => z.name).join(' · ') ?? '',
    places: r.maps.slice(0, 6).map(m => m.name).join(' · '),
  }
})

const DUR = 6000
const TICK = 100
const i = ref(0)
const e = ref(0)
const paused = ref(false)
const n = computed(() => slides.value.length)
const s = computed(() => slides.value[Math.min(i.value, n.value - 1)]!)
const go = (j: number) => {
  i.value = Math.max(0, Math.min(n.value - 1, j))
  e.value = 0
}
let t: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduce) paused.value = true
  t = setInterval(() => {
    if (paused.value || document.hidden) return
    e.value += TICK
    if (e.value >= DUR) {
      if (i.value < n.value - 1) go(i.value + 1)
      else {
        e.value = DUR
        paused.value = true
      }
    }
  }, TICK)
})
onBeforeUnmount(() => {
  if (t) clearInterval(t)
})
const progress = (j: number) => (j < i.value ? 100 : j > i.value ? 0 : Math.round(e.value / DUR * 100))
function onKey(ev: KeyboardEvent) {
  if (ev.key === 'ArrowRight') go(i.value + 1)
  else if (ev.key === 'ArrowLeft') go(i.value - 1)
  else if (ev.key === ' ') {
    ev.preventDefault()
    paused.value = !paused.value
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div
    class="ab"
    :style="{ background: s.bg, color: s.fg }"
    data-testid="year-review-abspann"
  >
    <div
      class="ab-prog"
      aria-hidden="true"
    >
      <i
        v-for="(_, j) in slides"
        :key="j"
      ><b :style="{ width: `${progress(j)}%` }" /></i>
    </div>
    <slot name="close" />
    <button
      type="button"
      class="ab-hit"
      style="left: 0"
      aria-label="Zurück"
      @click="go(i - 1)"
    />
    <button
      type="button"
      class="ab-hit"
      style="right: 0"
      aria-label="Weiter"
      data-testid="abspann-next"
      @click="go(i + 1)"
    />

    <div
      class="ab-body"
      aria-live="polite"
    >
      <span
        v-if="s.ey"
        class="ab-ey"
      >{{ s.ey }}</span>
      <p
        v-if="s.mega"
        class="ab-mega"
      >
        {{ s.mega }}
      </p>
      <p
        v-if="s.big"
        class="ab-big"
      >
        {{ s.big }}
      </p>
      <span
        v-if="s.avg"
        class="ab-avg"
      >{{ s.avg }}</span>
      <p
        v-if="s.sub"
        class="ab-sub"
      >
        {{ s.sub }}
      </p>
      <div v-if="s.chips?.length">
        <span
          v-for="c in s.chips"
          :key="c"
          class="ab-chip"
        >{{ c }}</span>
      </div>
      <div
        v-if="s.rows?.length"
        class="ab-rows"
      >
        <div
          v-for="row in s.rows"
          :key="row.l"
        >
          <span>{{ row.l }}</span><b>{{ row.v }}</b>
        </div>
      </div>
      <div
        v-if="s.cmp"
        class="ab-cmps"
      >
        <div
          v-for="c in s.cmp"
          :key="c.l"
        >
          <div class="ab-cmph">
            <span>{{ c.l }}</span><span>{{ c.du }} <span class="ab-dim">· Ø {{ c.a }}</span></span>
          </div>
          <div class="ab-cbar">
            <i :style="{ width: c.w }" /><u :style="{ left: c.wa }" />
          </div>
        </div>
        <span class="ab-note">Gelber Strich = Durchschnitt der Einheit · keine Namen, keine Rangliste</span>
      </div>
      <div
        v-if="s.quotes?.length"
        class="ab-quotes"
      >
        <p
          v-for="(q, k) in s.quotes"
          :key="k"
        >
          „{{ q }}“<span>— ein Kamerad</span>
        </p>
      </div>
      <div
        v-if="s.frames"
        class="ab-frames"
      >
        <div
          v-for="f in s.frames"
          :key="f.l"
          :style="{ background: f.bg }"
        >
          <span>{{ f.l }}</span>
        </div>
      </div>
      <div
        v-if="s.sides"
        class="ab-sides"
      >
        <div
          v-for="(d, k) in s.sides"
          :key="k"
          :style="{ flexGrow: d.n, background: d.c }"
        >
          {{ d.n }}
        </div>
      </div>
      <div
        v-if="s.radio"
        class="ab-radio"
      >
        {{ s.radio }}
      </div>
      <div
        v-if="s.poster"
        class="ab-poster"
        data-testid="abspann-poster"
      >
        <span class="ab-cr">EUDEF präsentiert</span>
        <span class="ab-pname">{{ review.me.callsign }}</span>
        <span
          v-if="review.arma?.callsign"
          class="ab-pcall"
        >als „{{ review.arma.callsign.name }}“</span>
        <span class="ab-ptitle"><span>Operation</span><span>{{ review.year }}</span></span>
        <span
          class="ab-cr"
          style="opacity: 1"
        >{{ poster.stats }}</span>
        <span
          v-if="poster.cast"
          class="ab-cr"
        >Mit {{ poster.cast }}</span>
        <span
          v-if="poster.directors"
          class="ab-cr"
        >Regie {{ poster.directors }}</span>
        <span
          v-if="poster.places"
          class="ab-cr"
        >Gedreht in {{ poster.places }}</span>
        <span class="ab-pend">Fortsetzung folgt · {{ review.year + 1 }}</span>
      </div>
    </div>

    <div class="ab-ctl">
      <button
        type="button"
        @click="paused = !paused"
      >
        {{ paused ? '▶ Abspielen' : '❚❚ Pause' }}
      </button>
      <span>{{ i + 1 }} / {{ n }}</span>
      <button
        v-if="i < n - 1"
        type="button"
        data-testid="abspann-skip"
        @click="go(n - 1)"
      >
        Zum Plakat
      </button>
      <button
        v-else
        type="button"
        class="ab-pri"
        @click="$emit('close')"
      >
        Fertig
      </button>
    </div>
  </div>
</template>

<style>
.ab{position:relative;width:min(480px,100%);height:min(860px,calc(100dvh - 72px));border-radius:14px;overflow:hidden;display:flex;flex-direction:column;transition:background .5s;box-shadow:0 30px 80px rgba(0,0,0,.7);font-family:Inter,sans-serif}
.ab-prog{position:absolute;left:12px;right:56px;top:14px;display:flex;gap:3px;z-index:3}
.ab-prog i{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.3);overflow:hidden}
.ab-prog i b{display:block;height:100%;background:currentColor}
.ab-hit{position:absolute;top:44px;bottom:84px;width:50%;background:transparent;border:0;cursor:pointer;z-index:2;padding:0}
.ab-body{flex:1;display:flex;flex-direction:column;justify-content:center;gap:14px;padding:60px 26px 92px;overflow:hidden}
.ab-ey{font-weight:800;font-size:12px;letter-spacing:.28em;text-transform:uppercase;opacity:.85}
.ab-mega{font:400 clamp(60px,20vw,108px)/.88 Anton,sans-serif;text-transform:uppercase;margin:0;overflow-wrap:anywhere}
.ab-big{font:400 clamp(38px,12vw,60px)/.95 Anton,sans-serif;text-transform:uppercase;margin:0;overflow-wrap:anywhere}
.ab-sub{font-size:17px;line-height:1.4;margin:0;max-width:400px;white-space:pre-line}
.ab-avg{display:inline-block;font-weight:700;font-size:12px;letter-spacing:.12em;text-transform:uppercase;padding:5px 10px;border:1.5px solid currentColor;border-radius:999px;align-self:flex-start}
.ab-chip{display:inline-block;font-weight:600;font-size:13px;padding:6px 12px;border-radius:999px;background:rgba(0,0,0,.22);margin:0 6px 6px 0}
.ab-rows{display:flex;flex-direction:column;gap:8px}
.ab-rows>div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:baseline;border-bottom:1px solid currentColor;padding-bottom:6px}
.ab-rows span{font:400 24px Anton,sans-serif;text-transform:uppercase}.ab-rows b{font-weight:800;font-size:15px}
.ab-cmps{display:flex;flex-direction:column;gap:12px}
.ab-cmph{display:flex;justify-content:space-between;gap:8px;font-weight:700;font-size:13px;text-transform:uppercase;letter-spacing:.08em;margin-bottom:5px}
.ab-dim{opacity:.6}
.ab-cbar{position:relative;height:12px;border-radius:2px;background:rgba(255,255,255,.18)}
.ab-cbar>i{display:block;height:100%;background:currentColor;border-radius:2px}
.ab-cbar>u{position:absolute;top:-5px;bottom:-5px;width:3px;background:#f5c542}
.ab-note{font-weight:600;font-size:11px;letter-spacing:.14em;text-transform:uppercase;opacity:.7}
.ab-quotes{display:flex;flex-direction:column;gap:12px}
.ab-quotes p{margin:0;font-weight:600;font-size:18px;line-height:1.3}
.ab-quotes span{display:block;font-size:12px;letter-spacing:.2em;text-transform:uppercase;opacity:.7;margin-top:4px}
.ab-frames{display:flex;gap:6px;overflow:hidden}
.ab-frames>div{flex:0 0 100px;height:146px;border-top:8px dashed #000;border-bottom:8px dashed #000;display:flex;align-items:flex-end;padding:6px;box-sizing:border-box}
.ab-frames span{font:400 15px Anton,sans-serif;text-transform:uppercase;color:#fff;text-shadow:0 1px 3px #000}
.ab-sides{display:flex;height:54px;border-radius:4px;overflow:hidden;font:400 20px Anton,sans-serif}
.ab-sides>div{flex-basis:0;color:#fff;display:flex;align-items:center;justify-content:center;min-width:46px}
.ab-radio{font:500 15px/1.5 'JetBrains Mono',monospace;background:rgba(0,0,0,.35);border-left:3px solid currentColor;padding:10px 12px}
.ab-poster{border:2px solid #fff;padding:20px 18px;display:flex;flex-direction:column;gap:9px;text-align:center;background:linear-gradient(180deg,#1b1b1b,#000);box-shadow:0 20px 60px rgba(0,0,0,.6);color:#fff}
.ab-cr{font-weight:600;font-size:11px;line-height:1.5;letter-spacing:.14em;text-transform:uppercase;opacity:.85}
.ab-pname{font:400 30px/1 Anton,sans-serif;text-transform:uppercase;color:#f5c542}
.ab-pcall{font:400 26px/1 Anton,sans-serif;text-transform:uppercase;opacity:.7}
.ab-ptitle{font:400 54px/.9 Anton,sans-serif;text-transform:uppercase;display:flex;flex-direction:column}
.ab-pend{font:400 18px Anton,sans-serif;letter-spacing:.1em;color:#f5c542}
.ab-ctl{position:absolute;left:0;right:0;bottom:0;display:flex;gap:8px;padding:14px;z-index:4;align-items:center}
.ab-ctl>span{flex:1;text-align:center;font-weight:600;font-size:12px;opacity:.8}
.ab-ctl button{font:600 13px Inter,sans-serif;border-radius:999px;border:1px solid currentColor;background:rgba(0,0,0,.2);color:inherit;min-height:40px;padding:0 14px;cursor:pointer}
.ab-ctl .ab-pri{background:#fff;color:#000;border-color:#fff}
@media (max-width:640px){
  .ab{width:100%;height:100dvh;border-radius:0;box-shadow:none}
  .yr-ov:has(.yr-switch) .ab-ctl{bottom:40px}
  .yr-ov:has(.yr-switch) .ab-hit{bottom:124px}
}
</style>

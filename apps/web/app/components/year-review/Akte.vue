<script setup lang="ts">
/*
 * Jahresrückblick, Design „Verschlusssache“: Jahresakte zum Umblättern. Ausgewählte Werte sind geschwärzt und
 * werden per Antippen freigegeben (oder alle auf einmal). Rote Striche zeigen den Durchschnitt der Einheit, ohne
 * Namen. Das Blatt hat immer dieselbe Höhe; ist ein Blatt länger, scrollt nur sein Inhalt (Wunsch thehairy 07.12.).
 */
import { fmtDec } from '@eudef/domain'
import type { YearReviewData } from '~/types/year-review'

const props = defineProps<{ review: YearReviewData }>()
defineEmits<{ close: [] }>()

const r = computed(() => props.review)
const avg = computed(() => r.value.avg)

type PageKey = 'deck' | 'bogen' | 'bilanz' | 'monate' | 'verw' | 'raum' | 'kam' | 'bericht' | 'beurt' | 'lauf' | 'zeus' | 'einheit' | 'ende'
const pages = computed(() => {
  const x = r.value
  const list: { key: PageKey, label: string }[] = [
    { key: 'deck', label: 'Deckblatt' },
    { key: 'bogen', label: 'Bogen' },
    { key: 'bilanz', label: 'Bilanz' },
  ]
  if (!x.short) list.push({ key: 'monate', label: 'Monate' })
  list.push({ key: 'verw', label: 'Verwendung' })
  if (x.maps.length || x.arma) list.push({ key: 'raum', label: 'Räume & Gerät' })
  if (x.comrades && (x.comrades.top.length || x.comrades.zeus.length)) list.push({ key: 'kam', label: 'Kameraden' })
  if (x.bestOp) list.push({ key: 'bericht', label: 'Gefechtsbericht' })
  list.push({ key: 'beurt', label: 'Beurteilung' })
  list.push({ key: 'lauf', label: 'Laufbahn' })
  if (x.zeus) list.push({ key: 'zeus', label: 'Zeus' })
  if (x.unit) list.push({ key: 'einheit', label: 'Einheit' })
  list.push({ key: 'ende', label: 'Ende' })
  return list
})
const p = ref(0)
const page = computed(() => pages.value[Math.min(p.value, pages.value.length - 1)]!.key)
const go = (j: number) => {
  p.value = Math.max(0, Math.min(pages.value.length - 1, j))
  body.value?.scrollTo({ top: 0 })
}
const body = ref<HTMLElement | null>(null)
const tabs = ref<HTMLElement | null>(null)
watch(p, async () => {
  await nextTick()
  tabs.value?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
})

/* Schwärzungen */
const revealed = ref<Set<string>>(new Set())
const all = ref(false)
const hidden = (k: string) => !all.value && !revealed.value.has(k)
const reveal = (k: string) => {
  revealed.value = new Set([...revealed.value, k])
}

const h = (n: number) => `${fmtDec(n)} h`
const bar = (v: number, max: number) => `${max ? Math.round(v / max * 100) : 0}%`

const bilanz = computed(() => [
  { k: 'ops', l: 'Einsätze', v: String(r.value.totals.operations), a: avg.value ? fmtDec(avg.value.operations) : null },
  { k: 'hours', l: 'Stunden im Feld', v: h(r.value.totals.hours), a: avg.value ? h(avg.value.hours) : null },
  { k: 'main', l: 'Hauptevents dabei', v: `${r.value.totals.mainShare} %`, a: avg.value ? `${avg.value.mainShare} %` : null },
  { k: 'train', l: 'Ausbildung', v: h(r.value.totals.training), a: avg.value ? h(avg.value.training) : null },
])
const roleMax = computed(() => Math.max(1, ...r.value.roles.map(x => x.count)))
const areaMax = computed(() => Math.max(1, ...r.value.areas.map(x => Math.max(x.hours, x.avg ?? 0))))
const sideMax = computed(() => Math.max(1, ...(r.value.arma?.sides ?? []).map(x => x.count)))
const SIDE_COLOR: Record<string, string> = { BLUFOR: '#1d4ed8', OPFOR: '#b3261e', INDFOR: '#15803d', ZIVIL: '#7c3aed' }

const bogen = computed(() => {
  const x = r.value
  const rows: { k: string, v: string }[] = [
    { k: 'Rufname', v: x.me.callsign },
    { k: 'Dienstgrad', v: x.me.rank ?? '–' },
  ]
  if (x.me.joinedOn) rows.push({ k: 'Dienst seit', v: x.me.joinedOn.split('-').reverse().join('.') })
  if (x.me.unit) rows.push({ k: 'Einheit', v: x.me.unit })
  if (x.roles[0]) rows.push({ k: 'Hauptverwendung', v: x.roles[0].name })
  if (x.arma?.callsign) rows.push({ k: 'Funkrufname (meist)', v: x.arma.callsign.name })
  rows.push({ k: 'Freigaben neu', v: String(x.career.grants) })
  rows.push({ k: 'Meilensteine', v: String(x.career.milestones) })
  rows.push({ k: 'Spielertyp', v: x.type.label })
  return rows
})

const geraet = computed(() => {
  const a = r.value.arma
  if (!a) return []
  const rows: { k: string, v: string }[] = []
  if (a.dlcs.length) rows.push({ k: 'DLC-Einsätze', v: a.dlcs.map(d => `${d.name} ${d.count}×`).join(' · ') })
  if (a.modsets.length) rows.push({ k: 'Modset-Versionen erlebt', v: `${a.modsets.length} (${a.modsets[0]}${a.modsets.length > 1 ? ` bis ${a.modsets.at(-1)}` : ''})` })
  if (a.latest) rows.push({ k: 'Spätester Feierabend', v: `${a.latest.time} Uhr nach ${a.latest.title}` })
  if (r.value.career.trainings.length) rows.push({ k: 'Ausbildungen besucht', v: r.value.career.trainings.join(', ') })
  return rows
})

const beurt = computed(() => [
  { k: 'best', l: 'Als bester Spieler genannt', v: `${r.value.rating.bestNamed} ×`, a: avg.value ? `${fmtDec(avg.value.bestNamed)} ×` : null },
  { k: 'praise', l: 'Lob-Einträge erhalten', v: String(r.value.rating.praise), a: avg.value ? fmtDec(avg.value.praise) : null },
  { k: 'fb', l: 'Feedback abgegeben', v: `${r.value.rating.feedbackShare} %`, a: avg.value ? `${avg.value.feedbackShare} %` : null },
])

const einheit = computed(() => {
  const u = r.value.unit
  if (!u) return []
  const rows: { k: string, v: string }[] = [
    { k: 'Einsätze', v: String(u.operations) },
    { k: 'Einsatzstunden', v: h(u.hours) },
    { k: 'Aktive Mitglieder', v: String(u.active) },
    { k: 'Neue Mitglieder', v: String(u.newMembers) },
    { k: 'Beförderungen', v: String(u.promotions) },
  ]
  if (u.topMap) rows.push({ k: 'Meistgespielte Karte', v: u.topMap })
  if (u.bestMonth) rows.push({ k: 'Bester Monat', v: `${u.bestMonth.name} (${u.bestMonth.operations} Einsätze)` })
  rows.push({ k: 'Modset-Updates', v: String(u.modsetUpdates) })
  rows.push({ k: 'Feedbacks abgegeben', v: String(u.feedbacks) })
  return rows
})

const ende = computed(() => {
  const x = r.value
  const parts = [`${x.totals.operations} Einsätze.`, `${fmtDec(x.totals.hours)} Stunden.`]
  if (x.arma?.callsign) parts.push(`Meist als ${x.arma.callsign.name} im Funk.`)
  if (x.comrades?.top[0]) parts.push(`${x.comrades.top[0].count} Mal neben ${x.comrades.top[0].name}.`)
  if (x.career.promotions) parts.push(x.career.promotions === 1 ? 'Ein Winkel mehr am Ärmel.' : `${x.career.promotions} Beförderungen.`)
  parts.push(`Danke für ${x.year}${x.me.rank ? `, ${x.me.rank}` : ''}.`)
  return parts.join(' ')
})
</script>

<template>
  <div
    class="ak"
    data-testid="year-review-akte"
  >
    <slot name="close" />
    <div class="ak-top">
      <span>EUDEF · S1 PERSONALWESEN</span><span>BLATT {{ p + 1 }} / {{ pages.length }}</span>
    </div>
    <div class="ak-vs">
      VERSCHLUSSSACHE · NUR FÜR DEN DIENSTGEBRAUCH
    </div>

    <div
      ref="body"
      class="ak-body"
    >
      <template v-if="page === 'deck'">
        <div class="ak-deck">
          <span class="ak-lbl">Jahresakte</span>
          <h1 class="ak-h1">
            {{ r.year }}
          </h1>
          <h2 class="ak-h2">
            {{ r.me.callsign }}
          </h2>
          <span class="ak-p">{{ [r.me.rank, r.me.unit, `Akte Nr. ${r.me.memberNo}`].filter(Boolean).join(' · ') }}</span>
          <span class="ak-stamp ak-stamp--deck">Freigegeben</span>
          <span class="ak-p ak-narrow">Schwarze Balken sind geschwärzt. Antippen gibt einzelne frei, oder alles auf einmal.<template v-if="avg"> Rote Striche zeigen den Durchschnitt der Einheit, ohne Namen.</template></span>
          <button
            type="button"
            class="ak-btn"
            data-testid="akte-reveal-all"
            @click="all = !all"
          >
            {{ all ? 'Wieder schwärzen' : 'Alles freigeben' }}
          </button>
          <span
            v-if="r.short"
            class="ak-p ak-narrow"
          >Kurzfassung: {{ r.totals.operations }} Einsätze im Jahr, deshalb ohne Quoten und ohne Vergleich.</span>
        </div>
      </template>

      <template v-else-if="page === 'bogen'">
        <h2 class="ak-h3">
          Blatt 1 · Personalbogen
        </h2>
        <div class="ak-tb">
          <div
            v-for="(row, i) in bogen"
            :key="row.k"
            class="ak-tr"
          >
            <div class="ak-th ak-w42">
              {{ row.k }}
            </div>
            <div class="ak-td">
              <button
                type="button"
                class="rd"
                :class="{ h: hidden(`b${i}`) }"
                @click="reveal(`b${i}`)"
              >
                {{ row.v }}
              </button>
            </div>
          </div>
        </div>
        <p
          v-if="r.rating.quotes[0]"
          class="ak-q"
        >
          „{{ r.rating.quotes[0] }}“ <small>— aus einem Lob-Eintrag</small>
        </p>
      </template>

      <template v-else-if="page === 'bilanz'">
        <h2 class="ak-h3">
          Blatt 2 · Einsatzbilanz
        </h2>
        <div class="ak-cmp">
          <div
            v-for="c in bilanz"
            :key="c.k"
          >
            <span class="ak-lbl">{{ c.l }}</span>
            <span class="ak-big"><button
              type="button"
              class="rd"
              :class="{ h: hidden(c.k) }"
              @click="reveal(c.k)"
            >{{ c.v }}</button></span>
            <span
              v-if="c.a"
              class="ak-avg"
            >Einheit Ø {{ c.a }}</span>
          </div>
        </div>
        <div class="ak-tb">
          <div class="ak-tr">
            <div class="ak-th">
              Art
            </div><div class="ak-th">
              Anzahl
            </div><div class="ak-th">
              Stunden
            </div>
          </div>
          <div
            v-for="t in r.byType"
            :key="t.type"
            class="ak-tr"
          >
            <div class="ak-td">
              {{ t.label }}
            </div><div class="ak-td">
              {{ t.count }}
            </div><div class="ak-td">
              {{ h(t.hours) }}
            </div>
          </div>
        </div>
        <p
          v-if="r.totals.longest"
          class="ak-p"
        >
          Längster Einsatz: {{ r.totals.longest.title }}, {{ r.totals.longest.duration }}.<template v-if="r.totals.shortest">
            Kürzester: {{ r.totals.shortest.title }}, {{ r.totals.shortest.duration }}.
          </template><template v-if="r.totals.aborted">
            Abbrüche überstanden: {{ r.totals.aborted }}.
          </template>
        </p>
        <p class="ak-p">
          <template v-if="r.totals.first">
            Erster Einsatz: {{ r.totals.first.title }}, {{ r.totals.first.date }}<template v-if="r.totals.last">
              · Letzter: {{ r.totals.last.title }}, {{ r.totals.last.date }}
            </template>.
          </template>
          <template v-if="r.totals.weekday">
            Lieblingstag: {{ r.totals.weekday.name }} ({{ r.totals.weekday.count }}×).
          </template>
        </p>
      </template>

      <template v-else-if="page === 'monate'">
        <h2 class="ak-h3">
          Blatt 3 · Monatsmeldung
        </h2>
        <div class="ak-legend">
          <span><i class="ak-sw" />du</span><span v-if="avg"><i class="ak-sw ak-sw--avg" />Einheit Ø</span>
        </div>
        <div class="ak-months">
          <div
            v-for="m in r.months"
            :key="m.label"
            class="ak-mrow"
          >
            <span>{{ m.label }}</span>
            <span class="ak-bar"><i :style="{ width: `${m.w}%` }" /><u
              v-if="m.wa != null"
              :style="{ left: `${m.wa}%` }"
            /></span>
            <span class="ak-r">{{ h(m.hours) }}</span>
          </div>
        </div>
        <p
          v-if="r.streak.length"
          class="ak-p"
        >
          Längste Serie: <button
            type="button"
            class="rd"
            :class="{ h: hidden('streak') }"
            @click="reveal('streak')"
          >
            {{ r.streak.length }} Hauptevents in Folge
          </button> ({{ r.streak.from }}–{{ r.streak.to }}).<template v-if="avg">
            Einheit Ø: {{ fmtDec(avg.streak) }}.
          </template>
        </p>
        <span
          v-if="r.strongestMonth"
          class="ak-stamp ak-stamp--s"
          style="right: 16px; top: 4px"
        >{{ r.strongestMonth.name }}: Rekord</span>
      </template>

      <template v-else-if="page === 'verw'">
        <h2 class="ak-h3">
          Blatt 4 · Verwendungen
        </h2>
        <span class="ak-lbl">Rollen · {{ r.rolesCount }} verschiedene<span
          v-if="avg"
          class="ak-avg"
        > (Einheit Ø {{ fmtDec(avg.roles) }})</span></span>
        <div class="ak-tb">
          <div
            v-for="x in r.roles"
            :key="x.name"
            class="ak-tr"
          >
            <div class="ak-td">
              {{ x.name }}
            </div>
            <div class="ak-td ak-w46">
              <div class="ak-bar">
                <i :style="{ width: bar(x.count, roleMax) }" />
              </div>
            </div>
            <div class="ak-td ak-r">
              {{ x.count }}×
            </div>
          </div>
        </div>
        <template v-if="r.areas.length">
          <span class="ak-lbl">Stunden je Bereich<template v-if="avg"> · roter Strich = Einheit Ø</template></span>
          <div class="ak-tb">
            <div
              v-for="x in r.areas"
              :key="x.name"
              class="ak-tr"
            >
              <div class="ak-td">
                {{ x.name }}
              </div>
              <div class="ak-td ak-w46">
                <div class="ak-bar">
                  <i :style="{ width: bar(x.hours, areaMax) }" /><u
                    v-if="x.avg != null"
                    :style="{ left: bar(x.avg, areaMax) }"
                  />
                </div>
              </div>
              <div class="ak-td ak-r">
                {{ h(x.hours) }}
              </div>
            </div>
          </div>
        </template>
        <div
          v-if="r.arma && (r.arma.callsign || r.arma.sides.length)"
          class="ak-boxes"
        >
          <div
            v-if="r.arma.callsign"
            class="ak-box"
          >
            <span class="ak-lbl">Meistgefunkter Rufname</span>
            <span class="ak-tw"><button
              type="button"
              class="rd"
              :class="{ h: hidden('call') }"
              @click="reveal('call')"
            >{{ r.arma.callsign.name }}</button></span>
            <span class="ak-small">{{ r.arma.callsign.count }} Einsätze.<template v-if="r.arma.callsign.others.length"> Danach {{ r.arma.callsign.others.map(o => `${o.name} (${o.count}×)`).join(', ') }}.</template></span>
          </div>
          <div
            v-if="r.arma.sides.length"
            class="ak-box"
          >
            <span class="ak-lbl">Auf welcher Seite</span>
            <div
              v-for="x in r.arma.sides"
              :key="x.side"
              class="ak-side"
            >
              <span>{{ x.side }}</span><span class="ak-bar"><i :style="{ width: bar(x.count, sideMax), background: SIDE_COLOR[x.side] }" /></span><span class="ak-r">{{ x.count }}</span>
            </div>
          </div>
        </div>
      </template>

      <template v-else-if="page === 'raum'">
        <h2 class="ak-h3">
          Blatt 5 · Einsatzräume &amp; Gerät
        </h2>
        <template v-if="r.maps.length">
          <span class="ak-lbl">{{ r.maps.length }} {{ r.maps.length === 1 ? 'Karte' : 'Karten' }}<span
            v-if="avg"
            class="ak-avg"
          > (Einheit Ø {{ fmtDec(avg.maps) }})</span></span>
          <div class="ak-maps">
            <div
              v-for="k in r.maps"
              :key="k.name"
            >
              <span class="ak-tw">{{ k.name }}</span><span class="ak-small">{{ k.count }} Einsätze · {{ h(k.hours) }}</span>
            </div>
          </div>
          <p class="ak-p">
            Am meisten Staub geschluckt: {{ r.maps[0]!.name }}, {{ h(r.maps[0]!.hours) }}.
          </p>
        </template>
        <div
          v-if="geraet.length"
          class="ak-tb"
        >
          <div class="ak-tr">
            <div class="ak-th ak-w38">
              Gerät
            </div><div class="ak-th">
              Eintrag
            </div>
          </div>
          <div
            v-for="x in geraet"
            :key="x.k"
            class="ak-tr"
          >
            <div class="ak-td ak-w38">
              {{ x.k }}
            </div><div class="ak-td">
              {{ x.v }}
            </div>
          </div>
        </div>
      </template>

      <template v-else-if="page === 'kam' && r.comrades">
        <h2 class="ak-h3">
          Anlage B · Kameraden
        </h2>
        <template v-if="r.comrades.top.length">
          <span class="ak-lbl">Am häufigsten im selben Trupp</span>
          <div class="ak-tb">
            <div
              v-for="(x, i) in r.comrades.top"
              :key="x.name"
              class="ak-tr"
            >
              <div class="ak-td ak-w30">
                {{ i + 1 }}.
              </div>
              <div class="ak-td">
                <button
                  type="button"
                  class="rd"
                  :class="{ h: hidden(`k${i}`) }"
                  @click="reveal(`k${i}`)"
                >
                  {{ x.name }}
                </button>
              </div>
              <div class="ak-td ak-r">
                {{ x.count }} Einsätze
              </div>
            </div>
          </div>
        </template>
        <div class="ak-cmp">
          <div>
            <span class="ak-lbl">Verschiedene Truppkameraden</span><span class="ak-big">{{ r.comrades.distinct }}</span><span
              v-if="avg"
              class="ak-avg"
            >Einheit Ø {{ fmtDec(avg.comrades) }}</span>
          </div>
          <div v-if="r.comrades.newFaces">
            <span class="ak-lbl">Neue Gesichter</span><span class="ak-big">{{ r.comrades.newFaces }}</span><span class="ak-small">hatten ihren ersten Einsatz in deinem Trupp</span>
          </div>
        </div>
        <template v-if="r.comrades.zeus.length">
          <span class="ak-lbl">Gedient unter Zeus</span>
          <div class="ak-tb">
            <div
              v-for="x in r.comrades.zeus"
              :key="x.name"
              class="ak-tr"
            >
              <div class="ak-td">
                {{ x.name }}
              </div><div class="ak-td ak-r">
                {{ x.count }} Einsätze
              </div>
            </div>
          </div>
        </template>
      </template>

      <template v-else-if="page === 'bericht' && r.bestOp">
        <h2 class="ak-h3">
          Anlage D · Gefechtsbericht des Jahres
        </h2>
        <div class="ak-box ak-rel">
          <span class="ak-lbl">Dein am besten bewerteter Einsatz</span>
          <h3 class="ak-h4">
            {{ r.bestOp.title }}
          </h3>
          <span class="ak-small">{{ [r.bestOp.date.split('-').reverse().join('.'), r.bestOp.map, r.bestOp.duration, r.bestOp.callsign ? `du: ${r.bestOp.callsign}, ${r.bestOp.role}` : `du: ${r.bestOp.role}`, r.bestOp.zeus ? `Zeus ${r.bestOp.zeus}` : ''].filter(Boolean).join(' · ') }}</span>
          <span class="ak-small">Bewertung der Teilnehmer: <b>{{ fmtDec(r.bestOp.rating) }} / 5</b><span
            v-if="r.chapters.compare"
            class="ak-avg"
          > (Einheit Ø {{ fmtDec(r.bestOp.avg) }})</span></span>
          <span
            class="ak-stamp ak-stamp--s"
            style="right: 14px; top: 14px"
          >{{ fmtDec(r.bestOp.rating) }} ★</span>
        </div>
        <template v-if="r.bestOp.summary">
          <span class="ak-lbl">Aus dem AAR</span>
          <p class="ak-q">
            <button
              type="button"
              class="rd"
              :class="{ h: hidden('aar') }"
              @click="reveal('aar')"
            >
              „{{ r.bestOp.summary }}“
            </button>
          </p>
        </template>
        <template v-if="r.bestOp.timeline.length">
          <span class="ak-lbl">Verlauf</span>
          <div class="ak-tl">
            <template
              v-for="(t, i) in r.bestOp.timeline"
              :key="i"
            >
              <b>{{ t.time }}</b><span>{{ t.text }}</span>
            </template>
          </div>
        </template>
      </template>

      <template v-else-if="page === 'beurt'">
        <h2 class="ak-h3">
          Blatt 6 · Beurteilungen
        </h2>
        <div class="ak-cmp">
          <div
            v-for="c in beurt"
            :key="c.k"
          >
            <span class="ak-lbl">{{ c.l }}</span>
            <span class="ak-big"><button
              type="button"
              class="rd"
              :class="{ h: hidden(c.k) }"
              @click="reveal(c.k)"
            >{{ c.v }}</button></span>
            <span
              v-if="c.a"
              class="ak-avg"
            >Einheit Ø {{ c.a }}</span>
          </div>
        </div>
        <template v-if="r.rating.quotes.length">
          <span class="ak-lbl">Aus den Lob-Einträgen · ohne Absender</span>
          <p
            v-for="(q, i) in r.rating.quotes"
            :key="i"
            class="ak-q"
          >
            <button
              type="button"
              class="rd"
              :class="{ h: hidden(`q${i}`) }"
              @click="reveal(`q${i}`)"
            >
              „{{ q }}“
            </button>
          </p>
        </template>
        <p
          v-if="r.rating.avgRating != null"
          class="ak-p ak-small"
        >
          Ø Bewertung der Einsätze, in denen du dabei warst: {{ fmtDec(r.rating.avgRating) }} von 5.
        </p>
      </template>

      <template v-else-if="page === 'lauf'">
        <h2 class="ak-h3">
          Blatt 7 · Laufbahn
        </h2>
        <div
          v-if="r.career.promotions"
          class="ak-box ak-rel"
        >
          <span class="ak-lbl">Beförderung</span>
          <span class="ak-tw">{{ r.me.rank }}</span>
          <span
            class="ak-stamp ak-stamp--s"
            style="right: 14px; top: 16px"
          >Vollzogen</span>
        </div>
        <div
          v-if="r.career.entries.length"
          class="ak-tb"
        >
          <div class="ak-tr">
            <div class="ak-th ak-w30p">
              Datum
            </div><div class="ak-th">
              Eintrag
            </div>
          </div>
          <div
            v-for="(e, i) in r.career.entries"
            :key="i"
            class="ak-tr"
          >
            <div class="ak-td ak-w30p">
              {{ e.date.slice(8, 10) }}.{{ e.date.slice(5, 7) }}.
            </div><div class="ak-td">
              {{ e.text }}
            </div>
          </div>
        </div>
        <p
          v-else
          class="ak-p"
        >
          Keine Einträge in der Laufbahn in diesem Jahr.
        </p>
        <p
          v-if="r.career.sanctionFree"
          class="ak-p"
        >
          Ganzes Jahr ohne Sanktion.
        </p>
      </template>

      <template v-else-if="page === 'zeus' && r.zeus">
        <h2 class="ak-h3">
          Anlage Z · Hinter dem Vorhang
        </h2>
        <span class="ak-zeus">NUR WER {{ r.year }} ZEUS WAR</span>
        <div class="ak-cmp">
          <div>
            <span class="ak-lbl">Einsätze geleitet</span><span class="ak-big">{{ r.zeus.operations }}</span><span
              v-if="r.chapters.compare"
              class="ak-avg"
            >Ø aller Zeus {{ fmtDec(r.zeus.avgOperations) }}</span>
          </div>
          <div>
            <span class="ak-lbl">Spieler bespielt</span><span class="ak-big">{{ r.zeus.players }}</span><span class="ak-small">zusammengezählt</span>
          </div>
          <div v-if="r.zeus.rating != null">
            <span class="ak-lbl">Deine Zeus-Note</span><span class="ak-big">{{ fmtDec(r.zeus.rating) }}</span><span
              v-if="r.chapters.compare && r.zeus.avgRating != null"
              class="ak-avg"
            >Ø aller Zeus {{ fmtDec(r.zeus.avgRating) }}</span>
          </div>
          <div v-if="r.zeus.built">
            <span class="ak-lbl">Missionen gebaut</span><span class="ak-big">{{ r.zeus.built }}</span>
          </div>
        </div>
        <div class="ak-tb">
          <div class="ak-tr">
            <div class="ak-th">
              Als Zeus geleitet
            </div><div class="ak-th">
              Karte
            </div><div class="ak-th ak-w15">
              Spieler
            </div><div class="ak-th ak-w15">
              Note
            </div>
          </div>
          <div
            v-for="(z, i) in r.zeus.list"
            :key="i"
            class="ak-tr"
          >
            <div class="ak-td">
              {{ z.title }}
            </div><div class="ak-td">
              {{ z.map }}
            </div><div class="ak-td ak-w15">
              {{ z.players }}
            </div><div class="ak-td ak-w15">
              {{ z.rating != null ? fmtDec(z.rating) : '–' }}
            </div>
          </div>
        </div>
      </template>

      <template v-else-if="page === 'einheit'">
        <h2 class="ak-h3">
          Anlage C · Die Einheit {{ r.year }}
        </h2>
        <div class="ak-tb">
          <div
            v-for="x in einheit"
            :key="x.k"
            class="ak-tr"
          >
            <div class="ak-th ak-w55">
              {{ x.k }}
            </div><div class="ak-td ak-tw">
              {{ x.v }}
            </div>
          </div>
        </div>
        <p
          v-if="r.unit"
          class="ak-p"
        >
          Dein Anteil: {{ fmtDec(r.unit.share) }} % aller Einsatzstunden der Einheit.
        </p>
      </template>

      <template v-else-if="page === 'ende'">
        <div class="ak-deck">
          <h2 class="ak-h2">
            Akte geschlossen
          </h2>
          <p class="ak-p ak-narrow">
            {{ ende }}
          </p>
          <span class="ak-stamp ak-stamp--static">Weiter so · {{ r.year + 1 }}</span>
          <button
            type="button"
            class="ak-btn"
            @click="$emit('close')"
          >
            Zurück zum Dashboard
          </button>
        </div>
      </template>
    </div>

    <div
      ref="tabs"
      class="ak-tabs"
      role="group"
      aria-label="Blätter"
    >
      <button
        v-for="(t, j) in pages"
        :key="t.key"
        type="button"
        :aria-pressed="p === j"
        @click="go(j)"
      >
        {{ t.label }}
      </button>
    </div>
    <div class="ak-nav">
      <button
        type="button"
        :disabled="p === 0"
        @click="go(p - 1)"
      >
        Zurück
      </button>
      <span>{{ p + 1 }} / {{ pages.length }}</span>
      <button
        type="button"
        class="pri"
        :disabled="p === pages.length - 1"
        data-testid="akte-next"
        @click="go(p + 1)"
      >
        Umblättern
      </button>
    </div>
  </div>
</template>

<style>
.ak{position:relative;width:min(660px,100%);height:min(880px,calc(100dvh - 72px));background:#efe6cf;background-image:repeating-linear-gradient(0deg,transparent 0 27px,rgba(80,60,30,.08) 27px 28px);box-shadow:0 30px 70px rgba(0,0,0,.7);padding:30px 32px 22px;box-sizing:border-box;display:flex;flex-direction:column;gap:14px;font-family:'IBM Plex Mono',ui-monospace,monospace;color:#2b2418}
.ak .yr-x{color:#3a3122}
.ak-top{display:flex;justify-content:space-between;gap:10px;font-size:11px;letter-spacing:.12em;color:#6b5a3f;padding-right:40px}
.ak-vs{text-align:center;font-weight:600;font-size:11px;letter-spacing:.3em;color:#b3261e;border-top:1px solid #b3261e;border-bottom:1px solid #b3261e;padding:4px 0}
.ak-body{position:relative;flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:14px;padding-right:4px}
.ak-h1,.ak-h2,.ak-h3,.ak-h4{font-family:'Special Elite',ui-monospace,monospace;font-weight:400;margin:0;letter-spacing:.02em}
.ak-h1{font-size:66px;line-height:.95}.ak-h2{font-size:30px}.ak-h3{font-size:26px}.ak-h4{font-size:30px}
.ak-deck{position:relative;display:flex;flex-direction:column;gap:16px;align-items:center;text-align:center;padding:24px 0 8px}
.ak-narrow{max-width:420px}
.ak-stamp{position:absolute;font:700 22px/1 Rajdhani,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#b3261e;border:3px solid #b3261e;padding:6px 12px;transform:rotate(-8deg);opacity:.82;mix-blend-mode:multiply;pointer-events:none}
.ak-stamp--s{font-size:15px}.ak-stamp--deck{right:0;top:4px}.ak-stamp--static{position:static;transform:rotate(-4deg);font-size:26px}
.ak .rd{font:inherit;border:0;padding:0 3px;margin:0;cursor:pointer;color:inherit;background:transparent;text-align:inherit}
.ak .rd.h{background:#141210;color:transparent;border-radius:1px}
.ak-tb{width:100%;font-size:14px;display:flex;flex-direction:column}
.ak-tr{display:flex;align-items:center;border-bottom:1px dashed rgba(60,45,25,.35)}
.ak-td,.ak-th{flex:1 1 0;min-width:0;padding:6px 4px;text-align:left}
.ak-th{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#6b5a3f;font-weight:500}
.ak-w30{flex:0 0 30px}.ak-w15{flex:0 0 15%}.ak-w30p{flex:0 0 30%}.ak-w38{flex:0 0 38%}.ak-w42{flex:0 0 42%}.ak-w46{flex:0 0 46%}.ak-w55{flex:0 0 55%}
.ak-r{text-align:right}
.ak-bar{position:relative;display:block;height:10px;background:rgba(60,45,25,.14)}
.ak-bar>i{display:block;height:100%;background:#3a3122}
.ak-bar>u{position:absolute;top:-4px;bottom:-4px;width:2px;background:#b3261e}
.ak-lbl{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#6b5a3f}
.ak-big{font:400 50px/1 'Special Elite',ui-monospace,monospace}
.ak-tw{font:400 22px 'Special Elite',ui-monospace,monospace}
.ak-avg{font-size:12px;color:#b3261e;letter-spacing:.04em;text-transform:none}
.ak-small{font-size:12px}
.ak-cmp{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px}
.ak-cmp>div,.ak-box{border:1.5px solid rgba(58,49,34,.5);padding:10px 12px;display:flex;flex-direction:column;gap:4px;background:rgba(58,49,34,.04)}
.ak-rel{position:relative}
.ak-boxes{display:flex;gap:14px;flex-wrap:wrap}.ak-boxes>.ak-box{flex:1 1 220px}
.ak-side{display:grid;grid-template-columns:64px minmax(0,1fr) 28px;gap:8px;align-items:center;font-size:12px}
.ak-maps{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.ak-maps>div{border:1.5px solid #3a3122;padding:8px 10px;display:flex;flex-direction:column;gap:2px;background:rgba(58,49,34,.05)}
.ak-legend{display:flex;gap:14px;font-size:12px}.ak-legend span{display:inline-flex;gap:6px;align-items:center}
.ak-sw{display:inline-block;width:16px;height:9px;background:#3a3122}.ak-sw--avg{width:2px;height:14px;background:#b3261e}
.ak-months{display:flex;flex-direction:column;gap:6px}
.ak-mrow{display:grid;grid-template-columns:40px minmax(0,1fr) 64px;gap:10px;align-items:center;font-size:13px}
.ak-q{border-left:3px solid #b3261e;padding:4px 0 4px 12px;font-family:'Special Elite',ui-monospace,monospace;font-size:16px;margin:0}
.ak-q small{font-family:'IBM Plex Mono',monospace;font-size:12px}
.ak-p{margin:0;font-size:14px;line-height:1.5}
.ak-tl{display:grid;grid-template-columns:62px minmax(0,1fr);gap:4px 12px;font-size:13px}.ak-tl b{font-weight:600}
.ak-zeus{border:2px solid #b3261e;padding:3px 8px;font-weight:600;font-size:11px;color:#b3261e;letter-spacing:.12em;align-self:flex-start}
.ak-btn{font:600 14px 'IBM Plex Mono',monospace;border:1.5px solid #3a3122;background:transparent;color:#2b2418;padding:8px 14px;min-height:40px;cursor:pointer}
.ak-tabs{flex:0 0 auto;display:flex;gap:4px;overflow-x:auto;overflow-y:hidden;padding-bottom:2px}
.ak-tabs button,.ak-nav button{font:600 13px 'IBM Plex Mono',monospace;background:transparent;border:1.5px solid #3a3122;color:#2b2418;padding:0 12px;min-height:40px;cursor:pointer}
.ak-tabs button{flex:0 0 auto;min-height:30px;padding:0 7px;font-size:11px;border-color:rgba(58,49,34,.4)}
.ak-tabs button[aria-pressed=true]{background:#3a3122;color:#efe6cf}
.ak-nav{display:flex;gap:8px;align-items:center;padding-top:12px;border-top:2px solid #3a3122}
.ak-nav span{flex:1;text-align:center;font-size:12px}
.ak-nav button.pri{background:#3a3122;color:#efe6cf}
.ak-nav button:disabled{opacity:.35;cursor:default}
@media (max-width:640px){
.ak-stamp--deck{position:static;order:9;margin-top:18px;transform:rotate(-6deg);font-size:18px}
  .ak{width:100%;height:100dvh;padding:22px 16px 16px;box-shadow:none}
  .ak-big{font-size:40px}
  .yr-ov:has(.yr-switch) .ak-nav{padding-bottom:44px}
}
</style>

<script setup lang="ts">
/*
 * Qualifikationen & Slots → Detailansicht der Slotfreigaben: dieselbe Aufteilung je Bereich und dieselben Stufen
 * (– / 2nd / 1st / Frei / ✕) wie in Verwaltung → Slotfreigaben, aber nur zum Ansehen. Markiert ist die wirksame Stufe
 * und woher sie kommt: eigene Freigabe, Regel, Grundfreigabe oder Sperre für alle.
 */
interface Role { id: number, name: string, hint: string, baseUnlock: boolean, base: boolean, lockedAll: boolean, level: string | null, own: string | null, rule: string | null }
interface Area { id: number, name: string, color: string, roles: Role[] }

defineProps<{ areas: Area[] }>()

const SEG = [
  { value: null, label: '–', title: 'Keine Freigabe', color: '#9AA3B2', bg: 'rgba(154,163,178,0.16)' },
  { value: '2', label: '2nd', title: 'Fest ab 2nd UP', color: '#F0C36A', bg: 'rgba(224,164,58,0.16)' },
  { value: '1', label: '1st', title: 'Fest ab 1st UP', color: '#F0C36A', bg: 'rgba(224,164,58,0.26)' },
  { value: 'X', label: 'Frei', title: 'Freigeschaltet', color: '#7FD1AE', bg: 'rgba(127,209,174,0.18)' },
  { value: 'N', label: '✕', title: 'Verboten', color: '#F2A0A0', bg: 'rgba(242,160,160,0.16)' },
] as const
type Seg = typeof SEG[number]
type Mark = 'own' | 'rule' | 'base' | 'locked' | null

/** Welche Stufe markiert ist und warum; die Reihenfolge entspricht der Wirkung (eigene Stufe vor Sperre, Regel, Grundfreigabe) */
function mark(r: Role, seg: Seg): Mark {
  if (r.own !== null) return seg.value === r.own ? 'own' : null
  if (r.lockedAll) return seg.value === 'N' ? 'locked' : null
  if (r.rule && r.level !== null) return seg.value === r.level ? 'rule' : null
  if (r.base) return seg.value === 'X' ? 'base' : null
  return seg.value === r.level ? 'own' : null
}
const SOURCE: Record<Exclude<Mark, null>, string> = { own: '', rule: 'durch Regel', base: 'Grundfreigabe für alle', locked: 'für alle gesperrt' }

function segStyle(i: number, seg: Seg, m: Mark) {
  const radius = i === 0 ? 'border-radius: 4px 0 0 4px; ' : i === SEG.length - 1 ? 'border-radius: 0 4px 4px 0; ' : 'border-radius: 0; '
  if (m === 'own') return radius + `z-index: 1; background: ${seg.bg}; color: ${seg.color}; border-color: ${seg.color}; font-weight: 500`
  if (m === 'base' || m === 'locked') return radius + `z-index: 1; background: ${seg.bg}; color: ${seg.color}; border-color: ${seg.color}; border-style: dashed; font-weight: 500`
  if (m === 'rule') return radius + 'z-index: 1; background: rgba(180,165,248,0.14); color: var(--rule-text); border-color: var(--rule-text); font-weight: 500'
  return radius + 'z-index: 0; background: var(--surface-100); color: var(--ink-dim); border-color: var(--line-strong); opacity: 0.55'
}

function roleTitle(r: Role) {
  const lines = [r.name]
  if (r.own !== null && r.lockedAll) lines.push('Für alle gesperrt, per eigener Freigabe als Ausnahme freigegeben.')
  else if (r.own !== null) lines.push('Eigene Freigabe.')
  else if (r.lockedAll) lines.push('Für alle gesperrt.')
  else if (r.rule && r.level !== null) lines.push(`Bedingt freigeschaltet: ${r.rule}.`)
  else if (r.base) lines.push('Grundfreigabe: für jedes Mitglied freigeschaltet.')
  else lines.push('Keine Freigabe: nur durch den Zeus slotbar.')
  if (r.hint) lines.push(r.hint)
  return lines.join('\n')
}

/** Kurzüberblick je Bereich: wie viele Rollen frei, ab 1st/2nd UP, verboten */
function areaSummary(a: Area) {
  const n = (lv: string) => a.roles.filter(r => r.level === lv).length
  return [
    { label: 'Frei', n: n('X'), cls: 'text-ok-text' },
    { label: '1st', n: n('1'), cls: 'text-gold-text' },
    { label: '2nd', n: n('2'), cls: 'text-gold-text' },
    { label: '✕', n: n('N'), cls: 'text-danger-text' },
  ].filter(x => x.n)
}
</script>

<template>
  <div
    class="flex flex-col gap-3"
    data-testid="unlock-detail"
  >
    <div class="text-ink-muted text-[12px] flex flex-wrap gap-y-1.5 gap-x-4">
      <span><strong class="text-ink-muted">–</strong> keine</span><span><strong class="text-gold-text">2nd / 1st</strong> fest ab 2nd / 1st UP</span><span><strong class="text-ok-text">Frei</strong> freigeschaltet</span><span><strong class="text-danger-text"><EuGlyph name="x" /></strong> verboten</span><span><strong class="text-rule-text">Regel</strong> bedingt freigeschaltet</span><span><strong class="text-ok-text border border-dashed border-ok-text rounded-sm px-1">Frei</strong> Grundfreigabe (für alle)</span><span><strong class="text-danger-text border border-dashed border-danger-text rounded-sm px-1"><EuGlyph name="x" /></strong> für alle gesperrt</span>
    </div>
    <div class="gap-3 grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))]">
      <section
        v-for="a in areas"
        :key="a.id"
        class="border border-line rounded-md bg-surface-100"
        :aria-label="a.name"
        :data-testid="`unlock-area-${a.id}`"
      >
        <div class="border-b border-line flex gap-2 py-2 px-3 justify-between items-center">
          <span class="flex items-center gap-2 text-ink text-[13px] font-semibold min-w-0"><span
            class="size-2.5 flex-none rounded-full"
            :style="{ background: a.color }"
            aria-hidden="true"
          /><span class="truncate">{{ a.name }}</span></span>
          <span class="flex gap-2 font-mono text-[11px] flex-none"><span
            v-for="s in areaSummary(a)"
            :key="s.label"
            :class="s.cls"
          >{{ s.n }} <EuGlyph
            v-if="s.label === '✕'"
            name="x"
          /><template v-else>{{ s.label }}</template></span></span>
        </div>
        <div
          v-for="r in a.roles"
          :key="r.id"
          class="flex items-center gap-2 border-t border-t-[#1B1F27] px-3 py-1.25"
        >
          <span
            :title="roleTitle(r)"
            class="flex-[1_1_auto] text-ink text-[13px] min-w-0 whitespace-nowrap overflow-hidden text-ellipsis"
          >{{ r.name }}<span
            v-if="r.lockedAll && r.own === null"
            class="font-mono text-danger-text text-[10px] ml-1.5"
          >GESPERRT</span><span
            v-else-if="r.rule && r.own === null && r.level !== null"
            class="font-mono text-rule-text text-[10px] ml-1.5"
          >REGEL</span><span
            v-else-if="r.baseUnlock"
            class="font-mono text-ok-text text-[10px] ml-1.5"
          >ALLE</span></span>
          <span
            class="flex-none inline-flex"
            role="group"
            :aria-label="`Freigabe ${r.name}`"
          ><span
            v-for="(sg, i) in SEG"
            :key="sg.label"
            :aria-current="mark(r, sg) ? 'true' : undefined"
            :aria-label="`${r.name}: ${sg.title}${mark(r, sg) && SOURCE[mark(r, sg)!] ? ` (${SOURCE[mark(r, sg)!]})` : ''}`"
            :title="mark(r, sg) === 'rule' ? `${sg.title} durch Regel: ${r.rule}` : mark(r, sg) ? `${sg.title}${SOURCE[mark(r, sg)!] ? ` – ${SOURCE[mark(r, sg)!]}` : ''}` : sg.title"
            :data-mark="mark(r, sg) ?? undefined"
            class="relative -ml-px inline-flex min-h-6.5 min-w-9 items-center justify-center border px-1.5 font-mono text-[11px] select-none"
            :style="segStyle(i, sg, mark(r, sg))"
          ><EuGlyph
            v-if="sg.value === 'N'"
            name="x"
          /><template v-else>{{ sg.label }}</template></span></span>
        </div>
      </section>
    </div>
    <p class="text-ink-muted text-[12px] m-0">
      Nur zur Ansicht. Ohne Freigabe ist keine Selbsteintragung möglich, der Zeus kann trotzdem einteilen. Ändern geht nur über Verwaltung → Slotfreigaben.
    </p>
  </div>
</template>

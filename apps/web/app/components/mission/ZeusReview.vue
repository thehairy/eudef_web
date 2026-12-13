<script setup lang="ts">
/**
 * Rückblick von „Prüfen & speichern“ im Zeus-Modus: Kopfzeile mit Summen, darunter je Team eine Karte mit
 * seinen Änderungen. Teams mit betroffenen Spielern stehen vorn, gleiche neue oder gelöschte freie Slots werden
 * zusammengefasst („3× Schütze“), damit auch große Umbauten übersichtlich bleiben.
 */
import type { StoredGroup } from '@eudef/db'

type Item = { text: string, groupKey: string, group: string, role: string, who: string, change?: string }
export type ZeusReviewData = {
  fixedMoves?: string[]
  review: { deleted: Item[], switchedOff: Item[], changed: Item[], added: Item[], other: number, notes?: { groupKey: string, group: string, text: string }[], announcement: string }
  limitErrors: string[]
  /** Offduty: Verstöße gegen Begrenzungen nur als Hinweis */
  limitHints?: string[]
  needsApproval: boolean
  approvalIssues: string[]
}
type Kind = 'deleted' | 'off' | 'changed' | 'added' | 'note'
type Row = { kind: Kind, title: string, detail: string, count: number }

const props = defineProps<{ data: ZeusReviewData, groups: StoredGroup[], busy: boolean }>()
const announce = defineModel<boolean>('announce', { required: true })
/** Kommentar für die Genehmigung, z. B. warum eine Begrenzung missachtet wird */
const approvalNote = defineModel<string>('approvalNote', { default: '' })
const emit = defineEmits<{ save: [], back: [] }>()

const KIND: Record<Kind, { chip: string, variant: 'danger' | 'gold' | 'free' | 'muted' }> = {
  deleted: { chip: 'Gelöscht', variant: 'danger' },
  off: { chip: 'Ausgetragen', variant: 'danger' },
  changed: { chip: 'Geändert', variant: 'gold' },
  added: { chip: 'Neu', variant: 'free' },
  note: { chip: 'Angepasst', variant: 'muted' },
}

const rv = computed(() => props.data.review)
const affected = computed(() => rv.value.changed.length + rv.value.switchedOff.length + rv.value.deleted.filter(d => d.who).length)
const summary = computed(() => [
  { kind: 'deleted' as const, n: rv.value.deleted.length },
  { kind: 'off' as const, n: rv.value.switchedOff.length },
  { kind: 'changed' as const, n: rv.value.changed.length },
  { kind: 'added' as const, n: rv.value.added.length },
  { kind: 'note' as const, n: rv.value.notes?.length ?? rv.value.other },
].filter(x => x.n > 0))

const teams = computed(() => {
  const map = new Map<string, { key: string, name: string, rows: Row[], hits: number }>()
  const team = (key: string, name: string) => {
    let t = map.get(key)
    if (!t) map.set(key, (t = { key, name, rows: [], hits: 0 }))
    return t
  }
  /* Gleiche Zeilen ohne Spieler zusammenfassen */
  const push = (t: { rows: Row[] }, r: Omit<Row, 'count'>, merge: boolean) => {
    const same = merge ? t.rows.find(x => x.kind === r.kind && x.title === r.title && !x.detail && !r.detail) : undefined
    if (same) same.count++
    else t.rows.push({ ...r, count: 1 })
  }
  for (const x of rv.value.switchedOff) {
    const t = team(x.groupKey, x.group)
    t.hits++
    push(t, { kind: 'off', title: x.role, detail: `${x.who} wird ausgetragen (Team aus)` }, false)
  }
  for (const x of rv.value.deleted) {
    const t = team(x.groupKey, x.group)
    if (x.who) t.hits++
    push(t, { kind: 'deleted', title: x.role, detail: x.who ? `${x.who} wird ausgetragen` : '' }, true)
  }
  for (const x of rv.value.changed) {
    const t = team(x.groupKey, x.group)
    t.hits++
    push(t, { kind: 'changed', title: x.role, detail: `${x.change ?? ''} · ${x.who} bleibt` }, false)
  }
  for (const x of rv.value.added) push(team(x.groupKey, x.group), { kind: 'added', title: x.role, detail: '' }, true)
  for (const x of rv.value.notes ?? []) push(team(x.groupKey, x.group), { kind: 'note', title: x.text, detail: '' }, false)
  /* Reihenfolge wie in der Slotliste, Teams mit betroffenen Spielern zuerst, entfernte Teams am Ende */
  const pos = (k: string) => {
    const i = props.groups.findIndex(g => g.key === k)
    return i < 0 ? props.groups.length : i
  }
  return [...map.values()].sort((a, b) => Number(b.hits > 0) - Number(a.hits > 0) || pos(a.key) - pos(b.key))
})
</script>

<template>
  <div
    class="flex flex-col gap-3 p-4 text-[13px]"
    data-testid="zeus-review-body"
  >
    <div class="flex flex-wrap items-center gap-2">
      <EuChip
        v-for="s in summary"
        :key="s.kind"
        :variant="KIND[s.kind].variant"
        size="s"
      >
        {{ s.n }} {{ KIND[s.kind].chip }}
      </EuChip>
      <span
        v-if="affected"
        class="text-[12px] text-danger-text"
      >· {{ affected }} eingetragene{{ affected === 1 ? 'r Spieler ist' : ' Spieler sind' }} betroffen</span>
      <span
        v-else-if="summary.length"
        class="text-[12px] text-ink-muted"
      >· keine eingetragenen Spieler betroffen</span>
      <span
        v-else
        class="text-[12px] text-ink-muted"
      >Keine inhaltlichen Änderungen.</span>
    </div>

    <EuNotice
      v-if="data.limitErrors.length"
      variant="danger"
    >
      Begrenzung überschritten: {{ data.limitErrors.join('; ') }}
    </EuNotice>
    <EuNotice
      v-if="data.limitHints?.length"
      variant="info"
      title="Hinweis: Abweichung von den Slotlimits"
      data-testid="limit-hints"
    >
      {{ data.limitHints.join(' · ') }} – bei Offdutys nur zur Info, keine Genehmigung nötig.
    </EuNotice>
    <EuNotice
      v-if="data.needsApproval"
      variant="warn"
      title="Braucht Genehmigung"
    >
      {{ data.approvalIssues.join(' · ') }} – bis zur Genehmigung sind Anmeldung und Slotten gesperrt.
    </EuNotice>
    <EuField
      v-if="data.needsApproval"
      label="Kommentar für die Genehmigung (optional)"
      hint="Warum brauchst du die Abweichung? Sehen alle, die genehmigen dürfen."
    >
      <EuInput
        v-model="approvalNote"
        as="textarea"
        rows="2"
        maxlength="1000"
        placeholder="z. B. Zweiter Sanitäter, weil die Mission lange ohne Nachschub läuft"
        data-testid="zeus-approval-note"
      />
    </EuField>

    <ul
      v-if="teams.length"
      class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-2 p-0"
    >
      <li
        v-for="t in teams"
        :key="t.key"
        class="flex flex-col rounded-md border bg-bg"
        :class="t.hits ? 'border-danger-text' : 'border-line'"
        data-testid="zeus-review-team"
      >
        <div class="flex items-center gap-2 border-b border-line px-3 py-2">
          <strong class="min-w-0 truncate">{{ t.name }}</strong>
          <span
            v-if="t.hits"
            class="ml-auto shrink-0 font-mono text-[10px] uppercase tracking-[0.06em] text-danger-text"
          >{{ t.hits }} betroffen</span>
        </div>
        <ul class="m-0 flex list-none flex-col gap-1.5 px-3 py-2">
          <li
            v-for="(r, n) in t.rows"
            :key="n"
            class="grid grid-cols-[88px_minmax(0,1fr)] items-baseline gap-2"
          >
            <EuChip
              :variant="KIND[r.kind].variant"
              size="s"
              class="justify-center"
            >
              {{ KIND[r.kind].chip }}
            </EuChip>
            <span class="min-w-0">
              <span :class="r.kind === 'note' ? 'text-ink-muted' : ''">{{ r.count > 1 ? `${r.count}× ` : '' }}{{ r.title }}</span>
              <span
                v-if="r.detail"
                class="block text-[12px]"
                :class="r.kind === 'changed' ? 'text-gold-text' : 'text-danger-text'"
              >{{ r.detail }}</span>
            </span>
          </li>
        </ul>
      </li>
    </ul>

    <div
      v-if="data.fixedMoves?.length"
      class="rounded-md border border-gold-line bg-bg px-3 py-2"
    >
      <EuLabel>Feste Inhaber</EuLabel>
      <ul
        class="m-0 mt-1 pl-5 text-gold-text"
        data-testid="zeus-review-fixed"
      >
        <li
          v-for="(x, n) in data.fixedMoves"
          :key="n"
        >
          {{ x }}
        </li>
      </ul>
    </div>

    <div
      v-if="rv.announcement"
      class="flex flex-col gap-2 rounded-md border border-line bg-bg px-3 py-2"
    >
      <EuCheckLabel v-model="announce">
        Betroffene auf Discord benachrichtigen (Vorlage „Slot geändert“ unter Verbindungen › Discord › Nachrichten; immer im Missionsverlauf)
      </EuCheckLabel>
      <details>
        <summary class="cursor-pointer text-[12px] text-ink-muted">
          Zusammenfassung ansehen
        </summary>
        <pre class="m-0 mt-2 whitespace-pre-wrap rounded-sm border border-line bg-surface-100 p-3 font-mono text-[12px] text-ink-soft">{{ rv.announcement }}</pre>
      </details>
    </div>

    <div class="flex gap-2">
      <EuButton
        variant="primary"
        size="s"
        :disabled="busy || data.limitErrors.length > 0"
        data-testid="zeus-save"
        @click="emit('save')"
      >
        {{ rv.announcement && announce ? 'Speichern & Betroffene benachrichtigen' : 'Speichern' }}
      </EuButton>
      <EuButton
        size="s"
        @click="emit('back')"
      >
        Zurück
      </EuButton>
    </div>
  </div>
</template>

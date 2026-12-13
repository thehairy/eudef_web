<script setup lang="ts">
/*
 * Kalender: ein Termin in der Schublade. Details, Verlauf und die Knöpfe, die die Person hier darf: genehmigen/ablehnen
 * (Vorplanung), bearbeiten, verschieben, tauschen, absagen, Änderungsanträge entscheiden oder zurückziehen,
 * „Mission erstellen“ (Assistent mit dem Eintrag) und „Neues Datum beantragen“ nach einer Ablehnung.
 */
import { apiError, fmtWhen } from '~/utils/format'
import { busyOf, type CalData, type CalItem, calDay, kwOf, rangeOf, statusOf, typeLabel } from '~/utils/mission-calendar'

const props = defineProps<{ data: CalData, item: CalItem }>()
const emit = defineEmits<{ close: [], changed: [], edit: [] }>()
const toast = useToast()

type Mode = 'view' | 'move' | 'retry' | 'swap' | 'reject' | 'cancel' | 'rejectChange'
const mode = ref<Mode>('view')
const i = computed(() => props.item)
const st = computed(() => statusOf(i.value, props.data.today))
const busyFlag = ref(false)
const err = ref('')
const note = ref('')
const slot = reactive({ day: i.value.day, start: i.value.start, end: i.value.end })
const swapWith = ref<number | null>(null)
watch(() => props.item.key, () => {
  mode.value = 'view'
  err.value = ''
})
function go(m: Mode) {
  err.value = ''
  note.value = ''
  Object.assign(slot, { day: i.value.day, start: i.value.start, end: i.value.end })
  swapWith.value = swapTargets.value[0]?.planId ?? null
  mode.value = m
}

const swapTargets = computed(() => props.data.items.filter(x => x.planId && x.planId !== i.value.planId && x.status === 'approved' && !x.missionId && !x.change && x.day >= props.data.today && !x.masked))
const slotClash = computed(() => {
  const r = rangeOf(slot.day, slot.start, slot.end)
  if (!r) return []
  return busyOf(props.data.items).filter(o => o.planId !== i.value.planId && o.range[0] < r[1] && r[0] < o.range[1])
})
const blocked = computed(() => props.data.blocks.find(b => b.day === slot.day))

async function act(body: Record<string, unknown>, okText: string) {
  if (!i.value.planId) return
  busyFlag.value = true
  err.value = ''
  try {
    await $fetch(`/api/mission-calendar/${i.value.planId}`, { method: 'POST', body })
    toast.add({ title: okText, color: 'success' })
    mode.value = 'view'
    emit('changed')
  }
  catch (e) {
    err.value = apiError(e).message
  }
  finally {
    busyFlag.value = false
  }
}
const needsApproval = computed(() => i.value.can.moveNeedsApproval)
function submit() {
  if (mode.value === 'move') return act({ action: 'move', ...slot }, needsApproval.value ? 'Verschiebung beantragt.' : `Verschoben auf ${calDay(slot.day)} ${slot.start}–${slot.end}.`)
  if (mode.value === 'retry') return act({ action: 'retry', ...slot }, 'Neu beantragt.')
  if (mode.value === 'swap') return swapWith.value && act({ action: 'swap', withId: swapWith.value }, needsApproval.value ? 'Tausch beantragt.' : 'Getauscht.')
  if (mode.value === 'reject') return act({ action: 'reject', note: note.value }, 'Abgelehnt.')
  if (mode.value === 'rejectChange') return act({ action: 'rejectChange', note: note.value }, 'Änderung abgelehnt.')
  if (mode.value === 'cancel') return act({ action: 'cancel', note: note.value }, i.value.status === 'pending' ? 'Antrag zurückgezogen, die Zeit ist wieder frei.' : 'Abgesagt, die Zeit ist wieder frei.')
}
const MODE_TITLE: Record<Exclude<Mode, 'view'>, string> = { move: 'Verschieben', retry: 'Neues Datum beantragen', swap: 'Tauschen', reject: 'Antrag ablehnen', cancel: 'Absagen', rejectChange: 'Änderung ablehnen' }
const submitText = computed(() => {
  if (mode.value === 'move') return needsApproval.value ? 'Verschiebung beantragen' : 'Verschieben'
  if (mode.value === 'swap') return needsApproval.value ? 'Tausch beantragen' : 'Tauschen'
  if (mode.value === 'retry') return 'Beantragen'
  if (mode.value === 'cancel') return i.value.status === 'pending' ? 'Antrag zurückziehen' : 'Absagen'
  return 'Ablehnen'
})
const changeText = computed(() => {
  const c = i.value.change
  if (!c) return ''
  return c.kind === 'move' ? `Verschiebung auf ${calDay(c.day)} ${c.start}–${c.end} beantragt.` : `Tausch mit „${c.withTitle}“ (${calDay(c.withDay)}) beantragt.`
})
</script>

<template>
  <CalendarDrawer
    :eyebrow="`KW ${kwOf(i.day)} · ${calDay(i.day)}`"
    :title="mode === 'view' ? i.title : `${MODE_TITLE[mode]}: ${i.title}`"
    @close="emit('close')"
  >
    <template v-if="i.masked">
      <EuNotice variant="plain">
        Für diese Zeit ({{ i.start }}–{{ i.end }}) liegt schon ein Antrag vor. Details sehen nur der Antragsteller und die
        Vorplanung. Solange er offen ist, ist die Zeit belegt.
      </EuNotice>
    </template>

    <template v-else-if="mode === 'view'">
      <div class="flex flex-wrap items-center gap-2">
        <EuTypeChip
          :type="i.type"
          size="s"
        />
        <EuChip
          size="s"
          :variant="st.variant"
          data-testid="cal-panel-status"
        >
          {{ st.text }}
        </EuChip>
      </div>
      <EuNotice
        v-if="i.change"
        variant="warn"
        data-testid="cal-panel-change"
      >
        {{ changeText }} Bis zur Entscheidung bleibt alles, wie es ist.
      </EuNotice>
      <EuNotice
        v-if="i.status === 'rejected'"
        variant="danger"
      >
        <b>Abgelehnt:</b> {{ i.statusNote || '–' }}
      </EuNotice>
      <EuNotice
        v-if="i.status === 'cancelled' && i.statusNote"
        variant="plain"
      >
        <b>Abgesagt:</b> {{ i.statusNote }}
      </EuNotice>
      <EuNotice
        v-if="i.planId && i.missionId"
        variant="plain"
      >
        Aus diesem Eintrag ist eine Mission entstanden. Änderungen macht ihr ab jetzt an der Mission; der Kalender zeigt sie automatisch.
      </EuNotice>
      <EuNotice
        v-if="!i.planId"
        variant="plain"
      >
        Mission ohne Kalendereintrag: Sie steht automatisch im Kalender und belegt ihre Zeit.
      </EuNotice>
      <dl class="m-0 grid grid-cols-[130px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[13.5px]">
        <dt class="text-ink-muted">
          Datum
        </dt>
        <dd class="m-0">
          {{ calDay(i.day) }} · KW {{ kwOf(i.day) }}
        </dd>
        <dt class="text-ink-muted">
          Zeit
        </dt>
        <dd class="m-0">
          {{ i.start }}–{{ i.end }} Uhr
        </dd>
        <dt class="text-ink-muted">
          Art
        </dt>
        <dd class="m-0">
          {{ typeLabel(i.type) }}
        </dd>
        <dt class="text-ink-muted">
          Hauptzeus
        </dt>
        <dd class="m-0">
          {{ i.zeus?.name ?? '—' }} <span class="text-ink-dim">(verantwortlich)</span>
        </dd>
        <dt class="text-ink-muted">
          Missionsbauer
        </dt>
        <dd class="m-0">
          {{ i.builder?.name ?? '—' }}
        </dd>
        <dt class="text-ink-muted">
          Karte
        </dt>
        <dd class="m-0">
          {{ i.map || '—' }}
        </dd>
        <dt class="text-ink-muted">
          Ausrüstung
        </dt>
        <dd class="m-0">
          {{ i.loadout || '—' }}
        </dd>
        <dt class="text-ink-muted">
          Kommentar
        </dt>
        <dd class="m-0 whitespace-pre-line">
          {{ i.comment || '—' }}
        </dd>
      </dl>
      <div v-if="i.log.length">
        <EuLabel class="mb-2 block">
          Verlauf
        </EuLabel>
        <ul
          class="m-0 flex list-none flex-col gap-1.5 p-0 text-[12.5px]"
          data-testid="cal-panel-log"
        >
          <li
            v-for="(l, n) in i.log"
            :key="n"
            class="flex gap-2.5"
          >
            <span class="shrink-0 font-mono text-ink-dim">{{ fmtWhen(l.at) }}</span>
            <span class="text-ink-soft">{{ l.who }} – {{ l.text }}</span>
          </li>
        </ul>
      </div>
      <p
        v-if="!i.mine && !data.can.plan && data.can.request && i.planId && i.day >= data.today"
        class="m-0 text-[12.5px] text-ink-muted"
      >
        Nicht dein Eintrag: Ändern können nur Antragsteller, Hauptzeus, Bauer und die Vorplanung.
      </p>
    </template>

    <template v-else-if="mode === 'move' || mode === 'retry'">
      <div class="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 max-sm:grid-cols-2 max-sm:[&>*:first-child]:col-span-2">
        <EuField label="Neues Datum">
          <EuInput
            v-model="slot.day"
            type="date"
            :min="data.today"
            :max="data.until"
            data-testid="cal-move-day"
          />
        </EuField>
        <EuField label="Beginn">
          <EuInput
            v-model="slot.start"
            type="time"
            data-testid="cal-move-start"
          />
        </EuField>
        <EuField label="Ende">
          <EuInput
            v-model="slot.end"
            type="time"
            data-testid="cal-move-end"
          />
        </EuField>
      </div>
      <EuNotice
        v-if="blocked"
        variant="danger"
      >
        Am {{ calDay(slot.day) }} ist der Sperrtag „{{ blocked.label }}“.
      </EuNotice>
      <EuNotice
        v-else-if="slotClash.length"
        variant="danger"
      >
        <b>Überschneidung:</b> {{ slotClash.map(c => c.label).join(', ') }}.
      </EuNotice>
      <p class="m-0 text-[12px] text-ink-dim">
        Planbar bis {{ calDay(data.until) }}. Tipp: Im Monat kannst du den Eintrag auch auf einen anderen Tag ziehen (Uhrzeit bleibt).
      </p>
      <EuNotice
        v-if="mode === 'move' && needsApproval"
        variant="warn"
      >
        Dein Eintrag ist genehmigt. Die Verschiebung braucht eine neue Genehmigung; bis dahin bleibt er, wo er ist, und die neue Zeit ist für dich reserviert.
      </EuNotice>
    </template>

    <template v-else-if="mode === 'swap'">
      <EuField
        label="Tauschen mit"
        hint="Beide Einträge wechseln Datum und Uhrzeit, sonst bleibt alles gleich. Nur genehmigte, kommende Einträge ohne Mission."
      >
        <EuInput
          v-model="swapWith"
          as="select"
          data-testid="cal-swap-with"
        >
          <option
            v-for="x in swapTargets"
            :key="x.key"
            :value="x.planId"
          >
            {{ calDay(x.day) }} {{ x.start }}–{{ x.end }} · {{ x.title }} ({{ x.zeus?.name ?? '—' }})
          </option>
        </EuInput>
      </EuField>
      <EuNotice
        v-if="!swapTargets.length"
        variant="plain"
      >
        Gerade gibt es keinen Eintrag zum Tauschen.
      </EuNotice>
      <EuNotice
        v-if="needsApproval"
        variant="warn"
      >
        Ein Tausch betrifft auch den anderen Hauptzeus und braucht deshalb eine Genehmigung der Vorplanung.
      </EuNotice>
    </template>

    <template v-else>
      <EuField :label="mode === 'cancel' ? 'Grund (optional, steht im Verlauf und in der Benachrichtigung)' : 'Warum? (sieht der Antragsteller)'">
        <EuInput
          v-model="note"
          as="textarea"
          rows="3"
          data-testid="cal-reason"
        />
      </EuField>
    </template>

    <p
      v-if="err"
      class="m-0 text-[13px] text-danger-text"
      data-testid="cal-panel-error"
    >
      {{ err }}
    </p>

    <template #foot>
      <template v-if="mode === 'view' && !i.masked">
        <EuButton
          v-if="i.missionId"
          variant="primary"
          :to="`/portal/missionen/${i.missionId}`"
        >
          Zur Mission{{ i.eventNo ? ` #${i.eventNo}` : '' }}
        </EuButton>
        <EuButton
          v-if="i.can.createMission"
          variant="primary"
          :to="`/portal/missionen/neu?plan=${i.planId}`"
          data-testid="cal-act-mission"
        >
          Mission erstellen
        </EuButton>
        <template v-if="i.can.decide">
          <EuButton
            variant="accent"
            :disabled="busyFlag"
            data-testid="cal-act-approve"
            @click="act({ action: 'approve' }, 'Genehmigt.')"
          >
            Genehmigen
          </EuButton>
          <EuButton
            variant="danger"
            data-testid="cal-act-reject"
            @click="go('reject')"
          >
            Ablehnen …
          </EuButton>
        </template>
        <template v-if="i.can.decideChange">
          <EuButton
            variant="accent"
            :disabled="busyFlag"
            data-testid="cal-act-approve-change"
            @click="act({ action: 'approveChange' }, 'Änderung genehmigt.')"
          >
            {{ i.change?.kind === 'move' ? 'Verschiebung' : 'Tausch' }} genehmigen
          </EuButton>
          <EuButton
            variant="danger"
            @click="go('rejectChange')"
          >
            Ablehnen …
          </EuButton>
        </template>
        <EuButton
          v-if="i.can.withdrawChange && !i.can.decideChange"
          :disabled="busyFlag"
          @click="act({ action: 'withdrawChange' }, 'Antrag zurückgezogen.')"
        >
          Antrag zurückziehen
        </EuButton>
        <EuButton
          v-if="i.can.edit"
          data-testid="cal-act-edit"
          @click="emit('edit')"
        >
          Bearbeiten
        </EuButton>
        <EuButton
          v-if="i.can.move"
          data-testid="cal-act-move"
          @click="go('move')"
        >
          Verschieben …
        </EuButton>
        <EuButton
          v-if="i.can.swap"
          data-testid="cal-act-swap"
          @click="go('swap')"
        >
          Tauschen …
        </EuButton>
        <EuButton
          v-if="i.can.retry"
          @click="go('retry')"
        >
          Neues Datum beantragen …
        </EuButton>
        <EuButton
          v-if="i.can.cancel"
          variant="danger"
          data-testid="cal-act-cancel"
          @click="go('cancel')"
        >
          {{ i.status === 'pending' ? 'Antrag zurückziehen' : 'Absagen …' }}
        </EuButton>
      </template>
      <template v-else-if="mode !== 'view'">
        <EuButton
          :variant="mode === 'reject' || mode === 'rejectChange' || mode === 'cancel' ? 'danger' : 'primary'"
          :disabled="busyFlag || (mode === 'swap' && !swapWith)"
          data-testid="cal-submit"
          @click="submit"
        >
          {{ submitText }}
        </EuButton>
        <EuButton @click="mode = 'view'">
          Zurück
        </EuButton>
      </template>
    </template>
  </CalendarDrawer>
</template>

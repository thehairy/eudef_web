<script setup lang="ts">
/*
 * Kalender: Eintrag vorplanen oder bearbeiten (Schublade). Neu: Datum, Beginn, Ende mit Vorschau auf Überschneidungen
 * (der Server prüft verbindlich). Bearbeiten ändert Datum und Zeit nicht – dafür gibt es Verschieben/Tauschen.
 * Hauptzeus eines genehmigten Eintrags ändert nur die Vorplanung.
 */
import { EVENT_TYPES, type EventType, PLAN_DEFAULT_END, PLAN_DEFAULT_START, PLAN_LIMITS } from '@eudef/domain'
import { apiError } from '~/utils/format'
import { busyOf, type CalData, type CalItem, calDay, kwOf, rangeOf } from '~/utils/mission-calendar'

const props = defineProps<{ data: CalData, item?: CalItem | null, day?: string | null, me: number | null }>()
const emit = defineEmits<{ close: [], saved: [id: number | null] }>()
const toast = useToast()

const edit = computed(() => !!props.item)
const lists = computed(() => props.data.lists ?? { maps: [], loadouts: [], members: [] })
const FREE = -1
const it = props.item
const form = reactive({
  day: props.day ?? props.data.today,
  start: it?.start ?? PLAN_DEFAULT_START,
  end: it?.end ?? PLAN_DEFAULT_END,
  type: (it?.type ?? 'main_event') as EventType,
  title: it?.title ?? '',
  mainZeusId: (it ? it.zeus?.id ?? null : props.me) as number | null,
  builderId: (it ? it.builder?.id ?? null : null) as number | null,
  mapId: (it ? (it.mapId ?? (it.mapName ? FREE : null)) : null) as number | null,
  mapName: it?.mapName ?? '',
  loadoutId: (it?.loadoutId ?? null) as number | null,
  comment: it?.comment ?? '',
})
const types = computed(() => EVENT_TYPES.filter(t => (t.key === 'training' ? props.data.can.training : t.key === 'drill' ? props.data.can.drill : true) || t.key === form.type))
const zeusLocked = computed(() => edit.value && !props.item?.can.editZeus)

const busy = computed(() => busyOf(props.data.items).filter(o => !(props.item?.planId && o.planId === props.item.planId)))
const sameDay = computed(() => {
  if (edit.value || !/^\d{4}-\d{2}-\d{2}$/.test(form.day)) return []
  const base = Date.parse(`${form.day}T00:00:00Z`) / 60_000
  return busy.value.filter(o => o.key[0] !== 'c' && o.range[0] < base + 1440 && o.range[1] > base)
})
const clashes = computed(() => {
  const r = rangeOf(form.day, form.start, form.end)
  return r ? busy.value.filter(o => o.range[0] < r[1] && r[0] < o.range[1]) : []
})
const blocked = computed(() => props.data.blocks.find(b => b.day === form.day))

const err = ref('')
const saving = ref(false)
async function save() {
  err.value = ''
  const miss = [!form.title.trim() && 'Titel', !form.mainZeusId && 'Hauptzeus', !(form.mapId && form.mapId !== FREE) && !form.mapName.trim() && 'Karte'].filter(Boolean)
  if (miss.length) {
    err.value = `${miss.join(', ')} fehlt.`
    return
  }
  const fields = {
    type: form.type, title: form.title.trim(), mainZeusId: form.mainZeusId, builderId: form.builderId,
    mapId: form.mapId === FREE ? null : form.mapId, mapName: form.mapId === FREE ? form.mapName.trim() : '', loadoutId: form.loadoutId, comment: form.comment.trim(),
  }
  saving.value = true
  try {
    if (props.item?.planId) {
      await $fetch(`/api/mission-calendar/${props.item.planId}`, { method: 'POST', body: { action: 'edit', fields } })
      toast.add({ title: 'Gespeichert.', color: 'success' })
      emit('saved', props.item.planId)
    }
    else {
      const r = await $fetch('/api/mission-calendar', { method: 'POST', body: { ...fields, day: form.day, start: form.start, end: form.end } })
      toast.add({ title: r.status === 'approved' ? `Eingetragen: ${fields.title} am ${calDay(form.day)}.` : 'Beantragt. Die Vorplanung bekommt eine Nachricht.', color: 'success' })
      emit('saved', r.id)
    }
  }
  catch (e) {
    err.value = apiError(e).message
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <CalendarDrawer
    :eyebrow="edit ? `Eintrag bearbeiten · KW ${kwOf(item!.day)}` : 'Mission vorplanen'"
    :title="edit ? item!.title : 'Neuer Kalendereintrag'"
    @close="emit('close')"
  >
    <template v-if="!edit">
      <div class="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 max-sm:grid-cols-2 max-sm:[&>*:first-child]:col-span-2">
        <EuField
          label="Datum"
          required
        >
          <EuInput
            v-model="form.day"
            type="date"
            :min="data.today"
            :max="data.until"
            data-testid="cal-form-day"
          />
        </EuField>
        <EuField
          label="Beginn"
          required
        >
          <EuInput
            v-model="form.start"
            type="time"
            data-testid="cal-form-start"
          />
        </EuField>
        <EuField
          label="Ende"
          required
        >
          <EuInput
            v-model="form.end"
            type="time"
            data-testid="cal-form-end"
          />
        </EuField>
      </div>
      <EuNotice
        v-if="blocked"
        variant="danger"
      >
        Am {{ calDay(form.day) }} ist der Sperrtag „{{ blocked.label }}“.
      </EuNotice>
      <EuNotice
        v-else-if="clashes.length"
        variant="danger"
        data-testid="cal-form-clash"
      >
        <b>Überschneidung:</b> {{ clashes.map(c => c.label).join(', ') }}. Bitte eine andere Zeit wählen.
      </EuNotice>
      <EuNotice
        v-else-if="sameDay.length"
        variant="plain"
      >
        Schon an diesem Tag: {{ sameDay.map(c => c.label).join(', ') }}. Deine Zeit passt.
      </EuNotice>
      <p class="m-0 text-[12px] text-ink-dim">
        KW {{ kwOf(form.day) }} · planbar bis {{ calDay(data.until) }}. Mehrere Einträge pro Tag gehen, solange sie sich
        zeitlich nicht überschneiden. Endet die Mission nach Mitternacht, einfach die Endzeit (z. B. 00:30) eintragen.
      </p>
    </template>
    <EuNotice
      v-else
      variant="plain"
    >
      {{ calDay(item!.day) }} · {{ item!.start }}–{{ item!.end }}. Datum und Zeit änderst du über „Verschieben“ oder „Tauschen“.
    </EuNotice>

    <div class="flex flex-col gap-1.5 text-[13px] text-ink-muted">
      <span>Art<EuFieldMark required /></span>
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="t in types"
          :key="t.key"
          type="button"
          class="min-h-9.5 cursor-pointer rounded-sm border border-(--c) bg-bg px-3 font-mono text-[11.5px] tracking-[0.12em] text-ink-soft uppercase aria-pressed:bg-(--c) aria-pressed:text-on-accent"
          :style="{ '--c': t.color }"
          :aria-pressed="form.type === t.key"
          :data-testid="`cal-form-type-${t.key}`"
          @click="form.type = t.key"
        >
          {{ t.label }}
        </button>
      </div>
      <span class="text-[12px] text-ink-dim">Ausbildung und Manöver nur mit dem jeweiligen Recht, wie im Erstell-Assistenten.</span>
    </div>

    <EuField
      label="Titel"
      required
    >
      <EuInput
        v-model="form.title"
        :maxlength="PLAN_LIMITS.title"
        placeholder="z. B. Operation Muster"
        data-testid="cal-form-title"
      />
    </EuField>

    <div class="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
      <EuField
        label="Hauptzeus (verantwortlich)"
        required
      >
        <EuInput
          v-model="form.mainZeusId"
          as="select"
          :disabled="zeusLocked"
          data-testid="cal-form-zeus"
        >
          <option :value="null">
            Bitte wählen …
          </option>
          <option
            v-for="m in lists.members"
            :key="m.id"
            :value="m.id"
          >
            {{ m.name }}
          </option>
        </EuInput>
      </EuField>
      <EuField
        label="Missionsbauer"
        optional
      >
        <EuInput
          v-model="form.builderId"
          as="select"
          data-testid="cal-form-builder"
        >
          <option :value="null">
            —
          </option>
          <option
            v-for="m in lists.members"
            :key="m.id"
            :value="m.id"
          >
            {{ m.name }}
          </option>
        </EuInput>
      </EuField>
    </div>

    <div class="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
      <EuField
        label="Karte"
        required
      >
        <EuInput
          v-model="form.mapId"
          as="select"
          data-testid="cal-form-map"
        >
          <option :value="null">
            Karte wählen …
          </option>
          <option
            v-for="m in lists.maps"
            :key="m.id"
            :value="m.id"
          >
            {{ m.name }}
          </option>
          <option :value="FREE">
            Andere (Freitext) …
          </option>
        </EuInput>
        <EuInput
          v-if="form.mapId === FREE"
          v-model="form.mapName"
          :maxlength="PLAN_LIMITS.mapName"
          placeholder="Karte als Freitext"
          data-testid="cal-form-map-free"
        />
      </EuField>
      <EuField
        label="Ausrüstung"
        optional
      >
        <EuInput
          v-model="form.loadoutId"
          as="select"
          data-testid="cal-form-loadout"
        >
          <option :value="null">
            —
          </option>
          <option
            v-for="l in lists.loadouts"
            :key="l.id"
            :value="l.id"
          >
            {{ l.name }}
          </option>
        </EuInput>
      </EuField>
    </div>

    <EuField
      label="Kommentar"
      optional
    >
      <EuInput
        v-model="form.comment"
        as="textarea"
        rows="3"
        :maxlength="PLAN_LIMITS.comment"
        placeholder="z. B. Teil 2 der Kampagne, Spezialevent erklären …"
        data-testid="cal-form-comment"
      />
    </EuField>

    <EuNotice
      v-if="edit && zeusLocked"
      variant="plain"
    >
      Titel, Art, Karte, Ausrüstung, Bauer und Kommentar änderst du ohne neue Genehmigung. Den Hauptzeus tauscht nur die Vorplanung.
    </EuNotice>
    <EuNotice
      v-if="!edit && !data.can.plan"
      variant="warn"
    >
      Dein Eintrag ist erst <b>beantragt</b>. Die Zeit ist damit für andere belegt, bis jemand mit „Missionsvorplanung“ ihn genehmigt oder ablehnt.
    </EuNotice>
    <EuNotice
      v-if="!edit && data.can.plan"
      variant="info"
    >
      Du hast „Missionsvorplanung“: dein Eintrag ist sofort genehmigt.
    </EuNotice>
    <p
      v-if="err"
      class="m-0 text-[13px] text-danger-text"
      data-testid="cal-form-error"
    >
      {{ err }}
    </p>

    <template #foot>
      <EuButton
        variant="primary"
        :disabled="saving"
        data-testid="cal-form-save"
        @click="save"
      >
        {{ edit ? 'Speichern' : data.can.plan ? 'Eintragen' : 'Beantragen' }}
      </EuButton>
      <EuButton @click="emit('close')">
        Abbrechen
      </EuButton>
    </template>
  </CalendarDrawer>
</template>

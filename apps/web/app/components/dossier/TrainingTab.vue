<script setup lang="ts">
/*
 * Profil-Reiter „Ausbildungen“ (Ausbildungscenter): erreichte Meilensteine je Bereich und der Stand zu den Freigaben,
 * die das Ausbildungscenter vergibt. Abhaken mit „Meilensteine vergeben“ (nicht bei sich selbst, außer Superuser):
 * Datum (Standard heute) und Bemerkung landen in der Dienstakte; ist damit eine Regel erfüllt, kommt die Freigabe sofort.
 */
import { apiError, fmtDay, fmtWhen } from '~/utils/format'

const props = defineProps<{ memberId: number }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const { data, refresh } = await useFetch(() => `/api/members/${props.memberId}/training`)

type Area = NonNullable<typeof data.value>['areas'][number]
type Milestone = Area['milestones'][number]
type Goal = NonNullable<typeof data.value>['goals'][number]

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
/** Offenes Formular: Abhaken (Datum, Bemerkung) oder Zurücknehmen bestätigen */
const form = ref<{ id: number, mode: 'tick' | 'untick', date: string, note: string } | null>(null)
function open(m: Milestone) {
  form.value = m.achieved ? { id: m.id, mode: 'untick', date: '', note: '' } : { id: m.id, mode: 'tick', date: today(), note: '' }
}
const busy = ref(false)
async function submit(m: Milestone) {
  const f = form.value
  if (!f) return
  busy.value = true
  try {
    const res = await $fetch<{ changed: boolean, granted: number }>(`/api/members/${props.memberId}/milestones`, {
      method: 'POST',
      body: f.mode === 'tick' ? { milestoneId: m.id, achieved: true, date: f.date, note: f.note } : { milestoneId: m.id, achieved: false },
    })
    const extra = res.granted ? ` ${res.granted} Freigabe(n) dadurch vergeben.` : ''
    toast.add({ title: f.mode === 'tick' ? `„${m.name}“ abgehakt.${extra}` : `„${m.name}“ zurückgenommen.`, color: 'success' })
    form.value = null
    await refresh()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const areas = computed(() => (data.value?.areas ?? []).filter(a => a.milestones.length))
/** Ziele nach Bereich der Zielrolle, offene zuerst */
const STATUS_ORDER: Record<Goal['status'], number> = { open: 0, rule: 1, granted: 1, have: 2, blocked: 3 }
const goalGroups = computed(() => {
  const goals = data.value?.goals ?? []
  const out = (data.value?.areas ?? []).map(a => ({
    ...a,
    goals: goals.filter(g => g.areaId === a.id).sort((x, y) => STATUS_ORDER[x.status] - STATUS_ORDER[y.status] || x.role.localeCompare(y.role, 'de')),
  }))
  return out.filter(a => a.goals.length)
})
const STATUS: Record<Goal['status'], { label: string, variant: 'ok' | 'pending' | 'muted' | 'danger' | 'rule' }> = {
  granted: { label: 'VERGEBEN', variant: 'ok' },
  /* Ausbildungsregel „Regel“ (BUG-27): gilt live, solange die Bedingungen erfüllt sind */
  rule: { label: 'REGEL ERFÜLLT', variant: 'rule' },
  have: { label: 'SCHON FREIGEGEBEN', variant: 'muted' },
  open: { label: 'OFFEN', variant: 'pending' },
  blocked: { label: 'VERBOTEN', variant: 'danger' },
}
const fmtH = (h: number | null) => (h === null ? '' : `${String(Math.round(h * 10) / 10).replace('.', ',')} h`)
const pct = (p: Goal['parts'][number]) => (p.need ? (p.have ?? 0) / p.need * 100 : p.met ? 100 : 0)
</script>

<template>
  <div
    v-if="data"
    class="flex flex-col gap-4"
    data-testid="training-tab"
  >
    <DossierSkilltreeProgress :member-id="memberId" />
    <!-- Meilensteine -->
    <EuCard aria-label="Meilensteine">
      <EuCardHead>
        <EuLabel
          as="h3"
          class="m-0"
        >
          MEILENSTEINE
        </EuLabel>
        <span class="font-mono text-[11px] text-ink-dim">
          {{ areas.reduce((n, a) => n + a.milestones.filter(m => m.achieved).length, 0) }} /
          {{ areas.reduce((n, a) => n + a.milestones.length, 0) }} erreicht
        </span>
      </EuCardHead>
      <p
        v-if="!areas.length"
        class="m-0 px-5 py-4 text-[13px] text-ink-muted"
      >
        Im Ausbildungscenter sind noch keine Meilensteine angelegt.
      </p>
      <div
        v-else
        class="grid gap-4 px-5 py-4 md:grid-cols-2"
      >
        <section
          v-for="a in areas"
          :key="a.id"
          class="overflow-hidden rounded-md border border-l-4"
          :style="{ borderColor: a.color }"
          :aria-label="`Meilensteine ${a.name}`"
          data-testid="training-area"
        >
          <div
            class="flex items-center gap-2 border-b px-4 py-2"
            :style="{ borderColor: a.color, background: `color-mix(in srgb, ${a.color} 18%, transparent)` }"
          >
            <span
              class="size-2.5 rounded-full"
              :style="{ background: a.color }"
            />
            <EuLabel
              as="h4"
              class="m-0"
            >
              {{ a.name }}
            </EuLabel>
            <span class="ml-auto font-mono text-[10px] text-ink-dim">
              {{ a.milestones.filter(m => m.achieved).length }} / {{ a.milestones.length }}
            </span>
          </div>
          <div
            v-for="m in a.milestones"
            :key="m.id"
            class="flex flex-col gap-2 border-b border-line px-4 py-2.5 last:border-b-0"
            data-testid="training-milestone"
          >
            <label class="flex items-start gap-3">
              <EuCheck
                :checked="!!m.achieved"
                :disabled="!data.canEdit || busy || !!m.lms"
                :aria-label="m.lms ? `${m.name} (kommt aus dem Skilltree)` : m.achieved ? `${m.name} zurücknehmen` : `${m.name} abhaken`"
                @click.prevent="data.canEdit && !m.lms && open(m)"
              />
              <span class="min-w-0 flex-1">
                <span
                  class="block text-[14px]"
                  :class="m.achieved ? 'text-ink' : 'text-ink-soft'"
                >{{ m.name }}<EuChip
                  v-if="m.lms"
                  variant="dim"
                  class="ml-2 align-middle"
                  :title="`Hakt der Skilltree ab: ${m.lms.kind === 'badge' ? 'Abzeichen' : 'Skill'} „${m.lms.name}“`"
                  data-testid="training-milestone-lms"
                >SKILLTREE</EuChip></span>
                <span
                  v-if="m.description"
                  class="block text-[12px] text-ink-muted"
                >{{ m.description }}</span>
                <span
                  v-if="m.achieved"
                  class="block font-mono text-[11px] text-ok-text"
                >
                  erreicht {{ fmtDay(m.achieved.on) }}<template v-if="m.achieved.by"> · {{ m.achieved.by }}</template><template v-if="m.achieved.note"> · {{ m.achieved.note }}</template>
                </span>
              </span>
            </label>
            <form
              v-if="form?.id === m.id"
              class="flex flex-wrap items-center gap-2 pl-8"
              data-testid="training-milestone-form"
              @submit.prevent="submit(m)"
            >
              <template v-if="form.mode === 'tick'">
                <EuInput
                  v-model="form.date"
                  type="date"
                  size="s"
                  :max="today()"
                  aria-label="Erreicht am"
                  required
                />
                <EuInput
                  v-model="form.note"
                  size="s"
                  class="min-w-40 flex-1"
                  placeholder="Bemerkung (optional)"
                  aria-label="Bemerkung"
                  maxlength="512"
                />
                <EuButton
                  type="submit"
                  size="s"
                  variant="primary"
                  :disabled="busy || !form.date"
                  data-testid="training-milestone-confirm"
                >
                  Abhaken
                </EuButton>
              </template>
              <template v-else>
                <span class="text-[13px] text-ink-soft">Meilenstein zurücknehmen? Schon vergebene Freigaben bleiben.</span>
                <EuButton
                  type="submit"
                  size="s"
                  variant="danger"
                  :disabled="busy"
                  data-testid="training-milestone-confirm"
                >
                  Zurücknehmen
                </EuButton>
              </template>
              <EuButton
                size="s"
                variant="ghost"
                @click="form = null"
              >
                Abbrechen
              </EuButton>
            </form>
          </div>
        </section>
      </div>
    </EuCard>

    <!-- Freigaben aus dem Ausbildungscenter -->
    <EuCard aria-label="Freigaben aus dem Ausbildungscenter">
      <EuCardHead>
        <EuLabel
          as="h3"
          class="m-0"
        >
          FREIGABEN AUS DEM AUSBILDUNGSCENTER
        </EuLabel>
      </EuCardHead>
      <p class="m-0 border-b border-line px-5 py-3 text-[12px] leading-normal text-ink-muted">
        Fest vergebene Freigaben trägt das Portal ein, sobald die Bedingungen erfüllt sind, und sie bleiben – auch wenn
        später Stunden abgezogen werden. <span class="text-rule-text">Regeln</span> gelten nur, solange ihre Bedingungen erfüllt sind.
        Einsatzzeit im Bereich zählt alle Stunden des Bereichs, auch weitergegebene.
      </p>
      <p
        v-if="!goalGroups.length"
        class="m-0 px-5 py-4 text-[13px] text-ink-muted"
      >
        Im Ausbildungscenter gibt es noch keine Freigaben mit Stunden oder Meilensteinen.
      </p>
      <div
        v-else
        class="flex flex-col gap-4 px-5 py-4"
      >
        <section
          v-for="a in goalGroups"
          :key="a.id"
          :aria-label="`Freigaben ${a.name}`"
        >
          <div class="mb-2 flex items-center gap-2">
            <span
              class="size-2.5 rounded-full"
              :style="{ background: a.color }"
            />
            <EuLabel
              as="h4"
              class="m-0"
            >
              {{ a.name }}
            </EuLabel>
          </div>
          <div class="grid gap-3 md:grid-cols-2">
            <div
              v-for="g in a.goals"
              :key="`${g.ruleId}-${g.roleId}`"
              class="flex flex-col gap-2 rounded-md border border-line bg-surface-200 px-4 py-3"
              data-testid="training-goal"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[14px] font-semibold text-ink">{{ g.role }}</span>
                <span class="text-[12px] text-ink-muted">{{ g.levelLabel }}</span>
                <EuChip
                  class="ml-auto"
                  :variant="STATUS[g.status].variant"
                >
                  {{ STATUS[g.status].label }}
                </EuChip>
              </div>
              <p
                v-if="g.status === 'granted' && g.grantedAt"
                class="m-0 font-mono text-[11px] text-ok-text"
              >
                vergeben {{ fmtWhen(g.grantedAt) }}
              </p>
              <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <li
                  v-for="(p, i) in g.parts"
                  :key="i"
                  class="flex flex-col gap-1"
                >
                  <span
                    v-if="p.or"
                    class="pl-6 font-mono text-[10px] tracking-wider text-ink-dim"
                  >ODER</span>
                  <span class="flex items-start gap-2 text-[13px]">
                    <span
                      class="w-4 shrink-0 font-mono"
                      :class="p.met ? 'text-ok-text' : 'text-ink-dim'"
                      aria-hidden="true"
                    >
                      <EuGlyph :name="p.met ? 'check' : 'circle'" />
                    </span>
                    <span :class="p.met ? 'text-ink' : 'text-ink-soft'">{{ p.text }}</span>
                    <span
                      v-if="p.need !== null"
                      class="ml-auto shrink-0 font-mono text-[11px] text-ink-muted"
                    >{{ p.unit === 'x' ? `${p.have} / ${p.need} Einsätze` : `${fmtH(p.have)} / ${fmtH(p.need)}` }}</span>
                  </span>
                  <EuProgress
                    v-if="p.need !== null && g.status === 'open'"
                    class="pl-6"
                    :percent="pct(p)"
                    :open="!p.met"
                  />
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </EuCard>
  </div>
</template>

<script setup lang="ts">
/**
 * Briefing / OPORD nach dem 5-Punkte-Befehl (ME-24 bis ME-26): Ansicht mit ersetzten Platzhaltern und Funknetzen,
 * Bearbeiten mit Textbausteinen, Phasen-Vorlagen und offenen Platzhaltern.
 */
import { BRIEFING_BLOCKS, BRIEFING_PHASE_TEMPLATES, type Briefing, resolvePlaceholders } from '@eudef/domain'
import { apiError } from '~/utils/format'

interface Net { key: string, net: string, radio: string, channel: string, lead: string }
const props = defineProps<{
  missionId: number
  canEdit: boolean
  data: Briefing
  vars: { title: string, items: { name: string, value: string }[] }[]
  open: { manual: string[], pending: string[] }
  nets: Net[]
  teams: { key: string, name: string }[]
  updatedAt: string | Date | null
  /** „Stand: 2nd UP“ im Kopf der Ansicht */
  stand?: string
  /** Wie viele UPs schon veröffentlicht sind (0–2) */
  upsPassed?: number
  /** Entwurf im Assistenten: immer im Bearbeiten-Modus, Änderungen gehen per `update` nach außen */
  draft?: boolean
}>()
const emit = defineEmits<{ saved: [], update: [b: Briefing] }>()
const toast = useToast()

const values = computed(() => new Map(props.vars.flatMap(g => g.items).filter(i => i.value).map(i => [i.name.toLowerCase(), i.value])))
const r = (t: string | undefined) => resolvePlaceholders(t ?? '', values.value)

const edit = ref<Briefing | null>(null)
/** Im Assistenten wie in der Demo einspaltig, Platzhalterliste aufklappbar */
const varsOpen = ref(!props.draft)
const busy = ref(false)
function start() {
  edit.value = structuredClone(toRaw(props.data))
  edit.value.phasen ??= []
  edit.value.tasks ??= {}
  edit.value.nets ??= {}
  edit.value.radio ??= {}
}
if (props.draft) {
  start()
  watch(edit, (b) => {
    if (b) emit('update', structuredClone(toRaw(b)))
  }, { deep: true })
}
async function save() {
  busy.value = true
  try {
    await $fetch(`/api/missions/${props.missionId}/briefing`, { method: 'POST', body: { data: edit.value } })
    edit.value = null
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
type TextKey = 'feind' | 'zivil' | 'gelaende' | 'auftrag' | 'absicht' | 'sanitaet' | 'versorgung' | 'codes'
function block(k: TextKey, text: string) {
  if (!edit.value) return
  const cur = edit.value[k] ?? ''
  edit.value[k] = cur ? `${cur}\n${text}` : text
}
function phaseTemplate(name: string) {
  if (!edit.value || !name) return
  edit.value.phasen = (BRIEFING_PHASE_TEMPLATES[name] ?? []).map(([n, t, x]) => ({ name: n, trigger: t, text: x }))
}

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
const phaseTpl = ref('')
</script>

<template>
  <div
    class="grid gap-5"
    :class="draft ? 'grid-cols-1' : 'grid-cols-[minmax(0,1fr)_300px] max-lg:grid-cols-1'"
  >
    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p
          v-if="edit"
          class="m-0 text-[13px] text-ink-muted"
        >
          5-Punkte-Befehl. Platzhalter wie [Karte] werden beim Anzeigen ersetzt.
        </p>
        <span v-else />
        <span
          v-if="canEdit && !draft"
          class="flex gap-2"
        >
          <EuButton
            v-if="!edit"
            size="s"
            variant="accent"
            data-testid="briefing-edit"
            @click="start"
          >Briefing bearbeiten</EuButton>
          <template v-else>
            <EuButton
              size="s"
              variant="ghost"
              @click="edit = null"
            >Abbrechen</EuButton>
            <EuButton
              size="s"
              variant="primary"
              :disabled="busy"
              data-testid="briefing-save"
              @click="save"
            >Speichern</EuButton>
          </template>
        </span>
      </div>

      <template v-if="edit">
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
                  v-if="edit && BRIEFING_BLOCKS[f.k]"
                  class="flex flex-wrap gap-1.5"
                >
                  <EuButton
                    v-for="[l, t] in BRIEFING_BLOCKS[f.k]"
                    :key="l"
                    size="s"
                    @click="block(f.k, t)"
                  >
                    + {{ l }}
                  </EuButton>
                </span>
              </div>
              <EuInput
                v-if="edit"
                v-model="edit[f.k]"
                as="textarea"
                rows="3"
                class="w-full"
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
                    class="mb-2 grid grid-cols-[1fr_1fr_auto] gap-2"
                  >
                    <EuInput
                      v-model="p.name"
                      size="s"
                      placeholder="Name"
                      aria-label="Phase"
                    />
                    <EuInput
                      v-model="p.trigger"
                      size="s"
                      placeholder="Auslöser"
                      aria-label="Auslöser"
                    />
                    <EuButton
                      size="s"
                      variant="danger"
                      @click="edit.phasen!.splice(i, 1)"
                    >
                      ×
                    </EuButton>
                    <EuInput
                      v-model="p.text"
                      as="textarea"
                      rows="2"
                      class="col-span-3"
                      aria-label="Ablauf der Phase"
                    />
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
                      v-model="phaseTpl"
                      as="select"
                      size="s"
                      aria-label="Phasen-Vorlage"
                      @change="phaseTemplate(phaseTpl); phaseTpl = ''"
                    >
                      <option value="">
                        Vorlage übernehmen …
                      </option>
                      <option
                        v-for="n in Object.keys(BRIEFING_PHASE_TEMPLATES)"
                        :key="n"
                        :value="n"
                      >
                        {{ n }}
                      </option>
                    </EuInput>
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

            <template v-if="sec.n === '5'">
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

      <!-- Ansicht wie in der Demo: ein Befehl, nummerierte Abschnitte, leere Felder als [Hinweis] -->
      <EuCard
        v-else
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
                <span v-if="data.feind">{{ r(data.feind) }}</span><span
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
                <span v-if="data.zivil">{{ r(data.zivil) }}</span><span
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
                </template><span v-if="data.gelaende">{{ r(data.gelaende) }}</span><span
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
              :class="data.auftrag ? 'text-ink' : 'text-ink-dim'"
            >
              {{ data.auftrag ? r(data.auftrag) : `[${HINT.auftrag}]` }}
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
                <span v-if="data.absicht">{{ r(data.absicht) }}</span><span
                  v-else
                  class="text-ink-dim"
                >[{{ HINT.absicht }}]</span>
              </dd>
            </dl>
            <p class="mt-3 mb-1.5 text-[14px] text-ink-muted">
              b) Phasen
            </p>
            <ol
              v-if="data.phasen?.length"
              class="m-0 list-none rounded-md border border-line p-0"
            >
              <li
                v-for="(ph, i) in data.phasen"
                :key="i"
                class="grid grid-cols-[40px_minmax(0,1fr)] border-b border-line px-3 py-2.5 last:border-b-0"
              >
                <span class="font-mono text-[12px] text-accent-text">{{ String(i + 1).padStart(2, '0') }}</span>
                <span>
                  <strong class="text-[14px] uppercase">{{ r(ph.name) }}</strong>
                  <span
                    v-if="ph.trigger"
                    class="ml-2 text-[12px] text-ink-muted"
                  >{{ r(ph.trigger) }}</span>
                  <span
                    v-if="ph.text"
                    class="block whitespace-pre-line text-[14px] text-ink-soft"
                  >{{ r(ph.text) }}</span>
                </span>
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
                    :class="data.tasks?.[t.key] ? '' : 'text-ink-dim'"
                  >
                    {{ data.tasks?.[t.key] ? r(data.tasks[t.key]) : `[Auftrag für ${t.name}]` }}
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
                <span v-if="data.sanitaet">{{ r(data.sanitaet) }}</span><span
                  v-else
                  class="text-ink-dim"
                >[{{ HINT.sanitaet }}]</span>
              </dd>
              <dt class="text-ink-muted">
                Versorgung
              </dt>
              <dd class="m-0 whitespace-pre-line">
                <span v-if="data.versorgung">{{ r(data.versorgung) }}</span><span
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
            <div class="overflow-x-auto rounded-md border border-line">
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
              :class="data.codes ? 'text-ink' : 'text-ink-dim'"
            >
              {{ data.codes ? r(data.codes) : `[${HINT.codes}]` }}
            </p>
          </section>
        </div>
      </EuCard>
    </div>

    <aside
      class="flex flex-col gap-4"
      :class="draft ? 'order-first' : ''"
    >
      <template v-if="!draft">
        <EuCard label="KOMMANDOKETTE">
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
      </template>
      <EuCard
        v-if="canEdit"
        label="PLATZHALTER"
      >
        <EuButton
          v-if="draft"
          size="s"
          variant="ghost"
          class="mx-4 my-2 self-start"
          :aria-expanded="varsOpen"
          @click="varsOpen = !varsOpen"
        >
          {{ varsOpen ? '▾' : '▸' }} Automatische Platzhalter anzeigen
        </EuButton>
        <div
          v-if="varsOpen"
          class="flex flex-col gap-3 p-4 text-[12px]"
        >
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
                  [{{ i.name }}]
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
</template>

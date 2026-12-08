<script setup lang="ts">
/*
 * Dienstakte (DO-07, DO-11 bis DO-14): Einträge mit Art-Chip, Korrigieren und Löschen mit „Dienstakte korrigieren“
 * (nie bei sich selbst), Korrekturprotokoll. Fehlen und der erste Einsatz kommen aus den Events und sind nicht änderbar.
 * Eine Korrektur ändert nur den Text der Akte, nie Ränge, Laufbahnen oder Stunden.
 */
import type { DossierData } from '~/types/dossier'
import { apiError, fmtDay, fmtWhen } from '~/utils/format'

const props = defineProps<{ memberId: number, records: NonNullable<DossierData['records']>, self: boolean, admin: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

type ChipVariant = 'ok' | 'pending' | 'reserve' | 'muted' | 'dim' | 'danger'
const KIND_CHIP: Record<string, { variant: ChipVariant, class?: string }> = {
  EINTRITT: { variant: 'muted' },
  LAUFBAHN: { variant: 'muted', class: 'border-dashed border-accent text-accent-text' },
  SANKTION: { variant: 'danger' },
  FEHLEN: { variant: 'danger' },
  ENTLASSUNG: { variant: 'dim' },
  SONSTIGES: { variant: 'dim' },
  BEFÖRDERUNG: { variant: 'ok' },
  DEGRADIERUNG: { variant: 'danger' },
  DIENSTPOSTEN: { variant: 'muted', class: 'border-accent text-accent-text' },
  QUALIFIKATION: { variant: 'muted', class: 'border-line-control text-ink-soft' },
  KORREKTUR: { variant: 'muted', class: 'border-transparent bg-line text-ink-soft' },
  DISCORD: { variant: 'muted' },
  WIEDERAUFNAHME: { variant: 'ok' },
  EINSATZ: { variant: 'dim' },
}
const kindChip = (k: string) => KIND_CHIP[k] ?? { variant: 'dim' as const }
const KIND_DOT: Record<string, string> = {
  EINTRITT: '#9AA3B2', LAUFBAHN: 'var(--accent-text)', SANKTION: '#F2A0A0', FEHLEN: '#F2A0A0', ENTLASSUNG: '#5F6879', SONSTIGES: '#3A4150',
  BEFÖRDERUNG: 'var(--accent)', DEGRADIERUNG: '#F2A0A0', DIENSTPOSTEN: 'var(--accent-text)', QUALIFIKATION: '#C9CED6', KORREKTUR: '#5F6879', DISCORD: '#9AA3B2',
  WIEDERAUFNAHME: 'var(--accent)', EINSATZ: '#3A4150',
}
const legend = computed(() => Object.keys(KIND_CHIP).filter(k => props.records.list.some(r => r.kind === k)))

const editing = ref<number | null>(null)
const asking = ref<number | null>(null)
const showLog = ref(false)
const busy = ref(false)
const draft = reactive({ date: '', kind: '', text: '' })
const err = ref('')
function edit(r: { id: number, date: string, kind: string, text: string }) {
  Object.assign(draft, { date: r.date, kind: r.kind, text: r.text })
  err.value = ''
  asking.value = null
  editing.value = r.id
}
async function run(fn: () => Promise<unknown>, ok: string) {
  busy.value = true
  try {
    await fn()
    toast.add({ title: ok, color: 'success' })
    editing.value = null
    asking.value = null
    emit('changed')
  }
  catch (e) {
    err.value = apiError(e).message
    toast.add({ title: err.value, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
function save(id: number) {
  if (!draft.text.trim()) {
    err.value = 'Der Text darf nicht leer sein. Zum Entfernen „Löschen“ nutzen.'
    return
  }
  return run(() => $fetch(`/api/members/${props.memberId}/records/${id}`, { method: 'PATCH', body: { ...draft, text: draft.text.trim() } }), 'Eintrag korrigiert.')
}
const remove = (id: number) => run(() => $fetch(`/api/members/${props.memberId}/records/${id}`, { method: 'DELETE' }), 'Eintrag gelöscht.')
</script>

<template>
  <EuCard data-testid="records">
    <EuCardHead>
      <EuLabel>DIENSTAKTE</EuLabel>
      <span class="flex flex-wrap gap-1.5">
        <EuChip
          v-for="k in legend"
          :key="k"
          size="s"
          :variant="kindChip(k).variant"
          :class="kindChip(k).class"
        >{{ k }}</EuChip>
      </span>
    </EuCardHead>
    <ol class="m-0 list-none border-l-0 pt-4 pr-5 pb-2 pl-7">
      <li
        v-for="r in records.list"
        :key="r.id"
        class="relative border-b border-line px-0 py-2.5 text-[14px]"
        data-testid="record-row"
      >
        <span
          class="absolute top-3.75 -left-4 size-2 rounded-[50%]"
          :style="{ background: KIND_DOT[r.kind] ?? '#3A4150' }"
        />
        <div
          v-if="editing !== r.id"
          class="flex flex-wrap items-baseline gap-x-3 gap-y-1.5"
        >
          <span class="flex-[0_0_88px] font-mono text-[12px] text-ink-muted">{{ fmtDay(r.date) }}</span>
          <span class="flex-[0_0_128px]"><EuChip
            size="s"
            :variant="kindChip(r.kind).variant"
            :class="kindChip(r.kind).class"
          >{{ r.kind }}</EuChip></span>
          <span class="min-w-0 flex-[1_1_260px]">{{ r.text }}<template v-if="r.comment"> – {{ r.comment }}</template><span
            v-if="r.by"
            class="text-ink-muted"
          > · durch {{ r.by }}</span></span>
          <span
            v-if="records.canFix && r.editable"
            class="ml-auto flex gap-1.5"
          >
            <EuButton
              size="s"
              variant="ghost"
              :aria-label="`Eintrag vom ${fmtDay(r.date)} bearbeiten`"
              @click="edit(r)"
            >Bearbeiten</EuButton>
            <EuButton
              size="s"
              variant="ghost"
              class="text-danger-text"
              :aria-label="`Eintrag vom ${fmtDay(r.date)} löschen`"
              @click="asking = r.id; editing = null"
            >Löschen</EuButton>
          </span>
        </div>
        <div
          v-if="asking === r.id"
          role="alertdialog"
          aria-label="Eintrag löschen"
          class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-[rgba(242,160,160,0.45)] bg-bg px-3 py-2.5"
        >
          <span class="flex-[1_1_260px] text-[13px]">Diesen Eintrag wirklich löschen? Das lässt sich nicht rückgängig machen; Ränge, Laufbahn und Stunden bleiben unverändert.</span>
          <EuButton
            size="s"
            class="border-danger bg-danger text-white"
            :disabled="busy"
            @click="remove(r.id)"
          >
            Ja, löschen
          </EuButton>
          <EuButton
            size="s"
            @click="asking = null"
          >
            Abbrechen
          </EuButton>
        </div>
        <div
          v-if="editing === r.id"
          class="flex flex-col gap-2.5 py-1"
        >
          <div class="flex flex-wrap items-end gap-2.5">
            <EuField
              label="Datum"
              size="s"
            >
              <EuInput
                v-model="draft.date"
                type="date"
                size="s"
              />
            </EuField>
            <EuField
              label="Art"
              size="s"
            >
              <EuInput
                v-model="draft.kind"
                as="select"
                size="s"
              >
                <option
                  v-for="k in records.kinds"
                  :key="k"
                  :value="k"
                >
                  {{ k }}
                </option>
              </EuInput>
            </EuField>
            <EuField
              label="Text"
              size="s"
              class="flex-[1_1_280px]"
            >
              <EuInput
                v-model="draft.text"
                size="s"
              />
            </EuField>
          </div>
          <span
            v-if="err"
            role="alert"
            class="text-[13px] text-warn-text"
          >{{ err }}</span>
          <span class="flex gap-2">
            <EuButton
              size="s"
              variant="primary"
              :disabled="busy"
              @click="save(r.id)"
            >Speichern</EuButton>
            <EuButton
              size="s"
              @click="editing = null"
            >Abbrechen</EuButton>
          </span>
        </div>
      </li>
    </ol>
    <div
      v-if="records.canFix"
      class="mx-5 mt-1 mb-2 flex flex-col gap-2 rounded-md border border-line bg-bg px-3 py-2.5"
    >
      <span class="text-[13px] text-ink-muted">Du kannst Einträge korrigieren oder löschen. Ränge, Laufbahn und Stunden ändern sich dadurch nicht – dafür den Tab „Verwaltung“ nutzen.</span>
      <EuButton
        v-if="records.fixes.length"
        size="s"
        variant="ghost"
        class="self-start"
        :aria-expanded="showLog"
        @click="showLog = !showLog"
      >
        Korrekturprotokoll ({{ records.fixes.length }})
      </EuButton>
      <ul
        v-if="showLog"
        class="m-0 flex list-none flex-col gap-1.5 p-0"
        data-testid="record-fixes"
      >
        <li
          v-for="f in records.fixes"
          :key="f.id"
          class="text-[13px] text-ink-soft"
        >
          <span class="font-mono text-[12px] text-ink-muted">{{ fmtWhen(f.at) }} · {{ f.by }}</span> – {{ f.text }}
        </li>
      </ul>
    </div>
    <p
      v-if="!records.list.length"
      class="m-0 px-5 pt-2 pb-4 text-[13px] text-ink-muted"
    >
      Für dieses Mitglied gibt es noch keine Einträge.
    </p>
    <p
      v-else
      class="m-0 px-5 pt-2 pb-4 text-[13px] text-ink-muted"
    >
      Quelle: Personalakten 2.0, ergänzt um Änderungen im Portal. Fremde Dienstakten sieht nur, wer „Sanktionen in Dienstakten einsehen“ hat; die eigene sieht jeder.
    </p>
    <p
      v-if="self"
      class="mx-5 mt-0 mb-4 text-[13px] text-ink-muted"
    >
      Das ist deine eigene Akte: Du kannst sie nur lesen. Korrekturen, Sanktionen und Rücknahmen macht jemand anderes mit der passenden Funktion.
    </p>
    <p
      v-else-if="admin"
      class="mx-5 mt-0 mb-4 text-[13px] text-ink-muted"
    >
      Rang, Dienstposten, Slotfreigaben, Stunden und Akteneinträge änderst du im Tab „Verwaltung“.
    </p>
  </EuCard>
</template>

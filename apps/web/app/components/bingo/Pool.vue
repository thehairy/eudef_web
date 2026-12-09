<script setup lang="ts">
/*
 * Feldpool des Missions-Bingos: Felder vorschlagen (allgemein oder über einen Mitspieler) und löschen
 * (wer es vorgeschlagen hat, wer genannt ist, Bingo-Verwaltung). Im Reiter „Bingo“ und im Adminpanel.
 * Im Adminpanel legt die Bingo-Verwaltung (Superuser oder Recht bingo.manage) Portal-Felder an und kann nur diese bearbeiten; Felder von Mitgliedern
 * werden gelöscht und neu vorgeschlagen. Neue Felder gelten ab der nächsten Runde; ausgeteilte Karten bleiben.
 * Felder auf Karten einer laufenden Runde lehnt der Server beim Bearbeiten ab.
 */
import { BINGO_TEXT_MAX } from '@eudef/domain'
import { apiError } from '~/utils/format'

type Pool = {
  fields: { id: number, text: string, subject: string | null, subjectId: number | null, aboutMe: boolean, by: string, canEdit: boolean, canDelete: boolean }[]
  auto: { key: string, text: string, hint: string, on: boolean }[]
  people: { id: number, callsign: string }[]
}

const props = defineProps<{ admin?: boolean, locked?: boolean }>()
const toast = useToast()
const { data, refresh, error } = await useFetch<Pool>('/api/bingo/fields', { key: 'bingo-pool' })

const text = ref('')
// Auswahl „allgemein“ = '' (eine <option> mit Wert null passt nicht zum leeren Wert des Selects)
const subjectId = ref<string | number | null | undefined>('')
const asSubject = (v: string | number | null | undefined) => (typeof v === 'number' ? v : null)
const busy = ref(false)
const filter = ref('')

const shown = computed(() => {
  const q = filter.value.trim().toLocaleLowerCase('de')
  return (data.value?.fields ?? []).filter(f => !q || f.text.toLocaleLowerCase('de').includes(q) || (f.subject ?? '').toLocaleLowerCase('de').includes(q))
})

async function add() {
  busy.value = true
  try {
    await $fetch('/api/bingo/fields', { method: 'POST', body: { text: text.value, subjectId: asSubject(subjectId.value), portal: !!props.admin } })
    text.value = ''
    subjectId.value = ''
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

/* Bearbeiten direkt in der Zeile; die eigene Person steht nicht in „people“, bleibt als Auswahl aber erhalten */
const editing = ref<{ id: number, text: string, subjectId: string | number | null | undefined } | null>(null)
function editOptions(f: Pool['fields'][number]) {
  const list = data.value?.people ?? []
  return f.subjectId != null && !list.some(p => p.id === f.subjectId) ? [{ id: f.subjectId, callsign: f.subject ?? '–' }, ...list] : list
}
async function save() {
  if (!editing.value) return
  busy.value = true
  try {
    await $fetch(`/api/bingo/fields/${editing.value.id}`, { method: 'PATCH', body: { text: editing.value.text, subjectId: asSubject(editing.value.subjectId) } })
    editing.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

async function remove(id: number) {
  try {
    await $fetch(`/api/bingo/fields/${id}`, { method: 'DELETE' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
</script>

<template>
  <EuCard data-testid="bingo-pool">
    <EuCardHead>
      <EuLabel>FELDPOOL</EuLabel>
      <span
        v-if="data"
        class="text-[12px] text-ink-muted"
      >{{ data.fields.length }} Felder + {{ data.auto.filter(a => a.on).length }} automatisch</span>
    </EuCardHead>
    <p
      v-if="error"
      class="m-0 px-5 py-4 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-3.5 px-5 py-4"
    >
      <EuNotice
        v-if="locked"
        variant="plain"
      >
        Die Karten dieser Runde sind ausgeteilt. Neue Felder gelten ab dem nächsten Einsatz.
      </EuNotice>
      <form
        class="grid items-end gap-2.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
        @submit.prevent="add"
      >
        <EuField :label="props.admin ? 'Neues Portal-Feld' : 'Neues Feld'">
          <EuInput
            v-model="text"
            :maxlength="BINGO_TEXT_MAX"
            placeholder="z. B. Funkspruch im falschen Netz"
            data-testid="bingo-new-text"
          />
        </EuField>
        <EuField label="Über eine Person?">
          <EuInput
            v-model="subjectId"
            as="select"
            data-testid="bingo-new-subject"
          >
            <option value="">
              Nein, allgemein
            </option>
            <option
              v-for="p in data.people"
              :key="p.id"
              :value="p.id"
            >
              {{ p.callsign }}
            </option>
          </EuInput>
        </EuField>
        <EuButton
          type="submit"
          variant="primary"
          :disabled="busy || text.trim().length < 3"
          data-testid="bingo-new-add"
        >
          {{ props.admin ? 'Anlegen' : 'Vorschlagen' }}
        </EuButton>
      </form>
      <p class="m-0 text-[12px] text-ink-dim">
        Personen sind nur wählbar, wenn sie Bingo im Konto angeschaltet haben. Felder über eine Person kommen nur in
        Runden, in denen sie mitspielt, und nie auf ihre eigene Karte. Wer genannt ist, kann das Feld selbst entfernen. Eigene Felder
        ändert man, indem man sie löscht und neu vorschlägt.
        <template v-if="props.admin">
          Hier angelegte Felder zeigen „Portal“ und lassen sich bearbeiten, außer sie liegen gerade in einer laufenden Runde
          auf einer Karte.
        </template>
      </p>
      <EuInput
        v-model="filter"
        size="s"
        placeholder="Felder durchsuchen"
        aria-label="Felder durchsuchen"
        class="max-w-[320px]"
      />
      <div class="overflow-x-auto rounded-md border border-line">
        <table class="w-full min-w-[640px] border-collapse text-[14px]">
          <thead>
            <tr class="text-left font-mono text-[10px] tracking-[0.08em] text-ink-dim">
              <th
                scope="col"
                class="px-3 py-2.5 font-medium"
              >
                FELD
              </th>
              <th
                scope="col"
                class="px-2 py-2.5 font-medium"
              >
                ART
              </th>
              <th
                scope="col"
                class="px-2 py-2.5 font-medium"
              >
                VON
              </th>
              <th
                scope="col"
                class="px-3 py-2.5"
              >
                <span class="sr-only">Aktion</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <template
              v-for="f in shown"
              :key="f.id"
            >
              <tr
                v-if="editing?.id === f.id"
                class="border-t border-line bg-surface-200"
                data-testid="bingo-pool-edit"
              >
                <td class="px-3 py-2">
                  <EuInput
                    v-model="editing.text"
                    size="s"
                    class="w-full"
                    :maxlength="BINGO_TEXT_MAX"
                    :aria-label="`Text von „${f.text}“`"
                    data-testid="bingo-edit-text"
                    @keydown.enter.prevent="save"
                    @keydown.esc.prevent="editing = null"
                  />
                </td>
                <td class="px-2 py-2">
                  <EuInput
                    v-model="editing.subjectId"
                    as="select"
                    size="s"
                    aria-label="Über eine Person?"
                    data-testid="bingo-edit-subject"
                  >
                    <option value="">
                      Allgemein
                    </option>
                    <option
                      v-for="p in editOptions(f)"
                      :key="p.id"
                      :value="p.id"
                    >
                      {{ p.callsign }}
                    </option>
                  </EuInput>
                </td>
                <td class="px-2 py-2 text-ink-muted">
                  {{ f.by }}
                </td>
                <td class="px-3 py-2">
                  <div class="flex justify-end gap-1.5">
                    <EuButton
                      size="s"
                      variant="primary"
                      :disabled="busy || editing.text.trim().length < 3"
                      data-testid="bingo-edit-save"
                      @click="save"
                    >
                      Speichern
                    </EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      @click="editing = null"
                    >
                      Abbrechen
                    </EuButton>
                  </div>
                </td>
              </tr>
              <tr
                v-else
                class="border-t border-line"
                data-testid="bingo-pool-row"
              >
                <td class="px-3 py-2">
                  {{ f.text }}
                </td>
                <td class="px-2 py-2">
                  <EuChip
                    size="s"
                    :variant="f.subject ? 'rule' : 'muted'"
                  >
                    {{ f.subject ? (f.aboutMe ? 'Über dich' : `Person · ${f.subject}`) : 'Allgemein' }}
                  </EuChip>
                </td>
                <td class="px-2 py-2 text-ink-muted">
                  {{ f.by }}
                </td>
                <td class="px-3 py-2">
                  <div
                    v-if="f.canDelete || (props.admin && f.canEdit)"
                    class="flex justify-end gap-1.5"
                  >
                    <EuButton
                      v-if="props.admin && f.canEdit"
                      size="s"
                      variant="secondary"
                      :aria-label="`Feld „${f.text}“ bearbeiten`"
                      data-testid="bingo-pool-edit-open"
                      @click="editing = { id: f.id, text: f.text, subjectId: f.subjectId ?? '' }"
                    >
                      Bearbeiten
                    </EuButton>
                    <EuButton
                      v-if="f.canDelete"
                      size="s"
                      variant="danger"
                      :aria-label="`Feld „${f.text}“ löschen`"
                      @click="remove(f.id)"
                    >
                      {{ f.aboutMe ? 'Über mich: entfernen' : 'Löschen' }}
                    </EuButton>
                  </div>
                </td>
              </tr>
            </template>
            <tr
              v-for="a in data.auto.filter(x => x.on)"
              :key="a.key"
              class="border-t border-line"
            >
              <td class="px-3 py-2">
                {{ a.text }}<span class="block text-[12px] text-ink-dim">{{ a.hint }}</span>
              </td>
              <td class="px-2 py-2">
                <EuChip
                  size="s"
                  variant="free"
                >
                  Automatisch
                </EuChip>
              </td>
              <td class="px-2 py-2 text-ink-muted">
                Portal
              </td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </EuCard>
</template>

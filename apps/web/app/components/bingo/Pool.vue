<script setup lang="ts">
/*
 * Feldpool des Missions-Bingos: Felder vorschlagen (allgemein oder über einen Mitspieler) und löschen
 * (wer es vorgeschlagen hat, wer genannt ist, Superuser). Im Reiter „Bingo“ und im Adminpanel.
 * Neue Felder gelten ab der nächsten Runde; ausgeteilte Karten bleiben.
 */
import { BINGO_TEXT_MAX } from '@eudef/domain'
import { apiError } from '~/utils/format'

type Pool = {
  fields: { id: number, text: string, subject: string | null, aboutMe: boolean, by: string, canDelete: boolean }[]
  auto: { key: string, text: string, hint: string, on: boolean }[]
  people: { id: number, callsign: string }[]
}

const props = defineProps<{ admin?: boolean, locked?: boolean }>()
const toast = useToast()
const { data, refresh, error } = await useFetch<Pool>('/api/bingo/fields', { key: 'bingo-pool' })

const text = ref('')
const subjectId = ref<number | null>(null)
const busy = ref(false)
const filter = ref('')

const shown = computed(() => {
  const q = filter.value.trim().toLocaleLowerCase('de')
  return (data.value?.fields ?? []).filter(f => !q || f.text.toLocaleLowerCase('de').includes(q) || (f.subject ?? '').toLocaleLowerCase('de').includes(q))
})

async function add() {
  busy.value = true
  try {
    await $fetch('/api/bingo/fields', { method: 'POST', body: { text: text.value, subjectId: subjectId.value } })
    text.value = ''
    subjectId.value = null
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
        v-if="!props.admin"
        class="grid items-end gap-2.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
        @submit.prevent="add"
      >
        <EuField label="Neues Feld">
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
            <option :value="null">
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
          Vorschlagen
        </EuButton>
      </form>
      <p class="m-0 text-[12px] text-ink-dim">
        Personen sind nur wählbar, wenn sie Bingo im Konto angeschaltet haben. Felder über eine Person kommen nur in
        Runden, in denen sie mitspielt, und nie auf ihre eigene Karte. Wer genannt ist, kann das Feld selbst entfernen.
      </p>
      <EuInput
        v-model="filter"
        size="s"
        placeholder="Felder durchsuchen"
        aria-label="Felder durchsuchen"
        class="max-w-[320px]"
      />
      <div class="overflow-x-auto rounded-md border border-line">
        <table class="w-full min-w-[560px] border-collapse text-[14px]">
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
            <tr
              v-for="f in shown"
              :key="f.id"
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
              <td class="px-3 py-2 text-right">
                <EuButton
                  v-if="f.canDelete"
                  size="s"
                  variant="danger"
                  :aria-label="`Feld „${f.text}“ löschen`"
                  @click="remove(f.id)"
                >
                  {{ f.aboutMe ? 'Über mich: entfernen' : 'Löschen' }}
                </EuButton>
              </td>
            </tr>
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

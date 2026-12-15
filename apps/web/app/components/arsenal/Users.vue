<script setup lang="ts">
/*
 * Arsenal › Nutzer: die Nutzertabelle der Arma-DB, wie das Script sie liest. Rang und Rang_Zahl schreibt der Abgleich
 * für Mitglieder mit Steam-Verknüpfung; von Hand lässt sich nur die Zeile _SP_PLAYER_ (Editor, Einzelspieler) ändern.
 * Neue Struktur: Rang_Zahl_Custom (0–20 oder leer) je Zeile von Hand; der Abgleich fasst sie nie an. Spalte „Wirksam“
 * zeigt, was das Script nehmen soll: Custom, wenn gesetzt, sonst Rang_Zahl (IFNULL(Rang_Zahl_Custom, Rang_Zahl)).
 */
import { apiError, fmtWhen } from '~/utils/format'

defineProps<{ canEdit: boolean }>()
const toast = useToast()

const search = ref('')
const term = ref('')
let debounce: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(debounce)
  debounce = setTimeout(() => (term.value = v.trim()), 250)
})
const query = computed(() => ({ q: term.value || undefined }))
const { data, error, refresh } = await useFetch('/api/admin/arsenal/users', { query, watch: [query] })

const sp = ref<number | string>(0)
watch(() => data.value?.rows.find(r => r.sp)?.rangZahl, (v) => {
  if (v !== undefined && v !== null) sp.value = v
}, { immediate: true })
const busy = ref(false)
async function saveSp() {
  busy.value = true
  try {
    await $fetch('/api/admin/arsenal/sp', { method: 'PATCH', body: { rangZahl: Number(sp.value) } })
    toast.add({ title: `_SP_PLAYER_ hat jetzt Rang_Zahl ${Number(sp.value)}.`, color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

// Rang_Zahl_Custom: eine Zeile zur Zeit bearbeiten, leer = kein eigener Wert
const customId = ref<number | null>(null)
const customValue = ref<number | string>('')
function editCustom(r: { id: number, rangZahlCustom: number | null }) {
  customId.value = r.id
  customValue.value = r.rangZahlCustom ?? ''
}
async function saveCustom() {
  if (customId.value === null) return
  const raw = String(customValue.value).trim()
  busy.value = true
  try {
    await $fetch(`/api/admin/arsenal/users/${customId.value}`, { method: 'PATCH', body: { rangZahlCustom: raw === '' ? null : Number(raw) } })
    toast.add({ title: raw === '' ? 'Rang_Zahl_Custom entfernt, wirksam ist wieder Rang_Zahl.' : `Rang_Zahl_Custom ist jetzt ${Number(raw)}. Der Abgleich lässt den Wert stehen.`, color: 'success' })
    customId.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Nutzertabelle nicht lesbar"
      data-testid="arsenal-users-error"
    >
      {{ apiError(error).message }}
    </EuNotice>
    <template v-else-if="data">
      <EuNotice
        v-if="data.custom"
        variant="info"
        data-testid="arsenal-users-custom-note"
      >
        <b class="text-ink">Rang_Zahl_Custom</b> setzt ihr hier (oder im Entwicklerportal › Datenbank). Der Abgleich schreibt nur
        <b class="text-ink">Rang</b> und <b class="text-ink">Rang_Zahl</b> und fasst Rang_Zahl_Custom nie an. Ist Custom gesetzt,
        gilt im Spiel Custom, sonst Rang_Zahl (Spalte <b class="text-ink">Wirksam</b>). Leeren heißt: zurück zum Portal-Rang.
      </EuNotice>
      <div class="flex flex-wrap items-end gap-3">
        <EuField
          label="Suche"
          class="min-w-60 flex-1"
        >
          <EuInput
            v-model="search"
            type="search"
            placeholder="SteamID, Name, Rang oder Mitglied"
            data-testid="arsenal-users-search"
          />
        </EuField>
        <span class="pb-2.5 text-[13px] text-ink-muted">{{ data.rows.length }} Zeilen</span>
      </div>
      <EuCard>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-4 py-2.5 font-medium">
                  SteamID
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Name (Arma)
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Mitglied
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Rang
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Rang_Zahl
                </th>
                <th
                  v-if="data.custom"
                  class="px-3 py-2.5 font-medium"
                  title="Eigene Rangzahl für das Arsenal-Script, 0–20 oder leer. Das Portal speichert sie nur, der Abgleich ändert sie nie."
                >
                  Rang_Zahl_Custom
                </th>
                <th
                  v-if="data.custom"
                  class="px-3 py-2.5 font-medium"
                  title="Diesen Wert soll das Script nehmen: Custom, wenn gesetzt, sonst Rang_Zahl"
                >
                  Wirksam
                </th>
                <th class="px-4 py-2.5 font-medium">
                  Letzter Login
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in data.rows"
                :key="r.id"
                class="border-t border-line"
                data-testid="arsenal-user-row"
              >
                <td class="px-4 py-2 font-mono text-[12px]">
                  {{ r.steamId || '–' }}
                </td>
                <td class="px-3 py-2">
                  {{ r.name ?? '–' }}
                </td>
                <td class="px-3 py-2">
                  <span v-if="r.member">{{ r.member.callsign }}</span>
                  <span
                    v-else-if="r.sp"
                    class="text-ink-muted"
                  >Editor / Einzelspieler</span>
                  <span
                    v-else
                    class="text-ink-muted"
                  >nicht verknüpft</span>
                  <EuChip
                    v-if="r.portal"
                    variant="ok"
                    size="s"
                    class="ml-1"
                    title="Rang kommt aus dem Portal"
                  >
                    Portal
                  </EuChip>
                </td>
                <td class="px-3 py-2 font-mono">
                  {{ r.rang ?? '–' }}
                </td>
                <td class="px-3 py-1.5">
                  <form
                    v-if="r.sp && canEdit && data.ready"
                    class="flex items-center gap-1.5"
                    @submit.prevent="saveSp"
                  >
                    <EuInput
                      v-model="sp"
                      type="number"
                      min="0"
                      max="20"
                      size="s"
                      class="w-20"
                      aria-label="Rang_Zahl _SP_PLAYER_"
                      data-testid="arsenal-sp-input"
                    />
                    <EuButton
                      type="submit"
                      size="s"
                      :disabled="busy || Number(sp) === r.rangZahl"
                      data-testid="arsenal-sp-save"
                    >
                      Speichern
                    </EuButton>
                  </form>
                  <span v-else>{{ r.rangZahl ?? '–' }}</span>
                </td>
                <td
                  v-if="data.custom"
                  class="px-3 py-1.5"
                >
                  <form
                    v-if="customId === r.id"
                    class="flex items-center gap-1.5"
                    @submit.prevent="saveCustom"
                    @keydown.esc="customId = null"
                  >
                    <EuInput
                      v-model="customValue"
                      type="number"
                      min="0"
                      max="20"
                      size="s"
                      class="w-20"
                      placeholder="leer"
                      aria-label="Rang_Zahl_Custom"
                      data-testid="arsenal-custom-input"
                    />
                    <EuButton
                      type="submit"
                      size="s"
                      :disabled="busy"
                      data-testid="arsenal-custom-save"
                    >
                      Speichern
                    </EuButton>
                    <EuButton
                      v-if="r.rangZahlCustom !== null"
                      size="s"
                      variant="ghost"
                      :disabled="busy"
                      data-testid="arsenal-custom-clear"
                      @click="customValue = ''; saveCustom()"
                    >
                      Leeren
                    </EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      @click="customId = null"
                    >
                      Abbrechen
                    </EuButton>
                  </form>
                  <button
                    v-else-if="canEdit"
                    type="button"
                    class="min-w-12 cursor-pointer rounded-sm border border-dashed border-transparent px-1.5 py-0.5 text-left font-mono hover:border-line-strong"
                    :class="r.rangZahlCustom === null ? 'text-ink-muted' : 'text-ink'"
                    title="Rang_Zahl_Custom setzen (0–20, leer = keine)"
                    data-testid="arsenal-custom-edit"
                    @click="editCustom(r)"
                  >
                    {{ r.rangZahlCustom ?? '–' }}
                  </button>
                  <span
                    v-else
                    class="font-mono"
                  >{{ r.rangZahlCustom ?? '–' }}</span>
                </td>
                <td
                  v-if="data.custom"
                  class="px-3 py-2 whitespace-nowrap"
                  data-testid="arsenal-user-effective"
                >
                  <span class="font-mono text-ink">{{ r.rangZahlCustom ?? r.rangZahl ?? '–' }}</span>
                  <EuChip
                    v-if="r.rangZahlCustom !== null"
                    variant="gold"
                    size="s"
                    class="ml-1.5"
                  >
                    Custom
                  </EuChip>
                </td>
                <td class="px-4 py-2 text-ink-muted">
                  {{ r.letzterLogin ? fmtWhen(r.letzterLogin) : '–' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>
    </template>
  </div>
</template>

<script setup lang="ts">
/*
 * Arsenal › Nutzer: die Nutzertabelle der Arma-DB, wie das Script sie liest. Rang und Rang_Zahl schreibt der Abgleich
 * für Mitglieder mit Steam-Verknüpfung; _SP_PLAYER_ (Editor, Einzelspieler) hat ein eigenes Feld.
 * Neue Struktur (Wunsch 15.12.2026): Rang_Zahl je Zeile von Hand setzen, das setzt den Haken Rang_Zahl_Custom. Mit
 * Haken ändert kein Abgleich Rang_Zahl; Haken weg = beim nächsten Abgleich wieder der Portal-Rang. Das Script liest
 * nur Rang_Zahl.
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
const flag = computed(() => data.value?.customKind === 'flag')
const oldCustom = computed(() => !!data.value?.customKind && data.value.customKind !== 'flag')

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

async function patchRow(id: number, body: { rangZahl?: number, custom?: boolean }, done: string) {
  busy.value = true
  try {
    await $fetch(`/api/admin/arsenal/users/${id}`, { method: 'PATCH', body })
    toast.add({ title: done, color: 'success' })
    await refresh()
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    busy.value = false
  }
}

// Rang_Zahl von Hand: eine Zeile zur Zeit, Speichern setzt den Haken Custom
const editId = ref<number | null>(null)
const editValue = ref<number | string>('')
function editRank(r: { id: number, rangZahl: number | null }) {
  editId.value = r.id
  editValue.value = r.rangZahl ?? 0
}
async function saveRank() {
  if (editId.value === null) return
  const n = Number(editValue.value)
  if (await patchRow(editId.value, { rangZahl: n }, `Rang_Zahl ist jetzt ${n}, Haken Custom gesetzt. Der Abgleich lässt den Wert stehen.`)) editId.value = null
}
async function toggleCustom(r: { id: number }, box: HTMLInputElement) {
  const on = box.checked
  const ok = await patchRow(r.id, { custom: on }, on
    ? 'Custom gesetzt: Der Abgleich lässt Rang_Zahl stehen.'
    : 'Custom entfernt: Beim nächsten Abgleich gilt wieder der Portal-Rang.')
  if (!ok) box.checked = !on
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
        v-if="flag"
        variant="info"
        data-testid="arsenal-users-custom-note"
      >
        <b class="text-ink">Rang_Zahl</b> lässt sich je Zeile von Hand setzen, das setzt den Haken
        <b class="text-ink">Custom</b> (Spalte Rang_Zahl_Custom). Mit Haken ändert der Abgleich Rang_Zahl nicht mehr, Rang
        schon. Haken weg: Beim nächsten Abgleich gilt wieder der Portal-Rang, ohne Portal-Konto setzt der nächtliche
        Abgleich 0. Das Arsenal-Script liest nur Rang_Zahl.
      </EuNotice>
      <EuNotice
        v-else-if="oldCustom"
        variant="warn"
        title="Rang_Zahl_Custom ist noch keine Haken-Spalte"
        data-testid="arsenal-users-custom-old"
      >
        Unter <b class="text-ink">Verbindung &amp; Abgleich › Tabellen einrichten</b> wird sie zum Haken: Gesetzte Werte
        wandern nach Rang_Zahl und bekommen den Haken. Bis dahin lässt sich Rang_Zahl hier nicht von Hand setzen.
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
                  v-if="flag"
                  class="px-3 py-2.5 font-medium"
                  title="Rang_Zahl_Custom: Rang_Zahl steht von Hand, der Abgleich lässt sie stehen"
                >
                  Custom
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
                  <form
                    v-else-if="editId === r.id"
                    class="flex items-center gap-1.5"
                    @submit.prevent="saveRank"
                    @keydown.esc="editId = null"
                  >
                    <EuInput
                      v-model="editValue"
                      type="number"
                      min="0"
                      max="20"
                      required
                      size="s"
                      class="w-20"
                      aria-label="Rang_Zahl"
                      data-testid="arsenal-rank-input"
                    />
                    <EuButton
                      type="submit"
                      size="s"
                      :disabled="busy || editValue === ''"
                      data-testid="arsenal-rank-save"
                    >
                      Speichern
                    </EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      @click="editId = null"
                    >
                      Abbrechen
                    </EuButton>
                  </form>
                  <button
                    v-else-if="canEdit && flag && !r.sp"
                    type="button"
                    class="min-w-12 cursor-pointer rounded-sm border border-dashed border-transparent px-1.5 py-0.5 text-left font-mono hover:border-line-strong"
                    title="Rang_Zahl von Hand setzen (0–20, setzt Custom)"
                    data-testid="arsenal-rank-edit"
                    @click="editRank(r)"
                  >
                    {{ r.rangZahl ?? '–' }}
                  </button>
                  <span
                    v-else
                    class="font-mono"
                  >{{ r.rangZahl ?? '–' }}</span>
                </td>
                <td
                  v-if="flag"
                  class="px-3 py-1.5"
                  data-testid="arsenal-user-custom"
                >
                  <span
                    v-if="r.sp"
                    class="text-ink-muted"
                    title="_SP_PLAYER_ fasst der Abgleich ohnehin nicht an"
                  >–</span>
                  <EuCheck
                    v-else-if="canEdit"
                    :checked="r.custom"
                    :disabled="busy"
                    aria-label="Custom: Rang_Zahl von Hand"
                    data-testid="arsenal-custom-check"
                    @change="toggleCustom(r, $event.target as HTMLInputElement)"
                  />
                  <EuChip
                    v-else-if="r.custom"
                    variant="gold"
                    size="s"
                  >
                    Custom
                  </EuChip>
                  <span
                    v-else
                    class="text-ink-muted"
                  >–</span>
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

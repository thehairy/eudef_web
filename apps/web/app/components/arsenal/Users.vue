<script setup lang="ts">
/*
 * Arsenal › Nutzer: die Nutzertabelle der Arma-DB, wie das Script sie liest. Rang und Rang_Zahl schreibt der Abgleich
 * für Mitglieder mit Steam-Verknüpfung; von Hand lässt sich nur die Zeile _SP_PLAYER_ (Editor, Einzelspieler) ändern.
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

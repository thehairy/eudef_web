<script setup lang="ts">
/*
 * 06.2 Rollen & Bereiche (wie die Demo): Reiter Rollen (Grundfreigabe, Bereich, Hinweis, Deaktivieren/Löschen),
 * Bedingte Freigaben und Bereiche & Stundenverteilung.
 */
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Rollen & Bereiche · EUDEF', robots: 'noindex' })

type Tab = 'rollen' | 'regeln' | 'bereiche'
const TABS: { key: Tab, label: string }[] = [
  { key: 'rollen', label: 'Rollen' },
  { key: 'regeln', label: 'Bedingte Freigaben' },
  { key: 'bereiche', label: 'Bereiche & Stundenverteilung' },
]
const route = useRoute()
const router = useRouter()
const tab = computed<Tab>({
  get: () => (TABS.some(t => t.key === route.query.tab) ? route.query.tab as Tab : 'rollen'),
  set: v => router.replace({ query: { ...route.query, tab: v === 'rollen' ? undefined : v } }),
})

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/roles')
const busy = ref<number | 'add' | null>(null)
async function send(body: Record<string, unknown>, ok: string | null, key: number | 'add') {
  busy.value = key
  try {
    await $fetch('/api/admin/roles', { method: 'POST', body })
    if (ok) toast.add({ title: ok, color: 'success' })
    await refresh()
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refresh()
    return false
  }
  finally {
    busy.value = null
  }
}

type Row = NonNullable<typeof data.value>['roles'][number]
const STATUS = (r: Row) => r.usage === 'template'
  ? 'IN VORLAGE'
  : r.usage === 'used' ? (r.disabled ? 'DEAKTIVIERT · in Missionen genutzt' : 'in Missionen genutzt') : 'nie genutzt'
async function rename(r: Row, e: Event) {
  const el = e.target as HTMLInputElement
  const v = el.value.trim().replace(/\s+/g, ' ')
  if (!v) {
    el.value = r.name
    return
  }
  if (v === r.name) return
  if (!await send({ op: 'rename', id: r.id, name: v }, `„${r.name}“ heißt jetzt „${v}“.`, r.id)) el.value = r.name
}
const setBase = (r: Row, v: boolean) => send({ op: 'update', id: r.id, baseUnlock: v }, null, r.id)
const setArea = (r: Row, v: unknown) => send({ op: 'update', id: r.id, areaId: Number(v) }, null, r.id)
function setHint(r: Row, e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (v.trim() !== r.hint) send({ op: 'update', id: r.id, hint: v }, null, r.id)
}
const toggle = (r: Row) => send({ op: 'disable', id: r.id, disabled: !r.disabled }, r.disabled ? `„${r.name}“ aktiviert.` : `„${r.name}“ deaktiviert.`, r.id)
const remove = (r: Row) => send({ op: 'delete', id: r.id }, `„${r.name}“ gelöscht.`, r.id)
const newRole = ref('')
async function add() {
  if (!newRole.value.trim()) return
  if (await send({ op: 'add', name: newRole.value }, `„${newRole.value.trim()}“ angelegt.`, 'add')) newRole.value = ''
}
</script>

<template>
  <PortalPage title="Rollen & Bereiche">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <template v-else-if="data">
      <p class="mt-0 mb-5 max-w-225 text-[14px] leading-normal text-ink-soft">
        Jede <b class="text-ink">Rolle</b> bucht ihre Einsatzzeit auf einen <b class="text-ink">Bereich</b>. Ein Bereich
        kann die Zeit zusätzlich – mit Faktor – an weitere Bereiche weitergeben, z. B. Führung allgemein → Kern-Infanterie
        × 1 und Zugführung × 0,25.
      </p>
      <EuTabs
        v-model="tab"
        :items="TABS"
        label="Rollen & Bereiche"
        testid-prefix="roles-tab-"
        class="mb-5"
      />

      <EuCard v-if="tab === 'rollen'">
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-3.5 py-2.5 font-medium">
                  Rolle
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Grundfreigabe
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Bereich (Stunden)
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Hinweis zur Verwendung
                </th>
                <th class="px-3.5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in data.roles"
                :key="r.id"
                class="border-t border-line"
                :class="r.disabled ? 'opacity-60' : ''"
                data-testid="role-row"
              >
                <td class="px-3.5 py-2">
                  <EuInput
                    size="s"
                    class="w-full min-w-48 font-semibold text-ink"
                    :aria-label="`Name ${r.name}`"
                    :value="r.name"
                    :disabled="busy === r.id"
                    maxlength="64"
                    title="Umbenennen: Feld verlassen oder Enter"
                    @change="rename(r, $event)"
                  />
                  <div
                    class="mt-0.5 font-mono text-[10px] text-ink-dim"
                    :class="r.usage === 'template' ? 'tracking-[0.08em]' : ''"
                  >
                    {{ STATUS(r) }}
                  </div>
                </td>
                <td class="px-3 py-2">
                  <EuCheckLabel
                    :model-value="r.baseUnlock"
                    :disabled="busy === r.id"
                    @update:model-value="setBase(r, $event)"
                  >
                    für alle
                  </EuCheckLabel>
                </td>
                <td class="px-3 py-2">
                  <EuInput
                    as="select"
                    size="s"
                    class="w-56"
                    :aria-label="`Bereich ${r.name}`"
                    :value="r.areaId"
                    :disabled="busy === r.id"
                    @change="setArea(r, ($event.target as HTMLSelectElement).value)"
                  >
                    <option
                      v-for="a in data.areas"
                      :key="a.id"
                      :value="a.id"
                    >
                      {{ a.name }}
                    </option>
                  </EuInput>
                </td>
                <td class="px-3 py-2">
                  <EuInput
                    size="s"
                    class="w-full min-w-60"
                    :aria-label="`Hinweis ${r.name}`"
                    :value="r.hint"
                    maxlength="255"
                    @change="setHint(r, $event)"
                  />
                </td>
                <td class="px-3.5 py-2 text-right whitespace-nowrap">
                  <span
                    v-if="r.usage === 'template' && !r.disabled"
                    class="font-mono text-[10px] text-ink-dim"
                    title="In einer Slotvorlage – weder löschbar noch deaktivierbar"
                  >gesperrt</span>
                  <EuButton
                    v-else-if="r.usage !== 'free'"
                    size="s"
                    :variant="r.disabled ? 'accent' : 'secondary'"
                    :disabled="busy === r.id"
                    @click="toggle(r)"
                  >
                    {{ r.disabled ? 'Aktivieren' : 'Deaktivieren' }}
                  </EuButton>
                  <EuButton
                    v-else
                    size="icon"
                    variant="danger"
                    :aria-label="`${r.name} löschen`"
                    :disabled="busy === r.id"
                    @click="remove(r)"
                  >
                    ×
                  </EuButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="border-t border-line px-3.5 py-3.5">
          <form
            class="flex flex-wrap items-end gap-2"
            @submit.prevent="add"
          >
            <EuField
              label="Neue Rolle"
              class="w-72 max-w-full"
            >
              <EuInput
                v-model="newRole"
                placeholder="z. B. Funker Feuerunterstützung"
                maxlength="64"
              />
            </EuField>
            <EuButton
              type="submit"
              variant="accent"
              :disabled="busy === 'add' || !newRole.trim()"
            >
              + Rolle
            </EuButton>
          </form>
          <p class="mt-2.5 mb-0 text-[12px] leading-normal text-ink-muted">
            In einer Vorlage: weder löschbar noch deaktivierbar. Nie genutzt: löschbar. Schon in Missionen genutzt: nur
            deaktivierbar – sie verschwindet dann aus allen Auswahlen, bleibt aber in Profilen und alten Einsätzen.
            Grundfreigabe: jedes Mitglied darf die Rolle ohne eigene Slotfreigabe fest besetzen – solche Slots sind
            Einsteigerslots. Umbenennen wirkt überall sofort (Vorlagen, Missionen, Freigaben); archivierte Einsätze
            behalten den Namen von damals, und der Import setzt den neuen Namen nicht zurück.
          </p>
        </div>
      </EuCard>

      <MissionUnlockRules
        v-else-if="tab === 'regeln' && data"
        :roles="data.roles"
        :areas="data.areas"
        :rules="data.rules"
        :version="data.rulesVersion"
        @saved="refresh()"
      />

      <MissionAreaEditor v-else />
    </template>
  </PortalPage>
</template>

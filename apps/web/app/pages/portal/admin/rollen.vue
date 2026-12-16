<script setup lang="ts">
/*
 * 06.2 Rollen & Bereiche (wie die Demo): Reiter Rollen (Grundfreigabe, Bereich, Hinweis, Deaktivieren/Löschen),
 * Bedingte Freigaben, Ausbildungscenter (Meilensteine, Bedingungen je Rolle) und Bereiche & Stundenverteilung.
 */
import { LEAD_LEVEL_LABELS, LEAD_LEVELS } from '@eudef/domain'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Rollen & Bereiche · EUDEF', robots: 'noindex' })

type Tab = 'rollen' | 'regeln' | 'ausbildung' | 'bereiche'
const TABS: { key: Tab, label: string }[] = [
  { key: 'rollen', label: 'Rollen' },
  { key: 'regeln', label: 'Bedingte Freigaben' },
  { key: 'ausbildung', label: 'Ausbildungscenter' },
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
/* Meilensteine nur für die Bedingungstexte im Reiter „Bedingte Freigaben“ */
const { data: milestones } = await useFetch('/api/admin/milestones')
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
/** Freigabe für alle: normal (eigene Freigaben), Grundfreigabe (alle frei) oder für alle gesperrt (nur Ausnahmen) */
type Access = 'normal' | 'base' | 'locked'
const accessOf = (r: Row): Access => (r.lockedAll ? 'locked' : r.baseUnlock ? 'base' : 'normal')
function setAccess(r: Row, v: string) {
  const ok = v === 'locked'
    ? `„${r.name}“ ist für alle gesperrt. Eigene Freigaben im Profil sind die Ausnahmen.`
    : r.lockedAll ? `Sperre für „${r.name}“ aufgehoben.` : null
  return send({ op: 'update', id: r.id, baseUnlock: v === 'base', lockedAll: v === 'locked' }, ok, r.id)
}

/* Einzelverbote erkennen: Rollen, die bei vielen aktiven Mitgliedern einzeln verboten sind (oder trotz Sperre noch
   Einzelverbote haben), lassen sich mit einem Klick in eine Sperre für alle umwandeln. */
const BAN_SHARE = 0.5
const banHints = computed(() => (data.value?.roles ?? []).filter(r => r.banned > 0
  && (r.lockedAll || (r.banned >= 2 && r.banned >= (data.value?.activeMembers ?? 0) * BAN_SHARE))))
const unlisted = (r: Row) => Math.max(0, (data.value?.activeMembers ?? 0) - r.banned - r.granted)
async function lockAll(r: Row) {
  busy.value = r.id
  try {
    const res = await $fetch<{ removed: number }>('/api/admin/roles', { method: 'POST', body: { op: 'lockAll', id: r.id } })
    toast.add({ title: `„${r.name}“ ist für alle gesperrt, ${res.removed} Einzelverbot(e) entfernt.`, color: 'success' })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
    await refresh()
  }
}
/** Führungsebene für die Führungsbewertung im AAR; leer = keine Führungsrolle */
const setLead = (r: Row, v: string) => send({ op: 'update', id: r.id, leadLevel: v === '' ? null : v as typeof LEAD_LEVELS[number] }, null, r.id)
/** Fachführung: alle Anwesenden mit Slot in diesem Bereich bewerten die Rolle im AAR, gruppenübergreifend */
const setLeadArea = (r: Row, v: string) => send({ op: 'update', id: r.id, leadAreaId: v === '' ? null : Number(v) }, null, r.id)
const setArea = (r: Row, v: unknown) => send({ op: 'update', id: r.id, areaId: Number(v) }, null, r.id)
function setHint(r: Row, e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (v.trim() !== r.hint) send({ op: 'update', id: r.id, hint: v }, null, r.id)
}
const toggle = (r: Row) => send({ op: 'disable', id: r.id, disabled: !r.disabled }, r.disabled ? `„${r.name}“ aktiviert.` : `„${r.name}“ deaktiviert.`, r.id)
const remove = (r: Row) => send({ op: 'delete', id: r.id }, `„${r.name}“ gelöscht.`, r.id)
/** BUG-26: Freigaben einer Rolle auf höchstens eine Stufe begrenzen; `undefined` = Dialog zu */
const capFor = ref<number | null | undefined>(undefined)
async function capDone() {
  capFor.value = undefined
  await refresh()
}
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

      <EuNotice
        v-if="tab === 'rollen' && banHints.length"
        as="div"
        variant="warn"
        title="Einzelverbote erkannt"
        class="mb-4"
        data-testid="ban-hints"
      >
        <p class="mt-0 mb-2 text-ink-soft">
          Diese Rollen sind bei vielen Mitgliedern einzeln verboten. <b class="text-ink">Umwandeln</b> sperrt die Rolle für
          alle und löscht die Einzelverbote. Wer die Rolle selbst freigegeben hat (Frei, 1st, 2nd), behält das als Ausnahme.
          Hebst du die Sperre später auf, darf sie wieder jeder nach seinen eigenen Freigaben spielen.
        </p>
        <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
          <li
            v-for="r in banHints"
            :key="r.id"
            class="flex flex-wrap items-center gap-x-3 gap-y-1"
            data-testid="ban-hint"
          >
            <b class="min-w-48 text-ink">{{ r.name }}</b>
            <span class="text-[12px] text-ink-soft">
              <template v-if="r.lockedAll">schon gesperrt, noch {{ r.banned }} überflüssige Einzelverbote</template>
              <template v-else>
                verboten bei {{ r.banned }} von {{ data.activeMembers }} aktiven · {{ r.granted }} mit Freigabe (bleiben Ausnahme)<template v-if="unlisted(r)"> · {{ unlisted(r) }} ohne Eintrag (wären danach auch gesperrt)</template>
              </template>
            </span>
            <EuButton
              size="s"
              variant="secondary"
              class="ml-auto"
              :disabled="busy === r.id"
              @click="lockAll(r)"
            >
              {{ r.lockedAll ? 'Einzelverbote entfernen' : 'Umwandeln' }}
            </EuButton>
          </li>
        </ul>
      </EuNotice>

      <div
        v-if="tab === 'rollen'"
        class="mb-3.5 flex flex-wrap items-center gap-3"
      >
        <EuButton
          variant="accent"
          data-testid="unlock-cap-open"
          @click="capFor = null"
        >
          Freigaben begrenzen …
        </EuButton>
        <p class="m-0 text-[13px] text-ink-muted">
          Alle Freigaben einer Rolle auf höchstens eine Stufe setzen, z. B. nach einem überarbeiteten Skilltree.
        </p>
      </div>
      <RoleUnlockCapDialog
        v-if="capFor !== undefined && data"
        :roles="data.roles.filter(r => !r.disabled)"
        :role-id="capFor"
        @close="capFor = undefined"
        @done="capDone"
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
                  Für alle
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Bereich (Stunden)
                </th>
                <th
                  class="px-3 py-2.5 font-medium"
                  title="Für die Führungsbewertung im AAR: wer wen als Führer bewertet; Fachführung = alle mit Slot in diesem Bereich bewerten die Rolle, gruppenübergreifend"
                >
                  Führung im AAR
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
                  <EuInput
                    as="select"
                    size="s"
                    class="w-52"
                    :aria-label="`Freigabe für alle ${r.name}`"
                    :value="accessOf(r)"
                    :disabled="busy === r.id"
                    data-testid="role-access"
                    @change="setAccess(r, ($event.target as HTMLSelectElement).value)"
                  >
                    <option value="normal">
                      eigene Freigaben
                    </option>
                    <option value="base">
                      Grundfreigabe (alle)
                    </option>
                    <option value="locked">
                      gesperrt (Ausnahmen)
                    </option>
                  </EuInput>
                  <div
                    v-if="r.lockedAll || r.banned"
                    class="mt-0.5 font-mono text-[10px] text-ink-dim"
                  >
                    <span
                      v-if="r.lockedAll"
                      class="text-danger-text"
                    >{{ r.granted }} {{ r.granted === 1 ? 'AUSNAHME' : 'AUSNAHMEN' }}</span>
                    <span v-if="r.lockedAll && r.banned"> · </span>
                    <span v-if="r.banned"><EuGlyph name="x" /> einzeln bei {{ r.banned }}</span>
                  </div>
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
                    as="select"
                    size="s"
                    class="w-40"
                    :aria-label="`Führungsebene ${r.name}`"
                    :value="r.leadLevel ?? ''"
                    :disabled="busy === r.id"
                    data-testid="role-lead"
                    @change="setLead(r, ($event.target as HTMLSelectElement).value)"
                  >
                    <option value="">
                      —
                    </option>
                    <option
                      v-for="l in LEAD_LEVELS"
                      :key="l"
                      :value="l"
                    >
                      {{ LEAD_LEVEL_LABELS[l] }}
                    </option>
                  </EuInput>
                  <EuInput
                    as="select"
                    size="s"
                    class="mt-1.5 w-40"
                    :aria-label="`Fachführung ${r.name}`"
                    :title="'Fachführung: alle mit Slot in diesem Bereich bewerten die Rolle im AAR, gruppenübergreifend'"
                    :value="r.leadAreaId ?? ''"
                    :disabled="busy === r.id"
                    data-testid="role-lead-area"
                    @change="setLeadArea(r, ($event.target as HTMLSelectElement).value)"
                  >
                    <option value="">
                      Keine Fachführung
                    </option>
                    <option
                      v-for="a in data.areas"
                      :key="a.id"
                      :value="a.id"
                    >
                      Fachführung {{ a.code }}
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
                  <EuButton
                    v-if="!r.disabled"
                    size="s"
                    class="mr-2"
                    title="Freigaben dieser Rolle begrenzen"
                    data-testid="unlock-cap-row"
                    @click="capFor = r.id"
                  >
                    Begrenzen
                  </EuButton>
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
            Einsteigerslots. Gesperrt: niemand darf die Rolle spielen, außer wer im Profil eine eigene Freigabe hat (Ausnahme);
            Grundfreigabe und bedingte Freigaben öffnen sie nicht. Sperre aufheben: wieder jeder nach seinen eigenen
            Freigaben. Umbenennen wirkt überall sofort (Vorlagen, Missionen, Freigaben); archivierte Einsätze
            behalten den Namen von damals, und der Import setzt den neuen Namen nicht zurück.
          </p>
        </div>
      </EuCard>

      <MissionUnlockRules
        v-else-if="tab === 'regeln' && data"
        :roles="data.roles"
        :areas="data.areas"
        :ranks="data.ranks"
        :rules="data.rules"
        :version="data.rulesVersion"
        :milestones="milestones?.milestones"
        @saved="refresh()"
        @training="tab = 'ausbildung'"
      />

      <TrainingCenter
        v-else-if="tab === 'ausbildung' && data"
        :roles="data.roles"
        :areas="data.areas"
        :ranks="data.ranks"
        :rules="data.rules"
        :version="data.rulesVersion"
        @edit-rules="tab = 'regeln'"
        @saved="refresh()"
      />

      <MissionAreaEditor v-else />
    </template>
  </PortalPage>
</template>

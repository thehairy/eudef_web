<script setup lang="ts">
/*
 * 06.7 TeamSpeak (AN-05, AN-06): Verbindung, Servergruppen-Zuordnung, In-Game-Channels und
 * verknüpfte Konten. Der Abgleich läuft jede Minute; „Jetzt abgleichen“ stößt ihn sofort an.
 */
import { apiError, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'TeamSpeak · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/teamspeak')
const busy = ref<string | null>(null)

async function call<T>(key: string, fn: () => Promise<T>, ok?: (r: T) => string | null): Promise<T | null> {
  busy.value = key
  try {
    const r = await fn()
    const msg = ok?.(r)
    if (msg) toast.add({ title: msg, color: 'success' })
    await refresh()
    return r
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return null
  }
  finally {
    busy.value = null
  }
}

/* Verbindung */
const conn = reactive({ enabled: false, host: '', queryPort: 10011, serverPort: 9987, queryUser: '', password: '', nickname: '' })
const clearPassword = ref(false)
watch(() => data.value?.settings, (st) => {
  if (!st) return
  Object.assign(conn, { enabled: st.enabled, host: st.host, queryPort: st.queryPort, serverPort: st.serverPort, queryUser: st.queryUser, nickname: st.nickname, password: '' })
  clearPassword.value = false
}, { immediate: true })
const PASSWORD_STATE: Record<string, string> = {
  stored: 'gespeichert (verschlüsselt)',
  env: 'aus der Server-Umgebung (NUXT_TEAMSPEAK_QUERY_PASSWORD)',
  unreadable: 'gespeichert, aber nicht lesbar – NUXT_SECRET_KEY geändert? Bitte neu eingeben.',
  missing: 'nicht gesetzt',
}
function saveConnection() {
  const { password, ...rest } = conn
  const body = { ...rest, queryPort: Number(rest.queryPort), serverPort: Number(rest.serverPort), ...(password ? { password } : clearPassword.value ? { password: '' } : {}) }
  return call('conn', () => $fetch('/api/admin/teamspeak/connection', { method: 'POST', body }), () => 'Verbindung gespeichert.')
}

const testResult = ref<{ ok: boolean, text: string } | null>(null)
async function test() {
  const r = await call('test', () => $fetch('/api/admin/teamspeak/test', { method: 'POST' }))
  if (r) testResult.value = r.ok
    ? { ok: true, text: `Verbunden mit „${r.serverName}“: ${r.clients} online, ${r.groups} Servergruppen, ${r.channels} Channels.` }
    : { ok: false, text: r.error }
}
function syncNow() {
  return call('sync', () => $fetch('/api/admin/teamspeak/sync', { method: 'POST' }), (r) => {
    if (r.status === 'locked') return 'Ein Abgleich läuft gerade schon.'
    if (r.status === 'error') {
      toast.add({ title: `Abgleich fehlgeschlagen: ${r.error}`, color: 'error' })
      return null
    }
    const res = r.result as { status: string, added?: number, removed?: number, errors?: number } | null
    if (res?.status === 'disabled') return 'Die Anbindung ist ausgeschaltet.'
    if (res?.status === 'incomplete') return 'Die Zugangsdaten sind unvollständig.'
    return `Abgleich fertig: ${res?.added ?? 0} Gruppen gesetzt, ${res?.removed ?? 0} entzogen${res?.errors ? `, ${res.errors} Fehler` : ''}.`
  })
}

/* Zuordnung */
const SOURCES = [
  { value: 'rank', label: 'Rang' },
  { value: 'career', label: 'Laufbahn' },
  { value: 'post', label: 'Dienstposten' },
  { value: 'orgUnit', label: 'OE' },
  { value: 'member', label: 'Alle Mitglieder' },
] as const
type Source = (typeof SOURCES)[number]['value']
const SOURCE_LABEL = Object.fromEntries(SOURCES.map(s => [s.value, s.label])) as Record<Source, string>
const form = reactive<{ source: Source, sourceId: number | null, groupIds: string[] }>({ source: 'rank', sourceId: null, groupIds: [] })
/* Ohne bekannte Gruppen (noch kein Abgleich): IDs von Hand, kommagetrennt */
const manualIds = computed({
  get: () => form.groupIds.join(', '),
  set: (v: string) => {
    form.groupIds = String(v).split(/[\s,;]+/).filter(Boolean)
  },
})
let keepSource = false
watch(() => form.source, () => {
  if (keepSource) return
  form.sourceId = null
})
watch(() => [form.source, form.sourceId], () => {
  form.groupIds = []
})
/* Gruppen, die die gewählte Quelle schon hat: nicht noch einmal anbieten */
const taken = computed(() => new Set((data.value?.mappings ?? [])
  .find(m => m.source === form.source && (form.source === 'member' || m.sourceId === form.sourceId))
  ?.groups.map(g => g.groupId) ?? []))
/** Tabelle: nach Quelle gruppiert (der Server sortiert schon: Ränge nach Rangfolge, sonst alphabetisch) */
const mappingGroups = computed(() => SOURCES
  .map(s => ({ source: s.value as Source, label: s.label, rows: (data.value?.mappings ?? []).filter(m => m.source === s.value) }))
  .filter(g => g.rows.length)
  .sort((a, b) => (a.source === 'member' ? -1 : 0) - (b.source === 'member' ? -1 : 0)))
const groupLabel = (id: string) => data.value?.groups.find(g => g.id === id)?.name ?? `#${id}`
/* Auswahl wie bei den DLCs einer Mission: gewählte Gruppen als Pills, der Rest im Auswahlfeld */
/* Reihenfolge wie im TeamSpeak-Client (der Server liefert sie schon so), Suche im Feld */
const freeGroups = computed(() => (data.value?.groups ?? [])
  .filter(g => !taken.value.has(g.id) && !form.groupIds.includes(g.id))
  .map(g => ({ value: g.id, label: g.name })))
function toggleGroup(id: string, on: boolean) {
  form.groupIds = on ? [...form.groupIds, id] : form.groupIds.filter(g => g !== id)
}
async function editSource(source: Source, sourceId: number | null) {
  keepSource = true
  form.source = source
  await nextTick()
  form.sourceId = sourceId
  keepSource = false
  document.getElementById('ts-map-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
const sourceOptions = computed(() => {
  if (!data.value || form.source === 'member') return []
  return (data.value.sources[form.source] as { id: number, name: string, group?: string }[])
})
const rankGroups = computed(() => {
  const out = new Map<string, { id: number, name: string }[]>()
  for (const r of data.value?.sources.rank ?? []) out.set(r.group, [...(out.get(r.group) ?? []), r])
  return [...out]
})
function addMapping() {
  return call('map', () => $fetch('/api/admin/teamspeak/mappings', { method: 'POST', body: { source: form.source, sourceId: form.source === 'member' ? null : form.sourceId, groupIds: form.groupIds } }), (r) => {
    form.groupIds = []
    return r.added === 1 ? 'Gruppe zugeordnet.' : `${r.added} Gruppen zugeordnet.`
  })
}
const removeMapping = (id: number) => call(`map-${id}`, () => $fetch(`/api/admin/teamspeak/mappings/${id}`, { method: 'DELETE' }), () => 'Zuordnung gelöscht.')
function autoMap() {
  return call('auto', () => $fetch('/api/admin/teamspeak/mappings/auto', { method: 'POST' }), (r) => {
    const amb = r.ambiguous.length ? ` Mehrdeutig (bitte von Hand): ${r.ambiguous.join(', ')}.` : ''
    return r.added.length ? `${r.added.length} Ränge zugeordnet.${amb}` : `Keine neuen Treffer.${amb}`
  })
}

/* In-Game-Channels */
const channels = ref<number[]>([])
const withSub = ref(true)
watch(() => data.value?.settings, (st) => {
  if (!st) return
  channels.value = [...st.ingameChannelIds]
  withSub.value = st.includeSubchannels
}, { immediate: true })
function toggleChannel(id: number, on: boolean) {
  channels.value = on ? [...channels.value, id] : channels.value.filter(c => c !== id)
}
const saveChannels = () => call('channels', () => $fetch('/api/admin/teamspeak/channels', { method: 'POST', body: { ingameChannelIds: channels.value, includeSubchannels: withSub.value } }), () => 'In-Game-Channels gespeichert.')

const unlink = (memberId: number, name: string) => call(`link-${memberId}`, () => $fetch(`/api/admin/teamspeak/links/${memberId}`, { method: 'DELETE' }), () => `Verknüpfung von ${name} gelöst.`)
</script>

<template>
  <PortalPage title="TeamSpeak">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-225 text-[14px] leading-normal text-ink-soft">
        Das Portal fragt den TeamSpeak jede Minute per <b class="text-ink">ServerQuery</b> ab: Wer online ist, zeigt das
        Dashboard, wer in einem <b class="text-ink">In-Game-Channel</b> sitzt, gilt als im Einsatz. Mitglieder verknüpfen
        ihre TeamSpeak-Identität selbst unter Konto (Bestätigungscode per TS-Nachricht). Für verknüpfte Mitglieder setzt
        der Abgleich die <b class="text-ink">Servergruppen</b> nach Rang, Laufbahn, Dienstposten und OE – nur die hier
        zugeordneten Gruppen, alle anderen bleiben unangetastet.
      </p>

      <EuCard data-testid="ts-connection">
        <EuCardHead>
          <EuLabel>VERBINDUNG</EuLabel>
          <span class="flex flex-wrap items-center gap-2">
            <EuChip
              :variant="data.settings.enabled ? 'ok' : 'dim'"
              size="s"
            >{{ data.settings.enabled ? 'An' : 'Aus' }}</EuChip>
            <EuButton
              size="s"
              :disabled="busy === 'test'"
              data-testid="ts-test"
              @click="test"
            >Verbindung testen</EuButton>
            <EuButton
              size="s"
              variant="accent"
              :disabled="busy === 'sync' || !data.settings.enabled"
              data-testid="ts-sync"
              @click="syncNow"
            >Jetzt abgleichen</EuButton>
          </span>
        </EuCardHead>
        <div class="flex flex-col gap-3.5 px-5 py-3.5">
          <div class="flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
            <span><span class="text-ink-muted">Letzter Abgleich:&nbsp;</span>{{ data.job?.lastOkAt ? fmtWhen(data.job.lastOkAt) : '–' }}</span>
            <span v-if="data.serverOnline != null"><span class="text-ink-muted">Online beim letzten Abgleich:&nbsp;</span>{{ data.serverOnline }}</span>
          </div>
          <EuNotice
            v-if="data.job?.lastError"
            variant="danger"
            title="Letzter Fehler"
            data-testid="ts-job-error"
          >
            {{ data.job.lastError }}
          </EuNotice>
          <EuNotice
            v-if="testResult"
            :variant="testResult.ok ? 'info' : 'danger'"
            role="status"
            data-testid="ts-test-result"
          >
            {{ testResult.text }}
          </EuNotice>
          <EuNotice
            v-if="data.settings.missing"
            variant="warn"
          >
            {{ data.settings.missing }}
          </EuNotice>

          <form
            v-if="data.canEditConnection"
            class="flex flex-col gap-3"
            @submit.prevent="saveConnection"
          >
            <EuCheckLabel
              v-model="conn.enabled"
              data-testid="ts-enabled"
            >
              TeamSpeak-Anbindung eingeschaltet (Abgleich, Online-Anzeige, Verknüpfen im Konto)
            </EuCheckLabel>
            <div class="grid gap-3 grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
              <EuField
                label="Adresse"
                hint="ohne Port, z. B. ts42.nitrado.net"
              >
                <EuInput
                  v-model="conn.host"
                  maxlength="255"
                  data-testid="ts-host"
                />
              </EuField>
              <EuField
                label="Query-Port"
                hint="Raw-ServerQuery, meist 10011"
              >
                <EuInput
                  v-model="conn.queryPort"
                  type="number"
                  min="1"
                  max="65535"
                  data-testid="ts-query-port"
                />
              </EuField>
              <EuField
                label="Server-Port"
                hint="Sprachport aus der TS-Adresse"
              >
                <EuInput
                  v-model="conn.serverPort"
                  type="number"
                  min="1"
                  max="65535"
                  data-testid="ts-server-port"
                />
              </EuField>
              <EuField label="Query-Benutzer">
                <EuInput
                  v-model="conn.queryUser"
                  maxlength="128"
                  autocomplete="off"
                  data-testid="ts-user"
                />
              </EuField>
              <EuField
                label="Query-Passwort"
                :hint="`Stand: ${PASSWORD_STATE[data.settings.passwordState]}`"
              >
                <EuInput
                  v-model="conn.password"
                  type="password"
                  autocomplete="new-password"
                  maxlength="256"
                  placeholder="leer lassen = unverändert"
                  data-testid="ts-password"
                />
              </EuField>
              <EuField
                label="Name im TeamSpeak"
                hint="so erscheint das Portal in der Clientliste"
              >
                <EuInput
                  v-model="conn.nickname"
                  maxlength="30"
                />
              </EuField>
            </div>
            <EuCheckLabel
              v-if="data.settings.passwordState === 'stored' || data.settings.passwordState === 'unreadable'"
              v-model="clearPassword"
            >
              Gespeichertes Passwort löschen
            </EuCheckLabel>
            <EuNotice
              v-if="data.secretKeyMissing"
              variant="warn"
            >
              NUXT_SECRET_KEY ist auf dem Server nicht gesetzt (mind. 32 Zeichen). Ohne ihn lässt sich das Passwort nicht
              verschlüsselt speichern.
            </EuNotice>
            <div>
              <EuButton
                type="submit"
                variant="primary"
                :disabled="busy === 'conn'"
                data-testid="ts-save-connection"
              >
                Speichern
              </EuButton>
            </div>
          </form>
          <p
            v-else
            class="m-0 text-[13px] text-ink-muted"
          >
            Adresse: <span class="font-mono">{{ data.settings.host || '–' }}:{{ data.settings.serverPort }}</span>
            (Query-Port {{ data.settings.queryPort }}). Zugangsdaten und An/Aus ändert nur, wer „TeamSpeak verwalten“ hat.
          </p>
        </div>
      </EuCard>

      <EuCard data-testid="ts-mappings">
        <EuCardHead>
          <EuLabel>SERVERGRUPPEN-ZUORDNUNG</EuLabel>
          <EuButton
            size="s"
            :disabled="busy === 'auto' || !data.groups.length"
            title="Servergruppen, die genauso heißen wie ein Rang, diesem Rang zuordnen"
            data-testid="ts-automap"
            @click="autoMap"
          >
            Ränge nach Namen zuordnen
          </EuButton>
        </EuCardHead>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-3.5 py-2.5 font-medium">
                  Quelle
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Servergruppen
                </th>
                <th class="px-3.5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              <template
                v-for="sec in mappingGroups"
                :key="sec.source"
              >
                <tr
                  class="border-t border-line bg-surface-200"
                  data-testid="ts-mapping-section"
                >
                  <th
                    scope="colgroup"
                    colspan="3"
                    class="px-3.5 py-1.5 text-left font-mono text-[10px] font-medium tracking-[0.08em] text-ink-muted uppercase"
                  >
                    {{ sec.label }} · {{ sec.rows.length }}
                  </th>
                </tr>
                <tr
                  v-for="m in sec.rows"
                  :key="m.key"
                  class="border-t border-line align-top"
                  data-testid="ts-mapping-row"
                >
                  <td class="px-3.5 py-2.5">
                    {{ m.source === 'member' ? SOURCE_LABEL.member : m.name }}
                  </td>
                  <td class="px-3 py-2">
                    <ul class="m-0 flex list-none flex-wrap gap-1.5 p-0">
                      <li
                        v-for="g in m.groups"
                        :key="g.mappingId"
                        class="inline-flex min-h-8 items-center gap-2.5 rounded-sm border bg-bg px-2.5 font-mono text-[12px]"
                        :class="g.groupName ? 'border-line-control text-rule-text' : 'border-warn text-warn-text'"
                        data-testid="ts-mapping-group"
                      >
                        {{ g.groupName ?? `Gruppe #${g.groupId}${data.groups.length ? ' (gibt es nicht mehr)' : ''}` }}
                        <button
                          type="button"
                          class="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-danger-text disabled:opacity-50"
                          :aria-label="`${g.groupName ?? g.groupId} von ${m.name} entfernen`"
                          :disabled="busy === `map-${g.mappingId}`"
                          @click="removeMapping(g.mappingId)"
                        >
                          ×
                        </button>
                      </li>
                    </ul>
                  </td>
                  <td class="px-3.5 py-2 text-right">
                    <EuButton
                      size="s"
                      :aria-label="`Gruppen zu ${m.name} hinzufügen`"
                      @click="editSource(m.source, m.sourceId)"
                    >
                      + Gruppen
                    </EuButton>
                  </td>
                </tr>
              </template>
              <tr v-if="!data.mappings.length">
                <td
                  colspan="3"
                  class="border-t border-line px-3.5 py-3 text-ink-dim"
                >
                  Noch keine Zuordnung. Ohne Zuordnung ändert der Abgleich keine Servergruppen.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <form
          id="ts-map-form"
          class="flex flex-wrap items-end gap-2 border-t border-line px-3.5 py-3.5"
          @submit.prevent="addMapping"
        >
          <EuField label="Quelle">
            <EuInput
              v-model="form.source"
              as="select"
              class="w-40"
              data-testid="ts-map-source"
            >
              <option
                v-for="s in SOURCES"
                :key="s.value"
                :value="s.value"
              >
                {{ s.label }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            v-if="form.source !== 'member'"
            :label="SOURCE_LABEL[form.source]"
          >
            <EuInput
              v-model="form.sourceId"
              as="select"
              class="w-64"
              data-testid="ts-map-source-id"
            >
              <option
                :value="null"
                disabled
              >
                – wählen –
              </option>
              <template v-if="form.source === 'rank'">
                <optgroup
                  v-for="[g, list] in rankGroups"
                  :key="g"
                  :label="g"
                >
                  <option
                    v-for="r in list"
                    :key="r.id"
                    :value="r.id"
                  >
                    {{ r.name }}
                  </option>
                </optgroup>
              </template>
              <template v-else>
                <option
                  v-for="o in sourceOptions"
                  :key="o.id"
                  :value="o.id"
                >
                  {{ o.name }}
                </option>
              </template>
            </EuInput>
          </EuField>
          <div
            class="flex min-w-64 flex-[1_1_320px] flex-col gap-1.5 text-[13px] text-ink-muted"
            role="group"
            aria-labelledby="ts-map-groups-label"
          >
            <span id="ts-map-groups-label">Servergruppen</span>
            <div
              v-if="data.groups.length"
              class="flex flex-wrap items-center gap-2"
              data-testid="ts-map-groups"
            >
              <span
                v-for="id in form.groupIds"
                :key="id"
                class="inline-flex min-h-9 items-center gap-2.5 rounded-sm border border-line-control bg-bg px-2.5 font-mono text-[12px] text-rule-text"
                data-testid="ts-map-pill"
              >
                {{ groupLabel(id) }}
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-danger-text"
                  :aria-label="`${groupLabel(id)} entfernen`"
                  @click="toggleGroup(id, false)"
                >×</button>
              </span>
              <EuSearchAdd
                v-if="freeGroups.length"
                :options="freeGroups"
                label="Servergruppe hinzufügen"
                placeholder="+ Gruppe suchen …"
                testid="ts-map-group-add"
                @add="toggleGroup(String($event), true)"
              />
            </div>
            <EuInput
              v-else
              v-model="manualIds"
              class="w-64"
              placeholder="Gruppen-IDs, z. B. 11, 12"
              data-testid="ts-map-group-ids"
            />
          </div>
          <EuButton
            type="submit"
            variant="accent"
            :disabled="busy === 'map' || !form.groupIds.length || (form.source !== 'member' && !form.sourceId)"
            data-testid="ts-map-add"
          >
            + Zuordnung
          </EuButton>
        </form>
        <p class="m-0 border-t border-line px-3.5 py-3 text-[12px] leading-normal text-ink-muted">
          Eine Quelle kann mehrere Gruppen bekommen (z. B. Rang-Gruppe und Mannschafts-Gruppe), und mehrere Quellen dürfen auf dieselbe Gruppe zeigen. Beförderung, Degradierung, Laufbahn-, Posten- und OE-Wechsel
          greifen beim nächsten Abgleich (höchstens eine Minute). Entlassene und getrennte Konten verlieren alle hier
          zugeordneten Gruppen. Wird eine Zuordnung gelöscht, entzieht der Abgleich die Gruppe denen, denen er sie gegeben
          hat. Die Liste der Gruppen kommt aus dem letzten Abgleich.
        </p>
      </EuCard>

      <EuCard data-testid="ts-channels">
        <EuCardHead>
          <EuLabel>IN-GAME-CHANNELS</EuLabel>
          <EuButton
            size="s"
            variant="primary"
            :disabled="busy === 'channels'"
            data-testid="ts-save-channels"
            @click="saveChannels"
          >
            Speichern
          </EuButton>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-3.5">
          <p class="m-0 text-[13px] text-ink-soft">
            Wer in einem dieser Channels sitzt, steht auf dem Dashboard unter „Im Einsatz“.
          </p>
          <EuCheckLabel v-model="withSub">
            Unterchannels mitzählen
          </EuCheckLabel>
          <ul
            v-if="data.channels.length"
            class="m-0 flex max-h-110 list-none flex-col overflow-y-auto rounded-md border border-line p-2"
          >
            <li
              v-for="c in data.channels"
              :key="c.id"
              :style="{ paddingLeft: `${c.depth * 18 + 4}px` }"
              class="py-0.5"
            >
              <EuCheckLabel
                :model-value="channels.includes(c.id)"
                data-testid="ts-channel"
                @update:model-value="toggleChannel(c.id, $event)"
              >
                {{ c.name }}
              </EuCheckLabel>
            </li>
          </ul>
          <p
            v-else
            class="m-0 text-[13px] text-ink-dim"
          >
            Die Channels erscheinen nach dem ersten Abgleich.
          </p>
        </div>
      </EuCard>

      <EuCard data-testid="ts-links">
        <EuCardHead>
          <EuLabel>VERKNÜPFTE KONTEN</EuLabel>
          <span class="text-[12px] text-ink-muted">{{ data.links.length }}</span>
        </EuCardHead>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-3.5 py-2.5 font-medium">
                  Mitglied
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Name im TS
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Gesetzte Gruppen
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Abgleich
                </th>
                <th class="px-3.5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="l in data.links"
                :key="l.memberId"
                class="border-t border-line"
                data-testid="ts-link-row"
              >
                <td class="px-3.5 py-2">
                  <NuxtLink
                    :to="`/portal/mitglieder/${l.memberId}`"
                    class="text-ink"
                  >{{ l.callsign }}</NuxtLink>
                  <EuChip
                    v-if="l.online"
                    variant="ok"
                    size="s"
                    class="ml-2"
                  >
                    online
                  </EuChip>
                  <EuChip
                    v-if="l.discharged"
                    variant="danger"
                    size="s"
                    class="ml-2"
                  >
                    entlassen
                  </EuChip>
                </td>
                <td class="px-3 py-2">
                  {{ l.nickname || '–' }}
                </td>
                <td class="px-3 py-2">
                  {{ l.groups.join(', ') || '–' }}
                </td>
                <td class="px-3 py-2">
                  <span
                    v-if="l.error"
                    class="text-danger-text"
                    :title="l.error"
                  >Fehler: {{ l.error }}</span>
                  <span
                    v-else
                    class="text-ink-muted"
                  >{{ l.syncedAt ? fmtWhen(l.syncedAt) : 'ausstehend' }}</span>
                </td>
                <td class="px-3.5 py-2 text-right">
                  <EuButton
                    size="s"
                    variant="danger"
                    :disabled="busy === `link-${l.memberId}`"
                    @click="unlink(l.memberId, l.callsign)"
                  >
                    Trennen
                  </EuButton>
                </td>
              </tr>
              <tr v-if="!data.links.length">
                <td
                  colspan="5"
                  class="border-t border-line px-3.5 py-3 text-ink-dim"
                >
                  Noch niemand hat seine TeamSpeak-Identität verknüpft.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>
    </div>
  </PortalPage>
</template>

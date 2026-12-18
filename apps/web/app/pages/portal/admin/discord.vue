<script setup lang="ts">
/*
 * 06.8 Discord (Recht „Discord verwalten“, WUN-82): Hauptschalter, Zugangsdaten (Server-ID, Client-ID, Bot-Token, Client-Secret,
 * Freischalt-Rollen), Funktionen mit Channels und optionalem Ping, Zuordnung Rang/Laufbahn/Dienstposten/OE → Rolle,
 * Vorschau des Rollen-Abgleichs und Stand der Jobs. Token und Secret sind nur schreibbar, nie lesbar.
 */
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Discord · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/discord')
type Data = NonNullable<typeof data.value>
type Settings = Data['settings']

/* ---------- Formular (gespeichert mit „Speichern“) ---------- */
interface Form {
  enabled: boolean
  clientId: string
  guildId: string
  memberRoleIds: string[]
  roleSync: boolean
  changelog: { enabled: boolean, channelId: string, pingRoleId: string }
  personnel: { enabled: boolean, channelId: string, pingRoleId: string, mentionMembers: boolean }
  bingo: { enabled: boolean, channelId: string, pingRoleId: string }
  missions: {
    enabled: boolean
    categoryId: string
    placement: 'top' | 'bottom' | 'below'
    placementAnchorId: string
    archiveChannelId: string
    archiveTagDone: string
    archiveTagCancelled: string
    signupOpen: boolean
    uptier: boolean
    serverOpen: boolean
    pingRoleId: string
  }
}
type Tab = 'settings' | 'messages'
const TABS: { key: Tab, label: string }[] = [{ key: 'settings', label: 'Einstellungen' }, { key: 'messages', label: 'Nachrichten' }]
const tab = ref<Tab>(useRoute().query.tab === 'messages' ? 'messages' : 'settings')
const form = ref<Form | null>(null)
const botToken = ref('')
const clientSecret = ref('')
const clear = reactive({ botToken: false, clientSecret: false })
function fill(st: Settings) {
  form.value = JSON.parse(JSON.stringify({
    enabled: st.enabled, clientId: st.clientId, guildId: st.guildId, memberRoleIds: st.memberRoleIds, roleSync: st.roleSync,
    changelog: st.changelog, personnel: st.personnel, bingo: st.bingo, missions: st.missions,
  }))
  botToken.value = ''
  clientSecret.value = ''
  clear.botToken = false
  clear.clientSecret = false
}
watch(() => data.value?.settings, st => st && fill(st), { immediate: true })

const saving = ref(false)
async function save() {
  if (!form.value) return
  saving.value = true
  try {
    await $fetch('/api/admin/discord', {
      method: 'POST',
      body: {
        ...form.value,
        botToken: clear.botToken ? null : botToken.value,
        clientSecret: clear.clientSecret ? null : clientSecret.value,
      },
    })
    toast.add({ title: 'Discord-Einstellungen gespeichert.', color: 'success' })
    await refresh()
    // Andere Server-ID gespeichert: Auswahllisten passen nicht mehr, also neu laden
    if (guild.value && form.value.guildId && guild.value.guild.id !== form.value.guildId) await test()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    saving.value = false
  }
}

const SOURCE_TEXT = { panel: 'gesetzt (Adminpanel)', env: 'aus der Umgebung', none: 'fehlt' } as const

/* ---------- Verbindung testen: Rollen und Channels vom Server ---------- */
type Guild = Awaited<ReturnType<typeof loadGuild>>
const guild = ref<Guild | null>(null)
const testing = ref(false)
/** Mit den Werten aus dem Formular, auch ungespeichert: so lädt der Test genau den Server aus dem Feld */
function loadGuild() {
  return $fetch('/api/admin/discord/guild', { method: 'POST', body: { guildId: form.value?.guildId ?? '', botToken: clear.botToken ? '' : botToken.value } })
}
async function test() {
  testing.value = true
  try {
    guild.value = await loadGuild()
    toast.add({ title: `Verbunden als ${guild.value.bot.name} mit „${guild.value.guild.name}“.`, color: 'success' })
  }
  catch (e) {
    guild.value = null
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    testing.value = false
  }
}
const roleOptions = computed(() => guild.value?.roles.map(r => ({ id: r.id, name: r.name })) ?? null)
const channelOptions = computed(() => guild.value?.channels.map(c => ({ id: c.id, name: `#${c.name}`, hint: c.category })) ?? null)
const categoryOptions = computed(() => guild.value?.categories.map(c => ({ id: c.id, name: c.name })) ?? null)
/** Archiv: Text-Channels und Foren (ein Forum bekommt je Mission einen neuen Beitrag) */
const archiveOptions = computed(() => guild.value
  ? [...guild.value.forums.map(c => ({ id: c.id, name: `Forum: ${c.name}`, hint: c.category })), ...(channelOptions.value ?? [])]
  : null)
const archiveForum = computed(() => guild.value?.forums.find(f => f.id === form.value?.missions.archiveChannelId) ?? null)
const archiveTagOptions = computed(() => archiveForum.value?.tags ?? null)
/** Anker für „unter Channel …“: nur Channels der gewählten Kategorie */
const anchorOptions = computed(() => guild.value
  ? [...guild.value.channels, ...guild.value.forums].filter(c => c.parentId === form.value?.missions.categoryId).map(c => ({ id: c.id, name: `#${c.name}` }))
  : null)
/** Geladene Listen gehören zu einem anderen Server als im Feld */
const guildMismatch = computed(() => !!guild.value && !!form.value?.guildId && guild.value.guild.id !== form.value.guildId)
const roleName = (id: string) => guild.value?.roles.find(r => r.id === id)?.name ?? id

/* Freischalt-Rollen als Liste */
const newMemberRole = ref('')
function addMemberRole() {
  const id = newMemberRole.value.trim()
  if (form.value && id && !form.value.memberRoleIds.includes(id)) form.value.memberRoleIds.push(id)
  newMemberRole.value = ''
}

/* ---------- Zuordnung ---------- */
type Kind = 'rank' | 'career' | 'post' | 'orgUnit' | 'member'
const KIND_LABEL: Record<Kind, string> = { rank: 'Rang', career: 'Laufbahn', post: 'Dienstposten', orgUnit: 'OE', member: 'Alle Mitglieder' }
const newMap = reactive<{ kind: Kind, id: number | null, role: string }>({ kind: 'rank', id: null, role: '' })
const sourceOptions = computed(() => {
  const src = data.value?.sources
  if (!src) return []
  switch (newMap.kind) {
    case 'rank': return src.ranks.map(r => ({ id: r.id, name: `${r.name} (${r.track})` }))
    case 'career': return src.careers
    case 'post': return src.posts
    case 'orgUnit': return src.orgUnits
    default: return []
  }
})
watch(() => newMap.kind, () => {
  newMap.id = null
})
function sourceText(m: Data['mappings'][number]) {
  const src = data.value!.sources
  if (m.isMemberRole) return { kind: KIND_LABEL.member, name: '' }
  if (m.rankId) {
    const r = src.ranks.find(x => x.id === m.rankId)
    return { kind: KIND_LABEL.rank, name: r ? `${r.name} (${r.track})` : `#${m.rankId}` }
  }
  if (m.careerId) return { kind: KIND_LABEL.career, name: src.careers.find(x => x.id === m.careerId)?.name ?? `#${m.careerId}` }
  if (m.postId) return { kind: KIND_LABEL.post, name: src.posts.find(x => x.id === m.postId)?.name ?? `#${m.postId}` }
  return { kind: KIND_LABEL.orgUnit, name: src.orgUnits.find(x => x.id === m.orgUnitId)?.name ?? `#${m.orgUnitId}` }
}
/** Tabelle: nach Quelle (Alle Mitglieder, Rang, Laufbahn, Dienstposten, OE) gruppiert, Ränge nach Rangfolge, sonst alphabetisch */
const KIND_ORDER: Kind[] = ['member', 'rank', 'career', 'post', 'orgUnit']
const kindOf = (m: Data['mappings'][number]): Kind => m.isMemberRole ? 'member' : m.rankId ? 'rank' : m.careerId ? 'career' : m.postId ? 'post' : 'orgUnit'
const mappingGroups = computed(() => {
  if (!data.value) return []
  /* Ränge nach Rangfolge (Server liefert sie so), alles andere alphabetisch */
  const rankPos = new Map(data.value.sources.ranks.map((r, i) => [r.id, i]))
  const rows = data.value.mappings.map(m => ({ m, kind: kindOf(m), name: sourceText(m).name, role: roleName(m.externalId), order: m.rankId ? rankPos.get(m.rankId) ?? Infinity : Infinity }))
  return KIND_ORDER
    .map(kind => ({
      kind,
      label: KIND_LABEL[kind],
      rows: rows.filter(r => r.kind === kind)
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'de') || a.role.localeCompare(b.role, 'de')),
    }))
    .filter(g => g.rows.length)
})
async function mapping(body: Record<string, unknown>, done: string) {
  try {
    await $fetch('/api/admin/discord/mapping', { method: 'POST', body })
    toast.add({ title: done, color: 'success' })
    await refresh()
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
}
async function addMapping() {
  const source = newMap.kind === 'member' ? { kind: 'member' } : { kind: newMap.kind, id: newMap.id }
  if (await mapping({ op: 'add', externalId: newMap.role.trim(), source }, 'Zuordnung angelegt.')) newMap.role = ''
}

/* ---------- Vorschau ---------- */
type Preview = Awaited<ReturnType<typeof loadPreview>>
const preview = ref<Preview | null>(null)
function loadPreview() {
  return $fetch('/api/admin/discord/preview')
}
async function showPreview() {
  try {
    preview.value = await loadPreview()
  }
  catch (e) {
    preview.value = null
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}

const JOB_LABEL: Record<string, string> = { 'discord:outbox': 'Posts & DMs', 'discord:roles': 'Rollen-Abgleich', 'discord:missions': 'Missions-Channels' }
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '—')
</script>

<template>
  <PortalPage
    title="Discord"
  >
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Nur mit „Discord verwalten“.
    </EuCard>
    <EuTabs
      v-else-if="data && form"
      v-model="tab"
      :items="TABS"
      label="Discord"
      testid-prefix="discord-tab-"
      class="mb-5"
    />
    <DiscordMessageBuilder
      v-if="data && form && tab === 'messages'"
      :channel-options="channelOptions"
      :role-options="roleOptions"
      :role-name="roleName"
    />
    <div
      v-else-if="data && form"
      class="grid grid-cols-1 gap-5 lg:grid-cols-2"
      data-testid="admin-discord"
    >
      <p class="m-0 max-w-275 text-[14px] text-ink-soft lg:col-span-2">
        Der Bot gleicht im Minutentakt die Discord-Rollen mit Rang, Laufbahn, Dienstposten und OE ab, legt für jede veröffentlichte Mission einen Channel an und postet Ankündigungen. Der Login mit Discord läuft unabhängig vom Hauptschalter weiter. Leere Felder nehmen den Wert aus der Umgebung (netcup), falls dort einer steht.
      </p>

      <EuCard
        label="VERBINDUNG"
        class="flex flex-col"
      >
        <template #aside>
          <EuChip
            :variant="form.enabled ? 'ok' : 'danger'"
            size="s"
          >
            {{ form.enabled ? 'Bot an' : 'Bot aus' }}
          </EuChip>
        </template>
        <div class="flex flex-col gap-4 px-5 py-4">
          <EuCheckLabel
            v-model="form.enabled"
            data-testid="discord-enabled"
          >
            <span><strong class="text-ink">Discord-Bot aktiv</strong> (Hauptschalter: aus = kein Abgleich, keine Posts, keine DMs)</span>
          </EuCheckLabel>
          <EuNotice
            v-if="!data.settings.secretKeyReady"
            variant="warn"
            title="Schlüssel fehlt"
          >
            Bot-Token und Client-Secret werden verschlüsselt gespeichert. Dafür muss einmalig NUXT_SECRET_KEY (mindestens 32 Zeichen) in der Umgebung stehen, nicht in der Datenbank. Bis dahin lassen sich hier keine Geheimnisse speichern.
          </EuNotice>
          <div class="grid gap-3 sm:grid-cols-2">
            <EuField
              label="Server-ID"
              size="s"
              :hint="!form.guildId && data.settings.env.guildId ? `Umgebung: ${data.settings.env.guildId}` : undefined"
            >
              <EuInput
                v-model="form.guildId"
                size="s"
                inputmode="numeric"
                data-testid="discord-guild"
              />
            </EuField>
            <EuField
              label="Client-ID (Application-ID des Bots)"
              size="s"
              :hint="!form.clientId && data.settings.env.clientId ? `Umgebung: ${data.settings.env.clientId}` : undefined"
            >
              <EuInput
                v-model="form.clientId"
                size="s"
                inputmode="numeric"
              />
            </EuField>
            <EuField
              size="s"
              :hint="`Stand: ${SOURCE_TEXT[data.settings.botToken]}. Leer lassen = unverändert.`"
            >
              <template #label>
                Bot-Token
              </template>
              <EuInput
                v-model="botToken"
                size="s"
                type="password"
                autocomplete="off"
                :disabled="clear.botToken"
                :placeholder="data.settings.botToken === 'none' ? 'Token eingeben' : '••••••••'"
                data-testid="discord-token"
              />
              <EuCheckLabel
                v-if="data.settings.botToken === 'panel'"
                v-model="clear.botToken"
              >
                Im Adminpanel löschen
              </EuCheckLabel>
            </EuField>
            <EuField
              size="s"
              :hint="`Stand: ${SOURCE_TEXT[data.settings.clientSecret]}. Für den Login mit Discord.`"
            >
              <template #label>
                Client-Secret
              </template>
              <EuInput
                v-model="clientSecret"
                size="s"
                type="password"
                autocomplete="off"
                :disabled="clear.clientSecret"
                :placeholder="data.settings.clientSecret === 'none' ? 'Secret eingeben' : '••••••••'"
              />
              <EuCheckLabel
                v-if="data.settings.clientSecret === 'panel'"
                v-model="clear.clientSecret"
              >
                Im Adminpanel löschen
              </EuCheckLabel>
            </EuField>
          </div>
          <div class="flex flex-col gap-1.5">
            <span class="text-[12px] text-ink-muted">Mitglieder-Rollen (schalten das Portal frei)</span>
            <div class="flex flex-wrap gap-1.5">
              <EuChip
                v-for="id in form.memberRoleIds"
                :key="id"
                size="s"
              >
                {{ roleName(id) }}
                <button
                  type="button"
                  class="cursor-pointer text-ink-dim hover:text-ink"
                  :aria-label="`${roleName(id)} entfernen`"
                  @click="form.memberRoleIds = form.memberRoleIds.filter(x => x !== id)"
                >
                  ×
                </button>
              </EuChip>
              <span
                v-if="!form.memberRoleIds.length"
                class="text-[12px] text-ink-dim"
              >{{ data.settings.env.memberRoleIds.length ? `Umgebung: ${data.settings.env.memberRoleIds.join(', ')}` : 'keine – ohne Rollenprüfung' }}</span>
            </div>
            <div class="flex gap-2">
              <DiscordIdPicker
                v-model="newMemberRole"
                :options="roleOptions"
                empty="— Rolle wählen —"
                label="Mitglieder-Rolle"
              />
              <EuButton
                size="s"
                @click="addMemberRole"
              >
                + Rolle
              </EuButton>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <EuButton
              size="s"
              :disabled="testing"
              data-testid="discord-test"
              @click="test"
            >
              Verbindung testen
            </EuButton>
            <span
              v-if="guild"
              class="text-[12px] text-ok-text"
            >Bot {{ guild.bot.name }} · Server „{{ guild.guild.name }}“ · {{ guild.roles.length }} Rollen, {{ guild.channels.length }} Channels geladen</span>
            <span
              v-else
              class="text-[12px] text-ink-dim"
            >Lädt Rollen und Channels des Servers aus dem Feld oben in die Auswahllisten, auch ohne vorher zu speichern.</span>
          </div>
          <EuNotice
            v-if="guildMismatch"
            variant="warn"
            title="Anderer Server im Feld"
          >
            Die Auswahllisten stammen von „{{ guild!.guild.name }}“. Für die neue Server-ID erneut „Verbindung testen“.
          </EuNotice>
        </div>
      </EuCard>

      <EuCard
        label="FUNKTIONEN"
        class="flex flex-col"
      >
        <div class="flex flex-col gap-5 px-5 py-4 text-[13px]">
          <p class="m-0 text-[12px] text-ink-dim">
            Hier stehen Channels und Pings. Welche Nachrichten gesendet werden und wie sie aussehen, steht im Reiter „Nachrichten“.
          </p>
          <div class="flex flex-col gap-1">
            <EuCheckLabel
              v-model="form.roleSync"
              data-testid="discord-rolesync"
            >
              <span><strong class="text-ink">Rollen abgleichen</strong> nach der Zuordnung unten</span>
            </EuCheckLabel>
            <span class="pl-7 text-[12px] text-ink-dim">Nur bestätigte, verknüpfte Konten. Der Bot setzt und entfernt nur zugeordnete Rollen; seine eigene Rolle muss in Discord darüber stehen.</span>
          </div>

          <div
            v-for="p in ([['changelog', 'Changelog', 'Einträge auf Knopfdruck aus 07 Changelog'], ['personnel', 'Personalankündigung', 'Beförderungen und Degradierungen, gesammelt je Minute (nach der Mission ein Post)'], ['bingo', 'Missions-Bingo', 'Ergebnis jeder Bingo-Runde nach dem Einsatz (Modul unter Portal & Rechte → Bingo)']] as const)"
            :key="p[0]"
            class="flex flex-col gap-2"
          >
            <span
              class="text-ink-soft"
              :data-testid="`discord-post-${p[0]}`"
            ><strong class="text-ink">{{ p[1] }}</strong> · {{ p[2] }}</span>
            <div class="grid gap-2 sm:grid-cols-2">
              <EuField
                label="Channel"
                size="s"
              >
                <DiscordIdPicker
                  v-model="form[p[0]].channelId"
                  :options="channelOptions"
                  empty="— Channel wählen —"
                  :label="`${p[1]}: Channel`"
                />
              </EuField>
              <EuField
                label="Ping (optional)"
                size="s"
              >
                <DiscordIdPicker
                  v-model="form[p[0]].pingRoleId"
                  :options="roleOptions"
                  empty="— kein Ping —"
                  :label="`${p[1]}: Ping-Rolle`"
                />
              </EuField>
            </div>
            <EuCheckLabel
              v-if="p[0] === 'personnel'"
              v-model="form.personnel.mentionMembers"
              data-testid="discord-mention-members"
            >
              <span>Betroffene Person erwähnen (@-Ping, nur mit bestätigt verknüpftem Discord-Konto)</span>
            </EuCheckLabel>
          </div>

          <div class="flex flex-col gap-2">
            <EuCheckLabel
              v-model="form.missions.enabled"
              data-testid="discord-missions"
            >
              <span><strong class="text-ink">Missions-Channels</strong> · ein Channel je veröffentlichter Mission</span>
            </EuCheckLabel>
            <div class="grid gap-2 pl-7 sm:grid-cols-2">
              <EuField
                label="Kategorie für neue Missionen"
                size="s"
              >
                <DiscordIdPicker
                  v-model="form.missions.categoryId"
                  :options="categoryOptions"
                  empty="— ohne Kategorie —"
                  label="Kategorie für neue Missionen"
                />
              </EuField>
              <EuField
                label="Position in der Kategorie"
                size="s"
              >
                <EuInput
                  v-model="form.missions.placement"
                  as="select"
                  size="s"
                  aria-label="Position in der Kategorie"
                  data-testid="discord-placement"
                >
                  <option value="top">
                    ganz oben
                  </option>
                  <option value="bottom">
                    ganz unten
                  </option>
                  <option value="below">
                    unter einem Channel …
                  </option>
                </EuInput>
              </EuField>
              <EuField
                v-if="form.missions.placement === 'below'"
                label="Unter diesem Channel"
                size="s"
              >
                <DiscordIdPicker
                  v-model="form.missions.placementAnchorId"
                  :options="anchorOptions"
                  empty="— Channel wählen —"
                  label="Unter diesem Channel"
                />
              </EuField>
              <EuField
                label="Archiv (Channel oder Forum, z. B. #events)"
                size="s"
              >
                <DiscordIdPicker
                  v-model="form.missions.archiveChannelId"
                  :options="archiveOptions"
                  empty="— keine Zusammenfassung —"
                  label="Archiv-Channel"
                />
              </EuField>
              <template v-if="archiveForum">
                <EuField
                  label="Forum-Tag: abgeschlossen (optional)"
                  size="s"
                >
                  <DiscordIdPicker
                    v-model="form.missions.archiveTagDone"
                    :options="archiveTagOptions"
                    empty="— ohne Tag —"
                    label="Forum-Tag abgeschlossen"
                  />
                </EuField>
                <EuField
                  label="Forum-Tag: abgesagt (optional)"
                  size="s"
                >
                  <DiscordIdPicker
                    v-model="form.missions.archiveTagCancelled"
                    :options="archiveTagOptions"
                    empty="— ohne Tag —"
                    label="Forum-Tag abgesagt"
                  />
                </EuField>
              </template>
              <EuField
                label="Ping (optional)"
                size="s"
              >
                <DiscordIdPicker
                  v-model="form.missions.pingRoleId"
                  :options="roleOptions"
                  empty="— kein Ping —"
                  label="Missionen: Ping-Rolle"
                />
              </EuField>
            </div>
            <span class="pl-7 text-[12px] text-ink-dim">Mit dem AAR, bei Absage oder spätestens 24 h nach Ende wird der Missions-Channel gelöscht. Ist ein Archiv gewählt, landet dort vorher eine Zusammenfassung (im Forum als neuer Beitrag je Mission) und, sobald der AAR steht, eine Abschlussstatistik (Anwesende, Stunden, Fehlen). Ob und wie die Nachrichten (erste Nachricht, Anmeldung offen, UPs, Server offen, Archiv, Statistik) gesendet werden, steht im Reiter „Nachrichten“. Zum Einsortieren braucht der Bot das Recht „Kanäle verwalten“.</span>
          </div>
        </div>
      </EuCard>

      <div class="flex justify-end lg:col-span-2">
        <EuButton
          variant="primary"
          :disabled="saving"
          data-testid="discord-save"
          @click="save"
        >
          Speichern
        </EuButton>
      </div>

      <EuCard
        label="ROLLEN-ZUORDNUNG"
        class="lg:col-span-2"
      >
        <template #aside>
          <EuButton
            size="s"
            @click="showPreview"
          >
            Vorschau Abgleich
          </EuButton>
        </template>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[14px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.08em] text-ink-dim">
                <th
                  scope="col"
                  class="px-5 py-2.5 font-medium"
                >
                  QUELLE
                </th>
                <th
                  scope="col"
                  class="px-2 py-2.5 font-medium"
                >
                  IM PORTAL
                </th>
                <th
                  scope="col"
                  class="px-2 py-2.5 font-medium"
                >
                  DISCORD-ROLLE
                </th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              <template
                v-for="g in mappingGroups"
                :key="g.kind"
              >
                <tr
                  class="border-t border-line bg-surface-200"
                  data-testid="discord-mapping-section"
                >
                  <th
                    scope="colgroup"
                    colspan="4"
                    class="px-5 py-1.5 text-left font-mono text-[10px] font-medium tracking-[0.08em] text-ink-muted uppercase"
                  >
                    {{ g.label }} · {{ g.rows.length }}
                  </th>
                </tr>
                <tr
                  v-for="{ m, name, role } in g.rows"
                  :key="m.id"
                  class="border-t border-line"
                  data-testid="discord-mapping"
                >
                  <td class="px-5 py-2 text-ink-muted">
                    {{ g.label }}
                  </td>
                  <td class="px-2 py-2">
                    {{ name || '—' }}
                  </td>
                  <td class="px-2 py-2 font-mono text-[13px]">
                    {{ role }}
                  </td>
                  <td class="py-2 pr-5 pl-2 text-right">
                    <EuButton
                      size="s"
                      variant="danger"
                      @click="mapping({ op: 'remove', id: m.id }, 'Zuordnung entfernt.')"
                    >
                      Entfernen
                    </EuButton>
                  </td>
                </tr>
              </template>
              <tr
                v-if="!data.mappings.length"
                class="border-t border-line"
              >
                <td
                  colspan="4"
                  class="px-5 py-3 text-ink-dim"
                >
                  Noch keine Zuordnung.
                </td>
              </tr>
              <tr class="border-t border-line">
                <td class="px-5 py-2">
                  <EuInput
                    v-model="newMap.kind"
                    as="select"
                    size="s"
                    aria-label="Quelle"
                  >
                    <option
                      v-for="(l, k) in KIND_LABEL"
                      :key="k"
                      :value="k"
                    >
                      {{ l }}
                    </option>
                  </EuInput>
                </td>
                <td class="px-2 py-2">
                  <EuInput
                    v-if="newMap.kind !== 'member'"
                    v-model="newMap.id"
                    as="select"
                    size="s"
                    aria-label="Eintrag im Portal"
                  >
                    <option :value="null">
                      — wählen —
                    </option>
                    <option
                      v-for="o in sourceOptions"
                      :key="o.id"
                      :value="o.id"
                    >
                      {{ o.name }}
                    </option>
                  </EuInput>
                  <span
                    v-else
                    class="text-[12px] text-ink-dim"
                  >jede aktive Person</span>
                </td>
                <td class="px-2 py-2">
                  <DiscordIdPicker
                    v-model="newMap.role"
                    :options="roleOptions"
                    empty="— Rolle wählen —"
                    label="Discord-Rolle"
                  />
                </td>
                <td class="py-2 pr-5 pl-2 text-right">
                  <EuButton
                    size="s"
                    variant="accent"
                    :disabled="!newMap.role || (newMap.kind !== 'member' && !newMap.id)"
                    data-testid="discord-mapping-add"
                    @click="addMapping"
                  >
                    + Zuordnung
                  </EuButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div
          v-if="preview"
          class="flex flex-col gap-1 border-t border-line px-5 py-3 text-[13px]"
          data-testid="discord-preview"
        >
          <span class="text-ink-muted">Vorschau (noch nichts geändert): {{ preview.changes.length }} Konten mit Änderungen<template v-if="preview.notOnServer">, {{ preview.notOnServer }} verknüpfte Konten nicht auf dem Server</template>.</span>
          <span
            v-for="c in preview.changes"
            :key="c.discordId"
          >
            <strong>{{ c.callsign }}</strong>
            <span
              v-if="c.add.length"
              class="text-ok-text"
            > + {{ c.add.map(roleName).join(', ') }}</span>
            <span
              v-if="c.remove.length"
              class="text-danger-text"
            > − {{ c.remove.map(roleName).join(', ') }}</span>
          </span>
          <span
            v-for="(e, i) in preview.errors"
            :key="i"
            class="text-danger-text"
          >{{ e }}</span>
        </div>
      </EuCard>

      <EuCard
        label="STAND"
        class="lg:col-span-2"
      >
        <div class="flex flex-col gap-1.5 px-5 py-3 text-[13px]">
          <span
            v-for="j in ['discord:outbox', 'discord:roles', 'discord:missions']"
            :key="j"
          >
            <strong>{{ JOB_LABEL[j] }}</strong>: zuletzt ok {{ when(data.health.jobs.find(x => x.name === j)?.lastOk ?? null) }}
            <span
              v-if="data.health.jobs.find(x => x.name === j)?.lastError"
              class="text-danger-text"
            > · Fehler: {{ data.health.jobs.find(x => x.name === j)?.lastError }}</span>
          </span>
          <span class="text-ink-muted">{{ data.health.pending }} Aufträge warten.</span>
          <span
            v-for="(f, i) in data.health.failed"
            :key="i"
            class="text-ink-muted"
          >Verworfen {{ when(f.at) }} ({{ f.kind }}): {{ f.error }}</span>
        </div>
      </EuCard>
    </div>
  </PortalPage>
</template>

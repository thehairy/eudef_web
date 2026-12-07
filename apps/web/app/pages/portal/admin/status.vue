<script setup lang="ts">
/*
 * Adminpanel › Verbindungen › Status (05.3 Serverstatus):
 * - Meldungen schreiben (Recht „Serverstatus: Meldungen schreiben“): Wartung, Störung, Hinweis; fortschreiben, beenden, löschen.
 * - Prüfungen, Discord bei Ausfall und öffentliche Seite (nur Superuser).
 * Prüfung jede Minute im Hintergrund-Takt; ausgefallen erst nach 3 Fehlversuchen in Folge.
 */
import { NOTICE_KIND_LABEL, NOTICE_KINDS, type NoticeKind, STATUS_SERVICE_LABEL, STATUS_SERVICES, type StatusServiceKey } from '@eudef/domain'
import type { NoticeData } from '~/components/status/Notices.vue'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Status · Adminpanel · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/status')
const busy = ref<string | null>(null)

async function call<T>(key: string, fn: () => Promise<T>, ok?: string): Promise<T | null> {
  busy.value = key
  try {
    const r = await fn()
    if (ok) toast.add({ title: ok, color: 'success' })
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

/* ── Meldung schreiben / bearbeiten ── */
/** Date → Wert für <input type="datetime-local"> in Berliner Zeit */
function toLocal(d: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map(x => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}
/** Wert aus <input type="datetime-local"> (Berliner Zeit) → ISO in UTC */
function fromLocal(v: string): string | null {
  if (!v) return null
  const guess = new Date(`${v}:00Z`)
  // Versatz Berlin ↔ UTC an diesem Zeitpunkt
  const shown = toLocal(guess)
  const diff = new Date(`${shown}:00Z`).getTime() - guess.getTime()
  return new Date(guess.getTime() - diff).toISOString()
}
function roundedNow(addMin = 0) {
  const d = new Date(Date.now() + addMin * 60_000)
  d.setSeconds(0, 0)
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15)
  return d
}

interface Draft { id: number | null, kind: NoticeKind, title: string, body: string, services: StatusServiceKey[], startsAt: string, endsAt: string, discordPost: boolean, notifyAll: boolean }
function emptyDraft(): Draft {
  return {
    id: null,
    kind: 'maintenance',
    title: '',
    body: '',
    services: ['gameserver'],
    startsAt: toLocal(roundedNow(60)),
    endsAt: toLocal(roundedNow(120)),
    discordPost: !!data.value?.settings?.discord.enabled,
    notifyAll: false,
  }
}
const draft = ref<Draft>(emptyDraft())
watch(() => draft.value.kind, (k) => {
  if (k === 'incident' && draft.value.id === null) {
    draft.value.startsAt = toLocal(new Date())
    draft.value.endsAt = ''
  }
})
function toggleService(k: StatusServiceKey) {
  const list = draft.value.services
  draft.value.services = list.includes(k) ? list.filter(x => x !== k) : [...list, k]
}
function edit(n: NoticeData) {
  draft.value = {
    id: n.id,
    kind: n.kind,
    title: n.title,
    body: n.body,
    services: [...n.services],
    startsAt: toLocal(new Date(n.startsAt)),
    endsAt: n.endsAt ? toLocal(new Date(n.endsAt)) : '',
    discordPost: n.discordPost,
    notifyAll: n.notifyAll,
  }
  if (import.meta.client) document.getElementById('status-draft')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
async function saveDraft() {
  const d = draft.value
  const body = { kind: d.kind, title: d.title, body: d.body, services: d.services, startsAt: fromLocal(d.startsAt), endsAt: fromLocal(d.endsAt), discordPost: d.discordPost, notifyAll: d.notifyAll }
  const r = d.id
    ? await call('draft', () => $fetch(`/api/admin/status/notices/${d.id}`, { method: 'PUT', body }), 'Meldung gespeichert.')
    : await call('draft', () => $fetch('/api/admin/status/notices', { method: 'POST', body }), 'Meldung veröffentlicht.')
  if (r) draft.value = emptyDraft()
}

/* ── Fortschreiben, beenden, löschen ── */
const notes = reactive<Record<number, string>>({})
const note = (n: NoticeData, resolve: boolean) => call(`note-${n.id}`, () => $fetch(`/api/admin/status/notices/${n.id}/update`, { method: 'POST', body: { text: notes[n.id] ?? '', resolve } }), resolve ? (n.kind === 'incident' ? 'Als behoben markiert.' : 'Beendet.') : 'Ergänzt.')
  .then((r) => {
    if (r) notes[n.id] = ''
  })
const confirmDelete = ref<number | null>(null)
async function remove(n: NoticeData) {
  if (confirmDelete.value !== n.id) {
    confirmDelete.value = n.id
    return
  }
  confirmDelete.value = null
  await call(`del-${n.id}`, () => $fetch(`/api/admin/status/notices/${n.id}`, { method: 'DELETE' }), 'Meldung gelöscht.')
}
const checkNow = () => call('check', () => $fetch('/api/admin/status/check', { method: 'POST' }), 'Geprüft.')

/* ── Einstellungen (nur Superuser) ── */
type Settings = NonNullable<NonNullable<typeof data.value>['settings']>
const form = ref<Settings | null>(null)
const cfg = computed(() => form.value as Settings)
watch(() => data.value?.settings, (st) => {
  form.value = st ? JSON.parse(JSON.stringify(st)) as Settings : null
}, { immediate: true })
const queryPort = computed({
  get: () => (form.value?.gameserver.queryPort ?? '') as number | '',
  set: (v) => {
    if (form.value) form.value.gameserver.queryPort = v === '' || v === null ? null : Number(v)
  },
})
const saveSettings = () => form.value && call('settings', () => $fetch('/api/admin/status/settings', { method: 'POST', body: form.value }), 'Einstellungen gespeichert. Wirkt ab dem nächsten Takt.')

/* Discord: Channels und Rollen zur Auswahl (wie unter Verbindungen › Discord) */
const guild = ref<{ channels: { id: string, name: string, category: string | null }[], roles: { id: string, name: string }[] } | null>(null)
async function loadGuild() {
  const r = await call('guild', () => $fetch('/api/admin/discord/guild', { method: 'POST', body: {} }))
  if (r) guild.value = r
}
const channelOptions = computed(() => guild.value?.channels.map(c => ({ id: c.id, name: `#${c.name}`, hint: c.category })) ?? null)
const roleOptions = computed(() => guild.value?.roles.map(r => ({ id: r.id, name: r.name })) ?? null)

const notices = computed(() => data.value?.page.notices ?? [])
</script>

<template>
  <PortalPage title="Status">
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
        Das Portal prüft jede Minute im Hintergrund-Takt, ob TeamSpeak, Gameserver, Skilltree und das Portal selbst
        antworten, und zeigt das unter <NuxtLink
          to="/portal/status"
          class="text-accent-text"
        >Serverstatus</NuxtLink> (Symbol oben rechts im Seitenkopf). Erst nach <b class="text-ink">3 Fehlversuchen in Folge</b> gilt ein Dienst als
        ausgefallen; dann entsteht automatisch eine Störungsmeldung. Während einer Wartung gibt es keinen Ausfall-Alarm.
      </p>

      <EuCard data-testid="status-services">
        <EuCardHead>
          <EuLabel>STAND JETZT</EuLabel>
          <EuButton
            size="s"
            :disabled="busy === 'check'"
            data-testid="status-check"
            @click="checkNow"
          >
            Jetzt prüfen
          </EuButton>
        </EuCardHead>
        <ul
          v-if="data.page.services.length"
          class="m-0 list-none p-0"
        >
          <li
            v-for="s in data.page.services"
            :key="s.key"
            class="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-5 py-2.5 text-[13px] first:border-t-0"
          >
            <StatusDot :state="s.state" />
            <b class="min-w-24 text-ink">{{ s.label }}</b>
            <StatusChip :state="s.state" />
            <span
              v-if="s.latencyMs !== null"
              class="font-mono text-[11px] text-ink-dim"
            >{{ s.latencyMs }} ms</span>
            <span
              v-if="s.error"
              class="min-w-0 font-mono text-[11px] break-words text-ink-dim"
            >{{ s.error }}</span>
          </li>
        </ul>
        <p
          v-else
          class="m-0 px-5 py-3.5 text-[13px] text-ink-muted"
        >
          Noch keine Prüfung. Die erste läuft im nächsten Minutentakt oder mit „Jetzt prüfen“.
        </p>
      </EuCard>

      <div class="grid grid-cols-1 items-start gap-5 min-[1100px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <EuCard
          id="status-draft"
          data-testid="status-draft"
        >
          <EuCardHead>
            <EuLabel>{{ draft.id ? 'MELDUNG BEARBEITEN' : 'MELDUNG SCHREIBEN' }}</EuLabel>
            <EuButton
              v-if="draft.id"
              size="s"
              @click="draft = emptyDraft()"
            >
              Abbrechen
            </EuButton>
          </EuCardHead>
          <form
            class="flex flex-col gap-3.5 px-5 py-4"
            @submit.prevent="saveDraft"
          >
            <div class="flex flex-wrap items-end gap-3">
              <div class="flex flex-col gap-1.5 text-[13px] text-ink-muted">
                Art
                <div
                  class="inline-flex overflow-hidden rounded-sm border border-line-control"
                  role="group"
                  aria-label="Art der Meldung"
                >
                  <button
                    v-for="k in NOTICE_KINDS"
                    :key="k"
                    type="button"
                    class="cursor-pointer border-0 border-l border-line-control bg-transparent px-3 py-2 font-sans text-[12px] font-semibold text-ink-muted first:border-l-0 aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
                    :aria-pressed="draft.kind === k"
                    :data-testid="`status-kind-${k}`"
                    @click="draft.kind = k"
                  >
                    {{ NOTICE_KIND_LABEL[k] }}
                  </button>
                </div>
              </div>
              <div class="flex flex-col gap-1.5 text-[13px] text-ink-muted">
                Betrifft
                <div class="flex flex-wrap gap-1.5">
                  <EuButton
                    v-for="k in STATUS_SERVICES"
                    :key="k"
                    size="s"
                    :aria-pressed="draft.services.includes(k)"
                    :data-testid="`status-svc-${k}`"
                    @click="toggleService(k)"
                  >
                    {{ STATUS_SERVICE_LABEL[k] }}
                  </EuButton>
                </div>
              </div>
            </div>
            <EuField label="Titel">
              <EuInput
                v-model="draft.title"
                maxlength="160"
                :placeholder="draft.kind === 'maintenance' ? 'z. B. Modset-Update auf v15' : draft.kind === 'incident' ? 'z. B. Gameserver hängt nach Missionswechsel' : 'z. B. TeamSpeak zieht um'"
                data-testid="status-title"
              />
            </EuField>
            <div class="flex flex-wrap gap-3">
              <EuField label="Beginn">
                <EuInput
                  v-model="draft.startsAt"
                  type="datetime-local"
                  data-testid="status-starts"
                />
              </EuField>
              <EuField :label="draft.kind === 'maintenance' ? 'Ende (ungefähr)' : 'Ende (optional)'">
                <EuInput
                  v-model="draft.endsAt"
                  type="datetime-local"
                  data-testid="status-ends"
                />
              </EuField>
            </div>
            <EuField
              label="Text"
              hint="Erscheint auf der Statusseite und in Discord."
            >
              <EuInput
                v-model="draft.body"
                as="textarea"
                rows="3"
                maxlength="4000"
                data-testid="status-body"
              />
            </EuField>
            <EuCheckLabel
              v-model="draft.discordPost"
              data-testid="status-discord-post"
            >
              In Discord posten (Beginn und Ende){{ data.settings && !data.settings.discord.channelId ? ' – Channel fehlt noch unten' : '' }}
            </EuCheckLabel>
            <EuCheckLabel v-model="draft.notifyAll">
              Glocke an alle Mitglieder, sobald die Meldung beginnt
            </EuCheckLabel>
            <div>
              <EuButton
                type="submit"
                variant="primary"
                :disabled="busy === 'draft' || !draft.title.trim() || !draft.services.length"
                data-testid="status-save"
              >
                {{ draft.id ? 'Speichern' : 'Meldung veröffentlichen' }}
              </EuButton>
            </div>
          </form>
        </EuCard>

        <EuCard data-testid="status-notice-list">
          <EuCardHead>
            <EuLabel>MELDUNGEN (30 TAGE)</EuLabel>
          </EuCardHead>
          <StatusNotices :notices="notices">
            <template #actions="{ notice: n }">
              <div class="mt-2.5 flex flex-col gap-2">
                <div
                  v-if="n.phase !== 'past'"
                  class="flex flex-wrap items-center gap-2"
                >
                  <EuInput
                    v-model="notes[n.id]"
                    size="s"
                    maxlength="1000"
                    class="min-w-0 flex-[1_1_200px]"
                    placeholder="Ergänzen, z. B. „Server wird neu gestartet“"
                    :data-testid="`notice-note-${n.id}`"
                  />
                  <EuButton
                    size="s"
                    :disabled="busy === `note-${n.id}` || !notes[n.id]?.trim()"
                    @click="note(n, false)"
                  >
                    Ergänzen
                  </EuButton>
                </div>
                <div class="flex flex-wrap gap-2">
                  <EuButton
                    v-if="n.phase !== 'past'"
                    size="s"
                    variant="accent"
                    :disabled="busy === `note-${n.id}`"
                    :data-testid="`notice-resolve-${n.id}`"
                    @click="note(n, true)"
                  >
                    {{ n.kind === 'incident' ? 'Behoben' : 'Beenden' }}
                  </EuButton>
                  <EuButton
                    v-if="!n.auto"
                    size="s"
                    @click="edit(n)"
                  >
                    Bearbeiten
                  </EuButton>
                  <EuButton
                    size="s"
                    variant="danger"
                    :disabled="busy === `del-${n.id}`"
                    :data-testid="`notice-delete-${n.id}`"
                    @click="remove(n)"
                  >
                    {{ confirmDelete === n.id ? 'Wirklich löschen?' : 'Löschen' }}
                  </EuButton>
                </div>
              </div>
            </template>
          </StatusNotices>
        </EuCard>
      </div>

      <template v-if="form && data.defaults">
        <EuCard data-testid="status-settings">
          <EuCardHead>
            <EuLabel>PRÜFUNGEN</EuLabel>
            <span class="text-[12px] text-ink-dim">nur Superuser</span>
          </EuCardHead>
          <div class="flex flex-col">
            <section class="grid grid-cols-1 gap-3 border-b border-line px-5 py-4 md:grid-cols-[200px_minmax(0,1fr)]">
              <div>
                <b class="text-[14px] text-ink">TeamSpeak</b>
                <div class="text-[12px] text-ink-dim">
                  ServerQuery (serverinfo)
                </div>
              </div>
              <div class="flex flex-col gap-2">
                <EuCheckLabel v-model="cfg.teamspeak.enabled">
                  Prüfen
                </EuCheckLabel>
                <span class="text-[12px] text-ink-dim">{{ data.defaults.teamspeak ? `Nutzt Adresse und Query-Login aus Verbindungen › TeamSpeak (${data.defaults.teamspeak}).` : 'Erst unter Verbindungen › TeamSpeak einrichten und einschalten, sonst wird nicht geprüft.' }}</span>
                <EuCheckLabel v-model="cfg.teamspeak.showCount">
                  Anzahl Personen zeigen
                </EuCheckLabel>
              </div>
            </section>
            <section class="grid grid-cols-1 gap-3 border-b border-line px-5 py-4 md:grid-cols-[200px_minmax(0,1fr)]">
              <div>
                <b class="text-[14px] text-ink">Gameserver</b>
                <div class="text-[12px] text-ink-dim">
                  Arma 3 · Steam-Abfrage (A2S, UDP)
                </div>
              </div>
              <div class="flex flex-col gap-2.5">
                <EuCheckLabel
                  v-model="cfg.gameserver.enabled"
                  data-testid="status-game-enabled"
                >
                  Prüfen
                </EuCheckLabel>
                <div class="flex flex-wrap gap-3">
                  <EuField
                    label="Adresse"
                    :hint="data.defaults.gameserver ? `leer = ${data.defaults.gameserver.split(':')[0]} aus NUXT_PUBLIC_GAMESERVER_ADDRESS` : 'IP oder Name, ohne Port'"
                  >
                    <EuInput
                      v-model="cfg.gameserver.host"
                      size="s"
                      maxlength="255"
                      class="w-56"
                      data-testid="status-game-host"
                    />
                  </EuField>
                  <EuField
                    label="Abfrage-Port"
                    :hint="data.defaults.gameserver ? `leer = ${data.defaults.gameserver.split(':')[1]} (Spielport + 1)` : 'Spielport + 1, meist 2303'"
                  >
                    <EuInput
                      v-model="queryPort"
                      size="s"
                      type="number"
                      min="1"
                      max="65535"
                      class="w-28"
                      data-testid="status-game-port"
                    />
                  </EuField>
                </div>
                <EuCheckLabel v-model="cfg.gameserver.offWithoutEvent">
                  Aus ohne Einsatz ist normal (zählt als „Aus“, kein Alarm)
                </EuCheckLabel>
                <EuField
                  label="Geprüft ab … Stunden vor Einsatzbeginn"
                  class="max-w-60"
                >
                  <EuInput
                    v-model.number="cfg.gameserver.leadHours"
                    size="s"
                    type="number"
                    min="0"
                    max="24"
                    class="w-24"
                  />
                </EuField>
                <EuCheckLabel v-model="cfg.gameserver.playerList">
                  Spielerliste für Mitglieder zeigen
                </EuCheckLabel>
              </div>
            </section>
            <section class="grid grid-cols-1 gap-3 border-b border-line px-5 py-4 md:grid-cols-[200px_minmax(0,1fr)]">
              <div>
                <b class="text-[14px] text-ink">Skilltree</b>
                <div class="text-[12px] text-ink-dim">
                  HTTPS-Abruf
                </div>
              </div>
              <div class="flex flex-col gap-2.5">
                <EuCheckLabel v-model="cfg.skilltree.enabled">
                  Prüfen
                </EuCheckLabel>
                <div class="flex flex-wrap gap-3">
                  <EuField
                    label="Adresse"
                    :hint="`leer = ${data.defaults.skilltreeUrl || '–'} (Verbindungen › Skilltree)`"
                  >
                    <EuInput
                      v-model="cfg.skilltree.url"
                      size="s"
                      maxlength="255"
                      class="w-72"
                      placeholder="https://…"
                    />
                  </EuField>
                  <EuField label="Langsam ab (ms)">
                    <EuInput
                      v-model.number="cfg.skilltree.slowMs"
                      size="s"
                      type="number"
                      min="200"
                      max="60000"
                      step="100"
                      class="w-28"
                    />
                  </EuField>
                </div>
              </div>
            </section>
            <section class="grid grid-cols-1 gap-3 px-5 py-4 md:grid-cols-[200px_minmax(0,1fr)]">
              <div>
                <b class="text-[14px] text-ink">Portal</b>
                <div class="text-[12px] text-ink-dim">
                  Eigenprüfung
                </div>
              </div>
              <div class="flex flex-col gap-2">
                <EuCheckLabel v-model="cfg.portal.enabled">
                  Prüfen (Datenbank, Hintergrund-Takt, Discord- und TS-Abgleich)
                </EuCheckLabel>
                <span class="text-[12px] text-ink-dim">Fällt das Portal ganz aus, kann es das nicht selbst melden. Dafür einen externen Dienst
                  (z. B. UptimeRobot oder healthchecks.io) auf <code class="font-mono">/api/health</code> zeigen lassen – Anleitung in docs/betrieb.md.</span>
              </div>
            </section>
          </div>
        </EuCard>

        <div class="grid grid-cols-1 items-start gap-5 min-[1100px]:grid-cols-2">
          <EuCard data-testid="status-discord">
            <EuCardHead>
              <EuLabel>BEI AUSFALL</EuLabel>
              <EuButton
                size="s"
                :disabled="busy === 'guild'"
                @click="loadGuild"
              >
                Channels laden
              </EuButton>
            </EuCardHead>
            <div class="flex flex-col gap-3 px-5 py-4">
              <EuCheckLabel v-model="cfg.discord.enabled">
                In Discord posten (Störung erkannt, Wartung beginnt, Entwarnung)
              </EuCheckLabel>
              <EuField label="Discord-Channel">
                <DiscordIdPicker
                  v-model="cfg.discord.channelId"
                  :options="channelOptions"
                  empty="— Channel wählen —"
                  label="Discord-Channel"
                />
              </EuField>
              <EuField label="Rolle erwähnen">
                <DiscordIdPicker
                  v-model="cfg.discord.pingRoleId"
                  :options="roleOptions"
                  empty="— keine —"
                  label="Rolle erwähnen"
                />
              </EuField>
              <EuCheckLabel v-model="cfg.discord.recovery">
                Entwarnung posten, wenn der Dienst wieder da ist bzw. die Wartung endet
              </EuCheckLabel>
              <EuCheckLabel v-model="cfg.bell">
                Glocke an alle mit „Serverstatus: Meldungen schreiben“, wenn ein Dienst ausfällt
              </EuCheckLabel>
              <span class="text-[12px] text-ink-dim">Nutzt den Bot aus Verbindungen › Discord (Hauptschalter muss an sein).</span>
            </div>
          </EuCard>
          <EuCard data-testid="status-public">
            <EuCardHead>
              <EuLabel>ÖFFENTLICHE SEITE</EuLabel>
            </EuCardHead>
            <div class="flex flex-col gap-3 px-5 py-4">
              <EuCheckLabel
                v-model="cfg.public"
                data-testid="status-public-toggle"
              >
                Statusseite ohne Login unter /status
              </EuCheckLabel>
              <span class="text-[12px] text-ink-dim">Zeigt nur Zustand, Verlauf und Meldungen. Keine Adressen, keine Namen, keine Spielerliste, keine Fehlertexte.
                <NuxtLink
                  v-if="data.page.publicPage"
                  to="/status"
                  class="text-accent-text"
                >Ansehen</NuxtLink></span>
            </div>
          </EuCard>
        </div>
        <div>
          <EuButton
            variant="primary"
            :disabled="busy === 'settings'"
            data-testid="status-settings-save"
            @click="saveSettings"
          >
            Einstellungen speichern
          </EuButton>
        </div>
      </template>
    </div>
  </PortalPage>
</template>

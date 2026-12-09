<script setup lang="ts">
/**
 * Discord → Nachrichten: alle Nachrichten des Portals an einer Stelle. Links die Liste nach Gruppen mit Schalter-Status,
 * in der Mitte die gewählte Nachricht (an/aus, Format normal oder Components V2, bei personenbezogenen das Ziel) mit
 * Editor, rechts Vorschau mit Beispielwerten, Platzhalter, JSON (nur V2) und Testnachricht. Gespeichert wird alles zusammen.
 */
import {
  type DcTopLevel, type EmbedTemplate, MESSAGE_DELIVERY_LABELS, MESSAGE_FORMAT_LABELS, MESSAGE_MAX_DELAY_DAYS, MESSAGE_MAX_INTERVAL_MINUTES, MESSAGE_PING_LABELS,
  PING_PLACEHOLDER,
  type MessageConfig, type MessageDelivery, type MessageFormat, type MessageKey, type MessagePing, renderedProblems, renderMessage,
} from '@eudef/domain'
import { apiError } from '~/utils/format'

const props = defineProps<{
  channelOptions: { id: string, name: string, hint?: string | null }[] | null
  roleOptions: { id: string, name: string }[] | null
  roleName: (id: string) => string
}>()
const toast = useToast()
const { data, refresh } = await useFetch('/api/admin/discord/messages')

type Configs = Record<MessageKey, MessageConfig>
function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x))
}
const draft = ref<Configs | null>(null)
watch(() => data.value?.configs, (c) => {
  if (c) draft.value = clone(c) as Configs
}, { immediate: true })
const dirty = computed(() => !!draft.value && !!data.value && JSON.stringify(draft.value) !== JSON.stringify(data.value.configs))
const changedKeys = computed(() => new Set(data.value && draft.value
  ? (Object.keys(draft.value) as MessageKey[]).filter(k => JSON.stringify(draft.value![k]) !== JSON.stringify((data.value!.configs as Configs)[k]))
  : []))

const key = ref<MessageKey>('mission.intro')
const def = computed(() => data.value?.catalog.find(d => d.key === key.value) ?? null)
const cur = computed(() => draft.value?.[key.value] ?? null)
// Nachrichten mit „eigenem Text“ (z. B. 2nd UP) stehen nicht selbst in der Liste, sondern unter ihrer Hauptnachricht
const groups = computed(() => (data.value?.groups ?? []).map(g => ({ ...g, items: (data.value?.catalog ?? []).filter(d => d.group === g.key && !d.splitOf) })))

/* ---------- Eigener Text für den zweiten Fall (z. B. 2nd UP) ---------- */
const baseKey = computed<MessageKey>(() => (def.value?.splitOf as MessageKey | undefined) ?? key.value)
const splitDef = computed(() => data.value?.catalog.find(d => d.key === baseKey.value)?.split ?? null)
const splitOn = computed({
  get: () => !!draft.value?.[baseKey.value].split,
  set: (on: boolean) => {
    const sd = splitDef.value
    if (!draft.value || !sd) return
    const base = draft.value[baseKey.value]
    base.split = on
    const child = draft.value[sd.key as MessageKey]
    const childDef = data.value?.catalog.find(d => d.key === sd.key)
    // Beim Einschalten startet der eigene Text mit der bisherigen Vorlage, solange er noch nie geändert wurde
    if (on && childDef && JSON.stringify(child) === JSON.stringify(childDef.defaults)) {
      Object.assign(child, clone({ format: base.format, text: base.text, embed: base.embed, components: base.components, ping: base.ping, pingRoleId: base.pingRoleId }))
    }
    key.value = on ? sd.key as MessageKey : baseKey.value
  },
})
const splitTabs = computed(() => (splitDef.value ? [{ key: baseKey.value, label: splitDef.value.own }, { key: splitDef.value.key as MessageKey, label: splitDef.value.other }] : []))
const splitChanged = (d: { key: string, split?: { key: string } }) => changedKeys.value.has(d.key as MessageKey) || (!!d.split && changedKeys.value.has(d.split.key as MessageKey))

const components = computed({
  get: () => cur.value?.components ?? [],
  set: (v: DcTopLevel[]) => {
    if (cur.value) cur.value.components = v
  },
})

const FORMATS = (Object.keys(MESSAGE_FORMAT_LABELS) as MessageFormat[]).map(k => ({ value: k, label: MESSAGE_FORMAT_LABELS[k] }))
const deliveries = computed(() => (def.value?.deliveries ?? []).map(k => ({ value: k, label: MESSAGE_DELIVERY_LABELS[k as MessageDelivery] })))
/** Ping nur im Channel; „Wie in den Einstellungen“ nur, wo es dort eine Ping-Rolle gibt */
const pings = computed(() => (Object.keys(MESSAGE_PING_LABELS) as MessagePing[])
  .filter(k => k !== 'default' || def.value?.settingsPing)
  .map(k => ({ value: k, label: MESSAGE_PING_LABELS[k] })))
const showPing = computed(() => !(def.value?.personal && cur.value?.delivery === 'dm'))
/** Channel wählbar: personenbezogen beim Ziel „Channel“, sonst überall mit Channel aus den Einstellungen als Ersatz */
const showChannel = computed(() => def.value?.personal ? cur.value?.delivery === 'channel' : !!def.value?.channelFallback)

/* ---------- Einbettung (normale Nachricht) ---------- */
const EMPTY_EMBED: EmbedTemplate = { title: '', description: '', url: '', color: null, image: '', footer: '' }
const hasEmbed = computed({
  get: () => !!cur.value?.embed,
  set: (on: boolean) => {
    if (!cur.value) return
    const fromDefault = def.value?.defaults.embed
    cur.value.embed = on ? clone(fromDefault ?? EMPTY_EMBED) : null
  },
})
const autoColor = computed({
  get: () => cur.value?.embed?.color == null,
  set: (on: boolean) => {
    if (cur.value?.embed) cur.value.embed.color = on ? null : 0x8DB8E8
  },
})
const colorHex = computed({
  get: () => `#${(cur.value?.embed?.color ?? 0x8DB8E8).toString(16).padStart(6, '0')}`,
  set: (v: string) => {
    if (cur.value?.embed) cur.value.embed.color = Number.parseInt(v.slice(1), 16)
  },
})

/* ---------- Vorschau ---------- */
const pingSample = computed(() => {
  if (!cur.value || !showPing.value) return ''
  if (cur.value.ping === 'everyone') return '@everyone'
  if (cur.value.ping === 'role') return cur.value.pingRoleId ? `@${props.roleName(cur.value.pingRoleId)}` : '@Rolle'
  return cur.value.ping === 'default' ? '@Ping-Rolle' : ''
})
const vars = computed(() => ({ ...(data.value?.sample.vars ?? {}), ...(def.value?.sample ?? {}), ping: pingSample.value }))
/** {ping} nur, wo gepingt werden kann (nicht in Direktnachrichten) */
const placeholders = computed(() => [...(def.value?.placeholders ?? []), ...(showPing.value ? [PING_PLACEHOLDER] : [])])
const rendered = computed(() => (cur.value ? renderMessage(cur.value, vars.value) : {}))
const problems = computed(() => (cur.value?.enabled ? renderedProblems(rendered.value) : []))

/* ---------- Platzhalter an der Schreibmarke einfügen ---------- */
const token = (k: string) => `{${k}}`
const lastField = ref<HTMLInputElement | HTMLTextAreaElement | null>(null)
function onFocus(e: FocusEvent) {
  const el = e.target as HTMLElement
  if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.hasAttribute('data-ph')) lastField.value = el
}
function insert(k: string) {
  const el = lastField.value
  if (!el || !el.isConnected) {
    navigator.clipboard?.writeText(token(k))
    toast.add({ title: `${token(k)} kopiert. Erst in ein Textfeld klicken, dann wird direkt eingefügt.`, color: 'neutral' })
    return
  }
  const start = el.selectionStart ?? el.value.length
  const end = el.selectionEnd ?? start
  const tok = token(k)
  el.value = el.value.slice(0, start) + tok + el.value.slice(end)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.focus()
  el.setSelectionRange(start + tok.length, start + tok.length)
}

/* ---------- JSON (discord.builders, nur Components V2) ---------- */
const jsonOpen = ref(false)
const jsonText = ref('')
function openJson() {
  jsonText.value = JSON.stringify({ flags: 32768, components: components.value }, null, 2)
  jsonOpen.value = !jsonOpen.value
}
function takeJson() {
  try {
    const parsed = JSON.parse(jsonText.value) as unknown
    // discord.builders liefert das ganze Nachrichtenobjekt; eine nackte Liste geht auch
    const list = Array.isArray(parsed) ? parsed : (parsed as { components?: unknown }).components
    if (!Array.isArray(list)) throw new Error('Kein Feld „components“ gefunden.')
    components.value = list as DcTopLevel[]
    toast.add({ title: 'JSON übernommen. Prüfen und speichern nicht vergessen.', color: 'success' })
    jsonOpen.value = false
  }
  catch (e) {
    toast.add({ title: `JSON nicht lesbar: ${(e as Error).message}`, color: 'error' })
  }
}
async function copyJson() {
  await navigator.clipboard?.writeText(JSON.stringify({ flags: 32768, components: components.value }, null, 2))
  toast.add({ title: 'JSON kopiert (zum Einfügen in discord.builders).', color: 'success' })
}

/* ---------- Speichern, Standard, Test ---------- */
const busy = ref(false)
async function save() {
  if (!draft.value) return
  busy.value = true
  try {
    await $fetch('/api/admin/discord/messages', { method: 'POST', body: { messages: draft.value } })
    toast.add({ title: 'Nachrichten gespeichert. Offene Missions-Channels übernehmen die erste Nachricht beim nächsten Takt.', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
function discard() {
  if (data.value) draft.value = clone(data.value.configs) as Configs
}
/** Standard nur für Text und Gestaltung; Schalter und Ziel bleiben, wie sie sind */
function useDefault() {
  if (!def.value || !cur.value) return
  const d = clone(def.value.defaults) as MessageConfig
  Object.assign(cur.value, { format: d.format, text: d.text, embed: d.embed, components: d.components })
}
const testChannel = ref('')
const testUser = ref('')
/** Persönliche Nachricht mit Ziel Direktnachricht: Test an eine Nutzer-ID statt in einen Channel */
const testDm = computed(() => !!def.value?.personal && cur.value?.delivery === 'dm')
const testReady = computed(() => (testDm.value ? /^\d{5,32}$/.test(testUser.value.trim()) : !!testChannel.value))
async function sendTest() {
  busy.value = true
  try {
    const target = testDm.value ? { userId: testUser.value.trim() } : { channelId: testChannel.value }
    await $fetch('/api/admin/discord/messages/test', { method: 'POST', body: { ...target, key: key.value, config: cur.value } })
    toast.add({ title: testDm.value ? 'Test-Direktnachricht gesendet.' : 'Testnachricht gesendet.', color: 'success' })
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
  <div
    v-if="data && draft && cur && def"
    class="grid items-start gap-5 xl:grid-cols-[280px_minmax(0,1fr)] 2xl:grid-cols-[300px_minmax(0,1fr)_minmax(0,1fr)]"
    data-testid="discord-messages"
    @focusin="onFocus"
  >
    <div class="flex flex-wrap items-center justify-end gap-2 xl:col-span-2 2xl:col-span-3">
      <span
        v-if="dirty"
        class="mr-auto text-[13px] text-warn-text"
      >Ungespeicherte Änderungen ({{ changedKeys.size }} {{ changedKeys.size === 1 ? 'Nachricht' : 'Nachrichten' }})</span>
      <EuButton
        variant="ghost"
        data-testid="dc-use-default"
        @click="useDefault"
      >
        Standard für diese Nachricht
      </EuButton>
      <EuButton
        :disabled="!dirty"
        @click="discard"
      >
        Verwerfen
      </EuButton>
      <EuButton
        variant="primary"
        :disabled="busy || !dirty"
        data-testid="dc-messages-save"
        @click="save"
      >
        Speichern
      </EuButton>
    </div>

    <EuCard
      label="NACHRICHTEN"
      class="flex flex-col xl:row-span-2"
    >
      <nav
        class="flex flex-col py-2"
        aria-label="Nachrichten"
      >
        <template
          v-for="g in groups"
          :key="g.key"
        >
          <span class="px-4 pt-3 pb-1 font-mono text-[11px] tracking-wider text-ink-dim uppercase">{{ g.label }}</span>
          <button
            v-for="d in g.items"
            :key="d.key"
            type="button"
            class="flex cursor-pointer items-center gap-2 border-l-2 px-4 py-2 text-left text-[14px] hover:bg-surface-200"
            :class="d.key === baseKey ? 'border-accent bg-surface-200 text-ink' : 'border-transparent text-ink-soft'"
            :data-testid="`dc-msg-${d.key}`"
            @click="key = d.key"
          >
            <span class="min-w-0 flex-1">{{ d.label }}<span
              v-if="splitChanged(d)"
              class="text-warn-text"
              title="Ungespeichert"
            > •</span></span>
            <EuChip
              size="s"
              :variant="draft[d.key].enabled ? 'ok' : 'dim'"
            >
              {{ draft[d.key].enabled ? 'An' : 'Aus' }}
            </EuChip>
          </button>
        </template>
      </nav>
    </EuCard>

    <EuCard class="flex flex-col">
      <template #head>
        <div class="flex flex-col gap-1 px-5 py-4">
          <strong
            class="text-[16px] text-ink"
            data-testid="dc-msg-title"
          >{{ def.label }}</strong>
          <span class="text-[13px] text-ink-muted">{{ def.description }}</span>
        </div>
      </template>
      <div
        v-if="splitDef"
        class="flex flex-col gap-1 border-b border-line px-5 pt-3"
      >
        <EuCheckLabel
          v-model="splitOn"
          data-testid="dc-msg-split"
        >
          {{ splitDef.label }}
        </EuCheckLabel>
        <EuTabs
          v-if="splitOn"
          v-model="key"
          :items="splitTabs"
          label="Fall wählen"
          testid-prefix="dc-msg-split-"
          :presence="false"
          class="-mb-px border-b-0"
        />
        <span
          v-else
          class="pb-3 text-[12px] text-ink-dim"
        >Aus: eine Vorlage für {{ splitDef.own }} und {{ splitDef.other }}.</span>
      </div>
      <div class="flex flex-col gap-4 px-5 py-4">
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
          <EuCheckLabel
            v-model="cur.enabled"
            data-testid="dc-msg-enabled"
          >
            Nachricht senden
          </EuCheckLabel>
          <label class="flex items-center gap-2 text-[13px] text-ink-soft">
            Format
            <DiscordSelect
              v-model="cur.format"
              :options="FORMATS"
              label="Format"
              data-testid="dc-msg-format"
            />
          </label>
          <label
            v-if="def.personal"
            class="flex items-center gap-2 text-[13px] text-ink-soft"
          >
            Ziel
            <DiscordSelect
              v-model="cur.delivery"
              :options="deliveries"
              label="Ziel"
              data-testid="dc-msg-delivery"
            />
          </label>
          <label
            v-if="showChannel"
            class="flex items-center gap-2 text-[13px] text-ink-soft"
          >
            Channel
            <DiscordIdPicker
              v-model="cur.channelId"
              :options="channelOptions"
              :empty="def.channelFallback ? `— ${def.channelFallback} —` : '— Channel wählen —'"
              label="Channel"
            />
          </label>
          <label
            v-if="showPing"
            class="flex items-center gap-2 text-[13px] text-ink-soft"
          >
            Ping
            <DiscordSelect
              v-model="cur.ping"
              :options="pings"
              label="Ping"
              data-testid="dc-msg-ping"
            />
          </label>
          <label
            v-if="showPing && cur.ping === 'role'"
            class="flex items-center gap-2 text-[13px] text-ink-soft"
          >
            Rolle
            <DiscordIdPicker
              v-model="cur.pingRoleId"
              :options="roleOptions"
              empty="— Rolle wählen —"
              label="Ping-Rolle"
            />
          </label>
          <label
            v-if="def.delay"
            class="flex items-center gap-2 text-[13px] text-ink-soft"
          >
            Wartezeit
            <EuInput
              v-model.number="cur.delayDays"
              type="number"
              size="s"
              class="w-20"
              :min="0"
              :max="MESSAGE_MAX_DELAY_DAYS"
              aria-label="Wartezeit in Tagen"
              data-testid="dc-msg-delay"
            />
            Tage
          </label>
        </div>
        <p
          v-if="def.delay"
          class="m-0 text-[12px] text-ink-dim"
        >
          {{ def.delay }}
        </p>
        <label
          v-if="def.interval"
          class="flex items-center gap-2 text-[13px] text-ink-soft"
        >
          Abstand
          <EuInput
            v-model.number="cur.intervalMinutes"
            type="number"
            size="s"
            class="w-20"
            :min="0"
            :max="MESSAGE_MAX_INTERVAL_MINUTES"
            aria-label="Abstand in Minuten"
            data-testid="dc-msg-interval"
          />
          Minuten
        </label>
        <p
          v-if="def.interval"
          class="m-0 text-[12px] text-ink-dim"
        >
          {{ def.interval }}
        </p>
        <p class="m-0 text-[12px] text-ink-dim">
          <template v-if="def.personal && cur.delivery === 'dm'">
            Geht als Direktnachricht vom Bot. Das klappt nur, wenn die Person auf dem Server ist und Direktnachrichten von Servermitgliedern zulässt.
          </template>
          <template v-else-if="def.personal && cur.delivery === 'mission'">
            Geht in den Channel der Mission und erwähnt die Person ({erwaehnung}). Hat die Mission keinen Channel (mehr), kommt sie als Direktnachricht.
          </template>
          <template v-else-if="showChannel && def.personal">
            Geht in {{ def.channelFallback ? `den gewählten Channel, ohne Auswahl in den ${def.channelFallback}` : 'den gewählten Channel' }} und erwähnt die Person ({erwaehnung}).
          </template>
          <template v-else-if="showChannel">
            Geht in den gewählten Channel, ohne Auswahl in den {{ def.channelFallback }}.
          </template>
          <template v-else-if="def.channelHint">
            Wohin: {{ def.channelHint }}.
          </template>
          Zeilen, deren Platzhalter leer bleiben, fallen weg; Knöpfe und Bilder ohne gültige Adresse auch.
        </p>

        <DiscordBlockList
          v-if="cur.format === 'v2'"
          v-model="components"
        />
        <template v-else>
          <EuField label="Text">
            <EuInput
              v-model="cur.text"
              as="textarea"
              rows="6"
              data-ph
              aria-label="Text der Nachricht"
              data-testid="dc-msg-text"
            />
          </EuField>
          <EuCheckLabel
            v-model="hasEmbed"
            data-testid="dc-msg-embed"
          >
            Mit Einbettung (Kasten mit Farbleiste)
          </EuCheckLabel>
          <div
            v-if="cur.embed"
            class="flex flex-col gap-3 rounded-md border border-line p-4"
          >
            <EuField label="Titel">
              <EuInput
                v-model="cur.embed.title"
                data-ph
                aria-label="Titel der Einbettung"
              />
            </EuField>
            <EuField label="Text">
              <EuInput
                v-model="cur.embed.description"
                as="textarea"
                rows="6"
                data-ph
                aria-label="Text der Einbettung"
              />
            </EuField>
            <div class="grid gap-3 md:grid-cols-2 *:min-w-0">
              <EuField label="Link des Titels">
                <EuInput
                  v-model="cur.embed.url"
                  data-ph
                  aria-label="Link des Titels"
                />
              </EuField>
              <EuField label="Bild (Adresse)">
                <EuInput
                  v-model="cur.embed.image"
                  data-ph
                  aria-label="Bild der Einbettung"
                />
              </EuField>
              <EuField label="Fußzeile">
                <EuInput
                  v-model="cur.embed.footer"
                  data-ph
                  aria-label="Fußzeile"
                />
              </EuField>
              <div class="flex flex-col gap-1.5 text-[13px] text-ink-muted">
                Farbe
                <div class="flex h-9 items-center gap-3">
                  <EuCheckLabel v-model="autoColor">
                    automatisch
                  </EuCheckLabel>
                  <input
                    v-if="!autoColor"
                    v-model="colorHex"
                    type="color"
                    aria-label="Farbe der Einbettung"
                    class="h-8 w-12 cursor-pointer rounded-sm border border-line-control bg-bg"
                  >
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>
    </EuCard>

    <div class="flex flex-col gap-5 xl:col-start-2 2xl:col-start-3 2xl:row-start-2">
      <EuCard label="VORSCHAU">
        <template #aside>
          <span class="text-[12px] text-ink-dim">Werte: {{ data.sample.source }}</span>
        </template>
        <div class="flex flex-col gap-3 p-4">
          <EuNotice
            v-if="!cur.enabled"
            variant="info"
            title="Ausgeschaltet: Diese Nachricht wird nicht gesendet."
          />
          <DiscordMessagePreview
            :components="rendered.components"
            :content="rendered.content"
            :embeds="rendered.embeds"
            :role-name="props.roleName"
          />
          <EuNotice
            v-for="p in problems"
            :key="p"
            variant="warn"
            :title="p"
          />
        </div>
      </EuCard>

      <EuCard label="PLATZHALTER">
        <div class="flex flex-wrap gap-1.5 px-5 py-3">
          <button
            v-for="p in placeholders"
            :key="p.key"
            type="button"
            class="cursor-pointer rounded-sm border border-line-control bg-bg px-1.5 py-0.5 font-mono text-[12px] text-accent-text hover:border-accent"
            :title="p.label"
            @mousedown.prevent
            @click="insert(p.key)"
          >
            {{ token(p.key) }}
          </button>
        </div>
        <p class="m-0 px-5 pb-3 text-[12px] text-ink-dim">
          Klick fügt an der Schreibmarke des zuletzt gewählten Felds ein; Maus darüber zeigt, was drinsteht. Markdown wie in Discord: **fett**, *kursiv*, ## Überschrift, -# Kleingedrucktes, &gt; Zitat.
        </p>
      </EuCard>

      <EuCard
        v-if="cur.format === 'v2'"
        label="JSON"
      >
        <template #aside>
          <a
            href="https://discord.builders"
            target="_blank"
            rel="noopener noreferrer"
            class="text-[12px] text-accent-text"
          >discord.builders <EuGlyph name="external" /></a>
        </template>
        <div class="flex flex-col gap-2 px-5 py-3">
          <div class="flex flex-wrap gap-2">
            <EuButton
              size="s"
              data-testid="dc-json-toggle"
              @click="openJson"
            >
              {{ jsonOpen ? 'JSON schließen' : 'JSON einfügen / ansehen' }}
            </EuButton>
            <EuButton
              size="s"
              @click="copyJson"
            >
              JSON kopieren
            </EuButton>
          </div>
          <template v-if="jsonOpen">
            <EuInput
              v-model="jsonText"
              as="textarea"
              rows="12"
              class="font-mono text-[12px]"
              aria-label="Nachricht als JSON"
              data-testid="dc-json"
            />
            <EuButton
              size="s"
              variant="accent"
              class="self-start"
              data-testid="dc-json-take"
              @click="takeJson"
            >
              Übernehmen
            </EuButton>
            <span class="text-[12px] text-ink-dim">Unterstützt: Container, Text, Abschnitt mit Bild oder Link-Knopf, Galerie, Trenner, Link-Knöpfe. Knöpfe mit Aktion und Auswahlmenüs gehen ohne Bot-Endpunkt nicht und werden beim Speichern abgelehnt.</span>
          </template>
        </div>
      </EuCard>

      <EuCard label="TEST">
        <div class="flex flex-wrap items-center gap-2 px-5 py-3">
          <EuInput
            v-if="testDm"
            v-model="testUser"
            size="s"
            inputmode="numeric"
            placeholder="Discord-Nutzer-ID"
            aria-label="Discord-Nutzer-ID für die Test-Direktnachricht"
            data-testid="dc-test-user"
          />
          <DiscordIdPicker
            v-else
            v-model="testChannel"
            :options="channelOptions"
            empty="— Channel wählen —"
            label="Test-Channel"
          />
          <EuButton
            size="s"
            :disabled="busy || !testReady || renderedProblems(rendered).length > 0"
            data-testid="dc-test-send"
            @click="sendTest"
          >
            Testnachricht senden
          </EuButton>
          <span class="text-[12px] text-ink-dim">
            <template v-if="testDm">Sendet den Entwurf als Direktnachricht an diese ID (Discord: Entwicklermodus an, Rechtsklick auf die Person › „Nutzer-ID kopieren“). Klappt nur, wenn die Person auf dem Server ist und DMs zulässt.</template>
            <template v-else>Sendet den Entwurf (auch ungespeichert) mit den Vorschau-Werten; Erwähnungen pingen dabei niemanden.</template>
          </span>
        </div>
      </EuCard>
    </div>
  </div>
</template>

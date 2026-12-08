<script setup lang="ts">
/**
 * 06.8 Discord → Nachrichten: Missions-Nachricht und Archiv-Post selbst gestalten (Components V2, wie discord.builders).
 * Links die Bausteine, rechts die Vorschau mit den Werten der nächsten Mission. JSON lässt sich aus discord.builders
 * einfügen und wieder herauskopieren. Gespeicherte Änderungen übernehmen offene Missions-Channels beim nächsten Takt.
 */
import { type DcTopLevel, type DiscordMessageKind, messageProblems, renderMessageComponents } from '@eudef/domain'
import { apiError } from '~/utils/format'

const props = defineProps<{ channelOptions: { id: string, name: string, hint?: string | null }[] | null, roleName: (id: string) => string }>()
const toast = useToast()
const { data, refresh } = await useFetch('/api/admin/discord/messages')

const KINDS: { key: DiscordMessageKind, label: string }[] = [
  { key: 'mission', label: 'Missions-Channel' },
  { key: 'archive', label: 'Archiv (Channel oder Forum)' },
]
const kind = ref<DiscordMessageKind>('mission')
const draft = ref<Record<DiscordMessageKind, DcTopLevel[]> | null>(null)
function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x))
}
watch(() => data.value?.templates, (t) => {
  if (t) draft.value = clone(t) as Record<DiscordMessageKind, DcTopLevel[]>
}, { immediate: true })
const dirty = computed(() => !!draft.value && !!data.value && JSON.stringify(draft.value) !== JSON.stringify(data.value.templates))

const current = computed({
  get: () => draft.value?.[kind.value] ?? [],
  set: (v) => {
    if (draft.value) draft.value[kind.value] = v
  },
})
const rendered = computed(() => renderMessageComponents(current.value, data.value?.sample.vars ?? {}))
const problems = computed(() => messageProblems(rendered.value))

/* ---------- Platzhalter an der Schreibmarke einfügen ---------- */
const token = (key: string) => `{${key}}`
const lastField = ref<HTMLInputElement | HTMLTextAreaElement | null>(null)
function onFocus(e: FocusEvent) {
  const el = e.target as HTMLElement
  if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.hasAttribute('data-ph')) lastField.value = el
}
function insert(key: string) {
  const el = lastField.value
  if (!el || !el.isConnected) {
    navigator.clipboard?.writeText(token(key))
    toast.add({ title: `${token(key)} kopiert. Erst in ein Textfeld klicken, dann wird direkt eingefügt.`, color: 'neutral' })
    return
  }
  const start = el.selectionStart ?? el.value.length
  const end = el.selectionEnd ?? start
  const tok = token(key)
  el.value = el.value.slice(0, start) + tok + el.value.slice(end)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.focus()
  el.setSelectionRange(start + tok.length, start + tok.length)
}

/* ---------- JSON (discord.builders) ---------- */
const jsonOpen = ref(false)
const jsonText = ref('')
function openJson() {
  jsonText.value = JSON.stringify({ flags: 32768, components: current.value }, null, 2)
  jsonOpen.value = !jsonOpen.value
}
function takeJson() {
  try {
    const parsed = JSON.parse(jsonText.value) as unknown
    // discord.builders liefert das ganze Nachrichtenobjekt; eine nackte Liste geht auch
    const list = Array.isArray(parsed) ? parsed : (parsed as { components?: unknown }).components
    if (!Array.isArray(list)) throw new Error('Kein Feld „components“ gefunden.')
    current.value = list as DcTopLevel[]
    toast.add({ title: 'JSON übernommen. Prüfen und speichern nicht vergessen.', color: 'success' })
    jsonOpen.value = false
  }
  catch (e) {
    toast.add({ title: `JSON nicht lesbar: ${(e as Error).message}`, color: 'error' })
  }
}
async function copyJson() {
  await navigator.clipboard?.writeText(JSON.stringify({ flags: 32768, components: current.value }, null, 2))
  toast.add({ title: 'JSON kopiert (zum Einfügen in discord.builders).', color: 'success' })
}

/* ---------- Speichern, Standard, Test ---------- */
const busy = ref(false)
async function save() {
  if (!draft.value) return
  busy.value = true
  try {
    await $fetch('/api/admin/discord/messages', { method: 'POST', body: draft.value })
    toast.add({ title: 'Nachrichten gespeichert. Offene Missions-Channels übernehmen sie beim nächsten Takt.', color: 'success' })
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
  if (data.value) draft.value = clone(data.value.templates) as Record<DiscordMessageKind, DcTopLevel[]>
}
function useDefault() {
  if (data.value && draft.value) draft.value[kind.value] = clone(data.value.defaults[kind.value]) as DcTopLevel[]
}
const testChannel = ref('')
async function sendTest() {
  busy.value = true
  try {
    await $fetch('/api/admin/discord/messages/test', { method: 'POST', body: { channelId: testChannel.value, components: current.value } })
    toast.add({ title: 'Testnachricht gesendet.', color: 'success' })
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
    v-if="data && draft"
    class="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    data-testid="discord-messages"
    @focusin="onFocus"
  >
    <div class="flex flex-wrap items-center justify-end gap-2 xl:col-span-2">
      <span
        v-if="dirty"
        class="mr-auto text-[13px] text-warn-text"
      >Ungespeicherte Änderungen</span>
      <EuButton
        variant="ghost"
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
    <EuCard class="flex flex-col">
      <template #head>
        <EuTabs
          v-model="kind"
          :items="KINDS"
          label="Welche Nachricht"
          testid-prefix="dc-kind-"
          class="-mb-px border-b-0"
        />
      </template>
      <div class="flex flex-col gap-4 px-5 py-4">
        <p class="m-0 text-[13px] text-ink-muted">
          <template v-if="kind === 'mission'">
            Erste Nachricht im Missions-Channel. Ändert sich die Mission (Zeit, Karte, UPs) oder diese Vorlage, bearbeitet der Bot die Nachricht beim nächsten Takt.
          </template>
          <template v-else>
            Zusammenfassung nach dem Ende: im Archiv-Channel als Nachricht, im Forum als neuer Beitrag. Die Abschlussstatistik aus dem AAR folgt als eigene Nachricht darunter.
          </template>
          Zeilen, deren Platzhalter leer bleiben, fallen weg; Knöpfe und Bilder ohne gültige Adresse auch.
        </p>
        <DiscordBlockList v-model="current" />
      </div>
    </EuCard>

    <div class="flex flex-col gap-5">
      <EuCard label="VORSCHAU">
        <template #aside>
          <span class="text-[12px] text-ink-dim">Werte: {{ data.sample.source }}</span>
        </template>
        <div class="flex flex-col gap-3 p-4">
          <DiscordMessagePreview
            :components="rendered"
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
            v-for="p in data.placeholders"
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
          Klick fügt an der Schreibmarke des zuletzt gewählten Felds ein. Markdown wie in Discord: **fett**, *kursiv*, ## Überschrift, -# Kleingedrucktes, &gt; Zitat.
        </p>
      </EuCard>

      <EuCard label="JSON">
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
          <DiscordIdPicker
            v-model="testChannel"
            :options="channelOptions"
            empty="— Channel wählen —"
            label="Test-Channel"
          />
          <EuButton
            size="s"
            :disabled="busy || !testChannel || problems.length > 0"
            data-testid="dc-test-send"
            @click="sendTest"
          >
            Testnachricht senden
          </EuButton>
          <span class="text-[12px] text-ink-dim">Sendet den Entwurf (auch ungespeichert) mit den Vorschau-Werten.</span>
        </div>
      </EuCard>
    </div>
  </div>
</template>

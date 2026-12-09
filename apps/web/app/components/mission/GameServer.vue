<script setup lang="ts">
/**
 * Arma-3-Server in der Statusleiste der Missionsseite (Wunsch thehairy 09.12.2026): sobald der Server offen ist
 * (eine Stunde vor Beginn bis zum Abschluss) Adresse, Port und Passwort zum Kopieren und „Verbinden“ (startet Arma 3
 * über Steam mit diesen Angaben). Die Leitung der Mission sieht die Zeile schon vorher, mit Hinweis.
 */
import { STATUS_STATE_LABEL, type StatusState } from '@eudef/domain'

const props = defineProps<{
  server: {
    name: string
    note: string
    state: StatusState | null
    players: number | null
    max: number | null
    open: boolean
    openFrom: string
    connect: { host: string, port: number, password: string, url: string } | null
  }
}>()

const showPw = ref(false)
const copied = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
async function copy(key: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
  }
  catch {
    /* ohne Zwischenablage (http) bleibt nur die Anzeige */
  }
  copied.value = key
  clearTimeout(timer)
  timer = setTimeout(() => (copied.value = ''), 1600)
}
onBeforeUnmount(() => clearTimeout(timer))

const openAt = computed(() => new Date(props.server.openFrom).toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', timeStyle: 'short' }))
const stateText = computed(() => {
  const s = props.server
  if (!s.state) return null
  if ((s.state === 'ok' || s.state === 'slow') && s.players !== null) return `${STATUS_STATE_LABEL[s.state]} · ${s.players}${s.max ? `/${s.max}` : ''} Spieler`
  if (s.state === 'off') return 'Aus'
  return STATUS_STATE_LABEL[s.state]
})
const fields = computed(() => {
  const c = props.server.connect
  if (!c) return []
  return [
    { key: 'ip', label: 'IP', value: c.host },
    { key: 'port', label: 'PORT', value: String(c.port) },
    ...(c.password ? [{ key: 'pw', label: 'PASSWORT', value: c.password, secret: true }] : []),
  ]
})
</script>

<template>
  <div
    v-if="server.connect"
    class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-line pt-3"
    data-testid="mission-gameserver"
  >
    <div class="flex min-w-0 flex-col">
      <EuLabel>SERVER</EuLabel>
      <span class="flex flex-wrap items-center gap-2 text-[15px]">
        <strong>{{ server.name }}</strong>
        <span
          v-if="stateText"
          class="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase"
          :data-state="server.state"
        >
          <StatusDot :state="server.state!" />{{ stateText }}
        </span>
      </span>
    </div>
    <div
      v-for="f in fields"
      :key="f.key"
      class="flex min-w-0 flex-col"
    >
      <EuLabel>{{ f.label }}</EuLabel>
      <span class="flex items-center gap-1.5">
        <code
          class="font-mono text-[14px]"
          :data-testid="`gs-${f.key}`"
        >{{ f.secret && !showPw ? '•'.repeat(Math.min(f.value.length, 10)) : f.value }}</code>
        <button
          v-if="f.secret"
          type="button"
          class="cursor-pointer border-0 bg-transparent p-0 font-mono text-[11px] text-accent-text"
          data-testid="gs-pw-toggle"
          @click="showPw = !showPw"
        >
          {{ showPw ? 'verbergen' : 'zeigen' }}
        </button>
        <button
          type="button"
          class="cursor-pointer border-0 bg-transparent p-0 font-mono text-[11px] text-accent-text"
          :aria-label="`${f.label} kopieren`"
          @click="copy(f.key, f.value)"
        >
          <template v-if="copied === f.key">
            kopiert <EuGlyph name="check" />
          </template>
          <template v-else>
            kopieren
          </template>
        </button>
      </span>
    </div>
    <EuButton
      size="s"
      variant="primary"
      class="ml-auto"
      :href="server.connect.url"
      title="Startet Arma 3 über Steam und verbindet mit IP, Port und Passwort. Lade vorher das Modset im Launcher."
      data-testid="gs-connect"
    >
      Verbinden
    </EuButton>
    <p
      v-if="!server.open || server.note"
      class="m-0 basis-full text-[12px] text-ink-muted"
    >
      <template v-if="!server.open">
        Nur für die Leitung sichtbar. Mitglieder sehen die Zugangsdaten ab {{ openAt }} Uhr (eine Stunde vor Beginn).
      </template>
      <template v-if="!server.open && server.note">
        ·
      </template>
      <template v-if="server.note">
        {{ server.note }}
      </template>
    </p>
  </div>
</template>

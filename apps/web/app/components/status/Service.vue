<script setup lang="ts">
/**
 * Karte eines Dienstes auf der Statusseite: Zustand, Kennzahlen, Aktion (Verbinden, IP kopieren …) und Verlauf.
 * Öffentlich ohne Adressen, Namen und Fehlertexte (die liefert der Server dort gar nicht erst).
 */
import { isGameserverKey, STATUS_STATE_LABEL, type StatusState } from '@eudef/domain'
import { fmtAgo, fmtWhen } from '~/utils/format'

export interface ServiceData {
  /** 'teamspeak', 'skilltree', 'portal' oder `gs:<id>` je Gameserver */
  key: string
  serverId: number | null
  label: string
  state: StatusState
  since: string
  checkedAt: string | null
  latencyMs: number | null
  info: Record<string, unknown>
  error: string | null
  history: import('@eudef/domain').HistoryDay[]
  availability: number | null
}

const props = defineProps<{ service: ServiceData, audience: 'public' | 'member' | 'manager' }>()
const config = useRuntimeConfig()
const pub = computed(() => props.audience === 'public')
const info = computed(() => props.service.info)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)

const KIND: Record<string, string> = {
  teamspeak: 'TeamSpeak 3 · ServerQuery',
  skilltree: 'Lernplattform · HTTPS-Abruf',
  portal: 'Panel · Eigenprüfung',
}
const game = computed(() => isGameserverKey(props.service.key))
const kindText = computed(() => (game.value ? 'Arma 3 · Steam-Abfrage' : KIND[props.service.key] ?? ''))

const uptime = (sec: number | null) => {
  if (!sec) return null
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  return d ? `${d} T ${h} h` : `${h} h ${Math.floor((sec % 3600) / 60)} min`
}

interface Kv { label: string, value: string, big?: boolean, unit?: string }
const kv = computed<Kv[]>(() => {
  const i = info.value
  const up = props.service.state === 'ok' || props.service.state === 'slow' || props.service.state === 'maint'
  switch (game.value ? 'gameserver' : props.service.key) {
    case 'teamspeak': {
      const out: Kv[] = []
      if (num(i.online) !== null) out.push({ label: 'Personen', value: String(i.online), big: true, unit: num(i.max) && !pub.value ? `/ ${i.max}` : undefined })
      if (pub.value) return out
      if (num(i.ingame) !== null) out.push({ label: 'Im Einsatz', value: String(i.ingame) })
      if (props.service.latencyMs !== null) out.push({ label: 'Antwort', value: `${props.service.latencyMs} ms` })
      if (uptime(num(i.uptime))) out.push({ label: 'Läuft seit', value: uptime(num(i.uptime))! })
      return out
    }
    case 'gameserver': {
      const out: Kv[] = []
      if (num(i.players) !== null && up && !i.stale) out.push({ label: 'Spieler', value: String(i.players), big: true, unit: num(i.max) ? `/ ${i.max}` : undefined })
      if (pub.value) return out
      if (up && !i.stale) {
        if (str(i.mission)) out.push({ label: 'Mission', value: str(i.mission)! })
        if (str(i.map)) out.push({ label: 'Karte', value: str(i.map)! })
      }
      if (str(i.version)) out.push({ label: 'Version', value: `${str(i.version)}${i.password ? ' · Passwort an' : ''}` })
      return out
    }
    case 'skilltree': {
      if (pub.value) return []
      const out: Kv[] = []
      if (props.service.latencyMs !== null) out.push({ label: 'Antwort', value: props.service.latencyMs >= 1000 ? (props.service.latencyMs / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) : String(props.service.latencyMs), big: true, unit: props.service.latencyMs >= 1000 ? 's' : 'ms' })
      if (num(i.http)) out.push({ label: 'HTTP', value: String(i.http) })
      if (str(i.certUntil)) out.push({ label: 'Zertifikat', value: `bis ${new Date(str(i.certUntil)!).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' })}` })
      return out
    }
    case 'portal': {
      if (pub.value) return []
      const out: Kv[] = []
      if (num(i.db) !== null) out.push({ label: 'Datenbank', value: String(i.db), big: true, unit: 'ms' })
      if (str(i.lastTick)) out.push({ label: 'Hintergrund-Takt', value: fmtAgo(str(i.lastTick)) })
      const jobs = Array.isArray(i.jobs) ? i.jobs as { name: string, lastOk: string | null, error: boolean, stale: boolean }[] : []
      const label: Record<string, string> = { 'discord:roles': 'Discord-Abgleich', 'teamspeak:sync': 'TS-Abgleich' }
      for (const j of jobs) {
        if (!label[j.name] || !j.lastOk) continue
        out.push({ label: label[j.name]!, value: j.stale ? 'hängt' : j.error ? `Fehler · ${fmtAgo(j.lastOk)} ok` : `ok · ${fmtAgo(j.lastOk)}` })
      }
      return out
    }
  }
  return []
})

/** Erklärung unter dem Kopf: warum der Zustand so ist */
const why = computed(() => {
  const s = props.service
  const since = fmtWhen(s.since)
  if (s.state === 'down') {
    if (pub.value) return `Seit ${since} nicht erreichbar. Wir kümmern uns.`
    const last = game.value && str(info.value.mission) ? ` Letzter Stand: ${str(info.value.mission)}${num(info.value.players) !== null ? `, ${info.value.players} Spieler` : ''}.` : ''
    return `Seit ${since} nicht erreichbar (${fmtAgo(s.since).replace(/^vor /, '')}).${last}`
  }
  if (s.state === 'maint') return 'Wartung läuft, siehe Meldungen unten.'
  if (s.state === 'off') return 'Heute kein Einsatz. Der Server ist planmäßig aus und zählt nicht als Ausfall.'
  if (s.state === 'unknown') return pub.value ? 'Zustand gerade nicht prüfbar.' : 'Das Portal kann den Dienst gerade nicht prüfen (Zugang, Sperre oder Port). Das zählt nicht als Ausfall.'
  if (s.state === 'slow') return pub.value ? 'Erreichbar, aber eingeschränkt.' : s.key === 'portal' ? 'Ein Hintergrund-Job hängt.' : 'Erreichbar, aber langsam.'
  return ''
})

const players = computed(() => (Array.isArray(info.value.playerNames) ? info.value.playerNames as { name: string, member: boolean, me: boolean }[] : null))
const showPlayers = ref(false)

const tsAddr = computed(() => String(config.public.teamspeakAddress || ''))
const tsJoin = computed(() => {
  const [host, port] = tsAddr.value.split(':')
  return host ? `ts3server://${host}${port ? `?port=${port}` : ''}` : ''
})
const server = computed(() => str(info.value.address) ?? '')
const channel = computed(() => String(config.public.gameserverPasswordChannel || ''))
const copied = ref(false)
async function copyIp() {
  try {
    await navigator.clipboard.writeText(server.value)
  }
  catch {
    /* ohne Zwischenablage bleibt die Anzeige */
  }
  copied.value = true
  setTimeout(() => (copied.value = false), 1600)
}
</script>

<template>
  <article
    class="flex min-w-0 flex-col rounded-md border border-line bg-surface-200"
    :data-testid="`status-${service.key}`"
    :data-state="service.state"
  >
    <div class="flex items-center gap-2.5 border-b border-line px-5 py-3.5">
      <StatusDot :state="service.state" />
      <div class="min-w-0">
        <h3 class="m-0 font-display text-[20px] leading-none font-bold uppercase">
          {{ service.label }}
        </h3>
        <div
          v-if="!pub"
          class="mt-0.5 font-mono text-[11px] tracking-[0.04em] text-ink-dim"
        >
          {{ kindText }}
        </div>
      </div>
      <StatusChip
        :state="service.state"
        class="ml-auto"
      />
    </div>
    <div
      v-if="why || kv.length || !pub"
      class="flex flex-1 flex-col gap-3 px-5 py-3.5"
    >
      <p
        v-if="why"
        class="m-0 rounded-r-[3px] border-l-2 px-2.5 py-1.5 text-[13px] text-ink-soft"
        :class="{
          'border-danger bg-danger-soft': service.state === 'down',
          'border-warn bg-warn-soft': service.state === 'slow',
          'border-accent bg-accent-soft': service.state === 'maint',
          'border-ink-dim bg-surface-100': service.state === 'off' || service.state === 'unknown',
        }"
        data-testid="status-why"
      >
        {{ why }}
      </p>
      <p
        v-if="service.error && audience === 'manager' && service.state !== 'ok'"
        class="m-0 font-mono text-[11px] break-words text-ink-dim"
        data-testid="status-error"
      >
        Prüfung: {{ service.error }}
      </p>
      <dl
        v-if="kv.length"
        class="m-0 grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-x-4 gap-y-2.5"
      >
        <div
          v-for="k in kv"
          :key="k.label"
          class="flex min-w-0 flex-col gap-0.5"
        >
          <dt class="font-mono text-[10px] tracking-[0.12em] text-ink-dim uppercase">
            {{ k.label }}
          </dt>
          <dd
            class="m-0 [overflow-wrap:anywhere] text-ink"
            :class="k.big ? 'font-display text-[26px] leading-none font-bold' : 'text-[14px]'"
          >
            {{ k.value }}<small
              v-if="k.unit"
              class="ml-1 font-sans text-[12px] font-normal text-ink-dim"
            >{{ k.unit }}</small>
          </dd>
        </div>
      </dl>
      <div
        v-if="!pub && players && players.length"
        class="flex flex-col gap-2"
      >
        <EuButton
          size="s"
          class="self-start"
          :aria-expanded="showPlayers"
          @click="showPlayers = !showPlayers"
        >
          {{ showPlayers ? 'Spielerliste ausblenden' : `Wer ist auf dem Server? (${players.length})` }}
        </EuButton>
        <template v-if="showPlayers">
          <ul
            class="m-0 flex list-none flex-wrap gap-1.5 p-0"
            data-testid="status-players"
          >
            <li
              v-for="(p, i) in players"
              :key="i"
              class="rounded-[3px] border px-1.5 py-0.5 text-[12px]"
              :class="p.me ? 'border-accent text-accent-text' : p.member ? 'border-line-strong bg-surface-100 text-ink-soft' : 'border-dashed border-line-strong text-ink-dim'"
            >
              {{ p.name }}
            </li>
          </ul>
          <span class="text-[12px] text-ink-dim">Namen aus der Steam-Abfrage, abgeglichen mit den Rufnamen. Gestrichelt = keine Akte gefunden.</span>
        </template>
      </div>
      <div
        v-if="!pub"
        class="mt-auto flex flex-wrap items-center gap-2"
      >
        <template v-if="service.key === 'teamspeak' && tsJoin">
          <EuButton
            size="s"
            :href="tsJoin"
          >
            Verbinden
          </EuButton>
          <span class="font-mono text-[11px] text-ink-dim">{{ tsAddr }}</span>
        </template>
        <template v-else-if="game && server">
          <EuButton
            size="s"
            @click="copyIp"
          >
            <template v-if="copied">
              Kopiert <EuGlyph name="check" />
            </template>
            <template v-else>
              IP kopieren
            </template>
          </EuButton>
          <span class="font-mono text-[11px] text-ink-dim">{{ server }} · Passwort auf der Missionsseite{{ channel ? ` bzw. im Discord-Kanal ${channel}` : '' }}</span>
        </template>
        <template v-else-if="service.key === 'skilltree'">
          <EuButton
            size="s"
            to="/portal/skilltree"
          >
            Zum Skilltree
          </EuButton>
        </template>
        <span
          v-if="service.checkedAt"
          class="ml-auto font-mono text-[10px] text-ink-dim"
          :title="STATUS_STATE_LABEL[service.state]"
        >geprüft {{ fmtAgo(service.checkedAt) }}</span>
      </div>
    </div>
    <div class="border-t border-line px-5 pt-3 pb-3.5">
      <StatusHistory
        :days="service.history"
        :availability="service.availability"
      />
    </div>
  </article>
</template>

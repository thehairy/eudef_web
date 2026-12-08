<script setup lang="ts">
/*
 * Dashboard „Wer ist da“: TeamSpeak und Portal in einer Liste, jede Person einmal. Gruppen: im Einsatz
 * (In-Game-Channels aus der TeamSpeak-Anbindung), auf TeamSpeak und im Portal, nur TeamSpeak, nur Portal.
 * Zusammengeführt wird über die verknüpfte TS-Identität; nicht verknüpfte TS-Nutzer stehen ohne Profil-Link da.
 * Punkt: Portal-Status (grün/gelb), blau = nur TeamSpeak. Ohne TS-Anbindung bleibt es bei der Portal-Liste.
 */
import type { PresenceState } from '@eudef/domain'
import { fmtWhen } from '~/utils/format'

const { data: web } = await usePortalPresence()
const { data: ts } = await useTeamspeakPresence()

interface Person {
  key: string
  name: string
  memberId: number | null
  rank: string
  state: PresenceState
  idleSince: string | null
  tsState: '' | 'ingame' | 'on' | 'away'
  channel: string
}

const groups = computed(() => {
  const portal = new Map((web.value?.members ?? []).map(m => [m.id, m]))
  const tsOn = ts.value?.enabled ? ts.value : null
  const used = new Set<number>()
  const person = (p: { name: string, memberId: number | null, channel: string, away: boolean }, ingame: boolean): Person => {
    const w = p.memberId ? portal.get(p.memberId) : undefined
    if (p.memberId) used.add(p.memberId)
    return {
      key: `ts-${p.memberId ?? p.name}-${p.channel}`,
      name: w?.callsign ?? p.name,
      memberId: p.memberId,
      rank: w?.rank?.abbr ?? '',
      state: w?.state ?? 'offline',
      idleSince: (w?.lastActiveAt as string | null | undefined) ?? null,
      tsState: ingame ? 'ingame' : p.away ? 'away' : 'on',
      channel: p.channel,
    }
  }
  const ingame = (tsOn?.ingame ?? []).map(p => person(p, true))
  const others = (tsOn?.others ?? []).map(p => person(p, false))
  const webOnly: Person[] = [...portal.values()].filter(m => !used.has(m.id)).map(m => ({
    key: `web-${m.id}`, name: m.callsign, memberId: m.id, rank: m.rank?.abbr ?? '', state: m.state, idleSince: (m.lastActiveAt as string | null) ?? null, tsState: '', channel: '',
  }))
  return [
    { id: 'ingame', label: 'IM EINSATZ', cls: 'text-ok-text', people: ingame, show: !!tsOn?.ingameConfigured && ingame.length > 0 },
    { id: 'both', label: 'TEAMSPEAK + PORTAL', cls: 'text-accent-text', people: others.filter(p => p.memberId && portal.has(p.memberId)), show: true },
    { id: 'ts', label: tsOn ? 'NUR TEAMSPEAK' : '', cls: 'text-accent-text', people: others.filter(p => !p.memberId || !portal.has(p.memberId)), show: true },
    { id: 'web', label: tsOn ? 'NUR PORTAL' : 'IM PORTAL', cls: 'text-ink-muted', people: webOnly, show: true },
  ].filter(g => g.show && g.people.length)
})
const total = computed(() => groups.value.reduce((n, g) => n + g.people.length, 0))
const tsCount = computed(() => (ts.value?.enabled ? ts.value.ingame.length + ts.value.others.length : 0))
</script>

<template>
  <section
    aria-label="Wer ist da"
    class="flex flex-col gap-3.5"
    data-testid="dash-who"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="flex flex-wrap items-center gap-2"><EuLabel>WER IST DA</EuLabel><FeatureBeta flag="dashboard.who" /></span>
      <span class="font-mono text-[12px] text-ink-muted">{{ total }} online<template v-if="ts?.enabled"> · {{ tsCount }} auf dem TS</template></span>
    </div>
    <EuNotice
      v-if="ts?.enabled && ts.stale"
      variant="warn"
    >
      {{ ts.at ? `TeamSpeak-Stand ${fmtWhen(ts.at)}, gerade nicht erreichbar.` : 'Noch kein Abgleich mit dem TeamSpeak.' }}
    </EuNotice>
    <div
      v-for="g in groups"
      :key="g.id"
      class="flex flex-col gap-1.5"
    >
      <EuLabel :class="g.cls">
        {{ g.label }} · {{ g.people.length }}
      </EuLabel>
      <ul
        class="m-0 flex list-none flex-wrap gap-1.5 p-0"
        :data-testid="`who-${g.id}`"
      >
        <li
          v-for="p in g.people"
          :key="p.key"
          :data-presence="p.state"
          :data-ts="p.tsState"
        >
          <component
            :is="p.memberId ? 'NuxtLink' : 'span'"
            :to="p.memberId ? `/portal/mitglieder/${p.memberId}` : undefined"
            class="inline-flex min-h-8 items-center gap-1.5 rounded-sm border border-line-strong px-2.25 py-1 text-[13px] no-underline"
            :class="p.tsState === 'away' || p.state === 'idle' ? 'text-ink-muted' : 'text-ink'"
            :title="p.channel ? `TeamSpeak: ${p.channel}` : undefined"
          >
            <PresenceDot
              v-if="p.state !== 'offline'"
              :state="p.state"
              :idle-since="p.idleSince"
            />
            <span
              v-else
              class="inline-block size-2.5 shrink-0 rounded-full bg-accent"
              role="img"
              aria-label="Nur auf dem TeamSpeak"
            />
            {{ p.name }}
            <span
              v-if="p.rank"
              class="font-mono text-[10px] text-ink-dim"
            >{{ p.rank }}</span>
            <span
              v-if="p.tsState === 'away'"
              class="font-mono text-[10px] text-ink-dim"
            >ABWESEND</span>
            <span
              v-if="!p.memberId"
              class="font-mono text-[10px] text-ink-dim"
            >GAST</span>
          </component>
        </li>
      </ul>
    </div>
    <p
      v-if="!groups.length"
      class="m-0 text-[13px] text-ink-dim"
    >
      Gerade niemand online.
    </p>
  </section>
</template>

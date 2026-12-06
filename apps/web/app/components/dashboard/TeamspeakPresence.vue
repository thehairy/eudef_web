<script setup lang="ts">
/*
 * 01 Dashboard: Wer ist auf dem TeamSpeak, wer im Einsatz (In-Game-Channels aus 06.7)? Stand aus dem Abgleich,
 * lädt jede Minute nach. Ohne eingeschaltete Anbindung erscheint die Karte nicht.
 */
import { fmtWhen } from '~/utils/format'

const { data, refresh } = await useFetch('/api/teamspeak/presence', { key: 'dash-ts' })
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => refresh(), 60_000)
})
onBeforeUnmount(() => clearInterval(timer))
const total = computed(() => data.value?.enabled ? data.value.ingame.length + data.value.others.length : 0)
</script>

<template>
  <EuCard
    v-if="data?.enabled"
    aria-label="TeamSpeak"
    data-testid="dash-teamspeak"
  >
    <EuCardHead>
      <EuLabel>TEAMSPEAK</EuLabel>
      <span class="font-mono text-[12px] text-ink-muted">{{ total }} online</span>
    </EuCardHead>
    <div class="flex flex-col gap-3.5 px-5 py-3.5">
      <EuNotice
        v-if="data.stale"
        variant="warn"
      >
        {{ data.at ? `Stand ${fmtWhen(data.at)} – TeamSpeak gerade nicht erreichbar.` : 'Noch kein Abgleich mit dem TeamSpeak.' }}
      </EuNotice>
      <div v-if="data.ingameConfigured">
        <div class="mb-1.5 flex items-center gap-2">
          <EuLabel class="text-accent-text">
            IM EINSATZ
          </EuLabel>
          <span class="font-mono text-[12px] text-ink-muted">{{ data.ingame.length }}</span>
        </div>
        <ul
          v-if="data.ingame.length"
          class="m-0 flex list-none flex-wrap gap-1.5 p-0"
          data-testid="ts-ingame"
        >
          <li
            v-for="p in data.ingame"
            :key="p.name + p.channel"
          >
            <EuChip
              variant="ok"
              :title="p.channel"
            >
              {{ p.name }}
            </EuChip>
          </li>
        </ul>
        <p
          v-else
          class="m-0 text-[13px] text-ink-dim"
        >
          Gerade niemand im Einsatz.
        </p>
      </div>
      <div>
        <div class="mb-1.5 flex items-center gap-2">
          <EuLabel>{{ data.ingameConfigured ? 'SONST AUF DEM TS' : 'AUF DEM TS' }}</EuLabel>
          <span class="font-mono text-[12px] text-ink-muted">{{ data.others.length }}</span>
        </div>
        <ul
          v-if="data.others.length"
          class="m-0 flex list-none flex-col p-0 text-[13px]"
          data-testid="ts-others"
        >
          <li
            v-for="p in data.others"
            :key="p.name + p.channel"
            class="flex items-baseline justify-between gap-3 border-b border-dashed border-b-surface-300 py-1 last:border-b-0"
          >
            <span :class="p.away ? 'text-ink-dim' : 'text-ink'">{{ p.name }}<span
              v-if="p.away"
              class="font-mono text-[10px]"
            > ABWESEND</span></span>
            <span class="truncate font-mono text-[11px] text-ink-muted">{{ p.channel }}</span>
          </li>
        </ul>
        <p
          v-else
          class="m-0 text-[13px] text-ink-dim"
        >
          Niemand.
        </p>
      </div>
    </div>
  </EuCard>
</template>

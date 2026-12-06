<script setup lang="ts">
/*
 * 01 Dashboard „Im Portal“: wer gerade online (grün) oder abwesend (gelb, 5 Min. ohne Eingabe) ist.
 * Gegenstück zur TeamSpeak-Karte, lädt jede Minute nach.
 */
const { data } = await usePortalPresence()
const online = computed(() => data.value?.members.filter(m => m.state === 'online') ?? [])
const idle = computed(() => data.value?.members.filter(m => m.state === 'idle') ?? [])
</script>

<template>
  <EuCard
    aria-label="Im Portal"
    data-testid="dash-presence"
  >
    <EuCardHead>
      <EuLabel>IM PORTAL</EuLabel>
      <span class="font-mono text-[12px] text-ink-muted">{{ online.length }} online<template v-if="idle.length"> · {{ idle.length }} abwesend</template></span>
    </EuCardHead>
    <ul
      v-if="data?.members.length"
      class="m-0 flex list-none flex-col px-5 py-2 text-[13px]"
      data-testid="presence-list"
    >
      <li
        v-for="m in data.members"
        :key="m.id"
        class="flex items-center gap-2.5 border-b border-dashed border-b-surface-300 py-1.5 last:border-b-0"
        :data-presence="m.state"
      >
        <PresenceDot
          :state="m.state"
          :idle-since="m.lastActiveAt"
        />
        <NuxtLink
          :to="`/portal/mitglieder/${m.id}`"
          class="min-w-0 truncate no-underline hover:underline"
          :class="m.state === 'idle' ? 'text-ink-muted' : 'text-ink'"
        >{{ m.callsign }}</NuxtLink>
        <span class="ml-auto shrink-0 font-mono text-[11px] text-ink-dim">{{ m.rank?.abbr ?? '' }}</span>
      </li>
    </ul>
    <p
      v-else
      class="m-0 px-5 py-3.5 text-[13px] text-ink-dim"
    >
      Gerade niemand online.
    </p>
  </EuCard>
</template>

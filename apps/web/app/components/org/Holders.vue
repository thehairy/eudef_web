<script setup lang="ts">
/**
 * Inhaber eines Postens als Chips (Rangabzeichen, Kürzel, Rufname; Klick öffnet die Akte)
 * und die offenen Stellen bis zur Soll-Stärke als gestrichelter Chip „vakant“.
 */
export interface OrgHolder {
  id: number
  callsign: string
  rank: { name: string, abbr: string, insignia: string | null } | null
}
defineProps<{ holders: OrgHolder[], vacant: number }>()
</script>

<template>
  <ul class="m-0 flex list-none flex-wrap gap-1.5 p-0">
    <li
      v-for="h in holders"
      :key="h.id"
      class="min-w-0 max-w-full"
    >
      <NuxtLink
        :to="`/portal/mitglieder/${h.id}`"
        :title="h.rank ? `${h.rank.name} ${h.callsign}` : h.callsign"
        class="flex min-h-6.5 max-w-full items-center gap-1.25 rounded-xs border border-line bg-surface-100 px-1.5 text-[13px] leading-tight text-ink no-underline transition-colors hover:border-line-control hover:bg-surface-300 focus-visible:border-line-control"
      >
        <img
          v-if="h.rank?.insignia"
          :src="h.rank.insignia"
          alt=""
          width="29"
          height="12"
          class="block h-3 w-7.25 flex-none object-contain"
        >
        <span
          v-if="h.rank?.abbr"
          class="flex-none text-ink-muted"
        >{{ h.rank.abbr }}</span>
        <span class="truncate">{{ h.callsign }}</span>
      </NuxtLink>
    </li>
    <li v-if="vacant > 0">
      <span class="flex min-h-6.5 items-center rounded-xs border border-dashed border-[#80D8F8]/60 px-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#80D8F8]">
        {{ vacant > 1 ? `${vacant} × vakant` : 'vakant' }}
      </span>
    </li>
  </ul>
</template>

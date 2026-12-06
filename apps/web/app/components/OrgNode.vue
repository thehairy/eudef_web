<script setup lang="ts">
/*
 * Knoten im Organigramm wie in der Demo: taktisches Zeichen (NATO, befreundet) bzw. Rangabzeichen, zwei Zeilen Text.
 * `compact` = kleineres Zeichen und kleinere Schrift für die kompakte Ansicht.
 */
export interface OrgNodeView {
  key: string
  /** Stab/Verwaltung: „ADM“ im Zeichen */
  adm: boolean
  /** Infanterie: Kreuz im Zeichen */
  inf: boolean
  vac: boolean
  insignia: string | null
  rankName: string
  /** Führungsebene über dem Zeichen (z. B. „I“, „•••“) */
  ech: string
  l1: string
  l2: string
  /** Kompakt: Inhaber als Links in der zweiten Zeile (vor l2) */
  people?: { id: number, label: string, rank: string }[]
  /** Zweite Zeile hervorheben (Kompakt: „1 vakant“) */
  warn?: boolean
  to: string | null
  kids: OrgNodeView[]
}
defineProps<{ node: OrgNodeView, compact?: boolean, big?: boolean }>()
</script>

<template>
  <div
    class="flex min-w-0"
    :class="[big ? 'items-center' : 'items-start', compact ? 'gap-2' : 'gap-2.5']"
  >
    <span
      class="relative box-border flex flex-none items-center justify-center border-2 font-mono font-bold leading-none"
      :class="[
        big ? 'h-10.5 w-16.5 text-[12px]' : compact ? 'h-5.5 w-8.5 text-[9px]' : 'h-7.5 w-11.5 text-[12px]',
        node.vac ? 'border-dashed border-[#80D8F8] bg-[rgba(128,216,248,0.14)] text-[#80D8F8]'
        : node.insignia ? 'border-line-strong bg-surface-300 outline outline-line-strong'
          : 'border-bg-deep bg-[#80D8F8] text-bg-deep outline outline-[#80D8F8]',
      ]"
      aria-hidden="true"
    >
      <svg
        v-if="node.inf"
        class="absolute inset-0 size-full"
        viewBox="0 0 46 30"
        preserveAspectRatio="none"
      ><path
        d="M0 0L46 30M46 0L0 30"
        stroke="currentColor"
        stroke-width="1.6"
        fill="none"
      /></svg>
      <template v-if="node.adm && !node.insignia">ADM</template>
      <img
        v-if="node.insignia"
        class="relative object-contain"
        :class="compact ? 'h-3 w-7' : 'h-4.25 w-10'"
        :src="node.insignia"
        alt=""
        width="40"
        height="17"
      >
      <span
        v-if="node.ech"
        class="absolute inset-x-0 text-center font-mono font-normal tracking-[2px] text-ink"
        :class="compact ? '-top-3.5 text-[10px]' : '-top-4 text-[12px]'"
      >{{ node.ech }}</span>
    </span>
    <span class="flex min-w-0 flex-col">
      <NuxtLink
        v-if="node.to"
        :to="node.to"
        :title="node.rankName || undefined"
        class="font-semibold leading-tight text-ink no-underline hover:underline"
        :class="big ? 'font-display text-[24px]' : compact ? 'text-[12.5px]' : 'text-[13.5px]'"
      >{{ node.l1 }}</NuxtLink>
      <span
        v-else
        class="font-semibold leading-tight text-ink"
        :class="[big ? 'font-display text-[24px]' : compact ? 'text-[12.5px]' : 'text-[13.5px]', node.vac && 'text-[#80D8F8]']"
      >{{ node.l1 }}</span>
      <span
        v-if="node.l2 || node.people?.length"
        class="leading-snug text-ink-muted"
        :class="compact ? 'text-[11.5px]' : 'text-[12.5px]'"
      ><template
        v-for="(p, i) in node.people"
        :key="p.id"
      ><template v-if="i">, </template><NuxtLink
        :to="`/portal/mitglieder/${p.id}`"
        :title="p.rank || undefined"
        class="whitespace-nowrap text-ink-soft no-underline hover:text-ink hover:underline"
      >{{ p.label }}</NuxtLink></template><template v-if="node.people?.length && node.l2"> · </template><span :class="node.warn && 'text-[#80D8F8]'">{{ node.l2 }}</span></span>
    </span>
  </div>
</template>

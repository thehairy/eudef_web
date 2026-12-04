<script setup lang="ts">
/* Knoten im Organigramm wie in der Demo (nt-node): NATO-Symbol bzw. Rangabzeichen, zwei Zeilen Text */
export interface OrgNodeView {
  key: string
  /** Stab/Verwaltung: „ADM“ im Symbol */
  adm: boolean
  /** Infanterie: Kreuz im Symbol */
  inf: boolean
  vac: boolean
  insignia: string | null
  rankName: string
  ech: string
  l1: string
  l2: string
  to: string | null
  kids: OrgNodeView[]
}
defineProps<{ node: OrgNodeView, rev?: boolean }>()
</script>

<template>
  <div
    class="nt-node"
    :class="rev && 'nt-node--rev'"
  >
    <span
      :class="['nt-sym', node.vac && 'nt-sym--vac', node.insignia && 'nt-sym--rk']"
      aria-hidden="true"
    >
      <svg
        v-if="node.inf"
        viewBox="0 0 46 30"
        preserveAspectRatio="none"
        aria-hidden="true"
      ><path
        d="M0 0L46 30M46 0L0 30"
        stroke="#0B0D10"
        stroke-width="1.6"
        fill="none"
      /></svg>
      <template v-if="node.adm && !node.insignia">ADM</template>
      <img
        v-if="node.insignia"
        :src="node.insignia"
        :alt="`Rangabzeichen ${node.rankName}`"
        :title="`Rangabzeichen ${node.rankName}`"
        width="40"
        height="17"
        style="position: relative; width: 40px; height: 17px; object-fit: contain"
      >
      <span
        v-if="node.ech"
        class="nt-ech"
      >{{ node.ech }}</span>
    </span>
    <span class="nt-tx">
      <NuxtLink
        v-if="node.to"
        :to="node.to"
        class="nt-l1 nt-btn"
        style="text-decoration: none"
      >{{ node.l1 }}</NuxtLink>
      <span
        v-else
        class="nt-l1"
      >{{ node.l1 }}</span>
      <span class="nt-l2">{{ node.l2 }}</span>
    </span>
  </div>
</template>

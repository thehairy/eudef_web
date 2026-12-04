<script setup lang="ts">
/* Posten im Organigramm: Titel, Soll und Inhaber; vakant = gestrichelt (MG-14) */
defineProps<{ item: { post: string, title: string, target: number, vacant: boolean, holders: { id: number, callsign: string, rank: { abbr: string, name: string } | null }[] } }>()
</script>

<template>
  <div
    class="flex min-w-[170px] flex-col gap-1 rounded-md border px-3 py-2"
    :class="item.vacant ? 'border-dashed border-line-strong text-ink-dim' : 'border-line bg-surface-100'"
    :data-vacant="item.vacant || undefined"
    data-testid="org-slot"
  >
    <p class="type-tag flex justify-between gap-2 text-ink-muted">
      <span :title="item.post">{{ item.title }}</span>
      <span
        v-if="item.target"
        class="type-data"
      >{{ item.holders.length }}/{{ item.target }}</span>
    </p>
    <NuxtLink
      v-for="h in item.holders"
      :key="h.id"
      :to="`/portal/mitglieder/${h.id}`"
      class="type-body-s text-ink hover:text-accent-text"
    >
      <span
        v-if="h.rank?.abbr"
        class="type-data text-ink-dim"
      >{{ h.rank.abbr }} </span>{{ h.callsign }}
    </NuxtLink>
    <p
      v-if="!item.holders.length"
      class="type-body-s italic"
    >
      vakant
    </p>
  </div>
</template>

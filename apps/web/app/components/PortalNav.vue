<script setup lang="ts">
import { PORTAL_NAV, visibleNav } from '~/utils/navigation'

const props = defineProps<{
  callsign: string
  rank: string
  permissions: string[]
  isSuperuser: boolean
}>()

const route = useRoute()
const items = computed(() =>
  visibleNav(PORTAL_NAV, key => props.permissions.includes(key), props.isSuperuser),
)

function isActive(to: string) {
  return to === '/portal' ? route.path === '/portal' : route.path.startsWith(to)
}
</script>

<template>
  <nav
    aria-label="Portal"
    class="flex h-full flex-col gap-1 p-4"
  >
    <NuxtLink
      to="/portal"
      class="mb-6 flex items-center gap-3"
    >
      <img
        src="/img/logo/eudef-emblem-hd.webp"
        alt=""
        width="44"
        height="44"
      >
      <span class="flex flex-col">
        <span class="font-display text-[22px] font-bold leading-none tracking-[0.08em]">EUDEF</span>
        <span class="type-tag text-ink-dim">EUROPEAN DEFENCE FORCE</span>
      </span>
    </NuxtLink>

    <NuxtLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      :aria-current="isActive(item.to) ? 'page' : undefined"
      class="relative flex items-center gap-3 rounded-md border border-transparent px-3 text-ink-soft hover:bg-surface-200"
      :class="[
        item.sub ? 'ml-[22px] h-10 text-[13px]' : 'h-11 type-body-s',
        isActive(item.to) && 'border-line-strong bg-surface-300 text-ink before:absolute before:inset-y-1 before:left-0 before:w-[3px] before:bg-accent',
      ]"
    >
      <span
        class="type-data w-9 shrink-0"
        :class="isActive(item.to) ? 'text-ink-muted' : 'text-ink-dim'"
      >{{ item.no }}</span>
      <span>{{ item.label }}</span>
    </NuxtLink>

    <div class="mt-auto border-t border-line pt-4">
      <p class="type-label text-ink-dim">
        EINGELOGGT ALS
      </p>
      <p class="mt-1 font-display text-xl font-bold text-accent-text">
        {{ callsign }}
      </p>
      <p class="type-caption text-ink-muted">
        {{ rank }}
      </p>
    </div>
  </nav>
</template>

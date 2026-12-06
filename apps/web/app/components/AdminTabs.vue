<script setup lang="ts">
/**
 * Reiter eines Bereichs im Adminpanel (Missionen, Personal, Verbindungen, Portal & Rechte).
 * Jede Seite behält ihre eigene Adresse; die Reiter sind Links, damit Neuladen und Lesezeichen funktionieren.
 * Optik wie EuTabs (Unterstrich-Reiter, aktiver Reiter mit 2px accent-Linie).
 */
import { type AdminGroupKey, adminAreas, type PermissionKey } from '@eudef/domain'

const props = defineProps<{ group: AdminGroupKey, current: string }>()
const { me } = useAuth()
const member = computed(() => (me.value && 'member' in me.value ? me.value.member : null))
const tabs = computed(() => {
  const m = member.value
  return m ? adminAreas(m.permissions as PermissionKey[], m.isSuperuser, props.group) : []
})
/* Zähler neuer Wünsche: derselbe Stand wie in der Navigation */
const wishCount = useState('portal-wish-count', () => 0)
</script>

<template>
  <nav
    v-if="tabs.length > 1"
    aria-label="Adminpanel-Reiter"
    class="flex flex-wrap"
    data-testid="admin-tabs"
  >
    <NuxtLink
      v-for="t in tabs"
      :key="t.key"
      :to="`/portal/admin/${t.key}`"
      :aria-current="t.key === current ? 'page' : undefined"
      :data-testid="`admin-tab-${t.key}`"
      class="-mb-px flex min-h-12 items-center gap-2 border-0 border-b-2 border-transparent px-3 sm:px-4.5 text-[14px] font-semibold text-ink-muted no-underline hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-ink"
    >
      {{ t.label }}
      <span
        v-if="t.key === 'wuensche' && wishCount > 0"
        class="min-w-5 rounded-full bg-accent px-1.5 text-center font-mono text-[10px] leading-4.5 font-semibold text-on-accent"
        :aria-label="`${wishCount} neu`"
        data-testid="admin-tab-count"
      >{{ wishCount > 99 ? '99+' : wishCount }}</span>
    </NuxtLink>
  </nav>
</template>

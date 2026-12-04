<script setup lang="ts">
import type { Me } from '~/composables/useAuth'
import { PORTAL_NAV, visibleNav } from '~/utils/navigation'

const props = defineProps<{ me: Exclude<Me, { state: 'anonymous' }> }>()
const { logout } = useAuth()
const NuxtLink = resolveComponent('NuxtLink')

const route = useRoute()
const member = computed(() => props.me.member)
const isMember = computed(() => props.me.state === 'member')
const hasAccount = computed(() => props.me.state === 'member' || props.me.state === 'discharged')

/* Volle Navigation nur für Freigeschaltete; nicht Freigeschaltete sehen nur ihr Profil, Entlassene nichts. */
const items = computed(() => {
  if (isMember.value && member.value) {
    const perms = member.value.permissions as string[]
    return visibleNav(PORTAL_NAV, key => perms.includes(key), member.value.isSuperuser)
  }
  if (props.me.state === 'discharged') return []
  return [{ no: '04', label: 'Mein Profil', to: '/portal/freischaltung' }]
})

const name = computed(() => member.value?.callsign ?? props.me.discord.name)
const subline = computed(() => {
  if (props.me.state === 'discharged') return 'Zugang gesperrt'
  if (!isMember.value) return 'Nicht freigeschaltet'
  const m = member.value
  return [m?.rank, m?.posts[0]].filter(Boolean).join(' · ')
})

function isActive(to: string) {
  if (to === '/portal') return route.path === '/portal'
  // „Adminpanel“ ist nur bei 06 Rechte markiert; die Unterpunkte haben eigene Einträge
  if (to === '/portal/admin') return route.path === '/portal/admin' || route.path.startsWith('/portal/admin/rechte')
  return route.path.startsWith(to)
}
</script>

<template>
  <nav
    aria-label="Portal"
    class="flex h-full flex-col gap-1 p-4"
  >
    <NuxtLink
      :to="isMember ? '/portal' : '/'"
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
        <span class="type-tag text-ink-dim">EINSATZPORTAL</span>
      </span>
    </NuxtLink>

    <NuxtLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      :aria-current="isActive(item.to) ? 'page' : undefined"
      class="relative flex items-center gap-3 rounded-md border border-transparent px-3 text-ink-soft hover:bg-surface-200"
      :class="[
        'sub' in item && item.sub ? 'ml-[22px] h-10 text-[13px]' : 'h-11 type-body-s',
        isActive(item.to) && 'border-line-strong bg-surface-300 text-ink before:absolute before:inset-y-1 before:left-0 before:w-[3px] before:bg-accent',
      ]"
    >
      <span
        class="type-data w-9 shrink-0"
        :class="isActive(item.to) ? 'text-ink-muted' : 'text-ink-dim'"
      >{{ item.no }}</span>
      <span>{{ item.label }}</span>
    </NuxtLink>

    <div class="mt-auto flex flex-col gap-2 border-t border-line pt-4">
      <component
        :is="hasAccount ? NuxtLink : 'div'"
        :to="hasAccount ? '/portal/konto' : undefined"
        :aria-current="hasAccount && route.path === '/portal/konto' ? 'page' : undefined"
        :title="hasAccount ? 'Konto & Datenschutz' : undefined"
        class="block rounded-md border border-transparent p-2 -m-2"
        :class="hasAccount && 'hover:border-line hover:bg-surface-200'"
        data-testid="logged-in-as"
      >
        <p class="type-label text-ink-dim">
          EINGELOGGT ALS
        </p>
        <p class="mt-1 font-display text-xl font-bold text-accent-text">
          {{ name }}
        </p>
        <p class="type-caption text-ink-muted">
          {{ subline }}
        </p>
        <p
          v-if="member?.orgUnit && isMember"
          class="type-caption text-ink-dim"
        >
          {{ member.orgUnit }}
        </p>
      </component>
      <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <NuxtLink
          v-if="hasAccount"
          to="/portal/konto"
          class="type-body-s text-ink-soft hover:text-ink"
        >
          Konto &amp; Datenschutz
        </NuxtLink>
        <button
          type="button"
          class="type-body-s text-ink-soft hover:text-ink"
          @click="logout"
        >
          Abmelden
        </button>
      </div>
      <NuxtLink
        to="/"
        class="type-body-s text-ink-dim hover:text-ink"
      >
        ← Zur öffentlichen Seite
      </NuxtLink>
    </div>
  </nav>
</template>

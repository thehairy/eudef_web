<script setup lang="ts">
import type { Me } from '~/composables/useAuth'
import { PORTAL_NAV, visibleNav } from '~/utils/navigation'

/* Sidebar wie in der Demo (Panel.dc.html): Logo, Navigation, Karte „Eingeloggt als“, Link zur öffentlichen Seite. */
const props = defineProps<{ me: Exclude<Me, { state: 'anonymous' }> }>()
const { logout } = useAuth()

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
const locked = computed(() => props.me.state === 'discharged')

function isActive(to: string) {
  if (to === '/portal') return route.path === '/portal'
  // „Adminpanel“ ist wie in der Demo nur bei 06 Rechte markiert; die Unterpunkte haben eigene Einträge
  if (to === '/portal/admin') return route.path === '/portal/admin' || route.path.startsWith('/portal/admin/rechte')
  // 07 Changelog nicht zusätzlich markieren, wenn 07.1 GitHub-Changelog offen ist
  if (to === '/portal/changelog') return route.path.replace(/\/+$/, '') === '/portal/changelog'
  return route.path.startsWith(to)
}
</script>

<template>
  <NuxtLink
    class="flex items-center gap-3 no-underline text-ink"
    :to="isMember ? '/portal' : '/'"
  >
    <img
      class="block w-11 h-11"
      src="/img/logo/eudef-emblem-hd.webp"
      alt=""
      width="44"
      height="44"
    >
    <span
      class="flex flex-col leading-[1.1]"
    >
      <span class="font-display font-bold text-[22px] tracking-[0.08em]">EUDEF</span>
      <span
        class="font-mono text-ink-muted text-[11px] tracking-[0.08em]"
      >EINSATZPORTAL</span>
    </span>
  </NuxtLink>

  <nav
    v-if="items.length"
    aria-label="Portal-Navigation"
    class="flex flex-col gap-1"
  >
    <EuNavItem
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      :no="item.no"
      :label="item.label"
      :sub="item.sub"
      :active="isActive(item.to)"
    />
  </nav>

  <div
    class="flex flex-col gap-3 mt-auto"
  >
    <EuCard
      as="div"
      class="p-3.5"

      data-testid="logged-in-as"
    >
      <EuLabel
        as="p"
        class="m-0"
      >
        EINGELOGGT ALS
      </EuLabel>
      <p class="mx-0 mt-1.5 mb-0 font-display font-bold text-[22px] leading-[1.1]">
        {{ name }}
      </p>
      <template v-if="isMember && member">
        <p
          class="text-ink-muted text-[13px] mx-0 mt-0.5 mb-0"
        >
          {{ [member.rank, member.posts[0]].filter(Boolean).join(' · ') }}
        </p>
        <p
          class="text-ink-muted text-[13px] mx-0 mt-0.5 mb-0"
        >
          {{ member.orgUnit ?? 'Ohne Zuordnung' }}
        </p>
      </template>
      <p
        v-else-if="!locked"
        class="text-ink-muted text-[13px] mx-0 mt-0.5 mb-0"
      >
        Nicht freigeschaltet
      </p>
      <EuChip
        v-if="locked"
        variant="danger"
        class="mt-2 border-danger bg-transparent"
      >
        ZUGANG GESPERRT
      </EuChip>
      <div>
        <EuButton
          v-if="hasAccount"
          to="/portal/konto"
          size="s"
          class="mr-1.5 mt-3 border-line-strong"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          ><circle
            cx="12"
            cy="8"
            r="4"
          /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>Konto &amp; Datenschutz
        </EuButton>
        <EuButton
          size="s"
          class="mt-3 border-line-strong"
          @click="logout"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          ><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>Abmelden
        </EuButton>
      </div>
    </EuCard>
    <NuxtLink
      class="text-[13px] no-underline py-2 px-0.5"
      to="/"
    >
      ← Zur öffentlichen Seite
    </NuxtLink>
  </div>
</template>

<script setup lang="ts">
import type { Me } from '~/composables/useAuth'
import { adminGroupOf, DB_QUOTA_WARN } from '@eudef/domain'
import { arrangePortalNav, DEV_NAV, PORTAL_NAV, groupNav, visibleNav } from '~/utils/navigation'

/*
 * Sidebar wie in der Demo (Panel.dc.html): Logo, Navigation, Karte „Eingeloggt als“, Link zur öffentlichen Seite.
 * Im Entwicklerportal (/entwickler, nur Superuser) eigene Navigation, Untertitel ENTWICKLERPORTAL in Gelb,
 * Rückweg ins Einsatzportal und ein Hinweis, dass alles dort auf das Live-Portal wirkt.
 */
const props = defineProps<{ me: Exclude<Me, { state: 'anonymous' }> }>()
const { logout } = useAuth()

const route = useRoute()
const member = computed(() => props.me.member)
const isMember = computed(() => props.me.state === 'member')
const hasAccount = computed(() => props.me.state === 'member' || props.me.state === 'discharged')
const dev = computed(() => route.path === '/entwickler' || route.path.startsWith('/entwickler/'))
/* 08 Als Mitglied ansehen: Karte zeigt das Mitglied, „Abmelden“ wird „Ansicht beenden“; im Entwicklerportal nur 08 */
const { viewAs, end: endViewAs } = useViewAs()

/* Volle Navigation nur für Freigeschaltete; nicht Freigeschaltete sehen nur ihr Profil, Entlassene nichts. */
const items = computed(() => {
  if (dev.value) return viewAs.value ? DEV_NAV.filter(i => i.to === '/entwickler/ansicht') : DEV_NAV
  if (isMember.value && member.value) {
    const perms = member.value.permissions as string[]
    const on = 'features' in props.me ? props.me.features?.on ?? [] : []
    const nav = 'nav' in props.me ? props.me.nav : null
    return visibleNav(arrangePortalNav(PORTAL_NAV, nav), key => perms.includes(key), member.value.isSuperuser, key => (on as string[]).includes(key))
  }
  if (props.me.state === 'discharged') return []
  return [{ no: '04', label: 'Mein Profil', to: '/portal/freischaltung' }]
})

/* Einklappbare Gruppen (06 Adminpanel): standardmäßig zu, offen solange man sich darin bewegt.
   Der Zustand gilt für die Sitzung im Tab (useState), nach dem Neuladen wieder eingeklappt. */
const groups = computed(() => groupNav(items.value))
const openGroups = useState<string[]>('portal-nav-open', () => [])
function inGroup(to: string) {
  return route.path === to || route.path.startsWith(`${to}/`)
}
function isOpen(to: string) {
  return openGroups.value.includes(to)
}
function toggle(to: string) {
  openGroups.value = isOpen(to) ? openGroups.value.filter(t => t !== to) : [...openGroups.value, to]
}
watch(() => route.path, () => {
  for (const g of groups.value) {
    if (g.children.length && inGroup(g.item.to) && !isOpen(g.item.to)) openGroups.value = [...openGroups.value, g.item.to]
  }
}, { immediate: true })

/* Zähler neuer Tickets (Entwicklerportal › 09 Tickets, nur Superuser); beim Seitenwechsel aufgefrischt */
const TICKETS_TO = '/entwickler/tickets'
const wishCount = useState('portal-wish-count', () => 0)
async function loadWishCount() {
  if (!isMember.value || !member.value?.isSuperuser) return
  try {
    wishCount.value = (await $fetch<{ new: number }>('/api/admin/wishes/count')).new
  }
  catch {
    // Zähler ist nur ein Hinweis
  }
}
onMounted(loadWishCount)
watch(() => route.path, () => void loadWishCount())
/* Entwicklerportal: Zähler aus dem Kurzstand (02 Deploy: wartende PRs, „!“ wenn ein Deploy hängt oder scheitert;
   05 Fehlerprotokoll: offene Fehlergruppen) */
const { data: devStatus, refresh: refreshDevStatus } = useDevStatus()
watch(() => route.path, () => {
  if (dev.value) void refreshDevStatus()
})
function devCount(to: string): { count: number | string, tone: 'warn' | 'danger' | 'accent' } | null {
  if (to === TICKETS_TO) return wishCount.value ? { count: wishCount.value, tone: 'accent' } : null
  // 04 Jobs: scheiternde Jobs, „!“ wenn der Takt nicht läuft
  const j = devStatus.value?.jobs
  if (to === '/entwickler/jobs') return j?.failing ? { count: j.failing, tone: 'danger' } : j?.tick === 'late' ? { count: '!', tone: 'danger' } : null
  if (to === '/entwickler/fehler') {
    const open = devStatus.value?.errors?.open ?? 0
    return open ? { count: open, tone: 'danger' } : null
  }
  // 06 Datenbank: „!“ bei fehlenden Migrationen (rot) oder ab 80 % des Kontingents (gelb)
  const db = devStatus.value?.db
  if (to === '/entwickler/datenbank' && db) {
    if (!db.migrationsOk) return { count: '!', tone: 'danger' }
    if (db.share !== null && db.share >= DB_QUOTA_WARN) return { count: '!', tone: 'warn' }
    return null
  }
  const d = devStatus.value?.deploy
  if (!d || to !== '/entwickler/deploy') return null
  if (d.scene === 'stuck' || d.scene === 'failed') return { count: '!', tone: 'danger' }
  if ((d.scene === 'waiting' || d.scene === 'pr') && d.waiting) return { count: d.waiting, tone: 'warn' }
  return null
}
function countOf(to: string) {
  return dev.value ? devCount(to)?.count ?? 0 : 0
}
function toneOf(to: string) {
  return dev.value ? devCount(to)?.tone ?? 'accent' : 'accent'
}

/* Hauptpunkt, dessen Unterpunkt gerade offen ist (Kennziffer in Akzentfarbe) */
function inSection(to: string) {
  const list = items.value
  const i = list.findIndex(x => x.to === to && !x.sub)
  if (i < 0 || isActive(to)) return false
  for (let j = i + 1; j < list.length && list[j]!.sub; j++) {
    if (isActive(list[j]!.to)) return true
  }
  return false
}

/*
 * Zielmarke (BUG-33, Variante C2 „Gleiten“): eine Marke aus vier HUD-Ecken liegt über dem aktiven Punkt, folgt grau der
 * Maus bzw. dem Tastaturfokus und gleitet zurück, sobald die Leiste verlassen wird. Mit „weniger Bewegung“ springt sie nur.
 */
const navEl = ref<HTMLElement>()
const mark = ref<HTMLElement>()
function aim(el: HTMLElement | null | undefined, hover: boolean, instant = false) {
  const nav = navEl.value
  const m = mark.value
  if (!nav || !m) return
  if (!el || !el.offsetParent) {
    m.classList.remove('is-on')
    return
  }
  const nr = nav.getBoundingClientRect()
  const r = el.getBoundingClientRect()
  if (instant || !m.classList.contains('is-on')) m.classList.add('no-anim')
  m.style.transform = `translate(${r.left - nr.left}px, ${r.top - nr.top}px)`
  m.style.width = `${r.width}px`
  m.style.height = `${r.height}px`
  m.classList.toggle('is-hover', hover)
  m.classList.add('is-on')
  if (m.classList.contains('no-anim')) {
    void m.offsetWidth
    m.classList.remove('no-anim')
  }
}
function aimActive(instant = false) {
  aim(navEl.value?.querySelector<HTMLElement>('a[aria-current="page"]'), false, instant)
}
function onOver(e: Event) {
  const a = (e.target as HTMLElement).closest<HTMLElement>('a')
  if (a && navEl.value?.contains(a)) aim(a, a.getAttribute('aria-current') !== 'page')
}
function onOut(e: FocusEvent) {
  if (!navEl.value?.contains(e.relatedTarget as Node | null)) aimActive()
}
watch([() => route.path, openGroups, items], () => nextTick(() => aimActive()), { deep: true })
let resize: ResizeObserver | undefined
onMounted(() => {
  aimActive(true)
  resize = new ResizeObserver(() => aimActive(true))
  if (navEl.value) resize.observe(navEl.value)
  void document.fonts?.ready.then(() => aimActive(true))
})
onBeforeUnmount(() => resize?.disconnect())

const name = computed(() => member.value?.callsign ?? props.me.discord.name)
const locked = computed(() => props.me.state === 'discharged')

function isActive(to: string) {
  if (to === '/portal' || to === '/entwickler') return route.path.replace(/\/+$/, '') === to
  // „Adminpanel“ selbst ist nicht markiert, sobald ein Bereich offen ist; der Bereich ist es für alle seine Reiter
  if (to === '/portal/admin') return route.path.replace(/\/+$/, '') === '/portal/admin'
  if (to.startsWith('/portal/admin/')) {
    const seg = route.path.split('/')[3] ?? ''
    return to === `/portal/admin/${adminGroupOf(seg) ?? seg}`
  }
  // 07 Changelog nicht zusätzlich markieren, wenn 07.1 Redaktion offen ist
  if (to === '/portal/changelog') return route.path.replace(/\/+$/, '') === '/portal/changelog'
  return route.path.startsWith(to)
}
</script>

<template>
  <NuxtLink
    class="flex items-center gap-3 no-underline text-ink max-[899px]:hidden"
    :to="dev ? '/entwickler' : isMember ? '/portal' : '/'"
  >
    <img
      class="block w-11 h-11"
      src="/img/logo/eudef-emblem-hd.webp"
      alt="EUDEF-Emblem"
      width="44"
      height="44"
    >
    <span
      class="flex flex-col leading-[1.1]"
    >
      <span class="font-display font-bold text-[22px] tracking-[0.08em]">EUDEF</span>
      <span
        class="font-mono text-[11px] tracking-[0.08em]"
        :class="dev ? 'text-warn-text' : 'text-ink-muted'"
        data-testid="portal-subtitle"
      >{{ dev ? 'ENTWICKLERPORTAL' : 'EINSATZPORTAL' }}</span>
    </span>
  </NuxtLink>

  <nav
    v-if="items.length"
    ref="navEl"
    :aria-label="dev ? 'Entwicklerportal-Navigation' : 'Portal-Navigation'"
    class="relative flex flex-col gap-0.5"
    @mouseover="onOver"
    @mouseleave="aimActive()"
    @focusin="onOver"
    @focusout="onOut"
  >
    <template
      v-for="group in groups"
      :key="group.item.to"
    >
      <EuNavItem
        v-if="!group.children.length"
        :to="group.item.to"
        :no="group.item.no"
        :label="group.item.label"
        :sub="group.item.sub"
        :active="isActive(group.item.to)"
        :section="inSection(group.item.to)"
        :count="countOf(group.item.to)"
        :tone="toneOf(group.item.to)"
      />
      <template v-else>
        <div class="flex items-center gap-1">
          <EuNavItem
            class="flex-1"
            :to="group.item.to"
            :no="group.item.no"
            :label="group.item.label"
            :active="isActive(group.item.to)"
            :section="group.children.some(c => isActive(c.to))"
            :count="isOpen(group.item.to) ? 0 : countOf(group.item.to)"
          />
          <button
            type="button"
            class="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md border border-transparent bg-transparent text-ink-muted hover:border-line hover:bg-surface-200 hover:text-ink"
            :aria-expanded="isOpen(group.item.to)"
            :aria-controls="`nav-group-${group.item.no}`"
            :aria-label="`${group.item.label}: Unterpunkte ${isOpen(group.item.to) ? 'einklappen' : 'ausklappen'}`"
            :data-testid="`nav-toggle-${group.item.no}`"
            @click="toggle(group.item.to)"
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
              class="transition-transform duration-150"
              :class="isOpen(group.item.to) ? 'rotate-180' : ''"
            ><path d="M6 9l6 6 6-6" /></svg>
          </button>
        </div>
        <div
          v-show="isOpen(group.item.to)"
          :id="`nav-group-${group.item.no}`"
          class="flex flex-col gap-0.5"
        >
          <EuNavItem
            v-for="item in group.children"
            :key="item.to"
            :to="item.to"
            :no="item.no"
            :label="item.label"
            :sub="item.sub"
            :active="isActive(item.to)"
            :count="countOf(item.to)"
          />
        </div>
      </template>
    </template>
    <template v-if="dev">
      <div class="mx-1 my-2.5 h-px bg-line" />
      <EuNavItem
        to="/portal"
        no-icon="arrow-left"
        label="Zum Einsatzportal"
        data-testid="dev-back"
      />
    </template>
    <div
      ref="mark"
      class="eu-nav-mark"
      aria-hidden="true"
      data-testid="nav-mark"
    />
  </nav>

  <div
    class="flex flex-col gap-3 mt-auto"
  >
    <EuCard
      as="div"
      class="p-3.5"
      :class="viewAs ? 'border-[1.5px] border-dashed border-warn' : ''"
      data-testid="logged-in-as"
    >
      <EuLabel
        as="p"
        class="m-0"
        :class="viewAs ? 'text-warn-text' : ''"
      >
        {{ viewAs ? 'ANSICHT ALS' : 'EINGELOGGT ALS' }}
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
          v-if="viewAs"
          size="s"
          class="mt-3 border-warn text-warn-text"
          data-testid="view-as-end-side"
          @click="endViewAs()"
        >
          Ansicht beenden
        </EuButton>
        <EuButton
          v-else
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
      <p
        v-if="viewAs"
        class="mx-0 mt-2.5 mb-0 border-l-2 border-warn pl-2 text-[12px] leading-[1.45] text-ink-muted"
      >
        Du bist <b class="text-ink">{{ viewAs.viewer }}</b>. Nichts wird gespeichert, nichts als gelesen markiert.
      </p>
      <p
        v-else-if="dev"
        class="mx-0 mt-2.5 mb-0 border-l-2 border-warn pl-2 text-[12px] leading-[1.45] text-ink-muted"
      >
        Nur Superuser. Alles hier wirkt auf das <b class="text-ink">Live-Portal</b>.
      </p>
    </EuCard>
    <NuxtLink
      v-if="!dev"
      class="text-[13px] no-underline py-2 px-0.5"
      to="/"
    >
      <EuGlyph name="arrow-left" /> Zur öffentlichen Seite
    </NuxtLink>
  </div>
</template>

<style scoped>
/* Zielmarke: vier Ecken in Akzentfarbe (grau beim Überfahren), Eckenlänge --eu-mark-s gleitet mit */
@property --eu-mark-s {
  syntax: '<length>';
  inherits: true;
  initial-value: 9px;
}
.eu-nav-mark {
  --k: var(--accent);
  --eu-mark-s: 9px;
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  pointer-events: none;
  opacity: 0;
  background:
    linear-gradient(var(--k), var(--k)) left top / var(--eu-mark-s) 2px no-repeat,
    linear-gradient(var(--k), var(--k)) left top / 2px var(--eu-mark-s) no-repeat,
    linear-gradient(var(--k), var(--k)) right top / var(--eu-mark-s) 2px no-repeat,
    linear-gradient(var(--k), var(--k)) right top / 2px var(--eu-mark-s) no-repeat,
    linear-gradient(var(--k), var(--k)) left bottom / var(--eu-mark-s) 2px no-repeat,
    linear-gradient(var(--k), var(--k)) left bottom / 2px var(--eu-mark-s) no-repeat,
    linear-gradient(var(--k), var(--k)) right bottom / var(--eu-mark-s) 2px no-repeat,
    linear-gradient(var(--k), var(--k)) right bottom / 2px var(--eu-mark-s) no-repeat;
  transition:
    transform 0.22s cubic-bezier(0.3, 0.85, 0.3, 1),
    width 0.22s cubic-bezier(0.3, 0.85, 0.3, 1),
    height 0.22s,
    --eu-mark-s 0.22s,
    opacity 0.15s;
  will-change: transform;
}
.eu-nav-mark.is-on {
  opacity: 1;
}
.eu-nav-mark.is-hover {
  --k: var(--ink-muted);
  --eu-mark-s: 6px;
}
.eu-nav-mark.no-anim {
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .eu-nav-mark {
    transition: none;
  }
}
</style>

<script setup lang="ts">
/*
 * Seitenkopf und Inhaltsbereich wie in der Demo: „EUDEF / PFAD“, Titel in Rajdhani, rechts der Countdown
 * zum nächsten veröffentlichten Einsatz („–“, solange keiner ansteht) und die Glocke des Benachrichtigungscenters
 * (nur für Freigeschaltete), davor der Knopf „Feedback“ zu Feedback & Wünschen (merkt sich die Seite, von der man kommt).
 * Unter 900px wandern Pfad, Titel, Feedback und Glocke per Teleport in die Kopfleiste des Layouts, der Countdown in den Streifen darunter.
 * Superuser sehen davor den Knopf „Entwickler“ ins Entwicklerportal (/entwickler); dort steht statt „Entwickler“
 * „Einsatzportal“ (zurück), Feedback bleibt (merkt sich die Entwicklerseite), der Pfad beginnt mit „ENTWICKLERPORTAL“
 * und statt des Countdowns steht der Deploy-Stand.
 * Feature-Schalter portal.mobilehead: Auf dem Handy bleibt in der Kopfleiste nur die Glocke; Status, Entwickler, Wunsch,
 * Feedback und Credits wandern als beschriftete Kacheln in den Schnellzugriff oben in der Navigation (#mobile-quick).
 */
import { ADMIN_GROUPS, adminGroupOf } from '@eudef/domain'

const props = defineProps<{ title: string, crumb?: string, maxWidth?: number, noCountdown?: boolean }>()
const width = computed(() => `${props.maxWidth ?? 2560}px`)
const { short } = useNextMission()
const { me } = useAuth()
const isMember = computed(() => me.value?.state === 'member')
const wallOn = useFeature('portal.wunschwand')
/* Handy-Kopfleiste aufgeräumt (portal.mobilehead): Knöpfe als Kacheln in die Navigation statt in die volle Leiste */
const mobileHead = useFeature('portal.mobilehead')
const isSuperuser = computed(() => me.value?.state === 'member' && !!me.value.member?.isSuperuser)
/* Unter 900px wandern Feedback und Glocke in die Kopfleiste des Layouts (neben den Menüknopf) */
const narrow = ref(false)
let mq: MediaQueryList | null = null
const onMq = () => (narrow.value = !!mq?.matches)
onMounted(() => {
  mq = window.matchMedia('(max-width: 899px)')
  onMq()
  mq.addEventListener('change', onMq)
})
onBeforeUnmount(() => mq?.removeEventListener('change', onMq))
const quick = computed(() => narrow.value && mobileHead.value && isMember.value)
const route = useRoute()
const dev = computed(() => route.path === '/entwickler' || route.path.startsWith('/entwickler/'))
const hideCountdown = computed(() => props.noCountdown || dev.value)
const TILE = 'flex h-11 min-w-0 items-center gap-2.5 rounded-md border border-line-control bg-bg px-3 text-[13px] font-medium text-ink no-underline hover:border-accent hover:text-accent-text'
const BTN_BASE = 'inline-flex h-10 items-center gap-2 rounded-md border border-line-control bg-bg px-3 text-[13px] font-medium text-ink no-underline hover:border-accent hover:text-accent-text max-[899px]:w-10 max-[899px]:justify-center max-[899px]:px-0'
const BTN = computed(() => (quick.value ? TILE : BTN_BASE))
/* Beschriftung: im Schnellzugriff sichtbar, sonst auf dem Handy nur für Screenreader */
const LABEL = computed(() => (quick.value ? 'truncate' : 'max-[899px]:sr-only'))
/* Seiten des Adminpanels: Reiter ihres Bereichs unter dem Titel, Pfad „ADMINPANEL / BEREICH“ */
const adminPage = computed(() => (route.path.startsWith('/portal/admin/') ? route.path.split('/')[3] ?? '' : ''))
const adminGroup = computed(() => adminGroupOf(adminPage.value))
/* Entwicklerportal: statt Countdown der Deploy-Stand („LIVE #158 · 3 warten“), Klick → 02 Deploy */
const { data: devStatus } = useDevStatus()
/* Neue Tickets (Entwicklerportal › 09 Tickets) als Zahl am Knopf „Entwickler“; geladen von der Seitenleiste */
const ticketCount = useState('portal-wish-count', () => 0)
const devChip = computed(() => (dev.value ? devDeployChip(devStatus.value?.deploy ?? null) : null))
const DEV_DOT = { ok: 'bg-ok-text', run: 'bg-accent animate-pulse', warn: 'bg-warn', err: 'bg-danger-text', off: 'bg-ink-dim' } as const
const crumb = computed(() => {
  if (dev.value) return `Entwicklerportal / ${props.crumb ?? props.title}`.toUpperCase()
  if (props.crumb) return props.crumb.toUpperCase()
  const group = ADMIN_GROUPS.find(g => g.key === adminGroup.value)
  return (group ? `Adminpanel / ${group.label}` : props.title).toUpperCase()
})
</script>

<template>
  <div
    class="border-b border-line"
    :class="adminGroup ? '' : 'max-[899px]:hidden'"
  >
    <div
      class="flex flex-wrap items-center gap-3 py-4.5 px-8 box-border my-0 mx-auto justify-between max-[899px]:hidden"

      :style="{ maxWidth: width, margin: maxWidth ? '0' : '0 auto' }"
    >
      <div v-if="!narrow">
        <EuLabel
          as="p"
          class="m-0"
        >
          EUDEF / {{ crumb }}
        </EuLabel>
        <h1
          class="font-display font-bold uppercase mx-0 mt-0.5 mb-0 text-[32px] leading-[1.1] [overflow-wrap:anywhere] hyphens-auto"
        >
          {{ title }}
        </h1>
      </div>
      <div
        v-if="!hideCountdown || isMember"
        class="flex flex-wrap items-center gap-x-5 gap-y-2"
      >
        <div
          v-if="!hideCountdown && !narrow"
          class="font-mono text-ink-muted text-[12px] flex items-center gap-2.5"
        >
          <span>Nächster Einsatz in</span>
          <span
            class="text-accent-text font-medium"

            data-testid="countdown"
          >{{ short }}</span>
        </div>
        <NuxtLink
          v-if="devChip && !narrow"
          to="/entwickler/deploy"
          class="inline-flex items-center gap-2 rounded-xs border border-line-strong px-3 py-2.5 font-mono text-[12px] leading-none font-medium tracking-[0.03em] text-ink-muted no-underline hover:border-accent"
          title="Deploy-Stand"
          data-testid="dev-env"
        >
          <span
            class="size-2 shrink-0 rounded-full"
            :class="DEV_DOT[devChip.state]"
          />
          <span v-if="devChip.live">LIVE <b class="font-semibold text-ink">{{ devChip.live }}</b> ·</span>
          <span>{{ devChip.text }}</span>
        </NuxtLink>
        <div
          v-if="isMember"
          class="flex items-center gap-2"
        >
          <Teleport
            defer
            :to="quick ? '#mobile-quick' : '#mobile-actions'"
            :disabled="!narrow"
          >
            <StatusHeaderButton :tile="quick" />
            <NuxtLink
              v-if="isSuperuser && !dev"
              to="/entwickler"
              :class="BTN"
              class="relative outline-[1.5px] outline-offset-[3px] outline-accent outline-dashed"
              title="Entwicklerportal (nur Superuser)"
              data-testid="dev-button"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              ><path d="M16 18l6-6-6-6M8 6l-6 6 6 6" /></svg>
              <span :class="LABEL">Entwickler</span>
              <span
                v-if="ticketCount > 0"
                class="min-w-5 rounded-full bg-accent px-1.5 text-center font-mono text-[10px] leading-4.5 font-medium text-on-accent"
                :class="quick ? 'ml-auto' : 'max-[899px]:absolute max-[899px]:-top-2 max-[899px]:-right-2'"
                :aria-label="`${ticketCount} neue Tickets`"
                data-testid="dev-button-count"
              >{{ ticketCount > 99 ? '99+' : ticketCount }}</span>
            </NuxtLink>
            <NuxtLink
              v-if="dev"
              to="/portal"
              :class="BTN"
              title="Zurück ins Einsatzportal"
              data-testid="dev-portal-button"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              ><path d="M3 12l9-9 9 9" /><path d="M5 10v10h14V10" /></svg>
              <span :class="LABEL">Einsatzportal</span>
            </NuxtLink>
            <!-- Wunschwand (WUN-51); auf dem Handy ohne portal.mobilehead reichen Menü 09 und die Dashboard-Karte (Kopfleiste voll), mit Schalter steht er im Schnellzugriff -->
            <NuxtLink
              v-if="isMember && !dev && wallOn"
              :to="{ path: '/portal/wunschwand', query: { neu: '' } }"
              :class="[BTN, quick ? '' : 'max-[899px]:hidden']"
              title="Wunsch an EUDEF auf die Wunschwand schreiben"
              data-testid="clanwish-button"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              ><path d="M9 18h6M10 22h4" /><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" /></svg>
              <span :class="LABEL">Wunsch</span>
            </NuxtLink>
            <NuxtLink
              :to="{ path: '/portal/feedback', query: route.path === '/portal/feedback' ? {} : { von: route.fullPath } }"
              :class="BTN"
              title="Feedback oder Wunsch zum Portal einreichen"
              data-testid="feedback-button"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              ><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /><path d="M8 9h8M8 13h5" /></svg>
              <span :class="LABEL">Feedback</span>
            </NuxtLink>
            <CreditsBalance :tile="quick" />
          </Teleport>
          <Teleport
            defer
            to="#mobile-actions"
            :disabled="!narrow"
          >
            <NotificationBell />
          </Teleport>
        </div>
      </div>
    </div>
    <div
      v-if="adminGroup"
      class="px-4 sm:px-8 box-border"
      :style="{ maxWidth: width, margin: maxWidth ? '0' : '0 auto' }"
    >
      <AdminTabs
        :group="adminGroup"
        :current="adminPage"
      />
    </div>
  </div>
  <!-- Handy: Pfad und Titel in der Kopfleiste des Layouts, darunter ein Streifen mit dem Countdown -->
  <Teleport
    defer
    to="#mobile-title"
    :disabled="!narrow"
  >
    <template v-if="narrow">
      <p
        v-if="crumb !== title.toUpperCase() || !mobileHead"
        class="m-0 truncate font-mono text-[10px] tracking-[0.08em] text-ink-dim"
      >
        {{ crumb }}
      </p>
      <h1
        class="m-0 truncate font-display text-[21px] leading-[1.05] font-bold tracking-[0.02em] uppercase"
        :title="title"
      >
        {{ title }}
      </h1>
    </template>
  </Teleport>
  <Teleport
    defer
    to="#mobile-strip"
    :disabled="!narrow"
  >
    <div
      v-if="narrow && !hideCountdown"
      class="flex h-7.5 items-center justify-between gap-3 border-b border-line bg-bg px-3.5 font-mono text-[11px] text-ink-muted"
    >
      <span>Nächster Einsatz in</span>
      <span
        class="font-medium text-accent-text"
        data-testid="countdown"
      >{{ short }}</span>
    </div>
  </Teleport>
  <div
    class="px-4 pt-5 pb-12 sm:px-8 sm:pt-7 sm:pb-16 box-border w-full"

    :style="{ maxWidth: width, margin: maxWidth ? '0' : '0 auto' }"
  >
    <slot />
  </div>
</template>

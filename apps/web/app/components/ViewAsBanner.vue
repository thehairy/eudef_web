<script setup lang="ts">
import { viewAsMinutesLeft } from '@eudef/domain'

/*
 * Entwicklerportal › 08 Als Mitglied ansehen: festes Band oben auf jeder Seite, solange die Ansicht läuft, auch auf dem
 * Handy. Warnfarbe, Rufname, NUR LESEN, Restzeit und „Beenden“, damit man den Modus nie vergisst. Läuft die Zeit ab,
 * geht es zurück zu 08 (der Server hat die Ansicht dann schon selbst beendet). Das Band schiebt Seite, Kopfleiste und
 * Seitenleiste um seine Höhe nach unten (Stile unten, über html[data-viewas]).
 */
const { viewAs, end } = useViewAs()
const { me, ensure } = useAuth()
const now = ref(Date.now())
const left = computed(() => (viewAs.value ? viewAsMinutesLeft(viewAs.value.until, new Date(now.value)) : 0))
const ending = ref(false)

useHead({ htmlAttrs: { 'data-viewas': computed(() => (viewAs.value ? '' : undefined)) } })

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  // Öffentliche Seiten ohne eigenen Abruf (Impressum, Datenschutz): Stand trotzdem holen, damit das Band nie fehlt
  if (!me.value) void ensure().catch(() => null)
  timer = setInterval(() => {
    now.value = Date.now()
    if (viewAs.value && left.value <= 0) {
      clearInterval(timer)
      window.location.assign('/entwickler/ansicht?abgelaufen=1')
    }
  }, 5_000)
})
onBeforeUnmount(() => clearInterval(timer))

async function onEnd() {
  ending.value = true
  await end()
}
</script>

<template>
  <div
    v-if="viewAs"
    class="fixed inset-x-0 top-0 z-[200] h-(--va-h) bg-surface-100"
    role="region"
    aria-label="Ansicht als Mitglied"
    data-testid="view-as-banner"
  >
    <div class="flex h-full items-center gap-x-2 border-b-2 border-warn bg-warn-soft px-3 min-[600px]:gap-x-3 min-[900px]:px-4.5">
      <svg
        class="shrink-0 text-warn-text"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      ><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle
        cx="12"
        cy="12"
        r="3"
      /></svg>
      <p class="m-0 min-w-0 truncate text-[13px] text-ink min-[600px]:text-[14px]">
        <span class="max-[599px]:hidden">Du siehst das Portal als </span><span class="min-[600px]:hidden">Als </span><b
          class="font-display text-[17px] font-bold tracking-[0.02em] text-warn-text uppercase min-[600px]:text-[18px]"
          data-testid="view-as-callsign"
        >{{ viewAs.callsign }}</b>
      </p>
      <EuChip
        variant="pending"
        size="s"
        class="shrink-0"
      >
        Nur lesen
      </EuChip>
      <span
        class="shrink-0 font-mono text-[11px] whitespace-nowrap text-ink-muted"
        data-testid="view-as-left"
      ><span class="max-[599px]:hidden">noch </span>{{ left }} min</span>
      <span class="ml-auto flex shrink-0 items-center gap-2">
        <EuButton
          to="/portal"
          size="s"
          class="max-[899px]:hidden"
        >
          Dashboard
        </EuButton>
        <EuButton
          to="/portal/profil"
          size="s"
          class="max-[899px]:hidden"
        >
          Profil
        </EuButton>
        <EuButton
          size="s"
          class="border-warn bg-warn font-semibold text-bg-deep hover:brightness-110"
          :disabled="ending"
          data-testid="view-as-end"
          @click="onEnd"
        >
          Beenden
        </EuButton>
      </span>
    </div>
  </div>
</template>

<style>
/* Platz für das Band: Seite, Kopfleiste (Handy), Schublade und Seitenleiste rücken um seine Höhe nach unten */
html[data-viewas] {
  --va-h: 52px;
}
html[data-viewas] body {
  padding-top: var(--va-h);
}
html[data-viewas] [data-testid="mobile-head"] {
  top: var(--va-h);
}
@media (max-width: 899px) {
  html[data-viewas] #portal-side,
  html[data-viewas] [data-testid="menu-backdrop"] {
    top: calc(var(--va-h) + 60px);
  }
}
@media (min-width: 900px) {
  html[data-viewas] .eu-side {
    top: var(--va-h);
    height: calc(100vh - var(--va-h));
  }
}
</style>

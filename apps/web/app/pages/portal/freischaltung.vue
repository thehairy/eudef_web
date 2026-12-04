<script setup lang="ts">
/*
 * Profil „nicht freigeschaltet“, Markup aus EUDEF-Paket/1-Demo/Boards/Gast.dc.html.
 * Nie Inhalte von Mitgliedern andeuten: Der Bereich bleibt leer, bis er offen ist.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Mein Profil · EUDEF', robots: 'noindex' })

const { me, refresh } = useAuth()
const config = useRuntimeConfig()
const toast = useToast()

const state = computed(() => me.value?.state)
const discord = computed(() => (me.value && me.value.state !== 'anonymous' ? me.value.discord : null))
const claim = computed(() => (me.value && me.value.state !== 'anonymous' ? me.value.claim : null))
const linked = computed(() => state.value === 'locked')

const checking = ref(false)
const callsign = ref('')
const callsignError = ref('')
const sending = ref(false)

const checkedLabel = computed(() => {
  const at = discord.value?.checkedAt
  if (!at) return ''
  const when = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' }).format(new Date(at))
  return `${discord.value?.hasMemberRole ? 'Mitglieder-Rolle gefunden' : 'Noch keine Mitglieder-Rolle gefunden'} · geprüft ${when} Uhr`
})

/* „Freischaltung erneut prüfen“ (ZK-10): mit Bot direkt, sonst kurzer Umweg über Discord */
async function recheck() {
  checking.value = true
  try {
    const res = await $fetch('/api/auth/recheck', { method: 'POST' })
    if (res.relogin) {
      window.location.assign(res.relogin)
      return
    }
    const next = await refresh()
    if (next.state === 'member') await navigateTo('/portal')
  }
  catch {
    toast.add({ title: 'Discord ist gerade nicht erreichbar.', color: 'error' })
  }
  finally {
    checking.value = false
  }
}

async function requestClaim() {
  callsignError.value = ''
  const value = callsign.value.trim()
  if (!value) {
    callsignError.value = 'Bitte gib dein Callsign ein.'
    return
  }
  sending.value = true
  try {
    await $fetch('/api/auth/claim', { method: 'POST', body: { callsign: value } })
    callsign.value = ''
    await refresh()
  }
  finally {
    sending.value = false
  }
}

const stepRow = 'display: grid; grid-template-columns: 28px minmax(0, 1fr); padding: 12px 20px'
const steps = computed(() => [
  { title: 'Discord-Konto verbunden', text: 'Erledigt.', done: true },
  {
    title: 'Auf dem EUDEF-Discord',
    text: discord.value?.onServer ? 'Erledigt.' : 'Mit diesem Konto bist du noch nicht auf unserem Server.',
    done: !!discord.value?.onServer,
    join: !discord.value?.onServer,
  },
  { title: 'Kennenlernen & Techcheck', text: 'Auf Discord oder Fr/Sa von 16:30–18:00 Uhr auf dem TeamSpeak.', done: !!discord.value?.hasMemberRole },
  { title: 'Mitglieder-Rolle auf Discord', text: 'Danach ist das Portal für dich offen.', done: !!discord.value?.hasMemberRole },
])
</script>

<template>
  <PortalPage
    title="Dossier"
    crumb="MEIN PROFIL"
    :max-width="1200"
    no-countdown
  >
    <div class="flex flex-col gap-5">
      <!-- Kopf -->
      <section
        class="eu-card flex flex-wrap items-center gap-5 p-6"
      >
        <div
          aria-hidden="true"
          class="font-mono text-ink-dim text-[10px] flex items-center w-18 h-18 flex-none rounded-[50%] border border-dashed border-line-strong bg-bg justify-center"
        >
          AVATAR
        </div>
        <div
          class="flex flex-col gap-1.5 min-w-0"
        >
          <p class="pt-label text-ink-dim m-0">
            DISCORD-KONTO VERBUNDEN
          </p>
          <h2
            class="text-ink-muted m-0 font-display font-bold text-[40px] leading-[1]"
          >
            {{ discord?.name }}
          </h2>
          <span
            class="font-mono text-warn-text text-[11px] self-start tracking-[0.06em] py-0.5 px-1.75 rounded-xs border border-warn"
          >NICHT FREIGESCHALTET</span>
        </div>
      </section>

      <div
        class="flex flex-wrap gap-5 items-start"
      >
        <!-- Platzhalter -->
        <section
          class="flex gap-4 flex-[2_1_420px] min-w-0 py-10 px-8 border border-dashed border-line-strong rounded-md bg-surface-100 flex-col items-start"

          data-testid="locked-profile"
        >
          <svg
            width="40"
            height="40"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#9AA3B2"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          ><rect
            x="4"
            y="11"
            width="16"
            height="10"
            rx="1"
          /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          <h2
            class="pt-display m-0 text-[32px] leading-[1.05]"
          >
            Dein Profil ist noch nicht freigeschaltet
          </h2>
          <p
            class="text-ink-soft m-0 max-w-[560px]"
          >
            <template v-if="linked">
              Deine Personalakte ist mit diesem Discord-Konto verbunden. Missionen, Slots, die OrBat und deine Dienstakte siehst du,
              sobald du auf unserem Discord die Mitglieder-Rolle hast. Das Portal schaltet sich dann von selbst frei.
            </template>
            <template v-else>
              Du bist angemeldet und dein Profil ist angelegt. Missionen, Slots, die OrBat und deine Dienstakte siehst du, sobald du auf
              unserem Discord die Mitglieder-Rolle hast und die Verwaltung deine Personalakte mit diesem Konto verbunden hat.
            </template>
          </p>
          <div
            class="flex flex-wrap items-center gap-y-2.5 gap-x-4"
          >
            <button
              type="button"
              class="pt-control text-[14px] font-semibold min-h-11 py-0 px-4.5 bg-bg cursor-pointer"
              :disabled="checking"

              @click="recheck"
            >
              Freischaltung erneut prüfen
            </button>
            <span
              v-if="discord?.roleCheck"
              role="status"
              class="text-ink-muted text-[13px]"
            >{{ checkedLabel }}</span>
          </div>
        </section>

        <!-- So geht es weiter -->
        <section
          class="eu-card flex-[1_1_320px] min-w-0"
        >
          <div class="pt-card-head">
            <span class="pt-label text-ink-dim">SO GEHT ES WEITER</span>
          </div>
          <ol
            class="m-0 list-none py-1.5 px-0"
          >
            <li
              v-for="(st, i) in steps"
              :key="st.title"
              class="gap-3"
              :style="`${stepRow}${i ? '; border-top: 1px solid var(--surface-300)' : ''}`"
              :data-done="st.done ? 'true' : 'false'"
            >
              <span
                v-if="st.done"
                class="w-6 h-6 rounded-[50%] bg-accent-soft text-accent-text flex items-center justify-center"
              ><svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              ><path d="M20 6L9 17l-5-5" /></svg></span>
              <span
                v-else
                class="font-mono text-[12px] flex items-center"
                :class="st.join ? 'text-warn-text' : 'text-ink-muted'"
                :style="`width: 24px; height: 24px; box-sizing: border-box; border-radius: 50%; border: 1px solid ${st.join ? 'var(--warn)' : 'var(--line-strong)'}; justify-content: center`"
              >{{ i + 1 }}</span>
              <span
                class="flex flex-col gap-2 items-start"
              >
                <span><strong class="font-semibold">{{ st.title }}</strong><br><span class="text-ink-muted text-[13px]">{{ st.text }}</span></span>
                <a
                  v-if="st.join && config.public.discordInvite"
                  class="inline-flex items-center gap-2 min-h-9 py-0 px-3 rounded-sm bg-discord text-[#FFFFFF] text-[12px] font-semibold no-underline"
                  :href="config.public.discordInvite"
                  target="_blank"
                  rel="noopener noreferrer"
                ><img
                  class="block w-4.5 h-3.5"
                  src="/img/discord/discord-symbol-white.svg"
                  alt=""
                  width="18"
                  height="14"
                >Server beitreten</a>
              </span>
            </li>
          </ol>
        </section>
      </div>

      <!-- Schon Mitglied -->
      <section
        v-if="!linked"
        class="eu-card"
        data-testid="claim-box"
      >
        <div class="pt-card-head">
          <span class="pt-label text-ink-dim">SCHON BEI DER EUDEF?</span>
        </div>
        <div
          class="flex flex-col py-4.5 px-5 gap-3.5"
        >
          <p
            v-if="claim"
            role="status"
            class="text-ink-soft text-[14px] m-0"
          >
            <span
              class="font-mono text-warn-text text-[11px] tracking-[0.06em] py-0.5 px-1.75 mr-2 rounded-xs border border-warn"
            >ZUR BESTÄTIGUNG</span>Zuordnung zu „<strong class="text-ink">{{ claim.callsign }}</strong>“ angefragt. Die Verwaltung prüft sie; danach öffnet sich das Portal.
          </p>
          <p
            v-else
            class="text-ink-soft text-[14px] m-0"
          >
            Du hast schon eine Personalakte, aber sie wurde nicht gefunden? Dann ordnet die Verwaltung dein Discord-Konto zu.
          </p>
          <form
            class="flex flex-wrap gap-2.5 items-end"

            novalidate
            @submit.prevent="requestClaim"
          >
            <label
              class="text-ink-muted text-[13px] flex gap-1.5 flex-[0_1_320px] flex-col"
            >{{ claim ? 'Anderes Callsign' : 'Dein Callsign' }} *
              <input
                v-model="callsign"
                type="text"
                maxlength="64"
                placeholder="so wie es in der OrBat steht"
                class="pt-control text-[14px] box-border min-h-11 py-0 px-3 bg-bg font-sans"
              >
            </label>
            <button
              class="min-h-11 py-0 px-4.5 rounded-md border border-accent bg-accent text-bg text-[14px] font-semibold cursor-pointer"
              type="submit"
              :disabled="sending"
            >
              Zuordnung anfragen
            </button>
          </form>
          <p
            v-if="callsignError"
            role="alert"
            class="text-warn-text text-[13px] m-0"
          >
            {{ callsignError }}
          </p>
        </div>
      </section>
    </div>
  </PortalPage>
</template>

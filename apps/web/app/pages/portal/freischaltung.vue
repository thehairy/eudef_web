<script setup lang="ts">
/*
 * Profil „nicht freigeschaltet“, Markup aus EUDEF-Paket/1-Demo/Boards/Gast.dc.html.
 * Nie Inhalte von Mitgliedern andeuten: Der Bereich bleibt leer, bis er offen ist.
 */
import { fmtSlot } from '~/utils/format'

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

/* Gesprächstermin für Kennenlernen & Techcheck */
const { data: interview, refresh: refreshInterview } = await useFetch('/api/interviews/mine')
const interviewText = computed(() => {
  const r = interview.value?.request
  if (r?.active && r.status === 'scheduled' && r.scheduledAt) return `Dein Termin: ${fmtSlot(r.scheduledAt)} auf dem TeamSpeak.`
  if (r?.active) return 'Wunschtermine angefragt, ein Prüfer meldet sich.'
  return 'Wähle unten Wunschtermine, ein Prüfer bestätigt einen davon. Das Gespräch läuft auf dem TeamSpeak.'
})

const steps = computed(() => [
  { title: 'Discord-Konto verbunden', text: 'Erledigt.', done: true },
  {
    title: 'Auf dem EUDEF-Discord',
    text: discord.value?.onServer ? 'Erledigt.' : 'Mit diesem Konto bist du noch nicht auf unserem Server.',
    done: !!discord.value?.onServer,
    join: !discord.value?.onServer,
  },
  { title: 'Kennenlernen & Techcheck', text: interviewText.value, done: !!discord.value?.hasMemberRole },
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
      <EuCard
        class="flex flex-wrap items-center gap-5 p-6"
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
          <EuLabel
            as="p"
            class="m-0"
          >
            DISCORD-KONTO VERBUNDEN
          </EuLabel>
          <h2
            class="text-ink-muted m-0 font-display font-bold text-[40px] leading-[1]"
          >
            {{ discord?.name }}
          </h2>
          <span
            class="font-mono text-warn-text text-[11px] self-start tracking-[0.06em] py-0.5 px-1.75 rounded-xs border border-warn"
          >NICHT FREIGESCHALTET</span>
        </div>
      </EuCard>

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
            class="font-display font-bold uppercase m-0 text-[32px] leading-[1.05]"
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
            <EuButton

              :disabled="checking"

              @click="recheck"
            >
              Freischaltung erneut prüfen
            </EuButton>
            <span
              v-if="discord?.roleCheck"
              role="status"
              class="text-ink-muted text-[13px]"
            >{{ checkedLabel }}</span>
          </div>
        </section>

        <!-- So geht es weiter -->
        <EuCard
          class="flex-[1_1_320px] min-w-0"
        >
          <EuCardHead>
            <EuLabel>SO GEHT ES WEITER</EuLabel>
          </EuCardHead>
          <ol
            class="m-0 list-none py-1.5 px-0"
          >
            <li
              v-for="(st, i) in steps"
              :key="st.title"
              class="grid grid-cols-[28px_minmax(0,1fr)] gap-3 px-5 py-3"
              :class="i ? 'border-t border-t-surface-300' : ''"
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
                class="box-border flex size-6 items-center justify-center rounded-[50%] border font-mono text-[12px]"
                :class="st.join ? 'border-warn text-warn-text' : 'border-line-strong text-ink-muted'"
              >{{ i + 1 }}</span>
              <span
                class="flex flex-col gap-2 items-start"
              >
                <span><strong class="font-semibold">{{ st.title }}</strong><br><span class="text-ink-muted text-[13px]">{{ st.text }}</span></span>
                <EuButton
                  v-if="st.join && config.public.discordInvite"
                  size="s"
                  variant="discord"
                  class="text-[#FFFFFF]"
                  :href="config.public.discordInvite"
                  target="_blank"
                  rel="noopener noreferrer"
                ><img
                  class="block w-4.5 h-3.5"
                  src="/img/discord/discord-symbol-white.svg"
                  alt=""
                  width="18"
                  height="14"
                >Server beitreten</EuButton>
              </span>
            </li>
          </ol>
        </EuCard>
      </div>

      <!-- Termin für Kennenlernen & Techcheck -->
      <InterviewRequestCard
        v-if="interview && !discord?.hasMemberRole"
        :data="interview"
        @changed="refreshInterview"
      />

      <!-- Schon Mitglied -->
      <EuCard
        v-if="!linked"
        data-testid="claim-box"
      >
        <EuCardHead>
          <EuLabel>SCHON BEI DER EUDEF?</EuLabel>
        </EuCardHead>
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
              <EuInput
                v-model="callsign"
                type="text"
                maxlength="64"
                placeholder="so wie es in der OrBat steht"
                class="box-border font-sans"
              />
            </label>
            <EuButton
              variant="primary"
              type="submit"
              :disabled="sending"
            >
              Zuordnung anfragen
            </EuButton>
          </form>
          <p
            v-if="callsignError"
            role="alert"
            class="text-warn-text text-[13px] m-0"
          >
            {{ callsignError }}
          </p>
        </div>
      </EuCard>
    </div>
  </PortalPage>
</template>

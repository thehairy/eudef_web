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
    <div class="pt-col g-20">
      <!-- Kopf -->
      <section
        class="eu-card pt-wrap pt-center g-20"
        style="padding: 24px"
      >
        <div
          aria-hidden="true"
          class="eu-mono c-dim t-10 pt-flex pt-center"
          style="width: 72px; height: 72px; flex: none; border-radius: 50%; border: 1px dashed var(--line-strong); background: var(--bg); justify-content: center"
        >
          AVATAR
        </div>
        <div
          class="pt-col g-6"
          style="min-width: 0"
        >
          <p class="pt-label c-dim m-0">
            DISCORD-KONTO VERBUNDEN
          </p>
          <h2
            class="c-muted m-0"
            style="font-family: var(--font-display); font-weight: 700; font-size: 40px; line-height: 1"
          >
            {{ discord?.name }}
          </h2>
          <span
            class="eu-mono c-warn t-11"
            style="align-self: flex-start; letter-spacing: 0.06em; padding: 2px 7px; border-radius: 2px; border: 1px solid var(--warn)"
          >NICHT FREIGESCHALTET</span>
        </div>
      </section>

      <div
        class="pt-wrap g-20"
        style="align-items: flex-start"
      >
        <!-- Platzhalter -->
        <section
          class="pt-flex g-16"
          style="flex: 2 1 420px; min-width: 0; padding: 40px 32px; border: 1px dashed var(--line-strong); border-radius: 4px; background: var(--surface-100); flex-direction: column; align-items: flex-start"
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
            class="pt-display m-0"
            style="font-size: 32px; line-height: 1.05"
          >
            Dein Profil ist noch nicht freigeschaltet
          </h2>
          <p
            class="c-soft m-0"
            style="max-width: 560px"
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
            class="pt-wrap pt-center"
            style="gap: 10px 16px"
          >
            <button
              type="button"
              class="pt-control t-14 fw-600"
              :disabled="checking"
              style="min-height: 44px; padding: 0 18px; background: var(--bg); cursor: pointer"
              @click="recheck"
            >
              Freischaltung erneut prüfen
            </button>
            <span
              v-if="discord?.roleCheck"
              role="status"
              class="c-muted t-13"
            >{{ checkedLabel }}</span>
          </div>
        </section>

        <!-- So geht es weiter -->
        <section
          class="eu-card"
          style="flex: 1 1 320px; min-width: 0"
        >
          <div class="pt-card-head">
            <span class="pt-label c-dim">SO GEHT ES WEITER</span>
          </div>
          <ol
            class="m-0"
            style="list-style: none; padding: 6px 0"
          >
            <li
              v-for="(st, i) in steps"
              :key="st.title"
              class="g-12"
              :style="`${stepRow}${i ? '; border-top: 1px solid var(--surface-300)' : ''}`"
              :data-done="st.done ? 'true' : 'false'"
            >
              <span
                v-if="st.done"
                style="width: 24px; height: 24px; border-radius: 50%; background: var(--accent-soft); color: var(--accent-text); display: flex; align-items: center; justify-content: center"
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
                class="eu-mono t-12 pt-flex pt-center"
                :class="st.join ? 'c-warn' : 'c-muted'"
                :style="`width: 24px; height: 24px; box-sizing: border-box; border-radius: 50%; border: 1px solid ${st.join ? 'var(--warn)' : 'var(--line-strong)'}; justify-content: center`"
              >{{ i + 1 }}</span>
              <span
                class="pt-col g-8"
                style="align-items: flex-start"
              >
                <span><strong class="fw-600">{{ st.title }}</strong><br><span class="c-muted t-13">{{ st.text }}</span></span>
                <a
                  v-if="st.join && config.public.discordInvite"
                  :href="config.public.discordInvite"
                  target="_blank"
                  rel="noopener noreferrer"
                  style="display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 12px; border-radius: 3px; background: var(--discord); color: #FFFFFF; font-size: 12px; font-weight: 600; text-decoration: none"
                ><img
                  src="/img/discord/discord-symbol-white.svg"
                  alt=""
                  width="18"
                  height="14"
                  style="display: block; width: 18px; height: 14px"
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
          <span class="pt-label c-dim">SCHON BEI DER EUDEF?</span>
        </div>
        <div
          class="pt-col"
          style="padding: 18px 20px; gap: 14px"
        >
          <p
            v-if="claim"
            role="status"
            class="c-soft t-14 m-0"
          >
            <span
              class="eu-mono c-warn t-11"
              style="letter-spacing: 0.06em; padding: 2px 7px; margin-right: 8px; border-radius: 2px; border: 1px solid var(--warn)"
            >ZUR BESTÄTIGUNG</span>Zuordnung zu „<strong class="c-ink">{{ claim.callsign }}</strong>“ angefragt. Die Verwaltung prüft sie; danach öffnet sich das Portal.
          </p>
          <p
            v-else
            class="c-soft t-14 m-0"
          >
            Du hast schon eine Personalakte, aber sie wurde nicht gefunden? Dann ordnet die Verwaltung dein Discord-Konto zu.
          </p>
          <form
            class="pt-wrap g-10"
            style="align-items: flex-end"
            novalidate
            @submit.prevent="requestClaim"
          >
            <label
              class="c-muted t-13 pt-flex g-6"
              style="flex: 0 1 320px; flex-direction: column"
            >{{ claim ? 'Anderes Callsign' : 'Dein Callsign' }} *
              <input
                v-model="callsign"
                type="text"
                maxlength="64"
                placeholder="so wie es in der OrBat steht"
                class="pt-control t-14"
                style="box-sizing: border-box; min-height: 44px; padding: 0 12px; background: var(--bg); font-family: var(--font-sans)"
              >
            </label>
            <button
              type="submit"
              :disabled="sending"
              style="min-height: 44px; padding: 0 18px; border-radius: 4px; border: 1px solid var(--accent); background: var(--accent); color: var(--bg); font-size: 14px; font-weight: 600; cursor: pointer"
            >
              Zuordnung anfragen
            </button>
          </form>
          <p
            v-if="callsignError"
            role="alert"
            class="c-warn t-13 m-0"
          >
            {{ callsignError }}
          </p>
        </div>
      </section>
    </div>
  </PortalPage>
</template>

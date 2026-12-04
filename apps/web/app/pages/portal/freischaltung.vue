<script setup lang="ts">
/*
 * Profil „nicht freigeschaltet“ (Board „Profil – nicht freigeschaltet“, DS „LockedProfile“).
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
  <div class="flex flex-col gap-6">
    <header>
      <p class="type-label text-ink-dim">
        EUDEF / MEIN PROFIL
      </p>
      <h1 class="type-heading-l mt-1 uppercase">
        Dossier
      </h1>
    </header>

    <section class="flex flex-wrap items-center gap-4 rounded-md border border-line bg-surface-200 p-5">
      <div
        class="flex size-16 items-center justify-center rounded-md border border-line-strong bg-surface-300 font-display text-2xl font-bold text-ink-muted"
        aria-hidden="true"
      >
        {{ (discord?.name ?? '?').slice(0, 1).toUpperCase() }}
      </div>
      <div class="flex min-w-0 flex-col gap-1">
        <p class="type-label text-ink-dim">
          DISCORD-KONTO VERBUNDEN
        </p>
        <p class="font-mono text-lg">
          {{ discord?.name }}
        </p>
      </div>
      <span class="ml-auto rounded-xs border border-warn px-2 py-1 type-tag text-warn-text">NICHT FREIGESCHALTET</span>
    </section>

    <div class="flex flex-wrap gap-6">
      <section
        class="flex min-w-0 flex-[2_1_360px] flex-col items-start gap-4 rounded-md border border-line bg-surface-200 p-6"
        data-testid="locked-profile"
      >
        <UIcon
          name="i-lucide-lock"
          class="size-10 text-ink-muted"
        />
        <h2 class="type-heading-m uppercase">
          Dein Profil ist noch nicht freigeschaltet
        </h2>
        <p class="type-body text-ink-soft">
          <template v-if="linked">
            Deine Personalakte ist mit diesem Discord-Konto verbunden. Missionen, Slots, die OrBat und deine Dienstakte siehst du,
            sobald du auf unserem Discord die Mitglieder-Rolle hast. Das Portal schaltet sich dann von selbst frei.
          </template>
          <template v-else>
            Du bist angemeldet und dein Profil ist angelegt. Missionen, Slots, die OrBat und deine Dienstakte siehst du, sobald du auf
            unserem Discord die Mitglieder-Rolle hast und die Verwaltung deine Personalakte mit diesem Konto verbunden hat.
          </template>
        </p>
        <UButton
          variant="outline"
          color="neutral"
          :loading="checking"
          label="Freischaltung erneut prüfen"
          @click="recheck"
        />
        <p
          v-if="discord?.roleCheck"
          class="type-caption text-ink-muted"
        >
          {{ checkedLabel }}
        </p>
      </section>

      <section class="flex min-w-0 flex-[1_1_280px] flex-col gap-4 rounded-md border border-line bg-surface-200 p-6">
        <p class="type-label text-ink-dim">
          SO GEHT ES WEITER
        </p>
        <ol class="flex flex-col gap-4">
          <li
            v-for="(s, i) in steps"
            :key="s.title"
            class="flex gap-3"
            :data-done="s.done ? 'true' : 'false'"
          >
            <span
              class="flex size-7 shrink-0 items-center justify-center rounded-full border type-data"
              :class="s.done ? 'border-ok-text text-ok-text' : 'border-line-strong text-ink-muted'"
            >
              <UIcon
                v-if="s.done"
                name="i-lucide-check"
                class="size-4"
              />
              <template v-else>{{ i + 1 }}</template>
            </span>
            <div class="flex flex-col gap-1">
              <p class="type-body font-semibold">
                {{ s.title }}
              </p>
              <p class="type-body-s text-ink-soft">
                {{ s.text }}
              </p>
              <DiscordButton
                v-if="s.join && config.public.discordInvite"
                :href="config.public.discordInvite"
                label="Server beitreten"
                size="s"
                external
                class="mt-1 self-start"
              />
            </div>
          </li>
        </ol>
      </section>
    </div>

    <section
      v-if="!linked"
      class="flex flex-col gap-4 rounded-md border border-line bg-surface-200 p-6"
      data-testid="claim-box"
    >
      <p class="type-label text-ink-dim">
        SCHON BEI DER EUDEF?
      </p>
      <p class="type-body text-ink-soft">
        Du hast schon eine Personalakte, aber sie wurde nicht gefunden? Dann ordnet die Verwaltung dein Discord-Konto zu.
      </p>
      <div
        v-if="claim"
        class="flex flex-wrap items-center gap-3"
      >
        <span class="rounded-xs border border-warn px-2 py-1 type-tag text-warn-text">ZUR BESTÄTIGUNG</span>
        <p class="type-body-s text-ink-soft">
          Zuordnung zu „{{ claim.callsign }}“ angefragt. Die Verwaltung prüft sie; danach öffnet sich das Portal.
        </p>
      </div>
      <form
        class="flex flex-wrap items-end gap-3"
        @submit.prevent="requestClaim"
      >
        <UFormField
          :label="claim ? 'Anderes Callsign' : 'Dein Callsign'"
          required
          :error="callsignError || undefined"
          class="min-w-0 flex-[1_1_240px]"
        >
          <UInput
            v-model="callsign"
            maxlength="64"
            class="w-full"
          />
        </UFormField>
        <UButton
          type="submit"
          :loading="sending"
          label="Zuordnung anfragen"
        />
      </form>
    </section>
  </div>
</template>

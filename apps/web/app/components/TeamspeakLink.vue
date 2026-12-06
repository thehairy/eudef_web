<script setup lang="ts">
/*
 * Konto: TeamSpeak-Identität verknüpfen (AN-05). Ablauf: auf dem TeamSpeak sein, sich in der Liste der Online-Clients
 * auswählen, Code aus der TS-Privatnachricht eingeben. Danach setzt der Abgleich die Servergruppen nach Rang usw.
 */
import { apiError, fmtWhen } from '~/utils/format'

const toast = useToast()
const { data, refresh } = await useFetch('/api/account/teamspeak', { key: 'account-ts' })

type Online = { clid: number, nickname: string, channel: string }
const step = ref<'idle' | 'pick' | 'code'>('idle')
const online = ref<Online[]>([])
const busy = ref(false)
const code = ref('')
const sentTo = ref('')

watch(() => data.value?.pending, (p) => {
  if (p && step.value === 'idle') {
    step.value = 'code'
    sentTo.value = p.nickname
  }
}, { immediate: true })

async function run<T>(fn: () => Promise<T>): Promise<T | null> {
  busy.value = true
  try {
    return await fn()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return null
  }
  finally {
    busy.value = false
  }
}

async function loadOnline() {
  const list = await run(() => $fetch<Online[]>('/api/account/teamspeak/online'))
  if (list) {
    online.value = list
    step.value = 'pick'
  }
}
async function pick(c: Online) {
  const r = await run(() => $fetch('/api/account/teamspeak/code', { method: 'POST', body: { clid: c.clid } }))
  if (r) {
    sentTo.value = r.nickname
    code.value = ''
    step.value = 'code'
    toast.add({ title: `Code an „${r.nickname}“ geschickt. Schau in TeamSpeak nach der Privatnachricht.`, color: 'success' })
  }
}
async function confirm() {
  const r = await run(() => $fetch('/api/account/teamspeak/confirm', { method: 'POST', body: { code: code.value } }))
  if (r) {
    step.value = 'idle'
    toast.add({ title: `TeamSpeak „${r.nickname}“ verknüpft. Deine Servergruppen kommen innerhalb einer Minute.`, color: 'success' })
    await refresh()
  }
}
async function unlink() {
  const r = await run(() => $fetch('/api/account/teamspeak', { method: 'DELETE' }))
  if (r) {
    toast.add({ title: 'Verknüpfung gelöst. Die Servergruppen entzieht der nächste Abgleich.', color: 'success' })
    step.value = 'idle'
    await refresh()
  }
}
</script>

<template>
  <EuCard
    v-if="data && (data.available || data.link)"
    aria-label="TeamSpeak-Verknüpfung"
    data-testid="teamspeak-link"
  >
    <EuCardHead>
      <EuLabel>TEAMSPEAK-VERKNÜPFUNG</EuLabel>
    </EuCardHead>
    <div class="flex flex-col gap-2 px-5 py-3.5 text-[14px]">
      <template v-if="data.link">
        <div><span class="text-ink-muted">Name im TS:&nbsp;</span>{{ data.link.nickname || '–' }}</div>
        <div><span class="text-ink-muted">Verbunden seit:&nbsp;</span>{{ fmtWhen(data.link.since) }}</div>
        <div>
          <span class="text-ink-muted">Servergruppen:&nbsp;</span>
          <span
            v-if="data.link.syncError"
            class="text-danger-text"
          >Abgleich fehlgeschlagen – die Verwaltung ist informiert.</span>
          <span v-else>{{ data.link.syncedAt ? `abgeglichen ${fmtWhen(data.link.syncedAt)}` : 'werden gleich gesetzt' }}</span>
        </div>
      </template>
      <p
        v-else-if="step === 'idle'"
        class="m-0 text-[13px] text-ink-soft"
      >
        Verknüpfe deine TeamSpeak-Identität, damit du dort automatisch die Servergruppe deines Rangs bekommst. Geh dazu
        auf den EUDEF-TeamSpeak und klick dann hier.
      </p>

      <div
        v-if="step === 'pick'"
        class="flex flex-col gap-2"
        data-testid="ts-online-list"
      >
        <span class="text-[13px] text-ink-muted">Wer davon bist du? Du bekommst einen Code per TeamSpeak-Nachricht.</span>
        <ul class="m-0 flex max-h-64 list-none flex-col gap-1 overflow-y-auto p-0">
          <li
            v-for="c in online"
            :key="c.clid"
          >
            <EuButton
              size="s"
              class="w-full justify-between"
              :disabled="busy"
              @click="pick(c)"
            >
              <span>{{ c.nickname }}</span><span class="font-mono text-[11px] font-normal text-ink-muted">{{ c.channel }}</span>
            </EuButton>
          </li>
        </ul>
        <p
          v-if="!online.length"
          class="m-0 text-[13px] text-ink-dim"
        >
          Gerade ist niemand auf dem TeamSpeak, der noch nicht verknüpft ist. Verbinde dich und lade neu.
        </p>
        <span class="flex gap-2">
          <EuButton
            size="s"
            :disabled="busy"
            @click="loadOnline"
          >Neu laden</EuButton>
          <EuButton
            size="s"
            variant="ghost"
            @click="step = 'idle'"
          >Abbrechen</EuButton>
        </span>
      </div>

      <form
        v-if="step === 'code'"
        class="flex flex-col gap-2"
        @submit.prevent="confirm"
      >
        <span class="text-[13px] text-ink-muted">Code an „{{ sentTo }}“ geschickt (10 Minuten gültig).</span>
        <span class="flex flex-wrap items-end gap-2">
          <EuField label="Bestätigungscode">
            <EuInput
              v-model="code"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              placeholder="123456"
              class="w-32 font-mono"
              data-testid="ts-code"
            />
          </EuField>
          <EuButton
            type="submit"
            variant="primary"
            :disabled="busy || !/^\d{6}$/.test(code.trim())"
            data-testid="ts-confirm"
          >Bestätigen</EuButton>
          <EuButton
            size="s"
            variant="ghost"
            @click="loadOnline"
          >Neuen Code</EuButton>
        </span>
      </form>

      <div class="mt-1 flex gap-2">
        <EuButton
          v-if="step === 'idle' && data.available"
          size="s"
          :variant="data.link ? 'secondary' : 'primary'"
          :disabled="busy"
          data-testid="ts-start"
          @click="loadOnline"
        >
          {{ data.link ? 'Andere Identität verknüpfen' : 'TeamSpeak verknüpfen' }}
        </EuButton>
        <EuButton
          v-if="data.link && step === 'idle'"
          size="s"
          variant="danger"
          :disabled="busy"
          data-testid="ts-unlink"
          @click="unlink"
        >
          Trennen
        </EuButton>
      </div>
      <p class="mx-0 mt-1 mb-0 text-[12px] text-ink-dim">
        Gespeichert werden nur deine TeamSpeak-ID (UID) und dein Name dort.
      </p>
    </div>
  </EuCard>
</template>

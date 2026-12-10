<script setup lang="ts">
/*
 * Konto: Portal als App installieren und Push-Benachrichtigungen auf diesem Gerät (server/lib/push.ts).
 * Push bringt alles, was auch an der Glocke ankommt. iPhone/iPad: erst zum Home-Bildschirm hinzufügen,
 * dann aus der App heraus einschalten (Apple erlaubt Push nur dort, ab iOS 16.4).
 */
import { apiError, fmtWhen } from '~/utils/format'
import { PushSetupError, type PushSupport } from '~/composables/usePwa'

type Device = { id: number, label: string, endpointHash: string, createdAt: string, lastSuccessAt: string | null }

const toast = useToast()
const pwa = usePwa()
const { data, refresh } = await useFetch<{ publicKey: string | null, devices: Device[] }>('/api/push', { key: 'push-devices' })

/* Nur im Browser bekannt; bis dahin nichts behaupten */
const support = ref<PushSupport | null>(null)
const permission = ref<NotificationPermission | null>(null)
const thisEndpoint = ref<string | null>(null)
const thisHash = ref<string | null>(null)
const standalone = ref(false)
const ios = ref(false)
const busy = ref(false)
/* Letzter Fehler beim Ein-/Ausschalten, sichtbar in der Karte (ein Toast allein geht auf dem Handy leicht unter) */
const error = ref<string | null>(null)

async function hashOf(endpoint: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

async function inspect() {
  support.value = pushSupport()
  standalone.value = isStandalone()
  ios.value = isIos()
  permission.value = 'Notification' in window ? Notification.permission : null
  const sub = await pwa.currentSubscription().catch(() => null)
  thisEndpoint.value = sub?.endpoint ?? null
  thisHash.value = sub ? await hashOf(sub.endpoint) : null
}
onMounted(inspect)

/* An = dieses Gerät hat ein Abo, das der Server kennt */
const enabledHere = computed(() => !!thisHash.value && !!data.value?.devices.some(d => d.endpointHash === thisHash.value))
const others = computed(() => (data.value?.devices ?? []).filter(d => d.endpointHash !== thisHash.value))

async function run(fn: () => Promise<void>) {
  busy.value = true
  error.value = null
  try {
    await fn()
  }
  catch (e) {
    // Fehler des Browsers (z. B. Push-Dienst nicht erreichbar) haben keinen HTTP-Status
    const fromApi = typeof (e as { statusCode?: number }).statusCode === 'number'
    error.value = e instanceof PushSetupError
      ? e.message
      : fromApi ? apiError(e).message : `Das hat nicht geklappt: ${(e as Error).message || String(e)}`
    console.warn('[pwa] Push:', e)
    toast.add({ title: error.value, color: 'error' })
  }
  finally {
    busy.value = false
    await refresh()
    await inspect()
  }
}

const enable = () => run(async () => {
  if (!data.value?.publicKey) throw new Error('Push ist auf dem Server noch nicht eingerichtet.')
  const res = await pwa.enable(data.value.publicKey)
  // „Blockiert“ zeigt die Karte danach ohnehin als Hinweis (push-blocked), deshalb dort nur der Toast
  if (res === 'denied') toast.add({ title: 'Benachrichtigungen sind für das Portal blockiert. Erlaube sie in den Einstellungen des Browsers bzw. des Geräts.', color: 'warning' })
  else if (res === 'dismissed') {
    error.value = 'Die Abfrage wurde geschlossen, ohne Benachrichtigungen zu erlauben. Tippe noch einmal auf den Schalter und wähle „Erlauben“.'
    toast.add({ title: error.value, color: 'warning' })
  }
  else toast.add({ title: 'Push auf diesem Gerät eingeschaltet.', color: 'success' })
})
const disable = () => run(async () => {
  await pwa.disable()
  toast.add({ title: 'Push auf diesem Gerät ausgeschaltet.', color: 'success' })
})
const test = () => run(async () => {
  const r = await $fetch('/api/push/test', { method: 'POST' })
  toast.add({ title: r.sent ? `Test an ${r.sent} ${r.sent === 1 ? 'Gerät' : 'Geräte'} geschickt.` : 'Kein Gerät erreicht.', color: r.sent ? 'success' : 'warning' })
})
const remove = (d: Device) => run(async () => {
  await $fetch('/api/push/unsubscribe', { method: 'POST', body: { id: d.id } })
})
async function install() {
  if (await pwa.install()) toast.add({ title: 'Portal als App installiert.', color: 'success' })
}
</script>

<template>
  <EuCard
    aria-label="App und Push-Benachrichtigungen"
    data-testid="push-settings"
  >
    <EuCardHead>
      <span class="flex flex-wrap items-center gap-2"><EuLabel>APP &amp; PUSH</EuLabel><FeatureBeta flag="account.push" /></span><span class="text-ink-muted text-[12px]">dieses Gerät</span>
    </EuCardHead>
    <div class="flex flex-col gap-2.5 px-5 py-3.5 text-[14px]">
      <!-- Installieren -->
      <template v-if="!standalone">
        <p class="m-0 text-[13px] text-ink-soft">
          Das Portal lässt sich wie eine App auf den Home-Bildschirm legen: eigenes Symbol, ohne Browserleiste.
        </p>
        <div
          v-if="pwa.installPrompt.value"
          data-testid="pwa-install"
        >
          <EuButton
            size="s"
            @click="install"
          >
            Als App installieren
          </EuButton>
        </div>
        <p
          v-else-if="ios"
          class="m-0 text-[13px] text-ink-muted"
          data-testid="pwa-ios-hint"
        >
          iPhone/iPad: in Safari auf <strong class="text-ink">Teilen</strong> tippen, dann <strong class="text-ink">„Zum Home-Bildschirm“</strong>.
          Danach das Portal über das neue Symbol öffnen.
        </p>
        <p
          v-else
          class="m-0 text-[13px] text-ink-muted"
        >
          Android/Chrome: Menü <strong class="text-ink">⋮</strong> → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.
        </p>
      </template>
      <p
        v-else
        class="m-0 text-[13px] text-ok-text"
      >
        Du nutzt das Portal gerade als App.
      </p>

      <!-- Push -->
      <div class="flex items-center justify-between gap-3 border-t border-dashed border-t-surface-300 pt-2.5">
        <span class="flex flex-col">
          <span>Push-Benachrichtigungen</span>
          <span class="text-[12px] text-ink-dim">Alles, was an der Glocke ankommt, auch bei geschlossenem Portal</span>
        </span>
        <EuButton
          v-if="support === 'ok' && data?.publicKey && permission !== 'denied'"
          size="s"
          class="min-h-8 min-w-14.5 rounded-[16px] border-line-control px-0 text-ink-muted aria-pressed:border-accent"
          :aria-pressed="enabledHere"
          aria-label="Push-Benachrichtigungen auf diesem Gerät"
          data-testid="push-toggle"
          :disabled="busy"
          @click="enabledHere ? disable() : enable()"
        >
          {{ busy ? '…' : enabledHere ? 'An' : 'Aus' }}
        </EuButton>
      </div>
      <p
        v-if="error"
        class="m-0 text-[13px] text-danger-text"
        role="alert"
        data-testid="push-error"
      >
        {{ error }}
      </p>
      <p
        v-if="support === 'ios-browser'"
        class="m-0 text-[13px] text-warn-text"
        data-testid="push-ios-hint"
      >
        Auf iPhone/iPad gibt es Push nur in der App vom Home-Bildschirm (ab iOS 16.4). Erst installieren wie oben beschrieben, dann dort einschalten.
      </p>
      <p
        v-else-if="support === 'unsupported' || support === 'insecure'"
        class="m-0 text-[13px] text-ink-muted"
      >
        Dieser Browser kann keine Push-Benachrichtigungen{{ support === 'insecure' ? ' (nur über https)' : '' }}.
      </p>
      <p
        v-else-if="support === 'ok' && data && !data.publicKey"
        class="m-0 text-[13px] text-ink-muted"
      >
        Push ist auf dem Server noch nicht eingerichtet.
      </p>
      <p
        v-else-if="permission === 'denied'"
        class="m-0 text-[13px] text-warn-text"
        data-testid="push-blocked"
      >
        Benachrichtigungen sind für das Portal blockiert. Erlaube sie in den Website- bzw. Mitteilungs-Einstellungen und lade die Seite neu.
      </p>
      <div
        v-if="data?.devices.length"
        class="flex flex-col gap-1"
        data-testid="push-devices"
      >
        <span class="text-[13px] text-ink-muted">Push an auf {{ data.devices.length }} {{ data.devices.length === 1 ? 'Gerät' : 'Geräten' }}:</span>
        <span
          v-if="enabledHere"
          class="text-[13px]"
        >{{ data.devices.find(d => d.endpointHash === thisHash)?.label || 'Unbekanntes Gerät' }}<span class="font-mono text-[10px] text-ok-text"> DIESES GERÄT</span></span>
        <span
          v-for="d in others"
          :key="d.id"
          class="flex items-center justify-between gap-2 text-[13px]"
        >
          <span>{{ d.label || 'Unbekanntes Gerät' }}<span class="font-mono text-[11px] text-ink-muted"> · {{ d.lastSuccessAt ? `zuletzt erreicht ${fmtWhen(d.lastSuccessAt)}` : `seit ${fmtWhen(d.createdAt)}` }}</span></span>
          <EuButton
            size="s"
            variant="ghost"
            :disabled="busy"
            @click="remove(d)"
          >Entfernen</EuButton>
        </span>
        <div>
          <EuButton
            size="s"
            class="mt-1"
            :disabled="busy"
            data-testid="push-test"
            @click="test"
          >
            Test senden
          </EuButton>
        </div>
      </div>
    </div>
  </EuCard>
</template>

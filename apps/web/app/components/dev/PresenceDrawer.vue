<script setup lang="ts">
/*
 * Entwicklerportal › 11 Im Portal: eine Person als Schublade rechts. Ort jetzt (mit Reiter), Spur der letzten
 * 30 Minuten, Gerät und Stand, Fehler der Sitzung. Knöpfe: Seite selbst öffnen (mit den eigenen Rechten),
 * Als … ansehen (08), Nachricht über die Glocke, zum Neuladen auffordern (nur bei altem Stand).
 */
import { PRESENCE_DEVICE_LABEL, PRESENCE_LABEL } from '@eudef/domain'
import type { PresencePerson } from '../../../server/lib/presence-live'
import { apiError, fmtSlotTime } from '~/utils/format'
import { placeCrumbs } from '~/utils/presence-place'

const props = defineProps<{ p: PresencePerson, me: number, missions: Record<number, string>, placeOn: boolean, busy: boolean }>()
const emit = defineEmits<{ close: [], nudge: [] }>()
const toast = useToast()

const crumbs = (path: string) => placeCrumbs(path, props.missions)
const canOpen = computed(() => !!props.p.place && !props.p.place.path.includes(':id'))
const minutes = (a: string, b: string | Date) => Math.max(1, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60_000))
const trail = computed(() => props.p.trail.map((t, i) => ({
  ...t,
  dur: i === 0 ? (props.p.state === 'offline' ? `${minutes(t.at, props.p.lastSeenAt)} min` : 'jetzt') : `${minutes(t.at, props.p.trail[i - 1]!.at)} min`,
})))

/* Nachricht über die Glocke (Systemnachricht an genau diese Person) */
const writing = ref(false)
const text = ref('')
const sending = ref(false)
async function send() {
  if (!text.value.trim()) return
  sending.value = true
  try {
    await $fetch('/api/admin/notifications', {
      method: 'POST',
      body: { op: 'send', message: { kind: 'system', audience: { careerIds: [], postIds: [], memberIds: [props.p.id], permissions: [] }, title: 'Nachricht aus dem Entwicklerportal', body: text.value.trim() } },
    })
    toast.add({ title: `Nachricht an ${props.p.callsign} geschickt (Glocke und Push).`, color: 'success' })
    writing.value = false
    text.value = ''
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    sending.value = false
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <aside
    class="fixed inset-y-0 right-0 z-50 flex w-[min(520px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100"
    :aria-label="`Im Portal: ${p.callsign}`"
    data-testid="presence-drawer"
  >
    <div class="sticky top-0 z-10 flex items-start gap-3 border-b border-line bg-surface-100 px-5 py-4">
      <PresenceDot
        :state="p.state"
        :last-seen-at="p.lastSeenAt"
        class="mt-2.5"
      />
      <div class="min-w-0 flex-1">
        <h2 class="m-0 font-display text-[24px] leading-[1.1] font-bold text-ink">
          {{ p.callsign }}
        </h2>
        <p class="m-0 text-[13px] text-ink-muted">
          {{ p.rank?.name ?? 'ohne Rang' }}
        </p>
        <p class="mx-0 mt-1 mb-0 text-[12px] text-ink-dim">
          {{ PRESENCE_LABEL[p.state] }} · im Portal seit {{ fmtSlotTime(p.startedAt) }}
        </p>
      </div>
      <EuButton
        size="s"
        aria-label="Schließen"
        @click="emit('close')"
      >
        Schließen <EuGlyph name="x" />
      </EuButton>
    </div>

    <section class="flex flex-col gap-2 border-b border-line px-5 py-4">
      <EuLabel>{{ p.state === 'offline' ? 'ZULETZT' : 'JETZT' }}</EuLabel>
      <div
        v-if="p.place"
        class="text-[15px]"
        data-testid="presence-drawer-place"
      >
        <DevPresencePlace :crumbs="crumbs(p.place.path)" />
        <div v-if="p.place.tab">
          <span class="mt-1 inline-flex rounded-xs bg-accent-soft px-1.75 py-px font-mono text-[11px] text-accent-text">{{ p.place.tab }}</span>
        </div>
      </div>
      <p
        v-else
        class="m-0 text-[13px] text-ink-muted"
      >
        {{ placeOn ? 'Ort noch nicht gemeldet.' : 'Erfassung von Seite und Reiter ist aus.' }}
      </p>
      <p
        v-if="p.typing && p.state !== 'offline'"
        class="m-0 text-[13px] text-ink-soft"
      >
        <EuGlyph name="pencil" /> Tippt gerade.
      </p>
      <p
        v-if="p.viewAs"
        class="m-0 text-[13px] text-warn-text"
      >
        Sieht das Portal gerade als {{ p.viewAs }} (08 Als Mitglied ansehen).
      </p>
      <div class="mt-1 flex flex-wrap gap-2">
        <EuButton
          v-if="canOpen && p.place"
          size="s"
          :to="p.place.path"
          target="_blank"
        >
          Seite selbst öffnen <EuGlyph name="external" />
        </EuButton>
        <EuButton
          v-if="!p.superuser"
          size="s"
          :to="`/entwickler/ansicht?q=${encodeURIComponent(p.callsign)}`"
        >
          Als {{ p.callsign }} ansehen
        </EuButton>
        <EuButton
          v-if="p.id !== me"
          size="s"
          :aria-pressed="writing"
          data-testid="presence-msg"
          @click="writing = !writing"
        >
          Nachricht senden
        </EuButton>
        <EuButton
          v-if="p.old && p.state !== 'offline'"
          size="s"
          variant="warn"
          :disabled="busy || p.nudged"
          @click="emit('nudge')"
        >
          {{ p.nudged ? 'Aufgefordert' : 'Zum Neuladen auffordern' }}
        </EuButton>
      </div>
      <div
        v-if="writing"
        class="mt-2 flex flex-col gap-2"
      >
        <textarea
          v-model="text"
          rows="3"
          maxlength="5000"
          class="w-full rounded-sm border border-line-control bg-bg px-3 py-2 font-sans text-[14px] text-ink focus:border-accent focus:outline-none"
          :placeholder="`Kurze Nachricht an ${p.callsign} (erscheint an der Glocke)`"
          data-testid="presence-msg-text"
        />
        <div class="flex gap-2">
          <EuButton
            size="s"
            variant="primary"
            :disabled="sending || !text.trim()"
            data-testid="presence-msg-send"
            @click="send"
          >
            Senden
          </EuButton>
          <EuButton
            size="s"
            @click="writing = false"
          >
            Abbrechen
          </EuButton>
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-2 border-b border-line px-5 py-4">
      <div class="flex items-center justify-between">
        <EuLabel>SPUR · LETZTE 30 MIN</EuLabel>
        <span class="text-[12px] text-ink-dim">{{ p.trail.length }} {{ p.trail.length === 1 ? 'Seite' : 'Seiten' }}</span>
      </div>
      <p
        v-if="!placeOn"
        class="m-0 text-[12px] text-ink-dim"
      >
        Erfassung von Seite und Reiter ist aus.
      </p>
      <p
        v-else-if="!trail.length"
        class="m-0 text-[12px] text-ink-dim"
      >
        Keine Seitenwechsel in den letzten 30 Minuten.
      </p>
      <ol
        v-else
        class="m-0 flex list-none flex-col p-0"
        data-testid="presence-trail"
      >
        <li
          v-for="(t, i) in trail"
          :key="t.at"
          class="grid grid-cols-[44px_12px_minmax(0,1fr)_auto] items-start gap-2 py-1.5 text-[13px]"
        >
          <span class="pt-px font-mono text-[11.5px] text-ink-dim">{{ fmtSlotTime(t.at) }}</span>
          <span
            class="mt-1 size-2.5 rounded-full border-2"
            :class="i === 0 ? 'border-accent bg-accent' : 'border-line-strong'"
          />
          <span>
            <DevPresencePlace
              :crumbs="crumbs(t.path)"
              short
            />
            <span
              v-if="t.tab"
              class="ml-1.5 inline-flex rounded-xs bg-accent-soft px-1.5 py-px font-mono text-[10.5px] text-accent-text"
            >{{ t.tab }}</span>
          </span>
          <span class="font-mono text-[11px] whitespace-nowrap text-ink-dim">{{ t.dur }}</span>
        </li>
      </ol>
    </section>

    <section class="flex flex-col gap-2 px-5 py-4">
      <EuLabel>GERÄT &amp; STAND</EuLabel>
      <dl class="m-0 grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
        <dt class="text-ink-dim">
          Gerät
        </dt>
        <dd class="m-0 text-ink">
          {{ PRESENCE_DEVICE_LABEL[p.device] }}{{ p.app ? ' · als App installiert' : '' }}
        </dd>
        <dt class="text-ink-dim">
          Browser
        </dt>
        <dd class="m-0 text-ink">
          {{ p.browser || '–' }} · {{ p.os || '–' }}
        </dd>
        <dt class="text-ink-dim">
          Fenster
        </dt>
        <dd class="m-0 font-mono text-ink">
          {{ p.viewport || '–' }}
        </dd>
        <dt class="text-ink-dim">
          Offene Tabs
        </dt>
        <dd class="m-0 text-ink">
          {{ p.tabs || '–' }}
        </dd>
        <dt class="text-ink-dim">
          Portal-Stand
        </dt>
        <dd class="m-0">
          <EuChip
            size="s"
            :variant="p.old ? 'reserve' : 'free'"
          >
            {{ p.old ? 'Alter Stand' : 'Aktuell' }}
          </EuChip>
        </dd>
        <dt class="text-ink-dim">
          Abstürze
        </dt>
        <dd class="m-0 text-ink">
          <NuxtLink
            v-if="p.errors"
            to="/entwickler/fehler"
            class="text-danger-text"
          >{{ p.errors }} in dieser Sitzung · 05 Fehlerprotokoll</NuxtLink>
          <template v-else>
            keine
          </template>
        </dd>
      </dl>
    </section>
  </aside>
</template>

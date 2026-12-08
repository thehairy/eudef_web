<script setup lang="ts">
/*
 * Benachrichtigungscenter: alle eigenen Benachrichtigungen (Ankündigungen, Systemnachrichten, Willkommen).
 * Beim Öffnen gelten alle als gelesen; was neu war, bleibt in dieser Ansicht markiert.
 * Mit „Benachrichtigungen versenden“ (notify.send) zusätzlich der Reiter „Versenden“: an alle oder an eine Auswahl
 * (Laufbahnen, Dienstposten, Personen, bei Systemnachrichten auch Berechtigungen) schicken, Lese- und
 * Bestätigungsstand, Zurückziehen, Willkommensnachricht.
 */
import { NOTIFICATION_KIND_LABEL, type NotificationItem } from '~/composables/useNotifications'
import { apiError, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Benachrichtigungen · EUDEF', robots: 'noindex' })

const { me } = useAuth()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { markRead, acknowledge, refresh: refreshBell } = useNotifications()

const canSend = computed(() => {
  const m = me.value && 'member' in me.value ? me.value.member : null
  return !!m && (m.permissions as string[]).includes('notify.send')
})
type Tab = 'inbox' | 'send'
const tabs = computed(() => [
  { key: 'inbox' as const, label: 'Posteingang' },
  ...(canSend.value ? [{ key: 'send' as const, label: 'Versenden' }] : []),
])
const tab = ref<Tab>(route.query.tab === 'senden' && canSend.value ? 'send' : 'inbox')
watch(tab, t => router.replace({ query: t === 'send' ? { tab: 'senden' } : {} }))
watch(() => route.query.tab, q => (tab.value = q === 'senden' && canSend.value ? 'send' : 'inbox'))

/* ------------------------------------------------------------------ Posteingang */

const { data: inbox, refresh: refreshInbox } = await useFetch<{ items: NotificationItem[], unread: number, total: number }>('/api/notifications', {
  query: { limit: 200 },
  key: 'notifications-page',
})
const fresh = ref(new Set<number>())
onMounted(async () => {
  const unread = (inbox.value?.items ?? []).filter(n => !n.readAt).map(n => n.id)
  fresh.value = new Set(unread)
  if (unread.length) await markRead()
  // Sprung von der Glocke (#n12) erst nach dem Rendern
  if (route.hash) document.querySelector(route.hash)?.scrollIntoView({ block: 'center' })
})

const chipVariant = (k: NotificationItem['kind']) => (k === 'announcement' ? 'ok' : k === 'welcome' ? 'gold' : 'muted')

async function ack(id: number) {
  try {
    await acknowledge(id)
    await refreshInbox()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}

/* ------------------------------------------------------------------ Versenden (notify.send) */

interface Sent {
  id: number
  kind: 'announcement' | 'system' | 'welcome'
  title: string
  body: string
  link: string | null
  requiresAck: boolean
  createdAt: string
  withdrawnAt: string | null
  by: string | null
  to: string[]
  recipients: number
  read: number
  acked: number
}
interface Options {
  careers: { id: number, name: string }[]
  posts: { id: number, name: string }[]
  members: { id: number, name: string }[]
  permissions: { key: string, name: string }[]
}
interface Welcome { enabled: boolean, title: string, body: string, requiresAck: boolean, since: string | null }

const admin = ref<{ sent: Sent[], welcome: Welcome, options: Options } | null>(null)
async function loadAdmin() {
  try {
    const res = await $fetch('/api/admin/notifications')
    admin.value = res
    welcome.value = { ...res.welcome }
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
watch(tab, (t) => {
  if (t === 'send' && !admin.value) void loadAdmin()
})
onMounted(() => {
  if (tab.value === 'send' && !admin.value) void loadAdmin()
})

const emptyDraft = () => ({
  kind: 'announcement' as 'announcement' | 'system', title: '', body: '', link: '', requiresAck: false,
  toAll: true, careerIds: [] as number[], postIds: [] as number[], memberIds: [] as number[], permissions: [] as string[],
})
const draft = ref(emptyDraft())
const opts = computed(() => {
  const o = admin.value?.options
  return {
    careers: (o?.careers ?? []).map(x => ({ value: x.id, label: x.name })),
    posts: (o?.posts ?? []).map(x => ({ value: x.id, label: x.name })),
    members: (o?.members ?? []).map(x => ({ value: x.id, label: x.name })),
    permissions: (o?.permissions ?? []).map(x => ({ value: x.key, label: x.name })),
  }
})
// Berechtigungen als Empfänger gibt es nur bei Systemnachrichten
watch(() => draft.value.kind, (k) => {
  if (k !== 'system') draft.value.permissions = []
})
const audience = computed(() => {
  const d = draft.value
  return d.toAll ? null : { careerIds: d.careerIds, postIds: d.postIds, memberIds: d.memberIds, permissions: d.kind === 'system' ? d.permissions : [] }
})
const audienceEmpty = computed(() => {
  const a = audience.value
  return !!a && !(a.careerIds.length + a.postIds.length + a.memberIds.length + a.permissions.length)
})
/* Vorschau: wie viele Personen die Auswahl erreicht */
const reach = ref<number | null>(null)
let reachTimer: ReturnType<typeof setTimeout> | undefined
watch([audience, () => draft.value.kind, tab], () => {
  clearTimeout(reachTimer)
  if (tab.value !== 'send' || audienceEmpty.value) {
    reach.value = audienceEmpty.value ? 0 : reach.value
    return
  }
  reachTimer = setTimeout(async () => {
    try {
      const r = await $fetch<{ recipients: number }>('/api/admin/notifications', { method: 'POST', body: { op: 'preview', kind: draft.value.kind, audience: audience.value } })
      reach.value = r.recipients
    }
    catch {
      reach.value = null
    }
  }, 250)
}, { deep: true, immediate: true })
const confirmSend = ref(false)
watch(audience, () => (confirmSend.value = false), { deep: true })
const busy = ref(false)

async function post(body: Record<string, unknown>) {
  busy.value = true
  try {
    return await $fetch<Record<string, unknown>>('/api/admin/notifications', { method: 'POST', body })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return null
  }
  finally {
    busy.value = false
  }
}

async function send() {
  if (!confirmSend.value) {
    confirmSend.value = true
    return
  }
  confirmSend.value = false
  const d = draft.value
  const res = await post({ op: 'send', message: { kind: d.kind, title: d.title, body: d.body, link: d.link, requiresAck: d.requiresAck, audience: audience.value } })
  if (!res) return
  toast.add({ title: `An ${res.recipients} ${res.recipients === 1 ? 'Person' : 'Personen'} gesendet.`, color: 'success' })
  draft.value = emptyDraft()
  await Promise.all([loadAdmin(), refreshInbox(), refreshBell()])
}

const confirmWithdraw = ref<number | null>(null)
async function withdrawSent(id: number) {
  confirmWithdraw.value = null
  if (!(await post({ op: 'withdraw', id }))) return
  toast.add({ title: 'Nachricht zurückgezogen.', color: 'success' })
  await Promise.all([loadAdmin(), refreshInbox(), refreshBell()])
}

const details = ref<Record<number, { unread: string[], unacked: string[] }>>({})
const loadingDetail = ref<number | null>(null)
async function toggleDetails(id: number) {
  if (details.value[id]) {
    const { [id]: _, ...rest } = details.value
    details.value = rest
    return
  }
  loadingDetail.value = id
  try {
    details.value = { ...details.value, [id]: await $fetch(`/api/admin/notifications/${id}`) }
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    loadingDetail.value = null
  }
}

const welcome = ref<Welcome>({ enabled: false, title: '', body: '', requiresAck: false, since: null })
async function saveWelcome() {
  const { enabled, title, body, requiresAck } = welcome.value
  if (!(await post({ op: 'welcome', template: { enabled, title, body, requiresAck } }))) return
  toast.add({ title: 'Willkommensnachricht gespeichert.', color: 'success' })
  await loadAdmin()
}
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0)
</script>

<template>
  <PortalPage title="Benachrichtigungen">
    <div class="flex flex-col gap-5">
      <EuTabs
        v-if="tabs.length > 1"
        v-model="tab"
        :items="tabs"
        label="Benachrichtigungen"
        testid-prefix="notify-tab-"
      />

      <!-- Posteingang -->
      <template v-if="tab === 'inbox'">
        <p
          v-if="!inbox?.items.length"
          class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
        >
          Noch keine Benachrichtigungen. Neue erscheinen oben rechts an der Glocke.
        </p>
        <ol
          v-else
          class="m-0 flex max-w-[960px] list-none flex-col gap-3 p-0"
        >
          <li
            v-for="n in inbox.items"
            :id="`n${n.id}`"
            :key="n.id"
            class="rounded-md border bg-surface-200"
            :class="fresh.has(n.id) ? 'border-accent' : 'border-line'"
            data-testid="notification-entry"
          >
            <div class="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-5 py-3">
              <EuChip
                size="s"
                :variant="chipVariant(n.kind)"
              >
                {{ NOTIFICATION_KIND_LABEL[n.kind] }}
              </EuChip>
              <span
                v-if="fresh.has(n.id)"
                class="rounded-xs bg-accent px-1.75 py-0.5 font-mono text-[10px] tracking-widest text-on-accent"
              >NEU</span>
              <h2 class="m-0 font-display text-[20px] leading-[1.2] font-bold uppercase">
                {{ n.title }}
              </h2>
              <span class="ml-auto font-mono text-[11px] text-ink-dim">
                {{ fmtWhen(n.createdAt) }}<template v-if="n.by"> · {{ n.by }}</template>
              </span>
            </div>
            <div class="flex flex-col gap-3 px-5 py-4">
              <p class="m-0 text-[14px] leading-normal whitespace-pre-line text-ink-soft">
                {{ n.body }}
              </p>
              <div
                v-if="n.link || n.requiresAck"
                class="flex flex-wrap items-center gap-2.5"
              >
                <EuButton
                  v-if="n.link"
                  :to="n.link"
                  size="s"
                >
                  Öffnen <EuGlyph name="arrow-right" />
                </EuButton>
                <EuChip
                  v-if="n.requiresAck && n.ackAt"
                  size="s"
                  variant="ok"
                >
                  Bestätigt {{ fmtWhen(n.ackAt) }}
                </EuChip>
                <EuButton
                  v-else-if="n.requiresAck"
                  size="s"
                  variant="primary"
                  @click="ack(n.id)"
                >
                  Gelesen und bestätigt
                </EuButton>
              </div>
            </div>
          </li>
        </ol>
      </template>

      <!-- Versenden -->
      <template v-else-if="tab === 'send'">
        <div class="grid grid-cols-1 items-start gap-5 2xl:grid-cols-2">
          <div class="flex flex-col gap-5">
            <EuCard label="NEUE BENACHRICHTIGUNG">
              <form
                class="flex flex-col gap-3 px-5 py-4"
                data-testid="notify-form"
                @submit.prevent="send"
              >
                <div class="flex flex-wrap gap-3">
                  <EuField
                    label="Art"
                    class="flex-[0_1_220px]"
                  >
                    <EuInput
                      v-model="draft.kind"
                      as="select"
                    >
                      <option value="announcement">
                        Ankündigung
                      </option>
                      <option value="system">
                        Systemnachricht
                      </option>
                    </EuInput>
                  </EuField>
                  <EuField
                    label="Titel"
                    class="flex-[2_1_320px]"
                  >
                    <EuInput
                      v-model="draft.title"
                      required
                      maxlength="160"
                    />
                  </EuField>
                </div>
                <div
                  class="flex flex-col gap-3 rounded-md border border-line p-3.5"
                  data-testid="notify-audience"
                >
                  <div
                    class="flex flex-wrap items-center gap-2"
                    role="radiogroup"
                    aria-label="Empfänger"
                  >
                    <span class="mr-2 text-[13px] text-ink-muted">Empfänger</span>
                    <EuButton
                      size="s"
                      :aria-pressed="draft.toAll"
                      data-testid="notify-to-all"
                      @click="draft.toAll = true"
                    >
                      An alle
                    </EuButton>
                    <EuButton
                      size="s"
                      :aria-pressed="!draft.toAll"
                      data-testid="notify-to-select"
                      @click="draft.toAll = false"
                    >
                      Auswahl
                    </EuButton>
                    <span
                      v-if="reach !== null"
                      class="ml-auto font-mono text-[12px]"
                      :class="reach ? 'text-ink-muted' : 'text-warn-text'"
                      data-testid="notify-reach"
                    >{{ reach }} {{ reach === 1 ? 'Person' : 'Personen' }}</span>
                  </div>
                  <template v-if="!draft.toAll">
                    <EuChipSelect
                      v-model="draft.careerIds"
                      label="Laufbahnen"
                      add="Laufbahn hinzufügen"
                      empty="keine"
                      :options="opts.careers"
                      testid="notify-careers"
                    />
                    <EuChipSelect
                      v-model="draft.postIds"
                      label="Dienstposten"
                      add="Dienstposten hinzufügen"
                      empty="keine"
                      :options="opts.posts"
                      testid="notify-posts"
                    />
                    <EuChipSelect
                      v-model="draft.memberIds"
                      label="Personen"
                      add="Person hinzufügen"
                      empty="keine"
                      :options="opts.members"
                      testid="notify-members"
                    />
                    <EuChipSelect
                      v-if="draft.kind === 'system'"
                      v-model="draft.permissions"
                      label="Berechtigungen (wer sie wirksam hat, auch über Laufbahn oder Posten)"
                      add="Berechtigung hinzufügen"
                      empty="keine"
                      :options="opts.permissions"
                      testid="notify-permissions"
                    />
                    <p class="m-0 text-[12px] text-ink-dim">
                      Erreicht alle, auf die mindestens eine Auswahl zutrifft.<template v-if="draft.kind !== 'system'">
                        Berechtigungen als Empfänger gibt es bei Systemnachrichten.
                      </template>
                    </p>
                  </template>
                </div>
                <EuField label="Text">
                  <EuInput
                    v-model="draft.body"
                    as="textarea"
                    rows="6"
                    required
                    maxlength="5000"
                  />
                </EuField>
                <EuField
                  label="Link im Portal (optional)"
                  hint="Zum Beispiel /portal/missionen oder /portal/lexikon"
                >
                  <EuInput
                    v-model="draft.link"
                    placeholder="/portal/…"
                    pattern="/portal.*"
                  />
                </EuField>
                <EuCheckLabel
                  v-model="draft.requiresAck"
                  data-testid="notify-requires-ack"
                >
                  Muss bestätigt werden: liegt über dem Portal, bis jede Person „Gelesen und bestätigt“ klickt
                </EuCheckLabel>
                <div class="flex flex-wrap items-center justify-end gap-2.5">
                  <span
                    v-if="confirmSend"
                    class="text-[13px] text-warn-text"
                  >Geht sofort an {{ draft.toAll ? 'alle Mitglieder' : `${reach ?? '?'} ${reach === 1 ? 'Person' : 'Personen'}` }}.</span>
                  <EuButton
                    v-if="confirmSend"
                    variant="ghost"
                    @click="confirmSend = false"
                  >
                    Abbrechen
                  </EuButton>
                  <EuButton
                    variant="primary"
                    type="submit"
                    :disabled="busy || audienceEmpty || reach === 0"
                    data-testid="notify-send"
                  >
                    {{ confirmSend ? 'Wirklich senden' : draft.toAll ? 'An alle senden' : 'An Auswahl senden' }}
                  </EuButton>
                </div>
              </form>
            </EuCard>

            <EuCard label="WILLKOMMENSNACHRICHT">
              <form
                class="flex flex-col gap-3 px-5 py-4"
                data-testid="welcome-form"
                @submit.prevent="saveWelcome"
              >
                <p class="m-0 text-[13px] text-ink-muted">
                  Geht automatisch an jede Person, die ihr Discord-Konto nach dem Einschalten bestätigt hat, sobald sie das
                  Portal öffnet. <code>{name}</code> wird durch den Rufnamen ersetzt.
                </p>
                <EuCheckLabel v-model="welcome.enabled">
                  Eingeschaltet<template v-if="welcome.enabled && admin?.welcome.since">
                    (seit {{ fmtWhen(admin.welcome.since) }})
                  </template>
                </EuCheckLabel>
                <EuField label="Titel">
                  <EuInput
                    v-model="welcome.title"
                    required
                    maxlength="160"
                  />
                </EuField>
                <EuField label="Text">
                  <EuInput
                    v-model="welcome.body"
                    as="textarea"
                    rows="5"
                    required
                    maxlength="5000"
                  />
                </EuField>
                <EuCheckLabel v-model="welcome.requiresAck">
                  Muss bestätigt werden
                </EuCheckLabel>
                <div class="flex justify-end">
                  <EuButton
                    type="submit"
                    :disabled="busy"
                  >
                    Speichern
                  </EuButton>
                </div>
              </form>
            </EuCard>
          </div>

          <EuCard label="VERSENDET">
            <p
              v-if="!admin"
              class="m-0 px-5 py-4 text-[13px] text-ink-muted"
            >
              Lädt …
            </p>
            <p
              v-else-if="!admin.sent.length"
              class="m-0 px-5 py-4 text-[13px] text-ink-muted"
            >
              Noch nichts versendet.
            </p>
            <ol
              v-else
              class="m-0 flex list-none flex-col p-0"
            >
              <li
                v-for="m in admin.sent"
                :key="m.id"
                class="flex flex-col gap-2.5 border-b border-line px-5 py-4 last:border-b-0"
                :class="m.withdrawnAt ? 'opacity-60' : ''"
                data-testid="notify-sent"
              >
                <div class="flex flex-wrap items-center gap-2">
                  <EuChip
                    size="s"
                    :variant="chipVariant(m.kind)"
                  >
                    {{ NOTIFICATION_KIND_LABEL[m.kind] }}
                  </EuChip>
                  <EuChip
                    v-if="m.requiresAck"
                    size="s"
                    variant="pending"
                  >
                    Bestätigungspflicht
                  </EuChip>
                  <EuChip
                    v-if="m.withdrawnAt"
                    size="s"
                    variant="danger"
                  >
                    Zurückgezogen
                  </EuChip>
                  <span class="ml-auto font-mono text-[11px] text-ink-dim">{{ fmtWhen(m.createdAt) }}<template v-if="m.by"> · {{ m.by }}</template></span>
                </div>
                <p class="m-0 text-[15px] font-semibold">
                  {{ m.title }}
                </p>
                <p
                  class="m-0 text-[12px] text-ink-muted"
                  data-testid="notify-sent-to"
                >
                  An: {{ m.to.join(' · ') }}
                </p>
                <p class="m-0 line-clamp-3 text-[13px] whitespace-pre-line text-ink-muted">
                  {{ m.body }}
                </p>
                <div class="flex flex-wrap gap-x-6 gap-y-2">
                  <EuProgress
                    class="min-w-[200px] flex-1"
                    label="Gelesen"
                    :value="`${m.read} / ${m.recipients}`"
                    :percent="pct(m.read, m.recipients)"
                  />
                  <EuProgress
                    v-if="m.requiresAck"
                    class="min-w-[200px] flex-1"
                    label="Bestätigt"
                    :value="`${m.acked} / ${m.recipients}`"
                    :percent="pct(m.acked, m.recipients)"
                  />
                </div>
                <div
                  v-if="!m.withdrawnAt"
                  class="flex flex-wrap items-center gap-2"
                >
                  <EuButton
                    size="s"
                    variant="ghost"
                    :aria-expanded="!!details[m.id]"
                    @click="toggleDetails(m.id)"
                  >
                    {{ details[m.id] ? 'Ausstehend ausblenden' : 'Wer fehlt noch?' }}
                  </EuButton>
                  <EuButton
                    v-if="confirmWithdraw !== m.id"
                    size="s"
                    variant="danger"
                    class="ml-auto"
                    @click="confirmWithdraw = m.id"
                  >
                    Zurückziehen
                  </EuButton>
                  <EuButton
                    v-else
                    size="s"
                    variant="danger"
                    class="ml-auto"
                    :disabled="busy"
                    @click="withdrawSent(m.id)"
                  >
                    Wirklich zurückziehen
                  </EuButton>
                </div>
                <p
                  v-if="loadingDetail === m.id"
                  class="m-0 text-[13px] text-ink-muted"
                >
                  Lädt …
                </p>
                <div
                  v-else-if="details[m.id]"
                  class="flex max-h-64 flex-col gap-1.5 overflow-y-auto text-[13px]"
                  data-testid="notify-outstanding"
                >
                  <p class="m-0">
                    <span class="text-ink-muted">Noch nicht gelesen ({{ details[m.id]!.unread.length }}):</span>
                    {{ details[m.id]!.unread.join(', ') || '–' }}
                  </p>
                  <p
                    v-if="m.requiresAck"
                    class="m-0"
                  >
                    <span class="text-ink-muted">Noch nicht bestätigt ({{ details[m.id]!.unacked.length }}):</span>
                    {{ details[m.id]!.unacked.join(', ') || '–' }}
                  </p>
                </div>
              </li>
            </ol>
          </EuCard>
        </div>
      </template>
    </div>
  </PortalPage>
</template>

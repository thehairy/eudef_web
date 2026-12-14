<script setup lang="ts">
import { REQUEST_ENTRY_LABELS, type RequestAction, requestActionLabel, type RequestStep, splitEscrow, STEP_STATUSES } from '@eudef/domain'
import { apiError, fmtDay, fmtWhen } from '~/utils/format'

/*
 * Eine Anfrage (individuelles Item oder Dienstleistung) mit Eckdaten, Zeitplan, Verlauf und den Schritten, die die
 * ansehende Person gerade gehen darf. Käufer (`buyer`) sehen sie unter Meine Bibliothek › Anfragen, Prüfer und Anbieter
 * (`provider`) im Adminpanel › Shop. Marktplatz (Paket 6): der Anbieter (`seller`) unter Meine Bibliothek › Marktplatz,
 * Prüfer und Streitklärung (`mediator`) im Adminpanel › Shop › Marktplatz. Welche Knöpfe erscheinen, entscheidet der
 * Server (`actions`; beim Streitklären `mediate`).
 */
const props = defineProps<{ id: number, role: 'buyer' | 'provider' | 'seller' | 'mediator' }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const BASES = { buyer: '/api/shop/requests', provider: '/api/admin/shop/requests', seller: '/api/shop/market/requests', mediator: '/api/admin/shop/market/requests' } as const
const base = computed(() => `${BASES[props.role]}/${props.id}`)
/** Seite im Ablauf: Käufer oder Anbieter (auch Anbieter auf dem Marktplatz und Streitklärung) */
const side = computed(() => (props.role === 'buyer' ? 'buyer' : 'provider'))
/* Käufer und Anbieter bekommen dieselbe Form (requestView) */
const { data: r, refresh, error } = await useFetch(() => base.value as '/api/shop/requests/:id', { key: `request-${props.role}-${props.id}` })
const { refresh: refreshBalance } = useCredits()
const cur = computed(() => r.value?.currency ?? 'Credits')
const num = (n: number) => n.toLocaleString('de-DE')

const CHIP: Record<string, 'ok' | 'pending' | 'reserve' | 'muted' | 'dim' | 'danger' | 'gold'> = {
  open: 'pending', planning: 'reserve', working: 'reserve', prerelease: 'gold', done: 'ok', rejected: 'danger', cancelled: 'dim',
}
const myTurn = computed(() => !!r.value && props.role !== 'mediator' && r.value.status === 'open' && r.value.turn === side.value && !r.value.dispute)
const live = computed(() => !!r.value && !['done', 'rejected', 'cancelled'].includes(r.value.status))
/* Schritte mit eigenem Formular; Kommentar und Zeitplan haben feste Plätze */
const buttons = computed(() => (r.value?.actions ?? []).filter(a => a !== 'comment' && a !== 'steps'))
const canComment = computed(() => (r.value?.actions ?? []).includes('comment'))
const canSteps = computed(() => (r.value?.actions ?? []).includes('steps'))
const variantOf = (a: RequestAction) => (['cancel', 'reject', 'decline', 'dispute', 'undispute'].includes(a) ? 'ghost' : ['unlock', 'accept', 'agree', 'offer', 'complete', 'answer', 'take'].includes(a) ? 'primary' : 'secondary')

/* Formular eines Schritts */
const open = ref<RequestAction | null>(null)
const f = reactive({ comment: '', price: '', estimate: '', className: '', scope: 'nur' as 'nur' | 'ausser', scopeClasses: [] as string[], chargeFee: true, url: '', classNames: '' })
function start(a: RequestAction) {
  open.value = open.value === a ? null : a
  Object.assign(f, {
    comment: '', price: a === 'offer' ? String(r.value?.offerPrice ?? r.value?.price ?? '') : a === 'counter' ? String(r.value?.offerPrice ?? '') : '',
    estimate: r.value?.offerEstimate ?? '', className: r.value?.className ?? '', scope: r.value?.scope === 'ausser' ? 'ausser' : 'nur',
    scopeClasses: [...(r.value?.scopeClasses ?? [])], chargeFee: (r.value?.rejectionFee ?? 0) > 0, url: r.value?.prereleaseUrl ?? '', classNames: '',
  })
}
const weaponClasses = useWeaponClasses()
function togglePool(p: string) {
  const i = f.scopeClasses.indexOf(p)
  if (i >= 0) f.scopeClasses.splice(i, 1)
  else f.scopeClasses.push(p)
}
const needsComment = (a: RequestAction) => ['reject', 'decline', 'info', 'answer', 'comment', 'dispute'].includes(a)
const commentLabel = (a: RequestAction) => ({
  reject: 'Begründung', decline: 'Gegenvorschlag oder Begründung', info: 'Rückfrage an den Käufer', answer: 'Deine Antwort',
  dispute: 'Was ist das Problem? (geht an die andere Seite und an die Streitklärung)',
} as Record<string, string>)[a] ?? 'Kommentar (optional)'
const dangerous = (a: RequestAction) => a === 'cancel' || a === 'reject' || a === 'dispute'

const busy = ref(false)
async function send(action: RequestAction, extra: Record<string, unknown> = {}) {
  busy.value = true
  try {
    await $fetch(`${base.value}/action`, { method: 'POST', body: { action, ...extra } })
    toast.add({ title: 'Gespeichert.', color: 'success' })
    open.value = null
    note.value = ''
    await Promise.all([refresh(), props.role === 'buyer' || props.role === 'seller' ? refreshBalance() : Promise.resolve()])
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refresh()
  }
  finally {
    busy.value = false
  }
}
function submit() {
  const a = open.value
  if (!a) return
  const body: Record<string, unknown> = { comment: f.comment }
  if (a === 'offer' || a === 'counter') body.price = Math.trunc(Number(f.price.replace(',', '.')))
  if (a === 'offer') body.estimate = f.estimate
  if (a === 'unlock') body.className = f.className
  if (a === 'limit') Object.assign(body, { scope: f.scope, scopeClasses: f.scopeClasses })
  if (a === 'reject') body.chargeFee = f.chargeFee
  if (a === 'prerelease') body.url = f.url
  if (a === 'complete') body.classNames = f.classNames.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean)
  void send(a, body)
}
/* Was der Schritt kostet oder zurückgibt, damit niemand überrascht wird */
const hint = computed(() => {
  const x = r.value
  const a = open.value
  if (!x || !a) return ''
  const m = x.marketInfo
  if (m) {
    if (a === 'cancel' && side.value === 'provider') return `Der Käufer bekommt alles zurück (${num(m.escrow)} ${cur.value}), du bekommst nichts.`
    if (a === 'cancel') {
      const c = m.cancelBuyer
      if (!m.escrow) return 'Es ist noch nichts bezahlt, es fällt nichts an.'
      return c.buyer ? `Du bekommst ${num(c.buyer)} ${cur.value} zurück, ${num(c.seller)} ${cur.value} gehen an den Anbieter.` : `Du bekommst nichts zurück, die Arbeit hat begonnen: ${num(c.seller)} ${cur.value} gehen an den Anbieter.`
    }
    if (a === 'complete') return `Du bekommst ${num(m.complete.seller)} ${cur.value} gutgeschrieben (Marktplatzgebühr ${m.feePct} % = ${num(m.complete.fee)} ${cur.value}).`
    if (a === 'agree') return `${num(x.offerTotal ?? 0)} ${cur.value} werden jetzt abgebucht und vom Portal verwahrt, bis der Anbieter abschließt.`
    if (a === 'dispute') return 'Bis zur Klärung geht nur noch Kommentieren. Die Streitklärung teilt den verwahrten Betrag auf oder weist den Streit ab.'
  }
  if (a === 'cancel') {
    if (x.kind === 'custom') return 'Die vorgemerkten Credits werden frei, es fällt keine Gebühr an.'
    if (side.value === 'provider') return `Der Käufer bekommt alles zurück, auch die Anfragegebühr (${num(x.paid + x.fee)} ${cur.value}).`
    return x.cancelRefund ? `Du bekommst ${num(x.cancelRefund)} ${cur.value} zurück; die Anfragegebühr bleibt.` : 'Du bekommst nichts zurück (Anfragegebühr bzw. Arbeit hat begonnen).'
  }
  if (a === 'agree') return `${num(x.offerTotal ?? 0)} ${cur.value} werden jetzt abgebucht.`
  if (a === 'unlock') return `${num(x.price)} ${cur.value} werden abgebucht, das Item kommt in die Bibliothek und ins Arsenal.`
  if (a === 'accept') return `Das Item wird freigeschaltet, ${num(x.price)} ${cur.value} werden abgebucht.`
  if ((a === 'decline' || a === 'counter' || a === 'limit' || a === 'offer') && x.round + (a === 'limit' || a === 'offer' ? 1 : 0) >= x.maxRounds) {
    return a === 'limit' || a === 'offer' ? 'Das ist die letzte Runde.' : 'Das war die letzte Runde: die Anfrage wird damit abgelehnt (ohne Gebühr).'
  }
  return ''
})

/* Kommentar unten */
const note = ref('')

/* Freigeschaltetes individuelles Item ändern (Prüfer, Paket 6) */
const modifying = ref(false)
const mf = reactive({ className: '', scope: 'alle' as 'alle' | 'nur' | 'ausser', scopeClasses: [] as string[], comment: '' })
function startModify() {
  modifying.value = !modifying.value
  itemAct.value = null
  Object.assign(mf, { className: r.value?.className ?? '', scope: (r.value?.scope ?? 'alle') as 'alle' | 'nur' | 'ausser', scopeClasses: [...(r.value?.scopeClasses ?? [])], comment: '' })
}
function toggleModifyPool(p: string) {
  const i = mf.scopeClasses.indexOf(p)
  if (i >= 0) mf.scopeClasses.splice(i, 1)
  else mf.scopeClasses.push(p)
}
async function saveModify() {
  busy.value = true
  try {
    await $fetch(`${base.value}/item`, { method: 'POST', body: { className: mf.className, scope: mf.scope, scopeClasses: mf.scope === 'alle' ? [] : mf.scopeClasses, comment: mf.comment } })
    toast.add({ title: 'Item geändert.', description: 'Im Spiel nach dem nächsten Abgleich.', color: 'success' })
    modifying.value = false
    await refresh()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

/* WUN-36: freigeschaltetes Item deaktivieren, wieder aktivieren, löschen (Prüfer) */
type ItemStateAction = 'disable' | 'enable' | 'remove'
const unlocked = computed(() => r.value?.unlocked ?? null)
const ITEM_CHIP: Record<string, 'ok' | 'danger' | 'dim' | 'gold'> = { active: 'ok', disabled: 'danger', ended: 'dim', gift: 'gold' }
const itemSection = computed(() => !!r.value && (r.value.canModify || (r.value.canItemState && !!unlocked.value)))
const itemAct = ref<ItemStateAction | null>(null)
const ia = reactive({ reason: '', refund: '0', sure: false })
const iaRefund = computed(() => Math.trunc(Number(ia.refund.replace(',', '.')) || 0))
function startItemAct(a: ItemStateAction) {
  itemAct.value = itemAct.value === a ? null : a
  modifying.value = false
  Object.assign(ia, { reason: '', refund: '0', sure: false })
}
async function saveItemAct() {
  const a = itemAct.value
  if (!a) return
  busy.value = true
  try {
    const res = await $fetch<{ refund: number }>(`${base.value}/item-state`, { method: 'POST', body: { action: a, reason: ia.reason, ...(a === 'remove' ? { refund: iaRefund.value } : {}) } })
    toast.add({
      title: a === 'disable' ? 'Item deaktiviert.' : a === 'enable' ? 'Item wieder aktiv.' : 'Item gelöscht.',
      description: a === 'remove' ? (res.refund ? `${num(res.refund)} ${cur.value} erstattet.` : undefined) : 'Im Spiel nach dem nächsten Abgleich.',
      color: 'success',
    })
    itemAct.value = null
    await refresh()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

/* Streit klären (nur Adminpanel › Marktplatz, wer laut Einstellung darf) */
const mediate = computed(() => !!(r.value as { mediate?: boolean } | null)?.mediate)
const md = reactive({ buyer: '', comment: '' })
const mdBuyer = computed(() => Math.trunc(Number(md.buyer.replace(',', '.')) || 0))
const mdSplit = computed(() => (r.value?.marketInfo ? splitEscrow(r.value.marketInfo.escrow, mdBuyer.value, r.value.marketInfo.feePct) : null))
async function settle(action: 'resolve' | 'dismiss') {
  busy.value = true
  try {
    await $fetch(`${base.value}/dispute`, { method: 'POST', body: { action, buyer: mdBuyer.value, comment: md.comment } })
    toast.add({ title: action === 'resolve' ? 'Streit geklärt.' : 'Streit abgewiesen.', color: 'success' })
    md.comment = ''
    await refresh()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

/* Zeitplan */
const editSteps = ref(false)
const steps = ref<RequestStep[]>([])
function startSteps() {
  steps.value = (r.value?.steps ?? []).map(x => ({ title: x.title, dueOn: x.dueOn, status: x.status as RequestStep['status'] }))
  if (!steps.value.length) steps.value.push({ title: '', dueOn: null, status: 'open' })
  editSteps.value = true
}
async function saveSteps() {
  await send('steps', { steps: steps.value.map(x => ({ ...x, dueOn: x.dueOn || null })) })
  editSteps.value = false
}
const stepLabel = (k: string) => STEP_STATUSES.find(x => x.key === k)?.label ?? k
</script>

<template>
  <EuNotice
    v-if="error"
    variant="danger"
    title="Nicht geladen"
  >
    {{ apiError(error).message }}
  </EuNotice>
  <EuCard
    v-else-if="r"
    data-testid="request-thread"
  >
    <EuCardHead>
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <EuLabel>{{ r.kind === 'custom' ? 'INDIVIDUELLES ITEM' : r.market ? 'MARKTPLATZ' : 'DIENSTLEISTUNG' }} #{{ r.id }}</EuLabel>
        <EuChip
          size="s"
          :variant="r.dispute && live ? 'danger' : CHIP[r.status] ?? 'muted'"
          data-testid="request-status"
        >
          {{ r.statusLabel }}
        </EuChip>
        <EuChip
          v-if="myTurn"
          size="s"
          variant="gold"
        >
          Du bist am Zug
        </EuChip>
      </div>
    </EuCardHead>
    <div class="flex flex-col gap-4 px-5 py-4">
      <div>
        <h3
          class="m-0 text-[17px] font-semibold text-ink"
          data-testid="request-title"
        >
          {{ r.title }}
        </h3>
        <p class="m-0 mt-0.5 text-[13px] text-ink-muted">
          {{ r.productName }} · angefragt von {{ r.buyer.callsign }} am {{ fmtWhen(r.createdAt) }}
        </p>
      </div>

      <dl class="m-0 grid gap-x-6 gap-y-2 text-[13px] min-[700px]:grid-cols-2">
        <div class="flex justify-between gap-3 border-b border-line pb-1.5">
          <dt class="text-ink-muted">
            {{ r.kind === 'custom' ? 'Festpreis' : (r.paid ? 'Vereinbart' : 'Richtpreis') }}
          </dt>
          <dd
            class="m-0 font-mono tabular-nums"
            data-testid="request-price"
          >
            {{ num(r.kind === 'service' && r.paid ? r.paid : r.price) }} {{ cur }}
          </dd>
        </div>
        <div
          v-if="r.kind === 'service' && r.offerPrice != null && !r.paid"
          class="flex justify-between gap-3 border-b border-line pb-1.5"
        >
          <dt class="text-ink-muted">
            Angebot
          </dt>
          <dd
            class="m-0 text-right font-mono tabular-nums"
            data-testid="request-offer"
          >
            {{ num(r.offerTotal ?? r.offerPrice) }} {{ cur }}<span
              v-if="r.offerEstimate"
              class="font-sans text-ink-muted"
            > · {{ r.offerEstimate }}</span>
          </dd>
        </div>
        <div
          v-if="r.counterPrice != null && r.status === 'open'"
          class="flex justify-between gap-3 border-b border-line pb-1.5"
        >
          <dt class="text-ink-muted">
            Gegenvorschlag
          </dt>
          <dd class="m-0 font-mono tabular-nums">
            {{ num(r.counterPrice) }} {{ cur }}
          </dd>
        </div>
        <div
          v-if="r.fee"
          class="flex justify-between gap-3 border-b border-line pb-1.5"
        >
          <dt class="text-ink-muted">
            Anfragegebühr (bezahlt)
          </dt>
          <dd class="m-0 font-mono tabular-nums">
            {{ num(r.fee) }} {{ cur }}
          </dd>
        </div>
        <div
          v-if="r.kind === 'custom' && r.rejectionFee"
          class="flex justify-between gap-3 border-b border-line pb-1.5"
        >
          <dt class="text-ink-muted">
            Ablehnungsgebühr
          </dt>
          <dd class="m-0 font-mono tabular-nums">
            {{ num(r.rejectionFee) }} {{ cur }}
          </dd>
        </div>
        <div
          v-if="r.kind === 'service'"
          class="flex justify-between gap-3 border-b border-line pb-1.5"
        >
          <dt class="text-ink-muted">
            Priorität
          </dt>
          <dd class="m-0 text-right">
            {{ r.priorityLabel }}<span
              v-if="r.prio"
              class="text-ink-muted"
            > ({{ r.prio.text }})</span>
          </dd>
        </div>
        <div class="flex justify-between gap-3 border-b border-line pb-1.5">
          <dt class="text-ink-muted">
            {{ r.kind === 'custom' ? 'Prüfer' : 'Anbieter' }}
          </dt>
          <dd class="m-0">
            {{ r.provider?.callsign ?? (r.kind === 'custom' ? 'noch niemand' : 'noch nicht zugeteilt') }}
          </dd>
        </div>
        <div
          v-if="r.status === 'open'"
          class="flex justify-between gap-3 border-b border-line pb-1.5"
        >
          <dt class="text-ink-muted">
            Verhandlungsrunden
          </dt>
          <dd
            class="m-0 tabular-nums"
            data-testid="request-round"
          >
            {{ r.round }} von {{ r.maxRounds }} genutzt
          </dd>
        </div>
        <div
          v-if="r.dueAt"
          class="flex justify-between gap-3 border-b border-line pb-1.5"
        >
          <dt class="shrink-0 text-ink-muted">
            Antwort bis
          </dt>
          <dd class="m-0 text-right">
            {{ fmtWhen(r.dueAt) }} <span class="text-ink-muted">({{ r.turn === 'buyer' ? 'Käufer' : r.kind === 'custom' ? 'Prüfer' : 'Anbieter' }})</span>
          </dd>
        </div>
        <div
          v-if="r.refunded"
          class="flex justify-between gap-3 border-b border-line pb-1.5"
        >
          <dt class="text-ink-muted">
            Erstattet
          </dt>
          <dd class="m-0 font-mono tabular-nums">
            {{ num(r.refunded) }} {{ cur }}
          </dd>
        </div>
        <template v-if="r.marketInfo">
          <div class="flex justify-between gap-3 border-b border-line pb-1.5">
            <dt class="text-ink-muted">
              Marktplatzgebühr
            </dt>
            <dd class="m-0 tabular-nums">
              {{ r.marketInfo.feePct }} % <span class="text-ink-muted">vom Anteil des Anbieters</span>
            </dd>
          </div>
          <div
            v-if="r.marketInfo.escrow"
            class="flex justify-between gap-3 border-b border-line pb-1.5"
          >
            <dt class="text-ink-muted">
              Verwahrt (Treuhand)
            </dt>
            <dd
              class="m-0 font-mono tabular-nums"
              data-testid="request-escrow"
            >
              {{ num(r.marketInfo.escrow) }} {{ cur }}
            </dd>
          </div>
          <div
            v-if="r.marketInfo.payout || r.marketInfo.fee"
            class="flex justify-between gap-3 border-b border-line pb-1.5"
          >
            <dt class="text-ink-muted">
              An Anbieter ausgezahlt
            </dt>
            <dd
              class="m-0 font-mono tabular-nums"
              data-testid="request-payout"
            >
              {{ num(r.marketInfo.payout) }} {{ cur }}<span class="font-sans text-ink-muted"> · Gebühr {{ num(r.marketInfo.fee) }}</span>
            </dd>
          </div>
        </template>
      </dl>

      <EuNotice
        v-if="r.dispute && live"
        variant="warn"
        title="Streitfall"
        data-testid="request-dispute"
      >
        Gemeldet von {{ r.dispute === 'buyer' ? 'Käufer' : 'Anbieter' }}{{ r.marketInfo?.disputeAt ? ` am ${fmtWhen(r.marketInfo.disputeAt)}` : '' }}.
        Bis zur Klärung geht nur noch Kommentieren; {{ num(r.marketInfo?.escrow ?? 0) }} {{ cur }} bleiben verwahrt.
      </EuNotice>

      <!-- Streit klären -->
      <section
        v-if="mediate && r.marketInfo && mdSplit"
        class="flex flex-col gap-3 rounded-md border border-line bg-bg-deep p-3"
        data-testid="request-mediate"
      >
        <EuLabel>STREIT KLÄREN</EuLabel>
        <div class="flex flex-wrap items-start gap-3">
          <EuField
            :label="`Käufer bekommt zurück (von ${num(r.marketInfo.escrow)} ${cur})`"
            class="w-64"
          >
            <EuInput
              v-model="md.buyer"
              inputmode="numeric"
              data-testid="mediate-buyer"
            />
          </EuField>
          <p
            class="m-0 self-end pb-2.5 text-[13px] text-ink-soft"
            data-testid="mediate-split"
          >
            Käufer {{ num(mdSplit.buyer) }} · Anbieter {{ num(mdSplit.seller) }} · Gebühr {{ num(mdSplit.fee) }} {{ cur }}
          </p>
        </div>
        <EuField label="Begründung (sehen beide Seiten)">
          <EuInput
            v-model="md.comment"
            as="textarea"
            rows="2"
            :maxlength="2000"
            data-testid="mediate-comment"
          />
        </EuField>
        <div class="flex flex-wrap gap-2">
          <EuButton
            size="s"
            variant="primary"
            :disabled="busy || md.comment.trim().length < 3"
            data-testid="mediate-resolve"
            @click="settle('resolve')"
          >
            Aufteilen und abschließen
          </EuButton>
          <EuButton
            size="s"
            variant="ghost"
            :disabled="busy || md.comment.trim().length < 3"
            data-testid="mediate-dismiss"
            @click="settle('dismiss')"
          >
            Abweisen, Auftrag läuft weiter
          </EuButton>
        </div>
      </section>

      <div class="flex flex-col gap-1.5 text-[13px] text-ink-soft">
        <p class="m-0 whitespace-pre-line">
          {{ r.description }}
        </p>
        <div v-if="r.kind === 'custom'">
          <span class="text-ink-muted">Klassenname:</span> <span
            class="font-mono text-[12px]"
            data-testid="request-class"
          >{{ r.className }}</span>
          <span class="text-ink-muted"> · im Arsenal {{ r.scopeText }}</span>
        </div>
        <div
          v-if="r.giftTo"
          data-testid="request-gift-to"
        >
          <span class="text-ink-muted">Geschenk für:</span> {{ r.giftTo }}{{ r.giftMessage ? ` – „${r.giftMessage}“` : '' }}
          <span class="text-ink-muted">(nach der Freischaltung muss {{ r.giftTo }} annehmen)</span>
        </div>
        <div v-if="r.closeReason && (r.status === 'rejected' || r.status === 'cancelled')">
          <span class="text-ink-muted">Grund:</span> {{ r.closeReason }}
        </div>
        <div v-if="r.prereleaseUrl">
          <span class="text-ink-muted">Testversion:</span>
          <a
            :href="r.prereleaseUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="break-all text-accent-text underline"
            data-testid="request-prerelease"
          >{{ r.prereleaseUrl }}</a>
        </div>
        <div
          v-if="unlocked && unlocked.state !== 'active'"
          data-testid="request-item-info"
        >
          <span class="text-ink-muted">Item:</span> {{ unlocked.label }}<template v-if="unlocked.at">
            seit {{ fmtWhen(unlocked.at) }}
          </template><template v-if="unlocked.note">
            · {{ unlocked.note }}
          </template><template v-if="unlocked.state === 'disabled'">
            <span class="text-ink-muted"> (nicht im Arsenal)</span>
          </template>
        </div>
        <div v-if="r.itemId">
          <NuxtLink
            :to="role === 'buyer' ? '/portal/bibliothek?reiter=items' : `/portal/admin/kaeufe?reiter=bibliothek&mitglied=${r.buyer.id}`"
            class="text-accent-text underline"
          >
            Item in der Bibliothek ansehen
          </NuxtLink>
        </div>
      </div>

      <!-- Freigeschaltetes Item (Prüfer): ändern, deaktivieren, wieder aktivieren, löschen (WUN-36) -->
      <section
        v-if="itemSection"
        class="flex flex-col gap-3 border-t border-line pt-3"
        data-testid="request-modify"
      >
        <div class="flex flex-wrap items-center gap-2">
          <EuLabel>FREIGESCHALTETES ITEM</EuLabel>
          <EuChip
            v-if="unlocked"
            size="s"
            :variant="ITEM_CHIP[unlocked.state] ?? 'muted'"
            data-testid="request-item-state"
          >
            {{ unlocked.label }}
          </EuChip>
          <span
            v-if="unlocked?.owner"
            class="text-[12px] text-ink-muted"
          >bei {{ unlocked.owner }}</span>
          <div class="ml-auto flex flex-wrap gap-2">
            <EuButton
              v-if="r.canModify"
              size="s"
              :variant="modifying ? 'primary' : 'secondary'"
              :aria-expanded="modifying"
              data-testid="request-modify-open"
              @click="startModify()"
            >
              Klassenname oder Limitierung ändern
            </EuButton>
            <template v-if="r.canItemState && unlocked">
              <EuButton
                v-if="unlocked.state === 'active'"
                size="s"
                :variant="itemAct === 'disable' ? 'primary' : 'secondary'"
                :aria-expanded="itemAct === 'disable'"
                data-testid="request-item-disable"
                @click="startItemAct('disable')"
              >
                Deaktivieren
              </EuButton>
              <EuButton
                v-if="unlocked.state === 'disabled'"
                size="s"
                :variant="itemAct === 'enable' ? 'primary' : 'secondary'"
                :aria-expanded="itemAct === 'enable'"
                data-testid="request-item-enable"
                @click="startItemAct('enable')"
              >
                Wieder aktivieren
              </EuButton>
              <EuButton
                v-if="unlocked.state !== 'ended'"
                size="s"
                :variant="itemAct === 'remove' ? 'primary' : 'ghost'"
                :aria-expanded="itemAct === 'remove'"
                data-testid="request-item-remove"
                @click="startItemAct('remove')"
              >
                Löschen
              </EuButton>
            </template>
          </div>
        </div>
        <form
          v-if="itemAct && unlocked"
          class="flex flex-col gap-3 rounded-md border border-line bg-bg-deep p-3"
          data-testid="item-state-form"
          @submit.prevent="saveItemAct"
        >
          <div class="flex flex-wrap items-start gap-3">
            <EuField
              :label="itemAct === 'enable' ? 'Kommentar (optional)' : 'Grund (sehen Käufer und Besitzer)'"
              class="min-w-64 flex-1"
            >
              <EuInput
                v-model="ia.reason"
                as="textarea"
                rows="2"
                :maxlength="500"
                :required="itemAct !== 'enable'"
                data-testid="item-state-reason"
              />
            </EuField>
            <EuField
              v-if="itemAct === 'remove' && unlocked.state !== 'gift'"
              :label="`Erstattung in ${cur} (höchstens ${num(unlocked.maxRefund)})`"
              class="w-56"
            >
              <EuInput
                v-model="ia.refund"
                inputmode="numeric"
                class="font-mono"
                data-testid="item-state-refund"
              />
            </EuField>
          </div>
          <p class="m-0 text-[12px] text-ink-muted">
            <template v-if="itemAct === 'disable'">
              Das Item bleibt in der Bibliothek, fehlt aber nach dem nächsten Abgleich im Arsenal, bis du es wieder aktivierst. Käufer und Besitzer bekommen eine Nachricht.
            </template>
            <template v-else-if="itemAct === 'enable'">
              Das Item kommt mit dem nächsten Abgleich wieder ins Arsenal.
            </template>
            <template v-else-if="unlocked.state === 'gift'">
              Das Geschenk ist noch nicht angenommen: Löschen zieht es zurück, die vorgemerkten Credits von {{ r.buyer.callsign }} werden wieder frei.
            </template>
            <template v-else>
              Das Item endet als „Entfernt“ und verschwindet mit dem nächsten Abgleich aus dem Arsenal. Das lässt sich nicht rückgängig machen.
              Eine Erstattung geht an {{ r.buyer.callsign }}. Anfrage, Verlauf und Kaufprotokoll bleiben.
            </template>
          </p>
          <EuCheckLabel
            v-if="itemAct === 'remove'"
            v-model="ia.sure"
            data-testid="item-state-sure"
          >
            Ja, endgültig löschen
          </EuCheckLabel>
          <div class="flex gap-2">
            <EuButton
              type="submit"
              size="s"
              :variant="itemAct === 'remove' ? 'danger' : 'primary'"
              :disabled="busy || (itemAct === 'remove' && !ia.sure)"
              data-testid="item-state-save"
            >
              {{ itemAct === 'disable' ? 'Deaktivieren' : itemAct === 'enable' ? 'Wieder aktivieren' : 'Löschen' }}
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              @click="itemAct = null"
            >
              Abbrechen
            </EuButton>
          </div>
        </form>
        <form
          v-if="modifying"
          class="flex flex-col gap-3 rounded-md border border-line bg-bg-deep p-3"
          @submit.prevent="saveModify"
        >
          <div class="flex flex-wrap items-start gap-3">
            <EuField
              label="Klassenname"
              class="min-w-64 flex-1"
            >
              <EuInput
                v-model="mf.className"
                class="font-mono"
                data-testid="modify-class"
              />
            </EuField>
            <EuField
              label="Im Arsenal"
              class="w-64"
            >
              <EuInput
                v-model="mf.scope"
                as="select"
                data-testid="modify-scope"
              >
                <option value="alle">
                  in allen Waffenklassen
                </option>
                <option value="nur">
                  nur in diesen Waffenklassen
                </option>
                <option value="ausser">
                  in allen außer diesen
                </option>
              </EuInput>
            </EuField>
          </div>
          <div
            v-if="mf.scope !== 'alle'"
            class="flex flex-wrap gap-1.5"
          >
            <EuButton
              v-for="p in weaponClasses.withSelected(mf.scopeClasses)"
              :key="p"
              size="s"
              :variant="!weaponClasses.known(p) ? 'danger' : mf.scopeClasses.includes(p) ? 'primary' : 'ghost'"
              :title="weaponClasses.known(p) ? undefined : 'Diese Waffenklasse gibt es nicht mehr. Zum Entfernen anklicken.'"
              :aria-pressed="mf.scopeClasses.includes(p)"
              :data-testid="`modify-pool-${p}`"
              @click="toggleModifyPool(p)"
            >
              {{ p }}
            </EuButton>
          </div>
          <EuField label="Kommentar für den Käufer (optional)">
            <EuInput
              v-model="mf.comment"
              as="textarea"
              rows="2"
              :maxlength="2000"
              data-testid="modify-comment"
            />
          </EuField>
          <p class="m-0 text-[12px] text-ink-muted">
            Das Item in der Bibliothek ändert sich sofort, im Spiel nach dem nächsten Abgleich mit der Arma-DB. Käufer und Besitzer bekommen eine Nachricht.
          </p>
          <div class="flex gap-2">
            <EuButton
              type="submit"
              size="s"
              variant="primary"
              :disabled="busy"
              data-testid="modify-save"
            >
              Ändern
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              @click="modifying = false"
            >
              Abbrechen
            </EuButton>
          </div>
        </form>
      </section>

      <!-- Zeitplan (Dienstleistung) -->
      <section
        v-if="r.kind === 'service' && (r.steps.length || canSteps)"
        class="flex flex-col gap-2 border-t border-line pt-3"
        data-testid="request-steps"
      >
        <div class="flex items-center justify-between gap-2">
          <EuLabel>ZEITPLAN</EuLabel>
          <EuButton
            v-if="canSteps && !editSteps"
            size="s"
            variant="ghost"
            data-testid="request-steps-edit"
            @click="startSteps"
          >
            Bearbeiten
          </EuButton>
        </div>
        <template v-if="editSteps">
          <div
            v-for="(st, i) in steps"
            :key="i"
            class="flex flex-wrap items-center gap-2"
            data-testid="request-step-row"
          >
            <EuInput
              v-model="st.title"
              size="s"
              class="min-w-48 flex-1"
              placeholder="Schritt"
              :maxlength="128"
              data-testid="request-step-title"
            />
            <EuInput
              :model-value="st.dueOn ?? ''"
              type="date"
              size="s"
              class="w-40"
              @update:model-value="v => st.dueOn = v ? String(v) : null"
            />
            <EuInput
              v-model="st.status"
              as="select"
              size="s"
              class="w-32"
              data-testid="request-step-status"
            >
              <option
                v-for="o in STEP_STATUSES"
                :key="o.key"
                :value="o.key"
              >
                {{ o.label }}
              </option>
            </EuInput>
            <EuButton
              size="s"
              variant="ghost"
              class="text-danger-text"
              @click="steps.splice(i, 1)"
            >
              Entfernen
            </EuButton>
          </div>
          <div class="flex flex-wrap gap-2">
            <EuButton
              size="s"
              variant="ghost"
              :disabled="steps.length >= 30"
              data-testid="request-step-add"
              @click="steps.push({ title: '', dueOn: null, status: 'open' })"
            >
              Schritt hinzufügen
            </EuButton>
            <EuButton
              size="s"
              variant="primary"
              :disabled="busy"
              data-testid="request-steps-save"
              @click="saveSteps"
            >
              Zeitplan speichern
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              @click="editSteps = false"
            >
              Abbrechen
            </EuButton>
          </div>
        </template>
        <p
          v-else-if="!r.steps.length"
          class="m-0 text-[13px] text-ink-muted"
        >
          Noch kein Zeitplan.
        </p>
        <ol
          v-else
          class="m-0 flex list-none flex-col gap-1 p-0"
        >
          <li
            v-for="st in r.steps"
            :key="st.id"
            class="flex items-center gap-3 text-[13px]"
            data-testid="request-step"
          >
            <EuChip
              size="s"
              :variant="st.status === 'done' ? 'ok' : st.status === 'doing' ? 'pending' : 'dim'"
              class="w-20 justify-center"
            >
              {{ stepLabel(st.status) }}
            </EuChip>
            <span
              class="flex-1"
              :class="st.status === 'done' ? 'text-ink-muted line-through' : 'text-ink'"
            >{{ st.title }}</span>
            <span class="font-mono text-[12px] text-ink-muted tabular-nums">{{ st.dueOn ? fmtDay(st.dueOn) : '' }}</span>
          </li>
        </ol>
      </section>

      <!-- Schritte -->
      <section
        v-if="buttons.length"
        class="flex flex-col gap-3 border-t border-line pt-3"
      >
        <div class="flex flex-wrap gap-2">
          <EuButton
            v-for="a in buttons"
            :key="a"
            size="s"
            :variant="open === a ? 'primary' : variantOf(a)"
            :class="dangerous(a) ? 'text-danger-text' : ''"
            :aria-expanded="open === a"
            :data-testid="`request-act-${a}`"
            @click="start(a)"
          >
            {{ requestActionLabel(a, r.kind) }}
          </EuButton>
        </div>
        <form
          v-if="open"
          class="flex flex-col gap-3 rounded-md border border-line bg-bg-deep p-3"
          data-testid="request-form"
          @submit.prevent="submit"
        >
          <div
            v-if="open === 'offer' || open === 'counter'"
            class="flex flex-wrap gap-3"
          >
            <EuField
              :label="open === 'offer' ? `Preis (${cur})${r.prio ? ', ohne Priorität' : ''}` : `Dein Preis (${cur})`"
              class="w-52"
            >
              <EuInput
                v-model="f.price"
                inputmode="numeric"
                data-testid="request-price-input"
              />
            </EuField>
            <EuField
              v-if="open === 'offer'"
              label="Geschätzte Zeit"
              class="min-w-56 flex-1"
            >
              <EuInput
                v-model="f.estimate"
                placeholder="z. B. 2 Wochen"
                :maxlength="128"
                data-testid="request-estimate"
              />
            </EuField>
          </div>
          <EuField
            v-if="open === 'unlock'"
            label="Klassenname (prüfen und bei Bedarf korrigieren)"
          >
            <EuInput
              v-model="f.className"
              class="font-mono"
              data-testid="request-class-input"
            />
          </EuField>
          <template v-if="open === 'limit'">
            <EuField
              label="Umsetzbar"
              class="w-72"
            >
              <EuInput
                v-model="f.scope"
                as="select"
                data-testid="request-scope"
              >
                <option value="nur">
                  nur in diesen Waffenklassen
                </option>
                <option value="ausser">
                  in allen außer diesen
                </option>
              </EuInput>
            </EuField>
            <div class="flex flex-wrap gap-1.5">
              <EuButton
                v-for="p in weaponClasses.withSelected(f.scopeClasses)"
                :key="p"
                size="s"
                :variant="!weaponClasses.known(p) ? 'danger' : f.scopeClasses.includes(p) ? 'primary' : 'ghost'"
                :title="weaponClasses.known(p) ? undefined : 'Diese Waffenklasse gibt es nicht mehr. Zum Entfernen anklicken.'"
                :aria-pressed="f.scopeClasses.includes(p)"
                :data-testid="`request-pool-${p}`"
                @click="togglePool(p)"
              >
                {{ p }}
              </EuButton>
            </div>
          </template>
          <EuField
            v-if="open === 'prerelease'"
            label="Link zur Testversion (optional)"
          >
            <EuInput
              v-model="f.url"
              type="url"
              placeholder="https://"
              data-testid="request-url"
            />
          </EuField>
          <EuField
            v-if="open === 'complete' && r.linkItem"
            label="Item in die Spieler-Items legen: Klassennamen (optional, mit Komma getrennt)"
          >
            <EuInput
              v-model="f.classNames"
              class="font-mono"
              data-testid="request-classnames"
            />
          </EuField>
          <EuField :label="commentLabel(open!)">
            <EuInput
              v-model="f.comment"
              as="textarea"
              rows="3"
              :maxlength="2000"
              :required="needsComment(open!)"
              data-testid="request-comment"
            />
          </EuField>
          <EuCheckLabel
            v-if="open === 'reject' && r.kind === 'custom' && r.rejectionFee"
            v-model="f.chargeFee"
            data-testid="request-charge-fee"
          >
            Ablehnungsgebühr von {{ num(r.rejectionFee) }} {{ cur }} berechnen
          </EuCheckLabel>
          <p
            v-if="hint"
            class="m-0 text-[12px] text-ink-muted"
            data-testid="request-hint"
          >
            {{ hint }}
          </p>
          <div class="flex gap-2">
            <EuButton
              type="submit"
              size="s"
              :variant="dangerous(open!) ? 'secondary' : 'primary'"
              :class="dangerous(open!) ? 'text-danger-text' : ''"
              :disabled="busy"
              data-testid="request-submit"
            >
              {{ requestActionLabel(open!, r.kind) }}
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              @click="open = null"
            >
              Abbrechen
            </EuButton>
          </div>
        </form>
      </section>

      <!-- Verlauf -->
      <section class="flex flex-col gap-2 border-t border-line pt-3">
        <EuLabel>VERLAUF</EuLabel>
        <ol
          class="m-0 flex list-none flex-col gap-2 p-0"
          data-testid="request-entries"
        >
          <li
            v-for="e in r?.entries ?? []"
            :key="e.id"
            class="flex flex-col gap-0.5 rounded-md border-l-2 py-1 pl-3 text-[13px]"
            :class="e.role === 'buyer' ? 'border-accent' : e.role === 'provider' ? 'border-line-strong' : 'border-line'"
            data-testid="request-entry"
          >
            <div class="flex flex-wrap items-baseline gap-x-2 text-[12px] text-ink-muted">
              <span class="font-semibold text-ink">{{ e.author }}</span>
              <span>{{ REQUEST_ENTRY_LABELS[e.kind] ?? e.kind }}</span>
              <span
                v-if="e.price != null"
                class="font-mono text-ink-soft tabular-nums"
              >{{ num(e.kind === 'offer' && typeof e.data?.total === 'number' ? e.data.total : e.price) }} {{ cur }}</span>
              <span v-if="e.kind === 'offer' && typeof e.data?.estimate === 'string'">· {{ e.data.estimate }}</span>
              <span class="ml-auto">{{ fmtWhen(e.at) }}</span>
            </div>
            <p
              v-if="e.text"
              class="m-0 whitespace-pre-line text-ink-soft"
            >
              {{ e.text }}
            </p>
          </li>
        </ol>
        <form
          v-if="canComment"
          class="flex flex-col gap-2"
          @submit.prevent="send('comment', { comment: note })"
        >
          <EuInput
            v-model="note"
            as="textarea"
            rows="2"
            :maxlength="2000"
            placeholder="Kommentar schreiben"
            data-testid="request-note"
          />
          <EuButton
            type="submit"
            size="s"
            variant="secondary"
            class="self-start"
            :disabled="busy || note.trim().length < 3"
            data-testid="request-note-send"
          >
            Kommentieren
          </EuButton>
        </form>
      </section>
    </div>
  </EuCard>
</template>

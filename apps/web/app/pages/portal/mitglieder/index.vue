<script setup lang="ts">
/*
 * 03 Mitglieder, aufgebaut wie die Demo (Panel.dc.html, „03 MITGLIEDER: LISTE“):
 * „Neue Mitglieder“ (MG-04), Urlaubsanträge (MG-05), Discord-Zuordnungen (MG-07), Filter, Suche, Liste (MG-01, MG-02).
 */
import {
  countByFilter, matchesFilter, MEMBER_FILTERS, type MemberFilter, type MemberSort, type MemberSortKey, nextMemberSort, type PresenceState, sortMembers,
} from '@eudef/domain'
import { apiError, chip, fmtDay, fmtWhen } from '~/utils/format'
import type { ContactTarget } from '~/utils/activity'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Mitglieder · EUDEF', robots: 'noindex' })

const toast = useToast()
const { me } = useAuth()
const myId = computed(() => (me.value && me.value.state === 'member' ? me.value.member?.id : null))
const { data, refresh } = await useFetch('/api/members')
/* Online-Status: Stand der Liste, jede Minute aufgefrischt (wer im Portal-Stand fehlt, ist offline) */
const { byId: live, data: liveData } = usePortalPresence()
function presence(p: { id: number, presence: PresenceState, idleSince: string | Date | null }) {
  if (!liveData.value) return { state: p.presence, idleSince: p.idleSince }
  const l = live.value.get(p.id)
  return { state: l?.state ?? 'offline', idleSince: l?.lastActiveAt ?? p.idleSince }
}
const onlineCount = computed(() => liveData.value?.members.length ?? rows.value.filter(r => r.presence !== 'offline').length)

/* Neue Mitglieder: Anwärter anlegen */
const onbOpen = ref(false)
const form = reactive({ callsign: '', discord: '', joinedOn: '', recruitedBy: '', orgUnitId: '' as string })
/* Vom bestätigten Gesprächstermin (Techcheck): Formular mit Discord-ID und Namen vorbelegt öffnen */
const route = useRoute()
const fromInterview = route.query.techcheck === '1'
if (route.query.neu === '1') {
  onbOpen.value = true
  if (typeof route.query.discord === 'string') form.discord = route.query.discord
  if (typeof route.query.name === 'string') form.callsign = route.query.name
}
const creating = ref(false)
const createError = ref('')
async function createCandidate() {
  createError.value = ''
  if (!form.callsign.trim()) {
    createError.value = 'Bitte einen Namen angeben.'
    return
  }
  creating.value = true
  try {
    const { id } = await $fetch('/api/members', {
      method: 'POST',
      body: { ...form, joinedOn: form.joinedOn || null, orgUnitId: form.orgUnitId ? Number(form.orgUnitId) : null },
    })
    toast.add({ title: `${form.callsign} als Anwärter aufgenommen.`, color: 'success' })
    await navigateTo(fromInterview ? { path: `/portal/mitglieder/${id}`, query: { tab: 'notes', techcheck: '1' } } : `/portal/mitglieder/${id}`)
  }
  catch (e) {
    createError.value = apiError(e).message
  }
  finally {
    creating.value = false
  }
}

/* Urlaub und Discord-Zuordnungen */
const busy = ref<string | null>(null)
async function act(key: string, fn: () => Promise<unknown>, done: string) {
  busy.value = key
  try {
    await fn()
    toast.add({ title: done, color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
const decideLeave = (id: number, approve: boolean) =>
  act(`leave-${id}`, () => $fetch(`/api/leave/${id}/decide`, { method: 'POST', body: { approve } }), approve ? 'Urlaub bestätigt.' : 'Urlaub abgelehnt.')

/* Inaktive (Recht person.activity) */
const inactiveOpen = ref(false)
const contactTargets = ref<ContactTarget[] | null>(null)
const exemptTarget = ref<{ id: number, callsign: string } | null>(null)
const markActive = (id: number, name: string) =>
  act(`active-${id}`, () => $fetch(`/api/members/${id}/active`, { method: 'POST' }), `${name} ist als aktiv markiert (heute).`)

const claimTarget = reactive<Record<number, string>>({})
const decideClaim = (id: number, accept: boolean) =>
  act(`claim-${id}`, () => $fetch(`/api/claims/${id}/decide`, {
    method: 'POST',
    body: { accept, memberId: claimTarget[id] ? Number(claimTarget[id]) : null },
  }), accept ? 'Discord-Konto zugeordnet.' : 'Anfrage abgelehnt.')

const rows = computed(() => data.value?.rows ?? [])
const byName = computed(() => [...rows.value].filter(r => r.status !== 'Entlassen').sort((a, b) => a.callsign.localeCompare(b.callsign, 'de')))
const leaveRange = (l: { fromOn: string | null, toOn: string | null }) =>
  l.fromOn && l.toOn ? `${fmtDay(l.fromOn)} – ${fmtDay(l.toOn)}` : l.fromOn ? `${fmtDay(l.fromOn)} – bis auf Weiteres` : 'laufend'
function claimInfo(matchId: number | null) {
  const m = rows.value.find(r => r.id === matchId)
  if (!m) return 'keine Akte gefunden'
  return [m.rank?.name ?? '—', m.career ? `Laufbahn ${m.career}` : null].filter(Boolean).join(' · ')
}

/* Filter und Suche */
const filter = ref<MemberFilter>('all')
const query = ref('')
const counts = computed(() => countByFilter(rows.value.map(r => r.status)))
const onlyOnline = ref(false)
const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  return rows.value.filter(r => matchesFilter(r.status, filter.value)
    && (!onlyOnline.value || presence(r).state !== 'offline')
    && (!q || [r.callsign, r.rank?.name, r.orgUnit?.short].some(v => v?.toLowerCase().includes(q))))
})
const allCount = computed(() => rows.value.length)

/* Spalten-Sortierung (WUN-57): Klick auf den Kopf = aufsteigend, nochmal = absteigend, nochmal = Standard (höchster Rang zuerst) */
const COLUMNS: { key: MemberSortKey, label: string, hint: string }[] = [
  { key: 'name', label: 'NAME', hint: 'alphabetisch' },
  { key: 'rank', label: 'RANG', hint: 'nach Rangfolge, aufsteigend = niedrigster Rang zuerst' },
  { key: 'career', label: 'LAUFBAHN', hint: 'nach Reihenfolge der Laufbahnen, aufsteigend = Anwärter zuerst' },
  { key: 'posts', label: 'DIENSTPOSTEN', hint: 'alphabetisch' },
  { key: 'orgUnit', label: 'OE · BEREICH', hint: 'nach Reihenfolge im Organigramm' },
  { key: 'status', label: 'STATUS', hint: 'in der Reihenfolge der Filter' },
  { key: 'lastActive', label: 'ZULETZT AKTIV', hint: 'nach Datum, aufsteigend = am längsten her zuerst' },
]
const sort = ref<MemberSort | null>(null)
const sorted = computed(() => sortMembers(shown.value, sort.value))
const ariaSort = (key: MemberSortKey) => (sort.value?.key === key ? (sort.value.dir === 'asc' ? 'ascending' : 'descending') : undefined)
</script>

<template>
  <PortalPage title="Mitglieder">
    <div
      v-if="data"
      class="flex flex-col gap-5"
    >
      <!-- Neue Mitglieder -->
      <section
        v-if="data.work.onboard"
        aria-label="Anwärter anlegen"
        class="flex flex-col gap-2.5 rounded-[6px] border border-line bg-surface-200 px-5 py-3"
        data-testid="work-onboard"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <EuLabel class="text-ink-muted">
            NEUE MITGLIEDER
          </EuLabel>
          <EuButton
            variant="accent"
            size="s"
            :aria-expanded="onbOpen"
            @click="onbOpen = !onbOpen"
          >
            + Anwärter anlegen
          </EuButton>
        </div>
        <form
          v-if="onbOpen"
          class="flex flex-wrap items-end gap-2.5"
          @submit.prevent="createCandidate"
        >
          <EuField
            label="Name / Callsign (Pflicht)"
            size="s"
          >
            <EuInput
              v-model="form.callsign"
              size="s"
              name="callsign"
              maxlength="64"
              class="min-w-[200px]"
            />
          </EuField>
          <EuField
            label="Discord"
            size="s"
          >
            <EuInput
              v-model="form.discord"
              size="s"
              name="discord"
              maxlength="128"
              placeholder="Discord-ID oder @name"
              class="min-w-[180px]"
            />
          </EuField>
          <EuField
            label="Eintritt"
            size="s"
          >
            <EuInput
              v-model="form.joinedOn"
              size="s"
              type="date"
              name="joinedOn"
            />
          </EuField>
          <EuField
            label="Geworben von"
            size="s"
          >
            <EuInput
              v-model="form.recruitedBy"
              as="select"
              size="s"
              name="recruitedBy"
            >
              <option value="">
                —
              </option>
              <option
                v-for="p in byName"
                :key="p.id"
                :value="p.callsign"
              >
                {{ p.callsign }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="OE"
            size="s"
          >
            <EuInput
              v-model="form.orgUnitId"
              as="select"
              size="s"
              name="orgUnitId"
            >
              <option value="">
                Ohne Zuordnung
              </option>
              <option
                v-for="u in data.orgUnits.filter(x => x.kind !== 'unassigned')"
                :key="u.id"
                :value="String(u.id)"
              >
                {{ u.name }}
              </option>
            </EuInput>
          </EuField>
          <EuButton
            variant="primary"
            size="s"
            type="submit"
            :disabled="creating"
          >
            Anlegen
          </EuButton>
          <span class="flex-[1_1_100%] text-[12px] text-ink-dim">Wird als Anwärter (Rang Schütze) angelegt; Eintritt landet in der Dienstakte. Danach öffnet sich das Dossier mit der Aufnahme-Checkliste. Leeres Eintrittsdatum = heute. Eine Discord-ID (17–20 Ziffern) verbindet das Konto, die Person bestätigt es bei der ersten Anmeldung.</span>
          <span
            v-if="createError"
            role="alert"
            class="flex-[1_1_100%] text-[13px] text-warn-text"
          >{{ createError }}</span>
        </form>
      </section>

      <!-- Urlaubsanträge -->
      <EuCard
        v-if="data.work.leave?.length"
        class="rounded-[6px] border-[rgba(224,164,58,0.55)]"
        aria-label="Urlaubsanträge"
        data-testid="work-leave"
      >
        <template #head>
          <EuLabel class="text-[#E0A43A]">
            URLAUBSANTRÄGE · ZUR BESTÄTIGUNG
          </EuLabel>
        </template>
        <template #aside>
          <span class="font-mono text-[12px] text-ink-muted">{{ data.work.leave.length }} offen</span>
        </template>
        <ul class="m-0 list-none p-0">
          <li
            v-for="l in data.work.leave"
            :key="l.id"
            class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-t-surface-300 px-5 py-3"
            data-testid="leave-request"
          >
            <span class="text-[14px]"><NuxtLink
              :to="`/portal/mitglieder/${l.memberId}`"
              class="text-[14px] font-semibold text-ink no-underline"
            >{{ l.callsign }}</NuxtLink> <span class="ml-1.5 font-mono text-[#E0A43A]">{{ leaveRange(l) }}</span><br><span class="text-[12px] text-ink-muted">{{ l.reason || '—' }} · eingereicht am {{ fmtDay(String(l.requestedAt)) }}</span></span>
            <span class="flex gap-2">
              <EuButton
                variant="primary"
                size="s"
                :disabled="busy === `leave-${l.id}`"
                @click="decideLeave(l.id, true)"
              >Bestätigen</EuButton>
              <EuButton
                size="s"
                :disabled="busy === `leave-${l.id}`"
                @click="decideLeave(l.id, false)"
              >Ablehnen</EuButton>
            </span>
          </li>
        </ul>
      </EuCard>

      <!-- Discord-Zuordnungen -->
      <EuCard
        v-if="data.work.claims?.length"
        aria-label="Offene Discord-Zuordnungen"
        data-testid="work-claims"
      >
        <template #head>
          <EuLabel class="text-warn-text">
            DISCORD-ZUORDNUNGEN · ZUR BESTÄTIGUNG
          </EuLabel>
        </template>
        <template #aside>
          <span class="font-mono text-[12px] text-ink-muted">{{ data.work.claims.length }} offen</span>
        </template>
        <ul class="m-0 list-none p-0">
          <li
            v-for="c in data.work.claims"
            :key="c.id"
            class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-t-surface-300 px-5 py-3"
            data-testid="claim-request"
          >
            <span class="text-[14px]"><span class="font-mono text-ink-soft">{{ c.discordName }}</span> möchte zur Personalakte <strong>{{ c.callsign }}</strong><br><span class="text-[12px] text-ink-muted">{{ claimInfo(c.matchId) }} · angefragt am {{ fmtDay(String(c.createdAt)) }} · ID {{ c.discordId }}</span></span>
            <span class="flex items-center gap-2">
              <EuInput
                v-if="!c.matchId"
                v-model="claimTarget[c.id]"
                as="select"
                size="s"
                :aria-label="`Akte für ${c.discordName}`"
              >
                <option value="">Akte wählen …</option>
                <option
                  v-for="p in byName"
                  :key="p.id"
                  :value="String(p.id)"
                >{{ p.callsign }}</option>
              </EuInput>
              <EuButton
                variant="primary"
                size="s"
                :disabled="busy === `claim-${c.id}`"
                @click="decideClaim(c.id, true)"
              >Zuordnen</EuButton>
              <EuButton
                variant="danger"
                size="s"
                :disabled="busy === `claim-${c.id}`"
                @click="decideClaim(c.id, false)"
              >Ablehnen</EuButton>
            </span>
          </li>
        </ul>
        <p class="m-0 border-t border-t-line px-5 pb-3.5 pt-2.5 text-[12px] text-ink-muted">
          Prüfe vorher auf Discord, ob das Konto wirklich zu dieser Person gehört. Eine Zuordnung landet in der Dienstakte.
        </p>
      </EuCard>

      <!-- Inaktive anschreiben, als aktiv markieren (Recht person.activity) -->
      <EuCard
        v-if="data.work.inactive?.members.length"
        aria-label="Inaktive Mitglieder"
        data-testid="work-inactive"
      >
        <template #head>
          <EuLabel class="text-ink-soft">
            INAKTIV · SEIT ÜBER 45 TAGEN
          </EuLabel>
        </template>
        <template #aside>
          <span class="flex items-center gap-2">
            <span class="font-mono text-[12px] text-ink-muted">{{ data.work.inactive.members.length }}</span>
            <EuButton
              size="s"
              :aria-expanded="inactiveOpen"
              data-testid="inactive-toggle"
              @click="inactiveOpen = !inactiveOpen"
            >{{ inactiveOpen ? 'Einklappen' : 'Anzeigen' }}</EuButton>
            <EuButton
              size="s"
              variant="primary"
              data-testid="inactive-contact-all"
              @click="contactTargets = data.work.inactive.members"
            >Alle anschreiben</EuButton>
          </span>
        </template>
        <ul
          v-if="inactiveOpen"
          class="m-0 max-h-[420px] list-none overflow-y-auto p-0"
        >
          <li
            v-for="m in data.work.inactive.members"
            :key="m.id"
            class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-t-surface-300 px-5 py-2.5"
            data-testid="inactive-member"
          >
            <span class="flex flex-col text-[14px]">
              <span>
                <NuxtLink
                  :to="`/portal/mitglieder/${m.id}`"
                  class="font-semibold text-ink no-underline"
                >{{ m.callsign }}</NuxtLink>
                <span class="ml-1.5 font-mono text-[12px] text-ink-muted">{{ m.lastActiveOn ? `zuletzt aktiv ${fmtDay(m.lastActiveOn)} · vor ${m.days} Tagen` : 'nie aktiv erfasst' }}</span>
              </span>
              <span class="text-[12px] text-ink-dim">{{ m.discord ? '' : 'Kein bestätigtes Discord-Konto · ' }}{{ m.lastContact ? `angeschrieben am ${fmtWhen(m.lastContact.at)}${m.lastContact.by ? ` von ${m.lastContact.by}` : ''}` : 'noch nicht angeschrieben' }}</span>
            </span>
            <span class="flex gap-2">
              <EuButton
                size="s"
                :disabled="!m.discord"
                :title="m.discord ? 'Discord-Nachricht nach Vorlage schicken' : 'Ohne bestätigtes Discord-Konto geht das nicht'"
                @click="contactTargets = [m]"
              >Anschreiben</EuButton>
              <EuButton
                size="s"
                :disabled="busy === `active-${m.id}`"
                title="Zuletzt aktiv auf heute setzen"
                data-testid="inactive-mark"
                @click="markActive(m.id, m.callsign)"
              >Als aktiv markieren</EuButton>
              <EuButton
                size="s"
                variant="ghost"
                title="Bleibt im Verband, zählt aber nicht mehr als inaktiv"
                data-testid="inactive-exempt"
                @click="exemptTarget = m"
              >Ausklammern</EuButton>
            </span>
          </li>
        </ul>
        <p
          v-if="data.work.inactive.exempted"
          class="m-0 border-t border-t-line px-5 pb-3.5 pt-2.5 text-[12px] text-ink-muted"
        >
          {{ data.work.inactive.exempted }} ausgeklammert, siehe Filter „Ausgeklammert“. Zurücknehmen im Profil.
        </p>
      </EuCard>
      <ActivityExemptDialog
        v-if="exemptTarget"
        :member-id="exemptTarget.id"
        :callsign="exemptTarget.callsign"
        @close="exemptTarget = null"
        @done="exemptTarget = null; refresh()"
      />
      <InactiveContactDialog
        v-if="contactTargets && data.work.inactive"
        :targets="contactTargets"
        :template="data.work.inactive.template"
        @close="contactTargets = null"
        @sent="contactTargets = null; refresh()"
      />

      <!-- Filter und Suche -->
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <div
          class="flex flex-wrap gap-2"
          role="group"
          aria-label="Status-Filter"
        >
          <!-- Gewählter Filter: surface-300 mit accent-Rahmen (Token surface-300) -->
          <EuButton
            v-for="f in MEMBER_FILTERS"
            :key="f.key"
            :aria-pressed="filter === f.key"
            :data-testid="`filter-${f.key}`"
            class="min-h-10 border-line bg-transparent px-3.5 text-[13px] text-ink-soft aria-pressed:border-accent aria-pressed:bg-surface-300 aria-pressed:text-ink"
            @click="filter = f.key"
          >
            {{ f.label }}<span class="ml-2 font-mono font-normal text-ink-muted">{{ counts[f.key] }}</span>
          </EuButton>
          <EuButton
            :aria-pressed="onlyOnline"
            data-testid="filter-online"
            title="Nur wer gerade im Portal ist (online oder abwesend)"
            class="min-h-10 gap-2 border-line bg-transparent px-3.5 text-[13px] text-ink-soft aria-pressed:border-accent aria-pressed:bg-surface-300 aria-pressed:text-ink"
            @click="onlyOnline = !onlyOnline"
          >
            <PresenceDot
              state="online"
              aria-hidden="true"
            />Im Portal<span class="ml-0.5 font-mono font-normal text-ink-muted">{{ onlineCount }}</span>
          </EuButton>
        </div>
        <label class="flex items-center gap-2 text-[13px] text-ink-muted">Suchen
          <EuInput
            v-model="query"
            type="search"
            placeholder="Name, Rang oder OE"
            class="w-[240px] px-3"
            data-testid="member-search"
          />
        </label>
      </div>

      <!-- Liste -->
      <EuCard
        class="overflow-x-auto rounded-[6px]"
        aria-label="Mitgliederliste"
        data-testid="member-table"
      >
        <template #head>
          <EuLabel>MITGLIEDER</EuLabel>
        </template>
        <template #aside>
          <span class="flex items-center gap-2 font-mono text-[12px] text-ink-muted">
            <button
              v-if="sort"
              type="button"
              class="cursor-pointer text-ink-dim underline underline-offset-2 hover:text-ink-soft"
              data-testid="sort-reset"
              @click="sort = null"
            >Standardsortierung</button>
            {{ shown.length }} von {{ allCount }}
          </span>
        </template>
        <table class="w-full min-w-[900px] border-collapse text-[14px]">
          <thead>
            <tr class="text-left font-mono text-[11px] tracking-[0.08em] text-ink-dim">
              <th
                v-for="(c, i) in COLUMNS"
                :key="c.key"
                scope="col"
                class="p-0 font-medium"
                :aria-sort="ariaSort(c.key)"
              >
                <button
                  type="button"
                  class="inline-flex w-full cursor-pointer items-center gap-1 px-3 py-2.5 text-left font-medium tracking-[inherit] hover:text-ink-soft focus-visible:outline-2 focus-visible:outline-accent"
                  :class="[sort?.key === c.key ? 'text-ink' : '', i === 0 ? 'pl-5' : '', i === COLUMNS.length - 1 ? 'pr-5' : '']"
                  :title="`Sortieren ${c.hint}. Klick: aufsteigend, nochmal: absteigend, nochmal: Standard`"
                  :data-testid="`sort-${c.key}`"
                  @click="sort = nextMemberSort(sort, c.key)"
                >
                  {{ c.label }}
                  <EuGlyph
                    v-if="sort?.key === c.key"
                    :name="sort.dir === 'asc' ? 'chevron-up' : 'chevron-down'"
                    class="text-accent"
                  />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="p in sorted"
              :key="p.id"
              class="border-t border-line"
              :class="p.id === myId ? 'bg-accent-soft' : ''"
              data-testid="member-row"
            >
              <td class="py-1.5 pl-5 pr-3">
                <span class="inline-flex items-center gap-2.5">
                  <PresenceDot
                    :state="presence(p).state"
                    :idle-since="presence(p).idleSince"
                    :last-seen-at="p.lastSeenAt"
                  />
                  <NuxtLink
                    :to="`/portal/mitglieder/${p.id}`"
                    class="inline-flex min-h-9 items-center text-[14px] font-semibold text-ink underline decoration-line-strong underline-offset-4"
                  >{{ p.callsign }}</NuxtLink>
                </span>
              </td>
              <td class="px-3 py-2 text-ink-soft">
                <EuRankBadge :rank="p.rank" />
              </td>
              <td class="px-3 py-2 text-ink-muted">
                {{ p.career ?? '—' }}
              </td>
              <td class="px-3 py-2 text-ink-muted">
                {{ p.posts.join(', ') || '—' }}
              </td>
              <td class="px-3 py-2">
                <span class="inline-flex flex-wrap gap-1">
                  <OeTag :unit="p.orgUnit" />
                  <span
                    v-for="(sb, i) in p.staff"
                    :key="i"
                    :title="sb.label"
                    class="rounded-sm px-1.75 py-0.5 font-mono text-[11px]"
                    :style="chip(sb.color)"
                  >{{ sb.code }}</span>
                </span>
              </td>
              <td class="px-3 py-2">
                <EuStatusChip :status="p.status" />
              </td>
              <td class="py-2 pl-3 pr-5 font-mono text-[12px] text-ink-muted">
                {{ p.lastActiveOn ? fmtDay(p.lastActiveOn) : '—' }}
              </td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="!shown.length"
          class="m-0 px-5 py-4 text-ink-dim"
        >
          Niemand passt zu Filter und Suche.
        </p>
      </EuCard>
      <p class="m-0 text-[13px] text-ink-dim">
        Punkt vor dem Namen = Online-Status im Portal: grün online, gelb abwesend (5 Minuten ohne Eingabe), grau offline. Aktiv = in den letzten 45 Tagen bei einem Einsatz, eine Rückmeldung zu einer Mission (Ja, Später, Nein) oder von Hand als aktiv markiert. Ausgeklammert = bewusst inaktiv, bleibt aber im Verband. B1–B3 = Bereiche des Stabs (S1–S3), Details im Organigramm. Spaltenkopf anklicken sortiert: einmal aufsteigend, zweimal absteigend, dreimal wieder Standard (höchster Rang zuerst).
      </p>
    </div>
  </PortalPage>
</template>

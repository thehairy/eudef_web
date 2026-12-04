<script setup lang="ts">
/*
 * 03 Mitglieder, aufgebaut wie die Demo (Panel.dc.html, „03 MITGLIEDER: LISTE“):
 * „Neue Mitglieder“ (MG-04), Urlaubsanträge (MG-05), Discord-Zuordnungen (MG-07), Filter, Suche, Liste (MG-01, MG-02).
 */
import { countByFilter, matchesFilter, MEMBER_FILTERS, type MemberFilter } from '@eudef/domain'
import { apiError, chip, fmtDay } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Mitglieder · EUDEF', robots: 'noindex' })

const toast = useToast()
const { me } = useAuth()
const myId = computed(() => (me.value && me.value.state === 'member' ? me.value.member?.id : null))
const { data, refresh } = await useFetch('/api/members')

/* Neue Mitglieder: Anwärter anlegen */
const onbOpen = ref(false)
const form = reactive({ callsign: '', discord: '', joinedOn: '', recruitedBy: '', orgUnitId: '' as string })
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
    await navigateTo(`/portal/mitglieder/${id}`)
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
const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  return rows.value.filter(r => matchesFilter(r.status, filter.value)
    && (!q || [r.callsign, r.rank?.name, r.orgUnit?.short].some(v => v?.toLowerCase().includes(q))))
})
const allCount = computed(() => rows.value.length)

const fieldInput = 'min-height: 36px; padding: 0 8px; background: var(--bg)'
const th = 'padding: 10px 12px'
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
        class="flex flex-col gap-2.5 bg-surface-200 border border-line rounded-[6px] py-3 px-5"

        data-testid="work-onboard"
      >
        <div
          class="flex flex-wrap items-center gap-2 justify-between"
        >
          <span class="pt-label text-ink-muted">NEUE MITGLIEDER</span>
          <button
            class="min-h-9.5 py-0 px-3.5 rounded-md border border-accent bg-transparent text-accent-text text-[13px] font-semibold cursor-pointer"
            type="button"
            :aria-expanded="onbOpen"

            @click="onbOpen = !onbOpen"
          >
            + Anwärter anlegen
          </button>
        </div>
        <form
          v-if="onbOpen"
          class="flex flex-wrap gap-2.5 items-end"

          @submit.prevent="createCandidate"
        >
          <label class="pt-field-s">Name / Callsign (Pflicht)<input
            v-model="form.callsign"
            name="callsign"
            maxlength="64"
            class="pt-control text-[13px]"
            :style="`${fieldInput}; min-width: 200px`"
          ></label>
          <label class="pt-field-s">Discord<input
            v-model="form.discord"
            name="discord"
            maxlength="128"
            placeholder="Discord-ID oder @name"
            class="pt-control text-[13px]"
            :style="`${fieldInput}; min-width: 180px`"
          ></label>
          <label class="pt-field-s">Eintritt<input
            v-model="form.joinedOn"
            type="date"
            name="joinedOn"
            class="text-[13px] min-h-9 py-0 px-2 rounded-md border border-line-control bg-bg text-ink [color-scheme:dark]"
          ></label>
          <label class="pt-field-s">Geworben von<select
            v-model="form.recruitedBy"
            name="recruitedBy"
            class="pt-control text-[13px]"
            :style="fieldInput"
          >
            <option value="">—</option>
            <option
              v-for="p in byName"
              :key="p.id"
              :value="p.callsign"
            >{{ p.callsign }}</option>
          </select></label>
          <label class="pt-field-s">OE<select
            v-model="form.orgUnitId"
            name="orgUnitId"
            class="pt-control text-[13px]"
            :style="fieldInput"
          >
            <option value="">Ohne Zuordnung</option>
            <option
              v-for="u in data.orgUnits.filter(x => x.kind !== 'unassigned')"
              :key="u.id"
              :value="String(u.id)"
            >{{ u.name }}</option>
          </select></label>
          <button
            class="min-h-9 py-0 px-4 rounded-md border-0 bg-accent text-bg text-[13px] font-semibold cursor-pointer"
            type="submit"
            :disabled="creating"
          >
            Anlegen
          </button>
          <span
            class="text-ink-dim text-[12px] flex-[1_1_100%]"
          >Wird als Anwärter (Rang Schütze) angelegt; Eintritt landet in der Dienstakte. Danach öffnet sich das Dossier mit der Aufnahme-Checkliste. Leeres Eintrittsdatum = heute. Eine Discord-ID (17–20 Ziffern) verbindet das Konto, die Person bestätigt es bei der ersten Anmeldung.</span>
          <span
            v-if="createError"
            role="alert"
            class="text-warn-text text-[13px] flex-[1_1_100%]"
          >{{ createError }}</span>
        </form>
      </section>

      <!-- Urlaubsanträge -->
      <section
        v-if="data.work.leave?.length"
        class="bg-surface-200 border rounded-[6px] border-[rgba(224,164,58,0.55)]"
        aria-label="Urlaubsanträge"

        data-testid="work-leave"
      >
        <div
          class="pt-card-head flex flex-wrap gap-2 justify-between"
        >
          <span
            class="pt-label text-[#E0A43A]"
          >URLAUBSANTRÄGE · ZUR BESTÄTIGUNG</span><span class="font-mono text-ink-muted text-[12px]">{{ data.work.leave.length }} offen</span>
        </div>
        <ul class="list-none m-0 p-0">
          <li
            v-for="l in data.work.leave"
            :key="l.id"
            class="flex flex-wrap items-center gap-y-2 gap-x-4 justify-between py-3 px-5 border-t border-t-surface-300"

            data-testid="leave-request"
          >
            <span class="text-[14px]"><NuxtLink
              :to="`/portal/mitglieder/${l.memberId}`"
              class="text-ink text-[14px] font-bold no-underline"
            >{{ l.callsign }}</NuxtLink> <span
              class="font-mono text-[#E0A43A] ml-1.5"
            >{{ leaveRange(l) }}</span><br><span class="text-ink-muted text-[12px]">{{ l.reason || '—' }} · eingereicht am {{ fmtDay(String(l.requestedAt)) }}</span></span>
            <span class="flex gap-2">
              <button
                class="min-h-9 py-0 px-3.5 rounded-sm border-0 bg-accent text-bg text-[12px] font-semibold cursor-pointer"
                type="button"
                :disabled="busy === `leave-${l.id}`"

                @click="decideLeave(l.id, true)"
              >Bestätigen</button>
              <button
                type="button"
                :disabled="busy === `leave-${l.id}`"
                class="text-ink-soft text-[12px] font-semibold min-h-9 py-0 px-3.5 rounded-sm border border-line-control bg-transparent cursor-pointer"

                @click="decideLeave(l.id, false)"
              >Ablehnen</button>
            </span>
          </li>
        </ul>
      </section>

      <!-- Discord-Zuordnungen -->
      <section
        v-if="data.work.claims?.length"
        aria-label="Offene Discord-Zuordnungen"
        class="eu-card"
        data-testid="work-claims"
      >
        <div
          class="pt-card-head flex flex-wrap gap-2 justify-between"
        >
          <span class="pt-label text-warn-text">DISCORD-ZUORDNUNGEN · ZUR BESTÄTIGUNG</span><span class="font-mono text-ink-muted text-[12px]">{{ data.work.claims.length }} offen</span>
        </div>
        <ul class="list-none m-0 p-0">
          <li
            v-for="c in data.work.claims"
            :key="c.id"
            class="flex flex-wrap items-center gap-y-2 gap-x-4 justify-between py-3 px-5 border-t border-t-surface-300"

            data-testid="claim-request"
          >
            <span class="text-[14px]"><span class="font-mono text-ink-soft">{{ c.discordName }}</span> möchte zur Personalakte <strong>{{ c.callsign }}</strong><br><span class="text-ink-muted text-[12px]">{{ claimInfo(c.matchId) }} · angefragt am {{ fmtDay(String(c.createdAt)) }} · ID {{ c.discordId }}</span></span>
            <span class="flex items-center gap-2">
              <select
                v-if="!c.matchId"
                v-model="claimTarget[c.id]"
                class="pt-control text-[13px] min-h-9 py-0 px-2 bg-bg"

                :aria-label="`Akte für ${c.discordName}`"
              >
                <option value="">Akte wählen …</option>
                <option
                  v-for="p in byName"
                  :key="p.id"
                  :value="String(p.id)"
                >{{ p.callsign }}</option>
              </select>
              <button
                class="min-h-9 py-0 px-3 rounded-sm border-0 bg-accent text-bg text-[12px] font-semibold cursor-pointer"
                type="button"
                :disabled="busy === `claim-${c.id}`"

                @click="decideClaim(c.id, true)"
              >Zuordnen</button>
              <button
                type="button"
                :disabled="busy === `claim-${c.id}`"
                class="pt-btn-quiet text-danger-text text-[12px] min-h-9 py-0 px-3 rounded-sm"

                @click="decideClaim(c.id, false)"
              >Ablehnen</button>
            </span>
          </li>
        </ul>
        <p
          class="text-ink-muted text-[12px] m-0 px-5 pt-2.5 pb-3.5 border-t border-t-line"
        >
          Prüfe vorher auf Discord, ob das Konto wirklich zu dieser Person gehört. Eine Zuordnung landet in der Dienstakte.
        </p>
      </section>

      <!-- Filter und Suche -->
      <div
        class="flex flex-wrap items-center gap-2.5 justify-between"
      >
        <div
          class="flex flex-wrap gap-2"
          role="group"
          aria-label="Status-Filter"
        >
          <button
            v-for="f in MEMBER_FILTERS"
            :key="f.key"
            type="button"
            :aria-pressed="filter === f.key"
            :data-testid="`filter-${f.key}`"
            :style="`min-height: 40px; padding: 0 14px; border-radius: 4px; font-size: 13px; font-weight: 600; cursor: pointer; ${filter === f.key ? 'background: var(--surface-300); color: var(--ink); border: 1px solid var(--accent)' : 'background: transparent; color: var(--ink-soft); border: 1px solid var(--line)'}`"
            @click="filter = f.key"
          >
            {{ f.label }}<span
              class="font-mono text-ink-muted font-normal ml-2"
            >{{ counts[f.key] }}</span>
          </button>
        </div>
        <label class="text-ink-muted text-[13px] flex items-center gap-2">Suchen<input
          v-model="query"
          type="search"
          placeholder="Name, Rang oder OE"
          class="pt-control text-[14px] min-h-10 w-[240px] py-0 px-3 bg-bg"

          data-testid="member-search"
        ></label>
      </div>

      <!-- Liste -->
      <section
        class="bg-surface-200 border border-line rounded-[6px] overflow-x-auto"
        aria-label="Mitgliederliste"

        data-testid="member-table"
      >
        <div
          class="border-b border-line flex gap-2 py-3 px-5 justify-between"
        >
          <span class="pt-label text-ink-dim">MITGLIEDER</span><span class="font-mono text-ink-muted text-[12px]">{{ shown.length }} von {{ allCount }}</span>
        </div>
        <table
          class="text-[14px] w-full border-collapse min-w-[900px]"
        >
          <thead>
            <tr
              class="font-mono text-ink-dim text-[11px] text-left tracking-[0.08em]"
            >
              <th
                scope="col"
                class="font-medium py-2.5 px-5"
              >
                NAME
              </th>
              <th
                scope="col"
                class="font-medium"
                :style="th"
              >
                RANG
              </th>
              <th
                scope="col"
                class="font-medium"
                :style="th"
              >
                LAUFBAHN
              </th>
              <th
                scope="col"
                class="font-medium"
                :style="th"
              >
                DIENSTPOSTEN
              </th>
              <th
                scope="col"
                class="font-medium"
                :style="th"
              >
                OE · BEREICH
              </th>
              <th
                scope="col"
                class="font-medium"
                :style="th"
              >
                STATUS
              </th>
              <th
                scope="col"
                class="font-medium pr-5 pl-3 pt-2.5 pb-2.5"
              >
                ZULETZT AKTIV
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="p in shown"
              :key="p.id"
              :style="`border-top: 1px solid var(--line); ${p.id === myId ? 'background: var(--accent-soft)' : ''}`"
              data-testid="member-row"
            >
              <td class="py-1.5 px-5">
                <NuxtLink
                  :to="`/portal/mitglieder/${p.id}`"
                  class="text-ink text-[14px] font-semibold inline-flex items-center min-h-9 underline [text-decoration-color:var(--line-strong)] [text-underline-offset:4px]"
                >{{ p.callsign }}</NuxtLink>
              </td>
              <td
                class="text-ink-soft py-2 px-3"
              >
                <RankTag :rank="p.rank" />
              </td>
              <td
                class="text-ink-muted py-2 px-3"
              >
                {{ p.career ?? '—' }}
              </td>
              <td
                class="text-ink-muted py-2 px-3"
              >
                {{ p.posts.join(', ') || '—' }}
              </td>
              <td class="py-2 px-3">
                <span
                  class="gap-1 inline-flex flex-wrap"
                >
                  <OeTag :unit="p.orgUnit" />
                  <span
                    v-for="(sb, i) in p.staff"
                    :key="i"
                    :title="sb.label"
                    :style="`font-family: var(--font-mono); font-size: 11px; padding: 2px 7px; border-radius: 3px; ${chip(sb.color)}`"
                  >{{ sb.code }}</span>
                </span>
              </td>
              <td class="py-2 px-3">
                <StatusTag :status="p.status" />
              </td>
              <td
                class="font-mono text-ink-muted text-[12px] pr-5 pl-3 pt-2 pb-2"
              >
                {{ p.lastActiveOn ? fmtDay(p.lastActiveOn) : '—' }}
              </td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="!shown.length"
          class="text-ink-dim m-0 py-4 px-5"
        >
          Niemand passt zu Filter und Suche.
        </p>
      </section>
      <p class="text-ink-dim text-[13px] m-0">
        Aktiv = Einsatz in den letzten 45 Tagen. B1–B3 = Bereiche des Stabs (S1–S3), Details im Organigramm.
      </p>
    </div>
  </PortalPage>
</template>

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
      class="pt-col g-20"
    >
      <!-- Neue Mitglieder -->
      <section
        v-if="data.work.onboard"
        aria-label="Anwärter anlegen"
        class="pt-col g-10"
        style="background: var(--surface-200); border: 1px solid var(--line); border-radius: 6px; padding: 12px 20px"
        data-testid="work-onboard"
      >
        <div
          class="pt-wrap pt-center g-8"
          style="justify-content: space-between"
        >
          <span class="pt-label c-muted">NEUE MITGLIEDER</span>
          <button
            type="button"
            :aria-expanded="onbOpen"
            style="min-height: 38px; padding: 0 14px; border-radius: 4px; border: 1px solid var(--accent); background: transparent; color: var(--accent-text); font-size: 13px; font-weight: 600; cursor: pointer"
            @click="onbOpen = !onbOpen"
          >
            + Anwärter anlegen
          </button>
        </div>
        <form
          v-if="onbOpen"
          class="pt-wrap g-10"
          style="align-items: flex-end"
          @submit.prevent="createCandidate"
        >
          <label class="pt-field-s">Name / Callsign (Pflicht)<input
            v-model="form.callsign"
            name="callsign"
            maxlength="64"
            class="pt-control t-13"
            :style="`${fieldInput}; min-width: 200px`"
          ></label>
          <label class="pt-field-s">Discord<input
            v-model="form.discord"
            name="discord"
            maxlength="128"
            placeholder="Discord-ID oder @name"
            class="pt-control t-13"
            :style="`${fieldInput}; min-width: 180px`"
          ></label>
          <label class="pt-field-s">Eintritt<input
            v-model="form.joinedOn"
            type="date"
            name="joinedOn"
            class="t-13"
            style="min-height: 36px; padding: 0 8px; border-radius: 4px; border: 1px solid var(--line-control); background: var(--bg); color: var(--ink); color-scheme: dark"
          ></label>
          <label class="pt-field-s">Geworben von<select
            v-model="form.recruitedBy"
            name="recruitedBy"
            class="pt-control t-13"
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
            class="pt-control t-13"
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
            type="submit"
            :disabled="creating"
            style="min-height: 36px; padding: 0 16px; border-radius: 4px; border: none; background: var(--accent); color: var(--bg); font-size: 13px; font-weight: 600; cursor: pointer"
          >
            Anlegen
          </button>
          <span
            class="c-dim t-12"
            style="flex: 1 1 100%"
          >Wird als Anwärter (Rang Schütze) angelegt; Eintritt landet in der Dienstakte. Danach öffnet sich das Dossier mit der Aufnahme-Checkliste. Leeres Eintrittsdatum = heute. Eine Discord-ID (17–20 Ziffern) verbindet das Konto, die Person bestätigt es bei der ersten Anmeldung.</span>
          <span
            v-if="createError"
            role="alert"
            class="c-warn t-13"
            style="flex: 1 1 100%"
          >{{ createError }}</span>
        </form>
      </section>

      <!-- Urlaubsanträge -->
      <section
        v-if="data.work.leave?.length"
        aria-label="Urlaubsanträge"
        style="background: var(--surface-200); border: 1px solid var(--line); border-radius: 6px; border-color: rgba(224,164,58,0.55)"
        data-testid="work-leave"
      >
        <div
          class="pt-card-head pt-wrap g-8"
          style="justify-content: space-between"
        >
          <span
            class="pt-label"
            style="color: #E0A43A"
          >URLAUBSANTRÄGE · ZUR BESTÄTIGUNG</span><span class="eu-mono c-muted t-12">{{ data.work.leave.length }} offen</span>
        </div>
        <ul class="pt-list">
          <li
            v-for="l in data.work.leave"
            :key="l.id"
            class="pt-wrap pt-center"
            style="gap: 8px 16px; justify-content: space-between; padding: 12px 20px; border-top: 1px solid var(--surface-300)"
            data-testid="leave-request"
          >
            <span class="t-14"><NuxtLink
              :to="`/portal/mitglieder/${l.memberId}`"
              class="c-ink t-14"
              style="font-weight: 700; text-decoration: none"
            >{{ l.callsign }}</NuxtLink> <span
              class="eu-mono"
              style="color: #E0A43A; margin-left: 6px"
            >{{ leaveRange(l) }}</span><br><span class="c-muted t-12">{{ l.reason || '—' }} · eingereicht am {{ fmtDay(String(l.requestedAt)) }}</span></span>
            <span class="pt-flex g-8">
              <button
                type="button"
                :disabled="busy === `leave-${l.id}`"
                style="min-height: 36px; padding: 0 14px; border-radius: 3px; border: none; background: var(--accent); color: var(--bg); font-size: 12px; font-weight: 600; cursor: pointer"
                @click="decideLeave(l.id, true)"
              >Bestätigen</button>
              <button
                type="button"
                :disabled="busy === `leave-${l.id}`"
                class="c-soft t-12 fw-600"
                style="min-height: 36px; padding: 0 14px; border-radius: 3px; border: 1px solid var(--line-control); background: transparent; cursor: pointer"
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
          class="pt-card-head pt-wrap g-8"
          style="justify-content: space-between"
        >
          <span class="pt-label c-warn">DISCORD-ZUORDNUNGEN · ZUR BESTÄTIGUNG</span><span class="eu-mono c-muted t-12">{{ data.work.claims.length }} offen</span>
        </div>
        <ul class="pt-list">
          <li
            v-for="c in data.work.claims"
            :key="c.id"
            class="pt-wrap pt-center"
            style="gap: 8px 16px; justify-content: space-between; padding: 12px 20px; border-top: 1px solid var(--surface-300)"
            data-testid="claim-request"
          >
            <span class="t-14"><span class="eu-mono c-soft">{{ c.discordName }}</span> möchte zur Personalakte <strong>{{ c.callsign }}</strong><br><span class="c-muted t-12">{{ claimInfo(c.matchId) }} · angefragt am {{ fmtDay(String(c.createdAt)) }} · ID {{ c.discordId }}</span></span>
            <span class="pt-flex pt-center g-8">
              <select
                v-if="!c.matchId"
                v-model="claimTarget[c.id]"
                class="pt-control t-13"
                style="min-height: 36px; padding: 0 8px; background: var(--bg)"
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
                type="button"
                :disabled="busy === `claim-${c.id}`"
                style="min-height: 36px; padding: 0 12px; border-radius: 3px; border: none; background: var(--accent); color: var(--bg); font-size: 12px; font-weight: 600; cursor: pointer"
                @click="decideClaim(c.id, true)"
              >Zuordnen</button>
              <button
                type="button"
                :disabled="busy === `claim-${c.id}`"
                class="pt-btn-quiet c-danger t-12"
                style="min-height: 36px; padding: 0 12px; border-radius: 3px"
                @click="decideClaim(c.id, false)"
              >Ablehnen</button>
            </span>
          </li>
        </ul>
        <p
          class="c-muted t-12 m-0"
          style="padding: 10px 20px 14px; border-top: 1px solid var(--line)"
        >
          Prüfe vorher auf Discord, ob das Konto wirklich zu dieser Person gehört. Eine Zuordnung landet in der Dienstakte.
        </p>
      </section>

      <!-- Filter und Suche -->
      <div
        class="pt-wrap pt-center g-10"
        style="justify-content: space-between"
      >
        <div
          class="pt-wrap g-8"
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
              class="eu-mono c-muted"
              style="font-weight: 400; margin-left: 8px"
            >{{ counts[f.key] }}</span>
          </button>
        </div>
        <label class="c-muted t-13 pt-flex pt-center g-8">Suchen<input
          v-model="query"
          type="search"
          placeholder="Name, Rang oder OE"
          class="pt-control t-14"
          style="min-height: 40px; width: 240px; padding: 0 12px; background: var(--bg)"
          data-testid="member-search"
        ></label>
      </div>

      <!-- Liste -->
      <section
        aria-label="Mitgliederliste"
        style="background: var(--surface-200); border: 1px solid var(--line); border-radius: 6px; overflow-x: auto"
        data-testid="member-table"
      >
        <div
          class="pt-divider pt-flex g-8"
          style="padding: 12px 20px; justify-content: space-between"
        >
          <span class="pt-label c-dim">MITGLIEDER</span><span class="eu-mono c-muted t-12">{{ shown.length }} von {{ allCount }}</span>
        </div>
        <table
          class="t-14"
          style="width: 100%; border-collapse: collapse; min-width: 900px"
        >
          <thead>
            <tr
              class="eu-mono c-dim t-11"
              style="text-align: left; letter-spacing: 0.08em"
            >
              <th
                scope="col"
                class="fw-500"
                style="padding: 10px 20px"
              >
                NAME
              </th>
              <th
                scope="col"
                class="fw-500"
                :style="th"
              >
                RANG
              </th>
              <th
                scope="col"
                class="fw-500"
                :style="th"
              >
                LAUFBAHN
              </th>
              <th
                scope="col"
                class="fw-500"
                :style="th"
              >
                DIENSTPOSTEN
              </th>
              <th
                scope="col"
                class="fw-500"
                :style="th"
              >
                OE · BEREICH
              </th>
              <th
                scope="col"
                class="fw-500"
                :style="th"
              >
                STATUS
              </th>
              <th
                scope="col"
                class="fw-500"
                style="padding: 10px 20px 10px 12px"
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
              <td style="padding: 6px 20px">
                <NuxtLink
                  :to="`/portal/mitglieder/${p.id}`"
                  class="c-ink t-14 fw-600"
                  style="display: inline-flex; align-items: center; min-height: 36px; text-decoration: underline; text-decoration-color: var(--line-strong); text-underline-offset: 4px"
                >{{ p.callsign }}</NuxtLink>
              </td>
              <td
                class="c-soft"
                style="padding: 8px 12px"
              >
                <RankTag :rank="p.rank" />
              </td>
              <td
                class="c-muted"
                style="padding: 8px 12px"
              >
                {{ p.career ?? '—' }}
              </td>
              <td
                class="c-muted"
                style="padding: 8px 12px"
              >
                {{ p.posts.join(', ') || '—' }}
              </td>
              <td style="padding: 8px 12px">
                <span
                  class="g-4"
                  style="display: inline-flex; flex-wrap: wrap"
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
              <td style="padding: 8px 12px">
                <StatusTag :status="p.status" />
              </td>
              <td
                class="eu-mono c-muted t-12"
                style="padding: 8px 20px 8px 12px"
              >
                {{ p.lastActiveOn ? fmtDay(p.lastActiveOn) : '—' }}
              </td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="!shown.length"
          class="c-dim m-0"
          style="padding: 16px 20px"
        >
          Niemand passt zu Filter und Suche.
        </p>
      </section>
      <p class="c-dim t-13 m-0">
        Aktiv = Einsatz in den letzten 45 Tagen. B1–B3 = Bereiche des Stabs (S1–S3), Details im Organigramm.
      </p>
    </div>
  </PortalPage>
</template>

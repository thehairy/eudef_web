<script setup lang="ts">
/*
 * 03 Mitglieder: Liste für alle, darüber je nach Recht die Arbeitsbereiche
 * „Anwärter aufnehmen“ (MG-04), „Urlaubsanträge“ (MG-05) und „Discord-Zuordnungen“ (MG-07).
 */
import { apiError, fmtDay, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Mitglieder · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh } = await useFetch('/api/members')

/* Anwärter aufnehmen */
const form = reactive({ callsign: '', discord: '', joinedOn: '', recruitedBy: '', orgUnitId: '' as string })
const creating = ref(false)
const createError = ref('')
async function createCandidate() {
  createError.value = ''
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

const people = computed(() => [...(data.value?.rows ?? [])].sort((a, b) => a.callsign.localeCompare(b.callsign, 'de')))
const leaveText = (l: { fromOn: string | null, toOn: string | null }) =>
  l.fromOn && l.toOn ? `${fmtDay(l.fromOn)} – ${fmtDay(l.toOn)}` : l.fromOn ? `ab ${fmtDay(l.fromOn)} (bis auf Weiteres)` : 'laufend'
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader
      no="03 · MITGLIEDER"
      title="Mitglieder"
    />

    <div
      v-if="data"
      class="flex flex-wrap gap-6"
    >
      <!-- Anwärter aufnehmen -->
      <section
        v-if="data.work.onboard"
        class="eu-card flex min-w-0 flex-[1_1_380px] flex-col gap-4 p-5"
        data-testid="work-onboard"
      >
        <div>
          <p class="type-label text-ink-dim">
            NEUE MITGLIEDER
          </p>
          <h2 class="type-heading-s mt-1 uppercase">
            Anwärter aufnehmen
          </h2>
        </div>
        <form
          class="grid grid-cols-2 gap-3"
          @submit.prevent="createCandidate"
        >
          <label class="col-span-2 flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Name / Callsign *</span>
            <input
              v-model="form.callsign"
              class="eu-control"
              required
              maxlength="64"
              name="callsign"
            >
          </label>
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Discord (ID oder Name)</span>
            <input
              v-model="form.discord"
              class="eu-control"
              name="discord"
              maxlength="128"
            >
          </label>
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Eintritt (leer = heute)</span>
            <input
              v-model="form.joinedOn"
              type="date"
              class="eu-control"
              name="joinedOn"
            >
          </label>
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Geworben von</span>
            <input
              v-model="form.recruitedBy"
              class="eu-control"
              name="recruitedBy"
              maxlength="128"
            >
          </label>
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">OE</span>
            <select
              v-model="form.orgUnitId"
              class="eu-control"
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
                {{ u.short }}
              </option>
            </select>
          </label>
          <p class="col-span-2 type-caption text-ink-dim">
            Eine Discord-ID (17–20 Ziffern) verbindet das Konto; die Person bestätigt es bei der ersten Anmeldung. Ein Name wird nur gemerkt.
          </p>
          <p
            v-if="createError"
            class="col-span-2 type-body-s text-danger-text"
            role="alert"
          >
            {{ createError }}
          </p>
          <div class="col-span-2">
            <UButton
              type="submit"
              :loading="creating"
              label="Als Anwärter aufnehmen"
            />
          </div>
        </form>
        <div v-if="data.work.onboard.candidates.length">
          <p class="type-label text-ink-dim">
            IN AUFNAHME
          </p>
          <ul class="mt-2 flex flex-col divide-y divide-line">
            <li
              v-for="c in data.work.onboard.candidates"
              :key="c.id"
              class="flex items-center justify-between gap-3 py-2 type-body-s"
            >
              <NuxtLink
                :to="`/portal/mitglieder/${c.id}`"
                class="font-semibold hover:text-accent-text"
              >{{ c.callsign }}</NuxtLink>
              <span class="type-data text-ink-muted">seit {{ fmtDay(c.joinedOn) }} · {{ c.done }} / {{ c.of }}</span>
            </li>
          </ul>
        </div>
      </section>

      <!-- Urlaubsanträge -->
      <section
        v-if="data.work.leave"
        class="eu-card flex min-w-0 flex-[1_1_380px] flex-col gap-3 p-5"
        data-testid="work-leave"
      >
        <div>
          <p class="type-label text-ink-dim">
            ZUR BESTÄTIGUNG
          </p>
          <h2 class="type-heading-s mt-1 uppercase">
            Urlaubsanträge
          </h2>
        </div>
        <p
          v-if="!data.work.leave.length"
          class="type-body-s text-ink-dim"
        >
          Keine offenen Anträge.
        </p>
        <ul class="flex flex-col divide-y divide-line">
          <li
            v-for="l in data.work.leave"
            :key="l.id"
            class="flex flex-wrap items-center justify-between gap-3 py-3"
            data-testid="leave-request"
          >
            <div class="type-body-s">
              <NuxtLink
                :to="`/portal/mitglieder/${l.memberId}`"
                class="font-semibold hover:text-accent-text"
              >{{ l.callsign }}</NuxtLink>
              <span class="text-ink-soft"> · {{ leaveText(l) }}</span>
              <p
                v-if="l.reason"
                class="text-ink-muted"
              >
                {{ l.reason }}
              </p>
              <p class="type-caption text-ink-dim">
                beantragt {{ fmtWhen(l.requestedAt) }}
              </p>
            </div>
            <div class="flex gap-2">
              <UButton
                size="sm"
                label="Bestätigen"
                :loading="busy === `leave-${l.id}`"
                @click="decideLeave(l.id, true)"
              />
              <UButton
                size="sm"
                variant="outline"
                color="neutral"
                label="Ablehnen"
                :disabled="busy === `leave-${l.id}`"
                @click="decideLeave(l.id, false)"
              />
            </div>
          </li>
        </ul>
      </section>

      <!-- Discord-Zuordnungen -->
      <section
        v-if="data.work.claims"
        class="eu-card flex min-w-0 flex-[1_1_380px] flex-col gap-3 p-5"
        data-testid="work-claims"
      >
        <div>
          <p class="type-label text-ink-dim">
            ZUR BESTÄTIGUNG
          </p>
          <h2 class="type-heading-s mt-1 uppercase">
            Discord-Zuordnungen
          </h2>
          <p class="type-caption mt-1 text-ink-dim">
            Vorher auf Discord prüfen, ob das Konto wirklich zur Person gehört.
          </p>
        </div>
        <p
          v-if="!data.work.claims.length"
          class="type-body-s text-ink-dim"
        >
          Keine offenen Anfragen.
        </p>
        <ul class="flex flex-col divide-y divide-line">
          <li
            v-for="c in data.work.claims"
            :key="c.id"
            class="flex flex-col gap-2 py-3"
            data-testid="claim-request"
          >
            <div class="type-body-s">
              <span class="font-semibold">{{ c.discordName }}</span>
              <span class="type-data text-ink-dim"> · {{ c.discordId }}</span>
              <p class="text-ink-soft">
                möchte Akte „{{ c.callsign }}“ · {{ fmtWhen(c.createdAt) }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <select
                v-model="claimTarget[c.id]"
                class="eu-control"
                :aria-label="`Akte für ${c.discordName}`"
              >
                <option value="">
                  {{ c.matchCallsign ? `Akte ${c.matchCallsign}` : 'Akte wählen …' }}
                </option>
                <option
                  v-for="p in people"
                  :key="p.id"
                  :value="String(p.id)"
                >
                  {{ p.callsign }}
                </option>
              </select>
              <UButton
                size="sm"
                label="Zuordnen"
                :loading="busy === `claim-${c.id}`"
                @click="decideClaim(c.id, true)"
              />
              <UButton
                size="sm"
                variant="outline"
                color="neutral"
                label="Ablehnen"
                :disabled="busy === `claim-${c.id}`"
                @click="decideClaim(c.id, false)"
              />
            </div>
          </li>
        </ul>
      </section>
    </div>

    <MemberTable
      v-if="data"
      :rows="data.rows"
    />
  </div>
</template>

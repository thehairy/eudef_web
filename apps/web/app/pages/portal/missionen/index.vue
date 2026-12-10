<script setup lang="ts">
/*
 * 02 Missionen (MI-01 bis MI-04): anstehende Einsätze als Karten mit Kartenmotiv, wartende bzw. abgelehnte
 * eigene Missionen (mit „AAR ausstehend“), eigene Entwürfe, darunter vergangene Einsätze mit Link zum Einsatz und AAR.
 */
import { LIVE_POLL_SLOW_MS } from '@eudef/domain'
import { apiError, fmtDay } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Missionen · EUDEF', robots: 'noindex' })

const { data, refresh } = await useFetch('/api/missions')
/* Live-Aktualisierung: neue, geänderte oder beendete Missionen und Anmeldezahlen ohne Neuladen */
useLiveRefresh(['missions'], () => refresh(), { interval: LIVE_POLL_SLOW_MS })
const dateFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const day = (d: string | Date) => dateFmt.format(new Date(d)).replace(',', '')
const weekday = (d: string) => new Intl.DateTimeFormat('de-DE', { weekday: 'short' }).format(new Date(`${d}T12:00:00Z`))
const toast = useToast()

/* Eigene Entwürfe aus „Mission erstellen“ (automatisch gespeichert) */
const { data: drafts, refresh: refreshDrafts } = await useFetch('/api/mission-drafts', { key: 'mission-drafts', immediate: !!data.value?.canCreate, default: () => [] })
const editedFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const deleteAsk = ref<number | null>(null)
const draftBusy = ref(false)
async function draftAction(id: number, action: 'copy' | 'delete') {
  draftBusy.value = true
  try {
    if (action === 'copy') await $fetch('/api/mission-drafts', { method: 'POST', body: { copyOf: id } })
    else await $fetch(`/api/mission-drafts/${id}`, { method: 'DELETE' })
    toast.add({ title: action === 'copy' ? 'Entwurf kopiert.' : 'Entwurf gelöscht.', color: 'success' })
    deleteAsk.value = null
    await refreshDrafts()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    draftBusy.value = false
  }
}
/* Vergangene Einsätze: erste Seite kommt mit /api/missions, weitere Seiten und Suche über /api/missions/past */
type PastRow = NonNullable<typeof data.value>['past'][number]
const past = ref<PastRow[]>(data.value?.past ?? [])
const pastTotal = ref(data.value?.pastTotal ?? 0)
const pastQuery = ref('')
const pastBusy = ref(false)
let pastSeq = 0
async function loadPast(reset: boolean) {
  const seq = ++pastSeq
  pastBusy.value = true
  try {
    const r = await $fetch('/api/missions/past', { query: { offset: reset ? 0 : past.value.length, q: pastQuery.value.trim() || undefined } })
    if (seq !== pastSeq) return
    past.value = reset ? r.items : [...past.value, ...r.items.filter(i => !past.value.some(p => p.id === i.id))]
    pastTotal.value = r.total
  }
  catch (e) {
    if (seq === pastSeq) toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    if (seq === pastSeq) pastBusy.value = false
  }
}
let pastTimer: ReturnType<typeof setTimeout> | undefined
watch(pastQuery, () => {
  clearTimeout(pastTimer)
  pastTimer = setTimeout(() => loadPast(true), 300)
})
onBeforeUnmount(() => clearTimeout(pastTimer))
const cards = computed(() => [...(data.value?.waiting ?? []), ...(data.value?.upcoming ?? [])].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt)))
</script>

<template>
  <PortalPage title="Missionen">
    <SectionTitle title="Anstehende Einsätze">
      <EuButton
        v-if="data?.canCreate"
        to="/portal/missionen/neu"
        variant="primary"
        data-testid="mission-create"
      >
        + Mission erstellen
      </EuButton>
    </SectionTitle>
    <p
      v-if="!cards.length"
      class="m-0 mb-8 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
    >
      Gerade ist keine Mission angesetzt.
    </p>
    <ul class="m-0 mb-10 grid list-none grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4 p-0">
      <li
        v-for="m in cards"
        :key="m.id"
      >
        <NuxtLink
          :to="`/portal/missionen/${m.id}`"
          class="flex h-full flex-col overflow-hidden rounded-md border border-t-[3px] border-line bg-surface-200 text-ink no-underline hover:border-line-control"
          :style="{ borderTopColor: m.typeColor }"
          :data-testid="`mission-card-${m.id}`"
        >
          <EuMapArt
            :name="m.map"
            :biome="m.biome"
            :image="m.image"
            :width="640"
            :height="170"
            class="h-[86px]"
          />
          <div class="flex flex-1 flex-col gap-3 p-5">
            <div class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-2">
                <span
                  v-if="m.eventNo"
                  class="font-mono text-[12px] font-medium text-ink-soft"
                >#{{ m.eventNo }}</span>
                <EuTypeChip :type="m.type" />
                <EuChip
                  v-if="m.running"
                  variant="ok"
                >Läuft</EuChip>
              </span>
              <span class="font-mono text-[12px] text-ink-muted">{{ day(m.startsAt) }}</span>
            </div>
            <h3 class="m-0 font-display text-[24px] font-bold uppercase leading-tight">
              {{ m.title }}
            </h3>
            <EuChip
              v-if="m.status === 'rejected'"
              variant="danger"
              class="self-start whitespace-normal"
            >
              Abgelehnt{{ m.rejection ? ` von ${m.rejection.by}: „${m.rejection.reason}“` : '' }}
            </EuChip>
            <EuChip
              v-else-if="m.aarPending"
              variant="pending"
              class="self-start"
              data-testid="chip-aar-pending"
            >
              AAR ausstehend
            </EuChip>
            <EuChip
              v-else-if="m.pending"
              variant="gold"
              class="self-start whitespace-normal"
            >
              Genehmigung ausstehend · Anmeldung gesperrt
            </EuChip>
            <p class="m-0 text-[13px] text-ink-muted">
              {{ m.map }}<template v-if="m.zeus">
                · Hauptzeus {{ m.zeus }}
              </template>
            </p>
            <div class="mt-auto flex items-center justify-between">
              <span class="font-mono text-[13px]">{{ m.slots.filled }} / {{ m.slots.total }} Slots belegt</span>
              <EuChip
                v-if="m.mine"
                variant="ok"
              >Geslottet</EuChip>
              <EuStatusChip
                v-else
                :status="m.signup === 'yes' ? 'Ja' : m.signup === 'later' ? 'Später' : m.signup === 'no' ? 'Nein' : m.signup === 'reserve' ? 'Reserve' : m.signup === 'leave' ? 'Urlaub' : 'Offen'"
              />
            </div>
          </div>
        </NuxtLink>
      </li>
    </ul>

    <template v-if="drafts.length">
      <SectionTitle title="Meine Entwürfe" />
      <EuCard
        class="mb-10"
        data-testid="mission-drafts"
      >
        <ul class="m-0 list-none p-0">
          <li
            v-for="d in drafts"
            :key="d.id"
            class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3 text-[14px] last:border-b-0"
            data-testid="mission-draft"
          >
            <span class="w-28 shrink-0 whitespace-nowrap font-mono text-[12px] text-ink-soft">
              <template v-if="d.day">{{ weekday(d.day) }} {{ fmtDay(d.day) }}</template>
              <span
                v-else
                class="text-ink-muted"
              >Termin offen</span>
            </span>
            <span class="flex min-w-0 flex-[1_1_220px] flex-wrap items-center gap-2">
              <NuxtLink
                :to="`/portal/missionen/neu?entwurf=${d.id}`"
                class="min-w-0 font-semibold text-ink no-underline hover:underline"
                :class="d.title ? '' : 'italic text-ink-muted'"
              >{{ d.title || 'Ohne Titel' }}</NuxtLink>
              <EuTypeChip
                :type="d.type"
                size="s"
              />
            </span>
            <span class="whitespace-nowrap font-mono text-[12px] text-ink-muted">
              bearbeitet {{ editedFmt.format(new Date(d.updatedAt)).replace(',', ' ·') }}
            </span>
            <span class="ml-auto flex flex-wrap gap-1.5">
              <template v-if="deleteAsk !== d.id">
                <EuButton
                  size="s"
                  variant="primary"
                  :to="`/portal/missionen/neu?entwurf=${d.id}`"
                >Fortsetzen</EuButton>
                <EuButton
                  size="s"
                  :disabled="draftBusy"
                  data-testid="draft-copy"
                  @click="draftAction(d.id, 'copy')"
                >Kopieren</EuButton>
                <EuButton
                  size="s"
                  variant="ghost"
                  data-testid="draft-delete"
                  @click="deleteAsk = d.id"
                >Löschen</EuButton>
              </template>
              <template v-else>
                <EuButton
                  size="s"
                  variant="danger"
                  :disabled="draftBusy"
                  data-testid="draft-delete-confirm"
                  @click="draftAction(d.id, 'delete')"
                >Entwurf löschen</EuButton>
                <EuButton
                  size="s"
                  @click="deleteAsk = null"
                >Abbrechen</EuButton>
              </template>
            </span>
          </li>
        </ul>
      </EuCard>
    </template>

    <SectionTitle title="Vergangene Einsätze & AAR">
      <label class="flex items-center gap-2 text-[13px] text-ink-muted">Suchen
        <EuInput
          v-model="pastQuery"
          type="search"
          placeholder="Titel, Karte, Zeus oder #Nr."
          class="w-[240px] max-w-full px-3"
          data-testid="past-search"
        />
      </label>
    </SectionTitle>
    <EuCard>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[720px] border-collapse text-[14px]">
          <thead>
            <tr class="text-left">
              <th
                v-for="h in ['Datum', 'Einsatz', 'Karte', 'Zeus', 'Teiln.', ...(data?.canCreate ? [''] : [])]"
                :key="h"
                class="border-b border-line px-5 py-3 font-mono text-[11px] font-normal uppercase tracking-[0.12em] text-ink-muted"
              >
                {{ h }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="p in past"
              :key="p.id"
              class="border-b border-line last:border-b-0"
            >
              <td class="whitespace-nowrap px-5 py-3 font-mono text-[12px] text-ink-soft">
                {{ weekday(p.date) }} {{ fmtDay(p.date) }}
              </td>
              <td class="px-5 py-3">
                <span
                  v-if="p.eventNo"
                  class="mr-2 font-mono text-[12px] text-ink-soft"
                >#{{ p.eventNo }}</span>
                <NuxtLink
                  :to="`/portal/einsaetze/${p.id}`"
                  class="mr-2 font-semibold text-ink no-underline hover:underline"
                  :data-testid="`past-${p.id}`"
                >{{ p.title }}</NuxtLink>
                <EuTypeChip
                  :type="p.type"
                  size="s"
                />
              </td>
              <td class="px-5 py-3">
                <span class="flex items-center gap-2.5">
                  <EuMapArt
                    :name="p.map"
                    :biome="p.biome"
                    :image="p.image"
                    :width="96"
                    :height="36"
                    class="h-4.5 w-12 rounded-xs"
                  />
                  {{ p.map || '–' }}
                </span>
              </td>
              <td class="px-5 py-3 text-ink-soft">
                {{ p.zeus || '–' }}
              </td>
              <td class="px-5 py-3 font-mono">
                {{ p.participants }}
              </td>
              <td
                v-if="data?.canCreate"
                class="px-5 py-2 text-right"
              >
                <EuButton
                  v-if="p.missionId"
                  size="s"
                  variant="ghost"
                  :to="`/portal/missionen/neu?kopie=${p.missionId}`"
                  title="Slotliste, Briefing und Eckdaten in einen neuen Entwurf übernehmen"
                  :data-testid="`past-copy-${p.id}`"
                >
                  Als Entwurf kopieren
                </EuButton>
              </td>
            </tr>
            <tr v-if="!past.length">
              <td
                :colspan="data?.canCreate ? 6 : 5"
                class="px-5 py-4 text-ink-muted"
              >
                {{ pastQuery.trim() ? 'Kein vergangener Einsatz passt zur Suche.' : 'Noch keine vergangenen Einsätze.' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="past.length"
        class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3"
      >
        <span
          class="font-mono text-[12px] text-ink-muted"
          data-testid="past-count"
        >{{ past.length }} von {{ pastTotal }} angezeigt</span>
        <EuButton
          v-if="past.length < pastTotal"
          size="s"
          :disabled="pastBusy"
          data-testid="past-more"
          @click="loadPast(false)"
        >
          {{ pastBusy ? 'Lädt …' : `Weitere ${Math.min(30, pastTotal - past.length)} laden` }}
        </EuButton>
      </div>
    </EuCard>
  </PortalPage>
</template>

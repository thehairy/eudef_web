<script setup lang="ts">
/*
 * 06.4 Ränge & Beförderung (Recht „Ränge & Beförderungsordnung bearbeiten“, AD-14, AD-15), aufgebaut wie die Demo:
 * Ø Missionsdauer, Berechnung, Ranggruppen-Reihenfolge, je Laufbahn die Ränge mit Voraussetzungen, Faktor, festen Tagen,
 * Ernennung, Funktion, Bemerkung, Zusatzanforderung und Abzeichen. Jede Änderung wird beim Verlassen des Feldes gespeichert.
 */
import { DEFAULT_PROMOTION_AREA_LABELS } from '@eudef/domain'
import { apiError, chip } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Ränge & Beförderung · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/ranks')
type Data = NonNullable<typeof data.value>
type Rank = Data['tracks'][number]['ranks'][number]
/* Kürzel der Bereiche aus 06.2 (Rollen & Bereiche) */
const reqFields = computed(() => {
  const L = data.value?.labels ?? DEFAULT_PROMOTION_AREA_LABELS
  return [['kiHours', `+${L.ki.code} (h)`], ['kiTotalHours', `Σ${L.ki.code} (h)`], ['leadHours', `${L.lead.code} (h)`], ['platoonLeadHours', `${L.platoonLead.code} (h)`], ['missionSupportHours', `${L.missionSupport.code} (h)`]] as const
})

const busy = ref(false)
async function send(action: Record<string, unknown>, done?: string) {
  busy.value = true
  try {
    const res = await $fetch('/api/admin/ranks', { method: 'POST', body: action })
    if (done) toast.add({ title: done, color: 'success' })
    await refresh()
    return res
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refresh()
    return null
  }
  finally {
    busy.value = false
  }
}
const val = (e: Event) => (e.target as HTMLInputElement).value
const numOr = (v: string, d: number) => {
  const n = Number(v.replace(',', '.'))
  return v.trim() === '' ? d : Number.isFinite(n) && n >= 0 ? n : d
}
const numNull = (v: string) => {
  const n = Number(v.replace(',', '.'))
  return v.trim() === '' || v.trim() === '/' || !Number.isFinite(n) ? null : n
}
const de = (n: number | null) => (n == null ? '' : String(n).replace('.', ','))

const trackId = ref<number | null>(null)
watch(data, (d) => {
  if (d && !d.tracks.some(t => t.id === trackId.value)) trackId.value = d.tracks[0]?.id ?? null
}, { immediate: true })
const track = computed(() => data.value?.tracks.find(t => t.id === trackId.value) ?? null)
const tabs = computed(() => (data.value?.tracks ?? []).map(t => ({ key: String(t.id), label: t.name })))
const tabKey = computed({ get: () => String(trackId.value ?? ''), set: (v: string) => (trackId.value = Number(v)) })
const groupOf = (id: number) => data.value?.groups.find(g => g.id === id)
const open = ref<number | null>(null)

function update(r: Rank, patch: Partial<Rank>) {
  const x = { ...r, ...patch }
  return send({
    type: 'rank.update', id: r.id, name: x.name, abbr: x.abbr, groupId: x.groupId,
    kiHours: x.kiHours, kiTotalHours: x.kiTotalHours, leadHours: x.leadHours, platoonLeadHours: x.platoonLeadHours, missionSupportHours: x.missionSupportHours,
    minTimeFactor: x.minTimeFactor, fixedMinDays: x.fixedMinDays, fixedRegularDays: x.fixedRegularDays, appointment: x.appointment,
    func: x.func, note: x.note, extraRequirement: x.extraRequirement,
  })
}
const intNull = (v: string) => {
  const n = numNull(v)
  return n == null ? null : Math.round(n)
}

const imgMsg = reactive<Record<number, string>>({})
async function upload(r: Rank, e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  if (!/^image\/(?:png|webp|jpeg|svg\+xml|gif)$/.test(f.type)) {
    imgMsg[r.id] = 'Bitte ein Bild wählen (PNG, WebP, JPG oder SVG).'
    return
  }
  if (f.size > 1024 * 1024) {
    imgMsg[r.id] = 'Das Bild ist größer als 1 MB.'
    return
  }
  const buf = new Uint8Array(await f.arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  try {
    await $fetch(`/api/admin/ranks/${r.id}/insignia`, { method: 'POST', body: { mime: f.type, data: btoa(bin) } })
    imgMsg[r.id] = `Abzeichen übernommen (${f.name}).`
    await refresh()
  }
  catch (err) {
    imgMsg[r.id] = apiError(err).message
  }
}
async function removeImg(r: Rank) {
  try {
    await $fetch(`/api/admin/ranks/${r.id}/insignia`, { method: 'DELETE' })
    imgMsg[r.id] = 'Abzeichen entfernt.'
    await refresh()
  }
  catch (err) {
    imgMsg[r.id] = apiError(err).message
  }
}
const newName = ref('')
async function addRank() {
  if (!track.value || !newName.value.trim()) return
  if (await send({ type: 'rank.create', trackId: track.value.id, name: newName.value }, 'Rang angelegt.')) newName.value = ''
}
</script>

<template>
  <PortalPage
    title="Ränge & Beförderung"
    crumb="06.4 ADMINPANEL"
  >
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Keine Berechtigung.
    </EuCard>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
      data-testid="admin-ranks"
    >
      <p class="m-0 max-w-225 text-[14px] text-ink-soft">
        Hier werden die Ränge je Laufbahn gepflegt. Die Mindest- und Regulärzeit bis zur nächsten Beförderung berechnet das Portal selbst aus den benötigten Stunden {{ data.labels.ki.name }} und dem Mittelwert der Missionsdauer.
      </p>
      <div class="flex flex-wrap items-stretch gap-5">
        <EuCard
          aria-label="Mittelwert der Missionsdauer"
          class="flex min-w-0 flex-[0_1_300px] flex-col gap-1.5 px-5 py-4"
        >
          <EuLabel>Ø MISSIONSDAUER</EuLabel>
          <span
            class="font-display text-[34px] leading-none font-bold"
            data-testid="ranks-avg"
          >{{ data.avgText }}</span>
          <span class="text-[13px] text-ink-muted">aus {{ data.msText }}. Manöver, Ausbildungen und nicht gewertete Offduties zählen nicht.</span>
        </EuCard>
        <EuCard
          aria-label="Berechnung"
          class="flex min-w-0 flex-[1_1_420px] flex-col gap-2 px-5 py-4 text-[14px] text-ink-soft"
        >
          <EuLabel>BERECHNUNG</EuLabel>
          <span><strong class="text-ink">Reguläre Zeit</strong> = benötigte {{ data.labels.ki.name }} seit der letzten Beförderung ÷ Ø Missionsdauer × 7 Tage</span>
          <span><strong class="text-ink">Mindestzeit</strong> = Reguläre Zeit × Faktor · beides auf ganze Tage gerundet</span>
          <span class="text-[13px] text-ink-muted">Ohne Faktor („/“) wird der Rang unabhängig von Mindest- und Regulärzeit vergeben, z. B. Anwärter-Ränge. Feste Tage ersetzen die Formel für diesen Rang.</span>
        </EuCard>
      </div>
      <EuCard
        aria-label="Ranggruppen"
        class="flex flex-wrap items-center gap-2 px-5 py-3.5"
      >
        <EuLabel class="mr-1.5">
          RANGGRUPPEN · RANGFOLGE
        </EuLabel>
        <template
          v-for="(g, i) in data.groups"
          :key="g.id"
        >
          <span
            v-if="i"
            aria-hidden="true"
            class="text-line-control"
          >‹</span>
          <span class="inline-flex items-center gap-1">
            <span
              class="rounded-sm px-2.5 py-0.75 text-[13px] font-semibold"
              :style="chip(g.color)"
            >{{ g.name }}</span>
            <EuButton
              size="icon"
              variant="ghost"
              class="min-h-7 min-w-6"
              :aria-label="`${g.name} nach links`"
              :disabled="i === 0 || busy"
              @click="send({ type: 'group.move', id: g.id, dir: -1 })"
            >‹</EuButton>
            <EuButton
              size="icon"
              variant="ghost"
              class="min-h-7 min-w-6"
              :aria-label="`${g.name} nach rechts`"
              :disabled="i === data.groups.length - 1 || busy"
              @click="send({ type: 'group.move', id: g.id, dir: 1 })"
            >›</EuButton>
          </span>
        </template>
        <span class="text-[12px] text-ink-dim">Jede Gruppe steht über der links davon. Bestimmt die Sortierung in Mitgliederliste und Organigramm.</span>
      </EuCard>
      <EuCard
        v-if="track"
        aria-label="Ränge"
      >
        <EuTabs
          v-model="tabKey"
          :items="tabs"
          label="Laufbahnen"
          class="px-3"
        />
        <p class="m-0 px-5 pt-3 text-[13px] text-ink-muted">
          Laufbahn {{ track.career }} · Reihenfolge = Beförderungsweg von oben nach unten. Die Stunden gelten für die Beförderung <em>in</em> diesen Rang.
        </p>
        <ul class="m-0 flex list-none flex-col gap-2 px-3 pt-3 pb-1">
          <li
            v-for="(r, i) in track.ranks"
            :key="r.id"
            class="rounded-md border border-line bg-bg"
            :style="{ boxShadow: `inset 3px 0 0 ${groupOf(r.groupId)?.color ?? 'transparent'}` }"
            data-testid="admin-rank"
          >
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2.5 py-2.5 pr-3 pl-4">
              <span class="inline-flex min-w-47.5 flex-[1_1_200px] items-center gap-2.5">
                <img
                  v-if="r.insignia"
                  :src="r.insignia"
                  alt=""
                  width="42"
                  height="18"
                  class="h-4.5 w-10.5 flex-none object-contain"
                >
                <span
                  v-else
                  aria-hidden="true"
                  class="h-4.5 w-10.5 flex-none rounded-xs border border-dashed border-line-control"
                />
                <span class="flex min-w-0 flex-col"><strong class="text-[15px]">{{ r.name }}</strong><span class="text-[12px] text-ink-muted">{{ r.abbr || '—' }} · {{ r.holders ? `${r.holders} ${r.holders === 1 ? 'Mitglied' : 'Mitglieder'}` : 'nicht vergeben' }}</span></span>
              </span>
              <span class="flex-[0_0_140px]"><span
                class="rounded-sm px-2 py-0.5 text-[12px] font-semibold"
                :style="chip(groupOf(r.groupId)?.color ?? '#5F6879')"
              >{{ groupOf(r.groupId)?.name }}</span></span>
              <span class="grid flex-[0_1_290px] grid-cols-[repeat(4,minmax(60px,auto))] gap-x-2.5 gap-y-1 font-mono text-[12px] text-ink-soft">
                <span>+{{ data.labels.ki.code }} {{ de(r.kiHours) }}</span><span>Σ{{ data.labels.ki.code }} {{ de(r.kiTotalHours) }}</span><span>{{ data.labels.lead.code }} {{ de(r.leadHours) }}</span><span>Faktor {{ r.minTimeFactor == null ? '/' : de(r.minTimeFactor) }}</span>
              </span>
              <span class="flex flex-[0_0_140px] flex-col gap-0.5 font-mono text-[13px]">{{ r.days }}<span
                v-if="r.fixed"
                class="font-sans text-[11px] text-warn-text"
              >feste Tage</span></span>
              <span class="ml-auto flex gap-1.5">
                <EuButton
                  size="icon"
                  :disabled="i === 0 || busy"
                  :aria-label="`${r.name} nach oben`"
                  @click="send({ type: 'rank.move', id: r.id, dir: -1 })"
                >↑</EuButton>
                <EuButton
                  size="icon"
                  :disabled="i === track.ranks.length - 1 || busy"
                  :aria-label="`${r.name} nach unten`"
                  @click="send({ type: 'rank.move', id: r.id, dir: 1 })"
                >↓</EuButton>
                <EuButton
                  size="s"
                  :aria-expanded="open === r.id"
                  @click="open = open === r.id ? null : r.id"
                >{{ open === r.id ? 'Schließen' : 'Bearbeiten' }}</EuButton>
              </span>
            </div>
            <div
              v-if="open === r.id"
              class="flex flex-col gap-3 border-t border-line px-4 pt-3 pb-3.5"
            >
              <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
                <EuCard class="flex h-14.5 w-33 flex-none items-center justify-center">
                  <img
                    v-if="r.insignia"
                    :src="r.insignia"
                    :alt="`Rangabzeichen ${r.name}`"
                    width="120"
                    height="50"
                    class="h-12.5 w-30 object-contain"
                  >
                  <span
                    v-else
                    class="text-[12px] text-ink-dim"
                  >kein Abzeichen</span>
                </EuCard>
                <span class="flex min-w-0 flex-[1_1_260px] flex-col gap-1.5">
                  <span class="flex flex-wrap gap-2">
                    <label class="relative inline-flex min-h-9 cursor-pointer items-center rounded-md border border-line-control bg-bg px-3.5 text-[13px] font-semibold">
                      {{ r.uploaded ? 'Anderes Bild hochladen' : 'Bild hochladen' }}
                      <input
                        type="file"
                        accept="image/png,image/webp,image/jpeg,image/svg+xml,image/gif"
                        :aria-label="`Rangabzeichen für ${r.name} hochladen`"
                        class="absolute inset-0 size-full cursor-pointer opacity-0"
                        @change="upload(r, $event)"
                      >
                    </label>
                    <EuButton
                      v-if="r.uploaded"
                      size="s"
                      variant="ghost"
                      @click="removeImg(r)"
                    >Entfernen</EuButton>
                  </span>
                  <span class="text-[12px] text-ink-muted">PNG, WebP, JPG oder SVG, max. 1 MB. Am besten quer, etwa 240 × 100 px, mit transparentem Hintergrund.</span>
                  <span
                    v-if="imgMsg[r.id]"
                    role="status"
                    class="text-[12px] text-warn-text"
                  >{{ imgMsg[r.id] }}</span>
                </span>
              </div>
              <div class="flex flex-wrap gap-2.5">
                <EuField
                  label="Rangname"
                  size="s"
                  class="flex-[1_1_200px]"
                >
                  <EuInput
                    size="s"
                    :value="r.name"
                    @change="update(r, { name: val($event) })"
                  />
                </EuField>
                <EuField
                  label="Abkürzung"
                  size="s"
                >
                  <EuInput
                    size="s"
                    class="w-25"
                    :value="r.abbr"
                    @change="update(r, { abbr: val($event) })"
                  />
                </EuField>
                <EuField
                  label="Ranggruppe"
                  size="s"
                >
                  <EuInput
                    as="select"
                    size="s"
                    :value="r.groupId"
                    @change="update(r, { groupId: Number(val($event)) })"
                  >
                    <option
                      v-for="g in data.groups"
                      :key="g.id"
                      :value="g.id"
                    >
                      {{ g.name }}
                    </option>
                  </EuInput>
                </EuField>
              </div>
              <div class="flex flex-wrap items-end gap-2.5">
                <EuField
                  v-for="[k, l] in reqFields"
                  :key="k"
                  :label="l"
                  size="s"
                >
                  <EuInput
                    size="s"
                    inputmode="decimal"
                    class="w-18.5 font-mono"
                    :value="de(r[k])"
                    @change="update(r, { [k]: numOr(val($event), r[k]) })"
                  />
                </EuField>
                <EuField
                  label="Faktor"
                  size="s"
                >
                  <EuInput
                    size="s"
                    inputmode="decimal"
                    placeholder="/"
                    class="w-17.5 font-mono"
                    :value="de(r.minTimeFactor)"
                    @change="update(r, { minTimeFactor: numNull(val($event)) })"
                  />
                </EuField>
                <EuField
                  label="Feste Mindesttage"
                  size="s"
                >
                  <EuInput
                    size="s"
                    inputmode="numeric"
                    placeholder="Formel"
                    class="w-22.5 font-mono"
                    :value="r.fixedMinDays ?? ''"
                    @change="update(r, { fixedMinDays: intNull(val($event)) })"
                  />
                </EuField>
                <EuField
                  label="Feste Regulärtage"
                  size="s"
                >
                  <EuInput
                    size="s"
                    inputmode="numeric"
                    placeholder="Formel"
                    class="w-22.5 font-mono"
                    :value="r.fixedRegularDays ?? ''"
                    @change="update(r, { fixedRegularDays: intNull(val($event)) })"
                  />
                </EuField>
                <EuCheckLabel
                  :model-value="r.appointment"
                  class="min-h-9"
                  @update:model-value="update(r, { appointment: $event })"
                >
                  Ernennung (Anwärter / nur nach Vergabe)
                </EuCheckLabel>
              </div>
              <p class="m-0 font-mono text-[13px] text-ink-muted">
                {{ r.calc }}
              </p>
              <div class="flex flex-wrap gap-2.5">
                <EuField
                  label="Funktion"
                  size="s"
                  class="flex-[1_1_200px]"
                >
                  <EuInput
                    size="s"
                    placeholder="z. B. Gruppenführer II"
                    :value="r.func"
                    @change="update(r, { func: val($event) })"
                  />
                </EuField>
                <EuField
                  label="Bemerkung"
                  size="s"
                  class="flex-[1_1_200px]"
                >
                  <EuInput
                    size="s"
                    placeholder="z. B. Anwärter Zugführer"
                    :value="r.note"
                    @change="update(r, { note: val($event) })"
                  />
                </EuField>
                <EuField
                  label="Zusätzliche Anforderung"
                  size="s"
                  class="flex-[1_1_200px]"
                >
                  <EuInput
                    size="s"
                    placeholder="z. B. 10h Fhrng. + HptGefr."
                    :value="r.extraRequirement"
                    @change="update(r, { extraRequirement: val($event) })"
                  />
                </EuField>
              </div>
              <div class="flex justify-end">
                <EuButton
                  v-if="!r.holders"
                  size="s"
                  variant="danger"
                  @click="send({ type: 'rank.delete', id: r.id }, 'Rang gelöscht.')"
                >
                  Rang löschen
                </EuButton>
                <span
                  v-else
                  class="text-[12px] text-ink-dim"
                >Löschen erst möglich, wenn niemand diesen Rang trägt ({{ r.holders }}).</span>
              </div>
            </div>
          </li>
        </ul>
        <form
          class="flex flex-wrap items-end gap-2.5 px-4 pt-2 pb-4"
          @submit.prevent="addRank"
        >
          <EuField :label="`Neuer Rang in ${track.name}`">
            <EuInput
              v-model="newName"
              placeholder="Rangname"
              class="w-60"
            />
          </EuField>
          <EuButton
            type="submit"
            :disabled="busy"
          >
            + Rang
          </EuButton>
        </form>
      </EuCard>
    </div>
  </PortalPage>
</template>

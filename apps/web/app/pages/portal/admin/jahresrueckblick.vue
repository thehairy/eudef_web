<script setup lang="ts">
/*
 * Adminpanel › Portal & Rechte › Jahresrückblick (nur Superuser): an/aus, ausgewertetes Jahr, Zeitraum des Hinweises
 * auf dem Dashboard, freigegebene Designs (Verschlusssache, Abspann oder beide zur Wahl), Standard-Design, Kapitel und
 * ab wie vielen Einsätzen es die volle Fassung gibt. „Vorschau“ zeigt den eigenen Rückblick, auch wenn er aus ist.
 */
import { YEAR_REVIEW_CHAPTER_LABEL, YEAR_REVIEW_CHAPTERS, YEAR_REVIEW_DESIGN_LABEL, YEAR_REVIEW_DESIGNS, type YearReviewChapter, type YearReviewDesign, type YearReviewSettings } from '@eudef/domain'
import type { YearReviewPayload } from '~/types/year-review'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Jahresrückblick · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/year-review')

const form = reactive<YearReviewSettings>({
  enabled: false,
  year: 2026,
  showFrom: '2026-12-20',
  showUntil: '2027-01-10',
  designs: ['akte', 'abspann'],
  defaultDesign: 'abspann',
  chapters: { compare: true, praise: true, comrades: true, zeus: true, arma: true, unit: true },
  minOperations: 3,
})
watch(() => data.value?.settings, (st) => {
  if (st) Object.assign(form, structuredClone(toRaw(st)))
}, { immediate: true })

function toggleDesign(d: YearReviewDesign, on: boolean) {
  const set = new Set(form.designs)
  if (on) set.add(d)
  else set.delete(d)
  form.designs = YEAR_REVIEW_DESIGNS.filter(x => set.has(x))
  if (!form.designs.includes(form.defaultDesign) && form.designs[0]) form.defaultDesign = form.designs[0]
}
const setChapter = (k: YearReviewChapter, v: boolean) => (form.chapters[k] = v)

function loadDefaults() {
  if (data.value) Object.assign(form, structuredClone(toRaw(data.value.defaults)))
}

const busy = ref(false)
async function save() {
  busy.value = true
  try {
    await $fetch('/api/admin/year-review', { method: 'POST', body: form })
    toast.add({ title: 'Jahresrückblick gespeichert', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const preview = ref<YearReviewPayload | null>(null)
const previewOpen = ref(false)
async function openPreview(d: YearReviewDesign) {
  try {
    const r = await $fetch('/api/year-review', { query: { preview: '1' } })
    if (!r) return
    preview.value = { ...r, designs: form.designs.length ? form.designs : [d], defaultDesign: d, review: { ...r.review } }
    previewOpen.value = true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}

const state = computed(() => {
  const st = data.value?.settings
  if (!st?.enabled) return { label: 'Aus', variant: 'dim' as const }
  const today = new Date().toISOString().slice(0, 10)
  if (today < st.showFrom) return { label: `Ab ${st.showFrom.split('-').reverse().join('.')}`, variant: 'pending' as const }
  if (today > st.showUntil) return { label: 'Abgelaufen', variant: 'dim' as const }
  return { label: 'Sichtbar', variant: 'ok' as const }
})
</script>

<template>
  <PortalPage title="Jahresrückblick">
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Nur Superuser.
    </EuCard>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-[860px] text-[14px] text-ink-muted">
        „Dein Jahr bei EUDEF“ erscheint als Pop-up auf dem Dashboard, solange es eingeschaltet ist und der Zeitraum
        passt. Alle Zahlen kommen aus dem Portal, nichts wird zusätzlich gespeichert. Vergleiche mit der Einheit
        zeigen nur den Durchschnitt aller aktiven Mitglieder (im Jahr mindestens ein Einsatz), nie Namen oder Plätze.
        Lob-Zitate stehen ohne Absender, Kritik erscheint nie.
      </p>

      <EuCard data-testid="yr-settings">
        <EuCardHead>
          <EuLabel>EINSTELLUNGEN</EuLabel>
          <EuChip
            :variant="state.variant"
            size="s"
            data-testid="yr-state"
          >
            {{ state.label }}
          </EuChip>
        </EuCardHead>
        <form
          class="flex flex-col gap-4 px-5 py-4"
          @submit.prevent="save"
        >
          <EuCheckLabel
            v-model="form.enabled"
            data-testid="yr-enabled"
          >
            Jahresrückblick eingeschaltet
          </EuCheckLabel>

          <div class="grid gap-3.5 grid-cols-[repeat(auto-fill,minmax(180px,1fr))] max-w-[760px]">
            <EuField
              label="Jahr"
              hint="ausgewertetes Kalenderjahr"
            >
              <EuInput
                v-model.number="form.year"
                type="number"
                min="2000"
                max="2100"
                data-testid="yr-year"
              />
            </EuField>
            <EuField
              label="Sichtbar ab"
              hint="Hinweis auf dem Dashboard"
            >
              <EuInput
                v-model="form.showFrom"
                type="date"
                data-testid="yr-from"
              />
            </EuField>
            <EuField
              label="Sichtbar bis"
              hint="einschließlich"
            >
              <EuInput
                v-model="form.showUntil"
                type="date"
                data-testid="yr-until"
              />
            </EuField>
            <EuField
              label="Volle Fassung ab"
              hint="Einsätzen; darunter Kurzfassung ohne Quoten und Vergleich"
            >
              <EuInput
                v-model.number="form.minOperations"
                type="number"
                min="0"
                max="50"
                data-testid="yr-min"
              />
            </EuField>
          </div>

          <div class="flex flex-col gap-2">
            <EuLabel>DESIGNS</EuLabel>
            <p class="m-0 text-[12px] text-ink-dim">
              Sind beide freigegeben, schaltet jedes Mitglied im Pop-up oben um. Das Standard-Design öffnet zuerst.
              Die Vorschau zeigt deinen eigenen Rückblick mit den gespeicherten Kapiteln.
            </p>
            <div class="flex flex-wrap gap-3">
              <div
                v-for="d in YEAR_REVIEW_DESIGNS"
                :key="d"
                class="flex min-w-[240px] flex-col gap-2 rounded-md border border-line px-3.5 py-3"
                :data-testid="`yr-design-${d}`"
              >
                <EuCheckLabel
                  :model-value="form.designs.includes(d)"
                  @update:model-value="toggleDesign(d, $event)"
                >
                  {{ YEAR_REVIEW_DESIGN_LABEL[d] }}
                </EuCheckLabel>
                <span class="text-[12px] text-ink-muted">{{ d === 'akte' ? 'Jahresakte zum Umblättern mit Schwärzungen' : 'Story mit Folien und Filmplakat am Ende' }}</span>
                <div class="flex flex-wrap items-center gap-2">
                  <label class="inline-flex items-center gap-2 text-[13px] text-ink-soft">
                    <input
                      v-model="form.defaultDesign"
                      type="radio"
                      name="yr-default"
                      :value="d"
                      :disabled="!form.designs.includes(d)"
                    >
                    Standard
                  </label>
                  <EuButton
                    size="s"
                    variant="ghost"
                    class="ml-auto"
                    :data-testid="`yr-preview-${d}`"
                    @click="openPreview(d)"
                  >
                    Vorschau
                  </EuButton>
                </div>
              </div>
            </div>
          </div>

          <div class="flex flex-col gap-2">
            <EuLabel>KAPITEL</EuLabel>
            <div class="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
              <div
                v-for="k in YEAR_REVIEW_CHAPTERS"
                :key="k"
                class="flex flex-col gap-1"
              >
                <EuCheckLabel
                  :model-value="form.chapters[k]"
                  :data-testid="`yr-chapter-${k}`"
                  @update:model-value="setChapter(k, $event)"
                >
                  {{ YEAR_REVIEW_CHAPTER_LABEL[k].label }}
                </EuCheckLabel>
                <span class="pl-6 text-[12px] text-ink-dim">{{ YEAR_REVIEW_CHAPTER_LABEL[k].hint }}</span>
              </div>
            </div>
          </div>

          <p
            class="m-0 text-[13px] text-ink-muted"
            data-testid="yr-reach"
          >
            {{ data.settings.year }}: {{ data.reach.operations }} Einsätze, {{ data.reach.active }} aktive Mitglieder.
            {{ data.reach.full }} bekommen die volle Fassung, {{ data.reach.short }} die Kurzfassung.
          </p>

          <div class="flex flex-wrap gap-2">
            <EuButton
              type="submit"
              variant="primary"
              :disabled="busy || !form.designs.length"
              data-testid="yr-save"
            >
              Speichern
            </EuButton>
            <EuButton
              variant="ghost"
              @click="loadDefaults"
            >
              Standard laden
            </EuButton>
          </div>
        </form>
      </EuCard>
    </div>
    <YearReviewDialog
      v-if="preview"
      v-model:open="previewOpen"
      :payload="preview"
    />
  </PortalPage>
</template>

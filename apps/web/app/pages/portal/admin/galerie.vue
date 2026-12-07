<script setup lang="ts">
/*
 * Adminpanel › Portal & Rechte › Galerie (Mockup G2): für alle mit „Galerie moderieren“ (Superuser immer).
 * Gemeldete zuerst, neu hochgeladene der letzten 7 Tage, Papierkorb mit Wiederherstellen, Protokoll und
 * Einstellungen (ändern nur Superuser).
 */
import { GALLERY_LIMITS, type GalleryPublicMode, type GallerySettings } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Galerie · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/gallery', { key: 'admin-gallery' })

const tab = ref<'rep' | 'new' | 'bin' | 'log' | 'set'>('rep')
const tabs = computed(() => [
  { key: 'rep' as const, label: `Gemeldet (${data.value?.reported.length ?? 0})` },
  { key: 'new' as const, label: 'Neu hochgeladen' },
  { key: 'bin' as const, label: `Papierkorb (${data.value?.trash.length ?? 0})` },
  { key: 'log' as const, label: 'Protokoll' },
  { key: 'set' as const, label: 'Einstellungen' },
])

/* Löschgrund je Karte (Gemeldet, Neu) */
const reasonOf = reactive<Record<number, string>>({})
const noteOf = reactive<Record<number, string>>({})
const askDelete = ref<number | null>(null)
/* Gemeldete haben das Grund-Feld sofort offen: mit „Regelverstoß“ vorbelegen, damit es nicht leer aussieht */
watch(() => data.value?.reported, rs => rs?.forEach(r => (reasonOf[r.id] ||= 'rules')), { immediate: true })

const busy = ref(false)
async function act(id: number, body: Record<string, unknown>, ok: string) {
  busy.value = true
  try {
    await $fetch(`/api/gallery/${id}`, { method: 'POST', body })
    toast.add({ title: ok, color: 'success' })
    askDelete.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const del = (id: number, title: string) => act(id, { action: 'delete', reason: reasonOf[id] || 'rules', note: noteOf[id] || '' }, `${title ? `„${title}“` : 'Bild'} gelöscht und im Papierkorb. Der Uploader hat eine Nachricht mit Grund bekommen.`)
const release = (id: number) => act(id, { action: 'release' }, 'Wieder sichtbar, die Meldungen sind erledigt.')
const restore = (id: number) => act(id, { action: 'restore' }, 'Wieder in der Galerie.')
function purge(id: number) {
  if (!window.confirm('Endgültig löschen? Das lässt sich nicht rückgängig machen.')) return
  act(id, { action: 'purge' }, 'Endgültig gelöscht.')
}

/* Einstellungen */
const form = reactive<GallerySettings>({ uploadDays: 14, maxPerMission: 10, maxInputMb: 15, hideAt: 2, trashDays: 7, voting: true, publicWeekly: 'off' })
watch(() => data.value?.settings, (st) => {
  if (st) Object.assign(form, structuredClone(toRaw(st)))
}, { immediate: true })
const PUBLIC: { key: GalleryPublicMode, label: string }[] = [{ key: 'off', label: 'Aus' }, { key: 'anon', label: 'An, ohne Namen' }, { key: 'named', label: 'An, mit Name des Uploaders' }]
const NUM_FIELDS = [
  ['uploadDays', 'Hochladen bis Tage nach dem AAR'],
  ['maxPerMission', 'Höchstens Bilder je Person und Einsatz'],
  ['maxInputMb', 'Größte Datei vor dem Verkleinern (MB)'],
  ['hideAt', 'Automatisch ausblenden ab Meldungen'],
  ['trashDays', 'Papierkorb (Tage)'],
] as const
async function saveSettings() {
  busy.value = true
  try {
    await $fetch('/api/admin/gallery/settings', { method: 'POST', body: form })
    toast.add({ title: 'Einstellungen gespeichert', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const daysLeft = (d: string | Date | null) => {
  if (!d) return ''
  const n = Math.max(0, Math.ceil((+new Date(d) - Date.now()) / 864e5))
  return n === 1 ? 'endgültig in 1 Tag' : `endgültig in ${n} Tagen`
}
</script>

<template>
  <PortalPage title="Galerie">
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Nur mit der Funktion „Galerie moderieren“.
    </EuCard>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
      data-testid="admin-gallery"
    >
      <p class="m-0 max-w-275 text-[14px] text-ink-soft">
        Bilder aus dem Reiter „04 Bilder“ der Einsatzseiten. Gelöschte Bilder liegen {{ data.settings.trashDays }} Tage im
        Papierkorb und lassen sich wiederherstellen; danach entfernt ein nächtlicher Job sie endgültig. Jede Aktion steht im
        Protokoll. Uploader bekommen beim Löschen eine Nachricht mit Grund, ohne den Namen des Moderators.
      </p>

      <EuTabs
        v-model="tab"
        :items="tabs"
        label="Galerie"
        testid-prefix="gal-tab-"
      />

      <!-- Gemeldet -->
      <template v-if="tab === 'rep'">
        <EuCard
          v-if="!data.reported.length"
          class="px-5 py-4 text-[14px] text-ink-muted"
        >
          Keine offenen Meldungen.
        </EuCard>
        <EuCard
          v-for="r in data.reported"
          :key="r.id"
          data-testid="gal-reported"
        >
          <div class="flex flex-wrap gap-4 px-5 py-4">
            <img
              :src="r.thumb"
              alt=""
              class="h-20 w-30 flex-none rounded-sm object-cover"
            >
            <div class="flex flex-[1_1_320px] flex-col gap-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <strong class="text-[16px]">{{ r.title || 'Ohne Titel' }}</strong>
                <EuChip
                  size="s"
                  :variant="r.status === 'hidden' ? 'danger' : 'muted'"
                >
                  {{ r.status === 'hidden' ? 'AUSGEBLENDET' : 'SICHTBAR' }} · {{ r.reports.length }} {{ r.reports.length === 1 ? 'MELDUNG' : 'MELDUNGEN' }}
                </EuChip>
              </div>
              <span class="text-[13px] text-ink-muted">{{ r.missionTitle }} · {{ r.by ? `von ${r.by}` : 'anonym' }} · {{ fmtWhen(r.createdAt) }}</span>
              <div
                v-for="(w, i) in r.reports"
                :key="i"
                class="border-l-2 border-line-strong pl-2.5 text-[14px]"
              >
                <strong>{{ w.reason }}</strong><span v-if="w.note"> – {{ w.note }}</span> <span class="text-ink-muted">· {{ w.by ?? '?' }} · {{ fmtWhen(w.at) }}</span>
              </div>
            </div>
            <div class="flex flex-[0_1_260px] flex-col gap-2">
              <EuField label="Grund beim Löschen">
                <select
                  v-model="reasonOf[r.id]"
                  class="min-h-11 rounded-sm border border-line-control bg-bg px-3 text-[14px] text-ink"
                  aria-label="Grund beim Löschen"
                >
                  <option
                    v-for="x in data.reasons"
                    :key="x.key"
                    :value="x.key"
                  >
                    {{ x.label }}
                  </option>
                </select>
              </EuField>
              <EuInput
                v-model="noteOf[r.id]"
                maxlength="256"
                placeholder="Ergänzung für den Uploader"
                aria-label="Ergänzung für den Uploader"
              />
              <div class="flex flex-wrap gap-2">
                <EuButton
                  size="s"
                  variant="danger"
                  :disabled="busy"
                  data-testid="gal-delete"
                  @click="del(r.id, r.title)"
                >
                  Löschen
                </EuButton>
                <EuButton
                  size="s"
                  :disabled="busy"
                  data-testid="gal-release"
                  @click="release(r.id)"
                >
                  Freigeben
                </EuButton>
                <EuButton
                  size="s"
                  variant="ghost"
                  :to="`/portal/missionen/${r.missionId}?tab=bilder&bild=${r.id}`"
                >
                  Zur Mission
                </EuButton>
              </div>
            </div>
          </div>
        </EuCard>
      </template>

      <!-- Neu hochgeladen -->
      <EuCard
        v-else-if="tab === 'new'"
        label="NEU HOCHGELADEN · LETZTE 7 TAGE"
      >
        <template #aside>
          <span class="text-[13px] text-ink-muted">{{ data.fresh.length }} Bilder</span>
        </template>
        <p
          v-if="!data.fresh.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Keine neuen Bilder.
        </p>
        <div
          v-else
          class="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3 px-5 py-4"
        >
          <div
            v-for="p in data.fresh"
            :key="p.id"
            class="flex flex-col overflow-hidden rounded-sm border border-line"
            data-testid="gal-fresh"
          >
            <NuxtLink :to="`/portal/missionen/${p.missionId}?tab=bilder&bild=${p.id}`">
              <img
                :src="p.thumb"
                :alt="p.title || 'Bild ohne Titel'"
                class="block aspect-video w-full object-cover"
                loading="lazy"
              >
            </NuxtLink>
            <div class="flex flex-col gap-1.5 px-2.5 py-2">
              <span class="text-[13px]">{{ p.title || 'Ohne Titel' }}<span class="block text-[12px] text-ink-muted">{{ p.missionTitle }} · {{ p.by ?? 'anonym' }}</span></span>
              <template v-if="askDelete === p.id">
                <select
                  v-model="reasonOf[p.id]"
                  class="min-h-9 rounded-sm border border-line-control bg-bg px-2 text-[13px] text-ink"
                  aria-label="Grund beim Löschen"
                >
                  <option
                    v-for="x in data.reasons"
                    :key="x.key"
                    :value="x.key"
                  >
                    {{ x.label }}
                  </option>
                </select>
                <span class="flex gap-1.5">
                  <EuButton
                    size="s"
                    variant="danger"
                    :disabled="busy"
                    @click="del(p.id, p.title)"
                  >Löschen</EuButton>
                  <EuButton
                    size="s"
                    variant="ghost"
                    @click="askDelete = null"
                  >Abbrechen</EuButton>
                </span>
              </template>
              <EuButton
                v-else
                size="s"
                variant="danger"
                :aria-label="`${p.title || 'Bild'} löschen`"
                @click="askDelete = p.id; reasonOf[p.id] ||= 'rules'"
              >
                Löschen
              </EuButton>
            </div>
          </div>
        </div>
      </EuCard>

      <!-- Papierkorb -->
      <EuCard
        v-else-if="tab === 'bin'"
        label="PAPIERKORB"
      >
        <template #aside>
          <span class="text-[13px] text-ink-muted">nur für Moderatoren · nach {{ data.settings.trashDays }} Tagen endgültig gelöscht</span>
        </template>
        <p
          v-if="!data.trash.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Der Papierkorb ist leer.
        </p>
        <div
          v-for="b in data.trash"
          :key="b.id"
          class="flex flex-wrap items-center gap-3.5 border-t border-line px-5 py-3"
          data-testid="gal-trash"
        >
          <img
            :src="b.thumb"
            alt=""
            class="h-20 w-30 flex-none rounded-sm object-cover"
          >
          <span class="flex-[1_1_280px]">
            <strong>{{ b.title || 'Ohne Titel' }}</strong>
            <span class="block text-[13px] text-ink-muted">{{ b.missionTitle }} · {{ b.by ? `von ${b.by}` : 'anonym' }} · gelöscht von {{ b.deletedBy ?? '?' }} · Grund: {{ b.reason }}{{ b.note ? ` (${b.note})` : '' }}</span>
          </span>
          <span class="font-mono text-[12px] text-ink-dim">{{ daysLeft(b.purgeAt) }}</span>
          <EuButton
            size="s"
            :disabled="busy"
            data-testid="gal-restore"
            @click="restore(b.id)"
          >
            Wiederherstellen
          </EuButton>
          <EuButton
            size="s"
            variant="danger"
            :disabled="busy"
            data-testid="gal-purge"
            @click="purge(b.id)"
          >
            Endgültig löschen
          </EuButton>
        </div>
      </EuCard>

      <!-- Protokoll -->
      <EuCard
        v-else-if="tab === 'log'"
        label="PROTOKOLL"
      >
        <template #aside>
          <span class="text-[13px] text-ink-muted">letzte 12 Monate, ohne Uploads</span>
        </template>
        <p
          v-if="!data.log.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Noch nichts passiert.
        </p>
        <div class="flex flex-col px-5 pb-4 pt-2">
          <div
            v-for="(l, i) in data.log"
            :key="i"
            class="grid grid-cols-1 gap-x-3 gap-y-0.5 border-t border-line py-2.5 text-[14px] sm:grid-cols-[130px_170px_minmax(0,1fr)]"
            data-testid="gal-log"
          >
            <span class="font-mono text-[12px] text-ink-dim">{{ fmtWhen(l.at) }}</span>
            <strong>{{ l.action }}</strong>
            <span>{{ l.text }} <span class="text-ink-muted">· {{ l.by }}</span></span>
          </div>
        </div>
      </EuCard>

      <!-- Einstellungen -->
      <EuCard
        v-else
        label="EINSTELLUNGEN"
      >
        <form
          class="flex flex-col gap-4 px-5 py-4"
          data-testid="gal-settings"
          @submit.prevent="saveSettings"
        >
          <fieldset
            class="m-0 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4 border-0 p-0"
            :disabled="!data.canEditSettings"
          >
            <EuField
              v-for="[k, l] in NUM_FIELDS"
              :key="k"
              :label="l"
              :hint="`${GALLERY_LIMITS[k][0]} bis ${GALLERY_LIMITS[k][1]}`"
            >
              <EuInput
                v-model.number="form[k]"
                type="number"
                :min="GALLERY_LIMITS[k][0]"
                :max="GALLERY_LIMITS[k][1]"
                :data-testid="`gal-set-${k}`"
              />
            </EuField>
            <EuField label="Bild der Woche auf der öffentlichen Startseite">
              <select
                v-model="form.publicWeekly"
                class="min-h-11 rounded-sm border border-line-control bg-bg px-3 text-[14px] text-ink"
                aria-label="Bild der Woche auf der öffentlichen Startseite"
                data-testid="gal-set-public"
              >
                <option
                  v-for="o in PUBLIC"
                  :key="o.key"
                  :value="o.key"
                >
                  {{ o.label }}
                </option>
              </select>
            </EuField>
            <EuCheckLabel v-model="form.voting">
              Abstimmung „Bild der Woche“ an
            </EuCheckLabel>
          </fieldset>
          <p class="m-0 text-[12px] text-ink-dim">
            Wer moderieren darf, legst du unter Rechte fest: Funktion „Galerie moderieren“. Standardmäßig haben es nur
            Superuser. Auf der Startseite erscheint das Bild über den Baustein „Bild der Woche“ im Landingpage-Baukasten.
            {{ data.canEditSettings ? '' : 'Ändern dürfen nur Superuser.' }}
          </p>
          <div v-if="data.canEditSettings">
            <EuButton
              type="submit"
              variant="primary"
              :disabled="busy"
              data-testid="gal-set-save"
            >
              Speichern
            </EuButton>
          </div>
        </form>
      </EuCard>
    </div>
  </PortalPage>
</template>

<script setup lang="ts">
/*
 * Event löschen (nur Superuser): zeigt vor dem Löschen, was mit wegfällt und was bleibt, und verlangt eine
 * zweite Bestätigung. Nach dem Löschen geht es zur Missionsübersicht.
 */
import { apiError } from '~/utils/format'

const props = defineProps<{ impactUrl: string, deleteUrl: string, immediate?: boolean }>()
const emit = defineEmits<{ cancel: [] }>()
const toast = useToast()

interface Impact {
  title: string
  eventNo: number | null
  remove: { participants: number, absences: number, feedback: number, records: number, autoSanctions: number, trainings: number, openPromotions: number, signups: number, galleryImages: number, bingoCards: number, bingoReports: number }
  keep: { promotions: number, sanctions: number }
}
const impact = ref<Impact | null>(null)
const busy = ref(false)

async function open() {
  busy.value = true
  try {
    impact.value = await $fetch<Impact>(props.impactUrl)
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    if (props.immediate) emit('cancel')
  }
  finally {
    busy.value = false
  }
}

onMounted(() => {
  if (props.immediate) open()
})

function cancel() {
  impact.value = null
  emit('cancel')
}

async function remove() {
  busy.value = true
  try {
    await $fetch(props.deleteUrl, { method: 'DELETE' })
    toast.add({ title: `„${impact.value?.title ?? 'Event'}“ gelöscht.`, color: 'success' })
    await navigateTo('/portal/missionen')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    busy.value = false
  }
}

const lines = computed(() => {
  const r = impact.value?.remove
  if (!r) return []
  return ([
    [r.signups, 'Anmeldungen'],
    [r.participants, 'Teilnahmen mit ihren Stunden'],
    [r.absences, 'Fehlen-Einträge'],
    [r.feedback, 'Feedbacks (Pflicht-Feedback und Feedback an Personen)'],
    [r.records, 'Akteneinträge aus der Nachbearbeitung und automatischen Sanktionen'],
    [r.autoSanctions, 'automatische Sanktionen aus dem Fehlen (mit Stundenabzug)'],
    [r.trainings, 'Ausbildungszeit-Buchungen'],
    [r.openPromotions, 'offene Beförderungsvorschläge'],
    [r.galleryImages, 'Bilder aus der Galerie (auch im Papierkorb, mit Stimmen und „Gefällt mir“)'],
    [r.bingoCards, 'Bingo-Karten'],
    [r.bingoReports, 'Bingo-Meldungen mit ihren Einsprüchen'],
  ] as [number, string][]).filter(([n]) => n > 0).map(([n, l]) => `${n} ${l}`)
})
const kept = computed(() => {
  const k = impact.value?.keep
  if (!k) return []
  return [
    k.promotions ? `${k.promotions} entschiedene Beförderungsvorschläge (der Rang bleibt, wie entschieden)` : '',
    k.sanctions ? `${k.sanctions} von Hand verhängte Sanktionen (ohne Verweis auf das Event)` : '',
  ].filter(Boolean)
})
</script>

<template>
  <EuCard data-testid="event-delete">
    <div
      v-if="!impact && !immediate"
      class="flex flex-wrap items-center justify-between gap-3 p-4"
    >
      <span class="text-[13px] text-ink-soft"><EuLabel class="mr-2">SUPERUSER</EuLabel>Event mit allen Verweisen endgültig löschen: Stunden, Akteneinträge, Fehlen, Feedback, automatische Sanktionen, Galerie-Bilder und Bingo.</span>
      <EuButton
        variant="danger"
        size="s"
        :disabled="busy"
        data-testid="event-delete-open"
        @click="open"
      >
        Event löschen
      </EuButton>
    </div>
    <div
      v-else-if="impact"
      class="flex flex-col gap-3 p-4"
    >
      <EuNotice
        variant="danger"
        title="Endgültig löschen?"
        as="div"
      >
        <p class="m-0">
          <strong>{{ impact.title }}</strong><template v-if="impact.eventNo">
            (#{{ impact.eventNo }})
          </template> wird mit allem gelöscht, was daran hängt. Das lässt sich nicht rückgängig machen.
        </p>
        <ul
          v-if="lines.length"
          class="m-0 mt-2 pl-5"
          data-testid="event-delete-impact"
        >
          <li
            v-for="l in lines"
            :key="l"
          >
            {{ l }}
          </li>
        </ul>
      </EuNotice>
      <p
        v-if="kept.length"
        class="m-0 text-[13px] text-ink-muted"
      >
        Bleibt bestehen: {{ kept.join(' · ') }}.
      </p>
      <div class="flex flex-wrap justify-end gap-2">
        <EuButton
          size="s"
          :disabled="busy"
          @click="cancel"
        >
          Abbrechen
        </EuButton>
        <EuButton
          variant="danger"
          size="s"
          :disabled="busy"
          data-testid="event-delete-confirm"
          @click="remove"
        >
          Endgültig löschen
        </EuButton>
      </div>
    </div>
  </EuCard>
</template>

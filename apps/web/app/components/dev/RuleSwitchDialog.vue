<script setup lang="ts">
/*
 * 10 Rechenregeln: Umschalten bestätigen. Zeigt vorher, was sich ändert und welche einmaligen Folgen das Umschalten
 * sofort auslöst (Entscheidung thehairy 08.12.2026: Folgen vorher zeigen, nicht aufhalten). Zurückschalten stellt die
 * Zahlen wieder her, die einmaligen Folgen bleiben.
 */
interface Row {
  callsign: string
  changed: boolean
  promotion: { a: string, b: string, changed: boolean }
  grants: string[]
  reports: string[]
}

const props = defineProps<{
  title: string
  from: string
  to: string
  /** Vergleich mit genau dieser Zielversion; null = keine Vorschau */
  comparison: { b: string, members: number, changed: number, consequences: { promotion: number, grants: number, reports: number, careers: number }, rows: Row[] } | null
  busy: boolean
}>()
const emit = defineEmits<{ close: [], confirm: [] }>()

const preview = computed(() => (props.comparison && props.comparison.b === props.to ? props.comparison : null))
const promo = computed(() => preview.value?.rows.filter(r => r.promotion.changed) ?? [])
const grants = computed(() => preview.value?.rows.flatMap(r => r.grants.map(g => `${r.callsign}: ${g}`)) ?? [])
const reports = computed(() => preview.value?.rows.flatMap(r => r.reports.map(x => `${r.callsign}: ${x}`)) ?? [])
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !props.busy) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
      @click.self="!busy && emit('close')"
    >
      <form
        class="flex w-[min(620px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5 text-left"
        role="dialog"
        aria-modal="true"
        :aria-label="`${title}: auf Version ${to} umschalten`"
        data-testid="rule-switch-dialog"
        @submit.prevent="emit('confirm')"
      >
        <div class="flex items-center justify-between gap-3">
          <h2 class="m-0 font-display text-[22px] font-bold uppercase">
            Auf Version {{ to }} umschalten
          </h2>
          <EuButton
            size="icon"
            variant="ghost"
            aria-label="Schließen"
            :disabled="busy"
            @click="emit('close')"
          >
            <EuGlyph name="x" />
          </EuButton>
        </div>
        <p class="m-0 text-[14px] text-ink-soft">
          <b class="text-ink">{{ title }}</b>: Ab sofort zählt für alle Version {{ to }} statt {{ from }}. Version {{ from }} rechnet danach als
          Rückfall mit; zurückschalten geht jederzeit. Gespeicherte Daten ändern sich nicht.
        </p>

        <template v-if="preview">
          <p
            class="m-0 text-[14px] text-ink-soft"
            data-testid="rule-switch-summary"
          >
            {{ preview.changed ? `${pl(preview.changed, 'Mitglied hat', 'Mitglieder haben')} danach andere Zahlen (von ${preview.members}).` : `Für alle ${preview.members} Mitglieder bleiben die Zahlen gleich.` }}
          </p>
          <EuNotice
            v-if="promo.length || grants.length || reports.length"
            variant="warn"
            title="Sofort nach dem Umschalten"
            as="div"
            data-testid="rule-switch-consequences"
          >
            <ul class="m-0 flex list-disc flex-col gap-1 pl-5">
              <li v-if="promo.length">
                {{ pl(promo.length, 'Beförderungsstand ändert', 'Beförderungsstände ändern') }} sich: {{ promo.map(r => `${r.callsign} (${r.promotion.a} → ${r.promotion.b})`).join(', ') }}
              </li>
              <li v-if="grants.length">
                {{ pl(grants.length, 'Freigabe wird', 'Freigaben werden') }} innerhalb einer Minute vergeben (Akteneintrag und Nachricht): {{ grants.join(', ') }}
              </li>
              <li v-if="reports.length">
                {{ pl(reports.length, 'Meldung geht', 'Meldungen gehen') }} beim nächsten Lauf ans LMS: {{ reports.join(', ') }}
              </li>
            </ul>
            <span class="mt-2 block">Zurückschalten nimmt vergebene Freigaben und LMS-Meldungen nicht zurück, und ausgesprochene Beförderungen bleiben.</span>
          </EuNotice>
          <EuNotice
            v-else
            variant="plain"
            data-testid="rule-switch-consequences"
          >
            Keine einmaligen Folgen: Kein Beförderungsstand ändert sich, keine Freigabe und keine LMS-Meldung würde ausgelöst.
          </EuNotice>
        </template>
        <EuNotice
          v-else
          variant="warn"
        >
          Für Version {{ to }} gibt es keine Vorschau (die Seite vergleicht nur mit Version {{ comparison?.b ?? '–' }}). Einmalige Folgen wie
          Freigaben und LMS-Meldungen können sofort ausgelöst werden und bleiben auch nach dem Zurückschalten.
        </EuNotice>

        <div class="flex justify-end gap-2">
          <EuButton
            variant="ghost"
            :disabled="busy"
            @click="emit('close')"
          >
            Abbrechen
          </EuButton>
          <EuButton
            type="submit"
            variant="primary"
            :disabled="busy"
            data-testid="rule-switch-confirm"
          >
            Version {{ to }} zählen lassen
          </EuButton>
        </div>
      </form>
    </div>
  </Teleport>
</template>

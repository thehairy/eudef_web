<script setup lang="ts">
/*
 * Entwicklerportal › 03 GitHub › PR im Detail: Testvermerk. „Getestet“ oder „Fehlerhaft“, optional mit Kommentar;
 * bei „Fehlerhaft“ auf Wunsch gleich ein BUG-Ticket (09 Tickets). Der Verlauf zeigt jeden Vermerk mit Stand; hat der
 * PR seitdem neue Commits, gilt der Vermerk als „älterer Stand“. Es zählt der neueste Vermerk (Chip in der Liste,
 * Warnung beim Mergen).
 */
import { PULL_VERDICT_LABEL, type PullVerdict } from '@eudef/domain'
import { apiError, fmtAgo, fmtWhen } from '~/utils/format'

interface Review { id: number, verdict: PullVerdict, comment: string, headSha: string, by: string | null, at: string, ticket: string | null }
const props = defineProps<{ number: number, sha: string, reviews: Review[], open: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

const verdict = ref<PullVerdict | null>(null)
const comment = ref('')
const ticket = ref(true)
const priority = ref<'low' | 'mid' | 'high' | 'crit'>('high')
const assignee = ref<'me' | 'none'>('me')
const busy = ref(false)
watch(() => props.number, () => {
  verdict.value = null
  comment.value = ''
  ticket.value = true
})

const latest = computed(() => props.reviews[0] ?? null)
const outdated = (r: Review) => r.headSha.toLowerCase() !== props.sha.toLowerCase()
const chip = (v: PullVerdict) => (v === 'tested' ? 'ok' as const : 'danger' as const)

async function save() {
  if (!verdict.value || busy.value) return
  busy.value = true
  try {
    const withTicket = verdict.value === 'broken' && ticket.value
    const r = await $fetch<{ ticket: string | null }>(`/api/dev/github/pulls/${props.number}/reviews`, {
      method: 'POST',
      body: {
        verdict: verdict.value,
        comment: comment.value,
        sha: props.sha,
        ticket: withTicket ? { priority: priority.value, assignToMe: assignee.value === 'me' } : null,
      },
    })
    toast.add({
      title: r.ticket ? `Als fehlerhaft markiert, ${r.ticket} angelegt.` : `Als ${PULL_VERDICT_LABEL[verdict.value].toLowerCase()} markiert.`,
      color: 'success',
    })
    verdict.value = null
    comment.value = ''
    ticket.value = true
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const removing = ref<number | null>(null)
async function remove(r: Review) {
  removing.value = r.id
  try {
    await $fetch(`/api/dev/github/pulls/${props.number}/reviews/${r.id}`, { method: 'DELETE' })
    toast.add({ title: r.ticket ? `Vermerk zurückgenommen, ${r.ticket} bleibt bestehen.` : 'Vermerk zurückgenommen.', color: 'success' })
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    removing.value = null
  }
}
</script>

<template>
  <section
    class="flex flex-col gap-2.5 rounded-md border border-line bg-surface-200 p-4"
    data-testid="pull-test"
  >
    <div class="flex flex-wrap items-center gap-2">
      <h3 class="m-0 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase">
        Test
      </h3>
      <template v-if="latest">
        <EuChip
          :variant="chip(latest.verdict)"
          size="s"
          data-testid="pull-test-state"
        >
          {{ PULL_VERDICT_LABEL[latest.verdict] }}
        </EuChip>
        <EuChip
          v-if="outdated(latest)"
          variant="dim"
          size="s"
          :title="`Getestet wurde ${latest.headSha.slice(0, 7)}, aktuell ist ${sha.slice(0, 7)}`"
          data-testid="pull-test-outdated"
        >
          Älterer Stand
        </EuChip>
        <span class="text-[12px] text-ink-dim">{{ latest.by ?? 'Unbekannt' }} · {{ fmtAgo(latest.at) }}</span>
      </template>
      <span
        v-else
        class="text-[12px] text-ink-dim"
      >Noch nicht getestet</span>
    </div>

    <div
      class="flex flex-wrap gap-2"
      role="group"
      aria-label="Testergebnis"
    >
      <EuButton
        size="s"
        :aria-pressed="verdict === 'tested'"
        data-testid="pull-test-tested"
        @click="verdict = verdict === 'tested' ? null : 'tested'"
      >
        <EuGlyph name="check" /> Getestet
      </EuButton>
      <EuButton
        size="s"
        :aria-pressed="verdict === 'broken'"
        data-testid="pull-test-broken"
        @click="verdict = verdict === 'broken' ? null : 'broken'"
      >
        <EuGlyph name="warning" /> Fehlerhaft
      </EuButton>
    </div>

    <template v-if="verdict">
      <EuField :label="verdict === 'broken' ? 'Was geht nicht? (optional)' : 'Kommentar (optional)'">
        <EuInput
          v-model="comment"
          as="textarea"
          rows="3"
          maxlength="2000"
          :placeholder="verdict === 'broken' ? 'Schritte, Seite, erwartet vs. passiert …' : 'Was hast du geprüft?'"
          data-testid="pull-test-comment"
        />
      </EuField>
      <template v-if="verdict === 'broken'">
        <EuCheckLabel
          v-model="ticket"
          data-testid="pull-test-ticket"
        >
          BUG-Ticket anlegen
        </EuCheckLabel>
        <div
          v-if="ticket"
          class="flex flex-wrap items-end gap-3"
        >
          <EuField label="Priorität">
            <EuInput
              v-model="priority"
              as="select"
              data-testid="pull-test-priority"
            >
              <option value="crit">
                Kritisch
              </option>
              <option value="high">
                Hoch
              </option>
              <option value="mid">
                Mittel
              </option>
              <option value="low">
                Niedrig
              </option>
            </EuInput>
          </EuField>
          <EuField label="Zuständig">
            <EuInput
              v-model="assignee"
              as="select"
            >
              <option value="me">
                ich
              </option>
              <option value="none">
                niemand
              </option>
            </EuInput>
          </EuField>
          <p class="m-0 basis-full text-[12px] text-ink-dim">
            Landet als BUG-xx unter 07 Tickets (Spalte „Neu“), mit PR-Nummer im Titel und deinem Kommentar als Beschreibung.
          </p>
        </div>
      </template>
      <p
        v-if="!open"
        class="m-0 text-[12px] text-ink-dim"
      >
        Der PR ist nicht mehr offen; der Vermerk gilt für seinen letzten Stand {{ sha.slice(0, 7) }}.
      </p>
      <div class="flex flex-wrap gap-2">
        <EuButton
          :variant="verdict === 'broken' ? 'danger' : 'primary'"
          :disabled="busy"
          data-testid="pull-test-save"
          @click="save"
        >
          {{ busy ? 'Speichert …' : verdict === 'broken' ? (ticket ? 'Fehlerhaft + Ticket anlegen' : 'Als fehlerhaft markieren') : 'Als getestet markieren' }}
        </EuButton>
        <EuButton
          variant="ghost"
          :disabled="busy"
          @click="verdict = null"
        >
          Abbrechen
        </EuButton>
      </div>
    </template>

    <ul
      v-if="reviews.length"
      class="m-0 flex list-none flex-col rounded-md border border-line bg-surface-100 p-0"
    >
      <li
        v-for="r in reviews"
        :key="r.id"
        class="flex flex-col gap-1 border-b border-line px-3 py-2 last:border-b-0"
        data-testid="pull-test-entry"
      >
        <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <EuChip
            :variant="chip(r.verdict)"
            size="s"
          >
            {{ PULL_VERDICT_LABEL[r.verdict] }}
          </EuChip>
          <span class="text-[13px] text-ink">{{ r.by ?? 'Unbekannt' }}</span>
          <span class="font-mono text-[11px] text-ink-dim">{{ fmtWhen(r.at) }} · Stand {{ r.headSha.slice(0, 7) }}{{ outdated(r) ? ' (älter)' : '' }}</span>
          <NuxtLink
            v-if="r.ticket"
            :to="`/entwickler/tickets?t=${r.ticket}`"
            class="font-mono text-[12px] text-accent-text no-underline hover:underline"
            data-testid="pull-test-ticket-link"
          >{{ r.ticket }}</NuxtLink>
          <span class="flex-1" />
          <EuButton
            size="s"
            variant="ghost"
            :disabled="removing === r.id"
            :aria-label="`Vermerk von ${r.by ?? 'Unbekannt'} zurücknehmen`"
            data-testid="pull-test-remove"
            @click="remove(r)"
          >
            <EuGlyph name="undo" /> Zurücknehmen
          </EuButton>
        </div>
        <p
          v-if="r.comment"
          class="m-0 text-[13px] leading-normal whitespace-pre-line text-ink-soft"
        >
          {{ r.comment }}
        </p>
      </li>
    </ul>
  </section>
</template>

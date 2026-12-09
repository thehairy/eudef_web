<script setup lang="ts">
/*
 * Entwicklerportal › 05 Fehlerprotokoll: eine Fehlergruppe als Schublade rechts. Stacktrace (eigene Zeilen hell,
 * Bibliotheken grau), letzte Vorkommen und Anfrage (Ort, Seiten, Browser, Stand). Betroffene nur als Anzahl, ohne
 * Namen (Datenschutz). Knöpfe: BUG-Ticket anlegen, Ignorieren, Als behoben markieren, Wieder öffnen.
 */
import { type ErrorAction, ERROR_SOURCE_LABEL, ERROR_STATE_LABEL } from '@eudef/domain'
import type { ErrorGroupDetail } from '../../../server/lib/errors-log'
import { apiError, fmtWhen } from '~/utils/format'

const props = defineProps<{ id: number, live: string | null, fresh: boolean }>()
const emit = defineEmits<{ close: [], changed: [] }>()
const toast = useToast()

const { data, error, refresh } = useLazyFetch<ErrorGroupDetail>(() => `/api/dev/errors/${props.id}`, { server: false })
const g = computed(() => data.value ?? null)

type Tab = 'stack' | 'occ' | 'req'
const tab = ref<Tab>('stack')
watch(() => props.id, () => (tab.value = 'stack'))
const tabs = computed(() => [
  { key: 'stack' as const, label: 'Stacktrace' },
  { key: 'occ' as const, label: `Vorkommen (${g.value?.occurrences.length ?? 0})` },
  { key: 'req' as const, label: 'Anfrage' },
])
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const can = (a: ErrorAction) => !!g.value?.actions.includes(a)

const busy = ref(false)
const TOAST: Record<Exclude<ErrorAction, 'ticket'>, string> = {
  ignore: 'Ignoriert. Taucht nur noch unter „Ignoriert“ auf.',
  unignore: 'Wird nicht mehr ignoriert.',
  fixed: 'Als behoben markiert. Kommt der Fehler nach dem nächsten Deploy wieder, geht die Gruppe wieder auf.',
  reopen: 'Wieder geöffnet.',
}
async function act(op: Exclude<ErrorAction, 'ticket'>) {
  busy.value = true
  try {
    await $fetch(`/api/dev/errors/${props.id}`, { method: 'POST', body: { op } })
    toast.add({ title: TOAST[op], color: 'success' })
    await refresh()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const bugOpen = ref(false)
async function onTicket(key: string) {
  bugOpen.value = false
  toast.add({ title: `${key} unter Tickets angelegt.`, color: 'success' })
  await refresh()
  emit('changed')
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !bugOpen.value) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
const LINE = { err: 'text-danger-text', app: 'text-ink', dim: 'text-ink-dim' } as const
</script>

<template>
  <aside
    class="fixed inset-y-0 right-0 z-50 flex w-[min(680px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100"
    :aria-label="g ? `Fehlergruppe: ${g.title}` : 'Fehlergruppe'"
    data-testid="errors-drawer"
  >
    <div class="sticky top-0 z-10 flex flex-col gap-2 border-b border-line bg-surface-100 px-5 py-3">
      <div class="flex flex-wrap items-center gap-2">
        <template v-if="g">
          <EuChip
            size="s"
            variant="muted"
          >
            {{ ERROR_SOURCE_LABEL[g.source] }}
          </EuChip>
          <EuChip
            v-if="fresh"
            size="s"
            variant="danger"
          >
            {{ live ? `NEU SEIT ${live}` : 'NEU' }}
          </EuChip>
          <EuChip
            size="s"
            :variant="g.state === 'open' ? 'danger' : g.state === 'expected' ? 'reserve' : g.state === 'fixed' ? 'free' : g.state === 'ticket' ? 'ok' : 'dim'"
            data-testid="errors-drawer-state"
          >
            {{ ERROR_STATE_LABEL[g.state] }}
          </EuChip>
          <EuChip
            v-if="g.ticket"
            size="s"
            variant="ok"
            data-testid="errors-drawer-ticket"
          >
            {{ g.ticket.key }} · {{ g.ticket.statusLabel }}
          </EuChip>
        </template>
        <span class="flex-1" />
        <EuButton
          size="s"
          aria-label="Fehlergruppe schließen"
          @click="emit('close')"
        >
          Schließen <EuGlyph name="x" />
        </EuButton>
      </div>
      <template v-if="g">
        <h2
          class="m-0 font-mono text-[15px] leading-snug font-medium break-words text-ink"
          data-testid="errors-drawer-title"
        >
          {{ g.title }}
        </h2>
        <p class="m-0 flex flex-wrap gap-x-4.5 gap-y-1 text-[12px] text-ink-muted">
          <span><b
            class="text-ink"
            data-testid="errors-drawer-count"
          >{{ g.count }}×</b> · {{ g.people ? pl(g.people, 'Person', 'Personen') : 'ohne angemeldete Person' }}</span>
          <span>erstmals {{ fmtWhen(g.firstSeenAt) }}</span>
          <span>zuletzt {{ fmtWhen(g.lastSeenAt) }}</span>
          <span
            v-if="g.file"
            class="font-mono"
          >{{ g.file }}</span>
        </p>
      </template>
    </div>

    <p
      v-if="error && !g"
      class="m-0 px-5 py-4 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <p
      v-else-if="!g"
      class="m-0 px-5 py-4 text-[14px] text-ink-muted"
    >
      Lädt …
    </p>
    <div
      v-else
      class="flex flex-col gap-4 px-5 py-4"
    >
      <EuNotice
        v-if="g.state === 'expected'"
        variant="warn"
      >
        Typisch direkt nach einem Deploy: Ein Tab mit der alten Version will eine Datei laden, die es nicht mehr gibt. Nuxt lädt die Seite dann selbst neu.
        Solche Gruppen heißen „Nach Deploy erwartet“ und zählen oben nicht mit; sie schließen sich nach 2 h ohne neues Vorkommen.
      </EuNotice>
      <p
        v-if="g.stateChangedAt && g.state !== 'open'"
        class="m-0 text-[12px] text-ink-dim"
        data-testid="errors-drawer-changed"
      >
        {{ ERROR_STATE_LABEL[g.state] }} seit {{ fmtWhen(g.stateChangedAt) }}{{ g.stateChangedBy ? ` · ${g.stateChangedBy}` : ' · automatisch' }}<template v-if="g.ticket && g.sinceTicket !== null">
          · seit dem Ticket {{ g.sinceTicket }}× mehr
        </template>
      </p>

      <EuTabs
        v-model="tab"
        :items="tabs"
        label="Ansicht"
        testid-prefix="errors-tab-"
        :presence="false"
      />

      <template v-if="tab === 'stack'">
        <pre
          v-if="g.stack.length"
          class="m-0 overflow-x-auto rounded-md border border-line bg-bg p-3.5 font-mono text-[12px] leading-[1.6]"
          data-testid="errors-stack"
        ><span
          v-for="(l, i) in g.stack"
          :key="i"
          class="block whitespace-pre"
          :class="LINE[l.kind]"
          :data-kind="l.kind"
        >{{ l.text }}</span></pre>
        <p
          v-else
          class="m-0 text-[13px] text-ink-muted"
        >
          Kein Stacktrace übermittelt.
        </p>
        <p class="m-0 text-[12px] text-ink-dim">
          Eigene Dateien hell, Bibliotheken grau. Im Browser sind die Dateien des Live-Portals gebündelt; dort hilft meist die Seite.
        </p>
      </template>

      <table
        v-else-if="tab === 'occ'"
        class="w-full border-collapse text-[13px]"
        data-testid="errors-occurrences"
      >
        <thead>
          <tr class="text-left font-mono text-[11px] tracking-[0.08em] text-ink-dim uppercase">
            <th class="border-b border-line py-1.5 pr-3 font-normal">
              Wann
            </th>
            <th class="border-b border-line py-1.5 pr-3 font-normal">
              Browser
            </th>
            <th class="border-b border-line py-1.5 pr-3 font-normal">
              Seite
            </th>
            <th class="border-b border-line py-1.5 font-normal">
              Stand
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(o, i) in g.occurrences"
            :key="i"
          >
            <td class="border-b border-line py-1.5 pr-3 font-mono text-[12px] whitespace-nowrap">
              {{ fmtWhen(o.at) }}
            </td>
            <td class="border-b border-line py-1.5 pr-3">
              {{ o.browser ?? '–' }}
            </td>
            <td class="border-b border-line py-1.5 pr-3 font-mono text-[12px] break-all">
              {{ o.page ?? '–' }}
            </td>
            <td class="border-b border-line py-1.5 text-[12px] whitespace-nowrap">
              {{ o.release }}
            </td>
          </tr>
          <tr v-if="!g.occurrences.length">
            <td
              colspan="4"
              class="py-2 text-ink-muted"
            >
              Keine Vorkommen der letzten 30 Tage gespeichert.
            </td>
          </tr>
        </tbody>
      </table>
      <p
        v-if="tab === 'occ'"
        class="m-0 text-[12px] text-ink-dim"
      >
        Die letzten 20 Vorkommen, ohne Personen. Bei einer Fehlerflut speichert das Portal je Gruppe höchstens 30 Vorkommen je Minute; der Zähler zählt alle.
      </p>

      <dl
        v-else-if="tab === 'req'"
        class="m-0 grid grid-cols-[140px_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]"
        data-testid="errors-request"
      >
        <dt class="text-ink-muted">
          Ort
        </dt>
        <dd class="m-0 font-mono">
          {{ g.location }}
        </dd>
        <dt class="text-ink-muted">
          Seiten
        </dt>
        <dd
          class="m-0 font-mono"
          data-testid="errors-pages"
        >
          <span
            v-for="p in g.pages"
            :key="p.page"
            class="block"
          >{{ p.page }} <span class="text-ink-dim">({{ p.n }}×)</span></span>
          <span v-if="!g.pages.length">{{ g.page ?? '–' }}</span>
        </dd>
        <dt class="text-ink-muted">
          Stand
        </dt>
        <dd class="m-0">
          zuletzt {{ g.lastRelease }} · erstmals {{ g.firstRelease }}
        </dd>
        <dt class="text-ink-muted">
          Browser
        </dt>
        <dd
          class="m-0"
          data-testid="errors-browsers"
        >
          {{ g.browsers.length ? g.browsers.map(b => `${b.browser} (${b.n}×)`).join(', ') : '–' }}
        </dd>
        <dt class="text-ink-muted">
          Personen
        </dt>
        <dd class="m-0">
          {{ g.people ? pl(g.people, 'Person', 'Personen') : 'keine angemeldete Person' }} (ohne Namen)
        </dd>
        <dt class="text-ink-muted">
          Inhalt
        </dt>
        <dd class="m-0 text-ink-dim">
          wird nicht gespeichert (Datenschutz)
        </dd>
      </dl>
    </div>

    <div
      v-if="g"
      class="sticky bottom-0 mt-auto flex flex-wrap items-center gap-2 border-t border-line bg-surface-100 px-5 py-3"
    >
      <EuButton
        v-if="g.ticket"
        :to="`/entwickler/tickets?t=${g.ticket.key}`"
        size="s"
        data-testid="errors-ticket-open"
      >
        {{ g.ticket.key }} öffnen
      </EuButton>
      <EuButton
        v-if="can('ticket')"
        size="s"
        variant="primary"
        :disabled="busy"
        data-testid="errors-bug-open"
        @click="bugOpen = true"
      >
        BUG-Ticket anlegen
      </EuButton>
      <EuButton
        v-if="can('ignore')"
        size="s"
        :disabled="busy"
        data-testid="errors-ignore"
        @click="act('ignore')"
      >
        Ignorieren
      </EuButton>
      <EuButton
        v-if="can('unignore')"
        size="s"
        :disabled="busy"
        data-testid="errors-unignore"
        @click="act('unignore')"
      >
        Nicht mehr ignorieren
      </EuButton>
      <EuButton
        v-if="can('fixed')"
        size="s"
        :disabled="busy"
        title="Kommt der Fehler nach dem nächsten Deploy wieder, geht die Gruppe von selbst wieder auf."
        data-testid="errors-fixed"
        @click="act('fixed')"
      >
        Als behoben markieren
      </EuButton>
      <EuButton
        v-if="can('reopen')"
        size="s"
        :disabled="busy"
        data-testid="errors-reopen"
        @click="act('reopen')"
      >
        Wieder öffnen
      </EuButton>
    </div>

    <DevBugDialog
      v-if="bugOpen && g"
      :group="g"
      @close="bugOpen = false"
      @done="onTicket"
    />
  </aside>
</template>

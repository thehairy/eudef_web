<script setup lang="ts">
/*
 * Entwicklerportal › 03 GitHub: ein PR des Portal-Repos im Detail (Schublade rechts). Stand, Checks, Stack, Dateien,
 * Commits, Beschreibung, und Mergen direkt aus dem Portal. Bei gestapelten PRs merged GitHub alles bis hier auf einmal
 * (der oberste nimmt den ganzen Stack mit). Gemergt wird immer mit Merge-Commit; das Ergebnis fragt die Schublade alle
 * 2 Sekunden ab, bis GitHub fertig ist. Darüber der Testvermerk (getestet/fehlerhaft, optional mit BUG-Ticket).
 */
import { mergeRunText, type MergeRunState } from '@eudef/domain'
import { apiError, fmtAgo, fmtWhen } from '~/utils/format'

const props = defineProps<{ number: number }>()
const emit = defineEmits<{ close: [], merged: [], reviewed: [] }>()
const toast = useToast()

const { data, error, pending } = useFetch(() => `/api/dev/github/pulls/${props.number}`)
type Detail = NonNullable<typeof data.value>
type Check = Detail['checks']['list'][number]

const reloading = ref(false)
async function reload() {
  reloading.value = true
  try {
    data.value = await $fetch<Detail>(`/api/dev/github/pulls/${props.number}`, { query: { refresh: 1 } })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    reloading.value = false
  }
}

async function onReviewed() {
  await reload()
  emit('reviewed')
}

const STATE_LABEL = { open: 'Offen', closed: 'Geschlossen', merged: 'Gemergt' } as const
const stateChip = (d: Pick<Detail, 'state' | 'draft'>) =>
  d.state === 'open' ? (d.draft ? { label: 'Entwurf', variant: 'dim' as const } : { label: 'Offen', variant: 'pending' as const }) : { label: STATE_LABEL[d.state], variant: d.state === 'merged' ? 'ok' as const : 'danger' as const }
const CHECKS = {
  ok: { label: 'Checks grün', variant: 'ok' },
  failed: { label: 'Checks rot', variant: 'danger' },
  running: { label: 'Checks laufen', variant: 'pending' },
  none: { label: 'Keine Checks', variant: 'dim' },
} as const
function checkChip(c: Check): { label: string, variant: 'ok' | 'danger' | 'pending' | 'dim' } {
  if (c.status !== 'completed') return { label: c.status === 'queued' ? 'Wartet' : 'Läuft', variant: 'pending' }
  if (c.conclusion === 'success') return { label: 'Erfolg', variant: 'ok' }
  if (c.conclusion === 'skipped') return { label: 'Übersprungen', variant: 'dim' }
  if (c.conclusion === 'neutral') return { label: 'Neutral', variant: 'dim' }
  return { label: 'Fehlgeschlagen', variant: 'danger' }
}
function duration(c: Check): string {
  if (!c.startedAt || !c.completedAt) return ''
  const sec = Math.max(0, Math.round((new Date(c.completedAt).getTime() - new Date(c.startedAt).getTime()) / 1000))
  return sec >= 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec} s`
}
const TOKEN_LABEL = { own: 'dein eigenes Token', deploy: 'das Deploy-Token', portal: 'das Portal-Token' } as const
const FILE_STATUS: Record<string, string> = { added: 'neu', removed: 'gelöscht', modified: 'geändert', renamed: 'umbenannt' }

/* Stack oben zuerst, wie in der Liste */
const stackTop = computed(() => [...(data.value?.stack?.members ?? [])].reverse())
const mergeLabel = computed(() => {
  const n = data.value?.plan.numbers.length ?? 0
  if (!data.value?.stack || n <= 1) return 'Mergen (Merge-Commit)'
  const top = data.value.stack.position === data.value.stack.size
  return top ? `Ganzen Stack mergen (${n} PRs)` : `Stack bis hier mergen (${n} PRs)`
})

/* Mergen: erst Nachfrage, dann anstoßen, dann Stand abfragen */
const confirm = ref(false)
const force = ref(false)
const busy = ref(false)
const run = ref<{ state: MergeRunState, message: string | null, count: number } | null>(null)
let poll: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(poll))
watch(() => props.number, () => {
  confirm.value = false
  force.value = false
  run.value = null
  clearTimeout(poll)
})

async function finish(state: MergeRunState, message: string | null, count: number) {
  run.value = { state, message, count }
  if (state === 'merged') {
    toast.add({ title: mergeRunText(state, count, message), color: 'success' })
    emit('merged')
    await reload()
  }
}

async function watchRun(uuid: string, count: number, tries = 0) {
  try {
    const r = await $fetch(`/api/dev/github/pulls/${props.number}/merge`, { query: { uuid } })
    if (r.state === 'pending' || r.state === 'enqueued') {
      run.value = { state: r.state, message: r.message, count }
      if (tries < 45) poll = setTimeout(() => void watchRun(uuid, count, tries + 1), 2000)
      else run.value = { state: r.state, message: 'GitHub ist nach 90 Sekunden noch nicht fertig. Stand auf GitHub prüfen oder neu laden.', count }
      return
    }
    await finish(r.state, r.message, count)
  }
  catch (e) {
    run.value = { state: 'failed', message: apiError(e).message, count }
  }
}

async function merge() {
  const d = data.value
  if (!d) return
  busy.value = true
  run.value = null
  try {
    const r = await $fetch(`/api/dev/github/pulls/${props.number}/merge`, { method: 'POST', body: { sha: d.head.sha, force: force.value } })
    confirm.value = false
    const count = r.numbers.length
    if ((r.state === 'pending' || r.state === 'enqueued') && r.uuid) {
      run.value = { state: r.state, message: r.message, count }
      poll = setTimeout(() => void watchRun(r.uuid!, count), 1500)
    }
    else {
      await finish(r.state, r.message, count)
    }
  }
  catch (e) {
    run.value = { state: 'failed', message: apiError(e).message, count: d.plan.numbers.length }
  }
  finally {
    busy.value = false
  }
}
const running = computed(() => run.value?.state === 'pending' || run.value?.state === 'enqueued')

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <aside
    class="fixed inset-y-0 right-0 z-50 flex w-[min(680px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100"
    :aria-label="`PR #${number}`"
    data-testid="pull-drawer"
  >
    <div class="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface-100 px-5 py-3">
      <a
        :href="data?.url ?? '#'"
        target="_blank"
        rel="noopener"
        class="font-mono text-[14px] font-medium text-accent-text no-underline hover:underline"
      >#{{ number }} <EuGlyph name="external" /></a>
      <span
        v-if="data"
        class="text-[12px] text-ink-dim"
      >Stand {{ fmtAgo(data.fetchedAt) }}</span>
      <span class="flex-1" />
      <EuButton
        size="s"
        variant="ghost"
        :disabled="reloading"
        data-testid="pull-reload"
        @click="reload"
      >
        <EuGlyph name="refresh" /> Neu laden
      </EuButton>
      <EuButton
        size="s"
        aria-label="Schließen"
        @click="emit('close')"
      >
        Schließen <EuGlyph name="x" />
      </EuButton>
    </div>

    <div
      v-if="error && !data"
      class="px-5 py-4"
    >
      <EuNotice variant="danger">
        {{ apiError(error).message }}
      </EuNotice>
    </div>
    <p
      v-else-if="pending && !data"
      class="m-0 px-5 py-4 text-[14px] text-ink-muted"
    >
      Lädt …
    </p>

    <div
      v-else-if="data"
      class="flex flex-col gap-5 px-5 py-4"
    >
      <header class="flex flex-col gap-2">
        <h2
          class="m-0 text-[19px] leading-snug font-semibold text-ink"
          data-testid="pull-title"
        >
          {{ data.title }}
        </h2>
        <div class="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted">
          <EuChip
            :variant="stateChip(data).variant"
            size="s"
            data-testid="pull-state"
          >
            {{ stateChip(data).label }}
          </EuChip>
          <EuChip
            :variant="CHECKS[data.checks.state].variant"
            size="s"
            data-testid="pull-checks-state"
          >
            {{ CHECKS[data.checks.state].label }}
          </EuChip>
          <EuChip
            v-if="data.stack"
            size="s"
          >
            Stack {{ data.stack.position }}/{{ data.stack.size }}
          </EuChip>
          <EuChip
            v-for="m in data.migrations"
            :key="m"
            variant="danger"
            size="s"
          >
            Migration {{ m }}
          </EuChip>
          <EuChip
            v-if="data.state === 'open' && data.mergeable === false"
            variant="danger"
            size="s"
          >
            Konflikt
          </EuChip>
        </div>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[12px] text-ink-muted">
          <span>{{ data.head.ref }} <EuGlyph name="arrow-right" /> {{ data.base }}</span>
          <span>{{ data.author }}</span>
          <span><span class="text-ok-text">+{{ data.additions }}</span> <span class="text-danger-text">−{{ data.deletions }}</span> · {{ data.changedFiles }} Dateien · {{ data.commitCount }} Commits</span>
          <span v-if="data.mergedAt">gemergt {{ fmtWhen(data.mergedAt) }}{{ data.mergedBy ? ` von ${data.mergedBy}` : '' }}</span>
          <span v-else>geändert {{ fmtWhen(data.updatedAt) }}</span>
        </div>
      </header>

      <!-- Testvermerk -->
      <DevPullTest
        :number="number"
        :sha="data.head.sha"
        :reviews="data.reviews"
        :open="data.state === 'open'"
        @changed="onReviewed"
      />

      <!-- Mergen -->
      <section
        v-if="data.state === 'open' || run"
        class="flex flex-col gap-2.5 rounded-md border border-line bg-surface-200 p-4"
        data-testid="pull-merge"
      >
        <h3 class="m-0 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase">
          Mergen in {{ data.branch }}
        </h3>
        <EuNotice
          v-if="run"
          :variant="run.state === 'failed' ? 'danger' : run.state === 'merged' ? 'info' : 'warn'"
          data-testid="pull-merge-run"
        >
          {{ mergeRunText(run.state, run.count, run.message) }}
          <template v-if="run.state !== 'failed' && run.message && run.state !== 'merged'">
            {{ run.message }}
          </template>
        </EuNotice>
        <template v-if="data.state === 'open' && run?.state !== 'merged'">
          <EuNotice
            v-for="b in data.plan.blockers"
            :key="b"
            variant="danger"
            data-testid="pull-merge-blocker"
          >
            {{ b }}
          </EuNotice>
          <template v-if="!data.plan.blockers.length">
            <p class="m-0 text-[13px] leading-normal text-ink-soft">
              <template v-if="data.plan.numbers.length > 1">
                GitHub merged den Stack bis hier auf einmal:
                <span class="font-mono text-ink">{{ data.plan.numbers.map(n => `#${n}`).join(', ') }}</span>.
                Klappt einer nicht, bleibt alles offen.
              </template>
              <template v-else>
                Der PR geht mit einem Merge-Commit nach {{ data.branch }}.
              </template>
              Über {{ data.token.source ? TOKEN_LABEL[data.token.source] : 'kein Token' }}{{ data.token.login ? ` (${data.token.login})` : '' }}.
            </p>
            <EuNotice
              v-if="data.plan.warnings.length"
              variant="warn"
              data-testid="pull-merge-warning"
            >
              {{ data.plan.warnings.join(' ') }}
            </EuNotice>
            <EuCheckLabel
              v-if="data.plan.warnings.length"
              v-model="force"
              data-testid="pull-merge-force"
            >
              Trotzdem mergen
            </EuCheckLabel>
            <div class="flex flex-wrap items-center gap-2">
              <EuButton
                v-if="!confirm"
                variant="primary"
                :disabled="busy || running || (data.plan.warnings.length > 0 && !force)"
                data-testid="pull-merge-button"
                @click="confirm = true"
              >
                {{ mergeLabel }}
              </EuButton>
              <template v-else>
                <span class="text-[13px] text-ink">
                  Wirklich {{ data.plan.numbers.map(n => `#${n}`).join(', ') }} nach {{ data.branch }} mergen?
                </span>
                <EuButton
                  variant="primary"
                  :disabled="busy"
                  data-testid="pull-merge-confirm"
                  @click="merge"
                >
                  {{ busy ? 'Wird angestoßen …' : 'Ja, mergen' }}
                </EuButton>
                <EuButton
                  variant="ghost"
                  :disabled="busy"
                  @click="confirm = false"
                >
                  Abbrechen
                </EuButton>
              </template>
            </div>
          </template>
        </template>
      </section>

      <!-- Stack -->
      <section
        v-if="data.stack"
        class="flex flex-col gap-2"
        data-testid="pull-stack"
      >
        <h3 class="m-0 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase">
          Stack #{{ data.stack.number }} auf {{ data.stack.base }} · oben zuerst
        </h3>
        <ul class="m-0 flex list-none flex-col rounded-md border border-line p-0">
          <li
            v-for="m in stackTop"
            :key="m.number"
            class="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line px-3 py-2 last:border-b-0"
            :class="m.number === number ? 'bg-accent-soft' : ''"
            data-testid="pull-stack-member"
          >
            <a
              :href="m.url"
              target="_blank"
              rel="noopener"
              class="font-mono text-[12px] text-accent-text no-underline hover:underline"
            >#{{ m.number }}</a>
            <span class="min-w-0 flex-1 text-[13px] text-ink">{{ m.title }}</span>
            <EuChip
              :variant="stateChip(m).variant"
              size="s"
            >
              {{ stateChip(m).label }}
            </EuChip>
            <EuChip
              v-if="m.state === 'open'"
              :variant="CHECKS[m.checks].variant"
              size="s"
            >
              {{ CHECKS[m.checks].label }}
            </EuChip>
            <span
              v-if="m.along"
              class="font-mono text-[11px] text-accent-text"
              data-testid="pull-stack-along"
            >geht mit</span>
          </li>
        </ul>
      </section>

      <!-- Checks -->
      <section
        class="flex flex-col gap-2"
        data-testid="pull-checks"
      >
        <h3 class="m-0 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase">
          Checks · {{ data.head.sha.slice(0, 7) }}
        </h3>
        <p
          v-if="!data.checks.list.length"
          class="m-0 text-[13px] text-ink-muted"
        >
          Für diesen Stand gibt es keine Checks.
        </p>
        <ul
          v-else
          class="m-0 flex list-none flex-col rounded-md border border-line p-0"
        >
          <li
            v-for="c in data.checks.list"
            :key="c.name"
            class="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line px-3 py-2 last:border-b-0"
            data-testid="pull-check"
          >
            <EuChip
              :variant="checkChip(c).variant"
              size="s"
            >
              {{ checkChip(c).label }}
            </EuChip>
            <component
              :is="c.url ? 'a' : 'span'"
              :href="c.url ?? undefined"
              target="_blank"
              rel="noopener"
              class="min-w-0 flex-1 text-[13px] text-ink no-underline hover:underline"
            >
              {{ c.name }}
            </component>
            <span class="font-mono text-[11px] text-ink-dim">{{ [c.app, duration(c)].filter(Boolean).join(' · ') }}</span>
          </li>
        </ul>
      </section>

      <!-- Beschreibung -->
      <section
        v-if="data.body.length"
        class="flex flex-col gap-1.5 text-[13px] leading-normal text-ink-soft"
        data-testid="pull-body"
      >
        <h3 class="m-0 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase">
          Beschreibung
        </h3>
        <template
          v-for="(b, bi) in data.body"
          :key="bi"
        >
          <h4
            v-if="b.kind === 'h'"
            class="m-0 mt-1 text-[13px] font-semibold text-ink"
          >
            {{ b.text }}
          </h4>
          <p
            v-else
            class="m-0"
            :class="b.kind === 'li' && 'pl-4 -indent-3'"
          >
            {{ b.kind === 'li' ? '• ' : '' }}{{ b.text }}
          </p>
        </template>
      </section>

      <details
        class="text-[13px]"
        data-testid="pull-files"
      >
        <summary class="cursor-pointer font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase select-none">
          Dateien ({{ data.changedFiles }})
        </summary>
        <ul class="m-0 mt-2 flex list-none flex-col gap-1 p-0">
          <li
            v-for="f in data.files"
            :key="f.name"
            class="flex items-baseline gap-2.5 font-mono text-[12px]"
          >
            <span class="w-[72px] shrink-0 text-ink-dim">{{ FILE_STATUS[f.status] ?? f.status }}</span>
            <span class="min-w-0 flex-1 break-all text-ink-soft">{{ f.name }}</span>
            <span class="shrink-0"><span class="text-ok-text">+{{ f.additions }}</span> <span class="text-danger-text">−{{ f.deletions }}</span></span>
          </li>
        </ul>
        <p
          v-if="data.changedFiles > data.files.length"
          class="m-0 mt-2 text-ink-muted"
        >
          … und {{ data.changedFiles - data.files.length }} weitere auf GitHub.
        </p>
      </details>

      <details
        class="text-[13px]"
        data-testid="pull-commits"
      >
        <summary class="cursor-pointer font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase select-none">
          Commits ({{ data.commits.length }})
        </summary>
        <ul class="m-0 mt-2 flex list-none flex-col gap-1 p-0">
          <li
            v-for="cm in data.commits"
            :key="cm.sha"
            class="flex flex-wrap items-baseline gap-x-2.5"
          >
            <a
              :href="cm.url"
              target="_blank"
              rel="noopener"
              class="font-mono text-[12px] text-ink-muted no-underline hover:underline"
            >{{ cm.shortSha }}</a>
            <span class="text-ink-soft">{{ cm.title }}</span>
          </li>
        </ul>
      </details>
    </div>
  </aside>
</template>

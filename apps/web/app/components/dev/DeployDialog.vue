<script setup lang="ts">
/*
 * Entwicklerportal › 02 Deploy: Dialog „Deploy-PR anlegen“ bzw. „Deploy-PR mergen“. Beim Anlegen Titel und die
 * erzeugte Beschreibung, beim Mergen was live geht. Bringt der Deploy eine Migration mit, muss die Datenbank-Sicherung in
 * Plesk bestätigt sein (prüft auch der Server). Gemergt wird immer per Merge-Commit, nie per Squash.
 */
import { deployPullBody, deployPullTitle } from '@eudef/domain'
import { apiError } from '~/utils/format'

interface Pull { number: number, title: string, migrations: string[], changelog: 'open' | 'taken' | 'internal' | null }
const props = defineProps<{
  mode: 'create' | 'merge'
  waiting: Pull[]
  migrations: string[]
  branches: { branch: string, liveBranch: string, packageBranch: string }
  open: { number: number, title: string, url: string, checks: 'none' | 'running' | 'ok' | 'failed', failedChecks: string[] } | null
}>()
const emit = defineEmits<{ close: [], done: [result: { number?: number, url?: string, notes?: { entryId: number, count: number } | null, merged?: boolean }] }>()

const title = ref(deployPullTitle(props.waiting.map(p => p.number)))
const body = computed(() => deployPullBody(props.branches, props.waiting))
const forMembers = computed(() => props.waiting.filter(p => p.changelog === 'open'))
const backup = ref(false)
const notes = ref(forMembers.value.length > 0)
const force = ref(false)
const busy = ref(false)
const failed = computed(() => props.mode === 'merge' && props.open?.checks === 'failed')
const ready = computed(() => (!props.migrations.length || backup.value) && (!failed.value || force.value) && (props.mode === 'merge' || !!title.value.trim()))

const toast = useToast()
async function submit() {
  if (!ready.value || busy.value) return
  busy.value = true
  try {
    const res = await $fetch<{ number?: number, url?: string, notes?: { entryId: number, count: number } | null, merged?: boolean }>('/api/dev/deploy', {
      method: 'POST',
      body: props.mode === 'create'
        ? { op: 'create', title: title.value.trim(), backup: backup.value, notes: notes.value }
        : { op: 'merge', number: props.open!.number, backup: backup.value, force: force.value },
    })
    emit('done', res)
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !busy.value) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
const CHECK = 'mt-0.5 size-4 shrink-0 accent-[var(--accent)]'
</script>

<template>
  <div
    class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
    @click.self="!busy && emit('close')"
  >
    <form
      class="flex w-[min(640px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5"
      role="dialog"
      aria-modal="true"
      :aria-label="mode === 'create' ? 'Deploy-PR anlegen' : 'Deploy-PR mergen'"
      data-testid="deploy-dialog"
      @submit.prevent="submit"
    >
      <div class="flex items-center justify-between gap-3">
        <h2 class="m-0 font-display text-[22px] font-bold uppercase">
          {{ mode === 'create' ? 'Deploy-PR anlegen' : `Deploy-PR #${open?.number} mergen` }}
        </h2>
        <EuButton
          size="icon"
          variant="ghost"
          aria-label="Schließen"
          :disabled="busy"
          @click="emit('close')"
        >
          ×
        </EuButton>
      </div>

      <template v-if="mode === 'create'">
        <EuField label="Titel">
          <EuInput
            v-model="title"
            maxlength="200"
            data-testid="deploy-title"
          />
        </EuField>
        <div class="flex flex-col gap-1.5">
          <EuLabel>BESCHREIBUNG (WIRD ERZEUGT)</EuLabel>
          <pre
            class="m-0 max-h-[260px] overflow-auto rounded-md border border-line bg-bg px-3 py-2.5 font-mono text-[12px] leading-[1.55] whitespace-pre-wrap text-ink-soft"
            data-testid="deploy-body"
          >{{ body }}</pre>
        </div>
      </template>
      <template v-else>
        <p class="m-0 text-[14px] text-ink-soft">
          Geht live, sobald der Workflow das Paket gebaut und Plesk es geholt hat (meist 3 bis 5 Minuten):
        </p>
        <ul class="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-ink-soft">
          <li
            v-for="p in waiting"
            :key="p.number"
          >
            <span class="font-mono text-accent-text">#{{ p.number }}</span> {{ p.title }}
          </li>
        </ul>
        <EuNotice
          v-if="failed"
          variant="danger"
        >
          Checks sind rot: {{ open?.failedChecks.join(', ') || 'siehe GitHub' }}.
        </EuNotice>
      </template>

      <EuNotice variant="info">
        <b>Merge-Methode ist fest „Merge-Commit“</b>, nie Squash (sonst laufen {{ branches.branch }} und {{ branches.liveBranch }} auseinander). Das Portal mergt nur über diesen Knopf, nicht automatisch.
      </EuNotice>

      <label
        v-if="migrations.length"
        class="flex cursor-pointer items-start gap-2.5 text-[14px] text-ink"
      >
        <input
          v-model="backup"
          type="checkbox"
          :class="CHECK"
          data-testid="deploy-backup"
        >
        <span>Datenbank-Sicherung in Plesk angelegt (Migration {{ migrations.join(', ') }} läuft beim Start automatisch)</span>
      </label>
      <label
        v-if="mode === 'create' && forMembers.length"
        class="flex cursor-pointer items-start gap-2.5 text-[14px] text-ink"
      >
        <input
          v-model="notes"
          type="checkbox"
          :class="CHECK"
          data-testid="deploy-notes"
        >
        <span>Patchnotes „Für Mitglieder“ als Entwurf in der Redaktion vorbereiten ({{ forMembers.map(p => `#${p.number}`).join(', ') }})</span>
      </label>
      <label
        v-if="failed"
        class="flex cursor-pointer items-start gap-2.5 text-[14px] text-danger-text"
      >
        <input
          v-model="force"
          type="checkbox"
          :class="CHECK"
          data-testid="deploy-force"
        >
        <span>Trotz roter Checks mergen</span>
      </label>

      <div class="flex flex-wrap justify-end gap-2">
        <EuButton
          :disabled="busy"
          @click="emit('close')"
        >
          Abbrechen
        </EuButton>
        <EuButton
          type="submit"
          variant="primary"
          :disabled="!ready || busy"
          data-testid="deploy-submit"
        >
          {{ busy ? 'Einen Moment …' : mode === 'create' ? 'PR auf GitHub anlegen' : 'Mergen (Merge-Commit)' }}
        </EuButton>
      </div>
    </form>
  </div>
</template>

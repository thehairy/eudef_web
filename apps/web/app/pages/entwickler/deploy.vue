<script setup lang="ts">
/*
 * Entwicklerportal › 02 Deploy (nur Superuser): der Weg vom Entwicklungszweig ins Live-Portal in fünf Schritten,
 * die PRs in drei Spalten (Offen = in main, noch nicht deployt · Wird deployt = Deploy-PR gemergt, Portal läuft noch
 * mit dem alten Stand · Live = im laufenden Stand) und die letzten Deploys. Deploy-PR anlegen und mergen nur auf Knopfdruck, gemergt immer per Merge-Commit.
 * Hängt der Deploy bei Plesk („Jetzt Pull“ vergessen), sagt die Seite das und was zu tun ist. Läuft gerade etwas,
 * fragt sie jede Minute neu. Jeder Superuser kann sein eigenes GitHub-Token hinterlegen, mit dem er anlegt und mergt.
 */
import { DEPLOY_IN_FLIGHT, type DeployScene, deployDuration, deployWhen } from '@eudef/domain'
import type { DeployDone } from '~/utils/deploy'
import { apiError, fmtSlotTime, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Deploy · Entwicklerportal · EUDEF', robots: 'noindex' })

const { data, error, refresh } = await useFetch('/api/dev/deploy')
const { refresh: refreshStatus } = useDevStatus()

const now = ref(Date.now())
const busy = computed(() => !!data.value && (DEPLOY_IN_FLIGHT.includes(data.value.scene) || data.value.open?.checks === 'running'))
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now()
    if (busy.value) void refresh()
  }, 60_000)
})
onBeforeUnmount(() => clearInterval(timer))

const toast = useToast()
const refreshing = ref(false)
async function refreshNow() {
  refreshing.value = true
  try {
    data.value = await $fetch('/api/dev/deploy', { query: { refresh: '1' } })
    void refreshStatus()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    refreshing.value = false
  }
}

const dialog = ref<'create' | 'merge' | null>(null)
/* Aus 09 Tickets › Backlog („Deploy-PR anlegen →“): ?tickets=1,2,3 öffnet den Dialog mit diesen Tickets unter „Schließt“ */
const route = useRoute()
const router = useRouter()
const presetTickets = computed(() => String(route.query.tickets ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0))
onMounted(() => {
  if (!presetTickets.value.length || !data.value) return
  if (data.value.open) toast.add({ title: `Deploy-PR #${data.value.open.number} ist schon offen. Tickets bitte dort verbinden oder nach dem Merge neu anlegen.`, color: 'warning' })
  else if (!data.value.waiting) toast.add({ title: 'Der Abgleich mit GitHub fehlt gerade. Bitte gleich erneut versuchen.', color: 'warning' })
  else if (!data.value.waiting.length) toast.add({ title: 'Nichts zu deployen: alle PRs sind schon live.', color: 'warning' })
  else if (!data.value.canWrite) toast.add({ title: 'Zum Anlegen braucht es ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“).', color: 'warning' })
  else dialog.value = 'create'
})
function closeDialog() {
  dialog.value = null
  if (route.query.tickets) {
    const { tickets: _t, ...rest } = route.query
    void router.replace({ query: rest })
  }
}
async function onDone(res: DeployDone) {
  closeDialog()
  if (res.merged) toast.add({ title: 'Gemergt. Der Workflow baut jetzt das Paket, Plesk holt es danach.', color: 'success' })
  else if (res.number) {
    const extra = res.notes?.count ? ` Patchnotes-Entwurf mit ${res.notes.count} ${res.notes.count === 1 ? 'Punkt' : 'Punkten'} liegt in der Redaktion.` : ''
    const linked = (res.tickets ?? 0) - (res.ticketErrors?.length ?? 0)
    const tix = linked > 0 ? ` ${linked} ${linked === 1 ? 'Ticket' : 'Tickets'} verbunden.` : ''
    toast.add({ title: `Deploy-PR #${res.number} angelegt.${extra}${tix}`, color: 'success' })
    if (res.ticketErrors?.length) toast.add({ title: `Tickets nicht verbunden: ${res.ticketErrors.join('; ')}`, color: 'error' })
  }
  await refresh()
  void refreshStatus()
}

const STEP = {
  ok: { ring: 'border-ok-text bg-ok-text/15 text-ok-text', line: 'bg-ok-text/60' },
  run: { ring: 'border-accent bg-surface-200 text-accent-text animate-pulse', line: 'bg-line-strong' },
  err: { ring: 'border-danger-text bg-danger-soft text-danger-text', line: 'bg-line-strong' },
  idle: { ring: 'border-line-strong bg-surface-200 text-ink-dim', line: 'bg-line-strong' },
} as const
const CHIP = {
  clean: { variant: 'ok', text: 'Live' },
  waiting: { variant: 'ok', text: 'Live' },
  pr: { variant: 'ok', text: 'Live' },
  building: { variant: 'pending', text: 'Neuer Stand kommt' },
  pulling: { variant: 'pending', text: 'Neuer Stand kommt' },
  failed: { variant: 'danger', text: 'Deploy gescheitert' },
  stuck: { variant: 'pending', text: 'Veraltet' },
  unknown: { variant: 'dim', text: 'Stand unbekannt' },
} as const
/* Spalte „Wird deployt“: wo der Deploy gerade steht */
const FLIGHT: Partial<Record<DeployScene, { variant: 'pending' | 'danger', text: string, edge: string }>> = {
  building: { variant: 'pending', text: 'Workflow baut', edge: 'border-l-accent' },
  pulling: { variant: 'pending', text: 'Plesk holt', edge: 'border-l-accent' },
  stuck: { variant: 'pending', text: 'Plesk hat nicht geholt', edge: 'border-l-warn' },
  failed: { variant: 'danger', text: 'Workflow gescheitert', edge: 'border-l-danger-text' },
}
const deployingCount = computed(() => data.value?.deploying.reduce((n, d) => n + (d.prs?.length ?? 0), 0) ?? 0)
const deployingNumbers = computed(() => new Set(data.value?.deploying.map(d => d.number) ?? []))
const short = (sha: string | null | undefined) => (sha ? sha.slice(0, 7) : '–')
const when = (iso: string | null | undefined) => deployWhen(iso, new Date(now.value))
const changelogTag = { open: 'Für Mitglieder', taken: 'Im Changelog', internal: 'Intern' } as const
const stuckMin = computed(() => (data.value?.packageAt ? Math.floor((now.value - Date.parse(data.value.packageAt)) / 60_000) : 0))
</script>

<template>
  <PortalPage title="Deploy">
    <p
      v-if="error && !data"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
      data-testid="deploy-error"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <EuNotice
        v-if="data.stale"
        variant="warn"
      >
        GitHub war gerade nicht erreichbar. Angezeigt wird der letzte bekannte Stand.
      </EuNotice>

      <EuCard data-testid="deploy-pipeline">
        <EuCardHead>
          <EuLabel>WEG INS LIVE-PORTAL</EuLabel>
          <div class="flex flex-wrap items-center gap-2">
            <EuButton
              size="s"
              :disabled="refreshing"
              data-testid="deploy-refresh"
              @click="refreshNow"
            >
              <span
                :class="refreshing ? 'animate-spin' : ''"
                aria-hidden="true"
              ><EuGlyph name="refresh" /></span>
              {{ data.scene === 'stuck' ? 'Erneut prüfen' : 'Aktualisieren' }}
            </EuButton>
            <template v-if="data.scene === 'stuck'">
              <EuButton
                v-if="data.pleskUrl"
                :href="data.pleskUrl"
                target="_blank"
                rel="noopener"
                size="s"
                variant="primary"
                data-testid="deploy-plesk"
              >
                Plesk öffnen <EuGlyph name="external" />
              </EuButton>
            </template>
            <EuButton
              v-else-if="data.scene === 'failed' && data.run"
              :href="data.run.url"
              target="_blank"
              rel="noopener"
              size="s"
              variant="primary"
            >
              Workflow ansehen <EuGlyph name="external" />
            </EuButton>
            <span
              v-else-if="DEPLOY_IN_FLIGHT.includes(data.scene)"
              class="text-[12px] text-ink-muted"
            >Läuft. Die Seite fragt jede Minute neu.</span>
            <template v-else-if="data.open">
              <EuButton
                :href="data.open.url"
                target="_blank"
                rel="noopener"
                size="s"
                data-testid="deploy-open-link"
              >
                PR #{{ data.open.number }} auf GitHub <EuGlyph name="external" />
              </EuButton>
              <EuButton
                size="s"
                variant="primary"
                :disabled="!data.canWrite || data.open.checks === 'running' || data.open.mergeable === false"
                :title="!data.canWrite ? 'Braucht ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“)' : data.open.checks === 'running' ? 'Die Checks laufen noch' : undefined"
                data-testid="deploy-merge"
                @click="dialog = 'merge'"
              >
                Mergen (Merge-Commit)
              </EuButton>
            </template>
            <EuButton
              v-else-if="data.waiting?.length"
              size="s"
              variant="primary"
              :disabled="!data.canWrite"
              :title="!data.canWrite ? 'Braucht ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“)' : undefined"
              data-testid="deploy-create"
              @click="dialog = 'create'"
            >
              Deploy-PR anlegen
            </EuButton>
            <EuButton
              v-else
              size="s"
              variant="primary"
              disabled
            >
              Nichts zu deployen
            </EuButton>
          </div>
        </EuCardHead>
        <ol class="m-0 grid list-none grid-cols-5 gap-0 px-5 pt-4.5 pb-5 max-[1000px]:grid-cols-1 max-[1000px]:gap-3">
          <li
            v-for="(s, i) in data.steps"
            :key="s.key"
            class="flex min-w-0 flex-col gap-1.5 pr-3.5"
            :data-state="s.state"
            data-testid="deploy-step"
          >
            <div class="flex items-center gap-2">
              <span
                class="inline-flex size-6.5 shrink-0 items-center justify-center rounded-full border-[1.5px] font-mono text-[12px] font-medium"
                :class="STEP[s.state].ring"
              ><EuGlyph
                v-if="s.state === 'ok'"
                name="check"
              /><template v-else>{{ s.state === 'err' ? '!' : i + 1 }}</template></span>
              <span
                v-if="i < data.steps.length - 1"
                class="h-0.5 flex-1 rounded-xs max-[1000px]:hidden"
                :class="STEP[s.state].line"
              />
            </div>
            <span class="text-[14px] font-semibold text-ink">{{ s.label }}</span>
            <span class="text-[12px] leading-[1.45] text-ink-muted">{{ s.text }}</span>
          </li>
        </ol>
        <EuNotice
          v-if="data.scene === 'stuck'"
          variant="warn"
          class="mx-5 mb-4.5"
          data-testid="deploy-stuck"
        >
          Der Workflow hat <code>{{ data.branches.packageBranch }}</code> um {{ when(data.packageAt) }} auf den Stand <b>{{ short(data.heads.live) }}</b> gesetzt, das Portal läuft aber seit {{ stuckMin }} Minuten noch mit <b>{{ data.running.short }}</b>{{ data.running.number ? ` (#${data.running.number})` : '' }}.
          Meist hat Plesk den Webhook verpasst: in Plesk unter Git <b>„Jetzt Pull“</b>, dann <b>„Jetzt bereitstellen“</b>. Das Portal merkt den neuen Stand beim nächsten Start von selbst.
        </EuNotice>
        <EuNotice
          v-else-if="data.scene === 'failed'"
          variant="danger"
          class="mx-5 mb-4.5"
        >
          Der Workflow „Deploy netcup Webhosting“ ist für {{ short(data.heads.live) }} fehlgeschlagen. Das Portal läuft weiter mit dem alten Stand. Auf GitHub den Lauf ansehen und neu starten.
        </EuNotice>
        <EuNotice
          v-else-if="data.scene === 'unknown'"
          class="mx-5 mb-4.5"
        >
          Das Portal kennt seinen eigenen Stand nicht (gestartet ohne Datei VERSION, z. B. lokal). Ob Plesk geholt hat, lässt sich so nicht sagen.
        </EuNotice>
        <EuNotice
          v-if="!data.canWrite && (data.waiting?.length || data.open)"
          class="mx-5 mb-4.5"
        >
          Ohne GitHub-Token mit Schreibrecht geht Anlegen und Mergen nur auf GitHub. Unter „Dein GitHub-Token“ kannst du dein eigenes hinterlegen.
        </EuNotice>
      </EuCard>

      <DevDeployToken
        :source="data.writeToken.source"
        @changed="refresh"
      />

      <div
        class="grid items-start gap-4 min-[1200px]:grid-cols-3"
        data-testid="deploy-lanes"
      >
        <EuCard data-testid="deploy-waiting">
          <EuCardHead>
            <EuLabel>OFFEN ({{ data.waiting?.length ?? '?' }})</EuLabel>
            <span class="text-[12px] text-ink-dim">{{ data.open ? `im Deploy-PR #${data.open.number}` : data.waiting?.length ? 'wartet auf den Deploy-PR' : '' }}</span>
          </EuCardHead>
          <p class="m-0 border-b border-line px-5 py-2 text-[12px] text-ink-muted">
            In {{ data.branches.branch }} gemergt, noch nicht in {{ data.branches.liveBranch }}{{ data.running.number ? ` · seit #${data.running.number}` : '' }}
          </p>
          <p
            v-if="!data.waiting"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            Der Abgleich mit GitHub fehlt gerade.
          </p>
          <p
            v-else-if="!data.waiting.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            Nichts offen. Neue PRs in {{ data.branches.branch }} erscheinen hier.
          </p>
          <template v-else>
            <ul class="m-0 list-none p-0">
              <DevDeployPull
                v-for="p in data.waiting"
                :key="p.number"
                :number="p.number"
                :title="p.title"
                :url="p.url"
                :migrations="p.migrations"
                data-testid="deploy-waiting-pull"
              >
                <EuChip
                  v-if="p.stack"
                  size="s"
                >
                  Stack {{ p.stack.position }}/{{ p.stack.size }}
                </EuChip>
                <EuChip
                  v-if="p.changelog"
                  :variant="p.changelog === 'internal' ? 'dim' : 'muted'"
                  size="s"
                >
                  {{ changelogTag[p.changelog] }}
                </EuChip>
                <span v-if="p.additions !== null"><span class="text-ok-text">+{{ p.additions.toLocaleString('de-DE') }}</span> <span class="text-danger-text">−{{ p.deletions?.toLocaleString('de-DE') }}</span></span>
                <span class="font-mono text-[11px]">{{ when(p.mergedAt) }} · {{ p.author }}</span>
              </DevDeployPull>
            </ul>
            <div
              v-if="data.migrations.length"
              class="border-t border-line px-5 py-3.5"
            >
              <EuNotice variant="warn">
                <b>{{ data.migrations.length === 1 ? 'Migration' : 'Migrationen' }} {{ data.migrations.join(', ') }}</b> {{ data.migrations.length === 1 ? 'läuft' : 'laufen' }} beim Start automatisch (mit Datenbank-Sperre). Vorher eine Datenbank-Sicherung herunterladen (Knopf hier oder im Dialog) oder in Plesk anlegen; der Dialog fragt danach.
              </EuNotice>
              <DevBackupButton class="mt-3" />
            </div>
          </template>
          <p
            v-if="data.openPulls"
            class="m-0 border-t border-line px-5 py-3 text-[12px] text-ink-muted"
          >
            Noch nicht in {{ data.branches.branch }}: {{ data.openPulls }} {{ data.openPulls === 1 ? 'offener PR' : 'offene PRs' }}.
            <NuxtLink
              to="/entwickler/github"
              class="text-accent-text"
            >Alle Änderungen unter 06 GitHub</NuxtLink>
          </p>
        </EuCard>

        <EuCard
          :class="data.deploying.length ? `border-l-[3px] ${FLIGHT[data.scene]?.edge ?? 'border-l-accent'}` : ''"
          data-testid="deploy-deploying"
        >
          <EuCardHead>
            <EuLabel>WIRD DEPLOYT ({{ deployingCount }})</EuLabel>
            <EuChip
              v-if="data.deploying.length && FLIGHT[data.scene]"
              :variant="FLIGHT[data.scene]!.variant"
              size="s"
              data-testid="deploy-deploying-state"
            >
              {{ FLIGHT[data.scene]!.text }}
            </EuChip>
          </EuCardHead>
          <p class="m-0 px-5 py-2 text-[12px] text-ink-muted">
            In {{ data.branches.liveBranch }} gemergt, Portal läuft noch mit dem alten Stand
          </p>
          <p
            v-if="!data.deploying.length"
            class="m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"
          >
            Gerade läuft kein Deploy. Nach dem Mergen des Deploy-PRs stehen seine PRs hier, bis das Portal mit dem neuen Stand neu gestartet ist.
          </p>
          <div
            v-for="d in data.deploying"
            :key="d.number"
            class="border-t border-line"
          >
            <div class="flex flex-wrap items-baseline justify-between gap-2 bg-surface-300/40 px-5 py-2 text-[12px] text-ink-muted">
              <a
                :href="d.url"
                target="_blank"
                rel="noopener"
                class="font-semibold text-ink"
              >Deploy-PR #{{ d.number }}</a>
              <span class="font-mono text-[11px]">gemergt {{ when(d.mergedAt) }}</span>
            </div>
            <p
              v-if="d.prs === null"
              class="m-0 px-5 py-3 text-[13px] text-ink-muted"
            >
              Welche PRs drin sind, ist nicht bekannt.
            </p>
            <p
              v-else-if="!d.prs.length"
              class="m-0 px-5 py-3 text-[13px] text-ink-muted"
            >
              Keine PRs.
            </p>
            <ul
              v-else
              class="m-0 list-none p-0"
            >
              <DevDeployPull
                v-for="p in d.prs"
                :key="p.number"
                :number="p.number"
                :title="p.title"
                :url="p.url"
                :migrations="p.migrations"
                data-testid="deploy-deploying-pull"
              />
            </ul>
          </div>
        </EuCard>

        <EuCard data-testid="deploy-live">
          <EuCardHead>
            <EuLabel>LIVE ({{ data.running.prs.length }})</EuLabel>
            <EuChip
              :variant="CHIP[data.scene].variant"
              size="s"
            >
              {{ CHIP[data.scene].text }}
            </EuChip>
          </EuCardHead>
          <div class="flex flex-col gap-3 border-b border-line px-5 py-3.5">
            <div class="flex items-baseline gap-2.5">
              <span
                class="font-display text-[26px] leading-none font-bold text-ink"
                data-testid="deploy-live-number"
              >{{ data.running.number ? `#${data.running.number}` : data.running.short ?? '–' }}</span>
              <span class="text-[12px] text-ink-muted">läuft seit {{ when(data.running.startedAt) }}</span>
            </div>
            <dl class="m-0 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px]">
              <div class="flex min-w-0 flex-col gap-0.5">
                <dt><EuLabel>COMMIT</EuLabel></dt>
                <dd class="m-0 font-mono text-ink">
                  <a
                    v-if="data.running.commit"
                    :href="`${data.repoUrl}/commit/${data.running.commit}`"
                    target="_blank"
                    rel="noopener"
                    class="text-ink"
                  >{{ data.running.short }}</a>
                  <template v-else>
                    unbekannt
                  </template>
                  <small class="block font-sans text-[11px] text-ink-dim">{{ data.branches.liveBranch }} {{ short(data.heads.live) }} · {{ data.branches.branch }} {{ short(data.heads.main) }}</small>
                </dd>
              </div>
              <div class="flex min-w-0 flex-col gap-0.5">
                <dt><EuLabel>GEBAUT</EuLabel></dt>
                <dd class="m-0 text-ink">
                  {{ data.running.builtAt ? when(data.running.builtAt) : '–' }}
                  <small class="block text-[11px] text-ink-dim">Node {{ data.running.node.replace(/^v/, '') }}</small>
                </dd>
              </div>
              <div class="col-span-2 flex min-w-0 flex-col gap-0.5">
                <dt><EuLabel>MIGRATIONEN</EuLabel></dt>
                <dd class="m-0 text-ink">
                  {{ data.running.migrations ?? '–' }} eingespielt <small
                    v-if="data.running.migrateMs !== null"
                    class="text-[11px] text-ink-dim"
                  >Start {{ deployDuration(data.running.migrateMs) }}</small>
                </dd>
              </div>
            </dl>
          </div>
          <p
            v-if="!data.running.prs.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            {{ data.running.number ? 'Dieser Deploy enthält keine bekannten PRs.' : 'Welche PRs live sind, ist nicht bekannt.' }}
          </p>
          <ul
            v-else
            class="m-0 list-none p-0"
          >
            <DevDeployPull
              v-for="p in data.running.prs"
              :key="p.number"
              :number="p.number"
              :title="p.title"
              :url="p.url"
              :migrations="p.migrations"
              data-testid="deploy-live-pull"
            />
          </ul>
          <p class="m-0 border-t border-line px-5 py-2.5 text-[12px] text-ink-muted">
            Ältere Deploys stehen unten im Verlauf.
          </p>
        </EuCard>
      </div>

      <EuCard data-testid="deploy-history">
        <EuCardHead>
          <EuLabel>VERLAUF</EuLabel>
          <span class="text-[12px] text-ink-dim">letzte {{ data.history.length }} Deploys · Stand {{ fmtSlotTime(data.fetchedAt) }}</span>
        </EuCardHead>
        <p
          v-if="!data.history.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Noch kein Deploy-PR gemergt.
        </p>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table class="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr class="font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase">
                <th class="px-5 py-2.5 font-normal">
                  Deploy-PR
                </th>
                <th class="px-3 py-2.5 font-normal">
                  Gemergt
                </th>
                <th class="px-3 py-2.5 font-normal">
                  Enthält
                </th>
                <th class="px-3 py-2.5 font-normal">
                  Migrationen
                </th>
                <th class="px-3 py-2.5 text-right font-normal">
                  Bis live
                </th>
                <th class="px-5 py-2.5 font-normal" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="h in data.history"
                :key="h.number"
                class="border-t border-line text-ink-soft"
                data-testid="deploy-history-row"
              >
                <td class="px-5 py-2.5">
                  <a
                    :href="h.url"
                    target="_blank"
                    rel="noopener"
                    class="font-semibold text-ink"
                    :title="h.title"
                  >#{{ h.number }}</a>
                </td>
                <td
                  class="px-3 py-2.5 whitespace-nowrap"
                  :title="fmtWhen(h.mergedAt)"
                >
                  {{ when(h.mergedAt) }}
                </td>
                <td class="px-3 py-2.5">
                  {{ h.prs === null ? '–' : h.prs.length ? (h.prs.length > 6 ? `${h.prs.slice(0, 4).map(n => `#${n}`).join(', ')} … (${h.prs.length} PRs)` : h.prs.map(n => `#${n}`).join(', ')) : 'keine PRs' }}
                </td>
                <td class="px-3 py-2.5 font-mono text-[12px]">
                  {{ h.migrations.length ? h.migrations.map(m => m.slice(0, 4)).join(', ') : '–' }}
                </td>
                <td class="px-3 py-2.5 text-right font-mono text-[12px] whitespace-nowrap">
                  {{ deployDuration(h.liveAfterMs) }}
                </td>
                <td class="px-5 py-2.5 text-right">
                  <EuChip
                    v-if="h.current"
                    variant="ok"
                    size="s"
                  >
                    Live
                  </EuChip>
                  <EuChip
                    v-else-if="deployingNumbers.has(h.number)"
                    variant="pending"
                    size="s"
                  >
                    Wird deployt
                  </EuChip>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>
    </div>

    <DevDeployDialog
      v-if="dialog && data && (dialog === 'create' || data.open)"
      :mode="dialog"
      :waiting="data.waiting ?? []"
      :migrations="data.migrations"
      :branches="data.branches"
      :open="data.open"
      :preset-tickets="dialog === 'create' ? presetTickets : undefined"
      @close="closeDialog"
      @done="onDone"
    />
  </PortalPage>
</template>

<script setup lang="ts">
/*
 * Entwicklerportal › 02 Deploy (nur Superuser): der Weg vom Entwicklungszweig ins Live-Portal in fünf Schritten,
 * was auf den nächsten Deploy wartet (mit Migrationen und Stand im Changelog), womit das Portal gerade läuft und die
 * letzten Deploys. Deploy-PR anlegen und mergen nur auf Knopfdruck, gemergt immer per Merge-Commit.
 * Hängt der Deploy bei Plesk („Jetzt Pull“ vergessen), sagt die Seite das und was zu tun ist. Läuft gerade etwas,
 * fragt sie jede Minute neu. Jeder Superuser kann sein eigenes GitHub-Token hinterlegen, mit dem er anlegt und mergt.
 */
import { DEPLOY_IN_FLIGHT, deployDuration, deployWhen } from '@eudef/domain'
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
async function onDone(res: DeployDone) {
  dialog.value = null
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
              >↻</span>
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
                Plesk öffnen ↗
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
              Workflow ansehen ↗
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
                PR #{{ data.open.number }} auf GitHub ↗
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
                class="inline-flex size-6.5 shrink-0 items-center justify-center rounded-full border-[1.5px] font-mono text-[12px] font-semibold"
                :class="STEP[s.state].ring"
              >{{ s.state === 'ok' ? '✓' : s.state === 'err' ? '!' : i + 1 }}</span>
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

      <div class="grid items-start gap-4 min-[1100px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <EuCard data-testid="deploy-waiting">
          <EuCardHead>
            <EuLabel>WARTET AUF {{ data.branches.branch.toUpperCase() }} → {{ data.branches.liveBranch.toUpperCase() }} ({{ data.waiting?.length ?? '?' }})</EuLabel>
            <span
              v-if="data.running.number && data.waiting?.length"
              class="text-[12px] text-ink-dim"
            >seit #{{ data.running.number }}</span>
          </EuCardHead>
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
            {{ data.branches.branch }} ist komplett live. Neue PRs in {{ data.branches.branch }} erscheinen hier.
          </p>
          <template v-else>
            <ul class="m-0 list-none p-0">
              <li
                v-for="p in data.waiting"
                :key="p.number"
                class="grid grid-cols-[56px_minmax(0,1fr)_auto] items-start gap-x-3.5 gap-y-1 border-t border-line px-5 py-3 first:border-t-0 max-[600px]:grid-cols-[48px_minmax(0,1fr)]"
                data-testid="deploy-waiting-pull"
              >
                <a
                  :href="p.url"
                  target="_blank"
                  rel="noopener"
                  class="font-mono text-[13px] leading-[1.6] font-semibold text-accent-text no-underline hover:underline"
                >#{{ p.number }}</a>
                <div class="min-w-0">
                  <div class="text-[14px] leading-[1.4] font-semibold text-ink">
                    {{ p.title }}
                  </div>
                  <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-dim">
                    <EuChip
                      v-for="m in p.migrations"
                      :key="m"
                      variant="pending"
                      size="s"
                      data-testid="deploy-migration"
                    >
                      Migration {{ m }}
                    </EuChip>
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
                  </div>
                </div>
                <span class="text-right font-mono text-[11px] leading-[1.6] whitespace-nowrap text-ink-dim max-[600px]:col-start-2 max-[600px]:text-left">gemergt {{ when(p.mergedAt) }}<br class="max-[600px]:hidden"> {{ p.author }}</span>
              </li>
            </ul>
            <div class="flex flex-col gap-2.5 border-t border-line px-5 py-3.5">
              <EuNotice
                v-if="data.migrations.length"
                variant="warn"
              >
                <b>{{ data.migrations.length === 1 ? 'Migration' : 'Migrationen' }} {{ data.migrations.join(', ') }}</b> {{ data.migrations.length === 1 ? 'läuft' : 'laufen' }} beim Start automatisch (mit Datenbank-Sperre). Vorher eine Datenbank-Sicherung in Plesk anlegen; der Dialog fragt danach.
              </EuNotice>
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
            >Alle Änderungen unter 03 GitHub</NuxtLink>
          </p>
        </EuCard>

        <EuCard data-testid="deploy-live">
          <EuCardHead>
            <EuLabel>LÄUFT JETZT</EuLabel>
            <span class="flex items-center gap-2">
              <EuChip
                :variant="CHIP[data.scene].variant"
                size="s"
              >{{ CHIP[data.scene].text }}</EuChip>
            </span>
          </EuCardHead>
          <div class="flex flex-col gap-3.5 px-5 py-4">
            <dl class="m-0 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4.5 gap-y-3">
              <div class="flex min-w-0 flex-col gap-0.5">
                <dt><EuLabel>VERSION</EuLabel></dt>
                <dd
                  class="m-0 font-display text-[26px] leading-none font-bold text-ink"
                  data-testid="deploy-live-number"
                >
                  {{ data.running.number ? `#${data.running.number}` : data.running.short ?? '–' }}
                </dd>
              </div>
              <div class="flex min-w-0 flex-col gap-0.5">
                <dt><EuLabel>COMMIT</EuLabel></dt>
                <dd class="m-0 font-mono text-[14px] text-ink">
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
                  <small class="block font-sans text-[12px] text-ink-dim">{{ data.branches.liveBranch }} {{ short(data.heads.live) }} · {{ data.branches.branch }} {{ short(data.heads.main) }}</small>
                </dd>
              </div>
              <div class="flex min-w-0 flex-col gap-0.5">
                <dt><EuLabel>GEBAUT</EuLabel></dt>
                <dd class="m-0 text-[14px] text-ink">
                  {{ data.running.builtAt ? when(data.running.builtAt) : '–' }}
                </dd>
              </div>
              <div class="flex min-w-0 flex-col gap-0.5">
                <dt><EuLabel>GESTARTET</EuLabel></dt>
                <dd class="m-0 text-[14px] text-ink">
                  {{ when(data.running.startedAt) }} <small class="text-[12px] text-ink-dim">Node {{ data.running.node.replace(/^v/, '') }}</small>
                </dd>
              </div>
              <div class="flex min-w-0 flex-col gap-0.5">
                <dt><EuLabel>MIGRATIONEN</EuLabel></dt>
                <dd class="m-0 text-[14px] text-ink">
                  {{ data.running.migrations ?? '–' }} eingespielt <small
                    v-if="data.running.migrateMs !== null"
                    class="text-[12px] text-ink-dim"
                  >Start {{ deployDuration(data.running.migrateMs) }}</small>
                </dd>
              </div>
            </dl>
            <div
              v-if="data.running.prs.length"
              class="flex flex-col gap-1.5"
            >
              <EuLabel>ENTHÄLT</EuLabel>
              <div
                v-for="p in data.running.prs"
                :key="p.number"
                class="flex items-start gap-2 text-[13px] text-ink-soft"
              >
                <span class="font-mono text-accent-text">#{{ p.number }}</span><span>{{ p.title }}</span>
              </div>
            </div>
          </div>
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
      @close="dialog = null"
      @done="onDone"
    />
  </PortalPage>
</template>

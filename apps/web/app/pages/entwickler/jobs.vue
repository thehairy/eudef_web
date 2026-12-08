<script setup lang="ts">
/*
 * Entwicklerportal › 04 Jobs (nur Superuser): alle Hintergrund-Jobs aus server/lib/jobs.ts in einer Liste mit Takt,
 * letztem Lauf, Dauer, Ergebnis, nächstem Lauf und den letzten 40 Läufen als Balken (aus job_run_log). Gescheiterte Jobs
 * stehen oben mit Fehlermeldung und „seit“. Oben, ob der Minutentakt selbst noch läuft. „Jetzt ausführen“ nimmt
 * dieselbe Sperre wie der Takt. Die Seite fragt alle 30 Sekunden neu.
 */
import { jobAgo, jobClock, jobMs, jobTruncate } from '@eudef/domain'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Jobs · Entwicklerportal · EUDEF', robots: 'noindex' })

const { data, error, refresh } = await useFetch('/api/dev/jobs')
const { refresh: refreshStatus } = useDevStatus()

/* Zeiten relativ zur Serverzeit der letzten Antwort (gleich beim Rendern auf dem Server und im Browser) */
const now = computed(() => new Date(data.value?.now ?? 0))
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => void refresh(), 30_000)
})
onBeforeUnmount(() => clearInterval(timer))

const open = ref<string | null>(null)
function toggle(name: string) {
  open.value = open.value === name ? null : name
}

const toast = useToast()
const busy = ref<string[]>([])
async function runNow(name: string) {
  if (busy.value.includes(name)) return
  busy.value = [...busy.value, name]
  try {
    const res = await $fetch('/api/dev/jobs/run', { method: 'POST', body: { name } })
    if (res.status === 'ok') toast.add({ title: `${name}: ok in ${jobMs(res.ms)}${res.result ? ` · ${res.result}` : ''}`, color: 'success' })
    else if (res.status === 'error') toast.add({ title: `${name}: Fehler · ${jobTruncate(res.error, 160)}`, color: 'error' })
    else toast.add({ title: `${name} läuft gerade (Sperre). Gleich noch einmal versuchen.`, color: 'warning' })
    await refresh()
    void refreshStatus()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = busy.value.filter(n => n !== name)
  }
}

const clock = (iso: string | null | undefined) => (iso ? jobClock(new Date(iso), now.value) : '–')
const ago = (iso: string) => jobAgo(new Date(iso), now.value)
const secs = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin' })
const span = (ms: number) => (ms < 3_600_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 3_600_000)} h`)
const failing = computed(() => data.value?.jobs.filter(j => j.state === 'err').length ?? 0)
const SOURCE = { task: 'Nitro-Task im Website-Prozess', cron: 'Cronjob über /api/cron/tick' } as const
const DOT = { ok: 'bg-ok-text', err: 'bg-danger-text', never: 'bg-line-strong' } as const
</script>

<template>
  <PortalPage title="Jobs">
    <p
      v-if="error && !data"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <EuCard
        class="flex flex-wrap items-center gap-x-7 gap-y-2 px-5 py-3.5 text-[13px] text-ink-muted"
        data-testid="jobs-tick"
        :data-state="data.tick.state"
      >
        <span class="flex items-center gap-2">
          <span
            class="size-2.5 rounded-full"
            :class="data.tick.state === 'ok' ? 'animate-pulse bg-ok-text' : 'bg-danger-text'"
          />
          <b class="text-[14px] text-ink">{{ data.tick.state === 'ok' ? 'Takt läuft' : data.tick.state === 'late' ? 'Takt läuft nicht' : 'Noch kein Takt' }}</b>
        </span>
        <span v-if="data.tick.source">Quelle: {{ SOURCE[data.tick.source] }}</span>
        <span v-if="data.tick.at">letzter Takt <b class="text-ink">{{ secs(data.tick.at) }}</b> ({{ ago(data.tick.at) }})</span>
        <span>Prozess seit {{ clock(data.processSince) }}</span>
        <span>{{ failing ? `${failing} ${failing === 1 ? 'Job scheitert' : 'Jobs scheitern'}` : 'alle Jobs ok' }}</span>
      </EuCard>
      <EuNotice
        v-if="data.tick.state !== 'ok'"
        variant="danger"
        data-testid="jobs-tick-late"
      >
        <template v-if="data.tick.at">
          Takt läuft nicht: Seit {{ clock(data.tick.at) }} ({{ ago(data.tick.at) }}) kam kein Takt mehr, die Hintergrund-Jobs laufen nicht.
        </template>
        <template v-else>
          Noch kein Takt festgehalten.
        </template>
        Auf dem Webhosting gibt ein Cronjob den Takt über <code>/api/cron/tick</code> (jede Minute), sonst der Website-Prozess selbst. Cronjob und Prozess prüfen.
      </EuNotice>

      <EuCard data-testid="jobs-list">
        <EuCardHead>
          <EuLabel>ALLE JOBS ({{ data.jobs.length }})</EuLabel>
          <span class="text-[12px] text-ink-dim">Zeile anklicken für Verlauf und Ergebnis</span>
        </EuCardHead>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr class="font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase">
                <th class="w-0 py-2.5 pr-1 pl-5 font-normal" />
                <th class="px-3 py-2.5 font-normal">
                  Job
                </th>
                <th class="px-3 py-2.5 font-normal">
                  Takt
                </th>
                <th class="px-3 py-2.5 font-normal">
                  Letzter Lauf
                </th>
                <th class="px-3 py-2.5 text-right font-normal">
                  Dauer
                </th>
                <th class="px-3 py-2.5 font-normal">
                  Ergebnis
                </th>
                <th class="px-3 py-2.5 font-normal max-[900px]:hidden">
                  Verlauf
                </th>
                <th class="px-3 py-2.5 font-normal">
                  Nächster
                </th>
                <th class="px-5 py-2.5 font-normal" />
              </tr>
            </thead>
            <tbody>
              <template
                v-for="j in data.jobs"
                :key="j.name"
              >
                <tr
                  class="cursor-pointer border-t border-line text-ink-soft hover:bg-surface-300"
                  :class="j.state === 'err' ? 'bg-danger-soft/40' : ''"
                  :data-job="j.name"
                  :data-state="j.state"
                  :aria-expanded="open === j.name"
                  data-testid="job-row"
                  @click="toggle(j.name)"
                >
                  <td class="py-2.5 pr-1 pl-5">
                    <span
                      class="block size-2.5 rounded-full"
                      :class="[DOT[j.state], j.running ? 'animate-pulse' : '']"
                    />
                  </td>
                  <td class="min-w-[220px] px-3 py-2.5">
                    <b class="font-mono text-[13px] text-ink">{{ j.name }}</b>
                    <div class="text-[12px] text-ink-muted">
                      {{ j.text }}
                    </div>
                  </td>
                  <td class="px-3 py-2.5 whitespace-nowrap text-ink-muted">
                    {{ j.schedule }}
                  </td>
                  <td
                    class="px-3 py-2.5 whitespace-nowrap"
                    data-testid="job-last"
                  >
                    {{ clock(j.last?.at ?? j.lastRunAt) }}
                  </td>
                  <td class="px-3 py-2.5 text-right font-mono text-[12px] whitespace-nowrap">
                    {{ j.last ? jobMs(j.last.ms) : '–' }}
                  </td>
                  <td
                    class="max-w-[260px] px-3 py-2.5"
                    data-testid="job-result"
                  >
                    <span
                      v-if="j.running"
                      class="mr-1.5"
                    ><EuChip size="s">läuft</EuChip></span>
                    <template v-if="j.state === 'err'">
                      <EuChip
                        variant="danger"
                        size="s"
                      >
                        Fehler
                      </EuChip>
                      <span class="ml-1.5 text-[12px] text-ink-muted">{{ j.fail?.since ? `seit ${clock(j.fail.since)}` : '' }}{{ j.fail && j.fail.count > 1 ? ` · ${j.fail.count}×` : '' }}</span>
                    </template>
                    <span
                      v-else-if="j.state === 'never'"
                      class="text-[12px] text-ink-dim"
                    >noch nie gelaufen</span>
                    <span
                      v-else
                      class="text-[12px] text-ink-muted"
                    >{{ j.last?.manual ? 'von Hand · ' : '' }}{{ j.last?.result || 'ok' }}</span>
                  </td>
                  <td class="px-3 py-2.5 max-[900px]:hidden">
                    <DevJobBars :bars="j.bars" />
                  </td>
                  <td class="px-3 py-2.5 whitespace-nowrap text-ink-muted">
                    {{ data.tick.state === 'late' ? '–' : clock(j.next.at) }}<span
                      v-if="j.next.backoff"
                      class="text-[12px] text-ink-dim"
                    > (Wartezeit)</span>
                  </td>
                  <td class="px-5 py-2.5 text-right">
                    <EuButton
                      size="s"
                      :disabled="busy.includes(j.name)"
                      data-testid="job-run"
                      @click.stop="runNow(j.name)"
                    >
                      {{ busy.includes(j.name) ? 'Läuft …' : 'Jetzt ausführen' }}
                    </EuButton>
                  </td>
                </tr>
                <tr
                  v-if="open === j.name"
                  class="border-t border-line bg-surface-200"
                  data-testid="job-detail"
                >
                  <td
                    colspan="9"
                    class="px-5 py-4"
                  >
                    <div class="grid gap-5 min-[1000px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                      <div class="flex min-w-0 flex-col gap-2.5">
                        <EuLabel>LETZTE {{ j.bars.length }} LÄUFE (HÖHE = DAUER)</EuLabel>
                        <DevJobBars
                          :bars="j.bars"
                          size="m"
                        />
                        <template v-if="j.state === 'err' && j.lastError">
                          <EuLabel>LETZTER FEHLER · {{ j.lastRunAt ? secs(j.lastRunAt) : '' }}</EuLabel>
                          <pre
                            class="m-0 max-h-48 overflow-auto rounded-md border border-line bg-bg p-3 font-mono text-[12px] whitespace-pre-wrap text-danger-text"
                            data-testid="job-error"
                          >{{ j.lastError }}</pre>
                        </template>
                        <template v-else>
                          <EuLabel>ERGEBNIS DES LETZTEN LAUFS</EuLabel>
                          <p class="m-0 text-[13px] text-ink-soft">
                            {{ j.last ? `${j.last.result || 'ok (ohne Rückmeldung)'} · ${secs(j.last.at)}${j.last.manual ? ' · von Hand' : ''}` : 'Noch kein Lauf im Protokoll (es hält 7 Tage).' }}
                          </p>
                        </template>
                      </div>
                      <dl class="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]">
                        <dt class="text-ink-muted">
                          Takt
                        </dt>
                        <dd class="m-0 text-ink">
                          {{ j.schedule }}{{ j.daily ? ' (Berliner Zeit; intern UTC)' : '' }}
                        </dd>
                        <dt class="text-ink-muted">
                          Zuletzt ok
                        </dt>
                        <dd class="m-0 text-ink">
                          {{ clock(j.lastOkAt) }}
                        </dd>
                        <dt class="text-ink-muted">
                          Sperre
                        </dt>
                        <dd class="m-0 text-ink">
                          {{ j.running ? 'gesetzt, der Job läuft gerade' : 'frei' }} <span class="text-ink-dim">(hält höchstens {{ span(j.leaseMs) }})</span>
                        </dd>
                        <dt class="text-ink-muted">
                          Gilt als hängend
                        </dt>
                        <dd class="m-0 text-ink">
                          nach {{ span(j.staleAfterMs) }} ohne Erfolg → /api/health „degraded“
                        </dd>
                        <dt class="text-ink-muted">
                          Ø Dauer 24 h
                        </dt>
                        <dd class="m-0 text-ink">
                          {{ jobMs(j.stats.avgMs) }}
                        </dd>
                        <dt class="text-ink-muted">
                          Läufe 24 h
                        </dt>
                        <dd class="m-0 text-ink">
                          {{ j.stats.runs.toLocaleString('de-DE') }} · {{ j.stats.errors }} Fehler
                        </dd>
                      </dl>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </EuCard>
      <p class="m-0 text-[12px] text-ink-dim">
        „Jetzt ausführen“ nimmt dieselbe Sperre wie der Takt: Läuft der Job gerade, wartet der Knopf bis zu 15 Sekunden. Bei Tagesjobs zählt ein Lauf von Hand nach dem Termin als Lauf des Tages. Das Protokoll hält 7 Tage.
      </p>
    </div>
  </PortalPage>
</template>

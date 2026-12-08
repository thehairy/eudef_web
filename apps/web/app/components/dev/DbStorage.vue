<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › Speicher: Belegung je Bereich gegen das Kontingent (von Hand eingetragen, weil das
 * Webhosting dem Portal keine Plesk-Werte gibt), Wachstum aus den Tagesmessungen mit Prognose und der Server.
 */
import { DB_QUOTA_WARN, type DbAreaKey, fmtQuota, fmtSize, mbToBytes } from '@eudef/domain'
import type { DbUsage } from '../../../server/lib/db-usage'
import { apiError, fmtDay, fmtWhen } from '~/utils/format'

const props = defineProps<{ data: DbUsage }>()
const emit = defineEmits<{ saved: [] }>()

/** Farbe je Bereich (Balken und Legende) */
const AREA_BG: Record<DbAreaKey, string> = {
  galerie: 'bg-accent',
  bilder: 'bg-warn',
  missionen: 'bg-ok-text',
  akten: 'bg-gold-text',
  protokolle: 'bg-ink-dim',
  sonstiges: 'bg-line-strong',
}
const pct = (share: number) => `${Math.round(share * 100).toLocaleString('de-DE')} %`
const pctDigits = (share: number) => `${(share * 100).toLocaleString('de-DE', { maximumFractionDigits: share < 0.1 ? 1 : 0 })} %`

const sum = computed(() => props.data.summary)
const quotaBytes = computed(() => (sum.value.quota.dbMb ? mbToBytes(sum.value.quota.dbMb) : null))
/** Breite eines Bereichs im Balken: Anteil am Kontingent, ohne Kontingent Anteil an der Belegung */
const scale = computed(() => Math.max(quotaBytes.value ?? 0, sum.value.totalBytes) || 1)
const shareState = computed(() => (sum.value.share === null ? 'none' : sum.value.share >= 1 ? 'err' : sum.value.share >= DB_QUOTA_WARN ? 'warn' : 'ok'))

/* ---------- Kontingent bearbeiten ---------- */
const editing = ref(false)
const form = reactive({ dbMb: '' as string | number, webMb: '' as string | number })
const formError = ref('')
const saving = ref(false)
function startEdit() {
  form.dbMb = sum.value.quota.dbMb ?? ''
  form.webMb = sum.value.quota.webMb ?? ''
  formError.value = ''
  editing.value = true
}
const toNumber = (v: string | number) => (String(v).trim() === '' ? null : Number(String(v).replace(',', '.')))
const toast = useToast()
async function save() {
  const dbMb = toNumber(form.dbMb)
  const webMb = toNumber(form.webMb)
  for (const v of [dbMb, webMb]) {
    if (v !== null && (!Number.isFinite(v) || v < 1)) {
      formError.value = 'Bitte ganze MB eintragen (z. B. 5120 für 5 GB) oder das Feld leer lassen.'
      return
    }
  }
  saving.value = true
  try {
    await $fetch('/api/dev/database/quota', { method: 'PUT', body: { dbMb: dbMb === null ? null : Math.round(dbMb), webMb: webMb === null ? null : Math.round(webMb) } })
    editing.value = false
    toast.add({ title: 'Kontingent gespeichert.', color: 'success' })
    emit('saved')
  }
  catch (e) {
    formError.value = apiError(e).message
  }
  finally {
    saving.value = false
  }
}

/* ---------- Wachstum ---------- */
const FORECAST_WEEKS = 8
const growth = computed(() => sum.value.growth)
const perWeek = computed(() => (growth.value.enough ? growth.value.perWeek : null))
/** Balken: Tage der letzten 30 Tage, danach Prognose je Woche (nur bei Wachstum) */
const bars = computed(() => {
  const days = props.data.history.map(p => ({ key: p.day, bytes: p.bytes, forecast: false, tip: `${fmtDay(p.day)}: ${fmtSize(p.bytes)}` }))
  const last = props.data.history.at(-1)
  const fc = last && perWeek.value && perWeek.value > 0
    ? Array.from({ length: FORECAST_WEEKS }, (_, i) => {
        const bytes = last.bytes + perWeek.value! * (i + 1)
        return { key: `w${i}`, bytes, forecast: true, tip: `Prognose Woche ${i + 1}: ${fmtSize(bytes)}` }
      })
    : []
  return [...days, ...fc]
})
const barMax = computed(() => Math.max(1, ...bars.value.map(b => b.bytes)))
const growthTop = computed(() => [...props.data.areas].filter(a => a.perWeek !== null && a.perWeek > 0).sort((a, b) => b.perWeek! - a.perWeek!)[0] ?? null)
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="grid gap-4 min-[1100px]:grid-cols-2">
      <EuCard data-testid="db-usage">
        <EuCardHead>
          <EuLabel>BELEGUNG</EuLabel>
          <EuButton
            v-if="!editing"
            size="s"
            data-testid="db-quota-edit"
            @click="startEdit"
          >
            Kontingent {{ sum.quota.dbMb || sum.quota.webMb ? 'ändern' : 'eintragen' }}
          </EuButton>
        </EuCardHead>
        <div class="flex flex-col gap-4.5 px-5 py-4">
          <div class="flex flex-col gap-2">
            <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <b class="text-[14px] text-ink">Datenbank</b>
              <span
                class="ml-auto font-mono text-[13px] text-ink-soft"
                data-testid="db-total"
              >
                <b class="text-ink">{{ fmtSize(sum.totalBytes) }}</b>
                <template v-if="sum.quota.dbMb && sum.share !== null"> von {{ fmtQuota(sum.quota.dbMb) }} · <span :class="shareState === 'ok' ? '' : shareState === 'warn' ? 'text-warn-text' : 'text-danger-text'">{{ pct(sum.share) }}</span></template>
                <template v-else> · Kontingent nicht hinterlegt</template>
              </span>
            </div>
            <div
              class="flex h-2.5 overflow-hidden rounded-full bg-surface-300"
              role="img"
              :aria-label="`Belegung ${fmtSize(sum.totalBytes)}`"
            >
              <i
                v-for="a in data.areas"
                :key="a.key"
                class="block h-full"
                :class="AREA_BG[a.key]"
                :style="{ width: `${(a.bytes / scale) * 100}%` }"
                :title="`${a.label}: ${fmtSize(a.bytes)}`"
              />
            </div>
            <ul class="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-[12px] text-ink-muted">
              <li
                v-for="a in data.areas"
                :key="a.key"
                class="flex items-center gap-1.5"
                :title="a.hint"
                data-testid="db-area"
              >
                <i
                  class="inline-block size-2.5 rounded-xs"
                  :class="AREA_BG[a.key]"
                />
                <span><b class="font-semibold text-ink-soft">{{ a.label }}</b> {{ fmtSize(a.bytes) }} · {{ pctDigits(a.share) }}</span>
              </li>
            </ul>
          </div>

          <div class="flex flex-col gap-2">
            <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <b class="text-[14px] text-ink">Webspace</b>
              <span class="text-[12px] text-ink-dim">Anwendungsordner</span>
              <span class="ml-auto font-mono text-[13px] text-ink-soft">
                <template v-if="data.webspace">
                  <b class="text-ink">{{ fmtSize(data.webspace.bytes) }}</b>
                  <template v-if="sum.quota.webMb && data.webspace.share !== null"> von {{ fmtQuota(sum.quota.webMb) }} · {{ pctDigits(data.webspace.share) }}</template>
                </template>
                <template v-else>
                  {{ sum.quota.webMb ? `Kontingent ${fmtQuota(sum.quota.webMb)}` : 'Kontingent nicht hinterlegt' }}
                </template>
              </span>
            </div>
            <div
              v-if="data.webspace && data.webspace.share !== null"
              class="flex h-2.5 overflow-hidden rounded-full bg-surface-300"
            >
              <i
                class="block h-full bg-accent"
                :style="{ width: `${Math.min(100, data.webspace.share * 100)}%` }"
              />
            </div>
            <span class="text-[12px] text-ink-muted">
              <template v-if="data.webspace">{{ data.webspace.files.toLocaleString('de-DE') }} Dateien im Paket{{ data.webspace.truncated ? ' (nicht alle gezählt)' : '' }}. Bilder und Anhänge liegen nicht hier, sondern in der Datenbank.</template>
              <template v-else>Misst das Portal nur, wenn es aus dem Paket läuft (Webhosting). Bilder und Anhänge liegen in der Datenbank, nicht auf dem Webspace.</template>
            </span>
          </div>

          <form
            v-if="editing"
            class="flex flex-col gap-3 rounded-md border border-line bg-surface-100 p-4"
            data-testid="db-quota-form"
            @submit.prevent="save"
          >
            <div class="grid gap-3 sm:grid-cols-2">
              <EuField
                label="Datenbank-Kontingent (MB)"
                hint="z. B. 5120 für 5 GB; leer = nicht hinterlegt"
              >
                <EuInput
                  v-model="form.dbMb"
                  inputmode="numeric"
                  data-testid="db-quota-db"
                />
              </EuField>
              <EuField
                label="Webspace-Kontingent (MB)"
                hint="optional"
              >
                <EuInput
                  v-model="form.webMb"
                  inputmode="numeric"
                  data-testid="db-quota-web"
                />
              </EuField>
            </div>
            <EuNotice
              v-if="formError"
              variant="danger"
            >
              {{ formError }}
            </EuNotice>
            <div class="flex flex-wrap gap-2">
              <EuButton
                type="submit"
                variant="primary"
                size="s"
                :disabled="saving"
                data-testid="db-quota-save"
              >
                Speichern
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                @click="editing = false"
              >
                Abbrechen
              </EuButton>
            </div>
          </form>

          <span class="text-[12px] leading-[1.5] text-ink-dim">
            Belegung misst das Portal selbst (information_schema: Daten + Index je Tabelle). Die Kontingente trägt man von Hand ein, weil das Webhosting dem Portal keinen Zugriff auf die Plesk-Werte gibt.
            <template v-if="sum.quota.updatedAt"> Zuletzt geändert {{ fmtWhen(sum.quota.updatedAt) }}.</template>
          </span>
        </div>
      </EuCard>

      <EuCard data-testid="db-growth">
        <EuCardHead>
          <EuLabel>WACHSTUM</EuLabel>
          <span class="text-[12px] text-ink-dim">30 Tage{{ perWeek && perWeek > 0 ? ` + Prognose ${FORECAST_WEEKS} Wochen` : '' }}</span>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-4">
          <div
            v-if="bars.length"
            class="flex h-28 items-end gap-[2px]"
            role="img"
            aria-label="Belegung je Tag"
          >
            <i
              v-for="b in bars"
              :key="b.key"
              class="block max-w-4 min-w-0 flex-1 rounded-t-xs"
              :class="b.forecast ? 'border border-b-0 border-dashed border-accent bg-accent-soft' : 'bg-accent'"
              :style="{ height: `${Math.max(2, (b.bytes / barMax) * 100)}%` }"
              :title="b.tip"
            />
          </div>
          <p
            v-if="growth.enough"
            class="m-0 text-[13px] text-ink-soft"
            data-testid="db-growth-note"
          >
            <template v-if="growth.perWeek > 0">
              ~<b class="text-ink">{{ fmtSize(growth.perWeek) }} pro Woche</b>{{ growthTop ? `, am meisten ${growthTop.label} (${fmtSize(growthTop.perWeek!)})` : '' }}.
              <template v-if="sum.quota.dbMb">
                <template v-if="sum.weeksLeft === 0">
                  Das Kontingent von {{ fmtQuota(sum.quota.dbMb) }} ist erreicht.
                </template>
                <template v-else-if="sum.weeksLeft !== null">
                  Bei {{ fmtQuota(sum.quota.dbMb) }} reicht es noch etwa <b class="text-ink">{{ sum.weeksLeft }} {{ sum.weeksLeft === 1 ? 'Woche' : 'Wochen' }}</b>.
                </template>
              </template>
              <template v-else>
                Für eine Prognose das Kontingent eintragen.
              </template>
            </template>
            <template v-else>
              Die Datenbank wächst gerade nicht ({{ fmtSize(growth.perWeek) }} pro Woche).
            </template>
            <span class="text-ink-dim"> Gerade über {{ growth.days }} Tagesmessungen.</span>
          </p>
          <p
            v-else
            class="m-0 text-[13px] text-ink-muted"
            data-testid="db-growth-note"
          >
            Noch zu wenige Messungen für eine Aussage: {{ growth.days }} von {{ growth.needDays }} Tagen. Der Job db:snapshot misst einmal am Tag (04:15 UTC){{ data.firstSnapshot ? `, erste Messung am ${fmtDay(data.firstSnapshot)}` : '' }}.
          </p>
          <ul
            v-if="growth.enough"
            class="m-0 flex list-none flex-col gap-1 p-0 text-[12px] text-ink-muted"
          >
            <li
              v-for="a in data.areas"
              :key="a.key"
              class="flex items-center gap-2"
            >
              <i
                class="inline-block size-2.5 rounded-xs"
                :class="AREA_BG[a.key]"
              />
              <span class="flex-1">{{ a.label }}</span>
              <span class="font-mono">{{ a.perWeek === null ? '–' : `${a.perWeek >= 0 ? '+' : '−'}${fmtSize(Math.abs(a.perWeek))}` }} / Woche</span>
            </li>
          </ul>
        </div>
      </EuCard>
    </div>

    <EuCard data-testid="db-server">
      <EuCardHead>
        <EuLabel>SERVER</EuLabel>
      </EuCardHead>
      <dl class="m-0 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4.5 gap-y-3 px-5 py-4">
        <div class="flex min-w-0 flex-col gap-0.5">
          <dt><EuLabel>VERSION</EuLabel></dt>
          <dd class="m-0 text-[14px] text-ink">
            {{ data.server.version }}
          </dd>
        </div>
        <div class="flex min-w-0 flex-col gap-0.5">
          <dt><EuLabel>ANTWORTZEIT</EuLabel></dt>
          <dd class="m-0 text-[14px] text-ink">
            {{ data.server.pingMs.toLocaleString('de-DE') }} ms <small class="text-[12px] text-ink-dim">jetzt</small>
          </dd>
        </div>
        <div class="flex min-w-0 flex-col gap-0.5">
          <dt><EuLabel>ZEITZONE SITZUNG</EuLabel></dt>
          <dd class="m-0 text-[14px] text-ink">
            {{ data.server.timeZone === '+00:00' ? 'UTC' : data.server.timeZone }}
          </dd>
        </div>
        <div class="flex min-w-0 flex-col gap-0.5">
          <dt><EuLabel>ZEICHENSATZ</EuLabel></dt>
          <dd class="m-0 text-[14px] text-ink">
            {{ data.server.charset }}
          </dd>
        </div>
        <div class="flex min-w-0 flex-col gap-0.5">
          <dt><EuLabel>TABELLEN</EuLabel></dt>
          <dd class="m-0 text-[14px] text-ink">
            {{ sum.tables }}
          </dd>
        </div>
      </dl>
    </EuCard>
  </div>
</template>

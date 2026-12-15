<script setup lang="ts">
/*
 * Adminpanel › Missionen › Arsenal (Punkteshop, Paket 1): Verbindung zur Arma-DB, „Tabellen einrichten“, Rang-Abgleich
 * (Rang + Rang_Zahl je SteamID in die Nutzertabelle) und die Zuordnung Rang → Zahl mit den Stufennamen.
 * Ansehen: „Arsenal ansehen“; Jetzt abgleichen: „Arsenal bearbeiten“; Verbindung, Einrichten, An/Aus, Zuordnung: Superuser.
 * Reiter Waffenklassen, Spieler-Items und Nutzer lesen und schreiben direkt in der Arma-DB (components/arsenal), der Import
 * aus dem Arsenal-Script ist nur für Superuser. Reiter Rollen (Schalter arsenal.roles): Arsenale je Rolle, im Portal gespeichert.
 */
import { apiError, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Arsenal · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/arsenal')
const busy = ref<string | null>(null)

async function call<T>(key: string, fn: () => Promise<T>, ok?: (r: T) => string | null): Promise<T | null> {
  busy.value = key
  try {
    const r = await fn()
    const msg = ok?.(r)
    if (msg) toast.add({ title: msg, color: 'success' })
    await refresh()
    return r
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return null
  }
  finally {
    busy.value = null
  }
}

type Tab = 'klassen' | 'waffen' | 'items' | 'arsenale' | 'rollen' | 'spieler' | 'nutzer' | 'raenge' | 'abgleich' | 'import'
/* Neue Struktur (umgestellt): Waffenklassen und Itemklassen als eigene Tabellen statt zehn Tabellen je Waffenklasse */
const v2 = computed(() => data.value?.settings.structure === 'v2')
/* Arsenale je Rolle (Schalter arsenal.roles), nur mit neuer Struktur */
const rolesOn = useFeature('arsenal.roles')
const TABS = computed(() => [
  ...(v2.value
    ? [{ key: 'waffen' as const, label: 'Waffenklassen' }, { key: 'items' as const, label: 'Itemklassen' }, { key: 'arsenale' as const, label: 'Arsenale' }]
    : [{ key: 'klassen' as const, label: 'Waffenklassen' }]),
  ...(v2.value && rolesOn.value ? [{ key: 'rollen' as const, label: 'Rollen' }] : []),
  { key: 'spieler' as const, label: 'Spieler-Items' },
  { key: 'nutzer' as const, label: 'Nutzer' },
  { key: 'raenge' as const, label: 'Ränge & Stufen' },
  { key: 'abgleich' as const, label: 'Verbindung & Abgleich' },
  ...(data.value?.isSuperuser ? [{ key: 'import' as const, label: 'Import' }] : []),
])
/* Reiter in der Adresse (?reiter=), damit Neuladen ihn behält; ohne eingerichtete Tabellen zuerst die Verbindung */
const route = useRoute()
const router = useRouter()
const ready = computed(() => data.value?.db.state === 'ok' && data.value.db.plan.classesReady)
const fromQuery = String(route.query.reiter ?? '')
const tab = ref<Tab>(TABS.value.some(t => t.key === fromQuery) ? fromQuery as Tab : ready.value ? (v2.value ? 'waffen' : 'klassen') : 'abgleich')
/* Nach Umstellen oder Zurück: Reiter, die es nicht mehr gibt, auf den passenden umlenken */
watch(TABS, (list) => {
  if (list.some(t => t.key === tab.value)) return
  tab.value = tab.value === 'klassen' ? 'waffen' : ['waffen', 'items', 'arsenale', 'rollen'].includes(tab.value) ? 'klassen' : 'abgleich'
})
watch(tab, t => router.replace({ query: { ...route.query, reiter: t } }))

/* Verbindung (Superuser) */
const conn = reactive({ connection: 'arma', prefix: '' })
watch(() => data.value?.settings, (st) => {
  if (st) Object.assign(conn, { connection: st.connection, prefix: st.prefix })
}, { immediate: true })
const connDirty = computed(() => !!data.value && (conn.connection !== data.value.settings.connection || conn.prefix !== data.value.settings.prefix))
const saveConnection = () => call('conn', () => $fetch('/api/admin/arsenal/settings', { method: 'PATCH', body: { connection: conn.connection, prefix: conn.prefix } }), () => 'Verbindung gespeichert.')

const dbState = computed(() => data.value?.db ?? { state: 'missing' as const })
const plan = computed(() => (dbState.value.state === 'ok' ? dbState.value.plan : null))
const STATE_CHIP = {
  ok: { variant: 'ok', text: 'Verbunden' },
  error: { variant: 'danger', text: 'Nicht erreichbar' },
  missing: { variant: 'dim', text: 'Nicht eingerichtet' },
} as const

/* Tabellen einrichten (Superuser, nach Sicherung) */
const backup = ref(false)
const setupResult = ref<{ done: number, failed: { why: string, error: string } | null } | null>(null)
async function setup() {
  const r = await call('setup', () => $fetch('/api/admin/arsenal/setup', { method: 'POST', body: { backup: true } }))
  if (!r) return
  setupResult.value = { done: r.done.length, failed: r.failed ? { why: r.failed.why, error: r.failed.error } : null }
  backup.value = false
  if (!r.failed) toast.add({ title: r.done.length ? `${r.done.length} Schritte ausgeführt.` : 'Es war nichts zu tun.', color: 'success' })
}

/* Rang-Abgleich */
const toggleSync = (on: boolean) => call('toggle', () => $fetch('/api/admin/arsenal/settings', { method: 'PATCH', body: { syncEnabled: on } }), () => (on ? 'Rang-Abgleich eingeschaltet. Er läuft ab jetzt jede Minute.' : 'Rang-Abgleich ausgeschaltet.'))
const SKIPPED: Record<string, string> = {
  'off': 'Der Rang-Abgleich ist ausgeschaltet.',
  'wait': 'Wartet nach einem Fehler.',
  'no-connection': 'Die Verbindung zur Arma-DB ist nicht eingerichtet.',
  'not-ready': 'Erst „Tabellen einrichten“: Rang_Zahl oder Spieler-Items fehlen.',
}
function syncNow() {
  return call('sync', () => $fetch('/api/admin/arsenal/sync', { method: 'POST' }), (r) => {
    if (r.skipped) {
      toast.add({ title: SKIPPED[r.skipped] ?? r.skipped, color: 'warning' })
      return null
    }
    if (!r.planned) return 'Alles aktuell, nichts zu schreiben.'
    const parts = [r.written && `${r.written} geschrieben`, r.reset && `${r.reset} auf 0`, r.moved && `${r.moved} umgezogen`, r.purged && `${r.purged} gelöscht`, r.failed && `${r.failed} Fehler`].filter(Boolean)
    return `Abgleich fertig: ${parts.join(', ') || 'nichts geändert'}.`
  })
}

/* Ränge & Stufen (Superuser bearbeitet) */
/* Feldwerte kommen als Text; leer = keine Zahl */
const numbers = reactive<Record<number, string | number | null | undefined>>({})
const numOf = (v: string | number | null | undefined): number | null => (v === '' || v === null || v === undefined ? null : Number(v))
const stageNames = ref<string[]>([])
watch(() => data.value, (d) => {
  if (!d) return
  for (const r of d.ranks) numbers[r.id] = r.number
  stageNames.value = [...d.settings.stageNames]
}, { immediate: true })
const MAX_STAGE = 7
/** Stufe, bis zu der eine Rang_Zahl freischaltet (laut Arsenal-Script: alle Stufen bis zur Zahl, ab 7 alles) */
const stageOf = (n: number | null) => Math.min(Math.max(n ?? 0, 0), MAX_STAGE)
const rankDirty = computed(() => (data.value?.ranks ?? []).some(r => numOf(numbers[r.id]) !== r.number))
const stagesDirty = computed(() => !!data.value && stageNames.value.some((n, i) => n !== data.value!.settings.stageNames[i]))
function saveRanks() {
  const ranks = (data.value?.ranks ?? [])
    .map(r => ({ id: r.id, number: numOf(numbers[r.id]), before: r.number }))
    .filter(r => r.number !== r.before)
    .map(r => ({ id: r.id, number: r.number ?? 0 }))
  if (ranks.some(r => !Number.isInteger(r.number) || r.number < 0 || r.number > 20)) {
    toast.add({ title: 'Rang_Zahl: ganze Zahl von 0 bis 20.', color: 'error' })
    return
  }
  return call('ranks', () => $fetch('/api/admin/arsenal/settings', { method: 'PATCH', body: { ranks } }), () => 'Zuordnung gespeichert. Der nächste Abgleich schreibt die geänderten Ränge.')
}
const saveStages = () => call('stages', () => $fetch('/api/admin/arsenal/settings', { method: 'PATCH', body: { stageNames: stageNames.value } }), () => 'Stufennamen gespeichert.')
</script>

<template>
  <PortalPage title="Arsenal">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-225 text-[14px] leading-normal text-ink-soft">
        Das Arsenal-Script auf dem Gameserver liest seine Waffen nach Rang aus der <b class="text-ink">Arma-DB</b>. Das
        Portal schreibt dafür jede Minute <b class="text-ink">Rang und Rang_Zahl</b> aller Mitglieder mit verknüpftem
        Steam-Konto in die Nutzertabelle (Konto › Steam-Verknüpfung). Nachts gleicht es alles noch einmal ab. Fällt die
        Arma-DB aus, holt der Abgleich das nach, sobald sie wieder erreichbar ist.
      </p>

      <ArsenalWhere
        v-if="v2 && ready"
        :stage-names="data.settings.stageNames"
      />

      <EuTabs
        v-model="tab"
        :items="TABS"
        label="Arsenal"
        testid-prefix="arsenal-tab-"
      />

      <ArsenalClasses
        v-if="tab === 'klassen'"
        :can-edit="data.canEdit"
        :stage-names="data.settings.stageNames"
      />
      <ArsenalList
        v-else-if="tab === 'waffen' || tab === 'items'"
        :key="tab"
        :kind="tab === 'waffen' ? 'weapons' : 'items'"
        :can-edit="data.canEdit"
        :stage-names="data.settings.stageNames"
      />
      <ArsenalLoadouts
        v-else-if="tab === 'arsenale'"
        :can-edit="data.canEdit"
        :stage-names="data.settings.stageNames"
      />
      <ArsenalRoles
        v-else-if="tab === 'rollen'"
        :can-edit="data.canEdit"
      />
      <ArsenalPlayers
        v-else-if="tab === 'spieler'"
        :can-edit="data.canEdit"
      />
      <ArsenalUsers
        v-else-if="tab === 'nutzer'"
        :can-edit="data.canEdit"
      />
      <ArsenalScriptImport
        v-else-if="tab === 'import' && data.isSuperuser && v2"
        :stage-names="data.settings.stageNames"
      />
      <ArsenalImport
        v-else-if="tab === 'import' && data.isSuperuser"
        :stage-names="data.settings.stageNames"
      />

      <template v-else-if="tab === 'abgleich'">
        <EuCard data-testid="arsenal-connection">
          <EuCardHead>
            <EuLabel>VERBINDUNG &amp; EINRICHTUNG</EuLabel>
            <EuChip
              :variant="STATE_CHIP[dbState.state].variant"
              size="s"
              data-testid="arsenal-db-state"
            >
              {{ STATE_CHIP[dbState.state].text }}
            </EuChip>
          </EuCardHead>
          <div class="flex flex-col gap-3.5 px-5 py-3.5">
            <form
              v-if="data.isSuperuser"
              class="flex flex-wrap items-end gap-3"
              @submit.prevent="saveConnection"
            >
              <EuField
                label="Verbindung"
                hint="aus Entwicklerportal › Datenbank › Verbindungen"
              >
                <EuInput
                  v-model="conn.connection"
                  as="select"
                  class="min-w-48"
                  data-testid="arsenal-connection-select"
                >
                  <option
                    v-if="!data.connections.some(c => c.key === conn.connection)"
                    :value="conn.connection"
                  >
                    {{ conn.connection }} (nicht angelegt)
                  </option>
                  <option
                    v-for="c in data.connections"
                    :key="c.key"
                    :value="c.key"
                  >
                    {{ c.label }} ({{ c.key }})
                  </option>
                </EuInput>
              </EuField>
              <EuField
                label="Tabellen-Präfix"
                hint="Buchstaben, Ziffern und _"
              >
                <EuInput
                  v-model="conn.prefix"
                  maxlength="48"
                  class="min-w-60 font-mono"
                  data-testid="arsenal-prefix"
                />
              </EuField>
              <EuButton
                type="submit"
                :disabled="!connDirty || busy === 'conn'"
                data-testid="arsenal-connection-save"
              >
                Speichern
              </EuButton>
            </form>
            <p
              v-else
              class="m-0 text-[13px]"
            >
              <span class="text-ink-muted">Verbindung:&nbsp;</span>{{ data.settings.connection }}
              <span class="ml-4 text-ink-muted">Präfix:&nbsp;</span><span class="font-mono">{{ data.settings.prefix }}</span>
            </p>

            <EuNotice
              v-if="dbState.state === 'missing'"
              variant="warn"
              data-testid="arsenal-db-missing"
            >
              Die Verbindung „{{ data.settings.connection }}“ ist nicht eingerichtet. Superuser legen sie unter
              Entwicklerportal › Datenbank › Verbindungen an (Schreibzugang nötig).
            </EuNotice>
            <EuNotice
              v-else-if="dbState.state === 'error'"
              variant="danger"
              title="Arma-DB nicht erreichbar"
              data-testid="arsenal-db-error"
            >
              {{ dbState.error }}
            </EuNotice>

            <template v-else-if="plan && dbState.state === 'ok'">
              <div
                class="flex flex-wrap gap-1.5"
                data-testid="arsenal-tables"
              >
                <EuChip
                  v-for="t in dbState.tables"
                  :key="t.table"
                  :variant="t.exists ? 'ok' : 'dim'"
                  size="s"
                  :title="t.table"
                >
                  {{ t.label }}{{ t.exists ? '' : ' · fehlt' }}
                </EuChip>
              </div>

              <p
                v-if="!plan.steps.length"
                class="m-0 text-[13px] text-ok-text"
                data-testid="arsenal-setup-done"
              >
                Alle Tabellen sind eingerichtet.
              </p>
              <div
                v-else
                class="flex flex-col gap-2.5"
                data-testid="arsenal-setup-plan"
              >
                <p class="m-0 text-[13px] text-ink-soft">
                  <b class="text-ink">{{ plan.steps.length }} Schritte</b> fehlen noch. „Tabellen einrichten“ legt fehlende
                  Tabellen und Spalten an und stellt bestehende um. Bestehende Zeilen bleiben erhalten, die alte
                  Rang-Spalte der DMR-Tabelle wird zur Stufe (0–7).
                </p>
                <details data-testid="arsenal-setup-details">
                  <summary class="cursor-pointer text-[13px] text-ink-soft select-none">
                    Schritte mit SQL anzeigen
                  </summary>
                  <ol class="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
                    <li
                      v-for="(st, i) in plan.steps"
                      :key="i"
                      class="rounded-sm border border-line bg-surface-200 px-3 py-2 text-[13px]"
                      data-testid="arsenal-setup-step"
                    >
                      <div class="flex flex-wrap gap-x-3">
                        <span class="font-mono text-[12px] text-ink-muted">{{ st.table }}</span>
                        <span>{{ st.why }}</span>
                      </div>
                      <code class="mt-1 block font-mono text-[11px] break-all text-ink-dim">{{ st.sql }}</code>
                    </li>
                  </ol>
                </details>
              </div>
              <EuNotice
                v-for="(n, i) in plan.notes"
                :key="`n${i}`"
                variant="info"
              >
                {{ n }}
              </EuNotice>
              <EuNotice
                v-if="setupResult?.failed"
                variant="danger"
                title="Einrichtung angehalten"
                data-testid="arsenal-setup-failed"
              >
                {{ setupResult.done }} Schritte ausgeführt, dann: {{ setupResult.failed.why }} – {{ setupResult.failed.error }}
              </EuNotice>
              <div
                v-if="data.isSuperuser && plan.steps.length"
                class="flex flex-wrap items-center gap-3"
              >
                <EuCheckLabel
                  v-model="backup"
                  data-testid="arsenal-backup"
                >
                  Ich habe die Arma-DB vorher gesichert (Plesk › Datenbanken › Sichern).
                </EuCheckLabel>
                <EuButton
                  variant="primary"
                  :disabled="!backup || busy === 'setup'"
                  data-testid="arsenal-setup"
                  @click="setup"
                >
                  Tabellen einrichten
                </EuButton>
              </div>
            </template>
          </div>
        </EuCard>

        <ArsenalMigration
          v-if="data.lists && dbState.state === 'ok'"
          :is-superuser="data.isSuperuser"
          @changed="refresh"
        />

        <EuCard data-testid="arsenal-sync">
          <EuCardHead>
            <EuLabel>RANG-ABGLEICH</EuLabel>
            <span class="flex flex-wrap items-center gap-2">
              <EuChip
                :variant="data.settings.syncEnabled ? 'ok' : 'dim'"
                size="s"
                data-testid="arsenal-sync-state"
              >{{ data.settings.syncEnabled ? 'An' : 'Aus' }}</EuChip>
              <EuButton
                v-if="data.isSuperuser"
                size="s"
                :disabled="busy === 'toggle' || (!data.settings.syncEnabled && !(dbState.state === 'ok' && dbState.ready))"
                :title="!data.settings.syncEnabled && !(dbState.state === 'ok' && dbState.ready) ? 'Erst die Tabellen einrichten' : undefined"
                data-testid="arsenal-sync-toggle"
                @click="toggleSync(!data.settings.syncEnabled)"
              >{{ data.settings.syncEnabled ? 'Ausschalten' : 'Einschalten' }}</EuButton>
              <EuButton
                v-if="data.canEdit"
                size="s"
                variant="accent"
                :disabled="busy === 'sync' || !data.settings.syncEnabled"
                data-testid="arsenal-sync-now"
                @click="syncNow"
              >Jetzt abgleichen</EuButton>
            </span>
          </EuCardHead>
          <div class="flex flex-col gap-3.5 px-5 py-3.5">
            <div class="flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
              <span data-testid="arsenal-linked"><span class="text-ink-muted">Mit Steam verknüpft:&nbsp;</span>{{ data.sync.linked }}</span>
              <span data-testid="arsenal-pending-total"><span class="text-ink-muted">Offen:&nbsp;</span>{{ data.sync.pendingTotal }}</span>
              <span><span class="text-ink-muted">Letzter Abgleich:&nbsp;</span>{{ data.sync.lastOkAt ? fmtWhen(data.sync.lastOkAt) : '–' }}</span>
              <span v-if="data.sync.lastReconcile">
                <span class="text-ink-muted">Nachts ({{ fmtWhen(data.sync.lastReconcile.at) }}):&nbsp;</span>
                {{ data.sync.lastReconcile.rewritten }} korrigiert, {{ data.sync.lastReconcile.reset }} auf 0,
                {{ data.sync.lastReconcile.expired }} abgelaufene Items gelöscht
              </span>
            </div>
            <EuNotice
              v-if="data.sync.lastError"
              variant="danger"
              title="Letzter Fehler"
              data-testid="arsenal-sync-error"
            >
              {{ data.sync.lastError }}
              <span
                v-if="data.sync.nextTryAt"
                class="block text-ink-muted"
              >{{ fmtWhen(data.sync.lastErrorAt) }} · {{ data.sync.failures }}. Fehlversuch · nächster Versuch {{ fmtWhen(data.sync.nextTryAt) }}</span>
            </EuNotice>
            <EuNotice
              v-if="data.sync.errors.length"
              variant="warn"
              title="Fehler bei einzelnen Mitgliedern"
              data-testid="arsenal-member-errors"
            >
              <ul class="m-0 flex flex-col gap-1 pl-4">
                <li
                  v-for="e in data.sync.errors"
                  :key="e.member"
                >
                  <b>{{ e.member }}</b>: {{ e.error }} <span class="text-ink-muted">· nächster Versuch {{ fmtWhen(e.nextTryAt) }}</span>
                </li>
              </ul>
            </EuNotice>
            <div
              v-if="data.sync.pending.length"
              data-testid="arsenal-pending"
            >
              <EuLabel class="mb-1.5 block">
                {{ data.settings.syncEnabled ? 'NÄCHSTER ABGLEICH SCHREIBT' : 'WÜRDE GESCHRIEBEN (ABGLEICH AUS)' }}
              </EuLabel>
              <ul class="m-0 flex list-none flex-col p-0 text-[13px]">
                <li
                  v-for="(p, i) in data.sync.pending"
                  :key="i"
                  class="flex gap-3 border-t border-line py-1.5 first:border-t-0"
                >
                  <span class="min-w-40 font-semibold">{{ p.member }}</span>
                  <span class="text-ink-muted">{{ p.label }}</span>
                </li>
              </ul>
              <p
                v-if="data.sync.pendingTotal > data.sync.pending.length"
                class="m-0 mt-1 text-[12px] text-ink-muted"
              >
                … und {{ data.sync.pendingTotal - data.sync.pending.length }} weitere
              </p>
            </div>
            <p
              v-else-if="data.settings.syncEnabled"
              class="m-0 text-[13px] text-ink-muted"
            >
              Alles aktuell.
            </p>
          </div>
        </EuCard>
      </template>

      <template v-else-if="tab === 'raenge'">
        <EuCard data-testid="arsenal-ranks">
          <EuCardHead>
            <EuLabel>RANG → RANG_ZAHL</EuLabel>
            <EuButton
              v-if="data.isSuperuser"
              size="s"
              variant="primary"
              :disabled="!rankDirty || busy === 'ranks'"
              data-testid="arsenal-ranks-save"
              @click="saveRanks"
            >
              Speichern
            </EuButton>
          </EuCardHead>
          <p class="m-0 px-5 pt-3.5 text-[13px] text-ink-soft">
            Das Portal schreibt das Kürzel in die Spalte <b class="text-ink">Rang</b> und die Zahl in
            <b class="text-ink">Rang_Zahl</b>. Das Script schaltet damit die Stufen frei: alle Stufen bis zur Zahl, ab 7
            alles. Ränge ohne Zahl zählen als 0.
          </p>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-[13px]">
              <thead>
                <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                  <th class="px-5 py-2.5 font-medium">
                    Rang im Portal
                  </th>
                  <th class="px-3 py-2.5 font-medium">
                    Spalte Rang
                  </th>
                  <th class="px-3 py-2.5 font-medium">
                    Rang_Zahl
                  </th>
                  <th class="px-5 py-2.5 font-medium">
                    Stufen bis
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="r in data.ranks"
                  :key="r.id"
                  class="border-t border-line"
                  data-testid="arsenal-rank-row"
                >
                  <td class="px-5 py-1.5 font-semibold">
                    {{ r.name }}
                  </td>
                  <td class="px-3 py-1.5 font-mono text-ink-muted">
                    {{ r.label ?? '–' }}
                  </td>
                  <td class="px-3 py-1.5">
                    <EuInput
                      v-if="data.isSuperuser"
                      v-model="numbers[r.id]"
                      type="number"
                      min="0"
                      max="20"
                      size="s"
                      class="w-20"
                      :placeholder="r.number === null ? '0' : undefined"
                      :aria-label="`Rang_Zahl ${r.name}`"
                    />
                    <span v-else>{{ r.number ?? '–' }}</span>
                  </td>
                  <td class="px-5 py-1.5 text-ink-soft">
                    {{ stageOf(numOf(numbers[r.id])) }} · {{ data.settings.stageNames[stageOf(numOf(numbers[r.id]))] }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </EuCard>

        <EuCard data-testid="arsenal-stages">
          <EuCardHead>
            <EuLabel>STUFEN</EuLabel>
            <EuButton
              v-if="data.isSuperuser"
              size="s"
              variant="primary"
              :disabled="!stagesDirty || busy === 'stages'"
              data-testid="arsenal-stages-save"
              @click="saveStages"
            >
              Speichern
            </EuButton>
          </EuCardHead>
          <p class="m-0 px-5 pt-3.5 text-[13px] text-ink-soft">
            Jede Waffenklassen-Tabelle hat die Spalte <b class="text-ink">Stufe</b> (0–7). Die Namen zeigt nur das Portal,
            in der Arma-DB steht die Zahl.
          </p>
          <div class="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3 px-5 py-3.5">
            <EuField
              v-for="(_, i) in stageNames"
              :key="i"
              :label="`Stufe ${i}`"
            >
              <EuInput
                v-if="data.isSuperuser"
                v-model="stageNames[i]"
                maxlength="40"
                :data-testid="`arsenal-stage-${i}`"
              />
              <span
                v-else
                class="text-[14px] text-ink"
              >{{ stageNames[i] }}</span>
            </EuField>
          </div>
        </EuCard>
      </template>
    </div>
  </PortalPage>
</template>

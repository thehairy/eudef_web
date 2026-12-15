<script setup lang="ts">
/*
 * Arsenal › Verbindung & Abgleich › Neue Struktur (Feature-Schalter arsenal.tables): Waffenklassen, Itemklassen und
 * Arsenal statt zehn Tabellen je Waffenklasse. Zeigt die neuen Tabellen und den Zählvergleich je alter Tabelle;
 * Superuser stellen um (nach bestätigter Sicherung), wechseln zurück, solange es die alten Tabellen gibt, und löschen
 * sie nach dem Spieltest. Das Arsenal-Script ändert das Portal nicht.
 */
import { apiError } from '~/utils/format'

const props = defineProps<{ isSuperuser: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

const { data, error, refresh } = await useFetch('/api/admin/arsenal/migration')
const busy = ref<string | null>(null)
const backup = ref(false)
const dropBackup = ref(false)
const dropConfirm = ref('')
const lastRun = ref<{ done: number, failed: { why: string, error: string } | null, copied: number } | null>(null)

const v2 = computed(() => data.value?.structure === 'v2')
const missingTotal = computed(() => (data.value?.legacy ?? []).reduce((n, l) => n + l.missingCount, 0))
const legacyRows = computed(() => (data.value?.legacy ?? []).filter(l => l.exists))
const allLegacy = computed(() => (data.value?.legacy ?? []).every(l => l.exists))

async function run<T>(key: string, fn: () => Promise<T>): Promise<T | null> {
  busy.value = key
  try {
    const r = await fn()
    await refresh()
    emit('changed')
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

async function migrate() {
  const r = await run('migrate', () => $fetch('/api/admin/arsenal/migrate', { method: 'POST', body: { backup: true } }))
  if (!r) return
  backup.value = false
  const copied = Object.values(r.copied).reduce((n, c) => n + c, 0)
  lastRun.value = { done: r.setup.done, failed: r.setup.failed, copied }
  if (r.setup.failed) return
  if (r.switched) toast.add({ title: `Umgestellt. ${copied} Einträge übernommen, Vergleich vollständig.`, color: 'success' })
  else toast.add({ title: 'Noch nicht umgestellt: Im Vergleich fehlen Einträge.', color: 'warning' })
}

async function setStructure(structure: 'v1' | 'v2') {
  const r = await run('structure', () => $fetch('/api/admin/arsenal/structure', { method: 'PATCH', body: { structure } }))
  if (r) toast.add({ title: structure === 'v2' ? 'Neue Struktur aktiv.' : 'Zurück auf die alten Tabellen. Die neuen bleiben unverändert stehen.', color: 'success' })
}

async function dropLegacy() {
  const r = await run('drop', () => $fetch('/api/admin/arsenal/legacy-drop', { method: 'POST', body: { backup: true, confirm: dropConfirm.value } }))
  if (!r) return
  dropConfirm.value = ''
  dropBackup.value = false
  toast.add({ title: `${r.dropped.length} alte Tabellen gelöscht.`, color: 'success' })
}
</script>

<template>
  <EuCard data-testid="arsenal-migration">
    <EuCardHead>
      <EuLabel>NEUE STRUKTUR: WAFFENKLASSEN · ITEMKLASSEN · ARSENAL</EuLabel>
      <span class="flex flex-wrap items-center gap-2">
        <FeatureBeta flag="arsenal.tables" />
        <EuChip
          v-if="data"
          :variant="v2 ? 'ok' : 'dim'"
          size="s"
          data-testid="arsenal-structure"
        >{{ v2 ? 'Umgestellt' : 'Alte Tabellen aktiv' }}</EuChip>
      </span>
    </EuCardHead>
    <div class="flex flex-col gap-3.5 px-5 py-3.5">
      <p class="m-0 max-w-225 text-[13px] leading-normal text-ink-soft">
        Statt zehn Tabellen je Waffenklasse gibt es drei: <b class="text-ink">Waffenklassen</b> (Klasse, Waffe,
        Beschreibung, Stufe), <b class="text-ink">Itemklassen</b> (Klasse, Item, Beschreibung) und
        <b class="text-ink">Arsenal</b> (Typ, Item_ID, Beschreibung, Zuordnung) für die persönlichen Arsenale. Die
        Nutzertabelle bekommt den Haken <b class="text-ink">Rang_Zahl_Custom</b> (Rang_Zahl von Hand, der Abgleich lässt
        sie stehen). „Umstellen“ legt die Tabellen an, kopiert jede
        alte Tabelle in die Waffenklassen (Allgemein wird zur Klasse Keine) und stellt erst um, wenn jeder Klassenname
        angekommen ist. Die alten Tabellen bleiben stehen, bis du sie unten löschst. Alle Tabellen lassen sich weiter
        unter Entwicklerportal › Datenbank ansehen und bearbeiten.
      </p>
      <EuNotice
        variant="info"
        title="Arsenal-Script"
      >
        Das Portal ändert das Script nicht. Es liest die neuen Tabellen erst, wenn sein Verantwortlicher es umstellt;
        bis dahin gelten im Spiel die alten Tabellen. Die alten Tabellen also erst nach dem Spieltest löschen.
      </EuNotice>

      <EuNotice
        v-if="error"
        variant="danger"
        title="Stand nicht lesbar"
        data-testid="arsenal-migration-error"
      >
        {{ apiError(error).message }}
      </EuNotice>
      <template v-else-if="data">
        <div
          class="flex flex-wrap gap-1.5"
          data-testid="arsenal-migration-tables"
        >
          <EuChip
            v-for="t in data.tables"
            :key="t.kind"
            :variant="t.exists ? 'ok' : 'dim'"
            size="s"
            :title="t.table"
          >
            {{ t.label }}{{ t.exists ? ` · ${t.rows}` : ' · fehlt' }}
          </EuChip>
        </div>

        <div
          v-if="legacyRows.length"
          class="overflow-x-auto rounded-sm border border-line"
        >
          <table
            class="w-full border-collapse text-[13px]"
            data-testid="arsenal-migration-compare"
          >
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-4 py-2 font-medium">
                  Alte Tabelle
                </th>
                <th class="px-3 py-2 font-medium">
                  Klasse
                </th>
                <th class="px-3 py-2 text-right font-medium">
                  Zeilen
                </th>
                <th class="px-3 py-2 text-right font-medium">
                  Verschieden
                </th>
                <th class="px-3 py-2 text-right font-medium">
                  In Waffenklassen
                </th>
                <th class="px-4 py-2 font-medium">
                  Vergleich
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="l in legacyRows"
                :key="l.key"
                class="border-t border-line align-top"
                data-testid="arsenal-migration-row"
              >
                <td class="px-4 py-1.5 font-mono text-[12px]">
                  Arsenal_{{ l.key }}
                </td>
                <td class="px-3 py-1.5 font-mono text-[12px]">
                  {{ l.klasse }}
                </td>
                <td class="px-3 py-1.5 text-right tabular-nums">
                  {{ l.rows }}
                </td>
                <td
                  class="px-3 py-1.5 text-right tabular-nums"
                  :title="l.rows > l.distinct ? `${l.rows - l.distinct} doppelte Klassennamen zählen einmal` : undefined"
                >
                  {{ l.distinct }}
                </td>
                <td class="px-3 py-1.5 text-right tabular-nums">
                  {{ data.listsReady ? l.target : '–' }}
                </td>
                <td class="px-4 py-1.5">
                  <EuChip
                    v-if="!data.listsReady"
                    variant="dim"
                    size="s"
                  >
                    Noch nicht kopiert
                  </EuChip>
                  <EuChip
                    v-else-if="!l.missingCount"
                    variant="ok"
                    size="s"
                  >
                    Vollständig
                  </EuChip>
                  <template v-else>
                    <EuChip
                      variant="danger"
                      size="s"
                    >
                      {{ l.missingCount }} fehlen
                    </EuChip>
                    <span class="mt-1 block font-mono text-[11px] break-all text-ink-muted">{{ l.missing.join(', ') }}{{ l.missingCount > l.missing.length ? ' …' : '' }}</span>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p
          v-else-if="!data.legacyExists"
          class="m-0 text-[13px] text-ink-muted"
          data-testid="arsenal-legacy-gone"
        >
          Die alten Tabellen sind gelöscht.
        </p>

        <details
          v-if="data.plan.steps.length"
          data-testid="arsenal-migration-plan"
        >
          <summary class="cursor-pointer text-[13px] text-ink-soft select-none">
            {{ data.plan.steps.length }} Schritte zum Anlegen mit SQL anzeigen
          </summary>
          <ol class="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
            <li
              v-for="(st, i) in data.plan.steps"
              :key="i"
              class="rounded-sm border border-line bg-surface-200 px-3 py-2 text-[13px]"
            >
              <div class="flex flex-wrap gap-x-3">
                <span class="font-mono text-[12px] text-ink-muted">{{ st.table }}</span>
                <span>{{ st.why }}</span>
              </div>
              <code class="mt-1 block font-mono text-[11px] break-all text-ink-dim">{{ st.sql }}</code>
            </li>
          </ol>
        </details>
        <EuNotice
          v-for="(n, i) in data.plan.notes"
          :key="`n${i}`"
          variant="info"
        >
          {{ n }}
        </EuNotice>
        <EuNotice
          v-if="lastRun?.failed"
          variant="danger"
          title="Umstellung angehalten"
          data-testid="arsenal-migration-failed"
        >
          {{ lastRun.done }} Schritte ausgeführt, dann: {{ lastRun.failed.why }} – {{ lastRun.failed.error }}
        </EuNotice>
        <EuNotice
          v-else-if="data.listsReady && missingTotal"
          variant="warn"
          title="Vergleich unvollständig"
        >
          {{ missingTotal }} Klassennamen der alten Tabellen fehlen in den Waffenklassen, zum Beispiel weil sie dort
          inzwischen gelöscht wurden. „Erneut übernehmen“ kopiert sie noch einmal.
        </EuNotice>

        <div
          v-if="props.isSuperuser && (!v2 || data.legacyExists)"
          class="flex flex-wrap items-center gap-3"
        >
          <EuCheckLabel
            v-model="backup"
            data-testid="arsenal-migration-backup"
          >
            Ich habe die Arma-DB vorher gesichert (Plesk › Datenbanken › Sichern).
          </EuCheckLabel>
          <EuButton
            variant="primary"
            :disabled="!backup || !!busy"
            data-testid="arsenal-migrate"
            @click="migrate"
          >
            {{ v2 || data.listsReady ? 'Erneut übernehmen' : 'Umstellen' }}
          </EuButton>
          <EuButton
            v-if="!v2 && data.complete"
            :disabled="!!busy"
            data-testid="arsenal-structure-v2"
            @click="setStructure('v2')"
          >
            Neue Struktur aktivieren
          </EuButton>
          <EuButton
            v-if="v2 && allLegacy"
            variant="ghost"
            :disabled="!!busy"
            data-testid="arsenal-structure-v1"
            @click="setStructure('v1')"
          >
            Zurück auf die alten Tabellen
          </EuButton>
        </div>

        <div
          v-if="props.isSuperuser && v2 && data.legacyExists"
          class="flex flex-col gap-2.5 rounded-sm border border-line-strong p-3.5"
          data-testid="arsenal-legacy-drop"
        >
          <EuLabel>ALTE TABELLEN LÖSCHEN</EuLabel>
          <p class="m-0 text-[13px] text-ink-soft">
            Erst nach dem Spieltest mit dem umgestellten Script. Löscht die {{ legacyRows.length }} Tabellen
            Arsenal_&lt;Klasse&gt; endgültig; Spieler-Items und Nutzer bleiben. Geht nur, wenn der Vergleich vollständig ist.
          </p>
          <div class="flex flex-wrap items-center gap-3">
            <EuCheckLabel
              v-model="dropBackup"
              data-testid="arsenal-legacy-backup"
            >
              Sicherung von heute vorhanden
            </EuCheckLabel>
            <EuInput
              v-model="dropConfirm"
              size="s"
              class="w-36 font-mono"
              placeholder="LÖSCHEN"
              aria-label="Zum Bestätigen LÖSCHEN eintippen"
              data-testid="arsenal-legacy-confirm"
            />
            <EuButton
              variant="danger"
              size="s"
              :disabled="!dropBackup || dropConfirm !== 'LÖSCHEN' || !data.complete || !!busy"
              data-testid="arsenal-legacy-drop-btn"
              @click="dropLegacy"
            >
              Alte Tabellen löschen
            </EuButton>
          </div>
        </div>
      </template>
    </div>
  </EuCard>
</template>

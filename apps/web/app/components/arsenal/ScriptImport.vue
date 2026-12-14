<script setup lang="ts">
/*
 * Arsenal › Import, neue Struktur (nur Superuser): Waffenklassen, Itemklassen und Arsenal aus dem Arsenal-Script
 * übernehmen. Die ZIP wird im Browser gelesen (@eudef/domain arsenal-script.ts), an den Server gehen nur die geplanten
 * Zeilen. Je Tabelle wählen; ergänzen (Vorhandenes bleibt) oder ersetzen (nach Sicherung und IMPORTIEREN). Welche
 * fn_Arsenal_<Name>.sqf in die Zuordnung kommen, ist wählbar; Varianten mit denselben Typen sind vorab abgewählt.
 */
import { type ArsenalListKind, isScriptImportFile, parseScriptFiles, planScriptImport, type ScriptParseResult } from '@eudef/domain'
import { apiError } from '~/utils/format'
import { readZipTexts } from '~/utils/zip-read'

const props = defineProps<{ stageNames: string[] }>()
const toast = useToast()

const KINDS: { kind: ArsenalListKind, label: string, group: string, groups: string }[] = [
  { kind: 'weapons', label: 'Waffenklassen', group: 'Klasse', groups: 'Klassen' },
  { kind: 'items', label: 'Itemklassen', group: 'Klasse', groups: 'Klassen' },
  { kind: 'loadouts', label: 'Arsenal', group: 'Typ', groups: 'Typen' },
]

/* Jetziger Stand der drei Tabellen und der Namensliste */
const totals = ref<Partial<Record<ArsenalListKind, number | null>>>({})
const listed = ref<string[]>([])
async function loadCurrent() {
  const one = (kind: ArsenalListKind) => $fetch<{ total: number }>(`/api/admin/arsenal/lists/${kind}`).then(r => r.total).catch(() => null)
  const [weapons, items, loadouts] = await Promise.all(KINDS.map(k => one(k.kind)))
  totals.value = { weapons, items, loadouts }
  listed.value = await $fetch<{ loadouts: { name: string, listed: boolean }[] }>('/api/admin/arsenal/loadouts')
    .then(r => r.loadouts.filter(l => l.listed).map(l => l.name.toLowerCase())).catch(() => [])
}
onMounted(loadCurrent)

/* Lesen */
const reading = ref(false)
const readError = ref<string | null>(null)
const parsed = ref<ScriptParseResult | null>(null)
const fileLabel = ref('')
const chosen = ref<string[]>([])
const parts = ref<ArsenalListKind[]>([])

async function choose(e: Event) {
  const input = e.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  if (!files.length) return
  reading.value = true
  readError.value = null
  parsed.value = null
  result.value = null
  try {
    const texts: { path: string, text: string }[] = []
    for (const f of files) {
      if (/\.zip$/i.test(f.name)) texts.push(...(await readZipTexts(f, isScriptImportFile)).map(x => ({ path: x.name, text: x.text })))
      else if (/\.(?:sqf|hpp)$/i.test(f.name)) texts.push({ path: f.webkitRelativePath || f.name, text: await f.text() })
    }
    const res = parseScriptFiles(texts)
    parsed.value = res
    fileLabel.value = files.length === 1 ? files[0]!.name : `${files.length} Dateien`
    const first = planScriptImport(res)
    chosen.value = first.arsenals.filter(a => !a.sameAs).map(a => a.name)
    // Vorschlag: leere Tabellen füllen
    parts.value = KINDS.filter(k => first[k.kind].rows.length && totals.value[k.kind] === 0).map(k => k.kind)
    if (!res.files.length) readError.value = 'Keine passenden Dateien gefunden (Klassen/…/fn_Klasse_*.sqf, Content/*.hpp, fn_Arsenal_*.sqf).'
  }
  catch (err) {
    readError.value = err instanceof Error ? err.message : String(err)
  }
  finally {
    reading.value = false
  }
}

const plan = computed(() => (parsed.value ? planScriptImport(parsed.value, chosen.value) : null))
const fileCount = (kind: ArsenalListKind) => parsed.value?.files.filter(f => f.kind === (kind === 'loadouts' ? 'content' : kind)).length ?? 0
const found = (kind: ArsenalListKind) => plan.value?.[kind].groups.reduce((n, g) => n + g.found, 0) ?? 0
function toggle<T>(list: T[], v: T, on: boolean): T[] {
  return on ? [...new Set([...list, v])] : list.filter(x => x !== v)
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const stageList = (stages: number[]) => stages.map(s => props.stageNames[s] ?? s).join(', ')

/* Übernehmen */
const mode = ref<'add' | 'replace'>('add')
const backup = ref(false)
const confirmText = ref('')
const busy = ref(false)
const result = ref<{ parts: { kind: ArsenalListKind, deleted: number, inserted: number, skipped: number }[], arsenalsAdded: string[] } | null>(null)
const canRun = computed(() => !!plan.value && parts.value.length > 0 && !busy.value
  && (mode.value === 'add' || (backup.value && confirmText.value.trim() === 'IMPORTIEREN')))
const replaceRows = computed(() => parts.value.reduce((n, k) => n + (totals.value[k] ?? 0), 0))

async function run() {
  const p = plan.value
  if (!p) return
  busy.value = true
  try {
    const rows = (kind: ArsenalListKind) => p[kind].rows.map(r => ({ group: r.group, name: r.name, beschreibung: r.beschreibung, stufe: r.stufe, zuordnung: r.zuordnung }))
    const body = {
      mode: mode.value,
      ...(mode.value === 'replace' ? { backup: true, confirm: confirmText.value.trim() } : {}),
      ...Object.fromEntries(parts.value.map(k => [k, rows(k)])),
      ...(parts.value.includes('loadouts') ? { arsenals: chosen.value } : {}),
    }
    const r = await $fetch<NonNullable<typeof result.value>>('/api/admin/arsenal/script-import', { method: 'POST', body })
    result.value = r
    toast.add({ title: `Import fertig: ${r.parts.reduce((n, x) => n + x.inserted, 0)} Zeilen eingetragen.`, color: 'success' })
    confirmText.value = ''
    backup.value = false
    await loadCurrent()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const labelOf = (kind: ArsenalListKind) => KINDS.find(k => k.kind === kind)!.label
</script>

<template>
  <div class="flex flex-col gap-4">
    <EuCard data-testid="arsenal-script-import">
      <EuCardHead>
        <EuLabel>AUS DEM ARSENAL-SCRIPT ÜBERNEHMEN</EuLabel>
      </EuCardHead>
      <div class="flex flex-col gap-3.5 px-5 py-3.5">
        <p class="m-0 max-w-225 text-[13px] leading-normal text-ink-soft">
          Die ZIP des Script-Repos wählen (oder einzelne <span class="font-mono">.sqf</span>/<span class="font-mono">.hpp</span>).
          Gelesen wird im Browser, an den Server gehen nur die gefundenen Zeilen; das Script selbst bleibt, wie es ist.
        </p>
        <ul class="m-0 flex max-w-225 flex-col gap-1 pl-4 text-[13px] text-ink-soft">
          <li>
            <b class="font-semibold text-ink">Waffenklassen</b> aus <span class="font-mono">Klassen/&lt;Klasse&gt;/fn_Klasse_&lt;Klasse&gt;_&lt;Rang&gt;.sqf</span>;
            steht eine Waffe in mehreren Stufen, gilt die niedrigste.
          </li>
          <li>
            <b class="font-semibold text-ink">Itemklassen</b> aus <span class="font-mono">Klassen/Items</span> und <span class="font-mono">Klassen/Attire</span>
            als Klasse <span class="font-mono">Items_&lt;Name&gt;</span> bzw. <span class="font-mono">Attire_&lt;Name&gt;</span> (Vorlagen nicht).
          </li>
          <li>
            <b class="font-semibold text-ink">Arsenal</b> aus <span class="font-mono">Content/&lt;Typ&gt;.hpp</span>; die Zuordnung kommt aus den
            <span class="font-mono">#include</span>-Zeilen der <span class="font-mono">fn_Arsenal_&lt;Name&gt;.sqf</span>. Ein Item in mehreren Typen
            wird eine Zeile mit allen Arsenalen.
          </li>
          <li>Ein Kommentar hinter einem Eintrag (<span class="font-mono">"x" // Text</span>) wird die Beschreibung.</li>
        </ul>
        <label class="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md border border-line-control bg-bg px-4 py-2.5 text-[14px] font-semibold text-ink hover:border-accent">
          <input
            type="file"
            accept=".zip,.sqf,.hpp"
            multiple
            class="sr-only"
            data-testid="arsenal-script-file"
            @change="choose"
          >
          {{ reading ? 'Wird gelesen …' : 'ZIP oder Dateien wählen' }}
        </label>
        <EuNotice
          v-if="readError"
          variant="danger"
          data-testid="arsenal-script-read-error"
        >
          {{ readError }}
        </EuNotice>
      </div>
    </EuCard>

    <template v-if="parsed && plan && parsed.files.length">
      <EuCard data-testid="arsenal-script-preview">
        <EuCardHead>
          <EuLabel>VORSCHAU · {{ fileLabel.toUpperCase() }}</EuLabel>
          <span class="text-[13px] text-ink-muted">{{ plural(parsed.files.length, 'Datei', 'Dateien') }} gelesen</span>
        </EuCardHead>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-5 py-2.5 font-medium">
                  Übernehmen
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Tabelle
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Im Script
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Zeilen
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Zusammengeführt
                </th>
                <th class="px-5 py-2.5 font-medium">
                  Jetzt in der Tabelle
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="k in KINDS"
                :key="k.kind"
                class="border-t border-line align-top"
                :data-testid="`arsenal-script-row-${k.kind}`"
              >
                <td class="px-5 py-2">
                  <EuCheck
                    :checked="parts.includes(k.kind)"
                    :disabled="!plan[k.kind].rows.length || totals[k.kind] === null"
                    :aria-label="`${k.label} übernehmen`"
                    :data-testid="`arsenal-script-part-${k.kind}`"
                    @change="parts = toggle(parts, k.kind, ($event.target as HTMLInputElement).checked)"
                  />
                </td>
                <td class="px-3 py-2 font-semibold">
                  {{ k.label }}
                </td>
                <td class="px-3 py-2">
                  {{ plural(plan[k.kind].groups.length, k.group, k.groups) }} aus {{ plural(fileCount(k.kind), 'Datei', 'Dateien') }}, {{ plural(found(k.kind), 'Eintrag', 'Einträge') }}
                  <details
                    v-if="plan[k.kind].groups.length"
                    class="mt-1"
                  >
                    <summary class="cursor-pointer text-[12px] text-ink-muted select-none">
                      je {{ k.group }}
                    </summary>
                    <div class="mt-1 flex max-w-150 flex-wrap gap-x-3 gap-y-1 text-[12px]">
                      <span
                        v-for="g in plan[k.kind].groups"
                        :key="g.group"
                      ><span class="font-mono">{{ g.group }}</span> <span class="text-ink-muted">{{ g.rows }}</span></span>
                    </div>
                  </details>
                </td>
                <td class="px-3 py-2 font-semibold">
                  {{ plan[k.kind].rows.length }}
                </td>
                <td class="px-3 py-2">
                  <span v-if="!plan[k.kind].merged.length">–</span>
                  <details v-else>
                    <summary class="cursor-pointer select-none">
                      {{ plan[k.kind].merged.length }}
                    </summary>
                    <ul class="m-0 mt-1 flex max-h-60 flex-col gap-0.5 overflow-y-auto pl-4 text-[12px] text-ink-muted">
                      <template v-if="k.kind === 'weapons'">
                        <li
                          v-for="d in plan.weapons.merged"
                          :key="`${d.group}/${d.name}`"
                        >
                          <span class="font-mono">{{ d.group }} › {{ d.name }}</span>: {{ stageList(d.stages) }} → {{ stageNames[d.stages[0]!] ?? d.stages[0] }}
                        </li>
                      </template>
                      <template v-else-if="k.kind === 'items'">
                        <li
                          v-for="d in plan.items.merged"
                          :key="`${d.group}/${d.name}`"
                        >
                          <span class="font-mono">{{ d.group }} › {{ d.name }}</span> doppelt
                        </li>
                      </template>
                      <template v-else>
                        <li
                          v-for="d in plan.loadouts.merged"
                          :key="d.name"
                        >
                          <span class="font-mono">{{ d.name }}</span>: {{ d.types.join(', ') }} → Typ {{ d.typ }}
                        </li>
                      </template>
                    </ul>
                  </details>
                </td>
                <td class="px-5 py-2">
                  <span v-if="totals[k.kind] === null">fehlt (Reiter Verbindung &amp; Abgleich)</span>
                  <span v-else>{{ totals[k.kind] ?? '…' }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div
          v-if="parsed.skipped.length || parsed.invalid.length"
          class="border-t border-line px-5 py-3 text-[13px] text-ink-muted"
        >
          <details>
            <summary class="cursor-pointer select-none">
              Nicht übernommen: {{ plural(parsed.skipped.length, 'Datei', 'Dateien') }}<span v-if="parsed.invalid.length">, {{ plural(parsed.invalid.length, 'ungültiger Klassenname', 'ungültige Klassennamen') }}</span>
            </summary>
            <ul class="m-0 mt-1 flex flex-col gap-0.5 pl-4 font-mono text-[12px]">
              <li
                v-for="(x, i) in parsed.invalid"
                :key="`i-${i}`"
              >
                ungültig: „{{ x.value }}“ in {{ x.file }}
              </li>
              <li
                v-for="f in parsed.skipped"
                :key="`s-${f.path}`"
              >
                {{ f.path }} ({{ f.why }})
              </li>
            </ul>
          </details>
        </div>
      </EuCard>

      <EuCard
        v-if="plan.arsenals.length"
        data-testid="arsenal-script-arsenals"
      >
        <EuCardHead>
          <EuLabel>ARSENALE FÜR DIE ZUORDNUNG</EuLabel>
          <span class="text-[13px] text-ink-muted">{{ chosen.length }} von {{ plan.arsenals.length }} gewählt</span>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-3.5">
          <p class="m-0 max-w-225 text-[13px] text-ink-soft">
            Jede <span class="font-mono">fn_Arsenal_&lt;Name&gt;.sqf</span> mit <span class="font-mono">#include "Content\…"</span> ist ein Arsenal.
            Gewählte kommen in die Zuordnung der Items und in die Namensliste im Reiter Arsenale.
          </p>
          <div class="flex flex-wrap gap-x-5 gap-y-2">
            <EuCheckLabel
              v-for="a in plan.arsenals"
              :key="a.name"
              :model-value="chosen.includes(a.name)"
              :data-testid="`arsenal-script-arsenal-${a.name}`"
              @update:model-value="chosen = toggle(chosen, a.name, $event)"
            >
              <span class="font-mono">{{ a.name }}</span>
              <span class="text-ink-muted"> · {{ plural(a.types.length, 'Typ', 'Typen') }}</span>
              <span
                v-if="a.sameAs"
                class="text-ink-muted"
              > · wie {{ a.sameAs }}</span>
              <span
                v-if="!listed.includes(a.name.toLowerCase())"
                class="text-accent-text"
              > · neu</span>
            </EuCheckLabel>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-[13px]">
              <thead>
                <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                  <th class="py-2 pr-3 font-medium">
                    Typ
                  </th>
                  <th class="px-3 py-2 font-medium">
                    Items
                  </th>
                  <th class="px-3 py-2 font-medium">
                    In den Arsenalen
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="g in plan.loadouts.groups"
                  :key="g.group"
                  class="border-t border-line"
                >
                  <td class="py-1.5 pr-3 font-mono">
                    {{ g.group }}
                  </td>
                  <td class="px-3 py-1.5">
                    {{ g.rows }}
                  </td>
                  <td class="px-3 py-1.5 font-mono text-[12px]">
                    <span v-if="g.arsenals.length">{{ g.arsenals.join(', ') }}</span>
                    <span
                      v-else
                      class="text-ink-muted"
                    >keinem</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <span
            v-if="plan.loadouts.unassigned"
            class="text-[12px] text-warn-text"
          >{{ plural(plan.loadouts.unassigned, 'Item steht', 'Items stehen') }} in keinem gewählten Arsenal.</span>
        </div>
      </EuCard>

      <EuCard data-testid="arsenal-script-run">
        <EuCardHead>
          <EuLabel>ÜBERNEHMEN</EuLabel>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-3.5">
          <div
            class="flex flex-col gap-1.5"
            role="radiogroup"
            aria-label="Art des Imports"
          >
            <label class="flex cursor-pointer items-center gap-2 text-[14px]">
              <input
                v-model="mode"
                type="radio"
                value="add"
                class="size-4 [accent-color:var(--accent)]"
                data-testid="arsenal-script-mode-add"
              >
              <span><b class="font-semibold">Ergänzen:</b> nur neue Zeilen eintragen, Vorhandenes bleibt unverändert</span>
            </label>
            <label class="flex cursor-pointer items-center gap-2 text-[14px]">
              <input
                v-model="mode"
                type="radio"
                value="replace"
                class="size-4 [accent-color:var(--accent)]"
                data-testid="arsenal-script-mode-replace"
              >
              <span><b class="font-semibold">Ersetzen:</b> gewählte Tabellen leeren und neu füllen</span>
            </label>
          </div>
          <EuNotice
            v-if="!parts.length"
            variant="info"
          >
            Oben mindestens eine Tabelle zum Übernehmen wählen.
          </EuNotice>
          <template v-if="mode === 'replace' && parts.length">
            <EuNotice
              variant="warn"
              title="Achtung"
            >
              {{ parts.map(labelOf).join(', ') }}: {{ plural(replaceRows, 'Zeile wird', 'Zeilen werden') }} gelöscht und neu gefüllt.
              Was im Portal oder in NocoDB an diesen Tabellen geändert wurde, geht verloren.
            </EuNotice>
            <EuCheckLabel
              v-model="backup"
              data-testid="arsenal-script-backup"
            >
              Ich habe die Arma-DB vorher gesichert (Plesk › Datenbanken › Sichern).
            </EuCheckLabel>
            <EuField label="Zur Bestätigung IMPORTIEREN eintippen">
              <EuInput
                v-model="confirmText"
                autocomplete="off"
                class="max-w-60"
                data-testid="arsenal-script-confirm"
              />
            </EuField>
          </template>
          <div>
            <EuButton
              :variant="mode === 'replace' ? 'danger' : 'primary'"
              :disabled="!canRun"
              data-testid="arsenal-script-go"
              @click="run"
            >
              {{ busy ? 'Wird übernommen …' : mode === 'replace' ? 'Ersetzen' : 'Ergänzen' }}
            </EuButton>
          </div>
        </div>
      </EuCard>
    </template>

    <EuNotice
      v-if="result"
      variant="info"
      title="Import fertig"
      data-testid="arsenal-script-result"
    >
      <ul class="m-0 flex flex-col gap-0.5 pl-4">
        <li
          v-for="p in result.parts"
          :key="p.kind"
        >
          {{ labelOf(p.kind) }}: {{ p.inserted }} eingetragen<span v-if="p.skipped">, {{ p.skipped }} schon vorhanden</span><span v-if="p.deleted">, {{ p.deleted }} vorher gelöscht</span>
        </li>
      </ul>
      <span
        v-if="result.arsenalsAdded.length"
        class="mt-1 block"
      >Neu in der Namensliste: <span class="font-mono">{{ result.arsenalsAdded.join(', ') }}</span>.</span>
      <span class="mt-1 block">Zu sehen in den Reitern Waffenklassen, Itemklassen und Arsenale.</span>
    </EuNotice>
  </div>
</template>

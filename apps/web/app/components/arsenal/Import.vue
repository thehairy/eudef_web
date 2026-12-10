<script setup lang="ts">
/*
 * Arsenal › Import (nur Superuser): Waffenklassen aus dem Arsenal-Script übernehmen. Die ZIP (GitHub-Download, gut
 * 100 MB) wird im Browser gelesen; an den Server gehen nur die gefundenen Klassennamen mit Waffenklasse und Stufe.
 * Vorschau je Waffenklasse, dann die gewählten Tabellen leeren und neu füllen (nach Sicherung und Bestätigung).
 */
import { ARSENAL_CLASSES, type ArsenalClassKey, type ArsenalParseResult, parseArsenalFiles, planArsenalImport } from '@eudef/domain'
import { apiError } from '~/utils/format'
import { readZipTexts } from '~/utils/zip-read'

const props = defineProps<{ stageNames: string[] }>()
const toast = useToast()
const { data: overview, refresh: refreshOverview } = await useFetch('/api/admin/arsenal/tables')

const reading = ref(false)
const readError = ref<string | null>(null)
const parsed = ref<ArsenalParseResult | null>(null)
const fileLabel = ref('')
const isClassFile = (name: string) => /\.sqf$/i.test(name) && /(?:^|\/)(?:Klassen\/|fn_Klasse_)/i.test(name)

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
      if (/\.zip$/i.test(f.name)) texts.push(...(await readZipTexts(f, isClassFile)).map(x => ({ path: x.name, text: x.text })))
      else if (/\.sqf$/i.test(f.name)) texts.push({ path: f.webkitRelativePath || f.name, text: await f.text() })
    }
    parsed.value = parseArsenalFiles(texts)
    fileLabel.value = files.length === 1 ? files[0]!.name : `${files.length} Dateien`
    selected.value = plan.value.filter(p => p.rows.length).map(p => p.key)
    if (!parsed.value.entries.length) readError.value = 'Keine Waffenklassen-Dateien gefunden (Klassen/<Waffenklasse>/fn_Klasse_<Waffenklasse>_<Rang>.sqf).'
  }
  catch (err) {
    readError.value = err instanceof Error ? err.message : String(err)
  }
  finally {
    reading.value = false
  }
}

const plan = computed(() => (parsed.value ? planArsenalImport(parsed.value.entries) : []))
const fileCount = (key: ArsenalClassKey) => parsed.value?.files.filter(f => f.key === key).length ?? 0
const current = (key: ArsenalClassKey) => overview.value?.classes.find(c => c.key === key)
const labelOf = (key: ArsenalClassKey) => ARSENAL_CLASSES.find(c => c.key === key)!.label
const selected = ref<ArsenalClassKey[]>([])
function toggle(key: ArsenalClassKey, on: boolean) {
  selected.value = on ? [...new Set([...selected.value, key])] : selected.value.filter(k => k !== key)
}
const totals = computed(() => plan.value.filter(p => selected.value.includes(p.key)).reduce((a, p) => ({ rows: a.rows + p.rows.length, now: a.now + (current(p.key)?.count ?? 0) }), { rows: 0, now: 0 }))
const notReady = computed(() => selected.value.filter(k => !current(k)?.ready))

const backup = ref(false)
const confirmText = ref('')
const busy = ref(false)
const result = ref<{ classes: { key: ArsenalClassKey, deleted: number, inserted: number }[], setup: { done: number, failed: string | null } | null } | null>(null)
async function run() {
  if (!parsed.value) return
  busy.value = true
  try {
    const entries = parsed.value.entries.filter(e => selected.value.includes(e.key)).map(({ key, stage, klassenname }) => ({ key, stage, klassenname }))
    const r = await $fetch('/api/admin/arsenal/import', { method: 'POST', body: { backup: true, confirm: confirmText.value.trim(), classes: selected.value, entries } })
    result.value = r
    toast.add({ title: `Import fertig: ${r.classes.reduce((n, c) => n + c.inserted, 0)} Zeilen in ${r.classes.length} Waffenklassen.`, color: 'success' })
    confirmText.value = ''
    backup.value = false
    await refreshOverview()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const stageList = (stages: number[]) => stages.map(s => props.stageNames[s] ?? s).join(', ')
</script>

<template>
  <div class="flex flex-col gap-4">
    <EuCard data-testid="arsenal-import">
      <EuCardHead>
        <EuLabel>AUS DEM ARSENAL-SCRIPT ÜBERNEHMEN</EuLabel>
      </EuCardHead>
      <div class="flex flex-col gap-3.5 px-5 py-3.5">
        <p class="m-0 max-w-225 text-[13px] leading-normal text-ink-soft">
          Die ZIP des Script-Repos (oder einzelne <span class="font-mono">fn_Klasse_*.sqf</span>) wählen. Gelesen wird
          im Browser, nur die Waffenklassen-Dateien
          (<span class="font-mono">Klassen/&lt;Waffenklasse&gt;/fn_Klasse_&lt;Waffenklasse&gt;_&lt;Rang&gt;.sqf</span>).
          Items, Kleidung, Basis-Items und Spieler-Items bleiben im Script und werden nicht übernommen. Steht ein
          Klassenname in mehreren Stufen, gilt die niedrigste.
        </p>
        <label class="inline-flex w-fit cursor-pointer items-center gap-2 rounded-md border border-line-control bg-bg px-4 py-2.5 text-[14px] font-semibold text-ink hover:border-accent">
          <input
            type="file"
            accept=".zip,.sqf"
            multiple
            class="sr-only"
            data-testid="arsenal-import-file"
            @change="choose"
          >
          {{ reading ? 'Wird gelesen …' : 'ZIP oder SQF-Dateien wählen' }}
        </label>
        <EuNotice
          v-if="readError"
          variant="danger"
          data-testid="arsenal-import-read-error"
        >
          {{ readError }}
        </EuNotice>
      </div>
    </EuCard>

    <EuCard
      v-if="parsed && parsed.entries.length"
      data-testid="arsenal-import-preview"
    >
      <EuCardHead>
        <EuLabel>VORSCHAU · {{ fileLabel.toUpperCase() }}</EuLabel>
        <span
          class="text-[13px] text-ink-muted"
          data-testid="arsenal-import-summary"
        >{{ parsed.files.length }} Dateien, {{ parsed.entries.length }} Einträge, {{ plan.reduce((s, p) => s + p.rows.length, 0) }} nach Zusammenführen</span>
      </EuCardHead>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-[13px]">
          <thead>
            <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
              <th class="px-5 py-2.5 font-medium">
                Ersetzen
              </th>
              <th class="px-3 py-2.5 font-medium">
                Waffenklasse
              </th>
              <th class="px-3 py-2.5 font-medium">
                Dateien
              </th>
              <th class="px-3 py-2.5 font-medium">
                Einträge
              </th>
              <th class="px-3 py-2.5 font-medium">
                Neu
              </th>
              <th class="px-3 py-2.5 font-medium">
                Doppelt
              </th>
              <th class="px-5 py-2.5 font-medium">
                Jetzt in der DB
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="p in plan"
              :key="p.key"
              class="border-t border-line align-top"
              :data-testid="`arsenal-import-row-${p.key}`"
            >
              <td class="px-5 py-2">
                <EuCheck
                  :checked="selected.includes(p.key)"
                  :disabled="!p.rows.length"
                  :aria-label="`${labelOf(p.key)} ersetzen`"
                  @change="toggle(p.key, ($event.target as HTMLInputElement).checked)"
                />
              </td>
              <td class="px-3 py-2 font-semibold">
                {{ labelOf(p.key) }}
              </td>
              <td class="px-3 py-2">
                {{ fileCount(p.key) }}
              </td>
              <td class="px-3 py-2">
                {{ p.found }}
              </td>
              <td class="px-3 py-2 font-semibold">
                {{ p.rows.length }}
              </td>
              <td class="px-3 py-2">
                <span v-if="!p.duplicates.length">–</span>
                <details v-else>
                  <summary class="cursor-pointer select-none">
                    {{ p.duplicates.length }}
                  </summary>
                  <ul class="m-0 mt-1 flex flex-col gap-0.5 pl-4 text-[12px] text-ink-muted">
                    <li
                      v-for="d in p.duplicates"
                      :key="d.klassenname"
                    >
                      <span class="font-mono">{{ d.klassenname }}</span>: {{ stageList(d.stages) }} → {{ stageNames[d.stages[0]!] }}
                    </li>
                  </ul>
                </details>
              </td>
              <td class="px-5 py-2">
                <span v-if="!current(p.key)?.exists">fehlt</span>
                <span v-else>{{ current(p.key)?.count }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="flex flex-col gap-3 border-t border-line px-5 py-3.5">
        <details
          v-if="parsed.skipped.length || parsed.invalid.length || parsed.unreadable.length"
          class="text-[13px] text-ink-muted"
        >
          <summary class="cursor-pointer select-none">
            Nicht übernommen: {{ parsed.skipped.length }} andere Dateien<span v-if="parsed.invalid.length">, {{ parsed.invalid.length }} ungültige Klassennamen</span><span v-if="parsed.unreadable.length">, {{ parsed.unreadable.length }} unlesbare Dateien</span>
          </summary>
          <ul class="m-0 mt-1 flex flex-col gap-0.5 pl-4 font-mono text-[12px]">
            <li
              v-for="f in parsed.unreadable"
              :key="`u-${f}`"
            >
              unlesbar: {{ f }}
            </li>
            <li
              v-for="(x, i) in parsed.invalid"
              :key="`i-${i}`"
            >
              ungültig: „{{ x.value }}“ in {{ x.file }}
            </li>
            <li
              v-for="f in parsed.skipped"
              :key="`s-${f}`"
            >
              {{ f }}
            </li>
          </ul>
        </details>
        <EuNotice
          v-if="notReady.length"
          variant="warn"
        >
          Erst „Tabellen einrichten“ (Reiter Verbindung &amp; Abgleich): {{ notReady.map(labelOf).join(', ') }}.
        </EuNotice>
        <EuNotice
          v-if="selected.length"
          variant="warn"
          title="Achtung"
        >
          {{ selected.length }} Waffenklassen werden geleert ({{ totals.now }} Zeilen) und mit {{ totals.rows }} Zeilen neu
          gefüllt. Von Hand gepflegte Einträge in diesen Tabellen gehen verloren.
        </EuNotice>
        <EuCheckLabel
          v-model="backup"
          data-testid="arsenal-import-backup"
        >
          Ich habe die Arma-DB vorher gesichert (Plesk › Datenbanken › Sichern).
        </EuCheckLabel>
        <div class="flex flex-wrap items-end gap-3">
          <EuField label="Zur Bestätigung IMPORTIEREN eintippen">
            <EuInput
              v-model="confirmText"
              autocomplete="off"
              data-testid="arsenal-import-confirm"
            />
          </EuField>
          <EuButton
            variant="danger"
            :disabled="busy || !backup || confirmText.trim() !== 'IMPORTIEREN' || !selected.length || notReady.length > 0"
            data-testid="arsenal-import-run"
            @click="run"
          >
            {{ busy ? 'Importiert …' : 'Importieren' }}
          </EuButton>
        </div>
      </div>
    </EuCard>

    <EuNotice
      v-if="result"
      variant="info"
      title="Import fertig"
      data-testid="arsenal-import-result"
    >
      <ul class="m-0 flex flex-col gap-0.5 pl-4">
        <li
          v-for="c in result.classes"
          :key="c.key"
        >
          {{ labelOf(c.key) }}: {{ c.deleted }} gelöscht, {{ c.inserted }} eingetragen
        </li>
      </ul>
      <span
        v-if="result.setup"
        class="mt-1 block"
      >Danach eingerichtet: {{ result.setup.done }} Schritte{{ result.setup.failed ? ` (Fehler: ${result.setup.failed})` : '' }}.</span>
    </EuNotice>
  </div>
</template>

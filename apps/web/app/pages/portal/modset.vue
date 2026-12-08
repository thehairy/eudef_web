<script setup lang="ts">
/*
 * 05.1 Modset wie in der Demo (DS: ModsetConfigurator, PresetSummary): Creator DLCs als gekauft/nicht gekauft,
 * optionale Mods in Gruppen, rechts das Preset mit Download (.html wie aus dem Launcher). Die Auswahl merkt sich der
 * Browser. Mit „Modset & optionale Mods bearbeiten“ öffnet „Modset bearbeiten“ den Editor (DS: ModsetEditor).
 * Ältere Versionen bleiben herunterladbar (`?version=v2.0.0`, z. B. vom Link einer Mission). Standard-Mods sind
 * vorausgewählt, bis man sie abwählt; Mods mit Warnung zeigen sie immer und noch einmal am Preset.
 */
import {
  buildPreset, clearModsetGroup, formatGermanDate, type ModsetSelection, normalizeSelection, selectedWarnings, STORE_URL, toggleModsetOption, WORKSHOP_URL,
} from '@eudef/domain'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Modset · EUDEF', robots: 'noindex' })

const route = useRoute()
const wanted = computed(() => (typeof route.query.version === 'string' ? route.query.version : ''))
const { data, error, refresh } = await useFetch('/api/modset', { query: computed(() => (wanted.value ? { version: wanted.value } : {})) })
function pickVersion(v: string) {
  editing.value = false
  navigateTo({ query: v && v !== data.value?.current ? { version: v } : {} }, { replace: true })
}

/* Auswahl je Browser: gekaufte DLCs (App-ID) und gewählte optionale Mods (Workshop-ID) */
const STORE_KEY = 'eudef.modset'
const sel = ref<ModsetSelection>({ ownedDlcs: [], options: [] })
onMounted(() => {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as ModsetSelection | null
    if (raw && Array.isArray(raw.ownedDlcs) && Array.isArray(raw.options)) {
      sel.value = { ownedDlcs: raw.ownedDlcs.map(String), options: raw.options.map(String), off: Array.isArray(raw.off) ? raw.off.map(String) : [] }
    }
  }
  catch {
    /* kaputte Auswahl: neu anfangen */
  }
})
const picked = computed(() => (data.value ? normalizeSelection(data.value, sel.value) : sel.value))
function setSel(next: ModsetSelection) {
  sel.value = next
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(next))
  }
  catch {
    /* privater Modus: Auswahl gilt nur bis zum Neuladen */
  }
}
function setOwned(appId: string, owned: boolean) {
  const rest = picked.value.ownedDlcs.filter(x => x !== appId)
  setSel({ ...picked.value, ownedDlcs: owned ? [...rest, appId] : rest })
}
/* Gespeichert wird die Auswahl selbst (nicht die bereinigte), damit Standard-Mods und andere Versionen sie nicht verwischen */
function toggleOption(groupIndex: number, workshopId: string) {
  setSel(toggleModsetOption(data.value!, sel.value, groupIndex, workshopId))
}
function clearGroup(groupIndex: number) {
  setSel(clearModsetGroup(data.value!, sel.value, groupIndex))
}
const warnings = computed(() => (data.value ? selectedWarnings(data.value, sel.value) : []))
const deleting = ref('')
/* Löschen in zwei Schritten: erst fragen, dann „Wirklich löschen“ */
const asking = ref('')
async function deleteVersion(v: string) {
  asking.value = ''
  deleting.value = v
  msg.value = ''
  try {
    await $fetch('/api/admin/modset/versions', { method: 'DELETE', query: { version: v } })
    msg.value = `Version ${v} gelöscht.`
    await refresh()
  }
  catch (e) {
    msg.value = apiError(e).message
  }
  finally {
    deleting.value = ''
  }
}

const preset = computed(() => (data.value ? buildPreset(data.value, picked.value) : null))
const href = computed(() => (preset.value ? `data:text/html;charset=utf-8,${encodeURIComponent(preset.value.html)}` : '#'))
const parts = computed(() => {
  const p = preset.value
  if (!p || !data.value) return ''
  return [
    `${data.value.core.length} Kern`,
    p.optional ? `${p.optional} optional` : '',
    p.dependencies ? `${p.dependencies} Abhängigkeit${p.dependencies === 1 ? '' : 'en'}` : '',
    p.compat ? `${p.compat} DLC-Kompatibilität` : '',
  ].filter(Boolean).join(' · ')
})
const stand = computed(() => {
  const d = data.value
  if (!d?.exists) return 'Noch kein Modset hinterlegt.'
  return `${d.isCurrent ? 'Stand' : 'Archiv-Stand'} ${d.version}${d.updatedOn ? ` · aktualisiert am ${formatGermanDate(d.updatedOn)}` : ''}${d.updatedBy ? ` von ${d.updatedBy}` : ''}`
})

const info = ref<string | null>(null)
const showAll = ref(false)
const editing = ref(false)
const msg = ref('')

async function saved(text: string) {
  editing.value = false
  msg.value = text
  await refresh()
}
function depTitle(deps: { name: string }[]) {
  return `Wird automatisch mitgeladen: ${deps.map(x => x.name).join(', ')}`
}
</script>

<template>
  <PortalPage title="Modset">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data && preset"
      class="flex flex-col gap-5"
    >
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="flex flex-col gap-1">
          <p class="m-0 max-w-170 text-ink-soft">
            Stell dir dein Preset für den Arma-3-Launcher zusammen: Creator DLCs angeben, optionale Mods wählen, herunterladen und im Launcher importieren.
          </p>
          <span
            class="font-mono text-[12px] text-ink-muted"
            data-testid="modset-stand"
          >{{ stand }}</span>
        </div>
        <EuField
          v-if="data.versions.length > 1 && !editing"
          label="Version"
          size="s"
          class="ml-auto"
        >
          <EuInput
            as="select"
            size="s"
            class="font-mono"
            :value="data.version"
            data-testid="modset-version-select"
            @change="(e: Event) => pickVersion((e.target as HTMLSelectElement).value)"
          >
            <option
              v-for="v in data.versions"
              :key="v.version"
              :value="v.version"
            >
              {{ v.version }}{{ v.current ? ' · aktuell' : '' }}
            </option>
          </EuInput>
        </EuField>
        <EuButton
          v-if="data.canEdit && data.isCurrent && !editing"
          variant="accent"
          class="min-h-10 px-3.5 text-[13px]"
          @click="editing = true; msg = ''"
        >
          Modset bearbeiten
        </EuButton>
      </div>
      <p
        v-if="msg"
        role="status"
        class="m-0 rounded-md border border-line-strong bg-surface-100 px-3.5 py-2.5 text-[13px] text-ink"
      >
        {{ msg }}
      </p>

      <EuNotice
        v-if="!data.isCurrent"
        variant="warn"
        title="Ältere Version"
        data-testid="modset-archived"
      >
        Du siehst {{ data.version }}. Aktuell ist {{ data.current }}. Lade diese Version nur für Missionen, die sie ausdrücklich verlangen.
        <NuxtLink
          to="/portal/modset"
          class="ml-1 text-warn-text underline"
        >Zur aktuellen Version</NuxtLink>
      </EuNotice>

      <ModsetEditor
        v-if="editing"
        :modset="data"
        @saved="saved"
        @cancel="editing = false"
      />

      <div
        v-else
        class="flex flex-wrap items-start gap-5"
      >
        <div class="flex min-w-0 flex-[2_1_480px] flex-col gap-5">
          <EuCard data-testid="modset-dlcs">
            <template #head>
              <EuLabel>1 · CREATOR DLCS</EuLabel>
            </template>
            <template #aside>
              <span class="text-[12px] text-ink-muted">Nicht gekauft → Kompatibilitätsdaten laden ganz oben · Gekauft → DLC-Liste am Ende</span>
            </template>
            <ul class="m-0 list-none py-1.5">
              <li
                v-for="d in data.dlcs"
                :key="d.appId"
                class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-2"
              >
                <a
                  :href="STORE_URL + d.appId"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="font-semibold no-underline"
                >{{ d.name }}</a>
                <span
                  role="radiogroup"
                  :aria-label="d.name"
                  class="flex gap-4.5"
                >
                  <label
                    v-for="[own, label] in ([[true, 'Gekauft'], [false, 'Nicht gekauft']] as const)"
                    :key="label"
                    class="flex min-h-9 cursor-pointer items-center gap-2 text-[14px]"
                  >
                    <input
                      type="radio"
                      :name="`dlc-${d.appId}`"
                      :checked="picked.ownedDlcs.includes(d.appId) === own"
                      class="m-0 size-4.5 [accent-color:var(--accent)]"
                      @change="setOwned(d.appId, own)"
                    >{{ label }}
                  </label>
                </span>
              </li>
              <li
                v-if="!data.dlcs.length"
                class="px-5 py-2 text-[14px] text-ink-muted"
              >
                Keine Creator DLCs hinterlegt.
              </li>
            </ul>
          </EuCard>

          <EuCard data-testid="modset-options">
            <template #head>
              <EuLabel>2 · OPTIONALE MODS</EuLabel>
            </template>
            <template #aside>
              <span class="text-[12px] text-ink-muted">Mit optionalen Mods heißt das Preset „Additional“</span>
            </template>
            <div class="flex flex-col px-5 pt-1.5 pb-3.5">
              <p
                v-if="!data.groups.length"
                class="my-2 text-[14px] text-ink-muted"
              >
                Keine optionalen Mods hinterlegt.
              </p>
              <fieldset
                v-for="(g, gi) in data.groups"
                :key="gi"
                class="m-0 flex flex-col gap-1 border-0 px-0 pt-3 pb-2"
                :class="gi > 0 ? 'border-t border-line' : ''"
              >
                <legend class="float-left w-full pb-1.5 font-display text-[18px] font-bold uppercase text-ink">
                  {{ g.name }}<span
                    v-if="g.exactlyOne"
                    class="ml-2 font-mono text-[10px] font-normal tracking-[0.08em] text-ink-muted"
                  >EINE AUSWAHL</span>
                </legend>
                <template
                  v-for="(o, oi) in g.options"
                  :key="oi"
                >
                  <div class="flex min-h-10 flex-wrap items-center gap-x-2.5 gap-y-1.5">
                    <label class="flex flex-[1_1_220px] cursor-pointer items-center gap-2.5 text-[14px]">
                      <input
                        :type="g.exactlyOne ? 'radio' : 'checkbox'"
                        :name="g.exactlyOne ? `group-${gi}` : undefined"
                        :checked="!!o.workshopId && picked.options.includes(o.workshopId)"
                        :disabled="!o.workshopId"
                        class="m-0 size-4.5 [accent-color:var(--accent)]"
                        @change="toggleOption(gi, o.workshopId)"
                      >{{ o.name }}
                    </label>
                    <EuChip
                      v-if="o.defaultOn && o.workshopId"
                      size="s"
                      title="Standardmäßig ausgewählt – abwählen, wenn du sie nicht willst"
                    >
                      Standard
                    </EuChip>
                    <span
                      v-if="!o.workshopId"
                      class="text-[11px] text-warn-text"
                    >Workshop-ID fehlt</span>
                    <a
                      v-else
                      :href="WORKSHOP_URL + o.workshopId"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex min-h-7 items-center gap-1 rounded-sm border border-line-strong px-2 text-[12px] whitespace-nowrap no-underline"
                    >Workshop <EuGlyph name="external" /></a>
                    <span
                      v-if="o.deps.length"
                      :title="depTitle(o.deps)"
                      class="cursor-help border-b border-dotted border-line-control text-[11px] whitespace-nowrap text-ink-dim"
                    >+ {{ o.deps.length }} {{ o.deps.length === 1 ? 'Abhängigkeit' : 'Abhängigkeiten' }}</span>
                    <button
                      v-if="o.description"
                      type="button"
                      :aria-expanded="info === `${gi}:${oi}`"
                      :aria-label="`Info zu ${o.name}`"
                      class="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-transparent text-[14px] text-accent-text"
                      @click="info = info === `${gi}:${oi}` ? null : `${gi}:${oi}`"
                    >
                      <EuGlyph name="info" />
                    </button>
                  </div>
                  <EuNotice
                    v-if="o.warning"
                    variant="warn"
                    class="mb-1.5 ml-7 flex items-start gap-2"
                    data-testid="modset-option-warning"
                  >
                    <EuGlyph
                      name="warning"
                      class="mt-[0.2em]"
                    />
                    <span><strong class="font-semibold">Warnung:</strong> {{ o.warning }}</span>
                  </EuNotice>
                  <p
                    v-if="info === `${gi}:${oi}`"
                    class="mt-0 mr-0 mb-1 ml-8 text-[13px] text-ink-soft"
                  >
                    {{ o.description }}<span
                      v-if="o.deps.length"
                      class="mt-1 block text-[12px] text-ink-dim"
                    >{{ depTitle(o.deps) }}</span>
                  </p>
                </template>
                <label
                  v-if="g.exactlyOne"
                  class="flex min-h-10 cursor-pointer items-center gap-2.5 text-[14px] text-ink-soft"
                >
                  <input
                    type="radio"
                    :name="`group-${gi}`"
                    :checked="!g.options.some(o => o.workshopId && picked.options.includes(o.workshopId))"
                    class="m-0 size-4.5 [accent-color:var(--accent)]"
                    @change="clearGroup(gi)"
                  >Ohne
                </label>
              </fieldset>
            </div>
          </EuCard>
        </div>

        <aside class="flex min-w-0 flex-[1_1_320px] flex-col gap-5">
          <EuCard
            class="border-accent"
            data-testid="modset-preset"
          >
            <template #head>
              <EuLabel>DEIN PRESET</EuLabel>
            </template>
            <div class="flex flex-col gap-3.5 px-5 py-4.5">
              <div>
                <span
                  class="block font-display text-[26px] leading-[1.1] font-bold"
                  data-testid="preset-name"
                >{{ preset.name }}</span>
                <span
                  class="font-mono text-[12px] text-ink-muted"
                  data-testid="preset-meta"
                >{{ preset.mods.length }} Mods · {{ parts }}</span>
              </div>
              <dl class="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
                <dt class="text-ink-muted">
                  DLCs im Preset
                </dt>
                <dd class="m-0">
                  {{ preset.dlcs.length ? preset.dlcs.map(d => d.name).join(', ') : 'keine' }}
                </dd>
              </dl>
              <EuNotice
                v-if="warnings.length"
                variant="warn"
                title="Achtung"
                as="div"
                data-testid="preset-warnings"
              >
                <ul class="m-0 flex list-none flex-col gap-1 p-0">
                  <li
                    v-for="w in warnings"
                    :key="w.name"
                  >
                    <strong class="font-semibold">{{ w.name }}:</strong> {{ w.warning }}
                  </li>
                </ul>
              </EuNotice>
              <EuButton
                variant="primary"
                size="l"
                :href="href"
                :download="preset.fileName"
                class="text-[14px]"
                data-testid="preset-download"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                ><path d="M12 3v12M7 10l5 5 5-5M4 20h16" /></svg>
                Preset herunterladen (.html)
              </EuButton>
              <EuButton
                variant="ghost"
                size="s"
                class="self-start px-0 text-[13px] text-accent-text"
                :aria-expanded="showAll"
                @click="showAll = !showAll"
              >
                {{ showAll ? 'Mod-Liste ausblenden' : `Alle ${preset.mods.length} Mods anzeigen` }}
              </EuButton>
              <template v-if="showAll">
                <ol
                  class="m-0 flex max-h-90 list-decimal flex-col gap-1 overflow-y-auto pl-5.5 text-[13px]"
                  data-testid="preset-list"
                >
                  <li
                    v-for="m in preset.mods"
                    :key="m.workshopId"
                  >
                    <a
                      :href="WORKSHOP_URL + m.workshopId"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="no-underline"
                    >{{ m.name }}</a><span
                      v-if="m.compatFor || m.dependencyOf"
                      class="text-[11px] text-ink-dim"
                    > ({{ m.compatFor ? `statt ${m.compatFor} · lädt zuerst` : `für ${m.dependencyOf}` }})</span>
                  </li>
                </ol>
                <div
                  v-if="preset.dlcs.length"
                  class="text-[13px]"
                >
                  <EuLabel class="mb-1 block">
                    DLC-LISTE · NACH DEN MODS
                  </EuLabel>
                  <a
                    v-for="d in preset.dlcs"
                    :key="d.appId"
                    :href="STORE_URL + d.appId"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="block no-underline"
                  >{{ d.name }}</a>
                </div>
              </template>
            </div>
          </EuCard>
          <EuCard label="IMPORT IM LAUNCHER">
            <ol class="m-0 flex list-decimal flex-col gap-1.5 pt-3 pr-5 pb-4 pl-10 text-[13px] text-ink-soft">
              <li>Datei auf das Launcher-Fenster ziehen – oder Mods › Preset › Import.</li>
              <li>Fehlende Mods im Steam Workshop abonnieren, Download abwarten.</li>
              <li>Preset laden und starten. Probleme? Neue Spieler buchen einen Techcheck-Termin in ihrem Profil, Mitglieder fragen einen Prüfer auf Discord.</li>
            </ol>
          </EuCard>
          <EuCard
            v-if="data.versions.length"
            label="VERSIONEN"
            data-testid="modset-versions"
          >
            <ul class="m-0 flex list-none flex-col py-1.5">
              <li
                v-for="v in data.versions"
                :key="v.version"
                class="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-2 text-[13px]"
                :class="v.version === data.version ? 'bg-surface-200' : ''"
              >
                <NuxtLink
                  :to="v.current ? '/portal/modset' : { query: { version: v.version } }"
                  class="font-mono font-medium no-underline"
                >{{ v.version }}</NuxtLink>
                <EuChip
                  v-if="v.current"
                  variant="ok"
                  size="s"
                >
                  Aktuell
                </EuChip>
                <span class="text-[12px] text-ink-muted">
                  {{ v.savedOn ? formatGermanDate(v.savedOn) : '' }}{{ v.savedBy ? ` · ${v.savedBy}` : '' }}{{ v.missions ? ` · ${v.missions} ${v.missions === 1 ? 'Mission' : 'Missionen'}` : '' }}
                </span>
                <template v-if="data.canEdit && !v.current && !v.missions">
                  <EuButton
                    v-if="asking !== v.version"
                    size="s"
                    variant="ghost"
                    class="ml-auto min-h-8 px-2 text-[12px]"
                    :aria-label="`${v.version} löschen`"
                    @click="asking = v.version"
                  >
                    Löschen
                  </EuButton>
                  <span
                    v-else
                    class="ml-auto flex gap-1.5"
                  >
                    <EuButton
                      size="s"
                      variant="danger"
                      class="min-h-8 px-2 text-[12px]"
                      :disabled="deleting === v.version"
                      @click="deleteVersion(v.version)"
                    >
                      Wirklich löschen
                    </EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      class="min-h-8 px-2 text-[12px]"
                      @click="asking = ''"
                    >
                      Nein
                    </EuButton>
                  </span>
                </template>
              </li>
            </ul>
            <p class="m-0 border-t border-line px-5 py-2.5 text-[12px] text-ink-muted">
              Jede gespeicherte Version bleibt hier herunterladbar. Missionen können eine Version fest eintragen.
            </p>
          </EuCard>
        </aside>
      </div>
    </div>
  </PortalPage>
</template>

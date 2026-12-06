<script setup lang="ts">
/*
 * Modset bearbeiten (DS: ModsetEditor, LX-10 bis LX-13): Version & Namen mit SemVer-Vorschau, Kern-Mods (aus Launcher-Preset
 * übernehmen, umsortieren, hinzufügen), Creator DLCs und optionale Mods mit Abhängigkeiten. Gilt erst mit „Modset speichern“.
 */
import { compatNameFor, coreFromPreset, type ModsetContent, SEMVER_LABEL, semverPlan } from '@eudef/domain'
import { apiError } from '~/utils/format'

const props = defineProps<{ modset: ModsetContent }>()
const emit = defineEmits<{ saved: [text: string], cancel: [] }>()

const base = props.modset
const E = reactive<ModsetContent>(structuredClone(toRaw({
  version: base.version, coreName: base.coreName, additionalName: base.additionalName, core: base.core, dlcs: base.dlcs, groups: base.groups,
})))
const msg = ref('')
const busy = ref(false)

const plan = computed(() => {
  const manual = E.version.trim() !== base.version
  const p = semverPlan(base, E)
  if (manual) return { text: `Version von Hand gesetzt: ${base.version} → ${E.version.trim()} – keine automatische Erhöhung.`, warn: false }
  if (!p.kind) return { text: `Kern unverändert – die Version bleibt ${base.version}. Änderungen an optionalen Mods erhöhen sie nicht.`, warn: false }
  if (!p.ok) return { text: `Kern geändert (${p.why}), aber „${base.version}“ ist keine SemVer-Version (z. B. v2.0.0). Bitte von Hand setzen.`, warn: true }
  return { text: `Beim Speichern: ${base.version} → ${p.next} (${SEMVER_LABEL[p.kind]}: ${p.why})`, warn: false }
})

/* Kern-Mods */
const importText = ref('')
function doImport() {
  const r = coreFromPreset(E, importText.value)
  if (!r.core.length) {
    msg.value = 'Keine Mods erkannt. Bitte den kompletten Inhalt der Preset-Datei einfügen.'
    return
  }
  E.core = r.core
  importText.value = ''
  msg.value = `${r.core.length} Kern-Mods in der Reihenfolge der Datei übernommen${r.skipped ? ` (${r.skipped} DLC-Kompatibilität bzw. optionale Mods ausgelassen)` : ''}${r.fileVersion ? `. Die Datei nennt ${r.fileVersion} – die neue Version ergibt sich beim Speichern aus den Änderungen, oder du setzt sie von Hand` : ''}. Noch nicht gespeichert.`
}
function move(i: number, d: number) {
  const j = i + d
  if (j < 0 || j >= E.core.length) return
  const t = E.core[i]!
  E.core[i] = E.core[j]!
  E.core[j] = t
}
const fresh = reactive({ name: '', id: '', pos: '' })
function addCore() {
  if (!fresh.name.trim() || !/^\d+$/.test(fresh.id.trim())) {
    msg.value = 'Name und Workshop-ID (nur Ziffern) angeben.'
    return
  }
  if (fresh.pos.trim() && !/^\d+$/.test(fresh.pos.trim())) {
    msg.value = 'Position als Zahl angeben – oder leer lassen für „ans Ende“.'
    return
  }
  const at = fresh.pos.trim() ? Math.max(0, Math.min(E.core.length, Number(fresh.pos) - 1)) : E.core.length
  E.core.splice(at, 0, { name: fresh.name.trim(), workshopId: fresh.id.trim() })
  Object.assign(fresh, { name: '', id: '', pos: '' })
  msg.value = ''
}

/* DLCs: Umbenennen setzt den Namen der Kompatibilitätsdaten mit (wie in der Demo) */
function renameDlc(i: number, name: string) {
  E.dlcs[i]!.name = name
  E.dlcs[i]!.compatName = compatNameFor(name.trim())
}
const addDlc = () => E.dlcs.push({ name: '', appId: '', compatId: '', compatName: '' })
const addGroup = () => E.groups.push({ name: 'Neue Gruppe', exactlyOne: false, options: [{ name: '', workshopId: '', description: '', warning: '', defaultOn: false, deps: [] }] })

async function save() {
  busy.value = true
  msg.value = ''
  try {
    const r = await $fetch('/api/admin/modset', { method: 'PUT', body: { ...toRaw(E), baseVersion: base.version } })
    emit('saved', `Modset gespeichert – Stand ${r.version}.`)
  }
  catch (e) {
    msg.value = apiError(e).message
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div
    class="flex flex-col gap-5"
    data-testid="modset-editor"
  >
    <p
      v-if="msg"
      role="status"
      class="m-0 rounded-md border border-line-strong bg-surface-100 px-3.5 py-2.5 text-[13px] text-ink"
    >
      {{ msg }}
    </p>

    <EuCard>
      <template #head>
        <EuLabel>VERSION &amp; NAMEN</EuLabel>
      </template>
      <template #aside>
        <span class="font-mono text-[12px] text-ink-muted">{{ E.coreName }} {{ E.version }} / {{ E.additionalName }} {{ E.version }}</span>
      </template>
      <div class="flex flex-wrap gap-3 px-5 py-4">
        <EuField
          label="Version *"
          class="flex-[0_1_140px]"
        >
          <EuInput
            v-model="E.version"
            size="s"
            class="font-mono"
            data-testid="modset-version"
          />
        </EuField>
        <EuField
          label="Name ohne optionale Mods"
          class="flex-[1_1_220px]"
        >
          <EuInput
            v-model="E.coreName"
            size="s"
          />
        </EuField>
        <EuField
          label="Name mit optionalen Mods"
          class="flex-[1_1_220px]"
        >
          <EuInput
            v-model="E.additionalName"
            size="s"
          />
        </EuField>
      </div>
      <div class="flex flex-col gap-1.5 px-5 pb-4">
        <p
          v-if="plan.warn"
          role="alert"
          class="m-0 text-[13px] text-warn-text"
        >
          {{ plan.text }}
        </p>
        <p
          v-else
          role="status"
          class="m-0 font-mono text-[12px] text-ink-soft"
          data-testid="modset-plan"
        >
          {{ plan.text }}
        </p>
        <p class="m-0 text-[12px] text-ink-muted">
          SemVer: Mod entfernt → Major · Mod neu → Minor · nur umbenannt → Hotfix. Kern-Mods und DLC-Kompatibilität zählen, optionale Mods nicht.
          Eine von Hand eingetragene Version hat Vorrang. Die bisherige Version bleibt unter „Versionen“ herunterladbar.
        </p>
      </div>
    </EuCard>

    <EuCard>
      <template #head>
        <EuLabel>KERN-MODS</EuLabel>
      </template>
      <template #aside>
        <span class="font-mono text-[12px] text-ink-muted">{{ E.core.length }} Kern-Mods</span>
      </template>
      <div class="flex flex-col gap-2.5 border-b border-line px-5 py-3.5">
        <EuField label="Aus Launcher-Preset übernehmen – Inhalt der exportierten .html-Datei einfügen">
          <EuInput
            v-model="importText"
            as="textarea"
            rows="3"
            class="font-mono text-[12px]"
            placeholder="<?xml version=&quot;1.0&quot; …"
            data-testid="modset-import"
          />
        </EuField>
        <div class="flex flex-wrap items-center gap-2.5">
          <EuButton
            size="s"
            @click="doImport"
          >
            Kern-Mods ersetzen
          </EuButton>
          <span class="text-[12px] text-ink-muted">Die Reihenfolge der Datei wird übernommen. DLC-Kompatibilitätsdaten und optionale Mods werden erkannt und ausgelassen.</span>
        </div>
      </div>
      <p class="m-0 border-b border-line px-5 py-2.5 text-[12px] text-ink-soft">
        <strong class="text-warn-text">Reihenfolge = Ladereihenfolge.</strong> Im Preset stehen zuerst die Kompatibilitätsdaten nicht gekaufter C-DLCs,
        dann die Kern-Mods in dieser Reihenfolge, dann gewählte optionale Mods. Gekaufte C-DLCs stehen in der DLC-Liste am Ende. Umsortieren erhöht die Hotfix-Version.
        Mit „Landingpage“ markierte Mods stellt die Startseite vor, mit der Beschreibung aus dem Steam Workshop (Kern-Mods zuerst, dann optionale).
      </p>
      <div class="max-h-105 overflow-auto">
        <table class="w-full min-w-160 border-collapse text-[13px]">
          <thead>
            <tr class="text-left font-mono text-[11px] text-ink-dim">
              <th
                scope="col"
                class="py-2 pl-5 font-medium"
              >
                #
              </th>
              <th
                scope="col"
                class="px-3 py-2 font-medium"
              >
                NAME
              </th>
              <th
                scope="col"
                class="px-3 py-2 font-medium"
              >
                WORKSHOP-ID
              </th>
              <th
                scope="col"
                class="px-3 py-2 font-medium"
                title="Auf der Landingpage vorstellen, mit Beschreibung aus dem Steam Workshop"
              >
                LANDINGPAGE
              </th>
              <th
                scope="col"
                class="px-5 py-2"
              >
                <span class="sr-only">Aktion</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(c, i) in E.core"
              :key="i"
              class="border-t border-surface-300"
              data-testid="modset-core-row"
            >
              <td class="w-7 py-1 pl-5 font-mono text-[12px] text-ink-dim">
                {{ i + 1 }}
              </td>
              <td class="px-3 py-1">
                <EuInput
                  v-model="c.name"
                  size="s"
                  class="w-full"
                  aria-label="Name"
                />
              </td>
              <td class="px-3 py-1">
                <EuInput
                  v-model="c.workshopId"
                  size="s"
                  inputmode="numeric"
                  class="w-32.5 font-mono"
                  :aria-label="`Workshop-ID ${c.name}`"
                />
              </td>
              <td class="px-3 py-1 text-center">
                <EuCheck
                  :checked="!!c.featured"
                  :aria-label="`${c.name} auf der Landingpage`"
                  @change="c.featured = ($event.target as HTMLInputElement).checked"
                />
              </td>
              <td class="px-5 py-1 text-right whitespace-nowrap">
                <EuButton
                  size="icon"
                  variant="ghost"
                  class="mr-1 min-w-8"
                  :disabled="i === 0"
                  :aria-label="`${c.name} nach oben`"
                  title="Nach oben"
                  @click="move(i, -1)"
                >
                  ↑
                </EuButton>
                <EuButton
                  size="icon"
                  variant="ghost"
                  class="mr-2 min-w-8"
                  :disabled="i === E.core.length - 1"
                  :aria-label="`${c.name} nach unten`"
                  title="Nach unten"
                  @click="move(i, 1)"
                >
                  ↓
                </EuButton>
                <EuButton
                  size="icon"
                  variant="danger"
                  :aria-label="`${c.name} entfernen`"
                  @click="E.core.splice(i, 1)"
                >
                  ×
                </EuButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <form
        class="flex flex-wrap items-end gap-2 border-t border-line px-5 py-3"
        @submit.prevent="addCore"
      >
        <EuField
          label="Neuer Mod"
          size="s"
          class="flex-[1_1_220px]"
        >
          <EuInput
            v-model="fresh.name"
            size="s"
            placeholder="Name wie im Workshop"
          />
        </EuField>
        <EuField
          label="Workshop-ID"
          size="s"
        >
          <EuInput
            v-model="fresh.id"
            size="s"
            inputmode="numeric"
            class="w-37.5 font-mono"
            placeholder="z. B. 463939057"
          />
        </EuField>
        <EuField
          label="An Position (optional)"
          size="s"
        >
          <EuInput
            v-model="fresh.pos"
            size="s"
            inputmode="numeric"
            class="w-37.5 font-mono"
            :placeholder="`Ende = ${E.core.length + 1}`"
          />
        </EuField>
        <EuButton
          size="s"
          type="submit"
        >
          + Hinzufügen
        </EuButton>
      </form>
    </EuCard>

    <EuCard>
      <template #head>
        <EuLabel>CREATOR DLCS</EuLabel>
      </template>
      <template #aside>
        <EuButton
          size="s"
          @click="addDlc"
        >
          + DLC
        </EuButton>
      </template>
      <div class="overflow-x-auto">
        <table class="w-full min-w-155 border-collapse text-[13px]">
          <thead>
            <tr class="text-left font-mono text-[11px] text-ink-dim">
              <th
                scope="col"
                class="px-5 py-2 font-medium"
              >
                NAME
              </th>
              <th
                scope="col"
                class="px-3 py-2 font-medium"
              >
                STEAM-APP-ID
              </th>
              <th
                scope="col"
                class="px-3 py-2 font-medium"
              >
                COMPAT-WORKSHOP-ID
              </th>
              <th
                scope="col"
                class="px-5 py-2"
              >
                <span class="sr-only">Aktion</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(d, i) in E.dlcs"
              :key="i"
              class="border-t border-surface-300"
            >
              <td class="px-5 py-1">
                <EuInput
                  :model-value="d.name"
                  size="s"
                  class="w-full"
                  aria-label="DLC-Name"
                  @update:model-value="v => renameDlc(i, String(v ?? ''))"
                />
              </td>
              <td class="px-3 py-1">
                <EuInput
                  v-model="d.appId"
                  size="s"
                  inputmode="numeric"
                  class="w-30 font-mono"
                  :aria-label="`Steam-App-ID ${d.name}`"
                />
              </td>
              <td class="px-3 py-1">
                <EuInput
                  v-model="d.compatId"
                  size="s"
                  inputmode="numeric"
                  class="w-32.5 font-mono"
                  :aria-label="`Compat-Workshop-ID ${d.name}`"
                />
              </td>
              <td class="px-5 py-1 text-right">
                <EuButton
                  size="icon"
                  variant="danger"
                  :aria-label="`${d.name} entfernen`"
                  @click="E.dlcs.splice(i, 1)"
                >
                  ×
                </EuButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </EuCard>

    <EuCard>
      <template #head>
        <EuLabel>OPTIONALE MODS</EuLabel>
      </template>
      <template #aside>
        <EuButton
          size="s"
          @click="addGroup"
        >
          + Gruppe
        </EuButton>
      </template>
      <div class="flex flex-col px-5 pt-1.5 pb-4">
        <div
          v-for="(g, gi) in E.groups"
          :key="gi"
          class="flex flex-col gap-2.5 border-t border-line py-3.5 first:border-t-0"
          data-testid="modset-group"
        >
          <div class="flex flex-wrap items-end gap-2">
            <EuField
              label="Gruppe"
              size="s"
              class="flex-[1_1_200px]"
            >
              <EuInput
                v-model="g.name"
                size="s"
                class="font-semibold"
              />
            </EuField>
            <EuField
              label="Auswahl"
              size="s"
            >
              <EuInput
                as="select"
                size="s"
                :value="g.exactlyOne ? 'one' : 'multi'"
                @change="(e: Event) => (g.exactlyOne = (e.target as HTMLSelectElement).value === 'one')"
              >
                <option value="multi">
                  mehrere möglich
                </option>
                <option value="one">
                  nur eine (mit „Ohne“)
                </option>
              </EuInput>
            </EuField>
            <EuButton
              size="s"
              variant="danger"
              @click="E.groups.splice(gi, 1)"
            >
              Gruppe löschen
            </EuButton>
          </div>
          <div
            v-for="(o, oi) in g.options"
            :key="oi"
            class="flex flex-wrap items-center gap-2 border-l-2 border-line pl-3.5"
          >
            <EuInput
              v-model="o.name"
              size="s"
              class="flex-[1_1_200px]"
              aria-label="Mod-Name"
              placeholder="Mod-Name"
            />
            <EuInput
              v-model="o.workshopId"
              size="s"
              inputmode="numeric"
              class="w-32.5 font-mono"
              :aria-label="`Workshop-ID ${o.name}`"
              placeholder="Workshop-ID"
            />
            <EuInput
              v-model="o.description"
              size="s"
              class="flex-[2_1_240px]"
              :aria-label="`Info-Text ${o.name}`"
              placeholder="Info-Text (optional)"
            />
            <EuButton
              size="icon"
              variant="danger"
              :aria-label="`${o.name} entfernen`"
              @click="g.options.splice(oi, 1)"
            >
              ×
            </EuButton>
            <div class="flex basis-full flex-wrap items-center gap-x-4 gap-y-2 pl-0.5">
              <EuCheckLabel
                v-model="o.defaultOn"
                data-testid="modset-option-default"
              >
                Standardmäßig aktiv{{ g.exactlyOne ? ' (Vorauswahl der Gruppe)' : '' }}
              </EuCheckLabel>
              <EuCheckLabel
                :model-value="!!o.featured"
                @update:model-value="v => (o.featured = v)"
              >
                Auf der Landingpage
              </EuCheckLabel>
              <EuInput
                v-model="o.warning"
                size="s"
                class="flex-[1_1_320px]"
                :class="o.warning.trim() ? 'border-warn text-warn-text' : ''"
                :aria-label="`Warnung ${o.name}`"
                placeholder="Warnung (optional), z. B. „Nur für den Missionsbau – nicht auf dem Server laden“"
                data-testid="modset-option-warning-input"
              />
            </div>
            <span
              v-if="g.exactlyOne && o.defaultOn && g.options.filter(x => x.defaultOn).length > 1"
              class="basis-full text-[11px] text-warn-text"
            >Nur eine Auswahl möglich: Vorausgewählt ist die erste Standard-Mod der Gruppe.</span>
            <span
              v-if="!o.workshopId.trim()"
              class="basis-full text-[11px] text-warn-text"
            >Ohne Workshop-ID ist die Option für Spieler gesperrt.</span>
            <div class="flex basis-full flex-col gap-1.5 pl-4.5">
              <div
                v-for="(x, xi) in o.deps"
                :key="xi"
                class="flex flex-wrap items-center gap-2"
              >
                <span
                  aria-hidden="true"
                  class="font-mono text-[12px] text-line-control"
                >└</span>
                <EuInput
                  v-model="x.name"
                  size="s"
                  class="min-h-8 flex-[1_1_200px] text-[12px]"
                  :aria-label="`Abhängigkeit von ${o.name}`"
                  placeholder="Abhängigkeit / Compat-Mod"
                />
                <EuInput
                  v-model="x.workshopId"
                  size="s"
                  inputmode="numeric"
                  class="min-h-8 w-32.5 font-mono text-[12px]"
                  :aria-label="`Workshop-ID ${x.name}`"
                  placeholder="Workshop-ID"
                />
                <EuButton
                  size="icon"
                  variant="danger"
                  class="min-h-8 min-w-8"
                  :aria-label="`${x.name} entfernen`"
                  @click="o.deps.splice(xi, 1)"
                >
                  ×
                </EuButton>
              </div>
              <button
                type="button"
                class="min-h-8 cursor-pointer self-start rounded-sm border border-dashed border-line-strong bg-transparent px-2.5 text-[12px] text-ink-muted"
                @click="o.deps.push({ name: '', workshopId: '' })"
              >
                + Abhängigkeit / Compat
              </button>
            </div>
          </div>
          <EuButton
            size="s"
            class="self-start"
            @click="g.options.push({ name: '', workshopId: '', description: '', warning: '', defaultOn: false, deps: [] })"
          >
            + Mod in „{{ g.name }}“
          </EuButton>
        </div>
      </div>
    </EuCard>

    <div class="flex flex-wrap gap-2.5">
      <EuButton
        variant="primary"
        :disabled="busy"
        data-testid="modset-save"
        @click="save"
      >
        Modset speichern
      </EuButton>
      <EuButton
        variant="ghost"
        @click="emit('cancel')"
      >
        Abbrechen
      </EuButton>
    </div>
  </div>
</template>

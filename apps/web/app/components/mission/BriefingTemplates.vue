<script setup lang="ts">
/**
 * Briefing-Textbausteine und Phasen-Vorlagen verwalten: `global` = für alle (Recht „Slotvorlagen, Rollen & Bereiche
 * bearbeiten“), `own` = nur für einen selbst. Der Briefing-Editor zeigt beide Sätze nebeneinander.
 */
import { BRIEFING_FIELD_LABELS, BRIEFING_TEXT_FIELDS, type BriefingTemplates, type BriefingTextField } from '@eudef/domain'
import { apiError } from '~/utils/format'

const props = defineProps<{ scope: 'own' | 'global' }>()
const emit = defineEmits<{ saved: [t: BriefingTemplates] }>()
const toast = useToast()

const set = ref<BriefingTemplates | null>(null)
/** Global: im Adminpanel geändert (sonst Vorgaben aus der Demo) */
const custom = ref(false)
const saved = ref('')
const busy = ref(false)
const dirty = computed(() => !!set.value && JSON.stringify(set.value) !== saved.value)

function take(t: BriefingTemplates) {
  set.value = structuredClone(t)
  saved.value = JSON.stringify(t)
}
async function load() {
  try {
    if (props.scope === 'own') {
      const r = await $fetch<{ own: BriefingTemplates }>('/api/briefing-templates')
      take(r.own)
    }
    else {
      const r = await $fetch<{ templates: BriefingTemplates, custom: boolean }>('/api/admin/briefing-templates')
      take(r.templates)
      custom.value = r.custom
    }
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
onMounted(load)

async function save() {
  if (!set.value) return
  busy.value = true
  try {
    const url = props.scope === 'own' ? '/api/briefing-templates/own' : '/api/admin/briefing-templates'
    const r = await $fetch<{ templates: BriefingTemplates, custom?: boolean }>(url, { method: 'PUT', body: { templates: set.value } })
    take(r.templates)
    if (props.scope === 'global') custom.value = true
    toast.add({ title: props.scope === 'own' ? 'Eigene Bausteine gespeichert.' : 'Bausteine für alle gespeichert.', color: 'success' })
    emit('saved', r.templates)
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
/** Zurücksetzen löscht die Anpassungen: erst nach zweitem Klick */
const confirmReset = ref(false)
async function reset() {
  if (!confirmReset.value) {
    confirmReset.value = true
    return
  }
  confirmReset.value = false
  busy.value = true
  try {
    const r = await $fetch<{ templates: BriefingTemplates }>('/api/admin/briefing-templates', { method: 'DELETE' })
    take(r.templates)
    custom.value = false
    toast.add({ title: 'Auf die Vorgaben zurückgesetzt.', color: 'success' })
    emit('saved', r.templates)
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

/* Bausteine je Feld; Indizes beziehen sich auf die flache Liste */
const byField = computed(() => BRIEFING_TEXT_FIELDS.map(f => ({
  field: f,
  label: BRIEFING_FIELD_LABELS[f],
  items: (set.value?.blocks ?? []).map((b, i) => ({ b, i })).filter(x => x.b.field === f),
})))
function addBlock(field: BriefingTextField) {
  set.value?.blocks.push({ field, label: '', text: '' })
}
function addPhaseTemplate() {
  set.value?.phases.push({ name: '', phases: [{ name: '', trigger: '', text: '' }] })
}
const incomplete = computed(() => {
  const s = set.value
  if (!s) return 0
  return s.blocks.filter(b => !b.label.trim() || !b.text.trim()).length
    + s.phases.filter(t => !t.name.trim() || !t.phases.some(p => p.name.trim() || p.text.trim())).length
})
</script>

<template>
  <div
    class="flex flex-col gap-4"
    :data-testid="`briefing-templates-${scope}`"
  >
    <p
      v-if="!set"
      class="m-0 text-[13px] text-ink-muted"
    >
      Lädt …
    </p>
    <template v-else>
      <p class="m-0 text-[13px] text-ink-muted">
        <template v-if="scope === 'own'">
          Eigene Bausteine siehst nur du. Im Briefing stehen sie gestrichelt neben den Bausteinen für alle.
        </template>
        <template v-else>
          Diese Bausteine sehen alle, die ein Briefing schreiben.
          {{ custom ? 'Im Adminpanel angepasst.' : 'Noch die Vorgaben aus der Demo.' }}
        </template>
        Platzhalter wie [Karte] oder [Uhrzeit] sind erlaubt.
      </p>

      <EuCard>
        <template #head>
          <EuLabel>TEXTBAUSTEINE</EuLabel>
        </template>
        <div class="flex flex-col gap-5 p-4">
          <div
            v-for="g in byField"
            :key="g.field"
            :data-testid="`briefing-tpl-field-${g.field}`"
          >
            <div class="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <p class="m-0 text-[13px] font-semibold text-ink-soft">
                {{ g.label }}
              </p>
              <EuButton
                size="s"
                variant="ghost"
                @click="addBlock(g.field)"
              >
                + Baustein
              </EuButton>
            </div>
            <p
              v-if="!g.items.length"
              class="m-0 text-[13px] text-ink-dim"
            >
              Keine Bausteine.
            </p>
            <div
              v-for="x in g.items"
              :key="x.i"
              class="mb-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2"
            >
              <EuInput
                v-model="x.b.label"
                size="s"
                maxlength="60"
                placeholder="Name auf dem Knopf, z. B. Zivilisten anwesend"
                aria-label="Name des Bausteins"
              />
              <EuButton
                size="icon"
                variant="danger"
                aria-label="Baustein entfernen"
                @click="set.blocks.splice(x.i, 1)"
              >
                ×
              </EuButton>
              <EuInput
                v-model="x.b.text"
                as="textarea"
                rows="2"
                class="col-span-2"
                aria-label="Text des Bausteins"
                placeholder="Text, der beim Klick eingefügt wird"
              />
            </div>
          </div>
        </div>
      </EuCard>

      <EuCard>
        <template #head>
          <EuLabel>PHASEN-VORLAGEN</EuLabel>
        </template>
        <div class="flex flex-col gap-4 p-4">
          <p
            v-if="!set.phases.length"
            class="m-0 text-[13px] text-ink-dim"
          >
            Keine Phasen-Vorlagen.
          </p>
          <div
            v-for="(t, ti) in set.phases"
            :key="ti"
            class="flex flex-col gap-2 rounded-md border border-line p-3"
            data-testid="briefing-tpl-phase"
          >
            <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <EuInput
                v-model="t.name"
                size="s"
                maxlength="60"
                placeholder="Name der Vorlage, z. B. Angriff · 4 Phasen"
                aria-label="Name der Phasen-Vorlage"
              />
              <EuButton
                size="s"
                variant="danger"
                @click="set.phases.splice(ti, 1)"
              >
                Vorlage entfernen
              </EuButton>
            </div>
            <div
              v-for="(p, pi) in t.phases"
              :key="pi"
              class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 border-l-2 border-line pl-3"
            >
              <EuInput
                v-model="p.name"
                size="s"
                placeholder="Phase"
                :aria-label="`Phase ${pi + 1}`"
              />
              <EuInput
                v-model="p.trigger"
                size="s"
                placeholder="Auslöser"
                :aria-label="`Auslöser Phase ${pi + 1}`"
              />
              <EuButton
                size="icon"
                variant="danger"
                aria-label="Phase entfernen"
                @click="t.phases.splice(pi, 1)"
              >
                ×
              </EuButton>
              <EuInput
                v-model="p.text"
                as="textarea"
                rows="2"
                class="col-span-3"
                :aria-label="`Ablauf Phase ${pi + 1}`"
                placeholder="Was passiert in dieser Phase?"
              />
            </div>
            <span>
              <EuButton
                size="s"
                variant="ghost"
                @click="t.phases.push({ name: '', trigger: '', text: '' })"
              >
                + Phase
              </EuButton>
            </span>
          </div>
          <span>
            <EuButton
              size="s"
              @click="addPhaseTemplate"
            >
              + Phasen-Vorlage
            </EuButton>
          </span>
        </div>
      </EuCard>

      <div class="flex flex-wrap items-center gap-2">
        <EuButton
          variant="primary"
          size="s"
          :disabled="busy || !dirty"
          :data-testid="`briefing-templates-save-${scope}`"
          @click="save"
        >
          Speichern
        </EuButton>
        <EuButton
          v-if="dirty"
          variant="ghost"
          size="s"
          :disabled="busy"
          @click="set = JSON.parse(saved)"
        >
          Verwerfen
        </EuButton>
        <EuButton
          v-if="scope === 'global' && custom"
          variant="danger"
          size="s"
          :disabled="busy"
          @click="reset"
          @blur="confirmReset = false"
        >
          {{ confirmReset ? 'Wirklich zurücksetzen? Eigene Anpassungen gehen verloren.' : 'Auf Vorgaben zurücksetzen' }}
        </EuButton>
        <span
          v-if="incomplete"
          class="text-[12px] text-ink-muted"
        >
          {{ incomplete === 1 ? '1 Eintrag ist' : `${incomplete} Einträge sind` }} unvollständig und {{ incomplete === 1 ? 'wird' : 'werden' }} beim Speichern verworfen.
        </span>
      </div>
    </template>
  </div>
</template>

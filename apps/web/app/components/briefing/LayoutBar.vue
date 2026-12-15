<script setup lang="ts">
/**
 * Kopfzeile des Briefing-Baukastens (WUN-62): Aufbau-Vorlage wählen und übernehmen (ersetzt die Bausteine nach Rückfrage)
 * oder den aktuellen Aufbau als eigene Vorlage sichern (nur Aufbau, keine Texte).
 */
import { BUILTIN_LAYOUT_INFO, BUILTIN_LAYOUTS, type BriefingBlock, type BriefingLayout, DEFAULT_LAYOUT_BY_TYPE, type EventType, layoutBlocks } from '@eudef/domain'

const blocks = defineModel<BriefingBlock[]>({ required: true })
const props = defineProps<{
  layouts: { global: BriefingLayout[], own: BriefingLayout[], defaults: Partial<Record<EventType, string>> }
  eventType?: EventType | null
}>()
const emit = defineEmits<{ saveLayout: [name: string], applied: [] }>()

const defaultLayout = computed(() => (props.eventType ? props.layouts.defaults[props.eventType] ?? DEFAULT_LAYOUT_BY_TYPE[props.eventType] : 'opord'))
const layoutKey = ref(defaultLayout.value)
const info = computed(() => BUILTIN_LAYOUT_INFO[layoutKey.value as keyof typeof BUILTIN_LAYOUT_INFO])
const confirm = ref(false)
function apply() {
  if (blocks.value.length && !confirm.value) {
    confirm.value = true
    return
  }
  blocks.value = layoutBlocks(layoutKey.value, props.layouts)
  confirm.value = false
  emit('applied')
}
const saveName = ref<string | null>(null)
function save() {
  const name = saveName.value?.trim()
  if (!name) return
  emit('saveLayout', name)
  saveName.value = null
}
</script>

<template>
  <div
    class="flex flex-col gap-2"
    data-testid="builder-layout-bar"
  >
    <div class="flex flex-wrap items-center gap-2">
      <EuInput
        v-model="layoutKey"
        as="select"
        size="s"
        class="w-auto min-w-56 max-w-full"
        aria-label="Aufbau-Vorlage"
        :title="info?.desc"
        data-testid="builder-layout"
        @change="confirm = false"
      >
        <optgroup label="Eingebaut">
          <option
            v-for="k in BUILTIN_LAYOUTS"
            :key="k"
            :value="k"
          >
            {{ BUILTIN_LAYOUT_INFO[k].name }}{{ k === defaultLayout ? ' (Standard)' : '' }}
          </option>
        </optgroup>
        <optgroup
          v-if="layouts.global.length"
          label="Für alle"
        >
          <option
            v-for="l in layouts.global"
            :key="l.name"
            :value="`global:${l.name}`"
          >
            {{ l.name }}{{ `global:${l.name}` === defaultLayout ? ' (Standard)' : '' }}
          </option>
        </optgroup>
        <optgroup
          v-if="layouts.own.length"
          label="Meine"
        >
          <option
            v-for="l in layouts.own"
            :key="l.name"
            :value="`own:${l.name}`"
          >
            {{ l.name }}
          </option>
        </optgroup>
      </EuInput>
      <EuButton
        size="s"
        :variant="confirm ? 'danger' : 'secondary'"
        data-testid="builder-layout-apply"
        @click="apply"
      >
        {{ confirm ? 'Ja, ersetzen' : 'Vorlage übernehmen' }}
      </EuButton>
      <EuButton
        v-if="confirm"
        size="s"
        variant="ghost"
        @click="confirm = false"
      >
        Abbrechen
      </EuButton>
      <template v-else-if="saveName === null">
        <EuButton
          size="s"
          variant="ghost"
          :disabled="!blocks.length"
          data-testid="builder-layout-save"
          @click="saveName = ''"
        >
          Als eigene Vorlage sichern
        </EuButton>
      </template>
      <template v-else>
        <EuInput
          v-model="saveName"
          size="s"
          class="w-56 max-w-full"
          maxlength="60"
          placeholder="Name der Vorlage"
          aria-label="Name der eigenen Aufbau-Vorlage"
          title="Gesichert wird nur der Aufbau, keine Texte."
          @keydown.enter.prevent="save"
        />
        <EuButton
          size="s"
          variant="accent"
          :disabled="!saveName.trim()"
          @click="save"
        >
          Sichern
        </EuButton>
        <EuButton
          size="s"
          variant="ghost"
          @click="saveName = null"
        >
          Abbrechen
        </EuButton>
      </template>
    </div>
    <p
      v-if="confirm"
      class="m-0 text-[12px] text-warn-text"
      role="alert"
    >
      „{{ info?.name ?? layoutKey.replace(/^(global|own):/, '') }}“ ersetzt alle {{ blocks.length }} Bausteine, eingetragene Texte gehen verloren.
    </p>
    <p
      v-else-if="saveName !== null"
      class="m-0 text-[12px] text-ink-muted"
    >
      Gesichert wird nur der Aufbau, keine Texte.
    </p>
  </div>
</template>

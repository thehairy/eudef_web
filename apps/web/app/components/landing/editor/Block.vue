<script setup lang="ts">
/*
 * Reiter eines Bausteins im Landingpage-Editor (06.10): Inhalt (Felder + Liste), Layout (Varianten, Hintergrund)
 * und Sichtbarkeit (Zielgruppe, Zeitraum, Menüeintrag). Ändert den übergebenen Baustein direkt (reaktiv).
 */
import { emptyItem, LANDING_AUDIENCES, LANDING_MENU_MAX, landingFields, landingSpec, type LandingBlock } from '@eudef/domain'

const props = defineProps<{ block: LandingBlock }>()
const b = computed(() => props.block)
const spec = computed(() => landingSpec(b.value.type))
const fields = computed(() => landingFields(b.value))
const list = computed(() => spec.value.list)

type Tab = 'inhalt' | 'layout' | 'sicht'
const tab = ref<Tab>('inhalt')
const tabs = computed(() => [
  { key: 'inhalt' as const, label: 'Inhalt' },
  { key: 'layout' as const, label: 'Layout' },
  ...(spec.value.fixed ? [] : [{ key: 'sicht' as const, label: 'Sichtbarkeit' }]),
])

function addItem() {
  if (list.value && b.value.items.length < list.value.max) b.value.items.push(emptyItem(list.value))
}
function moveItem(i: number, d: -1 | 1) {
  const j = i + d
  if (j < 0 || j >= b.value.items.length) return
  const [it] = b.value.items.splice(i, 1)
  b.value.items.splice(j, 0, it!)
}
</script>

<template>
  <div class="border-t border-line">
    <EuTabs
      v-model="tab"
      :items="tabs"
      label="Baustein bearbeiten"
      testid-prefix="landing-tab-"
      :presence="false"
      class="px-3"
    />
    <div class="flex flex-col gap-4 px-4 py-4">
      <!-- Inhalt -->
      <template v-if="tab === 'inhalt'">
        <EuNotice
          v-if="spec.live"
          variant="info"
        >
          {{ spec.live }}
        </EuNotice>
        <LandingEditorField
          v-for="fs in fields"
          :key="fs.key"
          v-model="b.f[fs.key]!"
          :spec="fs"
          :testid="`landing-field-${fs.key}`"
        />
        <div
          v-if="list"
          class="flex flex-col gap-3"
        >
          <div class="flex items-baseline justify-between">
            <EuLabel>{{ list.label.toUpperCase() }} · {{ b.items.length }} / {{ list.max }}</EuLabel>
            <span
              v-if="b.items.length < list.min"
              class="text-[12px] text-danger-text"
            >mindestens {{ list.min }}</span>
          </div>
          <div
            v-for="(it, i) in b.items"
            :key="i"
            class="flex flex-col gap-3 rounded-md border border-line bg-bg px-3 py-3"
            :data-testid="`landing-item-${i}`"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono text-[11px] text-ink-dim">{{ list.add.toUpperCase() }} {{ i + 1 }}</span>
              <span class="flex gap-1">
                <EuButton
                  size="s"
                  variant="ghost"
                  :disabled="i === 0"
                  :aria-label="`${list.add} ${i + 1} nach oben`"
                  @click="moveItem(i, -1)"
                >↑</EuButton>
                <EuButton
                  size="s"
                  variant="ghost"
                  :disabled="i === b.items.length - 1"
                  :aria-label="`${list.add} ${i + 1} nach unten`"
                  @click="moveItem(i, 1)"
                >↓</EuButton>
                <EuButton
                  size="s"
                  variant="danger"
                  :disabled="b.items.length <= list.min"
                  :aria-label="`${list.add} ${i + 1} entfernen`"
                  @click="b.items.splice(i, 1)"
                ><EuGlyph name="x" /></EuButton>
              </span>
            </div>
            <LandingEditorField
              v-for="fs in list.fields"
              :key="fs.key"
              v-model="it[fs.key]!"
              :spec="fs"
              :testid="`landing-item-${i}-${fs.key}`"
            />
          </div>
          <EuButton
            size="s"
            :disabled="b.items.length >= list.max"
            data-testid="landing-item-add"
            @click="addItem"
          >
            + {{ list.add }}
          </EuButton>
        </div>
      </template>

      <!-- Layout -->
      <template v-else-if="tab === 'layout'">
        <div
          role="radiogroup"
          aria-label="Layout-Variante"
          class="grid gap-2 sm:grid-cols-3"
        >
          <button
            v-for="va in spec.variants"
            :key="va.key"
            type="button"
            role="radio"
            :aria-checked="b.variant === va.key"
            class="cursor-pointer rounded-md border border-line-control bg-bg px-3 py-2.5 text-left text-ink aria-checked:border-accent aria-checked:bg-accent-soft"
            :data-testid="`landing-variant-${va.key}`"
            @click="b.variant = va.key"
          >
            <span class="block text-[13px] font-semibold">{{ va.label }}</span>
            <span
              v-if="va.desc"
              class="block text-[12px] text-ink-muted"
            >{{ va.desc }}</span>
          </button>
        </div>
        <EuField
          v-if="!spec.fixed"
          label="Hintergrund"
          size="s"
        >
          <EuInput
            v-model="b.bg"
            as="select"
            size="s"
          >
            <option value="std">
              Standard
            </option>
            <option value="alt">
              Abgesetzt (helleres Band)
            </option>
          </EuInput>
        </EuField>
        <p class="m-0 text-[12px] text-ink-dim">
          Farben, Schriften und Abstände kommen fest aus dem Design-System.
        </p>
      </template>

      <!-- Sichtbarkeit -->
      <template v-else>
        <EuField
          label="Wer sieht den Baustein?"
          size="s"
        >
          <EuInput
            v-model="b.aud"
            as="select"
            size="s"
            data-testid="landing-aud"
          >
            <option
              v-for="a in LANDING_AUDIENCES"
              :key="a.key"
              :value="a.key"
            >
              {{ a.label }}
            </option>
          </EuInput>
        </EuField>
        <div class="grid gap-3 sm:grid-cols-2">
          <EuField
            label="Sichtbar ab"
            size="s"
            hint="Leer = sofort"
          >
            <EuInput
              v-model="b.from"
              type="date"
              size="s"
            />
          </EuField>
          <EuField
            label="Sichtbar bis (einschließlich)"
            size="s"
            hint="Leer = unbegrenzt"
          >
            <EuInput
              v-model="b.to"
              type="date"
              size="s"
            />
          </EuField>
        </div>
        <EuField
          label="Eintrag im Menü der Kopfzeile"
          size="s"
          :hint="`Leer = nicht im Menü. Sprungmarke #${b.id}.`"
        >
          <EuInput
            v-model="b.menu"
            size="s"
            :maxlength="LANDING_MENU_MAX"
            data-testid="landing-menu"
          />
        </EuField>
      </template>
    </div>
  </div>
</template>

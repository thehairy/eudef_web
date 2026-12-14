<script setup lang="ts">
/**
 * Reiter „Sichtbarkeit“ eines Bausteins (WUN-62): Wer, Ab wann, nur Teams, auch Gäste.
 * Der Server filtert; Zeus und Missionsleitung sehen immer alles, verborgene Bausteine mit Markierung.
 */
import {
  BLOCK_VIS_FROM, BLOCK_VIS_FROM_LABEL, BLOCK_VIS_WHO, BLOCK_VIS_WHO_LABEL, type BlockVis, blockVis, type BriefingBlock, guestAllowed, normalizeBlockVis,
} from '@eudef/domain'

const block = defineModel<BriefingBlock>({ required: true })
defineProps<{ teams: { key: string, name: string }[] }>()

const vis = computed(() => blockVis(block.value))
function set(patch: Partial<BlockVis>) {
  const next = normalizeBlockVis({ ...vis.value, ...patch }, block.value.t)
  const { vis: _old, ...rest } = block.value
  block.value = next ? { ...rest, vis: next } : rest
}
function toggleTeam(key: string, on: boolean) {
  const t = vis.value.teams.filter(x => x !== key)
  set({ teams: on ? [...t, key] : t })
}

const WHO_HINT: Record<string, string> = {
  alle: 'Jedes Mitglied',
  teilnehmer: 'Mit Ja/Später gemeldet oder im Slot',
  fuehrung: 'Führungsgruppe, Team- und Truppführer',
  zeus: 'Nur Zeus und Missionsleitung',
}
const FROM_HINT: Record<string, string> = { sofort: 'Ab Veröffentlichung', up1: 'Ab dem 1. Update', up2: 'Ab dem 2. Update', beginn: 'Ab Missionsbeginn' }
</script>

<template>
  <div
    class="flex flex-col gap-4"
    data-testid="vis-edit"
  >
    <div>
      <EuLabel>Wer sieht den Baustein?</EuLabel>
      <div
        class="mt-1.5 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2"
        role="radiogroup"
        aria-label="Wer sieht den Baustein"
      >
        <button
          v-for="k in BLOCK_VIS_WHO"
          :key="k"
          type="button"
          role="radio"
          :aria-checked="vis.who === k"
          class="flex cursor-pointer flex-col gap-0.5 rounded-md border border-line-control bg-bg px-3 py-2 text-left text-ink aria-checked:border-accent aria-checked:bg-accent-soft"
          :data-testid="`vis-who-${k}`"
          @click="set({ who: k })"
        >
          <strong class="text-[13px]">{{ BLOCK_VIS_WHO_LABEL[k] }}</strong>
          <span class="text-[12px] text-ink-muted">{{ WHO_HINT[k] }}</span>
        </button>
      </div>
    </div>
    <div>
      <EuLabel>Ab wann?</EuLabel>
      <div
        class="mt-1.5 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2"
        role="radiogroup"
        aria-label="Ab wann sichtbar"
      >
        <button
          v-for="k in BLOCK_VIS_FROM"
          :key="k"
          type="button"
          role="radio"
          :aria-checked="vis.from === k"
          class="flex cursor-pointer flex-col gap-0.5 rounded-md border border-line-control bg-bg px-3 py-2 text-left text-ink aria-checked:border-accent aria-checked:bg-accent-soft"
          :data-testid="`vis-from-${k}`"
          @click="set({ from: k })"
        >
          <strong class="text-[13px]">{{ BLOCK_VIS_FROM_LABEL[k] }}</strong>
          <span class="text-[12px] text-ink-muted">{{ FROM_HINT[k] }}</span>
        </button>
      </div>
    </div>
    <div v-if="teams.length">
      <EuLabel>Nur für Teams</EuLabel>
      <p class="m-0 mt-0.5 text-[12px] text-ink-muted">
        Keins gewählt = alle Teams. Die Führungsgruppe sieht Bausteine aller Teams.
      </p>
      <div class="mt-1.5 flex flex-wrap gap-x-5 gap-y-2">
        <EuCheckLabel
          v-for="t in teams"
          :key="t.key"
          :model-value="vis.teams.includes(t.key)"
          :data-testid="`vis-team-${t.key}`"
          @update:model-value="toggleTeam(t.key, $event)"
        >
          {{ t.name }}
        </EuCheckLabel>
      </div>
    </div>
    <div>
      <EuCheckLabel
        :model-value="vis.gast"
        :disabled="!guestAllowed(block.t) || vis.who !== 'alle' || vis.teams.length > 0"
        data-testid="vis-guest"
        @update:model-value="set({ gast: $event })"
      >
        Auch in der Gastansicht zeigen
      </EuCheckLabel>
      <p class="m-0 mt-1 text-[12px] text-ink-muted">
        {{ guestAllowed(block.t)
          ? 'Nur bei „Alle“ ohne Team-Auswahl. Gäste sehen nur den Text.'
          : 'Dieser Baustein zeigt Daten der Mission (Namen, Funk, Bilder) und geht nie an Gäste.' }}
      </p>
    </div>
    <EuNotice variant="plain">
      Zeus und Missionsleitung sehen immer alles. Verborgene Bausteine sind für sie markiert.
    </EuNotice>
  </div>
</template>

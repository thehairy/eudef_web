<script setup lang="ts">
/**
 * Bibliothek des Briefing-Baukastens (WUN-62): Seitenleiste links mit Suche, Zähler und Gruppen.
 * Jede Karte zeigt Name und Beschreibung; Bausteine, die es nur einmal gibt und die schon drin sind, sind ausgegraut.
 */
import { BLOCK_GROUPS, BLOCK_SPECS, type BlockGroup, BRIEFING_BLOCK_MAX, BRIEFING_BLOCK_TYPES, type BriefingBlock, type BriefingBlockType } from '@eudef/domain'

const props = defineProps<{
  blocks: BriefingBlock[]
  /** Ein Baustein ist aufgeklappt: Neue kommen darunter */
  hasOpen?: boolean
}>()
const emit = defineEmits<{ add: [t: BriefingBlockType] }>()

/** „Weiterführendes“ gehört zu Further Reading (WUN-60) und erscheint nur mit dessen Schalter */
const readingOn = useFeature('briefing.reading')
const q = ref('')
const present = computed(() => new Set(props.blocks.map(b => b.t)))
const full = computed(() => props.blocks.length >= BRIEFING_BLOCK_MAX)
const used = (t: BriefingBlockType) => !!BLOCK_SPECS[t].once && present.value.has(t)
const groups = computed(() => {
  const s = q.value.trim().toLowerCase()
  return (Object.keys(BLOCK_GROUPS) as BlockGroup[]).map(g => ({
    key: g,
    label: BLOCK_GROUPS[g],
    types: BRIEFING_BLOCK_TYPES.filter(t => BLOCK_SPECS[t].group === g && (t !== 'lesen' || readingOn.value)
      && (!s || `${BLOCK_SPECS[t].name} ${BLOCK_SPECS[t].desc}`.toLowerCase().includes(s))),
  })).filter(g => g.types.length)
})
</script>

<template>
  <EuCard data-testid="builder-library">
    <template #head>
      <EuLabel>BIBLIOTHEK</EuLabel>
    </template>
    <template #aside>
      <span
        class="font-mono text-[11px] tracking-[0.08em]"
        :class="full ? 'text-danger-text' : 'text-ink-muted'"
        data-testid="builder-count"
      >{{ blocks.length }} / {{ BRIEFING_BLOCK_MAX }}</span>
    </template>
    <!-- Einspaltig (schmaler Assistent, Handy) als Scrollbereich, damit die Bausteine nicht weit nach unten rutschen -->
    <div class="flex flex-col gap-1.5 p-3 @max-[639px]:max-h-96 @max-[639px]:overflow-y-auto">
      <EuInput
        v-model="q"
        size="s"
        type="search"
        placeholder="Baustein suchen …"
        aria-label="Baustein suchen"
        data-testid="builder-search"
      />
      <p class="m-0 text-[12px] leading-snug text-ink-muted">
        Neue Bausteine kommen {{ hasOpen ? 'unter den geöffneten' : 'ans Ende' }}.
      </p>
      <p
        v-if="!groups.length"
        class="m-0 py-2 text-[12px] text-ink-muted"
      >
        Kein Baustein passt zu „{{ q }}“.
      </p>
      <template
        v-for="g in groups"
        :key="g.key"
      >
        <EuLabel
          as="p"
          class="m-0 mt-1.5"
        >
          {{ g.label.toUpperCase() }}
        </EuLabel>
        <button
          v-for="t in g.types"
          :key="t"
          type="button"
          class="flex cursor-pointer flex-col gap-0.5 rounded-md border border-line-control bg-bg px-2.5 py-1.5 text-left text-ink hover:border-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line-control"
          :disabled="full || used(t)"
          :data-testid="`builder-add-${t}`"
          @click="emit('add', t)"
        >
          <span class="flex flex-wrap items-baseline gap-x-1.5 text-[13px] font-semibold">
            + {{ BLOCK_SPECS[t].name }}
            <span
              v-if="BLOCK_SPECS[t].live"
              class="font-mono text-[9.5px] tracking-[0.08em] text-accent-text"
            >LIVE</span>
          </span>
          <span class="text-[11.5px] leading-snug text-ink-muted">{{ used(t) ? 'schon im Briefing' : BLOCK_SPECS[t].desc }}</span>
        </button>
      </template>
    </div>
  </EuCard>
</template>

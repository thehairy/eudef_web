<script setup lang="ts">
/**
 * Funkzettel für den eigenen Slot: Rufname, Funkrolle und je Gerät das Netz mit Frequenz bzw. Block/Kanal.
 * Wer in zwei Netzen ist, trägt zwei Geräte (ACRE: ein aktiver Kanal je Gerät).
 */
import type { RadioCard } from '@eudef/domain'

const props = defineProps<{ card: RadioCard, canEdit?: boolean }>()
const emit = defineEmits<{ edit: [] }>()
const toast = useToast()
const text = computed(() => [
  `${props.card.call} (${props.card.roleLabel})`,
  ...props.card.entries.map((e, i) => `Gerät ${i + 1}: ${e.device || '?'} · ${e.net} · ${e.display || 'offen'}`),
  ...(props.card.reportsTo ? [`Meldet an: ${props.card.reportsTo}`] : []),
  ...props.card.squads.map(e => `Trupp ${e.net}: ${e.display || 'offen'}`),
].join('\n'))
async function copy() {
  try {
    await navigator.clipboard.writeText(text.value)
    toast.add({ title: 'Funkzettel kopiert.', color: 'success' })
  }
  catch {
    toast.add({ title: 'Kopieren ging nicht. Bitte von Hand markieren.', color: 'error' })
  }
}
</script>

<template>
  <EuCard
    label="DEIN FUNKZETTEL"
    data-testid="radio-card"
  >
    <div class="flex flex-col gap-2.5 px-4 py-3">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <span><span class="text-[12px] text-ink-muted">Rufname</span> <strong class="font-display text-[18px] uppercase">{{ card.call }}</strong></span>
        <span class="font-mono text-[11px] text-ink-muted">{{ card.roleLabel }}</span>
      </div>
      <div
        v-for="(e, i) in card.entries"
        :key="i"
        class="flex flex-col rounded-sm border border-line bg-bg px-3 py-2"
        data-testid="radio-card-entry"
      >
        <span class="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim">Gerät {{ i + 1 }} · {{ e.device || 'kein Gerät' }}</span>
        <span class="flex flex-wrap items-baseline justify-between gap-2">
          <span class="text-[13px]">{{ e.net }}</span>
          <strong class="font-mono text-[15px]">{{ e.display || 'offen' }}</strong>
        </span>
      </div>
      <p
        v-if="!card.entries.length"
        class="m-0 text-[13px] text-ink-muted"
      >
        Für deinen Slot ist noch kein Netz eingetragen.
      </p>
      <div
        v-if="card.squads.length"
        class="flex flex-col gap-1 border-t border-line pt-2.5"
        data-testid="radio-card-squads"
      >
        <EuLabel>DEINE TRUPPS</EuLabel>
        <span
          v-for="(e, i) in card.squads"
          :key="i"
          class="flex flex-wrap items-baseline justify-between gap-2 text-[13px]"
          data-testid="radio-card-squad"
        >
          <span>{{ e.net }} <span class="font-mono text-[11px] text-ink-dim">{{ e.device }}</span></span>
          <strong class="font-mono text-[14px]">{{ e.display || 'offen' }}</strong>
        </span>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span
          v-if="card.reportsTo"
          class="text-[12px] text-ink-muted"
        >Meldet an: <strong class="text-ink">{{ card.reportsTo }}</strong></span>
        <EuButton
          v-if="canEdit"
          size="s"
          class="ml-auto"
          data-testid="radio-card-edit"
          @click="emit('edit')"
        >
          Funk anpassen
        </EuButton>
        <EuButton
          size="s"
          variant="ghost"
          :class="canEdit ? '' : 'ml-auto'"
          @click="copy"
        >
          Kopieren
        </EuButton>
      </div>
    </div>
  </EuCard>
</template>

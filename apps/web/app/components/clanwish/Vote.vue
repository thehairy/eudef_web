<script setup lang="ts">
/*
 * Wunschwand: +1-Knopf. `col` = Kasten mit Pfeil über der Zahl (Liste, Pinnwand), `row` = schmal nebeneinander
 * (Dashboard), `big` = groß in der Detail-Schublade. Eigene, zusammengeführte und ausgeblendete Wünsche: gesperrt.
 * Der Klick öffnet nie den Wunsch (stopPropagation), damit +1 auch direkt aus Liste und Pinnwand geht.
 */
import { apiError } from '~/utils/format'

const props = withDefaults(defineProps<{ wish: { id: number, votes: number, voted: boolean, mine: boolean, status: string, hidden?: boolean }, size?: 'col' | 'row' | 'big' }>(), { size: 'col' })
const emit = defineEmits<{ changed: [] }>()

const toast = useToast()
const busy = ref(false)
const locked = computed(() => props.wish.mine || props.wish.status === 'merged' || !!props.wish.hidden)

async function vote() {
  if (busy.value || locked.value) return
  busy.value = true
  try {
    await $fetch(`/api/clan-wishes/${props.wish.id}`, { method: 'POST', body: { action: 'vote', on: !props.wish.voted } })
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const SIZE = {
  col: 'min-h-13 min-w-12 flex-col px-1.5',
  row: 'min-h-8 gap-1.5 px-2.5',
  big: 'h-18 w-16 flex-col',
} as const
const NUM = { col: 'text-[17px]', row: 'text-[14px]', big: 'text-[24px]' } as const
</script>

<template>
  <button
    type="button"
    class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md border border-line-strong bg-bg text-ink-muted hover:border-accent hover:text-accent-text disabled:cursor-default disabled:opacity-55 disabled:hover:border-line-strong disabled:hover:text-ink-muted aria-pressed:border-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
    :class="SIZE[size]"
    :aria-pressed="wish.voted"
    :disabled="locked || busy"
    :title="wish.mine ? 'Eigene Wünsche kannst du nicht unterstützen' : wish.voted ? '+1 zurücknehmen' : 'Unterstützen'"
    :aria-label="`+1, bisher ${wish.votes}`"
    data-testid="clanwish-vote"
    @click.stop="vote"
  >
    <EuGlyph
      name="chevron-up"
      class="text-[12px]"
    />
    <span
      class="font-display leading-none font-bold"
      :class="[NUM[size], wish.voted ? 'text-accent-text' : 'text-ink']"
      data-testid="clanwish-votes"
    >{{ wish.votes }}</span>
  </button>
</template>

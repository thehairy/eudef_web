<script setup lang="ts">
/** Fußzeile einer seitenweisen Liste: „1–10 von 24“ (bei Suche „· gefiltert aus N“) und ‹ 1 2 3 › */
const props = defineProps<{ page: number, pages: number, from: number, count: number, per: number, total: number, filtered: boolean }>()
const emit = defineEmits<{ go: [page: number] }>()
const range = computed(() => (props.count ? `${props.from + 1}–${Math.min(props.from + props.per, props.count)} von ${props.count}` : `0 von ${props.total}`))
</script>

<template>
  <div
    class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5"
    data-testid="list-pager"
  >
    <span class="font-mono text-[11.5px] whitespace-nowrap text-ink-muted">{{ range }}{{ filtered ? ` · gefiltert aus ${total}` : '' }}</span>
    <span
      v-if="pages > 1"
      class="flex flex-wrap gap-1"
    >
      <EuButton
        size="s"
        class="min-w-9"
        aria-label="Vorige Seite"
        :disabled="page <= 1"
        @click="emit('go', page - 1)"
      >‹</EuButton>
      <EuButton
        v-for="n in pages"
        :key="n"
        size="s"
        class="min-w-9"
        :aria-pressed="n === page"
        :aria-label="`Seite ${n}`"
        @click="emit('go', n)"
      >{{ n }}</EuButton>
      <EuButton
        size="s"
        class="min-w-9"
        aria-label="Nächste Seite"
        :disabled="page >= pages"
        @click="emit('go', page + 1)"
      >›</EuButton>
    </span>
  </div>
</template>

<script setup lang="ts">
/**
 * Bewertung mit 1–5 Sternen (Feedbackbogen). Hover zeigt die Wertung vorab, die Pfeiltasten wechseln den Wert.
 * Jeder Stern trägt `${testid}-${n}`, der gewählte aria-pressed.
 */
const props = defineProps<{ modelValue: number | null, label: string, testid: string }>()
const emit = defineEmits<{ 'update:modelValue': [number] }>()
const WORDS = ['schlecht', 'mäßig', 'okay', 'gut', 'sehr gut'] as const
const hover = ref<number | null>(null)
const shown = computed(() => hover.value ?? props.modelValue ?? 0)
function key(e: KeyboardEvent) {
  const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
  if (!d) return
  e.preventDefault()
  emit('update:modelValue', Math.max(1, Math.min(5, (props.modelValue ?? 0) + d)))
}
</script>

<template>
  <span class="inline-flex items-center gap-3">
    <span
      class="inline-flex"
      role="group"
      :aria-label="label"
      @mouseleave="hover = null"
      @keydown="key"
    >
      <button
        v-for="n in 5"
        :key="n"
        type="button"
        class="cursor-pointer border-0 bg-transparent p-0.5 leading-none transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-accent"
        :class="n <= shown ? (n > (modelValue ?? 0) ? 'text-warn-text/60' : 'text-warn-text') : 'text-line-strong'"
        :aria-pressed="modelValue === n"
        :aria-label="`${n} von 5 (${WORDS[n - 1]})`"
        :title="WORDS[n - 1]"
        :data-testid="`${testid}-${n}`"
        @mouseenter="hover = n"
        @focus="hover = n"
        @blur="hover = null"
        @click="emit('update:modelValue', n)"
      >
        <svg
          viewBox="0 0 24 24"
          class="size-7"
          aria-hidden="true"
        >
          <path
            d="M12 2.8l2.83 5.73 6.32.92-4.57 4.46 1.08 6.3L12 17.24l-5.66 2.97 1.08-6.3-4.57-4.46 6.32-.92z"
            :fill="n <= shown ? 'currentColor' : 'none'"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linejoin="round"
          />
        </svg>
      </button>
    </span>
    <span
      class="min-w-[4.5em] text-[13px]"
      :class="hover != null || modelValue != null ? 'text-ink-muted' : 'text-ink-dim'"
    >{{ shown ? WORDS[shown - 1] : '–' }}</span>
  </span>
</template>

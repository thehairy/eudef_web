<script setup lang="ts">
/** Schublade rechts für den Kalender (Eintrag, Formular, Sperrtag); Escape oder Klick daneben schließt */
defineProps<{ eyebrow: string, title: string }>()
const emit = defineEmits<{ close: [] }>()
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex justify-end bg-[rgba(5,6,8,0.6)]"
    @click.self="emit('close')"
  >
    <aside
      class="flex h-full w-[min(540px,100vw)] flex-col overflow-y-auto border-l border-line-strong bg-surface-200 shadow-[-20px_0_60px_rgba(0,0,0,0.4)]"
      role="dialog"
      :aria-label="title"
      data-testid="cal-drawer"
    >
      <header class="flex items-start justify-between gap-3 border-b border-line px-5.5 py-4.5">
        <div>
          <div class="font-mono text-[11px] tracking-[0.12em] text-ink-dim uppercase">
            {{ eyebrow }}
          </div>
          <h3
            class="m-0 mt-1 font-display text-[24px] leading-[1.15] font-bold uppercase"
            data-testid="cal-drawer-title"
          >
            {{ title }}
          </h3>
        </div>
        <EuButton
          size="s"
          aria-label="Schließen"
          @click="emit('close')"
        >
          <EuGlyph name="x" />
        </EuButton>
      </header>
      <div class="flex flex-1 flex-col gap-3.5 px-5.5 py-4.5">
        <slot />
      </div>
      <footer
        v-if="$slots.foot"
        class="flex flex-wrap gap-2 border-t border-line bg-surface-100 px-5.5 py-3.5"
      >
        <slot name="foot" />
      </footer>
    </aside>
  </div>
</template>

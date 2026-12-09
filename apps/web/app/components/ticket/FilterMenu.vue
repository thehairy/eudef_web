<script setup lang="ts" generic="T extends string | number">
/*
 * Filter-Knopf mit Ausklappliste (09 Tickets › Kopfzeile): Mehrfachauswahl per Haken; Zahl im Knopf = gewählte Werte.
 * Schließt bei Klick daneben oder Escape. Leere Auswahl = Filter aus.
 */
const model = defineModel<T[]>({ required: true })
defineProps<{ label: string, options: readonly { value: T, label: string }[], testid?: string }>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
function toggle(v: T) {
  model.value = model.value.includes(v) ? model.value.filter(x => x !== v) : [...model.value, v]
}
function onDoc(e: Event) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (open.value && e.key === 'Escape') {
    e.stopPropagation()
    open.value = false
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', onDoc, true)
  document.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDoc, true)
  document.removeEventListener('keydown', onKey, true)
})
</script>

<template>
  <div
    ref="root"
    class="relative"
  >
    <EuButton
      size="s"
      :aria-expanded="open"
      :aria-pressed="model.length > 0"
      :data-testid="testid"
      @click="open = !open"
    >
      {{ label }}<span
        v-if="model.length"
        class="ml-1 rounded-full bg-accent px-1.5 font-mono text-[11px] text-on-accent"
      >{{ model.length }}</span> <span class="text-ink-dim">▾</span>
    </EuButton>
    <div
      v-if="open"
      class="absolute top-full left-0 z-30 mt-1 flex max-h-80 min-w-52 flex-col overflow-y-auto rounded-md border border-line-control bg-surface-200 p-1 shadow-lg"
      role="menu"
      :data-testid="testid ? `${testid}-menu` : undefined"
    >
      <p
        v-if="!options.length"
        class="m-0 px-2 py-1.5 text-[12px] text-ink-dim"
      >
        Nichts zur Auswahl.
      </p>
      <label
        v-for="o in options"
        :key="String(o.value)"
        class="flex cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 text-[13px] text-ink-soft hover:bg-surface-300"
        role="menuitemcheckbox"
        :aria-checked="model.includes(o.value)"
      >
        <EuCheck
          class="size-4"
          :checked="model.includes(o.value)"
          @change="toggle(o.value)"
        />
        {{ o.label }}
      </label>
      <button
        v-if="model.length"
        type="button"
        class="mt-1 border-t border-line px-2 py-1.5 text-left text-[12px] text-ink-muted hover:text-ink"
        @click="model = []; open = false"
      >
        Auswahl aufheben
      </button>
    </div>
  </div>
</template>

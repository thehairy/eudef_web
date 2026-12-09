<script setup lang="ts">
/** Arten an/aus (WUN · BUG · FED) für Felder und Presets; `long` zeigt den Namen der Art mit */
import { WISH_KINDS } from '@eudef/domain'
import { WISH_KIND_LABEL, WISH_KIND_PREFIX, type WishKind, wishKeyClass } from '~/utils/wishes'

const model = defineModel<WishKind[]>({ required: true })
defineProps<{ long?: boolean, label?: string }>()
function toggle(k: WishKind) {
  // Reihenfolge wie WISH_KINDS, damit der Vergleich „geändert?“ nicht an der Reihenfolge hängt
  model.value = WISH_KINDS.filter(x => (x === k ? !model.value.includes(k) : model.value.includes(x)))
}
</script>

<template>
  <span
    class="inline-flex flex-wrap gap-1"
    role="group"
    :aria-label="label ?? 'Arten'"
  >
    <button
      v-for="k in WISH_KINDS"
      :key="k"
      type="button"
      class="cursor-pointer rounded-xs border px-1.5 py-0.5 font-mono text-[11px]"
      :class="model.includes(k) ? ['border-current', wishKeyClass(k)] : 'border-line-strong text-ink-dim'"
      :aria-pressed="model.includes(k)"
      :title="WISH_KIND_LABEL[k]"
      @click="toggle(k)"
    >
      {{ WISH_KIND_PREFIX[k] }}<template v-if="long">
        {{ WISH_KIND_LABEL[k] }}
      </template>
    </button>
  </span>
</template>

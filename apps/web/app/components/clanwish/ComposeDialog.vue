<script setup lang="ts">
/*
 * Wunschwand: „Neuer Wunsch“ als Dialog (Kopf-Knopf „Wunsch“, Pinnwand, Dashboard-Karte). Inhalt = ClanwishCompose.
 */
import type { ClanWishTopic } from '@eudef/domain'

defineProps<{ topics: readonly ClanWishTopic[], anonymous: boolean, left?: number | null }>()
const emit = defineEmits<{ close: [], created: [id: number] }>()

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/60 px-4 py-[9vh]"
      @click.self="emit('close')"
    >
      <div
        class="w-[min(600px,100%)] rounded-md border border-line-strong bg-surface-200 shadow-[0_30px_60px_rgba(0,0,0,0.5)]"
        role="dialog"
        aria-modal="true"
        aria-label="Neuer Wunsch"
        data-testid="clanwish-compose-dialog"
      >
        <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 class="m-0 font-display text-[20px] font-bold uppercase">
            Neuer Wunsch
          </h2>
          <EuButton
            size="icon"
            variant="ghost"
            aria-label="Schließen"
            @click="emit('close')"
          >
            <EuGlyph name="x" />
          </EuButton>
        </div>
        <div class="px-5 py-4">
          <ClanwishCompose
            :topics="topics"
            :anonymous="anonymous"
            :left="left"
            autofocus
            @created="emit('created', $event)"
          />
        </div>
      </div>
    </div>
  </Teleport>
</template>

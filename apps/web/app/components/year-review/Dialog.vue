<script setup lang="ts">
/*
 * Jahresrückblick als Pop-up über dem Dashboard (Entscheidung thehairy 07.12.2026: keine eigene Seite). Auf dem
 * Handy nimmt es den ganzen Bildschirm ein. Sind beide Designs freigegeben, schaltet das Mitglied oben um; die
 * Wahl merkt sich der Browser.
 */
import { YEAR_REVIEW_DESIGN_LABEL, type YearReviewDesign } from '@eudef/domain'
import type { YearReviewPayload } from '~/types/year-review'

const props = defineProps<{ payload: YearReviewPayload }>()
const open = defineModel<boolean>('open', { default: false })

const KEY = 'eudef.yearReview.design'
const design = ref<YearReviewDesign>(props.payload.defaultDesign)
onMounted(() => {
  try {
    const saved = localStorage.getItem(KEY) as YearReviewDesign | null
    if (saved && props.payload.designs.includes(saved)) design.value = saved
  }
  catch { /* ohne Speicher bleibt der Standard */ }
})
function pick(d: YearReviewDesign) {
  design.value = d
  try {
    localStorage.setItem(KEY, d)
  }
  catch { /* egal */ }
}
watch(() => props.payload.defaultDesign, (d) => {
  if (!props.payload.designs.includes(design.value)) design.value = d
})

const closeBtn = ref<HTMLButtonElement | null>(null)
const close = () => (open.value = false)
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}
watch(open, async (v) => {
  if (!import.meta.client) return
  document.documentElement.style.overflow = v ? 'hidden' : ''
  if (v) {
    window.addEventListener('keydown', onKey)
    await nextTick()
    closeBtn.value?.focus()
  }
  else window.removeEventListener('keydown', onKey)
}, { immediate: true })
onBeforeUnmount(() => {
  if (!import.meta.client) return
  document.documentElement.style.overflow = ''
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="yr-ov"
      :class="`yr-ov--${design}`"
      role="dialog"
      aria-modal="true"
      :aria-label="`Dein Jahr ${payload.review.year} bei EUDEF`"
      data-testid="year-review"
      @click.self="close"
    >
      <div
        v-if="payload.designs.length > 1"
        class="yr-switch"
        role="group"
        aria-label="Design"
      >
        <button
          v-for="d in payload.designs"
          :key="d"
          type="button"
          :aria-pressed="design === d"
          :data-testid="`year-review-design-${d}`"
          @click="pick(d)"
        >
          {{ YEAR_REVIEW_DESIGN_LABEL[d] }}
        </button>
      </div>
      <YearReviewAkte
        v-if="design === 'akte'"
        :review="payload.review"
        @close="close"
      >
        <template #close>
          <button
            ref="closeBtn"
            type="button"
            class="yr-x"
            aria-label="Schließen"
            data-testid="year-review-close"
            @click="close"
          >
            ×
          </button>
        </template>
      </YearReviewAkte>
      <YearReviewAbspann
        v-else
        :review="payload.review"
        @close="close"
      >
        <template #close>
          <button
            ref="closeBtn"
            type="button"
            class="yr-x"
            aria-label="Schließen"
            data-testid="year-review-close"
            @click="close"
          >
            ×
          </button>
        </template>
      </YearReviewAbspann>
    </div>
  </Teleport>
</template>

<style>
.yr-ov{position:fixed;inset:0;z-index:200;display:flex;justify-content:center;align-items:center;padding:52px 16px 20px;box-sizing:border-box;background:rgba(6,6,8,.84);backdrop-filter:blur(3px)}
.yr-switch{position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:3;display:flex;gap:4px;padding:3px;border-radius:999px;background:rgba(20,22,28,.9);border:1px solid rgba(255,255,255,.18)}
.yr-switch button{font:600 12px Inter,sans-serif;color:#d9d4c7;background:transparent;border:0;border-radius:999px;min-height:30px;padding:0 14px;cursor:pointer}
.yr-switch button[aria-pressed=true]{background:#efe6cf;color:#1a1610}
.yr-x{position:absolute;right:8px;top:6px;z-index:6;width:44px;height:44px;border:0;background:transparent;color:inherit;font:400 30px/1 Inter,sans-serif;cursor:pointer}
@media (max-width:640px){
  .yr-ov{padding:0;align-items:stretch}
  .yr-switch{top:auto;bottom:8px}
}
</style>

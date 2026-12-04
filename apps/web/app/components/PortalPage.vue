<script setup lang="ts">
/*
 * Seitenkopf und Inhaltsbereich wie in der Demo: „EUDEF / PFAD“, Titel in Rajdhani, rechts der Countdown
 * zum nächsten Einsatz (Missionen kommen in Phase 5, bis dahin „–“).
 */
const props = defineProps<{ title: string, crumb?: string }>()
const crumb = computed(() => (props.crumb ?? props.title).toUpperCase())
</script>

<template>
  <div class="pt-divider">
    <div
      class="pt-wrap pt-center g-12"
      style="padding: 18px 32px; box-sizing: border-box; max-width: 2560px; margin: 0 auto; justify-content: space-between"
    >
      <div>
        <p class="pt-label c-dim m-0">
          EUDEF / {{ crumb }}
        </p>
        <h1
          class="pt-display"
          style="margin: 2px 0 0; font-size: 32px; line-height: 1.1"
        >
          {{ title }}
        </h1>
      </div>
      <div class="eu-mono c-muted t-12 pt-flex pt-center g-10">
        <span>Nächster Einsatz in</span>
        <span style="color: var(--accent-text); font-weight: 500">–</span>
      </div>
    </div>
  </div>
  <div style="padding: 28px 32px 64px; box-sizing: border-box; width: 100%; max-width: 2560px; margin: 0 auto">
    <slot />
  </div>
</template>

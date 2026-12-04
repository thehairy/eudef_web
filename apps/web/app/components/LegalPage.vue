<script setup lang="ts">
defineProps<{ title: string, eyebrow: string }>()
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <SiteHeader />
    <main class="mx-auto w-full max-w-[80ch] flex-1 px-4 py-12 sm:px-8">
      <p class="type-label text-accent-text">
        {{ eyebrow }}
      </p>
      <h1 class="mt-1 type-heading-xl uppercase">
        {{ title }}
      </h1>
      <div class="legal mt-8 flex flex-col gap-4 type-body text-ink-soft">
        <slot />
      </div>
    </main>
    <SiteFooter />
  </div>
</template>

<style scoped>
.legal :deep(h2) {
  margin-top: 1.5rem;
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--ink);
}

.legal :deep(ul) {
  list-style: disc;
  padding-left: 1.25rem;
}

.legal :deep(.placeholder) {
  color: var(--warn-text);
}
</style>

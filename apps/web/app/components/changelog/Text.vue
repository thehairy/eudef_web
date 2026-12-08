<script setup lang="ts">
/** Text eines Changelog-Punkts mit **fett**, *kursiv* und Links (Portal-Seiten im Portal, sonst neuer Tab) */
import { parseChangelogInline } from '@eudef/domain'

const props = defineProps<{ text: string }>()
const tokens = computed(() => parseChangelogInline(props.text))
</script>

<template>
  <span>
    <template
      v-for="(t, i) in tokens"
      :key="i"
    >
      <strong
        v-if="t.kind === 'bold'"
        class="font-semibold text-ink"
      >{{ t.text }}</strong>
      <em v-else-if="t.kind === 'italic'">{{ t.text }}</em>
      <NuxtLink
        v-else-if="t.kind === 'link' && t.href.startsWith('/')"
        :to="t.href"
        class="text-accent-text hover:underline"
      >{{ t.text }}</NuxtLink>
      <a
        v-else-if="t.kind === 'link'"
        :href="t.href"
        target="_blank"
        rel="noopener"
        class="text-accent-text hover:underline"
      >{{ t.text }} <EuGlyph name="external" /></a>
      <template v-else>{{ t.text }}</template>
    </template>
  </span>
</template>

<script setup lang="ts">
/** Art eines Changelog-Punkts als farbiges Kästchen (Neu, Verbessert, Behoben, Entfällt) */
import type { ChangelogType } from '@eudef/domain'
import { CHANGELOG_TYPE_CLASS, changelogTypeLabel } from '~/utils/changelog'

defineProps<{ type: ChangelogType }>()
</script>

<template>
  <span
    class="inline-flex min-w-[84px] items-center justify-center rounded-xs px-1.75 py-1 font-mono text-[10px] leading-none font-semibold tracking-[0.08em] uppercase"
    :class="CHANGELOG_TYPE_CLASS[type]"
  >{{ changelogTypeLabel(type) }}</span>
</template>

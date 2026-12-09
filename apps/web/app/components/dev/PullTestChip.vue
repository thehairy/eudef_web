<script setup lang="ts">
/** 03 GitHub: Chip mit dem neuesten Testvermerk eines PRs; Kommentar, Person und Zeit im Tooltip */
import { PULL_VERDICT_LABEL, type PullVerdict } from '@eudef/domain'
import { fmtWhen } from '~/utils/format'

const props = defineProps<{ test: { verdict: PullVerdict, outdated: boolean, by: string | null, at: string, comment: string } }>()
const tip = computed(() => {
  const t = props.test
  const head = `${PULL_VERDICT_LABEL[t.verdict]} von ${t.by ?? 'Unbekannt'}, ${fmtWhen(t.at)}${t.outdated ? ' (seitdem neue Commits)' : ''}`
  return t.comment ? `${head}\n${t.comment}` : head
})
</script>

<template>
  <EuChip
    :variant="test.outdated ? 'dim' : test.verdict === 'tested' ? 'ok' : 'danger'"
    size="s"
    :title="tip"
    :data-testid="`github-test-${test.verdict}`"
  >
    {{ PULL_VERDICT_LABEL[test.verdict] }}{{ test.outdated ? ' · älter' : '' }}
  </EuChip>
</template>

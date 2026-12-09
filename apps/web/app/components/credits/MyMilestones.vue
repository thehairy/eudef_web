<script setup lang="ts">
import { creditRuleKind, formatCredits } from '@eudef/domain'

/*
 * 08.1 Meine Bibliothek › Meilensteine: aktive Meilenstein-Regeln mit dem eigenen Fortschritt zur nächsten Stufe und
 * was schon ausgezahlt wurde. Leer, solange die Quelle „Meilensteine“ aus ist.
 */
const { data } = await useFetch('/api/credits/milestones')
const { summary: sum } = useCredits()
const unit = (k: string) => creditRuleKind(k)?.unit ?? ''
const label = (k: string) => creditRuleKind(k)?.label ?? k
const num = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
</script>

<template>
  <EuCard>
    <p
      v-if="!data?.length"
      class="m-0 p-5 text-[14px] text-ink-muted"
      data-testid="my-milestones-empty"
    >
      Gerade gibt es keine Meilensteine, die {{ sum?.currency ?? 'Credits' }} bringen.
    </p>
    <ul
      v-else
      class="m-0 flex list-none flex-col p-0"
    >
      <li
        v-for="m in data"
        :key="m.id"
        class="flex flex-col gap-2 border-t border-line px-5 py-4 first:border-t-0"
        data-testid="my-milestone"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div class="font-semibold">
              {{ m.name }}
              <EuChip
                v-if="m.done"
                variant="ok"
                class="ml-1"
              >
                erreicht
              </EuChip>
            </div>
            <div class="text-[13px] text-ink-muted">
              {{ m.text }}
            </div>
          </div>
          <span
            v-if="m.paid"
            class="font-mono text-[13px] text-accent-text tabular-nums"
          >bisher +{{ formatCredits(m.paid) }}</span>
        </div>
        <EuProgress
          v-if="!m.done"
          :percent="m.pct"
          :label="m.repeat ? 'Bis zur nächsten Stufe' : 'Fortschritt'"
          :value="`${m.pct} %`"
        />
        <ul
          v-if="m.missing.length"
          class="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-ink-muted"
        >
          <li
            v-for="(x, i) in m.missing"
            :key="i"
          >
            <template v-if="x.kind === 'milestone'">
              {{ label(x.kind) }}: noch offen
            </template>
            <template v-else>
              {{ label(x.kind) }}: {{ num(x.actual) }} / {{ num(x.target) }} {{ unit(x.kind) }}
            </template>
          </li>
        </ul>
      </li>
    </ul>
  </EuCard>
</template>

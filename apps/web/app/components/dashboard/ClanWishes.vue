<script setup lang="ts">
/*
 * Dashboard-Karte der Wunschwand (WUN-51): „Wunsch droppen“ als kompakte Eingabe (eine Zeile, Thema und Optionen beim
 * Hineinklicken) und darunter „Gerade gewünscht“, die meistunterstützten offenen Wünsche mit +1 direkt hier.
 */
import { apiError } from '~/utils/format'
import { clanWishVariant } from '~/utils/clan-wishes'

const { data, refresh } = useFetch('/api/clan-wishes/top', { key: 'dash-clan-wishes', server: false })
const toast = useToast()
const busy = ref<number | null>(null)

async function vote(id: number, on: boolean) {
  if (busy.value) return
  busy.value = id
  try {
    await $fetch(`/api/clan-wishes/${id}`, { method: 'POST', body: { action: 'vote', on } })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
</script>

<template>
  <EuCard
    v-if="data"
    aria-label="Wunschwand"
    class="flex flex-col gap-3 px-5 pt-3 pb-3.5"
    data-testid="dash-clanwish"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <EuLabel class="text-ink-muted">
        WUNSCH DROPPEN
      </EuLabel>
      <NuxtLink
        to="/portal/wunschwand"
        class="font-mono text-[11px] tracking-[0.08em] text-accent-text no-underline"
      >{{ data.open }} OFFEN · WUNSCHWAND <EuGlyph name="arrow-right" /></NuxtLink>
    </div>
    <ClanwishCompose
      compact
      :topics="data.topics"
      :anonymous="data.anonymous"
      :left="data.left"
      @created="refresh()"
    />
    <template v-if="data.wishes.length">
      <EuLabel class="mt-1 text-ink-dim">
        GERADE GEWÜNSCHT
      </EuLabel>
      <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
        <li
          v-for="w in data.wishes"
          :key="w.id"
          class="flex items-center gap-3 rounded-md border border-line bg-bg px-2.5 py-2"
          data-testid="dash-clanwish-item"
        >
          <button
            type="button"
            class="flex min-h-9 min-w-12 cursor-pointer flex-col items-center justify-center rounded-md border border-line-strong bg-transparent px-2 font-mono text-[12px] font-medium text-ink-muted hover:border-accent aria-pressed:border-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent-text disabled:cursor-default disabled:opacity-60"
            :aria-pressed="w.voted"
            :disabled="w.mine || busy === w.id"
            :title="w.mine ? 'Eigener Wunsch' : (w.voted ? '+1 zurücknehmen' : 'Wunsch unterstützen')"
            data-testid="dash-clanwish-vote"
            @click="vote(w.id, !w.voted)"
          >
            <EuGlyph name="chevron-up" />
            <span>{{ w.votes }}</span>
          </button>
          <NuxtLink
            :to="`/portal/wunschwand#wunsch-${w.id}`"
            class="min-w-0 flex-1 truncate text-[14px] text-ink no-underline hover:text-accent-text"
          >{{ w.text }}</NuxtLink>
          <EuChip
            v-if="w.status !== 'new'"
            size="s"
            :variant="clanWishVariant(w.status)"
          >
            {{ w.statusLabel }}
          </EuChip>
        </li>
      </ul>
    </template>
  </EuCard>
</template>

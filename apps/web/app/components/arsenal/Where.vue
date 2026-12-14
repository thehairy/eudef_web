<script setup lang="ts">
/*
 * Arsenal, neue Struktur: „Wo steckt dieses Item?“ – ein Klassenname (oder Teil davon) in Waffenklassen, Itemklassen
 * und Arsenal auf einen Blick, mit Klasse, Stufe und Zuordnung.
 */
import { apiError } from '~/utils/format'

const props = defineProps<{ stageNames: string[] }>()

interface Hit { kind: 'weapons' | 'items' | 'loadouts', id: number, name: string, group: string, stufe: number | null, zuordnung: string[] | null, beschreibung: string | null }
const KIND: Record<Hit['kind'], string> = { weapons: 'Waffenklassen', items: 'Itemklassen', loadouts: 'Arsenal' }

const search = ref('')
const term = ref('')
let debounce: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(debounce)
  debounce = setTimeout(() => (term.value = v.trim()), 300)
})
const query = computed(() => ({ q: term.value }))
/* Unter zwei Zeichen antwortet der Server sofort leer, ohne die Arma-DB zu fragen */
const { data, error, status } = await useFetch<{ hits: Hit[], more: boolean }>('/api/admin/arsenal/where', { query, watch: [query] })
const groups = computed(() => (['weapons', 'items', 'loadouts'] as const).map(k => ({ kind: k, hits: (data.value?.hits ?? []).filter(h => h.kind === k) })))
const stage = (n: number | null) => (n === null ? '' : `Stufe ${n} · ${props.stageNames[n] ?? n}`)
</script>

<template>
  <EuCard data-testid="arsenal-where">
    <div class="flex flex-wrap items-center gap-3 px-5 py-3">
      <EuLabel class="shrink-0">
        WO STECKT DIESES ITEM?
      </EuLabel>
      <EuInput
        v-model="search"
        type="search"
        size="s"
        class="min-w-60 flex-1 font-mono"
        placeholder="Klassenname oder Teil davon, z. B. arifle_MX"
        aria-label="Wo steckt dieses Item?"
        data-testid="arsenal-where-input"
      />
    </div>
    <div
      v-if="term.length >= 2"
      class="border-t border-line px-5 py-3 text-[13px]"
      :class="status === 'pending' ? 'opacity-60' : ''"
      data-testid="arsenal-where-result"
    >
      <p
        v-if="error"
        class="m-0 text-danger-text"
      >
        {{ apiError(error).message }}
      </p>
      <p
        v-else-if="data && !data.hits.length"
        class="m-0 text-ink-muted"
      >
        Nirgends gefunden.
      </p>
      <div
        v-else-if="data"
        class="grid gap-4 md:grid-cols-3"
      >
        <div
          v-for="g in groups"
          :key="g.kind"
        >
          <EuLabel class="mb-1.5 block">
            {{ KIND[g.kind].toUpperCase() }} · {{ g.hits.length }}
          </EuLabel>
          <p
            v-if="!g.hits.length"
            class="m-0 text-ink-dim"
          >
            –
          </p>
          <ul class="m-0 flex list-none flex-col gap-1 p-0">
            <li
              v-for="h in g.hits"
              :key="h.id"
              class="rounded-sm border border-line bg-surface-200 px-2.5 py-1.5"
              data-testid="arsenal-where-hit"
            >
              <span class="font-mono text-[12px] break-all text-ink">{{ h.name }}</span>
              <span class="mt-0.5 flex flex-wrap items-center gap-1 text-[12px] text-ink-muted">
                <span class="rounded-sm border border-line-strong px-1.5 py-px font-mono text-[11px] text-ink-soft">{{ h.group || '–' }}</span>
                <span v-if="h.stufe !== null">{{ stage(h.stufe) }}</span>
                <span
                  v-for="z in h.zuordnung ?? []"
                  :key="z"
                  class="rounded-sm border border-accent bg-accent-soft px-1.5 py-px font-mono text-[11px] text-accent-text"
                >{{ z }}</span>
              </span>
            </li>
          </ul>
        </div>
      </div>
      <p
        v-if="data?.more"
        class="m-0 mt-2 text-[12px] text-ink-muted"
      >
        Mehr als 50 Treffer in einer Tabelle; genauer suchen.
      </p>
    </div>
  </EuCard>
</template>

<script setup lang="ts">
/*
 * Mitgliederliste (MG-01, MG-02): nach Rang sortiert (macht der Server), Suche, Statusfilter mit Zahlen.
 * `orgUnitId` filtert auf eine OE (03.2, MG-16).
 */
import { countByFilter, matchesFilter, MEMBER_FILTERS, type MemberFilter, type MemberStatus } from '@eudef/domain'
import { fmtDay } from '~/utils/format'

export interface MemberRowView {
  id: number
  callsign: string
  rank: { name: string, abbr: string, insignia: string | null, group: string, groupColor: string } | null
  career: string | null
  posts: string[]
  orgUnit: { id: number, short: string, color: string } | null
  status: MemberStatus
  lastActiveOn: string | null
}

const props = defineProps<{ rows: MemberRowView[], orgUnitId?: number | null }>()

const filter = ref<MemberFilter>('all')
const query = ref('')

const scoped = computed(() => (props.orgUnitId ? props.rows.filter(r => r.orgUnit?.id === props.orgUnitId) : props.rows))
const counts = computed(() => countByFilter(scoped.value.map(r => r.status)))
const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  return scoped.value.filter(r => matchesFilter(r.status, filter.value)
    && (!q || [r.callsign, r.rank?.name, r.career, ...r.posts, r.orgUnit?.short].some(v => v?.toLowerCase().includes(q))))
})
</script>

<template>
  <section
    class="eu-card"
    data-testid="member-table"
  >
    <div class="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
      <div
        class="flex flex-wrap gap-1"
        role="group"
        aria-label="Filter"
      >
        <button
          v-for="f in MEMBER_FILTERS"
          :key="f.key"
          type="button"
          class="type-body-s rounded-md border px-3 py-1.5"
          :class="filter === f.key ? 'border-line-strong bg-surface-300 text-ink' : 'border-transparent text-ink-soft hover:bg-surface-300'"
          :aria-pressed="filter === f.key"
          :data-testid="`filter-${f.key}`"
          @click="filter = f.key"
        >
          {{ f.label }} <span class="type-data text-ink-dim">{{ counts[f.key] }}</span>
        </button>
      </div>
      <input
        v-model="query"
        type="search"
        placeholder="Suchen …"
        aria-label="Mitglieder suchen"
        class="eu-control ml-auto w-full max-w-[280px]"
        data-testid="member-search"
      >
    </div>
    <div class="overflow-x-auto">
      <table class="eu-table">
        <thead>
          <tr>
            <th>Callsign</th>
            <th>Rang</th>
            <th>Laufbahn</th>
            <th>Dienstposten</th>
            <th>OE / Bereich</th>
            <th>Status</th>
            <th>Zuletzt aktiv</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in shown"
            :key="r.id"
            class="hover:bg-surface-300"
            data-testid="member-row"
          >
            <td>
              <NuxtLink
                :to="`/portal/mitglieder/${r.id}`"
                class="font-semibold text-ink hover:text-accent-text"
              >
                {{ r.callsign }}
              </NuxtLink>
            </td>
            <td><RankTag :rank="r.rank" /></td>
            <td class="text-ink-soft">
              {{ r.career ?? '–' }}
            </td>
            <td class="text-ink-soft">
              {{ r.posts.join(', ') || '–' }}
            </td>
            <td><OeTag :unit="r.orgUnit" /></td>
            <td><StatusTag :status="r.status" /></td>
            <td class="type-data text-ink-muted">
              {{ fmtDay(r.lastActiveOn) }}
            </td>
          </tr>
          <tr v-if="!shown.length">
            <td
              colspan="7"
              class="py-8 text-center text-ink-dim"
            >
              Keine Mitglieder für diese Auswahl.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

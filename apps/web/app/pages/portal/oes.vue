<script setup lang="ts">
/*
 * 03.2 Organisationseinheiten (MG-15, MG-16): Kacheln mit Leitung, Stärke, Aktiven und Band „Anteil Aktiver“.
 * Ein Klick auf eine Kachel filtert die Mitgliederliste darunter.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Organisationseinheiten · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const [{ data: units }, { data: members }] = await Promise.all([useFetch('/api/org/units'), useFetch('/api/members')])
const selected = computed<number | null>(() => (route.query.oe ? Number(route.query.oe) : null))
function select(id: number) {
  router.replace({ query: selected.value === id ? {} : { oe: id } })
}
const current = computed(() => units.value?.find(u => u.id === selected.value) ?? null)
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader
      no="03.2 · ORGANISATIONSEINHEITEN"
      title="Organisationseinheiten"
      lead="Leitung einer OE ist der Dienstposten „Leiter … OE“ bzw. „Leiter Reserve“."
    />

    <div class="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
      <button
        v-for="u in units"
        :key="u.id"
        type="button"
        class="eu-card flex flex-col gap-3 p-4 text-left hover:bg-surface-300"
        :class="selected === u.id && 'border-line-strong bg-surface-300'"
        :aria-pressed="selected === u.id"
        data-testid="oe-tile"
        @click="select(u.id)"
      >
        <span class="flex items-center gap-2">
          <span
            class="inline-block h-5 w-1.5 rounded-xs"
            :style="{ background: u.color }"
          />
          <span class="type-heading-s uppercase">{{ u.short }}</span>
        </span>
        <span class="type-body-s text-ink-muted">
          {{ u.kind === 'unassigned' ? 'Ohne Leitung' : u.lead.length ? `Leitung: ${u.lead.map(l => l.callsign).join(', ')}` : 'Leitung vakant' }}
        </span>
        <span class="flex gap-6">
          <span>
            <span class="type-numeral-l">{{ u.strength }}</span>
            <span class="type-caption block text-ink-dim">Stärke</span>
          </span>
          <span>
            <span class="type-numeral-l text-ok-text">{{ u.active }}</span>
            <span class="type-caption block text-ink-dim">Aktiv</span>
          </span>
        </span>
        <span
          class="block h-1.5 w-full overflow-hidden rounded-xs bg-surface-100"
          role="img"
          :aria-label="`Anteil Aktiver ${Math.round(u.share * 100)} %`"
        >
          <span
            class="block h-full"
            :style="{ width: `${Math.round(u.share * 100)}%`, background: u.color }"
          />
        </span>
      </button>
    </div>

    <p
      v-if="current"
      class="type-body-s text-ink-muted"
    >
      Gefiltert auf <span class="text-ink">{{ current.name }}</span> ·
      <button
        type="button"
        class="text-accent-text underline"
        @click="select(current.id)"
      >
        Filter aufheben
      </button>
    </p>
    <MemberTable
      v-if="members"
      :rows="members.rows"
      :org-unit-id="selected"
    />
  </div>
</template>

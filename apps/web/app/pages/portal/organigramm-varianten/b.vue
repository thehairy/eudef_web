<script setup lang="ts">
/*
 * Mockup Variante B „Baum mit Aufklappen“: Führung oben, darunter alle Abteilungen als kompakte Kacheln
 * in einer Reihe an einer Sammelschiene (passen nicht alle hin, wird die Reihe seitlich gewischt/gescrollt).
 * Klick auf eine Kachel klappt ihren Teilbaum darunter auf: Leitung, dann die Bereiche als Spalten.
 */
definePageMeta({ layout: 'portal' })
const route = useRoute()
const { command, departments, total } = await useOrgTree()
const picked = ref<number | null>(route.query.d ? Number(route.query.d) : departments.value[0]?.id ?? null)
const open = computed(() => departments.value.find(d => d.id === picked.value) ?? null)
const lead = (d: { lead: { holders: { callsign: string }[] }[] }) => d.lead[0]?.holders[0]?.callsign ?? null
const pct = (t: { filled: number, target: number }) => (t.target ? Math.round(t.filled / Math.max(t.target, 1) * 100) : 100)
const groups = computed(() => {
  const d = open.value
  if (!d) return []
  if (d.oe) return d.units.map(u => ({ key: `u${u.id}`, name: u.name, color: u.color, sub: `${u.strength} Mitglieder`, posts: u.post ? [u.post] : [], to: `/portal/oes?oe=${u.id}` }))
  const g = d.branches.map(b => ({ key: b.key, name: b.name, color: null, sub: '', posts: b.posts, to: null }))
  return d.loose.length ? [{ key: 'loose', name: 'Direkt unterstellt', color: null, sub: '', posts: d.loose, to: null }, ...g] : g
})
/* Kachel hängt mit einem Stich an der Schiene; die Schiene läuft über Kachel und halbe Lücke (gap-3), an den Enden nur bis zur Mitte */
const hang = 'relative flex-none snap-start before:absolute before:left-1/2 before:-top-4 before:h-4 before:border-l before:border-line-strong after:absolute after:-left-1.5 after:-right-1.5 after:-top-4 after:border-t after:border-line-strong first:after:left-1/2 last:after:right-1/2'
</script>

<template>
  <PortalPage title="Organigramm · Variante B">
    <div class="flex flex-col gap-4.5">
      <p class="m-0 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim">
        Baum mit Aufklappen · <span class="text-ink">{{ total.filled }}</span> besetzt · <span class="text-[#80D8F8]">{{ total.open }}</span> vakant
      </p>
      <section class="@container rounded-md border border-line bg-surface-200 p-4 sm:p-6">
        <OrgCommandCard
          v-if="command"
          v-bind="command"
          class="mx-auto max-w-[920px]"
        />
        <div
          class="mx-auto h-4 w-px bg-line-strong"
          aria-hidden="true"
        />
        <ul class="m-0 flex w-full list-none snap-x gap-3 overflow-x-auto p-0 pb-3 pt-4 [justify-content:safe_center] [scrollbar-width:thin]">
          <li
            v-for="d in departments"
            :key="d.id"
            :class="hang"
          >
            <button
              type="button"
              class="flex h-full w-44 cursor-pointer flex-col gap-2 rounded-md border bg-surface-100 p-3 text-left font-sans text-ink transition-colors hover:border-line-control"
              :class="picked === d.id ? 'border-accent ring-1 ring-accent' : 'border-line'"
              :aria-expanded="picked === d.id"
              @click="picked = picked === d.id ? null : d.id"
            >
              <span class="flex items-center gap-2.5">
                <OrgSymbol :kind="d.oe ? 'inf' : 'adm'" />
                <span class="min-w-0">
                  <span class="block font-mono text-[11px] tracking-[0.06em] text-ink-muted">{{ d.code }}</span>
                  <span
                    class="block text-[13.5px] font-semibold leading-tight hyphens-auto [overflow-wrap:anywhere]"
                    lang="de"
                  >{{ d.name }}</span>
                </span>
              </span>
              <span class="mt-auto block text-[12px] text-ink-soft">
                <template v-if="d.oe">{{ d.units.length }} OEs</template>
                <template v-else>{{ lead(d) ?? 'Leitung vakant' }}</template>
              </span>
              <span class="flex items-center gap-2">
                <span class="h-1 flex-1 rounded-[2px] bg-line"><span
                  class="block h-1 rounded-[2px] bg-accent"
                  :style="{ width: `${pct(d.tally)}%` }"
                /></span>
                <span class="font-mono text-[10.5px] text-ink-dim">{{ d.tally.filled }}/{{ d.tally.target }}</span>
              </span>
            </button>
          </li>
        </ul>

        <div
          v-if="open"
          class="mt-5 rounded-md border border-accent/60 bg-surface-100"
        >
          <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h3 class="m-0 text-[15px] font-semibold">
              <span class="mr-1.5 font-mono text-[12px] text-ink-muted">{{ open.code }}</span>{{ open.name }}
            </h3>
            <EuButton
              size="s"
              variant="ghost"
              @click="picked = null"
            >
              Zuklappen
            </EuButton>
          </header>
          <div class="p-4">
            <div
              v-if="open.lead.length"
              class="mx-auto grid max-w-[640px] grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4 rounded-md border border-line-strong p-3"
            >
              <OrgPost
                v-for="p in open.lead"
                :key="p.key"
                v-bind="p"
              />
            </div>
            <div
              v-if="open.lead.length && groups.length"
              class="mx-auto h-4 w-px bg-line-strong"
            />
            <ul class="m-0 flex w-full list-none snap-x gap-3 overflow-x-auto p-0 pb-3 pt-4 [justify-content:safe_center] [scrollbar-width:thin]">
              <li
                v-for="g in groups"
                :key="g.key"
                :class="hang"
              >
                <div
                  class="flex h-full w-64 flex-col gap-3 rounded-md border border-line bg-surface-200 p-3"
                  :class="g.color && 'border-t-[3px]'"
                  :style="g.color ? { borderTopColor: g.color } : undefined"
                >
                  <div class="flex items-baseline justify-between gap-2">
                    <NuxtLink
                      v-if="g.to"
                      :to="g.to"
                      class="text-[13.5px] font-semibold text-ink no-underline hover:underline"
                    >{{ g.name }}</NuxtLink>
                    <span
                      v-else
                      class="text-[13.5px] font-semibold"
                    >{{ g.name }}</span>
                    <span class="font-mono text-[10.5px] text-ink-dim">{{ g.sub }}</span>
                  </div>
                  <OrgPost
                    v-for="p in g.posts"
                    :key="p.key"
                    v-bind="p"
                  />
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  </PortalPage>
</template>

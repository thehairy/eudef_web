<script setup lang="ts">
/*
 * Mockup Variante C „Gliederung“: ein eingerückter Baum wie im Datei-Explorer. Jede Zeile: Name, Leitung,
 * Besetzung als Balken; Abteilungen und Bereiche klappen auf (<details>). Suche nach Posten oder Rufnamen
 * klappt alle Treffer auf. Wächst nur nach unten, egal wie viele Bereiche dazukommen.
 */
import type { OrgPostView } from '~/composables/useOrgTree'

definePageMeta({ layout: 'portal' })
const route = useRoute()
const { command, departments, total } = await useOrgTree()
const q = ref(String(route.query.q ?? ''))
const all = ref(route.query.all === '1')
const needle = computed(() => q.value.trim().toLowerCase())
const hit = (p: OrgPostView) => !needle.value || p.title.toLowerCase().includes(needle.value) || p.holders.some(h => h.callsign.toLowerCase().includes(needle.value))
const posts = (ps: OrgPostView[]) => ps.filter(hit)
const rows = computed(() => departments.value.map((d) => {
  const groups = d.oe
    ? d.units.map(u => ({ key: `u${u.id}`, name: u.name, color: u.color, to: `/portal/oes?oe=${u.id}`, meta: `${u.strength} Mitgl.`, posts: posts(u.post ? [u.post] : []) }))
    : d.branches.map(b => ({ key: b.key, name: b.name, color: null, to: null, meta: '', posts: posts(b.posts) }))
  const loose = posts([...d.lead, ...d.loose])
  const shown = !needle.value || loose.length || groups.some(g => g.posts.length) || d.name.toLowerCase().includes(needle.value)
  return { d, loose, groups: groups.filter(g => !needle.value || g.posts.length || g.name.toLowerCase().includes(needle.value)), shown }
}).filter(r => r.shown))
const isOpen = computed(() => all.value || !!needle.value)
const pct = (t: { filled: number, target: number }) => (t.target ? Math.round(t.filled / t.target * 100) : 100)
const lead = (d: { lead: OrgPostView[] }) => d.lead[0]?.holders[0] ?? null

const rail = 'relative pl-5 before:absolute before:left-2 before:top-5 before:w-2.5 before:border-t before:border-line-strong after:absolute after:left-2 after:top-0 after:bottom-0 after:border-l after:border-line-strong last:after:bottom-auto last:after:h-5'
const summary = 'flex min-h-10 cursor-pointer list-none items-center gap-3 rounded-sm px-2 py-1.5 hover:bg-surface-300 [&::-webkit-details-marker]:hidden'
</script>

<template>
  <PortalPage title="Organigramm · Variante C">
    <div class="flex flex-col gap-4.5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="m-0 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim">
          Gliederung · <span class="text-ink">{{ total.filled }}</span> besetzt · <span class="text-[#80D8F8]">{{ total.open }}</span> vakant
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <EuInput
            v-model="q"
            size="s"
            placeholder="Posten oder Rufname suchen"
            class="w-64 max-w-full"
            aria-label="Posten oder Rufname suchen"
          />
          <EuButton
            size="s"
            :aria-pressed="all"
            @click="all = !all"
          >
            {{ all ? 'Alle zuklappen' : 'Alle aufklappen' }}
          </EuButton>
        </div>
      </div>
      <section class="@container rounded-md border border-line bg-surface-200 p-3 sm:p-5">
        <div
          v-if="command"
          class="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line px-2 pb-4 pt-3"
        >
          <span class="flex items-center gap-3">
            <OrgSymbol
              kind="inf"
              :echelon="command.echelon"
            />
            <span class="font-display text-[22px] font-bold uppercase leading-none">{{ command.name }}</span>
          </span>
          <div class="grid flex-1 grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-x-5 gap-y-3">
            <OrgPost
              v-for="p in command.posts"
              :key="p.key"
              v-bind="p"
            />
          </div>
        </div>
        <ul class="m-0 list-none p-0 pl-4 pt-2">
          <li
            v-for="r in rows"
            :key="r.d.id"
            :class="rail"
          >
            <details
              class="group"
              :open="isOpen || undefined"
            >
              <summary :class="summary">
                <span class="w-3 flex-none text-ink-dim transition-transform group-open:rotate-90">▸</span>
                <OrgSymbol :kind="r.d.oe ? 'inf' : 'adm'" />
                <span class="min-w-0 flex-1 @2xl:flex-none @2xl:basis-72">
                  <span class="mr-1.5 font-mono text-[12px] text-ink-muted">{{ r.d.code }}</span><span class="font-semibold">{{ r.d.name }}</span>
                </span>
                <span class="hidden min-w-0 flex-1 truncate text-[12.5px] text-ink-soft @2xl:block">
                  <template v-if="r.d.oe">{{ r.d.units.length }} OEs</template>
                  <template v-else-if="lead(r.d)"><span class="text-ink-muted">{{ lead(r.d)!.rank?.abbr }}</span> {{ lead(r.d)!.callsign }}</template>
                  <template v-else><span class="text-[#80D8F8]">Leitung vakant</span></template>
                </span>
                <span class="flex flex-none items-center gap-2">
                  <span class="hidden h-1 w-24 rounded-[2px] bg-line @md:block"><span
                    class="block h-1 rounded-[2px] bg-accent"
                    :style="{ width: `${pct(r.d.tally)}%` }"
                  /></span>
                  <span class="w-12 text-right font-mono text-[11px] text-ink-dim">{{ r.d.tally.filled }}/{{ r.d.tally.target }}</span>
                </span>
              </summary>
              <ul class="m-0 list-none p-0 pb-2 pl-6">
                <li
                  v-for="p in r.loose"
                  :key="p.key"
                  :class="rail"
                >
                  <div class="px-2 py-2">
                    <OrgPost
                      v-bind="p"
                      wide
                    />
                  </div>
                </li>
                <li
                  v-for="g in r.groups"
                  :key="g.key"
                  :class="rail"
                >
                  <details
                    class="group/g"
                    :open="isOpen || undefined"
                  >
                    <summary :class="summary">
                      <span class="w-3 flex-none text-ink-dim transition-transform group-open/g:rotate-90">▸</span>
                      <span
                        v-if="g.color"
                        class="size-2.5 flex-none rounded-[2px]"
                        :style="{ background: g.color }"
                      />
                      <NuxtLink
                        v-if="g.to"
                        :to="g.to"
                        class="flex-1 font-semibold text-ink no-underline hover:underline"
                      >{{ g.name }}</NuxtLink>
                      <span
                        v-else
                        class="flex-1 font-semibold"
                      >{{ g.name }}</span>
                      <span class="font-mono text-[11px] text-ink-dim">{{ g.meta || `${g.posts.reduce((n, p) => n + p.holders.length, 0)}/${g.posts.reduce((n, p) => n + Math.max(p.target, p.holders.length), 0)}` }}</span>
                    </summary>
                    <ul class="m-0 list-none p-0 pb-1 pl-6">
                      <li
                        v-for="p in g.posts"
                        :key="p.key"
                        :class="rail"
                      >
                        <div class="px-2 py-2">
                          <OrgPost
                            v-bind="p"
                            wide
                          />
                        </div>
                      </li>
                    </ul>
                  </details>
                </li>
              </ul>
            </details>
          </li>
        </ul>
      </section>
    </div>
  </PortalPage>
</template>

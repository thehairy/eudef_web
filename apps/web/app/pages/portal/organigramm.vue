<script setup lang="ts">
/*
 * 03.1 Organigramm wie in der Demo (Baum mit NATO-Symbolen, MG-12 bis MG-14): füllt sich aus den Dienstposten.
 * Führung oben links/rechts verteilt, darunter je Abteilung eine Spalte; Klick auf eine OE öffnet 03.2.
 */
import type { OrgNodeView } from '~/components/OrgNode.vue'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Organigramm · EUDEF', robots: 'noindex' })

const { data } = await useFetch('/api/org/chart')
type Dept = NonNullable<typeof data.value>[number]
type Slot = Dept['lead'][number]

/* Knoten je Posten: alle Inhaber, danach „vakant“ bis zur Soll-Stärke (Demo postNodes) */
function postNodes(slots: Pick<Slot, 'title' | 'post' | 'target' | 'holders'>[], unique = false): OrgNodeView[] {
  const out: OrgNodeView[] = []
  const seen = new Set<number>()
  slots.forEach((sl, si) => {
    const title = sl.title || sl.post
    const holders = unique ? sl.holders.filter(h => !seen.has(h.id) && seen.add(h.id)) : sl.holders
    for (const h of holders) {
      out.push({ key: `h${si}-${h.id}`, adm: !h.rank?.insignia, inf: false, vac: false, insignia: h.rank?.insignia ?? null, rankName: h.rank?.name ?? '', ech: '', l1: `${h.rank?.abbr ?? ''} ${h.callsign}`.trim(), l2: title, to: `/portal/mitglieder/${h.id}`, kids: [] })
    }
    for (let k = sl.holders.length; k < sl.target; k++) {
      out.push({ key: `v${si}-${k}`, adm: true, inf: false, vac: true, insignia: null, rankName: '', ech: '', l1: 'vakant', l2: title, to: null, kids: [] })
    }
  })
  return out
}

const summary = (ks: OrgNodeView[]) => `${ks.filter(x => !x.vac).length} besetzt · ${ks.filter(x => x.vac).length} vakant`

const command = computed(() => data.value?.find(d => d.kind === 'command') ?? null)
const cmdNodes = computed(() => (command.value ? postNodes(command.value.lead, true) : []))
const cmdL = computed(() => cmdNodes.value.filter((_, k) => k % 2 === 0))
const cmdR = computed(() => cmdNodes.value.filter((_, k) => k % 2 === 1))

const cols = computed(() => (data.value ?? []).filter(d => d.kind !== 'command').map((d) => {
  let items = postNodes(d.lead)
  for (const sec of d.sections) {
    const ks = postNodes(sec.slots)
    if (!sec.name) items = items.concat(ks)
    else items.push({ key: `s${sec.id}`, adm: true, inf: false, vac: false, insignia: null, rankName: '', ech: '', l1: sec.name, l2: summary(ks), to: null, kids: ks })
  }
  for (const u of d.units) {
    const ks = u.leadPost ? postNodes([{ title: u.leadPost, post: u.leadPost, target: 1, holders: u.lead }]) : []
    items.push({ key: `u${u.id}`, adm: false, inf: true, vac: false, insignia: null, rankName: '', ech: '', l1: u.name, l2: summary(ks), to: `/portal/oes?oe=${u.id}`, kids: ks })
  }
  const head: OrgNodeView = { key: `d${d.id}`, adm: d.kind !== 'oe', inf: d.kind === 'oe', vac: false, insignia: null, rankName: '', ech: '', l1: d.staffCode || d.code, l2: d.name, to: null, kids: [] }
  return { id: d.id, head, items }
}))

/*
 * Nebeneinander, wenn jede Spalte mindestens 200 px bekommt (Lücke 20 px wie in demo.css, Rand 2 × 20 px = px-5).
 * Sonst alles untereinander am Stamm links (.nt--stack), statt Spalten zu quetschen oder abzuschneiden.
 */
const chartEl = ref<HTMLElement>()
const stacked = ref(false)
function layout() {
  const w = chartEl.value?.clientWidth ?? 0
  const n = cols.value.length
  stacked.value = w > 0 && w - 40 < n * 200 + (n - 1) * 20
}
let ro: ResizeObserver | null = null
onMounted(() => {
  layout()
  ro = new ResizeObserver(layout)
  if (chartEl.value) ro.observe(chartEl.value)
})
onBeforeUnmount(() => ro?.disconnect())
watch(() => cols.value.length, layout)
</script>

<template>
  <PortalPage title="Organigramm">
    <div
      class="flex flex-col gap-4.5"
    >
      <p
        class="text-ink-soft text-[14px] m-0 max-w-[900px]"
      >
        Das Organigramm füllt sich automatisch aus den <strong>Dienstposten</strong> im Profil (Verwaltung › Laufbahn &amp; Dienstposten). Gestrichelt = vakant: Für diesen Posten ist eine Besetzung vorgesehen, aber niemand hat den Dienstposten.
      </p>
      <section
        ref="chartEl"
        aria-label="Organigramm"
        class="nt bg-surface-200 border border-line rounded-md px-5 pt-7 pb-8 overflow-x-auto min-w-0"
        :class="stacked && 'nt--stack'"

        data-testid="org-chart"
      >
        <div
          v-if="command"
          class="nt-top"
        >
          <div class="nt-node nt-node--top">
            <span
              class="nt-sym nt-sym--big"
              aria-hidden="true"
            ><svg
              viewBox="0 0 66 42"
              preserveAspectRatio="none"
              aria-hidden="true"
            ><path
              d="M0 0L66 42M66 0L0 42"
              stroke="#0B0D10"
              stroke-width="1.6"
              fill="none"
            /></svg><span class="nt-ech">{{ command.echelon }}</span></span>
            <span class="nt-tx"><span
              class="nt-l1 font-display text-[24px]"
            >{{ command.name }}</span></span>
          </div>
          <div class="nt-cmd">
            <div class="nt-cmd-l">
              <OrgNode
                v-for="n in cmdL"
                :key="n.key"
                :node="n"
                rev
              />
            </div>
            <div class="nt-cmd-r">
              <OrgNode
                v-for="n in cmdR"
                :key="n.key"
                :node="n"
              />
            </div>
          </div>
          <div class="nt-cmd-all">
            <OrgNode
              v-for="n in cmdNodes"
              :key="n.key"
              :node="n"
            />
          </div>
        </div>
        <div class="nt-cols">
          <div
            v-for="c in cols"
            :key="c.id"
            class="nt-col"
          >
            <OrgNode :node="c.head" />
            <ul class="nt-ul">
              <li
                v-for="i in c.items"
                :key="i.key"
                :class="i.vac && 'vac'"
              >
                <OrgNode :node="i" />
                <ul
                  v-if="i.kids.length"
                  class="nt-ul"
                >
                  <li
                    v-for="k in i.kids"
                    :key="k.key"
                    :class="k.vac && 'vac'"
                  >
                    <OrgNode :node="k" />
                  </li>
                </ul>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  </PortalPage>
</template>

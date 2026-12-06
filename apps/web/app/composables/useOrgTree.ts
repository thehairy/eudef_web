/* Mockup: gemeinsames Datenmodell der Organigramm-Varianten */
import type { OrgHolder } from '~/components/org/Holders.vue'

export interface OrgPostView { key: string, title: string, target: number, holders: OrgHolder[] }
export interface OrgBranch { key: string, name: string, posts: OrgPostView[] }
export interface OrgUnitView { id: number, name: string, color: string, strength: number, post: OrgPostView | null }
export interface OrgDeptView {
  id: number
  oe: boolean
  code: string
  name: string
  lead: OrgPostView[]
  loose: OrgPostView[]
  branches: OrgBranch[]
  units: OrgUnitView[]
  tally: { filled: number, open: number, target: number }
}

const tally = (posts: OrgPostView[]) => ({
  filled: posts.reduce((n, p) => n + p.holders.length, 0),
  open: posts.reduce((n, p) => n + Math.max(0, p.target - p.holders.length), 0),
  target: posts.reduce((n, p) => n + Math.max(p.target, p.holders.length), 0),
})

export async function useOrgTree() {
  const { data } = await useFetch('/api/org/chart')
  type Dept = NonNullable<typeof data.value>[number]
  type Slot = Dept['lead'][number]
  const pv = (sl: Slot, key: string): OrgPostView => ({ key, title: sl.title || sl.post, target: sl.target, holders: sl.holders })

  const command = computed(() => {
    const d = data.value?.find(x => x.kind === 'command')
    if (!d) return null
    const seen = new Set<number>()
    const posts = d.lead.map((sl, i) => {
      const holders = sl.holders.filter(h => !seen.has(h.id) && seen.add(h.id))
      return { ...pv(sl, `c${i}`), holders, target: Math.max(0, sl.target - (sl.holders.length - holders.length)) }
    })
    return { name: d.name, echelon: d.echelon, posts, tally: tally(posts) }
  })

  const departments = computed<OrgDeptView[]>(() => (data.value ?? []).filter(d => d.kind !== 'command').map((d) => {
    const lead = d.lead.map((sl, i) => pv(sl, `l${d.id}-${i}`))
    const branches = d.sections.map(sec => ({ key: `s${sec.id}`, name: sec.name, posts: sec.slots.map((sl, i) => pv(sl, `s${sec.id}-${i}`)) }))
    const units = d.units.map(u => ({ id: u.id, name: u.name, color: u.color, strength: u.strength, post: u.leadPost ? { key: `u${u.id}`, title: u.leadPost, target: 1, holders: u.lead } : null }))
    const all = [...lead, ...branches.flatMap(b => b.posts), ...units.flatMap(u => (u.post ? [u.post] : []))]
    return { id: d.id, oe: d.kind === 'oe', code: d.staffCode || d.code, name: d.name, lead, loose: branches.filter(b => !b.name).flatMap(b => b.posts), branches: branches.filter(b => b.name), units, tally: tally(all) }
  }))

  const total = computed(() => {
    const t = [command.value?.tally, ...departments.value.map(d => d.tally)].filter(x => !!x)
    return { filled: t.reduce((n, x) => n + x!.filled, 0), open: t.reduce((n, x) => n + x!.open, 0) }
  })
  return { command, departments, total }
}

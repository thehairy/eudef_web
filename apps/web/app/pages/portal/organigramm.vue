<script setup lang="ts">
/*
 * 03.1 Organigramm (MG-12 bis MG-14): füllt sich aus den Dienstposten. Klick auf eine OE öffnet 03.2.
 * Aufbau als Baum: Führung oben, darunter je Abteilung eine Karte (ab 1024 px Breite nebeneinander an einer Sammelschiene,
 * schmaler untereinander an einem Stamm links). In der Karte hängen Einheiten und Posten an einer Baumlinie;
 * je Posten eine Zeile mit „Ist/Soll“ und den Inhabern als Chips, damit auch volle Bereiche kompakt bleiben.
 */
import type { OrgHolder } from '~/components/org/Holders.vue'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Organigramm · EUDEF', robots: 'noindex' })

const { data } = await useFetch('/api/org/chart')
type Dept = NonNullable<typeof data.value>[number]
type Slot = Dept['lead'][number]

interface PostView { key: string, title: string, target: number, holders: OrgHolder[] }
interface Branch { key: string, name: string, posts: PostView[] }

const postView = (sl: Slot, key: string): PostView => ({ key, title: sl.title || sl.post, target: sl.target, holders: sl.holders })
const filled = (posts: PostView[]) => posts.reduce((n, p) => n + p.holders.length, 0)
const open = (posts: PostView[]) => posts.reduce((n, p) => n + Math.max(0, p.target - p.holders.length), 0)
const tally = (posts: PostView[]) => ({ filled: filled(posts), open: open(posts) })

const command = computed(() => {
  const d = data.value?.find(x => x.kind === 'command')
  if (!d) return null
  // Wer mehrere Führungsposten hat, steht nur beim ersten (wie in der Demo)
  const seen = new Set<number>()
  const posts = d.lead.map((sl, i) => {
    const holders = sl.holders.filter(h => !seen.has(h.id) && seen.add(h.id))
    return { ...postView(sl, `c${i}`), holders, target: Math.max(0, sl.target - (sl.holders.length - holders.length)) }
  })
  return { name: d.name, echelon: d.echelon, posts }
})

const departments = computed(() => (data.value ?? []).filter(d => d.kind !== 'command').map((d) => {
  const lead = d.lead.map((sl, i) => postView(sl, `l${d.id}-${i}`))
  const branches: Branch[] = d.sections.map(sec => ({ key: `s${sec.id}`, name: sec.name, posts: sec.slots.map((sl, i) => postView(sl, `s${sec.id}-${i}`)) }))
  const units = d.units.map(u => ({
    ...u,
    post: u.leadPost ? { key: `u${u.id}`, title: u.leadPost, target: 1, holders: u.lead } : null,
  }))
  const all = [...lead, ...branches.flatMap(b => b.posts), ...units.flatMap(u => (u.post ? [u.post] : []))]
  return {
    id: d.id,
    oe: d.kind === 'oe',
    code: d.staffCode || d.code,
    name: d.name,
    lead,
    // Einheit ohne Namen: Posten hängen direkt an der Abteilung
    loose: branches.filter(b => !b.name).flatMap(b => b.posts),
    branches: branches.filter(b => b.name),
    units,
    tally: tally(all),
  }
}))

const total = computed(() => tally([...(command.value?.posts ?? []), ...departments.value.flatMap(d => [...d.lead, ...d.loose, ...d.branches.flatMap(b => b.posts), ...d.units.flatMap(u => (u.post ? [u.post] : []))])]))

/* Baumlinien: Ast (li) mit waagerechtem Abzweig (before) und senkrechtem Stamm (after), der letzte endet am Abzweig */
const twig = 'relative pl-4 before:absolute before:left-0 before:top-2.5 before:w-3 before:border-t before:border-line-strong after:absolute after:left-0 after:top-0 after:-bottom-3 after:border-l after:border-line-strong last:after:bottom-auto last:after:h-2.5'
</script>

<template>
  <PortalPage title="Organigramm">
    <div class="flex flex-col gap-4.5">
      <div class="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <p class="m-0 max-w-[820px] text-[14px] text-ink-soft">
          Das Organigramm füllt sich automatisch aus den <strong>Dienstposten</strong> im Profil (Verwaltung › Laufbahn &amp; Dienstposten). Je Posten steht die Besetzung als Ist/Soll; gestrichelt = vakant: Für diesen Posten ist eine Besetzung vorgesehen, aber niemand hat den Dienstposten.
        </p>
        <p
          class="m-0 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim"
          data-testid="org-total"
        >
          <span class="text-ink">{{ total.filled }}</span> besetzt · <span class="text-[#80D8F8]">{{ total.open }}</span> vakant
        </p>
      </div>

      <section
        aria-label="Organigramm"
        class="@container min-w-0 rounded-md border border-line bg-surface-200 px-4 pb-6 pt-8 sm:px-6"
        data-testid="org-chart"
      >
        <!-- Führung -->
        <div
          v-if="command"
          class="relative mx-auto max-w-[920px] rounded-md border border-line-strong bg-surface-100"
          data-testid="org-command"
        >
          <div class="flex items-center gap-4 border-b border-line px-5 pb-3.5 pt-6">
            <OrgSymbol
              kind="inf"
              size="l"
              :echelon="command.echelon"
            />
            <div class="min-w-0">
              <h2 class="m-0 font-display text-[26px] font-bold uppercase leading-none">
                {{ command.name }}
              </h2>
              <EuLabel>FÜHRUNG</EuLabel>
            </div>
          </div>
          <div class="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-6 gap-y-4 px-5 py-4">
            <OrgPost
              v-for="p in command.posts"
              :key="p.key"
              :title="p.title"
              :target="p.target"
              :holders="p.holders"
            />
          </div>
        </div>

        <!-- Stamm von der Führung zu den Abteilungen -->
        <div
          v-if="command && departments.length"
          class="ml-3 h-6 w-px bg-line-strong sm:ml-6 @5xl:mx-auto"
          aria-hidden="true"
        />

        <!-- Abteilungen: schmal untereinander am Stamm, ab 1024 px Breite nebeneinander an der Sammelschiene -->
        <ul
          class="m-0 ml-3 flex list-none flex-col gap-4 p-0 pl-4 sm:ml-6 sm:pl-6 @5xl:ml-0 @5xl:grid @5xl:auto-cols-fr @5xl:grid-flow-col @5xl:items-start @5xl:gap-5 @5xl:pl-0 @5xl:pt-6"
          :class="!command && 'ml-0 pl-0'"
        >
          <li
            v-for="d in departments"
            :key="d.id"
            class="relative min-w-0 before:absolute before:-left-4 before:top-7 before:w-4 sm:before:-left-6 sm:before:w-6 before:border-t before:border-line-strong after:absolute after:-left-4 after:-top-4 sm:after:-left-6 after:-bottom-4 after:border-l after:border-line-strong first:after:top-0 last:after:bottom-auto last:after:h-11 only:after:h-7 @5xl:before:left-1/2 @5xl:before:-top-6 @5xl:before:h-6 @5xl:before:w-0 @5xl:before:border-l @5xl:before:border-t-0 @5xl:after:-left-2.5 @5xl:after:-right-2.5 @5xl:after:-top-6 @5xl:after:bottom-auto @5xl:after:h-0 @5xl:after:border-l-0 @5xl:after:border-t @5xl:first:after:-top-6 @5xl:first:after:left-1/2 @5xl:last:after:right-1/2 @5xl:last:after:h-0 @5xl:only:after:h-0"
            :class="!command && 'before:hidden after:hidden'"
            :data-testid="`org-dept-${d.id}`"
          >
            <article class="rounded-md border border-line bg-surface-100">
              <header class="flex items-center gap-3 border-b border-line px-4 py-3">
                <OrgSymbol :kind="d.oe ? 'inf' : 'adm'" />
                <div class="min-w-0 flex-1">
                  <h3 class="m-0 text-[14.5px] font-semibold leading-tight">
                    <span class="mr-1.5 font-mono text-[12px] tracking-[0.06em] text-ink-muted">{{ d.code }}</span>{{ d.name }}
                  </h3>
                  <p class="m-0 mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-dim">
                    {{ d.tally.filled }} besetzt<template v-if="d.tally.open">
                      · <span class="text-[#80D8F8]">{{ d.tally.open }} vakant</span>
                    </template>
                  </p>
                </div>
              </header>

              <div class="flex flex-col gap-3 px-4 py-3.5">
                <OrgPost
                  v-for="p in d.lead"
                  :key="p.key"
                  :title="p.title"
                  :target="p.target"
                  :holders="p.holders"
                />
                <ul
                  v-if="d.loose.length || d.branches.length || d.units.length"
                  class="m-0 flex list-none flex-col gap-3 p-0 pl-1"
                >
                  <li
                    v-for="p in d.loose"
                    :key="p.key"
                    :class="twig"
                  >
                    <OrgPost
                      :title="p.title"
                      :target="p.target"
                      :holders="p.holders"
                    />
                  </li>
                  <li
                    v-for="b in d.branches"
                    :key="b.key"
                    :class="twig"
                  >
                    <div class="flex items-baseline justify-between gap-2">
                      <span class="text-[13.5px] font-semibold leading-tight text-ink">{{ b.name }}</span>
                    </div>
                    <ul class="m-0 mt-2.5 flex list-none flex-col gap-3 p-0 pl-1">
                      <li
                        v-for="p in b.posts"
                        :key="p.key"
                        :class="twig"
                      >
                        <OrgPost
                          :title="p.title"
                          :target="p.target"
                          :holders="p.holders"
                        />
                      </li>
                    </ul>
                  </li>
                  <li
                    v-for="u in d.units"
                    :key="`u${u.id}`"
                    :class="twig"
                  >
                    <div
                      class="flex flex-col gap-1.5 border-l-[3px] pl-2.5"
                      :style="{ borderColor: u.color }"
                    >
                      <div class="flex items-baseline justify-between gap-2">
                        <NuxtLink
                          :to="`/portal/oes?oe=${u.id}`"
                          class="text-[13.5px] font-semibold leading-tight text-ink no-underline hover:underline"
                        >{{ u.name }}</NuxtLink>
                        <span class="flex-none font-mono text-[10.5px] tracking-[0.06em] text-ink-dim">{{ u.strength }} {{ u.strength === 1 ? 'Mitglied' : 'Mitglieder' }}</span>
                      </div>
                      <OrgPost
                        v-if="u.post"
                        :title="u.post.title"
                        :target="u.post.target"
                        :holders="u.post.holders"
                      />
                    </div>
                  </li>
                </ul>
              </div>
            </article>
          </li>
        </ul>
      </section>
    </div>
  </PortalPage>
</template>

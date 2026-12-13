<script setup lang="ts">
/*
 * 09 Wunschwand (WUN-51, alles öffentlich): allgemeine Wünsche an Clan und Server ohne Ticket. Zwei Ansichten, im Browser
 * gemerkt (Auswahl thehairy 13.12.2026):
 * - Liste: Wünsche als Zeilen (Antwort der Leitung in einer Zeile), rechts „Wunsch droppen“, Themen, „Zuletzt beantwortet“.
 * - Pinnwand: oben die Top 3 offenen Wünsche groß, darunter alle als Zettel mit Themenfarbe.
 * Ein Klick öffnet den Wunsch rechts in der Schublade (Stand-Leiste, Antwort, Kommentare); +1 geht direkt.
 * #wunsch-<id> öffnet die Schublade, ?neu (Kopf-Knopf „Wunsch“) den Dialog „Neuer Wunsch“.
 * Hinter dem Feature-Schalter portal.wunschwand (Entwicklerportal › Feature-Schalter).
 */
import { CLAN_WISH_FILTER_LABEL, CLAN_WISH_FILTERS, type ClanWishFilter, clanWishFilterOf, LIVE_POLL_SLOW_MS, sortClanWishes } from '@eudef/domain'
import { CLAN_WISH_VIEW_KEY, type ClanWishItem, type ClanWishView, type ClanWishWallSettings, clanWishTone, clanWishVariant } from '~/utils/clan-wishes'
import { fmtAgo } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Wunschwand · EUDEF', robots: 'noindex' })

const on = useFeature('portal.wunschwand')
const { data, refresh } = await useFetch<{ wishes: ClanWishItem[], settings: ClanWishWallSettings, canManage: boolean, left: number }>('/api/clan-wishes', { immediate: on.value })
const route = useRoute()
const router = useRouter()

const view = ref<ClanWishView>('list')
const managing = ref<ClanWishItem | null>(null)
const openId = ref<number | null>(null)
const composing = ref(false)
const sideCompose = ref(false)
useLiveRefresh(['portal'], () => refresh(), { interval: LIVE_POLL_SLOW_MS, paused: () => !on.value || !!managing.value || composing.value })

const tab = ref<ClanWishFilter>('open')
const topic = ref('')
const mine = ref(false)
const sort = ref<'top' | 'new'>('top')
const q = ref('')

const wishes = computed(() => data.value?.wishes ?? [])
const topics = computed(() => data.value?.settings.topics ?? [])
const topicName = (id: string) => topics.value.find(t => t.id === id)?.name ?? ''
const tone = (id: string) => clanWishTone(topics.value, id)
const opened = computed(() => wishes.value.find(w => w.id === openId.value) ?? null)

const counts = computed(() => {
  const c: Record<ClanWishFilter, number> = { open: 0, plan: 0, closed: 0, all: 0 }
  for (const w of wishes.value) {
    if (w.status === 'merged' || (topic.value && w.topic !== topic.value)) continue
    c.all++
    c[clanWishFilterOf(w.status)]++
  }
  return c
})
const tabs = computed(() => CLAN_WISH_FILTERS.map(k => ({ key: k, label: CLAN_WISH_FILTER_LABEL[k], num: String(counts.value[k]) })))
const topicCount = (id: string) => wishes.value.filter(w => w.status !== 'merged' && (!id || w.topic === id)).length
const shown = computed(() => {
  const needle = q.value.trim().toLowerCase()
  const list = wishes.value.filter((w) => {
    if (w.status === 'merged' && tab.value !== 'all') return false
    if (tab.value !== 'all' && clanWishFilterOf(w.status) !== tab.value) return false
    if (topic.value && w.topic !== topic.value) return false
    if (mine.value && !w.mine) return false
    if (needle && !w.text.toLowerCase().includes(needle)) return false
    return true
  })
  return sortClanWishes(list, sort.value)
})
const top = computed(() => sortClanWishes(wishes.value.filter(w => !w.hidden && ['new', 'talk', 'plan'].includes(w.status)), 'top').slice(0, 3))
const recent = computed(() => wishes.value.filter(w => w.answeredAt && !w.hidden && w.status !== 'merged')
  .sort((a, b) => (b.answeredAt ?? '').localeCompare(a.answeredAt ?? '')).slice(0, 3))

function setView(v: ClanWishView) {
  view.value = v
  try {
    localStorage.setItem(CLAN_WISH_VIEW_KEY, v)
  }
  catch { /* privater Modus: nur für diese Sitzung */ }
}

/* Schublade: #wunsch-12 öffnet, Schließen entfernt den Anker wieder */
function open(id: number) {
  openId.value = id
  if (window.location.hash !== `#wunsch-${id}`) history.replaceState(history.state, '', `#wunsch-${id}`)
}
function close() {
  openId.value = null
  if (window.location.hash) history.replaceState(history.state, '', window.location.pathname + window.location.search)
}
function fromHash() {
  const m = /^#wunsch-(\d+)$/.exec(window.location.hash)
  if (m && wishes.value.some(w => w.id === Number(m[1]))) openId.value = Number(m[1])
}
onMounted(() => {
  try {
    const v = localStorage.getItem(CLAN_WISH_VIEW_KEY)
    if (v === 'list' || v === 'board') view.value = v
  }
  catch { /* ohne Speicher: Liste */ }
  fromHash()
  window.addEventListener('hashchange', fromHash)
  openFromQuery()
})
/* auch wenn man schon auf der Seite ist und oben „Wunsch“ drückt */
function openFromQuery() {
  if (!('neu' in route.query)) return
  composing.value = true
  void router.replace({ query: {} })
}
watch(() => route.query, openFromQuery)
onBeforeUnmount(() => window.removeEventListener('hashchange', fromHash))

async function created(id: number) {
  composing.value = false
  sideCompose.value = false
  tab.value = 'open'
  topic.value = ''
  mine.value = false
  q.value = ''
  await refresh()
  open(id)
}
</script>

<template>
  <PortalPage title="Wunschwand">
    <EuNotice
      v-if="!on"
      variant="info"
      title="Noch nicht freigeschaltet"
      data-testid="clanwish-off"
    >
      Die Wunschwand ist noch nicht für dich freigeschaltet.
    </EuNotice>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
      data-testid="clanwish-page"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="m-0 max-w-[860px] text-[14px] text-ink-muted">
          Was wünschst du dir von EUDEF? Schreib es hin, unterstütze andere Wünsche mit <b class="text-ink">+1</b> und sieh,
          was die Leitung daraus macht. Geht es ums Portal selbst, nimm lieber
          <NuxtLink
            to="/portal/feedback"
            class="text-accent-text"
          >Portal-Feedback</NuxtLink>.
        </p>
        <FeatureBeta flag="portal.wunschwand" />
        <div
          class="inline-flex overflow-hidden rounded-sm border border-line-control"
          role="group"
          aria-label="Ansicht"
        >
          <button
            v-for="v in ([['list', 'Liste'], ['board', 'Pinnwand']] as const)"
            :key="v[0]"
            type="button"
            class="min-h-9 cursor-pointer border-0 bg-bg px-3.5 font-sans text-[13px] font-semibold text-ink-muted not-first:border-l not-first:border-line-control aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
            :aria-pressed="view === v[0]"
            :data-testid="`clanwish-view-${v[0]}`"
            @click="setView(v[0])"
          >
            {{ v[1] }}
          </button>
        </div>
      </div>

      <!-- ── Liste + Seitenleiste ── -->
      <div
        v-if="view === 'list'"
        class="grid items-start gap-6 min-[1150px]:grid-cols-[minmax(0,1fr)_320px]"
      >
        <div class="flex min-w-0 flex-col gap-3.5">
          <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <EuTabs
              v-model="tab"
              :items="tabs"
              label="Wünsche"
              testid-prefix="clanwish-tab-"
            />
            <div class="flex flex-wrap items-center gap-2 pb-1">
              <EuCheckLabel
                v-model="mine"
                data-testid="clanwish-mine"
              >
                Nur meine
              </EuCheckLabel>
              <EuInput
                v-model="sort"
                as="select"
                size="s"
                aria-label="Sortierung"
              >
                <option value="top">
                  Meiste +1
                </option>
                <option value="new">
                  Neueste
                </option>
              </EuInput>
              <EuInput
                v-model="q"
                size="s"
                type="search"
                class="w-[200px]"
                placeholder="Suchen …"
                aria-label="Wünsche durchsuchen"
              />
            </div>
          </div>
          <div
            v-if="shown.length"
            class="overflow-hidden rounded-md border border-line bg-surface-200"
          >
            <article
              v-for="w in shown"
              :key="w.id"
              class="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-4 border-t border-line px-4.5 py-3.5 first:border-t-0 hover:bg-surface-300 max-[760px]:grid-cols-[auto_minmax(0,1fr)]"
              :class="[w.mine ? 'shadow-[inset_3px_0_0_var(--line-strong)]' : '', w.hidden ? 'opacity-60' : '']"
              data-testid="clanwish-item"
              @click="open(w.id)"
            >
              <ClanwishVote
                :wish="w"
                @changed="refresh()"
              />
              <div class="flex min-w-0 flex-col gap-1.5">
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 text-left font-sans text-[15px] leading-[1.45] font-medium text-ink [overflow-wrap:anywhere] hover:text-accent-text"
                  data-testid="clanwish-open"
                  @click.stop="open(w.id)"
                >
                  {{ w.text }}
                </button>
                <p
                  v-if="w.answer"
                  class="m-0 line-clamp-1 text-[13px] text-ink-muted"
                >
                  <b class="font-semibold text-accent-text">Leitung:</b> {{ w.answer }}
                </p>
                <p class="m-0 flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono text-[12px] text-ink-dim">
                  <span
                    v-if="topicName(w.topic)"
                    class="inline-flex items-center gap-1.5 font-sans font-medium text-ink-muted"
                  ><i
                    class="inline-block size-2 rounded-xs"
                    :class="tone(w.topic).dot"
                  />{{ topicName(w.topic) }}</span>
                  <span>{{ w.author }}</span>
                  <span>{{ fmtAgo(w.createdAt) }}</span>
                  <span>{{ w.comments.length }} Komm.</span>
                </p>
              </div>
              <EuChip
                size="s"
                :variant="w.hidden ? 'danger' : clanWishVariant(w.status)"
                class="max-[760px]:col-start-2 max-[760px]:justify-self-start"
              >
                {{ w.hidden ? 'Ausgeblendet' : w.statusLabel }}
              </EuChip>
            </article>
          </div>
          <EuNotice
            v-else
            data-testid="clanwish-empty"
          >
            {{ tab === 'open' && !q && !topic && !mine ? 'Gerade ist kein Wunsch offen. Schreib den ersten!' : 'Nichts gefunden.' }}
          </EuNotice>
        </div>

        <aside class="flex flex-col gap-4 max-[1149px]:order-first min-[1150px]:sticky min-[1150px]:top-4">
          <EuCard>
            <EuCardHead>
              <EuLabel>WUNSCH DROPPEN</EuLabel>
            </EuCardHead>
            <div class="px-5 py-4">
              <ClanwishCompose
                v-if="sideCompose"
                :topics="topics"
                :anonymous="data.settings.anonymous"
                :left="data.left"
                autofocus
                @created="created"
              />
              <template v-else>
                <p class="m-0 mb-3 text-[13px] text-ink-dim">
                  Kein Ticket, kein Formular. Ein Satz reicht.
                </p>
                <EuButton
                  variant="primary"
                  class="w-full"
                  data-testid="clanwish-new"
                  @click="sideCompose = true"
                >
                  Neuer Wunsch
                </EuButton>
              </template>
            </div>
          </EuCard>
          <EuCard
            v-if="topics.length"
            class="max-[1149px]:hidden"
          >
            <EuCardHead>
              <EuLabel>THEMEN</EuLabel>
            </EuCardHead>
            <div class="flex flex-col gap-0.5 p-2">
              <button
                v-for="t in [{ id: '', name: 'Alle Themen' }, ...topics]"
                :key="t.id"
                type="button"
                class="flex min-h-9 cursor-pointer items-center justify-between rounded-sm border-0 bg-transparent px-2.5 text-left font-sans text-[13.5px] font-medium text-ink-muted hover:bg-surface-300 aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
                :aria-pressed="topic === t.id"
                :data-testid="`clanwish-filter-topic-${t.id || 'alle'}`"
                @click="topic = t.id"
              >
                <span class="inline-flex items-center gap-2"><i
                  v-if="t.id"
                  class="inline-block size-2 rounded-xs"
                  :class="tone(t.id).dot"
                />{{ t.name }}</span>
                <span class="font-mono text-[11px] text-ink-dim">{{ topicCount(t.id) }}</span>
              </button>
            </div>
          </EuCard>
          <EuCard
            v-if="recent.length"
            class="max-[1149px]:hidden"
          >
            <EuCardHead>
              <EuLabel>ZULETZT BEANTWORTET</EuLabel>
            </EuCardHead>
            <div class="flex flex-col gap-3 px-5 py-4">
              <button
                v-for="w in recent"
                :key="w.id"
                type="button"
                class="flex cursor-pointer flex-col gap-1.5 border-0 border-l-2 border-line-strong bg-transparent py-0.5 pr-0 pl-2.5 text-left hover:border-accent"
                @click="open(w.id)"
              >
                <span class="flex items-center gap-2">
                  <EuChip
                    size="s"
                    :variant="clanWishVariant(w.status)"
                  >{{ w.statusLabel }}</EuChip>
                  <span class="text-[12px] text-ink-dim">{{ fmtAgo(w.answeredAt) }}</span>
                </span>
                <span class="line-clamp-2 font-sans text-[13px] leading-[1.4] text-ink">{{ w.text }}</span>
              </button>
            </div>
          </EuCard>
        </aside>
      </div>

      <!-- ── Pinnwand ── -->
      <template v-else>
        <section class="flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <EuLabel>TOP-WÜNSCHE GERADE</EuLabel>
            <EuButton
              variant="primary"
              data-testid="clanwish-new"
              @click="composing = true"
            >
              + Wunsch droppen
            </EuButton>
          </div>
          <div
            v-if="top.length"
            class="grid gap-3.5 min-[1000px]:grid-cols-3"
          >
            <article
              v-for="(w, i) in top"
              :key="w.id"
              class="flex cursor-pointer flex-col gap-3 rounded-md border border-t-[3px] border-line bg-surface-200 px-4.5 pt-4 pb-3.5 hover:border-line-strong"
              :class="tone(w.topic).top"
              data-testid="clanwish-top"
              @click="open(w.id)"
            >
              <span class="font-display text-[34px] leading-none font-bold text-ink-dim">#{{ i + 1 }}</span>
              <p class="m-0 flex-1 text-[16px] leading-[1.45] font-medium text-ink [overflow-wrap:anywhere]">
                {{ w.text }}
              </p>
              <div class="flex flex-wrap items-center gap-2.5">
                <ClanwishVote
                  :wish="w"
                  @changed="refresh()"
                />
                <EuChip
                  v-if="w.status !== 'new'"
                  size="s"
                  :variant="clanWishVariant(w.status)"
                >
                  {{ w.statusLabel }}
                </EuChip>
                <span class="font-mono text-[12px] text-ink-dim">{{ w.comments.length }} Komm.</span>
              </div>
            </article>
          </div>
        </section>
        <div class="flex flex-col gap-3">
          <EuTabs
            v-model="tab"
            :items="tabs"
            label="Wünsche"
            testid-prefix="clanwish-tab-"
          />
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="t in [{ id: '', name: 'Alle Themen' }, ...topics]"
              :key="t.id"
              type="button"
              class="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-transparent px-3 text-[12px] font-medium text-ink-muted hover:border-accent aria-pressed:border-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
              :aria-pressed="topic === t.id"
              @click="topic = t.id"
            >
              <i
                v-if="t.id"
                class="inline-block size-2 rounded-xs"
                :class="tone(t.id).dot"
              />{{ t.name }}
            </button>
            <span class="flex-1" />
            <EuCheckLabel
              v-model="mine"
              data-testid="clanwish-mine"
            >
              Nur meine
            </EuCheckLabel>
            <EuInput
              v-model="q"
              size="s"
              type="search"
              class="w-[200px]"
              placeholder="Suchen …"
              aria-label="Wünsche durchsuchen"
            />
          </div>
        </div>
        <div
          v-if="shown.length"
          class="[columns:3_300px] gap-x-3.5"
        >
          <article
            v-for="w in shown"
            :key="w.id"
            class="mb-3.5 flex cursor-pointer break-inside-avoid flex-col gap-2.5 rounded-md border border-l-[3px] border-line bg-surface-200 px-4 py-3.5 hover:border-line-strong"
            :class="[tone(w.topic).edge, w.hidden ? 'opacity-60' : '']"
            data-testid="clanwish-item"
            @click="open(w.id)"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-muted">{{ topicName(w.topic) || 'Ohne Thema' }}</span>
              <EuChip
                size="s"
                :variant="w.hidden ? 'danger' : clanWishVariant(w.status)"
              >
                {{ w.hidden ? 'Ausgeblendet' : w.statusLabel }}
              </EuChip>
            </div>
            <button
              type="button"
              class="cursor-pointer border-0 bg-transparent p-0 text-left font-sans text-[14px] leading-[1.5] text-ink [overflow-wrap:anywhere] hover:text-accent-text"
              data-testid="clanwish-open"
              @click.stop="open(w.id)"
            >
              {{ w.text }}
            </button>
            <p
              v-if="w.answer"
              class="m-0 rounded-r-sm border-l-[3px] border-accent bg-accent-soft px-3 py-1.5 text-[13px] text-ink-soft"
            >
              <span class="block font-mono text-[10px] tracking-[0.1em] text-accent-text uppercase">Leitung · {{ fmtAgo(w.answeredAt) }}</span>
              <span class="line-clamp-3">{{ w.answer }}</span>
            </p>
            <div class="flex items-center gap-2.5">
              <ClanwishVote
                :wish="w"
                size="row"
                @changed="refresh()"
              />
              <span class="font-mono text-[12px] text-ink-dim">{{ w.comments.length }} Komm.</span>
              <span class="ml-auto truncate font-mono text-[12px] text-ink-dim">{{ w.author }} · {{ fmtAgo(w.createdAt) }}</span>
            </div>
          </article>
        </div>
        <EuNotice
          v-else
          data-testid="clanwish-empty"
        >
          {{ tab === 'open' && !q && !topic && !mine ? 'Gerade ist kein Wunsch offen. Schreib den ersten!' : 'Nichts gefunden.' }}
        </EuNotice>
      </template>
    </div>

    <ClanwishDetail
      v-if="on && opened && data"
      :wish="opened"
      :topics="topics"
      :comments="data.settings.comments"
      :can-manage="data.canManage"
      @close="close"
      @changed="refresh()"
      @manage="managing = $event"
      @open="open"
    />
    <ClanwishManageDialog
      v-if="managing && data"
      :wish="managing"
      :others="data.wishes"
      @close="managing = null"
      @changed="refresh()"
    />
    <ClanwishComposeDialog
      v-if="composing && data"
      :topics="topics"
      :anonymous="data.settings.anonymous"
      :left="data.left"
      @close="composing = false"
      @created="created"
    />
  </PortalPage>
</template>

<script setup lang="ts">
/*
 * 09 Wunschwand (WUN-51, Variante A „alles öffentlich“): allgemeine Wünsche an Clan und Server ohne Ticket.
 * Oben schreiben, darunter alle Wünsche mit +1, Kommentaren und der Antwort der Leitung. Reiter Offen/Geplant/Erledigt/Alle,
 * Themen, „Nur meine“, Sortierung nach +1 oder Eingang, Suche. Sprung auf einen Wunsch per #wunsch-<id>.
 */
import { CLAN_WISH_FILTER_LABEL, CLAN_WISH_FILTERS, type ClanWishFilter, clanWishFilterOf, LIVE_POLL_SLOW_MS, sortClanWishes } from '@eudef/domain'
import type { ClanWishItem, ClanWishWallSettings } from '~/utils/clan-wishes'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Wunschwand · EUDEF', robots: 'noindex' })

const { data, refresh } = await useFetch<{ wishes: ClanWishItem[], settings: ClanWishWallSettings, canManage: boolean, left: number }>('/api/clan-wishes')
const managing = ref<ClanWishItem | null>(null)
/* Kopf-Knopf „Wunsch“ öffnet /portal/wunschwand?neu → Eingabe hat gleich den Fokus */
const focusCompose = 'neu' in useRoute().query
useLiveRefresh(['portal'], () => refresh(), { interval: LIVE_POLL_SLOW_MS, paused: () => !!managing.value })

const tab = ref<ClanWishFilter>('open')
const topic = ref('')
const mine = ref(false)
const sort = ref<'top' | 'new'>('top')
const q = ref('')
const highlight = ref<number | null>(null)

const wishes = computed(() => data.value?.wishes ?? [])
const counts = computed(() => {
  const c: Record<ClanWishFilter, number> = { open: 0, plan: 0, closed: 0, all: 0 }
  for (const w of wishes.value) {
    if (w.status === 'merged') continue
    c.all++
    c[clanWishFilterOf(w.status)]++
  }
  return c
})
const tabs = computed(() => CLAN_WISH_FILTERS.map(k => ({ key: k, label: CLAN_WISH_FILTER_LABEL[k], num: String(counts.value[k]) })))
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

/* #wunsch-12: passenden Reiter wählen, hinscrollen, kurz hervorheben */
async function jump() {
  const m = /^#wunsch-(\d+)$/.exec(window.location.hash)
  if (!m) return
  const id = Number(m[1])
  const w = wishes.value.find(x => x.id === id)
  if (!w) return
  tab.value = w.status === 'merged' ? 'all' : clanWishFilterOf(w.status)
  topic.value = ''
  mine.value = false
  q.value = ''
  highlight.value = id
  await nextTick()
  document.getElementById(`wunsch-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  setTimeout(() => (highlight.value = null), 2400)
}
onMounted(() => {
  void jump()
  window.addEventListener('hashchange', jump)
})
onBeforeUnmount(() => window.removeEventListener('hashchange', jump))

async function created(id: number) {
  await refresh()
  tab.value = 'open'
  highlight.value = id
  setTimeout(() => (highlight.value = null), 2400)
}
</script>

<template>
  <PortalPage title="Wunschwand">
    <div
      v-if="data"
      class="flex flex-col gap-5"
      data-testid="clanwish-page"
    >
      <p class="m-0 max-w-[860px] text-[14px] text-ink-muted">
        Was wünschst du dir von EUDEF? Schreib es hin, unterstütze andere Wünsche mit <b class="text-ink">+1</b> und sieh,
        was die Leitung daraus macht. Geht es ums Portal selbst (Fehler, Seiten, Funktionen), nimm lieber
        <NuxtLink
          to="/portal/feedback"
          class="text-accent-text"
        >Portal-Feedback</NuxtLink>.
      </p>
      <EuCard>
        <EuCardHead>
          <EuLabel>NEUER WUNSCH</EuLabel>
        </EuCardHead>
        <div class="px-5 py-4">
          <ClanwishCompose
            :topics="data.settings.topics"
            :anonymous="data.settings.anonymous"
            :left="data.left"
            :autofocus="focusCompose"
            @created="created"
          />
        </div>
      </EuCard>
      <EuTabs
        v-model="tab"
        :items="tabs"
        label="Wünsche"
        testid-prefix="clanwish-tab-"
      />
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-for="t in [{ id: '', name: 'Alle Themen' }, ...data.settings.topics]"
          :key="t.id"
          type="button"
          class="min-h-8 cursor-pointer rounded-full border border-line-strong bg-transparent px-3 text-[12px] font-medium text-ink-muted hover:border-accent aria-pressed:border-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
          :aria-pressed="topic === t.id"
          @click="topic = t.id"
        >
          {{ t.name }}
        </button>
        <span class="flex-1" />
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
      <div
        v-if="shown.length"
        class="grid items-start gap-3.5 grid-cols-[repeat(auto-fill,minmax(min(340px,100%),1fr))]"
      >
        <ClanwishCard
          v-for="w in shown"
          :key="w.id"
          :wish="w"
          :topics="data.settings.topics"
          :comments="data.settings.comments"
          :can-manage="data.canManage"
          :highlight="highlight === w.id"
          @changed="refresh()"
          @manage="managing = $event"
        />
      </div>
      <EuNotice
        v-else
        data-testid="clanwish-empty"
      >
        {{ tab === 'open' && !q && !topic && !mine ? 'Gerade ist kein Wunsch offen. Schreib den ersten!' : 'Nichts gefunden.' }}
      </EuNotice>
    </div>
    <ClanwishManageDialog
      v-if="managing && data"
      :wish="managing"
      :others="data.wishes"
      @close="managing = null"
      @changed="refresh()"
    />
  </PortalPage>
</template>

<script setup lang="ts">
/*
 * Adminpanel › Personal › Wunschwand (Recht „Wunschwand verwalten“, WUN-51): Eingang aller Wünsche als Tabelle
 * (auch ausgeblendete, bei „Anonym“ mit Namen) und die Einstellungen: Kommentare, „Ohne meinen Namen“, Limit je Tag
 * und Themen. Der Discord-Post für neue Wünsche (an/aus, Channel, Text) steht unter Verbindungen › Discord › Nachrichten.
 */
import { CLAN_WISH, CLAN_WISH_FILTER_LABEL, CLAN_WISH_FILTERS, CLAN_WISH_LIMITS, type ClanWishFilter, clanWishFilterOf, type ClanWishSettings, type ClanWishTopic } from '@eudef/domain'
import { type ClanWishItem, clanWishVariant } from '~/utils/clan-wishes'
import { apiError, fmtAgo } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Wunschwand verwalten · EUDEF', robots: 'noindex' })

const toast = useToast()
const wallOn = useFeature('portal.wunschwand')
const { data, refresh, error } = await useFetch<{ settings: ClanWishSettings, wishes: ClanWishItem[] }>('/api/admin/clan-wishes')

/* ── Eingang ── */
const tab = ref<ClanWishFilter | 'hidden'>('open')
const managing = ref<ClanWishItem | null>(null)
const wishes = computed(() => data.value?.wishes ?? [])
const topicName = (id: string) => data.value?.settings.topics.find(t => t.id === id)?.name ?? ''
const counts = computed(() => {
  const c: Record<ClanWishFilter | 'hidden', number> = { open: 0, plan: 0, closed: 0, all: 0, hidden: 0 }
  for (const w of wishes.value) {
    if (w.hidden) {
      c.hidden++
      continue
    }
    if (w.status === 'merged') continue
    c.all++
    c[clanWishFilterOf(w.status)]++
  }
  return c
})
const tabs = computed(() => [
  ...CLAN_WISH_FILTERS.map(k => ({ key: k, label: CLAN_WISH_FILTER_LABEL[k], num: String(counts.value[k]) })),
  { key: 'hidden' as const, label: 'Ausgeblendet', num: String(counts.value.hidden) },
])
const shown = computed(() => wishes.value.filter((w) => {
  if (tab.value === 'hidden') return w.hidden
  if (w.hidden) return false
  if (tab.value === 'all') return true
  return w.status !== 'merged' && clanWishFilterOf(w.status) === tab.value
}))

/* ── Einstellungen ── */
const form = reactive<ClanWishSettings>({ comments: true, anonymous: true, perDay: 5, topics: [] })
watch(() => data.value?.settings, (st) => {
  if (st) Object.assign(form, structuredClone(toRaw(st)))
}, { immediate: true })
const newTopic = ref('')
function addTopic() {
  const name = newTopic.value.trim()
  if (!name || form.topics.length >= CLAN_WISH.topicsMax) return
  form.topics.push({ id: '', name: name.slice(0, CLAN_WISH.topicMax) })
  newTopic.value = ''
}
function moveTopic(i: number, d: -1 | 1) {
  const j = i + d
  if (j < 0 || j >= form.topics.length) return
  const list = [...form.topics]
  ;[list[i], list[j]] = [list[j] as ClanWishTopic, list[i] as ClanWishTopic]
  form.topics = list
}
const busy = ref(false)
async function save() {
  busy.value = true
  try {
    await $fetch('/api/admin/clan-wishes', { method: 'POST', body: form })
    toast.add({ title: 'Wunschwand gespeichert', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <PortalPage title="Wunschwand">
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Dafür fehlt dir das Recht „Wunschwand verwalten“.
    </EuCard>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <EuNotice
        v-if="!wallOn"
        variant="warn"
        title="Feature-Schalter aus"
        data-testid="clanwish-admin-off"
      >
        Die Wunschwand ist für dich noch nicht freigeschaltet (Entwicklerportal › Feature-Schalter „Wunschwand“).
        Einstellungen und Themen kannst du hier trotzdem schon vorbereiten.
      </EuNotice>
      <p class="m-0 max-w-[860px] text-[14px] text-ink-muted">
        Allgemeine Wünsche an Clan und Server, ohne Ticket. Alle Mitglieder sehen sie unter
        <NuxtLink
          to="/portal/wunschwand"
          class="text-accent-text"
        >09 Wunschwand</NuxtLink>. Hier siehst du auch ausgeblendete Wünsche und bei „Anonym“ den Namen. Jedes Speichern
        schickt genau eine Glocken-Nachricht an den Absender, Unterstützer hören nur vom Abschluss.
      </p>

      <EuCard data-testid="clanwish-admin-inbox">
        <EuCardHead>
          <EuLabel>EINGANG</EuLabel>
        </EuCardHead>
        <div class="px-5 pt-2">
          <EuTabs
            v-model="tab"
            :items="tabs"
            label="Wünsche"
            testid-prefix="clanwish-admin-tab-"
          />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[14px]">
            <thead>
              <tr class="text-left font-mono text-[11px] tracking-[0.08em] text-ink-dim">
                <th class="px-5 py-2 font-medium">
                  +1
                </th>
                <th class="px-2 py-2 font-medium">
                  WUNSCH
                </th>
                <th class="px-2 py-2 font-medium">
                  VON
                </th>
                <th class="px-2 py-2 font-medium">
                  EINGANG
                </th>
                <th class="px-2 py-2 font-medium">
                  STAND
                </th>
                <th class="px-5 py-2" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="w in shown"
                :key="w.id"
                class="border-t border-line align-top"
                :data-testid="`clanwish-admin-row-${w.id}`"
              >
                <td class="px-5 py-2.5 font-mono text-[13px] text-ink">
                  {{ w.votes }}
                </td>
                <td class="max-w-[520px] px-2 py-2.5">
                  <div class="text-ink">
                    {{ w.text }}
                  </div>
                  <div class="mt-0.5 flex flex-wrap gap-x-3 text-[12px] text-ink-dim">
                    <span v-if="w.topic">{{ topicName(w.topic) }}</span>
                    <span v-if="w.comments.length">{{ w.comments.length }} Kommentar{{ w.comments.length === 1 ? '' : 'e' }}</span>
                    <span v-if="w.hidden">Ausgeblendet: {{ w.hiddenReason || 'ohne Grund' }}</span>
                    <span v-if="w.ticketKey">→ {{ w.ticketKey }}</span>
                  </div>
                </td>
                <td class="px-2 py-2.5 text-ink-muted">
                  {{ w.author }}<span
                    v-if="w.anonymous"
                    class="ml-1 font-mono text-[11px] text-ink-dim"
                  >(ANONYM)</span>
                </td>
                <td class="whitespace-nowrap px-2 py-2.5 text-ink-muted">
                  {{ fmtAgo(w.createdAt) }}
                </td>
                <td class="px-2 py-2.5">
                  <EuChip
                    size="s"
                    :variant="clanWishVariant(w.status)"
                  >
                    {{ w.statusLabel }}
                  </EuChip>
                </td>
                <td class="px-5 py-2 text-right">
                  <EuButton
                    size="s"
                    variant="secondary"
                    :data-testid="`clanwish-admin-manage-${w.id}`"
                    @click="managing = w"
                  >
                    Bearbeiten
                  </EuButton>
                </td>
              </tr>
            </tbody>
          </table>
          <p
            v-if="!shown.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-dim"
            data-testid="clanwish-admin-empty"
          >
            Hier ist gerade nichts.
          </p>
        </div>
      </EuCard>

      <EuCard data-testid="clanwish-settings">
        <EuCardHead>
          <EuLabel>EINSTELLUNGEN</EuLabel>
        </EuCardHead>
        <form
          class="flex flex-col gap-4 px-5 py-4"
          @submit.prevent="save"
        >
          <EuCheckLabel
            v-model="form.comments"
            data-testid="clanwish-set-comments"
          >
            Kommentare unter Wünschen erlauben
          </EuCheckLabel>
          <EuCheckLabel
            v-model="form.anonymous"
            data-testid="clanwish-set-anonymous"
          >
            „Ohne meinen Namen“ erlauben (die Leitung sieht den Namen trotzdem)
          </EuCheckLabel>
          <EuField
            label="Wünsche je Person und Tag"
            :hint="`${CLAN_WISH_LIMITS.perDay[0]} bis ${CLAN_WISH_LIMITS.perDay[1]}, gezählt über 24 Stunden`"
            class="max-w-[260px]"
          >
            <EuInput
              v-model.number="form.perDay"
              type="number"
              :min="CLAN_WISH_LIMITS.perDay[0]"
              :max="CLAN_WISH_LIMITS.perDay[1]"
              data-testid="clanwish-set-perday"
            />
          </EuField>
          <div class="flex flex-col gap-2">
            <EuLabel>THEMEN</EuLabel>
            <ul class="m-0 flex max-w-[520px] list-none flex-col gap-1.5 p-0">
              <li
                v-for="(t, i) in form.topics"
                :key="`${t.id}-${i}`"
                class="flex items-center gap-2"
                data-testid="clanwish-set-topic"
              >
                <EuInput
                  v-model="t.name"
                  :maxlength="CLAN_WISH.topicMax"
                  class="flex-1"
                  aria-label="Thema"
                />
                <EuButton
                  size="icon"
                  variant="ghost"
                  :disabled="i === 0"
                  title="Nach oben"
                  @click="moveTopic(i, -1)"
                >
                  <EuGlyph name="chevron-up" />
                </EuButton>
                <EuButton
                  size="icon"
                  variant="ghost"
                  :disabled="i === form.topics.length - 1"
                  title="Nach unten"
                  @click="moveTopic(i, 1)"
                >
                  <EuGlyph name="chevron-down" />
                </EuButton>
                <EuButton
                  size="icon"
                  variant="ghost"
                  title="Thema entfernen"
                  @click="form.topics.splice(i, 1)"
                >
                  <EuGlyph name="x" />
                </EuButton>
              </li>
            </ul>
            <div class="flex max-w-[520px] items-center gap-2">
              <EuInput
                v-model="newTopic"
                :maxlength="CLAN_WISH.topicMax"
                placeholder="Neues Thema"
                class="flex-1"
                data-testid="clanwish-set-newtopic"
                @keydown.enter.prevent="addTopic"
              />
              <EuButton
                variant="secondary"
                :disabled="!newTopic.trim() || form.topics.length >= CLAN_WISH.topicsMax"
                data-testid="clanwish-set-addtopic"
                @click="addTopic"
              >
                Hinzufügen
              </EuButton>
            </div>
            <p class="m-0 text-[12px] text-ink-dim">
              Höchstens {{ CLAN_WISH.topicsMax }} Themen. Wünsche eines entfernten Themas bleiben stehen, nur ohne Thema.
            </p>
          </div>
          <EuNotice variant="info">
            Neue Wünsche auf Discord posten: an/aus, Channel und Text unter
            <NuxtLink
              to="/portal/admin/discord"
              class="text-accent-text"
            >Verbindungen › Discord</NuxtLink>, Nachricht „Wunschwand: neuer Wunsch“ (Standard aus).
          </EuNotice>
          <div>
            <EuButton
              type="submit"
              variant="primary"
              :disabled="busy"
              data-testid="clanwish-set-save"
            >
              Speichern
            </EuButton>
          </div>
        </form>
      </EuCard>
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

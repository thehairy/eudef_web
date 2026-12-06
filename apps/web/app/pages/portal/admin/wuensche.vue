<script setup lang="ts">
/*
 * 06.9 Wünsche (nur Superuser): alle Einreichungen aus „Feedback & Wünsche“. Filter nach Stand und Art, Suche.
 * Je Eintrag Stand setzen, Antwort an die einreichende Person (sieht sie bei ihrem Eintrag, dazu eine
 * Systemnachricht bei neuem Stand oder neuer Antwort), interne Notiz, Löschen in zwei Schritten.
 */
import { apiError, fmtWhen } from '~/utils/format'
import { WISH_KIND_LABEL, WISH_KIND_OPTIONS, WISH_STATUS_LABEL, WISH_STATUSES, type WishKind, type WishStatus, wishKindVariant, wishStatusVariant } from '~/utils/wishes'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Wünsche · EUDEF', robots: 'noindex' })

interface Wish {
  id: number
  kind: WishKind
  title: string
  body: string
  page: string | null
  status: WishStatus
  reply: string | null
  note: string | null
  createdAt: string
  by: string | null
  statusChangedAt: string | null
  statusChangedBy: string | null
}

const toast = useToast()
const navCount = useState('portal-wish-count', () => 0)
const { data, refresh, error } = await useFetch<{ counts: Record<WishStatus, number>, wishes: Wish[] }>('/api/admin/wishes')
watch(() => data.value?.counts.new, n => n !== undefined && (navCount.value = n), { immediate: true })

type StatusFilter = WishStatus | 'open' | 'all'
const statusFilter = ref<StatusFilter>('open')
const kindFilter = ref<WishKind | ''>('')
const search = ref('')
const tabs = computed(() => {
  const c = data.value?.counts ?? { new: 0, planned: 0, done: 0, declined: 0 }
  return [
    { key: 'open' as const, label: 'Offen', num: String(c.new + c.planned) },
    ...WISH_STATUSES.map(st => ({ key: st as StatusFilter, label: WISH_STATUS_LABEL[st], num: String(c[st]) })),
    { key: 'all' as const, label: 'Alle', num: String(data.value?.wishes.length ?? 0) },
  ]
})
const list = computed(() => {
  const q = search.value.trim().toLowerCase()
  return (data.value?.wishes ?? []).filter((w) => {
    if (statusFilter.value === 'open' ? !['new', 'planned'].includes(w.status) : statusFilter.value !== 'all' && w.status !== statusFilter.value) return false
    if (kindFilter.value && w.kind !== kindFilter.value) return false
    return !q || [w.title, w.body, w.by ?? '', w.reply ?? '', w.note ?? ''].some(t => t.toLowerCase().includes(q))
  })
})

/* Bearbeiten: je Eintrag ein Entwurf für Antwort und Notiz */
const drafts = reactive<Record<number, { reply: string, note: string }>>({})
watch(() => data.value?.wishes, (ws) => {
  for (const w of ws ?? []) drafts[w.id] = { reply: w.reply ?? '', note: w.note ?? '' }
}, { immediate: true })
const dirty = (w: Wish) => !!drafts[w.id] && (drafts[w.id]!.reply !== (w.reply ?? '') || drafts[w.id]!.note !== (w.note ?? ''))

const busy = ref<number | null>(null)
async function save(w: Wish, patch: { status?: WishStatus, reply?: string, note?: string }) {
  busy.value = w.id
  try {
    const r = await $fetch<{ changed: boolean, notified: boolean }>(`/api/admin/wishes/${w.id}`, { method: 'PATCH', body: patch })
    toast.add({ title: r.notified ? 'Gespeichert, die Person wurde benachrichtigt.' : 'Gespeichert.', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
const saveTexts = (w: Wish) => save(w, { reply: drafts[w.id]!.reply, note: drafts[w.id]!.note })

const confirmDelete = ref<number | null>(null)
async function remove(w: Wish) {
  busy.value = w.id
  try {
    await $fetch(`/api/admin/wishes/${w.id}`, { method: 'DELETE' })
    toast.add({ title: 'Eintrag gelöscht.', color: 'success' })
    confirmDelete.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
</script>

<template>
  <PortalPage
    title="Wünsche"
    crumb="06.9 ADMINPANEL"
  >
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Nur Superuser.
    </EuCard>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
      data-testid="admin-wishes"
    >
      <p class="m-0 max-w-275 text-[14px] text-ink-soft">
        Wünsche, Fehlermeldungen und Feedback, die Mitglieder über den Knopf „Feedback“ im Seitenkopf eingereicht haben.
        Nur Superuser sehen diese Liste. Die Antwort sieht die einreichende Person bei ihrem Eintrag; bei neuem Stand
        oder neuer Antwort bekommt sie eine Benachrichtigung. Die interne Notiz bleibt hier.
      </p>

      <EuTabs
        v-model="statusFilter"
        :items="tabs"
        label="Stand"
        testid-prefix="wish-filter-"
      />

      <div class="flex flex-wrap items-center gap-3">
        <div
          class="flex flex-wrap items-center gap-2"
          role="radiogroup"
          aria-label="Art"
        >
          <EuButton
            size="s"
            :aria-pressed="kindFilter === ''"
            @click="kindFilter = ''"
          >
            Alle Arten
          </EuButton>
          <EuButton
            v-for="k in WISH_KIND_OPTIONS"
            :key="k.key"
            size="s"
            :aria-pressed="kindFilter === k.key"
            @click="kindFilter = k.key"
          >
            {{ k.label }}
          </EuButton>
        </div>
        <EuInput
          v-model="search"
          size="s"
          type="search"
          placeholder="Suchen in Titel, Text, Name …"
          class="ml-auto w-[min(320px,100%)]"
          aria-label="Suchen"
        />
      </div>

      <p
        v-if="!list.length"
        class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
      >
        {{ data.wishes.length ? 'Keine Einträge für diesen Filter.' : 'Noch keine Einreichungen.' }}
      </p>

      <ol
        v-else
        class="m-0 grid list-none grid-cols-1 items-start gap-4 p-0 2xl:grid-cols-2"
      >
        <li
          v-for="w in list"
          :key="w.id"
          class="flex flex-col rounded-md border bg-surface-200"
          :class="w.status === 'new' ? 'border-accent' : 'border-line'"
          data-testid="admin-wish"
        >
          <div class="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
            <EuChip
              size="s"
              :variant="wishKindVariant(w.kind)"
            >
              {{ WISH_KIND_LABEL[w.kind] }}
            </EuChip>
            <h2 class="m-0 font-display text-[20px] leading-[1.2] font-bold uppercase">
              {{ w.title }}
            </h2>
            <span class="ml-auto font-mono text-[11px] text-ink-dim">
              {{ fmtWhen(w.createdAt) }} · {{ w.by ?? 'Gelöschtes Mitglied' }}
            </span>
          </div>
          <div class="flex flex-col gap-3 px-5 py-4">
            <p class="m-0 text-[14px] leading-normal whitespace-pre-line text-ink-soft">
              {{ w.body }}
            </p>
            <p
              v-if="w.page"
              class="m-0 text-[12px] text-ink-muted"
            >
              Eingereicht auf
              <NuxtLink
                :to="w.page"
                class="font-mono"
              >{{ w.page }}</NuxtLink>
            </p>

            <div
              class="flex flex-wrap items-center gap-2"
              role="radiogroup"
              :aria-label="`Stand von „${w.title}“`"
            >
              <span class="mr-1 text-[13px] text-ink-muted">Stand</span>
              <EuButton
                v-for="st in WISH_STATUSES"
                :key="st"
                size="s"
                :aria-pressed="w.status === st"
                :disabled="busy === w.id"
                :data-testid="`wish-status-${st}`"
                @click="w.status !== st && save(w, { status: st })"
              >
                {{ WISH_STATUS_LABEL[st] }}
              </EuButton>
              <EuChip
                size="s"
                :variant="wishStatusVariant(w.status)"
                class="ml-auto"
              >
                {{ WISH_STATUS_LABEL[w.status] }}
              </EuChip>
            </div>
            <p
              v-if="w.statusChangedAt"
              class="m-0 font-mono text-[11px] text-ink-dim"
            >
              Stand geändert {{ fmtWhen(w.statusChangedAt) }}<template v-if="w.statusChangedBy">
                · {{ w.statusChangedBy }}
              </template>
            </p>

            <template v-if="drafts[w.id]">
              <EuField
                label="Antwort an die Person"
                size="s"
              >
                <EuInput
                  v-model="drafts[w.id]!.reply"
                  as="textarea"
                  rows="2"
                  maxlength="5000"
                  placeholder="z. B. Kommt mit dem nächsten Update."
                  data-testid="wish-reply"
                />
              </EuField>
              <EuField
                label="Interne Notiz (nur Superuser)"
                size="s"
              >
                <EuInput
                  v-model="drafts[w.id]!.note"
                  as="textarea"
                  rows="2"
                  maxlength="5000"
                  data-testid="wish-note"
                />
              </EuField>
            </template>
            <div class="flex flex-wrap items-center justify-end gap-2">
              <EuButton
                v-if="confirmDelete !== w.id"
                size="s"
                variant="danger"
                :aria-label="`${w.title} löschen`"
                @click="confirmDelete = w.id"
              >
                Löschen
              </EuButton>
              <template v-else>
                <EuButton
                  size="s"
                  variant="ghost"
                  @click="confirmDelete = null"
                >
                  Abbrechen
                </EuButton>
                <EuButton
                  size="s"
                  variant="danger"
                  :disabled="busy === w.id"
                  data-testid="wish-delete-confirm"
                  @click="remove(w)"
                >
                  Wirklich löschen
                </EuButton>
              </template>
              <EuButton
                size="s"
                variant="primary"
                :disabled="busy === w.id || !dirty(w)"
                data-testid="wish-save"
                @click="saveTexts(w)"
              >
                Speichern
              </EuButton>
            </div>
          </div>
        </li>
      </ol>
    </div>
  </PortalPage>
</template>

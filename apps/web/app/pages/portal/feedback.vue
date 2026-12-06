<script setup lang="ts">
/*
 * Feedback & Wünsche zum Portal: Jedes Mitglied reicht einen Wunsch, einen Fehler oder Feedback ein (Knopf „Feedback“
 * im Seitenkopf, merkt sich die Seite, von der man kam) und sieht darunter die eigenen Einreichungen mit Stand und
 * Antwort. Alle Einreichungen sehen nur Superuser unter 06.9 Wünsche.
 */
import { apiError, fmtWhen } from '~/utils/format'
import { WISH_KIND_LABEL, WISH_KIND_OPTIONS, WISH_STATUS_LABEL, type WishKind, type WishStatus, wishKindVariant, wishStatusVariant } from '~/utils/wishes'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Feedback & Wünsche · EUDEF', robots: 'noindex' })

interface MyWish {
  id: number
  kind: WishKind
  title: string
  body: string
  page: string | null
  status: WishStatus
  reply: string | null
  createdAt: string
  statusChangedAt: string | null
}

const route = useRoute()
const toast = useToast()
const { data, refresh } = await useFetch<{ wishes: MyWish[] }>('/api/wishes')

const from = computed(() => {
  const v = typeof route.query.von === 'string' ? route.query.von : ''
  return v.startsWith('/portal') && !v.startsWith('/portal/feedback') ? v : ''
})
const draft = reactive({ kind: 'wish' as WishKind, title: '', body: '', withPage: true })
const sending = ref(false)

async function submit() {
  sending.value = true
  try {
    await $fetch('/api/wishes', {
      method: 'POST',
      body: { kind: draft.kind, title: draft.title, body: draft.body, page: draft.withPage ? from.value : '' },
    })
    toast.add({ title: 'Danke! Dein Eintrag ist angekommen.', color: 'success' })
    draft.title = ''
    draft.body = ''
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    sending.value = false
  }
}

onMounted(() => {
  // Sprung aus einer Benachrichtigung (#w12)
  if (route.hash) document.querySelector(route.hash)?.scrollIntoView({ block: 'center' })
})
</script>

<template>
  <PortalPage
    title="Feedback & Wünsche"
    crumb="Feedback"
  >
    <div class="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
      <EuCard label="NEUER EINTRAG">
        <form
          class="flex flex-col gap-4 px-5 py-4"
          data-testid="wish-form"
          @submit.prevent="submit"
        >
          <p class="m-0 text-[14px] text-ink-soft">
            Dir fehlt etwas im Portal, etwas klemmt oder du hast eine Idee? Schreib es hier rein. Die Einträge landen
            direkt bei den Superusern; du siehst rechts, was daraus geworden ist.
          </p>
          <div
            class="grid grid-cols-1 gap-2 sm:grid-cols-3"
            role="radiogroup"
            aria-label="Art"
          >
            <button
              v-for="k in WISH_KIND_OPTIONS"
              :key="k.key"
              type="button"
              role="radio"
              :aria-checked="draft.kind === k.key"
              class="flex cursor-pointer flex-col items-start gap-0.5 rounded-md border bg-bg px-3.5 py-3 text-left font-sans text-ink"
              :class="draft.kind === k.key ? 'border-accent shadow-[inset_0_0_0_1px_var(--accent)]' : 'border-line-control hover:border-line-strong'"
              :data-testid="`wish-kind-${k.key}`"
              @click="draft.kind = k.key"
            >
              <span class="text-[14px] font-semibold">{{ k.label }}</span>
              <span class="text-[12px] text-ink-muted">{{ k.hint }}</span>
            </button>
          </div>
          <EuField label="Titel">
            <EuInput
              v-model="draft.title"
              required
              minlength="3"
              maxlength="160"
              :placeholder="draft.kind === 'bug' ? 'z. B. Slot lässt sich nicht tauschen' : draft.kind === 'wish' ? 'z. B. Kalenderansicht für Missionen' : 'Kurz zusammengefasst'"
              data-testid="wish-title"
            />
          </EuField>
          <EuField
            label="Beschreibung"
            :hint="draft.kind === 'bug' ? 'Was hast du gemacht, was ist passiert, was hättest du erwartet?' : 'Je genauer, desto leichter lässt es sich umsetzen.'"
          >
            <EuInput
              v-model="draft.body"
              as="textarea"
              rows="7"
              required
              maxlength="5000"
              data-testid="wish-body"
            />
          </EuField>
          <EuCheckLabel
            v-if="from"
            v-model="draft.withPage"
          >
            Seite mitschicken: <span class="font-mono text-[12px] text-ink-muted">{{ from }}</span>
          </EuCheckLabel>
          <div class="flex justify-end">
            <EuButton
              type="submit"
              variant="primary"
              :disabled="sending || draft.title.trim().length < 3 || !draft.body.trim()"
              data-testid="wish-submit"
            >
              Absenden
            </EuButton>
          </div>
        </form>
      </EuCard>

      <EuCard label="MEINE EINTRÄGE">
        <template #aside>
          <span class="font-mono text-[11px] text-ink-dim">{{ data?.wishes.length ?? 0 }}</span>
        </template>
        <p
          v-if="!data?.wishes.length"
          class="m-0 px-5 py-6 text-[14px] text-ink-muted"
        >
          Du hast noch nichts eingereicht.
        </p>
        <ol
          v-else
          class="m-0 flex list-none flex-col p-0"
        >
          <li
            v-for="w in data.wishes"
            :id="`w${w.id}`"
            :key="w.id"
            class="flex flex-col gap-2 border-b border-line px-5 py-4 last:border-b-0"
            data-testid="my-wish"
          >
            <div class="flex flex-wrap items-center gap-2">
              <EuChip
                size="s"
                :variant="wishKindVariant(w.kind)"
              >
                {{ WISH_KIND_LABEL[w.kind] }}
              </EuChip>
              <EuChip
                size="s"
                :variant="wishStatusVariant(w.status)"
                data-testid="my-wish-status"
              >
                {{ WISH_STATUS_LABEL[w.status] }}
              </EuChip>
              <span class="text-[15px] font-semibold">{{ w.title }}</span>
              <span class="ml-auto font-mono text-[11px] text-ink-dim">{{ fmtWhen(w.createdAt) }}</span>
            </div>
            <p class="m-0 line-clamp-4 text-[13px] whitespace-pre-line text-ink-muted">
              {{ w.body }}
            </p>
            <div
              v-if="w.reply"
              class="rounded-md border border-line border-l-2 border-l-accent bg-surface-100 px-3.5 py-2.5"
              data-testid="my-wish-reply"
            >
              <EuLabel
                as="p"
                class="m-0"
              >
                ANTWORT<template v-if="w.statusChangedAt">
                  · {{ fmtWhen(w.statusChangedAt) }}
                </template>
              </EuLabel>
              <p class="m-0 mt-1 text-[14px] whitespace-pre-line text-ink-soft">
                {{ w.reply }}
              </p>
            </div>
          </li>
        </ol>
      </EuCard>
    </div>
  </PortalPage>
</template>

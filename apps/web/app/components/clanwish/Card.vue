<script setup lang="ts">
/*
 * Wunschwand: ein Wunsch als Karte. Links +1 (nicht bei eigenen), rechts Thema, Stand, Text, Absender, Antwort der
 * Leitung und Kommentare. Eigene Wünsche lassen sich bearbeiten oder löschen, solange die Leitung nichts getan hat.
 * Verwaltende öffnen über „Bearbeiten (Leitung)“ den Verwalten-Dialog.
 */
import { CLAN_WISH, type ClanWishTopic } from '@eudef/domain'
import { type ClanWishItem, clanWishVariant } from '~/utils/clan-wishes'
import { apiError, fmtAgo } from '~/utils/format'

const props = defineProps<{ wish: ClanWishItem, topics: readonly ClanWishTopic[], comments: boolean, canManage: boolean, highlight?: boolean }>()
const emit = defineEmits<{ changed: [], manage: [wish: ClanWishItem] }>()

const toast = useToast()
const busy = ref(false)
const showComments = ref(false)
const comment = ref('')
const editing = ref(false)
const editText = ref('')

const topicName = computed(() => props.topics.find(t => t.id === props.wish.topic)?.name ?? '')
const closed = computed(() => props.wish.status === 'merged' || props.wish.hidden)

async function act(body: Record<string, unknown>, ok?: string) {
  if (busy.value) return false
  busy.value = true
  try {
    await $fetch(`/api/clan-wishes/${props.wish.id}`, { method: 'POST', body })
    if (ok) toast.add({ title: ok, color: 'success' })
    emit('changed')
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    busy.value = false
  }
}

const vote = () => act({ action: 'vote', on: !props.wish.voted })
async function sendComment() {
  if (!comment.value.trim()) return
  if (await act({ action: 'comment', text: comment.value })) comment.value = ''
}
function startEdit() {
  editText.value = props.wish.text
  editing.value = true
}
async function saveEdit() {
  if (await act({ action: 'edit', text: editText.value }, 'Wunsch geändert')) editing.value = false
}
async function remove() {
  await act({ action: 'delete' }, 'Wunsch gelöscht')
}
</script>

<template>
  <article
    :id="`wunsch-${wish.id}`"
    class="grid grid-cols-[58px_minmax(0,1fr)] overflow-hidden rounded-md border bg-surface-200 scroll-mt-24"
    :class="[highlight ? 'border-accent shadow-[0_0_0_2px_var(--accent)]' : wish.mine ? 'border-line-strong' : 'border-line', wish.hidden ? 'opacity-70' : '']"
    :data-testid="`clanwish-${wish.id}`"
  >
    <button
      type="button"
      class="flex cursor-pointer flex-col items-center gap-0.5 border-0 border-r border-line bg-surface-100 py-3.5 font-sans text-ink-muted hover:text-accent-text disabled:cursor-default disabled:opacity-60 aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
      :aria-pressed="wish.voted"
      :disabled="wish.mine || closed || busy"
      :title="wish.mine ? 'Eigene Wünsche kannst du nicht unterstützen' : wish.voted ? '+1 zurücknehmen' : 'Unterstützen'"
      :aria-label="`+1, bisher ${wish.votes}`"
      data-testid="clanwish-vote"
      @click="vote"
    >
      <EuGlyph
        name="chevron-up"
        class="text-[12px]"
      />
      <span
        class="font-display text-[20px] leading-none font-bold"
        :class="wish.voted ? 'text-accent-text' : 'text-ink'"
        data-testid="clanwish-votes"
      >{{ wish.votes }}</span>
      <span class="font-mono text-[9.5px] tracking-[0.12em]">+1</span>
    </button>
    <div class="flex min-w-0 flex-col gap-2.5 px-4 py-3.5">
      <div class="flex flex-wrap items-center gap-1.5">
        <EuChip
          v-if="topicName"
          size="s"
          variant="muted"
          class="normal-case tracking-normal font-sans"
        >
          {{ topicName }}
        </EuChip>
        <EuChip
          size="s"
          :variant="clanWishVariant(wish.status)"
          data-testid="clanwish-status"
        >
          {{ wish.statusLabel }}<template v-if="wish.ticketKey">
            · {{ wish.ticketKey }}
          </template>
        </EuChip>
        <EuChip
          v-if="wish.hidden"
          size="s"
          variant="danger"
        >
          Ausgeblendet
        </EuChip>
      </div>
      <form
        v-if="editing"
        class="flex flex-col gap-2"
        @submit.prevent="saveEdit"
      >
        <EuInput
          v-model="editText"
          as="textarea"
          rows="3"
          :maxlength="CLAN_WISH.textMax"
          aria-label="Wunsch bearbeiten"
          data-testid="clanwish-edit-text"
        />
        <div class="flex gap-2">
          <EuButton
            type="submit"
            size="s"
            variant="primary"
            :disabled="busy"
            data-testid="clanwish-edit-save"
          >
            Speichern
          </EuButton>
          <EuButton
            size="s"
            variant="ghost"
            @click="editing = false"
          >
            Abbrechen
          </EuButton>
        </div>
      </form>
      <p
        v-else
        class="m-0 text-[14.5px] leading-[1.5] whitespace-pre-line text-ink [overflow-wrap:anywhere]"
        data-testid="clanwish-text-view"
      >
        {{ wish.text }}
      </p>
      <p class="m-0 font-mono text-[12px] text-ink-dim">
        <span data-testid="clanwish-author">{{ wish.author }}</span><template v-if="wish.anonymous && (wish.mine || canManage)">
          (anonym)
        </template><template v-if="wish.mine">
          · <span class="text-accent-text">dein Wunsch</span>
        </template> · {{ fmtAgo(wish.createdAt) }}<template v-if="wish.editedAt">
          · bearbeitet
        </template>
      </p>
      <EuNotice
        v-if="wish.hidden && wish.hiddenReason"
        variant="danger"
        class="text-[13px]"
      >
        Ausgeblendet: {{ wish.hiddenReason }}
      </EuNotice>
      <div
        v-if="wish.answer"
        class="rounded-r-sm border-l-[3px] px-3 py-2 text-[13.5px] text-ink-soft"
        :class="wish.status === 'done' ? 'border-ok-text bg-[rgba(127,209,174,0.10)]' : wish.status === 'no' ? 'border-ink-dim bg-surface-300' : 'border-accent bg-accent-soft'"
        data-testid="clanwish-answer"
      >
        <span
          class="mb-0.5 block font-mono text-[10.5px] tracking-[0.1em] uppercase"
          :class="wish.status === 'done' ? 'text-ok-text' : wish.status === 'no' ? 'text-ink-muted' : 'text-accent-text'"
        >Antwort der Leitung · {{ wish.answeredBy }} · {{ fmtAgo(wish.answeredAt) }}</span>
        {{ wish.answer }}
        <NuxtLink
          v-if="wish.ticketKey && wish.mine"
          to="/portal/feedback"
          class="text-accent-text"
        >Zum Ticket</NuxtLink>
      </div>
      <p
        v-if="wish.status === 'merged' && wish.mergedIntoId"
        class="m-0 text-[13px] text-ink-muted"
      >
        Zusammengeführt mit <a
          :href="`#wunsch-${wish.mergedIntoId}`"
          class="text-accent-text"
        >Wunsch #{{ wish.mergedIntoId }}</a>; Stimmen und Kommentare zählen dort.
      </p>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px]">
        <button
          v-if="comments && !closed || wish.comments.length"
          type="button"
          class="cursor-pointer border-0 bg-transparent p-0 font-sans text-[12.5px] font-medium text-accent-text hover:underline"
          :aria-expanded="showComments"
          data-testid="clanwish-comments-toggle"
          @click="showComments = !showComments"
        >
          {{ showComments ? 'Kommentare zuklappen' : wish.comments.length ? `${wish.comments.length} ${wish.comments.length === 1 ? 'Kommentar' : 'Kommentare'}` : 'Kommentieren' }}
        </button>
        <template v-if="wish.editable && !editing">
          <button
            type="button"
            class="cursor-pointer border-0 bg-transparent p-0 font-sans text-[12.5px] text-ink-muted hover:text-ink"
            data-testid="clanwish-edit"
            @click="startEdit"
          >
            Bearbeiten
          </button>
          <button
            type="button"
            class="cursor-pointer border-0 bg-transparent p-0 font-sans text-[12.5px] text-danger-text hover:underline"
            data-testid="clanwish-delete"
            @click="remove"
          >
            Löschen
          </button>
        </template>
        <button
          v-if="canManage"
          type="button"
          class="ml-auto cursor-pointer border-0 bg-transparent p-0 font-sans text-[12.5px] font-medium text-accent-text hover:underline"
          data-testid="clanwish-manage"
          @click="emit('manage', wish)"
        >
          Bearbeiten (Leitung)
        </button>
      </div>
      <div
        v-if="showComments"
        class="flex flex-col gap-2 border-t border-line pt-2.5"
        data-testid="clanwish-comments"
      >
        <div
          v-for="c in wish.comments"
          :key="c.id"
          class="text-[13px] text-ink-muted"
        >
          <b class="font-semibold text-ink">{{ c.author }}</b> · <span class="text-ink-dim">{{ fmtAgo(c.createdAt) }}</span>
          <button
            v-if="c.mine || canManage"
            type="button"
            class="ml-1.5 cursor-pointer border-0 bg-transparent p-0 text-[12px] text-ink-dim hover:text-danger-text"
            :aria-label="`Kommentar von ${c.author} löschen`"
            @click="act({ action: 'deleteComment', commentId: c.id })"
          >
            löschen
          </button>
          <span class="block whitespace-pre-line [overflow-wrap:anywhere]">{{ c.text }}</span>
        </div>
        <form
          v-if="comments && !closed"
          class="flex gap-2"
          @submit.prevent="sendComment"
        >
          <EuInput
            v-model="comment"
            size="s"
            class="min-w-0 flex-1"
            :maxlength="CLAN_WISH.commentMax"
            placeholder="Kurz kommentieren …"
            aria-label="Kommentar"
            data-testid="clanwish-comment-input"
          />
          <EuButton
            type="submit"
            size="s"
            :disabled="busy || !comment.trim()"
            data-testid="clanwish-comment-send"
          >
            Senden
          </EuButton>
        </form>
      </div>
    </div>
  </article>
</template>

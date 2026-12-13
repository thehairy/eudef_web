<script setup lang="ts">
/*
 * Wunschwand: ein Wunsch in der Schublade rechts (aus Liste, Pinnwand oder per #wunsch-<id>). Oben +1, Thema, Stand,
 * Text und Absender; darunter die Stand-Leiste Neu → Wird besprochen → Geplant → Umgesetzt, die Antwort der Leitung
 * und alle Kommentare. Eigene Wünsche lassen sich bearbeiten oder löschen, solange die Leitung nichts getan hat;
 * Verwaltende öffnen „Bearbeiten (Leitung)“.
 */
import { CLAN_WISH, type ClanWishTopic } from '@eudef/domain'
import { CLAN_WISH_FLOW, type ClanWishItem, clanWishTone, clanWishVariant } from '~/utils/clan-wishes'
import { apiError, fmtAgo } from '~/utils/format'

const props = defineProps<{ wish: ClanWishItem, topics: readonly ClanWishTopic[], comments: boolean, canManage: boolean }>()
const emit = defineEmits<{ close: [], changed: [], manage: [wish: ClanWishItem], open: [id: number] }>()

const toast = useToast()
const busy = ref(false)
const comment = ref('')
const editing = ref(false)
const editText = ref('')

const topicName = computed(() => props.topics.find(t => t.id === props.wish.topic)?.name ?? '')
const tone = computed(() => clanWishTone(props.topics, props.wish.topic))
const closed = computed(() => props.wish.status === 'merged' || props.wish.hidden)
const step = computed(() => (CLAN_WISH_FLOW as readonly string[]).indexOf(props.wish.status))
const STEP_LABEL = { new: 'Neu', talk: 'Wird besprochen', plan: 'Geplant', done: 'Umgesetzt' } as const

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
  if (await act({ action: 'delete' }, 'Wunsch gelöscht')) emit('close')
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !busy.value) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[55] flex justify-end bg-black/45"
      @click.self="emit('close')"
    >
      <aside
        :id="`wunsch-${wish.id}`"
        class="flex h-full w-[min(560px,100%)] flex-col border-l border-line-strong bg-surface-100"
        role="dialog"
        aria-modal="true"
        :aria-label="`Wunsch #${wish.id}`"
        :data-testid="`clanwish-detail`"
      >
        <div class="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <EuLabel>WUNSCH #{{ wish.id }}</EuLabel>
          <EuButton
            size="icon"
            variant="ghost"
            aria-label="Schließen"
            data-testid="clanwish-detail-close"
            @click="emit('close')"
          >
            <EuGlyph name="x" />
          </EuButton>
        </div>
        <div class="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <div class="flex items-start gap-4">
            <ClanwishVote
              :wish="wish"
              size="big"
              @changed="emit('changed')"
            />
            <div class="flex min-w-0 flex-col gap-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  v-if="topicName"
                  class="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-muted"
                ><i
                  class="inline-block size-2 rounded-xs"
                  :class="tone.dot"
                />{{ topicName }}</span>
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
                class="m-0 text-[17px] leading-[1.45] whitespace-pre-line text-ink [overflow-wrap:anywhere]"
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
            </div>
          </div>

          <ol
            v-if="step >= 0"
            class="m-0 flex list-none overflow-hidden rounded-md border border-line p-0"
            aria-label="Stand"
            data-testid="clanwish-steps"
          >
            <li
              v-for="(k, i) in CLAN_WISH_FLOW"
              :key="k"
              class="flex-1 border-l border-line px-1 py-2 text-center font-mono text-[10.5px] tracking-[0.06em] uppercase first:border-l-0"
              :class="i < step ? 'bg-surface-300 text-ink-muted' : i === step ? 'bg-accent font-bold text-on-accent' : 'bg-bg text-ink-dim'"
              :aria-current="i === step ? 'step' : undefined"
            >
              {{ STEP_LABEL[k] }}
            </li>
          </ol>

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
            Zusammengeführt mit <button
              type="button"
              class="cursor-pointer border-0 bg-transparent p-0 text-[13px] text-accent-text hover:underline"
              @click="emit('open', wish.mergedIntoId)"
            >
              Wunsch #{{ wish.mergedIntoId }}
            </button>; Stimmen und Kommentare zählen dort.
          </p>

          <div
            v-if="wish.editable && !editing || canManage"
            class="flex flex-wrap items-center gap-2"
          >
            <template v-if="wish.editable && !editing">
              <EuButton
                size="s"
                variant="secondary"
                data-testid="clanwish-edit"
                @click="startEdit"
              >
                Bearbeiten
              </EuButton>
              <EuButton
                size="s"
                variant="danger"
                :disabled="busy"
                data-testid="clanwish-delete"
                @click="remove"
              >
                Löschen
              </EuButton>
            </template>
            <EuButton
              v-if="canManage"
              size="s"
              variant="secondary"
              class="ml-auto"
              data-testid="clanwish-manage"
              @click="emit('manage', wish)"
            >
              Bearbeiten (Leitung)
            </EuButton>
          </div>

          <section
            v-if="comments || wish.comments.length"
            class="flex flex-col gap-2.5 border-t border-line pt-3.5"
            data-testid="clanwish-comments"
          >
            <EuLabel>KOMMENTARE · {{ wish.comments.length }}</EuLabel>
            <div
              v-for="c in wish.comments"
              :key="c.id"
              class="text-[13.5px] leading-[1.45] text-ink-muted"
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
            <p
              v-if="!wish.comments.length"
              class="m-0 text-[13px] text-ink-dim"
            >
              Noch keine Kommentare.
            </p>
            <form
              v-if="comments && !closed"
              class="flex gap-2"
              @submit.prevent="sendComment"
            >
              <EuInput
                v-model="comment"
                class="min-w-0 flex-1"
                :maxlength="CLAN_WISH.commentMax"
                placeholder="Kurz kommentieren …"
                aria-label="Kommentar"
                data-testid="clanwish-comment-input"
              />
              <EuButton
                type="submit"
                :disabled="busy || !comment.trim()"
                data-testid="clanwish-comment-send"
              >
                Senden
              </EuButton>
            </form>
          </section>
        </div>
      </aside>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
/*
 * Wunschwand verwalten (Recht „Wunschwand verwalten“): Stand und Antwort setzen (genau eine Glocken-Nachricht je
 * Speichern; Unterstützer nur bei Umgesetzt, Nicht geplant oder Portal-Ticket), als Portal-Ticket übernehmen,
 * zusammenführen, ausblenden mit Grund oder löschen.
 */
import { CLAN_WISH, CLAN_WISH_MANUAL_STATUSES, CLAN_WISH_STATUS_LABEL, type ClanWishStatus, isClanWishFinal } from '@eudef/domain'
import { type ClanWishItem, clanWishVariant } from '~/utils/clan-wishes'
import { apiError, fmtAgo } from '~/utils/format'

const props = defineProps<{ wish: ClanWishItem, others: readonly ClanWishItem[] }>()
const emit = defineEmits<{ close: [], changed: [] }>()

const toast = useToast()
const busy = ref(false)
const manual = (CLAN_WISH_MANUAL_STATUSES as readonly string[]).includes(props.wish.status)
const status = ref<ClanWishStatus>(manual ? props.wish.status : 'talk')
const answer = ref(props.wish.answer)
const more = ref<'' | 'ticket' | 'merge' | 'hide'>('')
const note = ref('')
const mergeInto = ref<number | ''>('')
const reason = ref('')

const changed = computed(() => (manual && status.value !== props.wish.status) || answer.value.trim() !== props.wish.answer)
const preview = computed(() => {
  if (!changed.value) return 'Noch nichts geändert.'
  const who = props.wish.author === 'Ehemaliges Mitglied' ? '' : props.wish.anonymous ? 'die Person (anonym)' : props.wish.author
  const voters = isClanWishFinal(status.value) ? props.wish.votes : 0
  const parts = [who, voters ? `${voters} Unterstützer` : ''].filter(Boolean)
  if (!parts.length) return 'Niemand bekommt eine Nachricht (ohne Absender und ohne Unterstützer).'
  return `Beim Speichern bekommt ${parts.join(' und ')} genau eine Glocken-Nachricht.`
})
const mergeTargets = computed(() => props.others.filter(o => o.id !== props.wish.id && o.status !== 'merged' && !o.hidden))

async function post(body: Record<string, unknown>, ok: string) {
  if (busy.value) return
  busy.value = true
  try {
    const r = await $fetch<{ ticketKey?: string }>(`/api/clan-wishes/${props.wish.id}`, { method: 'POST', body })
    toast.add({ title: r.ticketKey ? `${ok}: ${r.ticketKey}` : ok, color: 'success' })
    emit('changed')
    emit('close')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const save = () => (changed.value ? post({ action: 'manage', status: status.value, answer: answer.value }, 'Gespeichert') : emit('close'))
const toTicket = () => post({ action: 'ticket', note: note.value }, 'Als Portal-Ticket übernommen')
const merge = () => mergeInto.value && post({ action: 'merge', intoId: Number(mergeInto.value) }, 'Zusammengeführt')
const hide = () => post({ action: 'hide', reason: reason.value }, 'Ausgeblendet')
const unhide = () => post({ action: 'unhide' }, 'Wieder sichtbar')
const remove = () => post({ action: 'delete' }, 'Wunsch gelöscht')

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !busy.value) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[60] flex justify-end bg-black/60"
      @click.self="!busy && emit('close')"
    >
      <aside
        class="flex h-full w-[min(560px,100%)] flex-col border-l border-line-strong bg-surface-100"
        role="dialog"
        aria-modal="true"
        :aria-label="`Wunsch #${wish.id} verwalten`"
        data-testid="clanwish-manage-dialog"
      >
        <div class="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div class="flex flex-col gap-1.5">
            <EuLabel>WUNSCH #{{ wish.id }}</EuLabel>
            <div class="flex flex-wrap gap-1.5">
              <EuChip
                size="s"
                :variant="clanWishVariant(wish.status)"
              >
                {{ wish.statusLabel }}
              </EuChip>
              <EuChip
                v-if="wish.hidden"
                size="s"
                variant="danger"
              >
                Ausgeblendet
              </EuChip>
            </div>
          </div>
          <EuButton
            size="icon"
            variant="ghost"
            aria-label="Schließen"
            :disabled="busy"
            @click="emit('close')"
          >
            ×
          </EuButton>
        </div>
        <div class="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <p class="m-0 text-[15px] leading-[1.55] whitespace-pre-line text-ink [overflow-wrap:anywhere]">
            {{ wish.text }}
          </p>
          <p class="m-0 text-[12.5px] text-ink-muted">
            Von <b class="text-ink">{{ wish.author }}</b><template v-if="wish.anonymous">
              (anonym eingereicht, andere sehen „Anonym“)
            </template> · {{ fmtAgo(wish.createdAt) }} · {{ wish.votes }} × +1 · {{ wish.comments.length }} {{ wish.comments.length === 1 ? 'Kommentar' : 'Kommentare' }}
          </p>
          <EuField
            v-if="manual"
            label="Stand"
          >
            <EuInput
              v-model="status"
              as="select"
              data-testid="clanwish-manage-status"
            >
              <option
                v-for="st in CLAN_WISH_MANUAL_STATUSES"
                :key="st"
                :value="st"
              >
                {{ CLAN_WISH_STATUS_LABEL[st] }}
              </option>
            </EuInput>
          </EuField>
          <EuField
            label="Antwort der Leitung"
            hint="Steht öffentlich unter dem Wunsch. Ein, zwei Sätze reichen."
          >
            <EuInput
              v-model="answer"
              as="textarea"
              rows="4"
              :maxlength="CLAN_WISH.answerMax"
              data-testid="clanwish-manage-answer"
            />
          </EuField>
          <EuNotice
            variant="info"
            data-testid="clanwish-manage-preview"
          >
            {{ preview }}
          </EuNotice>
          <div class="flex flex-col gap-2 border-t border-line pt-3">
            <EuLabel>WEITERE AKTIONEN</EuLabel>
            <div class="flex flex-wrap gap-2">
              <EuButton
                v-if="!wish.ticketKey"
                size="s"
                :aria-pressed="more === 'ticket'"
                data-testid="clanwish-more-ticket"
                @click="more = more === 'ticket' ? '' : 'ticket'"
              >
                Als Portal-Ticket übernehmen
              </EuButton>
              <EuButton
                v-if="wish.status !== 'merged'"
                size="s"
                :aria-pressed="more === 'merge'"
                data-testid="clanwish-more-merge"
                @click="more = more === 'merge' ? '' : 'merge'"
              >
                Zusammenführen
              </EuButton>
              <EuButton
                v-if="!wish.hidden"
                size="s"
                :aria-pressed="more === 'hide'"
                data-testid="clanwish-more-hide"
                @click="more = more === 'hide' ? '' : 'hide'"
              >
                Ausblenden
              </EuButton>
              <EuButton
                v-else
                size="s"
                :disabled="busy"
                data-testid="clanwish-unhide"
                @click="unhide"
              >
                Wieder einblenden
              </EuButton>
              <EuButton
                size="s"
                variant="danger"
                :disabled="busy"
                data-testid="clanwish-admin-delete"
                @click="remove"
              >
                Löschen
              </EuButton>
            </div>
            <form
              v-if="more === 'ticket'"
              class="flex flex-col gap-2"
              @submit.prevent="toTicket"
            >
              <p class="m-0 text-[12.5px] text-ink-muted">
                Legt ein Ticket (WUN) unter Feedback &amp; Wünsche an, im Namen der Person; sie sieht es dort. Der Wunsch
                bekommt den Stand „Portal-Ticket“ und eine Antwort mit der Ticketnummer.
              </p>
              <EuInput
                v-model="note"
                as="textarea"
                rows="2"
                placeholder="Notiz fürs Ticket (optional)"
              />
              <EuButton
                type="submit"
                size="s"
                variant="primary"
                class="self-start"
                :disabled="busy"
                data-testid="clanwish-ticket"
              >
                Ticket anlegen
              </EuButton>
            </form>
            <form
              v-if="more === 'merge'"
              class="flex flex-col gap-2"
              @submit.prevent="merge"
            >
              <p class="m-0 text-[12.5px] text-ink-muted">
                Für doppelte Wünsche: Stimmen und Kommentare wandern zum gewählten Wunsch, die Person bekommt eine Nachricht.
              </p>
              <EuInput
                v-model="mergeInto"
                as="select"
                data-testid="clanwish-merge-target"
              >
                <option value="">
                  Wunsch wählen …
                </option>
                <option
                  v-for="o in mergeTargets"
                  :key="o.id"
                  :value="o.id"
                >
                  #{{ o.id }} · {{ o.text.length > 70 ? `${o.text.slice(0, 67)}…` : o.text }}
                </option>
              </EuInput>
              <EuButton
                type="submit"
                size="s"
                variant="primary"
                class="self-start"
                :disabled="busy || !mergeInto"
                data-testid="clanwish-merge"
              >
                Zusammenführen
              </EuButton>
            </form>
            <form
              v-if="more === 'hide'"
              class="flex flex-col gap-2"
              @submit.prevent="hide"
            >
              <EuInput
                v-model="reason"
                :maxlength="CLAN_WISH.reasonMax"
                placeholder="Grund (die Person sieht ihn)"
                data-testid="clanwish-hide-reason"
              />
              <EuButton
                type="submit"
                size="s"
                variant="primary"
                class="self-start"
                :disabled="busy || !reason.trim()"
                data-testid="clanwish-hide"
              >
                Ausblenden
              </EuButton>
            </form>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2.5 border-t border-line px-5 py-3.5">
          <EuButton
            variant="primary"
            :disabled="busy"
            data-testid="clanwish-manage-save"
            @click="save"
          >
            Speichern
          </EuButton>
          <EuButton
            variant="ghost"
            :disabled="busy"
            @click="emit('close')"
          >
            Abbrechen
          </EuButton>
          <span class="ml-auto text-[12px] text-ink-dim">Eine Benachrichtigung je Speichern</span>
        </div>
      </aside>
    </div>
  </Teleport>
</template>

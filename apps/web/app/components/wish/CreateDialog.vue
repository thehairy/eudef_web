<script setup lang="ts">
/*
 * Ticket direkt im Ticket-Board anlegen (Entwicklerportal › 09 Tickets), ohne Umweg über „Feedback“: Art, Titel,
 * Beschreibung, Stand, Priorität, Zuständig und Dateien. Die anlegende Person gilt als Einreichende; niemand wird
 * benachrichtigt. Browser und Bildschirm gehen hier nicht mit (wer anlegt, hat den Fehler meist nicht selbst).
 */
import { apiError } from '~/utils/format'
import {
  type StagedFile, WISH_KIND_OPTIONS, WISH_KIND_PREFIX, WISH_PRIORITIES, WISH_PRIORITY_LABEL, WISH_STATUS_LABEL, type WishKind,
  type WishPriority, wishKeyClass,
} from '~/utils/wishes'

const props = defineProps<{ superusers: { id: number, name: string }[], myId: number | null }>()
const emit = defineEmits<{ close: [], created: [key: string] }>()
const toast = useToast()

const START = ['new', 'planned', 'progress'] as const
const d = reactive({
  kind: 'wish' as WishKind,
  title: '',
  body: '',
  status: 'new' as (typeof START)[number],
  priority: 'mid' as WishPriority,
  assigneeId: props.superusers.some(s => s.id === props.myId) ? props.myId : null as number | null,
  files: [] as StagedFile[],
})
const busy = ref(false)
const uploading = computed(() => d.files.some(f => !f.id && !f.error))
const ready = computed(() => d.title.trim().length >= 3 && !!d.body.trim() && !uploading.value && !busy.value)
const dirty = computed(() => !!d.title.trim() || !!d.body.trim() || d.files.length > 0)

async function save() {
  if (!ready.value) return
  busy.value = true
  try {
    const r = await $fetch<{ id: number, key: string }>('/api/admin/wishes', {
      method: 'POST',
      body: {
        kind: d.kind, title: d.title, body: d.body, status: d.status, priority: d.priority, assigneeId: d.assigneeId,
        fileIds: d.files.filter(f => f.id).map(f => f.id),
      },
    })
    toast.add({ title: `${r.key} angelegt.`, color: 'success' })
    emit('created', r.key)
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const askClose = ref(false)
function tryClose() {
  if (dirty.value && !askClose.value) askClose.value = true
  else emit('close')
}
defineExpose({ tryClose })
</script>

<template>
  <div
    class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
    @click.self="tryClose"
  >
    <form
      class="flex w-[min(640px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Neues Ticket"
      data-testid="wish-create-dialog"
      @submit.prevent="save"
    >
      <div class="flex items-center gap-3">
        <EuLabel>NEUES TICKET</EuLabel>
        <span class="flex-1" />
        <EuButton
          size="s"
          aria-label="Schließen"
          @click="tryClose"
        >
          Schließen ✕
        </EuButton>
      </div>
      <EuNotice
        v-if="askClose"
        variant="warn"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="flex-1">Entwurf verwerfen?</span>
          <EuButton
            size="s"
            @click="askClose = false"
          >
            Weiter schreiben
          </EuButton>
          <EuButton
            size="s"
            variant="danger"
            @click="emit('close')"
          >
            Verwerfen
          </EuButton>
        </div>
      </EuNotice>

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
          :aria-checked="d.kind === k.key"
          class="flex cursor-pointer items-center gap-2 rounded-md border bg-bg px-3.5 py-2.5 text-left font-sans text-[14px] font-semibold text-ink"
          :class="d.kind === k.key ? 'border-accent shadow-[inset_0_0_0_1px_var(--accent)]' : 'border-line-control hover:border-line-strong'"
          :data-testid="`wish-create-kind-${k.key}`"
          @click="d.kind = k.key"
        >
          {{ k.label }}<span
            class="ml-auto font-mono text-[10px]"
            :class="wishKeyClass(k.key)"
          >{{ WISH_KIND_PREFIX[k.key] }}</span>
        </button>
      </div>
      <EuField label="Titel">
        <EuInput
          v-model="d.title"
          required
          minlength="3"
          maxlength="160"
          :placeholder="d.kind === 'bug' ? 'z. B. Slot lässt sich nicht tauschen' : 'Kurz zusammengefasst'"
          data-testid="wish-create-title"
        />
      </EuField>
      <EuField label="Beschreibung">
        <EuInput
          v-model="d.body"
          as="textarea"
          rows="6"
          required
          maxlength="5000"
          :placeholder="d.kind === 'bug' ? 'Was passiert, wie lässt es sich nachstellen, was wäre richtig?' : 'Worum geht es, was soll am Ende gehen?'"
          data-testid="wish-create-body"
        />
      </EuField>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
        <EuField
          label="Stand"
          size="s"
        >
          <EuInput
            v-model="d.status"
            as="select"
            size="s"
            data-testid="wish-create-status"
          >
            <option
              v-for="st in START"
              :key="st"
              :value="st"
            >
              {{ WISH_STATUS_LABEL[st] }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          label="Priorität"
          size="s"
        >
          <EuInput
            v-model="d.priority"
            as="select"
            size="s"
            data-testid="wish-create-priority"
          >
            <option
              v-for="p in WISH_PRIORITIES"
              :key="p"
              :value="p"
            >
              {{ WISH_PRIORITY_LABEL[p] }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          label="Zuständig"
          size="s"
        >
          <EuInput
            v-model="d.assigneeId"
            as="select"
            size="s"
            data-testid="wish-create-assignee"
          >
            <option :value="null">
              Niemand
            </option>
            <option
              v-for="u in superusers"
              :key="u.id"
              :value="u.id"
            >
              {{ u.name }}{{ u.id === myId ? ' (ich)' : '' }}
            </option>
          </EuInput>
        </EuField>
      </div>
      <div class="flex flex-col gap-1.5">
        <span class="text-[13px] text-ink-muted">Dateien (optional)</span>
        <WishFilePicker
          v-model="d.files"
          hint="Screenshot hierher ziehen, mit Strg+V einfügen oder"
        />
      </div>
      <p class="m-0 text-[12px] text-ink-muted">
        Du stehst als einreichende Person drin und siehst das Ticket auch unter „Feedback & Wünsche“. Niemand wird benachrichtigt.
      </p>
      <div class="flex justify-end gap-2">
        <EuButton @click="tryClose">
          Abbrechen
        </EuButton>
        <EuButton
          type="submit"
          variant="primary"
          :disabled="!ready"
          data-testid="wish-create-submit"
        >
          {{ uploading ? 'Lädt hoch …' : 'Ticket anlegen' }}
        </EuButton>
      </div>
    </form>
  </div>
</template>

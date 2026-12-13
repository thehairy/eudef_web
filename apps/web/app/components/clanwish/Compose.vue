<script setup lang="ts">
/*
 * Wunschwand: Wunsch schreiben (WUN-51). Ein Textfeld, optional ein Thema und „Ohne meinen Namen“; kein Titel, keine
 * Pflichtfelder. `compact` (Dashboard): zuerst nur eine Zeile, Thema und Optionen erscheinen beim Hineinklicken.
 */
import { CLAN_WISH, type ClanWishTopic } from '@eudef/domain'
import { apiError } from '~/utils/format'

const props = withDefaults(defineProps<{ topics: readonly ClanWishTopic[], anonymous: boolean, left?: number | null, compact?: boolean, autofocus?: boolean }>(), { left: null, compact: false, autofocus: false })
const emit = defineEmits<{ created: [id: number] }>()

const text = ref('')
const topic = ref('')
const anon = ref(false)
const busy = ref(false)
const open = ref(!props.compact)
const toast = useToast()
const area = useTemplateRef<HTMLTextAreaElement>('area')

const tooShort = computed(() => text.value.trim().length < CLAN_WISH.textMin)
onMounted(() => {
  if (props.autofocus) area.value?.focus()
})

async function send() {
  if (busy.value) return
  if (tooShort.value) {
    toast.add({ title: `Schreib bitte mindestens ${CLAN_WISH.textMin} Zeichen.`, color: 'warning' })
    return
  }
  busy.value = true
  try {
    const r = await $fetch('/api/clan-wishes', { method: 'POST', body: { text: text.value, topic: topic.value, anonymous: anon.value } })
    toast.add({ title: 'Wunsch steht auf der Wunschwand', description: 'Andere können ihn jetzt mit +1 unterstützen.', color: 'success' })
    text.value = ''
    topic.value = ''
    anon.value = false
    if (props.compact) open.value = false
    emit('created', r.id)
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
  <form
    class="flex flex-col gap-3"
    data-testid="clanwish-compose"
    @submit.prevent="send"
  >
    <textarea
      ref="area"
      v-model="text"
      :maxlength="CLAN_WISH.textMax"
      :rows="open ? 3 : 1"
      class="eu-textarea-grip box-border w-full resize-y rounded-md border border-line-control bg-bg px-3 py-2.5 font-sans text-[14px] leading-[1.5] text-ink placeholder:text-ink-dim"
      :placeholder="open ? 'Was wünschst du dir von EUDEF? Missionen, Server, Ausbildung, Events …' : 'Was wünschst du dir von EUDEF?'"
      aria-label="Dein Wunsch"
      data-testid="clanwish-text"
      @focus="open = true"
    />
    <template v-if="open">
      <div
        v-if="topics.length"
        class="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Thema"
      >
        <EuLabel class="mr-1">
          THEMA
        </EuLabel>
        <button
          v-for="t in topics"
          :key="t.id"
          type="button"
          class="min-h-8 cursor-pointer rounded-full border border-line-strong bg-transparent px-3 text-[12px] font-medium text-ink-muted hover:border-accent aria-pressed:border-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
          :aria-pressed="topic === t.id"
          :data-testid="`clanwish-topic-${t.id}`"
          @click="topic = topic === t.id ? '' : t.id"
        >
          {{ t.name }}
        </button>
      </div>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <EuCheckLabel
          v-if="anonymous"
          v-model="anon"
          data-testid="clanwish-anon"
        >
          Ohne meinen Namen
        </EuCheckLabel>
        <span class="ml-auto font-mono text-[11px] text-ink-dim">{{ text.length }} / {{ CLAN_WISH.textMax }}</span>
        <EuButton
          type="submit"
          variant="primary"
          :disabled="busy || left === 0"
          data-testid="clanwish-send"
        >
          Wunsch abschicken
        </EuButton>
      </div>
      <p class="m-0 text-[12px] leading-[1.45] text-ink-dim">
        Alle Mitglieder sehen den Wunsch auf der Wunschwand und können ihn mit +1 unterstützen; die Leitung antwortet dort.
        <template v-if="anon">
          Ohne Namen sehen andere „Anonym“, die Leitung sieht dich trotzdem.
        </template>
        <template v-if="left === 0">
          Für heute ist dein Limit erreicht.
        </template>
        Geht es ums Portal selbst? Dann lieber <NuxtLink
          to="/portal/feedback"
          class="text-accent-text"
        >Portal-Feedback</NuxtLink>.
      </p>
    </template>
  </form>
</template>

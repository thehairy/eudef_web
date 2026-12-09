<script setup lang="ts">
/*
 * Zuständige eines Tickets (nur Superuser, mehrere): Chips mit Entfernen, Auswahl „+ Person“ und „Mir zuweisen“.
 * v-model ist die Liste der Mitglieds-IDs in der Reihenfolge des Hinzufügens.
 */
const model = defineModel<number[]>({ required: true })
const props = defineProps<{ superusers: { id: number, name: string }[], myId: number | null, testid?: string, selfLabel?: string, addLabel?: string, inner?: 'watch' }>()

const nameOf = (id: number) => props.superusers.find(s => s.id === id)?.name ?? '?'
const rest = computed(() => props.superusers.filter(s => !model.value.includes(s.id)))
const canSelf = computed(() => props.myId != null && props.superusers.some(s => s.id === props.myId) && !model.value.includes(props.myId))
function add(id: number) {
  if (!model.value.includes(id)) model.value = [...model.value, id]
}
function remove(id: number) {
  model.value = model.value.filter(x => x !== id)
}
function onPick(e: Event) {
  const el = e.target as HTMLSelectElement
  const id = Number(el.value)
  if (id) add(id)
  el.value = ''
}
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-1.5"
    :data-testid="testid"
  >
    <span
      v-for="id in model"
      :key="id"
      class="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface-300 py-0.5 pr-1 pl-2.5 text-[13px] text-ink"
      :data-testid="inner === 'watch' ? 'ticket-watcher-chip' : 'wish-assignee-chip'"
    >
      {{ nameOf(id) }}{{ id === myId ? ' (ich)' : '' }}
      <button
        type="button"
        class="grid size-5 place-items-center rounded-full text-ink-muted hover:bg-surface-200 hover:text-ink"
        :aria-label="`${nameOf(id)} entfernen`"
        @click="remove(id)"
      >
        <EuGlyph name="x" />
      </button>
    </span>
    <span
      v-if="!model.length"
      class="text-[13px] text-ink-dim"
    >Niemand</span>
    <select
      v-if="rest.length"
      class="box-border min-h-8 max-w-full min-w-0 rounded-md border border-line-control bg-bg px-2 text-[13px] text-ink-soft [color-scheme:dark]"
      :aria-label="addLabel ?? 'Zuständige Person hinzufügen'"
      :data-testid="inner === 'watch' ? 'ticket-watcher-add' : 'wish-assignee-add'"
      @change="onPick"
    >
      <option value="">
        + Person
      </option>
      <option
        v-for="su in rest"
        :key="su.id"
        :value="su.id"
      >
        {{ su.name }}{{ su.id === myId ? ' (ich)' : '' }}
      </option>
    </select>
    <EuButton
      v-if="canSelf"
      size="s"
      variant="ghost"
      :data-testid="inner === 'watch' ? 'ticket-watch-me' : 'wish-assign-me'"
      @click="add(myId!)"
    >
      {{ selfLabel ?? 'Mir zuweisen' }}
    </EuButton>
  </div>
</template>

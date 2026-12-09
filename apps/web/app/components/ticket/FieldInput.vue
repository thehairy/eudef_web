<script setup lang="ts">
/*
 * Eingabe für ein eigenes Feld der Ticket-Konfiguration (Schublade › Weitere Felder). Leer = null.
 * Zahlen bleiben Zahlen, Ja/Nein hat drei Werte (Ja, Nein, leer), Mehrfachauswahl ist eine Liste.
 */
import type { TicketField, TicketFieldValue } from '~/utils/tickets'

const model = defineModel<TicketFieldValue | null | undefined>({ required: true })
const props = defineProps<{ field: TicketField, superusers: { id: number, name: string }[] }>()

const text = computed({
  get: () => (model.value === null || model.value === undefined || Array.isArray(model.value) ? '' : String(model.value)),
  set: (v: string) => {
    const f = props.field
    if (!v.trim()) model.value = null
    else if (f.type === 'number') {
      const n = Number(v.replace(',', '.'))
      model.value = Number.isFinite(n) ? n : v
    }
    else if (f.type === 'person') model.value = Number(v)
    else model.value = v
  },
})
const bool = computed({
  get: () => (model.value === true ? '1' : model.value === false ? '0' : ''),
  set: (v: string) => { model.value = v === '' ? null : v === '1' },
})
const multi = computed(() => (Array.isArray(model.value) ? model.value : []))
function toggle(o: string, on: boolean) {
  const next = on ? [...multi.value, o] : multi.value.filter(x => x !== o)
  model.value = next.length ? props.field.options.filter(x => next.includes(x)) : null
}
const inputType = computed(() => ({ number: 'number', date: 'date', link: 'url' } as Record<string, string>)[props.field.type] ?? 'text')
</script>

<template>
  <div
    v-if="field.type === 'multi'"
    class="flex flex-wrap gap-x-3 gap-y-1"
  >
    <label
      v-for="o in field.options"
      :key="o"
      class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-soft"
    >
      <EuCheck
        class="size-4"
        :checked="multi.includes(o)"
        @change="toggle(o, ($event.target as HTMLInputElement).checked)"
      />
      {{ o }}
    </label>
  </div>
  <EuInput
    v-else-if="field.type === 'bool'"
    v-model="bool"
    as="select"
    size="s"
    :aria-label="field.name"
  >
    <option value="">
      leer
    </option>
    <option value="1">
      Ja
    </option>
    <option value="0">
      Nein
    </option>
  </EuInput>
  <EuInput
    v-else-if="field.type === 'select' || field.type === 'person'"
    v-model="text"
    as="select"
    size="s"
    :aria-label="field.name"
  >
    <option value="">
      {{ field.type === 'person' ? 'niemand' : 'leer' }}
    </option>
    <template v-if="field.type === 'person'">
      <option
        v-for="s in superusers"
        :key="s.id"
        :value="String(s.id)"
      >
        {{ s.name }}
      </option>
    </template>
    <template v-else>
      <option
        v-for="o in field.options"
        :key="o"
        :value="o"
      >
        {{ o }}
      </option>
    </template>
  </EuInput>
  <EuInput
    v-else-if="field.type === 'long'"
    v-model="text"
    as="textarea"
    rows="3"
    maxlength="2000"
    :aria-label="field.name"
  />
  <EuInput
    v-else
    v-model="text"
    size="s"
    :type="inputType"
    :maxlength="field.type === 'text' ? 300 : 2000"
    :aria-label="field.name"
  />
</template>

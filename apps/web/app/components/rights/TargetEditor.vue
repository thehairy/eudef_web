<script setup lang="ts">
/*
 * 06 Adminpanel · Berechtigungen, Reiter „Laufbahnen & Dienstposten“ (Entwurf A „Posten im Fokus“):
 * links alle Laufbahnen und Dienstposten mit Suche und Stern zum Anpinnen, rechts die Funktionen
 * des gewählten Eintrags als Häkchenliste, je Bereich „Alle“/„Keine“ und optional ein Vergleich.
 * Angepinnte Einträge und die Auswahl merkt sich der Browser (localStorage), nicht die Datenbank.
 */
type Perm = { key: string, name: string, area: string, description: string }
type Target = { id: number, name: string, keys: string[] }
type Member = { career: string | null, posts: string[] }
type Kind = 'career' | 'post'
type Entry = { ref: string, kind: Kind, id: number, name: string, keys: string[], members: number }

const props = defineProps<{
  groups: { area: string, perms: Perm[] }[]
  careers: Target[]
  posts: Target[]
  members: Member[]
  busy: string | null
}>()
const emit = defineEmits<{
  grant: [target: Record<string, number>, permissions: string[], on: boolean]
}>()

const STORE_KEY = 'eudef.rights.targets'
const KIND_LABEL: Record<Kind, string> = { career: 'Laufbahn', post: 'Dienstposten' }
const memberText = (n: number) => `${n} ${n === 1 ? 'Mitglied' : 'Mitglieder'}`
const permCount = computed(() => props.groups.reduce((n, g) => n + g.perms.length, 0))

const entries = computed<Entry[]>(() => [
  ...props.careers.map(c => ({ ref: `career:${c.id}`, kind: 'career' as const, id: c.id, name: c.name, keys: c.keys, members: props.members.filter(m => m.career === c.name).length })),
  ...props.posts.map(p => ({ ref: `post:${p.id}`, kind: 'post' as const, id: p.id, name: p.name, keys: p.keys, members: props.members.filter(m => m.posts.includes(p.name)).length })),
])
const byRef = computed(() => new Map(entries.value.map(e => [e.ref, e])))

/* Merken: angepinnt und zuletzt gewählt */
const pins = ref<string[]>([])
const selRef = ref<string | null>(null)
onMounted(() => {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as { pins?: unknown, sel?: unknown } | null
    if (raw && Array.isArray(raw.pins)) pins.value = raw.pins.filter((x): x is string => typeof x === 'string')
    if (raw && typeof raw.sel === 'string') selRef.value = raw.sel
  }
  catch {
    /* kaputter Eintrag: neu anfangen */
  }
})
watch([pins, selRef], () => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ pins: pins.value, sel: selRef.value }))
  }
  catch {
    /* privater Modus: gilt nur bis zum Neuladen */
  }
}, { deep: true })

const selected = computed(() => {
  const s = selRef.value ? byRef.value.get(selRef.value) : undefined
  return s ?? pins.value.map(r => byRef.value.get(r)).find(Boolean) ?? entries.value[0] ?? null
})
function togglePin(ref: string) {
  pins.value = pins.value.includes(ref) ? pins.value.filter(r => r !== ref) : [...pins.value, ref]
}

/* Liste links */
const query = ref('')
const kindFilter = ref<'all' | Kind>('all')
const KIND_FILTERS = [{ key: 'all', label: 'Alle' }, { key: 'career', label: 'Laufbahnen' }, { key: 'post', label: 'Dienstposten' }] as const
const matches = (e: Entry) => {
  const q = query.value.trim().toLocaleLowerCase('de')
  return (!q || e.name.toLocaleLowerCase('de').includes(q)) && (kindFilter.value === 'all' || kindFilter.value === e.kind)
}
const sections = computed(() => {
  const pinned = pins.value.map(r => byRef.value.get(r)).filter((e): e is Entry => !!e && matches(e))
  const rest = entries.value.filter(e => !pins.value.includes(e.ref) && matches(e))
  return [
    { key: 'pinned', title: 'Angepinnt', items: pinned },
    { key: 'career', title: 'Laufbahnen', items: rest.filter(e => e.kind === 'career') },
    { key: 'post', title: 'Dienstposten', items: rest.filter(e => e.kind === 'post') },
  ].filter(s => s.items.length)
})

/* Rechte Seite */
const compareRef = ref('')
const compare = computed(() => (compareRef.value && compareRef.value !== selected.value?.ref ? byRef.value.get(compareRef.value) ?? null : null))
const onlyAssigned = ref(false)
const shownGroups = computed(() => {
  const s = selected.value
  if (!s) return []
  return props.groups.map(g => ({
    area: g.area,
    assigned: g.perms.filter(p => s.keys.includes(p.key)).length,
    total: g.perms.length,
    keys: g.perms.map(p => p.key),
    perms: g.perms.filter(p => !onlyAssigned.value || s.keys.includes(p.key)),
  })).filter(g => g.perms.length)
})
const targetOf = (e: Entry): Record<string, number> => (e.kind === 'career' ? { career: e.id } : { post: e.id })
function setArea(keys: string[], on: boolean) {
  const s = selected.value
  if (!s) return
  const change = keys.filter(k => s.keys.includes(k) !== on)
  if (change.length) emit('grant', targetOf(s), change, on)
}
</script>

<template>
  <div
    class="flex flex-wrap items-start gap-5"
    data-testid="rights-targets"
  >
    <EuCard class="flex min-w-0 flex-[1_1_300px] flex-col lg:sticky lg:top-4 lg:max-w-[360px]">
      <div class="flex flex-col gap-2.5 border-b border-line px-4 py-3.5">
        <EuField>
          Suchen<EuInput
            v-model="query"
            type="search"
            placeholder="z. B. Zugführer, Leiter …"
            data-testid="rights-target-search"
          />
        </EuField>
        <div
          role="group"
          aria-label="Art"
          class="flex flex-wrap gap-1.5"
        >
          <EuButton
            v-for="k in KIND_FILTERS"
            :key="k.key"
            size="s"
            :aria-pressed="kindFilter === k.key"
            @click="kindFilter = k.key"
          >
            {{ k.label }}
          </EuButton>
        </div>
      </div>
      <div class="flex max-h-[45dvh] flex-col gap-0.5 overflow-y-auto px-2 pb-3 pt-1 lg:max-h-[calc(100dvh-14rem)]">
        <template
          v-for="s in sections"
          :key="s.key"
        >
          <p class="mx-2 mb-1 mt-3 flex justify-between font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim">
            <span>{{ s.title }}</span><span>{{ s.items.length }}</span>
          </p>
          <div
            v-for="e in s.items"
            :key="e.ref"
            class="flex items-center gap-1"
          >
            <button
              type="button"
              class="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-md border border-transparent bg-transparent py-1.5 pl-3 pr-2 text-left font-sans text-ink-muted hover:bg-surface-300 aria-[current=true]:border-line-strong aria-[current=true]:bg-surface-300 aria-[current=true]:shadow-[inset_3px_0_0_var(--color-accent)]"
              :aria-current="selected?.ref === e.ref ? 'true' : undefined"
              :data-testid="`rights-target-${e.kind}-${e.id}`"
              @click="selRef = e.ref"
            >
              <span class="flex min-w-0 flex-col">
                <span class="truncate text-[14px] font-semibold text-ink">{{ e.name }}</span>
                <span class="font-mono text-[10px] text-ink-dim">{{ KIND_LABEL[e.kind] }} · {{ memberText(e.members) }}</span>
              </span>
              <EuChip
                size="s"
                class="shrink-0"
              >
                {{ e.keys.length }}/{{ permCount }}
              </EuChip>
            </button>
            <button
              type="button"
              class="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent text-ink-dim hover:bg-surface-300 hover:text-ink aria-pressed:text-gold-text"
              :aria-pressed="pins.includes(e.ref)"
              :aria-label="`${pins.includes(e.ref) ? 'Lösen' : 'Anpinnen'}: ${e.name}`"
              :data-testid="`rights-pin-${e.kind}-${e.id}`"
              @click="togglePin(e.ref)"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                :fill="pins.includes(e.ref) ? 'currentColor' : 'none'"
                stroke="currentColor"
                stroke-width="2"
                stroke-linejoin="round"
                aria-hidden="true"
              ><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z" /></svg>
            </button>
          </div>
        </template>
        <p
          v-if="!sections.length"
          class="m-3 text-[13px] text-ink-muted"
        >
          Nichts gefunden.
        </p>
      </div>
    </EuCard>

    <EuCard
      v-if="selected"
      class="min-w-0 flex-[999_1_560px]"
      data-testid="rights-matrix"
    >
      <EuCardHead class="flex-wrap items-end gap-x-6 gap-y-3.5">
        <div class="flex flex-col gap-1">
          <EuLabel class="uppercase text-accent-text">
            {{ KIND_LABEL[selected.kind] }}
          </EuLabel>
          <h2
            class="m-0 font-display text-[28px] font-bold uppercase leading-none"
            data-testid="rights-target-name"
          >
            {{ selected.name }}
          </h2>
          <span class="font-mono text-[12px] text-ink-muted">{{ memberText(selected.members) }} · {{ selected.keys.length }} von {{ permCount }} Funktionen</span>
        </div>
        <div class="flex flex-wrap items-end gap-x-5 gap-y-3">
          <EuField>
            Vergleichen mit<EuInput
              v-model="compareRef"
              as="select"
              class="min-w-[220px]"
              data-testid="rights-compare"
            >
              <option value="">
                — kein Vergleich —
              </option>
              <optgroup
                v-for="k in (['career', 'post'] as const)"
                :key="k"
                :label="k === 'career' ? 'Laufbahnen' : 'Dienstposten'"
              >
                <option
                  v-for="e in entries.filter(x => x.kind === k && x.ref !== selected!.ref)"
                  :key="e.ref"
                  :value="e.ref"
                >
                  {{ e.name }}
                </option>
              </optgroup>
            </EuInput>
          </EuField>
          <EuCheckLabel
            v-model="onlyAssigned"
            class="min-h-10"
            data-testid="rights-only-assigned"
          >
            Nur zugewiesene zeigen
          </EuCheckLabel>
        </div>
      </EuCardHead>
      <div
        v-for="g in shownGroups"
        :key="g.area"
        :data-testid="`rights-area-${g.area}`"
      >
        <div class="flex items-center gap-3 border-t border-line px-5 pb-1.5 pt-3.5 first:border-t-0">
          <h3 class="m-0 flex-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-accent-text">
            {{ g.area }}
          </h3>
          <span
            class="font-mono text-[11px]"
            :class="g.assigned === 0 ? 'text-ink-dim' : g.assigned === g.total ? 'text-accent-text' : 'text-ink-muted'"
          >{{ g.assigned }}/{{ g.total }}</span>
          <EuButton
            size="s"
            variant="ghost"
            :disabled="!!busy || g.assigned === g.total"
            :aria-label="`${g.area}: alle zuweisen`"
            :data-testid="`rights-area-all-${g.area}`"
            @click="setArea(g.keys, true)"
          >
            Alle
          </EuButton>
          <EuButton
            size="s"
            variant="ghost"
            :disabled="!!busy || g.assigned === 0"
            :aria-label="`${g.area}: keine zuweisen`"
            :data-testid="`rights-area-none-${g.area}`"
            @click="setArea(g.keys, false)"
          >
            Keine
          </EuButton>
        </div>
        <div
          v-for="p in g.perms"
          :key="p.key"
          class="grid grid-cols-1 items-center gap-x-4 gap-y-1 border-t border-surface-300 px-5 py-1.5 hover:bg-surface-300/50 sm:grid-cols-[minmax(0,1fr)_auto]"
        >
          <label class="flex min-h-8 cursor-pointer items-start gap-3 pt-1">
            <EuCheck
              class="mt-px shrink-0"
              :checked="selected.keys.includes(p.key)"
              :aria-label="`${p.name} für ${selected.name}`"
              :disabled="busy === `grant-${p.key}`"
              :data-testid="`target-perm-${p.key}`"
              @change="emit('grant', targetOf(selected), [p.key], ($event.target as HTMLInputElement).checked)"
            />
            <span class="flex flex-col">
              <span class="text-[14px] font-medium">{{ p.name }}</span>
              <span
                v-if="p.description"
                class="text-[12px] text-ink-muted"
              >{{ p.description }}</span>
            </span>
          </label>
          <EuChip
            v-if="compare"
            size="s"
            :variant="compare.keys.includes(p.key) ? 'ok' : 'dim'"
            class="ml-8 justify-self-start sm:ml-0 sm:justify-self-end"
          >
            <EuGlyph
              v-if="compare.keys.includes(p.key)"
              name="check"
            />
            <template v-else>
              —
            </template>
            {{ compare.name }}
          </EuChip>
        </div>
      </div>
      <p
        v-if="!shownGroups.length"
        class="m-0 px-5 py-4 text-[13px] text-ink-muted"
      >
        {{ selected.name }} hat noch keine Funktion.
      </p>
      <p class="m-0 border-t border-line px-5 py-3 text-[12px] text-ink-dim">
        Jeder Haken gilt sofort und steht im Änderungsprotokoll unten.
      </p>
    </EuCard>
  </div>
</template>

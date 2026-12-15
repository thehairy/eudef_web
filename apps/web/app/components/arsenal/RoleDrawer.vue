<script setup lang="ts">
/*
 * 05.3 Arsenal: Schublade zu einer Rolle (oder „Für alle“). Je Waffenklasse die Stufen mit ihren Waffen, gesperrte
 * Stufen (über dem eigenen Rang) ausgegraut, die eigene markiert; Itemklassen mit allen Items; dazu, was jede Rolle
 * bekommt. Esc oder Klick daneben schließt.
 */
import type { memberArsenal } from '../../../server/lib/arsenal-roles'

type Data = Awaited<ReturnType<typeof memberArsenal>>
const props = defineProps<{ data: Data, open: number | 'all', area: { code: string, name: string, color: string } | null }>()
const emit = defineEmits<{ close: [] }>()

const lower = (v: string) => v.toLowerCase()
const isAll = computed(() => props.open === 'all')
const role = computed(() => (props.open === 'all' ? null : props.data.roles.find(r => r.id === props.open) ?? null))
const from = computed(() => (role.value?.from ? props.data.roles.find(r => r.id === role.value!.from)?.name ?? null : null))
const weapons = computed(() => (isAll.value ? props.data.all.weapons : role.value?.weapons ?? []))
const items = computed(() => (isAll.value ? props.data.all.items : role.value?.items ?? []))
const stageName = (i: number) => props.data.stageNames[i] ?? String(i)

function contentOf<T>(map: Record<string, T[]> | undefined, name: string): T[] | null {
  if (!map) return null
  const key = Object.keys(map).find(k => lower(k) === lower(name))
  return key ? map[key]! : null
}
/** Stufen 0–7 mit ihren Waffen (nur Stufen mit Waffen) */
function stages(klasse: string) {
  const list = contentOf(props.data.content?.weapons, klasse) ?? []
  return props.data.stageNames.map((n, i) => ({ i, name: n, weapons: list.filter(w => w.stage === i) })).filter(s => s.weapons.length)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div
    class="fixed inset-0 z-40 bg-black/50"
    aria-hidden="true"
    @click="emit('close')"
  />
  <aside
    class="fixed inset-y-0 right-0 z-50 flex w-[min(560px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100"
    role="dialog"
    :aria-label="isAll ? 'Für alle' : role?.name"
    data-testid="arsenal-drawer"
  >
    <div class="sticky top-0 z-10 flex items-start gap-3 border-b border-line bg-surface-100 px-5 py-4">
      <div class="min-w-0 flex-1">
        <EuLabel>{{ isAll ? 'ALLE ROLLEN' : area?.name.toUpperCase() }}</EuLabel>
        <h2 class="mx-0 mt-1 mb-0 font-display text-[24px] leading-[1.1] font-bold text-ink">
          {{ isAll ? 'Für alle' : role?.name }}
        </h2>
        <p
          v-if="from"
          class="mx-0 mt-1 mb-0 text-[13px] text-ink-muted"
        >
          Gleiche Ausrüstung wie {{ from }}.
        </p>
        <p
          v-if="role?.note"
          class="mx-0 mt-1 mb-0 text-[13px] text-ink-soft"
        >
          {{ role.note }}
        </p>
      </div>
      <EuButton
        size="s"
        aria-label="Schließen"
        @click="emit('close')"
      >
        Schließen <EuGlyph name="x" />
      </EuButton>
    </div>
    <div class="flex flex-col gap-5 px-5 py-4">
      <p class="m-0 text-[13px] text-ink-soft">
        Mit deinem Rang bekommst du alles bis <b class="text-ink">Stufe {{ data.stage }} · {{ stageName(data.stage) }}</b>.
        Ausgegraut = ab höherem Rang.
      </p>
      <EuNotice
        v-if="!data.content"
        variant="warn"
      >
        Die Inhalte der Klassen sind gerade nicht lesbar.
      </EuNotice>

      <section
        v-for="k in weapons"
        :key="`w${k}`"
        data-testid="arsenal-drawer-weapons"
      >
        <EuLabel class="mb-1.5 block">
          WAFFENKLASSE · {{ k }}
        </EuLabel>
        <p
          v-if="data.content && !contentOf(data.content.weapons, k)"
          class="m-0 text-[13px] text-danger-text"
        >
          Diese Klasse gibt es (noch) nicht.
        </p>
        <div
          v-for="s in stages(k)"
          :key="s.i"
          class="grid grid-cols-[110px_1fr] gap-x-3.5 gap-y-0.75 border-t border-line py-1.75 text-[13px] sm:grid-cols-[150px_1fr]"
          :class="s.i > data.stage ? 'opacity-40' : ''"
          data-testid="arsenal-drawer-stage"
        >
          <span
            class="text-[12px]"
            :class="s.i === data.stage ? 'font-semibold text-accent-text' : 'text-ink-muted'"
          >{{ s.i }} · {{ s.name }}{{ s.i > data.stage ? ' · gesperrt' : '' }}</span>
          <span class="text-ink-soft">{{ s.weapons.map(w => w.label ?? w.name).join(' · ') }}</span>
        </div>
      </section>

      <section v-if="items.length">
        <EuLabel class="mb-1.5 block">
          ITEMS
        </EuLabel>
        <div
          v-for="k in items"
          :key="`i${k}`"
          class="mb-2.5"
          data-testid="arsenal-drawer-items"
        >
          <ArsenalClassChip
            kind="items"
            :name="k"
            :missing="!!data.content && !contentOf(data.content.items, k)"
          />
          <div class="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[13px] text-ink-soft">
            <span
              v-for="it in contentOf(data.content?.items, k) ?? []"
              :key="it.name"
            >{{ it.label ?? it.name }}<span class="ml-1 font-mono text-[11px] text-ink-dim">{{ it.name }}</span></span>
          </div>
        </div>
      </section>

      <section v-if="!isAll && (data.all.weapons.length || data.all.items.length || data.all.arsenals.length)">
        <EuLabel class="mb-1.5 block">
          DAZU FÜR ALLE
        </EuLabel>
        <div class="flex flex-wrap gap-1.5">
          <ArsenalClassChip
            v-for="n in data.all.weapons"
            :key="`w${n}`"
            kind="weapons"
            :name="n"
          />
          <ArsenalClassChip
            v-for="n in data.all.items"
            :key="`i${n}`"
            kind="items"
            :name="n"
          />
          <ArsenalClassChip
            v-for="n in data.all.arsenals"
            :key="`a${n}`"
            kind="arsenals"
            :name="n"
          />
        </div>
      </section>
      <section v-if="isAll && data.all.arsenals.length">
        <EuLabel class="mb-1.5 block">
          ARSENALE
        </EuLabel>
        <div class="flex flex-wrap gap-1.5">
          <ArsenalClassChip
            v-for="n in data.all.arsenals"
            :key="`a${n}`"
            kind="arsenals"
            :name="n"
          />
        </div>
      </section>
    </div>
  </aside>
</template>

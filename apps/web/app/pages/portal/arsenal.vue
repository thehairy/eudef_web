<script setup lang="ts">
/*
 * 05.3 Arsenal (Schalter arsenal.roles, Wunsch 15.12.2026): Was bekommt wer im Arsenal? Eigener Rang mit Stufe
 * (Sonderstufe = Rang_Zahl von Hand mit Haken Rang_Zahl_Custom), eigene Rollen laut Slotfreigaben, „Für alle“, Suche „Wo gibt es …?“
 * über Waffen und Items, Rollen je Bereich mit ihren Klassen. Klick auf eine Rolle öffnet die Schublade mit den Waffen
 * je Stufe (gesperrte ausgegraut) und den Items. Nur zum Nachschauen; im Spiel zählt, was das Script liest.
 */
import { ARSENAL_MAX_STAGE, type ArsenalRoleKind } from '@eudef/domain'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Arsenal · EUDEF', robots: 'noindex' })

const { data, error } = await useFetch('/api/arsenal')
const steamOn = useFeature('shop.arsenal')

const lower = (v: string) => v.toLowerCase()
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const LEVEL: Record<string, string> = { X: '', 1: '1st UP', 2: '2nd UP' }
const cardPad = 'flex flex-col gap-2.25 px-5 py-4'

const stageName = (i: number) => data.value?.stageNames[i] ?? String(i)
const mine = computed(() => new Map((data.value?.mine ?? []).map(m => [m.id, m.level])))
const roleById = (id: number) => data.value?.roles.find(r => r.id === id)
const areaOf = (id: number) => data.value?.areas.find(a => a.id === id)
const hasContent = computed(() => !!data.value?.content)
const missing = (kind: ArsenalRoleKind, name: string) => hasContent.value && !Object.keys(data.value!.content![kind]).some(k => lower(k) === lower(name))
const isMapped = (r: { weapons: string[], items: string[] }) => r.weapons.length > 0 || r.items.length > 0

/* Filter */
const q = ref('')
const areaId = ref<number | ''>('')
const onlyMine = ref(false)

/* „Wo gibt es …?“: Waffen und Items nach Classname oder Bezeichnung, höchstens 8 */
const hits = computed(() => {
  const t = q.value.trim().toLowerCase()
  const c = data.value?.content
  if (t.length < 2 || !c) return []
  const out: { kind: ArsenalRoleKind, klasse: string, label: string, name: string, stage: number | null }[] = []
  for (const [k, list] of Object.entries(c.weapons)) for (const w of list) if (lower(w.name).includes(t) || lower(w.label ?? '').includes(t)) out.push({ kind: 'weapons', klasse: k, label: w.label ?? w.name, name: w.name, stage: w.stage })
  for (const [k, list] of Object.entries(c.items)) for (const it of list) if (lower(it.name).includes(t) || lower(it.label ?? '').includes(t)) out.push({ kind: 'items', klasse: k, label: it.label ?? it.name, name: it.name, stage: null })
  return out.slice(0, 8)
})
const hitClasses = computed(() => new Set(hits.value.map(h => `${h.kind}|${lower(h.klasse)}`)))
const inAll = (kind: ArsenalRoleKind, klasse: string) => (data.value?.all[kind] ?? []).some(x => lower(x) === lower(klasse))
const rolesWith = (kind: ArsenalRoleKind, klasse: string) => (data.value?.roles ?? []).filter(r => r[kind].some(x => lower(x) === lower(klasse))).map(r => r.name)

const shown = computed(() => (data.value?.roles ?? []).filter((r) => {
  if (!isMapped(r)) return false
  if (areaId.value !== '' && r.areaId !== areaId.value) return false
  if (onlyMine.value && !mine.value.has(r.id)) return false
  const t = q.value.trim().toLowerCase()
  if (t) {
    const byName = [r.name, ...r.weapons, ...r.items].some(x => lower(x).includes(t))
    const byHit = r.weapons.some(k => hitClasses.value.has(`weapons|${lower(k)}`)) || r.items.some(k => hitClasses.value.has(`items|${lower(k)}`))
    if (!byName && !byHit) return false
  }
  return true
}))
const hiddenCount = computed(() => (data.value?.roles ?? []).filter(r => !isMapped(r)).length)
const byArea = computed(() => (data.value?.areas ?? []).map(a => ({ area: a, roles: shown.value.filter(r => r.areaId === a.id) })).filter(g => g.roles.length))
const mineList = computed(() => (data.value?.mine ?? []).map(m => ({ ...m, role: roleById(m.id) })).filter(m => m.role))

/* Schublade: Rolle oder „Für alle“ */
const open = ref<number | 'all' | null>(null)
</script>

<template>
  <PortalPage
    title="Arsenal"
    crumb="Lexikon & Technik / Arsenal"
  >
    <EuNotice
      v-if="error"
      variant="danger"
      title="Arsenal nicht lesbar"
    >
      {{ apiError(error).message }}
    </EuNotice>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-225 text-[14px] leading-normal text-ink-soft">
        Was du im Arsenal bekommst, hängt von <b class="text-ink">deiner Rolle</b> (dem Slot) und <b class="text-ink">deinem
          Rang</b> ab. Jede Rolle hat eine oder mehrere Waffenklassen und Itemklassen. In einer Waffenklasse schaltet dein
        Rang Stufe für Stufe mehr frei.
      </p>
      <EuNotice
        v-if="data.reason"
        variant="warn"
        title="Inhalte gerade nicht lesbar"
        data-testid="arsenal-page-reason"
      >
        {{ data.reason }} Welche Rolle welche Klassen hat, siehst du trotzdem.
      </EuNotice>

      <div class="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        <EuCard data-testid="arsenal-my-rank">
          <div :class="cardPad">
            <EuLabel>DEIN RANG</EuLabel>
            <span class="font-display text-[24px] leading-[1.1] font-bold text-ink uppercase">{{ data.rank ?? 'ohne Rang' }}</span>
            <p class="m-0 text-[13px] leading-normal text-ink-soft">
              Du siehst in jeder Waffenklasse alles bis <b
                class="text-ink"
                :title="stageName(data.stage)"
              >Stufe {{ data.stage }}</b>.
              <template v-if="data.stage < ARSENAL_MAX_STAGE">
                Ab {{ data.freeFrom ?? `Stufe ${ARSENAL_MAX_STAGE}` }} ist alles frei.
              </template>
            </p>
            <p
              v-if="data.custom !== null"
              class="m-0 text-[13px] leading-normal text-gold-text"
              data-testid="arsenal-my-custom"
            >
              Für dich gilt eine Sonderstufe ({{ data.custom }}) statt der Stufe aus deinem Rang ({{ data.rangZahl }}).
            </p>
            <p
              v-else-if="!data.steamLinked && steamOn"
              class="m-0 text-[13px] leading-normal text-ink-muted"
            >
              Ohne Steam-Verknüpfung kennt das Arsenal im Spiel deinen Rang nicht.
              <NuxtLink
                to="/portal/konto"
                class="text-accent-text"
              >Im Konto verknüpfen</NuxtLink>
            </p>
          </div>
        </EuCard>
        <EuCard data-testid="arsenal-my-roles">
          <div :class="cardPad">
            <EuLabel>DEINE ROLLEN</EuLabel>
            <div class="flex flex-wrap items-center gap-1.25">
              <button
                v-for="m in mineList"
                :key="m.id"
                type="button"
                class="inline-flex cursor-pointer items-center gap-1.25 rounded-xs border border-line-strong bg-bg px-2 py-0.5 font-mono text-[12px] leading-4.5 whitespace-nowrap text-ink-soft hover:border-accent hover:text-ink"
                data-testid="arsenal-my-role"
                @click="open = m.id"
              >
                {{ m.role!.name }}
                <span
                  v-if="LEVEL[m.level]"
                  class="text-[9px] tracking-[0.08em] text-ink-dim uppercase"
                >{{ LEVEL[m.level] }}</span>
              </button>
              <span
                v-if="!mineList.length"
                class="text-[13px] text-ink-dim"
              >Noch keine Slotfreigaben.</span>
            </div>
            <p class="m-0 text-[13px] leading-normal text-ink-muted">
              Rollen, die du laut deinen Slotfreigaben besetzen darfst (Profil › Qualifikationen &amp; Slots).
            </p>
          </div>
        </EuCard>
        <EuCard data-testid="arsenal-for-all">
          <div :class="cardPad">
            <EuLabel>FÜR ALLE</EuLabel>
            <div class="flex flex-wrap items-center gap-1.25">
              <ArsenalClassChip
                v-for="n in data.all.weapons"
                :key="`w${n}`"
                kind="weapons"
                :name="n"
                :missing="missing('weapons', n)"
              />
              <ArsenalClassChip
                v-for="n in data.all.items"
                :key="`i${n}`"
                kind="items"
                :name="n"
                :missing="missing('items', n)"
              />
              <ArsenalClassChip
                v-for="n in data.all.arsenals"
                :key="`a${n}`"
                kind="arsenals"
                :name="n"
              />
              <span
                v-if="!data.all.weapons.length && !data.all.items.length && !data.all.arsenals.length"
                class="text-[13px] text-ink-dim"
              >–</span>
            </div>
            <p class="m-0 text-[13px] leading-normal text-ink-muted">
              Bekommt jede Rolle dazu: klassenunabhängige Waffen und das Basis-Arsenal (Munition, Kleidung, Grundausstattung).
            </p>
            <button
              v-if="data.all.weapons.length || data.all.items.length"
              type="button"
              class="cursor-pointer self-start border-0 bg-transparent p-0 font-sans text-[13px] font-semibold text-ink-soft hover:text-accent-text"
              data-testid="arsenal-for-all-open"
              @click="open = 'all'"
            >
              Ansehen
            </button>
          </div>
        </EuCard>
      </div>

      <div class="flex flex-wrap items-end gap-3">
        <EuField label="Suche">
          <EuInput
            v-model="q"
            type="search"
            class="min-w-70"
            placeholder="Rolle, Waffe oder Item, z. B. M24"
            data-testid="arsenal-page-search"
          />
        </EuField>
        <EuField label="Bereich">
          <EuInput
            v-model="areaId"
            as="select"
          >
            <option value="">
              Alle Bereiche
            </option>
            <option
              v-for="a in data.areas"
              :key="a.id"
              :value="a.id"
            >
              {{ a.name }}
            </option>
          </EuInput>
        </EuField>
        <EuCheckLabel
          v-model="onlyMine"
          class="min-h-10"
          data-testid="arsenal-page-mine"
        >
          Nur meine Rollen
        </EuCheckLabel>
        <span class="ml-auto inline-flex min-h-10 items-center text-[13px] text-ink-dim">{{ pl(shown.length, 'Rolle', 'Rollen') }}</span>
      </div>

      <EuCard
        v-if="hits.length"
        data-testid="arsenal-page-hits"
      >
        <EuCardHead>
          <EuLabel class="uppercase">
            WO GIBT ES „{{ q.trim() }}“?
          </EuLabel>
        </EuCardHead>
        <div
          v-for="(h, i) in hits"
          :key="`${h.kind}${h.klasse}${h.name}`"
          class="grid gap-x-4 gap-y-1 px-3.5 py-2.5 text-[13px] sm:grid-cols-[minmax(140px,auto)_1fr]"
          :class="i ? 'border-t border-line' : ''"
          data-testid="arsenal-page-hit"
        >
          <span><b class="text-ink">{{ h.label }}</b> <span class="font-mono text-[11px] text-ink-dim">{{ h.name }}</span></span>
          <span class="flex flex-wrap items-center gap-1.5 text-ink-soft">
            {{ h.kind === 'weapons' ? 'Waffenklasse' : 'Itemklasse' }}
            <ArsenalClassChip
              :kind="h.kind"
              :name="h.klasse"
            />
            <template v-if="h.stage !== null">
              ab <b class="text-ink">{{ stageName(h.stage) }}</b>
              <span
                v-if="h.stage > data.stage"
                class="text-ink-dim"
              >(für dich noch gesperrt)</span>
            </template>
            →
            <b
              v-if="inAll(h.kind, h.klasse)"
              class="text-ink"
            >alle Rollen</b>
            <template v-else-if="rolesWith(h.kind, h.klasse).length">
              <b class="text-ink">{{ rolesWith(h.kind, h.klasse).join(', ') }}</b>
            </template>
            <span
              v-else
              class="text-ink-dim"
            >keiner Rolle zugeordnet</span>
          </span>
        </div>
      </EuCard>

      <template
        v-for="g in byArea"
        :key="g.area.id"
      >
        <div class="flex items-center gap-2.5">
          <span
            class="rounded-xs px-1.5 py-px font-mono text-[11px] font-semibold text-on-accent"
            :style="{ background: g.area.color }"
          >{{ g.area.code }}</span>
          <span class="text-[14px] font-semibold text-ink">{{ g.area.name }}</span>
        </div>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-3">
          <button
            v-for="r in g.roles"
            :key="r.id"
            type="button"
            class="relative flex cursor-pointer flex-col gap-2 rounded-md border border-line bg-surface-200 py-3 pr-3.5 pl-4.25 text-left hover:border-line-control hover:bg-surface-300"
            data-testid="arsenal-role-card"
            @click="open = r.id"
          >
            <span
              class="absolute top-2.5 bottom-2.5 left-0 w-0.75 rounded-r-xs"
              :style="{ background: g.area.color }"
            />
            <span class="flex items-center justify-between gap-2 text-[14px] font-semibold text-ink">
              {{ r.name }}
              <span
                v-if="mine.has(r.id)"
                class="rounded-[3px] border border-ok-text px-1.25 py-px font-mono text-[9px] font-normal tracking-widest text-ok-text"
              >MEINE</span>
            </span>
            <span class="flex flex-wrap items-center gap-1.25">
              <ArsenalClassChip
                v-for="n in r.weapons"
                :key="`w${n}`"
                kind="weapons"
                :name="n"
                :missing="missing('weapons', n)"
              />
              <ArsenalClassChip
                v-for="n in r.items"
                :key="`i${n}`"
                kind="items"
                :name="n"
                :missing="missing('items', n)"
              />
            </span>
            <span
              v-if="r.note"
              class="text-[12px] text-ink-dim"
            >{{ r.note }}</span>
          </button>
        </div>
      </template>
      <p
        v-if="!byArea.length"
        class="m-0 text-[13px] text-ink-muted"
      >
        {{ data.roles.some(isMapped) ? 'Keine Rolle passt zur Suche.' : 'Noch hat keine Rolle eine Zuordnung.' }}
      </p>
      <p
        v-if="hiddenCount"
        class="m-0 text-[13px] text-ink-dim"
      >
        {{ pl(hiddenCount, 'Rolle hat', 'Rollen haben') }} noch keine Zuordnung und {{ hiddenCount === 1 ? 'fehlt' : 'fehlen' }} hier.
      </p>
    </div>

    <ArsenalRoleDrawer
      v-if="data && open !== null"
      :data="data"
      :open="open"
      :area="open === 'all' ? null : areaOf(roleById(open)?.areaId ?? 0) ?? null"
      @close="open = null"
    />
  </PortalPage>
</template>

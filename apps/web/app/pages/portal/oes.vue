<script setup lang="ts">
/*
 * 03.2 Organisationseinheiten wie in der Demo: Kacheln oben (Klick = nur diese OE, MG-16),
 * darunter je OE eine Karte mit Leitung, Stärke und Mitgliedern samt Statuspunkt (MG-15).
 */
import { chip, statusDot } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Organisationseinheiten · EUDEF', robots: 'noindex' })

const route = useRoute()
const router = useRouter()
const [{ data: units }, { data: members }] = await Promise.all([useFetch('/api/org/units'), useFetch('/api/members')])
const picked = computed<number | null>(() => (route.query.oe ? Number(route.query.oe) : null))
function pick(id: number | null) {
  router.replace({ query: id === null || picked.value === id ? {} : { oe: id } })
}

const current = computed(() => (members.value?.rows ?? []).filter(r => r.status !== 'Entlassen'))
const cards = computed(() => (units.value ?? []).map((u) => {
  const col = u.kind === 'unassigned' ? '#7C8595' : u.color
  const list = current.value.filter(r => r.orgUnit?.id === u.id)
  const active = list.filter(r => r.status === 'Aktiv').length
  const lead = u.lead[0]
  return {
    ...u,
    col,
    list,
    activeText: `${active} aktiv`,
    countText: `${list.length} ${list.length === 1 ? 'Mitglied' : 'Mitglieder'}`,
    leadTitle: u.leadPost ?? 'Leitung',
    leadName: lead ? lead.callsign : u.leadPost ? 'Leitung vakant' : 'ohne Leitung',
    leadRank: lead?.rank?.name ?? '',
    bar: list.length ? Math.round(active / list.length * 100) : 0,
  }
}))
</script>

<template>
  <PortalPage title="Organisationseinheiten">
    <div
      class="flex flex-col gap-4.5"
    >
      <div
        role="group"
        aria-label="OE auswählen"
        class="gap-2.5 grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))]"
      >
        <button
          type="button"
          :aria-pressed="picked === null"
          class="text-ink text-left py-2.5 px-3 rounded-md border border-line bg-surface-200 cursor-pointer border-t-3 border-t-line-control"

          @click="pick(null)"
        >
          <span
            class="pt-display block text-[20px]"
          >Alle</span><span class="font-mono text-ink-muted text-[11px]">{{ current.length }} Mitglieder</span>
        </button>
        <button
          v-for="c in cards"
          :key="c.id"
          type="button"
          :aria-pressed="picked === c.id"
          :data-testid="`oe-tile-${c.id}`"
          :style="`text-align: left; padding: 10px 12px; border-radius: 4px; border: 1px solid var(--line); background: var(--surface-200); color: var(--ink); cursor: pointer; display: flex; flex-direction: column; gap: 4px; border-top: 3px solid ${c.col}${picked === c.id ? `; background: var(--surface-300); box-shadow: 0 0 0 1px ${c.col}` : ''}`"
          @click="pick(c.id)"
        >
          <span :style="`font-family: var(--font-display); font-weight: 700; font-size: 20px; line-height: 1; text-transform: uppercase; color: ${c.col}`">{{ c.short }}</span>
          <span class="font-mono text-ink-muted text-[11px]">{{ c.list.length }} · {{ c.activeText }}</span>
          <span
            class="h-0.75 rounded-xs bg-line overflow-hidden"
            aria-hidden="true"
          ><span :style="`display: block; height: 100%; width: ${c.bar}%; background: ${c.col}`" /></span>
        </button>
      </div>

      <template
        v-for="c in cards"
        :key="c.id"
      >
        <section
          v-if="picked === null || picked === c.id"
          :aria-label="c.name"
          :style="`background: var(--surface-200); border: 1px solid var(--line); border-left: 4px solid ${c.col}; border-radius: 4px`"
          data-testid="oe-card"
        >
          <div
            class="border-b border-line flex flex-wrap py-3 px-4.5 items-baseline gap-y-1 gap-x-4"
          >
            <h2 :style="`margin: 0; font-family: var(--font-display); font-weight: 700; font-size: 24px; line-height: 1; text-transform: uppercase; color: ${c.col}`">
              {{ c.short }}
            </h2>
            <span
              class="font-mono text-ink-dim text-[11px] tracking-[0.06em]"
            >{{ c.name }}</span>
            <span class="text-ink-muted text-[13px]">{{ c.leadTitle }}: <strong class="text-ink">{{ c.leadName }}</strong> <span class="text-ink-dim">{{ c.leadRank }}</span></span>
            <span :style="`margin-left: auto; font-family: var(--font-mono); font-size: 11px; padding: 2px 8px; border-radius: 3px; ${chip(c.col)}`">{{ c.countText }} · {{ c.activeText }}</span>
          </div>
          <ul
            class="m-0 gap-1.5 list-none px-3.5 pt-2.5 pb-3.5 grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))]"
          >
            <li
              v-for="m in c.list"
              :key="m.id"
              class="flex items-center gap-2.5 py-1.5 px-2.5 border border-surface-300 rounded-md bg-surface-100"
            >
              <span class="flex-none w-10"><img
                v-if="m.rank?.insignia"
                class="w-10 h-4.25 object-contain"
                :src="m.rank.insignia"
                :alt="`Rangabzeichen ${m.rank.name}`"
                :title="`Rangabzeichen ${m.rank.name}`"
                width="40"
                height="17"
              ></span>
              <span
                class="flex flex-[1_1_auto] min-w-0 flex-col"
              >
                <NuxtLink
                  :to="`/portal/mitglieder/${m.id}`"
                  class="text-ink text-[14px] font-semibold no-underline whitespace-nowrap overflow-hidden text-ellipsis"
                >{{ m.callsign }}</NuxtLink>
                <span
                  class="text-ink-dim text-[11px] whitespace-nowrap overflow-hidden text-ellipsis"
                >{{ m.rank?.name ?? '—' }}</span>
              </span>
              <span
                :title="m.status"
                :aria-label="`Status: ${m.status}`"
                :style="`flex: none; width: 9px; height: 9px; border-radius: 50%; background: ${statusDot(m.status)}`"
              />
            </li>
          </ul>
        </section>
      </template>

      <p
        class="text-ink-dim text-[12px] flex flex-wrap m-0 gap-y-1.5 gap-x-4"
      >
        <span><span
          class="inline-block w-2 h-2 rounded-[50%] bg-ok-text"
          aria-hidden="true"
        /> Aktiv</span>
        <span><span
          class="inline-block w-2 h-2 rounded-[50%] bg-ink-muted"
          aria-hidden="true"
        /> Urlaub</span>
        <span><span
          class="inline-block w-2 h-2 rounded-[50%] bg-[#E0A43A]"
          aria-hidden="true"
        /> Anwärter</span>
        <span><span
          class="inline-block w-2 h-2 rounded-[50%] bg-line-strong"
          aria-hidden="true"
        /> Inaktiv</span>
        <span>Kachel oben anklicken = nur diese OE anzeigen.</span>
      </p>
    </div>
  </PortalPage>
</template>

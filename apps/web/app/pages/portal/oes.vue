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
      class="pt-col"
      style="gap: 18px"
    >
      <div
        role="group"
        aria-label="OE auswählen"
        class="g-10"
        style="display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr))"
      >
        <button
          type="button"
          :aria-pressed="picked === null"
          class="c-ink"
          style="text-align: left; padding: 10px 12px; border-radius: 4px; border: 1px solid var(--line); background: var(--surface-200); cursor: pointer; border-top: 3px solid var(--line-control)"
          @click="pick(null)"
        >
          <span
            class="pt-display"
            style="display: block; font-size: 20px"
          >Alle</span><span class="eu-mono c-muted t-11">{{ current.length }} Mitglieder</span>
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
          <span class="eu-mono c-muted t-11">{{ c.list.length }} · {{ c.activeText }}</span>
          <span
            aria-hidden="true"
            style="height: 3px; border-radius: 2px; background: var(--line); overflow: hidden"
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
            class="pt-divider pt-wrap"
            style="padding: 12px 18px; align-items: baseline; gap: 4px 16px"
          >
            <h2 :style="`margin: 0; font-family: var(--font-display); font-weight: 700; font-size: 24px; line-height: 1; text-transform: uppercase; color: ${c.col}`">
              {{ c.short }}
            </h2>
            <span
              class="eu-mono c-dim t-11"
              style="letter-spacing: 0.06em"
            >{{ c.name }}</span>
            <span class="c-muted t-13">{{ c.leadTitle }}: <strong class="c-ink">{{ c.leadName }}</strong> <span class="c-dim">{{ c.leadRank }}</span></span>
            <span :style="`margin-left: auto; font-family: var(--font-mono); font-size: 11px; padding: 2px 8px; border-radius: 3px; ${chip(c.col)}`">{{ c.countText }} · {{ c.activeText }}</span>
          </div>
          <ul
            class="m-0 g-6"
            style="list-style: none; padding: 10px 14px 14px; display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr))"
          >
            <li
              v-for="m in c.list"
              :key="m.id"
              class="pt-flex pt-center g-10"
              style="padding: 6px 10px; border: 1px solid var(--surface-300); border-radius: 4px; background: var(--surface-100)"
            >
              <span style="flex: none; width: 40px"><img
                v-if="m.rank?.insignia"
                :src="m.rank.insignia"
                :alt="`Rangabzeichen ${m.rank.name}`"
                :title="`Rangabzeichen ${m.rank.name}`"
                width="40"
                height="17"
                style="width: 40px; height: 17px; object-fit: contain"
              ></span>
              <span
                class="pt-flex"
                style="flex: 1 1 auto; min-width: 0; flex-direction: column"
              >
                <NuxtLink
                  :to="`/portal/mitglieder/${m.id}`"
                  class="c-ink t-14 fw-600"
                  style="text-decoration: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis"
                >{{ m.callsign }}</NuxtLink>
                <span
                  class="c-dim t-11"
                  style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis"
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
        class="c-dim t-12 pt-wrap m-0"
        style="gap: 6px 16px"
      >
        <span><span
          aria-hidden="true"
          style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--ok-text)"
        /> Aktiv</span>
        <span><span
          aria-hidden="true"
          style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--ink-muted)"
        /> Urlaub</span>
        <span><span
          aria-hidden="true"
          style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #E0A43A"
        /> Anwärter</span>
        <span><span
          aria-hidden="true"
          style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--line-strong)"
        /> Inaktiv</span>
        <span>Kachel oben anklicken = nur diese OE anzeigen.</span>
      </p>
    </div>
  </PortalPage>
</template>

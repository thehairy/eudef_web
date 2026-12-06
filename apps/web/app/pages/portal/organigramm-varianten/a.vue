<script setup lang="ts">
/*
 * Mockup Variante A „Kartenraster“: Führung oben, ein Stamm links mit zwei Ästen „Stab“ und „Truppe“.
 * Stab: Abteilungskarten in Spalten (wie Mauerwerk, je nach Breite 1–4), Truppe: OE-Kacheln.
 */
definePageMeta({ layout: 'portal' })
const { command, departments, total } = await useOrgTree()
const staff = computed(() => departments.value.filter(d => !d.oe))
const units = computed(() => departments.value.filter(d => d.oe).flatMap(d => d.units))
const branch = 'relative pl-6 before:absolute before:left-0 before:top-3 before:w-5 before:border-t before:border-line-strong after:absolute after:left-0 after:top-0 after:bottom-0 after:border-l after:border-line-strong last:after:bottom-auto last:after:h-3'
</script>

<template>
  <PortalPage title="Organigramm · Variante A">
    <div class="flex flex-col gap-4.5">
      <p class="m-0 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim">
        Kartenraster · <span class="text-ink">{{ total.filled }}</span> besetzt · <span class="text-[#80D8F8]">{{ total.open }}</span> vakant
      </p>
      <section class="@container rounded-md border border-line bg-surface-200 p-4 sm:p-6">
        <OrgCommandCard
          v-if="command"
          v-bind="command"
          class="max-w-[920px]"
        />
        <div class="relative ml-5 pt-6 before:absolute before:left-0 before:top-0 before:h-6 before:border-l before:border-line-strong">
          <div :class="[branch, 'pb-8']">
            <h3 class="m-0 mb-3 flex items-baseline gap-3 font-display text-[20px] font-bold uppercase leading-6">
              Stab <EuLabel>{{ staff.length }} ABTEILUNGEN</EuLabel>
            </h3>
            <div class="gap-4 @2xl:columns-2 @5xl:columns-3 @[1500px]:columns-4">
              <OrgDeptCard
                v-for="d in staff"
                :key="d.id"
                :d="d"
                class="mb-4 break-inside-avoid"
              />
            </div>
          </div>
          <div :class="branch">
            <h3 class="m-0 mb-3 flex items-baseline gap-3 font-display text-[20px] font-bold uppercase leading-6">
              Truppe <EuLabel>{{ units.length }} OES</EuLabel>
            </h3>
            <ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3 p-0">
              <li
                v-for="u in units"
                :key="u.id"
                class="flex flex-col gap-2 rounded-md border border-line border-t-[3px] bg-surface-100 px-3.5 py-3"
                :style="{ borderTopColor: u.color }"
              >
                <div class="flex items-baseline justify-between gap-2">
                  <NuxtLink
                    :to="`/portal/oes?oe=${u.id}`"
                    class="font-semibold text-ink no-underline hover:underline"
                  >{{ u.name }}</NuxtLink>
                  <span class="font-mono text-[10.5px] text-ink-dim">{{ u.strength }} Mitgl.</span>
                </div>
                <OrgPost
                  v-if="u.post"
                  v-bind="u.post"
                />
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  </PortalPage>
</template>

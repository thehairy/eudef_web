<script setup lang="ts">
/*
 * Kasten „Unsere Mods“ im Baustein „Technik & Mods“: hervorgehobene Mods aus dem Modset als Chips.
 * Ein Klick zeigt darunter, im selben Kasten, die Beschreibung aus dem Steam Workshop und den Link dorthin
 * (Variante A, Wunsch 06.12.2026). Ohne hervorgehobene Mods eine feste Liste. Keine Workshop-Bilder (DSGVO).
 */
import type { LandingFeaturedMod } from '~/utils/landing'

const props = defineProps<{ featured: LandingFeaturedMod[] }>()
// Abgeglichen mit Modset v2.0.0 (01.12.2026), wie bisher auf der Landingpage
const DEMO_MODS = ['ACE', 'ACRE', 'RHS', 'CUP', 'NIArms', 'KAT Medical', 'EUFOR Mod']
const WORKSHOP = 'https://steamcommunity.com/sharedfiles/filedetails/?id='
const open = ref<string | null>(null)
const current = computed(() => props.featured.find(f => f.workshopId === open.value) ?? null)
function toggle(id: string) {
  open.value = open.value === id ? null : id
}
</script>

<template>
  <EuCard
    as="div"
    class="flex-[1_1_420px] min-w-0 p-7"
    data-testid="landing-featured-mods"
  >
    <p class="font-mono text-ink-dim text-[12px] mx-0 mt-0 mb-4.5 tracking-[0.12em]">
      {{ featured.length ? 'UNSERE MODS' : 'KERN-MODS' }}
    </p>
    <div
      v-if="featured.length"
      class="flex flex-wrap gap-2.5"
    >
      <button
        v-for="mod in featured"
        :key="mod.workshopId"
        type="button"
        class="cursor-pointer font-mono text-[15px] font-medium py-2.5 px-4 border border-line-strong rounded-sm bg-bg text-ink hover:border-accent aria-expanded:border-accent aria-expanded:bg-accent-soft aria-expanded:text-accent-text"
        :aria-expanded="open === mod.workshopId"
        :aria-controls="`mod-info-${mod.workshopId}`"
        @click="toggle(mod.workshopId)"
      >
        {{ mod.name }}
      </button>
      <span class="font-mono text-[15px] font-medium py-2.25 px-3.75 border-2 border-accent rounded-sm text-accent-text bg-bg">EUDEF-Mods</span>
    </div>
    <div
      v-else
      class="flex flex-wrap gap-2.5"
    >
      <span
        v-for="mod in DEMO_MODS"
        :key="mod"
        class="font-mono text-[15px] font-medium py-2.5 px-4 border border-line-strong rounded-sm bg-bg"
      >{{ mod }}</span>
      <span class="font-mono text-[15px] font-medium py-2.25 px-3.75 border-2 border-accent rounded-sm text-accent-text bg-bg">EUDEF-Mods</span>
    </div>
    <div
      v-if="current"
      :id="`mod-info-${current.workshopId}`"
      class="mt-5 flex flex-col gap-2.5 border-t border-line pt-5"
      data-testid="landing-mod-info"
    >
      <h3 class="m-0 font-display text-[22px] leading-[1.1] font-bold uppercase">
        {{ current.name }}
      </h3>
      <p
        v-if="current.summary"
        class="m-0 text-[14px] text-ink-muted"
      >
        {{ current.summary }}
      </p>
      <a
        :href="WORKSHOP + current.workshopId"
        target="_blank"
        rel="noopener noreferrer"
        class="self-start font-mono text-[12px] tracking-[0.06em] text-accent-text no-underline"
      >STEAM WORKSHOP ↗</a>
    </div>
    <p
      v-else
      class="text-ink-dim text-[14px] mx-0 mt-6 mb-0"
    >
      {{ featured.length ? 'Mod anklicken für Beschreibung und Link zum Steam Workshop.' : 'Vollständige Liste und Versionsstände im Member-Panel unter „Lexikon & Technik“.' }}
    </p>
  </EuCard>
</template>

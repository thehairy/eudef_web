<script setup lang="ts">
/*
 * Dashboard-Karte der Wunschwand (WUN-51, Variante C): „Gerade gewünscht“ mit den drei meistunterstützten offenen
 * Wünschen (+1 direkt hier), Knopf „+ Wunsch“ für den Dialog und ein Hinweis, wenn die Leitung in den letzten
 * 14 Tagen auf eigene Wünsche geantwortet hat. Hinter dem Feature-Schalter portal.wunschwand.
 */
import { clanWishVariant } from '~/utils/clan-wishes'

const on = useFeature('portal.wunschwand')
const { data, refresh } = useFetch('/api/clan-wishes/top', { key: 'dash-clan-wishes', server: false, immediate: on.value })
const composing = ref(false)

async function created(id: number) {
  composing.value = false
  await navigateTo(`/portal/wunschwand#wunsch-${id}`)
}
</script>

<template>
  <EuCard
    v-if="on && data"
    aria-label="Wunschwand"
    class="flex flex-col gap-2.5 px-5 pt-3 pb-3.5"
    data-testid="dash-clanwish"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="flex flex-wrap items-center gap-2">
        <EuLabel class="text-ink-muted">GERADE GEWÜNSCHT</EuLabel>
        <FeatureBeta flag="portal.wunschwand" />
      </span>
      <EuButton
        size="s"
        variant="secondary"
        data-testid="dash-clanwish-new"
        @click="composing = true"
      >
        + Wunsch
      </EuButton>
    </div>
    <ul
      v-if="data.wishes.length"
      class="m-0 flex list-none flex-col gap-1.5 p-0"
    >
      <li
        v-for="w in data.wishes"
        :key="w.id"
        class="flex items-center gap-2.5"
        data-testid="dash-clanwish-item"
      >
        <ClanwishVote
          :wish="w"
          size="row"
          @changed="refresh()"
        />
        <NuxtLink
          :to="`/portal/wunschwand#wunsch-${w.id}`"
          class="min-w-0 flex-1 truncate text-[13.5px] text-ink no-underline hover:text-accent-text"
        >{{ w.text }}</NuxtLink>
        <EuChip
          v-if="w.status !== 'new'"
          size="s"
          :variant="clanWishVariant(w.status)"
        >
          {{ w.statusLabel }}
        </EuChip>
      </li>
    </ul>
    <p
      v-else
      class="m-0 text-[13px] text-ink-dim"
    >
      Gerade ist kein Wunsch offen. Schreib den ersten!
    </p>
    <NuxtLink
      v-if="data.answered"
      to="/portal/wunschwand"
      class="rounded-sm bg-accent-soft px-2.5 py-2 text-[13px] text-accent-text no-underline"
      data-testid="dash-clanwish-answered"
    ><b>{{ data.answered }}</b> {{ data.answered === 1 ? 'deiner Wünsche hat' : 'deiner Wünsche haben' }} eine Antwort der Leitung <EuGlyph name="arrow-right" /></NuxtLink>
    <NuxtLink
      to="/portal/wunschwand"
      class="self-end font-mono text-[11px] tracking-[0.08em] text-accent-text no-underline"
    >{{ data.open }} OFFEN · WUNSCHWAND <EuGlyph name="arrow-right" /></NuxtLink>
    <ClanwishComposeDialog
      v-if="composing"
      :topics="data.topics"
      :anonymous="data.anonymous"
      :left="data.left"
      @close="composing = false"
      @created="created"
    />
  </EuCard>
</template>

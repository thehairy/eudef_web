<script setup lang="ts">
import { DONATION_PERIOD_LABELS, formatEuro } from '@eudef/domain'
import { apiError, fmtDay } from '~/utils/format'

/*
 * Spenden (Punkteshop Paket 6, Schalter shop.donations): Spendenziel mit Fortschritt, Knöpfe zu PayPal und Hinweis,
 * wer das Geld bekommt. Kompakt auf Dashboard und Shop (je nach Einstellung „Wo“), ausführlich unter Meine Bibliothek ›
 * Spenden mit den eigenen Spenden und der Zustimmung zur Nennung. Spenden kaufen nichts.
 */
const props = defineProps<{ place: 'dashboard' | 'shop' | 'library' }>()
const on = useFeature('shop.donations')
const toast = useToast()
const { data, refresh } = await useFetch('/api/donations', { key: 'donations', immediate: on.value, lazy: props.place !== 'library', server: props.place === 'library' })
const compact = computed(() => props.place !== 'library')
const show = computed(() => on.value && !!data.value?.enabled && (props.place === 'library' || data.value.places[props.place]))
const g = computed(() => data.value?.goal ?? null)
const dayText = (d: string) => fmtDay(d)

const busy = ref<number | null>(null)
async function setNamed(id: number, named: boolean) {
  busy.value = id
  try {
    await $fetch(`/api/donations/${id}`, { method: 'PATCH', body: { named } })
    toast.add({ title: named ? 'Du wirst beim Spendenziel genannt.' : 'Du bleibst anonym.', color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
</script>

<template>
  <EuCard
    v-if="show && data"
    :data-testid="`donations-${place}`"
  >
    <EuCardHead>
      <EuLabel>SPENDEN</EuLabel>
      <span
        v-if="data.recipient"
        class="text-[12px] text-ink-muted"
      >an {{ data.recipient }}</span>
    </EuCardHead>
    <div class="flex flex-col gap-3 px-5 py-4">
      <template v-if="g">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <span class="text-[13px] text-ink-muted">Spendenziel {{ g.label }}</span>
          <span
            class="font-mono text-[14px] text-ink tabular-nums"
            data-testid="donations-progress"
          >{{ formatEuro(g.counted) }} von {{ formatEuro(g.goal) }}</span>
        </div>
        <div
          class="h-2.5 overflow-hidden rounded-full bg-bg-deep"
          role="progressbar"
          :aria-valuenow="Math.min(100, g.pct)"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="`Spendenziel zu ${g.pct} % erreicht`"
        >
          <div
            class="h-full rounded-full"
            :class="g.reached ? 'bg-ok-text' : 'bg-accent'"
            :style="{ width: `${Math.min(100, g.pct)}%` }"
          />
        </div>
        <p
          v-if="g.bonus"
          class="m-0 text-[13px] text-ink-soft"
          data-testid="donations-bonus"
        >
          <template v-if="g.bonus.active">
            Credits-Bonus läuft: {{ g.bonus.factor }} % auf die Teilnahme bis {{ dayText(g.bonus.active.to) }}.
          </template>
          <template v-else-if="g.reached && g.bonus.planned">
            Ziel erreicht! Ab {{ dayText(g.bonus.planned.from) }} gibt es {{ g.bonus.factor }} % Credits auf die Teilnahme.
          </template>
          <template v-else>
            Wird das Ziel erreicht, gibt es im nächsten {{ DONATION_PERIOD_LABELS[g.key.includes('Q') ? 'quarter' : g.key.length === 4 ? 'year' : 'month'] }} {{ g.bonus.factor }} % Credits auf die Teilnahme für alle.
          </template>
        </p>
        <p
          v-if="g.donors.length && !compact"
          class="m-0 text-[13px] text-ink-muted"
          data-testid="donations-donors"
        >
          Danke an {{ g.donors.join(', ') }}<template v-if="g.count > g.donors.length">
            und alle, die anonym gespendet haben
          </template>.
        </p>
      </template>
      <div class="flex flex-wrap gap-2">
        <EuButton
          v-for="(b, i) in data.buttons"
          :key="i"
          :href="b.url"
          target="_blank"
          rel="noopener noreferrer"
          :variant="i === 0 ? 'primary' : 'secondary'"
          size="s"
          data-testid="donations-button"
        >
          {{ b.label }}
        </EuButton>
      </div>
      <p class="m-0 text-[12px] leading-normal text-ink-muted">
        {{ data.hint }} Spenden kaufen keine Credits und keine Items.<template v-if="data.minAmount">
          Ab {{ formatEuro(data.minAmount) }} zählt der volle Betrag fürs Ziel, darunter das, was nach Gebühren ankommt.
        </template>
      </p>
      <NuxtLink
        v-if="compact"
        to="/portal/bibliothek?reiter=spenden"
        class="self-start text-[13px] text-accent-text"
        data-testid="donations-mine-link"
      >
        Meine Spenden
      </NuxtLink>
    </div>
    <section
      v-if="!compact"
      class="border-t border-line"
      data-testid="donations-mine"
    >
      <EuCardHead><EuLabel>DEINE SPENDEN</EuLabel></EuCardHead>
      <p
        v-if="!data.mine.length"
        class="m-0 px-5 py-4 text-[14px] text-ink-muted"
      >
        Noch keine Spende eingetragen. Spenden trägt ein Superuser von Hand ein; das kann ein paar Tage dauern.
      </p>
      <div
        v-for="d in data.mine"
        :key="d.id"
        class="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line px-5 py-3 last:border-b-0"
        data-testid="donation-mine"
      >
        <b class="font-mono text-[14px] text-ink">{{ formatEuro(d.amount) }}</b>
        <span class="text-[13px] text-ink-muted">{{ dayText(d.receivedOn) }} · zählt {{ formatEuro(d.counted) }} für {{ d.period }}</span>
        <EuCheckLabel
          class="ml-auto text-[13px]"
          :model-value="d.named"
          :disabled="busy === d.id"
          data-testid="donation-named"
          @update:model-value="setNamed(d.id, !!$event)"
        >
          Beim Spendenziel nennen
        </EuCheckLabel>
      </div>
    </section>
  </EuCard>
</template>

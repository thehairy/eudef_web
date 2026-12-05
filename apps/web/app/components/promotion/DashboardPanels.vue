<script setup lang="ts">
/*
 * Dashboard: offene Beförderungsvorschläge aus AARs (Freigabe im Event) und vorgemerkte Rangänderungen
 * („Jetzt aussprechen“ oder „Zurückziehen“), siehe ZR-13 und ZR-15.
 */
import { apiError } from '~/utils/format'

const toast = useToast()
const { data, refresh } = await useFetch('/api/promotions', { key: 'dash-promotions', default: () => ({ requests: [], plans: [] }) })
const busy = ref<number | null>(null)
async function act(id: number, what: 'pronounce' | 'withdraw') {
  busy.value = id
  try {
    const r = await $fetch<{ text?: string }>(`/api/promotions/plans/${id}/${what}`, { method: 'POST' })
    toast.add({ title: r?.text ?? 'Vormerkung zurückgezogen.', color: 'success' })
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
  <section
    v-if="data.requests.length"
    aria-label="Offene Freigaben"
    class="rounded-md border border-gold-line bg-surface-200"
    data-testid="dash-promo-requests"
  >
    <div class="border-b border-line px-5 py-3">
      <EuLabel class="text-gold-text">
        BEFÖRDERUNGSVORSCHLÄGE AUS AARs · {{ data.requests.length }} WARTEN AUF FREIGABE
      </EuLabel>
    </div>
    <ul class="m-0 list-none p-0">
      <li
        v-for="q in data.requests"
        :key="q.id"
        class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-5 py-2.5 first:border-t-0"
      >
        <span class="text-[14px]"><strong>{{ q.name }}</strong> · {{ q.from }} → <strong class="text-accent-text">{{ q.to }}</strong><br><span class="text-[12px] text-ink-muted">{{ q.event || '—' }} · vorgeschlagen von {{ q.by }}</span></span>
        <EuButton
          v-if="q.operationId"
          size="s"
          variant="accent"
          :to="`/portal/einsaetze/${q.operationId}`"
        >
          Im AAR entscheiden
        </EuButton>
      </li>
    </ul>
  </section>
  <EuCard
    v-if="data.plans.length"
    aria-label="Vorgemerkte Rangänderungen"
    label="VORGEMERKT · AUSZUSPRECHEN"
    data-testid="dash-promo-plans"
  >
    <ul class="m-0 list-none p-0">
      <li
        v-for="p in data.plans"
        :key="p.id"
        class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-5 py-2.5"
      >
        <span class="text-[14px]"><span class="mr-2 font-mono text-[10px] text-ink-muted">{{ p.kind === 'demotion' ? 'DEGRADIERUNG' : 'BEFÖRDERUNG' }}</span><NuxtLink
          :to="`/portal/mitglieder/${p.memberId}`"
          class="font-semibold text-ink no-underline"
        >{{ p.name }}</NuxtLink> · {{ p.from }} → <strong class="text-accent-text">{{ p.to }}</strong><br><span class="text-[12px] text-ink-muted">vorgemerkt von {{ p.by }} am {{ p.created }}</span></span>
        <span class="flex gap-2">
          <EuButton
            size="s"
            variant="primary"
            title="Auch der Zeus kann sie bei einer Mission aussprechen"
            :disabled="busy === p.id"
            data-testid="plan-pronounce"
            @click="act(p.id, 'pronounce')"
          >Jetzt aussprechen</EuButton>
          <EuButton
            size="s"
            variant="danger"
            :disabled="busy === p.id"
            @click="act(p.id, 'withdraw')"
          >Zurückziehen</EuButton>
        </span>
      </li>
    </ul>
  </EuCard>
</template>

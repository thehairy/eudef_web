<script setup lang="ts">
import { apiError, fmtWhen } from '~/utils/format'

/*
 * 08.1 Meine Bibliothek › Geschenke (Punkteshop Paket 5, Schalter shop.gifts): erhaltene Geschenke annehmen oder
 * ablehnen (nichts kommt automatisch), verschenkte verfolgen und offene zurückziehen, Credits verschenken.
 */
const toast = useToast()
const { refresh: refreshBalance } = useCredits()
const { data, refresh, error } = await useFetch('/api/shop/gifts')
const cur = computed(() => data.value?.currency ?? 'Credits')
const num = (n: number) => n.toLocaleString('de-DE')
const giving = ref(false)
const showDone = ref(false)
const received = computed(() => (data.value?.received ?? []).filter(g => showDone.value || g.status === 'open'))
const CHIP: Record<string, 'ok' | 'pending' | 'dim' | 'danger'> = { open: 'pending', accepted: 'ok', declined: 'danger', expired: 'dim', withdrawn: 'dim' }
const what = (g: { kind: string, amount: number, name: string }) => (g.kind === 'credits' ? `${num(g.amount)} ${cur.value}` : g.name)

const busy = ref<string | null>(null)
async function act(id: number, action: 'accept' | 'decline' | 'withdraw') {
  busy.value = `${action}${id}`
  try {
    await $fetch(`/api/shop/gifts/${id}/${action}`, { method: 'POST' })
    toast.add({
      title: action === 'accept' ? 'Angenommen.' : action === 'decline' ? 'Abgelehnt.' : 'Zurückgezogen.',
      description: action === 'accept' ? 'Items kommen mit dem nächsten Abgleich ins Arsenal.' : 'Der Schenker bekommt alles zurück.',
      color: 'success',
    })
    await Promise.all([refresh(), refreshBalance()])
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
async function sent() {
  giving.value = false
  await refresh()
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Nicht geladen"
    >
      {{ apiError(error).message }}
    </EuNotice>
    <template v-else-if="data">
      <EuCard data-testid="gifts-received">
        <EuCardHead>
          <EuLabel>FÜR DICH</EuLabel>
          <EuCheckLabel
            v-model="showDone"
            class="ml-auto text-[12px]"
          >
            Erledigte zeigen
          </EuCheckLabel>
        </EuCardHead>
        <p
          v-if="!received.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          {{ showDone ? 'Noch keine Geschenke.' : 'Nichts offen.' }}
        </p>
        <section
          v-for="g in received"
          :key="g.id"
          class="flex flex-col gap-1.5 border-b border-line px-5 py-3 last:border-b-0"
          data-testid="gift-received"
        >
          <div class="flex flex-wrap items-center gap-2.5">
            <b class="text-[15px] text-ink">{{ what(g) }}</b>
            <span class="text-[13px] text-ink-muted">von {{ g.from }}</span>
            <EuChip
              size="s"
              :variant="CHIP[g.status] ?? 'dim'"
            >
              {{ g.statusLabel }}
            </EuChip>
            <span
              v-if="g.status === 'open' && g.expiresAt"
              class="text-[12px] text-ink-dim"
            >Antwort bis {{ fmtWhen(g.expiresAt) }}</span>
            <span
              v-if="g.actions.length"
              class="ml-auto flex gap-1.5"
            >
              <EuButton
                size="s"
                variant="primary"
                :disabled="!!busy"
                data-testid="gift-accept"
                @click="act(g.id, 'accept')"
              >
                Annehmen
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                :disabled="!!busy"
                data-testid="gift-decline"
                @click="act(g.id, 'decline')"
              >
                Ablehnen
              </EuButton>
            </span>
          </div>
          <p
            v-if="g.message"
            class="m-0 border-l-2 border-line pl-3 text-[13px] whitespace-pre-line text-ink-soft"
            data-testid="gift-message-text"
          >
            {{ g.message }}
          </p>
          <span
            v-if="g.scopeText"
            class="text-[12px] text-ink-muted"
          >Im Arsenal: {{ g.scopeText }}</span>
        </section>
      </EuCard>

      <EuCard data-testid="gifts-give">
        <EuCardHead>
          <EuLabel>CREDITS VERSCHENKEN</EuLabel>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-4">
          <p class="m-0 text-[13px] leading-normal text-ink-soft">
            Items verschenkst du direkt im Shop. Verfügbar: <b class="font-mono">{{ num(data.available) }} {{ cur }}</b>
          </p>
          <ShopGiftForm
            v-if="giving"
            kind="credits"
            :currency="cur"
            :limits="{ ...data.settings, monthUsed: data.monthUsed }"
            @sent="sent"
            @cancel="giving = false"
          />
          <EuButton
            v-else
            class="self-start"
            size="s"
            data-testid="gift-credits"
            @click="giving = true"
          >
            Credits verschenken
          </EuButton>
        </div>
      </EuCard>

      <EuCard
        v-if="data.sent.length"
        data-testid="gifts-sent"
      >
        <EuCardHead><EuLabel>VON DIR</EuLabel></EuCardHead>
        <section
          v-for="g in data.sent"
          :key="g.id"
          class="flex flex-wrap items-center gap-2.5 border-b border-line px-5 py-3 last:border-b-0"
          data-testid="gift-sent"
        >
          <b class="text-[14px] text-ink">{{ what(g) }}</b>
          <span class="text-[13px] text-ink-muted">an {{ g.to }}, {{ fmtWhen(g.createdAt) }}</span>
          <EuChip
            size="s"
            :variant="CHIP[g.status] ?? 'dim'"
          >
            {{ g.statusLabel }}
          </EuChip>
          <span
            v-if="g.fee"
            class="text-[12px] text-ink-dim"
          >Gebühr {{ num(g.fee) }}</span>
          <EuButton
            v-if="g.actions.includes('withdraw')"
            class="ml-auto"
            size="s"
            variant="ghost"
            :disabled="!!busy"
            data-testid="gift-withdraw"
            @click="act(g.id, 'withdraw')"
          >
            Zurückziehen
          </EuButton>
        </section>
      </EuCard>
    </template>
  </div>
</template>

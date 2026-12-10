<script setup lang="ts">
import { GIFT_LIMITS, giftFee } from '@eudef/domain'
import { apiError } from '~/utils/format'

/*
 * Verschenken (Punkteshop Paket 5, Schalter shop.gifts): ein Item aus dem Katalog (Schenker zahlt den aktuellen Preis,
 * die Beschränkungen gelten beim Beschenkten) oder Credits (mit Gebühr und Monatsgrenze aus den Shop-Einstellungen).
 * Die Credits sind vorgemerkt, bis der Beschenkte annimmt oder ablehnt; ohne Antwort gilt das Geschenk als abgelehnt.
 */
const props = defineProps<{
  kind: 'item' | 'credits'
  product?: { id: number, name: string, price: number } | null
  currency: string
  /** nur bei Credits: Gebühr in Prozent, Monatsgrenze und schon verschenkt */
  limits?: { feePct: number, monthly: number, monthUsed: number, expiryDays: number } | null
}>()
const emit = defineEmits<{ sent: [], cancel: [] }>()
const toast = useToast()
const { refresh: refreshBalance } = useCredits()
const num = (n: number) => n.toLocaleString('de-DE')

const { data: rec } = await useFetch('/api/shop/gifts/recipients', { key: 'shop-gift-recipients' })
const f = reactive({ toId: '', amount: '', message: '' })
const amount = computed(() => Math.max(0, Math.trunc(Number(f.amount.replace(',', '.')) || 0)))
const fee = computed(() => (props.kind === 'credits' && props.limits ? giftFee(amount.value, props.limits.feePct) : 0))
const left = computed(() => (props.limits && props.limits.monthly > 0 ? Math.max(0, props.limits.monthly - props.limits.monthUsed) : null))

const busy = ref(false)
async function submit() {
  busy.value = true
  try {
    const toId = Number(f.toId)
    const message = f.message.trim() || undefined
    await $fetch('/api/shop/gifts', {
      method: 'POST',
      body: props.kind === 'credits' ? { kind: 'credits', toId, amount: amount.value, message } : { kind: 'item', toId, productId: props.product!.id, message },
    })
    toast.add({ title: 'Verschenkt.', description: 'Die Credits sind vorgemerkt, bis das Geschenk angenommen oder abgelehnt ist.', color: 'success' })
    f.toId = ''
    f.amount = ''
    f.message = ''
    await refreshBalance()
    emit('sent')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <form
    class="flex flex-col gap-3"
    data-testid="gift-form"
    @submit.prevent="submit"
  >
    <div class="flex flex-wrap items-end gap-3">
      <EuField
        label="An"
        class="min-w-52 flex-1"
      >
        <EuInput
          v-model="f.toId"
          as="select"
          required
          data-testid="gift-to"
        >
          <option
            value=""
            disabled
          >
            Mitglied wählen
          </option>
          <option
            v-for="m in rec?.members ?? []"
            :key="m.id"
            :value="String(m.id)"
          >
            {{ m.callsign }}
          </option>
        </EuInput>
      </EuField>
      <EuField
        v-if="kind === 'credits'"
        :label="`Betrag (${currency})`"
        class="w-40"
      >
        <EuInput
          v-model="f.amount"
          inputmode="numeric"
          required
          data-testid="gift-amount"
        />
      </EuField>
    </div>
    <EuField
      label="Nachricht (optional)"
      :hint="`${f.message.length} / ${GIFT_LIMITS.message}`"
    >
      <EuInput
        v-model="f.message"
        as="textarea"
        rows="2"
        :maxlength="GIFT_LIMITS.message"
        data-testid="gift-message"
      />
    </EuField>
    <p
      class="m-0 text-[12px] leading-normal text-ink-muted"
      data-testid="gift-hint"
    >
      <template v-if="kind === 'item' && product">
        Du zahlst {{ num(product.price) }} {{ currency }}. Die Credits sind vorgemerkt, bis „{{ product.name }}“ angenommen
        ist; lehnt das Mitglied ab, bekommst du alles zurück.
      </template>
      <template v-else-if="limits">
        <template v-if="amount">
          Es werden {{ num(amount + fee) }} {{ currency }} vorgemerkt{{ fee ? ` (inkl. ${num(fee)} ${currency} Gebühr, ${limits.feePct} %)` : '' }}.
        </template>
        <template v-if="left !== null">
          Diesen Monat noch {{ num(left) }} von {{ num(limits.monthly) }} {{ currency }} verschenkbar.
        </template>
      </template>
      Ohne Antwort binnen {{ limits?.expiryDays ?? 14 }} Tagen gilt das Geschenk als abgelehnt.
    </p>
    <div class="flex gap-2">
      <EuButton
        type="submit"
        variant="primary"
        size="s"
        :disabled="busy || !f.toId || (kind === 'credits' && !amount)"
        data-testid="gift-submit"
      >
        Verschenken
      </EuButton>
      <EuButton
        size="s"
        variant="ghost"
        @click="emit('cancel')"
      >
        Abbrechen
      </EuButton>
    </div>
  </form>
</template>

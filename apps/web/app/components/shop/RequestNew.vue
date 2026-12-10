<script setup lang="ts">
import { apiError } from '~/utils/format'

/*
 * 08 Shop: individuelles Item oder Dienstleistung anfragen. Individuell: Name, Klassenname, Beschreibung; der Festpreis
 * wird nur vorgemerkt. Dienstleistung: Titel, Beschreibung, Priorität; die Anfragegebühr wird sofort abgebucht.
 */
const props = defineProps<{
  product: {
    id: number
    name: string
    type: string
    price: number
    request: { fee: number, rejectionFee: number, refundPct: number, priorities: { key: string, label: string, text: string }[] } | null
  }
  currency: string
}>()
const emit = defineEmits<{ cancel: [] }>()
const toast = useToast()
const { refresh: refreshBalance } = useCredits()
const custom = computed(() => props.product.type === 'custom')
const num = (n: number) => n.toLocaleString('de-DE')

const f = reactive({ title: '', className: '', description: '', priority: 'normal' })
const busy = ref(false)
async function submit() {
  busy.value = true
  try {
    const res = await $fetch('/api/shop/requests', {
      method: 'POST',
      body: {
        productId: props.product.id,
        title: f.title,
        description: f.description,
        className: custom.value ? f.className : undefined,
        priority: custom.value ? undefined : f.priority as 'normal' | 'high' | 'low',
      },
    })
    toast.add({ title: 'Angefragt.', description: custom.value ? 'Die Credits sind vorgemerkt, bis geprüft ist.' : 'Du bekommst eine Nachricht, sobald ein Angebot da ist.', color: 'success' })
    await refreshBalance()
    await navigateTo(`/portal/bibliothek?reiter=anfragen&anfrage=${res.id}`)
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
    class="flex flex-col gap-3 border-t border-line px-5 py-4"
    data-testid="shop-request-form"
    @submit.prevent="submit"
  >
    <EuField :label="custom ? 'Name des Items' : 'Titel'">
      <EuInput
        v-model="f.title"
        :maxlength="128"
        required
        data-testid="shop-request-title"
      />
    </EuField>
    <EuField
      v-if="custom"
      label="Klassenname"
      hint="Wie im Arma-Arsenal, z. B. aus der Config. Der Prüfer kontrolliert ihn."
    >
      <EuInput
        v-model="f.className"
        class="font-mono"
        :maxlength="255"
        required
        data-testid="shop-request-class"
      />
    </EuField>
    <EuField :label="custom ? 'Beschreibung (optional)' : 'Was möchtest du? (mindestens 20 Zeichen)'">
      <EuInput
        v-model="f.description"
        as="textarea"
        rows="4"
        :maxlength="4000"
        :required="!custom"
        data-testid="shop-request-description"
      />
    </EuField>
    <EuField
      v-if="!custom && (product.request?.priorities.length ?? 0) > 1"
      label="Priorität"
      class="max-w-96"
    >
      <EuInput
        v-model="f.priority"
        as="select"
        data-testid="shop-request-priority"
      >
        <option
          v-for="o in product.request!.priorities"
          :key="o.key"
          :value="o.key"
        >
          {{ o.label }}{{ o.text ? ` (${o.text})` : '' }}
        </option>
      </EuInput>
    </EuField>
    <ul class="m-0 flex flex-col gap-1 pl-4 text-[12px] text-ink-muted">
      <template v-if="custom">
        <li>Festpreis {{ num(product.price) }} {{ currency }}: bis zur Entscheidung nur vorgemerkt, abgebucht erst bei Freischaltung.</li>
        <li v-if="product.request?.rejectionFee">
          Bei Ablehnung kann eine Gebühr von {{ num(product.request.rejectionFee) }} {{ currency }} anfallen, ebenso wenn du eine Frist verstreichen lässt.
        </li>
        <li>Der Prüfer kann eine Limitierung auf Waffenklassen vorschlagen; du nimmst sie an oder lehnst ab.</li>
      </template>
      <template v-else>
        <li v-if="product.request?.fee">
          Anfragegebühr {{ num(product.request.fee) }} {{ currency }}: wird sofort abgebucht und nicht erstattet.
        </li>
        <li>Richtpreis {{ num(product.price) }} {{ currency }} (VHB). Du bekommst ein Angebot und kannst zustimmen oder einen Gegenvorschlag machen; abgebucht wird erst bei Zustimmung.</li>
        <li>Storno in der Planung: {{ product.request?.refundPct ?? 0 }} % zurück, in Arbeit nichts.</li>
      </template>
    </ul>
    <div class="flex gap-2">
      <EuButton
        type="submit"
        size="s"
        variant="primary"
        :disabled="busy"
        data-testid="shop-request-submit"
      >
        {{ custom ? 'Anfragen' : (product.request?.fee ? `Anfragen (${num(product.request.fee)} ${currency})` : 'Anfragen') }}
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

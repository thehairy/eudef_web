<script setup lang="ts">
import { formatCredits } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

/*
 * Adminpanel › Shop › Credits, Reiter Konten (nur Superuser): alle Konten mit verfügbar, Kontostand und Vormerkungen,
 * Kontoauszug je Person und die manuelle Buchung (plus oder minus, nur mit Grund). Korrigiert wird nie durch Ändern,
 * nur per Gegenbuchung.
 */
const props = defineProps<{
  currency: string
  accounts: { memberId: number, callsign: string, balance: number, held: number, available: number, openedAt: string }[]
}>()
const emit = defineEmits<{ booked: [] }>()
const toast = useToast()

const search = ref('')
const shown = computed(() => {
  const t = search.value.trim().toLowerCase()
  return t ? props.accounts.filter(a => a.callsign.toLowerCase().includes(t)) : props.accounts
})
const total = computed(() => props.accounts.reduce((s, a) => s + a.balance, 0))

const open = ref<number | null>(null)
const reload = ref(0)
const f = reactive({ memberId: '', amount: '', reason: '' })
const busy = ref(false)
async function bookNow() {
  busy.value = true
  try {
    await $fetch('/api/admin/credits/manual', { method: 'POST', body: { memberId: Number(f.memberId), amount: Math.trunc(Number(f.amount.replace(',', '.'))), reason: f.reason } })
    toast.add({ title: 'Gebucht.', color: 'success' })
    f.amount = ''
    f.reason = ''
    emit('booked')
    reload.value++
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
function show(id: number) {
  open.value = open.value === id ? null : id
  f.memberId = String(id)
}
</script>

<template>
  <div class="flex max-w-[1100px] flex-col gap-5">
    <EuCard>
      <EuCardHead><EuLabel>MANUELLE BUCHUNG</EuLabel></EuCardHead>
      <form
        class="flex flex-wrap items-end gap-3 px-5 py-4"
        @submit.prevent="bookNow"
      >
        <EuField
          label="Person"
          class="min-w-56"
        >
          <EuInput
            v-model="f.memberId"
            as="select"
            required
            data-testid="credits-manual-member"
          >
            <option
              value=""
              disabled
            >
              Bitte wählen
            </option>
            <option
              v-for="a in accounts"
              :key="a.memberId"
              :value="String(a.memberId)"
            >
              {{ a.callsign }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          :label="`Betrag (${currency}, minus zieht ab)`"
          class="w-52"
        >
          <EuInput
            v-model="f.amount"
            inputmode="numeric"
            placeholder="z. B. 50 oder -20"
            required
            data-testid="credits-manual-amount"
          />
        </EuField>
        <EuField
          label="Grund (Pflicht, steht im Kontoauszug)"
          class="min-w-64 flex-1"
        >
          <EuInput
            v-model="f.reason"
            maxlength="512"
            required
            data-testid="credits-manual-reason"
          />
        </EuField>
        <EuButton
          type="submit"
          variant="primary"
          :disabled="busy || !f.memberId || !f.amount.trim() || f.reason.trim().length < 3"
          data-testid="credits-manual-book"
        >
          Buchen
        </EuButton>
      </form>
    </EuCard>

    <div class="flex flex-wrap items-end gap-3">
      <EuField
        label="Suche"
        class="min-w-60 flex-1"
      >
        <EuInput
          v-model="search"
          type="search"
          placeholder="Callsign"
        />
      </EuField>
      <span class="pb-2.5 text-[13px] text-ink-muted">{{ accounts.length }} Konten · {{ formatCredits(total) }} {{ currency }} im Umlauf</span>
    </div>
    <EuCard>
      <p
        v-if="!accounts.length"
        class="m-0 p-5 text-[14px] text-ink-muted"
        data-testid="credits-accounts-empty"
      >
        Noch keine Konten. Konten entstehen, sobald Credits eingeschaltet sind, für alle ab dem eingestellten Rang.
      </p>
      <div
        v-else
        class="overflow-x-auto"
      >
        <table class="w-full border-collapse text-[13px]">
          <thead>
            <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
              <th class="px-5 py-2.5 font-medium">
                Mitglied
              </th>
              <th class="px-3 py-2.5 text-right font-medium">
                Verfügbar
              </th>
              <th class="px-3 py-2.5 text-right font-medium">
                Kontostand
              </th>
              <th class="px-3 py-2.5 text-right font-medium">
                Vorgemerkt
              </th>
              <th class="px-3 py-2.5 font-medium">
                Konto seit
              </th>
              <th class="px-5 py-2.5" />
            </tr>
          </thead>
          <tbody>
            <template
              v-for="a in shown"
              :key="a.memberId"
            >
              <tr
                class="border-t border-line"
                data-testid="credits-account"
              >
                <td class="px-5 py-2 font-semibold">
                  {{ a.callsign }}
                </td>
                <td
                  class="px-3 py-2 text-right font-mono tabular-nums"
                  :class="a.available < 0 ? 'text-danger-text' : ''"
                >
                  {{ formatCredits(a.available) }}
                </td>
                <td class="px-3 py-2 text-right font-mono tabular-nums">
                  {{ formatCredits(a.balance) }}
                </td>
                <td class="px-3 py-2 text-right font-mono tabular-nums text-ink-muted">
                  {{ formatCredits(a.held) }}
                </td>
                <td class="px-3 py-2 text-ink-muted">
                  {{ fmtWhen(a.openedAt) }}
                </td>
                <td class="px-5 py-2 text-right">
                  <EuButton
                    size="s"
                    :aria-pressed="open === a.memberId"
                    data-testid="credits-account-open"
                    @click="show(a.memberId)"
                  >
                    Kontoauszug
                  </EuButton>
                </td>
              </tr>
              <tr v-if="open === a.memberId">
                <td
                  colspan="6"
                  class="bg-surface-100 px-5 py-4"
                >
                  <CreditsStatement
                    :key="reload"
                    :url="`/api/admin/credits/statement/${a.memberId}`"
                  />
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </EuCard>
  </div>
</template>

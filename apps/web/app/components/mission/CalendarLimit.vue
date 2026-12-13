<script setup lang="ts">
/*
 * Missionen › Einstellungen › Missionsvorplanung (WUN-49): bis zu welchem Tag im Kalender (02.3) vorgeplant werden
 * darf. Ändern nur Superuser (Wunsch im Ticket), alle anderen mit Zugang zur Seite sehen den Wert.
 */
import { addDays, germanDay, PLAN_FALLBACK_DAYS } from '@eudef/domain'
import { apiError } from '~/utils/format'

const toast = useToast()
const { me } = useAuth()
const su = computed(() => me.value?.state === 'member' && !!me.value.member?.isSuperuser)
const { data, refresh } = await useFetch('/api/admin/mission-calendar')
const until = ref('')
watch(() => data.value?.settings.until, (v) => {
  until.value = v ?? ''
}, { immediate: true })
const today = new Date().toISOString().slice(0, 10)
const year = Number(today.slice(0, 4))
const QUICK = [`${year + (Number(today.slice(5, 7)) > 6 ? 1 : 0)}-06-30`, `${year}-12-31`, `${year + 1}-12-31`].filter(d => d >= today)
const busy = ref(false)
async function save(value: string | null) {
  busy.value = true
  try {
    await $fetch('/api/admin/mission-calendar', { method: 'POST', body: { until: value } })
    toast.add({ title: value ? `Vorplanung freigegeben bis ${germanDay(value)}.` : `Keine feste Grenze: ${PLAN_FALLBACK_DAYS} Tage ab heute.`, color: 'success' })
    await refresh()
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
  <EuCard data-testid="mission-calendar-limit">
    <EuCardHead>
      <EuLabel>MISSIONSVORPLANUNG (KALENDER)</EuLabel>
      <EuChip
        size="s"
        variant="rule"
      >
        NUR SUPERUSER
      </EuChip>
    </EuCardHead>
    <div class="flex flex-col gap-4 px-5 py-4">
      <p class="m-0 max-w-[760px] text-[13px] text-ink-muted">
        Bis zu diesem Tag dürfen Missionen im
        <NuxtLink
          to="/portal/kalender"
          class="text-accent-text"
        >Kalender (02.3)</NuxtLink>
        vorgeplant werden. Danach ist der Kalender schraffiert und nicht planbar, damit nicht Jahre im Voraus reserviert
        wird. Bestehende Einträge nach einer verkürzten Grenze bleiben stehen. Ohne Datum gilt „{{ PLAN_FALLBACK_DAYS }} Tage ab heute“
        (derzeit {{ germanDay(addDays(today, PLAN_FALLBACK_DAYS)) }}).
      </p>
      <div class="flex flex-wrap items-end gap-3">
        <EuField
          label="Vorplanung freigegeben bis"
          class="w-[220px]"
        >
          <EuInput
            v-model="until"
            type="date"
            :min="today"
            :disabled="!su"
            data-testid="calendar-until"
          />
        </EuField>
        <template v-if="su">
          <EuButton
            v-for="q in QUICK"
            :key="q"
            size="s"
            @click="until = q"
          >
            bis {{ q.slice(8) }}.{{ q.slice(5, 7) }}.{{ q.slice(0, 4) }}
          </EuButton>
        </template>
      </div>
      <p class="m-0 text-[12.5px] text-ink-muted">
        Genehmigen dürfen alle mit dem Recht <b class="text-ink">„Missionsvorplanung“</b> (Portal &amp; Rechte › Rechte, Bereich Missionen).
      </p>
      <div
        v-if="su"
        class="flex gap-2"
      >
        <EuButton
          variant="primary"
          :disabled="busy || !until"
          data-testid="calendar-until-save"
          @click="save(until)"
        >
          Speichern
        </EuButton>
        <EuButton
          v-if="data?.settings.until"
          variant="ghost"
          :disabled="busy"
          @click="save(null)"
        >
          Grenze entfernen
        </EuButton>
      </div>
    </div>
  </EuCard>
</template>

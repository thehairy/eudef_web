<script setup lang="ts">
/*
 * Verwaltung → Rang (DO-15, ZR-14 bis ZR-16): Beförderung, außerordentliche Beförderung (Begründung Pflicht) oder Degradierung,
 * sofort (wirksam ab Datum, auch rückwirkend) oder vormerken; vorgemerkte Änderungen zurückziehen.
 */
import type { DossierData } from '~/types/dossier'
import { apiError } from '~/utils/format'

const props = defineProps<{ memberId: number, admin: NonNullable<DossierData['rankAdmin']>, nextRankId: number | null }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

type Kind = 'regular' | 'extraordinary' | 'demotion'
const KINDS: { key: Kind, label: string }[] = [
  { key: 'regular', label: 'Beförderung' },
  { key: 'extraordinary', label: 'Außerordentliche Beförderung' },
  { key: 'demotion', label: 'Degradierung' },
]
const todayIso = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
const f = reactive({ kind: 'regular' as Kind, rankId: props.nextRankId ? String(props.nextRankId) : '', date: todayIso(), reason: '', when: 'now' as 'now' | 'plan' })
const busy = ref(false)
const needReason = computed(() => f.kind !== 'regular')
const hint = computed(() => f.kind === 'extraordinary'
  ? 'Außer der Reihe, ohne erfüllte Voraussetzungen. Der Stichtag für die nächste Beförderung beginnt neu.'
  : f.kind === 'demotion' ? 'Der Stichtag für die nächste Beförderung beginnt neu.' : 'Regulär – der Beförderungsstand steht im Tab Übersicht.')

async function submit() {
  if (!f.rankId) {
    toast.add({ title: 'Bitte einen Rang wählen.', color: 'error' })
    return
  }
  busy.value = true
  try {
    const r = await $fetch(`/api/members/${props.memberId}/rank`, {
      method: 'POST',
      body: { when: f.when, toRankId: Number(f.rankId), kind: f.kind, reason: f.reason.trim(), ...(f.when === 'now' ? { date: f.date } : {}) },
    })
    toast.add({ title: r.text, color: 'success' })
    f.reason = ''
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
async function withdraw(id: number) {
  busy.value = true
  try {
    await $fetch(`/api/promotions/plans/${id}/withdraw`, { method: 'POST' })
    toast.add({ title: 'Vormerkung zurückgezogen.', color: 'success' })
    emit('changed')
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
  <EuCard
    label="RANG"
    class="min-w-0 flex-[1_1_380px]"
    data-testid="rank-form"
  >
    <div class="flex flex-col gap-3 px-4.5 py-4">
      <div
        role="group"
        aria-label="Art der Änderung"
        class="flex flex-wrap gap-1.5"
      >
        <EuButton
          v-for="k in KINDS"
          :key="k.key"
          size="s"
          :aria-pressed="f.kind === k.key"
          @click="f.kind = k.key"
        >
          {{ k.label }}
        </EuButton>
      </div>
      <div class="flex flex-wrap items-end gap-2.5">
        <EuField
          label="Neuer Rang"
          class="flex-[2_1_200px]"
        >
          <EuInput
            v-model="f.rankId"
            as="select"
            data-testid="rank-select"
          >
            <option value="">
              Rang wählen …
            </option>
            <option
              v-for="r in admin.ranks"
              :key="r.id"
              :value="String(r.id)"
            >
              {{ r.name }} · {{ r.track }}{{ r.current ? ' (aktuell)' : '' }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          v-if="f.when === 'now'"
          label="Wirksam ab (auch rückwirkend)"
        >
          <EuInput
            v-model="f.date"
            type="date"
          />
        </EuField>
      </div>
      <EuField :label="needReason ? 'Begründung (Pflicht)' : 'Begründung'">
        <EuInput
          v-model="f.reason"
          placeholder="z. B. herausragende Führungsleistung bei OP …"
        />
      </EuField>
      <div
        role="group"
        aria-label="Wirksamkeit"
        class="flex flex-wrap items-center gap-1.5"
      >
        <span class="mr-1 text-[13px] text-ink-muted">Wirksam:</span>
        <EuButton
          size="s"
          :aria-pressed="f.when === 'now'"
          @click="f.when = 'now'"
        >
          Sofort
        </EuButton>
        <EuButton
          size="s"
          :aria-pressed="f.when === 'plan'"
          @click="f.when = 'plan'"
        >
          Vormerken
        </EuButton>
      </div>
      <p
        v-if="f.when === 'plan'"
        class="m-0 text-[13px] text-ink-soft"
      >
        Die Änderung ist damit freigegeben. Der Zeus spricht sie bei der nächsten Mission aus, an der das Mitglied teilnimmt – oder jemand mit dieser Funktion im Dashboard.
      </p>
      <p class="m-0 text-[12px] text-ink-muted">
        {{ hint }}
      </p>
      <div>
        <EuButton
          variant="primary"
          :disabled="busy"
          data-testid="rank-submit"
          @click="submit"
        >
          {{ f.when === 'now' ? 'In Dienstakte eintragen' : 'Vormerken' }}
        </EuButton>
      </div>
      <div
        v-for="p in admin.plans"
        :key="p.id"
        class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-accent px-2.5 py-2"
        data-testid="rank-plan"
      >
        <span class="text-[13px]"><strong>{{ p.text }}</strong><br><span class="text-[12px] text-ink-muted">{{ p.by }}</span></span>
        <EuButton
          size="s"
          variant="danger"
          :disabled="busy"
          @click="withdraw(p.id)"
        >
          Zurückziehen
        </EuButton>
      </div>
    </div>
  </EuCard>
</template>

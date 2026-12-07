<script setup lang="ts">
/*
 * Ausfüllpflicht & Zeitstaffel (Adminpanel › Missionen › AAR-Fragen): Hauptschalter (aus = Testphase, keine
 * Zurückhaltung, volle Zeit), Stufen „bis Tag N nach Veröffentlichung → Prozent“ und Endwert für zu spät oder nie.
 */
import { type AarCreditRule, aarCreditError, FEEDBACK_ALWAYS_REQUIRED, eventTypeLabel } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

const toast = useToast()
const { data, refresh } = await useFetch<AarCreditRule>('/api/admin/aar-credit', { key: 'admin-aar-credit' })
const form = reactive<{ active: boolean, tiers: { days: number, percent: number }[], final: number }>({ active: false, tiers: [], final: 0 })
function reset() {
  if (!data.value) return
  form.active = data.value.active
  form.tiers = data.value.tiers.map(t => ({ ...t }))
  form.final = data.value.final
}
watch(data, reset, { immediate: true })

const issue = computed(() => aarCreditError({ ...form, since: null }))
const dirty = computed(() => !!data.value && JSON.stringify({ a: form.active, t: form.tiers, f: form.final }) !== JSON.stringify({ a: data.value.active, t: data.value.tiers, f: data.value.final }))
const always = FEEDBACK_ALWAYS_REQUIRED.map(eventTypeLabel).join(' und ')

function addTier() {
  const last = form.tiers.at(-1)
  form.tiers.push({ days: (last?.days ?? 0) + 7, percent: Math.max(0, (last?.percent ?? 100) - 25) })
}
const num = (e: Event) => Number((e.target as HTMLInputElement).value)

const busy = ref(false)
async function save() {
  busy.value = true
  try {
    await $fetch('/api/admin/aar-credit', { method: 'PUT', body: { active: form.active, tiers: form.tiers, final: form.final } })
    toast.add({ title: 'Zeitstaffel gespeichert', color: 'success' })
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
  <EuCard
    v-if="data"
    data-testid="aar-credit"
  >
    <template #head>
      <EuLabel>AUSFÜLLPFLICHT & ZEITSTAFFEL</EuLabel>
    </template>
    <template #aside>
      <EuChip
        :variant="data.active ? 'ok' : 'pending'"
        data-testid="aar-credit-state"
      >
        {{ data.active ? 'AKTIV' : 'TESTPHASE' }}
      </EuChip>
    </template>
    <div class="flex flex-col gap-4 p-5">
      <p class="m-0 max-w-275 text-[13px] text-ink-soft">
        Bei {{ always }} ist der Feedbackbogen immer Pflicht, bei allen anderen Eventarten entscheidet, wer den AAR schreibt.
        Mit „Alle Missionen verwalten“ lässt sich das Feedback im Event überspringen. Ist die Ausfüllpflicht aktiv, wird die
        Zeit bis zur Abgabe zurückgehalten und je nach Abgabetag anteilig gutgeschrieben – inklusive Ausbildungszeit.
      </p>
      <EuCheckLabel
        v-model="form.active"
        data-testid="aar-credit-active"
      >
        Ausfüllpflicht aktiv
      </EuCheckLabel>
      <p
        class="m-0 text-[12px] text-ink-dim"
        data-testid="aar-credit-hint"
      >
        <template v-if="data.active && data.since">
          Aktiv seit {{ fmtWhen(data.since) }}. Die Staffel gilt für AARs, die seitdem veröffentlicht wurden.
        </template>
        <template v-else>
          Testphase: Es wird nichts zurückgehalten, alle bekommen ihre volle Zeit. Beim Einschalten gilt die Staffel für
          AARs, die ab dann veröffentlicht werden.
        </template>
      </p>
      <div class="flex flex-col gap-2">
        <div
          v-for="(t, i) in form.tiers"
          :key="i"
          class="flex flex-wrap items-center gap-2 text-[14px]"
          :data-testid="`aar-credit-tier-${i}`"
        >
          <span class="w-20 text-ink-muted">Stufe {{ i + 1 }}</span>
          <span>bis Tag</span>
          <EuInput
            :value="t.days"
            type="number"
            min="1"
            max="365"
            size="s"
            class="w-20"
            :aria-label="`Stufe ${i + 1}: Tage`"
            :data-testid="`aar-credit-days-${i}`"
            @change="t.days = num($event)"
          />
          <span>nach Veröffentlichung:</span>
          <EuInput
            :value="t.percent"
            type="number"
            min="0"
            max="100"
            size="s"
            class="w-20"
            :aria-label="`Stufe ${i + 1}: Prozent`"
            :data-testid="`aar-credit-pct-${i}`"
            @change="t.percent = num($event)"
          />
          <span>%</span>
          <EuButton
            v-if="form.tiers.length > 1"
            size="s"
            variant="ghost"
            :aria-label="`Stufe ${i + 1} entfernen`"
            @click="form.tiers.splice(i, 1)"
          >
            ×
          </EuButton>
        </div>
        <div class="flex flex-wrap items-center gap-2 text-[14px]">
          <span class="w-20 text-ink-muted">Danach</span>
          <span>oder nie abgegeben:</span>
          <EuInput
            :value="form.final"
            type="number"
            min="0"
            max="100"
            size="s"
            class="w-20"
            aria-label="Endwert in Prozent"
            data-testid="aar-credit-final"
            @change="form.final = num($event)"
          />
          <span>%</span>
        </div>
        <div>
          <EuButton
            v-if="form.tiers.length < 10"
            size="s"
            variant="ghost"
            data-testid="aar-credit-add"
            @click="addTier"
          >
            + Stufe
          </EuButton>
        </div>
      </div>
      <p
        v-if="issue"
        class="m-0 text-[13px] text-gold-text"
        role="alert"
      >
        {{ issue }}
      </p>
      <div class="flex gap-2">
        <EuButton
          variant="primary"
          :disabled="busy || !dirty || !!issue"
          data-testid="aar-credit-save"
          @click="save"
        >
          Speichern
        </EuButton>
        <EuButton
          v-if="dirty"
          variant="ghost"
          @click="reset"
        >
          Verwerfen
        </EuButton>
      </div>
    </div>
  </EuCard>
</template>

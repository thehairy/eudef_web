<script setup lang="ts">
/*
 * Anonyme Auswertung (WUN-74, Adminpanel › Missionen › AAR-Fragen): Namen der Bewertenden sehen nur Mitglieder mit
 * „Feedback mit Namen einsehen“; die Kommentare sehen alle anderen erst ab einer Mindestzahl abgegebener Bögen.
 */
import { AAR_ANONYMITY_MAX, type AarAnonymityRule } from '@eudef/domain'
import { apiError } from '~/utils/format'

const toast = useToast()
const { data, refresh } = await useFetch<AarAnonymityRule>('/api/admin/aar-anonymity', { key: 'admin-aar-anonymity' })
const minCount = ref(2)
const reset = () => {
  if (data.value) minCount.value = data.value.minCount
}
watch(data, reset, { immediate: true })
const valid = computed(() => Number.isInteger(minCount.value) && minCount.value >= 1 && minCount.value <= AAR_ANONYMITY_MAX)
const dirty = computed(() => !!data.value && minCount.value !== data.value.minCount)

const busy = ref(false)
async function save() {
  busy.value = true
  try {
    await $fetch('/api/admin/aar-anonymity', { method: 'PUT', body: { minCount: minCount.value } })
    toast.add({ title: 'Anonyme Auswertung gespeichert', color: 'success' })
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
    data-testid="aar-anonymity"
  >
    <template #head>
      <EuLabel>ANONYME AUSWERTUNG</EuLabel>
    </template>
    <div class="flex flex-col gap-4 p-5">
      <p class="m-0 max-w-275 text-[13px] text-ink-soft">
        In der Feedback-Auswertung eines Events stehen keine Namen: Wer was geschrieben hat, sehen nur Mitglieder mit
        „Feedback mit Namen einsehen“. Alle anderen sehen die Kommentare erst, wenn genug Bögen abgegeben sind, damit sich ein
        Kommentar nicht einer Person zuordnen lässt. Noten und Stimmen sind immer sichtbar.
      </p>
      <div class="flex flex-wrap items-center gap-2 text-[14px]">
        <span>Kommentare für alle sichtbar ab</span>
        <EuInput
          :value="minCount"
          type="number"
          min="1"
          :max="AAR_ANONYMITY_MAX"
          size="s"
          class="w-20"
          aria-label="Mindestzahl abgegebener Bögen"
          data-testid="aar-anonymity-min"
          @change="minCount = Number(($event.target as HTMLInputElement).value)"
        />
        <span>abgegebenen Bögen</span>
      </div>
      <p
        v-if="valid && minCount <= 2"
        class="m-0 text-[12px] text-ink-dim"
        data-testid="aar-anonymity-hint"
      >
        {{ minCount === 1 ? 'Bei 1 ist jeder Kommentar sofort sichtbar, solange nur einer abgegeben hat, lässt er sich leicht zuordnen.' : 'Bei 2 kann jeder der beiden ablesen, was der andere geschrieben hat. Wirklich anonym wird es ab 3.' }}
      </p>
      <p
        v-if="!valid"
        class="m-0 text-[13px] text-gold-text"
        role="alert"
      >
        Bitte eine ganze Zahl von 1 bis {{ AAR_ANONYMITY_MAX }} angeben.
      </p>
      <div class="flex gap-2">
        <EuButton
          variant="primary"
          :disabled="busy || !dirty || !valid"
          data-testid="aar-anonymity-save"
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

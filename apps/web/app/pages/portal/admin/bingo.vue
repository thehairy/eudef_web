<script setup lang="ts">
/*
 * Adminpanel › Portal & Rechte › Bingo (Superuser und Recht „Bingo verwalten“): Missions-Bingo an/aus (Standard aus), wie viele Einsprüche
 * eine Meldung zurücknehmen, automatische Felder, Feldpool moderieren. Der Discord-Post mit dem Ergebnis wird wie die
 * anderen Posts unter Verbindungen → Discord eingestellt (Standard aus).
 */
import { BINGO_AUTO, BINGO_OBJECTIONS_MAX, BINGO_OBJECTIONS_MIN, type BingoAutoKey, type BingoSettings } from '@eudef/domain'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Bingo · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/bingo')

const form = reactive<BingoSettings>({ enabled: false, objections: 2, auto: { late_signoff: true, empty_slot: true, ended_early: true } })
watch(() => data.value?.settings, (st) => {
  if (st) Object.assign(form, structuredClone(toRaw(st)))
}, { immediate: true })
const setAuto = (k: BingoAutoKey, v: boolean) => (form.auto[k] = v)

const busy = ref(false)
async function save() {
  busy.value = true
  try {
    data.value = await $fetch('/api/admin/bingo', { method: 'POST', body: form })
    toast.add({ title: 'Bingo gespeichert', color: 'success' })
    await refreshNuxtData('bingo-pool')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await refresh()
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <PortalPage title="Bingo">
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Nur mit dem Recht „Bingo verwalten“.
    </EuCard>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-[860px] text-[14px] text-ink-muted">
        Missions-Bingo ist ein Spaß für die Runde, nur für Mitglieder, die es im Konto anschalten. Wer mit „Ja“ oder Slot
        bei einer Mission dabei ist, bekommt zum Beginn eine Karte aus dem Feldpool. Gemeldete Ereignisse leuchten bei
        allen auf, Einsprüche nehmen sie zurück. Ist das Modul aus, verschwinden Reiter und Konto-Karte; gespeicherte
        Felder und Runden bleiben.
      </p>

      <EuCard data-testid="bingo-settings">
        <EuCardHead>
          <EuLabel>EINSTELLUNGEN</EuLabel>
          <EuChip
            size="s"
            :variant="data.settings.enabled ? 'ok' : 'dim'"
            data-testid="bingo-state"
          >
            {{ data.settings.enabled ? 'An' : 'Aus' }}
          </EuChip>
        </EuCardHead>
        <form
          class="flex flex-col gap-4 px-5 py-4"
          @submit.prevent="save"
        >
          <EuCheckLabel
            v-model="form.enabled"
            data-testid="bingo-enabled"
          >
            Missions-Bingo eingeschaltet
          </EuCheckLabel>
          <EuField
            label="Einsprüche, die eine Meldung zurücknehmen"
            :hint="`${BINGO_OBJECTIONS_MIN} bis ${BINGO_OBJECTIONS_MAX}`"
            class="max-w-[280px]"
          >
            <EuInput
              v-model.number="form.objections"
              type="number"
              :min="BINGO_OBJECTIONS_MIN"
              :max="BINGO_OBJECTIONS_MAX"
              data-testid="bingo-objections"
            />
          </EuField>
          <div class="flex flex-col gap-2">
            <EuLabel>AUTOMATISCHE FELDER</EuLabel>
            <div class="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
              <div
                v-for="k in BINGO_AUTO"
                :key="k"
                class="flex flex-col gap-1"
              >
                <EuCheckLabel
                  :model-value="form.auto[k]"
                  :data-testid="`bingo-auto-${k}`"
                  @update:model-value="setAuto(k, $event)"
                >
                  {{ data.autoLabels[k].text }}
                </EuCheckLabel>
                <span class="pl-6 text-[12px] text-ink-dim">{{ data.autoLabels[k].hint }}</span>
              </div>
            </div>
          </div>
          <p class="m-0 text-[13px] text-ink-muted">
            {{ data.counts.players }} Mitspieler · {{ data.counts.fields }} Felder im Pool · {{ data.counts.rounds }} Runden bisher.
            Ergebnis auf Discord: unter
            <NuxtLink
              to="/portal/admin/discord"
              class="text-accent-text"
            >Verbindungen → Discord</NuxtLink> (Standard aus).
          </p>
          <div>
            <EuButton
              type="submit"
              variant="primary"
              :disabled="busy"
              data-testid="bingo-save"
            >
              Speichern
            </EuButton>
          </div>
        </form>
      </EuCard>

      <BingoPool
        v-if="data.settings.enabled"
        admin
      />
      <EuNotice
        v-else
        variant="plain"
      >
        Den Feldpool siehst du hier, sobald das Modul an ist.
      </EuNotice>
    </div>
  </PortalPage>
</template>

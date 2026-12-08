<script setup lang="ts">
/*
 * Konto: Missions-Bingo an/aus (Opt-in, server/lib/bingo.ts). Erscheint nur, wenn das Modul im Adminpanel an ist.
 * An = Reiter „Bingo“ bei Missionen mit „Ja“ oder Slot, und andere Mitspieler dürfen Felder über dich anlegen.
 * Jedes Feld über dich kannst du hier selbst entfernen. Aus = raus aus allen Runden, Felder über dich verschwinden.
 */
import { apiError } from '~/utils/format'

type Me = { enabled: false } | { enabled: true, joined: boolean, notify: boolean, aboutMe: { id: number, text: string, by: string }[] }

const toast = useToast()
const { data, refresh } = await useFetch<Me>('/api/bingo/me', { key: 'bingo-me' })
const busy = ref(false)

async function patch(body: { joined?: boolean, notify?: boolean }) {
  busy.value = true
  try {
    data.value = await $fetch<Me>('/api/bingo/me', { method: 'POST', body })
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

async function remove(id: number) {
  try {
    await $fetch(`/api/bingo/fields/${id}`, { method: 'DELETE' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
</script>

<template>
  <EuCard
    v-if="data?.enabled"
    aria-label="Missions-Bingo"
    data-testid="bingo-account"
  >
    <EuCardHead>
      <span class="flex flex-wrap items-center gap-2"><EuLabel>MISSIONS-BINGO</EuLabel><FeatureBeta flag="missions.bingo" /></span>
      <EuChip
        size="s"
        :variant="data.joined ? 'ok' : 'dim'"
      >
        {{ data.joined ? 'An' : 'Aus' }}
      </EuChip>
    </EuCardHead>
    <div class="flex flex-col gap-3 px-5 py-3.5 text-[14px]">
      <p class="m-0 text-[13px] text-ink-soft">
        Vor jedem Einsatz bekommt jeder Mitspieler eine Bingo-Karte mit Ereignissen wie „Kein Funk“ oder
        „Fahrzeug im Graben“. Was passiert, wird gemeldet. Wer zuerst eine Reihe voll hat, gewinnt.
      </p>
      <EuCheckLabel
        :model-value="data.joined"
        :disabled="busy"
        data-testid="bingo-join"
        @update:model-value="patch({ joined: $event })"
      >
        <span class="flex flex-col">
          <strong class="text-ink">Beim Missions-Bingo mitspielen</strong>
          <span class="text-[12px] text-ink-muted">Damit dürfen andere Mitspieler Felder über dich anlegen. Jedes davon kannst du hier entfernen.</span>
        </span>
      </EuCheckLabel>
      <template v-if="data.joined">
        <EuCheckLabel
          :model-value="data.notify"
          :disabled="busy"
          data-testid="bingo-notify"
          @update:model-value="patch({ notify: $event })"
        >
          Glocke (und Push), wenn in meiner Runde jemand Bingo hat
        </EuCheckLabel>
        <div class="flex flex-col">
          <EuLabel>FELDER ÜBER DICH ({{ data.aboutMe.length }})</EuLabel>
          <p
            v-if="!data.aboutMe.length"
            class="m-0 mt-1 text-[13px] text-ink-dim"
          >
            Noch keine.
          </p>
          <div
            v-for="f in data.aboutMe"
            :key="f.id"
            class="flex items-center justify-between gap-3 border-b border-dashed border-b-surface-300 py-2"
            data-testid="bingo-about-me"
          >
            <span class="flex flex-col"><span>{{ f.text }}</span><span class="text-[12px] text-ink-dim">vorgeschlagen von {{ f.by }}</span></span>
            <EuButton
              size="s"
              variant="danger"
              @click="remove(f.id)"
            >
              Entfernen
            </EuButton>
          </div>
        </div>
      </template>
      <p class="m-0 text-[12px] text-ink-dim">
        Ausschalten nimmt dich aus laufenden Runden, und Felder über dich verschwinden überall.
      </p>
    </div>
  </EuCard>
</template>

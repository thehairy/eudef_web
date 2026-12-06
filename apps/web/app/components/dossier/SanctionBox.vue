<script setup lang="ts">
/*
 * Box „Sanktionen“ in der Dienstakte (DO-26, SA-01 bis SA-07): laufende Sanktionen, Zähler, nächste Stufe, Fehlen je Rolle,
 * Verlauf; „Zähler zurücksetzen“ optional mit Aufheben laufender Sanktionen (auch manueller). Nie bei sich selbst.
 */
import type { DossierData } from '~/types/dossier'
import { apiError } from '~/utils/format'

const props = defineProps<{ memberId: number, box: NonNullable<DossierData['sanctions']> }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const open = ref(false)
const lift = ref(false)
const busy = ref(false)
async function reset() {
  busy.value = true
  try {
    await $fetch(`/api/members/${props.memberId}/sanction-reset`, { method: 'POST', body: { lift: lift.value } })
    toast.add({ title: lift.value ? 'Zähler zurückgesetzt, laufende Sanktionen aufgehoben.' : 'Zähler zurückgesetzt.', color: 'success' })
    open.value = false
    lift.value = false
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
    aria-label="Sanktionen"
    data-testid="sanction-box"
  >
    <EuCardHead>
      <EuLabel>SANKTIONEN</EuLabel>
      <span
        v-if="box.seeAll"
        class="text-[13px] text-ink-soft"
        data-testid="sanction-count"
      >{{ box.count }}</span>
    </EuCardHead>
    <div class="flex flex-col gap-3 px-5 py-3.5">
      <span
        v-if="!box.active.length"
        class="text-[13px] text-ink-muted"
      >Keine laufenden Sanktionen.</span>
      <ul class="m-0 flex list-none flex-col gap-2 p-0">
        <li
          v-for="(a, i) in box.active"
          :key="i"
          class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1"
        >
          <EuChip
            size="s"
            variant="danger"
          >
            LÄUFT {{ a.until }}
          </EuChip>
          <span class="text-[14px] font-semibold">{{ a.text }}</span>
          <span class="flex-[1_1_100%] text-[12px] text-ink-muted">{{ a.src }}</span>
        </li>
      </ul>
      <template v-if="box.seeAll">
        <span
          v-if="box.stage"
          class="text-[12px] text-ink-dim"
        >{{ box.stage }}</span>
        <div
          v-if="box.roles.length"
          class="flex flex-wrap items-center gap-1.5"
        >
          <span class="text-[12px] text-ink-muted">Fehlen je Rolle:</span>
          <EuChip
            v-for="r in box.roles"
            :key="r.role"
            size="s"
            :variant="r.danger ? 'danger' : 'muted'"
            :title="r.next"
          >
            {{ r.role }} · {{ r.n }}×
          </EuChip>
        </div>
        <details v-if="box.hist.length">
          <summary class="cursor-pointer text-[13px] text-ink-soft">
            Verlauf (Sanktionen &amp; Zurücksetzen)
          </summary>
          <ul class="mt-2 mb-0 flex list-none flex-col gap-1 p-0">
            <li
              v-for="(h, i) in box.hist"
              :key="i"
              class="text-[13px] text-ink-soft"
            >
              <span class="mr-2 font-mono text-[11px] text-ink-muted">{{ h.date }}</span>{{ h.text }}
            </li>
          </ul>
        </details>
        <template v-if="box.canReset">
          <EuButton
            v-if="!open"
            size="s"
            class="self-start"
            @click="open = true"
          >
            Zähler zurücksetzen …
          </EuButton>
          <div
            v-else
            role="alertdialog"
            aria-label="Zähler zurücksetzen"
            class="flex flex-col gap-2.5 rounded-md border border-gold-line bg-[rgba(217,160,40,0.08)] p-3"
          >
            <span class="text-[13px]">Unentschuldigtes Fehlen bis heute zählt danach nicht mehr für die Staffel und die Rollenregel. Die Einträge in der Dienstakte bleiben.</span>
            <EuCheckLabel
              v-model="lift"
              class="text-[14px] text-ink"
            >
              Laufende Sanktionen sofort aufheben (auch manuelle)
            </EuCheckLabel>
            <span class="flex flex-wrap gap-2">
              <EuButton
                size="s"
                variant="primary"
                :disabled="busy"
                @click="reset"
              >Zurücksetzen</EuButton>
              <EuButton
                size="s"
                @click="open = false"
              >Abbrechen</EuButton>
            </span>
          </div>
        </template>
      </template>
    </div>
  </EuCard>
</template>

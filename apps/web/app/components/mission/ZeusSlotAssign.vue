<script setup lang="ts">
/**
 * Besetzung eines Slots im Zeus-Modus: eine Stelle zum Einteilen. Der Haken „Fester Slot“ macht die Person zum festen
 * Inhaber (Slot bleibt für sie reserviert); ohne Haken wird ein bisheriger fester Inhaber aufgehoben. Alles wirkt sofort.
 */
const props = defineProps<{
  members: { id: number, callsign: string }[]
  occupant: { id: number, callsign: string, zeusConfirmable: boolean } | null
  /** Fester Inhaber laut Slotliste */
  fixedId: number | null
  busy: boolean
  /** Ungespeicherte Änderungen an der Slotliste oder neuer Slot */
  locked: boolean
}>()
const emit = defineEmits<{
  assign: [memberId: number, fixed: boolean]
  confirm: []
  remove: []
}>()

const nameOf = (id: number) => props.members.find(m => m.id === id)?.callsign ?? 'Ehemaliges Mitglied'
const occIsFixed = computed(() => !!props.occupant && props.fixedId !== null && props.occupant.id === props.fixedId)
const pick = ref('')
const fixed = ref(props.fixedId !== null)
watch(() => props.fixedId, v => (fixed.value = v !== null))
</script>

<template>
  <div
    class="flex w-full flex-col gap-2"
    data-testid="zeus-slot-assign"
  >
    <p class="m-0 text-[13px] text-ink-soft">
      <template v-if="occupant">
        Belegt von <strong class="text-ink">{{ occupant.callsign }}</strong><template v-if="occIsFixed">
          · fester Slot
        </template>
        <template v-else-if="fixedId !== null">
          · reserviert für {{ nameOf(fixedId) }}
        </template>
      </template>
      <template v-else-if="fixedId !== null">
        Frei · reserviert für <strong class="text-ink">{{ nameOf(fixedId) }}</strong> (fester Slot)
      </template>
      <template v-else>
        Frei
      </template>
    </p>
    <div
      v-if="locked"
      class="text-[12px] text-ink-muted"
    >
      Erst die Slotliste speichern, dann einteilen.
    </div>
    <div
      v-else
      class="flex flex-wrap items-center gap-2"
    >
      <EuInput
        v-model="pick"
        as="select"
        size="s"
        class="w-48 max-w-full"
        aria-label="Spieler einteilen"
      >
        <option value="">
          {{ occupant ? 'Anderen Spieler einteilen …' : 'Spieler einteilen …' }}
        </option>
        <option
          v-for="m in members"
          :key="m.id"
          :value="String(m.id)"
        >
          {{ m.callsign }}
        </option>
      </EuInput>
      <EuCheckLabel
        v-model="fixed"
        :disabled="busy"
      >
        Fester Slot
      </EuCheckLabel>
      <EuButton
        size="s"
        variant="accent"
        :disabled="busy || !pick"
        @click="emit('assign', Number(pick), fixed); pick = ''"
      >
        Einteilen
      </EuButton>
      <EuButton
        v-if="occupant?.zeusConfirmable"
        size="s"
        variant="accent"
        :disabled="busy"
        @click="emit('confirm')"
      >
        Bestätigen (fest)
      </EuButton>
      <EuButton
        v-if="occupant || fixedId !== null"
        size="s"
        variant="danger"
        :disabled="busy"
        @click="emit('remove')"
      >
        {{ occupant ? 'Entfernen' : 'Reservierung aufheben' }}
      </EuButton>
    </div>
    <p
      v-if="!locked"
      class="m-0 text-[12px] text-ink-muted"
    >
      Fester Slot: bleibt für die Person reserviert, auch wenn sie sich austrägt. Ohne Haken hebt „Einteilen“ eine bestehende Reservierung auf.
    </p>
  </div>
</template>

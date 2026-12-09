<script setup lang="ts">
/**
 * Besetzung eines Slots im Zeus-Modus: eine Stelle zum Einteilen. Der Haken „Fester Slot“ macht die Person zum festen
 * Inhaber; ohne Haken ist der Slot ein normaler Slot. Geht der feste Inhaber runter, wird der Slot wieder normal.
 * Alles wirkt sofort. Ein Gast (Person ohne Mitgliedskonto) wird per Freitext eingetragen; er belegt den Slot,
 * bekommt aber keine Stunden oder Nachrichten.
 */
const props = defineProps<{
  members: { id: number, callsign: string }[]
  occupant: { id: number, callsign: string, zeusConfirmable: boolean, guest?: boolean } | null
  /** Fester Inhaber laut Slotliste */
  fixedId: number | null
  busy: boolean
  /** Ungespeicherte Änderungen an der Slotliste oder neuer Slot */
  locked: boolean
  /** Ohne „Ohne Freigabe einteilen“: nur diese Personen haben eine Freigabe für die Rolle (null = alle erlaubt) */
  allowed?: number[] | null
}>()
const emit = defineEmits<{
  assign: [memberId: number, fixed: boolean]
  confirm: []
  remove: []
  guest: [name: string]
}>()

const nameOf = (id: number) => props.members.find(m => m.id === id)?.callsign ?? 'Ehemaliges Mitglied'
const occIsFixed = computed(() => !!props.occupant && !props.occupant.guest && props.fixedId !== null && props.occupant.id === props.fixedId)
const allowedSet = computed(() => (props.allowed ? new Set(props.allowed) : null))
const ok = (id: number) => !allowedSet.value || allowedSet.value.has(id)
/* Mit Freigabe zuerst, ohne Freigabe ausgegraut darunter */
const options = computed(() => [...props.members.filter(m => ok(m.id)), ...props.members.filter(m => !ok(m.id))])
const pick = ref('')
const guestName = ref('')
function addGuest() {
  const name = guestName.value.trim()
  if (!name) return
  emit('guest', name)
  guestName.value = ''
}
const fixed = ref(props.fixedId !== null)
watch(() => props.fixedId, v => (fixed.value = v !== null))
</script>

<template>
  <div
    class="flex w-full flex-col gap-2"
    data-testid="zeus-slot-assign"
  >
    <p class="m-0 text-[13px] text-ink-soft">
      <template v-if="occupant?.guest">
        Belegt von Gast <strong class="text-ink">{{ occupant.callsign }}</strong> · kein Mitglied
      </template>
      <template v-else-if="occupant">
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
          v-for="m in options"
          :key="m.id"
          :value="String(m.id)"
          :disabled="!ok(m.id)"
        >
          {{ ok(m.id) ? m.callsign : `${m.callsign} (ohne Freigabe)` }}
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
        v-if="occupant?.zeusConfirmable && ok(occupant.id)"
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
        {{ occupant?.guest ? 'Gast entfernen' : occupant ? 'Entfernen' : 'Reservierung aufheben' }}
      </EuButton>
    </div>
    <form
      v-if="!locked"
      class="flex flex-wrap items-center gap-2"
      data-testid="zeus-guest"
      @submit.prevent="addGuest"
    >
      <EuInput
        v-model="guestName"
        size="s"
        maxlength="64"
        class="w-48 max-w-full"
        :placeholder="occupant?.guest ? 'Anderen Gast eintragen …' : 'Gast (kein Mitglied) …'"
        aria-label="Name des Gasts"
      />
      <EuButton
        type="submit"
        size="s"
        :disabled="busy || !guestName.trim()"
      >
        Gast eintragen
      </EuButton>
    </form>
    <p
      v-if="!locked"
      class="m-0 text-[12px] text-ink-muted"
    >
      Fester Slot: Die Person sitzt fest und kann nicht verdrängt werden. Geht sie runter, ist es wieder ein normaler Slot.
      Gast: Name als Freitext für jemanden ohne Mitgliedskonto; der Slot ist belegt, Stunden und Nachrichten gibt es keine.
      <template v-if="allowed">
        Einteilen nur mit Freigabe für die Rolle, dafür fehlt dir „Ohne Freigabe einteilen“.
      </template>
    </p>
  </div>
</template>

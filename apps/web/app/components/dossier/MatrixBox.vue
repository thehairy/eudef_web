<script setup lang="ts">
/*
 * Sanktionsmatrix-Übersicht in der Dienstakte (DO-25, SA-14 bis SA-20): Punkte mit Abbau, Warnung ab der Grenze mit
 * „Entlassen …“, je Vergehen Stufe, Strafen und Status; „Mitteilung“ erneut anzeigen, „Zurücknehmen“ (Ebene der Stufe).
 */
import type { DossierData } from '~/types/dossier'
import { apiError } from '~/utils/format'

const props = defineProps<{ memberId: number, box: NonNullable<DossierData['matrix']>, discharged: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const busy = ref(false)
const msg = reactive<Record<number, string>>({})
const asking = ref<number | null>(null)
const dz = reactive({ open: false, why: '' })

async function run(fn: () => Promise<unknown>, ok: string) {
  busy.value = true
  try {
    await fn()
    toast.add({ title: ok, color: 'success' })
    emit('changed')
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    busy.value = false
  }
}
async function toggleMsg(id: number) {
  if (msg[id] != null) {
    delete msg[id]
    return
  }
  try {
    msg[id] = (await $fetch(`/api/members/${props.memberId}/matrix/${id}/message`)).text
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
async function revoke(id: number) {
  if (await run(() => $fetch(`/api/members/${props.memberId}/matrix/${id}/revoke`, { method: 'POST' }), 'Sanktion zurückgenommen, Wirkungen aufgehoben.')) asking.value = null
}
async function discharge() {
  if (!dz.why.trim()) {
    toast.add({ title: 'Bitte einen Grund angeben.', color: 'error' })
    return
  }
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
  if (await run(() => $fetch(`/api/members/${props.memberId}/records`, { method: 'POST', body: { kind: 'ENTLASSUNG', date: today, text: dz.why.trim() } }), 'Entlassen.')) Object.assign(dz, { open: false, why: '' })
}
</script>

<template>
  <EuCard
    aria-label="Sanktionsmatrix"
    data-testid="matrix-box"
  >
    <EuCardHead>
      <EuLabel>SANKTIONSMATRIX · VERGEHEN</EuLabel>
      <span
        class="text-[13px] font-semibold"
        data-testid="matrix-points"
      >{{ box.head }}</span>
    </EuCardHead>
    <div
      v-if="box.warn"
      role="alert"
      class="mx-5 mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-danger bg-[rgba(185,28,28,0.1)] px-2.5 py-2"
    >
      <span class="flex-[1_1_260px] text-[13px] text-danger-text">{{ box.points }} Punkte – ab {{ box.limit }} ist ein Ausschluss vorgesehen. Die Entscheidung trifft die Kompanieführung.</span>
      <span
        v-if="discharged"
        class="font-mono text-[11px] text-danger-text"
      >BEREITS ENTLASSEN</span>
      <EuButton
        v-else-if="box.canDismiss && !dz.open"
        size="s"
        class="border-danger bg-danger text-white"
        @click="dz.open = true"
      >
        Entlassen …
      </EuButton>
      <div
        v-if="dz.open"
        class="flex flex-[1_1_100%] flex-wrap items-center gap-2"
      >
        <EuInput
          v-model="dz.why"
          size="s"
          aria-label="Grund der Entlassung"
          class="flex-[1_1_260px]"
        />
        <EuButton
          size="s"
          class="border-danger bg-danger text-white"
          :disabled="busy"
          @click="discharge"
        >
          Ja, entlassen
        </EuButton>
        <EuButton
          size="s"
          @click="dz.open = false"
        >
          Abbrechen
        </EuButton>
        <span class="flex-[1_1_100%] text-[12px] text-ink-soft">Das Mitglied wird als entlassen markiert, aus allen kommenden Missionen ausgetragen und kann sich nicht mehr anmelden. Die Akte bleibt; Wiederaufnahme im Dossier möglich.</span>
      </div>
    </div>
    <ul class="m-0 list-none py-1.5">
      <li
        v-for="r in box.rows"
        :key="r.id"
        class="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line px-5 py-2"
        data-testid="matrix-row"
      >
        <span class="font-mono text-[11px] text-ink-muted">{{ r.date }}</span>
        <span class="flex-[1_1_240px] text-[14px] font-semibold">{{ r.name }}</span>
        <EuChip size="s">
          {{ r.stage }}
        </EuChip>
        <EuChip
          size="s"
          :variant="r.active ? 'danger' : 'dim'"
        >
          {{ r.state }}
        </EuChip>
        <span class="flex-[1_1_100%] text-[13px] text-ink-soft">{{ r.penalties }}</span>
        <span class="flex-[1_1_100%] text-[12px] text-ink-muted">{{ r.why || '—' }} · durch {{ r.by }}</span>
        <span class="flex gap-1.5">
          <EuButton
            v-if="r.canMessage"
            size="s"
            variant="ghost"
            :aria-expanded="msg[r.id] != null"
            @click="toggleMsg(r.id)"
          >Mitteilung</EuButton>
          <EuButton
            v-if="r.canRevoke && asking !== r.id"
            size="s"
            variant="danger"
            @click="asking = r.id"
          >Zurücknehmen</EuButton>
        </span>
        <div
          v-if="asking === r.id"
          role="alertdialog"
          aria-label="Sanktion zurücknehmen"
          class="flex flex-[1_1_100%] flex-wrap items-center gap-2 rounded-md border border-danger-line bg-bg px-3 py-2"
        >
          <span class="flex-[1_1_260px] text-[13px]">Zurücknehmen hebt alle Wirkungen auf (Stunden, Sperren, Rangsperre, Entlassung, Degradierung). Die Punkte zählen nicht mehr.</span>
          <EuButton
            size="s"
            class="border-danger bg-danger text-white"
            :disabled="busy"
            @click="revoke(r.id)"
          >
            Ja, zurücknehmen
          </EuButton>
          <EuButton
            size="s"
            @click="asking = null"
          >
            Abbrechen
          </EuButton>
        </div>
        <EuInput
          v-if="msg[r.id] != null"
          as="textarea"
          readonly
          rows="12"
          aria-label="Mitteilung"
          class="flex-[1_1_100%] text-[13px]"
          :value="msg[r.id]"
        />
      </li>
    </ul>
    <p
      v-if="!box.rows.length"
      class="m-0 px-5 py-2 text-[13px] text-ink-dim"
    >
      Keine Vergehen nach Matrix erfasst.
    </p>
    <p class="m-0 px-5 pt-2.5 pb-3.5 text-[12px] text-ink-dim">
      {{ box.rule }}
    </p>
  </EuCard>
</template>

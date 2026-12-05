<script setup lang="ts">
/*
 * Dashboard-Karte „Manöver-Abmeldungen bestätigen“ (DB-09, DB-16), Markup aus Panel.dc.html: bestätigen oder mit
 * Pflicht-Begründung ablehnen. Abgelehnt bleibt der Status „Nein“, das Fehlen gilt als unentschuldigt.
 */
import type { DashboardTasks } from '../../../server/lib/dashboard'
import { apiError } from '~/utils/format'

defineProps<{ items: DashboardTasks['absences'] }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()
const rejecting = ref<{ key: string, why: string, err: string } | null>(null)
const busy = ref<string | null>(null)
const keyOf = (a: { missionId: number, memberId: number }) => `${a.missionId}|${a.memberId}`

async function decide(a: { missionId: number, memberId: number, name: string }, approve: boolean) {
  const reason = approve ? '' : (rejecting.value?.why ?? '').trim()
  if (!approve && !reason) {
    rejecting.value = { key: keyOf(a), why: rejecting.value?.why ?? '', err: 'Bitte eine Begründung angeben.' }
    return
  }
  busy.value = keyOf(a)
  try {
    await $fetch(`/api/missions/${a.missionId}/absence`, { method: 'POST', body: { memberId: a.memberId, approve, reason } })
    toast.add({ title: approve ? `Abmeldung von ${a.name} bestätigt.` : `Abmeldung von ${a.name} abgelehnt.`, color: 'success' })
    rejecting.value = null
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
</script>

<template>
  <section
    v-if="items.length"
    aria-label="Manöver-Abmeldungen bestätigen"
    class="flex flex-col gap-2 rounded-md border border-gold-line bg-surface-200 px-5 pt-3 pb-3.5"
    data-testid="dash-drill-absences"
  >
    <div class="flex flex-wrap justify-between gap-2">
      <EuLabel class="text-gold-text">
        MANÖVER-ABMELDUNGEN BESTÄTIGEN
      </EuLabel><span class="font-mono text-[11px] text-ink-muted">{{ items.length }}</span>
    </div>
    <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
      <li
        v-for="a in items"
        :key="keyOf(a)"
        class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-md border border-line bg-bg px-2.5 py-2"
      >
        <span class="min-w-0 flex-[1_1_200px] text-[13px]"><strong>{{ a.name }}</strong> · „{{ a.why }}“<br><span class="text-[12px] text-ink-muted">{{ a.mission }}</span><br><span class="text-[11px] text-ink-dim">{{ a.by }}</span></span>
        <span
          v-if="rejecting?.key !== keyOf(a)"
          class="flex flex-wrap gap-1.5"
        >
          <EuButton
            size="s"
            variant="primary"
            :disabled="busy === keyOf(a)"
            data-testid="drill-confirm"
            @click="decide(a, true)"
          >Bestätigen</EuButton>
          <EuButton
            size="s"
            variant="danger"
            :disabled="busy === keyOf(a)"
            data-testid="drill-reject"
            @click="rejecting = { key: keyOf(a), why: '', err: '' }"
          >Ablehnen</EuButton>
          <EuButton
            size="s"
            variant="ghost"
            :to="`/portal/missionen/${a.missionId}`"
          >Mission</EuButton>
        </span>
        <div
          v-else
          class="flex flex-[1_1_100%] flex-wrap items-center gap-1.5"
        >
          <EuInput
            v-model="rejecting.why"
            size="s"
            class="flex-[1_1_200px]"
            :aria-label="`Begründung der Ablehnung für ${a.name}`"
            placeholder="Begründung (Pflicht)"
            data-testid="drill-reject-reason"
            @input="rejecting.err = ''"
          />
          <EuButton
            size="s"
            class="border-danger bg-danger text-white"
            :disabled="busy === keyOf(a)"
            data-testid="drill-reject-go"
            @click="decide(a, false)"
          >
            Ablehnen
          </EuButton>
          <EuButton
            size="s"
            @click="rejecting = null"
          >
            Abbrechen
          </EuButton>
          <span
            v-if="rejecting.err"
            role="alert"
            class="flex-[1_1_100%] text-[12px] text-warn-text"
          >{{ rejecting.err }}</span>
          <span class="flex-[1_1_100%] text-[11px] text-ink-dim">Abgelehnt bleibt der Status „Nein“, das Fehlen gilt als unentschuldigt. Das Mitglied sieht die Begründung.</span>
        </div>
      </li>
    </ul>
  </section>
</template>

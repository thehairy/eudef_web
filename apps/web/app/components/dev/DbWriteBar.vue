<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank: Schreibmodus starten und beenden. Nur für Personen auf der Freigabeliste; gilt 15
 * Minuten und braucht einen Grund (steht bei jeder Änderung im Protokoll). Läuft er, zeigt ein roter Balken bis wann.
 */
import { DB_WRITE } from '@eudef/domain'
import { apiError, fmtSlotTime } from '~/utils/format'

const props = defineProps<{ writer: boolean, mode: { until: string, reason: string } | null }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

const asking = ref(false)
const reason = ref('')
const busy = ref(false)
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now()
    if (props.mode && Date.parse(props.mode.until) <= now.value) emit('changed')
  }, 15_000)
})
onBeforeUnmount(() => clearInterval(timer))
const minutesLeft = computed(() => (props.mode ? Math.max(0, Math.ceil((Date.parse(props.mode.until) - now.value) / 60_000)) : 0))

async function start() {
  busy.value = true
  try {
    await $fetch('/api/dev/db/write/mode', { method: 'POST', body: { reason: reason.value } })
    asking.value = false
    reason.value = ''
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
async function stop() {
  await $fetch('/api/dev/db/write/mode', { method: 'DELETE' }).catch(() => {})
  emit('changed')
}
</script>

<template>
  <div
    v-if="mode"
    class="flex flex-wrap items-center gap-3 rounded-md border border-danger-text bg-danger-soft px-4 py-2.5 text-[13px] text-danger-text"
    data-testid="db-write-bar"
  >
    <b class="font-mono text-[11px] tracking-[0.12em]">SCHREIBMODUS</b>
    <span>bis {{ fmtSlotTime(mode.until) }} Uhr (noch {{ minutesLeft }} min) · {{ mode.reason }}</span>
    <span class="flex-1" />
    <EuButton
      size="s"
      data-testid="db-write-stop"
      @click="stop"
    >
      Beenden
    </EuButton>
  </div>
  <div
    v-else-if="writer"
    class="flex flex-wrap items-end gap-3"
  >
    <EuButton
      v-if="!asking"
      size="s"
      data-testid="db-write-start"
      @click="asking = true"
    >
      <EuGlyph name="pencil" /> Schreibmodus …
    </EuButton>
    <template v-else>
      <EuField
        :label="`Wozu? (gilt ${DB_WRITE.modeMinutes} Minuten, steht im Protokoll)`"
        size="s"
        class="min-w-80 flex-1"
      >
        <EuInput
          v-model="reason"
          size="s"
          :maxlength="DB_WRITE.reasonMax"
          placeholder="z. B. Doppelte Anmeldung von Mission 12 entfernen"
          data-testid="db-write-reason"
          @keydown.enter="start"
        />
      </EuField>
      <EuButton
        size="s"
        variant="primary"
        :disabled="busy || reason.trim().length < DB_WRITE.reasonMin"
        data-testid="db-write-go"
        @click="start"
      >
        Starten
      </EuButton>
      <EuButton
        size="s"
        variant="ghost"
        @click="asking = false"
      >
        Abbrechen
      </EuButton>
    </template>
  </div>
</template>

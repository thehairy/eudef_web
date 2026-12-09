<script setup lang="ts">
/**
 * „Server offen“ (06.8 Discord): Zeus, Missionsleitung und wer die Mission erstellt hat posten in den Discord-Channel der
 * Mission, dass man joinen kann. Erscheint nur, wenn der Missions-Channel existiert und die Funktion eingeschaltet ist;
 * frei ab einer Stunde vor Beginn, optional mit kurzem Hinweis.
 */
import { apiError } from '~/utils/format'

const props = defineProps<{ missionId: number }>()
const toast = useToast()
const { data, refresh } = await useFetch(() => `/api/missions/${props.missionId}/discord`, { server: false })
const open = ref(false)
const note = ref('')
const busy = ref(false)
/* Minütlich neu prüfen, ob der Knopf schon frei ist */
const tick = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => (tick.value = Date.now()), 30_000)
})
onBeforeUnmount(() => clearInterval(timer))
const fromAt = computed(() => (data.value?.from ? new Date(data.value.from) : null))
const tooEarly = computed(() => !!fromAt.value && tick.value < fromAt.value.getTime())
async function post() {
  busy.value = true
  try {
    await $fetch(`/api/missions/${props.missionId}/server-open`, { method: 'POST', body: { note: note.value } })
    toast.add({ title: 'Wird in der nächsten Minute im Missions-Channel gepostet.', color: 'success' })
    open.value = false
    note.value = ''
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
  <template v-if="data?.serverOpen && data.channel">
    <EuButton
      v-if="!open"
      variant="discord"
      data-testid="server-open"
      :disabled="tooEarly"
      :title="tooEarly && fromAt ? `Ab ${fromAt.toLocaleTimeString('de-DE', { timeStyle: 'short' })} Uhr (eine Stunde vor Beginn)` : undefined"
      @click="open = true"
    >
      {{ tooEarly && fromAt ? `Server offen ab ${fromAt.toLocaleTimeString('de-DE', { timeStyle: 'short' })} Uhr` : 'Server offen melden' }}
    </EuButton>
    <div
      v-else
      class="flex flex-col gap-2 rounded-md border border-line px-4 py-3"
    >
      <EuField
        label="Hinweis (optional)"
        size="s"
        :hint="data.serverOpenAt ? `Zuletzt gemeldet ${new Date(data.serverOpenAt).toLocaleTimeString('de-DE', { timeStyle: 'short' })} Uhr` : 'Postet „Server ist offen, ihr könnt joinen“ in den Missions-Channel.'"
      >
        <EuInput
          v-model="note"
          size="s"
          maxlength="500"
          placeholder="z. B. TS-Kanal Einsatz"
        />
      </EuField>
      <div class="flex gap-2">
        <EuButton
          size="s"
          variant="discord"
          :disabled="busy"
          data-testid="server-open-post"
          @click="post"
        >
          Auf Discord posten
        </EuButton>
        <EuButton
          size="s"
          variant="ghost"
          @click="open = false"
        >
          Abbrechen
        </EuButton>
      </div>
    </div>
  </template>
</template>

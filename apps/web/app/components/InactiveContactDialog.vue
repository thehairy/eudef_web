<script setup lang="ts">
/*
 * Inaktive per Discord anschreiben (Recht „Inaktive anschreiben & als aktiv markieren“): Vorschau der Vorlage
 * „Inaktive anschreiben“ (Adminpanel › Verbindungen › Discord › Nachrichten) für die erste Person, Zusatz {zusatz},
 * Hinweis auf Personen ohne Discord-Konto und kürzlich Angeschriebene.
 */
import type { ContactTarget, ContactTemplate } from '~/utils/activity'
import { apiError, fmtDay } from '~/utils/format'

const props = defineProps<{ targets: ContactTarget[], template: ContactTemplate }>()
const emit = defineEmits<{ close: [], sent: [] }>()

const { me } = useAuth()
const myName = computed(() => (me.value && me.value.state === 'member' ? me.value.member?.callsign ?? '' : ''))
/* Discord-Vorlagen ändert, wer „Discord verwalten“ hat (Superuser haben jedes Recht) */
const canDiscord = computed(() => !!(me.value && me.value.state === 'member' && me.value.member?.permissions.includes('discord.manage')))

const zusatz = ref('')
const busy = ref(false)
const reachable = computed(() => props.targets.filter(t => t.discord))
const noDiscord = computed(() => props.targets.filter(t => !t.discord))
/* Kürzlich angeschrieben: in den letzten 7 Tagen */
const recent = computed(() => props.targets.filter(t => t.lastContact && Date.now() - new Date(t.lastContact.at).getTime() < 7 * 86_400_000))
const blocked = computed(() => !props.template.botEnabled ? 'Der Discord-Bot ist ausgeschaltet.' : !props.template.enabled ? 'Die Nachricht „Inaktive anschreiben“ ist ausgeschaltet.' : '')

/* Vorschau wie fillText: Zeilen, deren Platzhalter alle leer sind, fallen weg */
const preview = computed(() => {
  const t = reachable.value[0] ?? props.targets[0]
  if (!t) return ''
  const vars: Record<string, string> = {
    name: t.callsign,
    erwaehnung: '',
    zuletzt: t.lastActiveOn ? fmtDay(t.lastActiveOn) : 'nie',
    tage: t.days === null ? '' : String(t.days),
    zusatz: zusatz.value.trim(),
    von: myName.value,
    link: '…/portal/missionen',
  }
  return props.template.text.split('\n').filter((line) => {
    const keys = [...line.matchAll(/\{(\w+)\}/g)].map(m => m[1]!)
    return !keys.length || keys.some(k => vars[k])
  }).map(line => line.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m)).join('\n').trim()
})

const toast = useToast()
async function send() {
  if (busy.value || blocked.value || !reachable.value.length) return
  busy.value = true
  try {
    const r = await $fetch('/api/members/inactive/contact', { method: 'POST', body: { memberIds: reachable.value.map(t => t.id), zusatz: zusatz.value } })
    toast.add({
      title: r.sent.length === 1 ? `Nachricht an ${r.sent[0]} geht raus.` : `${r.sent.length} Nachrichten gehen raus.`,
      description: r.skipped.length ? `Nicht angeschrieben: ${r.skipped.join(', ')}` : undefined,
      color: r.sent.length ? 'success' : 'warning',
    })
    emit('sent')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !busy.value) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
      @click.self="!busy && emit('close')"
    >
      <form
        class="flex w-[min(600px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5 text-left"
        role="dialog"
        aria-modal="true"
        aria-label="Per Discord anschreiben"
        data-testid="inactive-contact-dialog"
        @submit.prevent="send"
      >
        <div class="flex items-center justify-between gap-3">
          <h2 class="m-0 font-display text-[22px] font-bold uppercase">
            Per Discord anschreiben
          </h2>
          <EuButton
            size="icon"
            variant="ghost"
            aria-label="Schließen"
            :disabled="busy"
            @click="emit('close')"
          >
            ×
          </EuButton>
        </div>
        <p class="m-0 text-[14px] text-ink-soft">
          <template v-if="targets.length === 1">
            Direktnachricht an <b class="text-ink">{{ targets[0]!.callsign }}</b>
            (zuletzt aktiv {{ targets[0]!.lastActiveOn ? `am ${fmtDay(targets[0]!.lastActiveOn)}, vor ${targets[0]!.days} Tagen` : ': nie' }}).
          </template>
          <template v-else>
            Je eine Direktnachricht an <b class="text-ink">{{ reachable.length }}</b> inaktive Mitglieder.
          </template>
        </p>
        <EuNotice
          v-if="blocked"
          variant="danger"
          data-testid="inactive-contact-blocked"
        >
          {{ blocked }} <template v-if="canDiscord">
            Einschalten unter <NuxtLink
              to="/portal/admin/discord?tab=messages"
              class="underline"
            >Adminpanel › Discord › Nachrichten</NuxtLink>.
          </template><template v-else>
            Wer „Discord verwalten“ hat, kann das im Adminpanel einschalten.
          </template>
        </EuNotice>
        <EuNotice
          v-if="noDiscord.length"
          variant="warn"
          data-testid="inactive-contact-nodiscord"
        >
          Ohne bestätigtes Discord-Konto, bekommt nichts: {{ noDiscord.map(t => t.callsign).join(', ') }}
        </EuNotice>
        <EuNotice
          v-if="recent.length"
          variant="info"
        >
          In den letzten 7 Tagen schon angeschrieben: {{ recent.map(t => `${t.callsign} (${fmtDay(String(t.lastContact!.at).slice(0, 10))})`).join(', ') }}
        </EuNotice>
        <EuField
          label="Zusatz (optional)"
          hint="Steht in der Nachricht an der Stelle {zusatz}, für alle gleich."
        >
          <EuInput
            v-model="zusatz"
            as="textarea"
            rows="3"
            maxlength="1500"
            placeholder="z. B. Am Samstag startet die neue Kampagne."
            data-testid="inactive-contact-zusatz"
          />
        </EuField>
        <div class="flex flex-col gap-1.5">
          <EuLabel class="text-ink-muted">
            VORSCHAU{{ reachable.length > 1 ? ` (${reachable[0]!.callsign})` : '' }}
          </EuLabel>
          <pre
            v-if="template.format === 'text'"
            class="m-0 whitespace-pre-wrap rounded-md border border-line bg-surface-200 px-3 py-2.5 font-sans text-[14px] text-ink-soft"
            data-testid="inactive-contact-preview"
          >{{ preview }}</pre>
          <p
            v-else
            class="m-0 text-[13px] text-ink-dim"
          >
            Die Vorlage ist im Format Components V2, die Vorschau gibt es im Adminpanel.
          </p>
          <p class="m-0 text-[12px] text-ink-dim">
            Vorlage ändern (mit „Discord verwalten“): <NuxtLink
              v-if="canDiscord"
              to="/portal/admin/discord?tab=messages"
              class="underline"
            >Adminpanel › Discord › Nachrichten › Inaktive anschreiben</NuxtLink><template v-else>
              Adminpanel › Discord › Nachrichten › Inaktive anschreiben
            </template>
          </p>
        </div>
        <div class="flex flex-wrap justify-end gap-2">
          <EuButton
            :disabled="busy"
            @click="emit('close')"
          >
            Abbrechen
          </EuButton>
          <EuButton
            type="submit"
            variant="primary"
            :disabled="busy || !!blocked || !reachable.length"
            data-testid="inactive-contact-send"
          >
            {{ busy ? 'Einen Moment …' : reachable.length > 1 ? `${reachable.length} Nachrichten senden` : 'Nachricht senden' }}
          </EuButton>
        </div>
      </form>
    </div>
  </Teleport>
</template>

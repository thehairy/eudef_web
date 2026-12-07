<script setup lang="ts">
/*
 * Konto: Skilltree-Konto (LMS) verknüpfen. Das Mitglied trägt seinen Benutzernamen aus dem Skilltree ein, jemand mit
 * „Meilensteine vergeben“ bestätigt im Adminpanel (Verbindungen › Skilltree). Danach zeigt das Profil unter
 * „Ausbildungen“ Level und Punkte je Skilltree-Projekt.
 */
import { apiError, fmtWhen } from '~/utils/format'

const toast = useToast()
const { data, refresh } = await useFetch('/api/account/skilltree', { key: 'account-skilltree' })
const username = ref('')
const busy = ref(false)

async function run(fn: () => Promise<unknown>, ok: string) {
  busy.value = true
  try {
    await fn()
    toast.add({ title: ok, color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const request = () => run(() => $fetch('/api/account/skilltree', { method: 'POST', body: { username: username.value } }), 'Anfrage gesendet. Ein Ausbilder bestätigt sie.')
const remove = (pending: boolean) => run(() => $fetch('/api/account/skilltree', { method: 'DELETE' }), pending ? 'Anfrage zurückgezogen.' : 'Verknüpfung gelöst.')
</script>

<template>
  <EuCard
    v-if="data && (data.available || data.link)"
    aria-label="Skilltree-Verknüpfung"
    data-testid="skilltree-link"
  >
    <EuCardHead>
      <EuLabel>SKILLTREE-VERKNÜPFUNG</EuLabel>
      <EuChip
        v-if="data.link"
        :variant="data.link.confirmedAt ? 'ok' : 'pending'"
        size="s"
        data-testid="skilltree-link-state"
      >
        {{ data.link.confirmedAt ? 'verknüpft' : 'wartet auf Bestätigung' }}
      </EuChip>
    </EuCardHead>
    <div class="flex flex-col gap-2 px-5 py-3.5 text-[14px]">
      <template v-if="data.link?.confirmedAt">
        <div><span class="text-ink-muted">Skilltree-Konto:&nbsp;</span><b class="font-semibold">{{ data.link.username }}</b></div>
        <div>
          <span class="text-ink-muted">Verknüpft seit:&nbsp;</span>{{ fmtWhen(data.link.confirmedAt) }}<template v-if="data.link.confirmedBy">
            · bestätigt von {{ data.link.confirmedBy }}
          </template>
        </div>
        <p class="m-0 text-[12px] text-ink-muted">
          Deinen Fortschritt aus dem Skilltree siehst du im Profil unter „Ausbildungen“.
        </p>
        <div>
          <EuButton
            size="s"
            variant="danger"
            :disabled="busy"
            data-testid="skilltree-unlink"
            @click="remove(false)"
          >
            Verknüpfung lösen
          </EuButton>
        </div>
      </template>
      <template v-else-if="data.link">
        <div><span class="text-ink-muted">Angefragt:&nbsp;</span><b class="font-semibold">{{ data.link.username }}</b> · {{ fmtWhen(data.link.requestedAt) }}</div>
        <p class="m-0 text-[12px] text-ink-muted">
          Ein Ausbilder bestätigt, dass das Konto dir gehört. Bis dahin zeigt das Portal noch keinen Fortschritt.
        </p>
        <div>
          <EuButton
            size="s"
            :disabled="busy"
            data-testid="skilltree-withdraw"
            @click="remove(true)"
          >
            Anfrage zurückziehen
          </EuButton>
        </div>
      </template>
      <form
        v-else
        class="flex flex-col gap-3"
        @submit.prevent="request"
      >
        <p class="m-0 text-[13px] text-ink-soft">
          Trag die <b class="text-ink">E-Mail-Adresse</b> ein, mit der du dich im Skilltree<template v-if="data.url">
            ({{ data.url.replace(/^https?:\/\//, '') }})
          </template> anmeldest – das ist dort dein Benutzername, nicht der angezeigte Name. Ein Ausbilder bestätigt, dass
          das Konto dir gehört; danach siehst du deinen Fortschritt im Profil.
        </p>
        <div class="flex flex-wrap items-end gap-2">
          <EuField label="Skilltree-Login (E-Mail)">
            <EuInput
              v-model="username"
              maxlength="128"
              autocomplete="off"
              placeholder="name@example.com"
              class="w-64 max-w-full"
              data-testid="skilltree-username"
            />
          </EuField>
          <EuButton
            type="submit"
            variant="primary"
            :disabled="busy || !username.trim()"
            data-testid="skilltree-request"
          >
            Verknüpfung anfragen
          </EuButton>
        </div>
      </form>
    </div>
  </EuCard>
</template>

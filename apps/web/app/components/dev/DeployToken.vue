<script setup lang="ts">
/*
 * Entwicklerportal › 02 Deploy › „Dein GitHub-Token“: jeder Superuser hinterlegt sein eigenes fine-grained Token,
 * mit dem er Deploy-PRs anlegt und mergt. Der Server prüft es bei GitHub und speichert es verschlüsselt; die Seite
 * bekommt es nie zurück, sie zeigt nur das GitHub-Konto. Ohne eigenes Token gilt das aus der Umgebung (falls gesetzt).
 */
import { apiError, fmtWhen } from '~/utils/format'

defineProps<{ source: 'own' | 'deploy' | 'portal' | null }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

interface Info { set: boolean, login: string | null, savedAt: string | null, broken: boolean, canStore: boolean }
const { data: info, refresh } = useLazyFetch<Info>('/api/dev/deploy/token')
const editing = ref(false)
const token = ref('')
const saving = ref(false)

async function save() {
  saving.value = true
  try {
    const res = await $fetch<{ login: string }>('/api/dev/deploy/token', { method: 'PUT', body: { token: token.value } })
    toast.add({ title: `Token gespeichert (GitHub: ${res.login}).`, color: 'success' })
    token.value = ''
    editing.value = false
    await refresh()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    saving.value = false
  }
}
async function remove() {
  try {
    await $fetch('/api/dev/deploy/token', { method: 'DELETE' })
    toast.add({ title: 'Eigenes Token entfernt.', color: 'success' })
    await refresh()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}
const SOURCE = {
  own: 'Anlegen und Mergen laufen mit deinem Token.',
  deploy: 'Ohne eigenes Token laufen Anlegen und Mergen mit dem Token vom Server (NUXT_DEPLOY_TOKEN).',
  portal: 'Ohne eigenes Token laufen Anlegen und Mergen mit dem Portal-Token vom Server (NUXT_GITHUB_TOKEN), falls es Schreibrecht hat.',
} as const
</script>

<template>
  <EuCard data-testid="deploy-token">
    <EuCardHead>
      <EuLabel>DEIN GITHUB-TOKEN</EuLabel>
      <span
        v-if="info?.set && !info.broken"
        class="flex items-center gap-2 text-[13px] text-ink-muted"
        data-testid="deploy-token-state"
      >
        <EuChip
          size="s"
          variant="ok"
        >Hinterlegt</EuChip>
        GitHub: <b class="font-mono text-ink">{{ info.login ?? '?' }}</b> · seit {{ fmtWhen(info.savedAt) }}
      </span>
      <span
        v-else
        class="text-[13px] text-ink-muted"
        data-testid="deploy-token-state"
      >{{ info?.broken ? 'Gespeichert, aber nicht mehr lesbar (Server-Schlüssel geändert). Bitte neu hinterlegen.' : 'Keins hinterlegt' }}</span>
      <span class="flex-1" />
      <div class="flex gap-2">
        <EuButton
          v-if="!editing"
          size="s"
          :disabled="info && !info.canStore"
          data-testid="deploy-token-edit"
          @click="editing = true"
        >
          {{ info?.set ? 'Ersetzen' : 'Token hinterlegen' }}
        </EuButton>
        <EuButton
          v-if="info?.set && !editing"
          size="s"
          variant="ghost"
          data-testid="deploy-token-delete"
          @click="remove"
        >
          Entfernen
        </EuButton>
      </div>
    </EuCardHead>
    <div class="flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-muted">
      <p class="m-0">
        Jeder Superuser nutzt sein eigenes Token; es gilt nur für dich, wird verschlüsselt gespeichert und nie wieder
        angezeigt. {{ source ? SOURCE[source] : 'Ohne Token geht Anlegen und Mergen nur auf GitHub.' }}
      </p>
      <p
        v-if="info && !info.canStore"
        class="m-0 text-danger-text"
      >
        Auf dem Server fehlt NUXT_SECRET_KEY, deshalb lässt sich kein Token speichern.
      </p>
      <div
        v-if="editing"
        class="flex flex-col gap-3 rounded-md border border-line bg-surface-200 p-4"
        data-testid="deploy-token-form"
      >
        <ol class="m-0 flex flex-col gap-1 pl-5">
          <li>
            Auf GitHub ein <a
              href="https://github.com/settings/personal-access-tokens/new"
              target="_blank"
              rel="noopener"
              class="text-accent-text"
            >fine-grained Token anlegen <EuGlyph name="external" /></a>, nur für dieses Repo, mit Ablaufdatum.
          </li>
          <li>Rechte: „Pull requests: Read and write“ (Deploy-PR anlegen) und „Contents: Read and write“ (mergen).</li>
          <li>Hier einfügen. Das Portal fragt GitHub, wem es gehört, und speichert es erst dann.</li>
        </ol>
        <div class="flex flex-wrap items-end gap-3">
          <EuField
            label="Token"
            size="s"
            class="min-w-72 flex-1"
          >
            <EuInput
              v-model="token"
              type="password"
              size="s"
              autocomplete="off"
              placeholder="github_pat_…"
              data-testid="deploy-token-input"
              @keydown.enter="save"
            />
          </EuField>
          <EuButton
            size="s"
            variant="primary"
            :disabled="saving || token.trim().length < 20"
            data-testid="deploy-token-save"
            @click="save"
          >
            Prüfen und speichern
          </EuButton>
          <EuButton
            size="s"
            variant="ghost"
            @click="editing = false; token = ''"
          >
            Abbrechen
          </EuButton>
        </div>
      </div>
    </div>
  </EuCard>
</template>

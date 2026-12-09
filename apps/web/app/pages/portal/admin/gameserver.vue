<script setup lang="ts">
/*
 * Adminpanel › Verbindungen › Gameserver (nur Superuser, Wunsch thehairy 09.12.2026): beliebig viele Arma-3-Server mit
 * IP, Spielport, Passwort und Hinweis. Ein Server ist Standard (Vorauswahl bei neuen Missionen und Server aller
 * Missionen ohne eigene Wahl). Mit „Status prüfen“ fragt der Serverstatus ihn jede Minute per Steam-Abfrage ab.
 * Mitglieder sehen Adresse, Port und Passwort auf der Missionsseite ab einer Stunde vor Beginn.
 */
import { STATUS_STATE_LABEL } from '@eudef/domain'
import { apiError, fmtAgo } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Gameserver · Adminpanel · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/gameservers')
const busy = ref<string | null>(null)

interface Draft {
  id: number | null
  name: string
  host: string
  gamePort: number
  /** '' = Spielport + 1 */
  queryPort: number | ''
  password: string
  note: string
  isDefault: boolean
  statusCheck: boolean
  disabled: boolean
}
const empty = (): Draft => ({ id: null, name: '', host: '', gamePort: 2302, queryPort: '', password: '', note: '', isDefault: false, statusCheck: true, disabled: false })
const drafts = ref<Draft[]>([])
const fresh = ref<Draft>(empty())
watch(() => data.value?.servers, (list) => {
  drafts.value = (list ?? []).map(x => ({ ...x, queryPort: x.queryPort ?? '' }))
}, { immediate: true })

async function call<T>(key: string, fn: () => Promise<T>, ok: string): Promise<T | null> {
  busy.value = key
  try {
    const r = await fn()
    toast.add({ title: ok, color: 'success' })
    await refresh()
    return r
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return null
  }
  finally {
    busy.value = null
  }
}

const body = (d: Draft) => ({ ...d, gamePort: Number(d.gamePort), queryPort: d.queryPort === '' ? null : Number(d.queryPort) })
const save = (d: Draft) => call(`save-${d.id}`, () => $fetch('/api/admin/gameservers', { method: 'POST', body: body(d) }), 'Server gespeichert.')
async function add() {
  const r = await call('add', () => $fetch('/api/admin/gameservers', { method: 'POST', body: body(fresh.value) }), 'Server angelegt.')
  if (r) fresh.value = empty()
}
const confirmDelete = ref<number | null>(null)
async function remove(d: Draft) {
  if (confirmDelete.value !== d.id) {
    confirmDelete.value = d.id
    return
  }
  confirmDelete.value = null
  await call(`del-${d.id}`, () => $fetch(`/api/admin/gameservers/${d.id}`, { method: 'DELETE' }), 'Server gelöscht.')
}
function move(i: number, dir: -1 | 1) {
  const ids = drafts.value.map(x => x.id!)
  const j = i + dir
  if (j < 0 || j >= ids.length) return
  ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
  return call('sort', () => $fetch('/api/admin/gameservers/sort', { method: 'POST', body: { ids } }), 'Reihenfolge gespeichert.')
}
const stateOf = (id: number | null) => data.value?.servers.find(x => x.id === id) ?? null
</script>

<template>
  <PortalPage title="Gameserver">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-225 text-[14px] leading-normal text-ink-soft">
        Arma-3-Server für Missionen. Beim Erstellen oder Bearbeiten einer Mission wählt man den Server; ohne Wahl gilt der
        <b class="text-ink">Standard</b>. Mitglieder sehen IP, Port und Passwort samt Knopf <b class="text-ink">Verbinden</b>
        auf der Missionsseite, sobald der Server offen ist (eine Stunde vor Beginn bis zum Missionsende).
        Mit <b class="text-ink">Status prüfen</b> erscheint der Server unter <NuxtLink
          to="/portal/status"
          class="text-accent-text"
        >Serverstatus</NuxtLink><template v-if="!data.checksEnabled">
          – die Gameserver-Prüfung ist unter <NuxtLink
            to="/portal/admin/status"
            class="text-accent-text"
          >Verbindungen › Status</NuxtLink> gerade aus
        </template>.
      </p>

      <EuCard data-testid="gameservers">
        <EuCardHead>
          <EuLabel>SERVER</EuLabel>
          <span class="text-[12px] text-ink-dim">{{ drafts.length }} eingetragen</span>
        </EuCardHead>
        <p
          v-if="!drafts.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Noch kein Server. Unten den ersten anlegen; er wird automatisch Standard.
        </p>
        <section
          v-for="(d, i) in drafts"
          :key="d.id!"
          class="flex flex-col gap-3 border-b border-line px-5 py-4 last:border-b-0"
          :data-testid="`gs-row-${d.id}`"
        >
          <div class="flex flex-wrap items-center gap-2.5">
            <b class="text-[16px] text-ink">{{ d.name || 'Ohne Namen' }}</b>
            <EuChip
              v-if="stateOf(d.id)?.isDefault"
              variant="ok"
            >
              Standard
            </EuChip>
            <EuChip v-if="d.disabled">
              Ausgeblendet
            </EuChip>
            <span
              v-if="stateOf(d.id)?.state"
              class="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase"
              :title="stateOf(d.id)?.error ?? undefined"
            >
              <StatusDot :state="stateOf(d.id)!.state!" />{{ STATUS_STATE_LABEL[stateOf(d.id)!.state!] }}
              <template v-if="stateOf(d.id)?.checkedAt">· geprüft {{ fmtAgo(stateOf(d.id)!.checkedAt!) }}</template>
            </span>
            <span class="ml-auto flex gap-1">
              <EuButton
                size="s"
                variant="ghost"
                :disabled="i === 0 || !!busy"
                aria-label="Nach oben"
                @click="move(i, -1)"
              >
                <EuGlyph name="chevron-up" />
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                :disabled="i === drafts.length - 1 || !!busy"
                aria-label="Nach unten"
                @click="move(i, 1)"
              >
                <EuGlyph name="chevron-down" />
              </EuButton>
            </span>
          </div>
          <AdminGameServerFields v-model="drafts[i]!" />
          <div class="flex flex-wrap gap-2">
            <EuButton
              size="s"
              variant="primary"
              :disabled="!!busy"
              data-testid="gs-save"
              @click="save(d)"
            >
              Speichern
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              class="text-danger-text"
              :disabled="!!busy"
              data-testid="gs-delete"
              @click="remove(d)"
            >
              {{ confirmDelete === d.id ? 'Wirklich löschen? Missionen damit spielen dann auf dem Standard.' : 'Löschen' }}
            </EuButton>
          </div>
        </section>
      </EuCard>

      <EuCard data-testid="gameserver-new">
        <EuCardHead>
          <EuLabel>SERVER HINZUFÜGEN</EuLabel>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-4">
          <AdminGameServerFields v-model="fresh" />
          <EuButton
            size="s"
            variant="primary"
            class="self-start"
            :disabled="!!busy || !fresh.name.trim() || !fresh.host.trim()"
            data-testid="gs-add"
            @click="add"
          >
            Server anlegen
          </EuButton>
        </div>
      </EuCard>
    </div>
  </PortalPage>
</template>

<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › Verbindungen (Stufe 3). Beliebig viele weitere MySQL/MariaDB-Datenbanken (z. B.
 * Arma 3), je mit Name, und ein eigener Lese-Benutzer der Portal-Datenbank. Zugangsdaten stehen im Portal
 * (verschlüsselt mit NUXT_SECRET_KEY), weil sich auf dem Webhosting keine Umgebungsvariablen setzen lassen. Passwörter
 * kommen nie zurück zur Seite. Ändern darf nur, wer auf der Schreib-Freigabeliste steht; der Server meldet sich vor dem
 * Speichern einmal an. Der Schlüssel einer Verbindung (?c=…) entsteht beim Anlegen aus dem Namen und bleibt danach fest.
 */
import { apiError } from '~/utils/format'

const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

const { view, refresh } = useDbConnectionList()

type Item = DbConnectionsView['connections'][number]
const form = reactive({ open: false, key: '', label: '', host: '', port: 3306, database: '', user: '', password: '' })
const ro = reactive({ user: '', password: '' })
watch(view, (v) => {
  if (v) Object.assign(ro, { user: v.portalRo.user, password: '' })
}, { immediate: true })

function startNew() {
  const d = view.value?.defaults
  Object.assign(form, { open: true, key: '', label: '', host: d?.host ?? '', port: d?.port ?? 3306, database: '', user: '', password: '' })
}
function startEdit(c: Item) {
  Object.assign(form, { open: true, key: c.key, label: c.label, host: c.host, port: c.port, database: c.database, user: c.user, password: '' })
}

const busy = ref<'' | 'external' | 'portalRo'>('')
const removing = ref('')
async function put(body: Record<string, unknown>, done: (res: { tested: { version: string, tables: number } | null, key: string }) => string) {
  busy.value = body.target as 'external' | 'portalRo'
  try {
    const res = await $fetch<{ tested: { version: string, tables: number } | null, key: string }>('/api/dev/db/connections', { method: 'PUT', body })
    toast.add({ title: done(res), color: 'success' })
    await refresh()
    emit('changed')
    return true
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return false
  }
  finally {
    busy.value = ''
  }
}
const tested = (res: { tested: { version: string, tables: number } | null }) => `Verbindung klappt und ist gespeichert (${res.tested?.version ?? '?'}, ${res.tested?.tables ?? 0} Tabellen).`
async function saveExternal() {
  const body = { target: 'external', ...(form.key ? { key: form.key } : {}), label: form.label, host: form.host, port: Number(form.port), database: form.database, user: form.user, password: form.password }
  if (await put(body, tested)) form.open = false
}
async function remove(key: string) {
  removing.value = ''
  if (form.key === key) form.open = false
  await put({ target: 'external', key, remove: true }, () => 'Verbindung entfernt.')
}
async function save(target: 'portalRo', removeIt = false) {
  await put(removeIt ? { target, remove: true } : { target, user: ro.user, password: ro.password }, res => (removeIt ? 'Lese-Benutzer entfernt.' : tested(res)))
}
const locked = computed(() => !view.value?.canEdit || !view.value.canStore)
</script>

<template>
  <div
    v-if="view"
    class="flex flex-col gap-5"
    data-testid="db-connections"
  >
    <EuNotice
      v-if="!view.canStore"
      variant="warn"
      title="NUXT_SECRET_KEY fehlt"
    >
      Ohne Server-Schlüssel lässt sich kein Passwort speichern.
    </EuNotice>
    <p
      v-else-if="!view.canEdit"
      class="m-0 text-[13px] text-ink-muted"
      data-testid="db-connections-readonly"
    >
      Verbindungen ändern nur Personen auf der Schreib-Freigabeliste (Reiter „Änderungen“).
    </p>

    <EuCard data-testid="db-conn-list">
      <EuCardHead>
        <EuLabel>WEITERE DATENBANKEN</EuLabel>
        <span class="text-[13px] text-ink-muted">{{ view.connections.length }} von {{ view.max }} · MySQL/MariaDB</span>
        <span class="flex-1" />
        <EuButton
          v-if="view.canEdit"
          size="s"
          :disabled="locked || busy !== '' || form.open || view.connections.length >= view.max"
          data-testid="db-conn-new"
          @click="startNew"
        >
          + Verbindung
        </EuButton>
      </EuCardHead>
      <ul class="m-0 flex list-none flex-col p-0">
        <li
          v-for="c in view.connections"
          :key="c.key"
          class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3 last:border-b-0"
          data-testid="db-conn-item"
          :data-key="c.key"
        >
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="flex flex-wrap items-center gap-2">
              <b class="text-[14px] text-ink">{{ c.label }}</b>
              <EuChip
                size="s"
                :variant="c.broken ? 'danger' : 'ok'"
                data-testid="db-conn-state"
              >
                {{ c.broken ? 'Passwort nicht lesbar' : 'Eingerichtet' }}
              </EuChip>
            </span>
            <span class="truncate font-mono text-[12px] text-ink-muted">{{ c.user }}@{{ c.host }}:{{ c.port }}/{{ c.database }} · ?c={{ c.key }}</span>
            <span
              v-if="c.broken"
              class="text-[12px] text-danger-text"
            >Der Server-Schlüssel hat sich geändert. Bitte „Bearbeiten“ und das Passwort neu eingeben.</span>
          </div>
          <EuButton
            size="s"
            :to="{ query: { c: c.key, tab: 'daten' } }"
            data-testid="db-conn-open"
          >
            Öffnen
          </EuButton>
          <template v-if="view.canEdit">
            <EuButton
              size="s"
              variant="ghost"
              :disabled="locked || busy !== ''"
              data-testid="db-conn-edit"
              @click="startEdit(c)"
            >
              Bearbeiten
            </EuButton>
            <EuButton
              v-if="removing !== c.key"
              size="s"
              variant="ghost"
              :disabled="busy !== ''"
              data-testid="db-conn-remove"
              @click="removing = c.key"
            >
              Entfernen
            </EuButton>
            <EuButton
              v-else
              size="s"
              variant="danger"
              :disabled="busy !== ''"
              data-testid="db-conn-remove-confirm"
              @click="remove(c.key)"
            >
              Wirklich entfernen
            </EuButton>
          </template>
        </li>
        <li
          v-if="!view.connections.length && !form.open"
          class="px-5 py-4 text-[13px] text-ink-muted"
        >
          Noch keine. „+ Verbindung“ legt eine an, zum Beispiel die Arma-3-Datenbank.
        </li>
      </ul>
      <div
        v-if="form.open"
        class="flex flex-col gap-3 border-t border-line px-5 py-4 text-[13px] text-ink-muted"
        data-testid="db-conn-form"
      >
        <p class="m-0">
          {{ form.key ? `„${form.label || form.key}“ ändern.` : 'Neue Verbindung.' }} Nur MySQL oder MariaDB. Vorgabe ist derselbe Server wie das Portal.
          Lesen und Schreiben laufen mit diesem Benutzer, Schreiben nur im Schreibmodus. Das Protokoll steht in der Portal-Datenbank.
        </p>
        <div class="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <EuField
            label="Name (für Umschalter und Protokoll)"
            size="s"
            class="sm:col-span-2"
          >
            <EuInput
              v-model="form.label"
              size="s"
              maxlength="40"
              autocomplete="off"
              data-testid="db-conn-label"
            />
          </EuField>
          <EuField
            label="Server"
            size="s"
          >
            <EuInput
              v-model="form.host"
              size="s"
              autocomplete="off"
              data-testid="db-conn-host"
            />
          </EuField>
          <EuField
            label="Port"
            size="s"
          >
            <EuInput
              v-model="form.port"
              size="s"
              type="number"
              data-testid="db-conn-port"
            />
          </EuField>
          <EuField
            label="Datenbank"
            size="s"
          >
            <EuInput
              v-model="form.database"
              size="s"
              autocomplete="off"
              data-testid="db-conn-database"
            />
          </EuField>
          <EuField
            label="Benutzer"
            size="s"
          >
            <EuInput
              v-model="form.user"
              size="s"
              autocomplete="off"
              data-testid="db-conn-user"
            />
          </EuField>
          <EuField
            label="Passwort"
            size="s"
            :hint="form.key ? 'Leer lassen = bisheriges behalten (gleicher Benutzer)' : undefined"
            class="sm:col-span-2"
          >
            <EuInput
              v-model="form.password"
              size="s"
              type="password"
              autocomplete="new-password"
              data-testid="db-conn-password"
            />
          </EuField>
        </div>
        <div class="flex justify-end gap-3">
          <EuButton
            size="s"
            variant="ghost"
            :disabled="busy !== ''"
            data-testid="db-conn-cancel"
            @click="form.open = false"
          >
            Abbrechen
          </EuButton>
          <EuButton
            size="s"
            variant="primary"
            :disabled="locked || busy !== '' || !form.label.trim() || !form.host || !form.database || !form.user"
            data-testid="db-conn-save"
            @click="saveExternal"
          >
            {{ busy === 'external' ? 'Prüfe …' : 'Prüfen und speichern' }}
          </EuButton>
        </div>
      </div>
    </EuCard>

    <EuCard data-testid="db-conn-card-ro">
      <EuCardHead>
        <EuLabel>PORTAL · LESE-BENUTZER</EuLabel>
        <span
          class="text-[13px] text-ink-muted"
          data-testid="db-conn-ro-state"
        >{{ view.portalRo.source === 'env' ? 'Aus der Umgebung (NUXT_DATABASE_RO_URL), geht vor' : view.portalRo.source === 'portal' ? (view.portalRo.broken ? 'Passwort nicht mehr lesbar, bitte neu eingeben' : `Im Portal hinterlegt: ${view.portalRo.user}`) : 'Keiner, Abfragen laufen als Portal-Benutzer in einer READ-ONLY-Transaktion' }}</span>
        <span class="flex-1" />
        <EuButton
          v-if="view.portalRo.source === 'portal' && view.canEdit"
          size="s"
          variant="ghost"
          :disabled="busy !== ''"
          data-testid="db-conn-ro-remove"
          @click="save('portalRo', true)"
        >
          Entfernen
        </EuButton>
      </EuCardHead>
      <div class="flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-muted">
        <p class="m-0">
          Ein Datenbank-Benutzer nur mit SELECT-Recht auf die Portal-Datenbank (in Plesk anlegen). Gleicher Server und
          gleiche Datenbank wie das Portal, nur andere Zugangsdaten.
        </p>
        <div class="flex flex-wrap items-end gap-3">
          <EuField
            label="Benutzer"
            size="s"
            class="min-w-48 flex-1"
          >
            <EuInput
              v-model="ro.user"
              size="s"
              :disabled="locked || view.portalRo.source === 'env'"
              autocomplete="off"
              data-testid="db-conn-ro-user"
            />
          </EuField>
          <EuField
            label="Passwort"
            size="s"
            class="min-w-48 flex-1"
          >
            <EuInput
              v-model="ro.password"
              size="s"
              type="password"
              :disabled="locked || view.portalRo.source === 'env'"
              autocomplete="new-password"
              data-testid="db-conn-ro-password"
            />
          </EuField>
          <EuButton
            size="s"
            variant="primary"
            :disabled="locked || busy !== '' || !ro.user || view.portalRo.source === 'env'"
            data-testid="db-conn-ro-save"
            @click="save('portalRo')"
          >
            {{ busy === 'portalRo' ? 'Prüfe …' : 'Prüfen und speichern' }}
          </EuButton>
        </div>
      </div>
    </EuCard>
  </div>
</template>

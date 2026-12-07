<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › Verbindungen (Stufe 3). Zugangsdaten für die Arma-3-Datenbank und einen eigenen
 * Lese-Benutzer der Portal-Datenbank. Sie stehen im Portal (verschlüsselt mit NUXT_SECRET_KEY), weil sich auf dem
 * Webhosting keine Umgebungsvariablen setzen lassen. Passwörter kommen nie zurück zur Seite. Ändern darf nur, wer auf
 * der Schreib-Freigabeliste steht; der Server meldet sich vor dem Speichern einmal an.
 */
import { apiError } from '~/utils/format'

const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

interface View {
  canEdit: boolean
  canStore: boolean
  portalRo: { source: 'env' | 'portal' | null, user: string, broken: boolean }
  arma: { configured: boolean, host: string, port: number, database: string, user: string, broken: boolean }
  defaults: { host: string, port: number }
}
const { data: view, refresh } = await useFetch<View>('/api/dev/db/connections')

const arma = reactive({ host: '', port: 3306, database: '', user: '', password: '' })
const ro = reactive({ user: '', password: '' })
watch(view, (v) => {
  if (!v) return
  Object.assign(arma, { host: v.arma.host, port: v.arma.port, database: v.arma.database, user: v.arma.user, password: '' })
  Object.assign(ro, { user: v.portalRo.user, password: '' })
}, { immediate: true })

const busy = ref<'' | 'arma' | 'portalRo'>('')
async function save(target: 'arma' | 'portalRo', remove = false) {
  busy.value = target
  try {
    const body = remove
      ? { target, remove: true }
      : target === 'arma'
        ? { target, host: arma.host, port: Number(arma.port), database: arma.database, user: arma.user, password: arma.password }
        : { target, user: ro.user, password: ro.password }
    const res = await $fetch<{ tested: { version: string, tables: number } | null }>('/api/dev/db/connections', { method: 'PUT', body })
    toast.add({
      title: remove ? 'Verbindung entfernt.' : `Verbindung klappt und ist gespeichert (${res.tested?.version ?? '?'}, ${res.tested?.tables ?? 0} Tabellen).`,
      color: 'success',
    })
    await refresh()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = ''
  }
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

    <EuCard data-testid="db-conn-card-arma">
      <EuCardHead>
        <EuLabel>ARMA 3</EuLabel>
        <EuChip
          v-if="view.arma.configured && !view.arma.broken"
          size="s"
          variant="ok"
          data-testid="db-conn-arma-state"
        >
          Eingerichtet
        </EuChip>
        <span
          v-else
          class="text-[13px] text-ink-muted"
          data-testid="db-conn-arma-state"
        >{{ view.arma.broken ? 'Gespeichert, aber das Passwort ist nicht mehr lesbar (Server-Schlüssel geändert). Bitte neu eingeben.' : 'Noch nicht eingerichtet' }}</span>
        <span class="flex-1" />
        <EuButton
          v-if="view.arma.configured && view.canEdit"
          size="s"
          variant="ghost"
          :disabled="busy !== ''"
          data-testid="db-conn-arma-remove"
          @click="save('arma', true)"
        >
          Entfernen
        </EuButton>
      </EuCardHead>
      <div class="flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-muted">
        <p class="m-0">
          Eigene Datenbank auf demselben Server wie das Portal (Vorgabe: gleicher Host und Port). Lesen und Schreiben laufen
          mit diesem Benutzer; Schreiben nur im Schreibmodus wie beim Portal. Das Protokoll steht in der Portal-Datenbank.
        </p>
        <div class="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <EuField
            label="Server"
            size="s"
          >
            <EuInput
              v-model="arma.host"
              size="s"
              :disabled="locked"
              autocomplete="off"
              data-testid="db-conn-arma-host"
            />
          </EuField>
          <EuField
            label="Port"
            size="s"
          >
            <EuInput
              v-model="arma.port"
              size="s"
              type="number"
              :disabled="locked"
              data-testid="db-conn-arma-port"
            />
          </EuField>
          <EuField
            label="Datenbank"
            size="s"
          >
            <EuInput
              v-model="arma.database"
              size="s"
              :disabled="locked"
              autocomplete="off"
              data-testid="db-conn-arma-database"
            />
          </EuField>
          <EuField
            label="Benutzer"
            size="s"
          >
            <EuInput
              v-model="arma.user"
              size="s"
              :disabled="locked"
              autocomplete="off"
              data-testid="db-conn-arma-user"
            />
          </EuField>
          <EuField
            label="Passwort"
            size="s"
            :hint="view.arma.configured ? 'Leer lassen = bisheriges behalten' : undefined"
          >
            <EuInput
              v-model="arma.password"
              size="s"
              type="password"
              :disabled="locked"
              autocomplete="new-password"
              data-testid="db-conn-arma-password"
            />
          </EuField>
        </div>
        <div class="flex justify-end">
          <EuButton
            size="s"
            variant="primary"
            :disabled="locked || busy !== '' || !arma.host || !arma.database || !arma.user"
            data-testid="db-conn-arma-save"
            @click="save('arma')"
          >
            {{ busy === 'arma' ? 'Prüfe …' : 'Prüfen und speichern' }}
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

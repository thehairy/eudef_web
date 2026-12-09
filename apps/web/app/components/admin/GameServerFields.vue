<script setup lang="ts">
/** Felder eines Arma-3-Servers (Adminpanel › Verbindungen › Gameserver), für bestehende und neue Server */
const model = defineModel<{
  name: string
  host: string
  gamePort: number
  queryPort: number | ''
  password: string
  note: string
  isDefault: boolean
  statusCheck: boolean
  disabled: boolean
}>({ required: true })
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap gap-3">
      <EuField label="Name">
        <EuInput
          v-model="model.name"
          size="s"
          maxlength="80"
          class="w-48"
          placeholder="z. B. Hauptserver"
          data-testid="gs-name"
        />
      </EuField>
      <EuField
        label="IP oder Hostname"
        hint="ohne Port"
      >
        <EuInput
          v-model="model.host"
          size="s"
          maxlength="255"
          class="w-56"
          placeholder="203.0.113.5"
          data-testid="gs-host"
        />
      </EuField>
      <EuField label="Spielport">
        <EuInput
          v-model.number="model.gamePort"
          size="s"
          type="number"
          min="1"
          max="65534"
          class="w-28"
          data-testid="gs-port"
        />
      </EuField>
      <EuField
        label="Abfrage-Port"
        :hint="`leer = ${(Number(model.gamePort) || 2302) + 1}`"
      >
        <EuInput
          v-model.number="model.queryPort"
          size="s"
          type="number"
          min="1"
          max="65535"
          class="w-28"
          data-testid="gs-query-port"
        />
      </EuField>
      <EuField
        label="Passwort"
        hint="leer = ohne Passwort"
      >
        <EuInput
          v-model="model.password"
          size="s"
          maxlength="128"
          class="w-44"
          autocomplete="off"
          data-testid="gs-password"
        />
      </EuField>
    </div>
    <EuField
      label="Hinweis für Mitglieder (optional)"
      class="max-w-150"
    >
      <EuInput
        v-model="model.note"
        size="s"
        maxlength="255"
        placeholder="z. B. Trainingsserver, nur Grundmods"
        data-testid="gs-note"
      />
    </EuField>
    <div class="flex flex-wrap gap-x-6 gap-y-2">
      <EuCheckLabel
        v-model="model.isDefault"
        data-testid="gs-default"
      >
        Standard für neue Missionen
      </EuCheckLabel>
      <EuCheckLabel
        v-model="model.statusCheck"
        data-testid="gs-check"
      >
        Status prüfen (Steam-Abfrage)
      </EuCheckLabel>
      <EuCheckLabel
        v-model="model.disabled"
        data-testid="gs-disabled"
      >
        Ausgeblendet (nicht mehr wählbar)
      </EuCheckLabel>
    </div>
  </div>
</template>

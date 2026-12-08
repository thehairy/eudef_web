<script setup lang="ts">
/*
 * Impressum nach § 5 DDG und § 18 Abs. 1 MStV. Die Angaben kommen aus NUXT_PUBLIC_LEGAL_* (.env), damit
 * Name und Anschrift nicht im öffentlichen Repo stehen. Fehlt eine Pflichtangabe, zeigt die Seite den Entwurfs-Hinweis.
 */
// Nicht in die Suche (Wunsch thehairy 08.12.2026), Links darauf bleiben gültig
useSeoMeta({ title: 'Impressum · EUDEF', description: 'Impressum der EUDEF – European Defence Force, deutscher Arma 3 MilSim-Clan.', robots: 'noindex, follow' })
const { info, complete } = useLegal()
const config = useRuntimeConfig()
</script>

<template>
  <LegalPage
    eyebrow="RECHTLICHES"
    title="Impressum"
  >
    <p
      v-if="!complete"
      class="rounded-md border border-warn bg-warn-soft p-4 text-warn-text"
      data-testid="legal-draft"
    >
      Entwurf: Die Angaben in eckigen Klammern fehlen noch und müssen vor dem Go-live in der Server-Konfiguration ergänzt werden.
    </p>

    <h2>Angaben gemäß § 5 DDG</h2>
    <p>
      EUDEF – European Defence Force<br>
      <LegalValue
        :value="info.name"
        placeholder="Vor- und Nachname der verantwortlichen Person bzw. Name des Vereins"
      /><br>
      <template v-if="info.representative">
        vertreten durch {{ info.representative }}<br>
      </template>
      <LegalValue
        :value="info.street"
        placeholder="Straße und Hausnummer"
      /><br>
      <LegalValue
        :value="info.city"
        placeholder="PLZ und Ort"
      /><br>
      {{ info.country }}
    </p>
    <p v-if="info.register">
      Registereintrag: {{ info.register }}
    </p>

    <h2>Kontakt</h2>
    <p>
      E-Mail: <a
        v-if="info.email"
        :href="`mailto:${info.email}`"
      >{{ info.email }}</a><LegalValue
        v-else
        value=""
        placeholder="E-Mail-Adresse"
      />
      <template v-if="info.phone">
        <br>Telefon: {{ info.phone }}
      </template>
      <template v-if="config.public.discordInvite">
        <br>Discord: <a
          :href="config.public.discordInvite"
          target="_blank"
          rel="noopener noreferrer"
        >{{ config.public.discordInvite }}</a>
      </template>
    </p>

    <h2>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</h2>
    <p>
      <LegalValue
        :value="info.representative || info.name"
        placeholder="Vor- und Nachname"
      />, Anschrift wie oben.
    </p>

    <h2>Hinweise</h2>
    <p>
      Diese Website ist ein nicht kommerzielles Community-Projekt einer Arma-3-Spielgemeinschaft. Arma 3 ist eine Marke von
      Bohemia Interactive a.s., Discord eine Marke von Discord Inc.; wir stehen mit beiden in keiner Verbindung.
    </p>
    <p>
      Für Inhalte externer Seiten, auf die wir verlinken, sind deren Betreiber verantwortlich. Erfahren wir von rechtswidrigen
      Inhalten auf verlinkten Seiten, entfernen wir den Link.
    </p>
  </LegalPage>
</template>

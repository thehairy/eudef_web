<script setup lang="ts">
/*
 * Adminpanel › Shop › Individuelle Items (Punkteshop Paket 4, Recht „Individuelle Items prüfen“): Anfragen prüfen,
 * freischalten, mit Limitierung auf Waffenklassen zurückgeben oder mit Begründung ablehnen (Ablehnungsgebühr per Haken).
 * Freigeschaltete Items einzeln ändern, deaktivieren, wieder aktivieren und löschen (Paket 6, WUN-36).
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Individuelle Items · Shop · EUDEF', robots: 'noindex' })
</script>

<template>
  <PortalPage title="Individuelle Items">
    <div class="flex flex-col gap-5">
      <p class="m-0 max-w-225 text-[14px] leading-normal text-ink-soft">
        Mitglieder fragen ein eigenes Item zum Festpreis an; die Credits sind bis zur Entscheidung vorgemerkt. Prüfe den
        Klassennamen, dann freischalten, eine Limitierung auf Waffenklassen vorschlagen oder ablehnen. Läuft die Frist beim
        Käufer ab, wird mit Ablehnungsgebühr abgelehnt, bei dir ohne. Freigeschaltete Items kannst du später einzeln ändern,
        deaktivieren (bleibt in der Bibliothek, fehlt im Arsenal) oder löschen (mit Erstattung nach Wahl).
      </p>
      <ShopRequests
        role="provider"
        kind="custom"
      />
    </div>
  </PortalPage>
</template>

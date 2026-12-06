<script setup lang="ts">
/** Adminpanel → Missionen → Begrenzungen: Mindest- und Höchstzahlen je Rolle für alle Slotlisten (MI-07) */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Begrenzungen · EUDEF', robots: 'noindex' })
</script>

<template>
  <PortalPage title="Begrenzungen">
    <p class="mt-0 mb-5 max-w-225 text-[14px] leading-normal text-ink-soft">
      <b class="text-ink">Begrenzungen</b> gelten überall, wo Slots bearbeitet werden: Rollen über dem Limit sind in
      der Auswahl gesperrt, fehlende Mindestzahlen werden angezeigt. Bestehende Missionen ändern sich nicht.
    </p>
    <MissionTemplateManager
      api="/api/admin/slots"
      admin
      only="limits"
    />
  </PortalPage>
</template>

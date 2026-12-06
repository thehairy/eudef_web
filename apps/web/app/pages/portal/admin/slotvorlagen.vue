<script setup lang="ts">
/** Adminpanel → Missionen → Team-Vorlagen: Grundlage für „Mission erstellen“ (MI-06) */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Team-Vorlagen · EUDEF', robots: 'noindex' })
</script>

<template>
  <PortalPage title="Team-Vorlagen">
    <p class="mt-0 mb-5 max-w-225 text-[14px] leading-normal text-ink-soft">
      Die <b class="text-ink">Team-Vorlagen</b> sind die Grundlage für „Mission erstellen“, inklusive Voreinstellung
      Aktiv / Bei Bedarf / Aus. Die <b class="text-ink">Begrenzungen</b> werden beim Bearbeiten gleich mitgeprüft.
      Bestehende Missionen ändern sich nicht.
    </p>
    <MissionTemplateManager
      api="/api/admin/slots"
      admin
      only="sets"
    />
  </PortalPage>
</template>

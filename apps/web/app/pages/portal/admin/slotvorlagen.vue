<script setup lang="ts">
/** 06.1 Slotvorlagen & Begrenzungen: Team-Vorlagen für alle, Presets, Begrenzungen (MI-06, MI-07) */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Slotvorlagen · EUDEF', robots: 'noindex' })
</script>

<template>
  <PortalPage title="Slotvorlagen & Begrenzungen">
    <p class="mt-0 mb-5 max-w-225 text-[14px] leading-normal text-ink-soft">
      Die <b class="text-ink">Team-Vorlagen</b> sind die Grundlage für „Mission erstellen“, inklusive Voreinstellung
      Aktiv / Bei Bedarf / Aus. <b class="text-ink">Begrenzungen</b> gelten überall, wo Slots bearbeitet werden: Rollen
      über dem Limit sind in der Auswahl gesperrt, fehlende Mindestzahlen werden angezeigt. Bestehende Missionen ändern
      sich nicht.
    </p>
    <MissionTemplateManager
      api="/api/admin/slots"
      admin
    />
  </PortalPage>
</template>

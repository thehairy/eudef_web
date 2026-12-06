<script setup lang="ts">
/** Adminpanel → Missionen → Presets: einzelne Teams für alle, im Missionsbau einfügbar (AD-05) */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Presets · EUDEF', robots: 'noindex' })
</script>

<template>
  <PortalPage title="Presets">
    <MissionTemplateManager
      api="/api/admin/slots"
      admin
      only="presets"
    />
  </PortalPage>
</template>

<script setup lang="ts">
/** 02.1 Meine Vorlagen: eigene Team-Vorlagen und Presets, nur für die eigene Missionserstellung */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Meine Vorlagen · EUDEF', robots: 'noindex' })
</script>

<template>
  <PortalPage title="Meine Vorlagen">
    <p class="mt-0 mb-5 max-w-225 text-[14px] leading-normal text-ink-soft">
      Eigene <b class="text-ink">Team-Vorlagen</b> und <b class="text-ink">Presets</b> siehst nur du. Beim Bau einer
      Mission stehen sie neben den Vorlagen für alle zur Auswahl. Begrenzungen legt das Adminpanel fest; sie gelten
      beim Missionsbau trotzdem.
    </p>
    <MissionTemplateManager
      api="/api/own/templates"
      :admin="false"
    />
    <h2 class="mt-8 mb-2 font-display text-[22px] font-bold uppercase">
      Briefing-Bausteine
    </h2>
    <MissionBriefingTemplates scope="own" />
  </PortalPage>
</template>

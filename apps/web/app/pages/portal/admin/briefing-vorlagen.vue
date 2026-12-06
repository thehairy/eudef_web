<script setup lang="ts">
/** Adminpanel → Missionen → Briefing-Vorlagen: Textbausteine und Phasen-Vorlagen für alle im Briefing-Editor */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Briefing-Vorlagen · EUDEF', robots: 'noindex' })
</script>

<template>
  <PortalPage title="Briefing-Vorlagen">
    <p class="mt-0 mb-5 max-w-225 text-[14px] leading-normal text-ink-soft">
      <b class="text-ink">Textbausteine</b> erscheinen im Briefing-Editor als Knöpfe über dem jeweiligen Feld
      („+ Gliederung“, „+ Zivilisten anwesend“ …), <b class="text-ink">Phasen-Vorlagen</b> in der Auswahl unter den
      Phasen. Jeder kann sich zusätzlich eigene Bausteine anlegen. Bestehende Briefings ändern sich nicht.
    </p>
    <MissionBriefingTemplates scope="global" />
  </PortalPage>
</template>

<script setup lang="ts">
/*
 * Adminpanel › Shop › Dienstleistungen (Punkteshop Paket 4, Recht „Dienstleistungen verwalten“): Anfragen übernehmen,
 * Angebot machen, Rückfragen stellen, Zeitplan pflegen, Testversion bereitstellen und abschließen.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Dienstleistungen · Shop · EUDEF', robots: 'noindex' })
</script>

<template>
  <PortalPage title="Dienstleistungen">
    <div class="flex flex-col gap-5">
      <p class="m-0 max-w-225 text-[14px] leading-normal text-ink-soft">
        Die Anfragegebühr ist schon bezahlt. Du machst das erste Angebot (Preis und geschätzte Zeit), der Käufer stimmt zu
        oder macht einen Gegenvorschlag. Mit der Zustimmung wird der Preis abgebucht und die Anfrage geht in die Planung.
        Stornierst du, bekommt der Käufer alles zurück.
      </p>
      <ShopRequests
        role="provider"
        kind="service"
      />
    </div>
  </PortalPage>
</template>

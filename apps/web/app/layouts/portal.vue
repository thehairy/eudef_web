<script setup lang="ts">
/*
 * Portal-Layout laut Design System: Sidebar und Inhalt in einer flex-wrap-Zeile.
 * Auf dem Handy stapelt sich die Sidebar über den Inhalt; ab 900px ist sie 248px breit und sticky.
 * Login und Rechte kommen in Phase 3; bis dahin zeigt die Seitenleiste einen Platzhalter-Nutzer.
 */
const user = {
  callsign: '[Callsign]',
  rank: '[Rang]',
  permissions: [] as string[],
  isSuperuser: false,
}
</script>

<template>
  <div class="flex min-h-dvh flex-wrap bg-bg">
    <aside class="flex-[1_1_var(--sidebar)] border-b border-line bg-surface-100 min-[900px]:sticky min-[900px]:top-0 min-[900px]:h-dvh min-[900px]:flex-none min-[900px]:w-(--sidebar) min-[900px]:overflow-y-auto min-[900px]:border-r min-[900px]:border-b-0">
      <PortalNav v-bind="user" />
    </aside>
    <main class="min-w-0 flex-[999_1_560px] px-8 pt-8 pb-16">
      <div class="mx-auto max-w-(--panel-max)">
        <slot />
      </div>
    </main>
  </div>
</template>

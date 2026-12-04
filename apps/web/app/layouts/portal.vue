<script setup lang="ts">
/*
 * Portal-Layout wie in der Demo (Panel.dc.html): Sidebar 248px (ab 900px sticky), Inhalt daneben.
 * Seitenkopf und Innenabstand liefert <PortalPage>. Die Middleware sorgt dafür, dass hier nur Angemeldete landen.
 */
const { me } = useAuth()
</script>

<template>
  <div
    class="c-ink t-15 pt-wrap"
    style="min-height: 100vh; background: var(--bg); font-family: var(--font-sans); line-height: 1.5"
  >
    <aside
      class="eu-side"
      style="flex: 1 1 248px; box-sizing: border-box; background: var(--surface-100); border-right: 1px solid var(--line); padding: 22px 18px; display: flex; flex-direction: column; gap: 24px"
    >
      <PortalNav
        v-if="me && me.state !== 'anonymous'"
        :me="me"
      />
    </aside>
    <main
      class="pt-flex"
      style="flex: 999 1 560px; min-width: 0; flex-direction: column"
    >
      <slot />
    </main>
  </div>
</template>

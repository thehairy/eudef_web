<script setup lang="ts">
/* Entwicklerportal › 02 Deploy: eine Zeile je PR in den Spalten Offen, Wird deployt und Live. Zusatz (Chips) im Slot. */
defineProps<{ number: number, title: string, url: string, migrations?: readonly string[] }>()
</script>

<template>
  <li class="grid grid-cols-[48px_minmax(0,1fr)] items-start gap-x-3 border-t border-line px-5 py-2.5 first:border-t-0">
    <a
      :href="url"
      target="_blank"
      rel="noopener"
      class="font-mono text-[13px] leading-[1.55] font-semibold text-accent-text no-underline hover:underline"
    >#{{ number }}</a>
    <div class="min-w-0">
      <div class="text-[13.5px] leading-[1.4] font-semibold text-ink">
        {{ title || 'Titel noch nicht geladen' }}
      </div>
      <div
        v-if="migrations?.length || $slots.default"
        class="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-dim"
      >
        <EuChip
          v-for="m in migrations"
          :key="m"
          variant="pending"
          size="s"
          data-testid="deploy-migration"
        >
          Migration {{ m }}
        </EuChip>
        <slot />
      </div>
    </div>
  </li>
</template>

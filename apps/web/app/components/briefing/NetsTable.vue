<script setup lang="ts">
/** Funknetze alter Missionen (ohne Funkplan in der Slotliste): Netz, Gerät, Kanal, Führung */
defineProps<{ nets: { key: string, net: string, radio: string, channel: string, lead: string }[] }>()
</script>

<template>
  <div class="overflow-x-auto rounded-md border border-line">
    <table class="w-full border-collapse text-[13px]">
      <thead>
        <tr class="text-left">
          <th
            v-for="h in ['Netz', 'Funkgerät', 'Frequenz / Kanal', 'Führung']"
            :key="h"
            class="border-b border-line px-3 py-2.5 font-mono text-[10px] font-normal uppercase tracking-[0.12em] text-ink-muted"
          >
            {{ h }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="n in nets"
          :key="n.key"
          class="border-b border-line last:border-b-0"
        >
          <td class="px-3 py-2.5 font-semibold">
            {{ n.net }}
          </td>
          <td class="px-3 py-2.5 font-mono text-[11px] text-ink-soft">
            {{ n.radio || '–' }}
          </td>
          <td
            class="px-3 py-2.5 font-mono text-[11px]"
            :class="n.channel ? '' : 'text-ink-dim'"
          >
            {{ n.channel || '[CH]' }}
          </td>
          <td class="px-3 py-2.5">
            {{ n.lead }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

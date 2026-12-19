<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { GlyphName } from './Glyph.vue'

/** Navigationspunkt der Portal-Sidebar (NavItem im Design System): Kennziffer in fester Spalte + Text.
 *  Aktiv: surface-300 und „▸“ vor der Kennziffer in Akzentfarbe; die Zielmarke (HUD-Ecken) zeichnet <PortalNav> als
 *  eine gleitende Marke über den Punkten (BUG-33, Variante C2 „Gleiten“). Zu lange Namen enden mit „…“, der volle Name steht im Tooltip. */
/* `count` zeigt rechts einen Zähler (z. B. neue Wünsche, oder „!“); 0 oder leer blendet ihn aus. `tone` färbt ihn
   (Entwicklerportal: warn = wartet, danger = kaputt). `noIcon` zeigt statt der Kennziffer ein Symbol (z. B. Pfeil zurück).
   `section`: ein Unterpunkt dieses Hauptpunkts ist offen, die Kennziffer leuchtet dann in Akzentfarbe. */
withDefaults(defineProps<{ to: RouteLocationRaw, no?: string, noIcon?: GlyphName, label: string, active?: boolean, sub?: boolean, section?: boolean, count?: number | string, tone?: 'accent' | 'warn' | 'danger' }>(), { tone: 'accent' })
const TONE = { accent: 'bg-accent text-on-accent', warn: 'bg-warn text-bg', danger: 'bg-danger-text text-bg' } as const
</script>

<template>
  <NuxtLink
    :to="to"
    :aria-current="active ? 'page' : undefined"
    :title="label"
    class="relative flex items-center gap-3 rounded-[2px] bg-transparent px-3 text-left font-medium text-ink-muted no-underline hover:text-ink aria-[current=page]:bg-surface-300 aria-[current=page]:text-ink"
    :class="sub ? 'ml-3.5 min-h-10 border-l border-dashed border-line pl-2.5 text-[13px] aria-[current=page]:border-l-transparent' : 'min-h-11 text-[14px]'"
  >
    <span
      class="flex shrink-0 items-center font-mono text-[11px]"
      :class="[active ? '-ml-[11px] text-accent-text' : section ? 'text-accent-text' : 'text-ink-dim', active ? (sub ? 'w-[41px]' : 'w-[43px]') : (sub ? 'w-[30px]' : 'w-8')]"
    >
      <span
        v-if="active"
        class="w-[11px] text-[9px] text-accent"
        aria-hidden="true"
      >▸</span>
      <EuGlyph
        v-if="noIcon"
        :name="noIcon"
      />
      <template v-else-if="no">{{ no }}</template>
    </span>
    <span class="min-w-0 flex-1 truncate">{{ label }}</span>
    <span
      v-if="count"
      class="shrink-0 min-w-5 rounded-full px-1.5 text-center font-mono text-[10px] leading-4.5 font-medium"
      :class="TONE[tone]"
      :aria-label="typeof count === 'number' ? `${count} neu` : count"
      data-testid="nav-count"
    >{{ typeof count === 'number' && count > 99 ? '99+' : count }}</span>
  </NuxtLink>
</template>

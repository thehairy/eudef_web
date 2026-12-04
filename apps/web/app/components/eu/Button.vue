<script setup lang="ts">
import { tv } from 'tailwind-variants'
import type { RouteLocationRaw } from 'vue-router'

/**
 * Button aus dem Design System (3-Design-System/components/Button, DiscordButton).
 * Primär für die eine Hauptaktion, Sekundär für Nebenaktionen, Akzent für Folgeaktionen,
 * Warn unter Vorbehalt, Gefahr für Entfernen/Zurückziehen, Ghost für Zurück-Links, Discord nur zu Discord.
 * Mit `to` oder `href` ein Link, sonst ein <button>. Umschalter über aria-pressed.
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'accent' | 'warn' | 'ghost' | 'danger' | 'discord'
  size?: 's' | 'm' | 'l' | 'icon'
  to?: RouteLocationRaw
  href?: string
  type?: 'button' | 'submit' | 'reset'
}>(), { variant: 'secondary', size: 'm', type: 'button' })

const button = tv({
  base: 'inline-flex items-center justify-center gap-2 rounded-md border border-transparent bg-transparent font-sans text-[14px] font-semibold leading-[1.2] text-ink no-underline cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:border-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent-text',
  variants: {
    variant: {
      primary: 'border-accent bg-accent text-on-accent hover:text-on-accent',
      secondary: 'border-line-control bg-bg text-ink',
      accent: 'border-accent text-accent-text',
      warn: 'border-warn text-warn-text',
      ghost: 'text-ink-soft',
      danger: 'border-line-strong text-danger-text',
      discord: 'border-discord bg-discord text-on-discord hover:text-on-discord',
    },
    size: {
      s: 'min-h-9 rounded-sm px-3 text-[12px]',
      m: 'min-h-11 px-4.5',
      l: 'min-h-13 px-6.5 text-[16px]',
      icon: 'min-h-9 min-w-9 rounded-sm p-0',
    },
  },
  compoundVariants: [{ variant: 'ghost', size: ['s', 'm', 'l'], class: 'px-1' }],
})

const { rest, cls } = useEuAttrs(() => button({ variant: props.variant, size: props.size }))
const tag = computed(() => props.to ? resolveComponent('NuxtLink') : props.href ? 'a' : 'button')
</script>

<template>
  <component
    :is="tag"
    :to="to"
    :href="href"
    :type="to || href ? undefined : type"
    v-bind="rest"
    :class="cls"
  >
    <slot />
  </component>
</template>

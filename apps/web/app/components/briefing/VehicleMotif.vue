<script setup lang="ts">
/** Schlichtes Umriss-Motiv je Fahrzeugart (WUN-59), wenn kein Bild hinterlegt ist */
import type { VehicleKind } from '@eudef/domain'

defineProps<{ kind: VehicleKind, own?: boolean }>()
</script>

<template>
  <svg
    viewBox="0 0 96 54"
    preserveAspectRatio="xMidYMid meet"
    aria-hidden="true"
    class="block h-full w-full"
    :class="own ? 'fill-gold-text stroke-gold-text' : 'fill-ink-dim stroke-ink-dim'"
  >
    <g v-if="kind === 'kette'"><rect
      x="14"
      y="28"
      width="68"
      height="12"
      rx="6"
    /><rect
      x="20"
      y="18"
      width="52"
      height="11"
      rx="2"
    /><rect
      x="40"
      y="12"
      width="20"
      height="7"
      rx="2"
    /><rect
      x="58"
      y="14"
      width="30"
      height="3"
    /></g>
    <g v-else-if="kind === 'heli'"><ellipse
      cx="42"
      cy="30"
      rx="18"
      ry="9"
    /><rect
      x="56"
      y="27"
      width="30"
      height="4"
      rx="2"
    /><rect
      x="84"
      y="21"
      width="3"
      height="12"
    /><rect
      x="12"
      y="17"
      width="60"
      height="2"
    /><rect
      x="40"
      y="18"
      width="3"
      height="5"
    /><rect
      x="30"
      y="40"
      width="26"
      height="2"
    /></g>
    <g v-else-if="kind === 'jet'"><path d="M12 30 L70 26 L86 30 L70 34 Z" /><path d="M40 28 L54 12 L60 12 L52 28Z" /><path d="M40 32 L54 48 L60 48 L52 32Z" /><path d="M14 30 L18 20 L22 20 L22 30Z" /></g>
    <g v-else-if="kind === 'boot'"><path d="M10 32 L86 32 L78 42 L20 42 Z" /><rect
      x="36"
      y="22"
      width="22"
      height="10"
      rx="2"
    /><rect
      x="62"
      y="26"
      width="10"
      height="6"
    /></g>
    <g v-else-if="kind === 'geschuetz'"><rect
      x="44"
      y="10"
      width="7"
      height="30"
      rx="2"
      transform="rotate(25 47 30)"
    /><rect
      x="30"
      y="38"
      width="36"
      height="5"
      rx="2"
    /><rect
      x="36"
      y="30"
      width="5"
      height="10"
    /><rect
      x="56"
      y="30"
      width="5"
      height="10"
    /></g>
    <g v-else-if="kind === 'drohne'"><rect
      x="44"
      y="26"
      width="10"
      height="8"
      rx="2"
    /><rect
      x="22"
      y="29"
      width="54"
      height="2"
      transform="rotate(25 49 30)"
    /><rect
      x="22"
      y="29"
      width="54"
      height="2"
      transform="rotate(-25 49 30)"
    /><circle
      cx="25"
      cy="19"
      r="7"
      fill="none"
      stroke-width="2"
    /><circle
      cx="73"
      cy="19"
      r="7"
      fill="none"
      stroke-width="2"
    /><circle
      cx="25"
      cy="41"
      r="7"
      fill="none"
      stroke-width="2"
    /><circle
      cx="73"
      cy="41"
      r="7"
      fill="none"
      stroke-width="2"
    /></g>
    <g v-else><rect
      x="18"
      y="22"
      width="60"
      height="16"
      rx="3"
    /><rect
      x="50"
      y="14"
      width="22"
      height="10"
      rx="2"
    /><circle
      cx="30"
      cy="40"
      r="6"
    /><circle
      cx="66"
      cy="40"
      r="6"
    /></g>
  </svg>
</template>

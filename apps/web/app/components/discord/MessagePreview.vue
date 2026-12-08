<script setup lang="ts">
/**
 * Vorschau einer Discord-Nachricht im Format Components V2 (06.8 Discord → Nachrichten): Container mit Akzentlinie,
 * Texte mit Discord-Markdown, Abschnitte mit Bild oder Link-Knopf, Galerie, Trenner, Knopfzeilen. Nah an Discord, nicht exakt.
 */
import type { DcContainerChild, DcLinkButton, DcTopLevel } from '@eudef/domain'
import { type MdBlock, parseDiscordMarkdown } from '~/utils/discord-markdown'

const props = defineProps<{ components: DcTopLevel[], roleName?: (id: string) => string }>()
const md = (text: string): MdBlock[] => parseDiscordMarkdown(text, props.roleName)
const hex = (n: number | null | undefined) => (n == null ? null : `#${n.toString(16).padStart(6, '0')}`)
const isChild = (c: DcTopLevel): c is DcContainerChild => c.type !== 17
const now = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
const buttons = (c: DcContainerChild): DcLinkButton[] => (c.type === 1 ? c.components : [])
const BLOCK: Record<MdBlock['kind'], string> = {
  h1: 'text-[22px] font-semibold leading-tight text-ink my-1',
  h2: 'text-[19px] font-semibold leading-tight text-ink my-1',
  h3: 'text-[16px] font-semibold leading-tight text-ink my-0.5',
  p: 'min-h-[1.375em]',
  sub: 'text-[12px] text-ink-dim',
  quote: 'border-l-4 border-line-strong pl-3',
  li: 'pl-4 before:-ml-3 before:mr-1.5 before:content-["•"]',
}
</script>

<template>
  <div
    class="flex gap-3 rounded-md bg-bg p-4 text-[15px] leading-[1.375] text-ink-soft"
    data-testid="discord-preview-message"
  >
    <img
      src="/img/logo/eudef-emblem.png"
      alt=""
      class="mt-0.5 size-10 shrink-0 rounded-full bg-surface-300 object-contain"
    >
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <div class="flex items-center gap-1.5">
        <strong class="text-ink">EUDEF</strong>
        <span class="rounded-sm bg-discord px-1 text-[10px] font-semibold text-on-discord">APP</span>
        <span class="text-[12px] text-ink-dim">heute um {{ now }}</span>
      </div>
      <p
        v-if="!components.length"
        class="m-0 text-ink-dim"
      >
        (leer)
      </p>
      <template
        v-for="(top, ti) in components"
        :key="ti"
      >
        <div
          v-if="top.type === 17"
          class="max-w-130 overflow-hidden rounded-md border border-line bg-surface-200"
        >
          <div class="flex">
            <div
              v-if="top.accent_color != null"
              class="w-1 shrink-0"
              :style="{ backgroundColor: hex(top.accent_color)! }"
            />
            <div class="flex min-w-0 flex-1 flex-col gap-2 p-4">
              <DiscordPreviewChild
                v-for="(c, ci) in top.components"
                :key="ci"
                :child="c"
                :md="md"
                :block="BLOCK"
                :buttons="buttons"
              />
            </div>
          </div>
        </div>
        <DiscordPreviewChild
          v-else-if="isChild(top)"
          :child="top"
          :md="md"
          :block="BLOCK"
          :buttons="buttons"
        />
      </template>
    </div>
  </div>
</template>

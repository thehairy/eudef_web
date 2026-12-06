<script setup lang="ts">
/** Ein Baustein in der Nachrichten-Vorschau (Text, Abschnitt, Galerie, Trenner, Knopfzeile) */
import type { DcContainerChild, DcLinkButton } from '@eudef/domain'
import type { MdBlock } from '~/utils/discord-markdown'

defineProps<{
  child: DcContainerChild
  md: (text: string) => MdBlock[]
  block: Record<MdBlock['kind'], string>
  buttons: (c: DcContainerChild) => DcLinkButton[]
}>()
</script>

<template>
  <DiscordMdText
    v-if="child.type === 10"
    :blocks="md(child.content)"
    :block="block"
  />
  <div
    v-else-if="child.type === 14"
    :class="[child.spacing === 2 ? 'my-2' : 'my-0.5', child.divider !== false ? 'border-t border-line-strong' : '']"
  />
  <div
    v-else-if="child.type === 12"
    class="grid gap-1"
    :class="child.items.length > 1 ? 'grid-cols-2' : ''"
  >
    <img
      v-for="(it, ii) in child.items"
      :key="ii"
      :src="it.media.url"
      :alt="it.description ?? ''"
      class="max-h-80 w-full rounded-md bg-surface-300 object-cover"
    >
  </div>
  <div
    v-else-if="child.type === 9"
    class="flex items-start gap-3"
  >
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <DiscordMdText
        v-for="(t, i) in child.components"
        :key="i"
        :blocks="md(t.content)"
        :block="block"
      />
    </div>
    <img
      v-if="child.accessory.type === 11"
      :src="child.accessory.media.url"
      :alt="child.accessory.description ?? ''"
      class="size-20 shrink-0 rounded-md bg-surface-300 object-cover"
    >
    <DiscordPreviewButton
      v-else
      :button="child.accessory"
    />
  </div>
  <div
    v-else-if="child.type === 1"
    class="flex flex-wrap gap-2"
  >
    <DiscordPreviewButton
      v-for="(b, i) in buttons(child)"
      :key="i"
      :button="b"
    />
  </div>
</template>

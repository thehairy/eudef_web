<script setup lang="ts">
/**
 * Bausteine einer Discord-Nachricht bearbeiten (06.8 Discord → Nachrichten): Container, Text, Abschnitt mit Bild oder
 * Link-Knopf, Galerie, Trenner, Knopfzeile. `nested` = innerhalb eines Containers (dort kein weiterer Container).
 */
import type { DcContainer, DcContainerChild, DcGallery, DcLinkButton, DcSection, DcSeparator, DcThumbnail, DcTopLevel } from '@eudef/domain'

const list = defineModel<DcTopLevel[]>({ required: true })
const props = defineProps<{ nested?: boolean }>()

type Kind = 'container' | 'text' | 'section' | 'gallery' | 'separator' | 'buttons'
const KIND_LABEL: Record<Kind, string> = { container: 'Container', text: 'Text', section: 'Abschnitt', gallery: 'Bilder', separator: 'Trenner', buttons: 'Knöpfe' }
const kindOf = (c: DcTopLevel): Kind => ({ 17: 'container', 10: 'text', 9: 'section', 12: 'gallery', 14: 'separator', 1: 'buttons' } as const)[c.type]
const addable = computed(() => (Object.keys(KIND_LABEL) as Kind[]).filter(k => !(props.nested && k === 'container')))

const button = (): DcLinkButton => ({ type: 2, style: 5, label: 'Zur Mission', url: '{link}' })
function make(k: Kind): DcTopLevel {
  switch (k) {
    case 'container': return { type: 17, accent_color: 0x8DB8E8, components: [{ type: 10, content: '## {titel}' }] }
    case 'text': return { type: 10, content: '' }
    case 'section': return { type: 9, components: [{ type: 10, content: '**{titel}**\n{beginn}' }], accessory: { type: 11, media: { url: '{karte_bild}' } } }
    case 'gallery': return { type: 12, items: [{ media: { url: '{karte_bild}' } }] }
    case 'separator': return { type: 14, divider: true, spacing: 1 }
    case 'buttons': return { type: 1, components: [button()] }
  }
}
function add(k: Kind) {
  list.value.push(make(k))
}
function move(i: number, d: -1 | 1) {
  const j = i + d
  if (j < 0 || j >= list.value.length) return
  const arr = list.value
  ;[arr[i], arr[j]] = [arr[j]!, arr[i]!]
}
function remove(i: number) {
  list.value.splice(i, 1)
}

/* Container: Farbe als #rrggbb, „ohne Farbe“ = null */
const hex = (n: number | null | undefined) => `#${(n ?? 0x8DB8E8).toString(16).padStart(6, '0')}`
function setColor(c: DcContainer, v: string) {
  c.accent_color = Number.parseInt(v.slice(1), 16)
}
function toggleColor(c: DcContainer, on: boolean) {
  c.accent_color = on ? 0x8DB8E8 : null
}
const children = (c: DcContainer) => c.components as DcTopLevel[]

/* Abschnitt: Zubehör umschalten */
function setAccessory(sec: DcSection, kind: string) {
  sec.accessory = kind === 'button' ? button() : { type: 11, media: { url: '{karte_bild}' } }
}
function setAccessoryField(sec: DcSection, field: 'image' | 'label' | 'url', raw: unknown) {
  const v = String(raw ?? '')
  const a = sec.accessory
  if (a.type === 11 && field === 'image') a.media.url = v
  if (a.type === 2 && field === 'label') a.label = v
  if (a.type === 2 && field === 'url') a.url = v
}
function addSectionText(sec: DcSection) {
  sec.components.push({ type: 10, content: '' })
}
function addImage(g: DcGallery) {
  g.items.push({ media: { url: '' } })
}
const ACCESSORY = [{ value: 'image', label: 'Bild' }, { value: 'button', label: 'Link-Knopf' }] as const
const SPACING = [{ value: '1', label: 'Abstand klein' }, { value: '2', label: 'Abstand groß' }] as const
function setSpacing(sep: DcSeparator, v: string) {
  sep.spacing = v === '2' ? 2 : 1
}
function setEmoji(btn: DcLinkButton, v: unknown) {
  btn.emoji = v ? { name: String(v) } : undefined
}
const btnOf = (sec: DcSection) => sec.accessory as DcLinkButton
const thumbOf = (sec: DcSection) => sec.accessory as DcThumbnail
const asChild = (c: DcTopLevel) => c as DcContainerChild
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <div
      v-for="(b, i) in list"
      :key="i"
      class="flex flex-col gap-2 rounded-md border border-line bg-bg p-3"
      data-testid="dc-block"
    >
      <div class="flex items-center gap-2">
        <EuLabel>{{ KIND_LABEL[kindOf(b)].toUpperCase() }}</EuLabel>
        <span class="flex-1" />
        <EuButton
          size="icon"
          variant="ghost"
          :disabled="i === 0"
          :aria-label="`${KIND_LABEL[kindOf(b)]} nach oben`"
          @click="move(i, -1)"
        >
          ↑
        </EuButton>
        <EuButton
          size="icon"
          variant="ghost"
          :disabled="i === list.length - 1"
          :aria-label="`${KIND_LABEL[kindOf(b)]} nach unten`"
          @click="move(i, 1)"
        >
          ↓
        </EuButton>
        <EuButton
          size="icon"
          variant="ghost"
          class="text-danger-text"
          :aria-label="`${KIND_LABEL[kindOf(b)]} entfernen`"
          @click="remove(i)"
        >
          <EuGlyph name="x" />
        </EuButton>
      </div>

      <template v-if="b.type === 17">
        <div class="flex flex-wrap items-center gap-3">
          <EuCheckLabel
            :model-value="b.accent_color != null"
            @update:model-value="toggleColor(b, $event)"
          >
            Akzentfarbe
          </EuCheckLabel>
          <input
            v-if="b.accent_color != null"
            type="color"
            :value="hex(b.accent_color)"
            aria-label="Akzentfarbe"
            class="h-8 w-12 cursor-pointer rounded-sm border border-line-control bg-bg"
            @input="setColor(b, ($event.target as HTMLInputElement).value)"
          >
        </div>
        <div class="border-l-2 border-line-strong pl-3">
          <DiscordBlockList
            :model-value="children(b)"
            nested
            @update:model-value="b.components = $event as DcContainerChild[]"
          />
        </div>
      </template>

      <EuInput
        v-else-if="b.type === 10"
        v-model="b.content"
        as="textarea"
        :rows="Math.max(3, b.content.split('\n').length + 1)"
        data-ph
        aria-label="Text (Markdown)"
        placeholder="Text mit Markdown, z. B. **fett**, ## Überschrift, -# Kleingedrucktes"
      />

      <template v-else-if="b.type === 9">
        <div
          v-for="(txt, ti) in b.components"
          :key="ti"
          class="flex gap-2"
        >
          <EuInput
            v-model="txt.content"
            as="textarea"
            rows="2"
            class="flex-1"
            data-ph
            :aria-label="`Abschnitt Text ${ti + 1}`"
          />
          <EuButton
            v-if="b.components.length > 1"
            size="icon"
            variant="ghost"
            aria-label="Text entfernen"
            @click="b.components.splice(ti, 1)"
          >
            <EuGlyph name="x" />
          </EuButton>
        </div>
        <EuButton
          v-if="b.components.length < 3"
          size="s"
          variant="ghost"
          class="self-start"
          @click="addSectionText(b)"
        >
          + Text
        </EuButton>
        <div class="grid gap-2 *:min-w-0 sm:grid-cols-[auto_1fr_1fr]">
          <DiscordSelect
            :model-value="b.accessory.type === 2 ? 'button' : 'image'"
            :options="ACCESSORY"
            label="Rechts daneben"
            @update:model-value="setAccessory(b, $event)"
          />
          <EuInput
            v-if="b.accessory.type === 11"
            :model-value="thumbOf(b).media.url"
            size="s"
            data-ph
            placeholder="Bild-Adresse oder {karte_bild}"
            aria-label="Bild-Adresse"
            class="sm:col-span-2"
            @update:model-value="setAccessoryField(b, 'image', $event)"
          />
          <EuInput
            v-if="b.accessory.type === 2"
            :model-value="btnOf(b).label ?? ''"
            size="s"
            data-ph
            placeholder="Beschriftung"
            aria-label="Knopf-Beschriftung"
            @update:model-value="setAccessoryField(b, 'label', $event)"
          />
          <EuInput
            v-if="b.accessory.type === 2"
            :model-value="btnOf(b).url"
            size="s"
            data-ph
            placeholder="Adresse oder {link}"
            aria-label="Knopf-Link"
            @update:model-value="setAccessoryField(b, 'url', $event)"
          />
        </div>
      </template>

      <template v-else-if="b.type === 12">
        <div
          v-for="(it, ii) in b.items"
          :key="ii"
          class="flex gap-2"
        >
          <EuInput
            v-model="it.media.url"
            size="s"
            class="flex-1"
            data-ph
            placeholder="Bild-Adresse oder {karte_bild}"
            :aria-label="`Bild ${ii + 1}`"
          />
          <EuButton
            v-if="b.items.length > 1"
            size="icon"
            variant="ghost"
            aria-label="Bild entfernen"
            @click="b.items.splice(ii, 1)"
          >
            <EuGlyph name="x" />
          </EuButton>
        </div>
        <EuButton
          v-if="b.items.length < 10"
          size="s"
          variant="ghost"
          class="self-start"
          @click="addImage(b)"
        >
          + Bild
        </EuButton>
      </template>

      <div
        v-else-if="b.type === 14"
        class="flex flex-wrap items-center gap-4"
      >
        <EuCheckLabel
          :model-value="b.divider !== false"
          @update:model-value="b.divider = $event"
        >
          Linie zeigen
        </EuCheckLabel>
        <DiscordSelect
          :model-value="String(b.spacing ?? 1)"
          :options="SPACING"
          label="Abstand"
          @update:model-value="setSpacing(b, $event)"
        />
      </div>

      <template v-else-if="b.type === 1">
        <div
          v-for="(btn, bi) in b.components"
          :key="bi"
          class="grid gap-2 *:min-w-0 sm:grid-cols-[4rem_1fr_1.5fr_auto]"
        >
          <EuInput
            :model-value="btn.emoji?.name ?? ''"
            size="s"
            placeholder="Emoji"
            aria-label="Emoji"
            @update:model-value="setEmoji(btn, $event)"
          />
          <EuInput
            v-model="btn.label"
            size="s"
            data-ph
            placeholder="Beschriftung"
            aria-label="Knopf-Beschriftung"
          />
          <EuInput
            v-model="btn.url"
            size="s"
            data-ph
            placeholder="Adresse oder {link}"
            aria-label="Knopf-Link"
          />
          <EuButton
            size="icon"
            variant="ghost"
            :disabled="b.components.length === 1"
            aria-label="Knopf entfernen"
            @click="b.components.splice(bi, 1)"
          >
            <EuGlyph name="x" />
          </EuButton>
        </div>
        <EuButton
          v-if="b.components.length < 5"
          size="s"
          variant="ghost"
          class="self-start"
          @click="b.components.push(button())"
        >
          + Knopf
        </EuButton>
      </template>
      <span
        v-else
        class="text-[12px] text-ink-dim"
      >{{ asChild(b).type }}</span>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      <span class="text-[12px] text-ink-dim">{{ nested ? 'Im Container:' : 'Hinzufügen:' }}</span>
      <EuButton
        v-for="k in addable"
        :key="k"
        size="s"
        :data-testid="`dc-add-${k}${nested ? '-nested' : ''}`"
        @click="add(k)"
      >
        + {{ KIND_LABEL[k] }}
      </EuButton>
    </div>
  </div>
</template>

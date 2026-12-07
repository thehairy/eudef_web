<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank, Schreibmodus: Vorher/Nachher einer Änderung. Je Zeile eine Zeile mit den
 * Spalten, die sich ändern (plus Schlüssel); geänderte Werte als „alt → neu“, neue Zeilen grün, gelöschte rot.
 */
import type { DbWritePreview } from '../../../server/lib/db-write'

const props = defineProps<{ preview: DbWritePreview }>()

const keyCols = computed(() => props.preview.columns.map((c, i) => ({ ...c, i })).filter(c => c.name === 'id' || props.preview.changed.includes(c.name)))
const cell = (v: unknown) => (v === null || v === undefined ? 'NULL' : String(v))
</script>

<template>
  <div class="max-h-[50vh] overflow-auto">
    <table class="w-full border-collapse text-left text-[12.5px]">
      <thead class="sticky top-0 bg-surface-100">
        <tr class="border-b border-line">
          <th class="px-3 py-2 font-mono text-[11px] font-normal text-ink-dim" />
          <th
            v-for="c in keyCols"
            :key="c.name"
            class="px-3 py-2 font-mono font-semibold whitespace-nowrap text-ink"
          >
            {{ c.name }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(r, ri) in preview.rows"
          :key="ri"
          class="border-b border-line"
          :class="!r.before ? 'bg-ok-text/8' : !r.after ? 'bg-danger-soft' : ''"
          data-testid="db-write-row"
        >
          <td class="px-3 py-1.5 font-mono text-[11px] text-ink-dim">
            {{ !r.before ? 'neu' : !r.after ? 'weg' : 'ändert' }}
          </td>
          <td
            v-for="c in keyCols"
            :key="c.name"
            class="max-w-[320px] truncate px-3 py-1.5 font-mono"
          >
            <template v-if="c.protected">
              <span class="text-ink-dim">geschützt</span>
            </template>
            <template v-else-if="r.before && r.after && cell(r.before[c.i]) !== cell(r.after[c.i])">
              <s class="text-danger-text">{{ cell(r.before[c.i]) }}</s> → <b class="text-ok-text">{{ cell(r.after[c.i]) }}</b>
            </template>
            <template v-else>
              <span :class="!r.after ? 'text-danger-text line-through' : 'text-ink-soft'">{{ cell((r.after ?? r.before)![c.i]) }}</span>
            </template>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

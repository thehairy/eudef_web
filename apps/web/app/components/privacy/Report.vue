<script setup lang="ts">
/*
 * DSGVO-Auskunft als Raster von Abschnitten (Demo `rep-grid`): Titel mit Anzahl, Hinweis, Zeilen Schlüssel/Wert.
 * Genutzt auf der Kontoseite (DS-03) und bei den Löschaufträgen in 06 Rechte (DS-05).
 */
defineProps<{ report: { at: string, total: number, sections: { title: string, note: string, count: number, rows: { k: string, v: string }[] }[] } }>()
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="m-0 text-[12px] text-ink-dim">
      Erstellt {{ report.at }} · {{ report.total }} Einträge
    </p>
    <div
      class="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-3"
      data-testid="privacy-report"
    >
      <div
        v-for="sec in report.sections"
        :key="sec.title"
        class="rounded-md border border-line"
      >
        <div class="flex justify-between gap-2 border-b border-line px-3.5 py-2.5">
          <strong class="text-[14px]">{{ sec.title }}</strong><span class="font-mono text-[12px] text-ink-muted">{{ sec.count }}</span>
        </div>
        <p
          v-if="sec.note"
          class="m-0 px-3.5 pt-2 text-[12px] text-ink-dim"
        >
          {{ sec.note }}
        </p>
        <div class="max-h-65 overflow-y-auto px-3.5 pt-1.5 pb-2.5">
          <div
            v-for="(r, i) in sec.rows"
            :key="i"
            class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2.5 border-b border-dashed border-surface-300 py-1 text-[13px] last:border-b-0"
          >
            <span class="text-ink-muted [overflow-wrap:anywhere]">{{ r.k }}</span><span class="[overflow-wrap:anywhere]">{{ r.v }}</span>
          </div>
          <p
            v-if="!sec.rows.length"
            class="m-0 py-1 text-[13px] text-ink-dim"
          >
            Keine Einträge.
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/*
 * 06 Rechte · DSGVO-Löschaufträge (AD-03, DS-05 bis DS-08), Markup aus Panel.dc.html („DSGVO · LÖSCHAUFTRÄGE“):
 * offene Aufträge mit Frist, Bericht ansehen/herunterladen, „Löschung durchführen“ mit zweiter Bestätigung und den
 * Fundstellen in Freitexten, darunter das Protokoll durchgeführter Löschungen (nur Platzhalter, nie der Name).
 */
import { apiError } from '~/utils/format'
import { downloadJson, safeFileName } from '~/utils/download'

type Report = { name: string, at: string, total: number, sections: { title: string, note: string, count: number, rows: { k: string, v: string }[] }[] }

const toast = useToast()
const { data, refresh } = await useFetch('/api/admin/privacy', { key: 'admin-privacy', default: () => ({ open: [], log: [] }) })
const shown = ref<{ id: number, report: Report } | null>(null)
const asking = ref<{ id: number, total: number, list: { where: string, snip: string }[] } | null>(null)
const busy = ref<number | null>(null)

async function run<T>(id: number, fn: () => Promise<T>): Promise<T | null> {
  busy.value = id
  try {
    return await fn()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return null
  }
  finally {
    busy.value = null
  }
}
async function toggleReport(id: number) {
  if (shown.value?.id === id) {
    shown.value = null
    return
  }
  const report = await run(id, () => $fetch<Report>(`/api/admin/privacy/${id}/report`))
  if (report) shown.value = { id, report }
}
async function download(id: number) {
  const report = await run(id, () => $fetch<Report>(`/api/admin/privacy/${id}/report`))
  if (report) downloadJson(`DSGVO-Auskunft_${safeFileName(report.name)}.json`, report)
}
async function ask(id: number) {
  const refs = await run(id, () => $fetch<{ total: number, list: { where: string, snip: string }[] }>(`/api/admin/privacy/${id}/mentions`))
  if (refs) asking.value = { id, ...refs }
}
async function execute(id: number, name: string) {
  const r = await run(id, () => $fetch<{ alias: string, replaced: number }>(`/api/admin/privacy/${id}/execute`, { method: 'POST' }))
  if (!r) return
  toast.add({ title: `${name} gelöscht – steht jetzt als „${r.alias}“, ${r.replaced} Freitext-Stellen ersetzt.`, color: 'success' })
  asking.value = null
  shown.value = null
  await refresh()
  await refreshNuxtData('dash-tasks')
}
const logLine = (l: { at: string, alias: string, requested: string | null, by: string, replaced: number }) =>
  `${l.at} · ${l.alias}${l.requested ? ` (beauftragt ${l.requested})` : ''} · durch ${l.by} · ${l.replaced} ${l.replaced === 1 ? 'Freitext-Stelle' : 'Freitext-Stellen'} ersetzt`
const refText = (n: number) => `${n} ${n === 1 ? 'Fundstelle' : 'Fundstellen'} in Freitexten – werden durch den Platzhalter ersetzt${n > 60 ? ' (die ersten 60 angezeigt)' : ''}`
</script>

<template>
  <EuCard
    id="dsgvo"
    aria-label="DSGVO · Löschaufträge"
    data-testid="dsgvo-requests"
  >
    <EuCardHead>
      <EuLabel>DSGVO · LÖSCHAUFTRÄGE</EuLabel>
      <span class="text-[12px] text-ink-muted">nur Superuser · Frist 1 Monat ab Auftrag</span>
    </EuCardHead>
    <p
      v-if="!data.open.length"
      class="m-0 px-5 py-3.5 text-[13px] text-ink-dim"
    >
      Keine offenen Löschaufträge.
    </p>
    <div
      v-for="r in data.open"
      :key="r.id"
      class="flex flex-col gap-2.5 border-b border-line px-5 py-3 last:border-b-0"
      :data-testid="`dsgvo-request-${r.id}`"
    >
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <strong class="text-[15px]">{{ r.name }}</strong>
        <EuChip
          v-if="r.discharged"
          size="s"
          variant="danger"
        >
          ENTLASSEN
        </EuChip>
        <span class="text-[13px] text-ink-muted">beauftragt {{ r.at }} · {{ r.days }}</span>
        <span
          class="text-[13px]"
          :class="r.overdue ? 'text-danger-text' : r.soon ? 'text-gold-text' : 'text-ink-muted'"
        >{{ r.due }}</span>
        <span
          v-if="r.galleryImages"
          class="text-[13px] text-ink-muted"
          data-testid="deletion-gallery"
        >{{ r.keepGallery ? `${r.galleryImages} Galerie-Bilder bleiben anonym (Einwilligung)` : `${r.galleryImages} Galerie-Bilder werden mitgelöscht` }}</span>
        <span class="ml-auto flex flex-wrap gap-2">
          <EuButton
            size="s"
            :disabled="busy === r.id"
            @click="toggleReport(r.id)"
          >{{ shown?.id === r.id ? 'Bericht schließen' : 'Bericht ansehen' }}</EuButton>
          <EuButton
            size="s"
            :disabled="busy === r.id"
            @click="download(r.id)"
          >Bericht herunterladen</EuButton>
          <EuButton
            v-if="asking?.id !== r.id"
            size="s"
            variant="danger"
            :disabled="busy === r.id"
            data-testid="dsgvo-execute"
            @click="ask(r.id)"
          >Löschung durchführen</EuButton>
        </span>
      </div>
      <div
        v-if="asking?.id === r.id"
        role="alert"
        class="flex flex-wrap items-center gap-2.5 rounded-md border border-danger bg-[rgba(185,28,28,0.1)] px-3.5 py-3"
      >
        <span class="flex-[1_1_300px] text-[13px] text-ink-soft">{{ r.name }} endgültig löschen? Personenbezogene Daten werden entfernt, verbleibende Vorkommen anonymisiert. Das lässt sich nicht rückgängig machen.</span>
        <div
          v-if="asking.total"
          class="flex basis-full flex-col gap-1"
          data-testid="dsgvo-mentions"
        >
          <strong class="text-[13px] text-gold-text">{{ refText(asking.total) }}</strong>
          <div class="max-h-60 overflow-y-auto rounded-md border border-[#3A2A2A] bg-bg px-2.5 py-1.5">
            <div
              v-for="(f, i) in asking.list"
              :key="i"
              class="grid grid-cols-[minmax(140px,220px)_minmax(0,1fr)] gap-2.5 border-b border-dashed border-surface-300 py-0.75 text-[12px] last:border-b-0"
            >
              <span class="text-ink-muted">{{ f.where }}</span><span class="[overflow-wrap:anywhere]">{{ f.snip }}</span>
            </div>
          </div>
        </div>
        <span
          v-else
          class="basis-full text-[12px] text-ink-muted"
        >Keine Fundstellen in Freitexten.</span>
        <EuButton
          size="s"
          variant="danger"
          class="border-danger bg-danger text-white"
          :disabled="busy === r.id"
          data-testid="dsgvo-confirm"
          @click="execute(r.id, r.name)"
        >
          Endgültig löschen
        </EuButton>
        <EuButton
          size="s"
          @click="asking = null"
        >
          Abbrechen
        </EuButton>
      </div>
      <PrivacyReport
        v-if="shown?.id === r.id"
        :report="shown.report"
      />
    </div>
    <div
      v-if="data.log.length"
      class="border-t border-line px-5 pt-2.5 pb-3.5"
      data-testid="dsgvo-log"
    >
      <EuLabel class="mb-1.5 block text-ink-dim">
        DURCHGEFÜHRT
      </EuLabel>
      <div
        v-for="(l, i) in data.log"
        :key="i"
        class="py-0.5 text-[13px] text-ink-soft"
      >
        {{ logLine(l) }}
      </div>
    </div>
  </EuCard>
</template>

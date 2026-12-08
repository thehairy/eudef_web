<script setup lang="ts">
/*
 * Entwicklerportal: ganze Portal-Datenbank als SQL-Datei (.sql.gz) herunterladen (02 Deploy, 06 Datenbank).
 * Lädt per fetch mit Fortschritt; erst wenn die Datei vollständig da ist, speichert der Browser sie und `done` kommt.
 * So meldet ein Abbruch mitten drin einen Fehler statt einer halben Datei.
 */
import { fmtBytes } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

const props = withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })
const emit = defineEmits<{ done: [] }>()

const { data: info, refresh } = useFetch('/api/dev/db/backup/info', { server: false })
const busy = ref(false)
const received = ref(0)
const error = ref('')
const done = ref<{ name: string, bytes: number } | null>(null)

async function download() {
  busy.value = true
  error.value = ''
  received.value = 0
  done.value = null
  try {
    const res = await fetch('/api/dev/db/backup', { credentials: 'same-origin' })
    if (!res.ok) {
      const body = await res.json().catch(() => null) as { message?: string, data?: { message?: string } } | null
      throw new Error(body?.data?.message ?? body?.message ?? `Fehler ${res.status}`)
    }
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'eudef-portal.sql.gz'
    const reader = res.body!.getReader()
    const parts: Uint8Array[] = []
    for (;;) {
      const { done: end, value } = await reader.read()
      if (end) break
      parts.push(value)
      received.value += value.length
    }
    const blob = new Blob(parts as BlobPart[], { type: 'application/gzip' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    done.value = { name, bytes: blob.size }
    emit('done')
    await refresh()
  }
  catch (e) {
    error.value = e instanceof TypeError ? 'Die Verbindung ist abgebrochen, die Sicherung ist unvollständig. Bitte erneut versuchen.' : apiError(e).message
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div
    class="flex flex-col gap-1.5"
    data-testid="db-backup"
  >
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <EuButton
        :size="props.compact ? 's' : 'm'"
        :disabled="busy || info?.allowed === false"
        data-testid="db-backup-button"
        @click="download"
      >
        {{ busy ? `Sicherung läuft … ${fmtBytes(received)}` : 'Sicherung herunterladen (.sql.gz)' }}
      </EuButton>
      <span
        v-if="done"
        class="text-[13px] text-ok-text"
        data-testid="db-backup-done"
      ><EuGlyph name="check" /> {{ done.name }} gespeichert ({{ fmtBytes(done.bytes) }})</span>
      <span
        v-else-if="info?.last"
        class="text-[12px] text-ink-muted"
        data-testid="db-backup-last"
      >Letzte: {{ fmtWhen(info.last.at) }} von {{ info.last.by }} · {{ info.last.tables }} Tabellen, {{ info.last.rows.toLocaleString('de-DE') }} Zeilen</span>
    </div>
    <p
      v-if="error"
      class="m-0 text-[13px] text-danger-text"
      data-testid="db-backup-error"
    >
      {{ error }}
    </p>
    <p
      v-else-if="info?.allowed === false"
      class="m-0 text-[12px] text-ink-muted"
    >
      Sicherungen ziehen nur Personen auf der Schreib-Liste der Datenbank (06 Datenbank).
    </p>
    <p
      v-else-if="!compact"
      class="m-0 text-[12px] leading-normal text-ink-muted"
    >
      Ganze Portal-Datenbank als SQL (Tabellen + Daten, Zeiten in UTC), einspielbar über phpMyAdmin › Importieren. Anmeldesitzungen nur als Struktur. Die Datei enthält alle Mitgliederdaten: sicher ablegen, nicht weitergeben.
    </p>
  </div>
</template>

<script setup lang="ts">
/*
 * Entwicklerportal › 06 Datenbank › Migrationen (nur lesen): Journal im laufenden Code gegen __drizzle_migrations.
 * Ausstehende Migrationen laufen beim nächsten Start; übersprungene (älter als die jüngste eingespielte) holt Drizzle
 * nie mehr nach. Bewusst ohne Knopf zum Ausführen oder Zurückrollen.
 */
import { deployDuration } from '@eudef/domain'
import type { DbUsage } from '../../../server/lib/db-usage'
import { fmtWhen } from '~/utils/format'

const props = defineProps<{ data: DbUsage }>()
const m = computed(() => props.data.migrations)
const c = computed(() => m.value.compare)
const STATE = {
  applied: { variant: 'ok', text: 'Eingespielt' },
  pending: { variant: 'pending', text: 'Beim nächsten Start' },
  skipped: { variant: 'danger', text: 'Übersprungen' },
} as const
const dot = computed(() => (c.value.skipped || c.value.unknown.length ? 'bg-danger-text' : c.value.pending ? 'bg-warn' : 'bg-ok-text'))
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
</script>

<template>
  <div class="flex flex-col gap-5">
    <EuCard
      class="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4"
      data-testid="db-mig-summary"
    >
      <span
        class="size-2.5 shrink-0 rounded-full"
        :class="dot"
      />
      <b
        class="text-[15px] text-ink"
        data-testid="db-mig-count"
      >{{ c.matched }} von {{ c.expected }} eingespielt</b>
      <span class="text-[12px] text-ink-muted">
        {{ c.ok ? 'Datenbank passt zum laufenden Code' : 'Datenbank passt nicht zum laufenden Code' }}{{ data.build ? ` (${data.build.slice(0, 7)})` : '' }} · __drizzle_migrations: {{ plural(c.applied, 'Eintrag', 'Einträge') }}
      </span>
      <span
        v-if="c.pending"
        class="text-[12px] text-warn-text"
      >{{ plural(c.pending, 'Migration kommt', 'Migrationen kommen') }} beim nächsten Start</span>
    </EuCard>

    <EuNotice
      v-if="m.tableMissing"
      variant="warn"
    >
      Die Tabelle __drizzle_migrations fehlt: Auf dieser Datenbank lief noch keine Migration.
    </EuNotice>
    <EuNotice
      v-if="c.skipped"
      variant="danger"
      data-testid="db-mig-skipped"
    >
      <b>{{ plural(c.skipped, 'Migration fehlt', 'Migrationen fehlen') }} und {{ c.skipped === 1 ? 'wird' : 'werden' }} nie eingespielt:</b>
      Drizzle spielt nur ein, was jünger ist als die jüngste eingespielte Migration. Meist kam eine Migration mit älterem Zeitstempel nach einer neueren dazu (Nummern beim Zusammenführen getauscht). Neu erzeugen oder das SQL von Hand einspielen.
    </EuNotice>
    <EuNotice
      v-if="c.unknown.length"
      variant="danger"
    >
      <b>{{ plural(c.unknown.length, 'Eintrag', 'Einträge') }} in __drizzle_migrations ohne Migration im Code:</b>
      Die Datenbank ist weiter als der laufende Stand (z. B. nach einem Zurückrollen des Pakets).
    </EuNotice>

    <EuCard>
      <EuCardHead>
        <EuLabel>MIGRATIONEN</EuLabel>
        <span class="text-[12px] text-ink-dim">nur lesen · laufen beim App-Start</span>
      </EuCardHead>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr class="font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase">
              <th class="px-5 py-2.5 font-normal">
                Nr
              </th>
              <th class="px-3 py-2.5 font-normal">
                Name
              </th>
              <th class="px-3 py-2.5 font-normal">
                Eingespielt
              </th>
              <th class="px-3 py-2.5 text-right font-normal">
                Dauer Start
              </th>
              <th class="px-3 py-2.5 font-normal">
                Aus PR
              </th>
              <th class="px-3 py-2.5 font-normal">
                Hash
              </th>
              <th class="px-5 py-2.5 font-normal" />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in m.rows"
              :key="r.tag"
              class="border-t border-line text-ink-soft"
              :data-state="r.state"
              data-testid="db-mig-row"
            >
              <td class="px-5 py-2 font-mono font-semibold text-ink">
                {{ r.no }}
              </td>
              <td class="px-3 py-2 font-mono text-[12px]">
                {{ r.name }}
              </td>
              <td class="px-3 py-2 whitespace-nowrap">
                <template v-if="r.seenAt">
                  {{ fmtWhen(r.seenAt) }}<small
                    v-if="r.build"
                    class="ml-1.5 font-mono text-[11px] text-ink-dim"
                  >{{ r.build.slice(0, 7) }}</small>
                </template>
                <span
                  v-else-if="r.before"
                  class="text-ink-dim"
                >vor der Aufzeichnung</span>
                <span
                  v-else-if="r.state === 'applied'"
                  class="text-ink-dim"
                >noch nicht erfasst</span>
                <template v-else>
                  –
                </template>
              </td>
              <td
                class="px-3 py-2 text-right font-mono text-[12px] whitespace-nowrap"
                title="Alle Migrationen beim Start mit diesem Stand"
              >
                {{ r.startMs === null ? '–' : deployDuration(r.startMs) }}
              </td>
              <td class="px-3 py-2 font-mono text-[12px]">
                {{ r.pr ? `#${r.pr}` : '–' }}
              </td>
              <td
                class="px-3 py-2 font-mono text-[11px] text-ink-dim"
                :title="r.hash ?? undefined"
              >
                {{ r.hash ? r.hash.slice(0, 10) : '–' }}
              </td>
              <td class="px-5 py-2 text-right">
                <EuChip
                  :variant="STATE[r.state].variant"
                  size="s"
                >
                  {{ STATE[r.state].text }}
                </EuChip>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </EuCard>
    <span class="text-[12px] text-ink-dim">Bewusst ohne Knopf zum Ausführen oder Zurückrollen: Migrationen laufen nur beim Start (mit Datenbank-Sperre). „Eingespielt“ hält das Portal beim Start fest; was vor der ersten Aufzeichnung da war, hat keinen Zeitpunkt.</span>
  </div>
</template>

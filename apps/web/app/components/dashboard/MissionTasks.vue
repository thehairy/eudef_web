<script setup lang="ts">
/*
 * Dashboard-Karten aus /api/dashboard, Markup aus Panel.dc.html („01 DASHBOARD“): offene Genehmigungen (DB-08),
 * Faktor im AAR zur Genehmigung (WUN-47), zurückgegebene und wartende eigene Missionen (DB-07), DSGVO-Löschaufträge (DB-13), Terminanfragen von Anwärtern. Jede Karte nur mit Inhalt (DB-14).
 * `part` trennt die Blöcke, damit das Dashboard die Reihenfolge der Demo halten kann.
 */
import type { DashboardTasks } from '../../../server/lib/dashboard'
import { fmtSlot } from '~/utils/format'

defineProps<{ data: DashboardTasks, part: 'top' | 'waiting' }>()
</script>

<template>
  <template v-if="part === 'top'">
    <section
      v-if="data.approvals.length"
      aria-label="Offene Genehmigungen"
      class="rounded-md border border-gold-line bg-surface-200"
      data-testid="dash-approvals"
    >
      <div class="border-b border-line px-5 py-3">
        <EuLabel class="text-gold-text">
          ABWEICHENDE SLOTLISTEN · {{ data.approvals.length === 1 ? '1 MISSION WARTET' : `${data.approvals.length} MISSIONEN WARTEN` }} AUF GENEHMIGUNG
        </EuLabel>
      </div>
      <ul class="m-0 list-none p-0">
        <li
          v-for="a in data.approvals"
          :key="a.id"
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-5 py-2.5 first:border-t-0"
        >
          <span class="text-[14px]"><strong>{{ a.title }}</strong> · {{ a.date }}<br><span class="text-[12px] text-ink-muted">{{ a.by }} · {{ a.count }}</span><span
            v-if="a.note"
            class="block text-[12px] text-ink-soft"
          >Kommentar: „{{ a.note }}“</span></span>
          <EuButton
            size="s"
            variant="accent"
            :to="`/portal/missionen/${a.id}`"
          >
            Prüfen
          </EuButton>
        </li>
      </ul>
    </section>
    <section
      v-if="data.factorRequests.length"
      aria-label="Faktor im AAR wartet auf Genehmigung"
      class="rounded-md border border-gold-line bg-surface-200"
      data-testid="dash-factor-requests"
    >
      <div class="border-b border-line px-5 py-3">
        <EuLabel class="text-gold-text">
          FAKTOR IM AAR · {{ data.factorRequests.length === 1 ? '1 EINSATZ WARTET' : `${data.factorRequests.length} EINSÄTZE WARTEN` }} AUF GENEHMIGUNG
        </EuLabel>
      </div>
      <ul class="m-0 list-none p-0">
        <li
          v-for="r in data.factorRequests"
          :key="r.operationId"
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-5 py-2.5 first:border-t-0"
        >
          <span class="text-[14px]"><strong>{{ r.title }}</strong> · {{ r.date }}<br><span class="text-[12px] text-ink-muted">Faktor {{ String(r.factor).replace('.', ',') }} beantragt von {{ r.by }} · bis dahin zählt Faktor 1</span></span>
          <EuButton
            size="s"
            variant="accent"
            :to="`/portal/einsaetze/${r.operationId}`"
          >
            Prüfen
          </EuButton>
        </li>
      </ul>
    </section>
    <section
      v-if="data.returned.length"
      aria-label="Zurückgegebene Missionen"
      class="rounded-md border border-danger-line bg-surface-200"
      data-testid="dash-returned"
    >
      <div class="border-b border-line px-5 py-3">
        <EuLabel class="text-danger-text">
          MISSION ZURÜCKGEGEBEN · BITTE ÜBERARBEITEN
        </EuLabel>
      </div>
      <ul class="m-0 list-none p-0">
        <li
          v-for="r in data.returned"
          :key="r.id"
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-5 py-2.5 first:border-t-0"
        >
          <span class="text-[14px]"><strong>{{ r.title }}</strong> · {{ r.date }}<br><span class="text-[12px] text-ink-muted">{{ r.reason }}</span></span>
          <EuButton
            size="s"
            variant="accent"
            :to="`/portal/missionen/neu?von=${r.id}`"
          >
            Überarbeiten
          </EuButton>
        </li>
      </ul>
    </section>
    <section
      v-if="data.deletions.count"
      aria-label="Löschaufträge"
      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md border border-danger bg-[rgba(185,28,28,0.08)] px-5 py-3"
      data-testid="dash-deletions"
    >
      <span class="text-[14px]"><EuLabel class="block text-danger-text">DSGVO · LÖSCHAUFTRÄGE</EuLabel><strong>{{ data.deletions.count }}</strong> offen – bitte innerhalb eines Monats prüfen und durchführen.<template v-if="data.deletions.overdue"> <span class="text-danger-text">{{ data.deletions.overdue }} über der Frist.</span></template></span>
      <EuButton
        size="s"
        variant="primary"
        to="/portal/admin/rechte#dsgvo"
      >
        Zum Adminpanel
      </EuButton>
    </section>
    <section
      v-if="data.interviews.open || data.interviews.next"
      aria-label="Gesprächstermine mit Anwärtern"
      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md border border-line bg-surface-200 px-5 py-3"
      data-testid="dash-interviews"
    >
      <span class="text-[14px]"><EuLabel class="block text-ink-muted">ANWÄRTER · KENNENLERNEN & TECHCHECK</EuLabel><template v-if="data.interviews.open"><strong>{{ data.interviews.open }}</strong> {{ data.interviews.open === 1 ? 'Terminanfrage wartet' : 'Terminanfragen warten' }} auf einen Prüfer.</template><template v-if="data.interviews.next">{{ data.interviews.open ? ' ' : '' }}Dein nächster Termin: {{ fmtSlot(data.interviews.next.at) }} mit {{ data.interviews.next.name }}.</template></span>
      <EuButton
        size="s"
        variant="primary"
        to="/portal/profil?tab=anw"
      >
        Zur Anwesenheit
      </EuButton>
    </section>
  </template>
  <section
    v-else-if="data.waiting.length"
    aria-label="Deine Missionen warten auf Genehmigung"
    class="flex flex-col gap-1.5 rounded-md border border-line bg-surface-200 px-5 py-3"
    data-testid="dash-waiting"
  >
    <EuLabel class="text-ink-muted">
      DEINE MISSIONEN WARTEN AUF GENEHMIGUNG
    </EuLabel>
    <NuxtLink
      v-for="w in data.waiting"
      :key="w.id"
      :to="`/portal/missionen/${w.id}`"
      class="min-h-8 self-start text-[14px] text-ink underline underline-offset-3"
    >
      <strong>{{ w.title }}</strong> · {{ w.date }}
    </NuxtLink>
  </section>
</template>

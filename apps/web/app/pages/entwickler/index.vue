<script setup lang="ts">
/*
 * Entwicklerportal › 01 Übersicht (nur Superuser): getrennt vom Einsatzportal. Kacheln je Bereich und was gerade
 * Aufmerksamkeit braucht. Weitere Bereiche (Jobs, Fehlerprotokoll, Datenbank, Feature-Schalter, Als Mitglied ansehen)
 * kommen mit ihren Seiten dazu.
 */
import { DB_QUOTA_WARN, deployWhen, fmtQuota, fmtSize, jobClock, jobsTile, jobTruncate } from '@eudef/domain'
import { apiError, fmtSlotTime } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Übersicht · Entwicklerportal · EUDEF', robots: 'noindex' })

const { data, error } = await useFetch('/api/dev/overview')

interface Todo { state: 'ok' | 'warn' | 'err', to: string, title: string, text: string }
type DeploySummary = Exclude<NonNullable<typeof data.value>['deploy'], { error: string }>
const deploy = computed<DeploySummary | null>(() => {
  const d = data.value?.deploy
  return d && !('error' in d) ? d : null
})
const deployError = computed(() => {
  const d = data.value?.deploy
  return d && 'error' in d ? d.error : null
})
const deployChip = computed(() => devDeployChip(deploy.value))
/* 05 Fehlerprotokoll */
type ErrorSummary = Exclude<NonNullable<typeof data.value>['errors'], { error: string }>
const errors = computed<ErrorSummary | null>(() => {
  const e = data.value?.errors
  return e && !('error' in e) ? e : null
})
const sinceLive = computed(() => (errors.value?.live.number ? `#${errors.value.live.number}` : 'dem Deploy'))
/* 06 Datenbank: Belegung gegen das Kontingent, Migrationen gegen den Code */
type DbSummary = Exclude<NonNullable<typeof data.value>['db'], { error: string }>
const dbSum = computed<DbSummary | null>(() => {
  const d = data.value?.db
  return d && !('error' in d) ? d : null
})
const dbError = computed(() => {
  const d = data.value?.db
  return d && 'error' in d ? d.error : null
})
const dbTile = computed(() => {
  const d = dbSum.value
  if (!d) return { value: '–', state: 'err' as const, sub: dbError.value ?? '' }
  const m = d.migrations
  const state = m.skipped || m.unknown || (d.share !== null && d.share >= 1) ? 'err' as const : m.pending || (d.share !== null && d.share >= DB_QUOTA_WARN) ? 'warn' as const : 'ok' as const
  const quota = d.share !== null && d.quota.dbMb ? `${Math.round(d.share * 100)} % von ${fmtQuota(d.quota.dbMb)}` : 'Kontingent nicht hinterlegt'
  const top = d.top ? ` · ${d.top.label} ${Math.round(d.top.share * 100)} %` : ''
  return { value: fmtSize(d.totalBytes), state, sub: `${quota}${top}` }
})
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const todos = computed<Todo[]>(() => {
  const g = data.value?.github
  if (!g) return []
  const out: Todo[] = []
  const d = deploy.value
  const at = (iso: string | null) => deployWhen(iso, new Date())
  if (deployError.value) out.push({ state: 'err', to: '/entwickler/deploy', title: 'Deploy-Stand lässt sich nicht abfragen', text: deployError.value })
  if (d?.scene === 'stuck') out.push({ state: 'warn', to: '/entwickler/deploy', title: `Plesk hat #${d.deploying ?? '?'} nicht geholt`, text: `Das Paket liegt seit ${at(d.packageAt)} bereit, das Portal läuft noch mit ${d.liveNumber ? `#${d.liveNumber}` : 'dem alten Stand'}. In Plesk „Jetzt Pull“ und „Jetzt bereitstellen“.` })
  if (d?.scene === 'failed') out.push({ state: 'err', to: '/entwickler/deploy', title: `Deploy #${d.deploying ?? '?'} fehlgeschlagen`, text: 'Der Workflow hat das Paket nicht gebaut. Das Portal läuft weiter mit dem alten Stand.' })
  if (d && (d.scene === 'waiting' || d.scene === 'pr') && d.waiting) {
    out.push({
      state: 'warn',
      to: '/entwickler/deploy',
      title: `${pl(d.waiting, 'PR wartet', 'PRs warten')} auf den Deploy`,
      text: d.open ? `Deploy-PR #${d.open} ist offen.` : d.migrations.length ? `Bringt ${d.migrations.length === 1 ? 'Migration' : 'Migrationen'} ${d.migrations.join(', ')} mit.` : 'Ohne Migration.',
    })
  }
  const j = data.value?.jobs
  if (j) {
    const clock = (iso: string) => jobClock(new Date(iso), new Date(j.now))
    if (j.tick === 'late' && j.tickAt) out.push({ state: 'err', to: '/entwickler/jobs', title: 'Takt läuft nicht', text: `Seit ${clock(j.tickAt)} kein Takt: Die Hintergrund-Jobs laufen nicht. Cronjob auf /api/cron/tick bzw. den Prozess prüfen.` })
    for (const f of j.failing) {
      const since = f.since ? ` Seit ${clock(f.since)}${f.count > 1 ? `, ${f.count} Fehlversuche` : ''}.` : ''
      out.push({ state: 'err', to: '/entwickler/jobs', title: `Job ${f.name} scheitert`, text: `${jobTruncate(f.error, 160)}${since} Nächster Versuch ${clock(f.next)}.` })
    }
  }
  const er = errors.value
  if (er) {
    for (const f of er.freshGroups) {
      out.push({ state: 'err', to: `/entwickler/fehler?g=${f.id}`, title: `Neuer Fehler seit Deploy ${sinceLive.value}`, text: `${f.title} (${f.file ?? f.location}), ${f.count}× bei ${pl(f.people, 'Person', 'Personen')}.` })
    }
    const older = er.open - er.fresh
    if (older > 0) out.push({ state: 'warn', to: '/entwickler/fehler', title: `${pl(older, 'offene Fehlergruppe', 'offene Fehlergruppen')}`, text: 'Ansehen und ein Ticket anlegen, ignorieren oder als behoben markieren.' })
  }
  const db = dbSum.value
  if (dbError.value) out.push({ state: 'err', to: '/entwickler/datenbank', title: 'Datenbank lässt sich nicht messen', text: dbError.value })
  if (db) {
    const m = db.migrations
    if (m.skipped) out.push({ state: 'err', to: '/entwickler/datenbank?tab=migrationen', title: `${pl(m.skipped, 'Migration übersprungen', 'Migrationen übersprungen')}`, text: 'Drizzle spielt sie nie mehr ein (älter als die jüngste eingespielte). Neu erzeugen oder von Hand einspielen.' })
    if (m.unknown) out.push({ state: 'err', to: '/entwickler/datenbank?tab=migrationen', title: `${pl(m.unknown, 'Migration', 'Migrationen')} in der Datenbank, die der Code nicht kennt`, text: 'Die Datenbank ist weiter als der laufende Stand (Paket zurückgerollt?).' })
    if (m.pending) out.push({ state: 'warn', to: '/entwickler/datenbank?tab=migrationen', title: `${pl(m.pending, 'Migration', 'Migrationen')} nicht eingespielt`, text: `Der Code erwartet ${m.expected}, eingespielt sind ${m.matched}. Sie laufen beim nächsten Start.` })
    if (db.share !== null && db.share >= DB_QUOTA_WARN && db.quota.dbMb) {
      out.push({
        state: db.share >= 1 ? 'err' : 'warn',
        to: '/entwickler/datenbank',
        title: `Datenbank zu ${Math.round(db.share * 100)} % voll`,
        text: `${fmtSize(db.totalBytes)} von ${fmtQuota(db.quota.dbMb)}.${db.weeksLeft !== null && db.weeksLeft > 0 ? ` Reicht noch etwa ${pl(db.weeksLeft, 'Woche', 'Wochen')}.` : ''} Galerie-Papierkorb kürzer stellen oder das Kontingent erhöhen.`,
      })
    }
  }
  for (const e of g.errors) out.push({ state: 'err', to: '/entwickler/github', title: `GitHub: ${e.theme} lässt sich nicht abfragen`, text: e.error })
  const f = data.value?.flags
  for (const c of f?.cleanup ?? []) out.push({ state: 'warn', to: '/entwickler/schalter', title: `Schalter ${c.key} seit 14 Tagen für alle`, text: `${c.title}: ohne offene Rückmeldung. Schalter im Code ausbauen?` })
  if (f?.openFeedback) out.push({ state: 'warn', to: '/entwickler/tickets', title: `${pl(f.openFeedback, 'offene Rückmeldung', 'offene Rückmeldungen')} zur Beta`, text: 'FED-Tickets zu Feature-Schaltern unter 07 Tickets.' })
  const rules = data.value?.rules
  if (rules && 'error' in rules) out.push({ state: 'err', to: '/entwickler/rechenregeln', title: 'Rechenregeln lassen sich nicht vergleichen', text: rules.error })
  else if (rules) {
    for (const r of rules.rules) {
      if (r.missing) out.push({ state: 'err', to: '/entwickler/rechenregeln', title: `${r.title}: Version ${r.missing} fehlt im Code`, text: `Es zählt Version ${r.active} (Standard aus dem Code).` })
      if (r.cleanup) out.push({ state: 'warn', to: '/entwickler/rechenregeln', title: `${r.title}: Version ${r.compare} ausbauen`, text: `Version ${r.active} zählt seit 14 Tagen ohne Zurückschalten. Alte Version im Code entfernen.` })
      else if (r.mode === 'shadow') out.push({ state: 'warn', to: '/entwickler/rechenregeln', title: `${r.title}: Version ${r.compare} im Schatten`, text: r.changed ? `${pl(r.changed, 'Mitglied weicht', 'Mitglieder weichen')} ab. Vergleichen und umschalten, wenn es passt.` : 'Keine Abweichung zur zählenden Version.' })
    }
  }
  const pr = data.value?.presence
  if (pr?.old) out.push({ state: 'warn', to: '/entwickler/im-portal', title: `${pl(pr.old, 'Person läuft', 'Personen laufen')} noch mit dem alten Stand`, text: 'Unter 05 Im Portal zum Neuladen auffordern.' })
  if (g.notInChangelog) out.push({ state: 'warn', to: '/portal/changelog/redaktion?tab=eingang', title: `${g.notInChangelog} ${g.notInChangelog === 1 ? 'Änderung' : 'Änderungen'} nicht im Changelog`, text: 'Im Eingang der Redaktion übernehmen oder als intern markieren.' })
  return out
})
/* 04 Jobs: Kachel „N/M“ ok, Unterzeile „alle ok · Takt vor 18 s“ oder „<job> scheitert seit HH:MM“ */
const jobs = computed(() => {
  const j = data.value?.jobs
  return j ? jobsTile({ total: j.total, failing: j.failing.map(f => ({ name: f.name, since: f.since ? new Date(f.since) : null })), tickAt: j.tickAt ? new Date(j.tickAt) : null }, new Date(j.now)) : null
})
/* 10 Rechenregeln: Kachel „im Schatten“ bzw. „alles aktuell“ */
const RULE_SHORT: Record<string, string> = { hours: 'Stunden', promotion: 'Beförderung' }
const rulesTile = computed(() => {
  const r = data.value?.rules
  if (!r) return null
  if ('error' in r) return { value: '–', state: 'err' as const, sub: 'Vergleich fehlgeschlagen' }
  const shadow = r.rules.filter(x => x.mode === 'shadow')
  const switched = r.rules.filter(x => x.mode === 'switched')
  // Kurznamen, damit die Unterzeile in die Kachel passt (neue Regeln fallen auf den Titel zurück)
  const short = (x: { key: string, title: string }) => RULE_SHORT[x.key] ?? x.title
  const open = [
    shadow.length ? `im Schatten: ${shadow.map(x => `${short(x)} V${x.compare}`).join(', ')}` : '',
    switched.length ? `umgeschaltet: ${switched.map(x => `${short(x)} V${x.active} (Rückfall V${x.compare})`).join(', ')}` : '',
  ].filter(Boolean)
  return {
    // Zahl der Regeln mit zwei Versionen (Schatten oder umgeschaltet); sonst „aktuell“
    value: open.length ? shadow.length + switched.length : 'aktuell',
    state: (r.rules.some(x => x.missing) ? 'err' : shadow.length || r.rules.some(x => x.cleanup) ? 'warn' : 'ok') as 'ok' | 'warn' | 'err',
    sub: open.length ? open.join(' · ') : r.rules.map(x => `${short(x)} V${x.active}`).join(' · '),
  }
})
const DOT = { ok: 'bg-ok-text', warn: 'bg-warn', err: 'bg-danger-text' } as const
</script>

<template>
  <PortalPage title="Übersicht">
    <p
      v-if="error && !data"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-[760px] text-[14px] text-ink-soft">
        Getrennt vom Einsatzportal, nur für Superuser. Hier steht alles, was das <b class="text-ink">Live-Portal</b> betrifft: was läuft, was wartet, was kaputt ist.
      </p>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
        <DevTile
          to="/entwickler/deploy"
          label="Live"
          :value="deploy?.liveNumber ? `#${deploy.liveNumber}` : '–'"
          :state="!deploy ? 'err' : deployChip?.state === 'off' ? 'warn' : deployChip?.state ?? 'ok'"
          :sub="deploy ? (deployChip?.text ?? '') + (deploy.startedAt && deploy.scene !== 'unknown' ? ` · seit ${deployWhen(deploy.startedAt, new Date())}` : '') : deployError ?? ''"
        />
        <DevTile
          to="/entwickler/deploy"
          label="Wartet auf Deploy"
          :value="deploy?.waiting === null || !deploy ? '–' : deploy.waiting === 1 ? '1 PR' : `${deploy.waiting} PRs`"
          :state="deploy?.waiting ? 'warn' : 'ok'"
          :sub="!deploy ? '' : deploy.waiting ? (deploy.migrations.length ? `mit Migration ${deploy.migrations.map(m => m.slice(0, 4)).join(', ')}` : 'ohne Migration') : 'main ist live'"
        />
        <DevTile
          to="/entwickler/fehler"
          label="Fehler 24 h"
          :value="errors ? errors.events24h : '–'"
          :state="!errors ? 'warn' : errors.open ? 'err' : 'ok'"
          :sub="!errors ? 'Fehlerprotokoll lässt sich nicht lesen' : errors.open ? `${pl(errors.open, 'offene Gruppe', 'offene Gruppen')}${errors.fresh ? `, ${errors.fresh} neu seit ${sinceLive}` : ''}` : 'keine offenen Gruppen'"
        />
        <DevTile
          to="/entwickler/github"
          label="GitHub"
          :value="`${data.github.repos} ${data.github.repos === 1 ? 'Repo' : 'Repos'}`"
          :state="data.github.errors.length ? 'err' : data.github.pending.length ? 'warn' : 'ok'"
          :sub="[
            `${data.github.notInChangelog} nicht im Changelog`,
            ...data.github.pending.map(p => `${p.theme}: ${p.count} nicht live`),
          ].join(' · ')"
        />
        <DevTile
          v-if="jobs"
          to="/entwickler/jobs"
          label="Jobs"
          :value="jobs.value"
          :state="jobs.state"
          :sub="jobs.sub"
        />
        <DevTile
          to="/entwickler/datenbank"
          label="Datenbank"
          :value="dbTile.value"
          :state="dbTile.state"
          :sub="dbTile.sub"
        />
        <DevTile
          to="/entwickler/schalter"
          label="Feature-Schalter"
          :value="`${data.flags.inTest} im Test`"
          state="ok"
          :sub="`Tester: ${data.flags.testers} ${data.flags.testers === 1 ? 'Person' : 'Personen'}`"
        />
        <DevTile
          v-if="rulesTile"
          to="/entwickler/rechenregeln"
          label="Rechenregeln"
          :value="rulesTile.value"
          :state="rulesTile.state"
          :sub="rulesTile.sub"
        />
        <DevTile
          v-if="data.presence"
          to="/entwickler/im-portal"
          label="Im Portal"
          :value="`${data.presence.online} online`"
          :state="data.presence.old ? 'warn' : 'ok'"
          :sub="`${data.presence.idle} abwesend${data.presence.old ? ` · ${data.presence.old} auf altem Stand` : ''}`"
        />
        <DevTile
          to="/entwickler/ansicht"
          label="Als Mitglied ansehen"
          :value="data.viewAs.week"
          :sub="`${data.viewAs.week === 1 ? 'Ansicht' : 'Ansichten'} in 7 Tagen`"
        />
      </div>
      <div class="grid gap-4 min-[1100px]:grid-cols-2">
        <EuCard>
          <div class="flex items-center justify-between border-b border-line px-5 py-3">
            <EuLabel>BRAUCHT AUFMERKSAMKEIT</EuLabel>
            <span class="text-[12px] text-ink-dim">{{ todos.length }} offen</span>
          </div>
          <p
            v-if="!todos.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            Nichts offen.
          </p>
          <NuxtLink
            v-for="(t, i) in todos"
            :key="i"
            :to="t.to"
            class="flex items-start gap-3 border-t border-line px-5 py-3 text-inherit no-underline first-of-type:border-t-0 hover:bg-surface-300"
            data-testid="dev-todo"
          >
            <span
              class="mt-1.5 size-2.5 shrink-0 rounded-full"
              :class="DOT[t.state]"
            />
            <span class="flex min-w-0 flex-1 flex-col text-[13px] text-ink-muted"><b class="text-[14px] font-semibold text-ink">{{ t.title }}</b>{{ t.text }}</span>
            <span class="font-mono text-[11px] tracking-[0.08em] text-accent-text">ÖFFNEN <EuGlyph name="arrow-right" /></span>
          </NuxtLink>
        </EuCard>
        <EuCard class="flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft">
          <EuLabel>STAND</EuLabel>
          <p class="m-0">
            GitHub zuletzt abgefragt: {{ data.github.fetchedAt ? fmtSlotTime(data.github.fetchedAt) : '–' }} (höchstens alle 10 Minuten je Repo).
          </p>
        </EuCard>
      </div>
    </div>
  </PortalPage>
</template>

import { resolveCallsigns } from './org.ts'
import { MARK_LABELS } from './resolve-history.ts'
import type { ImportPlan } from './resolve.ts'
import type { DemoOrgData } from './sources/demo-data.ts'

/** Bericht des Probelaufs als Markdown. Enthält Namen und gehört deshalb nach import-data/, nie ins Repository. */
export function renderReport(
  plan: ImportPlan,
  source: { memberList: string, demo: string, demoData?: string | null, personnelFiles?: string | null, operations?: string | null, signup?: string | null },
  org: { org: DemoOrgData, notes: string[] } | null = null,
): string {
  const { issues } = plan
  const lines: string[] = []
  const h = (t: string) => lines.push('', `## ${t}`, '')
  const list = (map: Map<string, string[]>) => {
    for (const [k, origins] of [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'de'))) lines.push(`- „${k}“ – ${origins.join(', ')}`)
  }

  lines.push(`# Importbericht ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, '')
  const opt = (f: string | null | undefined, missing: string) => (f ? `\`${f}\`` : `– (${missing})`)
  lines.push(
    `Mitgliederliste: \`${source.memberList}\`  `,
    `Demo: \`${source.demo}\`  `,
    `Demo-Datenbestand: ${opt(source.demoData, 'Organisation und Rechte bleiben unverändert')}  `,
    `Personalakten: ${opt(source.personnelFiles, 'Dienstakten bleiben unverändert')}  `,
    `Operationen (Wochenblätter): ${opt(source.operations, 'keine Uhrzeiten, Besetzungen und Rückmeldungen')}  `,
    `Missionsanmeldung: ${opt(source.signup, 'kein Abgleich')}`,
  )

  h('Ergebnis')
  const blocking = issues.unknownNames.size + issues.unknownRanks.length + issues.unknownCareers.length
  lines.push(blocking === 0 ? '**Sauber:** keine unbekannten Namen, Ränge oder Laufbahnen.' : `**Nicht sauber:** ${blocking} offene Punkte verhindern den Import (siehe unten).`)

  h('Umfang')
  const participations = plan.operations.reduce((s, o) => s + o.participations.length, 0)
  const rows: [string, number][] = [
    ['Bereiche', plan.master.areas.length],
    ['Laufbahnen', plan.master.careers.length],
    ['Ränge', plan.master.ranks.length],
    ['Rollen', plan.master.roles.length],
    ['OEs', plan.master.orgUnits.length],
    ['Mitglieder', plan.members.length],
    ['Bemerkungen', plan.members.filter(m => m.remark).length],
    ['Altstunden (Mitglied × Bereich)', plan.legacyHours.length],
    ['Einsätze', plan.operations.length],
    ['Teilnahmen', participations],
    ['davon „Ehemaliges Mitglied“', plan.operations.reduce((s, o) => s + o.participations.filter(p => !p.callsign).length, 0)],
    ['Ausbildungen', plan.trainings.length],
    ['Ausbildungs-Gutschriften', plan.trainings.reduce((s, t) => s + t.participants.length, 0)],
    ['Slotfreigaben', plan.unlocks.length],
    ['Protokoll Freigaben', plan.unlockLog.length],
    ['Aliase', plan.aliases.length],
    ...Object.entries(plan.counts),
  ]
  lines.push('| Was | Anzahl |', '|---|---:|', ...rows.map(([k, v]) => `| ${k} | ${v} |`))
  if (plan.operations.length) {
    const first = plan.operations[0]!
    const last = plan.operations.at(-1)!
    lines.push('', `Einsätze von ${first.date} („${first.title}“) bis ${last.date} („${last.title}“).`)
  }

  if (plan.sources.personnelFiles) {
    h('Personalakten')
    const kinds = new Map<string, number>()
    for (const r of plan.records) kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + 1)
    lines.push('| Art | Einträge |', '|---|---:|', ...[...kinds].sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v} |`))
    lines.push('', `Eintritt aus der Akte für ${plan.fileFacts.filter(f => f.joinedOn).length} Mitglieder, letzte Beförderung für ${plan.fileFacts.filter(f => f.lastPromotionOn).length}.`)
  }
  if (plan.sources.weeklySheets) {
    h('Wochenblätter')
    lines.push(`${plan.weeks.length} Wochenblätter einem Einsatz zugeordnet: Uhrzeit ${plan.weeks.filter(w => w.startsAt).length}, Missionsbauer ${plan.weeks.filter(w => w.builderCallsign || w.builderName).length}, Slots ${plan.weeks.reduce((n, w) => n + w.slots.length, 0)}, Rückmeldungen ${plan.weeks.reduce((n, w) => n + w.signups.length, 0)}.`, '')
    lines.push('Kennzeichen rechts neben „Kontrolle“/„Check“ (nur Slots mit Person): wie oft, und wie oft die Person laut „OPs 24“ teilgenommen hat. Als „nicht erschienen“ gelten „E“ und „U“; „V“ und „W“ sind keine Besetzung.', '')
    lines.push('| Kennzeichen | Bedeutung | Slots | davon Teilnahme in OPs 24 |', '|---|---|---:|---:|')
    for (const [k, v] of [...plan.markStats].sort((a, b) => b[1].slots - a[1].slots)) lines.push(`| ${k} | ${k === '–' ? 'ohne Kennzeichen' : MARK_LABELS[k] ?? 'unbekannt (gilt als besetzt)'} | ${v.slots} | ${v.participated} |`)
    if (plan.weekUnknownNames.size) {
      lines.push('', `**Namen ohne Zuordnung (${plan.weekUnknownNames.size})** – blockieren nicht, stehen als „Ehemaliges Mitglied“. Schreibweisen aktiver Mitglieder unter \`aliases\` in \`aliases.json\` eintragen:`, '')
      list(plan.weekUnknownNames)
    }
  }
  if (plan.sources.signupWorkbook) {
    h('Abgleich Missionsanmeldung')
    lines.push(...(plan.signupChecks.length ? plan.signupChecks.map(x => `- ${x}`) : ['Keine Auffälligkeiten.']))
  }
  if (plan.sources.signupWorkbook) {
    const P = plan.planned
    h(`Geplante Missionen (${P.missions.length})`)
    lines.push('Slotblätter „KW…“ der Missionsanmeldung mit Datum ab heute. Werden veröffentlicht angelegt; „V“ = Slot bei Bedarf, Platzhalter stehen als Slot-Notiz.', '')
    if (P.missions.length) {
      lines.push('| Blatt | Datum | Uhrzeit | Titel | Karte | Zeus | Slots | eingeteilt | Rückmeldungen |', '|---|---|---|---|---|---|---:|---:|---:|')
      for (const m of P.missions) {
        const slots = m.groups.flatMap(g => g.slots)
        lines.push(`| ${m.sheet} | ${m.date} | ${m.start}–${m.end} | ${m.title} | ${m.mapName || '–'} | ${m.zeus.join(', ') || '–'} | ${slots.length} | ${slots.filter(x => x.callsign).length} | ${m.signups.length} |`)
      }
    }
    if (P.skipped.length) lines.push('', `Nicht übernommen (${P.skipped.length}):`, ...P.skipped.map(x => `- ${x}`))
    if (P.newRoles.length) lines.push('', `Neue Rollen (im Rollenkatalog angelegt): ${P.newRoles.map(r => `„${r.name}“ (${r.area})`).join(', ')}`)
    if (P.guests.size) {
      lines.push('', `**Spieler ohne Akte (${P.guests.size})** – Slot bleibt frei:`, '')
      list(P.guests)
    }
  }

  if (issues.unknownNames.size) {
    h(`Unbekannte Namen (${issues.unknownNames.size})`)
    lines.push('In `import-data/aliases.json` eintragen: unter `aliases` (Schreibweise → Callsign), `former` (ausgeschieden) oder `ignore` (Testeintrag).', '')
    list(issues.unknownNames)
  }
  if (issues.unknownCareers.length) {
    h('Unbekannte Laufbahnen')
    lines.push(...issues.unknownCareers.map(x => `- ${x}`))
  }
  if (issues.unknownRanks.length) {
    h('Unbekannte Ränge')
    lines.push(...issues.unknownRanks.map(x => `- ${x}`))
  }
  if (issues.unknownRoles.size) {
    h(`Unbekannte Rollen (${issues.unknownRoles.size})`)
    lines.push('Teilnahmen bleiben mit dem Rollennamen erhalten, Freigaben für unbekannte Rollen werden verworfen. Abweichende Schreibweisen unter `roles` in `aliases.json` eintragen.', '')
    list(issues.unknownRoles)
  }
  if (issues.unknownAreas.size) {
    h('Unbekannte Bereiche')
    list(issues.unknownAreas)
  }
  if (issues.formerNames.size) {
    h(`Als ausgeschieden erkannt (${issues.formerNames.size})`)
    lines.push('Diese Namen stehen in „Ausg. Spieler“ oder unter `former`. Sie werden als „Ehemaliges Mitglied“ ohne Personendatensatz geführt.', '')
    list(issues.formerNames)
  }
  if (issues.warnings.length) {
    h(`Hinweise (${issues.warnings.length})`)
    lines.push(...issues.warnings.map(x => `- ${x}`))
  }
  if (plan.notes.length) {
    h('Aus den Quellen')
    lines.push(...plan.notes.map(x => `- ${x}`))
  }
  if (org) {
    h('Organisation und Rechte (Demo-Datenbestand)')
    const g = org.org.grants
    const grantCount = [g.careers, g.posts, g.members].reduce((n, m) => n + Object.values(m).reduce((k, l) => k + l.length, 0), 0)
    lines.push(
      '| Was | Anzahl |', '|---|---:|',
      `| Dienstposten | ${org.org.posts.length} |`,
      `| Abteilungen im Organigramm | ${org.org.departments.length} |`,
      `| Mitglieder mit Dienstposten | ${Object.values(org.org.memberPosts).filter(l => l.length).length} |`,
      `| Rechte-Vergaben | ${grantCount} |`,
      `| Superuser | ${org.org.superusers.length} |`,
      `| Aufnahme-Punkte | ${org.org.onboardingSteps.length} |`,
    )
    const names = new Set([...Object.keys(org.org.memberPosts), ...org.org.superusers])
    const { unknown } = resolveCallsigns(names, plan.members.map(m => m.callsign), plan.aliases.reduce<Record<string, string>>((a, x) => (x.callsign ? { ...a, [x.alias]: x.callsign } : a), {}))
    if (unknown.length) lines.push('', `Ohne Akte in der Mitgliederliste (werden übersprungen): ${unknown.map(n => `„${n}“`).join(', ')}`)
    if (org.notes.length) lines.push('', ...org.notes.map(x => `- ${x}`))
    else lines.push('', 'Keine Auffälligkeiten.')
  }
  return `${lines.join('\n')}\n`
}

/** Blockiert den echten Import */
export function isBlocking(plan: ImportPlan): boolean {
  return plan.issues.unknownNames.size + plan.issues.unknownRanks.length + plan.issues.unknownCareers.length > 0
}

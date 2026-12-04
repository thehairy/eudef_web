import type { ImportPlan } from './resolve.ts'

/** Bericht des Probelaufs als Markdown. Enthält Namen und gehört deshalb nach import-data/, nie ins Repository. */
export function renderReport(plan: ImportPlan, source: { memberList: string, demo: string }): string {
  const { issues } = plan
  const lines: string[] = []
  const h = (t: string) => lines.push('', `## ${t}`, '')
  const list = (map: Map<string, string[]>) => {
    for (const [k, origins] of [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'de'))) lines.push(`- „${k}“ – ${origins.join(', ')}`)
  }

  lines.push(`# Importbericht ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, '')
  lines.push(`Mitgliederliste: \`${source.memberList}\`  `, `Demo: \`${source.demo}\``)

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
  return `${lines.join('\n')}\n`
}

/** Blockiert den echten Import */
export function isBlocking(plan: ImportPlan): boolean {
  return plan.issues.unknownNames.size + plan.issues.unknownRanks.length + plan.issues.unknownCareers.length > 0
}

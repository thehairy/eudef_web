import ExcelJS from 'exceljs'
import type { AliasFile } from '../src/staging.ts'

/*
 * Erfundene Testdaten im Aufbau der echten Quellen. Keine echten Namen, keine echten Einsätze.
 * Personen: Alpha, Bravo, Charlie (aktiv), Delta (ausgeschieden), Testkonto (Testeintrag).
 */

export const DEMO_HTML = `<!doctype html><script>
  class Component extends DCLogic {
    static get COL() { return {
      type: { 'HAUPTEVENT': '#8DB8E8' },
      oe: { '1. OE': '#444444', 'Reserve': '#555555' },
      area: ['#111111', '#222222', '#333333'],
    }; }
  }
  buildData() {
    var RT = {"M": {"name": "Mannschaften", "lb": "Mannschaft", "rows": [{"rank": "Schütze", "abbr": "", "ki": 0, "kiT": 0, "fhr": 0, "zgf": 0, "ms": 0, "f": null, "grp": "man", "func": "", "note": "Anwärter", "extra": ""}, {"rank": "Unteroffizier", "abbr": "Uffz.", "ki": 200, "kiT": 658, "fhr": 10, "zgf": 0, "ms": 0, "f": 0.9, "grp": "man", "func": "", "note": "", "extra": "10h Führung"}]}, "T": {"name": "Truppführer", "lb": "Truppführung", "rows": [{"rank": "Unteroffizier", "abbr": "Uffz.", "ki": 52, "kiT": 260, "fhr": 20, "zgf": 0, "ms": 0, "f": 0.8, "grp": "trf", "func": "Truppführer V", "note": "", "extra": "", "nom": true, "fixMin": 30, "fixReg": 60}]}};
    var rankGroups = [{"k": "man", "name": "Mannschaften", "col": "#C9CED6"}, {"k": "trf", "name": "Truppführer", "col": "#6FBF4A"}];
    var UL = {"roles":["Zeus","Sanitäter","Schütze"],"area":["MSupp","San","KI"],"m":{"Alpha":"XXX"}};
    var LB = { 'Soldat': 'Mannschaft', 'Stv. Gruppenführer': 'Truppführung' };
    var oes = [
      { name: '1. OE', lead: 'Alpha', list: ['Alpha', 'Bravo'] },
      { name: 'Reserve', lead: '—', list: ['Charlie'] } // Kommentar
    ];
    var stdA = {}, roleList = [];
    ('Zeus:2;Sanitäter:1;' +
     'Schütze:0;Kompanieführung:0').split(';').forEach(function (x) { var f = x.split(':'); stdA[f[0]] = +f[1]; roleList.push(f[0]); });
    var roleHint = {"Zeus": "Max 1/Mission"};
    return {
      laufbahnen: ['Anwärter', 'Reservist', 'Mannschaft', 'Truppführung'],
      areas: ['KI', 'San', 'MSupp'],
      areaNames: ['Kern-Infanterie', 'Medizin', 'Missionsunterstützung (Zeus)'],
      // je Bereich: zusätzliche Gutschriften
      areaDist: [[], [{ to: 0, f: 1 }], []] };
  }
</script>`

export const ALIASES: AliasFile = {
  aliases: { Ali: 'Alpha' },
  ignore: ['Testkonto', 'Präsentation'],
  roles: {},
}

type V = ExcelJS.CellValue
const ref = (formula: string, result: V): V => ({ formula, result } as V)
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`)

/** Arbeitsmappe im Aufbau von „Mitgliederliste EuDef“, nur mit erfundenen Werten */
export function buildMemberList(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook()
  const people = ['Alpha', 'Bravo', 'Charlie', 'Testkonto']

  const liste = wb.addWorksheet('Liste 2.0')
  liste.getCell('O8').value = 'Kern-Infanterie'
  liste.getCell('S8').value = 'Medizin'
  liste.getRow(10).values = ['Name', 'Zugehörigkeit', 'Akt. Rang', 'Zuletzt Aktiv (Hauptevent)', 'zuletzt gesehen', 'ist da?', 'Letzte An-, Abmeldung', 'Bemerkungen', 'Letzte Beförderung']
  liste.getCell('O10').value = 'Gesamtzeit'
  liste.getCell('P10').value = 'Ausbildungszeit'
  liste.getCell('S10').value = 'Gesamtzeit'
  liste.getCell('T10').value = 'Ausbildungszeit'
  liste.getRow(11).values = ['Alpha', 'Soldat', 'Unteroffizier', d('2025-01-10'), null, null, null, '', '2022']
  liste.getRow(12).values = ['Bravo', 'Stv. Gruppenführer', 'Unteroffizier*', d('2025-01-10'), null, null, null, 'Erfundene Bemerkung', d('2024-06-01')]
  liste.getRow(13).values = ['Charlie', 'Anwärter', 'Schütze', null, null, null, null, '', null]
  liste.getRow(14).values = ['Testkonto', 'Soldat', 'Schütze']
  liste.getCell('O11').value = ref('VALUE(STTool!C11)', 12.5)
  // Weitergabe-Faktoren im Kopf (wie V3/Z3/AT3 der Originaldatei); AT3 bewusst als Beschriftung mit Wert daneben
  liste.getCell('V3').value = 0.25
  liste.getCell('Z3').value = 0.2
  liste.getCell('AT2').value = 'Faktor Kern-Infanterie'
  liste.getCell('AU2').value = 0.1

  const st = wb.addWorksheet('STTool')
  for (const c of ['B', 'C', 'D']) st.getCell(`${c}8`).value = 'Kern-Infanterie'
  for (const c of ['E', 'F', 'G']) st.getCell(`${c}8`).value = 'Medizin'
  st.getRow(10).values = [ref('\'Liste 2.0\'!A10', 'Name'), 'Extra', 'Gesamtzeit', 'Ausbildungszeit', null, 'Gesamtzeit', 'Ausbildungszeit']
  people.forEach((p, i) => st.getCell(11 + i, 1).value = ref(`'Liste 2.0'!A${11 + i}`, p))
  st.getCell('B11').value = 100
  st.getCell('E11').value = ref('2+0.5', 2.5) // konstante Formel zählt als Eingabe
  st.getCell('B12').value = ref('C12*2', 8) // Formel mit Bezug wird nicht übernommen
  st.getCell('E12').value = { formula: '300+8+0.5' } as V // konstante Formel ohne gespeichertes Ergebnis wird ausgerechnet
  st.getCell('C11').value = ref('VLOOKUP(A11,\'OPs 24\'!A:L,2,FALSE)', 4)

  const ops = wb.addWorksheet('OPs 24')
  ops.getCell('M2').value = 'Name:'
  ops.getCell('M3').value = 'Dauer:'
  ops.getCell('M4').value = 'Verantwortlicher:'
  ops.getCell('M5').value = 'Zeus:'
  ops.getCell('M7').value = 'Karte:'
  ops.getCell('R2').value = 'KOPIERVORLAGE!'
  ops.getCell('R10').value = 'Teilnahme'
  ops.getCell('A10').value = ref('\'Liste 2.0\'!A10', 'Name')
  const col = (header: string, dur: number, zeus: string, map: string, at: string, area: string) => {
    ops.getCell(`${at}2`).value = header
    ops.getCell(`${at}3`).value = dur
    ops.getCell(`${at}5`).value = zeus
    ops.getCell(`${at}7`).value = map
    ops.getCell(`${at}10`).value = 'Teilnahme'
    ops.getCell(`${area}2`).value = header
  }
  col('10.01.2025: Operation Neu', 4, 'Alpha, Bravo', 'Altis', 'V', 'W')
  col('03.01.2025: Ausgefallen wegen Server', 4, '', '', 'X', 'Y')
  col('28.12 "Operation Alt"', 3.5, 'Ali (Präsentation)', 'Stratis', 'Z', 'AA')
  col('10.01.2025: Operation Neu', 4, 'Alpha, Bravo', 'Altis', 'AB', 'AC')
  const rows: [string, string][] = [['Alpha', '\'Liste 2.0\'!A11'], ['Bravo', '\'Liste 2.0\'!A12'], ['Delta', '\'Ausg. Spieler\'!A9'], ['Testkonto', '\'Liste 2.0\'!A14']]
  rows.forEach(([n, f], i) => ops.getCell(11 + i, 1).value = ref(f, n))
  ops.getCell('W11').value = 'Schütze'
  ops.getCell('V11').value = ref('VLOOKUP(W11,SM!C:D,2,FALSE)', 'Kern-Infanterie')
  ops.getCell('W12').value = 'Sanitäter'
  ops.getCell('V12').value = ref('VLOOKUP(W12,SM!C:D,2,FALSE)', 'Kern-Infanterie') // Sheets-Bereich weicht vom Rollenkatalog ab
  ops.getCell('AA11').value = 'Zeus'
  ops.getCell('Z11').value = ref('VLOOKUP(AA11,SM!C:D,2,FALSE)', 'Missionsunterstützung')
  ops.getCell('Z13').value = ref('VLOOKUP(AA13,SM!C:D,2,FALSE)', 'Kern-Infanterie')
  ops.getCell('Z14').value = ref('VLOOKUP(AA14,SM!C:D,2,FALSE)', 'Kern-Infanterie')
  ops.getCell('AB12').value = ref('VLOOKUP(AC12,SM!C:D,2,FALSE)', 'Kern-Infanterie')
  ops.getCell('AA13').value = 'Schütze'
  ops.getCell('AA14').value = 'Schütze'
  ops.getCell('AC12').value = 'Sanitäter'
  ops.getCell('W15').value = 'Schütze' // Zeile ohne Namen

  const aus = wb.addWorksheet('Ausbildungen 24')
  aus.getCell('M4').value = 'Name:'
  aus.getCell('M5').value = 'Dauer:'
  aus.getCell('M6').value = 'Ausbilder:'
  aus.getCell('M7').value = 'Bereich:'
  aus.getCell('A10').value = 'Name'
  aus.getCell('N4').value = 'Grundausbildung'
  aus.getCell('N5').value = 2
  aus.getCell('N6').value = 'Delta/Alpha'
  aus.getCell('N7').value = 'Kern-Infanterie'
  rows.forEach(([n, f], i) => aus.getCell(11 + i, 1).value = ref(f, n))
  aus.getCell('N11').value = 'X'
  aus.getCell('N12').value = 'x'
  aus.getCell('N13').value = 'X'

  const rol = wb.addWorksheet('Rollen')
  rol.getCell('A10').value = 'Spieler/Rolle'
  rol.getCell('B10').value = ref('SM!$C22', 'Zeus')
  rol.getCell('C10').value = ref('SM!$C23', 'Sanitäter')
  rol.getCell('D10').value = ref('SM!$C24', 'Schütze')
  rol.getCell('E10').value = ref('SM!$C25', 'Kompanieührung')
  rows.forEach(([n, f], i) => rol.getCell(11 + i, 1).value = ref(f, n))
  rol.getCell('B11').value = 'X'
  rol.getCell('C11').value = '1-UP'
  rol.getCell('D11').value = 'NE'
  rol.getCell('E11').value = 'V'
  rol.getCell('B12').value = ref('B11', 'X')
  rol.getCell('C12').value = '2-UP'
  rol.getCell('D12').value = ref('IF(C12="2-UP","1-UP","")', '1-UP') // Spaltenformel → Regel
  rol.getCell('E12').value = ref('IF(C12="X","1-UP","")', '') // Spaltenformel → Regel, hier ohne Ergebnis
  rol.getCell('D13').value = 'X'

  const cl = wb.addWorksheet('Rollen CL')
  cl.getRow(1).values = ['Name', 'Wie', 'Was', 'Bereich', 'Rolle (opt.)', 'Discord?', 'Datum']
  cl.getRow(2).values = ['Bravo', 'Hinzugefügt', '2.UP', 'Medizin', '', true, d('2025-01-05')]
  cl.getRow(3).values = [null, null, null, null, null, false]

  const ausg = wb.addWorksheet('Ausg. Spieler')
  ausg.getCell('A8').value = 'Name'
  ausg.getCell('A9').value = 'Delta'
  return wb
}

const time = (h: number, m = 0) => new Date(Date.UTC(1899, 11, 30, h, m))
const TEXT_FORMULA = (r: number) => `IFNA(IFS(OR(B${r}="Beförderung",B${r}="Degradierung")=TRUE,"zum",B${r}="Dienstposten","Bestellt zum",B${r}="Laufbahn","wechsel in die Laufbahn"),"")`

/**
 * Arbeitsmappe im Aufbau von „Personalakten 2.0“: Alpha (offen, viele Einträge), Delta (geschlossen),
 * Bravo (offen, nur Vorlage), Echo (geschlossen, steht nicht in „Ausg. Spieler“). Charlie hat keine Akte.
 */
export function buildPersonnelFiles(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook()
  const overview = wb.addWorksheet('Übersicht')
  overview.getRow(1).values = ['Nr.', 'Name', 'Letzte Änderung', 'Erstellt', 'Geschlossen']
  overview.getRow(2).values = [1, 'Alpha', d('2025-01-02'), d('2020-01-01')]
  overview.getRow(3).values = [2, 'Delta', d('2024-12-31'), d('2020-01-01'), d('2024-12-31')]
  overview.getRow(4).values = [3, 'Bravo', time(0), d('2024-05-01')]
  overview.getRow(5).values = [4, 'Echo', d('2024-11-01'), d('2024-01-01'), d('2024-11-01')]
  overview.getRow(6).values = [5]

  const header = ['Datum', 'Aktion', 'Text', 'Rang?', 'Bild', 'Eingetragen von', 'Kommentar', 'Sanktion']
  const sheet = (name: string, rows: [Date | null, string | null, string | null, string | null, string | null, string | null, string | null][]) => {
    const ws = wb.addWorksheet(name)
    ws.getRow(1).values = header
    rows.forEach(([date, action, target, by, comment, penalty, input], i) => {
      const r = i + 2
      ws.getCell(r, 1).value = date
      ws.getCell(r, 2).value = action
      // „Text“: Formel aus der Aktion, „Eintritt“ in Zeile 2 und Sonst.-Texte sind Eingaben
      const shownText = action === 'Beförderung' || action === 'Degradierung' ? 'zum' : action === 'Dienstposten' ? 'Bestellt zum' : action === 'Laufbahn' ? 'wechsel in die Laufbahn' : ''
      ws.getCell(r, 3).value = input ?? ref(TEXT_FORMULA(r), shownText)
      ws.getCell(r, 4).value = target
      ws.getCell(r, 5).value = ref(`IFNA(VLOOKUP(D${r},Daten!$A$2:$B$36,2,FALSE),"")`, '')
      ws.getCell(r, 6).value = by
      ws.getCell(r, 7).value = comment
      ws.getCell(r, 8).value = penalty
    })
    for (let r = rows.length + 2; r <= rows.length + 4; r++) ws.getCell(r, 3).value = ref(TEXT_FORMULA(r), '')
  }
  sheet('Vorlage', [[null, null, null, null, null, null, 'Eintritt'], [null, 'Beförderung', 'Jäger', null, null, null, null]])
  sheet('01', [
    [d('2020-01-01'), null, null, 'Bravo', null, '.', 'Eintritt'],
    [d('2020-02-01'), 'Beförderung', 'Jäger', 'Bravo', 'Erfundener Kommentar', null, null],
    [d('2021-01-01'), 'Laufbahn', 'Truppführung', 'Bravo', null, null, null],
    [d('2022-03-01'), 'Sanktion', null, 'Bravo', 'Erfundener Verstoß', 'Verwarnung', null],
    [d('2022-05-01'), 'Sonst.', null, 'Unbekannt9', 'Erfundene Auszeichnung', null, null],
    [d('2022-06-01'), 'Dienstposten', 'Reservist', 'Bravo', null, null, null],
    [d('2022-07-01'), 'Sonst.', null, 'Bravo', 'Erfundener Austritt', null, 'Verlässt'],
    [d('2023-01-01'), 'Sonst.', null, 'Bravo', null, null, 'Eintritt'],
    [d('2024-06-15'), 'Beförderung', 'Unteroffizier', 'Bravo', null, null, null],
    [null, 'Beförderung', 'Feldwebel', 'Bravo', null, null, null],
  ])
  sheet('02', [[d('2020-01-01'), null, null, 'Alpha', null, null, 'Eintritt']])
  sheet('03', [[null, null, null, null, null, null, 'Eintritt'], [null, 'Beförderung', 'Jäger', null, null, null, null]])
  sheet('04', [[d('2024-01-01'), null, null, 'Alpha', null, null, 'Eintritt']])
  wb.addWorksheet('Daten').getCell('A1').value = 'Dropdown Rang'
  return wb
}

/**
 * Arbeitsmappe im Aufbau von „Operationen 24-26“: ein Wochenblatt im alten Layout (Operation Alt), eines im
 * neuen Layout mit Teilnahmeübersicht (Operation Neu), ein ausgefallenes und ein Blatt, das kein Wochenblatt ist.
 */
export function buildWeeklySheets(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook()

  const alt = wb.addWorksheet('24KW52')
  alt.getCell('D3').value = 'Operation „Alt“'
  alt.getCell('D5').value = 'Stratis'
  alt.getCell('D6').value = 'Ansprechparter: Ali'
  alt.getCell('D7').value = 'Missionsbauer: Standardmission'
  alt.getCell('D8').value = d('2024-12-28')
  alt.getCell('D9').value = 'Uhrzeit:'
  alt.mergeCells('E9:F9')
  alt.getCell('E9').value = time(19)
  alt.getCell('G9').value = time(0, 15)
  alt.getCell('K3').value = 'Zeus und Zivis'
  alt.getRow(4).values = [null, null, null, null, null, null, null, null, null, null, 'Rolle:', 'Buddy-Team', 'Benötigter Bereich', 'Stufe', 'Stufe des Spielers', 'Spieler', 'Kontrolle']
  alt.getCell('K5').value = 'Hauptzeus'
  alt.getCell('P5').value = 'alpha'
  alt.getCell('Q5').value = { error: '#REF!' } as V
  alt.getCell('R5').value = 'A'
  alt.getCell('K6').value = 'Schütze'
  alt.getCell('L6').value = 2
  alt.getCell('P6').value = 'Delta'
  alt.getCell('R6').value = 'A'
  alt.getCell('K8').value = 'XXXX 1-1'
  alt.getCell('K9').value = 'Rolle:'
  alt.getCell('P9').value = 'Spieler'
  alt.getCell('K10').value = 'Schütze'

  const neu = wb.addWorksheet('25KW02')
  neu.getCell('C1').value = 'Es kann sich eingetragen werden!'
  neu.getCell('H1').value = 'Erfundene Beförderung: Bravo -> Uffz.'
  neu.getCell('C3').value = 'Operation Neu'
  neu.getCell('C5').value = 'KARTE: Altis'
  neu.getCell('C6').value = 'Ansprechpartner: Alpha'
  neu.getCell('C7').value = 'Missionsbauer:Bravo'
  neu.getCell('C8').value = 'Fr:'
  neu.getCell('D8').value = d('2025-01-10')
  neu.getCell('D9').value = 'Uhrzeit:'
  neu.getCell('E9').value = time(19)
  neu.getCell('G9').value = time(23, 30)
  neu.getCell('D10').value = '1st UP:'
  neu.getCell('E10').value = new Date('2025-01-07T18:00:00.288Z')
  neu.getCell('G12').value = 'Event Abgeschlossen'
  neu.getCell('D14').value = 'Aktuell:'
  neu.getCell('E14').value = new Date('2026-12-05T12:00:00Z')
  neu.getCell('K3').value = 'Zeus und Zivis'
  const head = ['Rolle:', 'Team', 'Bereich', '#', 'Benötigt', 'KI', 'Frei?', 'Stufe Spieler', 'Spieler', 'Rang', 'Check']
  head.forEach((h, i) => {
    neu.getCell(4, 11 + i).value = h
    neu.getCell(18, 11 + i).value = h
  })
  neu.getCell('K5').value = 'Hauptzeus'
  neu.getCell('S5').value = 'Alpha'
  neu.getCell('V5').value = 'a'
  neu.getCell('K6').value = 'Reporter'
  neu.getCell('S6').value = '>20 Spieler'
  neu.getCell('V6').value = 'V'
  neu.getCell('K17').value = 'Alpha '
  const slot = (r: number, role: string, team: number | null, player: string, mark: string) => {
    neu.getCell(r, 11).value = role
    neu.getCell(r, 12).value = team
    neu.getCell(r, 13).value = ref('VLOOKUP(K19,Slotbezeichnung!A:B,2,FALSE)', '#REF!')
    neu.getCell(r, 19).value = player
    neu.getCell(r, 22).value = mark
  }
  slot(19, 'Sanitäter', 1, 'Bravo', 'a')
  slot(20, 'Schütze', 1, 'Charlie', 'u')
  slot(21, 'Schütze', 2, 'Unbekannt7', 'e')
  slot(22, 'Schütze', 2, '', '')
  slot(23, 'Fallschirmjäger', null, 'BRAVO', 'n')
  neu.getRow(18).getCell(2).value = 'Spielername'
  neu.getRow(18).getCell(3).value = 'Status'
  neu.getRow(18).getCell(4).value = 'Kommentar'
  const resp: [string, string, string][] = [['Alpha', 'Ja', 'x'], ['Bravo', 'Abgemeldet', 'Erfundener Grund'], ['Charlie', 'Urlaub', ''], ['Testkonto', 'Nein', ''], ['Delta', 'Ja', ''], ['Alpha', 'Nein', ''], ['Unbekannt8', 'NE', ''], ['Ja: 2', 'Nein: 1', 'Später: 0']]
  resp.forEach(([n, st, c], i) => {
    neu.getCell(19 + i, 2).value = n
    neu.getCell(19 + i, 3).value = st
    neu.getCell(19 + i, 4).value = c
  })

  const weg = wb.addWorksheet('25KW01')
  weg.getCell('C3').value = 'Operation Weg'
  weg.getCell('C5').value = 'Malden'
  weg.getCell('C6').value = 'Ansprechpartner: Alpha'
  weg.getCell('C7').value = 'Missionsbauer: Alpha'
  weg.getCell('D8').value = d('2025-01-03')
  weg.getCell('G12').value = 'Event Ausgefallen - XB'

  wb.addWorksheet('Vorlage')
  return wb
}

/** Arbeitsmappe im Aufbau von „Missionsanmeldung_OEs“ (nur die Blätter für den Abgleich) */
export function buildSignupWorkbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook()
  const oes = wb.addWorksheet('OEs')
  oes.mergeCells('B2:E2')
  oes.getCell('B2').value = '1. Organisationseinheit'
  oes.getRow(3).values = [null, 'Leiter 1. OE', 'Unteroffizier', 'Alpha']
  oes.getRow(5).values = [null, 'Unteroffizier', null, 'Bravo']
  oes.getRow(6).values = [null, 'Schütze', null, 'Geist']
  oes.getCell('L2').value = 'Reserve'
  oes.getCell('L3').value = 'KpChef'
  oes.getCell('N3').value = 'Alpha'
  oes.getCell('L5').value = 'Schütze'
  oes.getCell('N5').value = 'Bravo'

  const sl = wb.addWorksheet('Slotbezeichnung')
  sl.getRow(1).values = ['Slotname', 'Trainingsbereich', 'Standard Stufe', 'Spaltenindex', 'Hinweise zur Verwendung']
  sl.getRow(2).values = ['Zeus', 'Missionsunterstützung', 3, 1, 'Max 1/Mission']
  sl.getRow(3).values = ['Sanitäter', 'Kern-Infanterie', 3, 2]
  sl.getRow(4).values = ['Fallschirmjäger', 'Kern-Infanterie', 1, 3]

  const live = wb.addWorksheet('Daten Liste 2.0')
  live.getCell('A10').value = 'Name'
  ;['Alpha', 'Bravo', 'Charlie', 'Foxtrot', 'Testkonto'].forEach((n, i) => live.getCell(11 + i, 1).value = n)

  /* Slotblätter: eines vergangen, eines geplant (Datum im Blatt falsch, die Vorplanung hat das richtige), eine Vorlage */
  const sheet = (name: string, title: string, day: string, map: string) => {
    const ws = wb.addWorksheet(name)
    ws.getCell('C3').value = title
    ws.getCell('C5').value = map
    ws.getCell('C6').value = 'Ansprechpartner: Alpha / Unbekannt9'
    ws.getCell('C7').value = 'Missionsbauer: Bravo'
    ws.getCell('C8').value = 'Fr:'
    ws.getCell('D8').value = d(day)
    ws.getCell('D9').value = 'Uhrzeit:'
    ws.getCell('E9').value = time(19)
    ws.getCell('G9').value = time(23)
    const head = ['Rolle:', 'Team', 'Bereich', '#', 'Benötigt', 'KI', 'Frei?', 'Stufe Spieler', 'Spieler', 'Rang', 'Check']
    let r = 3
    const group = (groupName: string, slots: [string, number | null, string, string][]) => {
      ws.getCell(r, 11).value = groupName
      head.forEach((h, i) => ws.getCell(r + 1, 11 + i).value = h)
      slots.forEach(([role, team, player, mark], i) => {
        ws.getCell(r + 2 + i, 11).value = role
        ws.getCell(r + 2 + i, 12).value = team
        ws.getCell(r + 2 + i, 19).value = player
        ws.getCell(r + 2 + i, 22).value = mark
      })
      r += slots.length + 4
    }
    group('Zeus und Zivis', [['Zeus', null, 'Alpha', ''], ['Schütze', null, 'wenn benötigt', 'V']])
    group('Alpha', [['Sanitäter', 1, 'Bravo', ''], ['Fallschirmjäger', 2, 'Besucher7', ''], ['Schütze', 2, 'Bravo voll', 'V'], ['Geslotted:', 10, '48', '']])
    group('Charlie', [['Schütze', null, 'ignorieren', 'V'], ['Schütze', null, '', 'V']])
    ws.getCell('B30').value = 'Spielername'
    ws.getCell('C30').value = 'Status'
    ws.getCell('D30').value = 'Kommentar'
    const resp: [string, string, string][] = [['Alpha', 'Ja', ''], ['Bravo', 'Später', 'Erfundener Kommentar'], ['Charlie', 'Urlaub', ''], ['Unbekannt8', 'Ja', '']]
    resp.forEach(([n, st, c], i) => {
      ws.getCell(31 + i, 2).value = n
      ws.getCell(31 + i, 3).value = st
      ws.getCell(31 + i, 4).value = c
    })
  }
  sheet('KW01 Sa', 'Operation Vorbei', '2025-01-04', 'Stratis')
  sheet('KW02 Fr', 'Operation Bald', '2025-01-03', 'Karte')
  sheet('Vorlage 3.2', 'OPERATION NAME EINFÜGEN', '2025-01-10', 'Karte')

  const pre = wb.addWorksheet('Missionsvorplanung')
  pre.getRow(1).values = [null, 'Missionstyp/Idee', 'Zeus/Missionsbauer', 'Wochentag', 'Datum', 'Kommentar', 'Ausrüstung', 'Karte']
  pre.getRow(2).values = ['KW 02', 'Operation Bald', 'Alpha', 'FR', null, null, null, 'Altis']
  pre.getRow(3).values = ['KW 01', 'Operation Vorbei', 'Alpha', 'SA', d('2025-01-04'), null, null, 'Stratis']
  pre.getRow(4).values = ['KW 02 FR', 'Operation Bald', 'Alpha', 'FR', d('2025-01-10'), null, null, 'Altis']
  return wb
}

/** Arbeitsmappe wie nach dem Export: einmal schreiben und wieder lesen */
export async function roundTrip(wb: ExcelJS.Workbook): Promise<ExcelJS.Workbook> {
  const buffer = await wb.xlsx.writeBuffer()
  const out = new ExcelJS.Workbook()
  await out.xlsx.load(buffer as ArrayBuffer)
  return out
}

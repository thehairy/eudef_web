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

  const st = wb.addWorksheet('STTool')
  for (const c of ['B', 'C', 'D']) st.getCell(`${c}8`).value = 'Kern-Infanterie'
  for (const c of ['E', 'F', 'G']) st.getCell(`${c}8`).value = 'Medizin'
  st.getRow(10).values = [ref('\'Liste 2.0\'!A10', 'Name'), 'Extra', 'Gesamtzeit', 'Ausbildungszeit', null, 'Gesamtzeit', 'Ausbildungszeit']
  people.forEach((p, i) => st.getCell(11 + i, 1).value = ref(`'Liste 2.0'!A${11 + i}`, p))
  st.getCell('B11').value = 100
  st.getCell('E11').value = ref('2+0.5', 2.5) // konstante Formel zählt als Eingabe
  st.getCell('B12').value = ref('C12*2', 8) // Formel mit Bezug wird nicht übernommen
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
  ops.getCell('AA11').value = 'Zeus'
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

/** Arbeitsmappe wie nach dem Export: einmal schreiben und wieder lesen */
export async function roundTrip(wb: ExcelJS.Workbook): Promise<ExcelJS.Workbook> {
  const buffer = await wb.xlsx.writeBuffer()
  const out = new ExcelJS.Workbook()
  await out.xlsx.load(buffer as ArrayBuffer)
  return out
}

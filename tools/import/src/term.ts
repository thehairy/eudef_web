/**
 * Gegliederte, farbige Konsolenausgabe für die Import-Befehle. Farben über node:util styleText:
 * ohne Terminal (Umleitung in Datei/Pipe) und mit NO_COLOR bleibt die Ausgabe reiner Text.
 */
import { styleText } from 'node:util'

type Style = Parameters<typeof styleText>[0]

const LABEL = 20

function paint(style: Style, text: string, stream: NodeJS.WriteStream = process.stdout): string {
  return styleText(style, text, { stream })
}

/** Überschrift des Befehls, z. B. „EUDEF-Datenimport · Probelauf“ */
export function title(text: string, sub?: string): void {
  console.log()
  console.log(paint(['bold', 'cyan'], text) + (sub ? paint('dim', ` · ${sub}`) : ''))
}

/** Abschnitt mit Leerzeile davor */
export function section(text: string): void {
  console.log()
  console.log(paint('bold', text))
}

/** Arbeitsschritt, der gleich passiert („Lese …“) */
export function step(text: string): void {
  console.log(paint('dim', `  › ${text}`))
}

function line(mark: string, style: Style, label: string, detail = '', labelStyle?: Style): string {
  const l = label.padEnd(LABEL)
  return `  ${paint(style, mark)} ${labelStyle ? paint(labelStyle, l) : l}${detail ? ` ${detail}` : ''}`
}

export function ok(label: string, detail?: string): void {
  console.log(line('✓', 'green', label, detail))
}

export function warn(label: string, detail?: string): void {
  console.log(line('!', 'yellow', label, detail, 'yellow'))
}

export function fail(label: string, detail?: string): void {
  console.error(paint(['bold', 'red'], `  ✗ ${label}`) + (detail ? ` ${detail}` : ''))
}

/** Eingerückter Hinweis unter einer Zeile */
export function note(text: string): void {
  console.log(paint('yellow', `      ${text}`))
}

/** Zahl hervorgehoben */
export function num(n: number | string): string {
  return paint('bold', String(n))
}

export function dim(text: string): string {
  return paint('dim', text)
}

export function path(p: string): string {
  return paint(['cyan', 'underline'], p)
}

/** Kennzahlen als Raster: Name links, Zahl rechtsbündig, drei Spalten nebeneinander */
export function grid(entries: [string, number | string][]): void {
  if (!entries.length) return
  const key = Math.max(...entries.map(([k]) => k.length))
  const val = Math.max(...entries.map(([, v]) => String(v).length))
  const cols = Math.max(1, Math.min(3, Math.floor(((process.stdout.columns || 100) - 2) / (key + val + 5))))
  for (let i = 0; i < entries.length; i += cols) {
    const cells = entries.slice(i, i + cols).map(([k, v]) => `${k.padEnd(key)} ${paint('bold', String(v).padStart(val))}`)
    console.log(`    ${cells.join(paint('dim', '  │  '))}`)
  }
}

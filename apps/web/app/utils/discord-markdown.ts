/**
 * Kleine Discord-Markdown-Vorschau für den Nachrichten-Editor (06.8 Discord → Nachrichten): Überschriften, Untertext,
 * Zitate, Listen, fett/kursiv/unterstrichen/durchgestrichen, Code, Links, Zeitstempel <t:…> und Erwähnungen.
 * Liefert Bausteine statt HTML, damit nichts ungeprüft ins DOM gelangt.
 */

export interface MdInline {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  code?: boolean
  href?: string
  /** Zeitstempel oder Erwähnung: als Chip zeigen */
  chip?: boolean
}

export interface MdBlock {
  kind: 'h1' | 'h2' | 'h3' | 'p' | 'sub' | 'quote' | 'li'
  inlines: MdInline[]
}

type Flags = Omit<MdInline, 'text'>

const RULES: { re: RegExp, run: (m: RegExpExecArray, f: Flags, ctx: Ctx) => MdInline[] }[] = [
  { re: /`([^`]+)`/y, run: (m, f) => [{ ...f, text: m[1]!, code: true }] },
  { re: /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/y, run: (m, f, c) => inline(m[1]!, { ...f, href: m[2]! }, c) },
  { re: /<t:(-?\d+)(?::([tTdDfFR]))?>/y, run: (m, f, c) => [{ ...f, text: c.time(Number(m[1]) * 1000, m[2] ?? 'f'), chip: true }] },
  { re: /<@&(\d+)>/y, run: (m, f, c) => [{ ...f, text: `@${c.role(m[1]!)}`, chip: true }] },
  { re: /<@!?(\d+)>/y, run: (m, f) => [{ ...f, text: `@${m[1]!.slice(-4)}`, chip: true }] },
  { re: /<#(\d+)>/y, run: (m, f) => [{ ...f, text: `#${m[1]!.slice(-4)}`, chip: true }] },
  { re: /\*\*\*(.+?)\*\*\*/y, run: (m, f, c) => inline(m[1]!, { ...f, bold: true, italic: true }, c) },
  { re: /\*\*(.+?)\*\*/y, run: (m, f, c) => inline(m[1]!, { ...f, bold: true }, c) },
  { re: /__(.+?)__/y, run: (m, f, c) => inline(m[1]!, { ...f, underline: true }, c) },
  { re: /~~(.+?)~~/y, run: (m, f, c) => inline(m[1]!, { ...f, strike: true }, c) },
  { re: /\*([^*\s][^*]*?)\*/y, run: (m, f, c) => inline(m[1]!, { ...f, italic: true }, c) },
  { re: /_([^_\s][^_]*?)_/y, run: (m, f, c) => inline(m[1]!, { ...f, italic: true }, c) },
  { re: /https?:\/\/[^\s<]+[^\s<.,:;"')\]]/y, run: (m, f) => [{ ...f, text: m[0], href: m[0] }] },
]

interface Ctx {
  time: (ms: number, style: string) => string
  role: (id: string) => string
}

function inline(text: string, flags: Flags, ctx: Ctx): MdInline[] {
  const out: MdInline[] = []
  let buf = ''
  let i = 0
  const flush = () => {
    if (buf) out.push({ ...flags, text: buf })
    buf = ''
  }
  outer: while (i < text.length) {
    for (const rule of RULES) {
      rule.re.lastIndex = i
      const m = rule.re.exec(text)
      if (m) {
        flush()
        out.push(...rule.run(m, flags, ctx))
        i += m[0].length
        continue outer
      }
    }
    buf += text[i]
    i++
  }
  flush()
  return out
}

const TZ = 'Europe/Berlin'

/** Zeitstempel wie der Discord-Client in deutscher Sprache */
export function formatDiscordTime(ms: number, style: string, now = Date.now()): string {
  const d = new Date(ms)
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-DE', { timeZone: TZ, ...o }).format(d)
  switch (style) {
    case 't': return f({ hour: '2-digit', minute: '2-digit' })
    case 'T': return f({ hour: '2-digit', minute: '2-digit', second: '2-digit' })
    case 'd': return f({ day: '2-digit', month: '2-digit', year: 'numeric' })
    case 'D': return f({ day: 'numeric', month: 'long', year: 'numeric' })
    case 'F': return f({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    case 'R': {
      const diff = (ms - now) / 1000
      const rtf = new Intl.RelativeTimeFormat('de-DE', { numeric: 'auto' })
      const steps: [number, Intl.RelativeTimeFormatUnit][] = [[60, 'second'], [3600, 'minute'], [86_400, 'hour'], [2_592_000, 'day'], [31_536_000, 'month']]
      for (const [limit, unit] of steps) {
        if (Math.abs(diff) < limit) {
          const div = unit === 'second' ? 1 : unit === 'minute' ? 60 : unit === 'hour' ? 3600 : unit === 'day' ? 86_400 : 2_592_000
          return rtf.format(Math.round(diff / div), unit)
        }
      }
      return rtf.format(Math.round(diff / 31_536_000), 'year')
    }
    default: return f({ day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  }
}

export function parseDiscordMarkdown(text: string, role: (id: string) => string = id => id.slice(-4), now = Date.now()): MdBlock[] {
  const ctx: Ctx = { time: (ms, style) => formatDiscordTime(ms, style, now), role }
  return text.split('\n').map((line): MdBlock => {
    let m: RegExpMatchArray | null
    if ((m = line.match(/^(#{1,3}) (.*)$/))) return { kind: (['h1', 'h2', 'h3'] as const)[m[1]!.length - 1]!, inlines: inline(m[2]!, {}, ctx) }
    if ((m = line.match(/^-# (.*)$/))) return { kind: 'sub', inlines: inline(m[1]!, {}, ctx) }
    if ((m = line.match(/^> ?(.*)$/))) return { kind: 'quote', inlines: inline(m[1]!, {}, ctx) }
    if ((m = line.match(/^\s*[-*] (.*)$/))) return { kind: 'li', inlines: inline(m[1]!, {}, ctx) }
    return { kind: 'p', inlines: inline(line, {}, ctx) }
  })
}

/**
 * Liest JavaScript-Literale (Objekte, Arrays, Strings, Zahlen) aus dem Quelltext der Demo, ohne ihn auszuführen.
 * Unterstützt genau das, was die Demo für ihre Stammdaten nutzt: Schlüssel mit und ohne Anführungszeichen,
 * Strings in '…' und "…", verkettete Strings mit +, Klammern, Kommentare und Komma am Ende.
 */

export class LiteralError extends Error {}

export function parseJsLiteral(source: string, start = 0): { value: unknown, end: number } {
  let i = start

  const fail = (msg: string): never => {
    throw new LiteralError(`${msg} bei Zeichen ${i}: „${source.slice(i, i + 30)}“`)
  }

  const skip = () => {
    for (;;) {
      while (i < source.length && /\s/.test(source[i]!)) i++
      if (source.startsWith('//', i)) {
        while (i < source.length && source[i] !== '\n') i++
        continue
      }
      if (source.startsWith('/*', i)) {
        const close = source.indexOf('*/', i + 2)
        if (close < 0) fail('Kommentar ohne Ende')
        i = close + 2
        continue
      }
      return
    }
  }

  const string = (): string => {
    const quote = source[i]
    i++
    let out = ''
    while (i < source.length && source[i] !== quote) {
      if (source[i] === '\\') {
        const next = source[i + 1]
        if (next === 'n') out += '\n'
        else if (next === 't') out += '\t'
        else if (next === 'u') {
          out += String.fromCharCode(Number.parseInt(source.slice(i + 2, i + 6), 16))
          i += 4
        }
        else out += next
        i += 2
        continue
      }
      out += source[i]
      i++
    }
    if (source[i] !== quote) fail('String ohne Ende')
    i++
    return out
  }

  const key = (): string => {
    skip()
    const ch = source[i]
    if (ch === '\'' || ch === '"') return string()
    const m = /^[\p{L}_$][\p{L}\p{N}_$]*|^\d+/u.exec(source.slice(i))
    if (!m) fail('Schlüssel erwartet')
    i += m![0].length
    return m![0]
  }

  const value = (): unknown => {
    skip()
    const ch = source[i]
    let result: unknown
    if (ch === '{') {
      i++
      const obj: Record<string, unknown> = {}
      for (;;) {
        skip()
        if (source[i] === '}') {
          i++
          break
        }
        const k = key()
        skip()
        if (source[i] !== ':') fail('„:“ erwartet')
        i++
        obj[k] = value()
        skip()
        if (source[i] === ',') i++
        else if (source[i] !== '}') fail('„,“ oder „}“ erwartet')
      }
      result = obj
    }
    else if (ch === '[') {
      i++
      const arr: unknown[] = []
      for (;;) {
        skip()
        if (source[i] === ']') {
          i++
          break
        }
        arr.push(value())
        skip()
        if (source[i] === ',') i++
        else if (source[i] !== ']') fail('„,“ oder „]“ erwartet')
      }
      result = arr
    }
    else if (ch === '(') {
      i++
      result = value()
      skip()
      if (source[i] !== ')') fail('„)“ erwartet')
      i++
    }
    else if (ch === '\'' || ch === '"') {
      result = string()
    }
    else {
      const m = /^-?\d+(\.\d+)?(e[+-]?\d+)?|^true\b|^false\b|^null\b/.exec(source.slice(i))
      if (!m) fail('Wert erwartet')
      i += m![0].length
      result = m![0] === 'true' ? true : m![0] === 'false' ? false : m![0] === 'null' ? null : Number(m![0])
    }
    // String-Verkettung: 'a' + 'b'
    skip()
    while (typeof result === 'string' && source[i] === '+') {
      i++
      const next = value()
      if (typeof next !== 'string') fail('Nur Strings können verkettet werden')
      result += next as string
      skip()
    }
    return result
  }

  const v = value()
  return { value: v, end: i }
}

/** Literal direkt hinter einer Fundstelle lesen, z. B. `var RT = ` oder `laufbahnen: ` */
export function literalAfter(source: string, marker: string | RegExp): unknown {
  let at: number
  if (typeof marker === 'string') {
    const idx = source.indexOf(marker)
    if (idx < 0) throw new LiteralError(`„${marker}“ nicht gefunden`)
    at = idx + marker.length
  }
  else {
    const m = marker.exec(source)
    if (!m) throw new LiteralError(`${marker} nicht gefunden`)
    at = m.index + m[0].length
  }
  return parseJsLiteral(source, at).value
}

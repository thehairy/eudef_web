/**
 * Kurzbeschreibung des Geräts aus dem User-Agent für Sitzungen und Anmelde-Protokoll,
 * z. B. „Firefox · Windows“. Bewusst grob: genug zum Wiedererkennen, kein Fingerabdruck.
 */
export function describeDevice(userAgent: string | null | undefined): string {
  const ua = userAgent ?? ''
  if (!ua.trim()) return 'Unbekanntes Gerät'
  return `${browserOf(ua)} · ${systemOf(ua)}`
}

function browserOf(ua: string): string {
  // Reihenfolge zählt: Edge und Opera geben sich auch als Chrome aus, Chrome auch als Safari.
  if (/Edg(e|A|iOS)?\//.test(ua)) return 'Edge'
  if (/OPR\/|Opera/.test(ua)) return 'Opera'
  if (/Firefox\/|FxiOS\//.test(ua)) return 'Firefox'
  if (/SamsungBrowser\//.test(ua)) return 'Samsung Internet'
  if (/Chrome\/|CriOS\/|Chromium\//.test(ua)) return 'Chrome'
  if (/Safari\//.test(ua) && /Version\//.test(ua)) return 'Safari'
  return 'Browser'
}

function systemOf(ua: string): string {
  if (/iPhone|iPod/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua)) return 'iPad'
  if (/Android/.test(ua)) return 'Android'
  if (/Windows/.test(ua)) return 'Windows'
  if (/Mac OS X|Macintosh/.test(ua)) return 'macOS'
  if (/CrOS/.test(ua)) return 'ChromeOS'
  if (/Linux/.test(ua)) return 'Linux'
  return 'unbekanntes System'
}

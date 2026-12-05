/**
 * JSON als Datei herunterladen (DSGVO-Auskunft); true, wenn der Browser den Download angenommen hat.
 * Als data:-Adresse wie der Preset-Download (05.1): Mit Blob-Adressen verlor Chromium den Dateinamen.
 */
export function downloadJson(filename: string, data: unknown): boolean {
  try {
    const a = document.createElement('a')
    a.href = `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(data, null, 2))}`
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    return true
  }
  catch {
    return false
  }
}

/**
 * Dateiname nur aus ASCII: Chromium verwirft sonst den vorgeschlagenen Namen und speichert „download“.
 * Umlaute werden umschrieben (ä → ae, ß → ss), sonstige Akzente entfernt, verbotene Zeichen zu „_“.
 */
export function safeFileName(s: string): string {
  const map: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' }
  return s.replace(/[äöüÄÖÜß]/g, c => map[c]!)
    .normalize('NFKD').replace(/[\u0300-\u036F]/g, '')
    .replace(/[^\x20-\x7E]+/g, '_')
    .replace(/[\\/:*?"<>|]+/g, '_')
}

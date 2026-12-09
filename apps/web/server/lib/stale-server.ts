/**
 * Plesk-Git (netcup) tauscht die Dateien des Pakets im laufenden Betrieb. Bis Passenger den Prozess neu startet,
 * läuft der alte Kern (nitro.mjs) weiter, während Routen-Teile schon aus dem neuen Paket nachgeladen werden. Deren
 * Importe zeigen dann auf falsche Funktionen des alten Kerns: zufällige 500er, auch für Gäste auf der Startseite.
 * Erkennung: Datei VERSION (Pfad aus app.cjs) ≠ Stand beim Start (EUDEF_BUILD). Dann einmal tmp/restart.txt
 * anfassen, damit Passenger sofort neu startet, statt auf die Bereitstellungsaktion zu warten.
 */
import { mkdir, readFile, utimes, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

let restartAsked = false

/** Liegt auf der Platte schon ein anderer Stand als der, mit dem dieser Prozess startete? Ohne VERSION: nein. */
export async function serverIsStale(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  const file = env.EUDEF_VERSION_FILE
  const running = env.EUDEF_BUILD?.trim()
  if (!file || !running) return false
  try {
    const onDisk = (await readFile(file, 'utf8')).trim()
    return !!onDisk && onDisk !== running
  }
  catch {
    return false
  }
}

/** Passenger um einen Neustart bitten (einmal je Prozess); scheitert still, die Bereitstellungsaktion bleibt */
export async function requestRestart(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  if (restartAsked || !env.EUDEF_VERSION_FILE) return false
  restartAsked = true
  const dir = join(dirname(env.EUDEF_VERSION_FILE), 'tmp')
  const file = join(dir, 'restart.txt')
  try {
    await mkdir(dir, { recursive: true })
    const now = new Date()
    await utimes(file, now, now).catch(() => writeFile(file, ''))
    console.warn('[deploy] Neues Paket liegt bereit, Prozess läuft noch mit dem alten: Neustart angefordert')
    return true
  }
  catch (e) {
    console.warn(`[deploy] Neustart nicht angefordert: ${(e as Error).message}`)
    return false
  }
}

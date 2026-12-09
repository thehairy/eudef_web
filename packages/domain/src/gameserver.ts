/*
 * Arma-3-Gameserver (Wunsch thehairy 09.12.2026): mehrere Server unter Verbindungen › Gameserver, je Mission einer.
 * Auf der Missionsseite sehen Mitglieder Adresse, Port und Passwort samt „Verbinden“, sobald der Server offen ist:
 * ab einer Stunde vor Beginn (wie der Knopf „Server offen“) bis die Mission abgeschlossen ist.
 * Im Serverstatus heißt jeder Server `gs:<id>`.
 */
import { type ClosableMission, missionClosed } from './missions/settings.ts'

/** Arma 3 in Steam */
export const ARMA3_APP_ID = 107410
/** Zugangsdaten sichtbar ab so lange vor Beginn (gleich wie „Server offen“ für Discord) */
export const GAMESERVER_OPEN_LEAD_MS = 3_600_000
export const DEFAULT_GAME_PORT = 2302

const PREFIX = 'gs:'

/** Schlüssel eines Servers im Serverstatus */
export function gameserverKey(id: number): string {
  return `${PREFIX}${id}`
}

/** Server-ID aus einem Status-Schlüssel; null bei anderen Diensten */
export function gameserverIdOf(key: string): number | null {
  if (!key.startsWith(PREFIX)) return null
  const id = Number(key.slice(PREFIX.length))
  return Number.isInteger(id) && id > 0 ? id : null
}

export function isGameserverKey(key: string): boolean {
  return gameserverIdOf(key) !== null
}

/** Steam-Abfrageport: eigener Eintrag, sonst Spielport + 1 */
export function gameserverQueryPort(s: { gamePort: number, queryPort: number | null }): number {
  return s.queryPort ?? s.gamePort + 1
}

/**
 * Link, der Arma 3 über Steam mit Server, Port und Passwort startet. Ob Steam bzw. der Arma-3-Launcher die Angaben
 * durchreicht, hängt vom Rechner ab; die Missionsseite zeigt die Werte deshalb immer auch zum Kopieren.
 */
export function armaConnectUrl(s: { host: string, gamePort: number, password?: string | null }): string {
  const args = [`-connect=${s.host}`, `-port=${s.gamePort}`]
  if (s.password) args.push(`-password=${s.password}`)
  return `steam://run/${ARMA3_APP_ID}//${args.map(encodeURIComponent).join('%20')}`
}

/** Ab wann der Server einer Mission als offen gilt */
export function gameserverOpenFrom(startsAt: Date): Date {
  return new Date(startsAt.getTime() - GAMESERVER_OPEN_LEAD_MS)
}

/**
 * Ist der Server für diese Mission offen? Veröffentlicht, ab einer Stunde vor Beginn und bis die Mission abgeschlossen
 * ist (auch bei Überziehung). Der Serverstatus entscheidet nicht mit: Scheitert die Steam-Abfrage nur vom Webhosting
 * aus, sollen die Zugangsdaten trotzdem erscheinen; den Zustand zeigt die Seite daneben.
 */
export function gameserverOpen(m: ClosableMission, now: Date): boolean {
  if (m.status !== 'published') return false
  return now.getTime() >= gameserverOpenFrom(m.startsAt).getTime() && !missionClosed(m, now)
}

/** Server einer Mission: eigene Wahl, sonst der Standard-Server; ausgeblendete nur, wenn die Mission ihn ausdrücklich hat */
export function missionGameserver<T extends { id: number, isDefault: boolean, disabled: boolean }>(servers: readonly T[], chosenId: number | null): T | null {
  if (chosenId !== null) {
    const own = servers.find(x => x.id === chosenId)
    if (own) return own
  }
  return servers.find(x => x.isDefault && !x.disabled) ?? null
}

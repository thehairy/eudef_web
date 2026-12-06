/**
 * Geheimnisse (Bot-Token, Client-Secret, TeamSpeak-Passwort), die über das Adminpanel in die Datenbank kommen,
 * werden mit AES-256-GCM verschlüsselt gespeichert. Der Schlüssel steht NICHT in der Datenbank, sondern in der
 * Umgebung (NUXT_SECRET_KEY): Wer nur einen DB-Dump hat, kann die Geheimnisse nicht lesen.
 *
 * Schlüssel: beliebige Zeichenkette mit mindestens 32 Zeichen (z. B. `openssl rand -base64 48`); daraus wird per
 * SHA-256 der 256-Bit-Schlüssel. Wird der Schlüssel geändert, lassen sich gespeicherte Geheimnisse nicht mehr lesen
 * und müssen im Adminpanel neu eingegeben werden.
 *
 * Format: `v1:` + base64(IV 12 Byte | Auth-Tag 16 Byte | Geheimtext).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

const PREFIX = 'v1:'
export const MIN_KEY_LENGTH = 32

export class SecretKeyError extends Error {}

function keyFrom(secretKey: string): Buffer {
  if (secretKey.length < MIN_KEY_LENGTH) {
    throw new SecretKeyError(`NUXT_SECRET_KEY fehlt oder ist kürzer als ${MIN_KEY_LENGTH} Zeichen – Geheimnisse lassen sich ohne ihn nicht speichern.`)
  }
  return createHash('sha256').update(secretKey, 'utf8').digest()
}

export function hasSecretKey(secretKey: string): boolean {
  return secretKey.length >= MIN_KEY_LENGTH
}

export function encryptSecret(secretKey: string, plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFrom(secretKey), iv)
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')
}

/** Entschlüsseln; wirft SecretKeyError bei fehlendem oder falschem Schlüssel bzw. beschädigtem Wert */
export function decryptSecret(secretKey: string, box: string): string {
  if (!box.startsWith(PREFIX)) throw new SecretKeyError('Unbekanntes Format des gespeicherten Geheimnisses.')
  const raw = Buffer.from(box.slice(PREFIX.length), 'base64')
  if (raw.length < 28) throw new SecretKeyError('Gespeichertes Geheimnis ist beschädigt.')
  const decipher = createDecipheriv('aes-256-gcm', keyFrom(secretKey), raw.subarray(0, 12))
  decipher.setAuthTag(raw.subarray(12, 28))
  try {
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')
  }
  catch {
    throw new SecretKeyError('Gespeichertes Geheimnis lässt sich nicht entschlüsseln – wurde NUXT_SECRET_KEY geändert? Bitte neu eingeben.')
  }
}

/** Entschlüsseln ohne Ausnahme: '' bei fehlendem Wert oder Fehler (Fehler wird geloggt) */
export function tryDecryptSecret(secretKey: string, box: string | null | undefined, label: string): string {
  if (!box) return ''
  try {
    return decryptSecret(secretKey, box)
  }
  catch (e) {
    console.error(`[secret-box] ${label}: ${(e as Error).message}`)
    return ''
  }
}

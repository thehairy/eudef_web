import { describe, expect, it } from 'vitest'
import { type AccessFacts, accessHome, canOpenPortalPath, resolveAccess, safeRedirectPath } from '../src/access.ts'
import { describeDevice } from '../src/device.ts'

const none: AccessFacts = { member: null, pendingMatch: false, openClaim: false, profileCreated: false, unlocked: false }

describe('Zugang nach dem Discord-Login', () => {
  it('ohne Akte, Anfrage und Profil: erste Anmeldung „Keine Akte“ (ZK-04)', () => {
    expect(resolveAccess(none)).toBe('new')
    expect(accessHome('new')).toBe('/login')
  })

  it('von der Verwaltung eingetragene, unbestätigte Discord-ID: „Bist du das?“ (ZK-02)', () => {
    expect(resolveAccess({ ...none, pendingMatch: true, profileCreated: true })).toBe('confirm')
  })

  it('angefragte Zuordnung: Profil nicht freigeschaltet mit Hinweis (ZK-06)', () => {
    expect(resolveAccess({ ...none, openClaim: true, profileCreated: true })).toBe('claim_pending')
    expect(accessHome('claim_pending')).toBe('/portal/freischaltung')
  })

  it('angelegtes Profil ohne Akte bleibt nicht freigeschaltet, auch mit Mitglieder-Rolle (ZK-09)', () => {
    expect(resolveAccess({ ...none, profileCreated: true, unlocked: true })).toBe('guest')
  })

  it('bestätigte Akte ohne Mitglieder-Rolle: nicht freigeschaltet', () => {
    expect(resolveAccess({ ...none, member: { dischargedOn: null } })).toBe('locked')
  })

  it('bestätigte Akte mit Mitglieder-Rolle: Portal', () => {
    expect(resolveAccess({ ...none, member: { dischargedOn: null }, unlocked: true })).toBe('member')
  })

  it('Entlassung sperrt sofort, auch mit Mitglieder-Rolle (ZK-12)', () => {
    expect(resolveAccess({ ...none, member: { dischargedOn: '2026-11-30' }, unlocked: true })).toBe('discharged')
    expect(accessHome('discharged')).toBe('/portal/gesperrt')
  })
})

describe('Erreichbare Portalseiten', () => {
  it('Mitglieder: alles außer Sperr- und Freischaltungsseite', () => {
    expect(canOpenPortalPath('member', '/portal')).toBe(true)
    expect(canOpenPortalPath('member', '/portal/konto')).toBe(true)
    // Schrägstriche am Ende zählen nicht, auch viele (ohne Regex, CodeQL js/polynomial-redos)
    expect(canOpenPortalPath('discharged', '/portal/konto///')).toBe(true)
    expect(canOpenPortalPath('member', `/portal/gesperrt${'/'.repeat(50_000)}`)).toBe(false)
    expect(canOpenPortalPath('guest', '/portal/freischaltung/')).toBe(true)
    expect(canOpenPortalPath('member', '/portal/gesperrt')).toBe(false)
    expect(canOpenPortalPath('member', '/portal/freischaltung/')).toBe(false)
  })

  it('Entlassene: Sperrseite und Kontoseite („Meine Daten & Löschung“, ZK-13), sonst nichts', () => {
    expect(canOpenPortalPath('discharged', '/portal/gesperrt')).toBe(true)
    expect(canOpenPortalPath('discharged', '/portal/konto')).toBe(true)
    expect(canOpenPortalPath('discharged', '/portal')).toBe(false)
    expect(canOpenPortalPath('discharged', '/portal/mitglieder')).toBe(false)
  })

  it('Nicht freigeschaltet: nur das Profil', () => {
    for (const s of ['locked', 'guest', 'claim_pending'] as const) {
      expect(canOpenPortalPath(s, '/portal/freischaltung')).toBe(true)
      expect(canOpenPortalPath(s, '/portal')).toBe(false)
      expect(canOpenPortalPath(s, '/portal/konto')).toBe(false)
    }
  })

  it('Erstanmeldung: kein Portal', () => {
    expect(canOpenPortalPath('new', '/portal/freischaltung')).toBe(false)
    expect(canOpenPortalPath('confirm', '/portal')).toBe(false)
  })
})

describe('Rücksprung nach dem Login', () => {
  it('nimmt nur Pfade dieser Seite', () => {
    expect(safeRedirectPath('/portal/missionen?x=1')).toBe('/portal/missionen?x=1')
    expect(safeRedirectPath('https://evil.example/')).toBe('/portal')
    expect(safeRedirectPath('//evil.example/')).toBe('/portal')
    expect(safeRedirectPath('/\\evil.example')).toBe('/portal')
    expect(safeRedirectPath('/a\r\nSet-Cookie: x')).toBe('/portal')
    expect(safeRedirectPath(undefined)).toBe('/portal')
    expect(safeRedirectPath(['/portal/konto'])).toBe('/portal')
  })
})

describe('Gerät aus dem User-Agent', () => {
  it('erkennt die gängigen Browser und Systeme', () => {
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe('Firefox · Windows')
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0')).toBe('Edge · Windows')
    expect(describeDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15')).toBe('Safari · macOS')
    expect(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')).toBe('Safari · iPhone')
    expect(describeDevice('Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36')).toBe('Chrome · Android')
    expect(describeDevice('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36')).toBe('Chrome · Linux')
  })

  it('ohne User-Agent: „Unbekanntes Gerät“', () => {
    expect(describeDevice('')).toBe('Unbekanntes Gerät')
    expect(describeDevice(undefined)).toBe('Unbekanntes Gerät')
  })
})

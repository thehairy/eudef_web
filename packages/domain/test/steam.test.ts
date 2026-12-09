import { describe, expect, it } from 'vitest'
import {
  checkAuthenticationBody, checkSteamReturn, isSteamId64, isValidAssertion, openIdParams, STEAM_OPENID_ENDPOINT,
  steamIdFromClaimedId, steamLoginUrl,
} from '../src/steam.ts'

/* Erfundene SteamID64 (gültige Form, kein echtes Konto bekannt) */
const ID = '76561190000000042'
const RETURN_TO = 'https://portal.example/auth/steam/callback?state=abc'

function positive(over: Record<string, string> = {}): Record<string, string> {
  return {
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'id_res',
    'openid.op_endpoint': STEAM_OPENID_ENDPOINT,
    'openid.claimed_id': `https://steamcommunity.com/openid/id/${ID}`,
    'openid.identity': `https://steamcommunity.com/openid/id/${ID}`,
    'openid.return_to': RETURN_TO,
    'openid.response_nonce': '2026-12-09T22:00:00Zabc',
    'openid.assoc_handle': '1234567890',
    'openid.signed': 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
    'openid.sig': 'c2lnbmF0dXI=',
    ...over,
  }
}

describe('Steam-Verknüpfung › SteamID64', () => {
  it('nur 17 Ziffern mit 7656 vorne', () => {
    expect(isSteamId64(ID)).toBe(true)
    expect(isSteamId64('7656119000000004')).toBe(false)
    expect(isSteamId64('86561190000000042')).toBe(false)
    expect(isSteamId64(7656119)).toBe(false)
    expect(isSteamId64('_SP_PLAYER_')).toBe(false)
  })
  it('liest die ID nur aus der Steam-Adresse', () => {
    expect(steamIdFromClaimedId(`https://steamcommunity.com/openid/id/${ID}`)).toBe(ID)
    expect(steamIdFromClaimedId(`http://steamcommunity.com/openid/id/${ID}`)).toBeNull()
    expect(steamIdFromClaimedId(`https://evil.example/openid/id/${ID}`)).toBeNull()
    expect(steamIdFromClaimedId(`https://steamcommunity.com/openid/id/${ID}/x`)).toBeNull()
  })
})

describe('Steam-Verknüpfung › Anmeldung', () => {
  it('schickt OpenID 2.0 mit identifier_select, Rücksprung und Realm', () => {
    const u = new URL(steamLoginUrl({ returnTo: RETURN_TO, realm: 'https://portal.example' }))
    expect(`${u.origin}${u.pathname}`).toBe(STEAM_OPENID_ENDPOINT)
    expect(u.searchParams.get('openid.mode')).toBe('checkid_setup')
    expect(u.searchParams.get('openid.return_to')).toBe(RETURN_TO)
    expect(u.searchParams.get('openid.realm')).toBe('https://portal.example')
    expect(u.searchParams.get('openid.claimed_id')).toBe('http://specs.openid.net/auth/2.0/identifier_select')
  })
  it('nimmt nur openid.*-Texte aus der Rückkehr', () => {
    expect(openIdParams({ 'state': 'abc', 'openid.mode': 'id_res', 'openid.sig': ['a', 'b'] })).toEqual({ 'openid.mode': 'id_res' })
  })
})

describe('Steam-Verknüpfung › Rückkehr prüfen', () => {
  it('positive Antwort mit allen signierten Feldern', () => {
    expect(checkSteamReturn(positive(), { expectedReturnTo: RETURN_TO })).toEqual({ ok: true, steamId: ID })
  })
  it('Abbruch bei Steam', () => {
    expect(checkSteamReturn({ 'openid.mode': 'cancel' }, { expectedReturnTo: RETURN_TO })).toEqual({ ok: false, reason: 'cancelled' })
  })
  it('lehnt fremden Anbieter, falschen Rücksprung und fehlende Signatur ab', () => {
    const bad = (over: Record<string, string>) => checkSteamReturn(positive(over), { expectedReturnTo: RETURN_TO })
    expect(bad({ 'openid.op_endpoint': 'https://evil.example/openid/login' }).ok).toBe(false)
    expect(bad({ 'openid.return_to': 'https://evil.example/auth/steam/callback?state=abc' }).ok).toBe(false)
    expect(bad({ 'openid.return_to': 'https://portal.example/auth/steam/callback?state=xyz' }).ok).toBe(false)
    expect(bad({ 'openid.signed': 'op_endpoint,return_to' }).ok).toBe(false)
    expect(bad({ 'openid.sig': '' }).ok).toBe(false)
    expect(bad({ 'openid.identity': 'https://steamcommunity.com/openid/id/76561190000000043' }).ok).toBe(false)
    expect(bad({ 'openid.mode': 'setup_needed' }).ok).toBe(false)
  })
  it('Attrappe der Testumgebung: anderer Anbieter, wenn so eingestellt', () => {
    const endpoint = 'http://127.0.0.1:4010/steam/openid/login'
    expect(checkSteamReturn(positive({ 'openid.op_endpoint': endpoint }), { endpoint, expectedReturnTo: RETURN_TO }).ok).toBe(true)
  })
})

describe('Steam-Verknüpfung › Bestätigung durch Steam', () => {
  it('schickt dieselben Werte mit check_authentication', () => {
    const body = checkAuthenticationBody(positive())
    expect(body.get('openid.mode')).toBe('check_authentication')
    expect(body.get('openid.sig')).toBe('c2lnbmF0dXI=')
    expect(body.get('openid.claimed_id')).toBe(`https://steamcommunity.com/openid/id/${ID}`)
  })
  it('gültig nur mit is_valid:true', () => {
    expect(isValidAssertion('ns:http://specs.openid.net/auth/2.0\nis_valid:true\n')).toBe(true)
    expect(isValidAssertion('ns:http://specs.openid.net/auth/2.0\r\nis_valid:true\r\n')).toBe(true)
    expect(isValidAssertion('ns:http://specs.openid.net/auth/2.0\nis_valid:false\n')).toBe(false)
    expect(isValidAssertion('')).toBe(false)
  })
})

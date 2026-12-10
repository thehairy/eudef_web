/**
 * Steam-Verknüpfung gegen MySQL: Verknüpfen, gleiche SteamID erneut, anderes Konto ersetzt das alte, eine SteamID nur
 * für ein Mitglied, Lösen, Bestätigung bei Steam (check_authentication) mit Attrappe. Ohne DATABASE_URL übersprungen.
 * Nur erfundene Namen und SteamIDs mit Lauf-Präfix.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, schema as s } from '@eudef/db'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { confirmWithSteam, linkSteam, mySteam, type SteamFetch, unlinkSteam } from '../../server/lib/steam-link.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Steam-Verknüpfung gegen MySQL', { timeout: 30_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 2 })
  const tag = `st${Date.now().toString(36)}`
  // Erfundene SteamID64 je Lauf (gültige Form), damit parallele Läufe sich nicht stören
  const base = 76561190000000000n + BigInt(Date.now() % 1_000_000_000) * 10n
  const sid = (n: number) => String(base + BigInt(n))
  const ids: number[] = []
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId

  beforeAll(async () => {
    for (const n of ['Muster', 'Probe']) ids.push(await insertId(db.insert(s.member).values({ callsign: `${tag} ${n}` })))
  })
  afterAll(async () => {
    await db.delete(s.auditLog).where(and(eq(s.auditLog.entity, 'member'), inArray(s.auditLog.entityId, ids.map(String))))
    await db.delete(s.member).where(inArray(s.member.id, ids))
    await pool.end()
  })

  const expectError = async (p: Promise<unknown>, status: number) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
  }

  it('verknüpft, erkennt dieselbe SteamID und ersetzt bei anderem Konto', async () => {
    const [a] = ids as [number]
    expect(await mySteam(db, a)).toBeNull()
    expect(await linkSteam(db, a, sid(1))).toEqual({ changed: true, replaced: null })
    expect((await mySteam(db, a))?.steamId).toBe(sid(1))
    expect(await linkSteam(db, a, sid(1))).toEqual({ changed: false, replaced: null })
    expect(await linkSteam(db, a, sid(2))).toEqual({ changed: true, replaced: sid(1) })
    expect((await mySteam(db, a))?.steamId).toBe(sid(2))
    const log = await db.select({ action: s.auditLog.action, data: s.auditLog.data }).from(s.auditLog)
      .where(and(eq(s.auditLog.entity, 'member'), eq(s.auditLog.entityId, String(a))))
    expect(log.map(l => l.action)).toEqual(['steam.link', 'steam.relink'])
    expect(log[1]!.data).toEqual({ steamId: sid(2), previous: sid(1) })
  })

  it('eine SteamID gehört nur einem Mitglied; ungültige IDs werden abgelehnt', async () => {
    const [a, b] = ids as [number, number]
    await expectError(linkSteam(db, b, sid(2)), 409)
    expect(await mySteam(db, b)).toBeNull()
    await expectError(linkSteam(db, b, '12345'), 400)
    expect((await mySteam(db, a))?.steamId).toBe(sid(2))
  })

  it('Lösen entfernt die Verknüpfung, danach ist die SteamID wieder frei', async () => {
    const [a, b] = ids as [number, number]
    expect(await unlinkSteam(db, a, a)).toEqual({ removed: true })
    expect(await unlinkSteam(db, a, a)).toEqual({ removed: false })
    expect(await mySteam(db, a)).toBeNull()
    expect((await linkSteam(db, b, sid(2))).changed).toBe(true)
  })

  it('Bestätigung bei Steam: nur is_valid:true zählt, Fehler der Gegenstelle werfen', async () => {
    const seen: string[] = []
    const answer = (status: number, text: string): SteamFetch => async (_url, init) => {
      seen.push(init.body.get('openid.mode') ?? '')
      return { ok: status === 200, status, text: async () => text }
    }
    const params = { 'openid.mode': 'id_res', 'openid.sig': 'x' }
    expect(await confirmWithSteam(params, 'https://steam.example/openid/login', answer(200, 'ns:x\nis_valid:true\n'))).toBe(true)
    expect(await confirmWithSteam(params, 'https://steam.example/openid/login', answer(200, 'ns:x\nis_valid:false\n'))).toBe(false)
    await expect(confirmWithSteam(params, 'https://steam.example/openid/login', answer(503, ''))).rejects.toThrow('503')
    expect(seen).toEqual(['check_authentication', 'check_authentication', 'check_authentication'])
  })
})

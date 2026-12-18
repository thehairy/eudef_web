/**
 * Rechte an den API-Routen (RE-03, RE-15, RE-16 und weitere): Jede Route einer Verwaltungsfunktion prüft ihr Recht
 * mit `requirePermission`, bevor sie etwas liest oder schreibt. Liest die Routendateien, braucht keine Datenbank.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const API = join(import.meta.dirname, '../../server/api')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? files(p) : [p]
  })
}
const routes = files(API).map(p => ({ path: relative(API, p).replaceAll('\\', '/'), src: readFileSync(p, 'utf8') }))
const guarded = (key: string) => routes.filter(r => r.src.includes(`requirePermission(event, '${key}')`)).map(r => r.path).sort()

describe('Rechte an den API-Routen', () => {
  it.each([
    ['slots.own', 'own/'],
    ['slots.templates', 'admin/slots/'],
    ['slots.templates', 'admin/roles/'],
    ['slots.templates', 'admin/briefing-templates/'],
    ['catalog.edit', 'admin/catalog/'],
    ['modset.edit', 'admin/modset/'],
    ['changelog.edit', 'admin/changelog/'],
    ['notify.send', 'admin/notifications/'],
    ['ranks.edit', 'admin/ranks/'],
    ['sanctions.rules', 'admin/sanctions/'],
    ['teamspeak.manage', 'admin/teamspeak/'],
    ['aar.questions', 'admin/aar-questions/'],
    ['aar.questions', 'admin/aar-credit/'],
  ])('%s schützt jede Route unter %s (RE-03, RE-15, RE-16, RE-18, RE-29)', (key, prefix) => {
    const under = routes.filter(r => r.path.startsWith(prefix)).map(r => r.path).sort()
    expect(under.length).toBeGreaterThan(0)
    expect(guarded(key).filter(p => p.startsWith(prefix))).toEqual(under)
  })

  it.each([
    ['promo.direct', ['members/[id]/rank.post.ts', 'promotions/plans/[id]/withdraw.post.ts', 'promotions/plans/[id]/pronounce.post.ts']],
    ['promo.approve', ['promotions/requests/[id]/decide.post.ts']],
    ['person.recordsEdit', ['members/[id]/records/[recordId].patch.ts', 'members/[id]/records/[recordId].delete.ts']],
    ['person.records', ['members/[id]/reinstate.post.ts']],
    ['person.sanction', ['members/[id]/sanction-reset.post.ts']],
    ['person.sanctions', ['members/[id]/matrix/[recordId]/revoke.post.ts', 'members/[id]/matrix/[recordId]/message.get.ts']],
  ])('%s schützt die Routen der Beförderungen und Sanktionen (RE-09, RE-11, RE-26 bis RE-28, RE-34)', (key, paths) => {
    for (const p of paths) expect(guarded(key), p).toContain(p)
  })

  it('03.3 Beförderungen: Lesen mit Übersicht, Ränge ändern oder Freigabe; Entscheiden nur mit Übersicht oder Ränge ändern', () => {
    const get = routes.find(r => r.path === 'promotions/overview/index.get.ts')!
    const post = routes.find(r => r.path === 'promotions/overview/[id].post.ts')!
    expect(get.src).toContain(`requireAnyPermission(event, ['promo.review', 'promo.direct', 'promo.approve'])`)
    expect(post.src).toContain(`requireAnyPermission(event, ['promo.review', 'promo.direct'])`)
    expect(post.src.indexOf('requireAnyPermission(')).toBeLessThan(post.src.indexOf('readValidatedBody('))
  })

  it('WUN-82: je Verbindung ein eigenes Recht für die ganze Seite samt Zugangsdaten', () => {
    for (const [key, prefix] of [['discord.manage', 'admin/discord/'], ['gameserver.manage', 'admin/gameservers/']] as const) {
      const under = routes.filter(r => r.path.startsWith(prefix)).map(r => r.path).sort()
      expect(under.length).toBeGreaterThanOrEqual(4)
      expect(guarded(key).filter(p => p.startsWith(prefix))).toEqual(under)
    }
    for (const r of routes.filter(r => /^admin\/(discord|gameservers|teamspeak|skilltree)\//.test(r.path))) {
      expect(r.src, r.path).not.toContain('requireSuperuser(')
      expect(r.src, r.path).not.toContain('isSuperuser) throw')
      const body = r.src.indexOf('readValidatedBody(')
      const guard = Math.max(r.src.indexOf('requirePermission('), r.src.indexOf('requireAnyPermission('))
      expect(guard, r.path).toBeGreaterThanOrEqual(0)
      if (body >= 0) expect(guard, r.path).toBeLessThan(body)
    }
    // Einrichten und Testen nur mit „Skilltree verwalten“, Verknüpfungen auch mit „Meilensteine vergeben“
    for (const f of ['settings.post.ts', 'test.post.ts', 'report-test.post.ts']) expect(guarded('skilltree.manage'), f).toContain(`admin/skilltree/${f}`)
    const links = routes.filter(r => r.path.startsWith('admin/skilltree/links/'))
    for (const r of links) expect(r.src, r.path).toContain(`requireAnyPermission(event, ['skilltree.manage', 'training.milestones'])`)
  })

  it('Arsenal: Lesen mit ansehen oder bearbeiten, Schreiben mit bearbeiten, Einrichten, Einstellungen, Import und Umstellung nur Superuser', () => {
    const under = routes.filter(r => r.path.startsWith('admin/arsenal/'))
    expect(under.length).toBeGreaterThanOrEqual(20)
    const superOnly = ['setup.post.ts', 'settings.patch.ts', 'import.post.ts', 'migrate.post.ts', 'structure.patch.ts', 'legacy-drop.post.ts', 'script-import.post.ts']
    for (const r of under) {
      const file = r.path.slice('admin/arsenal/'.length)
      if (superOnly.includes(file)) expect(r.src, r.path).toContain('await requireSuperuser(event)')
      else if (r.path.endsWith('.get.ts')) expect(r.src, r.path).toContain(`requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])`)
      else expect(r.src, r.path).toContain(`requirePermission(event, 'arsenal.edit')`)
      const body = r.src.indexOf('readValidatedBody(')
      const guard = Math.max(r.src.indexOf('requireSuperuser('), r.src.indexOf('requirePermission('), r.src.indexOf('requireAnyPermission('))
      if (body >= 0) expect(guard, r.path).toBeLessThan(body)
    }
  })

  it('Shop › Credits (Regeln, Konten, manuelle Buchung, Abrechnen) nur für Superuser; eigener Kontoauszug nur angemeldet', () => {
    const under = routes.filter(r => r.path.startsWith('admin/credits/'))
    expect(under.length).toBeGreaterThanOrEqual(5)
    for (const r of under) {
      expect(r.src, r.path).toContain('await requireSuperuser(event)')
      const body = r.src.indexOf('readValidatedBody(')
      if (body >= 0) expect(r.src.indexOf('requireSuperuser('), r.path).toBeLessThan(body)
    }
    const own = routes.filter(r => r.path.startsWith('credits/'))
    expect(own.length).toBeGreaterThanOrEqual(2)
    for (const r of own) expect(r.src, r.path).toContain('await requireMember(event)')
  })

  it('06.9 Wünsche (alle Einreichungen lesen, bearbeiten, löschen) nur für Superuser', () => {
    const under = routes.filter(r => r.path.startsWith('admin/wishes/'))
    expect(under.length).toBeGreaterThanOrEqual(4)
    for (const r of under) {
      expect(r.src, r.path).toContain('await requireSuperuser(event)')
      const body = r.src.indexOf('readValidatedBody(')
      if (body >= 0) expect(r.src.indexOf('requireSuperuser('), r.path).toBeLessThan(body)
    }
  })

  it('das Recht wird vor dem Lesen des Bodys geprüft', () => {
    for (const r of routes.filter(x => x.src.includes('requirePermission('))) {
      const check = r.src.indexOf('requirePermission(')
      const body = r.src.indexOf('readValidatedBody(')
      if (body >= 0) expect(check, r.path).toBeLessThan(body)
    }
  })
})

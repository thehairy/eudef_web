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
    ['catalog.edit', 'admin/catalog/'],
    ['modset.edit', 'admin/modset/'],
  ])('%s schützt jede Route unter %s (RE-03, RE-15, RE-16)', (key, prefix) => {
    const under = routes.filter(r => r.path.startsWith(prefix)).map(r => r.path).sort()
    expect(under.length).toBeGreaterThan(0)
    expect(guarded(key).filter(p => p.startsWith(prefix))).toEqual(under)
  })

  it('den Changelog pflegen nur Superuser (CL-01)', () => {
    const under = routes.filter(r => r.path.startsWith('admin/changelog/'))
    expect(under.length).toBeGreaterThan(0)
    for (const r of under) expect(r.src, r.path).toContain('requireSuperuser(event)')
  })

  it('das Recht wird vor dem Lesen des Bodys geprüft', () => {
    for (const r of routes.filter(x => x.src.includes('requirePermission('))) {
      const check = r.src.indexOf('requirePermission(')
      const body = r.src.indexOf('readValidatedBody(')
      if (body >= 0) expect(check, r.path).toBeLessThan(body)
    }
  })
})

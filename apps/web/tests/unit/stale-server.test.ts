import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { requestRestart, serverIsStale } from '../../server/lib/stale-server.ts'

describe('stale-server (Plesk tauscht Dateien im laufenden Betrieb)', () => {
  it('erkennt einen neuen Stand auf der Platte und fordert einmal einen Neustart an', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'eudef-stale-'))
    const file = join(dir, 'VERSION')
    await writeFile(file, 'aaa 2026-12-09T10:00:00Z\n')
    const env = { EUDEF_VERSION_FILE: file, EUDEF_BUILD: 'aaa 2026-12-09T10:00:00Z' }
    expect(await serverIsStale(env)).toBe(false)
    await writeFile(file, 'bbb 2026-12-09T11:54:26Z\n')
    expect(await serverIsStale(env)).toBe(true)
    expect(await requestRestart(env)).toBe(true)
    expect((await stat(join(dir, 'tmp', 'restart.txt'))).isFile()).toBe(true)
    expect(await readFile(join(dir, 'tmp', 'restart.txt'), 'utf8')).toBe('')
    expect(await requestRestart(env)).toBe(false)
  })

  it('ohne VERSION oder Start-Stand nie veraltet', async () => {
    expect(await serverIsStale({})).toBe(false)
    expect(await serverIsStale({ EUDEF_BUILD: 'x' })).toBe(false)
    expect(await serverIsStale({ EUDEF_VERSION_FILE: '/gibt/es/nicht', EUDEF_BUILD: 'x' })).toBe(false)
  })
})

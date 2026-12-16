import { describe, expect, it } from 'vitest'
import {
  bugTicketDraft, chunkErrorUrl,
  ERROR_LIMITS, cleanMessage, cleanPagePath, countsAsError, errorActions, errorGroupKey, errorWhere, expectedAfterDeploy,
  expectedExpired, frameFile, frameLabel, hourAge, isDeployArtifact, newSinceDeploy, normalizeMessage, parseFrame,
  releaseLabel, routePattern, skipBrowserError, sparkBuckets, sparkHeights, stackView, stateAfterAction,
  stateAfterOccurrence, takeSlot, topOwnFrame, truncateStack, uaBrief,
} from '../src/errors-log.ts'

const NOW = new Date('2026-12-07T18:50:00Z')
const sha = (c: string) => c.padEnd(40, c)

const SERVER_STACK = [
  'TypeError: Cannot read properties of undefined (reading \'target\')',
  '    at answerTargets (/var/www/portal/.output/server/chunks/_/aar-questions.mjs:184:31)',
  '    at Array.flatMap (<anonymous>)',
  '    at buildQuestionnaire (/srv/repo/apps/web/server/lib/aar-questions.ts:162:22)',
  '    at async /srv/repo/node_modules/.pnpm/h3@1.15.11/node_modules/h3/dist/index.mjs:1978:19',
  '    at process.processTicksAndRejections (node:internal/process/task_queues:105:5)',
].join('\n')

describe('Entwicklerportal › Fehlerprotokoll › Meldung', () => {
  it('nimmt die erste Zeile und entfernt E-Mail und Abfrage-Werte', () => {
    expect(cleanMessage('\n  Fehler beim Laden\nzweite Zeile')).toBe('Fehler beim Laden')
    expect(cleanMessage('Mail an muster@example.org fehlgeschlagen')).toBe('Mail an <E-Mail> fehlgeschlagen')
    expect(cleanMessage('GET https://portal.example/api/x?name=Muster&id=3 failed')).toBe('GET https://portal.example/api/x failed')
    expect(cleanMessage('')).toBe('Unbekannter Fehler')
    expect(cleanMessage('x'.repeat(400))).toHaveLength(300)
  })

  it('bereinigt Zahlen, IDs, UUIDs, Hashes und Werte in Anführungszeichen für den Schlüssel', () => {
    expect(normalizeMessage('Mission 412 nicht gefunden')).toBe(normalizeMessage('Mission 7 nicht gefunden'))
    expect(normalizeMessage('Mission 412 nicht gefunden')).toBe('Mission N nicht gefunden')
    expect(normalizeMessage('Slot 3f2b1c4e-1a2b-4c3d-9e8f-0123456789ab belegt')).toBe('Slot <id> belegt')
    expect(normalizeMessage('Failed to fetch dynamically imported module: https://portal.example/_nuxt/C8xQ2mZp.js'))
      .toBe(normalizeMessage('Failed to fetch dynamically imported module: https://portal.example/_nuxt/Dk3pQ9aa.js'))
    expect(normalizeMessage('Unexpected token \'<\', "<!DOCTYPE "... is not valid JSON')).toBe('Unexpected token \'…\', "…"... is not valid JSON')
    expect(normalizeMessage('Rufname „Muster Mann“ ist vergeben')).toBe('Rufname „…“ ist vergeben')
    expect(normalizeMessage('Adresse 0x1f00 ungültig, Wert 3,5')).toBe('Adresse N ungültig, Wert N')
  })

  it('behält Bezeichner in Anführungszeichen, weil sie Ursachen unterscheiden', () => {
    const a = normalizeMessage('Cannot read properties of undefined (reading \'target\')')
    expect(a).toBe('Cannot read properties of undefined (reading \'target\')')
    expect(a).not.toBe(normalizeMessage('Cannot read properties of undefined (reading \'slots\')'))
  })

  it('lässt Wörter mit Ziffern wie h3 oder utf8 stehen', () => {
    expect(normalizeMessage('h3 kann utf8 nicht lesen')).toBe('h3 kann utf8 nicht lesen')
  })
})

describe('Entwicklerportal › Fehlerprotokoll › Stacktrace', () => {
  it('liest V8- und Firefox-Zeilen', () => {
    expect(parseFrame('    at answerTargets (/srv/repo/apps/web/server/lib/aar-questions.ts:184:31)'))
      .toEqual({ fn: 'answerTargets', file: 'server/lib/aar-questions.ts', line: 184, col: 31, own: true })
    expect(parseFrame('    at /srv/repo/apps/web/server/api/x.get.ts:3:9'))
      .toEqual({ fn: null, file: 'server/api/x.get.ts', line: 3, col: 9, own: true })
    expect(parseFrame('    at async Object.handler (/srv/repo/apps/web/server/api/missions/[id]/aar.post.ts:24:10)'))
      .toMatchObject({ fn: 'Object.handler', file: 'server/api/missions/[id]/aar.post.ts', own: true })
    expect(parseFrame('setup@http://127.0.0.1:3000/_nuxt/app/pages/portal/index.vue?t=123:12:5'))
      .toEqual({ fn: 'setup', file: 'app/pages/portal/index.vue', line: 12, col: 5, own: true })
    expect(parseFrame('@https://portal.example/_nuxt/C8xQ2mZp.js:1:2345')).toMatchObject({ fn: null, file: '_nuxt/C8xQ2mZp.js', own: false })
    expect(parseFrame('TypeError: kaputt')).toBeNull()
    expect(parseFrame('    at Array.flatMap (<anonymous>)')).toMatchObject({ fn: 'Array.flatMap', own: false })
  })

  it('erkennt eigenen Code, Bibliotheken und Laufzeit', () => {
    expect(frameFile('/srv/repo/node_modules/.pnpm/h3@1/node_modules/h3/dist/index.mjs')).toEqual({ file: 'node_modules/h3/dist/index.mjs', own: false })
    expect(frameFile('node:internal/process/task_queues')).toMatchObject({ own: false })
    expect(frameFile('/var/www/portal/.output/server/chunks/routes/api/x.mjs')).toEqual({ file: 'chunks/routes/api/x.mjs', own: true })
    expect(frameFile('/srv/repo/packages/domain/src/deploy.ts')).toEqual({ file: 'packages/domain/src/deploy.ts', own: true })
    expect(frameFile('http://localhost:3000/_nuxt/@fs/srv/repo/apps/web/app/app.vue')).toEqual({ file: 'app/app.vue', own: true })
    expect(frameFile('http://localhost:3000/_nuxt/node_modules/.vite/deps/vue.js?v=1')).toEqual({ file: 'node_modules/.vite/deps/vue.js', own: false })
    expect(frameFile('file:///srv/repo/apps/web/server/lib/jobs.ts')).toEqual({ file: 'server/lib/jobs.ts', own: true })
    expect(frameFile('/usr/lib/other/thing.js')).toEqual({ file: 'usr/lib/other/thing.js', own: false })
    expect(frameFile('<anonymous>')).toEqual({ file: '<anonymous>', own: false })
  })

  it('findet die oberste eigene Zeile', () => {
    const f = topOwnFrame(SERVER_STACK)
    expect(frameLabel(f)).toBe('chunks/_/aar-questions.mjs:184')
    expect(topOwnFrame('Error: x\n    at a (node:internal/x:1:1)')).toBeNull()
    expect(frameLabel(null)).toBeNull()
  })

  it('markiert eigene Zeilen hell und Bibliotheken grau, ohne Abfrage-Werte', () => {
    const v = stackView(`${SERVER_STACK}\n    at x (http://h/_nuxt/app/a.vue?token=geheim:1:1)`)
    expect(v[0]).toEqual({ text: SERVER_STACK.split('\n')[0], kind: 'err' })
    expect(v.map(l => l.kind)).toEqual(['err', 'app', 'dim', 'app', 'dim', 'dim', 'app'])
    expect(v.at(-1)!.text).not.toContain('geheim')
  })

  it('kürzt lange Stacktraces', () => {
    const long = ['Error: x', ...Array.from({ length: 100 }, (_, i) => `    at f${i} (/srv/apps/web/server/a.ts:${i}:1)`)].join('\n')
    expect(truncateStack(long).split('\n').length).toBeLessThanOrEqual(43)
    expect(truncateStack(`Error: ${'x'.repeat(9000)}`).length).toBeLessThanOrEqual(8002)
    expect(truncateStack(null)).toBe('')
  })
})

describe('Entwicklerportal › Fehlerprotokoll › Gruppenschlüssel', () => {
  it('gleiche Ursache = gleicher Schlüssel, auch über verschobene Zeilen und andere IDs hinweg', () => {
    const a = errorGroupKey({ source: 'server', message: 'Mission 412 kaputt', stack: 'Error\n    at load (/r/apps/web/server/lib/m.ts:10:1)' })
    const b = errorGroupKey({ source: 'server', message: 'Mission 9 kaputt', stack: 'Error\n    at load (/r/apps/web/server/lib/m.ts:57:3)' })
    expect(a).toBe(b)
    expect(a).toBe('server\nMission N kaputt\nserver/lib/m.ts#load')
  })

  it('andere Datei, andere Quelle oder andere Meldung = andere Gruppe', () => {
    const base = { source: 'server' as const, message: 'kaputt', stack: 'Error\n    at load (/r/apps/web/server/lib/m.ts:10:1)' }
    expect(errorGroupKey(base)).not.toBe(errorGroupKey({ ...base, stack: 'Error\n    at load (/r/apps/web/server/lib/n.ts:10:1)' }))
    expect(errorGroupKey(base)).not.toBe(errorGroupKey({ ...base, source: 'browser' }))
    expect(errorGroupKey(base)).not.toBe(errorGroupKey({ ...base, message: 'anders kaputt' }))
  })

  it('ohne Funktionsnamen zählt die Zeile, ohne eigenen Code nur die Meldung', () => {
    expect(errorGroupKey({ source: 'browser', message: 'x', stack: '@http://h/_nuxt/app/a.vue:5:1' })).toBe('browser\nx\napp/a.vue#5')
    expect(errorGroupKey({ source: 'browser', message: 'x', stack: 'a@http://h/_nuxt/B1.js:1:1' })).toBe('browser\nx\n-')
    expect(errorGroupKey({ source: 'browser', message: 'x' })).toBe('browser\nx\n-')
  })
})

describe('Entwicklerportal › Fehlerprotokoll › Herkunft', () => {
  it('macht aus Pfaden Muster', () => {
    expect(routePattern('/api/missions/412/aar')).toBe('/api/missions/:id/aar')
    expect(routePattern('/api/x/3f2b1c4e-1a2b-4c3d-9e8f-0123456789ab?y=1')).toBe('/api/x/:id')
    expect(routePattern('/portal/einladung/a1b2c3d4e5f6g7h8i9')).toBe('/portal/einladung/:id')
    expect(routePattern('/portal/missionen')).toBe('/portal/missionen')
    expect(routePattern('')).toBe('/')
  })

  it('behält von der Seite nur den Pfad', () => {
    expect(cleanPagePath('/portal/missionen/412?reiter=aar&name=Muster#x')).toBe('/portal/missionen/412')
    expect(cleanPagePath('https://portal.example/portal/profil?code=1', 'portal.example')).toBe('/portal/profil')
    expect(cleanPagePath('https://fremd.example/x', 'portal.example')).toBeNull()
    expect(cleanPagePath('https://fremd.example/x')).toBe('/x')
    expect(cleanPagePath('//fremd.example/x')).toBeNull()
    expect(cleanPagePath('javascript:alert(1)')).toBeNull()
    expect(cleanPagePath('')).toBeNull()
    expect(cleanPagePath(null)).toBeNull()
  })

  it('beschreibt den Ort', () => {
    expect(errorWhere({ source: 'server', method: 'post', route: '/api/missions/412/aar', status: 500 })).toBe('POST /api/missions/:id/aar → 500')
    expect(errorWhere({ source: 'server', route: null })).toBe('Server · ohne Anfrage')
    expect(errorWhere({ source: 'browser', page: '/portal/missionen/7' })).toBe('Browser · /portal/missionen/:id')
    expect(errorWhere({ source: 'browser' })).toBe('Browser · unbekannte Seite')
  })

  it('verkürzt den Browser auf Name, Version und System', () => {
    expect(uaBrief('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0')).toBe('Firefox 146 · Windows')
    expect(uaBrief('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36')).toBe('Chrome 143 · Windows')
    expect(uaBrief('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0')).toBe('Edge 143 · Windows')
    expect(uaBrief('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBe('Safari 18 · iOS')
    expect(uaBrief('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15')).toBe('Safari 17 · macOS')
    expect(uaBrief('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36')).toBe('Chrome 143 · Android')
    expect(uaBrief('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/143.0.0.0 Safari/537.36')).toBe('Bot · Linux')
    expect(uaBrief('curl/8.0')).toBe('Unbekannt')
    expect(uaBrief('')).toBeNull()
  })
})

describe('Entwicklerportal › Fehlerprotokoll › was nicht zählt', () => {
  it('erkennt Ladefehler alter Tabs nach einem Deploy', () => {
    expect(isDeployArtifact('TypeError: Failed to fetch dynamically imported module: https://x/_nuxt/A1.js')).toBe(true)
    expect(isDeployArtifact('ChunkLoadError: Loading chunk 42 failed.')).toBe(true)
    expect(isDeployArtifact('TypeError: error loading dynamically imported module')).toBe(true)
    expect(isDeployArtifact('TypeError: Importing a module script failed.')).toBe(true)
    expect(isDeployArtifact('Unable to preload CSS for /_nuxt/x.css')).toBe(true)
    expect(isDeployArtifact('TypeError: x is undefined')).toBe(false)
  })

  it('erwartet sie nur bei altem Tab oder kurz nach dem Start eines neuen Stands', () => {
    const msg = 'Failed to fetch dynamically imported module'
    expect(expectedAfterDeploy({ message: msg, staleClient: true }, NOW)).toBe(true)
    expect(expectedAfterDeploy({ message: msg, deployStartedAt: new Date(NOW.getTime() - 3600_000) }, NOW)).toBe(true)
    expect(expectedAfterDeploy({ message: msg, deployStartedAt: new Date(NOW.getTime() - 7 * 3600_000) }, NOW)).toBe(false)
    expect(expectedAfterDeploy({ message: msg, deployStartedAt: null }, NOW)).toBe(false)
    expect(expectedAfterDeploy({ message: 'TypeError: x', staleClient: true }, NOW)).toBe(false)
    expect(expectedAfterDeploy({ message: 'TypeError: Invalid lazy handler result. It should be a function:', staleServer: true }, NOW)).toBe(true)
    expect(expectedAfterDeploy({ message: 'TypeError: page.blocks is not iterable', staleServer: false }, NOW)).toBe(false)
  })

  it('übergeht 400er, 500er (meldet der Server), Abbrüche, Netzausfälle und fremde Skripte', () => {
    expect(skipBrowserError({ message: 'Not Found', statusCode: 404 })).toBe(true)
    expect(skipBrowserError({ message: 'Server Error', statusCode: 500 })).toBe(true)
    expect(skipBrowserError({ name: 'AbortError', message: 'The user aborted a request.' })).toBe(true)
    expect(skipBrowserError({ message: 'Script error.' })).toBe(true)
    expect(skipBrowserError({ message: 'ResizeObserver loop completed with undelivered notifications.' })).toBe(true)
    expect(skipBrowserError({ message: '[GET] "/api/me": <no response> Failed to fetch' })).toBe(true)
    expect(skipBrowserError({ message: '' })).toBe(true)
    expect(skipBrowserError({ name: 'TypeError', message: 'x is undefined' })).toBe(false)
  })

  it('erwartete und ignorierte Gruppen zählen oben nicht mit', () => {
    expect(countsAsError('open')).toBe(true)
    expect(countsAsError('ticket')).toBe(true)
    expect(countsAsError('fixed')).toBe(true)
    expect(countsAsError('expected')).toBe(false)
    expect(countsAsError('ignored')).toBe(false)
  })
})

describe('Entwicklerportal › Fehlerprotokoll › Stände', () => {
  const A = sha('a')
  const B = sha('b')

  it('neue Gruppe ist offen bzw. nach Deploy erwartet', () => {
    expect(stateAfterOccurrence(null, { expected: false, release: A })).toEqual({ state: 'open', reopened: false })
    expect(stateAfterOccurrence(null, { expected: true, release: A })).toEqual({ state: 'expected', reopened: false })
  })

  it('ignoriert, Ticket und offen bleiben', () => {
    for (const state of ['ignored', 'ticket', 'open'] as const) {
      expect(stateAfterOccurrence({ state, fixedRelease: null }, { expected: true, release: B }).state).toBe(state)
    }
  })

  it('erwartet bleibt nur, solange das Vorkommen auch erwartet ist', () => {
    expect(stateAfterOccurrence({ state: 'expected', fixedRelease: null }, { expected: true, release: A }).state).toBe('expected')
    expect(stateAfterOccurrence({ state: 'expected', fixedRelease: null }, { expected: false, release: A }).state).toBe('open')
  })

  it('behoben geht erst nach dem nächsten Deploy wieder auf', () => {
    expect(stateAfterOccurrence({ state: 'fixed', fixedRelease: A }, { expected: false, release: A })).toEqual({ state: 'fixed', reopened: false })
    expect(stateAfterOccurrence({ state: 'fixed', fixedRelease: A }, { expected: false, release: B })).toEqual({ state: 'open', reopened: true })
    expect(stateAfterOccurrence({ state: 'fixed', fixedRelease: A, hasTicket: true }, { expected: false, release: B })).toEqual({ state: 'ticket', reopened: true })
    expect(stateAfterOccurrence({ state: 'fixed', fixedRelease: A }, { expected: true, release: B }).state).toBe('expected')
    // ohne bekannten Stand (lokal) bleibt behoben behoben
    expect(stateAfterOccurrence({ state: 'fixed', fixedRelease: null }, { expected: false, release: null }).state).toBe('fixed')
    expect(stateAfterOccurrence({ state: 'fixed', fixedRelease: null }, { expected: false, release: A }).state).toBe('open')
  })

  it('erwartet schließt sich nach 2 h ohne neues Vorkommen', () => {
    expect(expectedExpired('expected', new Date(NOW.getTime() - 2 * 3600_000), NOW)).toBe(true)
    expect(expectedExpired('expected', new Date(NOW.getTime() - 3600_000), NOW)).toBe(false)
    expect(expectedExpired('open', new Date(NOW.getTime() - 5 * 3600_000), NOW)).toBe(false)
  })

  it('bietet je Stand die passenden Knöpfe', () => {
    expect(errorActions('open', false)).toEqual(['ticket', 'ignore', 'fixed'])
    expect(errorActions('open', true)).toEqual(['ignore', 'fixed'])
    expect(errorActions('ignored', false)).toEqual(['ticket', 'unignore'])
    expect(errorActions('fixed', false)).toEqual(['ticket', 'ignore', 'reopen'])
    expect(errorActions('ticket', true)).toEqual(['ignore', 'fixed'])
    expect(errorActions('expected', false)).toEqual(['ticket', 'ignore', 'fixed'])
  })

  it('wechselt den Stand per Knopf', () => {
    expect(stateAfterAction('open', 'ignore', false)).toBe('ignored')
    expect(stateAfterAction('ignored', 'unignore', false)).toBe('open')
    expect(stateAfterAction('ignored', 'unignore', true)).toBe('ticket')
    expect(stateAfterAction('open', 'fixed', false)).toBe('fixed')
    expect(stateAfterAction('fixed', 'reopen', false)).toBe('open')
    expect(stateAfterAction('fixed', 'reopen', true)).toBe('ticket')
    expect(stateAfterAction('open', 'reopen', false)).toBeNull()
    expect(stateAfterAction('ignored', 'fixed', false)).toBeNull()
  })

  it('neu seit dem laufenden Stand', () => {
    const start = new Date(NOW.getTime() - 3600_000)
    expect(newSinceDeploy(NOW, start)).toBe(true)
    expect(newSinceDeploy(new Date(start.getTime() - 1), start)).toBe(false)
    expect(newSinceDeploy(NOW, null)).toBe(false)
  })
})

describe('Entwicklerportal › Fehlerprotokoll › Begrenzung und Balken', () => {
  it('lässt im gleitenden Fenster nur so viele durch', () => {
    const t: number[] = []
    expect(takeSlot(t, 0, 2)).toBe(true)
    expect(takeSlot(t, 10, 2)).toBe(true)
    expect(takeSlot(t, 20, 2)).toBe(false)
    expect(takeSlot(t, 60_000, 2)).toBe(true)
    expect(t).toEqual([10, 60_000])
  })

  it('verteilt Vorkommen auf 24 Stundenbalken, älteste zuerst', () => {
    expect(hourAge(new Date(NOW.getTime() - 59 * 60_000), NOW)).toBe(0)
    expect(hourAge(new Date(NOW.getTime() - 61 * 60_000), NOW)).toBe(1)
    const b = sparkBuckets([[0, 3], [1, 2], [23, 1], [24, 9], [-1, 9], [0, 1]])
    expect(b).toHaveLength(24)
    expect(b[23]).toBe(4)
    expect(b[22]).toBe(2)
    expect(b[0]).toBe(1)
    expect(b.reduce((a, n) => a + n, 0)).toBe(7)
  })

  it('rechnet Balkenhöhen mit Mindesthöhe', () => {
    expect(sparkHeights([0, 1, 10])).toEqual([4, 15, 100])
    expect(sparkHeights([0, 0])).toEqual([4, 4])
    expect(sparkHeights([5, 10])).toEqual([50, 100])
  })
})

describe('Entwicklerportal › Fehlerprotokoll › Anzeige und Ticket', () => {
  it('beschriftet den Stand', () => {
    expect(releaseLabel(sha('b47c354'), 158)).toBe('#158 · b47c354')
    expect(releaseLabel(sha('b47c354'))).toBe('b47c354')
    expect(releaseLabel(null, 158)).toBe('#158')
    expect(releaseLabel(null)).toBe('unbekannt')
  })

  it('füllt das BUG-Ticket vor, mit Rückweg zur Gruppe', () => {
    const d = bugTicketDraft({
      id: 12,
      title: 'TypeError: Cannot read properties of undefined (reading \'target\')',
      where: 'POST /api/missions/:id/aar → 500',
      file: 'server/lib/aar-questions.ts:184',
      page: '/portal/missionen/412',
      count: 14,
      people: 5,
      firstSeen: '07.12. 19:35',
      release: '#158 · b47c354',
      stack: SERVER_STACK,
    })
    expect(d.title).toBe('TypeError: Cannot read properties of undefined (reading \'target\')')
    expect(d.body).toContain('14× seit 07.12. 19:35 (#158 · b47c354), 5 Personen.')
    expect(d.body).toContain('Ort: POST /api/missions/:id/aar → 500')
    expect(d.body).toContain('Seite: /portal/missionen/412')
    expect(d.body).toContain('at answerTargets')
    expect(d.body.split('\n').at(-1)).toBe('→ Fehlergruppe im Entwicklerportal: /entwickler/fehler?g=12')
    const long = bugTicketDraft({ id: 1, title: 'x'.repeat(300), where: 'w', file: null, page: null, count: 1, people: 1, firstSeen: 'heute', release: 'unbekannt', stack: null })
    expect(long.title).toHaveLength(150)
    expect(long.body).toContain('1 Person.')
    expect(long.body).not.toContain('Seite:')
  })
})

describe('lange Eingaben aus dem Browser (CodeQL: keine quadratischen Regeln)', () => {
  const n = 200_000
  it('bleiben schnell und liefern sinnvolle Ergebnisse', () => {
    const start = Date.now()
    expect(cleanMessage('+'.repeat(n))).toHaveLength(ERROR_LIMITS.messageChars)
    expect(cleanMessage('/'.repeat(n))).toHaveLength(ERROR_LIMITS.messageChars)
    expect(parseFrame(`at ${' '.repeat(n)}x`)).toBeNull() // nach 1000 Zeichen abgeschnitten
    expect(parseFrame(`at ${' '.repeat(500)}x`)).toEqual({ fn: null, file: 'x', line: null, col: null, own: false })
    expect(parseFrame(`@a${' '.repeat(n)}`)?.file).toBe('a')
    expect(frameFile(`app/${'/app/'.repeat(n / 5)}x.ts`).own).toBe(true)
    expect(frameFile(`/x/${'#'.repeat(n)}`).file).toBe('x/')
    expect(stackView('#'.repeat(n))).toHaveLength(1)
    expect(Date.now() - start).toBeLessThan(2000)
  })
  it('Frames wie bisher', () => {
    expect(parseFrame('    at async loadThing (/srv/apps/web/server/lib/x.ts:12:5)')).toEqual({ fn: 'loadThing', file: 'server/lib/x.ts', line: 12, col: 5, own: true })
    expect(parseFrame('    at /srv/apps/web/server/lib/x.ts:12')).toEqual({ fn: null, file: 'server/lib/x.ts', line: 12, col: null, own: true })
    expect(parseFrame('setup@https://portal.example/_nuxt/app/pages/x.vue?v=1:3:9')).toEqual({ fn: 'setup', file: 'app/pages/x.vue', line: 3, col: 9, own: true })
    expect(parseFrame('Error: a@b c')).toBeNull()
    expect(cleanMessage('GET /api/x?mail=a@b.de&id=4 failed for max.muster@example.org')).toBe('GET /api/x failed for <E-Mail>')
  })
})

describe('Entwicklerportal › Fehlerprotokoll › Ladefehler prüfen', () => {
  const O = 'https://portal.example'
  it('liefert die eigene Datei hinter Skript- und CSS-Ladefehlern', () => {
    expect(chunkErrorUrl('TypeError: error loading dynamically imported module: https://portal.example/_nuxt/A1b2C3d4.js', O))
      .toBe('https://portal.example/_nuxt/A1b2C3d4.js')
    expect(chunkErrorUrl('Unable to preload CSS for https://portal.example/_nuxt/Dialog.X1y2Z3.css', O))
      .toBe('https://portal.example/_nuxt/Dialog.X1y2Z3.css')
    expect(chunkErrorUrl('Unable to preload CSS for /_nuxt/x.css', O)).toBe('https://portal.example/_nuxt/x.css')
    expect(chunkErrorUrl('Unable to preload CSS for /_nuxt/x.css.', O)).toBe('https://portal.example/_nuxt/x.css')
  })
  it('null bei fremder Seite, ohne Adresse oder anderen Fehlern', () => {
    expect(chunkErrorUrl('TypeError: error loading dynamically imported module: https://cdn.example/a.js', O)).toBeNull()
    expect(chunkErrorUrl('TypeError: Importing a module script failed.', O)).toBeNull()
    expect(chunkErrorUrl('TypeError: x is undefined https://portal.example/_nuxt/a.js', O)).toBeNull()
  })
})

import { expect, type TestInfo, test } from '@playwright/test'
import { and, eq, inArray, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset, who } from './support/login.ts'
import { openDb, upsertBase } from './support/seed.ts'
import { requestCandidateReviews } from '../../server/lib/candidates.ts'

/**
 * AAR Schritt 7 im Browser: Mentor bekommt nach dem AAR eine Anfrage auf dem Dashboard, füllt den vollen Bogen aus,
 * der Prüfer entscheidet „zählt“ im Adminpanel, der Anwärter sieht das Ergebnis im Profil. Eigene Personen
 * („Fahnenkadett“, „Lehrmeister“, „Bewertungsprüfer“), eigener Rang und eigenes Event „E2E-Anwärter-…“.
 */

async function withDb<T>(fn: (db: ReturnType<typeof openDb>['db']) => Promise<T>): Promise<T> {
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}

/** Rang mit vollem Bogen (Mentor wird angefragt, 2 gewertete Events), Anwärter mit Mentor, veröffentlichtes Event */
async function seed(info: TestInfo) {
  const v = variantOf(info.project.name)
  for (const k of ['aspirant', 'tutor', 'assessor'] as const) await reset(k, info)
  const title = `E2E-Anwärter-Event-v${v}`
  const rankName = `E2E-Fahnenjunker-v${v}`
  return withDb(async (db) => {
    const base = await upsertBase(db)
    const people = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
      .where(inArray(s.member.callsign, (['aspirant', 'tutor', 'assessor'] as const).map(k => who(k, info).callsign)))
    const idOf = (k: 'aspirant' | 'tutor' | 'assessor') => people.find(p => p.callsign === who(k, info).callsign)!.id
    await db.delete(s.operation).where(eq(s.operation.title, title))
    const [track] = await db.select({ trackId: s.rank.trackId, groupId: s.rank.groupId }).from(s.rank).where(eq(s.rank.id, base.rank))
    await db.delete(s.rank).where(and(eq(s.rank.trackId, track!.trackId), eq(s.rank.name, rankName)))
    const [r] = await db.insert(s.rank).values({
      trackId: track!.trackId, groupId: track!.groupId, name: rankName, sort: 50,
      candidateForm: 'full', candidateReviewers: ['mentor', 'main_zeus'], candidateRequired: ['mentor'], candidateEvents: 2,
    })
    await db.update(s.member).set({ rankId: r.insertId, mentorId: idOf('tutor') }).where(eq(s.member.id, idOf('aspirant')))
    const [o] = await db.insert(s.operation).values({ type: 'main_event', title, date: '2026-11-20' })
    await db.insert(s.operationZeus).values({ operationId: o.insertId, position: 0, memberId: idOf('assessor') })
    const [a] = await db.insert(s.aar).values({ operationId: o.insertId, status: 'final', feedbackRequired: false })
    await db.insert(s.participation).values({ operationId: o.insertId, memberId: idOf('aspirant'), roleId: base.role, roleName: 'Schütze', areaId: base.area })
    await requestCandidateReviews(db, a.insertId)
    return { opId: o.insertId, title, aspirant: idOf('aspirant') }
  })
}

test.describe('Anwärter-Bewertung (AAR Schritt 7)', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'default' })

  test('Mentor bewertet, Prüfer wertet, Anwärter sieht das Ergebnis', async ({ page }, info) => {
    const ev = await seed(info)
    const aspirant = who('aspirant', info).callsign

    // Mentor: Hinweis auf dem Dashboard, Bogen im AAR des Events
    await login(page, 'tutor', info)
    await page.goto('/portal')
    const notice = page.getByTestId('dash-candidate')
    await expect(notice).toContainText(aspirant)
    await notice.getByRole('link', { name: 'Bewerten' }).click()
    const box = page.getByTestId('candidate-reviews')
    await expect(box).toBeVisible()
    const card = box.locator('[data-testid^="cand-review-"]').first()
    await expect(card).toContainText('Eigener Mentor')
    for (const k of ['cand_good', 'cand_bad', 'cand_tactics']) await box.getByTestId(`cand-${k}`).fill('Sauber geführt')
    // Pflichtfragen fehlen noch
    await box.locator('[data-testid^="cand-submit-"]').click()
    await expect(box.getByRole('alert')).toContainText('Bitte noch ausfüllen')
    await box.getByTestId('cand-cand_radio-4').click()
    await box.getByTestId('cand-cand_formations').fill('80')
    await box.getByTestId('cand-cand_formations').blur()
    await box.getByTestId('cand-cand_decisions-5').click()
    await box.getByTestId('cand-cand_combat').selectOption({ index: 1 })
    // „Nachgespräch nötig?“ Ja → Folgefrage erscheint und ist Pflicht
    await box.getByTestId('cand-cand_talk-ja').click()
    await expect(box.getByTestId('cand-cand_talk_note')).toBeVisible()
    await box.getByTestId('cand-cand_talk-nein').click()
    await expect(box.getByTestId('cand-cand_talk_note')).toHaveCount(0)
    await box.locator('[data-testid^="cand-submit-"]').click()
    await expect(box.locator('[data-testid^="cand-review-status-"]').first()).toHaveText('Abgegeben')

    // Prüfer: Adminpanel › Personal › Anwärter
    await page.context().clearCookies()
    await login(page, 'assessor', info)
    await page.goto('/portal/admin/anwaerter')
    const group = page.locator('[data-testid^="cand-group-"]', { hasText: aspirant })
    await expect(group).toContainText('Sauber geführt')
    await expect(group).toContainText(ev.title)
    await group.locator('[data-testid^="cand-counts-"]').click()
    await expect(group).toHaveCount(0)
    await expect(page.getByTestId(`cand-counted-${ev.aspirant}`)).toHaveText('1 / 2')

    // Anwärter: Profil › Feedback
    await page.context().clearCookies()
    await login(page, 'aspirant', info)
    await page.goto('/portal/profil?tab=fb')
    const mine = page.getByTestId('dossier-candidate')
    await expect(mine.getByTestId('dossier-candidate-counted')).toContainText('1')
    await expect(mine.getByTestId(`dossier-candidate-event-${ev.opId}`)).toContainText('Zählt')
    // Den abgegebenen Bogen über sich liest der Anwärter auch (BUG-37)
    await expect(mine).not.toContainText('Sauber geführt')
    await mine.getByRole('button', { name: 'Bögen anzeigen' }).click()
    await expect(mine).toContainText('Sauber geführt')
    await expect(mine).toContainText(who('tutor', info).callsign)
  })
})

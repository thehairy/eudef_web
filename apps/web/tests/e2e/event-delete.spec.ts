import { expect, test } from '@playwright/test'
import { eq, like, schema as s, type Database } from '@eudef/db'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Neues Feedback auf dem Dashboard (gelesen markieren), Feedback löschen und Event löschen als Superuser.
 * Eigene Personen („Archivar“ = Superuser, „Gelobter“). Events heißen „E2E-DEL-… {variant}“.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

async function withDb<T>(fn: (db: Database) => Promise<T>): Promise<T> {
  const { db, pool } = openDb(url())
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}
const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId

test.describe('Event und Feedback löschen', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Dieselben Personen in allen Tests: nacheinander
  test.describe.configure({ mode: 'serial' })

  test('neues Feedback steht auf dem Dashboard, bis es als gelesen markiert ist; Superuser löschen es im Dossier', async ({ page }, info) => {
    const curator = await reset('curator', info)
    const praised = await reset('praised', info)
    await withDb(async (db) => {
      await db.delete(s.personFeedback).where(eq(s.personFeedback.toMemberId, praised.memberId!))
      await db.insert(s.personFeedback).values([
        { toMemberId: praised.memberId!, fromMemberId: curator.memberId, kind: 'praise', text: 'Saubere Funkdisziplin' },
        { toMemberId: praised.memberId!, fromMemberId: curator.memberId, kind: 'criticism', text: 'Mehr Abstand halten' },
      ])
    })

    await login(page, 'praised', info)
    await page.goto('/portal')
    const card = page.getByTestId('dash-new-feedback')
    await expect(card).toContainText('NEUES FEEDBACK AN DICH · 2')
    await expect(card).toContainText('Saubere Funkdisziplin')
    await card.getByTestId('dash-feedback-item').filter({ hasText: 'Saubere Funkdisziplin' }).getByTestId('dash-feedback-read').click()
    await expect(card.getByTestId('dash-feedback-item')).toHaveCount(1)
    await page.reload()
    await expect(page.getByTestId('dash-new-feedback')).toContainText('Mehr Abstand halten')
    await page.getByTestId('dash-feedback-read').click()
    await expect(page.getByTestId('dash-new-feedback')).toHaveCount(0)

    await page.context().clearCookies()
    await login(page, 'curator', info)
    await page.goto(`/portal/mitglieder/${praised.memberId}`)
    await page.getByRole('tab', { name: /Feedback/ }).click()
    const row = page.getByTestId('dossier-fb-row').filter({ hasText: 'Mehr Abstand halten' })
    await row.getByTestId('dossier-fb-delete').click()
    await row.getByTestId('dossier-fb-delete-confirm').click()
    await expect(page.getByTestId('dossier-fb-row')).toHaveCount(1)
    await expect(page.getByTestId('dossier-fb-row')).toContainText('Saubere Funkdisziplin')
  })

  test('Superuser löschen Pflicht-Feedback und das ganze Event', async ({ page }, info) => {
    const v = info.project.name === 'mobile' ? 2 : 1
    const curator = await reset('curator', info)
    const praised = await reset('praised', info)
    const t = (x: string) => `E2E-DEL-${x} ${v}`
    const ids = await withDb(async (db) => {
      await db.delete(s.mission).where(like(s.mission.title, `E2E-DEL-% ${v}`))
      await db.delete(s.operation).where(like(s.operation.title, `E2E-DEL-% ${v}`))
      const [area] = await db.select({ id: s.area.id }).from(s.area).limit(1)
      const areaId = area?.id ?? await insertId(db.insert(s.area).values({ code: 'E2E-DEL', name: 'E2E Bereich', color: '#888888' }))
      const day = new Date(Date.now() - 3 * 864e5)
      const mission = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'ended', title: t('Einsatz'), startsAt: day, endsAt: new Date(day.getTime() + 4 * 36e5) }))
      const op = await insertId(db.insert(s.operation).values({ missionId: mission, type: 'main_event', title: t('Einsatz'), date: day.toISOString().slice(0, 10), creditHours: 4 }))
      const aar = await insertId(db.insert(s.aar).values({ operationId: op, status: 'final', feedbackRequired: true, summary: 'Auftrag erfüllt.' }))
      await db.insert(s.participation).values({ operationId: op, memberId: praised.memberId!, roleName: 'Schütze', areaId })
      await db.insert(s.missionFeedback).values({ aarId: aar, memberId: praised.memberId!, ratingMission: 4, ratingTeam: 4, ratingLead: 4, commentGood: 'Gutes Briefing' })
      await db.insert(s.recordEntry).values({ memberId: praised.memberId!, date: day.toISOString().slice(0, 10), kind: 'SONSTIGES', text: `Teilnahme an „${t('Einsatz')}“ nachgetragen`, operationId: op })
      const upcoming = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title: t('Geplant'), startsAt: new Date(Date.now() + 40 * 864e5), endsAt: new Date(Date.now() + 40.2 * 864e5), createdById: curator.memberId, publishedAt: new Date() }))
      return { mission, op, upcoming }
    })

    await login(page, 'curator', info)
    await page.goto(`/portal/einsaetze/${ids.op}`)
    const entries = page.getByTestId('feedback-entries')
    await expect(entries).toContainText('E2E-Gelobter')
    await entries.getByTestId('feedback-delete').click()
    await entries.getByTestId('feedback-delete-confirm').click()
    await expect(page.getByTestId('feedback-entries')).toHaveCount(0)
    await expect(page.getByTestId('feedback-results')).toContainText('0 ABGEGEBEN')

    await page.getByTestId('event-delete-open').click()
    const impact = page.getByTestId('event-delete-impact')
    await expect(impact).toContainText('1 Teilnahmen mit ihren Stunden')
    await expect(impact).toContainText('1 Akteneinträge')
    await page.getByTestId('event-delete-confirm').click()
    await page.waitForURL(u => u.pathname === '/portal/missionen')
    await withDb(async (db) => {
      expect(await db.select().from(s.operation).where(eq(s.operation.id, ids.op))).toEqual([])
      expect(await db.select().from(s.mission).where(eq(s.mission.id, ids.mission))).toEqual([])
      expect(await db.select().from(s.recordEntry).where(eq(s.recordEntry.operationId, ids.op))).toEqual([])
    })

    await page.goto(`/portal/missionen/${ids.upcoming}`)
    await page.getByTestId('mission-actions').click()
    await page.getByTestId('mission-delete').click()
    await expect(page.getByTestId('event-delete')).toContainText('Endgültig löschen?')
    await page.getByTestId('event-delete-confirm').click()
    await page.waitForURL(u => u.pathname === '/portal/missionen')
    await withDb(async (db) => {
      expect(await db.select().from(s.mission).where(eq(s.mission.id, ids.upcoming))).toEqual([])
    })
  })

  test('ohne Superuser kein Löschen', async ({ page }, info) => {
    const praised = await reset('praised', info)
    const v = info.project.name === 'mobile' ? 2 : 1
    const op = await withDb(async (db) => {
      await db.delete(s.operation).where(like(s.operation.title, `E2E-DEL-Fremd ${v}`))
      return insertId(db.insert(s.operation).values({ type: 'main_event', title: `E2E-DEL-Fremd ${v}`, date: '2026-11-01' }))
    })
    await login(page, 'praised', info)
    await page.goto(`/portal/einsaetze/${op}`)
    await expect(page.getByTestId('event-page')).toBeVisible()
    await expect(page.getByTestId('event-delete')).toHaveCount(0)
    const res = await page.request.delete(`/api/events/${op}`)
    expect(res.status()).toBe(403)
    expect(praised.memberId).toBeTruthy()
  })
})

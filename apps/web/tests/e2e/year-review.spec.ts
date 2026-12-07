import { mkdirSync } from 'node:fs'
import { devices, expect, type Page, test } from '@playwright/test'
import { eq, inArray, like, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Jahresrückblick: Superuser schaltet ihn im Adminpanel ein (Jahr, Zeitraum, beide Designs), ein Mitglied sieht den
 * Hinweis auf dem Dashboard und öffnet das Pop-up in beiden Designs. Eigene Einsätze „E2E-Jahr-…“ im laufenden Jahr.
 * Die Einstellung ist global, deshalb läuft der Test nur im Desktop-Lauf und prüft das Handy (Vollbild) in einem
 * zweiten Browserkontext mit; am Ende wird sie wieder gelöscht. Mit SHOTS=<Ordner> entstehen Bildschirmfotos.
 */
const SHOTS = process.env.SHOTS
test.describe.configure({ mode: 'serial' })

const iso = (d: Date) => d.toISOString().slice(0, 10)
const now = new Date()
const year = now.getUTCFullYear()

async function shot(page: Page, name: string, v: number) {
  if (!SHOTS) return
  mkdirSync(SHOTS, { recursive: true })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/${name}-${v === 1 ? 'desktop' : 'handy'}.png` })
}

test.describe('Jahresrückblick', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('einstellen, auf dem Dashboard sehen, beide Designs', async ({ page, browser }, info) => {
    test.skip(info.project.name === 'mobile', 'globale Einstellung: Handy wird im Desktop-Lauf mitgeprüft')
    const v = variantOf(info.project.name)
    const prefix = `E2E-Jahr-${v}`
    const chief = await reset('chronicler', info)
    const me = await reset('yearling', info)
    const mate = await reset('squadmate', info)
    const url = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
    const { db, pool } = openDb(url)
    try {
      await db.delete(s.operation).where(like(s.operation.title, `${prefix} %`))
      await db.delete(s.personFeedback).where(eq(s.personFeedback.toMemberId, me.memberId!))
      const [area] = await db.select({ id: s.area.id }).from(s.area).where(eq(s.area.code, 'E2E'))
      const q = Object.fromEntries((await db.select({ id: s.aarQuestion.id, key: s.aarQuestion.key }).from(s.aarQuestion)).filter(x => x.key).map(x => [x.key!, x.id]))
      const maps = ['E2E-Takistan', 'E2E-Altis', 'E2E-Livonia']
      const days = Math.max(1, Math.min(6, Math.floor((now.getTime() - Date.UTC(year, 0, 1)) / 864e5)))
      for (let i = 0; i < 6; i++) {
        const day = new Date(Date.UTC(year, 0, 1 + Math.floor(i * days / 6)))
        const ends = new Date(day.getTime() + (i === 2 ? 23.5 : 21.5) * 3_600_000)
        const [{ insertId: opId }] = await db.insert(s.operation).values({ type: i === 5 ? 'drill' : 'main_event', title: `${prefix} Nr ${i + 1}`, date: iso(day), mapName: maps[i % 3]!, creditHours: 3, durationHours: 2.5 + i * 0.25, endsAt: ends })
        await db.insert(s.participation).values([me, mate, chief].map(p => ({ operationId: opId, memberId: p.memberId!, roleName: i % 2 ? 'E2E-Grenadier' : 'E2E-Sanitäter', areaId: area!.id })))
        await db.insert(s.operationZeus).values({ operationId: opId, position: 1, memberId: chief.memberId!, displayName: chief.callsign })
        const [{ insertId: aarId }] = await db.insert(s.aar).values({ operationId: opId, status: 'final', summary: i === 3 ? 'Alpha hat den Pass bei Nacht genommen und den Konvoi gerettet.' : 'Ruhiger Einsatz.', finalizedAt: ends })
        await db.insert(s.aarTimeline).values([{ aarId, time: '20:10', text: 'Abmarsch', sort: 0 }, { aarId, time: '21:40', text: 'Ziel erreicht', sort: 1 }])
        await db.insert(s.aarSlot).values([me, mate].map((p, k) => ({ aarId, groupName: 'Alpha 1', groupSide: i === 4 ? 'OPFOR' : 'West', squadKey: 'A', roleName: 'E2E-Grenadier', memberId: p.memberId!, sort: k + 1 })))
        for (const p of [me, mate, chief]) {
          const [{ insertId: feedbackId }] = await db.insert(s.missionFeedback).values({ aarId, memberId: p.memberId! })
          await db.insert(s.aarAnswer).values([
            { feedbackId, questionId: q.mission!, value: i === 3 ? 5 : 4 },
            { feedbackId, questionId: q.zeus!, targetMemberId: chief.memberId!, value: 4 },
            { feedbackId, questionId: q.best!, pickMemberId: p.memberId === me.memberId ? mate.memberId! : me.memberId! },
          ])
        }
      }
      await db.insert(s.personFeedback).values({ toMemberId: me.memberId!, fromMemberId: mate.memberId!, kind: 'praise', text: 'Hat unter Feuer den Funk sauber gehalten.' })
    }
    finally {
      await pool.end()
    }

    /* Superuser stellt ein */
    await login(page, 'chronicler', info)
    await page.goto('/portal/admin/jahresrueckblick')
    await page.getByTestId('yr-enabled').click()
    await page.getByTestId('yr-year').fill(String(year))
    await page.getByTestId('yr-from').fill(iso(new Date(now.getTime() - 864e5)))
    await page.getByTestId('yr-until').fill(iso(new Date(now.getTime() + 864e5)))
    await page.getByTestId('yr-save').click()
    await expect(page.getByTestId('yr-state')).toHaveText('Sichtbar')
    await expect(page.getByTestId('yr-reach')).toContainText(`${year}:`)
    await shot(page, 'admin', v)

    /* Vorschau des eigenen Rückblicks: Zeus-Kapitel erscheint */
    await page.getByTestId('yr-preview-akte').click()
    await expect(page.getByTestId('year-review-akte')).toBeVisible()
    await page.getByRole('button', { name: 'Zeus', exact: true }).click()
    await expect(page.getByText('Hinter dem Vorhang')).toBeVisible()
    await page.getByTestId('year-review-close').click()
    await expect(page.getByTestId('year-review')).toHaveCount(0)

    /* Mitglied sieht den Hinweis und öffnet das Pop-up */
    const ctx = await browser.newContext({ ...info.project.use })
    const p2 = await ctx.newPage()
    try {
      await login(p2, 'yearling', info)
      await p2.goto('/portal')
      await expect(p2.getByTestId('dash-year-review')).toContainText('Dein Jahr bei EUDEF ist da')
      await shot(p2, 'dashboard', v)
      await p2.getByTestId('dash-year-review-open').click()
      await expect(p2.getByTestId('year-review-abspann')).toBeVisible()
      await shot(p2, 'abspann-start', v)
      await p2.getByTestId('abspann-next').click()
      await expect(p2.getByTestId('year-review-abspann')).toContainText('h')
      await shot(p2, 'abspann-stunden', v)
      await p2.getByTestId('abspann-skip').click()
      await expect(p2.getByTestId('abspann-poster')).toContainText(me.callsign)
      await expect(p2.getByTestId('abspann-poster')).toContainText(mate.callsign)
      await shot(p2, 'abspann-plakat', v)

      await p2.getByTestId('year-review-design-akte').click()
      const akte = p2.getByTestId('year-review-akte')
      await expect(akte).toContainText(me.callsign)
      await shot(p2, 'akte-deckblatt', v)
      await p2.getByTestId('akte-reveal-all').click()
      await akte.getByRole('button', { name: 'Bilanz', exact: true }).click()
      await expect(akte).toContainText('Einheit Ø')
      await shot(p2, 'akte-bilanz', v)
      await akte.getByRole('button', { name: 'Verwendung', exact: true }).click()
      await expect(akte).toContainText('Alpha 1-2')
      await shot(p2, 'akte-verwendung', v)
      await akte.getByRole('button', { name: 'Gefechtsbericht', exact: true }).click()
      await expect(akte).toContainText(`${prefix} Nr 4`)
      await expect(akte).toContainText('den Pass bei Nacht')
      await shot(p2, 'akte-bericht', v)
      await akte.getByRole('button', { name: 'Beurteilung', exact: true }).click()
      await expect(akte).toContainText('Hat unter Feuer den Funk sauber gehalten.')
      await expect(akte).not.toContainText(mate.callsign)
      await shot(p2, 'akte-beurteilung', v)
      await expect(akte.getByRole('button', { name: 'Zeus', exact: true })).toHaveCount(0)
      await p2.keyboard.press('Escape')
      await expect(p2.getByTestId('year-review')).toHaveCount(0)

      /* Handy: Pop-up füllt den Bildschirm */
      const phone = await browser.newContext({ ...devices['Pixel 7'] })
      const p3 = await phone.newPage()
      try {
        await login(p3, 'yearling', info)
        await p3.goto('/portal?rueckblick')
        const ov = p3.getByTestId('year-review-abspann')
        await expect(ov).toBeVisible()
        const box = await ov.boundingBox()
        const vp = p3.viewportSize()!
        expect(Math.round(box!.width)).toBe(vp.width)
        expect(Math.round(box!.height)).toBe(vp.height)
        await shot(p3, 'abspann-start', 2)
        await p3.getByTestId('abspann-skip').click()
        await shot(p3, 'abspann-plakat', 2)
        await p3.getByTestId('year-review-design-akte').click()
        await shot(p3, 'akte-deckblatt', 2)
        await p3.getByTestId('akte-reveal-all').click()
        await p3.getByTestId('year-review-akte').getByRole('button', { name: 'Bilanz', exact: true }).click()
        await shot(p3, 'akte-bilanz', 2)
      }
      finally {
        await phone.close()
      }
    }
    finally {
      await ctx.close()
      const again = openDb(url)
      try {
        await again.db.delete(s.setting).where(inArray(s.setting.key, ['yearReview']))
        await again.db.delete(s.operation).where(like(s.operation.title, `${prefix} %`))
      }
      finally {
        await again.pool.end()
      }
    }
  })
})

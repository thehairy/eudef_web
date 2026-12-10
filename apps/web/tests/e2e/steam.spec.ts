import { expect, type Page, test } from '@playwright/test'
import { schema as s } from '@eudef/db'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Steam-Verknüpfung im Konto (Punkteshop, Paket 1) gegen die Steam-Attrappe (OpenID): Hinweis auf dem Dashboard,
 * verknüpfen, anderes Konto (zieht um), Abbruch bei Steam, schon vergebene SteamID, gefälschte Rückkehr ohne eigenen
 * state, lösen. Feature-Schalter shop.arsenal steht dafür auf „Superuser“. Erfundene SteamIDs je Lauf-Variante.
 */

const SHOTS = process.env.STEAM_SHOTS_DIR
const toast = (page: Page, text: string | RegExp) => page.locator('[data-slot="title"]').filter({ hasText: text })
const steamId = (variant: number, n: number) => `7656119000000${variant}00${n}`

async function steamAs(page: Page, value: string) {
  await page.context().addCookies([{ name: 'steam_mock', value, domain: '127.0.0.1', path: '/' }])
}

test.describe('Steam-Verknüpfung', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('verknüpfen, wechseln, Abbruch, vergeben, lösen', async ({ page }, info) => {
    const variant = info.project.name === 'mobile' ? 2 : 1
    await reset('steamer', info)
    const twin = await reset('steamtwin', info)
    // Die SteamID 3 gehört schon dem Zwilling
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.insert(s.externalIdentity).values({ memberId: twin.memberId!, provider: 'steam', externalId: steamId(variant, 3), via: 'E2E', confirmedAt: new Date() })
    }
    finally {
      await pool.end()
    }

    await login(page, 'steamer', info)
    expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key: 'shop.arsenal', stage: 'su' } })).status()).toBe(200)

    // Ohne Steam: Hinweis auf dem Dashboard mit Knopf
    await page.goto('/portal')
    await expect(page.getByTestId('dash-steam')).toContainText('Stufe 0')
    await page.goto('/portal/konto')
    const card = page.getByTestId('steam-link')
    await expect(card.getByTestId('steam-link-state')).toHaveText('nicht verknüpft')
    if (SHOTS) await card.screenshot({ path: `${SHOTS}/steam-konto-leer-${info.project.name}.png` })

    // Verknüpfen
    await steamAs(page, steamId(variant, 1))
    await card.getByTestId('steam-connect').click()
    await expect(toast(page, 'Steam-Konto verknüpft')).toBeVisible()
    await expect(page).toHaveURL(/\/portal\/konto$/)
    await expect(card.getByTestId('steam-link-state')).toHaveText('verknüpft')
    await expect(card.getByTestId('steam-link-id')).toHaveText(steamId(variant, 1))
    await expect(card.getByTestId('steam-link-id')).toHaveAttribute('href', `https://steamcommunity.com/profiles/${steamId(variant, 1)}`)
    if (SHOTS) await card.screenshot({ path: `${SHOTS}/steam-konto-verknuepft-${info.project.name}.png` })

    // Anderes Steam-Konto: ersetzt das alte
    await steamAs(page, steamId(variant, 2))
    await card.getByTestId('steam-relink').click()
    await expect(toast(page, 'Steam-Konto verknüpft')).toBeVisible()
    await expect(card.getByTestId('steam-link-id')).toHaveText(steamId(variant, 2))

    // Abbruch bei Steam ändert nichts
    await steamAs(page, 'cancel')
    await card.getByTestId('steam-relink').click()
    await expect(toast(page, 'abgebrochen')).toBeVisible()
    await expect(card.getByTestId('steam-link-id')).toHaveText(steamId(variant, 2))

    // SteamID eines anderen Mitglieds
    await steamAs(page, steamId(variant, 3))
    await card.getByTestId('steam-relink').click()
    await expect(toast(page, 'schon mit einem anderen Mitglied')).toBeVisible()
    await expect(card.getByTestId('steam-link-id')).toHaveText(steamId(variant, 2))

    // Gefälschte Rückkehr ohne eigenen state (z. B. ein fremder Link): nichts passiert
    const forged = new URLSearchParams({
      'state': 'fremd',
      'openid.ns': 'http://specs.openid.net/auth/2.0',
      'openid.mode': 'id_res',
      'openid.claimed_id': `https://steamcommunity.com/openid/id/${steamId(variant, 4)}`,
    })
    await page.goto(`/auth/steam/callback?${forged}`)
    await expect(toast(page, 'nicht bestätigt')).toBeVisible()
    await expect(card.getByTestId('steam-link-id')).toHaveText(steamId(variant, 2))

    // Dashboard ohne Hinweis
    await page.goto('/portal')
    await expect(page.getByTestId('dash-timeline')).toBeVisible()
    await expect(page.getByTestId('dash-steam')).toHaveCount(0)

    // Lösen mit Rückfrage
    await page.goto('/portal/konto')
    await card.getByTestId('steam-unlink').click()
    await expect(card.getByTestId('steam-unlink-confirm')).toContainText('Stufe 0')
    if (SHOTS) await card.screenshot({ path: `${SHOTS}/steam-konto-loesen-${info.project.name}.png` })
    await card.getByTestId('steam-unlink-yes').click()
    await expect(toast(page, 'Verknüpfung gelöst')).toBeVisible()
    await expect(card.getByTestId('steam-link-state')).toHaveText('nicht verknüpft')
  })
})

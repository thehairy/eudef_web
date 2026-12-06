import { type BrowserContext, expect, type Page, type TestInfo } from '@playwright/test'
import { callsignOf, discordIdOf, type PersonKey, variantOf } from './fixtures.ts'
import { openDb, resetPerson } from './seed.ts'

export const hasDb = !!(process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)

/** Person für diesen Test auf den Ausgangszustand setzen */
export async function reset(key: PersonKey, info: TestInfo) {
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    return await resetPerson(db, key, variantOf(info.project.name))
  }
  finally {
    await pool.end()
  }
}

export function who(key: PersonKey, info: TestInfo) {
  const variant = variantOf(info.project.name)
  return { discordId: discordIdOf(key, variant), callsign: callsignOf(key, variant) }
}

/** Legt fest, wen die Discord-Attrappe anmeldet (Cookie gilt für alle Ports von 127.0.0.1) */
export async function actAs(context: BrowserContext, discordIdOrDeny: string) {
  await context.addCookies([{ name: 'discord_mock', value: discordIdOrDeny, domain: '127.0.0.1', path: '/' }])
}

/** Kompletter Login über die Startkarte */
export async function login(page: Page, key: PersonKey, info: TestInfo, opts: { remember?: boolean } = {}) {
  await actAs(page.context(), who(key, info).discordId)
  await page.goto('/login')
  const remember = page.getByRole('checkbox', { name: 'Angemeldet bleiben' })
  if (opts.remember === false) await remember.click()
  await page.getByRole('link', { name: 'Mit Discord anmelden' }).click()
  await page.waitForURL(url => !url.pathname.startsWith('/auth/'))
}

/**
 * Auf schmalen Bildschirmen (Handy-Lauf) ist die Portal-Navigation eingeklappt und schließt sich bei jedem Seitenwechsel:
 * vor dem Zugriff auf Menüpunkte den Menüknopf drücken. Ab 900 px gibt es keinen Knopf und es passiert nichts.
 */
export async function openNav(page: Page) {
  if ((page.viewportSize()?.width ?? 1280) >= 900) return
  const toggle = page.getByTestId('menu-toggle')
  await expect(async () => {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 })
  }).toPass()
}

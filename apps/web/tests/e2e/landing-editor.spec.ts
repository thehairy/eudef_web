import { expect, test } from '@playwright/test'
import { eq, schema } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * 06.10 Landingpage (Superuser „Herold“): Baustein aus der Bibliothek einfügen, Prüfliste sperrt Veröffentlichen,
 * Autosave, Veröffentlichen, Ergebnis auf der Startseite (Menü + Inhalt), Version wiederherstellen.
 * Die Landingpage gibt es nur einmal: nur im Desktop-Lauf, am Ende zurück auf den Startstand.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

async function cleanup() {
  const { db, pool } = openDb(url())
  try {
    await db.delete(schema.setting).where(eq(schema.setting.key, 'landing.draft'))
    await db.delete(schema.landingVersion)
    await db.delete(schema.upload).where(eq(schema.upload.kind, 'landing'))
  }
  finally {
    await pool.end()
  }
}

test.describe('06.10 Landingpage', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'default' })

  test('Baustein einfügen, prüfen, veröffentlichen, wiederherstellen', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Landingpage gibt es nur einmal: nur im Desktop-Lauf')
    await cleanup()
    try {
      await reset('herald', info)
      await login(page, 'herald', info)
      await page.goto('/portal/admin/landingpage')
      await expect(page.getByTestId('admin-landing')).toBeVisible()
      await expect(page.getByRole('link', { name: '06.5 Portal & Rechte' })).toBeVisible()
      await expect(page.getByTestId('admin-tab-landingpage')).toHaveAttribute('aria-current', 'page')
      await expect(page.getByTestId('landing-state')).toHaveText(/Veröffentlicht/)

      // Häufige Fragen einfügen: leer → Fehler in der Prüfliste, Veröffentlichen gesperrt
      await page.getByTestId('landing-add-faq').click()
      const faq = page.getByTestId('landing-edit-faq')
      await expect(faq).toBeVisible()
      await expect(page.getByTestId('landing-issue-error').first()).toBeVisible()
      await expect(page.getByTestId('landing-publish')).toBeDisabled()

      await faq.getByTestId('landing-field-title').fill('Fragen zur Probe')
      await faq.getByTestId('landing-item-0-q').fill('Brauche ich DLCs?')
      await faq.getByTestId('landing-item-0-a').fill('Nein, für Hauptevents nicht.')
      await faq.getByTestId('landing-tab-sicht').click()
      await faq.getByTestId('landing-menu').fill('Fragen')
      await expect(page.getByTestId('landing-issue-error')).toHaveCount(0)
      await expect(page.getByTestId('landing-save-status')).toHaveText(/Entwurf gespeichert/)

      // Vorschau zeigt den Baustein sofort
      const preview = page.getByTestId('landing-preview')
      await expect(preview.getByTestId('landing-block-faq')).toContainText('Brauche ich DLCs?')

      // Öffentlich erst nach „Veröffentlichen“
      expect(await (await page.request.get('/api/public/landing')).text()).not.toContain('Fragen zur Probe')
      await page.getByTestId('landing-publish').click()
      await expect(page.getByText('Landingpage veröffentlicht.').first()).toBeVisible()
      await expect(page.getByTestId('landing-state')).toHaveText(/Veröffentlicht/)
      await expect(page.getByTestId('landing-versions').getByRole('listitem')).toHaveCount(1)

      await page.goto('/')
      await expect(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Fragen' })).toHaveAttribute('href', /^#b/)
      await expect(page.getByRole('heading', { name: 'Fragen zur Probe' })).toBeVisible()
      await expect(page.getByTestId('landing-block-faq')).toContainText('Brauche ich DLCs?')
      await expect(page.getByRole('heading', { name: 'Unser Konzept' })).toBeVisible()

      // Baustein entfernen, veröffentlichen, dann die erste Version wiederherstellen
      await page.goto('/portal/admin/landingpage')
      await page.getByTestId('landing-edit-faq').getByTestId('landing-open').click()
      await page.getByTestId('landing-edit-faq').getByTestId('landing-remove').click()
      await expect(page.getByTestId('landing-state')).toHaveText(/Entwurf/)
      await page.getByTestId('landing-publish').click()
      await expect(page.getByTestId('landing-versions').getByRole('listitem')).toHaveCount(2)
      expect(await (await page.request.get('/api/public/landing')).text()).not.toContain('Fragen zur Probe')

      await page.getByTestId('landing-versions').getByRole('button', { name: 'Wiederherstellen' }).click()
      await expect(page.getByTestId('landing-edit-faq')).toBeVisible()
      await expect(page.getByTestId('landing-state')).toHaveText(/Entwurf/)
      await page.getByTestId('landing-publish').click()
      await expect(page.getByTestId('landing-versions')).toContainText('Wiederhergestellt aus Version')
      expect(await (await page.request.get('/api/public/landing')).text()).toContain('Fragen zur Probe')
    }
    finally {
      await cleanup()
    }
  })

  test('Hintergrund beim Scrollen wählen und veröffentlichen', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Landingpage gibt es nur einmal: nur im Desktop-Lauf')
    await cleanup()
    try {
      await reset('herald', info)
      await login(page, 'herald', info)
      await page.goto('/portal/admin/landingpage')
      const card = page.getByTestId('landing-background')
      await expect(card.getByTestId('landing-bg-none')).toHaveAttribute('aria-checked', 'true')
      await expect(page.getByTestId('landing-preview').getByTestId('landing-backdrop')).toHaveCount(0)

      await card.getByTestId('landing-bg-topo').click()
      await card.getByTestId('landing-bg-k3').click()
      await card.getByTestId('landing-bg-glass').click()
      await expect(page.getByTestId('landing-preview').getByTestId('landing-backdrop')).toHaveAttribute('data-fx', 'topo')
      await expect(page.getByTestId('landing-save-status')).toHaveText(/Entwurf gespeichert/)
      await page.getByTestId('landing-publish').click()
      await expect(page.getByTestId('landing-state')).toHaveText(/Veröffentlicht/)

      const pub = await (await page.request.get('/api/public/landing')).json() as { bg: unknown }
      expect(pub.bg).toEqual({ fx: 'topo', k: 3, reveal: false, glass: true })
      await page.goto('/')
      await expect(page.getByTestId('landing-backdrop')).toHaveAttribute('data-fx', 'topo')
      await expect(page.locator('[data-landing-root]')).toHaveClass(/lfx-glass/)
    }
    finally {
      await cleanup()
    }
  })

  test('ohne Recht kein Zugriff', async ({ page }, info) => {
    await reset('recruit', info)
    await login(page, 'recruit', info)
    const res = await page.request.put('/api/admin/landing/draft', { data: { page: { blocks: [] } } })
    expect([401, 403]).toContain(res.status())
  })
})

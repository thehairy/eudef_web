import { expect, test } from '@playwright/test'
import { hasDb, login, reset } from './support/login.ts'

/*
 * Portal nicht vorne (Fenster ohne Fokus oder Tab versteckt): Countdown, Nachladen und CSS-Animationen pausieren,
 * damit Videos in anderen Tabs nicht ruckeln. Headless-Browser haben immer Fokus, deshalb wird der Fokusverlust
 * hier nachgestellt (document.hasFocus + blur/focus).
 */
test.describe('Portal im Hintergrund', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Countdown und Animationen halten an und laufen beim Zurückkommen weiter', async ({ page }, info) => {
    test.skip(info.project.name !== 'chromium', 'Countdown steht nur in der Desktop-Kopfzeile')
    await reset('chief', info)
    await login(page, 'chief', info)
    await page.goto('/portal')
    const html = page.locator('html')
    await expect(html).not.toHaveClass(/eu-inactive/)

    // Zählt, wie oft sich der Countdown-Text in 2,5 s ändert
    const ticks = () => page.evaluate(() => new Promise<number>((resolve) => {
      const el = document.querySelector('[data-testid="countdown"]')!
      let n = 0
      const obs = new MutationObserver(() => n++)
      obs.observe(el, { characterData: true, childList: true, subtree: true })
      setTimeout(() => {
        obs.disconnect()
        resolve(n)
      }, 2500)
    }))

    // Vorne: der Countdown (Testmission aus dem globalen Seed) zählt jede Sekunde
    await expect(page.getByTestId('countdown')).not.toHaveText('–')
    expect(await ticks()).toBeGreaterThanOrEqual(2)

    await page.evaluate(() => {
      document.hasFocus = () => false
      window.dispatchEvent(new Event('blur'))
    })
    await expect(html).toHaveClass(/eu-inactive/)
    expect(await ticks()).toBe(0)
    const state = await page.evaluate(() => getComputedStyle(document.body).animationPlayState)
    expect(state).toBe('paused')

    await page.evaluate(() => {
      document.hasFocus = () => true
      window.dispatchEvent(new Event('focus'))
    })
    await expect(html).not.toHaveClass(/eu-inactive/)
    expect(await ticks()).toBeGreaterThanOrEqual(2)
  })
})

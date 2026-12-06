import { expect, test } from '@playwright/test'
import { eq, schema } from '@eudef/db'
import { hasDb, login, reset, who } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Benachrichtigungscenter: Glocke oben rechts, Seite /portal/benachrichtigungen, Versenden mit notify.send,
 * Pflicht-Bestätigung. Rundnachrichten gehen an alle Testpersonen; deshalb ohne Bestätigungspflicht und am Ende
 * zurückgezogen. Die Pflicht-Bestätigung bekommt nur der „Hörer“ (direkt in der Datenbank).
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

async function personalAck(callsign: string, title: string) {
  const { db, pool } = openDb(url())
  try {
    const [m] = await db.select({ id: schema.member.id }).from(schema.member).where(eq(schema.member.callsign, callsign))
    const [res] = await db.insert(schema.notification).values({ kind: 'system', title, body: 'Bitte lesen und bestätigen.', requiresAck: true })
    await db.insert(schema.notificationReceipt).values({ notificationId: res.insertId, memberId: m!.id })
  }
  finally {
    await pool.end()
  }
}

test.describe('Benachrichtigungen', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'serial' })

  test('versenden, an der Glocke sehen, lesen, Pflicht bestätigen, zurückziehen', async ({ browser }, info) => {
    const title = `E2E-Ankündigung ${info.project.name} ${Date.now().toString(36)}`
    await reset('crier', info)
    await reset('listener', info)

    // Ohne notify.send kein Reiter „Versenden“
    const listener = await browser.newPage()
    await login(listener, 'listener', info)
    await listener.goto('/portal/benachrichtigungen')
    await expect(listener.getByRole('heading', { name: 'Benachrichtigungen', level: 1 })).toBeVisible()
    await expect(listener.getByTestId('notify-tab-send')).toHaveCount(0)

    // Herold schickt eine Ankündigung an alle
    const crier = await browser.newPage()
    await login(crier, 'crier', info)
    await crier.goto('/portal')
    await crier.getByTestId('notification-bell').click()
    await crier.getByRole('link', { name: '+ Benachrichtigung senden' }).click()
    const form = crier.getByTestId('notify-form')
    await form.getByLabel('Titel').fill(title)
    await form.getByLabel('Text').fill('Zeile eins\nZeile zwei')
    await form.getByLabel('Link im Portal (optional)').fill('/portal/lexikon')
    await crier.getByTestId('notify-send').click()
    await crier.getByTestId('notify-send').click()
    const sent = crier.getByTestId('notify-sent').filter({ hasText: title })
    await expect(sent).toBeVisible()
    await expect(sent).toContainText('Gelesen')

    // Hörer sieht sie an der Glocke und im Center
    await listener.goto('/portal')
    await expect(listener.getByTestId('notification-count')).toBeVisible()
    await listener.getByTestId('notification-bell').click()
    const item = listener.getByTestId('notification-item').filter({ hasText: title })
    await expect(item).toContainText('Ankündigung')
    await item.click()
    await listener.waitForURL('**/portal/lexikon')
    await listener.goto('/portal/benachrichtigungen')
    await expect(listener.getByTestId('notification-entry').filter({ hasText: title })).toContainText('Zeile zwei')

    // Herold sieht, dass der Hörer gelesen hat
    await crier.reload()
    await sent.getByRole('button', { name: 'Wer fehlt noch?' }).click()
    await expect(sent.getByTestId('notify-outstanding')).not.toContainText(who('listener', info).callsign)

    // Pflicht-Bestätigung liegt über dem Portal, bis bestätigt
    const ackTitle = `E2E-Pflicht ${info.project.name} ${Date.now().toString(36)}`
    await personalAck(who('listener', info).callsign, ackTitle)
    await listener.goto('/portal/missionen')
    const gate = listener.getByTestId('notification-ack-gate')
    await expect(gate).toContainText(ackTitle)
    await listener.goto('/portal/lexikon')
    await expect(gate).toBeVisible()
    await gate.getByTestId('notification-ack').click()
    await expect(gate).toHaveCount(0)
    await listener.reload()
    await expect(listener.getByTestId('notification-ack-gate')).toHaveCount(0)

    // Zurückziehen: verschwindet beim Hörer
    await sent.getByRole('button', { name: 'Zurückziehen' }).click()
    await sent.getByRole('button', { name: 'Wirklich zurückziehen' }).click()
    await expect(sent).toContainText('Zurückgezogen')
    await listener.goto('/portal/benachrichtigungen')
    await expect(listener.getByTestId('notification-entry').filter({ hasText: title })).toHaveCount(0)
  })

  test('an eine Auswahl senden: Chips für Personen, Berechtigungen nur bei Systemnachrichten', async ({ browser }, info) => {
    const title = `E2E-Auswahl ${info.project.name} ${Date.now().toString(36)}`
    await reset('crier', info)
    await reset('listener', info)
    const crier = await browser.newPage()
    await login(crier, 'crier', info)
    await crier.goto('/portal/benachrichtigungen?tab=senden')
    const form = crier.getByTestId('notify-form')
    await form.getByLabel('Titel').fill(title)
    await form.getByLabel('Text').fill('Nur für dich')
    await crier.getByTestId('notify-to-select').click()
    await expect(crier.getByTestId('notify-permissions')).toHaveCount(0)
    await expect(crier.getByTestId('notify-send')).toBeDisabled()
    await form.getByLabel('Art').selectOption('system')
    await expect(crier.getByTestId('notify-permissions')).toBeVisible()
    const listenerName = who('listener', info).callsign
    await form.getByRole('combobox', { name: 'Person hinzufügen' }).selectOption({ label: listenerName })
    await expect(crier.getByTestId('notify-members')).toContainText(listenerName)
    await expect(crier.getByTestId('notify-reach')).toHaveText('1 Person')
    await crier.getByTestId('notify-send').click()
    await crier.getByTestId('notify-send').click()
    const sent = crier.getByTestId('notify-sent').filter({ hasText: title })
    await expect(sent.getByTestId('notify-sent-to')).toHaveText(`An: ${listenerName}`)
    await expect(sent).toContainText('0 / 1')

    const listener = await browser.newPage()
    await login(listener, 'listener', info)
    await listener.goto('/portal/benachrichtigungen')
    await expect(listener.getByTestId('notification-entry').filter({ hasText: title })).toContainText('Nur für dich')
    await sent.getByRole('button', { name: 'Zurückziehen' }).click()
    await sent.getByRole('button', { name: 'Wirklich zurückziehen' }).click()
    await expect(sent).toContainText('Zurückgezogen')
  })
})

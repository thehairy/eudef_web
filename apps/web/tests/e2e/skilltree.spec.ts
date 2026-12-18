import { expect, test } from '@playwright/test'
import { eq, inArray, like, schema as s } from '@eudef/db'
import { MOCK_PORT } from './support/fixtures.ts'
import { hasDb, login, reset, who } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Skilltree (LMS) Stufe 1 gegen die Attrappe: Superuser richtet die Anbindung ein und testet sie, ein Mitglied fragt
 * die Verknüpfung im Konto an, ein Ausbilder sieht nach und bestätigt, danach zeigt das Profil Level und Punkte.
 * Mit SHOT_DIR entstehen dabei Screenshots.
 */
/** Test-Meilensteine löschen; Skilltree-Meldungen mit Bedingung darauf zuerst (ihre Bedingung hält den Meilenstein) */
async function dropE2eMilestones(db: ReturnType<typeof openDb>['db'], name = 'E2E-Funklehrgang-%') {
  const ms = await db.select({ id: s.milestone.id }).from(s.milestone).where(like(s.milestone.name, name))
  if (!ms.length) return
  const conds = await db.select({ id: s.skilltreeReportCondition.reportId }).from(s.skilltreeReportCondition).where(inArray(s.skilltreeReportCondition.milestoneId, ms.map(m => m.id)))
  if (conds.length) await db.delete(s.skilltreeReport).where(inArray(s.skilltreeReport.id, conds.map(c => c.id)))
  await db.delete(s.milestone).where(inArray(s.milestone.id, ms.map(m => m.id)))
}

const shot = async (page: import('@playwright/test').Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true })
}

test.describe('Skilltree-Anbindung', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('einrichten, verknüpfen, bestätigen, Fortschritt anzeigen', async ({ browser }, info) => {
    // Die Anbindung ist eine globale Einstellung: Desktop und Handy gleichzeitig würden sich gegenseitig überschreiben
    test.skip(info.project.name === 'mobile', 'nur Desktop (globale Einstellung)')
    const { memberId: adminId } = await reset('lmsadmin', info)
    await reset('lmsmentor', info)
    const { memberId: learnerId } = await reset('learner', info)
    const username = 'e2e-lernender'
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.delete(s.setting).where(eq(s.setting.key, 'skilltree'))
      // Reste eines abgebrochenen Laufs (Phase-3-Meilenstein, Phase-4-Meldung daran)
      await dropE2eMilestones(db)
      await db.delete(s.skilltreeLink).where(eq(s.skilltreeLink.username, username))
      await db.delete(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, learnerId!))
    }
    finally {
      await pool.end()
    }

    // 1. Superuser: Adresse + Projekt mit Secret eintragen, speichern, testen
    const admin = await browser.newPage()
    await login(admin, 'lmsadmin', info)
    await admin.goto('/portal/admin/skilltree')
    await expect(admin.getByTestId('st-state')).toHaveText('Aus')
    await admin.getByTestId('st-enabled').click()
    await admin.getByTestId('st-url').fill(`http://127.0.0.1:${MOCK_PORT}/skilltree`)
    await admin.getByTestId('st-project-add').click()
    const project = admin.getByTestId('st-project').first()
    await project.getByTestId('st-project-id').fill('e2e-grundausbildung')
    await project.getByTestId('st-project-name').fill('Grundausbildung')
    await project.getByTestId('st-project-secret').fill('e2e-geheim')
    // zweites Projekt anlegen und nach oben sortieren, dann wieder entfernen
    await admin.getByTestId('st-project-add').click()
    const second = admin.getByTestId('st-project').nth(1)
    await second.getByTestId('st-project-id').fill('e2e-zweitprojekt')
    await second.getByTestId('st-project-up').click()
    await expect(admin.getByTestId('st-project').first().getByTestId('st-project-id')).toHaveValue('e2e-zweitprojekt')
    await expect(admin.getByTestId('st-project').first().getByTestId('st-project-up')).toBeDisabled()
    await admin.getByTestId('st-project').first().getByRole('button', { name: 'Entfernen' }).click()
    await admin.getByTestId('st-save').click()
    await expect(admin.getByTestId('st-state')).toHaveText('An')
    await admin.getByTestId('st-test-user').fill(username)
    await admin.getByTestId('st-test').click()
    await expect(admin.getByTestId('st-test-result')).toContainText('Skilltree erreichbar')
    await expect(admin.getByTestId('st-test-result')).toContainText('e2e-grundausbildung: Token ok · 450 Punkte · Level 2')
    await shot(admin, '1-adminpanel-verbindung')
    // Secret kommt nie zurück in den Browser
    await admin.reload()
    await expect(admin.getByTestId('st-project-secret')).toHaveValue('')

    // Phase 4: Meldung testen – 5.0 verlangt XSRF, das Portal versucht es erst ohne, dann mit
    const rep = admin.getByTestId('st-report')
    await expect(rep.getByTestId('st-report-project')).toHaveValue('e2e-grundausbildung')
    await admin.getByTestId('st-test-user').fill(username)
    await rep.getByTestId('st-report-skill').fill('sitrep')
    await rep.getByTestId('st-report-run').click()
    const repResult = rep.getByTestId('st-report-result')
    await expect(repResult).toContainText('(Token + XSRF)')
    await expect(repResult).toContainText('Angerechnet, +150 Punkte.')
    await expect(repResult).toContainText('Abgeschlossen: Funker (Badge)')
    await expect(repResult.getByTestId('st-report-attempt')).toHaveCount(2)
    await expect(repResult.getByTestId('st-report-attempt').first()).toContainText('nur Token: 403')
    await expect(repResult.getByTestId('st-report-after')).toContainText('· erreicht')
    await rep.getByTestId('st-report-skill').fill('relais')
    await rep.getByTestId('st-report-run').click()
    await expect(repResult).toContainText('Nicht angerechnet.')
    await expect(repResult).toContainText('Skill was submitted for approval')
    await rep.scrollIntoViewIfNeeded()
    await shot(admin, '1b-meldung-testen')
    await admin.getByTestId('st-test-user').fill('')

    // 2. Mitglied: Verknüpfung im Konto anfragen
    const learner = await browser.newPage()
    await login(learner, 'learner', info)
    await learner.goto('/portal/konto')
    const card = learner.getByTestId('skilltree-link')
    await card.getByTestId('skilltree-username').fill(username.toUpperCase())
    await card.getByTestId('skilltree-request').click()
    await expect(card.getByTestId('skilltree-link-state')).toHaveText('wartet auf Bestätigung')
    await card.scrollIntoViewIfNeeded()
    await shot(learner, '2-konto-angefragt')
    // vor der Bestätigung: im Profil nur der Hinweis, keine Zahlen
    await learner.goto('/portal/profil?tab=ausb')
    await expect(learner.getByTestId('skilltree-progress')).toContainText('Verknüpfung mit dem Skilltree angefragt (e2e-lernender)')
    await expect(learner.getByTestId('skilltree-level')).toHaveCount(0)
    // Lernansicht (05.2): ohne bestätigte Verknüpfung nur der Hinweis, und das Portal gibt kein LMS-Token heraus
    await learner.goto('/portal/skilltree')
    await expect(learner.getByTestId('skilltree-display-unlinked')).toContainText('wartet noch auf die Bestätigung')
    await expect(learner.getByTestId('skilltree-display-host')).toHaveCount(0)
    expect((await learner.request.get('/api/account/skilltree/token?project=e2e-grundausbildung')).status()).toBe(403)

    // 3. Ausbilder: nachsehen und bestätigen
    const mentor = await browser.newPage()
    await login(mentor, 'lmsmentor', info)
    await mentor.goto('/portal/admin/skilltree')
    // Ausbilder dürfen die Verbindung nicht ändern
    await expect(mentor.getByTestId('st-url')).toHaveCount(0)
    const row = mentor.getByTestId('st-request-row').filter({ hasText: who('learner', info).callsign })
    await expect(row).toContainText(username)
    await row.getByTestId('st-probe-btn').click()
    await expect(row.getByTestId('st-probe')).toHaveText('Grundausbildung: Level 2, 450 P.')
    await shot(mentor, '3-adminpanel-anfrage')
    await row.getByTestId('st-confirm').click()
    await expect(mentor.getByTestId('st-link-row').filter({ hasText: who('learner', info).callsign })).toBeVisible()
    // Im Profil anderer sehen Ausbilder den Fortschritt, aber nicht den Login (E-Mail) – das dürfen nur Superuser
    await mentor.goto(`/portal/mitglieder/${learnerId}?tab=ausb`)
    await expect(mentor.getByTestId('skilltree-level')).toHaveText('2')
    await expect(mentor.getByTestId('skilltree-progress')).not.toContainText(username)
    await mentor.close()

    // 4. Mitglied: Fortschritt im Profil
    await learner.goto('/portal/profil?tab=ausb')
    const prog = learner.getByTestId('skilltree-progress')
    await expect(prog.getByTestId('skilltree-project')).toContainText('Grundausbildung')
    await expect(prog.getByTestId('skilltree-level')).toHaveText('2')
    await expect(prog).toContainText('450 / 1.200 Punkte · 38 %')
    await expect(prog.getByTestId('skilltree-rank')).toHaveText('Platz 2 / 12')
    await expect(prog.getByTestId('skilltree-pending-count')).toHaveText('1 offen')
    // kompakt: Details erst nach dem Aufklappen
    await expect(prog.getByTestId('skilltree-project-body')).toHaveCount(0)
    await shot(learner, '4a-profil-kompakt')
    await prog.getByTestId('skilltree-project-toggle').click()
    await expect(prog.getByTestId('skilltree-project-toggle')).toHaveAttribute('aria-expanded', 'true')
    await expect(prog.getByTestId('skilltree-subjects')).toContainText('Funk')
    await expect(prog.getByTestId('skilltree-subjects')).toContainText('2 / 3 Skills · 60 %')
    await expect(prog.getByTestId('skilltree-badges')).toContainText('ABZEICHEN · 1 / 2')
    await expect(prog.getByTestId('skilltree-badges')).toContainText('Ersthelfer · 1/3')
    // neueste zuerst, Skills aus Gruppen eingerechnet
    await expect(prog.getByTestId('skilltree-recent').getByRole('listitem').first()).toContainText('SITREP')
    await expect(prog.getByTestId('skilltree-recent')).toContainText('Tourniquet · Erste Hilfe')
    await expect(prog.getByTestId('skilltree-pending')).toContainText('Relais')
    await shot(learner, '4-profil-ausbildungen')
    // 5. 05.2: die Lernansicht des LMS ist die Hauptansicht (kein iFrame des ganzen LMS mehr), dazu ein Link ins LMS
    await learner.goto('/portal/skilltree?tab=lernen')
    await expect(learner.getByTestId('skilltree-frame')).toHaveCount(0)
    await expect(learner.getByTestId('skilltree-tab-lms')).toHaveCount(0)
    // erst Platzhalter, dann die fertig aufgebaute Ansicht (Höhe der Attrappe: 900 px)
    const host = learner.getByTestId('skilltree-display-host')
    await expect(host).toHaveAttribute('data-ready', 'true')
    await expect(learner.getByTestId('skilltree-display-loading')).toHaveCount(0)
    expect((await host.boundingBox())?.height).toBeGreaterThanOrEqual(900)
    const frame = host.locator('iframe')
    await expect(frame).toHaveAttribute('src', /\/skilltree\/static\/clientPortal\/index\.html/)
    await expect(learner.frameLocator('[data-testid="skilltree-display-host"] iframe').getByRole('heading')).toHaveText('E2E Lernansicht')
    await shot(learner, '5-lernansicht')
    await expect(host.locator('iframe')).toHaveCount(1)
    const open = learner.getByTestId('skilltree-open')
    await expect(open).toHaveAttribute('target', '_blank')
    expect(new URL(String(await open.getAttribute('href'))).origin).toBe(new URL(String(await frame.getAttribute('src'))).origin)
    const token = await learner.request.get('/api/account/skilltree/token?project=e2e-grundausbildung')
    expect(token.status()).toBe(200)
    expect(token.headers()['cache-control']).toBe('no-store')
    expect(await token.json()).toEqual({ access_token: `st-${username}` })
    expect((await learner.request.get('/api/account/skilltree/token?project=gibt-es-nicht')).status()).toBe(404)

    // 6. Phase 3: Meilenstein im Ausbildungscenter an einen Skill hängen, abgleichen → im Profil abgehakt
    const ms = `E2E-Funklehrgang-${Date.now().toString(36)}`
    await admin.goto('/portal/admin/rollen?tab=ausbildung')
    const area = admin.getByTestId('tc-area').filter({ hasText: 'E2E-Bereich' })
    await area.getByTestId('tc-area-toggle').click()
    await area.getByTestId('tc-milestone-new').fill(ms)
    await area.getByTestId('tc-milestone-add').click()
    const msRow = area.getByTestId('tc-milestone').filter({ has: admin.getByRole('textbox', { name: `Name von ${ms}` }) })
    await msRow.getByTestId('tc-milestone-lms').click()
    const editor = msRow.getByTestId('tc-lms-editor')
    await expect(editor.getByTestId('tc-lms-project')).toHaveValue('e2e-grundausbildung')
    await editor.getByTestId('tc-lms-pick').selectOption('skill|sitrep')
    await editor.getByTestId('tc-lms-save').click()
    await expect(msRow.getByTestId('tc-milestone-lms')).toHaveText('Skilltree: SITREP')
    await shot(admin, '6-ausbildungscenter-skilltree')
    // WUN-52: Skilltree-Skill direkt als Bedingung einer Ausbildungsregel (nur Editor; Vergabe prüft der Integrationstest,
    // Speichern hier würde mit training.spec an der globalen Regelliste kollidieren)
    {
      const role = area.getByTestId('tc-role').first()
      await role.getByRole('button').first().click()
      await role.getByTestId('tc-rule-add').click()
      const rule = role.getByTestId('tc-rule').last()
      const cond = rule.getByTestId('tc-condition').first()
      await cond.getByRole('combobox', { name: 'Art der Bedingung' }).selectOption('lms')
      await expect(cond.getByTestId('tc-condition-lms-project')).toHaveValue('e2e-grundausbildung')
      await cond.getByTestId('tc-condition-lms-item').selectOption('skill|sitrep')
      await expect(rule).toContainText('Wenn Skilltree-Skill „SITREP“')
      await cond.getByTestId('tc-condition-lms-item').selectOption('badge|funker')
      await expect(rule).toContainText('Wenn Skilltree-Abzeichen „Funker“')
      await rule.scrollIntoViewIfNeeded()
      await shot(admin, '6b-regel-skilltree-skill')
      await rule.getByRole('button', { name: 'Regel löschen' }).click()
    }
    // Phase 4: Skilltree-Meldung „wenn Meilenstein“ – vor dem Abgleich anlegen, damit die Meldung erst danach fällig wird
    await area.getByTestId('tc-report-add').click()
    const rEd = area.getByTestId('tc-report-editor')
    await expect(rEd.getByTestId('tc-report-project')).toHaveValue('e2e-grundausbildung')
    await rEd.getByTestId('tc-report-skill').selectOption('funkdisziplin')
    await rEd.getByTestId('tc-report-condition-kind').first().selectOption('milestone')
    await rEd.getByRole('combobox', { name: 'Meilenstein' }).selectOption({ label: ms })
    await rEd.getByTestId('tc-report-condition-add').click()
    await rEd.getByTestId('tc-report-condition-join').click()
    await rEd.getByTestId('tc-report-condition-kind').nth(1).selectOption('roleEvents')
    await rEd.getByTestId('tc-report-condition-amount').last().fill('25')
    await rEd.getByTestId('tc-report-condition-amount').last().blur()
    await expect(rEd).toContainText(`Wenn Meilenstein „${ms}“ oder mind. 25 Einsätze als`)
    await rEd.scrollIntoViewIfNeeded()
    await shot(admin, '7b-skilltree-meldung-editor')
    await rEd.getByTestId('tc-report-save').click()
    await expect(admin.locator('[data-slot="title"]', { hasText: 'Skilltree-Meldung „Funkdisziplin“ gespeichert.' })).toBeVisible()
    const report = area.getByTestId('tc-report').filter({ hasText: ms })
    await expect(report.getByTestId('tc-report-counts')).toHaveText('0 gemeldet · 0 Genehmigung')
    await area.getByTestId('tc-lms-sync').click()
    await expect(admin.locator('[data-slot="title"]', { hasText: /Abgleich fertig: [1-9]\d* Meilenstein/ })).toBeVisible()
    await learner.goto('/portal/profil?tab=ausb')
    const got = learner.getByTestId('training-milestone').filter({ hasText: ms })
    await expect(got).toContainText('erreicht 20.11.2026')
    await expect(got).toContainText('Skilltree: SITREP')
    await expect(got.getByTestId('training-milestone-lms')).toBeVisible()
    await got.scrollIntoViewIfNeeded()
    await shot(learner, '7-profil-meilenstein')
    // BUG-31: Verbindungen › Skilltree – „Skills prüfen“ fragt sofort ab und zeigt den Stand je Skill; „Jetzt abgleichen“ für alle
    {
      const mentor = await browser.newPage()
      await login(mentor, 'lmsmentor', info)
      await mentor.goto('/portal/admin/skilltree')
      const linkRow = mentor.getByTestId('st-link-row').filter({ hasText: who('learner', info).callsign })
      await linkRow.getByTestId('st-check-btn').click()
      const result = mentor.getByTestId('st-check')
      await expect(result.getByTestId('st-check-summary')).toContainText('0 neu eingetragen')
      const sitrep = result.getByTestId('st-check-item').filter({ hasText: 'SITREP' })
      await expect(sitrep).toContainText(`Meilenstein „${ms}“`)
      await expect(sitrep.getByTestId('st-check-lms')).toHaveText(/erreicht/i)
      await expect(sitrep.getByTestId('st-check-stored')).toHaveText(/seit 20\.11\.2026/i)
      await result.scrollIntoViewIfNeeded()
      await shot(mentor, '7c-skills-pruefen')
      await mentor.getByTestId('st-sync').click()
      await expect(mentor.locator('[data-slot="title"]', { hasText: /^Abgleich fertig: \d+ Meilenstein/ })).toBeVisible()
      await mentor.close()
    }
    // Phase 4: jetzt erfüllt der Lernende die Meldung → einmal ins LMS (Attrappe verlangt XSRF wie 5.0)
    await area.getByTestId('tc-reports-sync').click()
    await expect(admin.locator('[data-slot="title"]', { hasText: 'Fertig: 1 gemeldet, 0 zur Genehmigung.' })).toBeVisible()
    await expect(report.getByTestId('tc-report-counts')).toHaveText('1 gemeldet · 0 Genehmigung')
    await report.scrollIntoViewIfNeeded()
    await shot(admin, '8-skilltree-meldung')
    await area.getByTestId('tc-reports-sync').click()
    await expect(admin.locator('[data-slot="title"]', { hasText: 'Fertig: 0 gemeldet, 0 zur Genehmigung.' })).toBeVisible()
    // Rücknahme im Skilltree (18.12.2026): „Jetzt abgleichen“ zeigt weggefallene Skills, entfernt erst nach Bestätigung
    const mock = `http://127.0.0.1:${MOCK_PORT}/skilltree-mock/revoke?user=${encodeURIComponent(username)}&skill=sitrep`
    expect((await admin.request.post(`${mock}&on=1`)).ok()).toBe(true)
    try {
      await admin.goto('/portal/admin/skilltree')
      await admin.getByTestId('st-sync').click()
      const rv = admin.getByTestId('st-revoke-preview')
      const item = rv.getByTestId('st-revoke-item').filter({ hasText: 'SITREP' })
      await expect(item).toContainText(who('learner', info).callsign)
      await expect(item).toContainText(`Meilenstein „${ms}“ wieder offen`)
      await expect(item.getByRole('checkbox')).toBeChecked()
      await admin.getByTestId('st-revoke-apply').click()
      await expect(admin.getByTestId('st-revoke-confirm')).toBeVisible()
      await rv.scrollIntoViewIfNeeded()
      await shot(admin, '10-ruecknahme-bestaetigen')
      await admin.getByTestId('st-revoke-confirm').click()
      await expect(admin.locator('[data-slot="title"]', { hasText: /^[1-9]\d* Eintrag\/Einträge entfernt\./ })).toBeVisible()
      await expect(rv.getByTestId('st-revoke-item').filter({ hasText: 'SITREP' })).toHaveCount(0)
      // Meilenstein wieder offen, mit Glocke an den Lernenden
      await learner.goto('/portal/profil?tab=ausb')
      await expect(learner.getByTestId('training-milestone').filter({ hasText: ms })).not.toContainText('erreicht 20.11.2026')
    }
    finally {
      await admin.request.post(`${mock}&on=0`)
    }
    {
      const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
      try {
        await dropE2eMilestones(db, ms)
      }
      finally {
        await pool.end()
      }
    }
    // Phase 4: Ausbildungsmission mit LMS-Skill; nach dem AAR hakt der Lehrgangsleiter „bestanden“ ab → sofort gemeldet
    let missionId: number
    {
      const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
      try {
        await db.delete(s.operation).where(eq(s.operation.title, 'E2E-Funklehrgang Abschluss'))
        await db.delete(s.mission).where(eq(s.mission.title, 'E2E-Funklehrgang Abschluss'))
        const [ar] = await db.select({ id: s.area.id }).from(s.area).where(eq(s.area.name, 'E2E-Bereich'))
        const startsAt = new Date('2026-11-25T18:00:00Z')
        const [mi] = await db.insert(s.mission).values({ type: 'training', status: 'ended', title: 'E2E-Funklehrgang Abschluss', mapName: 'E2E-Insel', startsAt, endsAt: new Date('2026-11-25T21:00:00Z'), publishedAt: startsAt, signupOpensAt: new Date('2026-11-18T18:00:00Z') })
        missionId = mi.insertId
        await db.insert(s.missionTraining).values({ missionId, areaId: ar!.id, trainerId: null, contents: ['Funkdisziplin'] })
        await db.insert(s.missionZeus).values({ missionId, memberId: adminId!, position: 1 })
        await db.insert(s.missionUptier).values([{ missionId, stage: 1, at: new Date('2026-11-22T18:00:00Z') }, { missionId, stage: 2, at: new Date('2026-11-24T18:00:00Z') }])
        await db.insert(s.missionSkill).values({ missionId, lmsProjectId: 'e2e-grundausbildung', lmsSkillId: 'funkdisziplin', lmsName: 'Funkdisziplin' })
        const [op] = await db.insert(s.operation).values({ missionId, type: 'training', title: 'E2E-Funklehrgang Abschluss', date: '2026-11-25' })
        await db.insert(s.participation).values({ operationId: op.insertId, memberId: learnerId!, roleName: 'Teilnehmer', areaId: ar!.id })
      }
      finally {
        await pool.end()
      }
    }
    const lead = await browser.newPage()
    await login(lead, 'lmsmentor', info)
    await lead.goto(`/portal/missionen/${missionId}?tab=aar`)
    const pass = lead.getByTestId('skill-pass')
    await expect(pass).toContainText('Funkdisziplin')
    const passRow = pass.getByTestId('skill-pass-row').filter({ hasText: who('learner', info).callsign })
    await passRow.getByRole('checkbox').click()
    await expect(lead.locator('[data-slot="title"]', { hasText: 'Bestanden: 1 Person(en). Skilltree: 1 eingetragen.' })).toBeVisible()
    await expect(passRow.getByTestId('skill-pass-status')).toHaveText('IM SKILLTREE')
    await expect(passRow.getByRole('checkbox')).toBeDisabled()
    await pass.scrollIntoViewIfNeeded()
    await shot(lead, '9-ausbildung-bestanden')
    await lead.close()
    // Skills an der Mission ändern (Event-Details bearbeiten): zweiten Skill hinzufügen
    await admin.goto(`/portal/missionen/${missionId}`)
    await admin.getByTestId('mission-actions').click()
    await admin.getByRole('menuitem', { name: /Event-Details bearbeiten/ }).click()
    const picker = admin.getByTestId('training-skills')
    await expect(picker.getByTestId('training-skill')).toHaveCount(1)
    await picker.getByTestId('training-skill-pick').selectOption('sitrep')
    await picker.getByTestId('training-skill-add').click()
    await expect(picker.getByTestId('training-skill')).toHaveCount(2)
    await picker.scrollIntoViewIfNeeded()
    await shot(admin, '9a-mission-skills-bearbeiten')
    await admin.getByTestId('details-save').click()
    await expect(admin.getByText('Event-Details gespeichert.', { exact: true })).toBeVisible()
    await admin.getByRole('tab', { name: /After Action Report/ }).click()
    await expect(admin.getByTestId('skill-pass').getByRole('button', { name: 'Alle bestanden' })).toHaveCount(2)
    // der Lernende sieht es, kann aber nichts ändern
    await learner.goto(`/portal/missionen/${missionId}?tab=aar`)
    await expect(learner.getByTestId('skill-pass').getByTestId('skill-pass-status')).toHaveText('IM SKILLTREE')
    await expect(learner.getByTestId('skill-pass').getByRole('button', { name: 'Alle bestanden' })).toHaveCount(0)
    {
      const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
      try {
        await db.delete(s.operation).where(eq(s.operation.missionId, missionId))
        await db.delete(s.mission).where(eq(s.mission.id, missionId))
      }
      finally {
        await pool.end()
      }
    }
    await learner.goto('/portal/konto')
    await expect(learner.getByTestId('skilltree-link-state')).toHaveText('verknüpft')
    await admin.goto(`/portal/mitglieder/${learnerId}?tab=ausb`)
    await expect(admin.getByTestId('skilltree-progress')).toContainText(`Konto ${username}`)
    await admin.close()
    await learner.close()
  })
})

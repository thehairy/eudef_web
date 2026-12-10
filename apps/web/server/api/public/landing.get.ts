import { defaultLandingPage, visibleLandingBlocks } from '@eudef/domain'
import { landingToday, publicLanding } from '../../lib/landing'

/**
 * Bausteine der Landingpage, die die anfragende Person heute sieht (Gäste und Mitglieder getrennt, 06.10).
 * Ohne Datenbank der Startstand, damit die Seite immer erscheint.
 */
export default defineEventHandler(async (event) => {
  let member = false
  try {
    member = (await getAuth(event))?.state === 'member'
    return await publicLanding(useDb(), { member })
  }
  catch (error) {
    console.error('[public/landing]', error)
    const page = defaultLandingPage()
    return { blocks: visibleLandingBlocks(page, { member, today: landingToday() }), bg: page.bg }
  }
})

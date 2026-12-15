import { loadMemberCard, loadSettings } from '../../lib/accounts'
import { roleCheckEnabled } from '../../lib/discord'
import { featuresFor } from '../../lib/feature-flags'
import { navFor } from '../../lib/portal-nav'

/**
 * Wer bin ich und was darf ich sehen? Für Navigation und Weiterleitung im Browser.
 * Verstecken im Menü ist kein Schutz: Jede Aktion prüft der Server selbst.
 */
export default defineEventHandler(async (event) => {
  const auth = await getAuth(event)
  if (!auth) return { state: 'anonymous' as const }

  const db = useDb()
  const discord = {
    id: auth.discordId,
    name: auth.discord?.name ?? '',
    onServer: auth.discord?.onServer ?? false,
    hasMemberRole: auth.discord?.hasMemberRole ?? false,
    checkedAt: auth.discord?.checkedAt ?? null,
    roleCheck: roleCheckEnabled(await useDiscordConfig()),
  }

  // „Bist du das?“: Callsign, Rang, Laufbahn, Posten der gefundenen Akte
  const pending = auth.state === 'confirm' && auth.identity ? await loadMemberCard(db, auth.identity.memberId) : null

  let member = null
  let settings = null
  if (auth.memberId !== null) {
    const m = await requireMember(event, ['member', 'locked', 'discharged'])
    member = {
      id: m.card.id,
      callsign: m.card.callsign,
      rank: m.card.rank,
      career: m.card.career,
      posts: m.card.posts,
      orgUnit: m.card.orgUnit,
      isSuperuser: auth.state === 'member' && m.card.isSuperuser,
      permissions: m.permissions,
    }
    settings = await loadSettings(db, auth.memberId)
  }

  return {
    state: auth.state,
    discord,
    member,
    pending: pending && { callsign: pending.callsign, rank: pending.rank, rankInsignia: pending.rankInsignia, career: pending.career, posts: pending.posts },
    claim: auth.claim && { callsign: auth.claim.callsign, createdAt: auth.claim.createdAt },
    discharge: auth.state === 'discharged' && member
      ? await loadMemberCard(db, member.id).then(c => ({ on: c?.dischargedOn ?? null, reason: c?.dischargeReason ?? null }))
      : null,
    settings: settings && { accent: settings.accent, slotView: settings.slotView },
    // 07 Feature-Schalter: was die Person sieht (useFeature), welche Teile „BETA“ tragen
    features: await featuresFor(db, auth.state === 'member' && member ? { id: member.id, isSuperuser: member.isSuperuser } : null),
    // Adminpanel › Portal & Rechte › Navigation: Reihenfolge, Bezeichnungen, was die Person nicht sieht/öffnen darf
    nav: await navFor(db, auth.state === 'member' && member ? { id: member.id, isSuperuser: member.isSuperuser } : null),
    /* Entwicklerportal › 08: Ansicht als Mitglied (Band oben, nur lesen); `member` oben ist dann das Mitglied */
    viewAs: auth.viewAs && { callsign: auth.viewAs.callsign, viewer: auth.viewAs.viewerCallsign, until: auth.viewAs.until.toISOString() },
  }
})

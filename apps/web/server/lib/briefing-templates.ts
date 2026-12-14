/**
 * Briefing-Textbausteine und Phasen-Vorlagen: ein Satz für alle (Einstellung `briefingTemplates`, Recht
 * `slots.templates`; ohne Eintrag die Demo-Vorgaben) und je Mitglied ein eigener Satz (`member_briefing_template`).
 * Dazu die Aufbau-Vorlagen des Briefing-Baukastens (`layouts`, WUN-62) und im Satz für alle die Standard-Vorlage je
 * Missionstyp (`layoutDefaults`). Form und Bereinigung in @eudef/domain briefing.ts und briefing-blocks.ts.
 */
import { eq, schema as s } from '@eudef/db'
import { type BriefingTemplates, defaultBriefingTemplates, normalizeBriefingTemplates } from '@eudef/domain'
import type { Actor } from './member-admin.ts'
import type { Db } from './people.ts'

export const BRIEFING_TEMPLATES_KEY = 'briefingTemplates'

/** Vorlagen für alle; `custom` = im Adminpanel geändert (sonst Demo-Vorgaben) */
export async function loadGlobalBriefingTemplates(db: Db): Promise<{ templates: BriefingTemplates, custom: boolean }> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, BRIEFING_TEMPLATES_KEY))
  return row ? { templates: normalizeBriefingTemplates(row.value), custom: true } : { templates: defaultBriefingTemplates(), custom: false }
}

export async function saveGlobalBriefingTemplates(db: Db, actor: Actor, value: unknown) {
  const templates = normalizeBriefingTemplates(value)
  await db.insert(s.setting).values({ key: BRIEFING_TEMPLATES_KEY, value: templates, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value: templates, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'briefing.templates.save', entity: 'setting', entityId: BRIEFING_TEMPLATES_KEY, data: { blocks: templates.blocks.length, phases: templates.phases.length, layouts: templates.layouts?.length ?? 0 } })
  return { templates, custom: true }
}

/** Zurück auf die Demo-Vorgaben */
export async function resetGlobalBriefingTemplates(db: Db, actor: Actor) {
  await db.delete(s.setting).where(eq(s.setting.key, BRIEFING_TEMPLATES_KEY))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'briefing.templates.reset', entity: 'setting', entityId: BRIEFING_TEMPLATES_KEY, data: {} })
  return { templates: defaultBriefingTemplates(), custom: false }
}

export async function loadOwnBriefingTemplates(db: Db, memberId: number): Promise<BriefingTemplates> {
  const [row] = await db.select({ value: s.memberBriefingTemplate.value }).from(s.memberBriefingTemplate).where(eq(s.memberBriefingTemplate.memberId, memberId))
  return row ? normalizeBriefingTemplates(row.value) : { blocks: [], phases: [] }
}

export async function saveOwnBriefingTemplates(db: Db, memberId: number, value: unknown): Promise<BriefingTemplates> {
  // Standard je Missionstyp gibt es nur im Satz für alle
  const { layoutDefaults: _ignored, ...templates } = normalizeBriefingTemplates(value)
  if (!templates.blocks.length && !templates.phases.length && !templates.layouts?.length) {
    await db.delete(s.memberBriefingTemplate).where(eq(s.memberBriefingTemplate.memberId, memberId))
    return templates
  }
  await db.insert(s.memberBriefingTemplate).values({ memberId, value: templates })
    .onDuplicateKeyUpdate({ set: { value: templates } })
  return templates
}

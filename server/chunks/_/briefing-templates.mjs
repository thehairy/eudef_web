import { V as setting, L as auditLog, bj as defaultBriefingTemplates, bk as normalizeBriefingTemplates, bl as memberBriefingTemplate } from '../nitro/nitro.mjs';
import { eq } from 'drizzle-orm';

const BRIEFING_TEMPLATES_KEY = "briefingTemplates";
async function loadGlobalBriefingTemplates(db) {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, BRIEFING_TEMPLATES_KEY));
  return row ? { templates: normalizeBriefingTemplates(row.value), custom: true } : { templates: defaultBriefingTemplates(), custom: false };
}
async function saveGlobalBriefingTemplates(db, actor, value) {
  var _a, _b;
  const templates = normalizeBriefingTemplates(value);
  await db.insert(setting).values({ key: BRIEFING_TEMPLATES_KEY, value: templates, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: templates, updatedById: actor.id } });
  await db.insert(auditLog).values({ actorId: actor.id, action: "briefing.templates.save", entity: "setting", entityId: BRIEFING_TEMPLATES_KEY, data: { blocks: templates.blocks.length, phases: templates.phases.length, layouts: (_b = (_a = templates.layouts) == null ? void 0 : _a.length) != null ? _b : 0 } });
  return { templates, custom: true };
}
async function resetGlobalBriefingTemplates(db, actor) {
  await db.delete(setting).where(eq(setting.key, BRIEFING_TEMPLATES_KEY));
  await db.insert(auditLog).values({ actorId: actor.id, action: "briefing.templates.reset", entity: "setting", entityId: BRIEFING_TEMPLATES_KEY, data: {} });
  return { templates: defaultBriefingTemplates(), custom: false };
}
async function loadOwnBriefingTemplates(db, memberId) {
  const [row] = await db.select({ value: memberBriefingTemplate.value }).from(memberBriefingTemplate).where(eq(memberBriefingTemplate.memberId, memberId));
  return row ? normalizeBriefingTemplates(row.value) : { blocks: [], phases: [] };
}
async function saveOwnBriefingTemplates(db, memberId, value) {
  var _a;
  const { layoutDefaults: _ignored, ...templates } = normalizeBriefingTemplates(value);
  if (!templates.blocks.length && !templates.phases.length && !((_a = templates.layouts) == null ? void 0 : _a.length)) {
    await db.delete(memberBriefingTemplate).where(eq(memberBriefingTemplate.memberId, memberId));
    return templates;
  }
  await db.insert(memberBriefingTemplate).values({ memberId, value: templates }).onDuplicateKeyUpdate({ set: { value: templates } });
  return templates;
}

export { loadOwnBriefingTemplates as a, saveOwnBriefingTemplates as b, loadGlobalBriefingTemplates as l, resetGlobalBriefingTemplates as r, saveGlobalBriefingTemplates as s };
//# sourceMappingURL=briefing-templates.mjs.map

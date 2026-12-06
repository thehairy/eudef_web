import { u as useRuntimeConfig } from '../nitro/nitro.mjs';
import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import { sql } from 'drizzle-orm';
import { int, datetime, date, boolean, varchar, mysqlEnum, decimal, smallint, mysqlTable, mediumtext, json, text, primaryKey, index, tinyint, check, uniqueIndex } from 'drizzle-orm/mysql-core';

const pk = () => int({ unsigned: true }).autoincrement().primaryKey();
const fk = () => int({ unsigned: true });
const instant = () => datetime({ mode: "date", fsp: 3 });
const day = () => date({ mode: "string" });
const hours = () => decimal({ precision: 7, scale: 2, mode: "number" });
const factor = () => decimal({ precision: 5, scale: 3, mode: "number" });
const createdAt = () => instant().notNull().default(sql`(CURRENT_TIMESTAMP(3))`);
const updatedAt = () => instant().notNull().default(sql`(CURRENT_TIMESTAMP(3))`).$onUpdate(() => /* @__PURE__ */ new Date());
const sortOrder = () => smallint({ unsigned: true }).notNull().default(0);
const flag = () => boolean().notNull().default(false);
const name = (length = 128) => varchar({ length });
const hexColor = () => varchar({ length: 7 });
const UNLOCK_LEVELS = ["X", "1", "2", "N"];
const unlockLevel = () => mysqlEnum(UNLOCK_LEVELS);
const EVENT_TYPES = ["main_event", "off_duty", "drill", "training"];
const eventType = () => mysqlEnum(EVENT_TYPES);

const catalogMap = mysqlTable("catalog_map", {
  id: pk(),
  name: name(64).notNull().unique(),
  /** Biom bestimmt das Kartenmotiv: insel, tropen, wald, winter, steppe, wueste … */
  biome: varchar({ length: 16 }).notNull(),
  /** Hochgeladenes Kartenbild: /api/maps/<id>/image?v=…; leer = erzeugtes Motiv nach Gelände */
  image: varchar({ length: 255 }),
  sort: sortOrder()
});
const catalogMapImage = mysqlTable("catalog_map_image", {
  mapId: fk().primaryKey().references(() => catalogMap.id, { onDelete: "cascade" }),
  mime: varchar({ length: 32 }).notNull(),
  data: mediumtext().notNull(),
  updatedAt: updatedAt()
});
const catalogDlc = mysqlTable("catalog_dlc", {
  id: pk(),
  name: name(64).notNull().unique(),
  sort: sortOrder()
});
const catalogLoadout = mysqlTable("catalog_loadout", {
  id: pk(),
  name: name(128).notNull().unique(),
  sort: sortOrder()
});
const catalogRadio = mysqlTable("catalog_radio", {
  id: pk(),
  name: name(64).notNull().unique(),
  /** Standardgerät für neue Funknetze (Demo `radioDefault`) */
  isDefault: flag(),
  sort: sortOrder()
});
const modset = mysqlTable("modset", {
  id: pk(),
  version: varchar({ length: 32 }).notNull(),
  coreName: name(128).notNull(),
  additionalName: name(128).notNull(),
  updatedOn: day(),
  updatedById: fk().references(() => member.id, { onDelete: "set null" }),
  updatedAt: updatedAt()
});
const modsetItem = mysqlTable("modset_item", {
  id: pk(),
  kind: mysqlEnum(["core", "dlc"]).notNull(),
  name: name(255).notNull(),
  workshopId: varchar({ length: 32 }),
  /** Nur DLC: Steam-App-ID; workshopId ist dann die Compat-Workshop-ID */
  steamAppId: varchar({ length: 32 }),
  compatName: varchar({ length: 255 }),
  sort: sortOrder()
});
const modsetGroup = mysqlTable("modset_group", {
  id: pk(),
  name: name(128).notNull(),
  exactlyOne: flag(),
  sort: sortOrder()
});
const modsetOption = mysqlTable("modset_option", {
  id: pk(),
  groupId: fk().notNull().references(() => modsetGroup.id, { onDelete: "cascade" }),
  name: name(255).notNull(),
  /** Ohne Workshop-ID für Spieler gesperrt */
  workshopId: varchar({ length: 32 }),
  description: text(),
  /** Abhängigkeiten und Compats, die automatisch mitkommen: [{ n, id }] */
  dependencies: json().$type(),
  sort: sortOrder()
});
const changelogEntry = mysqlTable("changelog_entry", {
  id: pk(),
  date: day().notNull(),
  title: varchar({ length: 255 }).notNull(),
  tags: json().$type().notNull(),
  items: json().$type().notNull(),
  createdAt: createdAt()
});
const setting = mysqlTable("setting", {
  key: varchar({ length: 64 }).primaryKey(),
  value: json().notNull(),
  updatedAt: updatedAt(),
  updatedById: fk().references(() => member.id, { onDelete: "set null" })
});

const area = mysqlTable("area", {
  id: pk(),
  code: varchar({ length: 16 }).notNull().unique(),
  name: name(64).notNull(),
  color: hexColor().notNull(),
  sort: sortOrder()
});
const areaTransfer = mysqlTable("area_transfer", {
  fromAreaId: fk().notNull().references(() => area.id, { onDelete: "cascade" }),
  toAreaId: fk().notNull().references(() => area.id, { onDelete: "cascade" }),
  factor: factor().notNull()
}, (t) => [primaryKey({ columns: [t.fromAreaId, t.toAreaId] })]);
const role = mysqlTable("role", {
  id: pk(),
  name: name(64).notNull().unique(),
  /** Normalisierter Schlüssel wie in der Demo („stvgrpfhr“) für Import und Abgleich */
  slug: varchar({ length: 64 }).notNull().unique(),
  areaId: fk().notNull().references(() => area.id),
  hint: varchar({ length: 255 }).notNull().default(""),
  /** Grundfreigabe: ohne eigene Freigabe fest besetzbar (Einsteigerslot) */
  baseUnlock: flag(),
  disabled: flag(),
  sort: sortOrder()
});
const unlock = mysqlTable("unlock", {
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  roleId: fk().notNull().references(() => role.id, { onDelete: "cascade" }),
  level: unlockLevel().notNull(),
  source: varchar({ length: 16 })
}, (t) => [primaryKey({ columns: [t.memberId, t.roleId] }), index("unlock_role_idx").on(t.roleId)]);
const unlockRule = mysqlTable("unlock_rule", {
  id: pk(),
  ifRoleId: fk().notNull().references(() => role.id, { onDelete: "cascade" }),
  ifLevels: varchar({ length: 16 }).notNull(),
  thenLevel: unlockLevel().notNull(),
  sort: sortOrder()
});
const unlockRuleTarget = mysqlTable("unlock_rule_target", {
  ruleId: fk().notNull().references(() => unlockRule.id, { onDelete: "cascade" }),
  roleId: fk().notNull().references(() => role.id, { onDelete: "cascade" })
}, (t) => [primaryKey({ columns: [t.ruleId, t.roleId] })]);

const teamSet = mysqlTable("team_set", {
  id: pk(),
  name: name().notNull(),
  isStandard: flag(),
  /** Eigene Vorlage eines Mitglieds (nur für diese Person sichtbar) */
  ownerMemberId: fk().references(() => member.id, { onDelete: "cascade" }),
  sort: sortOrder(),
  createdAt: createdAt()
});
const GROUP_KINDS = ["fuehrung", "gruppe", "unterstuetzung", "trupp", "ausbildung"];
const slotGroup = mysqlTable("slot_group", {
  id: pk(),
  teamSetId: fk().references(() => teamSet.id, { onDelete: "cascade" }),
  missionId: fk().references(() => mission.id, { onDelete: "cascade" }),
  /** Nur Presets: Besitzer eines eigenen Presets */
  ownerMemberId: fk().references(() => member.id, { onDelete: "cascade" }),
  /** Kennung innerhalb der Slotliste, z. B. „alpha“, „fox“, „zeus“ */
  key: varchar({ length: 32 }).notNull(),
  name: name().notNull(),
  kind: mysqlEnum(GROUP_KINDS).notNull(),
  side: varchar({ length: 16 }).notNull().default(""),
  /** an / bei Bedarf / aus */
  mode: mysqlEnum(["on", "on_demand", "off"]).notNull().default("on"),
  /** Vom Zeus freigegeben („bei Bedarf“ geöffnet) */
  isOpen: flag(),
  note: varchar({ length: 512 }).notNull().default(""),
  sort: sortOrder()
}, (t) => [
  index("slot_group_team_set_idx").on(t.teamSetId),
  index("slot_group_mission_idx").on(t.missionId)
]);
const slotSquad = mysqlTable("slot_squad", {
  id: pk(),
  groupId: fk().notNull().references(() => slotGroup.id, { onDelete: "cascade" }),
  key: varchar({ length: 8 }).notNull(),
  name: name().notNull(),
  note: varchar({ length: 512 }).notNull().default(""),
  sort: sortOrder()
}, (t) => [uniqueIndex("slot_squad_group_key_uq").on(t.groupId, t.key)]);
const slot = mysqlTable("slot", {
  id: pk(),
  groupId: fk().notNull().references(() => slotGroup.id, { onDelete: "cascade" }),
  /** Trupp-Kennung: '' ohne Trupp, 'L' Gruppenführung, sonst slot_squad.key */
  squadKey: varchar({ length: 8 }).notNull().default(""),
  roleId: fk().notNull().references(() => role.id),
  /** Bereich, auf den der Slot bucht (Standard: Bereich der Rolle) */
  areaId: fk().notNull().references(() => area.id),
  condition: json().$type(),
  /** Feste Besetzung */
  fixedMemberId: fk().references(() => member.id, { onDelete: "set null" }),
  /** Buddyteam 1–5 */
  buddyTeam: tinyint({ unsigned: true }),
  note: varchar({ length: 512 }).notNull().default(""),
  sort: sortOrder()
}, (t) => [
  index("slot_group_sort_idx").on(t.groupId, t.sort),
  check("slot_buddy_team_chk", sql`${t.buddyTeam} IS NULL OR ${t.buddyTeam} BETWEEN 1 AND 5`)
]);
const slotDlc = mysqlTable("slot_dlc", {
  slotId: fk().notNull().references(() => slot.id, { onDelete: "cascade" }),
  dlcId: fk().notNull().references(() => catalogDlc.id, { onDelete: "cascade" })
}, (t) => [primaryKey({ columns: [t.slotId, t.dlcId] })]);
const slotLimit = mysqlTable("slot_limit", {
  id: pk(),
  scope: mysqlEnum(["mission", "team", "gruppe", "trupp", "fuehrung"]).notNull(),
  /** true = jede Rolle einzeln zählen („je Rolle“), false = alle Rollen zusammen */
  perRole: flag(),
  min: smallint({ unsigned: true }),
  max: smallint({ unsigned: true }),
  note: varchar({ length: 255 }).notNull().default(""),
  sort: sortOrder()
});
const slotLimitRole = mysqlTable("slot_limit_role", {
  limitId: fk().notNull().references(() => slotLimit.id, { onDelete: "cascade" }),
  roleId: fk().notNull().references(() => role.id, { onDelete: "cascade" })
}, (t) => [primaryKey({ columns: [t.limitId, t.roleId] })]);

const MISSION_STATUS = ["draft", "pending_approval", "rejected", "published", "ended", "cancelled"];
const ABORT_HOURS = ["normal", "none", "partial", "core_inf"];
const mission = mysqlTable("mission", {
  id: pk(),
  /** Durchgehende Event-Nummer (#1, #2 …) über alle Arten, geteilt mit operation */
  eventNo: int().unique(),
  type: eventType().notNull(),
  status: mysqlEnum(MISSION_STATUS).notNull().default("draft"),
  title: name(255).notNull(),
  startsAt: instant().notNull(),
  endsAt: instant().notNull(),
  /** Geplantes Ende, wenn die Mission vorzeitig beendet wurde (`endsAt` ist dann das tatsächliche Ende) */
  plannedEndsAt: instant(),
  /** Abgebrochen: Zeitpunkt, Grund (optional) und Vorschlag für die Stunden im AAR */
  abortedAt: instant(),
  abortReason: varchar({ length: 512 }).notNull().default(""),
  abortHours: mysqlEnum(ABORT_HOURS),
  mapId: fk().references(() => catalogMap.id, { onDelete: "set null" }),
  /** Karte als Freitext, wenn sie nicht im Katalog steht */
  mapName: varchar({ length: 128 }).notNull().default(""),
  loadoutId: fk().references(() => catalogLoadout.id, { onDelete: "set null" }),
  builderId: fk().references(() => member.id, { onDelete: "set null" }),
  createdById: fk().references(() => member.id, { onDelete: "set null" }),
  /** Anmeldung (Slots) öffnet */
  signupOpensAt: instant(),
  publishedAt: instant(),
  /** „Slotlimits überschreiben“ */
  limitsOverridden: flag(),
  /** Team-Vorlage, aus der die Slotliste stammt (Vergleich für die Genehmigung) */
  sourceTeamSetId: fk().references(() => teamSet.id, { onDelete: "set null" }),
  changedById: fk().references(() => member.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (t) => [index("mission_starts_at_idx").on(t.startsAt), index("mission_status_idx").on(t.status)]);
const missionZeus = mysqlTable("mission_zeus", {
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  position: tinyint({ unsigned: true }).notNull()
}, (t) => [primaryKey({ columns: [t.missionId, t.memberId] }), uniqueIndex("mission_zeus_position_uq").on(t.missionId, t.position)]);
const missionDlc = mysqlTable("mission_dlc", {
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  dlcId: fk().notNull().references(() => catalogDlc.id, { onDelete: "cascade" })
}, (t) => [primaryKey({ columns: [t.missionId, t.dlcId] })]);
const missionUptier = mysqlTable("mission_uptier", {
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  stage: tinyint({ unsigned: true }).notNull(),
  at: instant().notNull()
}, (t) => [primaryKey({ columns: [t.missionId, t.stage] })]);
const missionTraining = mysqlTable("mission_training", {
  missionId: fk().primaryKey().references(() => mission.id, { onDelete: "cascade" }),
  areaId: fk().notNull().references(() => area.id),
  trainerId: fk().references(() => member.id, { onDelete: "set null" }),
  contents: json().$type().notNull()
});
const briefing = mysqlTable("briefing", {
  missionId: fk().primaryKey().references(() => mission.id, { onDelete: "cascade" }),
  data: json().$type().notNull(),
  updatedAt: updatedAt(),
  updatedById: fk().references(() => member.id, { onDelete: "set null" })
});
const briefingAttachment = mysqlTable("briefing_attachment", {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  title: varchar({ length: 128 }).notNull(),
  mime: varchar({ length: 32 }).notNull(),
  bytes: int({ unsigned: true }).notNull(),
  data: mediumtext().notNull(),
  sort: sortOrder(),
  uploadedById: fk().references(() => member.id, { onDelete: "set null" }),
  createdAt: createdAt()
}, (t) => [index("briefing_attachment_mission_idx").on(t.missionId)]);
const missionApproval = mysqlTable("mission_approval", {
  missionId: fk().primaryKey().references(() => mission.id, { onDelete: "cascade" }),
  snapshot: json().$type().notNull(),
  /** Bereits genehmigte Abweichungen */
  approvedKeys: json().$type().notNull(),
  approvedById: fk().references(() => member.id, { onDelete: "set null" }),
  approvedAt: instant()
});
const missionRejection = mysqlTable("mission_rejection", {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  reason: text().notNull(),
  rejectedById: fk().references(() => member.id, { onDelete: "set null" }),
  rejectedAt: createdAt(),
  /** Hinweis auf dem Dashboard des Erstellers gesehen */
  seenAt: instant()
});
const SIGNUP_STATUS = ["yes", "later", "no", "reserve", "leave"];
const signup = mysqlTable("signup", {
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  status: mysqlEnum(SIGNUP_STATUS).notNull(),
  comment: varchar({ length: 512 }).notNull().default(""),
  updatedAt: updatedAt()
}, (t) => [primaryKey({ columns: [t.missionId, t.memberId] }), index("signup_member_idx").on(t.memberId)]);
const slotAssignment = mysqlTable("slot_assignment", {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  slotId: fk().notNull().references(() => slot.id, { onDelete: "cascade" }),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  assignedAt: createdAt(),
  assignedById: fk().references(() => member.id, { onDelete: "set null" }),
  /** Vom Zeus eingeteilt bzw. bestätigt → fest unabhängig von der Freigabe */
  zeusConfirmedAt: instant(),
  zeusConfirmedById: fk().references(() => member.id, { onDelete: "set null" }),
  /** Automatisch durch die Zufallsverteilung gesetzt */
  random: flag()
}, (t) => [
  uniqueIndex("slot_assignment_slot_uq").on(t.slotId),
  uniqueIndex("slot_assignment_mission_member_uq").on(t.missionId, t.memberId)
]);
const slotLog = mysqlTable("slot_log", {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  slotId: fk().references(() => slot.id, { onDelete: "set null" }),
  memberId: fk().references(() => member.id, { onDelete: "set null" }),
  action: mysqlEnum(["take", "leave", "displaced", "take_over", "zeus_assign", "zeus_remove", "random", "slot_changed", "no_unlock", "auto", "zeus_confirm", "group_off"]).notNull(),
  /** Verdrängte bzw. vorherige Person (Übernehmen, Einteilen durch den Zeus) */
  previousMemberId: fk().references(() => member.id, { onDelete: "set null" }),
  actorId: fk().references(() => member.id, { onDelete: "set null" }),
  /** Beschreibung zum Zeitpunkt der Aktion (Slot kann später gelöscht werden) */
  label: varchar({ length: 255 }).notNull().default(""),
  at: createdAt()
}, (t) => [index("slot_log_mission_at_idx").on(t.missionId, t.at)]);
const dlcConfirmation = mysqlTable("dlc_confirmation", {
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  dlcId: fk().notNull().references(() => catalogDlc.id, { onDelete: "cascade" }),
  confirmedAt: createdAt()
}, (t) => [primaryKey({ columns: [t.missionId, t.memberId, t.dlcId] })]);
const drillAbsenceRequest = mysqlTable("drill_absence_request", {
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  reason: varchar({ length: 512 }).notNull().default(""),
  status: mysqlEnum(["pending", "approved", "rejected"]).notNull().default("pending"),
  requestedById: fk().references(() => member.id, { onDelete: "set null" }),
  requestedAt: createdAt(),
  decidedById: fk().references(() => member.id, { onDelete: "set null" }),
  decidedAt: instant(),
  decisionReason: varchar({ length: 512 }).notNull().default("")
}, (t) => [primaryKey({ columns: [t.missionId, t.memberId] })]);
const MISSION_LOG_KINDS = ["slots_changed", "approved", "rejected", "reset", "briefing", "details", "announcement", "published", "ended"];
const missionLog = mysqlTable("mission_log", {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: "cascade" }),
  kind: mysqlEnum(MISSION_LOG_KINDS).notNull(),
  text: text().notNull(),
  items: json().$type(),
  actorId: fk().references(() => member.id, { onDelete: "set null" }),
  at: createdAt()
}, (t) => [index("mission_log_mission_at_idx").on(t.missionId, t.at)]);
const missionDraft = mysqlTable("mission_draft", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  title: name(255).notNull().default(""),
  /** Geplanter Tag YYYY-MM-DD (Europe/Berlin), leer = noch offen */
  day: varchar({ length: 10 }).notNull().default(""),
  type: eventType().notNull(),
  data: json().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (t) => [index("mission_draft_member_idx").on(t.memberId)]);

const career = mysqlTable("career", {
  id: pk(),
  name: name(64).notNull().unique(),
  /** Anwärter und Reservist: feste Laufbahnen ohne Manöver-Pflicht */
  exemptFromDrills: flag(),
  sort: sortOrder()
});
const rankGroup = mysqlTable("rank_group", {
  id: pk(),
  key: varchar({ length: 16 }).notNull().unique(),
  name: name(64).notNull(),
  color: hexColor().notNull(),
  sort: sortOrder()
});
const rankTrack = mysqlTable("rank_track", {
  id: pk(),
  code: varchar({ length: 4 }).notNull().unique(),
  name: name(64).notNull(),
  careerId: fk().notNull().references(() => career.id),
  sort: sortOrder()
});
const rank = mysqlTable("rank", {
  id: pk(),
  trackId: fk().notNull().references(() => rankTrack.id),
  groupId: fk().notNull().references(() => rankGroup.id),
  name: name(64).notNull(),
  abbr: varchar({ length: 16 }).notNull().default(""),
  /** +KI: Kern-Infanterie-Stunden seit der letzten Beförderung */
  kiHours: hours().notNull().default(0),
  /** ΣKI: Kern-Infanterie gesamt */
  kiTotalHours: hours().notNull().default(0),
  leadHours: hours().notNull().default(0),
  platoonLeadHours: hours().notNull().default(0),
  missionSupportHours: hours().notNull().default(0),
  /** Faktor auf die reguläre Zeit; NULL = Vergabe unabhängig von der Zeit („/“) */
  minTimeFactor: factor(),
  /** Feste Tage ersetzen die Formel */
  fixedMinDays: smallint({ unsigned: true }),
  fixedRegularDays: smallint({ unsigned: true }),
  /** Ernennung statt Beförderung */
  appointment: flag(),
  func: varchar({ length: 128 }).notNull().default(""),
  note: varchar({ length: 255 }).notNull().default(""),
  /** Zusätzliche Anforderung zum manuellen Prüfen */
  extraRequirement: varchar({ length: 255 }).notNull().default(""),
  /** Pfad des Rangabzeichens (Upload) */
  insignia: varchar({ length: 255 }),
  sort: sortOrder()
}, (t) => [uniqueIndex("rank_track_name_uq").on(t.trackId, t.name), index("rank_track_sort_idx").on(t.trackId, t.sort)]);
const rankInsignia = mysqlTable("rank_insignia", {
  rankId: fk().primaryKey().references(() => rank.id, { onDelete: "cascade" }),
  mime: varchar({ length: 32 }).notNull(),
  data: mediumtext().notNull(),
  updatedAt: updatedAt()
});
const post = mysqlTable("post", {
  id: pk(),
  name: name(64).notNull().unique(),
  minRankId: fk().references(() => rank.id, { onDelete: "set null" }),
  sort: sortOrder()
});
const postCareer = mysqlTable("post_career", {
  postId: fk().notNull().references(() => post.id, { onDelete: "cascade" }),
  careerId: fk().notNull().references(() => career.id, { onDelete: "cascade" })
}, (t) => [primaryKey({ columns: [t.postId, t.careerId] })]);
const careerRule = mysqlTable("career_rule", {
  id: pk(),
  careerId: fk().notNull().unique().references(() => career.id, { onDelete: "cascade" }),
  minRankId: fk().references(() => rank.id, { onDelete: "set null" }),
  operationHours: hours(),
  operationAreaId: fk().references(() => area.id, { onDelete: "set null" }),
  trainingHours: hours(),
  trainingAreaId: fk().references(() => area.id, { onDelete: "set null" }),
  serviceDays: smallint({ unsigned: true })
});
const orgDepartment = mysqlTable("org_department", {
  id: pk(),
  kind: mysqlEnum(["command", "staff", "oe"]).notNull(),
  code: varchar({ length: 8 }).notNull().default(""),
  /** Stabsbereich S1–S3 */
  staffCode: varchar({ length: 8 }).notNull().default(""),
  name: name().notNull(),
  /** Führungsebene im NATO-Symbol (command, z. B. „I“) */
  echelon: varchar({ length: 8 }),
  sort: sortOrder()
});
const orgSection = mysqlTable("org_section", {
  id: pk(),
  departmentId: fk().notNull().references(() => orgDepartment.id, { onDelete: "cascade" }),
  name: name().notNull(),
  sort: sortOrder()
});
const orgPostSlot = mysqlTable("org_post_slot", {
  id: pk(),
  postId: fk().notNull().references(() => post.id, { onDelete: "cascade" }),
  departmentId: fk().references(() => orgDepartment.id, { onDelete: "set null" }),
  sectionId: fk().references(() => orgSection.id, { onDelete: "set null" }),
  title: varchar({ length: 128 }).notNull().default(""),
  target: smallint({ unsigned: true }).notNull().default(1),
  sort: sortOrder()
}, (t) => [uniqueIndex("org_post_slot_post_uq").on(t.postId)]);
const orgUnit = mysqlTable("org_unit", {
  id: pk(),
  kind: mysqlEnum(["oe", "reserve", "unassigned"]).notNull().default("oe"),
  name: name().notNull().unique(),
  color: hexColor(),
  /** Einheit im Organigramm; „Ohne Zuordnung“ hat keine */
  sectionId: fk().references(() => orgSection.id, { onDelete: "set null" }),
  /** Leiter-Posten („Leiter 1. OE“); Leitung = Inhaber */
  leadPostId: fk().references(() => post.id, { onDelete: "set null" }),
  sort: sortOrder()
});
const onboardingStep = mysqlTable("onboarding_step", {
  id: pk(),
  text: varchar({ length: 255 }).notNull(),
  sort: sortOrder(),
  createdAt: createdAt()
});

const operation = mysqlTable("operation", {
  id: pk(),
  eventNo: int().unique(),
  missionId: fk().unique().references(() => mission.id, { onDelete: "set null" }),
  type: eventType().notNull(),
  title: name(255).notNull(),
  date: day().notNull(),
  startsAt: instant(),
  endsAt: instant(),
  mapName: varchar({ length: 128 }).notNull().default(""),
  /** Gutschrift in Stunden (Missionszeit × Faktor) */
  creditHours: hours().notNull().default(0),
  /** Tatsächliche Dauer in Stunden; Grundlage der Ø Missionsdauer */
  durationHours: hours(),
  /** Offduty gewertet („Offduty-Zeiten werten“) */
  offDutyCounted: flag(),
  /** Missionsbauer; Name, wenn kein Mitglied zugeordnet werden kann (Import) */
  builderId: fk().references(() => member.id, { onDelete: "set null" }),
  builderName: varchar({ length: 64 }).notNull().default(""),
  createdAt: createdAt()
}, (t) => [index("operation_date_idx").on(t.date)]);
const operationSignup = mysqlTable("operation_signup", {
  id: pk(),
  operationId: fk().notNull().references(() => operation.id, { onDelete: "cascade" }),
  memberId: fk().references(() => member.id, { onDelete: "set null" }),
  displayName: varchar({ length: 64 }).notNull().default(""),
  status: mysqlEnum(SIGNUP_STATUS).notNull(),
  comment: varchar({ length: 512 }).notNull().default("")
}, (t) => [
  uniqueIndex("operation_signup_operation_member_uq").on(t.operationId, t.memberId),
  index("operation_signup_member_idx").on(t.memberId)
]);
const operationZeus = mysqlTable("operation_zeus", {
  operationId: fk().notNull().references(() => operation.id, { onDelete: "cascade" }),
  position: tinyint({ unsigned: true }).notNull(),
  memberId: fk().references(() => member.id, { onDelete: "set null" }),
  displayName: varchar({ length: 64 }).notNull().default("")
}, (t) => [primaryKey({ columns: [t.operationId, t.position] }), index("operation_zeus_member_idx").on(t.memberId)]);
const AAR_RESULTS = ["fulfilled", "partial", "failed"];
const aar = mysqlTable("aar", {
  id: pk(),
  operationId: fk().notNull().unique().references(() => operation.id, { onDelete: "cascade" }),
  status: mysqlEnum(["draft", "final"]).notNull().default("draft"),
  /** Ergebnis: erfüllt, teilweise erfüllt, nicht erfüllt (leer = nicht angegeben, z. B. Import) */
  result: mysqlEnum(AAR_RESULTS),
  summary: text(),
  /** Einsatzzeit-Gutschrift: Beginn, Ende, Faktor (über 0 bis 5, Standard 1) */
  creditStart: instant(),
  creditEnd: instant(),
  creditFactor: factor().notNull().default(1),
  /** Hinweise wie „Doppelte Missionszeit als Belohnung“ */
  notes: json().$type(),
  /** Manöver und Ausbildungen: zusätzliche Ausbildungszeit je Bereich für alle Teilnehmer */
  extraTraining: json().$type(),
  offDutyCount: int(),
  /** Pflicht-Feedback (Demo `fbReq`) */
  feedbackRequired: flag(),
  /** Mission abgebrochen: Stundenregel (leer = nicht abgebrochen) und Grund */
  abortHours: mysqlEnum(ABORT_HOURS),
  abortReason: varchar({ length: 512 }).notNull().default(""),
  authorId: fk().references(() => member.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  finalizedAt: instant()
}, (t) => [check("aar_credit_factor_chk", sql`${t.creditFactor} > 0 AND ${t.creditFactor} <= 5`)]);
const aarTimeline = mysqlTable("aar_timeline", {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: "cascade" }),
  time: varchar({ length: 5 }).notNull(),
  text: varchar({ length: 512 }).notNull(),
  sort: sortOrder()
});
const aarSlot = mysqlTable("aar_slot", {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: "cascade" }),
  groupName: name().notNull(),
  groupSide: varchar({ length: 16 }).notNull().default(""),
  groupSort: sortOrder(),
  squadKey: varchar({ length: 8 }).notNull().default(""),
  roleId: fk().references(() => role.id, { onDelete: "set null" }),
  roleName: name(64).notNull(),
  areaId: fk().references(() => area.id, { onDelete: "set null" }),
  memberId: fk().references(() => member.id, { onDelete: "set null" }),
  /** Anzeige, wenn kein Mitglied: „>21 Spieler“, „Ehemaliges Mitglied“, „Gelöschtes Mitglied #3“ */
  displayName: varchar({ length: 64 }).notNull().default(""),
  /** Freigabe beim Slotten */
  unlockLevel: unlockLevel(),
  /** Nicht erschienen */
  noShow: flag(),
  /** Bei Nicht-Erscheinen: entschuldigt (E) oder unentschuldigt (U); leer = unbekannt (Altdaten) */
  absence: mysqlEnum(["excused", "unexcused"]),
  /** Nachgeslottet: nach / um / neu */
  change: mysqlEnum(["after", "at", "new"]),
  /** Ursprünglicher Inhaber bei Nachslotten in einen fremden Slot */
  fromDisplayName: varchar({ length: 64 }).notNull().default(""),
  buddyTeam: tinyint({ unsigned: true }),
  sort: sortOrder()
}, (t) => [index("aar_slot_aar_idx").on(t.aarId)]);
const participation = mysqlTable("participation", {
  id: pk(),
  operationId: fk().notNull().references(() => operation.id, { onDelete: "cascade" }),
  memberId: fk().references(() => member.id, { onDelete: "set null" }),
  displayName: varchar({ length: 64 }).notNull().default(""),
  roleId: fk().references(() => role.id, { onDelete: "set null" }),
  roleName: name(64).notNull(),
  areaId: fk().notNull().references(() => area.id),
  /** Abweichende Stunden; NULL = Gutschrift des Einsatzes */
  creditHours: hours(),
  /** Kommen und Gehen (leer = ab Beginn bzw. bis Ende) */
  arrivedAt: instant(),
  leftAt: instant(),
  partial: flag()
}, (t) => [
  uniqueIndex("participation_operation_member_uq").on(t.operationId, t.memberId),
  index("participation_member_idx").on(t.memberId)
]);
const TRAINING_KINDS = ["training", "trainer", "extra"];
const trainingBooking = mysqlTable("training_booking", {
  id: pk(),
  title: name(255).notNull(),
  kind: mysqlEnum(TRAINING_KINDS).notNull().default("training"),
  areaId: fk().notNull().references(() => area.id),
  trainerId: fk().references(() => member.id, { onDelete: "set null" }),
  trainerName: varchar({ length: 64 }).notNull().default(""),
  hours: hours().notNull(),
  date: day(),
  operationId: fk().references(() => operation.id, { onDelete: "set null" }),
  createdAt: createdAt()
});
const trainingCredit = mysqlTable("training_credit", {
  bookingId: fk().notNull().references(() => trainingBooking.id, { onDelete: "cascade" }),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" })
}, (t) => [primaryKey({ columns: [t.bookingId, t.memberId] }), index("training_credit_member_idx").on(t.memberId)]);
const legacyHours = mysqlTable("legacy_hours", {
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  areaId: fk().notNull().references(() => area.id, { onDelete: "cascade" }),
  hours: hours().notNull()
}, (t) => [primaryKey({ columns: [t.memberId, t.areaId] })]);
const extraHours = mysqlTable("extra_hours", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  areaId: fk().notNull().references(() => area.id),
  kind: mysqlEnum(["operation", "training"]).notNull(),
  hours: hours().notNull(),
  operationId: fk().references(() => operation.id, { onDelete: "cascade" }),
  createdAt: createdAt()
}, (t) => [index("extra_hours_member_idx").on(t.memberId)]);
const specialTime = mysqlTable("special_time", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  at: createdAt(),
  kind: mysqlEnum(["operation", "training"]).notNull(),
  areaId: fk().notNull().references(() => area.id),
  /** Vorzeichenbehaftet: negativ = Abzug */
  hours: hours().notNull(),
  reason: varchar({ length: 512 }).notNull(),
  byId: fk().references(() => member.id, { onDelete: "set null" }),
  offenseRecordId: fk()
}, (t) => [index("special_time_member_idx").on(t.memberId)]);
const eventEdit = mysqlTable("event_edit", {
  id: pk(),
  operationId: fk().notNull().references(() => operation.id, { onDelete: "cascade" }),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: "set null" }),
  text: text().notNull()
}, (t) => [index("event_edit_operation_idx").on(t.operationId)]);
const PROMOTION_KINDS = ["regular", "extraordinary", "demotion"];
const promotionRequest = mysqlTable("promotion_request", {
  id: pk(),
  operationId: fk().references(() => operation.id, { onDelete: "set null" }),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  fromRankId: fk().references(() => rank.id),
  toRankId: fk().notNull().references(() => rank.id),
  kind: mysqlEnum(PROMOTION_KINDS).notNull().default("regular"),
  reason: varchar({ length: 512 }).notNull().default(""),
  proposedById: fk().references(() => member.id, { onDelete: "set null" }),
  proposedAt: createdAt(),
  status: mysqlEnum(["pending", "approved", "rejected"]).notNull().default("pending"),
  decidedById: fk().references(() => member.id, { onDelete: "set null" }),
  decidedAt: instant(),
  decisionReason: varchar({ length: 512 }).notNull().default("")
}, (t) => [index("promotion_request_status_idx").on(t.status)]);
const promotionPlan = mysqlTable("promotion_plan", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  toRankId: fk().notNull().references(() => rank.id),
  kind: mysqlEnum(PROMOTION_KINDS).notNull().default("regular"),
  reason: varchar({ length: 512 }).notNull().default(""),
  effectiveOn: day(),
  status: mysqlEnum(["planned", "pronounced", "withdrawn"]).notNull().default("planned"),
  createdById: fk().references(() => member.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  pronouncedAt: instant(),
  pronouncedById: fk().references(() => member.id, { onDelete: "set null" }),
  pronouncedOperationId: fk().references(() => operation.id, { onDelete: "set null" })
}, (t) => [index("promotion_plan_member_idx").on(t.memberId)]);

const member = mysqlTable("member", {
  id: pk(),
  callsign: name(64).notNull(),
  kind: mysqlEnum(["person", "placeholder"]).notNull().default("person"),
  careerId: fk().references(() => career.id),
  rankId: fk().references(() => rank.id),
  orgUnitId: fk().references(() => orgUnit.id, { onDelete: "set null" }),
  isSuperuser: flag(),
  joinedOn: day(),
  /** Stichtag der letzten Beförderung (Demo `mem[].lp`) */
  lastPromotionOn: day(),
  /** Zuletzt aktiv laut Mitgliederliste; im Portal aus den Einsätzen berechnet */
  lastActiveOn: day(),
  /** Entlassung: Datum, Grund, durch wen. Gesetzt = kein Zugang zum Portal. */
  dischargedOn: day(),
  dischargeReason: text(),
  dischargedById: fk().references(() => member.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (t) => [uniqueIndex("member_callsign_uq").on(t.callsign), index("member_org_unit_idx").on(t.orgUnitId)]);
const memberPost = mysqlTable("member_post", {
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  postId: fk().notNull().references(() => post.id, { onDelete: "cascade" }),
  since: day()
}, (t) => [primaryKey({ columns: [t.memberId, t.postId] }), index("member_post_post_idx").on(t.postId)]);
const externalIdentity = mysqlTable("external_identity", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  provider: mysqlEnum(["discord", "teamspeak"]).notNull(),
  externalId: varchar({ length: 64 }).notNull(),
  displayName: varchar({ length: 128 }).notNull().default(""),
  /** Wie die Verknüpfung entstand, z. B. „erste Anmeldung“, „Zuordnung durch Verwaltung“ */
  via: varchar({ length: 64 }).notNull().default(""),
  linkedAt: createdAt(),
  /**
   * Von der Person bestätigt („Bist du das?“ → „Ja“). NULL = von der Verwaltung eingetragen,
   * aber noch nicht bestätigt; der Login zeigt dann „Akte gefunden“.
   */
  confirmedAt: instant()
}, (t) => [
  uniqueIndex("external_identity_provider_external_uq").on(t.provider, t.externalId),
  uniqueIndex("external_identity_member_provider_uq").on(t.memberId, t.provider)
]);
const discordClaim = mysqlTable("discord_claim", {
  id: pk(),
  discordId: varchar({ length: 64 }).notNull(),
  discordName: varchar({ length: 128 }).notNull(),
  requestedCallsign: name(64).notNull(),
  /** Akte, die die Verwaltung zuordnet */
  memberId: fk().references(() => member.id, { onDelete: "cascade" }),
  status: mysqlEnum(["open", "accepted", "rejected"]).notNull().default("open"),
  createdAt: createdAt(),
  decidedById: fk().references(() => member.id, { onDelete: "set null" }),
  decidedAt: instant()
}, (t) => [index("discord_claim_status_idx").on(t.status)]);
const onboarding = mysqlTable("onboarding", {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: "cascade" }),
  startedOn: day().notNull(),
  startedById: fk().references(() => member.id, { onDelete: "set null" }),
  discordName: varchar({ length: 128 }).notNull().default(""),
  /** Geworben von (Freitext, da nicht immer ein Mitglied) */
  recruitedBy: varchar({ length: 128 }).notNull().default(""),
  completedAt: instant()
});
const onboardingProgress = mysqlTable("onboarding_progress", {
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  stepId: fk().notNull().references(() => onboardingStep.id, { onDelete: "cascade" }),
  doneOn: day().notNull(),
  doneById: fk().references(() => member.id, { onDelete: "set null" })
}, (t) => [primaryKey({ columns: [t.memberId, t.stepId] })]);
const RECORD_KINDS = [
  "EINTRITT",
  "BEF\xD6RDERUNG",
  "DEGRADIERUNG",
  "LAUFBAHN",
  "DIENSTPOSTEN",
  "DISCORD",
  "FEHLEN",
  "SANKTION",
  "ENTLASSUNG",
  "WIEDERAUFNAHME",
  "QUALIFIKATION",
  "KORREKTUR",
  "SONSTIGES"
];
const recordEntry = mysqlTable("record_entry", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  date: day().notNull(),
  kind: mysqlEnum(RECORD_KINDS).notNull(),
  text: text().notNull(),
  byId: fk().references(() => member.id, { onDelete: "set null" }),
  /** Eingetragen von, wenn keine Person zugeordnet werden kann (Import) */
  byName: varchar({ length: 128 }).notNull().default(""),
  comment: text(),
  /**
   * Herkunft beim Import („Personalakten 2.0!03!A4“). NULL = im Portal angelegt.
   * Der Import ersetzt nur Einträge mit Herkunft; Portal-Einträge bleiben stehen.
   */
  importRef: varchar({ length: 64 }),
  /** Gehört zu diesem Event (Nachbearbeitung, automatische Sanktion); fällt mit dem Event weg */
  operationId: fk().references(() => operation.id, { onDelete: "cascade" }),
  createdAt: createdAt()
}, (t) => [
  index("record_entry_member_date_idx").on(t.memberId, t.date),
  uniqueIndex("record_entry_import_ref_uq").on(t.importRef),
  index("record_entry_operation_idx").on(t.operationId)
]);
const recordFix = mysqlTable("record_fix", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  recordEntryId: fk().references(() => recordEntry.id, { onDelete: "set null" }),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: "set null" }),
  text: text().notNull()
}, (t) => [index("record_fix_member_idx").on(t.memberId)]);
const note = mysqlTable("note", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: "set null" }),
  text: text().notNull()
}, (t) => [index("note_member_idx").on(t.memberId)]);
const leave = mysqlTable("leave_request", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  fromOn: day(),
  toOn: day(),
  reason: varchar({ length: 255 }).notNull().default(""),
  status: mysqlEnum(["pending", "approved", "rejected"]).notNull().default("pending"),
  requestedAt: instant(),
  decidedById: fk().references(() => member.id, { onDelete: "set null" }),
  decidedAt: instant()
}, (t) => [index("leave_member_idx").on(t.memberId), index("leave_status_idx").on(t.status)]);
const importAlias = mysqlTable("import_alias", {
  alias: varchar({ length: 128 }).primaryKey(),
  memberId: fk().references(() => member.id, { onDelete: "cascade" }),
  note: varchar({ length: 255 }).notNull().default("")
});

const accountSetting = mysqlTable("account_setting", {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: "cascade" }),
  notifyMissions: boolean().notNull().default(true),
  notifySlot: boolean().notNull().default(true),
  notifyFeedback: boolean().notNull().default(true),
  notifyPromotion: boolean().notNull().default(true),
  accent: mysqlEnum(["blue", "olive", "amber", "red", "neon-green", "neon-pink", "neon-cyan"]).notNull().default("blue"),
  slotView: mysqlEnum(["tiles", "list"]).notNull().default("tiles")
});
const session = mysqlTable("session", {
  idHash: varchar({ length: 64 }).primaryKey(),
  discordId: varchar({ length: 32 }).notNull(),
  memberId: fk().references(() => member.id, { onDelete: "cascade" }),
  device: varchar({ length: 255 }).notNull().default(""),
  ip: varchar({ length: 45 }).notNull().default(""),
  /** „Angemeldet bleiben“ */
  persistent: boolean().notNull().default(false),
  createdAt: createdAt(),
  lastSeenAt: createdAt(),
  expiresAt: instant().notNull(),
  revokedAt: instant()
}, (t) => [index("session_member_idx").on(t.memberId), index("session_discord_idx").on(t.discordId)]);
const discordAccount = mysqlTable("discord_account", {
  discordId: varchar({ length: 32 }).primaryKey(),
  /** Anzeigename (global_name, sonst username) */
  name: varchar({ length: 128 }).notNull(),
  username: varchar({ length: 64 }).notNull(),
  onServer: boolean().notNull().default(false),
  hasMemberRole: boolean().notNull().default(false),
  checkedAt: instant().notNull(),
  profileCreatedAt: instant(),
  createdAt: createdAt()
});
const loginLog = mysqlTable("login_log", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  at: createdAt(),
  device: varchar({ length: 255 }).notNull().default(""),
  ip: varchar({ length: 45 })
}, (t) => [index("login_log_member_at_idx").on(t.memberId, t.at)]);
const deletionRequest = mysqlTable("deletion_request", {
  id: pk(),
  /** NULL nach Durchführung; der Name steht dann nur noch als Platzhalter im Protokoll */
  memberId: fk().references(() => member.id, { onDelete: "set null" }),
  requestedAt: createdAt(),
  status: mysqlEnum(["open", "withdrawn", "done"]).notNull().default("open"),
  doneAt: instant(),
  doneById: fk().references(() => member.id, { onDelete: "set null" })
});
const deletionLog = mysqlTable("deletion_log", {
  id: pk(),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: "set null" }),
  /** „Gelöschtes Mitglied #n“ */
  alias: varchar({ length: 64 }).notNull(),
  requestId: fk().references(() => deletionRequest.id, { onDelete: "set null" }),
  /** Anzahl ersetzter Freitext-Stellen */
  replacedTexts: smallint({ unsigned: true }).notNull().default(0)
});

const rating = () => tinyint({ unsigned: true });
const missionFeedback = mysqlTable("mission_feedback", {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: "cascade" }),
  memberId: fk().references(() => member.id, { onDelete: "set null" }),
  ratingMission: rating().notNull(),
  /** Entfällt, wenn die Person selbst Zeus war */
  ratingZeus: rating(),
  ratingTeam: rating().notNull(),
  ratingLead: rating().notNull(),
  bestMemberId: fk().references(() => member.id, { onDelete: "set null" }),
  bestReason: varchar({ length: 512 }).notNull().default(""),
  worstMemberId: fk().references(() => member.id, { onDelete: "set null" }),
  worstReason: varchar({ length: 512 }).notNull().default(""),
  commentGood: text(),
  commentChange: text(),
  commentOther: text(),
  asZeus: flag(),
  /** Stunden waren bis zur Abgabe zurückgehalten */
  held: flag(),
  submittedAt: createdAt(),
  editedAt: instant()
}, (t) => [
  uniqueIndex("mission_feedback_aar_member_uq").on(t.aarId, t.memberId),
  check("mission_feedback_rating_chk", sql`${t.ratingMission} BETWEEN 1 AND 5 AND ${t.ratingTeam} BETWEEN 1 AND 5 AND ${t.ratingLead} BETWEEN 1 AND 5 AND (${t.ratingZeus} IS NULL OR ${t.ratingZeus} BETWEEN 1 AND 5)`)
]);
const personFeedback = mysqlTable("person_feedback", {
  id: pk(),
  toMemberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  fromMemberId: fk().references(() => member.id, { onDelete: "set null" }),
  at: createdAt(),
  kind: mysqlEnum(["praise", "criticism"]).notNull(),
  text: text().notNull(),
  aarId: fk().references(() => aar.id, { onDelete: "set null" }),
  /** Titel des Events zum Zeitpunkt des Feedbacks */
  missionTitle: varchar({ length: 255 }).notNull().default(""),
  /** Von der Person auf dem Dashboard als gelesen markiert (NULL = neu) */
  readAt: instant()
}, (t) => [index("person_feedback_to_idx").on(t.toMemberId)]);
const absence = mysqlTable("absence", {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: "cascade" }),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  status: mysqlEnum(["unexcused", "excused", "open"]).notNull(),
  /** Vermerk des Zeus bzw. Grund der Abmeldung */
  reason: varchar({ length: 512 }).notNull().default(""),
  /** Slot, den die Person hatte (Rolle für „wiederholt in derselben Rolle“); bei Manövern ohne Slot leer */
  roleId: fk().references(() => role.id, { onDelete: "set null" }),
  roleLabel: varchar({ length: 128 }).notNull().default(""),
  /** slot = geslottet und nicht erschienen, drill = Manöver-Pflicht */
  kind: mysqlEnum(["slot", "drill"]).notNull(),
  byId: fk().references(() => member.id, { onDelete: "set null" }),
  at: createdAt()
}, (t) => [uniqueIndex("absence_aar_member_uq").on(t.aarId, t.memberId), index("absence_member_idx").on(t.memberId)]);
const absenceAck = mysqlTable("absence_ack", {
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  /** Signatur des Hinweises (welche Fehlen er umfasst) */
  signature: varchar({ length: 128 }).notNull(),
  ackedById: fk().references(() => member.id, { onDelete: "set null" }),
  ackedAt: createdAt()
}, (t) => [primaryKey({ columns: [t.memberId, t.signature] })]);

const interviewAvailability = mysqlTable("interview_availability", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  weekday: tinyint({ unsigned: true }).notNull(),
  startMinute: smallint({ unsigned: true }).notNull(),
  endMinute: smallint({ unsigned: true }).notNull()
}, (t) => [index("interview_availability_member_idx").on(t.memberId)]);
const interviewBlock = mysqlTable("interview_block", {
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  day: day().notNull()
}, (t) => [primaryKey({ columns: [t.memberId, t.day] })]);
const INTERVIEW_STATUSES = ["open", "scheduled", "declined", "cancelled"];
const interviewRequest = mysqlTable("interview_request", {
  id: pk(),
  discordId: varchar({ length: 32 }).notNull(),
  /** Discord-Anzeigename zum Zeitpunkt der Anfrage */
  discordName: varchar({ length: 128 }).notNull(),
  /** Hinweis des Anwärters, z. B. Callsign-Wunsch oder „Headset erst ab 17 Uhr“ */
  note: varchar({ length: 500 }).notNull().default(""),
  status: mysqlEnum(INTERVIEW_STATUSES).notNull().default("open"),
  scheduledAt: instant(),
  interviewerId: fk().references(() => member.id, { onDelete: "set null" }),
  /** Wer abgelehnt oder abgesagt hat */
  closedById: fk().references(() => member.id, { onDelete: "set null" }),
  /** Absage durch den Anwärter selbst */
  closedByCandidate: flag(),
  reason: varchar({ length: 500 }).notNull().default(""),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (t) => [
  index("interview_request_discord_idx").on(t.discordId),
  index("interview_request_status_idx").on(t.status, t.scheduledAt)
]);
const interviewOption = mysqlTable("interview_option", {
  requestId: fk().notNull().references(() => interviewRequest.id, { onDelete: "cascade" }),
  startsAt: instant().notNull()
}, (t) => [primaryKey({ columns: [t.requestId, t.startsAt] })]);

const permission = mysqlTable("permission", {
  id: pk(),
  key: varchar({ length: 64 }).notNull().unique(),
  name: varchar({ length: 128 }).notNull(),
  area: varchar({ length: 64 }).notNull(),
  description: text(),
  sort: sortOrder()
});
const permissionGrant = mysqlTable("permission_grant", {
  id: pk(),
  permissionId: fk().notNull().references(() => permission.id, { onDelete: "cascade" }),
  /*
   * Ohne ON DELETE-Aktion, weil MySQL kein CHECK auf Spalten mit referenzieller Aktion erlaubt:
   * Vor dem Löschen einer Laufbahn, eines Postens oder Mitglieds entfernt die Anwendung dessen Vergaben.
   */
  careerId: fk().references(() => career.id),
  postId: fk().references(() => post.id),
  memberId: fk().references(() => member.id)
}, (t) => [
  check("permission_grant_one_target_chk", sql`(${t.careerId} IS NOT NULL) + (${t.postId} IS NOT NULL) + (${t.memberId} IS NOT NULL) = 1`),
  uniqueIndex("permission_grant_uq").on(t.permissionId, t.careerId, t.postId, t.memberId),
  index("permission_grant_post_idx").on(t.postId),
  index("permission_grant_member_idx").on(t.memberId)
]);
const grantLog = mysqlTable("grant_log", {
  id: pk(),
  at: createdAt(),
  actorId: fk().references(() => member.id, { onDelete: "set null" }),
  text: varchar({ length: 512 }).notNull(),
  data: json().$type()
});

const sanctionLevel = mysqlTable("sanction_level", {
  id: pk(),
  key: varchar({ length: 16 }).notNull().unique(),
  name: name(64).notNull(),
  level: tinyint({ unsigned: true }).notNull()
});
const penalty = mysqlTable("penalty", {
  id: pk(),
  code: varchar({ length: 8 }).notNull().unique(),
  name: name(128).notNull(),
  /** Wirkung: none, hE (Abzug Einsatzzeit), hA (Abzug Ausbildung), degrade, ban, noup, expel, rlock, roles, ingame */
  effect: varchar({ length: 16 }).notNull(),
  sort: sortOrder()
});
const offense = mysqlTable("offense", {
  id: pk(),
  key: varchar({ length: 32 }).notNull().unique(),
  name: name(255).notNull(),
  /** Wird automatisch aus dem AAR angelegt (Fehlen bei Ausbildung bzw. Manöver) */
  autoSource: mysqlEnum(["training_absence", "drill_absence"]),
  sort: sortOrder()
});
const offenseStage = mysqlTable("offense_stage", {
  offenseId: fk().notNull().references(() => offense.id, { onDelete: "cascade" }),
  stage: tinyint({ unsigned: true }).notNull(),
  /** Mindestens nötige Ebene */
  levelId: fk().notNull().references(() => sanctionLevel.id),
  minText: varchar({ length: 255 }).notNull().default(""),
  maxText: varchar({ length: 255 }).notNull().default(""),
  midText: varchar({ length: 255 }).notNull().default("")
}, (t) => [primaryKey({ columns: [t.offenseId, t.stage] })]);
const offenseStagePenalty = mysqlTable("offense_stage_penalty", {
  offenseId: fk().notNull().references(() => offense.id, { onDelete: "cascade" }),
  stage: tinyint({ unsigned: true }).notNull(),
  penaltyId: fk().notNull().references(() => penalty.id, { onDelete: "cascade" }),
  automatic: flag(),
  /** Parameter der automatischen Strafe: frac (Vielfaches der Eventzeit), weeks, days */
  params: json().$type()
}, (t) => [primaryKey({ columns: [t.offenseId, t.stage, t.penaltyId] })]);
const offenseRecord = mysqlTable("offense_record", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  offenseId: fk().notNull().references(() => offense.id),
  stage: tinyint({ unsigned: true }).notNull(),
  at: instant().notNull(),
  byId: fk().references(() => member.id, { onDelete: "set null" }),
  /** Verhängt von, wenn keine Person (z. B. „Import Matrix“) */
  byName: varchar({ length: 64 }).notNull().default(""),
  reason: varchar({ length: 1024 }).notNull().default(""),
  /** Automatisch aus diesem Einsatz angelegt */
  operationId: fk().references(() => operation.id, { onDelete: "set null" }),
  /** Vergehen in dieser Mission (Zeus der Mission haben dann Ebene Zeus/Admin) */
  missionId: fk().references(() => mission.id, { onDelete: "set null" }),
  imported: flag(),
  revokedAt: instant(),
  revokedById: fk().references(() => member.id, { onDelete: "set null" }),
  /** Punkte vollständig abgebaut (Akteneintrag durch den Job sanctions:decay geschrieben) */
  decayedAt: instant(),
  /** Herkunft beim Import („Mitgliederliste!Matrix!B12“), NULL = im Portal angelegt */
  importRef: varchar({ length: 64 })
}, (t) => [index("offense_record_member_idx").on(t.memberId, t.at), uniqueIndex("offense_record_import_ref_uq").on(t.importRef)]);
const offenseRecordPenalty = mysqlTable("offense_record_penalty", {
  recordId: fk().notNull().references(() => offenseRecord.id, { onDelete: "cascade" }),
  penaltyId: fk().notNull().references(() => penalty.id),
  params: json().$type(),
  /** Erzeugte Wirkungen (IDs von special_time, sanction_manual, rank_lock, Degradierung von/zu) */
  effects: json().$type()
}, (t) => [primaryKey({ columns: [t.recordId, t.penaltyId] })]);
const sanctionManual = mysqlTable("sanction_manual", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: "set null" }),
  reason: varchar({ length: 1024 }).notNull().default(""),
  offenseRecordId: fk().references(() => offenseRecord.id, { onDelete: "cascade" }),
  revokedAt: instant()
}, (t) => [index("sanction_manual_member_idx").on(t.memberId)]);
const sanctionEffect = mysqlTable("sanction_effect", {
  id: pk(),
  sanctionId: fk().notNull().references(() => sanctionManual.id, { onDelete: "cascade" }),
  kind: mysqlEnum(["wait", "block", "down", "ban", "noup"]).notNull(),
  hours: smallint({ unsigned: true }),
  days: smallint({ unsigned: true }),
  events: smallint({ unsigned: true }),
  /** Nur down: eine Stufe herab oder ganz entziehen */
  downMode: mysqlEnum(["step", "revoke"])
});
const sanctionEffectRole = mysqlTable("sanction_effect_role", {
  effectId: fk().notNull().references(() => sanctionEffect.id, { onDelete: "cascade" }),
  roleId: fk().notNull().references(() => role.id, { onDelete: "cascade" })
}, (t) => [primaryKey({ columns: [t.effectId, t.roleId] })]);
const sanctionReset = mysqlTable("sanction_reset", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: "set null" }),
  lift: flag()
}, (t) => [index("sanction_reset_member_idx").on(t.memberId)]);
const rankLock = mysqlTable("rank_lock", {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: "cascade" }),
  at: createdAt(),
  until: instant().notNull(),
  /** Nur reguläre Zeit: keine Beförderung vor dem regulären Datum */
  noEarly: flag(),
  /** Stichtag der letzten Beförderung beim Verhängen */
  lastPromotionOn: day(),
  offenseRecordId: fk().references(() => offenseRecord.id, { onDelete: "cascade" }),
  revokedAt: instant()
}, (t) => [index("rank_lock_member_idx").on(t.memberId)]);

const auditLog = mysqlTable("audit_log", {
  id: pk(),
  at: createdAt(),
  actorId: fk().references(() => member.id, { onDelete: "set null" }),
  /** z. B. 'member.rank.change', 'mission.approve' */
  action: varchar({ length: 64 }).notNull(),
  entity: varchar({ length: 32 }).notNull(),
  entityId: varchar({ length: 64 }),
  data: json().$type()
}, (t) => [index("audit_log_entity_idx").on(t.entity, t.entityId), index("audit_log_at_idx").on(t.at)]);
const outbox = mysqlTable("outbox", {
  id: pk(),
  kind: varchar({ length: 64 }).notNull(),
  payload: json().$type().notNull(),
  status: mysqlEnum(["pending", "processing", "done", "failed"]).notNull().default("pending"),
  attempts: smallint({ unsigned: true }).notNull().default(0),
  lastError: text(),
  runAfter: createdAt(),
  createdAt: createdAt(),
  processedAt: instant()
}, (t) => [index("outbox_pending_idx").on(t.status, t.runAfter)]);
const roleMapping = mysqlTable("role_mapping", {
  id: pk(),
  target: mysqlEnum(["discord", "teamspeak"]).notNull(),
  externalId: varchar({ length: 64 }).notNull(),
  /* Ohne ON DELETE-Aktion wegen des CHECK (siehe permission_grant). */
  rankId: fk().references(() => rank.id),
  careerId: fk().references(() => career.id),
  postId: fk().references(() => post.id),
  orgUnitId: fk().references(() => orgUnit.id),
  /** Mitglieder-Rolle (Freischaltung) ohne weitere Bedingung */
  isMemberRole: flag()
}, (t) => [
  check("role_mapping_source_chk", sql`(${t.rankId} IS NOT NULL) + (${t.careerId} IS NOT NULL) + (${t.postId} IS NOT NULL) + (${t.orgUnitId} IS NOT NULL) + ${t.isMemberRole} = 1`)
]);
const jobRun = mysqlTable("job_run", {
  name: varchar({ length: 64 }).primaryKey(),
  lastRunAt: instant(),
  lastOkAt: instant(),
  lastError: text(),
  /** Gesperrt bis: ein zweiter Prozess überspringt den Job, solange die Sperre gilt */
  lockedUntil: instant()
});

const schema = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  AAR_RESULTS: AAR_RESULTS,
  ABORT_HOURS: ABORT_HOURS,
  EVENT_TYPES: EVENT_TYPES,
  GROUP_KINDS: GROUP_KINDS,
  INTERVIEW_STATUSES: INTERVIEW_STATUSES,
  MISSION_LOG_KINDS: MISSION_LOG_KINDS,
  MISSION_STATUS: MISSION_STATUS,
  PROMOTION_KINDS: PROMOTION_KINDS,
  RECORD_KINDS: RECORD_KINDS,
  SIGNUP_STATUS: SIGNUP_STATUS,
  TRAINING_KINDS: TRAINING_KINDS,
  UNLOCK_LEVELS: UNLOCK_LEVELS,
  aar: aar,
  aarSlot: aarSlot,
  aarTimeline: aarTimeline,
  absence: absence,
  absenceAck: absenceAck,
  accountSetting: accountSetting,
  area: area,
  areaTransfer: areaTransfer,
  auditLog: auditLog,
  briefing: briefing,
  briefingAttachment: briefingAttachment,
  career: career,
  careerRule: careerRule,
  catalogDlc: catalogDlc,
  catalogLoadout: catalogLoadout,
  catalogMap: catalogMap,
  catalogMapImage: catalogMapImage,
  catalogRadio: catalogRadio,
  changelogEntry: changelogEntry,
  createdAt: createdAt,
  day: day,
  deletionLog: deletionLog,
  deletionRequest: deletionRequest,
  discordAccount: discordAccount,
  discordClaim: discordClaim,
  dlcConfirmation: dlcConfirmation,
  drillAbsenceRequest: drillAbsenceRequest,
  eventEdit: eventEdit,
  eventType: eventType,
  externalIdentity: externalIdentity,
  extraHours: extraHours,
  factor: factor,
  fk: fk,
  flag: flag,
  grantLog: grantLog,
  hexColor: hexColor,
  hours: hours,
  importAlias: importAlias,
  instant: instant,
  interviewAvailability: interviewAvailability,
  interviewBlock: interviewBlock,
  interviewOption: interviewOption,
  interviewRequest: interviewRequest,
  jobRun: jobRun,
  leave: leave,
  legacyHours: legacyHours,
  loginLog: loginLog,
  member: member,
  memberPost: memberPost,
  mission: mission,
  missionApproval: missionApproval,
  missionDlc: missionDlc,
  missionDraft: missionDraft,
  missionFeedback: missionFeedback,
  missionLog: missionLog,
  missionRejection: missionRejection,
  missionTraining: missionTraining,
  missionUptier: missionUptier,
  missionZeus: missionZeus,
  modset: modset,
  modsetGroup: modsetGroup,
  modsetItem: modsetItem,
  modsetOption: modsetOption,
  name: name,
  note: note,
  offense: offense,
  offenseRecord: offenseRecord,
  offenseRecordPenalty: offenseRecordPenalty,
  offenseStage: offenseStage,
  offenseStagePenalty: offenseStagePenalty,
  onboarding: onboarding,
  onboardingProgress: onboardingProgress,
  onboardingStep: onboardingStep,
  operation: operation,
  operationSignup: operationSignup,
  operationZeus: operationZeus,
  orgDepartment: orgDepartment,
  orgPostSlot: orgPostSlot,
  orgSection: orgSection,
  orgUnit: orgUnit,
  outbox: outbox,
  participation: participation,
  penalty: penalty,
  permission: permission,
  permissionGrant: permissionGrant,
  personFeedback: personFeedback,
  pk: pk,
  post: post,
  postCareer: postCareer,
  promotionPlan: promotionPlan,
  promotionRequest: promotionRequest,
  rank: rank,
  rankGroup: rankGroup,
  rankInsignia: rankInsignia,
  rankLock: rankLock,
  rankTrack: rankTrack,
  recordEntry: recordEntry,
  recordFix: recordFix,
  role: role,
  roleMapping: roleMapping,
  sanctionEffect: sanctionEffect,
  sanctionEffectRole: sanctionEffectRole,
  sanctionLevel: sanctionLevel,
  sanctionManual: sanctionManual,
  sanctionReset: sanctionReset,
  session: session,
  setting: setting,
  signup: signup,
  slot: slot,
  slotAssignment: slotAssignment,
  slotDlc: slotDlc,
  slotGroup: slotGroup,
  slotLimit: slotLimit,
  slotLimitRole: slotLimitRole,
  slotLog: slotLog,
  slotSquad: slotSquad,
  sortOrder: sortOrder,
  specialTime: specialTime,
  teamSet: teamSet,
  trainingBooking: trainingBooking,
  trainingCredit: trainingCredit,
  unlock: unlock,
  unlockLevel: unlockLevel,
  unlockRule: unlockRule,
  unlockRuleTarget: unlockRuleTarget,
  updatedAt: updatedAt
}, Symbol.toStringTag, { value: 'Module' }));

const SESSION_UTC = "SET time_zone = '+00:00'";
function decodeLenient(v) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v.replace(/%([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(Number.parseInt(h, 16)));
  }
}
function cleanUrl(url) {
  return url.trim().replace(/^(['"])(.*)\1$/, "$2");
}
function parseDatabaseUrl(url) {
  const u = new URL(cleanUrl(url));
  const options = {
    host: decodeLenient(u.hostname.startsWith("[") ? u.hostname.slice(1, -1) : u.hostname),
    port: u.port ? Number.parseInt(u.port, 10) : 3306,
    database: decodeLenient(u.pathname.slice(1)),
    user: decodeLenient(u.username),
    password: decodeLenient(u.password)
  };
  for (const [key, value] of u.searchParams) {
    if (key in options) continue;
    try {
      options[key] = JSON.parse(value);
    } catch {
      options[key] = value;
    }
  }
  return options;
}
function describeDatabaseUrl(url) {
  try {
    const u = new URL(cleanUrl(url));
    const options = [...u.searchParams.keys()];
    return `${decodeLenient(u.username)}@${u.hostname}:${u.port || 3306}/${decodeLenient(u.pathname.slice(1))}${options.length ? ` (Optionen: ${options.join(", ")})` : ""}`;
  } catch {
    return `keine g\xFCltige URL (${url.length} Zeichen)`;
  }
}
function createDb({ url, connectionLimit = 10 }) {
  const pool = mysql.createPool({
    // Leere URL: Optionen von mysql2 (Tests, die ohne Datenbank übersprungen werden, legen den Pool trotzdem an)
    ...url ? parseDatabaseUrl(url) : {},
    connectionLimit,
    timezone: "Z",
    dateStrings: ["DATE"],
    charset: "utf8mb4_0900_ai_ci"
  });
  pool.pool.on("connection", (conn) => {
    conn.query(SESSION_UTC, (err) => {
      if (err) console.error("[db] Zeitzone der Sitzung nicht gesetzt:", err);
    });
  });
  const db = drizzle(pool, { schema, mode: "default", casing: "snake_case" });
  const transaction = db.transaction.bind(db);
  db.transaction = (async (...args) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await transaction(...args);
      } catch (e) {
        if (attempt >= 4 || !isDeadlock(e)) throw e;
        await new Promise((r) => setTimeout(r, 20 * attempt + Math.random() * 30));
      }
    }
  });
  return { db, pool };
}
function isDeadlock(e) {
  for (let c = e; c; c = c.cause) {
    const code = c.code;
    if (code === "ER_LOCK_DEADLOCK") return true;
  }
  return false;
}

let instance;
function useDb() {
  if (!instance) {
    const { databaseUrl } = useRuntimeConfig();
    console.info(`[db] ${describeDatabaseUrl(String(databaseUrl))}`);
    instance = createDb({ url: databaseUrl }).db;
  }
  return instance;
}

export { offense as $, rank as A, slotGroup as B, slotSquad as C, slot as D, slotDlc as E, role as F, participation as G, legacyHours as H, trainingBooking as I, specialTime as J, areaTransfer as K, setting as L, missionFeedback as M, aar as N, operation as O, trainingCredit as P, promotionPlan as Q, promotionRequest as R, rankLock as S, mission as T, offenseRecord as U, offenseRecordPenalty as V, penalty as W, missionZeus as X, absenceAck as Y, absence as Z, sanctionLevel as _, orgSection as a, offenseStage as a0, offenseStagePenalty as a1, sanctionManual as a2, sanctionReset as a3, missionTraining as a4, sanctionEffect as a5, sanctionEffectRole as a6, operationZeus as a7, slotAssignment as a8, missionUptier as a9, deletionLog as aA, extraHours as aB, catalogLoadout as aC, catalogRadio as aD, teamSet as aE, catalogMapImage as aF, briefingAttachment as aG, dlcConfirmation as aH, changelogEntry as aI, modset as aJ, modsetItem as aK, modsetGroup as aL, modsetOption as aM, rankInsignia as aN, outbox as aO, jobRun as aP, interviewAvailability as aQ, interviewBlock as aR, interviewRequest as aS, interviewOption as aT, UNLOCK_LEVELS as aU, missionDraft as aV, missionDlc as aa, signup as ab, missionApproval as ac, leave as ad, unlockRule as ae, unlockRuleTarget as af, slotLimit as ag, slotLimitRole as ah, catalogDlc as ai, missionRejection as aj, unlock as ak, drillAbsenceRequest as al, catalogMap as am, aarTimeline as an, aarSlot as ao, eventEdit as ap, personFeedback as aq, note as ar, onboardingProgress as as, onboarding as at, rankGroup as au, recordFix as av, slotLog as aw, missionLog as ax, briefing as ay, operationSignup as az, orgPostSlot as b, career as c, onboardingStep as d, careerRule as e, area as f, auditLog as g, memberPost as h, orgUnit as i, postCareer as j, grantLog as k, permission as l, member as m, permissionGrant as n, orgDepartment as o, post as p, recordEntry as q, rankTrack as r, deletionRequest as s, externalIdentity as t, useDb as u, session as v, loginLog as w, accountSetting as x, discordClaim as y, discordAccount as z };
//# sourceMappingURL=db.mjs.map

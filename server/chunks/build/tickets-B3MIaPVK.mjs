import { P as PortalPage_default } from './PortalPage-BZ_6bPDc.mjs';
import { v as vue_exports, u as useSeoMeta, c as useToast, a as useRoute, K as useRouter, g as useAuth, i as useState, s as server_renderer_exports, f as ssrRenderList, B as Button_default, r as renderList, $ as $fetch$1, C as Chip_default, N as NuxtLink } from '../virtual/entry.mjs';
import { u as useFetch, G as Glyph_default, L as Label_default } from './Glyph-BlTatmFn.mjs';
import { C as Card_default, a as CardHead_default } from './Card-09W1wTL0.mjs';
import { T as Tabs_default } from './Tabs-DV6Nc0UK.mjs';
import { C as Check_default } from './Check-BCRUqJAX.mjs';
import { I as Input_default } from './Input-DgOifBhw.mjs';
import { N as Notice_default } from './Notice-ES9dLjRn.mjs';
import { F as Field_default } from './Field-BRM0NlkJ.mjs';
import { a as apiError, f as fmtWhen } from './format-D9GGgBv1.mjs';
import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-NO8QLTlM.mjs';
import { P as Progress_default } from './Progress-o4nQ7gcr.mjs';
import { _ as _plugin_vue_export_helper_default } from './_plugin-vue_export-helper-DjkACiAr.mjs';
import { C as CheckLabel_default } from './CheckLabel-CU_sa5Ws.mjs';
import { W as WISH_KIND_PREFIX, a as WISH_PRIORITY_LABEL, b as WISH_PULL_LABEL, c as WISH_KIND_LABEL, f as fmtBytes, d as WISH_STATUS_LABEL, e as WISH_KINDS, g as WISH_STATUSES, h as WISH_FILES } from './wishes-Bm0OLlLr.mjs';
import './useNotifications-CSfZ-Y-9.mjs';
import 'node:http';
import 'node:https';
import 'node:zlib';
import 'node:stream';
import 'node:buffer';
import 'node:util';
import 'node:url';
import 'node:net';
import 'node:fs';
import 'node:path';
import '../routes/renderer.mjs';
import '../nitro/nitro.mjs';
import 'unhead/server';
import '../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'drizzle-orm';
import 'node:events';
import 'node:crypto';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import 'node:fs/promises';
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:dgram';
import '@iconify/utils';
import 'consola';
import 'vue-bundle-renderer/runtime';
import 'nostics';
import 'devalue';
import 'tailwind-variants';
import 'tailwind-merge';
import 'node:module';
import './components-Dn-z1qBs.mjs';
import './asyncData-CG7WXqV7.mjs';
import './Icon-CksJ2l1Z.mjs';

// ../../packages/domain/src/tickets.ts
/**
* Tickets wie Jira (Entwicklerportal › 09 Tickets): Konfiguration (setting 'tickets') mit eigenen Feldern je Art,
* Standardfeldern an/aus, Komponenten, Labels, Ständen (Board-Spalten), Regeln, Vorlagen, Schnellantworten, Presets
* und gespeicherten Filtern. Dazu die Regeln für Werte, Checklisten und Verknüpfungen. Reine Regeln, ohne Datenbank.
*
* Stände: Jede Board-Spalte (Stage) hat einen Grundstand (`base`, einer der fünf Stände aus wishes.ts). Der Grundstand
* ist das, was die einreichende Person sieht, und entscheidet über offen/geschlossen und die Benachrichtigung. So bleibt
* z. B. „Im Test“ für die Person „In Arbeit“, und ein Wechsel In Arbeit → Im Test schickt keine Nachricht.
*
* Workflows (wie Jira): je Art ein Workflow mit benannten Übergängen (von → nach, Nachricht an die Person Pflicht,
* „mir zuweisen“), optional streng (nur diese Wechsel). Dazu der Rückfragen-Flow: Stände mit „wartet auf die Person“,
* Antwort der Person → anderer Stand, Erinnerung und Schließen ohne Antwort.
*/
var TICKET_FIELD_TYPES = [
	"text",
	"long",
	"number",
	"select",
	"multi",
	"person",
	"date",
	"bool",
	"link"
];
var TICKET_FIELD_TYPE_LABEL = {
	text: "Text",
	long: "Langer Text",
	number: "Zahl",
	select: "Auswahl",
	multi: "Mehrfachauswahl",
	person: "Person (Superuser)",
	date: "Datum",
	bool: "Ja/Nein",
	link: "Link"
};
/** Sichtbarkeit für die einreichende Person: nur intern, sieht den Wert, füllt ihn beim Einreichen aus */
var TICKET_VISIBILITIES = [
	"none",
	"see",
	"edit"
];
var TICKET_VISIBILITY_LABEL = {
	none: "Nur intern",
	see: "Person sieht",
	edit: "Person füllt aus"
};
/** Standardfelder, die sich abschalten lassen (Art, Stand, Priorität, Zuständig, PRs, Dateien gibt es immer) */
var TICKET_SYS_FIELDS = [
	"component",
	"labels",
	"epic",
	"release",
	"due",
	"points",
	"watchers",
	"subtasks",
	"links"
];
var TICKET_SYS_LABEL = {
	component: ["Komponente", "Bereich des Portals; Standard-Zuständige je Komponente"],
	labels: ["Labels", "freie Schlagworte"],
	epic: ["Epic", "Sammelticket für größere Vorhaben (EPC-n)"],
	release: ["Release", "mit welchem Deploy es live geht"],
	due: ["Fälligkeit", "Datum, Erinnerung am Vortag"],
	points: ["Schätzung (Punkte)", "Story Points; für ein kleines Team eher Ballast"],
	watchers: ["Beobachter", "Superuser, die bei Änderungen eine Glocke bekommen"],
	subtasks: ["Checkliste", "Unteraufgaben und Preset-Punkte im Ticket"],
	links: ["Verknüpfungen", "blockiert, hängt zusammen, Duplikat"]
};
/** Nur diese Standardfelder können die Person etwas angehen */
var TICKET_SYS_MEMBER = {
	component: [
		"none",
		"see",
		"edit"
	],
	release: ["none", "see"]
};
var ticketCategory = (base) => base === "done" || base === "declined" ? "closed" : base === "progress" ? "active" : "open";
var TICKET_RULES = [
	"deploy_work",
	"merged_test",
	"live_done",
	"crit_all",
	"component_leads",
	"reminder",
	"due",
	"duplicate"
];
var TICKET_RULE_TEXT = {
	deploy_work: {
		when: "PR wird im Deploy-Dialog unter „Bearbeitet“ verknüpft",
		then: "Stand → In Arbeit"
	},
	merged_test: {
		when: "Alle verknüpften PRs sind gemergt, aber noch nicht live",
		then: "Stand → Im Test (keine Nachricht an die Person)"
	},
	live_done: {
		when: "Alle verknüpften PRs sind live und „automatisch umsetzen“ ist an",
		then: "Stand → Umgesetzt, Release = dieser Deploy, eine Nachricht an die Person"
	},
	crit_all: {
		when: "Neuer Fehler mit Priorität Kritisch",
		then: "Glocke an alle Superuser (sonst nur an Zuständige)"
	},
	component_leads: {
		when: "Komponente wird gesetzt und noch niemand ist zuständig",
		then: "Standard-Zuständige der Komponente eintragen"
	},
	reminder: {
		when: "Rückfrage an die Person ist unbeantwortet (Tage je Workflow, Standard 14)",
		then: "Erinnerung an die Person; nach weiteren gleich vielen Tagen Hinweis an die Zuständigen"
	},
	due: {
		when: "Fälligkeit ist morgen und das Ticket ist nicht erledigt",
		then: "Glocke an die Zuständigen"
	},
	duplicate: {
		when: "Ticket wird als Duplikat verknüpft",
		then: "Stand → Abgelehnt mit Hinweis auf das andere Ticket (eine Nachricht an die Person)"
	}
};
var TICKET_PRESET_AUTO = [
	"none",
	"create",
	"progress"
];
var TICKET_PRESET_AUTO_LABEL = {
	none: "nur von Hand",
	create: "beim Anlegen",
	progress: "beim Wechsel nach „In Arbeit“"
};
/** Antwort der Person verschiebt das Ticket: nur aus Warte-Ständen oder aus jedem offenen Stand */
var TICKET_REPLY_FROM = ["wait", "open"];
var TICKET_REPLY_FROM_LABEL = {
	wait: "aus einem Warte-Stand",
	open: "aus jedem offenen Stand"
};
var TICKET_LIMITS = {
	stages: 12,
	fields: 40,
	options: 30,
	components: 30,
	labels: 60,
	presets: 30,
	presetItems: 30,
	canned: 30,
	filters: 60,
	name: 60,
	text: 2e3,
	workflows: 6,
	transitions: 30
};
/** Kennzeichen der eingebauten Seiten im Entwicklerportal, auf die Preset-Punkte verweisen können */
var TICKET_LINK_TARGETS = [
	{
		path: "/entwickler/deploy",
		label: "02 Deploy"
	},
	{
		path: "/entwickler/github",
		label: "03 GitHub"
	},
	{
		path: "/entwickler/jobs",
		label: "04 Jobs"
	},
	{
		path: "/entwickler/fehler",
		label: "05 Fehlerprotokoll"
	},
	{
		path: "/entwickler/datenbank",
		label: "06 Datenbank"
	},
	{
		path: "/entwickler/schalter",
		label: "07 Feature-Schalter"
	},
	{
		path: "/entwickler/ansicht",
		label: "08 Als Mitglied"
	},
	{
		path: "/portal/changelog/redaktion",
		label: "07.2 Redaktion"
	}
];
/** Rückfragen-Flow: wartet auf die Person / Person hat geantwortet */
var TICKET_WAIT_STAGE = "waiting";
var TICKET_REPLIED_STAGE = "replied";
function defaultWorkflow() {
	return {
		id: "standard",
		name: "Standard",
		kinds: [...WISH_KINDS],
		strict: false,
		transitions: [
			{
				id: "plan",
				name: "Einplanen",
				from: ["new"],
				to: "planned",
				comment: false,
				assignMe: false
			},
			{
				id: "start",
				name: "Bearbeiten",
				from: [
					"new",
					"planned",
					TICKET_REPLIED_STAGE
				],
				to: "progress",
				comment: false,
				assignMe: false
			},
			{
				id: "ask",
				name: "Rückfrage stellen",
				from: [
					"new",
					"planned",
					"progress",
					TICKET_REPLIED_STAGE,
					"test"
				],
				to: TICKET_WAIT_STAGE,
				comment: true,
				assignMe: false
			},
			{
				id: "test",
				name: "Zum Test",
				from: ["progress", TICKET_REPLIED_STAGE],
				to: "test",
				comment: false,
				assignMe: false
			},
			{
				id: "done",
				name: "Erledigt",
				from: [
					"progress",
					"test",
					TICKET_REPLIED_STAGE
				],
				to: "done",
				comment: false,
				assignMe: false
			},
			{
				id: "decline",
				name: "Ablehnen",
				from: [
					"new",
					"planned",
					"progress",
					TICKET_WAIT_STAGE,
					TICKET_REPLIED_STAGE,
					"test"
				],
				to: "declined",
				comment: false,
				assignMe: false
			},
			{
				id: "reopen",
				name: "Wieder öffnen",
				from: ["done", "declined"],
				to: "progress",
				comment: false,
				assignMe: false
			}
		],
		replyTo: TICKET_REPLIED_STAGE,
		replyFrom: "wait",
		remindDays: 14,
		closeDays: 0,
		closeTo: "declined"
	};
}
/** Label: klein, ohne Leerzeichen, z. B. „braucht-info“ */
var cleanLabel = (v) => v.trim().toLowerCase().replace(/^#/, "").replace(/\s+/g, "-").replace(/[^\p{L}\d_-]/gu, "").slice(0, 32);
/** Fehler, die das Speichern der Konfiguration verhindern (leer = in Ordnung) */
function ticketConfigErrors(c) {
	const out = [];
	for (const f of c.fields) {
		if (!f.kinds.length) out.push(`Feld „${f.name}“: mindestens eine Art wählen.`);
		if ((f.type === "select" || f.type === "multi") && f.options.length < 2) out.push(`Feld „${f.name}“: mindestens zwei Optionen.`);
	}
	if (!c.stages.some((s) => s.on)) out.push("Mindestens ein Stand muss als Spalte sichtbar sein.");
	for (const p of c.presets) if (!p.kinds.length) out.push(`Preset „${p.name}“: mindestens eine Art wählen.`);
	if (!c.workflows.length) out.push("Mindestens ein Workflow.");
	for (const w of c.workflows) if (c.stages.find((s) => s.id === w.replyTo)?.wait) out.push(`Workflow „${w.name}“: Antwort der Person darf nicht in einen Warte-Stand führen.`);
	return out;
}
/** Spalte eines Tickets: gespeicherte Stage, wenn es sie (noch) gibt und sie zum Grundstand passt, sonst die eingebaute */
function stageOf(cfg, status, stage) {
	return (stage ? cfg.stages.find((s) => s.id === stage && s.base === status) : void 0) ?? cfg.stages.find((s) => s.id === status) ?? {
		id: status,
		name: status,
		base: status,
		wip: 0,
		on: true,
		wait: false
	};
}
/** Workflow einer Art: der, der sie nennt, sonst der erste */
function workflowFor(cfg, kind) {
	return cfg.workflows.find((w) => w.kinds.includes(kind)) ?? cfg.workflows[0] ?? defaultWorkflow();
}
/** Übergänge, die aus diesem Stand gehen (Ziel muss es geben und darf nicht der Stand selbst sein) */
function transitionsFrom(cfg, wf, stage) {
	return wf.transitions.filter((t) => t.to !== stage && (!t.from.length || t.from.includes(stage)) && cfg.stages.some((s) => s.id === t.to));
}
/** Ziele, die im Board/der Schublade erlaubt sind: bei strengem Workflow nur Übergänge, sonst alle */
function allowedTargets(cfg, wf, stage) {
	if (!wf.strict) return cfg.stages.map((s) => s.id);
	return [stage, ...new Set(transitionsFrom(cfg, wf, stage).map((t) => t.to))];
}
/**
* Wechsel von → nach prüfen (von Hand, nicht durch Regeln). `transitionId` wählt einen bestimmten Übergang (Knopf),
* sonst greift der erste passende. Streng: nur Übergänge. Pflichtnachricht: bei Übergängen mit „Nachricht Pflicht“ und
* immer beim Wechsel in einen Warte-Stand (eine Rückfrage ohne Frage gibt es nicht), außer ohne einreichende Person.
*/
function checkMove(cfg, kind, from, to, opts) {
	const wf = workflowFor(cfg, kind);
	const target = cfg.stages.find((s) => s.id === to);
	if (from === to) return {
		transition: null,
		needsComment: false,
		error: null
	};
	const options = transitionsFrom(cfg, wf, from).filter((t) => t.to === to);
	const transition = opts.transitionId ? options.find((t) => t.id === opts.transitionId) ?? null : options[0] ?? null;
	if (opts.transitionId && !transition) return {
		transition: null,
		needsComment: false,
		error: "Dieser Übergang passt nicht (mehr) zum Stand des Tickets."
	};
	const fromName = cfg.stages.find((s) => s.id === from)?.name ?? from;
	const toName = target?.name ?? to;
	if (!transition && wf.strict) return {
		transition: null,
		needsComment: false,
		error: `„${fromName}“ → „${toName}“ ist im Workflow „${wf.name}“ nicht vorgesehen.`
	};
	const needsComment = opts.hasMember && (!!transition?.comment || !!target?.wait);
	if (needsComment && !opts.publicComment) return {
		transition,
		needsComment,
		error: `${transition ? `„${transition.name}“` : `Der Wechsel nach „${toName}“`} braucht eine Nachricht an die Person.`
	};
	return {
		transition,
		needsComment,
		error: null
	};
}
var ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Anzeige eines Werts: „Ja“, „PC, Handy“, „12.03.2027“ */
function fmtFieldValue(f, v, personName = String) {
	if (v === void 0 || v === null || v === "" || Array.isArray(v) && !v.length) return "";
	if (f.type === "bool") return v ? "Ja" : "Nein";
	if (Array.isArray(v)) return v.join(", ");
	if (f.type === "person" && typeof v === "number") return personName(v);
	if (f.type === "date" && typeof v === "string" && ISO_DAY.test(v)) return `${v.slice(8, 10)}.${v.slice(5, 7)}.${v.slice(0, 4)}`;
	return String(v);
}
var fieldsForKind = (cfg, kind) => cfg.fields.filter((f) => f.kinds.includes(kind));
/** Offene Pflichtpunkte für einen Wechsel nach `to`: „nach Deploy“-Punkte zählen erst für Umgesetzt */
function openRequired(items, to) {
	if (to !== "done" && to !== "progress") return [];
	return items.filter((x) => x.req && !x.d && (to === "done" || !x.after));
}
/** Pflichtpunkte, nach denen gefragt wird, wenn das Ticket in diese Stage wechselt (Im Test bzw. Umgesetzt) */
function openRequiredFor(items, stage, testStage = "test") {
	if (stage.base === "done") return openRequired(items, "done");
	if (stage.id === testStage) return openRequired(items, "progress");
	return [];
}
var itemSeq = 0;
/** neue Kennung für einen Checklistenpunkt */
var newCheckId = (now = Date.now()) => `${now.toString(36)}${(itemSeq++ % 1296).toString(36).padStart(2, "0")}`;
/** Presets, die für Art und Komponente passen */
var presetsFor = (cfg, kind, component = null) => cfg.presets.filter((p) => p.kinds.includes(kind) && (!p.components.length || component !== null && p.components.includes(component)));
var TICKET_LINK_LABEL = {
	blocks: "blockiert",
	blockedBy: "wird blockiert von",
	relates: "hängt zusammen mit",
	duplicates: "ist Duplikat von",
	duplicatedBy: "hat Duplikat"
};
var EPIC_COLORS = [
	"#b4a5f8",
	"#f59e0b",
	"#00b4d2",
	"#7fd1ae",
	"#4a86c5",
	"#f0c36a",
	"#e5484d",
	"#5865f2"
];
function matchTicket(t, f, me) {
	if (f.mine && (me === null || !t.assigneeIds.includes(me))) return false;
	if (f.unassigned && t.assigneeIds.length) return false;
	if (f.open && ticketCategory(t.base) === "closed") return false;
	if (f.kind?.length && !f.kind.includes(t.kind)) return false;
	if (f.stage?.length && !f.stage.includes(t.stage)) return false;
	if (f.priority?.length && !f.priority.includes(t.priority)) return false;
	if (f.component?.length && (t.component === null || !f.component.includes(t.component))) return false;
	if (f.labels?.length && !f.labels.some((l) => t.labels.includes(l))) return false;
	if (f.epic?.length && (t.epicId === null || !f.epic.includes(t.epicId))) return false;
	if (f.release?.length && (t.releaseId === null || !f.release.includes(t.releaseId))) return false;
	if (f.assignee?.length && !f.assignee.some((a) => t.assigneeIds.includes(a))) return false;
	return true;
}
// app/components/ticket/FilterMenu.vue?vue&type=script&setup=true&lang.ts
var FilterMenu_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "FilterMenu",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		label: {},
		options: {},
		testid: {}
	}, {
		"modelValue": { required: true },
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		const model = (0, vue_exports.useModel)(__props, "modelValue");
		const open = (0, vue_exports.ref)(false);
		const root = (0, vue_exports.ref)(null);
		function toggle(v) {
			model.value = model.value.includes(v) ? model.value.filter((x) => x !== v) : [...model.value, v];
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				ref_key: "root",
				ref: root,
				class: "relative"
			}, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-expanded": (0, vue_exports.unref)(open),
				"aria-pressed": model.value.length > 0,
				"data-testid": __props.testid,
				onClick: ($event) => open.value = !(0, vue_exports.unref)(open)
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`${(0, server_renderer_exports.ssrInterpolate)(__props.label)}`);
						if (model.value.length) _push(`<span class="ml-1 rounded-full bg-accent px-1.5 font-mono text-[11px] text-on-accent"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(model.value.length)}</span>`);
						else _push(`<!---->`);
						_push(` <span class="text-ink-dim"${_scopeId}>▾</span>`);
					} else return [
						(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.label), 1),
						model.value.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 0,
							class: "ml-1 rounded-full bg-accent px-1.5 font-mono text-[11px] text-on-accent"
						}, (0, vue_exports.toDisplayString)(model.value.length), 1)) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createTextVNode)(),
						(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "▾")
					];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(open)) {
				_push(`<div class="absolute top-full left-0 z-30 mt-1 flex max-h-80 min-w-52 flex-col overflow-y-auto rounded-md border border-line-control bg-surface-200 p-1 shadow-lg" role="menu"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", __props.testid ? `${__props.testid}-menu` : void 0)}>`);
				if (!__props.options.length) _push(`<p class="m-0 px-2 py-1.5 text-[12px] text-ink-dim"> Nichts zur Auswahl. </p>`);
				else _push(`<!---->`);
				_push(`<!--[-->`);
				ssrRenderList(__props.options, (o) => {
					_push(`<label class="flex cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 text-[13px] text-ink-soft hover:bg-surface-300" role="menuitemcheckbox"${(0, server_renderer_exports.ssrRenderAttr)("aria-checked", model.value.includes(o.value))}>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Check_default, {
						class: "size-4",
						checked: model.value.includes(o.value),
						onChange: ($event) => toggle(o.value)
					}, null, _parent));
					_push(` ${(0, server_renderer_exports.ssrInterpolate)(o.label)}</label>`);
				});
				_push(`<!--]-->`);
				if (model.value.length) _push(`<button type="button" class="mt-1 border-t border-line px-2 py-1.5 text-left text-[12px] text-ink-muted hover:text-ink"> Auswahl aufheben </button>`);
				else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/ticket/FilterMenu.vue
var _sfc_setup$27 = FilterMenu_vue_vue_type_script_setup_true_lang_default.setup;
FilterMenu_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/FilterMenu.vue");
	return _sfc_setup$27 ? _sfc_setup$27(props, ctx) : void 0;
};
var FilterMenu_default = Object.assign(FilterMenu_vue_vue_type_script_setup_true_lang_default, { __name: "TicketFilterMenu" });
// app/utils/tickets.ts
/**
* Tickets wie Jira (Entwicklerportal › 09 Tickets): Hilfen für Board, Liste, Backlog, Schublade und Konfiguration.
* Regeln und Standard der Konfiguration: @eudef/domain tickets.ts; Antwortformen: utils/wish-types.ts.
*/
/** Chip-Farbe einer Spalte: nach Grundstand, „Im Test“ und eigene aktive Stände lila */
function stageVariant(st) {
	if (st.wait) return "gold";
	if (st.base === "progress" && st.id !== "progress") return "rule";
	return {
		new: "pending",
		planned: "gold",
		progress: "ok",
		done: "free",
		declined: "dim"
	}[st.base];
}
/** Stage eines Tickets */
var ticketStage = (cfg, w) => stageOf(cfg, w.status, w.stage);
/** Für die Filter aus @eudef/domain */
var filterSubject = (cfg, w) => ({
	kind: w.kind,
	stage: ticketStage(cfg, w).id,
	base: w.status,
	priority: w.priority,
	component: w.component,
	labels: w.labels,
	epicId: w.epicId,
	releaseId: w.releaseId,
	assigneeIds: w.assignees.map((a) => a.id)
});
/** Freitextsuche über Nummer, Titel, Text, Namen, Labels, Komponente, Epic, PRs und Feldwerte */
function ticketHaystack(d, w) {
	const cfg = d.config;
	const fields = fieldsForKind(cfg, w.kind).map((f) => fmtFieldValue(f, w.fields[f.id], (id) => ticketPerson(d, id)));
	return [
		w.key,
		w.formerKey ?? "",
		w.title,
		w.body,
		w.by ?? "",
		...w.assignees.map((a) => a.name),
		...w.pulls.map((p) => `#${p.number}`),
		...w.labels.map((l) => `#${l}`),
		...w.labels,
		cfg.components.find((c) => c.id === w.component)?.name ?? "",
		d.epics.find((e) => e.id === w.epicId)?.title ?? "",
		d.epics.find((e) => e.id === w.epicId)?.key ?? "",
		...fields
	].join("\n").toLowerCase();
}
function ticketMatches(d, w, f, q, myId) {
	if (!matchTicket(filterSubject(d.config, w), f, myId)) return false;
	const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
	if (!words.length) return true;
	const hay = ticketHaystack(d, w);
	return words.every((t) => hay.includes(t));
}
var ticketPerson = (d, id) => d.superusers.find((s) => s.id === id)?.name ?? "?";
var ticketInitials = (name) => name.replace(/[^\p{L}\d]/gu, "").slice(0, 2).toUpperCase();
/** Feldwert anzeigen (leer = '') */
var showField = (d, f, v) => fmtFieldValue(f, v, (id) => ticketPerson(d, id));
/** Fälligkeit: überfällig? (Kalendertag in Berlin) */
function isOverdue(dueOn, open, now = /* @__PURE__ */ new Date()) {
	if (!dueOn || !open) return false;
	return dueOn < new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(now);
}
/** „12.03.“ */
var fmtDueShort = (d) => d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.` : "";
/** Wie lange her: „gerade“, „5 h“, „3 T“ */
function ticketAge(iso) {
	const h = (Date.now() - new Date(iso).getTime()) / 36e5;
	return h < 1 ? "gerade" : h < 24 ? `${Math.floor(h)} h` : `${Math.floor(h / 24)} T`;
}
/** Minutengenau, wie lange her: „gerade eben“, „vor 3 Min.“, „vor 5 Std.“, „vor 3 T.“ */
function ticketAgo(iso, now = Date.now()) {
	const min = Math.floor((now - new Date(iso).getTime()) / 6e4);
	if (min < 1) return "gerade eben";
	if (min < 60) return `vor ${min} Min.`;
	if (min < 1440) return `vor ${Math.floor(min / 60)} Std.`;
	return `vor ${Math.floor(min / 1440)} T.`;
}
/**
* Letzte Änderung eines Tickets (für „Aktualisiert“): jüngster Eintrag (Antwort, Notiz, Ereignis
* wie Stand/Feld/Zuständig), nachträgliche Bearbeitung eines Kommentars oder angehängte Datei.
*/
function ticketUpdatedAt(w) {
	let best = w.createdAt;
	let bestMs = new Date(best).getTime();
	const take = (iso) => {
		if (!iso) return;
		const ms = new Date(iso).getTime();
		if (ms <= bestMs) return;
		best = iso;
		bestMs = ms;
	};
	for (const e of w.entries) {
		take(e.createdAt);
		take(e.editedAt);
	}
	for (const f of w.files) take(f.createdAt);
	return best;
}
/** Neue, eindeutige Kennung für Einträge der Konfiguration (Felder, Stände, Presets …) */
var newCfgId = (prefix) => `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
function ticketDraftOf(cfg, w) {
	return {
		kind: w.kind,
		stage: ticketStage(cfg, w).id,
		priority: w.priority,
		title: w.title,
		assigneeIds: w.assignees.map((a) => a.id),
		watcherIds: [...w.watcherIds],
		pulls: [...w.pulls],
		autoDone: w.autoDone,
		component: w.component,
		labels: [...w.labels],
		fields: { ...w.fields },
		checklist: w.checklist.map((x) => ({ ...x })),
		epicId: w.epicId,
		releaseId: w.releaseId,
		dueOn: w.dueOn,
		points: w.points,
		links: w.links.map((l) => ({ ...l })),
		comment: "",
		internal: false,
		files: [],
		transition: null
	};
}
/** Vergleich von Feldwerten (leer = null) */
var sameFieldValue = (a, b) => JSON.stringify(a === "" || Array.isArray(a) && !a.length ? null : a ?? null) === JSON.stringify(b === "" || Array.isArray(b) && !b.length ? null : b ?? null);
// app/utils/wishes.ts
var WISH_KIND_OPTIONS = [
	{
		key: "wish",
		label: "Wunsch",
		hint: "Neue Funktion oder Verbesserung"
	},
	{
		key: "bug",
		label: "Fehler",
		hint: "Etwas funktioniert nicht wie erwartet"
	},
	{
		key: "feedback",
		label: "Feedback",
		hint: "Lob, Kritik, Eindruck"
	}
];
var WISH_PRIORITIES = [
	"low",
	"mid",
	"high",
	"crit"
];
/** Textfarbe der Ticketnummer je Art */
var wishKeyClass = (k) => k === "bug" ? "text-danger-text" : k === "wish" ? "text-rule-text" : "text-ok-text";
var wishPullVariant = (st) => ({
	draft: "dim",
	open: "ok",
	merged: "gold",
	live: "free",
	unknown: "muted"
})[st];
/** Farbe des Prioritäts-Quadrats */
var wishPriorityClass = (p) => ({
	low: "bg-line-strong",
	mid: "bg-accent",
	high: "bg-gold-line",
	crit: "bg-danger-text"
})[p];
// app/components/ticket/Board.vue?vue&type=script&setup=true&lang.ts
/** geschlossene Spalten zeigen ohne „Archiv“ nur so viele zuletzt geschlossene Tickets */
var CLOSED_LIMIT = 10;
var HIDDEN_KEY = "tickets-board-hidden";
var GROUP_KEY = "tickets-board-group";
var Board_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Board",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		data: {},
		visible: {},
		myId: {},
		selId: {}
	}, {
		"archive": {
			type: Boolean,
			required: true
		},
		"archiveModifiers": {}
	}),
	emits: /*@__PURE__*/ (0, vue_exports.mergeModels)(["open", "changed"], ["update:archive"]),
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const archive = (0, vue_exports.useModel)(__props, "archive");
		const toast = useToast();
		const cfg = (0, vue_exports.computed)(() => props.data.config);
		const sysOn = (k) => cfg.value.sys[k]?.on !== false;
		const stageOfW = (w) => ticketStage(cfg.value, w);
		const closed = (st) => st.base === "done" || st.base === "declined";
		const isOpen = (w) => w.status !== "done" && w.status !== "declined";
		const closedAt = (w) => new Date(w.statusChangedAt ?? w.createdAt).getTime();
		/** aufgeklappte geschlossene Spalten (nur bis zum Neuladen) */
		const expanded = (0, vue_exports.ref)(/* @__PURE__ */ new Set());
		/** je geschlossener Spalte die Tickets, die wegen der Grenze nicht gezeigt werden */
		const overflow = (0, vue_exports.computed)(() => {
			const out = /* @__PURE__ */ new Map();
			if (archive.value) return out;
			for (const st of cfg.value.stages) {
				if (!closed(st) || expanded.value.has(st.id)) continue;
				const rest = props.visible.filter((w) => stageOfW(w).id === st.id).sort((a, b) => closedAt(b) - closedAt(a)).slice(CLOSED_LIMIT);
				if (rest.length) out.set(st.id, new Set(rest.map((w) => w.id)));
			}
			return out;
		});
		const recent = (w) => !overflow.value.get(stageOfW(w).id)?.has(w.id);
		const hiddenCols = (0, vue_exports.ref)([]);
		(0, vue_exports.watch)(hiddenCols, (v) => localStorage.setItem(HIDDEN_KEY, JSON.stringify(v)));
		const hiddenStages = (0, vue_exports.computed)(() => cfg.value.stages.filter((s) => s.on && hiddenCols.value.includes(s.id)));
		const GROUPS = [
			{
				key: "none",
				label: "Keine"
			},
			{
				key: "assignee",
				label: "Zuständig"
			},
			{
				key: "epic",
				label: "Epic"
			},
			{
				key: "comp",
				label: "Komponente"
			},
			{
				key: "prio",
				label: "Priorität"
			}
		];
		const groups = (0, vue_exports.computed)(() => GROUPS.filter((g) => (g.key !== "epic" || sysOn("epic")) && (g.key !== "comp" || sysOn("component"))));
		const group = (0, vue_exports.ref)("none");
		(0, vue_exports.watch)(group, (g) => localStorage.setItem(GROUP_KEY, g));
		const lanes = (0, vue_exports.computed)(() => {
			const list = props.visible;
			function by(keyOf, order, label, color) {
				return order.map((k) => ({
					key: String(k ?? "–"),
					label: label(k),
					color: color?.(k),
					items: list.filter((w) => keyOf(w) === k)
				})).filter((l) => l.items.length);
			}
			switch (group.value) {
				case "epic": return by((w) => w.epicId, [...props.data.epics.map((e) => e.id), null], (k) => k === null ? "Ohne Epic" : `${props.data.epics.find((e) => e.id === k)?.title} · ${props.data.epics.find((e) => e.id === k)?.key}`, (k) => props.data.epics.find((e) => e.id === k)?.color);
				case "comp": return by((w) => w.component, [...cfg.value.components.map((c) => c.id), null], (k) => cfg.value.components.find((c) => c.id === k)?.name ?? "Ohne Komponente", (k) => cfg.value.components.find((c) => c.id === k)?.color);
				case "prio": return by((w) => w.priority, [...WISH_PRIORITIES].reverse(), (k) => WISH_PRIORITY_LABEL[k]);
				case "assignee": {
					const ids = [...new Set(list.flatMap((w) => w.assignees.map((a) => a.id)))];
					return by((w) => w.assignees[0]?.id ?? null, [
						...props.myId !== null && ids.includes(props.myId) ? [props.myId] : [],
						...ids.filter((id) => id !== props.myId),
						null
					], (k) => k === null ? "Niemand zuständig" : `${list.flatMap((w) => w.assignees).find((a) => a.id === k)?.name ?? "?"}${k === props.myId ? " (ich)" : ""}`);
				}
				default: return [{
					key: "",
					label: "",
					items: list
				}];
			}
		});
		const columns = (0, vue_exports.computed)(() => cfg.value.stages.filter((s) => s.on && !hiddenCols.value.includes(s.id)));
		const inCol = (items, st) => items.filter((w) => stageOfW(w).id === st.id);
		const colCount = (st) => inCol(props.visible, st).length;
		const hidden = (st) => overflow.value.get(st.id)?.size ?? 0;
		const compOf = (id) => cfg.value.components.find((c) => c.id === id) ?? null;
		const epicOf = (id) => props.data.epics.find((e) => e.id === id) ?? null;
		const blocked = (w) => w.links.some((l) => l.view === "blockedBy" && l.status !== "done" && l.status !== "declined");
		const comments = (w) => w.entries.filter((e) => e.type === "comment").length;
		const dragId = (0, vue_exports.ref)(null);
		const over = (0, vue_exports.ref)(null);
		/** Workflow streng: nur diese Spalten nehmen die gezogene Karte an */
		const dragAllowed = (0, vue_exports.computed)(() => {
			const w = props.data.wishes.find((x) => x.id === dragId.value);
			return w ? allowedTargets(cfg.value, workflowFor(cfg.value, w.kind), stageOfW(w).id) : null;
		});
		const dropOk = (st) => !dragAllowed.value || dragAllowed.value.includes(st.id);
		const move = (0, vue_exports.ref)(null);
		const moveHasMember = (0, vue_exports.computed)(() => !!move.value?.wish.by && move.value.wish.memberId !== props.myId);
		const moveCheck = (0, vue_exports.computed)(() => move.value ? checkMove(cfg.value, move.value.wish.kind, stageOfW(move.value.wish).id, move.value.to.id, {
			publicComment: !!move.value.comment.trim(),
			hasMember: moveHasMember.value
		}) : null);
		const moveNeedsComment = (0, vue_exports.computed)(() => !!move.value && checkMove(cfg.value, move.value.wish.kind, stageOfW(move.value.wish).id, move.value.to.id, {
			publicComment: false,
			hasMember: moveHasMember.value
		}).needsComment);
		/** Rückfrage: Nachricht ist Pflicht und geht immer raus */
		(0, vue_exports.watch)(moveNeedsComment, (v) => {
			if (v && move.value) move.value.notify = true;
		});
		const waitDays = (w) => Math.floor((Date.now() - new Date(w.stageChangedAt).getTime()) / 864e5);
		const repliedStage = (w) => workflowFor(cfg.value, w.kind).replyTo === stageOfW(w).id;
		const moveOpenReq = (0, vue_exports.computed)(() => move.value ? openRequiredFor(move.value.wish.checklist, move.value.to) : []);
		const moveSees = (0, vue_exports.computed)(() => !!move.value && (move.value.to.base !== move.value.wish.status || !!move.value.comment.trim()));
		const moving = (0, vue_exports.ref)(false);
		async function doMove() {
			const m = move.value;
			if (!m) return;
			moving.value = true;
			try {
				const body = {
					stage: m.to.id,
					comment: m.comment.trim() || void 0,
					notify: m.notify,
					transition: moveCheck.value?.transition?.id
				};
				const r = await $fetch$1(`/api/admin/wishes/${m.wish.id}`, {
					method: "PATCH",
					body
				});
				toast.add({
					title: `${m.wish.key} → ${m.to.name}${r.notified ? ` · 1 Benachrichtigung an ${m.wish.by}` : " · ohne Benachrichtigung"}`,
					color: "success"
				});
				move.value = null;
				emit("changed");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				moving.value = false;
			}
		}
		const movePh = (st) => st.base === "declined" ? "z. B. warum nicht" : st.base === "done" ? "z. B. Ist seit heute live." : "z. B. Kommt mit dem nächsten Update.";
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-col gap-3" }, _attrs))}><div class="flex flex-wrap items-center justify-between gap-2"><div class="flex items-center gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`ZEILEN`);
					else return [(0, vue_exports.createTextVNode)("ZEILEN")];
				}),
				_: 1
			}, _parent));
			_push(`<div class="inline-flex flex-wrap overflow-hidden rounded-sm border border-line-control" role="group" aria-label="Zeilen"><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(groups), (g) => {
				_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(group) === g.key ? "bg-surface-300 text-ink" : "text-ink-muted", "min-h-8 px-2.5 text-[12px] font-semibold"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(group) === g.key)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `ticket-lanes-${g.key}`)}>${(0, server_renderer_exports.ssrInterpolate)(g.label)}</button>`);
			});
			_push(`<!--]--></div></div><span class="flex items-center gap-3"><span class="text-[12px] text-ink-dim">Ziehen ändert den Stand · Klick öffnet · <span class="font-mono">C</span> neues Ticket · <span class="font-mono">/</span> suchen</span>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-pressed": archive.value,
				"data-testid": "wish-archive",
				onClick: ($event) => archive.value = !archive.value
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Archiv `);
					else return [(0, vue_exports.createTextVNode)(" Archiv ")];
				}),
				_: 1
			}, _parent));
			_push(`</span></div>`);
			if ((0, vue_exports.unref)(hiddenStages).length) {
				_push(`<div class="flex flex-wrap items-center gap-2" data-testid="ticket-hidden-cols"><span class="text-[12px] text-ink-dim">Ausgeblendet:</span><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(hiddenStages), (st) => {
					_push(`<button type="button" class="inline-flex min-h-7 items-center gap-1.5 rounded-sm border border-line-control px-2 text-[12px] font-semibold text-ink-muted hover:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("title", `Spalte „${st.name}“ wieder zeigen`)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `ticket-col-show-${st.id}`)}>${(0, server_renderer_exports.ssrInterpolate)(st.name)} `);
					_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent));
					_push(`</button>`);
				});
				_push(`<!--]--></div>`);
			} else _push(`<!---->`);
			_push(`<div class="grid items-start gap-x-3 gap-y-2 overflow-x-auto pb-1.5" style="${(0, server_renderer_exports.ssrRenderStyle)({ gridTemplateColumns: `repeat(${(0, vue_exports.unref)(columns).length}, minmax(220px, 1fr))` })}" data-testid="wish-board"><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(columns), (st) => {
				_push(`<div class="flex items-center gap-2 rounded-t-md border border-b-0 border-line bg-surface-100 px-3 py-2.5">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					size: "s",
					variant: (0, vue_exports.unref)(stageVariant)(st)
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(st.name)}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(st.name), 1)];
					}),
					_: 2
				}, _parent));
				_push(`<span class="font-mono text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(colCount(st))}</span>`);
				if (st.wip) _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([colCount(st) > st.wip ? "font-semibold text-danger-text" : "text-ink-dim", "ml-auto font-mono text-[11px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("title", `WIP-Grenze ${st.wip}`)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `ticket-wip-${st.id}`)}>${(0, server_renderer_exports.ssrInterpolate)(colCount(st))}/${(0, server_renderer_exports.ssrInterpolate)(st.wip)}</span>`);
				else if (hidden(st)) _push(`<span class="ml-auto text-[11px] text-ink-dim">letzte ${(0, server_renderer_exports.ssrInterpolate)(CLOSED_LIMIT)}</span>`);
				else _push(`<!---->`);
				_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([st.wip || hidden(st) ? "" : "ml-auto", "text-ink-dim hover:text-ink"])}"${(0, server_renderer_exports.ssrRenderAttr)("title", `Spalte „${st.name}“ ausblenden`)}${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Spalte „${st.name}“ ausblenden`)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `ticket-col-hide-${st.id}`)}>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "eye-off" }, null, _parent));
				_push(`</button></div>`);
			});
			_push(`<!--]--><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(lanes), (lane) => {
				_push(`<!--[-->`);
				if (lane.label) {
					_push(`<div class="sticky left-0 flex items-center gap-2 pt-2 text-[13px] font-semibold text-ink-soft" style="grid-column:1 / -1;" data-testid="ticket-lane">`);
					if (lane.color) _push(`<span class="inline-block size-2.5 rounded-xs" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: lane.color })}"></span>`);
					else _push(`<!---->`);
					_push(`${(0, server_renderer_exports.ssrInterpolate)(lane.label)} <span class="font-mono text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(lane.items.length)}</span></div>`);
				} else _push(`<!---->`);
				_push(`<!--[-->`);
				ssrRenderList((0, vue_exports.unref)(columns), (st) => {
					_push(`<section class="${(0, server_renderer_exports.ssrRenderClass)([[
						(0, vue_exports.unref)(over) === `${lane.key}|${st.id}` && dropOk(st) ? "border-accent bg-accent-soft" : "border-line bg-surface-100",
						!dropOk(st) ? "opacity-40" : "",
						lane.label ? "rounded-md" : "min-h-[300px] rounded-b-md",
						st.wip && colCount(st) > st.wip ? "border-t-danger-text" : ""
					], "flex min-h-24 flex-col border"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", lane.label ? `${st.name} · ${lane.label}` : st.name)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `wish-col-${st.id}`)}><div class="flex flex-col gap-2 p-2.5"><!--[-->`);
					ssrRenderList(inCol(lane.items, st).filter(recent), (w) => {
						_push(`<button type="button" draggable="true" class="${(0, server_renderer_exports.ssrRenderClass)([[
							__props.selId === w.id ? "border-accent ring-1 ring-accent" : "border-line",
							w.status === "new" || w.memberReplied ? "border-l-[3px] border-l-accent" : "",
							(0, vue_exports.unref)(dragId) === w.id ? "opacity-50" : ""
						], "flex w-full cursor-grab flex-col gap-2 rounded-sm border bg-surface-200 px-3 py-2.5 text-left select-none hover:border-line-control [&_*]:pointer-events-none"])}" style="${(0, server_renderer_exports.ssrRenderStyle)(sysOn("epic") && epicOf(w.epicId) && !(w.status === "new" || w.memberReplied) ? { borderLeft: `3px solid ${epicOf(w.epicId).color}` } : void 0)}" data-testid="wish-card"${(0, server_renderer_exports.ssrRenderAttr)("data-key", w.key)}><span class="flex items-center gap-2"><span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishKeyClass)(w.kind), "font-mono text-[12px] font-medium tracking-[0.04em] whitespace-nowrap"])}">${(0, server_renderer_exports.ssrInterpolate)(w.key)}</span>`);
						if (blocked(w)) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
							name: "ban",
							class: "text-danger-text",
							title: "wird blockiert"
						}, null, _parent));
						else _push(`<!---->`);
						if (w.memberReplied) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							size: "s",
							variant: "ok"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(repliedStage(w) ? "ANTWORT" : "NACHFRAGE")}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(repliedStage(w) ? "ANTWORT" : "NACHFRAGE"), 1)];
							}),
							_: 2
						}, _parent));
						else if (stageOfW(w).wait) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							size: "s",
							variant: "gold",
							title: `Wartet seit ${waitDays(w)} Tagen auf ${w.by ?? "die Person"}`,
							"data-testid": "wish-card-waiting"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` WARTET ${(0, server_renderer_exports.ssrInterpolate)(waitDays(w))}T `);
								else return [(0, vue_exports.createTextVNode)(" WARTET " + (0, vue_exports.toDisplayString)(waitDays(w)) + "T ", 1)];
							}),
							_: 2
						}, _parent));
						else _push(`<!---->`);
						_push(`<span class="ml-auto inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted"><i class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishPriorityClass)(w.priority), "inline-block size-2 rounded-[1px]"])}"></i>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[w.priority])}</span></span><span class="text-[14px] leading-snug font-semibold">${(0, server_renderer_exports.ssrInterpolate)(w.title)}</span>`);
						if (sysOn("component") && w.component || sysOn("epic") && w.epicId || sysOn("labels") && w.labels.length) {
							_push(`<span class="flex flex-wrap gap-1">`);
							if (sysOn("component") && compOf(w.component)) _push(`<span class="inline-flex items-center gap-1 rounded-xs border border-line-strong px-1.5 text-[11px] text-ink-soft"><i class="inline-block size-1.5 rounded-full" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: compOf(w.component).color })}"></i>${(0, server_renderer_exports.ssrInterpolate)(compOf(w.component).name)}</span>`);
							else _push(`<!---->`);
							if (sysOn("epic") && epicOf(w.epicId)) _push(`<span class="rounded-xs px-1.5 text-[11px] font-semibold" style="${(0, server_renderer_exports.ssrRenderStyle)({
								color: epicOf(w.epicId).color,
								background: `${epicOf(w.epicId).color}22`
							})}">${(0, server_renderer_exports.ssrInterpolate)(epicOf(w.epicId).title)}</span>`);
							else _push(`<!---->`);
							if (sysOn("labels")) {
								_push(`<!--[-->`);
								ssrRenderList(w.labels, (l) => {
									_push(`<span class="rounded-xs border border-dashed border-line-strong px-1.5 font-mono text-[10px] text-ink-muted">#${(0, server_renderer_exports.ssrInterpolate)(l)}</span>`);
								});
								_push(`<!--]-->`);
							} else _push(`<!---->`);
							_push(`</span>`);
						} else _push(`<!---->`);
						if (w.pulls.length) {
							_push(`<span class="flex flex-wrap gap-1"><!--[-->`);
							ssrRenderList(w.pulls, (p) => {
								_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
									key: p.number,
									size: "s",
									variant: (0, vue_exports.unref)(wishPullVariant)(p.state)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`#${(0, server_renderer_exports.ssrInterpolate)(p.number)} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_PULL_LABEL)[p.state])}`);
										else return [(0, vue_exports.createTextVNode)("#" + (0, vue_exports.toDisplayString)(p.number) + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_PULL_LABEL)[p.state]), 1)];
									}),
									_: 2
								}, _parent));
							});
							_push(`<!--]--></span>`);
						} else _push(`<!---->`);
						_push(`<span class="flex items-center gap-2 text-[12px] text-ink-muted">`);
						if (sysOn("subtasks") && w.checklist.length) {
							_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([w.checklist.every((x) => x.d) && "text-ok-text", "inline-flex shrink-0 items-center gap-0.5 font-mono"])}" title="Checkliste">`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "list-checks" }, null, _parent));
							_push(`${(0, server_renderer_exports.ssrInterpolate)(w.checklist.filter((x) => x.d).length)}/${(0, server_renderer_exports.ssrInterpolate)(w.checklist.length)}</span>`);
						} else _push(`<!---->`);
						if (sysOn("due") && w.dueOn) {
							_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(isOverdue)(w.dueOn, isOpen(w)) && "font-semibold text-danger-text", "inline-flex shrink-0 items-center gap-0.5 font-mono"])}"${(0, server_renderer_exports.ssrRenderAttr)("title", `fällig ${w.dueOn}`)}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "calendar" }, null, _parent));
							_push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtDueShort)(w.dueOn))}</span>`);
						} else _push(`<!---->`);
						if (!w.checklist.length && !w.dueOn) _push(`<span class="min-w-0 truncate">${(0, server_renderer_exports.ssrInterpolate)(w.by ?? "Gelöschtes Mitglied")} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ticketAge)(w.createdAt))}</span>`);
						else _push(`<!---->`);
						_push(`<span class="flex-1"></span>`);
						if (w.files.length) {
							_push(`<span class="inline-flex shrink-0 items-center gap-0.5 font-mono"${(0, server_renderer_exports.ssrRenderAttr)("title", `${w.files.length} Anhänge`)}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "paperclip" }, null, _parent));
							_push(`${(0, server_renderer_exports.ssrInterpolate)(w.files.length)}</span>`);
						} else _push(`<!---->`);
						if (comments(w)) {
							_push(`<span class="inline-flex shrink-0 items-center gap-0.5 font-mono" title="Kommentare">`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "pencil" }, null, _parent));
							_push(`${(0, server_renderer_exports.ssrInterpolate)(comments(w))}</span>`);
						} else _push(`<!---->`);
						if (sysOn("points") && w.points !== null) _push(`<span class="shrink-0 rounded-full bg-surface-300 px-1.5 font-mono text-[11px] text-ink-soft" title="Schätzung">${(0, server_renderer_exports.ssrInterpolate)(w.points)}</span>`);
						else _push(`<!---->`);
						_push(`<span class="flex shrink-0 -space-x-1.5"${(0, server_renderer_exports.ssrRenderAttr)("title", w.assignees.length ? `Zuständig: ${w.assignees.map((a) => a.name).join(", ")}` : "Niemand zuständig")} data-testid="wish-card-assignees"><!--[-->`);
						ssrRenderList(w.assignees.slice(0, 3), (a) => {
							_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([a.id === __props.myId && "bg-accent-soft text-accent-text", "grid size-6 place-items-center rounded-full bg-surface-300 text-[10px] font-semibold text-ink-soft ring-2 ring-surface-200"])}">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ticketInitials)(a.name))}</span>`);
						});
						_push(`<!--]-->`);
						if (w.assignees.length > 3) _push(`<span class="grid size-6 place-items-center rounded-full bg-surface-300 text-[10px] font-semibold text-ink-soft ring-2 ring-surface-200">+${(0, server_renderer_exports.ssrInterpolate)(w.assignees.length - 3)}</span>`);
						else _push(`<!---->`);
						if (!w.assignees.length) _push(`<span class="grid size-6 place-items-center rounded-full bg-surface-300 text-[10px] font-semibold text-ink-soft">–</span>`);
						else _push(`<!---->`);
						_push(`</span></span></button>`);
					});
					_push(`<!--]-->`);
					if (!inCol(lane.items, st).filter(recent).length) _push(`<p class="m-0 px-1.5 py-3 text-center text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(lane.label ? "–" : "Hierher ziehen")}</p>`);
					else _push(`<!---->`);
					if (hidden(st) && lane === (0, vue_exports.unref)(lanes)[(0, vue_exports.unref)(lanes).length - 1]) _push(`<button type="button" class="px-1.5 py-1 text-center text-[12px] text-ink-dim hover:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `ticket-col-more-${st.id}`)}> + ${(0, server_renderer_exports.ssrInterpolate)(hidden(st))} weitere </button>`);
					else _push(`<!---->`);
					_push(`</div></section>`);
				});
				_push(`<!--]--><!--]-->`);
			});
			_push(`<!--]--></div><p class="m-0 text-[12px] text-ink-dim"> Ohne Maus: Ticket öffnen und den Stand dort wählen. </p>`);
			(0, server_renderer_exports.ssrRenderTeleport)(_push, (_push) => {
				if ((0, vue_exports.unref)(move)) {
					_push(`<div class="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4"><div class="flex w-[min(520px,100%)] flex-col gap-3.5 rounded-lg border border-line-control bg-surface-100 p-5" role="dialog" aria-modal="true"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${(0, vue_exports.unref)(move).wish.key} verschieben`)} data-testid="wish-move-dialog">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(move).wish.key)} VERSCHIEBEN`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(move).wish.key) + " VERSCHIEBEN", 1)];
						}),
						_: 1
					}, _parent));
					_push(`<h2 class="m-0 font-display text-[20px] font-bold uppercase">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(move).wish.title)}</h2><p class="m-0 flex items-center gap-2 text-[14px]">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: (0, vue_exports.unref)(stageVariant)(stageOfW((0, vue_exports.unref)(move).wish))
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(stageOfW((0, vue_exports.unref)(move).wish).name)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(stageOfW((0, vue_exports.unref)(move).wish).name), 1)];
						}),
						_: 1
					}, _parent));
					_push(` → `);
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: (0, vue_exports.unref)(stageVariant)((0, vue_exports.unref)(move).to)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(move).to.name)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(move).to.name), 1)];
						}),
						_: 1
					}, _parent));
					_push(`</p>`);
					if ((0, vue_exports.unref)(moveOpenReq).length) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
						variant: "warn",
						"data-testid": "wish-move-required"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(moveOpenReq).length)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(moveOpenReq).length === 1 ? "Pflichtpunkt" : "Pflichtpunkte")} der Checkliste offen: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(moveOpenReq).map((x) => x.t).join(" · "))}. Verschieben geht trotzdem und steht im Verlauf. `);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(moveOpenReq).length) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(moveOpenReq).length === 1 ? "Pflichtpunkt" : "Pflichtpunkte") + " der Checkliste offen: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(moveOpenReq).map((x) => x.t).join(" · ")) + ". Verschieben geht trotzdem und steht im Verlauf. ", 1)];
						}),
						_: 1
					}, _parent));
					else _push(`<!---->`);
					if ((0, vue_exports.unref)(move).wish.by) {
						_push(`<!--[-->`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: (0, vue_exports.unref)(moveNeedsComment) ? `Nachricht an ${(0, vue_exports.unref)(move).wish.by} (Pflicht${(0, vue_exports.unref)(move).to.wait ? ": deine Rückfrage" : ""})` : `Nachricht an ${(0, vue_exports.unref)(move).wish.by} (optional, kommt in dieselbe Benachrichtigung)` }, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: (0, vue_exports.unref)(move).comment,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(move).comment = $event,
									as: "textarea",
									rows: "3",
									maxlength: "5000",
									placeholder: movePh((0, vue_exports.unref)(move).to),
									"data-testid": "wish-move-comment"
								}, null, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(move).comment,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(move).comment = $event,
									as: "textarea",
									rows: "3",
									maxlength: "5000",
									placeholder: movePh((0, vue_exports.unref)(move).to),
									"data-testid": "wish-move-comment"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"placeholder"
								])];
							}),
							_: 1
						}, _parent));
						_push(`<label class="flex items-center gap-2 text-[14px]"><input${(0, server_renderer_exports.ssrRenderDynamicModel)("checkbox", (0, vue_exports.unref)(move).notify, void 0)} type="checkbox"${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, vue_exports.unref)(moveNeedsComment)) ? " disabled" : ""} data-testid="wish-move-notify"> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(move).wish.by)} benachrichtigen </label>`);
						if (!(0, vue_exports.unref)(moveSees)) _push(`<p class="m-0 text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(move).wish.by)} sieht weiter „${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(move).to.wait ? "Wartet auf deine Antwort" : {
							new: "Neu",
							planned: "Eingeplant",
							progress: "In Arbeit",
							done: "Umgesetzt",
							declined: "Abgelehnt"
						}[(0, vue_exports.unref)(move).to.base])}“; ohne Nachricht gibt es keine Benachrichtigung. </p>`);
						else _push(`<!---->`);
						_push(`<!--]-->`);
					} else _push(`<!---->`);
					_push(`<div class="flex justify-end gap-2">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, { onClick: ($event) => move.value = null }, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Abbrechen `);
							else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
						}),
						_: 1
					}, _parent));
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						variant: "primary",
						disabled: (0, vue_exports.unref)(moving) || !!(0, vue_exports.unref)(moveCheck)?.error,
						title: (0, vue_exports.unref)(moveCheck)?.error ?? void 0,
						"data-testid": "wish-move-confirm",
						onClick: doMove
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(moveOpenReq).length ? "Trotzdem verschieben" : "Verschieben")}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(moveOpenReq).length ? "Trotzdem verschieben" : "Verschieben"), 1)];
						}),
						_: 1
					}, _parent));
					_push(`</div></div></div>`);
				} else _push(`<!---->`);
			}, "body", false, _parent);
			_push(`</div>`);
		};
	}
});
// app/components/ticket/Board.vue
var _sfc_setup$26 = Board_vue_vue_type_script_setup_true_lang_default.setup;
Board_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/Board.vue");
	return _sfc_setup$26 ? _sfc_setup$26(props, ctx) : void 0;
};
var Board_default = Object.assign(Board_vue_vue_type_script_setup_true_lang_default, { __name: "TicketBoard" });
// app/components/ticket/List.vue?vue&type=script&setup=true&lang.ts
var MENU = "absolute z-30 mt-1 flex max-h-[320px] min-w-[200px] flex-col overflow-y-auto rounded-md border border-line-control bg-surface-200 p-1 shadow-[0_10px_30px_rgb(0_0_0/0.45)]";
var ITEM = "cursor-pointer rounded-sm border-0 bg-transparent px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-surface-300";
var TH$4 = "cursor-pointer border-b border-line bg-surface-200 px-2.5 py-2 text-left font-mono text-[10.5px] font-medium tracking-[0.1em] whitespace-nowrap text-ink-dim uppercase select-none hover:text-ink";
var DIM = "text-ink-dim";
var List_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "List",
	__ssrInlineRender: true,
	props: {
		data: {},
		visible: {},
		myId: {}
	},
	emits: ["open", "changed"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		useToast();
		const cfg = (0, vue_exports.computed)(() => props.data.config);
		const PRIO_ORDER = [...WISH_PRIORITIES].reverse();
		const sysOn = (k) => cfg.value.sys[k]?.on !== false;
		const releaseOf = (id) => props.data.releases.find((r) => r.id === id) ?? null;
		const epicOf = (id) => props.data.epics.find((e) => e.id === id) ?? null;
		const compOf = (id) => cfg.value.components.find((c) => c.id === id) ?? null;
		const stageIndex = (w) => cfg.value.stages.findIndex((s) => s.id === ticketStage(cfg.value, w).id);
		const allCols = (0, vue_exports.computed)(() => {
			const sys = [
				{
					key: "kind",
					label: "Art",
					custom: false,
					sort: (w) => w.kind
				},
				{
					key: "prio",
					label: "Priorität",
					custom: false,
					sort: (w) => PRIO_ORDER.indexOf(w.priority)
				},
				{
					key: "comp",
					label: "Komponente",
					custom: false,
					sys: "component",
					sort: (w) => compOf(w.component)?.name ?? null
				},
				{
					key: "assignees",
					label: "Zuständig",
					custom: false,
					sort: (w) => w.assignees[0]?.name ?? null
				},
				{
					key: "epic",
					label: "Epic",
					custom: false,
					sys: "epic",
					sort: (w) => epicOf(w.epicId)?.title ?? null
				},
				{
					key: "release",
					label: "Release",
					custom: false,
					sys: "release",
					sort: (w) => releaseOf(w.releaseId)?.name ?? null
				},
				{
					key: "due",
					label: "Fällig",
					custom: false,
					sys: "due",
					sort: (w) => w.dueOn
				},
				{
					key: "points",
					label: "Punkte",
					custom: false,
					sys: "points",
					sort: (w) => w.points
				},
				{
					key: "labels",
					label: "Labels",
					custom: false,
					sys: "labels",
					sort: (w) => w.labels[0] ?? null
				},
				{
					key: "by",
					label: "Eingereicht von",
					custom: false,
					sort: (w) => w.by
				},
				{
					key: "updated",
					label: "Aktualisiert",
					custom: false,
					sort: (w) => new Date(ticketUpdatedAt(w)).getTime()
				}
			];
			const custom = cfg.value.fields.map((f) => ({
				key: `cf_${f.id}`,
				label: f.name,
				custom: true,
				field: f,
				sort: (w) => showField(props.data, f, w.fields[f.id]) || null
			}));
			return [...sys.filter((c) => !c.sys || sysOn(c.sys)), ...custom];
		});
		const chosen = (0, vue_exports.ref)([...[
			"comp",
			"assignees",
			"prio",
			"release",
			"updated"
		]]);
		const cols = (0, vue_exports.computed)(() => allCols.value.filter((c) => chosen.value.includes(c.key)));
		const sort = (0, vue_exports.ref)({
			key: "updated",
			dir: -1
		});
		/** Uhr für „Aktualisiert“ (minutengenau, pausiert im Hintergrund) */
		const now = (0, vue_exports.ref)(Date.now());
		const sortFn = (key) => {
			if (key === "key") return (w) => w.key;
			if (key === "title") return (w) => w.title;
			if (key === "stage") return stageIndex;
			return allCols.value.find((c) => c.key === key)?.sort ?? (() => null);
		};
		const rows = (0, vue_exports.computed)(() => {
			const get = sortFn(sort.value.key);
			const dir = sort.value.dir;
			return [...props.visible].sort((a, b) => {
				const x = get(a);
				const y = get(b);
				if (x === null || x === "") return y === null || y === "" ? 0 : 1;
				if (y === null || y === "") return -1;
				return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "de", { numeric: true })) * dir;
			});
		});
		const arrow = (key) => sort.value.key === key ? sort.value.dir === 1 ? " ▲" : " ▼" : "";
		const sel = (0, vue_exports.ref)([]);
		(0, vue_exports.watch)(() => props.visible, (list) => {
			const ids = new Set(list.map((w) => w.id));
			if (sel.value.some((id) => !ids.has(id))) sel.value = sel.value.filter((id) => ids.has(id));
		});
		const allSel = (0, vue_exports.computed)(() => rows.value.length > 0 && rows.value.every((w) => sel.value.includes(w.id)));
		const bulkMenus = (0, vue_exports.computed)(() => {
			const out = [
				{
					kind: "stage",
					label: "Stand",
					opts: cfg.value.stages.filter((s) => s.on).map((s) => ({
						value: s.id,
						label: s.name,
						body: { stage: s.id },
						text: `Stand → ${s.name}`
					}))
				},
				{
					kind: "assignee",
					label: "Zuständig",
					opts: props.data.superusers.map((u) => ({
						value: String(u.id),
						label: `${u.name}${u.id === props.myId ? " (ich)" : ""}`,
						body: { addAssignee: u.id },
						text: `+ Zuständig ${u.name}`
					}))
				},
				{
					kind: "prio",
					label: "Priorität",
					opts: PRIO_ORDER.map((p) => ({
						value: p,
						label: WISH_PRIORITY_LABEL[p],
						body: { priority: p },
						text: `Priorität → ${WISH_PRIORITY_LABEL[p]}`
					}))
				}
			];
			if (sysOn("release")) out.push({
				kind: "release",
				label: "Release",
				opts: [{
					value: "",
					label: "Backlog (ohne Release)",
					body: { releaseId: null },
					text: "Release → Backlog"
				}, ...props.data.releases.filter((r) => r.state !== "live").map((r) => ({
					value: String(r.id),
					label: r.name,
					body: { releaseId: r.id },
					text: `Release → ${r.name}`
				}))]
			});
			if (sysOn("epic")) out.push({
				kind: "epic",
				label: "Epic",
				opts: [{
					value: "",
					label: "Kein Epic",
					body: { epicId: null },
					text: "Epic entfernt"
				}, ...props.data.epics.filter((e) => !e.closed).map((e) => ({
					value: String(e.id),
					label: `${e.key} · ${e.title}`,
					body: { epicId: e.id },
					text: `Epic → ${e.title}`
				}))]
			});
			if (sysOn("labels")) out.push({
				kind: "label",
				label: "+ Label",
				opts: cfg.value.labels.map((l) => ({
					value: l,
					label: `#${l}`,
					body: { addLabel: l },
					text: `+ Label #${l}`
				}))
			});
			return out;
		});
		const menu = (0, vue_exports.ref)(null);
		const root = (0, vue_exports.ref)(null);
		const notify = (0, vue_exports.ref)(true);
		const busy = (0, vue_exports.ref)(false);
		const open = (w) => ticketCategory(w.status) !== "closed";
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				ref_key: "root",
				ref: root,
				class: "flex flex-col gap-2.5",
				"data-testid": "ticket-list"
			}, _attrs))}><div class="flex flex-wrap items-center justify-between gap-2"><span class="text-[12.5px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(rows).length)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(rows).length === 1 ? "Ticket" : "Tickets")} · Spaltenkopf anklicken sortiert · Haken für Massenbearbeitung</span><div class="relative" data-menu>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-expanded": (0, vue_exports.unref)(menu) === "cols",
				"data-testid": "ticket-list-cols",
				onClick: ($event) => menu.value = (0, vue_exports.unref)(menu) === "cols" ? null : "cols"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(` Spalten `);
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "chevron-down" }, null, _parent, _scopeId));
					} else return [(0, vue_exports.createTextVNode)(" Spalten "), (0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(menu) === "cols") {
				_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([MENU, "right-0"])}" role="group" aria-label="Spalten"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(allCols), (c) => {
					_push(`<label class="flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-[13px] text-ink hover:bg-surface-300"><input type="checkbox" class="size-4 accent-[var(--accent)]"${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, vue_exports.unref)(chosen).includes(c.key)) ? " checked" : ""}${(0, server_renderer_exports.ssrRenderAttr)("data-col", c.key)}><span class="flex-1">${(0, server_renderer_exports.ssrInterpolate)(c.label)}</span>`);
					if (c.custom) _push(`<span class="text-[11px] text-ink-dim">eigenes Feld</span>`);
					else _push(`<!---->`);
					_push(`</label>`);
				});
				_push(`<!--]--></div>`);
			} else _push(`<!---->`);
			_push(`</div></div><div class="overflow-x-auto rounded-md border border-line bg-surface-100"><table class="w-full border-collapse text-[13px]"><thead><tr><th class="w-8 border-b border-line bg-surface-200 px-2.5 py-2"><input type="checkbox" class="size-4 accent-[var(--accent)]"${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, vue_exports.unref)(allSel)) ? " checked" : ""} aria-label="Alle auswählen" data-testid="ticket-list-select-all"></th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$4)}"${(0, server_renderer_exports.ssrRenderAttr)("aria-sort", (0, vue_exports.unref)(sort).key === "key" ? (0, vue_exports.unref)(sort).dir === 1 ? "ascending" : "descending" : void 0)}> Schlüssel${(0, server_renderer_exports.ssrInterpolate)(arrow("key"))}</th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$4)}"${(0, server_renderer_exports.ssrRenderAttr)("aria-sort", (0, vue_exports.unref)(sort).key === "title" ? (0, vue_exports.unref)(sort).dir === 1 ? "ascending" : "descending" : void 0)}> Titel${(0, server_renderer_exports.ssrInterpolate)(arrow("title"))}</th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$4)}"${(0, server_renderer_exports.ssrRenderAttr)("aria-sort", (0, vue_exports.unref)(sort).key === "stage" ? (0, vue_exports.unref)(sort).dir === 1 ? "ascending" : "descending" : void 0)}> Stand${(0, server_renderer_exports.ssrInterpolate)(arrow("stage"))}</th><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(cols), (c) => {
				_push(`<th class="${(0, server_renderer_exports.ssrRenderClass)(TH$4)}"${(0, server_renderer_exports.ssrRenderAttr)("aria-sort", (0, vue_exports.unref)(sort).key === c.key ? (0, vue_exports.unref)(sort).dir === 1 ? "ascending" : "descending" : void 0)}>${(0, server_renderer_exports.ssrInterpolate)(c.label)}${(0, server_renderer_exports.ssrInterpolate)(arrow(c.key))}</th>`);
			});
			_push(`<!--]--></tr></thead><tbody><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(rows), (w) => {
				_push(`<tr class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(sel).includes(w.id) ? "[&>td]:bg-accent-soft" : "hover:[&>td]:bg-surface-200", "[&>td]:border-b [&>td]:border-line [&>td]:px-2.5 [&>td]:py-2 [&>td]:align-middle [&>td]:whitespace-nowrap"])}" data-testid="ticket-list-row"${(0, server_renderer_exports.ssrRenderAttr)("data-key", w.key)}><td><input type="checkbox" class="size-4 accent-[var(--accent)]"${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, vue_exports.unref)(sel).includes(w.id)) ? " checked" : ""}${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${w.key} auswählen`)} data-testid="ticket-list-select"></td><td><span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishKeyClass)(w.kind), "font-mono text-[12px] font-medium tracking-[0.04em]"])}">${(0, server_renderer_exports.ssrInterpolate)(w.key)}</span></td><td class="min-w-[240px] !whitespace-normal"><button type="button" class="cursor-pointer border-0 bg-transparent p-0 text-left text-[13px] font-semibold text-ink hover:text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(w.title)}</button></td><td>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					size: "s",
					variant: (0, vue_exports.unref)(stageVariant)((0, vue_exports.unref)(ticketStage)((0, vue_exports.unref)(cfg), w))
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ticketStage)((0, vue_exports.unref)(cfg), w).name)}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ticketStage)((0, vue_exports.unref)(cfg), w).name), 1)];
					}),
					_: 2
				}, _parent));
				_push(`</td><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(cols), (c) => {
					_push(`<td>`);
					if (c.key === "kind") _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishKeyClass)(w.kind), "font-mono text-[12px]"])}">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_KIND_PREFIX)[w.kind])}</span>`);
					else if (c.key === "prio") _push(`<span class="inline-flex items-center gap-1.5 text-[12px] text-ink-soft"><i class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishPriorityClass)(w.priority), "inline-block size-2 rounded-[1px]"])}"></i>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[w.priority])}</span>`);
					else if (c.key === "comp") {
						_push(`<!--[-->`);
						if (compOf(w.component)) _push(`<span class="inline-flex items-center gap-1.5 text-[12px] text-ink-soft"><i class="inline-block size-2 rounded-full" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: compOf(w.component).color })}"></i>${(0, server_renderer_exports.ssrInterpolate)(compOf(w.component).name)}</span>`);
						else _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)(DIM)}">–</span>`);
						_push(`<!--]-->`);
					} else if (c.key === "assignees") _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)(w.assignees.length ? "text-ink-soft" : DIM)}">${(0, server_renderer_exports.ssrInterpolate)(w.assignees.length ? w.assignees.map((a) => a.name).join(", ") : "–")}</span>`);
					else if (c.key === "epic") {
						_push(`<!--[-->`);
						if (epicOf(w.epicId)) _push(`<span class="inline-flex items-center gap-1.5 text-[12px] text-ink-soft"><i class="inline-block size-2 rounded-[1px]" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: epicOf(w.epicId).color })}"></i>${(0, server_renderer_exports.ssrInterpolate)(epicOf(w.epicId).title)}</span>`);
						else _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)(DIM)}">–</span>`);
						_push(`<!--]-->`);
					} else if (c.key === "release") _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)(w.releaseId ? "text-ink-soft" : DIM)}">${(0, server_renderer_exports.ssrInterpolate)(releaseOf(w.releaseId)?.name ?? "–")}</span>`);
					else if (c.key === "due") _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([!w.dueOn ? DIM : (0, vue_exports.unref)(isOverdue)(w.dueOn, open(w)) ? "text-danger-text" : "text-ink-soft", "font-mono text-[12px]"])}">${(0, server_renderer_exports.ssrInterpolate)(w.dueOn ? (0, vue_exports.unref)(fmtDueShort)(w.dueOn) : "–")}</span>`);
					else if (c.key === "points") _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([w.points === null ? DIM : "text-ink-soft", "font-mono text-[12px]"])}">${(0, server_renderer_exports.ssrInterpolate)(w.points ?? "–")}</span>`);
					else if (c.key === "labels") {
						_push(`<span class="inline-flex flex-wrap gap-1"><!--[-->`);
						ssrRenderList(w.labels, (l) => {
							_push(`<span class="rounded-xs border border-line-strong px-1.5 font-mono text-[11px] text-ink-muted">#${(0, server_renderer_exports.ssrInterpolate)(l)}</span>`);
						});
						_push(`<!--]-->`);
						if (!w.labels.length) _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)(DIM)}">–</span>`);
						else _push(`<!---->`);
						_push(`</span>`);
					} else if (c.key === "by") _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)(w.by ? "text-ink-soft" : DIM)}">${(0, server_renderer_exports.ssrInterpolate)(w.by ?? "–")}</span>`);
					else if (c.key === "updated") _push(`<span class="font-mono text-[12px] text-ink-muted"${(0, server_renderer_exports.ssrRenderAttr)("title", (0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(ticketUpdatedAt)(w)))}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ticketAgo)((0, vue_exports.unref)(ticketUpdatedAt)(w), (0, vue_exports.unref)(now)))}</span>`);
					else if (c.field) _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)((0, vue_exports.unref)(showField)(__props.data, c.field, w.fields[c.field.id]) ? "text-ink-soft" : DIM)}">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(showField)(__props.data, c.field, w.fields[c.field.id]) || "–")}</span>`);
					else _push(`<!---->`);
					_push(`</td>`);
				});
				_push(`<!--]--></tr>`);
			});
			_push(`<!--]-->`);
			if (!(0, vue_exports.unref)(rows).length) _push(`<tr><td${(0, server_renderer_exports.ssrRenderAttr)("colspan", 4 + (0, vue_exports.unref)(cols).length)} class="px-3 py-6 text-center text-[13px] text-ink-dim"> Keine Tickets für diese Filter. </td></tr>`);
			else _push(`<!---->`);
			_push(`</tbody></table></div>`);
			if ((0, vue_exports.unref)(sel).length) {
				_push(`<div class="sticky bottom-3 z-20 flex flex-wrap items-center gap-2 rounded-md border border-accent bg-surface-200 px-3 py-2.5 shadow-[0_10px_30px_rgb(0_0_0/0.45)]" data-testid="ticket-bulk"><b class="text-[13px]">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(sel).length)} ausgewählt</b><span class="text-ink-dim">·</span><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(bulkMenus), (m) => {
					_push(`<div class="relative" data-menu>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						disabled: (0, vue_exports.unref)(busy) || !m.opts.length,
						"aria-expanded": (0, vue_exports.unref)(menu) === m.kind,
						"data-testid": `ticket-bulk-${m.kind}`,
						onClick: ($event) => menu.value = (0, vue_exports.unref)(menu) === m.kind ? null : m.kind
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`${(0, server_renderer_exports.ssrInterpolate)(m.label)} `);
								_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "chevron-down" }, null, _parent, _scopeId));
							} else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(m.label) + " ", 1), (0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })];
						}),
						_: 2
					}, _parent));
					if ((0, vue_exports.unref)(menu) === m.kind) {
						_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([MENU, "bottom-full mb-1"])}" role="menu"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", m.label)}><!--[-->`);
						ssrRenderList(m.opts, (o) => {
							_push(`<button type="button" role="menuitem" class="${(0, server_renderer_exports.ssrRenderClass)(ITEM)}" data-testid="ticket-bulk-option"${(0, server_renderer_exports.ssrRenderAttr)("data-value", o.value)}>${(0, server_renderer_exports.ssrInterpolate)(o.label)}</button>`);
						});
						_push(`<!--]--></div>`);
					} else _push(`<!---->`);
					_push(`</div>`);
				});
				_push(`<!--]--><span class="flex-1"></span><label class="flex cursor-pointer items-center gap-2 text-[13px] text-ink" title="je Ticket höchstens eine Nachricht an die Person"><input${(0, server_renderer_exports.ssrRenderDynamicModel)("checkbox", (0, vue_exports.unref)(notify), void 0)} type="checkbox" class="size-4 accent-[var(--accent)]" data-testid="ticket-bulk-notify"> Benachrichtigen <span class="text-[12px] text-ink-dim max-sm:hidden">(je Ticket höchstens eine Nachricht an die Person)</span></label>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					variant: "ghost",
					"data-testid": "ticket-bulk-clear",
					onClick: ($event) => sel.value = []
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Auswahl aufheben `);
						else return [(0, vue_exports.createTextVNode)(" Auswahl aufheben ")];
					}),
					_: 1
				}, _parent));
				_push(`</div>`);
			} else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/ticket/List.vue
var _sfc_setup$25 = List_vue_vue_type_script_setup_true_lang_default.setup;
List_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/List.vue");
	return _sfc_setup$25 ? _sfc_setup$25(props, ctx) : void 0;
};
var List_default = Object.assign(List_vue_vue_type_script_setup_true_lang_default, { __name: "TicketList" });
// app/components/ticket/backlog/Epics.vue?vue&type=script&setup=true&lang.ts
var ROW = "flex w-full cursor-pointer flex-col gap-1.5 rounded-sm border px-3 py-2.5 text-left";
var Epics_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Epics",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({ data: {} }, {
		"modelValue": { default: null },
		"modelModifiers": {}
	}),
	emits: /*@__PURE__*/ (0, vue_exports.mergeModels)(["changed"], ["update:modelValue"]),
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const filter = (0, vue_exports.useModel)(__props, "modelValue");
		const toast = useToast();
		const rows = (0, vue_exports.computed)(() => [...props.data.epics].sort((a, b) => Number(a.closed) - Number(b.closed)).map((e) => {
			const ts = props.data.wishes.filter((w) => w.epicId === e.id);
			const done = ts.filter((w) => ticketCategory(w.status) === "closed").length;
			const active = ts.filter((w) => ticketCategory(w.status) === "active").length;
			return {
				e,
				total: ts.length,
				done,
				active
			};
		}));
		const pct = (n, total) => `${total ? n / total * 100 : 0}%`;
		const form = (0, vue_exports.ref)(null);
		const confirmDelete = (0, vue_exports.ref)(false);
		const busy = (0, vue_exports.ref)(false);
		function startNew() {
			form.value = {
				id: null,
				title: "",
				color: EPIC_COLORS[props.data.epics.length % EPIC_COLORS.length],
				closed: false
			};
			confirmDelete.value = false;
		}
		async function call(fn, ok) {
			busy.value = true;
			try {
				await fn();
				toast.add({
					title: ok,
					color: "success"
				});
				form.value = null;
				emit("changed");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				busy.value = false;
			}
		}
		function remove() {
			const f = form.value;
			if (!f?.id) return;
			const id = f.id;
			if (filter.value === id) filter.value = null;
			return call(() => $fetch$1(`/api/admin/tickets/epics/${id}`, { method: "DELETE" }), "Epic gelöscht, Tickets bleiben");
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<section${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col rounded-md border border-line bg-surface-100",
				"aria-label": "Epics"
			}, _attrs))}><div class="flex items-center gap-2 border-b border-line px-3 py-2.5">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, { class: "flex-1" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` EPICS `);
					else return [(0, vue_exports.createTextVNode)(" EPICS ")];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				variant: "ghost",
				"data-testid": "ticket-epic-add",
				onClick: startNew
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` + Epic `);
					else return [(0, vue_exports.createTextVNode)(" + Epic ")];
				}),
				_: 1
			}, _parent));
			_push(`</div><div class="flex flex-col gap-0.5 p-1.5"><button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([ROW, filter.value === null ? "border-accent bg-accent-soft" : "border-transparent hover:bg-surface-200"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", filter.value === null)} data-testid="ticket-epic-all"><b class="text-[13px]">Alle Tickets</b></button>`);
			if ((0, vue_exports.unref)(form) && (0, vue_exports.unref)(form).id === null) {
				_push(`<form class="flex flex-col gap-2 rounded-sm border border-line-control bg-bg p-2.5" data-testid="ticket-epic-form">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
					modelValue: (0, vue_exports.unref)(form).title,
					"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).title = $event,
					size: "s",
					maxlength: "120",
					placeholder: "Titel, z. B. AAR überarbeiten",
					"aria-label": "Titel des Epics",
					"data-testid": "ticket-epic-title"
				}, null, _parent));
				_push(`<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Farbe"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(EPIC_COLORS), (c) => {
					_push(`<button type="button" role="radio"${(0, server_renderer_exports.ssrRenderAttr)("aria-checked", (0, vue_exports.unref)(form).color === c)}${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Farbe ${c}`)} class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(form).color === c ? "border-ink" : "border-transparent", "size-6 cursor-pointer rounded-sm border-2"])}" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: c })}"></button>`);
				});
				_push(`<!--]--></div><div class="flex justify-end gap-2">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					variant: "ghost",
					onClick: ($event) => form.value = null
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Abbrechen `);
						else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					variant: "primary",
					type: "submit",
					disabled: (0, vue_exports.unref)(busy) || (0, vue_exports.unref)(form).title.trim().length < 2,
					"data-testid": "ticket-epic-save"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Anlegen `);
						else return [(0, vue_exports.createTextVNode)(" Anlegen ")];
					}),
					_: 1
				}, _parent));
				_push(`</div></form>`);
			} else _push(`<!---->`);
			_push(`<!--[-->`);
			ssrRenderList((0, vue_exports.unref)(rows), (r) => {
				_push(`<div class="flex flex-col" data-testid="ticket-epic-row"${(0, server_renderer_exports.ssrRenderAttr)("data-key", r.e.key)}><div class="relative"><button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([
					ROW,
					filter.value === r.e.id ? "border-accent bg-accent-soft" : "border-transparent hover:bg-surface-200",
					r.e.closed && "opacity-60"
				])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", filter.value === r.e.id)}><span class="flex items-center gap-2 pr-8"><i class="inline-block size-2.5 shrink-0 rounded-[2px]" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: r.e.color })}"></i><b class="min-w-0 flex-1 truncate text-[13px]">${(0, server_renderer_exports.ssrInterpolate)(r.e.title)}</b><span class="font-mono text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(r.e.key)}</span></span><span class="flex h-1.25 overflow-hidden rounded-full bg-surface-300" aria-hidden="true"><i class="block h-full bg-ok-text" style="${(0, server_renderer_exports.ssrRenderStyle)({ width: pct(r.done, r.total) })}"></i><i class="block h-full bg-accent" style="${(0, server_renderer_exports.ssrRenderStyle)({ width: pct(r.active, r.total) })}"></i></span><span class="text-[12px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(r.done)} von ${(0, server_renderer_exports.ssrInterpolate)(r.total)} erledigt · ${(0, server_renderer_exports.ssrInterpolate)(r.active)} in Arbeit`);
				if (r.e.closed) _push(`<!--[--> · abgeschlossen<!--]-->`);
				else _push(`<!---->`);
				_push(`</span></button><button type="button" class="absolute top-2 right-2 grid size-7 cursor-pointer place-items-center rounded-sm border-0 bg-transparent text-ink-dim hover:bg-surface-300 hover:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${r.e.key} bearbeiten`)} data-testid="ticket-epic-edit">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "pencil" }, null, _parent));
				_push(`</button></div>`);
				if ((0, vue_exports.unref)(form) && (0, vue_exports.unref)(form).id === r.e.id) {
					_push(`<form class="mt-1 flex flex-col gap-2 rounded-sm border border-line-control bg-bg p-2.5" data-testid="ticket-epic-form">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(form).title,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).title = $event,
						size: "s",
						maxlength: "120",
						"aria-label": "Titel des Epics"
					}, null, _parent));
					_push(`<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Farbe"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(EPIC_COLORS), (c) => {
						_push(`<button type="button" role="radio"${(0, server_renderer_exports.ssrRenderAttr)("aria-checked", (0, vue_exports.unref)(form).color === c)}${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Farbe ${c}`)} class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(form).color === c ? "border-ink" : "border-transparent", "size-6 cursor-pointer rounded-sm border-2"])}" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: c })}"></button>`);
					});
					_push(`<!--]--></div><label class="flex cursor-pointer items-center gap-2 text-[13px] text-ink"><input${(0, server_renderer_exports.ssrRenderDynamicModel)("checkbox", (0, vue_exports.unref)(form).closed, void 0)} type="checkbox" class="size-4 accent-[var(--accent)]"> Abgeschlossen </label>`);
					if ((0, vue_exports.unref)(confirmDelete)) {
						_push(`<div class="flex flex-wrap items-center gap-2 rounded-sm border border-danger-text bg-danger-soft px-2.5 py-2 text-[12.5px] text-danger-text"><span class="flex-1">Epic löschen? Die Tickets bleiben, nur die Zuordnung fällt weg.</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "ghost",
							onClick: ($event) => confirmDelete.value = false
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Abbrechen `);
								else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
							}),
							_: 2
						}, _parent));
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "danger",
							disabled: (0, vue_exports.unref)(busy),
							"data-testid": "ticket-epic-delete-confirm",
							onClick: remove
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Löschen `);
								else return [(0, vue_exports.createTextVNode)(" Löschen ")];
							}),
							_: 2
						}, _parent));
						_push(`</div>`);
					} else {
						_push(`<div class="flex flex-wrap justify-end gap-2">`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "danger",
							class: "mr-auto",
							"data-testid": "ticket-epic-delete",
							onClick: ($event) => confirmDelete.value = true
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Löschen `);
								else return [(0, vue_exports.createTextVNode)(" Löschen ")];
							}),
							_: 2
						}, _parent));
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "ghost",
							onClick: ($event) => form.value = null
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Abbrechen `);
								else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
							}),
							_: 2
						}, _parent));
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "primary",
							type: "submit",
							disabled: (0, vue_exports.unref)(busy) || (0, vue_exports.unref)(form).title.trim().length < 2,
							"data-testid": "ticket-epic-save"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Speichern `);
								else return [(0, vue_exports.createTextVNode)(" Speichern ")];
							}),
							_: 2
						}, _parent));
						_push(`</div>`);
					}
					_push(`</form>`);
				} else _push(`<!---->`);
				_push(`</div>`);
			});
			_push(`<!--]-->`);
			if (!(0, vue_exports.unref)(rows).length && !(0, vue_exports.unref)(form)) _push(`<p class="m-0 px-3 py-2 text-[12.5px] text-ink-dim"> Noch keine Epics. </p>`);
			else _push(`<!---->`);
			_push(`</div><div class="border-t border-line p-3">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "info" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<span class="text-[12px]"${_scopeId}>Ein <b${_scopeId}>Epic</b> bündelt zusammengehörige Tickets (z. B. die Schritte eines größeren Umbaus). Ein <b${_scopeId}>Release</b> ist ein Deploy: was mit dem nächsten Deploy-PR live gehen soll.</span>`);
					else return [(0, vue_exports.createVNode)("span", { class: "text-[12px]" }, [
						(0, vue_exports.createTextVNode)("Ein "),
						(0, vue_exports.createVNode)("b", null, "Epic"),
						(0, vue_exports.createTextVNode)(" bündelt zusammengehörige Tickets (z. B. die Schritte eines größeren Umbaus). Ein "),
						(0, vue_exports.createVNode)("b", null, "Release"),
						(0, vue_exports.createTextVNode)(" ist ein Deploy: was mit dem nächsten Deploy-PR live gehen soll.")
					])];
				}),
				_: 1
			}, _parent));
			_push(`</div></section>`);
		};
	}
});
// app/components/ticket/backlog/Epics.vue
var _sfc_setup$24 = Epics_vue_vue_type_script_setup_true_lang_default.setup;
Epics_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/backlog/Epics.vue");
	return _sfc_setup$24 ? _sfc_setup$24(props, ctx) : void 0;
};
var Epics_default = Object.assign(Epics_vue_vue_type_script_setup_true_lang_default, { __name: "TicketBacklogEpics" });
// app/components/ticket/backlog/Row.vue?vue&type=script&setup=true&lang.ts
var ORD = "cursor-pointer rounded-sm border border-line-control bg-bg px-1.5 py-0.5 text-[11px] text-ink-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
var Row_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Row",
	__ssrInlineRender: true,
	props: {
		data: {},
		w: {},
		myId: {},
		ordered: { type: Boolean },
		first: { type: Boolean },
		last: { type: Boolean },
		canNext: { type: Boolean },
		busy: { type: Boolean },
		dragging: { type: Boolean },
		fixed: { type: Boolean }
	},
	emits: [
		"open",
		"move",
		"next",
		"dragstart",
		"dragend"
	],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const cfg = (0, vue_exports.computed)(() => props.data.config);
		const comp = (0, vue_exports.computed)(() => cfg.value.sys.component.on ? cfg.value.components.find((c) => c.id === props.w.component) ?? null : null);
		const stage = (0, vue_exports.computed)(() => ticketStage(cfg.value, props.w));
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: ["flex cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-line px-3 py-2 text-[13px] last:border-b-0 hover:bg-surface-200", __props.dragging && "opacity-50"],
				draggable: !__props.fixed,
				"data-testid": "ticket-backlog-row",
				"data-key": __props.w.key
			}, _attrs))}>`);
			if (!__props.fixed) {
				_push(`<span class="cursor-grab text-ink-dim max-sm:hidden" title="Ziehen: in ein Release oder ins Backlog" aria-hidden="true">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "grip" }, null, _parent));
				_push(`</span>`);
			} else _push(`<!---->`);
			_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishKeyClass)(__props.w.kind), "w-[64px] shrink-0 font-mono text-[12px] font-medium tracking-[0.04em]"])}">${(0, server_renderer_exports.ssrInterpolate)(__props.w.key)}</span><button type="button" class="min-w-[140px] flex-1 cursor-pointer border-0 bg-transparent p-0 text-left text-[13px] font-semibold text-ink hover:text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(__props.w.title)}</button>`);
			if ((0, vue_exports.unref)(comp)) _push(`<span class="inline-flex items-center gap-1.5 text-[12px] text-ink-muted max-md:hidden"><i class="inline-block size-2 rounded-full" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: (0, vue_exports.unref)(comp).color })}"></i>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(comp).name)}</span>`);
			else _push(`<!---->`);
			_push(`<span class="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted max-md:hidden"${(0, server_renderer_exports.ssrRenderAttr)("title", `Priorität ${(0, vue_exports.unref)(WISH_PRIORITY_LABEL)[__props.w.priority]}`)}><i class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishPriorityClass)(__props.w.priority), "inline-block size-2 rounded-[1px]"])}"></i>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[__props.w.priority])}</span>`);
			if ((0, vue_exports.unref)(cfg).sys.points.on && __props.w.points !== null) _push(`<span class="rounded-full bg-surface-300 px-1.5 font-mono text-[11px] text-ink-soft"${(0, server_renderer_exports.ssrRenderAttr)("title", `${__props.w.points} Punkte`)}>${(0, server_renderer_exports.ssrInterpolate)(__props.w.points)}</span>`);
			else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
				size: "s",
				variant: (0, vue_exports.unref)(stageVariant)((0, vue_exports.unref)(stage))
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(stage).name)}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(stage).name), 1)];
				}),
				_: 1
			}, _parent));
			_push(`<span class="flex shrink-0 -space-x-1.5"${(0, server_renderer_exports.ssrRenderAttr)("title", __props.w.assignees.length ? `Zuständig: ${__props.w.assignees.map((a) => a.name).join(", ")}` : "Niemand zuständig")}><!--[-->`);
			ssrRenderList(__props.w.assignees.slice(0, 3), (a) => {
				_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([a.id === __props.myId && "bg-accent-soft text-accent-text", "grid size-6 place-items-center rounded-full bg-surface-300 text-[10px] font-semibold text-ink-soft ring-2 ring-surface-100"])}">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ticketInitials)(a.name))}</span>`);
			});
			_push(`<!--]-->`);
			if (!__props.w.assignees.length) _push(`<span class="grid size-6 place-items-center rounded-full bg-surface-300 text-[10px] font-semibold text-ink-dim">–</span>`);
			else _push(`<!---->`);
			_push(`</span>`);
			if (__props.ordered) {
				_push(`<span class="flex shrink-0 items-center gap-1"><button type="button" class="${(0, server_renderer_exports.ssrRenderClass)(ORD)}"${(0, server_renderer_exports.ssrIncludeBooleanAttr)(__props.first || __props.busy) ? " disabled" : ""}${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${__props.w.key} nach oben`)} data-testid="ticket-backlog-up">▲</button><button type="button" class="${(0, server_renderer_exports.ssrRenderClass)(ORD)}"${(0, server_renderer_exports.ssrIncludeBooleanAttr)(__props.last || __props.busy) ? " disabled" : ""}${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${__props.w.key} nach unten`)} data-testid="ticket-backlog-down">▼</button>`);
				if (__props.canNext) _push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)(ORD)}"${(0, server_renderer_exports.ssrIncludeBooleanAttr)(__props.busy) ? " disabled" : ""}${(0, server_renderer_exports.ssrRenderAttr)("title", `${__props.w.key} in den nächsten Deploy`)} data-testid="ticket-backlog-next">→ Deploy</button>`);
				else _push(`<!---->`);
				_push(`</span>`);
			} else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/ticket/backlog/Row.vue
var _sfc_setup$23 = Row_vue_vue_type_script_setup_true_lang_default.setup;
Row_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/backlog/Row.vue");
	return _sfc_setup$23 ? _sfc_setup$23(props, ctx) : void 0;
};
var Row_default = Object.assign(Row_vue_vue_type_script_setup_true_lang_default, { __name: "TicketBacklogRow" });
// app/components/ticket/Backlog.vue?vue&type=script&setup=true&lang.ts
var PANEL = "flex flex-col rounded-md border bg-surface-100";
var Backlog_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Backlog",
	__ssrInlineRender: true,
	props: {
		data: {},
		visible: {},
		myId: {}
	},
	emits: ["open", "changed"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = useToast();
		const cfg = (0, vue_exports.computed)(() => props.data.config);
		const epicOn = (0, vue_exports.computed)(() => cfg.value.sys.epic.on);
		const releaseOn = (0, vue_exports.computed)(() => cfg.value.sys.release.on);
		const pointsOn = (0, vue_exports.computed)(() => cfg.value.sys.points.on);
		const epicF = (0, vue_exports.ref)(null);
		(0, vue_exports.watch)(epicOn, (on) => !on && (epicF.value = null));
		const inEpic = (w) => epicF.value === null || w.epicId === epicF.value;
		const isOpen = (w) => ticketCategory(w.status) !== "closed";
		const stageIdx = (w) => cfg.value.stages.findIndex((s) => s.id === ticketStage(cfg.value, w).id);
		const openRels = (0, vue_exports.computed)(() => props.data.releases.filter((r) => r.state !== "live").sort((a, b) => Number(b.state === "next") - Number(a.state === "next") || (a.plannedFor ?? "9999").localeCompare(b.plannedFor ?? "9999") || a.id - b.id));
		const liveRels = (0, vue_exports.computed)(() => props.data.releases.filter((r) => r.state === "live"));
		const nextRel = (0, vue_exports.computed)(() => openRels.value.find((r) => r.state === "next") ?? null);
		function section(r) {
			const ts = props.visible.filter((w) => w.releaseId === r.id && inEpic(w)).sort((a, b) => stageIdx(a) - stageIdx(b) || a.id - b.id);
			return {
				r,
				ts,
				done: ts.filter((w) => !isOpen(w)).length,
				test: ts.filter((w) => ticketStage(cfg.value, w).id === "test").length,
				points: ts.reduce((n, w) => n + (w.points ?? 0), 0)
			};
		}
		const openSections = (0, vue_exports.computed)(() => openRels.value.map(section));
		const liveSections = (0, vue_exports.computed)(() => liveRels.value.map(section));
		const pct = (n, total) => `${total ? n / total * 100 : 0}%`;
		const deployHref = (0, vue_exports.computed)(() => {
			const ids = nextRel.value ? props.data.wishes.filter((w) => w.releaseId === nextRel.value.id && isOpen(w)).map((w) => w.id) : [];
			return ids.length ? `/entwickler/deploy?tickets=${ids.join(",")}` : null;
		});
		/** Reihenfolge: sortierte (rank > 0) aufsteigend, danach nie sortierte, neueste zuerst */
		function byRank(a, b) {
			if (a.rank && b.rank) return a.rank - b.rank;
			if (a.rank || b.rank) return a.rank ? -1 : 1;
			return b.createdAt.localeCompare(a.createdAt);
		}
		const inBacklog = (w) => isOpen(w) && (!releaseOn.value || !w.releaseId);
		/** Neue Reihenfolge, bis die frischen Daten da sind (sonst springt die Zeile kurz zurück) */
		const pending = (0, vue_exports.ref)(null);
		(0, vue_exports.watch)(() => props.data, () => pending.value = null);
		const fullOrder = (0, vue_exports.computed)(() => {
			const all = props.data.wishes.filter(inBacklog);
			if (pending.value) {
				const pos = new Map(pending.value.map((id, i) => [id, i]));
				return all.sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9) || byRank(a, b));
			}
			return all.sort(byRank);
		});
		const backlog = (0, vue_exports.computed)(() => {
			const shown = new Set(props.visible.map((w) => w.id));
			return fullOrder.value.filter((w) => shown.has(w.id) && inEpic(w));
		});
		const busy = (0, vue_exports.ref)(false);
		async function run(fn) {
			busy.value = true;
			try {
				return await fn();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
				return;
			} finally {
				busy.value = false;
			}
		}
		/** Mit dem Nachbarn in der angezeigten Liste tauschen; gespeichert wird die ganze Reihenfolge des Backlogs */
		async function move(w, dir) {
			const shown = backlog.value;
			const other = shown[shown.findIndex((x) => x.id === w.id) + dir];
			if (!other || busy.value) return;
			const ids = fullOrder.value.map((x) => x.id);
			const i = ids.indexOf(w.id);
			const j = ids.indexOf(other.id);
			ids[i] = other.id;
			ids[j] = w.id;
			pending.value = ids;
			if (await run(() => $fetch$1("/api/admin/tickets/rank", {
				method: "POST",
				body: { ids }
			})) === void 0) pending.value = null;
			else emit("changed");
		}
		async function setRelease(w, releaseId) {
			if (w.releaseId === releaseId || busy.value) return;
			const name = releaseId === null ? "Backlog" : props.data.releases.find((r) => r.id === releaseId)?.name ?? "Release";
			const r = await run(() => $fetch$1(`/api/admin/wishes/${w.id}`, {
				method: "PATCH",
				body: {
					releaseId,
					notify: true
				}
			}));
			if (r === void 0) return;
			toast.add({
				title: `${w.key} → ${name}${r?.notified ? ` · 1 Nachricht an ${w.by ?? "die Person"}` : ""}`,
				color: "success"
			});
			emit("changed");
		}
		const dragId = (0, vue_exports.ref)(null);
		/** Ziel unter der Maus: Release-ID, 0 = Backlog */
		const over = (0, vue_exports.ref)(null);
		function onDragStart(e, w) {
			dragId.value = w.id;
			e.dataTransfer?.setData("text/plain", w.key);
			if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
		}
		function onDragEnd() {
			dragId.value = null;
			over.value = null;
		}
		const relForm = (0, vue_exports.ref)(null);
		const relDelete = (0, vue_exports.ref)(false);
		function newRelease() {
			relForm.value = {
				id: null,
				name: "",
				note: "",
				plannedFor: ""
			};
			relDelete.value = false;
		}
		function editRelease(r) {
			relForm.value = {
				id: r.id,
				name: r.name,
				note: r.note,
				plannedFor: r.plannedFor ?? ""
			};
			relDelete.value = false;
		}
		async function deleteRelease() {
			const f = relForm.value;
			if (!f?.id) return;
			const id = f.id;
			if (await run(() => $fetch$1(`/api/admin/tickets/releases/${id}`, { method: "DELETE" })) === void 0) return;
			toast.add({
				title: "Release gelöscht, die Tickets sind wieder im Backlog",
				color: "success"
			});
			relForm.value = null;
			emit("changed");
		}
		const forNotes = (r) => props.data.wishes.filter((w) => w.releaseId === r.id && w.status !== "declined" && w.fields["patchnotes"] === true).length;
		const notesLink = (0, vue_exports.ref)({});
		async function patchnotes(r) {
			const res = await run(() => $fetch$1(`/api/admin/tickets/releases/${r.id}/patchnotes`, { method: "POST" }));
			if (!res) return;
			notesLink.value = {
				...notesLink.value,
				[r.id]: res.link
			};
			toast.add({
				title: res.existing ? "Es gibt schon einen Entwurf für dieses Release." : `Patchnotes-Entwurf mit ${res.items} ${res.items === 1 ? "Punkt" : "Punkten"} angelegt.`,
				color: "success"
			});
		}
		const STATE_CHIP = {
			next: {
				text: "offen",
				variant: "ok"
			},
			planned: {
				text: "geplant",
				variant: "gold"
			},
			live: {
				text: "live",
				variant: "free"
			}
		};
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: ["grid grid-cols-1 items-start gap-4", (0, vue_exports.unref)(epicOn) && "lg:grid-cols-[260px_minmax(0,1fr)]"],
				"data-testid": "ticket-backlog"
			}, _attrs))}>`);
			if ((0, vue_exports.unref)(epicOn)) _push((0, server_renderer_exports.ssrRenderComponent)(Epics_default, {
				modelValue: (0, vue_exports.unref)(epicF),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(epicF) ? epicF.value = $event : null,
				data: __props.data,
				onChanged: ($event) => emit("changed")
			}, null, _parent));
			else _push(`<!---->`);
			_push(`<div class="flex min-w-0 flex-col gap-3">`);
			if ((0, vue_exports.unref)(releaseOn)) {
				_push(`<!--[--><div class="flex flex-wrap items-center justify-between gap-2"><span class="text-[12.5px] text-ink-muted">Zeilen mit der Maus in ein Release oder ins Backlog ziehen.</span>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					"data-testid": "ticket-release-add",
					onClick: ($event) => (0, vue_exports.unref)(relForm)?.id === null ? relForm.value = null : newRelease()
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` + Release `);
						else return [(0, vue_exports.createTextVNode)(" + Release ")];
					}),
					_: 1
				}, _parent));
				_push(`</div>`);
				if ((0, vue_exports.unref)(relForm)) {
					_push(`<form class="flex flex-col gap-2.5 rounded-md border border-line-control bg-surface-200 p-3" data-testid="ticket-release-form">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(relForm).id === null ? "NEUES RELEASE" : "RELEASE BEARBEITEN")}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(relForm).id === null ? "NEUES RELEASE" : "RELEASE BEARBEITEN"), 1)];
						}),
						_: 1
					}, _parent));
					_push(`<div class="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_1fr_160px]">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Name" }, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(relForm).name,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(relForm).name = $event,
								size: "s",
								maxlength: "80",
								placeholder: "z. B. AAR 2.0",
								"data-testid": "ticket-release-name"
							}, null, _parent, _scopeId));
							else return [(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(relForm).name,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(relForm).name = $event,
								size: "s",
								maxlength: "80",
								placeholder: "z. B. AAR 2.0",
								"data-testid": "ticket-release-name"
							}, null, 8, ["modelValue", "onUpdate:modelValue"])];
						}),
						_: 1
					}, _parent));
					_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Notiz (optional)" }, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(relForm).note,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(relForm).note = $event,
								size: "s",
								maxlength: "200",
								placeholder: "z. B. nach der Kampagne"
							}, null, _parent, _scopeId));
							else return [(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(relForm).note,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(relForm).note = $event,
								size: "s",
								maxlength: "200",
								placeholder: "z. B. nach der Kampagne"
							}, null, 8, ["modelValue", "onUpdate:modelValue"])];
						}),
						_: 1
					}, _parent));
					_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Geplant für" }, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(relForm).plannedFor,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(relForm).plannedFor = $event,
								size: "s",
								type: "date"
							}, null, _parent, _scopeId));
							else return [(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(relForm).plannedFor,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(relForm).plannedFor = $event,
								size: "s",
								type: "date"
							}, null, 8, ["modelValue", "onUpdate:modelValue"])];
						}),
						_: 1
					}, _parent));
					_push(`</div>`);
					if ((0, vue_exports.unref)(relDelete)) {
						_push(`<div class="flex flex-wrap items-center gap-2 rounded-sm border border-danger-text bg-danger-soft px-2.5 py-2 text-[12.5px] text-danger-text"><span class="flex-1">Release löschen? Die Tickets gehen zurück ins Backlog.</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "ghost",
							onClick: ($event) => relDelete.value = false
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Abbrechen `);
								else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
							}),
							_: 1
						}, _parent));
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "danger",
							disabled: (0, vue_exports.unref)(busy),
							"data-testid": "ticket-release-delete-confirm",
							onClick: deleteRelease
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Löschen `);
								else return [(0, vue_exports.createTextVNode)(" Löschen ")];
							}),
							_: 1
						}, _parent));
						_push(`</div>`);
					} else {
						_push(`<div class="flex flex-wrap justify-end gap-2">`);
						if ((0, vue_exports.unref)(relForm).id !== null) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "danger",
							class: "mr-auto",
							"data-testid": "ticket-release-delete",
							onClick: ($event) => relDelete.value = true
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Löschen `);
								else return [(0, vue_exports.createTextVNode)(" Löschen ")];
							}),
							_: 1
						}, _parent));
						else _push(`<!---->`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "ghost",
							onClick: ($event) => relForm.value = null
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Abbrechen `);
								else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
							}),
							_: 1
						}, _parent));
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "primary",
							type: "submit",
							disabled: (0, vue_exports.unref)(busy) || (0, vue_exports.unref)(relForm).name.trim().length < 2,
							"data-testid": "ticket-release-save"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(relForm).id === null ? "Anlegen" : "Speichern")}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(relForm).id === null ? "Anlegen" : "Speichern"), 1)];
							}),
							_: 1
						}, _parent));
						_push(`</div>`);
					}
					_push(`</form>`);
				} else _push(`<!---->`);
				_push(`<!--[-->`);
				ssrRenderList((0, vue_exports.unref)(openSections), (s) => {
					_push(`<section class="${(0, server_renderer_exports.ssrRenderClass)([PANEL, (0, vue_exports.unref)(over) === s.r.id ? "border-accent bg-accent-soft" : "border-line"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", s.r.name)} data-testid="ticket-release"${(0, server_renderer_exports.ssrRenderAttr)("data-state", s.r.state)}${(0, server_renderer_exports.ssrRenderAttr)("data-id", s.r.id)}><div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-line px-3.5 py-2.5"><b class="text-[14px]">${(0, server_renderer_exports.ssrInterpolate)(s.r.name)}</b>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: STATE_CHIP[s.r.state].variant
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(STATE_CHIP[s.r.state].text)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(STATE_CHIP[s.r.state].text), 1)];
						}),
						_: 2
					}, _parent));
					if (s.r.plannedFor) _push(`<span class="font-mono text-[11px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtDueShort)(s.r.plannedFor))}${(0, server_renderer_exports.ssrInterpolate)(s.r.plannedFor.slice(0, 4))}</span>`);
					else _push(`<!---->`);
					_push(`<span class="text-[12px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(s.r.note)}</span><span class="flex-1"></span><span class="font-mono text-[11px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(s.ts.length)} ${(0, server_renderer_exports.ssrInterpolate)(s.ts.length === 1 ? "Ticket" : "Tickets")}`);
					if ((0, vue_exports.unref)(pointsOn)) _push(`<!--[--> · ${(0, server_renderer_exports.ssrInterpolate)(s.points)} Punkte<!--]-->`);
					else _push(`<!---->`);
					_push(` · ${(0, server_renderer_exports.ssrInterpolate)(s.done + s.test)} fertig/im Test </span>`);
					if (s.r.state === "next") _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						variant: "primary",
						to: (0, vue_exports.unref)(deployHref) ?? void 0,
						disabled: !(0, vue_exports.unref)(deployHref),
						title: (0, vue_exports.unref)(deployHref) ? "Öffnet 02 Deploy mit diesen Tickets unter „Schließt“" : "Keine offenen Tickets im nächsten Deploy",
						"data-testid": "ticket-deploy-pr"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(` Deploy-PR anlegen `);
								_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
							} else return [(0, vue_exports.createTextVNode)(" Deploy-PR anlegen "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })];
						}),
						_: 2
					}, _parent));
					else _push(`<!---->`);
					if (s.r.state === "planned") _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "icon",
						variant: "ghost",
						"aria-label": `${s.r.name} bearbeiten`,
						"data-testid": "ticket-release-edit",
						onClick: ($event) => (0, vue_exports.unref)(relForm)?.id === s.r.id ? relForm.value = null : editRelease(s.r)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "pencil" }, null, _parent, _scopeId));
							else return [(0, vue_exports.createVNode)(Glyph_default, { name: "pencil" })];
						}),
						_: 2
					}, _parent));
					else _push(`<!---->`);
					_push(`</div><div class="px-3.5 pt-2.5"><span class="flex h-1.25 overflow-hidden rounded-full bg-surface-300" aria-hidden="true"><i class="block h-full bg-ok-text" style="${(0, server_renderer_exports.ssrRenderStyle)({ width: pct(s.done, s.ts.length) })}"></i><i class="block h-full bg-rule-text" style="${(0, server_renderer_exports.ssrRenderStyle)({ width: pct(s.test, s.ts.length) })}"></i></span></div><div class="py-1.5"><!--[-->`);
					ssrRenderList(s.ts, (w) => {
						_push((0, server_renderer_exports.ssrRenderComponent)(Row_default, {
							key: w.id,
							data: __props.data,
							w,
							"my-id": __props.myId,
							dragging: (0, vue_exports.unref)(dragId) === w.id,
							onOpen: ($event) => emit("open", w),
							onDragstart: ($event) => onDragStart($event, w),
							onDragend: onDragEnd
						}, null, _parent));
					});
					_push(`<!--]-->`);
					if (!s.ts.length) _push(`<p class="m-0 px-3.5 py-2.5 text-[12.5px] text-ink-dim"> Noch nichts eingeplant. Tickets aus dem Backlog hierher ziehen${(0, server_renderer_exports.ssrInterpolate)(s.r.state === "next" ? " oder dort „→ Deploy“ drücken" : "")}. </p>`);
					else _push(`<!---->`);
					_push(`</div></section>`);
				});
				_push(`<!--]--><!--]-->`);
			} else _push(`<!---->`);
			_push(`<section class="${(0, server_renderer_exports.ssrRenderClass)([PANEL, (0, vue_exports.unref)(over) === 0 ? "border-accent bg-accent-soft" : "border-line"])}" aria-label="Backlog" data-testid="ticket-release" data-state="backlog"><div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line px-3.5 py-2.5"><b class="text-[14px]">Backlog</b><span class="text-[12px] text-ink-muted">offen${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(releaseOn) ? ", ohne Release" : "")} · Reihenfolge = Wichtigkeit</span><span class="flex-1"></span><span class="font-mono text-[11px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(backlog).length)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(backlog).length === 1 ? "Ticket" : "Tickets")}</span></div><div class="py-1.5"><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(backlog), (w, i) => {
				_push((0, server_renderer_exports.ssrRenderComponent)(Row_default, {
					key: w.id,
					data: __props.data,
					w,
					"my-id": __props.myId,
					ordered: "",
					first: i === 0,
					last: i === (0, vue_exports.unref)(backlog).length - 1,
					"can-next": (0, vue_exports.unref)(releaseOn) && !!(0, vue_exports.unref)(nextRel),
					busy: (0, vue_exports.unref)(busy),
					fixed: !(0, vue_exports.unref)(releaseOn),
					dragging: (0, vue_exports.unref)(dragId) === w.id,
					onOpen: ($event) => emit("open", w),
					onMove: ($event) => move(w, $event),
					onNext: ($event) => setRelease(w, (0, vue_exports.unref)(nextRel).id),
					onDragstart: ($event) => onDragStart($event, w),
					onDragend: onDragEnd
				}, null, _parent));
			});
			_push(`<!--]-->`);
			if (!(0, vue_exports.unref)(backlog).length) _push(`<p class="m-0 px-3.5 py-2.5 text-[12.5px] text-ink-dim"> Leer. </p>`);
			else _push(`<!---->`);
			_push(`</div></section>`);
			if ((0, vue_exports.unref)(releaseOn) && (0, vue_exports.unref)(liveSections).length) {
				_push(`<details class="rounded-md border border-line bg-surface-100" data-testid="ticket-live"><summary class="flex cursor-pointer flex-wrap items-center gap-2.5 px-3.5 py-2.5"><b class="text-[14px]">Live gegangen</b><span class="text-[12px] text-ink-muted">letzte Deploys mit ihren Tickets</span></summary><div class="flex flex-col gap-3 p-3"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(liveSections), (s) => {
					_push(`<section class="${(0, server_renderer_exports.ssrRenderClass)([PANEL, "border-line"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", s.r.name)} data-testid="ticket-release" data-state="live"${(0, server_renderer_exports.ssrRenderAttr)("data-id", s.r.id)}><div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-line px-3.5 py-2.5"><b class="text-[14px]">${(0, server_renderer_exports.ssrInterpolate)(s.r.name)}</b>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: "free"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` live `);
							else return [(0, vue_exports.createTextVNode)(" live ")];
						}),
						_: 2
					}, _parent));
					_push(`<span class="text-[12px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(s.r.note)}</span><span class="flex-1"></span><span class="font-mono text-[11px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(s.ts.length)} ${(0, server_renderer_exports.ssrInterpolate)(s.ts.length === 1 ? "Ticket" : "Tickets")}`);
					if ((0, vue_exports.unref)(pointsOn)) _push(`<!--[--> · ${(0, server_renderer_exports.ssrInterpolate)(s.points)} Punkte<!--]-->`);
					else _push(`<!---->`);
					_push(`</span>`);
					if ((0, vue_exports.unref)(notesLink)[s.r.id]) _push(ssrRenderNuxtLink(NuxtLink, {
						to: (0, vue_exports.unref)(notesLink)[s.r.id],
						class: "text-[12px] text-accent-text",
						"data-testid": "ticket-patchnotes-link"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(` In der Redaktion öffnen `);
								_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
							} else return [(0, vue_exports.createTextVNode)(" In der Redaktion öffnen "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })];
						}),
						_: 2
					}, _parent));
					else _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						disabled: (0, vue_exports.unref)(busy) || !forNotes(s.r),
						title: forNotes(s.r) ? `${forNotes(s.r)} Tickets mit „Für Patchnotes = Ja“ als Entwurf in 07.2 Redaktion` : "Kein Ticket ist „Für Patchnotes“ markiert",
						"data-testid": "ticket-patchnotes",
						onClick: ($event) => patchnotes(s.r)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Patchnotes-Entwurf `);
							else return [(0, vue_exports.createTextVNode)(" Patchnotes-Entwurf ")];
						}),
						_: 2
					}, _parent));
					_push(`</div><div class="py-1.5"><!--[-->`);
					ssrRenderList(s.ts, (w) => {
						_push((0, server_renderer_exports.ssrRenderComponent)(Row_default, {
							key: w.id,
							data: __props.data,
							w,
							"my-id": __props.myId,
							fixed: "",
							onOpen: ($event) => emit("open", w)
						}, null, _parent));
					});
					_push(`<!--]-->`);
					if (!s.ts.length) _push(`<p class="m-0 px-3.5 py-2.5 text-[12.5px] text-ink-dim"> Keine Tickets (oder alle ausgefiltert). </p>`);
					else _push(`<!---->`);
					_push(`</div></section>`);
				});
				_push(`<!--]--></div></details>`);
			} else _push(`<!---->`);
			_push(`</div></div>`);
		};
	}
});
// app/components/ticket/Backlog.vue
var _sfc_setup$22 = Backlog_vue_vue_type_script_setup_true_lang_default.setup;
Backlog_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/Backlog.vue");
	return _sfc_setup$22 ? _sfc_setup$22(props, ctx) : void 0;
};
var Backlog_default = Object.assign(Backlog_vue_vue_type_script_setup_true_lang_default, { __name: "TicketBacklog" });
// app/components/ticket/config/Kinds.vue?vue&type=script&setup=true&lang.ts
var Kinds_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Kinds",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		long: { type: Boolean },
		label: {}
	}, {
		"modelValue": { required: true },
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		/** Arten an/aus (WUN · BUG · FED) für Felder und Presets; `long` zeigt den Namen der Art mit */
		const model = (0, vue_exports.useModel)(__props, "modelValue");
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<span${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "inline-flex flex-wrap gap-1",
				role: "group",
				"aria-label": __props.label ?? "Arten"
			}, _attrs))}><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(WISH_KINDS), (k) => {
				_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([model.value.includes(k) ? ["border-current", (0, vue_exports.unref)(wishKeyClass)(k)] : "border-line-strong text-ink-dim", "cursor-pointer rounded-xs border px-1.5 py-0.5 font-mono text-[11px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", model.value.includes(k))}${(0, server_renderer_exports.ssrRenderAttr)("title", (0, vue_exports.unref)(WISH_KIND_LABEL)[k])}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_KIND_PREFIX)[k])}`);
				if (__props.long) _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_KIND_LABEL)[k])}<!--]-->`);
				else _push(`<!---->`);
				_push(`</button>`);
			});
			_push(`<!--]--></span>`);
		};
	}
});
// app/components/ticket/config/Kinds.vue
var _sfc_setup$21 = Kinds_vue_vue_type_script_setup_true_lang_default.setup;
Kinds_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/config/Kinds.vue");
	return _sfc_setup$21 ? _sfc_setup$21(props, ctx) : void 0;
};
var Kinds_default = Object.assign(Kinds_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfigKinds" });
// app/components/ticket/config/Switch.vue?vue&type=script&setup=true&lang.ts
var Switch_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Switch",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		label: {},
		disabled: { type: Boolean }
	}, {
		"modelValue": {
			type: Boolean,
			required: true
		},
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		/** Schalter an/aus für die Konfiguration (role="switch"); ohne sichtbare Beschriftung immer mit `label` */
		const model = (0, vue_exports.useModel)(__props, "modelValue");
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<button${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				type: "button",
				role: "switch",
				"aria-checked": model.value,
				"aria-label": __props.label,
				title: __props.label,
				disabled: __props.disabled,
				class: "relative inline-block h-5 w-8.5 shrink-0 cursor-pointer rounded-full border border-line-control bg-surface-300 align-middle transition-colors aria-checked:border-accent aria-checked:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
			}, _attrs))}><span class="${(0, server_renderer_exports.ssrRenderClass)([model.value ? "left-4 bg-on-accent" : "left-0.5 bg-ink-dim", "absolute top-0.5 size-3.5 rounded-full transition-[left]"])}"></span></button>`);
		};
	}
});
// app/components/ticket/config/Switch.vue
var _sfc_setup$20 = Switch_vue_vue_type_script_setup_true_lang_default.setup;
Switch_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/config/Switch.vue");
	return _sfc_setup$20 ? _sfc_setup$20(props, ctx) : void 0;
};
var Switch_default = Object.assign(Switch_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfigSwitch" });
// app/components/ticket/config/FieldDialog.vue?vue&type=script&setup=true&lang.ts
var FieldDialog_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "FieldDialog",
	__ssrInlineRender: true,
	props: {
		field: {},
		used: {}
	},
	emits: ["close", "save"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const f = (0, vue_exports.ref)({
			name: props.field?.name ?? "",
			type: props.field?.type ?? "select",
			options: (props.field?.options ?? []).join("\n"),
			kinds: [...props.field?.kinds ?? ["bug"]],
			required: props.field?.required ?? false,
			member: props.field?.member ?? "none",
			help: props.field?.help ?? ""
		});
		const hasOptions = (0, vue_exports.computed)(() => f.value.type === "select" || f.value.type === "multi");
		const visibilities = (0, vue_exports.computed)(() => TICKET_VISIBILITIES.filter((v) => f.value.type !== "person" || v !== "edit"));
		(0, vue_exports.watch)(() => f.value.type, (t) => {
			if (t === "person" && f.value.member === "edit") f.value.member = "see";
		});
		const optionList = (0, vue_exports.computed)(() => [...new Set(f.value.options.split("\n").map((s) => s.trim().slice(0, 80)).filter(Boolean))]);
		const typeChanged = (0, vue_exports.computed)(() => !!props.field && props.field.type !== f.value.type && props.used > 0);
		const error = (0, vue_exports.ref)("");
		return (_ctx, _push, _parent, _attrs) => {
			(0, server_renderer_exports.ssrRenderTeleport)(_push, (_push) => {
				_push(`<div class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"><form class="flex w-[min(560px,100%)] flex-col gap-3.5 rounded-lg border border-line-control bg-surface-100 p-5" role="dialog" aria-modal="true"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", __props.field ? "Feld bearbeiten" : "Feld anlegen")} data-testid="ticket-field-dialog"><h2 class="m-0 font-display text-[20px] font-bold uppercase">${(0, server_renderer_exports.ssrInterpolate)(__props.field ? "Feld bearbeiten" : "Feld anlegen")}</h2>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Name" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(f).name,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).name = $event,
							maxlength: (0, vue_exports.unref)(TICKET_LIMITS).name,
							placeholder: "z. B. Betroffene Mission",
							"data-testid": "ticket-field-name"
						}, null, _parent, _scopeId));
						else return [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(f).name,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).name = $event,
							maxlength: (0, vue_exports.unref)(TICKET_LIMITS).name,
							placeholder: "z. B. Betroffene Mission",
							"data-testid": "ticket-field-name"
						}, null, 8, [
							"modelValue",
							"onUpdate:modelValue",
							"maxlength"
						])];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Typ" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(f).type,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).type = $event,
							as: "select",
							"data-testid": "ticket-field-type"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push(`<!--[-->`);
									ssrRenderList((0, vue_exports.unref)(TICKET_FIELD_TYPES), (t) => {
										_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", t)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_FIELD_TYPE_LABEL)[t])}</option>`);
									});
									_push(`<!--]-->`);
								} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_FIELD_TYPES), (t) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: t,
										value: t
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_FIELD_TYPE_LABEL)[t]), 9, ["value"]);
								}), 128))];
							}),
							_: 1
						}, _parent, _scopeId));
						else return [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(f).type,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).type = $event,
							as: "select",
							"data-testid": "ticket-field-type"
						}, {
							default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_FIELD_TYPES), (t) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
									key: t,
									value: t
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_FIELD_TYPE_LABEL)[t]), 9, ["value"]);
							}), 128))]),
							_: 1
						}, 8, ["modelValue", "onUpdate:modelValue"])];
					}),
					_: 1
				}, _parent));
				if ((0, vue_exports.unref)(typeChanged)) _push(`<p class="m-0 text-[12px] text-warn-text">${(0, server_renderer_exports.ssrInterpolate)(__props.used)} Tickets haben schon einen Wert. Werte, die nicht zum neuen Typ passen, zeigt das Ticket nicht mehr an. </p>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(hasOptions)) _push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
					label: "Optionen (eine je Zeile)",
					hint: `${(0, vue_exports.unref)(optionList).length} Optionen`
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(f).options,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).options = $event,
							as: "textarea",
							rows: "4",
							"data-testid": "ticket-field-options"
						}, null, _parent, _scopeId));
						else return [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(f).options,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).options = $event,
							as: "textarea",
							rows: "4",
							"data-testid": "ticket-field-options"
						}, null, 8, ["modelValue", "onUpdate:modelValue"])];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`<div class="flex flex-col gap-1.5 text-[13px] text-ink-muted"><span>Für welche Arten?</span>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Kinds_default, {
					modelValue: (0, vue_exports.unref)(f).kinds,
					"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).kinds = $event,
					long: "",
					label: "Für welche Arten?"
				}, null, _parent));
				_push(`</div><div class="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-3">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Sichtbarkeit für die Person" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(f).member,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).member = $event,
							as: "select",
							"data-testid": "ticket-field-member"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push(`<!--[-->`);
									ssrRenderList((0, vue_exports.unref)(visibilities), (v) => {
										_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", v)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[v])}</option>`);
									});
									_push(`<!--]-->`);
								} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(visibilities), (v) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: v,
										value: v
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[v]), 9, ["value"]);
								}), 128))];
							}),
							_: 1
						}, _parent, _scopeId));
						else return [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(f).member,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).member = $event,
							as: "select",
							"data-testid": "ticket-field-member"
						}, {
							default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(visibilities), (v) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
									key: v,
									value: v
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[v]), 9, ["value"]);
							}), 128))]),
							_: 1
						}, 8, ["modelValue", "onUpdate:modelValue"])];
					}),
					_: 1
				}, _parent));
				_push(`<label class="flex min-h-10 items-center gap-2 text-[14px] text-ink-soft"><input${(0, server_renderer_exports.ssrRenderDynamicModel)("checkbox", (0, vue_exports.unref)(f).required, void 0)} type="checkbox" class="size-4 [accent-color:var(--accent)]" data-testid="ticket-field-required"> Pflichtfeld </label></div>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Hilfetext (optional)" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(f).help,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).help = $event,
							maxlength: "200",
							"data-testid": "ticket-field-help"
						}, null, _parent, _scopeId));
						else return [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(f).help,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).help = $event,
							maxlength: "200",
							"data-testid": "ticket-field-help"
						}, null, 8, ["modelValue", "onUpdate:modelValue"])];
					}),
					_: 1
				}, _parent));
				_push(`<p class="m-0 text-[12px] leading-[1.45] text-ink-dim"> „Person füllt aus“ = erscheint im Formular „Feedback &amp; Wünsche“. Pflicht gilt dann auch dort; intern gilt Pflicht erst beim Wechsel nach „In Arbeit“. </p>`);
				if ((0, vue_exports.unref)(error)) _push(`<p class="m-0 text-[13px] text-danger-text" role="alert">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(error))}</p>`);
				else _push(`<!---->`);
				_push(`<div class="flex justify-end gap-2">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, { onClick: ($event) => emit("close") }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Abbrechen `);
						else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					type: "submit",
					variant: "primary",
					"data-testid": "ticket-field-save"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.field ? "Übernehmen" : "Anlegen")}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.field ? "Übernehmen" : "Anlegen"), 1)];
					}),
					_: 1
				}, _parent));
				_push(`</div></form></div>`);
			}, "body", false, _parent);
		};
	}
});
// app/components/ticket/config/FieldDialog.vue
var _sfc_setup$19 = FieldDialog_vue_vue_type_script_setup_true_lang_default.setup;
FieldDialog_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/config/FieldDialog.vue");
	return _sfc_setup$19 ? _sfc_setup$19(props, ctx) : void 0;
};
var FieldDialog_default = Object.assign(FieldDialog_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfigFieldDialog" });
// app/components/ticket/config/Fields.vue?vue&type=script&setup=true&lang.ts
var TH$3 = "border-b border-line px-3 py-2 text-left font-mono text-[11px] font-normal tracking-[0.12em] whitespace-nowrap text-ink-dim";
var TD$3 = "border-t border-line px-3 py-2 align-middle";
var Fields_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Fields",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({ data: {} }, {
		"modelValue": { required: true },
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		const props = __props;
		const cfg = (0, vue_exports.useModel)(__props, "modelValue");
		const usedBy = (id) => props.data.wishes.filter((w) => w.fields[id] != null).length;
		const visibilitiesFor = (f) => TICKET_VISIBILITIES.filter((v) => f.type !== "person" || v !== "edit");
		const sysVisibilities = (k) => TICKET_SYS_MEMBER[k] ?? null;
		function move(i, dir) {
			const list = cfg.value.fields;
			const j = i + dir;
			if (j < 0 || j >= list.length) return;
			list.splice(j, 0, ...list.splice(i, 1));
		}
		const dialog = (0, vue_exports.ref)(null);
		const editing = (0, vue_exports.computed)(() => dialog.value && dialog.value !== "new" ? cfg.value.fields.find((f) => f.id === dialog.value) ?? null : null);
		function onSave(f) {
			const i = cfg.value.fields.findIndex((x) => x.id === f.id);
			if (i >= 0) cfg.value.fields[i] = f;
			else cfg.value.fields.push(f);
			dialog.value = null;
		}
		const confirmDel = (0, vue_exports.ref)(null);
		function remove(id) {
			cfg.value.fields = cfg.value.fields.filter((f) => f.id !== id);
			confirmDel.value = null;
		}
		const prevKind = (0, vue_exports.ref)("bug");
		const prevFields = (0, vue_exports.computed)(() => fieldsForKind(cfg.value, prevKind.value));
		const memberFields = (0, vue_exports.computed)(() => prevFields.value.filter((f) => f.member === "edit"));
		const askComponent = (0, vue_exports.computed)(() => cfg.value.sys.component.on && cfg.value.sys.component.member === "edit");
		const eyeText = (f) => f.member === "none" ? "intern" : TICKET_VISIBILITY_LABEL[f.member];
		const inputType = (f) => f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "link" ? "url" : "text";
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "grid items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1fr)_340px]" }, _attrs))}><div class="flex min-w-0 flex-col gap-4">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`EIGENE FELDER (${(0, server_renderer_exports.ssrInterpolate)(cfg.value.fields.length)})`);
											else return [(0, vue_exports.createTextVNode)("EIGENE FELDER (" + (0, vue_exports.toDisplayString)(cfg.value.fields.length) + ")", 1)];
										}),
										_: 1
									}, _parent, _scopeId));
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										variant: "primary",
										disabled: cfg.value.fields.length >= (0, vue_exports.unref)(TICKET_LIMITS).fields,
										"data-testid": "ticket-field-add",
										onClick: ($event) => dialog.value = "new"
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) {
												_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "plus" }, null, _parent, _scopeId));
												_push(` Feld anlegen `);
											} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Feld anlegen ")];
										}),
										_: 1
									}, _parent, _scopeId));
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("EIGENE FELDER (" + (0, vue_exports.toDisplayString)(cfg.value.fields.length) + ")", 1)]),
									_: 1
								}), (0, vue_exports.createVNode)(Button_default, {
									size: "s",
									variant: "primary",
									disabled: cfg.value.fields.length >= (0, vue_exports.unref)(TICKET_LIMITS).fields,
									"data-testid": "ticket-field-add",
									onClick: ($event) => dialog.value = "new"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Feld anlegen ")]),
									_: 1
								}, 8, ["disabled", "onClick"])];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-[13px]"${_scopeId}><thead${_scopeId}><tr${_scopeId}><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$3)}"${_scopeId}> NAME </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$3)}"${_scopeId}> TYP </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$3)}"${_scopeId}> ARTEN </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$3)}"${_scopeId}> PFLICHT </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$3)}"${_scopeId}> SICHTBARKEIT </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$3)}"${_scopeId}><span class="sr-only"${_scopeId}>Aktionen</span></th></tr></thead><tbody${_scopeId}><!--[-->`);
						ssrRenderList(cfg.value.fields, (f, i) => {
							_push(`<!--[--><tr data-testid="ticket-field-row"${(0, server_renderer_exports.ssrRenderAttr)("data-field", f.id)}${_scopeId}><td class="${(0, server_renderer_exports.ssrRenderClass)([TD$3, "min-w-[220px]"])}"${_scopeId}><b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.name || "(ohne Namen)")}</b>`);
							if (f.help) _push(`<div class="text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.help)}</div>`);
							else _push(`<!---->`);
							if (f.options.length) _push(`<div class="font-mono text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.options.join(" · "))}</div>`);
							else _push(`<!---->`);
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)([TD$3, "whitespace-nowrap text-ink-soft"])}"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_FIELD_TYPE_LABEL)[f.type])}</td><td class="${(0, server_renderer_exports.ssrRenderClass)([TD$3, "whitespace-nowrap"])}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Kinds_default, {
								modelValue: f.kinds,
								"onUpdate:modelValue": ($event) => f.kinds = $event,
								label: `Arten für ${f.name}`
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD$3)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Switch_default, {
								modelValue: f.required,
								"onUpdate:modelValue": ($event) => f.required = $event,
								label: `${f.name}: Pflicht`
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD$3)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: f.member,
								"onUpdate:modelValue": ($event) => f.member = $event,
								as: "select",
								size: "s",
								"aria-label": `${f.name}: Sichtbarkeit`
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<!--[-->`);
										ssrRenderList(visibilitiesFor(f), (v) => {
											_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", v)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[v])}</option>`);
										});
										_push(`<!--]-->`);
									} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(visibilitiesFor(f), (v) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: v,
											value: v
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[v]), 9, ["value"]);
									}), 128))];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD$3)}"${_scopeId}><span class="flex flex-nowrap items-center gap-0.5"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								disabled: i === 0,
								"aria-label": `${f.name} nach oben`,
								onClick: ($event) => move(i, -1)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "chevron-up" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-up" })];
								}),
								_: 2
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								disabled: i === cfg.value.fields.length - 1,
								"aria-label": `${f.name} nach unten`,
								onClick: ($event) => move(i, 1)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "chevron-down" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })];
								}),
								_: 2
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								"aria-label": `${f.name} bearbeiten`,
								"data-testid": "ticket-field-edit",
								onClick: ($event) => dialog.value = f.id
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "pencil" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "pencil" })];
								}),
								_: 2
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								class: "text-danger-text",
								"aria-label": `${f.name} löschen`,
								"data-testid": "ticket-field-delete",
								onClick: ($event) => confirmDel.value = f.id
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "trash" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`</span></td></tr>`);
							if ((0, vue_exports.unref)(confirmDel) === f.id) {
								_push(`<tr${_scopeId}><td colspan="6" class="border-t border-line px-3 py-2"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push(`<div class="flex flex-wrap items-center gap-2"${_scopeId}><span class="min-w-[200px] flex-1"${_scopeId}> Feld „${(0, server_renderer_exports.ssrInterpolate)(f.name)}“ löschen? ${(0, server_renderer_exports.ssrInterpolate)(usedBy(f.id))} ${(0, server_renderer_exports.ssrInterpolate)(usedBy(f.id) === 1 ? "Ticket hat" : "Tickets haben")} einen Wert; die Werte bleiben im Verlauf. `);
											if (f.id === "patchnotes") _push(`<!--[--> Ohne dieses Feld gibt es keinen Patchnotes-Entwurf aus Releases.<!--]-->`);
											else _push(`<!---->`);
											_push(`</span>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
												size: "s",
												onClick: ($event) => confirmDel.value = null
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Abbrechen `);
													else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
												}),
												_: 2
											}, _parent, _scopeId));
											_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
												size: "s",
												variant: "danger",
												"data-testid": "ticket-field-delete-confirm",
												onClick: ($event) => remove(f.id)
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Wirklich löschen `);
													else return [(0, vue_exports.createTextVNode)(" Wirklich löschen ")];
												}),
												_: 2
											}, _parent, _scopeId));
											_push(`</div>`);
										} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
											(0, vue_exports.createVNode)("span", { class: "min-w-[200px] flex-1" }, [(0, vue_exports.createTextVNode)(" Feld „" + (0, vue_exports.toDisplayString)(f.name) + "“ löschen? " + (0, vue_exports.toDisplayString)(usedBy(f.id)) + " " + (0, vue_exports.toDisplayString)(usedBy(f.id) === 1 ? "Ticket hat" : "Tickets haben") + " einen Wert; die Werte bleiben im Verlauf. ", 1), f.id === "patchnotes" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" Ohne dieses Feld gibt es keinen Patchnotes-Entwurf aus Releases.")], 64)) : (0, vue_exports.createCommentVNode)("", true)]),
											(0, vue_exports.createVNode)(Button_default, {
												size: "s",
												onClick: ($event) => confirmDel.value = null
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
												_: 1
											}, 8, ["onClick"]),
											(0, vue_exports.createVNode)(Button_default, {
												size: "s",
												variant: "danger",
												"data-testid": "ticket-field-delete-confirm",
												onClick: ($event) => remove(f.id)
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich löschen ")]),
												_: 1
											}, 8, ["onClick"])
										])];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`</td></tr>`);
							} else _push(`<!---->`);
							_push(`<!--]-->`);
						});
						_push(`<!--]-->`);
						if (!cfg.value.fields.length) _push(`<tr${_scopeId}><td colspan="6" class="px-3 py-4 text-ink-dim"${_scopeId}> Noch keine eigenen Felder. </td></tr>`);
						else _push(`<!---->`);
						_push(`</tbody></table></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("EIGENE FELDER (" + (0, vue_exports.toDisplayString)(cfg.value.fields.length) + ")", 1)]),
							_: 1
						}), (0, vue_exports.createVNode)(Button_default, {
							size: "s",
							variant: "primary",
							disabled: cfg.value.fields.length >= (0, vue_exports.unref)(TICKET_LIMITS).fields,
							"data-testid": "ticket-field-add",
							onClick: ($event) => dialog.value = "new"
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Feld anlegen ")]),
							_: 1
						}, 8, ["disabled", "onClick"])]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "overflow-x-auto" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", null, [
						(0, vue_exports.createVNode)("th", { class: TH$3 }, " NAME "),
						(0, vue_exports.createVNode)("th", { class: TH$3 }, " TYP "),
						(0, vue_exports.createVNode)("th", { class: TH$3 }, " ARTEN "),
						(0, vue_exports.createVNode)("th", { class: TH$3 }, " PFLICHT "),
						(0, vue_exports.createVNode)("th", { class: TH$3 }, " SICHTBARKEIT "),
						(0, vue_exports.createVNode)("th", { class: TH$3 }, [(0, vue_exports.createVNode)("span", { class: "sr-only" }, "Aktionen")])
					])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(cfg.value.fields, (f, i) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: f.id }, [(0, vue_exports.createVNode)("tr", {
							"data-testid": "ticket-field-row",
							"data-field": f.id
						}, [
							(0, vue_exports.createVNode)("td", { class: [TD$3, "min-w-[220px]"] }, [
								(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)(f.name || "(ohne Namen)"), 1),
								f.help ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
									key: 0,
									class: "text-[12px] text-ink-muted"
								}, (0, vue_exports.toDisplayString)(f.help), 1)) : (0, vue_exports.createCommentVNode)("", true),
								f.options.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
									key: 1,
									class: "font-mono text-[11px] text-ink-dim"
								}, (0, vue_exports.toDisplayString)(f.options.join(" · ")), 1)) : (0, vue_exports.createCommentVNode)("", true)
							], 2),
							(0, vue_exports.createVNode)("td", { class: [TD$3, "whitespace-nowrap text-ink-soft"] }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_FIELD_TYPE_LABEL)[f.type]), 3),
							(0, vue_exports.createVNode)("td", { class: [TD$3, "whitespace-nowrap"] }, [(0, vue_exports.createVNode)(Kinds_default, {
								modelValue: f.kinds,
								"onUpdate:modelValue": ($event) => f.kinds = $event,
								label: `Arten für ${f.name}`
							}, null, 8, [
								"modelValue",
								"onUpdate:modelValue",
								"label"
							])], 2),
							(0, vue_exports.createVNode)("td", { class: TD$3 }, [(0, vue_exports.createVNode)(Switch_default, {
								modelValue: f.required,
								"onUpdate:modelValue": ($event) => f.required = $event,
								label: `${f.name}: Pflicht`
							}, null, 8, [
								"modelValue",
								"onUpdate:modelValue",
								"label"
							])]),
							(0, vue_exports.createVNode)("td", { class: TD$3 }, [(0, vue_exports.createVNode)(Input_default, {
								modelValue: f.member,
								"onUpdate:modelValue": ($event) => f.member = $event,
								as: "select",
								size: "s",
								"aria-label": `${f.name}: Sichtbarkeit`
							}, {
								default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(visibilitiesFor(f), (v) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: v,
										value: v
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[v]), 9, ["value"]);
								}), 128))]),
								_: 2
							}, 1032, [
								"modelValue",
								"onUpdate:modelValue",
								"aria-label"
							])]),
							(0, vue_exports.createVNode)("td", { class: TD$3 }, [(0, vue_exports.createVNode)("span", { class: "flex flex-nowrap items-center gap-0.5" }, [
								(0, vue_exports.createVNode)(Button_default, {
									size: "icon",
									variant: "ghost",
									disabled: i === 0,
									"aria-label": `${f.name} nach oben`,
									onClick: ($event) => move(i, -1)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-up" })]),
									_: 1
								}, 8, [
									"disabled",
									"aria-label",
									"onClick"
								]),
								(0, vue_exports.createVNode)(Button_default, {
									size: "icon",
									variant: "ghost",
									disabled: i === cfg.value.fields.length - 1,
									"aria-label": `${f.name} nach unten`,
									onClick: ($event) => move(i, 1)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })]),
									_: 1
								}, 8, [
									"disabled",
									"aria-label",
									"onClick"
								]),
								(0, vue_exports.createVNode)(Button_default, {
									size: "icon",
									variant: "ghost",
									"aria-label": `${f.name} bearbeiten`,
									"data-testid": "ticket-field-edit",
									onClick: ($event) => dialog.value = f.id
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "pencil" })]),
									_: 1
								}, 8, ["aria-label", "onClick"]),
								(0, vue_exports.createVNode)(Button_default, {
									size: "icon",
									variant: "ghost",
									class: "text-danger-text",
									"aria-label": `${f.name} löschen`,
									"data-testid": "ticket-field-delete",
									onClick: ($event) => confirmDel.value = f.id
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })]),
									_: 1
								}, 8, ["aria-label", "onClick"])
							])])
						], 8, ["data-field"]), (0, vue_exports.unref)(confirmDel) === f.id ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", { key: 0 }, [(0, vue_exports.createVNode)("td", {
							colspan: "6",
							class: "border-t border-line px-3 py-2"
						}, [(0, vue_exports.createVNode)(Notice_default, { variant: "warn" }, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
								(0, vue_exports.createVNode)("span", { class: "min-w-[200px] flex-1" }, [(0, vue_exports.createTextVNode)(" Feld „" + (0, vue_exports.toDisplayString)(f.name) + "“ löschen? " + (0, vue_exports.toDisplayString)(usedBy(f.id)) + " " + (0, vue_exports.toDisplayString)(usedBy(f.id) === 1 ? "Ticket hat" : "Tickets haben") + " einen Wert; die Werte bleiben im Verlauf. ", 1), f.id === "patchnotes" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" Ohne dieses Feld gibt es keinen Patchnotes-Entwurf aus Releases.")], 64)) : (0, vue_exports.createCommentVNode)("", true)]),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									onClick: ($event) => confirmDel.value = null
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
									_: 1
								}, 8, ["onClick"]),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									variant: "danger",
									"data-testid": "ticket-field-delete-confirm",
									onClick: ($event) => remove(f.id)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich löschen ")]),
									_: 1
								}, 8, ["onClick"])
							])]),
							_: 2
						}, 1024)])])) : (0, vue_exports.createCommentVNode)("", true)], 64);
					}), 128)), !cfg.value.fields.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", { key: 0 }, [(0, vue_exports.createVNode)("td", {
						colspan: "6",
						class: "px-3 py-4 text-ink-dim"
					}, " Noch keine eigenen Felder. ")])) : (0, vue_exports.createCommentVNode)("", true)])])])];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`STANDARDFELDER`);
											else return [(0, vue_exports.createTextVNode)("STANDARDFELDER")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>Art, Stand, Priorität, Zuständig, PRs und Dateien gibt es immer</span>`);
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("STANDARDFELDER")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Art, Stand, Priorität, Zuständig, PRs und Dateien gibt es immer")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-[13px]"${_scopeId}><thead${_scopeId}><tr${_scopeId}><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$3)}"${_scopeId}> FELD </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$3)}"${_scopeId}> AN </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$3)}"${_scopeId}> SICHTBARKEIT </th></tr></thead><tbody${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(TICKET_SYS_FIELDS), (k) => {
							_push(`<tr data-testid="ticket-sys-row"${(0, server_renderer_exports.ssrRenderAttr)("data-sys", k)}${_scopeId}><td class="${(0, server_renderer_exports.ssrRenderClass)([TD$3, "min-w-[220px]"])}"${_scopeId}><b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_SYS_LABEL)[k][0])}</b><div class="text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_SYS_LABEL)[k][1])}</div></td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD$3)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Switch_default, {
								modelValue: cfg.value.sys[k].on,
								"onUpdate:modelValue": ($event) => cfg.value.sys[k].on = $event,
								label: `${(0, vue_exports.unref)(TICKET_SYS_LABEL)[k][0]} an`
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD$3)}"${_scopeId}>`);
							if (sysVisibilities(k)) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: cfg.value.sys[k].member,
								"onUpdate:modelValue": ($event) => cfg.value.sys[k].member = $event,
								as: "select",
								size: "s",
								disabled: !cfg.value.sys[k].on,
								"aria-label": `${(0, vue_exports.unref)(TICKET_SYS_LABEL)[k][0]}: Sichtbarkeit`
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<!--[-->`);
										ssrRenderList(sysVisibilities(k), (v) => {
											_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", v)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[v])}</option>`);
										});
										_push(`<!--]-->`);
									} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(sysVisibilities(k), (v) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: v,
											value: v
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[v]), 9, ["value"]);
									}), 128))];
								}),
								_: 2
							}, _parent, _scopeId));
							else _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL).none)}</span>`);
							_push(`</td></tr>`);
						});
						_push(`<!--]--></tbody></table></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("STANDARDFELDER")]),
							_: 1
						}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Art, Stand, Priorität, Zuständig, PRs und Dateien gibt es immer")]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "overflow-x-auto" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", null, [
						(0, vue_exports.createVNode)("th", { class: TH$3 }, " FELD "),
						(0, vue_exports.createVNode)("th", { class: TH$3 }, " AN "),
						(0, vue_exports.createVNode)("th", { class: TH$3 }, " SICHTBARKEIT ")
					])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_SYS_FIELDS), (k) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
							key: k,
							"data-testid": "ticket-sys-row",
							"data-sys": k
						}, [
							(0, vue_exports.createVNode)("td", { class: [TD$3, "min-w-[220px]"] }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_SYS_LABEL)[k][0]), 1), (0, vue_exports.createVNode)("div", { class: "text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_SYS_LABEL)[k][1]), 1)], 2),
							(0, vue_exports.createVNode)("td", { class: TD$3 }, [(0, vue_exports.createVNode)(Switch_default, {
								modelValue: cfg.value.sys[k].on,
								"onUpdate:modelValue": ($event) => cfg.value.sys[k].on = $event,
								label: `${(0, vue_exports.unref)(TICKET_SYS_LABEL)[k][0]} an`
							}, null, 8, [
								"modelValue",
								"onUpdate:modelValue",
								"label"
							])]),
							(0, vue_exports.createVNode)("td", { class: TD$3 }, [sysVisibilities(k) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
								key: 0,
								modelValue: cfg.value.sys[k].member,
								"onUpdate:modelValue": ($event) => cfg.value.sys[k].member = $event,
								as: "select",
								size: "s",
								disabled: !cfg.value.sys[k].on,
								"aria-label": `${(0, vue_exports.unref)(TICKET_SYS_LABEL)[k][0]}: Sichtbarkeit`
							}, {
								default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(sysVisibilities(k), (v) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: v,
										value: v
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[v]), 9, ["value"]);
								}), 128))]),
								_: 2
							}, 1032, [
								"modelValue",
								"onUpdate:modelValue",
								"disabled",
								"aria-label"
							])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 1,
								class: "text-[12px] text-ink-dim"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL).none), 1))])
						], 8, ["data-sys"]);
					}), 128))])])])];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
				class: "min-[1180px]:sticky min-[1180px]:top-3",
				"data-testid": "ticket-field-preview"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`VORSCHAU`);
											else return [(0, vue_exports.createTextVNode)("VORSCHAU")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push(`<div class="inline-flex overflow-hidden rounded-sm border border-line-control" role="group" aria-label="Art für die Vorschau"${_scopeId}><!--[-->`);
									ssrRenderList((0, vue_exports.unref)(WISH_KINDS), (k) => {
										_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([[(0, vue_exports.unref)(prevKind) === k ? "bg-surface-300" : "", (0, vue_exports.unref)(wishKeyClass)(k)], "min-h-8 cursor-pointer px-2.5 font-mono text-[11px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(prevKind) === k)}${(0, server_renderer_exports.ssrRenderAttr)("title", (0, vue_exports.unref)(WISH_KIND_LABEL)[k])}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_KIND_PREFIX)[k])}</button>`);
									});
									_push(`<!--]--></div>`);
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VORSCHAU")]),
									_: 1
								}), (0, vue_exports.createVNode)("div", {
									class: "inline-flex overflow-hidden rounded-sm border border-line-control",
									role: "group",
									"aria-label": "Art für die Vorschau"
								}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_KINDS), (k) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
										key: k,
										type: "button",
										class: ["min-h-8 cursor-pointer px-2.5 font-mono text-[11px]", [(0, vue_exports.unref)(prevKind) === k ? "bg-surface-300" : "", (0, vue_exports.unref)(wishKeyClass)(k)]],
										"aria-pressed": (0, vue_exports.unref)(prevKind) === k,
										title: (0, vue_exports.unref)(WISH_KIND_LABEL)[k],
										onClick: ($event) => prevKind.value = k
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_KIND_PREFIX)[k]), 11, [
										"aria-pressed",
										"title",
										"onClick"
									]);
								}), 128))])];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-4 px-5 py-4"${_scopeId}><div class="flex flex-col gap-2"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`MITGLIED REICHT EIN`);
								else return [(0, vue_exports.createTextVNode)("MITGLIED REICHT EIN")];
							}),
							_: 1
						}, _parent, _scopeId));
						if ((0, vue_exports.unref)(askComponent) || (0, vue_exports.unref)(memberFields).length) {
							_push(`<div class="flex flex-col gap-3" inert${_scopeId}>`);
							if ((0, vue_exports.unref)(askComponent)) _push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Welcher Bereich? (optional)",
								size: "s"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										as: "select",
										size: "s",
										value: ""
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) {
												_push(`<option value=""${_scopeId}> Weiß ich nicht </option><!--[-->`);
												ssrRenderList(cfg.value.components, (c) => {
													_push(`<option${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.name)}</option>`);
												});
												_push(`<!--]-->`);
											} else return [(0, vue_exports.createVNode)("option", { value: "" }, " Weiß ich nicht "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(cfg.value.components, (c) => {
												return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", { key: c.id }, (0, vue_exports.toDisplayString)(c.name), 1);
											}), 128))];
										}),
										_: 1
									}, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										as: "select",
										size: "s",
										value: ""
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " Weiß ich nicht "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(cfg.value.components, (c) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", { key: c.id }, (0, vue_exports.toDisplayString)(c.name), 1);
										}), 128))]),
										_: 1
									})];
								}),
								_: 1
							}, _parent, _scopeId));
							else _push(`<!---->`);
							_push(`<!--[-->`);
							ssrRenderList((0, vue_exports.unref)(memberFields), (f) => {
								_push(`<!--[-->`);
								if (f.type === "multi") {
									_push(`<div class="flex flex-col gap-1 text-[12px] text-ink-muted"${_scopeId}><span${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.name)}${(0, server_renderer_exports.ssrInterpolate)(f.required ? " *" : "")}</span><span class="flex flex-wrap gap-x-3 gap-y-1"${_scopeId}><!--[-->`);
									ssrRenderList(f.options, (o) => {
										_push(`<label class="flex items-center gap-1.5 text-[13px] text-ink-soft"${_scopeId}><input type="checkbox"${_scopeId}> ${(0, server_renderer_exports.ssrInterpolate)(o)}</label>`);
									});
									_push(`<!--]--></span>`);
									if (f.help) _push(`<span class="text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.help)}</span>`);
									else _push(`<!---->`);
									_push(`</div>`);
								} else if (f.type === "bool") _push(`<label class="flex items-center gap-2 text-[13px] text-ink-soft"${_scopeId}><input type="checkbox"${_scopeId}> ${(0, server_renderer_exports.ssrInterpolate)(f.name)}${(0, server_renderer_exports.ssrInterpolate)(f.required ? " *" : "")}</label>`);
								else _push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
									label: `${f.name}${f.required ? " *" : ""}`,
									hint: f.help || void 0,
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											if (f.type === "select" || f.type === "person") _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
												as: "select",
												size: "s",
												value: ""
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) {
														_push(`<option value=""${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.type === "person" ? "niemand" : "bitte wählen")}</option>`);
														if (f.type === "select") {
															_push(`<!--[-->`);
															ssrRenderList(f.options, (o) => {
																_push(`<option${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(o)}</option>`);
															});
															_push(`<!--]-->`);
														} else _push(`<!---->`);
													} else return [(0, vue_exports.createVNode)("option", { value: "" }, (0, vue_exports.toDisplayString)(f.type === "person" ? "niemand" : "bitte wählen"), 1), f.type === "select" ? ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, renderList(f.options, (o) => {
														return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", { key: o }, (0, vue_exports.toDisplayString)(o), 1);
													}), 128)) : (0, vue_exports.createCommentVNode)("", true)];
												}),
												_: 2
											}, _parent, _scopeId));
											else if (f.type === "long") _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
												as: "textarea",
												rows: "2"
											}, null, _parent, _scopeId));
											else _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
												size: "s",
												type: inputType(f),
												placeholder: f.type === "link" ? "https://…" : void 0
											}, null, _parent, _scopeId));
										} else return [f.type === "select" || f.type === "person" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
											key: 0,
											as: "select",
											size: "s",
											value: ""
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, (0, vue_exports.toDisplayString)(f.type === "person" ? "niemand" : "bitte wählen"), 1), f.type === "select" ? ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, renderList(f.options, (o) => {
												return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", { key: o }, (0, vue_exports.toDisplayString)(o), 1);
											}), 128)) : (0, vue_exports.createCommentVNode)("", true)]),
											_: 2
										}, 1024)) : f.type === "long" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
											key: 1,
											as: "textarea",
											rows: "2"
										})) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
											key: 2,
											size: "s",
											type: inputType(f),
											placeholder: f.type === "link" ? "https://…" : void 0
										}, null, 8, ["type", "placeholder"]))];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`<!--]-->`);
							});
							_push(`<!--]--></div>`);
						} else _push(`<p class="m-0 text-[13px] text-ink-dim"${_scopeId}> Keine Zusatzfelder für diese Art. </p>`);
						_push(`</div><div class="flex flex-col gap-2"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`SCHUBLADE › WEITERE FELDER`);
								else return [(0, vue_exports.createTextVNode)("SCHUBLADE › WEITERE FELDER")];
							}),
							_: 1
						}, _parent, _scopeId));
						if ((0, vue_exports.unref)(prevFields).length) {
							_push(`<ul class="m-0 flex list-none flex-col rounded-sm border border-line p-0"${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(prevFields), (f) => {
								_push(`<li class="flex items-center gap-2 border-t border-line px-3 py-2 text-[13px] first:border-t-0"${_scopeId}><span class="min-w-0 flex-1 truncate text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.name)}${(0, server_renderer_exports.ssrInterpolate)(f.required ? " *" : "")}</span><span class="text-ink-dim"${_scopeId}>leer</span><span class="${(0, server_renderer_exports.ssrRenderClass)([f.member === "none" ? "text-ink-dim" : "text-ok-text", "inline-flex items-center gap-1 text-[11px] whitespace-nowrap"])}"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: f.member === "none" ? "eye-off" : "eye" }, null, _parent, _scopeId));
								_push(` ${(0, server_renderer_exports.ssrInterpolate)(eyeText(f))}</span></li>`);
							});
							_push(`<!--]--></ul>`);
						} else _push(`<p class="m-0 text-[13px] text-ink-dim"${_scopeId}> keine </p>`);
						_push(`</div></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VORSCHAU")]),
							_: 1
						}), (0, vue_exports.createVNode)("div", {
							class: "inline-flex overflow-hidden rounded-sm border border-line-control",
							role: "group",
							"aria-label": "Art für die Vorschau"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_KINDS), (k) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
								key: k,
								type: "button",
								class: ["min-h-8 cursor-pointer px-2.5 font-mono text-[11px]", [(0, vue_exports.unref)(prevKind) === k ? "bg-surface-300" : "", (0, vue_exports.unref)(wishKeyClass)(k)]],
								"aria-pressed": (0, vue_exports.unref)(prevKind) === k,
								title: (0, vue_exports.unref)(WISH_KIND_LABEL)[k],
								onClick: ($event) => prevKind.value = k
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_KIND_PREFIX)[k]), 11, [
								"aria-pressed",
								"title",
								"onClick"
							]);
						}), 128))])]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4 px-5 py-4" }, [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2" }, [(0, vue_exports.createVNode)(Label_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("MITGLIED REICHT EIN")]),
						_: 1
					}), (0, vue_exports.unref)(askComponent) || (0, vue_exports.unref)(memberFields).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 0,
						class: "flex flex-col gap-3",
						inert: ""
					}, [(0, vue_exports.unref)(askComponent) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Field_default, {
						key: 0,
						label: "Welcher Bereich? (optional)",
						size: "s"
					}, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
							as: "select",
							size: "s",
							value: ""
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " Weiß ich nicht "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(cfg.value.components, (c) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", { key: c.id }, (0, vue_exports.toDisplayString)(c.name), 1);
							}), 128))]),
							_: 1
						})]),
						_: 1
					})) : (0, vue_exports.createCommentVNode)("", true), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(memberFields), (f) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: f.id }, [f.type === "multi" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex flex-col gap-1 text-[12px] text-ink-muted"
						}, [
							(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)(f.name) + (0, vue_exports.toDisplayString)(f.required ? " *" : ""), 1),
							(0, vue_exports.createVNode)("span", { class: "flex flex-wrap gap-x-3 gap-y-1" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(f.options, (o) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("label", {
									key: o,
									class: "flex items-center gap-1.5 text-[13px] text-ink-soft"
								}, [(0, vue_exports.createVNode)("input", { type: "checkbox" }), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(o), 1)]);
							}), 128))]),
							f.help ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 0,
								class: "text-ink-dim"
							}, (0, vue_exports.toDisplayString)(f.help), 1)) : (0, vue_exports.createCommentVNode)("", true)
						])) : f.type === "bool" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("label", {
							key: 1,
							class: "flex items-center gap-2 text-[13px] text-ink-soft"
						}, [(0, vue_exports.createVNode)("input", { type: "checkbox" }), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(f.name) + (0, vue_exports.toDisplayString)(f.required ? " *" : ""), 1)])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Field_default, {
							key: 2,
							label: `${f.name}${f.required ? " *" : ""}`,
							hint: f.help || void 0,
							size: "s"
						}, {
							default: (0, vue_exports.withCtx)(() => [f.type === "select" || f.type === "person" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
								key: 0,
								as: "select",
								size: "s",
								value: ""
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, (0, vue_exports.toDisplayString)(f.type === "person" ? "niemand" : "bitte wählen"), 1), f.type === "select" ? ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, renderList(f.options, (o) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", { key: o }, (0, vue_exports.toDisplayString)(o), 1);
								}), 128)) : (0, vue_exports.createCommentVNode)("", true)]),
								_: 2
							}, 1024)) : f.type === "long" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
								key: 1,
								as: "textarea",
								rows: "2"
							})) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
								key: 2,
								size: "s",
								type: inputType(f),
								placeholder: f.type === "link" ? "https://…" : void 0
							}, null, 8, ["type", "placeholder"]))]),
							_: 2
						}, 1032, ["label", "hint"]))], 64);
					}), 128))])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 1,
						class: "m-0 text-[13px] text-ink-dim"
					}, " Keine Zusatzfelder für diese Art. "))]), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2" }, [(0, vue_exports.createVNode)(Label_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SCHUBLADE › WEITERE FELDER")]),
						_: 1
					}), (0, vue_exports.unref)(prevFields).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
						key: 0,
						class: "m-0 flex list-none flex-col rounded-sm border border-line p-0"
					}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(prevFields), (f) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
							key: f.id,
							class: "flex items-center gap-2 border-t border-line px-3 py-2 text-[13px] first:border-t-0"
						}, [
							(0, vue_exports.createVNode)("span", { class: "min-w-0 flex-1 truncate text-ink-muted" }, (0, vue_exports.toDisplayString)(f.name) + (0, vue_exports.toDisplayString)(f.required ? " *" : ""), 1),
							(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "leer"),
							(0, vue_exports.createVNode)("span", { class: ["inline-flex items-center gap-1 text-[11px] whitespace-nowrap", f.member === "none" ? "text-ink-dim" : "text-ok-text"] }, [(0, vue_exports.createVNode)(Glyph_default, { name: f.member === "none" ? "eye-off" : "eye" }, null, 8, ["name"]), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(eyeText(f)), 1)], 2)
						]);
					}), 128))])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 1,
						class: "m-0 text-[13px] text-ink-dim"
					}, " keine "))])])];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(dialog)) _push((0, server_renderer_exports.ssrRenderComponent)(FieldDialog_default, {
				field: (0, vue_exports.unref)(editing),
				used: (0, vue_exports.unref)(editing) ? usedBy((0, vue_exports.unref)(editing).id) : 0,
				onClose: ($event) => dialog.value = null,
				onSave
			}, null, _parent));
			else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/ticket/config/Fields.vue
var _sfc_setup$18 = Fields_vue_vue_type_script_setup_true_lang_default.setup;
Fields_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/config/Fields.vue");
	return _sfc_setup$18 ? _sfc_setup$18(props, ctx) : void 0;
};
var Fields_default = Object.assign(Fields_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfigFields" });
// app/components/ticket/config/Pick.vue?vue&type=script&setup=true&lang.ts
var Pick_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Pick",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		options: {},
		label: {},
		add: {},
		empty: {},
		max: {}
	}, {
		"modelValue": { required: true },
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		/**
		* Kompakte Mehrfachauswahl für Tabellenzellen: gewählte Einträge als Chips mit ×, dahinter „+ …“ mit den übrigen.
		* Wie <EuChipSelect>, nur ohne sichtbare Beschriftung darüber (die steht im Spaltenkopf).
		*/
		const props = __props;
		const model = (0, vue_exports.useModel)(__props, "modelValue");
		const labelOf = (v) => props.options.find((o) => o.value === v)?.label ?? String(v);
		const rest = (0, vue_exports.computed)(() => props.options.filter((o) => !model.value.includes(o.value)));
		function onAdd(e) {
			const el = e.target;
			const opt = props.options.find((o) => String(o.value) === el.value);
			el.value = "";
			if (opt && !model.value.includes(opt.value)) model.value = [...model.value, opt.value];
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<span${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-wrap items-center gap-1.5",
				role: "group",
				"aria-label": __props.label
			}, _attrs))}>`);
			if (!model.value.length && __props.empty) _push(`<span class="text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(__props.empty)}</span>`);
			else _push(`<!---->`);
			_push(`<!--[-->`);
			ssrRenderList(model.value, (v) => {
				_push(`<span class="inline-flex min-h-7 items-center gap-1.5 rounded-xs border border-line-strong bg-bg py-0.5 pr-1 pl-2 text-[12px] whitespace-nowrap text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)(labelOf(v))} <button type="button" class="cursor-pointer border-0 bg-transparent px-1 text-ink-dim hover:text-danger-text"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${labelOf(v)} entfernen`)}>×</button></span>`);
			});
			_push(`<!--]-->`);
			if ((0, vue_exports.unref)(rest).length && (!__props.max || model.value.length < __props.max)) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				value: "",
				as: "select",
				size: "s",
				class: "w-auto max-w-[200px] text-[12px]",
				"aria-label": `${__props.label}: ${__props.add}`,
				onChange: onAdd
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<option value=""${_scopeId}> + ${(0, server_renderer_exports.ssrInterpolate)(__props.add)}</option><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(rest), (o) => {
							_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", String(o.value))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(o.label)}</option>`);
						});
						_push(`<!--]-->`);
					} else return [(0, vue_exports.createVNode)("option", { value: "" }, " + " + (0, vue_exports.toDisplayString)(__props.add), 1), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(rest), (o) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
							key: String(o.value),
							value: String(o.value)
						}, (0, vue_exports.toDisplayString)(o.label), 9, ["value"]);
					}), 128))];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`</span>`);
		};
	}
});
// app/components/ticket/config/Pick.vue
var _sfc_setup$17 = Pick_vue_vue_type_script_setup_true_lang_default.setup;
Pick_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/config/Pick.vue");
	return _sfc_setup$17 ? _sfc_setup$17(props, ctx) : void 0;
};
var Pick_default = Object.assign(Pick_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfigPick" });
// app/components/ticket/config/Presets.vue?vue&type=script&setup=true&lang.ts
var Presets_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Presets",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({ data: {} }, {
		"modelValue": { required: true },
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		const props = __props;
		const cfg = (0, vue_exports.useModel)(__props, "modelValue");
		const full = (0, vue_exports.computed)(() => cfg.value.presets.length >= TICKET_LIMITS.presets);
		const componentOptions = (0, vue_exports.computed)(() => cfg.value.components.map((c) => ({
			value: c.id,
			label: c.name
		})));
		const labelOptions = (0, vue_exports.computed)(() => cfg.value.labels.map((l) => ({
			value: l,
			label: `#${l}`
		})));
		const linkLabel = (path) => TICKET_LINK_TARGETS.find((t) => t.path === path)?.label ?? path;
		const blank = (name) => ({
			id: newCfgId("p"),
			name,
			kinds: ["bug"],
			components: [],
			auto: "none",
			priority: "",
			labels: [],
			dueDays: 0,
			body: "",
			note: "",
			items: []
		});
		function addPreset() {
			if (full.value) return;
			cfg.value.presets.push({
				...blank("Neues Preset"),
				items: [{
					t: "",
					req: false,
					after: false,
					link: ""
				}]
			});
		}
		const fromTickets = (0, vue_exports.computed)(() => props.data.wishes.filter((w) => w.checklist.length));
		function fromTicket(e) {
			const el = e.target;
			const w = props.data.wishes.find((x) => String(x.id) === el.value);
			el.value = "";
			if (!w || full.value) return;
			cfg.value.presets.push({
				...blank(w.title.slice(0, TICKET_LIMITS.name)),
				kinds: [w.kind],
				note: `Aus ${w.key} übernommen`,
				items: w.checklist.slice(0, TICKET_LIMITS.presetItems).map((x) => ({
					t: x.t,
					req: x.req,
					after: x.after,
					link: x.link
				}))
			});
		}
		function addItem(p) {
			if (p.items.length < TICKET_LIMITS.presetItems) p.items.push({
				t: "",
				req: false,
				after: false,
				link: ""
			});
		}
		const confirmDel = (0, vue_exports.ref)(null);
		function remove(id) {
			cfg.value.presets = cfg.value.presets.filter((p) => p.id !== id);
			confirmDel.value = null;
		}
		/** „Setzt außerdem: Priorität Hoch · #datenschutz · fällig in 30 Tagen“ */
		function extras(p) {
			return [
				p.priority ? `Priorität ${WISH_PRIORITY_LABEL[p.priority]}` : "",
				p.labels.map((l) => `#${l}`).join(" "),
				p.dueDays ? `fällig in ${p.dueDays} Tagen` : "",
				p.body.trim() ? "Beschreibungs-Vorlage" : "",
				p.components.length ? `nur ${p.components.map((id) => cfg.value.components.find((c) => c.id === id)?.name ?? id).join(", ")}` : ""
			].filter(Boolean).join(" · ") || "nichts weiter";
		}
		function setDue(p, e) {
			const n = Math.round(Number(e.target.value));
			p.dueDays = Number.isFinite(n) ? Math.min(365, Math.max(0, n)) : 0;
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "grid items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1fr)_340px]" }, _attrs))}><div class="flex min-w-0 flex-col gap-4">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "info" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Ein <b${_scopeId}>Preset</b> bündelt, was ein Ticket einer bestimmten Sorte braucht: <b${_scopeId}>Checkliste</b> (mit Pflichtpunkten), dazu optional Priorität, Labels, Fälligkeit und Beschreibung. Anwenden beim Anlegen, in der Schublade über „+ Preset“ oder automatisch. `);
					else return [
						(0, vue_exports.createTextVNode)(" Ein "),
						(0, vue_exports.createVNode)("b", null, "Preset"),
						(0, vue_exports.createTextVNode)(" bündelt, was ein Ticket einer bestimmten Sorte braucht: "),
						(0, vue_exports.createVNode)("b", null, "Checkliste"),
						(0, vue_exports.createTextVNode)(" (mit Pflichtpunkten), dazu optional Priorität, Labels, Fälligkeit und Beschreibung. Anwenden beim Anlegen, in der Schublade über „+ Preset“ oder automatisch. ")
					];
				}),
				_: 1
			}, _parent));
			_push(`<!--[-->`);
			ssrRenderList(cfg.value.presets, (p) => {
				_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
					key: p.id,
					"data-testid": "ticket-preset",
					"data-preset": p.id
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, { class: "justify-start gap-2.5 px-4" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: p.name,
											"onUpdate:modelValue": ($event) => p.name = $event,
											size: "s",
											maxlength: (0, vue_exports.unref)(TICKET_LIMITS).name,
											class: "min-w-[160px] flex-1 font-semibold",
											"aria-label": "Name des Presets",
											"data-testid": "ticket-preset-name"
										}, null, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(Kinds_default, {
											modelValue: p.kinds,
											"onUpdate:modelValue": ($event) => p.kinds = $event,
											label: `Arten für ${p.name}`
										}, null, _parent, _scopeId));
										_push(`<label class="flex items-center gap-1.5 text-[12px] text-ink-muted"${_scopeId}> Automatisch `);
										_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: p.auto,
											"onUpdate:modelValue": ($event) => p.auto = $event,
											as: "select",
											size: "s",
											"data-testid": "ticket-preset-auto"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push(`<!--[-->`);
													ssrRenderList((0, vue_exports.unref)(TICKET_PRESET_AUTO), (a) => {
														_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", a)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_PRESET_AUTO_LABEL)[a])}</option>`);
													});
													_push(`<!--]-->`);
												} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_PRESET_AUTO), (a) => {
													return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
														key: a,
														value: a
													}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_PRESET_AUTO_LABEL)[a]), 9, ["value"]);
												}), 128))];
											}),
											_: 2
										}, _parent, _scopeId));
										_push(`</label>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "icon",
											variant: "ghost",
											class: "text-danger-text",
											"aria-label": `Preset ${p.name} löschen`,
											"data-testid": "ticket-preset-delete",
											onClick: ($event) => confirmDel.value = p.id
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "trash" }, null, _parent, _scopeId));
												else return [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })];
											}),
											_: 2
										}, _parent, _scopeId));
									} else return [
										(0, vue_exports.createVNode)(Input_default, {
											modelValue: p.name,
											"onUpdate:modelValue": ($event) => p.name = $event,
											size: "s",
											maxlength: (0, vue_exports.unref)(TICKET_LIMITS).name,
											class: "min-w-[160px] flex-1 font-semibold",
											"aria-label": "Name des Presets",
											"data-testid": "ticket-preset-name"
										}, null, 8, [
											"modelValue",
											"onUpdate:modelValue",
											"maxlength"
										]),
										(0, vue_exports.createVNode)(Kinds_default, {
											modelValue: p.kinds,
											"onUpdate:modelValue": ($event) => p.kinds = $event,
											label: `Arten für ${p.name}`
										}, null, 8, [
											"modelValue",
											"onUpdate:modelValue",
											"label"
										]),
										(0, vue_exports.createVNode)("label", { class: "flex items-center gap-1.5 text-[12px] text-ink-muted" }, [(0, vue_exports.createTextVNode)(" Automatisch "), (0, vue_exports.createVNode)(Input_default, {
											modelValue: p.auto,
											"onUpdate:modelValue": ($event) => p.auto = $event,
											as: "select",
											size: "s",
											"data-testid": "ticket-preset-auto"
										}, {
											default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_PRESET_AUTO), (a) => {
												return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
													key: a,
													value: a
												}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_PRESET_AUTO_LABEL)[a]), 9, ["value"]);
											}), 128))]),
											_: 1
										}, 8, ["modelValue", "onUpdate:modelValue"])]),
										(0, vue_exports.createVNode)(Button_default, {
											size: "icon",
											variant: "ghost",
											class: "text-danger-text",
											"aria-label": `Preset ${p.name} löschen`,
											"data-testid": "ticket-preset-delete",
											onClick: ($event) => confirmDel.value = p.id
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })]),
											_: 1
										}, 8, ["aria-label", "onClick"])
									];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`<div class="flex flex-col gap-2 px-4 py-3"${_scopeId}>`);
							if ((0, vue_exports.unref)(confirmDel) === p.id) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<div class="flex flex-wrap items-center gap-2"${_scopeId}><span class="min-w-[200px] flex-1"${_scopeId}>Preset „${(0, server_renderer_exports.ssrInterpolate)(p.name)}“ löschen? Bestehende Checklisten in Tickets bleiben.</span>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "s",
											onClick: ($event) => confirmDel.value = null
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Abbrechen `);
												else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
											}),
											_: 2
										}, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "s",
											variant: "danger",
											"data-testid": "ticket-preset-delete-confirm",
											onClick: ($event) => remove(p.id)
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Wirklich löschen `);
												else return [(0, vue_exports.createTextVNode)(" Wirklich löschen ")];
											}),
											_: 2
										}, _parent, _scopeId));
										_push(`</div>`);
									} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
										(0, vue_exports.createVNode)("span", { class: "min-w-[200px] flex-1" }, "Preset „" + (0, vue_exports.toDisplayString)(p.name) + "“ löschen? Bestehende Checklisten in Tickets bleiben.", 1),
										(0, vue_exports.createVNode)(Button_default, {
											size: "s",
											onClick: ($event) => confirmDel.value = null
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
											_: 1
										}, 8, ["onClick"]),
										(0, vue_exports.createVNode)(Button_default, {
											size: "s",
											variant: "danger",
											"data-testid": "ticket-preset-delete-confirm",
											onClick: ($event) => remove(p.id)
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich löschen ")]),
											_: 1
										}, 8, ["onClick"])
									])];
								}),
								_: 2
							}, _parent, _scopeId));
							else _push(`<!---->`);
							if (p.note) _push(`<p class="m-0 text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(p.note)}</p>`);
							else _push(`<!---->`);
							_push(`<ul class="m-0 flex list-none flex-col gap-1.5 p-0"${_scopeId}><!--[-->`);
							ssrRenderList(p.items, (it, i) => {
								_push(`<li class="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-sm border border-line bg-surface-100 px-2.5 py-1.5" data-testid="ticket-preset-item"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: it.t,
									"onUpdate:modelValue": ($event) => it.t = $event,
									size: "s",
									maxlength: "200",
									placeholder: "Punkt der Checkliste",
									class: "min-w-[200px] flex-1",
									"aria-label": `Punkt ${i + 1}`
								}, null, _parent, _scopeId));
								_push(`<label class="flex items-center gap-1.5 text-[12px] text-ink-muted"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Switch_default, {
									modelValue: it.req,
									"onUpdate:modelValue": ($event) => it.req = $event,
									label: `Punkt ${i + 1}: Pflicht`
								}, null, _parent, _scopeId));
								_push(` Pflicht </label><label class="${(0, server_renderer_exports.ssrRenderClass)([it.after ? "text-gold-text" : "text-ink-dim", "flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em]"])}" title="zählt erst für „Umgesetzt“"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Switch_default, {
									modelValue: it.after,
									"onUpdate:modelValue": ($event) => it.after = $event,
									label: `Punkt ${i + 1}: nach Deploy`
								}, null, _parent, _scopeId));
								_push(` NACH DEPLOY </label>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: it.link,
									"onUpdate:modelValue": ($event) => it.link = $event,
									as: "select",
									size: "s",
									class: "max-w-[170px] text-[12px]",
									"aria-label": `Punkt ${i + 1}: Link ins Entwicklerportal`,
									title: it.link ? `Link: ${linkLabel(it.link)}` : "kein Link"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push(`<option value=""${_scopeId}> kein Link </option><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(TICKET_LINK_TARGETS), (t) => {
												_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", t.path)}${_scopeId}> ↗ ${(0, server_renderer_exports.ssrInterpolate)(t.label)}</option>`);
											});
											_push(`<!--]-->`);
										} else return [(0, vue_exports.createVNode)("option", { value: "" }, " kein Link "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_LINK_TARGETS), (t) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
												key: t.path,
												value: t.path
											}, " ↗ " + (0, vue_exports.toDisplayString)(t.label), 9, ["value"]);
										}), 128))];
									}),
									_: 2
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "icon",
									variant: "ghost",
									"aria-label": `Punkt ${i + 1} entfernen`,
									onClick: ($event) => p.items.splice(i, 1)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`</li>`);
							});
							_push(`<!--]--></ul><div class="flex flex-wrap items-center gap-2"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								disabled: p.items.length >= (0, vue_exports.unref)(TICKET_LIMITS).presetItems,
								"data-testid": "ticket-preset-item-add",
								onClick: ($event) => addItem(p)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "plus" }, null, _parent, _scopeId));
										_push(` Punkt `);
									} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Punkt ")];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>Setzt außerdem: ${(0, server_renderer_exports.ssrInterpolate)(extras(p))}</span></div><details class="rounded-sm border border-line"${_scopeId}><summary class="cursor-pointer px-3 py-2 text-[13px] font-semibold text-ink-soft" data-testid="ticket-preset-more"${_scopeId}> Weitere Einstellungen </summary><div class="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3 border-t border-line px-3 py-3"${_scopeId}><div class="col-span-full flex flex-col gap-1 text-[12px] text-ink-muted"${_scopeId}><span${_scopeId}>Komponenten (leer = alle)</span>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Pick_default, {
								modelValue: p.components,
								"onUpdate:modelValue": ($event) => p.components = $event,
								options: (0, vue_exports.unref)(componentOptions),
								label: "Komponenten",
								add: "Komponente",
								empty: "alle"
							}, null, _parent, _scopeId));
							_push(`</div>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Priorität",
								size: "s"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										modelValue: p.priority,
										"onUpdate:modelValue": ($event) => p.priority = $event,
										as: "select",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) {
												_push(`<option value=""${_scopeId}> nicht ändern </option><!--[-->`);
												ssrRenderList((0, vue_exports.unref)(WISH_PRIORITIES), (pr) => {
													_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", pr)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[pr])}</option>`);
												});
												_push(`<!--]-->`);
											} else return [(0, vue_exports.createVNode)("option", { value: "" }, " nicht ändern "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_PRIORITIES), (pr) => {
												return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
													key: pr,
													value: pr
												}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[pr]), 9, ["value"]);
											}), 128))];
										}),
										_: 2
									}, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										modelValue: p.priority,
										"onUpdate:modelValue": ($event) => p.priority = $event,
										as: "select",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " nicht ändern "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_PRIORITIES), (pr) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
												key: pr,
												value: pr
											}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[pr]), 9, ["value"]);
										}), 128))]),
										_: 1
									}, 8, ["modelValue", "onUpdate:modelValue"])];
								}),
								_: 2
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Fällig in Tagen (0 = keine)",
								size: "s"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										value: p.dueDays,
										type: "number",
										min: "0",
										max: "365",
										size: "s",
										onInput: ($event) => setDue(p, $event)
									}, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										value: p.dueDays,
										type: "number",
										min: "0",
										max: "365",
										size: "s",
										onInput: ($event) => setDue(p, $event)
									}, null, 8, ["value", "onInput"])];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`<div class="col-span-full flex flex-col gap-1 text-[12px] text-ink-muted"${_scopeId}><span${_scopeId}>Labels</span>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Pick_default, {
								modelValue: p.labels,
								"onUpdate:modelValue": ($event) => p.labels = $event,
								options: (0, vue_exports.unref)(labelOptions),
								max: 10,
								label: "Labels",
								add: "Label",
								empty: "keine"
							}, null, _parent, _scopeId));
							_push(`</div>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Beschreibungs-Vorlage beim Anlegen",
								size: "s",
								class: "col-span-full"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										modelValue: p.body,
										"onUpdate:modelValue": ($event) => p.body = $event,
										as: "textarea",
										rows: "3",
										maxlength: (0, vue_exports.unref)(TICKET_LIMITS).text,
										placeholder: "keine"
									}, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										modelValue: p.body,
										"onUpdate:modelValue": ($event) => p.body = $event,
										as: "textarea",
										rows: "3",
										maxlength: (0, vue_exports.unref)(TICKET_LIMITS).text,
										placeholder: "keine"
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"maxlength"
									])];
								}),
								_: 2
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Notiz (nur hier sichtbar)",
								size: "s",
								class: "col-span-full"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										modelValue: p.note,
										"onUpdate:modelValue": ($event) => p.note = $event,
										size: "s",
										maxlength: "200"
									}, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										modelValue: p.note,
										"onUpdate:modelValue": ($event) => p.note = $event,
										size: "s",
										maxlength: "200"
									}, null, 8, ["modelValue", "onUpdate:modelValue"])];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`</div></details></div>`);
						} else return [(0, vue_exports.createVNode)(CardHead_default, { class: "justify-start gap-2.5 px-4" }, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: p.name,
									"onUpdate:modelValue": ($event) => p.name = $event,
									size: "s",
									maxlength: (0, vue_exports.unref)(TICKET_LIMITS).name,
									class: "min-w-[160px] flex-1 font-semibold",
									"aria-label": "Name des Presets",
									"data-testid": "ticket-preset-name"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"maxlength"
								]),
								(0, vue_exports.createVNode)(Kinds_default, {
									modelValue: p.kinds,
									"onUpdate:modelValue": ($event) => p.kinds = $event,
									label: `Arten für ${p.name}`
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"label"
								]),
								(0, vue_exports.createVNode)("label", { class: "flex items-center gap-1.5 text-[12px] text-ink-muted" }, [(0, vue_exports.createTextVNode)(" Automatisch "), (0, vue_exports.createVNode)(Input_default, {
									modelValue: p.auto,
									"onUpdate:modelValue": ($event) => p.auto = $event,
									as: "select",
									size: "s",
									"data-testid": "ticket-preset-auto"
								}, {
									default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_PRESET_AUTO), (a) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: a,
											value: a
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_PRESET_AUTO_LABEL)[a]), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"])]),
								(0, vue_exports.createVNode)(Button_default, {
									size: "icon",
									variant: "ghost",
									class: "text-danger-text",
									"aria-label": `Preset ${p.name} löschen`,
									"data-testid": "ticket-preset-delete",
									onClick: ($event) => confirmDel.value = p.id
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })]),
									_: 1
								}, 8, ["aria-label", "onClick"])
							]),
							_: 2
						}, 1024), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2 px-4 py-3" }, [
							(0, vue_exports.unref)(confirmDel) === p.id ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
								key: 0,
								variant: "warn"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
									(0, vue_exports.createVNode)("span", { class: "min-w-[200px] flex-1" }, "Preset „" + (0, vue_exports.toDisplayString)(p.name) + "“ löschen? Bestehende Checklisten in Tickets bleiben.", 1),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										onClick: ($event) => confirmDel.value = null
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
										_: 1
									}, 8, ["onClick"]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										variant: "danger",
										"data-testid": "ticket-preset-delete-confirm",
										onClick: ($event) => remove(p.id)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich löschen ")]),
										_: 1
									}, 8, ["onClick"])
								])]),
								_: 2
							}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
							p.note ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 1,
								class: "m-0 text-[12px] text-ink-muted"
							}, (0, vue_exports.toDisplayString)(p.note), 1)) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)("ul", { class: "m-0 flex list-none flex-col gap-1.5 p-0" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(p.items, (it, i) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
									key: i,
									class: "flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-sm border border-line bg-surface-100 px-2.5 py-1.5",
									"data-testid": "ticket-preset-item"
								}, [
									(0, vue_exports.createVNode)(Input_default, {
										modelValue: it.t,
										"onUpdate:modelValue": ($event) => it.t = $event,
										size: "s",
										maxlength: "200",
										placeholder: "Punkt der Checkliste",
										class: "min-w-[200px] flex-1",
										"aria-label": `Punkt ${i + 1}`
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"aria-label"
									]),
									(0, vue_exports.createVNode)("label", { class: "flex items-center gap-1.5 text-[12px] text-ink-muted" }, [(0, vue_exports.createVNode)(Switch_default, {
										modelValue: it.req,
										"onUpdate:modelValue": ($event) => it.req = $event,
										label: `Punkt ${i + 1}: Pflicht`
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"label"
									]), (0, vue_exports.createTextVNode)(" Pflicht ")]),
									(0, vue_exports.createVNode)("label", {
										class: ["flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em]", it.after ? "text-gold-text" : "text-ink-dim"],
										title: "zählt erst für „Umgesetzt“"
									}, [(0, vue_exports.createVNode)(Switch_default, {
										modelValue: it.after,
										"onUpdate:modelValue": ($event) => it.after = $event,
										label: `Punkt ${i + 1}: nach Deploy`
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"label"
									]), (0, vue_exports.createTextVNode)(" NACH DEPLOY ")], 2),
									(0, vue_exports.createVNode)(Input_default, {
										modelValue: it.link,
										"onUpdate:modelValue": ($event) => it.link = $event,
										as: "select",
										size: "s",
										class: "max-w-[170px] text-[12px]",
										"aria-label": `Punkt ${i + 1}: Link ins Entwicklerportal`,
										title: it.link ? `Link: ${linkLabel(it.link)}` : "kein Link"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " kein Link "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_LINK_TARGETS), (t) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
												key: t.path,
												value: t.path
											}, " ↗ " + (0, vue_exports.toDisplayString)(t.label), 9, ["value"]);
										}), 128))]),
										_: 1
									}, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"aria-label",
										"title"
									]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "icon",
										variant: "ghost",
										"aria-label": `Punkt ${i + 1} entfernen`,
										onClick: ($event) => p.items.splice(i, 1)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })]),
										_: 1
									}, 8, ["aria-label", "onClick"])
								]);
							}), 128))]),
							(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								disabled: p.items.length >= (0, vue_exports.unref)(TICKET_LIMITS).presetItems,
								"data-testid": "ticket-preset-item-add",
								onClick: ($event) => addItem(p)
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Punkt ")]),
								_: 1
							}, 8, ["disabled", "onClick"]), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Setzt außerdem: " + (0, vue_exports.toDisplayString)(extras(p)), 1)]),
							(0, vue_exports.createVNode)("details", { class: "rounded-sm border border-line" }, [(0, vue_exports.createVNode)("summary", {
								class: "cursor-pointer px-3 py-2 text-[13px] font-semibold text-ink-soft",
								"data-testid": "ticket-preset-more"
							}, " Weitere Einstellungen "), (0, vue_exports.createVNode)("div", { class: "grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3 border-t border-line px-3 py-3" }, [
								(0, vue_exports.createVNode)("div", { class: "col-span-full flex flex-col gap-1 text-[12px] text-ink-muted" }, [(0, vue_exports.createVNode)("span", null, "Komponenten (leer = alle)"), (0, vue_exports.createVNode)(Pick_default, {
									modelValue: p.components,
									"onUpdate:modelValue": ($event) => p.components = $event,
									options: (0, vue_exports.unref)(componentOptions),
									label: "Komponenten",
									add: "Komponente",
									empty: "alle"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"options"
								])]),
								(0, vue_exports.createVNode)(Field_default, {
									label: "Priorität",
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
										modelValue: p.priority,
										"onUpdate:modelValue": ($event) => p.priority = $event,
										as: "select",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " nicht ändern "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_PRIORITIES), (pr) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
												key: pr,
												value: pr
											}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[pr]), 9, ["value"]);
										}), 128))]),
										_: 1
									}, 8, ["modelValue", "onUpdate:modelValue"])]),
									_: 2
								}, 1024),
								(0, vue_exports.createVNode)(Field_default, {
									label: "Fällig in Tagen (0 = keine)",
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
										value: p.dueDays,
										type: "number",
										min: "0",
										max: "365",
										size: "s",
										onInput: ($event) => setDue(p, $event)
									}, null, 8, ["value", "onInput"])]),
									_: 2
								}, 1024),
								(0, vue_exports.createVNode)("div", { class: "col-span-full flex flex-col gap-1 text-[12px] text-ink-muted" }, [(0, vue_exports.createVNode)("span", null, "Labels"), (0, vue_exports.createVNode)(Pick_default, {
									modelValue: p.labels,
									"onUpdate:modelValue": ($event) => p.labels = $event,
									options: (0, vue_exports.unref)(labelOptions),
									max: 10,
									label: "Labels",
									add: "Label",
									empty: "keine"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"options"
								])]),
								(0, vue_exports.createVNode)(Field_default, {
									label: "Beschreibungs-Vorlage beim Anlegen",
									size: "s",
									class: "col-span-full"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
										modelValue: p.body,
										"onUpdate:modelValue": ($event) => p.body = $event,
										as: "textarea",
										rows: "3",
										maxlength: (0, vue_exports.unref)(TICKET_LIMITS).text,
										placeholder: "keine"
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"maxlength"
									])]),
									_: 2
								}, 1024),
								(0, vue_exports.createVNode)(Field_default, {
									label: "Notiz (nur hier sichtbar)",
									size: "s",
									class: "col-span-full"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
										modelValue: p.note,
										"onUpdate:modelValue": ($event) => p.note = $event,
										size: "s",
										maxlength: "200"
									}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
									_: 2
								}, 1024)
							])])
						])];
					}),
					_: 2
				}, _parent));
			});
			_push(`<!--]--><div class="flex flex-wrap items-center gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				disabled: (0, vue_exports.unref)(full),
				"data-testid": "ticket-preset-add",
				onClick: addPreset
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "plus" }, null, _parent, _scopeId));
						_push(` Preset anlegen `);
					} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Preset anlegen ")];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(fromTickets).length) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				value: "",
				as: "select",
				class: "w-[min(320px,100%)]",
				disabled: (0, vue_exports.unref)(full),
				"aria-label": "Preset aus Ticket übernehmen",
				"data-testid": "ticket-preset-from-ticket",
				onChange: fromTicket
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<option value=""${_scopeId}> Aus Ticket übernehmen … </option><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(fromTickets), (w) => {
							_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", String(w.id))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(w.key)} · ${(0, server_renderer_exports.ssrInterpolate)(w.title)} (${(0, server_renderer_exports.ssrInterpolate)(w.checklist.length)} Punkte) </option>`);
						});
						_push(`<!--]-->`);
					} else return [(0, vue_exports.createVNode)("option", { value: "" }, " Aus Ticket übernehmen … "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(fromTickets), (w) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
							key: w.id,
							value: String(w.id)
						}, (0, vue_exports.toDisplayString)(w.key) + " · " + (0, vue_exports.toDisplayString)(w.title) + " (" + (0, vue_exports.toDisplayString)(w.checklist.length) + " Punkte) ", 9, ["value"]);
					}), 128))];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`</div></div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "min-[1180px]:sticky min-[1180px]:top-3" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`PFLICHTPUNKTE`);
										else return [(0, vue_exports.createTextVNode)("PFLICHTPUNKTE")];
									}),
									_: 1
								}, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("PFLICHTPUNKTE")]),
									_: 1
								})];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-2 px-5 py-4 text-[13px] leading-[1.55] text-ink-soft"${_scopeId}><p class="m-0"${_scopeId}> Offene Pflichtpunkte <b class="text-ink"${_scopeId}>sperren nicht</b>, sie fragen nach: Wer nach „Im Test“ oder „Umgesetzt“ zieht, sieht die offenen Punkte und bestätigt mit „Trotzdem“ (steht dann im Verlauf). </p><p class="m-0"${_scopeId}> Punkte mit <span class="font-mono text-[10px] tracking-[0.06em] text-gold-text"${_scopeId}>NACH DEPLOY</span> zählen erst für „Umgesetzt“. Mit der Regel „PR live“ bleibt ein Ticket dann in „Im Test“, bis sie abgehakt sind. </p><p class="m-0"${_scopeId}> Auf der Karte zeigt <b class="text-warn-text"${_scopeId}>!</b> hinter ☑ offene Pflichtpunkte. </p><p class="m-0 text-ink-muted"${_scopeId}><b class="text-ink"${_scopeId}>Aus Ticket übernehmen</b> macht aus der Checkliste eines fertigen Tickets ein neues Preset (Art und Punkte). </p></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("PFLICHTPUNKTE")]),
							_: 1
						})]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2 px-5 py-4 text-[13px] leading-[1.55] text-ink-soft" }, [
						(0, vue_exports.createVNode)("p", { class: "m-0" }, [
							(0, vue_exports.createTextVNode)(" Offene Pflichtpunkte "),
							(0, vue_exports.createVNode)("b", { class: "text-ink" }, "sperren nicht"),
							(0, vue_exports.createTextVNode)(", sie fragen nach: Wer nach „Im Test“ oder „Umgesetzt“ zieht, sieht die offenen Punkte und bestätigt mit „Trotzdem“ (steht dann im Verlauf). ")
						]),
						(0, vue_exports.createVNode)("p", { class: "m-0" }, [
							(0, vue_exports.createTextVNode)(" Punkte mit "),
							(0, vue_exports.createVNode)("span", { class: "font-mono text-[10px] tracking-[0.06em] text-gold-text" }, "NACH DEPLOY"),
							(0, vue_exports.createTextVNode)(" zählen erst für „Umgesetzt“. Mit der Regel „PR live“ bleibt ein Ticket dann in „Im Test“, bis sie abgehakt sind. ")
						]),
						(0, vue_exports.createVNode)("p", { class: "m-0" }, [
							(0, vue_exports.createTextVNode)(" Auf der Karte zeigt "),
							(0, vue_exports.createVNode)("b", { class: "text-warn-text" }, "!"),
							(0, vue_exports.createTextVNode)(" hinter ☑ offene Pflichtpunkte. ")
						]),
						(0, vue_exports.createVNode)("p", { class: "m-0 text-ink-muted" }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Aus Ticket übernehmen"), (0, vue_exports.createTextVNode)(" macht aus der Checkliste eines fertigen Tickets ein neues Preset (Art und Punkte). ")])
					])];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
		};
	}
});
// app/components/ticket/config/Presets.vue
var _sfc_setup$16 = Presets_vue_vue_type_script_setup_true_lang_default.setup;
Presets_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/config/Presets.vue");
	return _sfc_setup$16 ? _sfc_setup$16(props, ctx) : void 0;
};
var Presets_default = Object.assign(Presets_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfigPresets" });
// app/components/ticket/config/Components.vue?vue&type=script&setup=true&lang.ts
var TH$2 = "border-b border-line px-3 py-2 text-left font-mono text-[11px] font-normal tracking-[0.12em] whitespace-nowrap text-ink-dim";
var TD$2 = "border-t border-line px-3 py-2 align-middle";
var Components_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Components",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({ data: {} }, {
		"modelValue": { required: true },
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		const props = __props;
		const cfg = (0, vue_exports.useModel)(__props, "modelValue");
		const isOpen = (status) => status !== "done" && status !== "declined";
		const openCount = (id) => props.data.wishes.filter((w) => w.component === id && isOpen(w.status)).length;
		const allCount = (id) => props.data.wishes.filter((w) => w.component === id).length;
		const people = (0, vue_exports.computed)(() => props.data.superusers.map((s) => ({
			value: s.id,
			label: s.name
		})));
		function addComponent() {
			if (cfg.value.components.length >= TICKET_LIMITS.components) return;
			cfg.value.components.push({
				id: newCfgId("c"),
				name: "",
				color: "#9aa3b2",
				leads: [],
				desc: ""
			});
		}
		const confirmDel = (0, vue_exports.ref)(null);
		function removeComponent(id) {
			cfg.value.components = cfg.value.components.filter((c) => c.id !== id);
			confirmDel.value = null;
		}
		const labelCount = (l) => props.data.wishes.filter((w) => w.labels.includes(l)).length;
		const newLabel = (0, vue_exports.ref)("");
		const labelHint = (0, vue_exports.ref)("");
		function addLabel() {
			const l = cleanLabel(newLabel.value);
			labelHint.value = "";
			if (!l) return;
			if (cfg.value.labels.includes(l)) {
				labelHint.value = `#${l} gibt es schon.`;
				return;
			}
			if (cfg.value.labels.length >= TICKET_LIMITS.labels) {
				labelHint.value = `Höchstens ${TICKET_LIMITS.labels} Labels.`;
				return;
			}
			cfg.value.labels.push(l);
			newLabel.value = "";
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "grid items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1fr)_340px]" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "min-w-0" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`KOMPONENTEN (${(0, server_renderer_exports.ssrInterpolate)(cfg.value.components.length)})`);
											else return [(0, vue_exports.createTextVNode)("KOMPONENTEN (" + (0, vue_exports.toDisplayString)(cfg.value.components.length) + ")", 1)];
										}),
										_: 1
									}, _parent, _scopeId));
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										variant: "primary",
										disabled: cfg.value.components.length >= (0, vue_exports.unref)(TICKET_LIMITS).components,
										"data-testid": "ticket-component-add",
										onClick: addComponent
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) {
												_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "plus" }, null, _parent, _scopeId));
												_push(` Komponente `);
											} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Komponente ")];
										}),
										_: 1
									}, _parent, _scopeId));
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("KOMPONENTEN (" + (0, vue_exports.toDisplayString)(cfg.value.components.length) + ")", 1)]),
									_: 1
								}), (0, vue_exports.createVNode)(Button_default, {
									size: "s",
									variant: "primary",
									disabled: cfg.value.components.length >= (0, vue_exports.unref)(TICKET_LIMITS).components,
									"data-testid": "ticket-component-add",
									onClick: addComponent
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Komponente ")]),
									_: 1
								}, 8, ["disabled"])];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-[13px]"${_scopeId}><thead${_scopeId}><tr${_scopeId}><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$2)}"${_scopeId}> NAME </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$2)}"${_scopeId}> STANDARD-ZUSTÄNDIGE </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$2)}"${_scopeId}> OFFEN </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$2)}"${_scopeId}><span class="sr-only"${_scopeId}>Aktionen</span></th></tr></thead><tbody${_scopeId}><!--[-->`);
						ssrRenderList(cfg.value.components, (c) => {
							_push(`<!--[--><tr data-testid="ticket-component-row"${(0, server_renderer_exports.ssrRenderAttr)("data-component", c.id)}${_scopeId}><td class="${(0, server_renderer_exports.ssrRenderClass)([TD$2, "min-w-[260px]"])}"${_scopeId}><div class="flex items-center gap-2"${_scopeId}><label class="relative size-6 shrink-0 cursor-pointer overflow-hidden rounded-xs border border-line-strong" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: c.color })}"${(0, server_renderer_exports.ssrRenderAttr)("title", `Farbe ${c.color}`)}${_scopeId}><input${(0, server_renderer_exports.ssrRenderAttr)("value", c.color)} type="color" class="absolute inset-0 size-full cursor-pointer opacity-0"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Farbe für ${c.name || "neue Komponente"}`)}${_scopeId}></label>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: c.name,
								"onUpdate:modelValue": ($event) => c.name = $event,
								size: "s",
								maxlength: (0, vue_exports.unref)(TICKET_LIMITS).name,
								placeholder: "Name",
								class: "min-w-0 flex-1 font-semibold",
								"aria-label": "Name der Komponente",
								"data-testid": "ticket-component-name"
							}, null, _parent, _scopeId));
							_push(`</div>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: c.desc,
								"onUpdate:modelValue": ($event) => c.desc = $event,
								size: "s",
								maxlength: "200",
								placeholder: "Beschreibung, z. B. welche Seiten",
								class: "mt-1.5 w-full text-[12px]",
								"aria-label": `Beschreibung für ${c.name}`
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)([TD$2, "min-w-[200px]"])}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Pick_default, {
								modelValue: c.leads,
								"onUpdate:modelValue": ($event) => c.leads = $event,
								options: (0, vue_exports.unref)(people),
								max: 10,
								label: `Standard-Zuständige für ${c.name}`,
								add: "Person",
								empty: "–"
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)([TD$2, "font-mono text-ink-soft"])}"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(openCount(c.id))}</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD$2)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								class: "text-danger-text",
								"aria-label": `${c.name} löschen`,
								"data-testid": "ticket-component-delete",
								onClick: ($event) => confirmDel.value = c.id
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "trash" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`</td></tr>`);
							if ((0, vue_exports.unref)(confirmDel) === c.id) {
								_push(`<tr${_scopeId}><td colspan="4" class="border-t border-line px-3 py-2"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push(`<div class="flex flex-wrap items-center gap-2"${_scopeId}><span class="min-w-[200px] flex-1"${_scopeId}> Komponente „${(0, server_renderer_exports.ssrInterpolate)(c.name)}“ löschen? ${(0, server_renderer_exports.ssrInterpolate)(allCount(c.id))} ${(0, server_renderer_exports.ssrInterpolate)(allCount(c.id) === 1 ? "Ticket trägt" : "Tickets tragen")} sie; die Tickets selbst bleiben unverändert. </span>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
												size: "s",
												onClick: ($event) => confirmDel.value = null
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Abbrechen `);
													else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
												}),
												_: 2
											}, _parent, _scopeId));
											_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
												size: "s",
												variant: "danger",
												"data-testid": "ticket-component-delete-confirm",
												onClick: ($event) => removeComponent(c.id)
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Wirklich löschen `);
													else return [(0, vue_exports.createTextVNode)(" Wirklich löschen ")];
												}),
												_: 2
											}, _parent, _scopeId));
											_push(`</div>`);
										} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
											(0, vue_exports.createVNode)("span", { class: "min-w-[200px] flex-1" }, " Komponente „" + (0, vue_exports.toDisplayString)(c.name) + "“ löschen? " + (0, vue_exports.toDisplayString)(allCount(c.id)) + " " + (0, vue_exports.toDisplayString)(allCount(c.id) === 1 ? "Ticket trägt" : "Tickets tragen") + " sie; die Tickets selbst bleiben unverändert. ", 1),
											(0, vue_exports.createVNode)(Button_default, {
												size: "s",
												onClick: ($event) => confirmDel.value = null
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
												_: 1
											}, 8, ["onClick"]),
											(0, vue_exports.createVNode)(Button_default, {
												size: "s",
												variant: "danger",
												"data-testid": "ticket-component-delete-confirm",
												onClick: ($event) => removeComponent(c.id)
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich löschen ")]),
												_: 1
											}, 8, ["onClick"])
										])];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`</td></tr>`);
							} else _push(`<!---->`);
							_push(`<!--]-->`);
						});
						_push(`<!--]-->`);
						if (!cfg.value.components.length) _push(`<tr${_scopeId}><td colspan="4" class="px-3 py-4 text-ink-dim"${_scopeId}> Noch keine Komponenten. </td></tr>`);
						else _push(`<!---->`);
						_push(`</tbody></table></div><p class="m-0 border-t border-line px-5 py-3 text-[12px] text-ink-dim"${_scopeId}> Standard-Zuständige bekommen neue Tickets ihrer Komponente, wenn die Regel dafür unter „Workflow &amp; Regeln“ an ist. </p>`);
					} else return [
						(0, vue_exports.createVNode)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("KOMPONENTEN (" + (0, vue_exports.toDisplayString)(cfg.value.components.length) + ")", 1)]),
								_: 1
							}), (0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "primary",
								disabled: cfg.value.components.length >= (0, vue_exports.unref)(TICKET_LIMITS).components,
								"data-testid": "ticket-component-add",
								onClick: addComponent
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Komponente ")]),
								_: 1
							}, 8, ["disabled"])]),
							_: 1
						}),
						(0, vue_exports.createVNode)("div", { class: "overflow-x-auto" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", null, [
							(0, vue_exports.createVNode)("th", { class: TH$2 }, " NAME "),
							(0, vue_exports.createVNode)("th", { class: TH$2 }, " STANDARD-ZUSTÄNDIGE "),
							(0, vue_exports.createVNode)("th", { class: TH$2 }, " OFFEN "),
							(0, vue_exports.createVNode)("th", { class: TH$2 }, [(0, vue_exports.createVNode)("span", { class: "sr-only" }, "Aktionen")])
						])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(cfg.value.components, (c) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: c.id }, [(0, vue_exports.createVNode)("tr", {
								"data-testid": "ticket-component-row",
								"data-component": c.id
							}, [
								(0, vue_exports.createVNode)("td", { class: [TD$2, "min-w-[260px]"] }, [(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2" }, [(0, vue_exports.createVNode)("label", {
									class: "relative size-6 shrink-0 cursor-pointer overflow-hidden rounded-xs border border-line-strong",
									style: { background: c.color },
									title: `Farbe ${c.color}`
								}, [(0, vue_exports.withDirectives)((0, vue_exports.createVNode)("input", {
									"onUpdate:modelValue": ($event) => c.color = $event,
									type: "color",
									class: "absolute inset-0 size-full cursor-pointer opacity-0",
									"aria-label": `Farbe für ${c.name || "neue Komponente"}`
								}, null, 8, ["onUpdate:modelValue", "aria-label"]), [[vue_exports.vModelText, c.color]])], 12, ["title"]), (0, vue_exports.createVNode)(Input_default, {
									modelValue: c.name,
									"onUpdate:modelValue": ($event) => c.name = $event,
									size: "s",
									maxlength: (0, vue_exports.unref)(TICKET_LIMITS).name,
									placeholder: "Name",
									class: "min-w-0 flex-1 font-semibold",
									"aria-label": "Name der Komponente",
									"data-testid": "ticket-component-name"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"maxlength"
								])]), (0, vue_exports.createVNode)(Input_default, {
									modelValue: c.desc,
									"onUpdate:modelValue": ($event) => c.desc = $event,
									size: "s",
									maxlength: "200",
									placeholder: "Beschreibung, z. B. welche Seiten",
									class: "mt-1.5 w-full text-[12px]",
									"aria-label": `Beschreibung für ${c.name}`
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"aria-label"
								])], 2),
								(0, vue_exports.createVNode)("td", { class: [TD$2, "min-w-[200px]"] }, [(0, vue_exports.createVNode)(Pick_default, {
									modelValue: c.leads,
									"onUpdate:modelValue": ($event) => c.leads = $event,
									options: (0, vue_exports.unref)(people),
									max: 10,
									label: `Standard-Zuständige für ${c.name}`,
									add: "Person",
									empty: "–"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"options",
									"label"
								])], 2),
								(0, vue_exports.createVNode)("td", { class: [TD$2, "font-mono text-ink-soft"] }, (0, vue_exports.toDisplayString)(openCount(c.id)), 3),
								(0, vue_exports.createVNode)("td", { class: TD$2 }, [(0, vue_exports.createVNode)(Button_default, {
									size: "icon",
									variant: "ghost",
									class: "text-danger-text",
									"aria-label": `${c.name} löschen`,
									"data-testid": "ticket-component-delete",
									onClick: ($event) => confirmDel.value = c.id
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })]),
									_: 1
								}, 8, ["aria-label", "onClick"])])
							], 8, ["data-component"]), (0, vue_exports.unref)(confirmDel) === c.id ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", { key: 0 }, [(0, vue_exports.createVNode)("td", {
								colspan: "4",
								class: "border-t border-line px-3 py-2"
							}, [(0, vue_exports.createVNode)(Notice_default, { variant: "warn" }, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
									(0, vue_exports.createVNode)("span", { class: "min-w-[200px] flex-1" }, " Komponente „" + (0, vue_exports.toDisplayString)(c.name) + "“ löschen? " + (0, vue_exports.toDisplayString)(allCount(c.id)) + " " + (0, vue_exports.toDisplayString)(allCount(c.id) === 1 ? "Ticket trägt" : "Tickets tragen") + " sie; die Tickets selbst bleiben unverändert. ", 1),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										onClick: ($event) => confirmDel.value = null
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
										_: 1
									}, 8, ["onClick"]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										variant: "danger",
										"data-testid": "ticket-component-delete-confirm",
										onClick: ($event) => removeComponent(c.id)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich löschen ")]),
										_: 1
									}, 8, ["onClick"])
								])]),
								_: 2
							}, 1024)])])) : (0, vue_exports.createCommentVNode)("", true)], 64);
						}), 128)), !cfg.value.components.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", { key: 0 }, [(0, vue_exports.createVNode)("td", {
							colspan: "4",
							class: "px-3 py-4 text-ink-dim"
						}, " Noch keine Komponenten. ")])) : (0, vue_exports.createCommentVNode)("", true)])])]),
						(0, vue_exports.createVNode)("p", { class: "m-0 border-t border-line px-5 py-3 text-[12px] text-ink-dim" }, " Standard-Zuständige bekommen neue Tickets ihrer Komponente, wenn die Regel dafür unter „Workflow & Regeln“ an ist. ")
					];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "ticket-labels" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`LABELS (${(0, server_renderer_exports.ssrInterpolate)(cfg.value.labels.length)})`);
										else return [(0, vue_exports.createTextVNode)("LABELS (" + (0, vue_exports.toDisplayString)(cfg.value.labels.length) + ")", 1)];
									}),
									_: 1
								}, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("LABELS (" + (0, vue_exports.toDisplayString)(cfg.value.labels.length) + ")", 1)]),
									_: 1
								})];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-3 px-5 py-4"${_scopeId}>`);
						if (cfg.value.labels.length) {
							_push(`<div class="flex flex-wrap gap-1.5"${_scopeId}><!--[-->`);
							ssrRenderList(cfg.value.labels, (l) => {
								_push(`<span class="inline-flex items-center gap-1.5 rounded-xs border border-line-strong bg-bg py-0.5 pr-1 pl-2 text-[12px] text-ink-soft" data-testid="ticket-label"${_scopeId}> #${(0, server_renderer_exports.ssrInterpolate)(l)} <span class="font-mono text-[11px] text-ink-dim"${(0, server_renderer_exports.ssrRenderAttr)("title", `${labelCount(l)} Tickets`)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(labelCount(l))}</span><button type="button" class="cursor-pointer border-0 bg-transparent px-1 text-ink-dim hover:text-danger-text"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Label ${l} entfernen`)}${_scopeId}>×</button></span>`);
							});
							_push(`<!--]--></div>`);
						} else _push(`<p class="m-0 text-[13px] text-ink-dim"${_scopeId}> Noch keine Labels. </p>`);
						_push(`<form class="flex gap-2"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(newLabel),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(newLabel) ? newLabel.value = $event : null,
							size: "s",
							maxlength: "40",
							placeholder: "neues Label, z. B. barrierefrei",
							class: "min-w-0 flex-1",
							"aria-label": "Neues Label",
							"data-testid": "ticket-label-input"
						}, null, _parent, _scopeId));
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							type: "submit",
							size: "s",
							disabled: !(0, vue_exports.unref)(cleanLabel)((0, vue_exports.unref)(newLabel)),
							"data-testid": "ticket-label-add"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Hinzufügen `);
								else return [(0, vue_exports.createTextVNode)(" Hinzufügen ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</form>`);
						if ((0, vue_exports.unref)(labelHint)) _push(`<p class="m-0 text-[12px] text-warn-text"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(labelHint))}</p>`);
						else _push(`<!---->`);
						_push(`<p class="m-0 text-[12px] text-ink-dim"${_scopeId}> Labels sind frei: klein, ohne Leerzeichen. Im Ticket lassen sich auch neue direkt anlegen. Entfernen nimmt das Label nur aus der Auswahl; Tickets behalten es. </p></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("LABELS (" + (0, vue_exports.toDisplayString)(cfg.value.labels.length) + ")", 1)]),
							_: 1
						})]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4" }, [
						cfg.value.labels.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex flex-wrap gap-1.5"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(cfg.value.labels, (l) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: l,
								class: "inline-flex items-center gap-1.5 rounded-xs border border-line-strong bg-bg py-0.5 pr-1 pl-2 text-[12px] text-ink-soft",
								"data-testid": "ticket-label"
							}, [
								(0, vue_exports.createTextVNode)(" #" + (0, vue_exports.toDisplayString)(l) + " ", 1),
								(0, vue_exports.createVNode)("span", {
									class: "font-mono text-[11px] text-ink-dim",
									title: `${labelCount(l)} Tickets`
								}, (0, vue_exports.toDisplayString)(labelCount(l)), 9, ["title"]),
								(0, vue_exports.createVNode)("button", {
									type: "button",
									class: "cursor-pointer border-0 bg-transparent px-1 text-ink-dim hover:text-danger-text",
									"aria-label": `Label ${l} entfernen`,
									onClick: ($event) => cfg.value.labels = cfg.value.labels.filter((x) => x !== l)
								}, "×", 8, ["aria-label", "onClick"])
							]);
						}), 128))])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 1,
							class: "m-0 text-[13px] text-ink-dim"
						}, " Noch keine Labels. ")),
						(0, vue_exports.createVNode)("form", {
							class: "flex gap-2",
							onSubmit: (0, vue_exports.withModifiers)(addLabel, ["prevent"])
						}, [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(newLabel),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(newLabel) ? newLabel.value = $event : null,
							size: "s",
							maxlength: "40",
							placeholder: "neues Label, z. B. barrierefrei",
							class: "min-w-0 flex-1",
							"aria-label": "Neues Label",
							"data-testid": "ticket-label-input"
						}, null, 8, ["modelValue", "onUpdate:modelValue"]), (0, vue_exports.createVNode)(Button_default, {
							type: "submit",
							size: "s",
							disabled: !(0, vue_exports.unref)(cleanLabel)((0, vue_exports.unref)(newLabel)),
							"data-testid": "ticket-label-add"
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Hinzufügen ")]),
							_: 1
						}, 8, ["disabled"])], 32),
						(0, vue_exports.unref)(labelHint) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 2,
							class: "m-0 text-[12px] text-warn-text"
						}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(labelHint)), 1)) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)("p", { class: "m-0 text-[12px] text-ink-dim" }, " Labels sind frei: klein, ohne Leerzeichen. Im Ticket lassen sich auch neue direkt anlegen. Entfernen nimmt das Label nur aus der Auswahl; Tickets behalten es. ")
					])];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
		};
	}
});
// app/components/ticket/config/Components.vue
var _sfc_setup$15 = Components_vue_vue_type_script_setup_true_lang_default.setup;
Components_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/config/Components.vue");
	return _sfc_setup$15 ? _sfc_setup$15(props, ctx) : void 0;
};
var Components_default = Object.assign(Components_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfigComponents" });
// app/components/ticket/config/Workflows.vue?vue&type=script&setup=true&lang.ts
var TH$1 = "border-b border-line px-3 py-2 text-left font-mono text-[11px] font-normal tracking-[0.12em] whitespace-nowrap text-ink-dim";
var TD$1 = "border-t border-line px-3 py-2 align-middle";
var Workflows_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Workflows",
	__ssrInlineRender: true,
	props: {
		"modelValue": { required: true },
		"modelModifiers": {}
	},
	emits: ["update:modelValue"],
	setup(__props) {
		const cfg = (0, vue_exports.useModel)(__props, "modelValue");
		const selId = (0, vue_exports.ref)(cfg.value.workflows[0]?.id ?? "");
		const wf = (0, vue_exports.computed)(() => cfg.value.workflows.find((w) => w.id === selId.value) ?? cfg.value.workflows[0]);
		(0, vue_exports.watch)(() => cfg.value.workflows.map((w) => w.id).join(), () => {
			if (!cfg.value.workflows.some((w) => w.id === selId.value)) selId.value = cfg.value.workflows[0]?.id ?? "";
		});
		const stageOpts = (0, vue_exports.computed)(() => cfg.value.stages.map((s) => ({
			value: s.id,
			label: s.name
		})));
		const stageName = (id) => cfg.value.stages.find((s) => s.id === id)?.name ?? id;
		const closedStages = (0, vue_exports.computed)(() => cfg.value.stages.filter((s) => ticketCategory(s.base) === "closed"));
		const replyStages = (0, vue_exports.computed)(() => cfg.value.stages.filter((s) => !s.wait && ticketCategory(s.base) !== "closed"));
		const hasWait = (0, vue_exports.computed)(() => cfg.value.stages.some((s) => s.wait));
		/** Art gehört schon einem anderen Workflow */
		const ownerOf = (k) => cfg.value.workflows.find((w) => w.id !== wf.value.id && w.kinds.includes(k)) ?? null;
		function toggleKind(k) {
			const w = wf.value;
			if (w.kinds.includes(k)) w.kinds = w.kinds.filter((x) => x !== k);
			else {
				for (const o of cfg.value.workflows) if (o.id !== w.id) o.kinds = o.kinds.filter((x) => x !== k);
				w.kinds = WISH_KINDS.filter((x) => x === k || w.kinds.includes(x));
			}
		}
		function addWorkflow() {
			if (cfg.value.workflows.length >= TICKET_LIMITS.workflows) return;
			const base = defaultWorkflow();
			const known = new Set(cfg.value.stages.map((s) => s.id));
			const w = {
				...base,
				id: newCfgId("w"),
				name: `Workflow ${cfg.value.workflows.length + 1}`,
				kinds: [],
				transitions: base.transitions.filter((t) => known.has(t.to)).map((t) => ({
					...t,
					from: t.from.filter((f) => known.has(f))
				})),
				replyTo: known.has(base.replyTo) ? base.replyTo : ""
			};
			cfg.value.workflows.push(w);
			selId.value = w.id;
		}
		const confirmDel = (0, vue_exports.ref)(false);
		function removeWorkflow() {
			if (cfg.value.workflows.length <= 1) return;
			cfg.value.workflows = cfg.value.workflows.filter((w) => w.id !== wf.value.id);
			confirmDel.value = false;
		}
		function addTransition() {
			const w = wf.value;
			if (w.transitions.length >= TICKET_LIMITS.transitions) return;
			const to = cfg.value.stages.find((s) => s.base === "progress")?.id ?? cfg.value.stages[0].id;
			w.transitions.push({
				id: newCfgId("t"),
				name: "Neuer Übergang",
				from: [],
				to,
				comment: false,
				assignMe: false
			});
		}
		function moveT(i, dir) {
			const list = wf.value.transitions;
			const j = i + dir;
			if (j < 0 || j >= list.length) return;
			list.splice(j, 0, ...list.splice(i, 1));
		}
		function setTo(t, e) {
			t.to = e.target.value;
			t.from = t.from.filter((f) => f !== t.to);
		}
		function setDays(key, e, max) {
			const n = Math.round(Number(e.target.value));
			wf.value[key] = Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
		}
		const waitTarget = (t) => !!cfg.value.stages.find((s) => s.id === t.to)?.wait;
		/** Übersicht: was geht von welchem Stand weg */
		const overview = (0, vue_exports.computed)(() => cfg.value.stages.filter((s) => s.on).map((s) => ({
			stage: s,
			out: transitionsFrom(cfg.value, wf.value, s.id)
		})));
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, (0, vue_exports.mergeProps)({
				class: "min-w-0",
				"data-testid": "ticket-workflows"
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`WORKFLOWS`);
											else return [(0, vue_exports.createTextVNode)("WORKFLOWS")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										disabled: cfg.value.workflows.length >= (0, vue_exports.unref)(TICKET_LIMITS).workflows,
										"data-testid": "ticket-workflow-add",
										onClick: addWorkflow
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) {
												_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "plus" }, null, _parent, _scopeId));
												_push(` Workflow `);
											} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Workflow ")];
										}),
										_: 1
									}, _parent, _scopeId));
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WORKFLOWS")]),
									_: 1
								}), (0, vue_exports.createVNode)(Button_default, {
									size: "s",
									disabled: cfg.value.workflows.length >= (0, vue_exports.unref)(TICKET_LIMITS).workflows,
									"data-testid": "ticket-workflow-add",
									onClick: addWorkflow
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Workflow ")]),
									_: 1
								}, 8, ["disabled"])];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-4 px-5 py-4"${_scopeId}>`);
						if (cfg.value.workflows.length > 1) {
							_push(`<div class="inline-flex flex-wrap self-start overflow-hidden rounded-sm border border-line-control" role="group" aria-label="Workflow wählen"${_scopeId}><!--[-->`);
							ssrRenderList(cfg.value.workflows, (w) => {
								_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([w.id === (0, vue_exports.unref)(wf).id ? "bg-surface-300 text-ink" : "text-ink-muted hover:text-ink", "border-r border-line-control px-3 py-1.5 text-[13px] last:border-r-0"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", w.id === (0, vue_exports.unref)(wf).id)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `ticket-workflow-tab-${w.id}`)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(w.name || "ohne Namen")} <span class="font-mono text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(w.kinds.map((k) => (0, vue_exports.unref)(WISH_KIND_LABEL)[k]).join(", ") || (w.id === cfg.value.workflows[0].id ? "Rest" : "–"))}</span></button>`);
							});
							_push(`<!--]--></div>`);
						} else _push(`<!---->`);
						_push(`<div class="grid items-end gap-3 min-[900px]:grid-cols-[minmax(0,1fr)_auto_auto]"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Name" }, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: (0, vue_exports.unref)(wf).name,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).name = $event,
									size: "s",
									maxlength: "40",
									"data-testid": "ticket-workflow-name"
								}, null, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(wf).name,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).name = $event,
									size: "s",
									maxlength: "40",
									"data-testid": "ticket-workflow-name"
								}, null, 8, ["modelValue", "onUpdate:modelValue"])];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-1"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, { class: "text-ink-muted" }, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` GILT FÜR `);
								else return [(0, vue_exports.createTextVNode)(" GILT FÜR ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<span class="flex flex-wrap gap-1.5"${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(WISH_KINDS), (k) => {
							_push(`<label class="flex items-center gap-1.5 text-[13px]"${(0, server_renderer_exports.ssrRenderAttr)("title", ownerOf(k) ? `Gehört jetzt zu „${ownerOf(k).name}“; Anhaken verschiebt die Art hierher` : void 0)}${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Check_default, {
								checked: (0, vue_exports.unref)(wf).kinds.includes(k),
								"data-testid": `ticket-workflow-kind-${k}`,
								onChange: ($event) => toggleKind(k)
							}, null, _parent, _scopeId));
							_push(` ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_KIND_LABEL)[k])}`);
							if (ownerOf(k)) _push(`<span class="text-ink-dim"${_scopeId}> (${(0, server_renderer_exports.ssrInterpolate)(ownerOf(k).name)})</span>`);
							else _push(`<!---->`);
							_push(`</label>`);
						});
						_push(`<!--]--></span></div><label class="flex items-center gap-2 text-[13px] text-ink-soft"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Switch_default, {
							modelValue: (0, vue_exports.unref)(wf).strict,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).strict = $event,
							label: "Nur erlaubte Übergänge",
							"data-testid": "ticket-workflow-strict"
						}, null, _parent, _scopeId));
						_push(` Nur erlaubte Übergänge </label></div><p class="m-0 text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(wf).strict ? "Streng: Board, Liste und Schublade lassen nur die Übergänge unten zu. Regeln (z. B. „gemergt → Im Test“) dürfen weiter verschieben." : "Frei: jeder Stand lässt sich wählen. Die Übergänge erscheinen als Knöpfe in der Schublade, ihre Pflichten (Nachricht, zuweisen) gelten auch beim freien Wechsel.")} Arten ohne eigenen Workflow nutzen „${(0, server_renderer_exports.ssrInterpolate)(cfg.value.workflows[0].name)}“. </p></div><div class="overflow-x-auto border-t border-line"${_scopeId}><table class="w-full border-collapse text-[13px]"${_scopeId}><thead${_scopeId}><tr${_scopeId}><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$1)}"${_scopeId}> ÜBERGANG (KNOPF) </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$1)}"${_scopeId}> VON </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$1)}"${_scopeId}> NACH </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$1)}" title="Die Person bekommt eine Nachricht; ohne Text lässt sich nicht speichern"${_scopeId}> NACHRICHT PFLICHT </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$1)}"${_scopeId}> MIR ZUWEISEN </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH$1)}"${_scopeId}><span class="sr-only"${_scopeId}>Aktionen</span></th></tr></thead><tbody${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(wf).transitions, (t, i) => {
							_push(`<tr data-testid="ticket-transition-row"${(0, server_renderer_exports.ssrRenderAttr)("data-transition", t.id)}${_scopeId}><td class="${(0, server_renderer_exports.ssrRenderClass)([TD$1, "min-w-[170px]"])}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: t.name,
								"onUpdate:modelValue": ($event) => t.name = $event,
								size: "s",
								maxlength: "40",
								class: "w-full min-w-0",
								"aria-label": `Name des Übergangs ${i + 1}`,
								"data-testid": "ticket-transition-name"
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)([TD$1, "min-w-[240px]"])}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Pick_default, {
								modelValue: t.from,
								"onUpdate:modelValue": ($event) => t.from = $event,
								options: (0, vue_exports.unref)(stageOpts).filter((o) => o.value !== t.to),
								label: `${t.name}: von`,
								add: "Stand",
								empty: "aus jedem Stand"
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD$1)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								value: t.to,
								as: "select",
								size: "s",
								"aria-label": `${t.name}: nach`,
								"data-testid": "ticket-transition-to",
								onChange: ($event) => setTo(t, $event)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<!--[-->`);
										ssrRenderList((0, vue_exports.unref)(stageOpts), (o) => {
											_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", o.value)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(o.label)}</option>`);
										});
										_push(`<!--]-->`);
									} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(stageOpts), (o) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: o.value,
											value: o.value
										}, (0, vue_exports.toDisplayString)(o.label), 9, ["value"]);
									}), 128))];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD$1)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Switch_default, {
								"model-value": t.comment || waitTarget(t),
								disabled: waitTarget(t),
								label: waitTarget(t) ? `${t.name}: Rückfrage braucht immer eine Nachricht` : `${t.name}: Nachricht an die Person Pflicht`,
								"onUpdate:modelValue": ($event) => t.comment = $event
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD$1)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Switch_default, {
								modelValue: t.assignMe,
								"onUpdate:modelValue": ($event) => t.assignMe = $event,
								label: `${t.name}: wer ihn auslöst, wird zuständig`
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD$1)}"${_scopeId}><span class="flex flex-nowrap items-center gap-0.5"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								disabled: i === 0,
								"aria-label": `${t.name} nach oben`,
								onClick: ($event) => moveT(i, -1)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "chevron-up" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-up" })];
								}),
								_: 2
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								disabled: i === (0, vue_exports.unref)(wf).transitions.length - 1,
								"aria-label": `${t.name} nach unten`,
								onClick: ($event) => moveT(i, 1)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "chevron-down" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })];
								}),
								_: 2
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								class: "text-danger-text",
								"aria-label": `${t.name} löschen`,
								"data-testid": "ticket-transition-delete",
								onClick: ($event) => (0, vue_exports.unref)(wf).transitions.splice(i, 1)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "trash" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`</span></td></tr>`);
						});
						_push(`<!--]-->`);
						if (!(0, vue_exports.unref)(wf).transitions.length) _push(`<tr${_scopeId}><td colspan="6" class="border-t border-line px-3 py-3 text-ink-dim"${_scopeId}> Noch keine Übergänge${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(wf).strict ? ": im strengen Workflow lässt sich so nichts verschieben." : ".")}</td></tr>`);
						else _push(`<!---->`);
						_push(`</tbody></table></div><div class="border-t border-line px-5 py-3"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							disabled: (0, vue_exports.unref)(wf).transitions.length >= (0, vue_exports.unref)(TICKET_LIMITS).transitions,
							"data-testid": "ticket-transition-add",
							onClick: addTransition
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "plus" }, null, _parent, _scopeId));
									_push(` Übergang `);
								} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Übergang ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</div><div class="grid gap-4 border-t border-line px-5 py-4 min-[1100px]:grid-cols-2" data-testid="ticket-workflow-auto"${_scopeId}><div class="flex flex-col gap-2"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`RÜCKFRAGEN (AUTOMATIK)`);
								else return [(0, vue_exports.createTextVNode)("RÜCKFRAGEN (AUTOMATIK)")];
							}),
							_: 1
						}, _parent, _scopeId));
						if (!(0, vue_exports.unref)(hasWait)) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Kein Stand wartet auf die Person. Schalte bei einem Stand „Wartet auf Person“ an (z. B. „Rückfrage“), dann greifen diese Regeln. `);
								else return [(0, vue_exports.createTextVNode)(" Kein Stand wartet auf die Person. Schalte bei einem Stand „Wartet auf Person“ an (z. B. „Rückfrage“), dann greifen diese Regeln. ")];
							}),
							_: 1
						}, _parent, _scopeId));
						else _push(`<!---->`);
						_push(`<div class="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft"${_scopeId}><span class="text-ink-dim"${_scopeId}>Antwortet die Person</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(wf).replyFrom,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).replyFrom = $event,
							as: "select",
							size: "s",
							class: "w-auto",
							"aria-label": "Antwort der Person: aus welchem Stand",
							"data-testid": "ticket-workflow-reply-from"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push(`<!--[-->`);
									ssrRenderList((0, vue_exports.unref)(TICKET_REPLY_FROM), (f) => {
										_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", f)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_REPLY_FROM_LABEL)[f])}</option>`);
									});
									_push(`<!--]-->`);
								} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_REPLY_FROM), (f) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: f,
										value: f
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_REPLY_FROM_LABEL)[f]), 9, ["value"]);
								}), 128))];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<span class="text-ink-dim"${_scopeId}>, wandert das Ticket nach</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(wf).replyTo,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).replyTo = $event,
							as: "select",
							size: "s",
							class: "w-auto",
							"aria-label": "Antwort der Person: nach Stand",
							"data-testid": "ticket-workflow-reply-to"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push(`<option value=""${_scopeId}> (bleibt, wo es ist) </option><!--[-->`);
									ssrRenderList((0, vue_exports.unref)(replyStages), (s) => {
										_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", s.id)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(s.name)}</option>`);
									});
									_push(`<!--]-->`);
								} else return [(0, vue_exports.createVNode)("option", { value: "" }, " (bleibt, wo es ist) "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(replyStages), (s) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: s.id,
										value: s.id
									}, (0, vue_exports.toDisplayString)(s.name), 9, ["value"]);
								}), 128))];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</div><p class="m-0 text-[12px] text-ink-dim"${_scopeId}> Die Zuständigen bekommen die Antwort als Glocke; ist niemand zuständig, wer zuletzt geantwortet hat. </p></div><div class="flex flex-col gap-2"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`OHNE ANTWORT`);
								else return [(0, vue_exports.createTextVNode)("OHNE ANTWORT")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft"${_scopeId}><span class="text-ink-dim"${_scopeId}>Erinnerung an die Person nach</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							value: (0, vue_exports.unref)(wf).remindDays,
							type: "number",
							min: "0",
							max: "90",
							size: "s",
							class: "w-16",
							"aria-label": "Erinnerung nach Tagen",
							"data-testid": "ticket-workflow-remind",
							onInput: ($event) => setDays("remindDays", $event, 90)
						}, null, _parent, _scopeId));
						_push(`<span class="text-ink-dim"${_scopeId}>Tagen, Hinweis an die Zuständigen nach der doppelten Zeit</span></div>`);
						if (!cfg.value.rules.reminder) _push(`<p class="m-0 text-[12px] text-warn-text"${_scopeId}> Die Regel „Erinnerung“ rechts oben ist aus; ohne sie geht keine Erinnerung raus. </p>`);
						else _push(`<!---->`);
						_push(`<div class="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft"${_scopeId}><span class="text-ink-dim"${_scopeId}>Schließen nach</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							value: (0, vue_exports.unref)(wf).closeDays,
							type: "number",
							min: "0",
							max: "365",
							size: "s",
							class: "w-16",
							"aria-label": "Schließen nach Tagen (0 = nie)",
							"data-testid": "ticket-workflow-close-days",
							onInput: ($event) => setDays("closeDays", $event, 365)
						}, null, _parent, _scopeId));
						_push(`<span class="text-ink-dim"${_scopeId}>Tagen (0 = nie) als</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(wf).closeTo,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).closeTo = $event,
							as: "select",
							size: "s",
							class: "w-auto",
							"aria-label": "Schließen als Stand",
							"data-testid": "ticket-workflow-close-to"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push(`<option value=""${_scopeId}> – </option><!--[-->`);
									ssrRenderList((0, vue_exports.unref)(closedStages), (s) => {
										_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", s.id)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(s.name)}</option>`);
									});
									_push(`<!--]-->`);
								} else return [(0, vue_exports.createVNode)("option", { value: "" }, " – "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(closedStages), (s) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: s.id,
										value: s.id
									}, (0, vue_exports.toDisplayString)(s.name), 9, ["value"]);
								}), 128))];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</div><p class="m-0 text-[12px] text-ink-dim"${_scopeId}> Beim Schließen bekommt die Person genau eine Nachricht mit dem Hinweis, dass sie es neu einreichen kann. </p></div></div><div class="border-t border-line px-5 py-4"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, { class: "mb-2 block" }, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` ÜBERSICHT: WAS GEHT VON WO WEG `);
								else return [(0, vue_exports.createTextVNode)(" ÜBERSICHT: WAS GEHT VON WO WEG ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<ul class="m-0 flex list-none flex-col gap-1.5 p-0" data-testid="ticket-workflow-overview"${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(overview), (row) => {
							_push(`<li class="grid grid-cols-[150px_minmax(0,1fr)] items-start gap-3 text-[13px]"${_scopeId}><span${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
								size: "s",
								variant: (0, vue_exports.unref)(stageVariant)(row.stage)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(row.stage.name)}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(row.stage.name), 1)];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`</span><span class="flex flex-wrap gap-x-3 gap-y-1 text-ink-soft"${_scopeId}><!--[-->`);
							ssrRenderList(row.out, (t) => {
								_push(`<span${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.name)} `);
								_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
									name: "arrow-right",
									class: "text-ink-dim"
								}, null, _parent, _scopeId));
								_push(` ${(0, server_renderer_exports.ssrInterpolate)(stageName(t.to))}`);
								if (t.comment || waitTarget(t)) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
									name: "message",
									class: "ml-1 text-ink-dim",
									title: "Nachricht an die Person Pflicht"
								}, null, _parent, _scopeId));
								else _push(`<!---->`);
								_push(`</span>`);
							});
							_push(`<!--]-->`);
							if (!row.out.length) _push(`<span class="text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(wf).strict ? "nichts (Sackgasse)" : "keine Knöpfe, frei wählbar")}</span>`);
							else _push(`<!---->`);
							_push(`</span></li>`);
						});
						_push(`<!--]--></ul></div>`);
						if (cfg.value.workflows.length > 1) {
							_push(`<div class="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3"${_scopeId}>`);
							if (!(0, vue_exports.unref)(confirmDel)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								variant: "danger",
								"data-testid": "ticket-workflow-delete",
								onClick: ($event) => confirmDel.value = true
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Workflow „${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(wf).name)}“ löschen `);
									else return [(0, vue_exports.createTextVNode)(" Workflow „" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(wf).name) + "“ löschen ", 1)];
								}),
								_: 1
							}, _parent, _scopeId));
							else {
								_push(`<!--[--><span class="text-[13px]"${_scopeId}>Seine Arten nutzen danach „${(0, server_renderer_exports.ssrInterpolate)(cfg.value.workflows.find((w) => w.id !== (0, vue_exports.unref)(wf).id).name)}“.</span>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									onClick: ($event) => confirmDel.value = false
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Abbrechen `);
										else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
									}),
									_: 1
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									variant: "danger",
									onClick: removeWorkflow
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Wirklich löschen `);
										else return [(0, vue_exports.createTextVNode)(" Wirklich löschen ")];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`<!--]-->`);
							}
							_push(`</div>`);
						} else _push(`<!---->`);
					} else return [
						(0, vue_exports.createVNode)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WORKFLOWS")]),
								_: 1
							}), (0, vue_exports.createVNode)(Button_default, {
								size: "s",
								disabled: cfg.value.workflows.length >= (0, vue_exports.unref)(TICKET_LIMITS).workflows,
								"data-testid": "ticket-workflow-add",
								onClick: addWorkflow
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Workflow ")]),
								_: 1
							}, 8, ["disabled"])]),
							_: 1
						}),
						(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4 px-5 py-4" }, [
							cfg.value.workflows.length > 1 ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: 0,
								class: "inline-flex flex-wrap self-start overflow-hidden rounded-sm border border-line-control",
								role: "group",
								"aria-label": "Workflow wählen"
							}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(cfg.value.workflows, (w) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
									key: w.id,
									type: "button",
									class: ["border-r border-line-control px-3 py-1.5 text-[13px] last:border-r-0", w.id === (0, vue_exports.unref)(wf).id ? "bg-surface-300 text-ink" : "text-ink-muted hover:text-ink"],
									"aria-pressed": w.id === (0, vue_exports.unref)(wf).id,
									"data-testid": `ticket-workflow-tab-${w.id}`,
									onClick: ($event) => {
										selId.value = w.id;
										confirmDel.value = false;
									}
								}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(w.name || "ohne Namen") + " ", 1), (0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(w.kinds.map((k) => (0, vue_exports.unref)(WISH_KIND_LABEL)[k]).join(", ") || (w.id === cfg.value.workflows[0].id ? "Rest" : "–")), 1)], 10, [
									"aria-pressed",
									"data-testid",
									"onClick"
								]);
							}), 128))])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)("div", { class: "grid items-end gap-3 min-[900px]:grid-cols-[minmax(0,1fr)_auto_auto]" }, [
								(0, vue_exports.createVNode)(Field_default, { label: "Name" }, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
										modelValue: (0, vue_exports.unref)(wf).name,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).name = $event,
										size: "s",
										maxlength: "40",
										"data-testid": "ticket-workflow-name"
									}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
									_: 1
								}),
								(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-1" }, [(0, vue_exports.createVNode)(Label_default, { class: "text-ink-muted" }, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" GILT FÜR ")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "flex flex-wrap gap-1.5" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_KINDS), (k) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("label", {
										key: k,
										class: "flex items-center gap-1.5 text-[13px]",
										title: ownerOf(k) ? `Gehört jetzt zu „${ownerOf(k).name}“; Anhaken verschiebt die Art hierher` : void 0
									}, [
										(0, vue_exports.createVNode)(Check_default, {
											checked: (0, vue_exports.unref)(wf).kinds.includes(k),
											"data-testid": `ticket-workflow-kind-${k}`,
											onChange: ($event) => toggleKind(k)
										}, null, 8, [
											"checked",
											"data-testid",
											"onChange"
										]),
										(0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_KIND_LABEL)[k]), 1),
										ownerOf(k) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
											key: 0,
											class: "text-ink-dim"
										}, " (" + (0, vue_exports.toDisplayString)(ownerOf(k).name) + ")", 1)) : (0, vue_exports.createCommentVNode)("", true)
									], 8, ["title"]);
								}), 128))])]),
								(0, vue_exports.createVNode)("label", { class: "flex items-center gap-2 text-[13px] text-ink-soft" }, [(0, vue_exports.createVNode)(Switch_default, {
									modelValue: (0, vue_exports.unref)(wf).strict,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).strict = $event,
									label: "Nur erlaubte Übergänge",
									"data-testid": "ticket-workflow-strict"
								}, null, 8, ["modelValue", "onUpdate:modelValue"]), (0, vue_exports.createTextVNode)(" Nur erlaubte Übergänge ")])
							]),
							(0, vue_exports.createVNode)("p", { class: "m-0 text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(wf).strict ? "Streng: Board, Liste und Schublade lassen nur die Übergänge unten zu. Regeln (z. B. „gemergt → Im Test“) dürfen weiter verschieben." : "Frei: jeder Stand lässt sich wählen. Die Übergänge erscheinen als Knöpfe in der Schublade, ihre Pflichten (Nachricht, zuweisen) gelten auch beim freien Wechsel.") + " Arten ohne eigenen Workflow nutzen „" + (0, vue_exports.toDisplayString)(cfg.value.workflows[0].name) + "“. ", 1)
						]),
						(0, vue_exports.createVNode)("div", { class: "overflow-x-auto border-t border-line" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", null, [
							(0, vue_exports.createVNode)("th", { class: TH$1 }, " ÜBERGANG (KNOPF) "),
							(0, vue_exports.createVNode)("th", { class: TH$1 }, " VON "),
							(0, vue_exports.createVNode)("th", { class: TH$1 }, " NACH "),
							(0, vue_exports.createVNode)("th", {
								class: TH$1,
								title: "Die Person bekommt eine Nachricht; ohne Text lässt sich nicht speichern"
							}, " NACHRICHT PFLICHT "),
							(0, vue_exports.createVNode)("th", { class: TH$1 }, " MIR ZUWEISEN "),
							(0, vue_exports.createVNode)("th", { class: TH$1 }, [(0, vue_exports.createVNode)("span", { class: "sr-only" }, "Aktionen")])
						])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(wf).transitions, (t, i) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
								key: t.id,
								"data-testid": "ticket-transition-row",
								"data-transition": t.id
							}, [
								(0, vue_exports.createVNode)("td", { class: [TD$1, "min-w-[170px]"] }, [(0, vue_exports.createVNode)(Input_default, {
									modelValue: t.name,
									"onUpdate:modelValue": ($event) => t.name = $event,
									size: "s",
									maxlength: "40",
									class: "w-full min-w-0",
									"aria-label": `Name des Übergangs ${i + 1}`,
									"data-testid": "ticket-transition-name"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"aria-label"
								])], 2),
								(0, vue_exports.createVNode)("td", { class: [TD$1, "min-w-[240px]"] }, [(0, vue_exports.createVNode)(Pick_default, {
									modelValue: t.from,
									"onUpdate:modelValue": ($event) => t.from = $event,
									options: (0, vue_exports.unref)(stageOpts).filter((o) => o.value !== t.to),
									label: `${t.name}: von`,
									add: "Stand",
									empty: "aus jedem Stand"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"options",
									"label"
								])], 2),
								(0, vue_exports.createVNode)("td", { class: TD$1 }, [(0, vue_exports.createVNode)(Input_default, {
									value: t.to,
									as: "select",
									size: "s",
									"aria-label": `${t.name}: nach`,
									"data-testid": "ticket-transition-to",
									onChange: ($event) => setTo(t, $event)
								}, {
									default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(stageOpts), (o) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: o.value,
											value: o.value
										}, (0, vue_exports.toDisplayString)(o.label), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, [
									"value",
									"aria-label",
									"onChange"
								])]),
								(0, vue_exports.createVNode)("td", { class: TD$1 }, [(0, vue_exports.createVNode)(Switch_default, {
									"model-value": t.comment || waitTarget(t),
									disabled: waitTarget(t),
									label: waitTarget(t) ? `${t.name}: Rückfrage braucht immer eine Nachricht` : `${t.name}: Nachricht an die Person Pflicht`,
									"onUpdate:modelValue": ($event) => t.comment = $event
								}, null, 8, [
									"model-value",
									"disabled",
									"label",
									"onUpdate:modelValue"
								])]),
								(0, vue_exports.createVNode)("td", { class: TD$1 }, [(0, vue_exports.createVNode)(Switch_default, {
									modelValue: t.assignMe,
									"onUpdate:modelValue": ($event) => t.assignMe = $event,
									label: `${t.name}: wer ihn auslöst, wird zuständig`
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"label"
								])]),
								(0, vue_exports.createVNode)("td", { class: TD$1 }, [(0, vue_exports.createVNode)("span", { class: "flex flex-nowrap items-center gap-0.5" }, [
									(0, vue_exports.createVNode)(Button_default, {
										size: "icon",
										variant: "ghost",
										disabled: i === 0,
										"aria-label": `${t.name} nach oben`,
										onClick: ($event) => moveT(i, -1)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-up" })]),
										_: 1
									}, 8, [
										"disabled",
										"aria-label",
										"onClick"
									]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "icon",
										variant: "ghost",
										disabled: i === (0, vue_exports.unref)(wf).transitions.length - 1,
										"aria-label": `${t.name} nach unten`,
										onClick: ($event) => moveT(i, 1)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })]),
										_: 1
									}, 8, [
										"disabled",
										"aria-label",
										"onClick"
									]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "icon",
										variant: "ghost",
										class: "text-danger-text",
										"aria-label": `${t.name} löschen`,
										"data-testid": "ticket-transition-delete",
										onClick: ($event) => (0, vue_exports.unref)(wf).transitions.splice(i, 1)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })]),
										_: 1
									}, 8, ["aria-label", "onClick"])
								])])
							], 8, ["data-transition"]);
						}), 128)), !(0, vue_exports.unref)(wf).transitions.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", { key: 0 }, [(0, vue_exports.createVNode)("td", {
							colspan: "6",
							class: "border-t border-line px-3 py-3 text-ink-dim"
						}, " Noch keine Übergänge" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(wf).strict ? ": im strengen Workflow lässt sich so nichts verschieben." : "."), 1)])) : (0, vue_exports.createCommentVNode)("", true)])])]),
						(0, vue_exports.createVNode)("div", { class: "border-t border-line px-5 py-3" }, [(0, vue_exports.createVNode)(Button_default, {
							size: "s",
							disabled: (0, vue_exports.unref)(wf).transitions.length >= (0, vue_exports.unref)(TICKET_LIMITS).transitions,
							"data-testid": "ticket-transition-add",
							onClick: addTransition
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Übergang ")]),
							_: 1
						}, 8, ["disabled"])]),
						(0, vue_exports.createVNode)("div", {
							class: "grid gap-4 border-t border-line px-5 py-4 min-[1100px]:grid-cols-2",
							"data-testid": "ticket-workflow-auto"
						}, [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2" }, [
							(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("RÜCKFRAGEN (AUTOMATIK)")]),
								_: 1
							}),
							!(0, vue_exports.unref)(hasWait) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
								key: 0,
								variant: "warn"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Kein Stand wartet auf die Person. Schalte bei einem Stand „Wartet auf Person“ an (z. B. „Rückfrage“), dann greifen diese Regeln. ")]),
								_: 1
							})) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2 text-[13px] text-ink-soft" }, [
								(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "Antwortet die Person"),
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(wf).replyFrom,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).replyFrom = $event,
									as: "select",
									size: "s",
									class: "w-auto",
									"aria-label": "Antwort der Person: aus welchem Stand",
									"data-testid": "ticket-workflow-reply-from"
								}, {
									default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_REPLY_FROM), (f) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: f,
											value: f
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_REPLY_FROM_LABEL)[f]), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"]),
								(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, ", wandert das Ticket nach"),
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(wf).replyTo,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).replyTo = $event,
									as: "select",
									size: "s",
									class: "w-auto",
									"aria-label": "Antwort der Person: nach Stand",
									"data-testid": "ticket-workflow-reply-to"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " (bleibt, wo es ist) "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(replyStages), (s) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: s.id,
											value: s.id
										}, (0, vue_exports.toDisplayString)(s.name), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"])
							]),
							(0, vue_exports.createVNode)("p", { class: "m-0 text-[12px] text-ink-dim" }, " Die Zuständigen bekommen die Antwort als Glocke; ist niemand zuständig, wer zuletzt geantwortet hat. ")
						]), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2" }, [
							(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("OHNE ANTWORT")]),
								_: 1
							}),
							(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2 text-[13px] text-ink-soft" }, [
								(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "Erinnerung an die Person nach"),
								(0, vue_exports.createVNode)(Input_default, {
									value: (0, vue_exports.unref)(wf).remindDays,
									type: "number",
									min: "0",
									max: "90",
									size: "s",
									class: "w-16",
									"aria-label": "Erinnerung nach Tagen",
									"data-testid": "ticket-workflow-remind",
									onInput: ($event) => setDays("remindDays", $event, 90)
								}, null, 8, ["value", "onInput"]),
								(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "Tagen, Hinweis an die Zuständigen nach der doppelten Zeit")
							]),
							!cfg.value.rules.reminder ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 text-[12px] text-warn-text"
							}, " Die Regel „Erinnerung“ rechts oben ist aus; ohne sie geht keine Erinnerung raus. ")) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2 text-[13px] text-ink-soft" }, [
								(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "Schließen nach"),
								(0, vue_exports.createVNode)(Input_default, {
									value: (0, vue_exports.unref)(wf).closeDays,
									type: "number",
									min: "0",
									max: "365",
									size: "s",
									class: "w-16",
									"aria-label": "Schließen nach Tagen (0 = nie)",
									"data-testid": "ticket-workflow-close-days",
									onInput: ($event) => setDays("closeDays", $event, 365)
								}, null, 8, ["value", "onInput"]),
								(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "Tagen (0 = nie) als"),
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(wf).closeTo,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(wf).closeTo = $event,
									as: "select",
									size: "s",
									class: "w-auto",
									"aria-label": "Schließen als Stand",
									"data-testid": "ticket-workflow-close-to"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " – "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(closedStages), (s) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: s.id,
											value: s.id
										}, (0, vue_exports.toDisplayString)(s.name), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"])
							]),
							(0, vue_exports.createVNode)("p", { class: "m-0 text-[12px] text-ink-dim" }, " Beim Schließen bekommt die Person genau eine Nachricht mit dem Hinweis, dass sie es neu einreichen kann. ")
						])]),
						(0, vue_exports.createVNode)("div", { class: "border-t border-line px-5 py-4" }, [(0, vue_exports.createVNode)(Label_default, { class: "mb-2 block" }, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" ÜBERSICHT: WAS GEHT VON WO WEG ")]),
							_: 1
						}), (0, vue_exports.createVNode)("ul", {
							class: "m-0 flex list-none flex-col gap-1.5 p-0",
							"data-testid": "ticket-workflow-overview"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(overview), (row) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
								key: row.stage.id,
								class: "grid grid-cols-[150px_minmax(0,1fr)] items-start gap-3 text-[13px]"
							}, [(0, vue_exports.createVNode)("span", null, [(0, vue_exports.createVNode)(Chip_default, {
								size: "s",
								variant: (0, vue_exports.unref)(stageVariant)(row.stage)
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(row.stage.name), 1)]),
								_: 2
							}, 1032, ["variant"])]), (0, vue_exports.createVNode)("span", { class: "flex flex-wrap gap-x-3 gap-y-1 text-ink-soft" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(row.out, (t) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: t.id }, [
									(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(t.name) + " ", 1),
									(0, vue_exports.createVNode)(Glyph_default, {
										name: "arrow-right",
										class: "text-ink-dim"
									}),
									(0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(stageName(t.to)), 1),
									t.comment || waitTarget(t) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Glyph_default, {
										key: 0,
										name: "message",
										class: "ml-1 text-ink-dim",
										title: "Nachricht an die Person Pflicht"
									})) : (0, vue_exports.createCommentVNode)("", true)
								]);
							}), 128)), !row.out.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 0,
								class: "text-ink-dim"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(wf).strict ? "nichts (Sackgasse)" : "keine Knöpfe, frei wählbar"), 1)) : (0, vue_exports.createCommentVNode)("", true)])]);
						}), 128))])]),
						cfg.value.workflows.length > 1 ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex flex-wrap items-center gap-2 border-t border-line px-5 py-3"
						}, [!(0, vue_exports.unref)(confirmDel) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
							key: 0,
							size: "s",
							variant: "danger",
							"data-testid": "ticket-workflow-delete",
							onClick: ($event) => confirmDel.value = true
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Workflow „" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(wf).name) + "“ löschen ", 1)]),
							_: 1
						}, 8, ["onClick"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [
							(0, vue_exports.createVNode)("span", { class: "text-[13px]" }, "Seine Arten nutzen danach „" + (0, vue_exports.toDisplayString)(cfg.value.workflows.find((w) => w.id !== (0, vue_exports.unref)(wf).id).name) + "“.", 1),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								onClick: ($event) => confirmDel.value = false
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
								_: 1
							}, 8, ["onClick"]),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "danger",
								onClick: removeWorkflow
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich löschen ")]),
								_: 1
							})
						], 64))])) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/components/ticket/config/Workflows.vue
var _sfc_setup$14 = Workflows_vue_vue_type_script_setup_true_lang_default.setup;
Workflows_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/config/Workflows.vue");
	return _sfc_setup$14 ? _sfc_setup$14(props, ctx) : void 0;
};
var Workflows_default = Object.assign(Workflows_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfigWorkflows" });
// app/components/ticket/config/Workflow.vue?vue&type=script&setup=true&lang.ts
var TH = "border-b border-line px-3 py-2 text-left font-mono text-[11px] font-normal tracking-[0.12em] whitespace-nowrap text-ink-dim";
var TD = "border-t border-line px-3 py-2 align-middle";
var Workflow_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Workflow",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({ data: {} }, {
		"modelValue": { required: true },
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		const props = __props;
		const cfg = (0, vue_exports.useModel)(__props, "modelValue");
		const CATEGORY = {
			open: "offen",
			active: "in Arbeit",
			closed: "geschlossen"
		};
		const fixedBase = (s) => WISH_STATUSES.includes(s.id);
		const builtIn = (s) => fixedBase(s) || s.id === "test";
		const inUse = (id) => cfg.value.workflows.filter((w) => w.transitions.some((t) => t.to === id || t.from.includes(id)) || w.replyTo === id || w.closeTo === id).length;
		const inStage = (id) => props.data.wishes.filter((w) => w.stage === id).length;
		const baseName = (b) => cfg.value.stages.find((s) => s.id === b)?.name ?? WISH_STATUS_LABEL[b];
		function move(i, dir) {
			const list = cfg.value.stages;
			const j = i + dir;
			if (j < 0 || j >= list.length) return;
			list.splice(j, 0, ...list.splice(i, 1));
		}
		function addStage() {
			const list = cfg.value.stages;
			if (list.length >= TICKET_LIMITS.stages) return;
			const at = list.findIndex((s) => ticketCategory(s.base) === "closed");
			list.splice(at < 0 ? list.length : at, 0, {
				id: newCfgId("s"),
				name: "Neuer Stand",
				base: "progress",
				wip: 0,
				on: true,
				wait: false
			});
		}
		const confirmDel = (0, vue_exports.ref)(null);
		function remove(id) {
			cfg.value.stages = cfg.value.stages.filter((s) => s.id !== id);
			for (const w of cfg.value.workflows) {
				w.transitions = w.transitions.filter((t) => t.to !== id).map((t) => ({
					...t,
					from: t.from.filter((f) => f !== id)
				}));
				if (w.replyTo === id) w.replyTo = "";
				if (w.closeTo === id) w.closeTo = "";
			}
			confirmDel.value = null;
		}
		const canWait = (s) => !fixedBase(s) && ticketCategory(s.base) !== "closed";
		function setWip(s, e) {
			const n = Math.round(Number(e.target.value));
			s.wip = Number.isFinite(n) ? Math.min(99, Math.max(0, n)) : 0;
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-col gap-4" }, _attrs))}><div class="grid items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "min-w-0" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`STÄNDE = BOARD-SPALTEN`);
											else return [(0, vue_exports.createTextVNode)("STÄNDE = BOARD-SPALTEN")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										disabled: cfg.value.stages.length >= (0, vue_exports.unref)(TICKET_LIMITS).stages,
										"data-testid": "ticket-stage-add",
										onClick: addStage
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) {
												_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "plus" }, null, _parent, _scopeId));
												_push(` Stand `);
											} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Stand ")];
										}),
										_: 1
									}, _parent, _scopeId));
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("STÄNDE = BOARD-SPALTEN")]),
									_: 1
								}), (0, vue_exports.createVNode)(Button_default, {
									size: "s",
									disabled: cfg.value.stages.length >= (0, vue_exports.unref)(TICKET_LIMITS).stages,
									"data-testid": "ticket-stage-add",
									onClick: addStage
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Stand ")]),
									_: 1
								}, 8, ["disabled"])];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-[13px]"${_scopeId}><thead${_scopeId}><tr${_scopeId}><th class="${(0, server_renderer_exports.ssrRenderClass)(TH)}"${_scopeId}> STAND </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH)}"${_scopeId}> PERSON SIEHT </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH)}" title="Wartet auf die einreichende Person (Rückfrage)"${_scopeId}> WARTET AUF PERSON </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH)}"${_scopeId}> WIP </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH)}"${_scopeId}> SPALTE </th><th class="${(0, server_renderer_exports.ssrRenderClass)(TH)}"${_scopeId}><span class="sr-only"${_scopeId}>Aktionen</span></th></tr></thead><tbody${_scopeId}><!--[-->`);
						ssrRenderList(cfg.value.stages, (s, i) => {
							_push(`<!--[--><tr data-testid="ticket-stage-row"${(0, server_renderer_exports.ssrRenderAttr)("data-stage", s.id)}${_scopeId}><td class="${(0, server_renderer_exports.ssrRenderClass)([TD, "min-w-[180px]"])}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: s.name,
								"onUpdate:modelValue": ($event) => s.name = $event,
								size: "s",
								maxlength: "32",
								class: "w-full min-w-0",
								"aria-label": `Name des Stands ${i + 1}`,
								"data-testid": "ticket-stage-name"
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: s.base,
								"onUpdate:modelValue": ($event) => s.base = $event,
								as: "select",
								size: "s",
								disabled: fixedBase(s),
								title: fixedBase(s) ? "Eingebauter Stand: Grundstand fest" : void 0,
								"aria-label": `${s.name}: Person sieht`,
								"data-testid": "ticket-stage-base"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<!--[-->`);
										ssrRenderList((0, vue_exports.unref)(WISH_STATUSES), (b) => {
											_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", b)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_STATUS_LABEL)[b])}</option>`);
										});
										_push(`<!--]-->`);
									} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_STATUSES), (b) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: b,
											value: b
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_STATUS_LABEL)[b]), 9, ["value"]);
									}), 128))];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`<div class="mt-0.5 text-[11px] whitespace-nowrap text-ink-dim"${_scopeId}> Ticket ist ${(0, server_renderer_exports.ssrInterpolate)(CATEGORY[(0, vue_exports.unref)(ticketCategory)(s.base)])}</div></td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Switch_default, {
								modelValue: s.wait,
								"onUpdate:modelValue": ($event) => s.wait = $event,
								disabled: !canWait(s),
								label: canWait(s) ? `${s.name}: wartet auf die Person` : `${s.name}: Grund- und geschlossene Stände warten nie`,
								"data-testid": `ticket-stage-wait-${s.id}`
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								value: s.wip,
								type: "number",
								min: "0",
								max: "99",
								size: "s",
								class: "w-16",
								title: "0 = keine Grenze",
								"aria-label": `${s.name}: WIP-Grenze (0 = keine)`,
								onInput: ($event) => setWip(s, $event)
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD)}"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Switch_default, {
								modelValue: s.on,
								"onUpdate:modelValue": ($event) => s.on = $event,
								label: `${s.name} als Spalte zeigen`
							}, null, _parent, _scopeId));
							_push(`</td><td class="${(0, server_renderer_exports.ssrRenderClass)(TD)}"${_scopeId}><span class="flex flex-nowrap items-center gap-0.5"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								disabled: i === 0,
								"aria-label": `${s.name} nach links`,
								onClick: ($event) => move(i, -1)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "chevron-up" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-up" })];
								}),
								_: 2
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								disabled: i === cfg.value.stages.length - 1,
								"aria-label": `${s.name} nach rechts`,
								onClick: ($event) => move(i, 1)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "chevron-down" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })];
								}),
								_: 2
							}, _parent, _scopeId));
							if (!builtIn(s)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								class: "text-danger-text",
								"aria-label": `${s.name} löschen`,
								"data-testid": "ticket-stage-delete",
								onClick: ($event) => confirmDel.value = s.id
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "trash" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })];
								}),
								_: 2
							}, _parent, _scopeId));
							else _push(`<span class="inline-block min-w-9"${_scopeId}></span>`);
							_push(`</span></td></tr>`);
							if ((0, vue_exports.unref)(confirmDel) === s.id) {
								_push(`<tr${_scopeId}><td colspan="6" class="border-t border-line px-3 py-2"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push(`<div class="flex flex-wrap items-center gap-2"${_scopeId}><span class="min-w-[200px] flex-1"${_scopeId}> Stand „${(0, server_renderer_exports.ssrInterpolate)(s.name)}“ löschen? ${(0, server_renderer_exports.ssrInterpolate)(inStage(s.id))} ${(0, server_renderer_exports.ssrInterpolate)(inStage(s.id) === 1 ? "Ticket steht" : "Tickets stehen")} darin und erscheinen danach unter „${(0, server_renderer_exports.ssrInterpolate)(baseName(s.base))}“.`);
											if (inUse(s.id)) _push(`<!--[--> Übergänge dorthin fallen weg.<!--]-->`);
											else _push(`<!---->`);
											_push(`</span>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
												size: "s",
												onClick: ($event) => confirmDel.value = null
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Abbrechen `);
													else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
												}),
												_: 2
											}, _parent, _scopeId));
											_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
												size: "s",
												variant: "danger",
												"data-testid": "ticket-stage-delete-confirm",
												onClick: ($event) => remove(s.id)
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Wirklich löschen `);
													else return [(0, vue_exports.createTextVNode)(" Wirklich löschen ")];
												}),
												_: 2
											}, _parent, _scopeId));
											_push(`</div>`);
										} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
											(0, vue_exports.createVNode)("span", { class: "min-w-[200px] flex-1" }, [(0, vue_exports.createTextVNode)(" Stand „" + (0, vue_exports.toDisplayString)(s.name) + "“ löschen? " + (0, vue_exports.toDisplayString)(inStage(s.id)) + " " + (0, vue_exports.toDisplayString)(inStage(s.id) === 1 ? "Ticket steht" : "Tickets stehen") + " darin und erscheinen danach unter „" + (0, vue_exports.toDisplayString)(baseName(s.base)) + "“.", 1), inUse(s.id) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" Übergänge dorthin fallen weg.")], 64)) : (0, vue_exports.createCommentVNode)("", true)]),
											(0, vue_exports.createVNode)(Button_default, {
												size: "s",
												onClick: ($event) => confirmDel.value = null
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
												_: 1
											}, 8, ["onClick"]),
											(0, vue_exports.createVNode)(Button_default, {
												size: "s",
												variant: "danger",
												"data-testid": "ticket-stage-delete-confirm",
												onClick: ($event) => remove(s.id)
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich löschen ")]),
												_: 1
											}, 8, ["onClick"])
										])];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`</td></tr>`);
							} else _push(`<!---->`);
							_push(`<!--]-->`);
						});
						_push(`<!--]--></tbody></table></div><div class="border-t border-line px-5 py-3"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` „Person sieht“ bündelt interne Stände: <b class="text-ink"${_scopeId}>Im Test</b> erscheint beim Mitglied weiter als „In Arbeit“, ein Wechsel dorthin schickt deshalb keine zusätzliche Nachricht. <b class="text-ink"${_scopeId}>Wartet auf Person</b>: dort sieht das Mitglied „Wartet auf deine Antwort“, der Wechsel braucht eine Nachricht (die Rückfrage) und Antworten schieben das Ticket weiter (Workflow unten). `);
								else return [
									(0, vue_exports.createTextVNode)(" „Person sieht“ bündelt interne Stände: "),
									(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Im Test"),
									(0, vue_exports.createTextVNode)(" erscheint beim Mitglied weiter als „In Arbeit“, ein Wechsel dorthin schickt deshalb keine zusätzliche Nachricht. "),
									(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Wartet auf Person"),
									(0, vue_exports.createTextVNode)(": dort sieht das Mitglied „Wartet auf deine Antwort“, der Wechsel braucht eine Nachricht (die Rückfrage) und Antworten schieben das Ticket weiter (Workflow unten). ")
								];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</div>`);
					} else return [
						(0, vue_exports.createVNode)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("STÄNDE = BOARD-SPALTEN")]),
								_: 1
							}), (0, vue_exports.createVNode)(Button_default, {
								size: "s",
								disabled: cfg.value.stages.length >= (0, vue_exports.unref)(TICKET_LIMITS).stages,
								"data-testid": "ticket-stage-add",
								onClick: addStage
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Stand ")]),
								_: 1
							}, 8, ["disabled"])]),
							_: 1
						}),
						(0, vue_exports.createVNode)("div", { class: "overflow-x-auto" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", null, [
							(0, vue_exports.createVNode)("th", { class: TH }, " STAND "),
							(0, vue_exports.createVNode)("th", { class: TH }, " PERSON SIEHT "),
							(0, vue_exports.createVNode)("th", {
								class: TH,
								title: "Wartet auf die einreichende Person (Rückfrage)"
							}, " WARTET AUF PERSON "),
							(0, vue_exports.createVNode)("th", { class: TH }, " WIP "),
							(0, vue_exports.createVNode)("th", { class: TH }, " SPALTE "),
							(0, vue_exports.createVNode)("th", { class: TH }, [(0, vue_exports.createVNode)("span", { class: "sr-only" }, "Aktionen")])
						])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(cfg.value.stages, (s, i) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: s.id }, [(0, vue_exports.createVNode)("tr", {
								"data-testid": "ticket-stage-row",
								"data-stage": s.id
							}, [
								(0, vue_exports.createVNode)("td", { class: [TD, "min-w-[180px]"] }, [(0, vue_exports.createVNode)(Input_default, {
									modelValue: s.name,
									"onUpdate:modelValue": ($event) => s.name = $event,
									size: "s",
									maxlength: "32",
									class: "w-full min-w-0",
									"aria-label": `Name des Stands ${i + 1}`,
									"data-testid": "ticket-stage-name"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"aria-label"
								])], 2),
								(0, vue_exports.createVNode)("td", { class: TD }, [(0, vue_exports.createVNode)(Input_default, {
									modelValue: s.base,
									"onUpdate:modelValue": ($event) => s.base = $event,
									as: "select",
									size: "s",
									disabled: fixedBase(s),
									title: fixedBase(s) ? "Eingebauter Stand: Grundstand fest" : void 0,
									"aria-label": `${s.name}: Person sieht`,
									"data-testid": "ticket-stage-base"
								}, {
									default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_STATUSES), (b) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: b,
											value: b
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_STATUS_LABEL)[b]), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"disabled",
									"title",
									"aria-label"
								]), (0, vue_exports.createVNode)("div", { class: "mt-0.5 text-[11px] whitespace-nowrap text-ink-dim" }, " Ticket ist " + (0, vue_exports.toDisplayString)(CATEGORY[(0, vue_exports.unref)(ticketCategory)(s.base)]), 1)]),
								(0, vue_exports.createVNode)("td", { class: TD }, [(0, vue_exports.createVNode)(Switch_default, {
									modelValue: s.wait,
									"onUpdate:modelValue": ($event) => s.wait = $event,
									disabled: !canWait(s),
									label: canWait(s) ? `${s.name}: wartet auf die Person` : `${s.name}: Grund- und geschlossene Stände warten nie`,
									"data-testid": `ticket-stage-wait-${s.id}`
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"disabled",
									"label",
									"data-testid"
								])]),
								(0, vue_exports.createVNode)("td", { class: TD }, [(0, vue_exports.createVNode)(Input_default, {
									value: s.wip,
									type: "number",
									min: "0",
									max: "99",
									size: "s",
									class: "w-16",
									title: "0 = keine Grenze",
									"aria-label": `${s.name}: WIP-Grenze (0 = keine)`,
									onInput: ($event) => setWip(s, $event)
								}, null, 8, [
									"value",
									"aria-label",
									"onInput"
								])]),
								(0, vue_exports.createVNode)("td", { class: TD }, [(0, vue_exports.createVNode)(Switch_default, {
									modelValue: s.on,
									"onUpdate:modelValue": ($event) => s.on = $event,
									label: `${s.name} als Spalte zeigen`
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"label"
								])]),
								(0, vue_exports.createVNode)("td", { class: TD }, [(0, vue_exports.createVNode)("span", { class: "flex flex-nowrap items-center gap-0.5" }, [
									(0, vue_exports.createVNode)(Button_default, {
										size: "icon",
										variant: "ghost",
										disabled: i === 0,
										"aria-label": `${s.name} nach links`,
										onClick: ($event) => move(i, -1)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-up" })]),
										_: 1
									}, 8, [
										"disabled",
										"aria-label",
										"onClick"
									]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "icon",
										variant: "ghost",
										disabled: i === cfg.value.stages.length - 1,
										"aria-label": `${s.name} nach rechts`,
										onClick: ($event) => move(i, 1)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })]),
										_: 1
									}, 8, [
										"disabled",
										"aria-label",
										"onClick"
									]),
									!builtIn(s) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 0,
										size: "icon",
										variant: "ghost",
										class: "text-danger-text",
										"aria-label": `${s.name} löschen`,
										"data-testid": "ticket-stage-delete",
										onClick: ($event) => confirmDel.value = s.id
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })]),
										_: 1
									}, 8, ["aria-label", "onClick"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 1,
										class: "inline-block min-w-9"
									}))
								])])
							], 8, ["data-stage"]), (0, vue_exports.unref)(confirmDel) === s.id ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", { key: 0 }, [(0, vue_exports.createVNode)("td", {
								colspan: "6",
								class: "border-t border-line px-3 py-2"
							}, [(0, vue_exports.createVNode)(Notice_default, { variant: "warn" }, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
									(0, vue_exports.createVNode)("span", { class: "min-w-[200px] flex-1" }, [(0, vue_exports.createTextVNode)(" Stand „" + (0, vue_exports.toDisplayString)(s.name) + "“ löschen? " + (0, vue_exports.toDisplayString)(inStage(s.id)) + " " + (0, vue_exports.toDisplayString)(inStage(s.id) === 1 ? "Ticket steht" : "Tickets stehen") + " darin und erscheinen danach unter „" + (0, vue_exports.toDisplayString)(baseName(s.base)) + "“.", 1), inUse(s.id) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" Übergänge dorthin fallen weg.")], 64)) : (0, vue_exports.createCommentVNode)("", true)]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										onClick: ($event) => confirmDel.value = null
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
										_: 1
									}, 8, ["onClick"]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										variant: "danger",
										"data-testid": "ticket-stage-delete-confirm",
										onClick: ($event) => remove(s.id)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich löschen ")]),
										_: 1
									}, 8, ["onClick"])
								])]),
								_: 2
							}, 1024)])])) : (0, vue_exports.createCommentVNode)("", true)], 64);
						}), 128))])])]),
						(0, vue_exports.createVNode)("div", { class: "border-t border-line px-5 py-3" }, [(0, vue_exports.createVNode)(Notice_default, null, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createTextVNode)(" „Person sieht“ bündelt interne Stände: "),
								(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Im Test"),
								(0, vue_exports.createTextVNode)(" erscheint beim Mitglied weiter als „In Arbeit“, ein Wechsel dorthin schickt deshalb keine zusätzliche Nachricht. "),
								(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Wartet auf Person"),
								(0, vue_exports.createTextVNode)(": dort sieht das Mitglied „Wartet auf deine Antwort“, der Wechsel braucht eine Nachricht (die Rückfrage) und Antworten schieben das Ticket weiter (Workflow unten). ")
							]),
							_: 1
						})])
					];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "ticket-rules" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`REGELN (AUTOMATIK)`);
										else return [(0, vue_exports.createTextVNode)("REGELN (AUTOMATIK)")];
									}),
									_: 1
								}, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("REGELN (AUTOMATIK)")]),
									_: 1
								})];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(TICKET_RULES), (r) => {
							_push(`<div class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 border-t border-line px-5 py-3 first:border-t-0"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Switch_default, {
								modelValue: cfg.value.rules[r],
								"onUpdate:modelValue": ($event) => cfg.value.rules[r] = $event,
								label: `Regel: ${(0, vue_exports.unref)(TICKET_RULE_TEXT)[r].when}`,
								"data-testid": `ticket-rule-${r}`
							}, null, _parent, _scopeId));
							_push(`<div class="text-[13px] leading-[1.45] text-ink-soft"${_scopeId}><span class="text-ink-dim"${_scopeId}>Wenn</span> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_RULE_TEXT)[r].when)}<br${_scopeId}><span class="text-ink-dim"${_scopeId}>dann</span> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_RULE_TEXT)[r].then)}</div></div>`);
						});
						_push(`<!--]--></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("REGELN (AUTOMATIK)")]),
							_: 1
						})]),
						_: 1
					}), (0, vue_exports.createVNode)("div", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(TICKET_RULES), (r) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: r,
							class: "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 border-t border-line px-5 py-3 first:border-t-0"
						}, [(0, vue_exports.createVNode)(Switch_default, {
							modelValue: cfg.value.rules[r],
							"onUpdate:modelValue": ($event) => cfg.value.rules[r] = $event,
							label: `Regel: ${(0, vue_exports.unref)(TICKET_RULE_TEXT)[r].when}`,
							"data-testid": `ticket-rule-${r}`
						}, null, 8, [
							"modelValue",
							"onUpdate:modelValue",
							"label",
							"data-testid"
						]), (0, vue_exports.createVNode)("div", { class: "text-[13px] leading-[1.45] text-ink-soft" }, [
							(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "Wenn"),
							(0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_RULE_TEXT)[r].when), 1),
							(0, vue_exports.createVNode)("br"),
							(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "dann"),
							(0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_RULE_TEXT)[r].then), 1)
						])]);
					}), 128))])];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Workflows_default, {
				modelValue: cfg.value,
				"onUpdate:modelValue": ($event) => cfg.value = $event
			}, null, _parent));
			_push(`</div>`);
		};
	}
});
// app/components/ticket/config/Workflow.vue
var _sfc_setup$13 = Workflow_vue_vue_type_script_setup_true_lang_default.setup;
Workflow_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/config/Workflow.vue");
	return _sfc_setup$13 ? _sfc_setup$13(props, ctx) : void 0;
};
var Workflow_default = Object.assign(Workflow_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfigWorkflow" });
// app/components/ticket/config/Templates.vue?vue&type=script&setup=true&lang.ts
var Templates_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Templates",
	__ssrInlineRender: true,
	props: {
		"modelValue": { required: true },
		"modelModifiers": {}
	},
	emits: ["update:modelValue"],
	setup(__props) {
		const cfg = (0, vue_exports.useModel)(__props, "modelValue");
		function addCanned() {
			if (cfg.value.canned.length < TICKET_LIMITS.canned) cfg.value.canned.push({
				id: newCfgId("a"),
				name: "",
				text: ""
			});
		}
		const confirmDel = (0, vue_exports.ref)(null);
		function remove(id) {
			cfg.value.canned = cfg.value.canned.filter((c) => c.id !== id);
			confirmDel.value = null;
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "grid items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "ticket-templates" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`BESCHREIBUNGS-VORLAGE JE ART`);
										else return [(0, vue_exports.createTextVNode)("BESCHREIBUNGS-VORLAGE JE ART")];
									}),
									_: 1
								}, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("BESCHREIBUNGS-VORLAGE JE ART")]),
									_: 1
								})];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-3.5 px-5 py-4"${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(WISH_KINDS), (k) => {
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { key: k }, {
								label: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`<span${_scopeId}><span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishKeyClass)(k), "font-mono text-[12px]"])}"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_KIND_PREFIX)[k])}</span> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_KIND_LABEL)[k])}: vorausgefüllt im Formular</span>`);
									else return [(0, vue_exports.createVNode)("span", null, [(0, vue_exports.createVNode)("span", { class: ["font-mono text-[12px]", (0, vue_exports.unref)(wishKeyClass)(k)] }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_KIND_PREFIX)[k]), 3), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_KIND_LABEL)[k]) + ": vorausgefüllt im Formular", 1)])];
								}),
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										modelValue: cfg.value.templates[k],
										"onUpdate:modelValue": ($event) => cfg.value.templates[k] = $event,
										as: "textarea",
										rows: "4",
										maxlength: (0, vue_exports.unref)(TICKET_LIMITS).text,
										placeholder: "keine Vorlage",
										"data-testid": `ticket-template-${k}`
									}, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										modelValue: cfg.value.templates[k],
										"onUpdate:modelValue": ($event) => cfg.value.templates[k] = $event,
										as: "textarea",
										rows: "4",
										maxlength: (0, vue_exports.unref)(TICKET_LIMITS).text,
										placeholder: "keine Vorlage",
										"data-testid": `ticket-template-${k}`
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"maxlength",
										"data-testid"
									])];
								}),
								_: 2
							}, _parent, _scopeId));
						});
						_push(`<!--]--></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("BESCHREIBUNGS-VORLAGE JE ART")]),
							_: 1
						})]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3.5 px-5 py-4" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_KINDS), (k) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Field_default, { key: k }, {
							label: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("span", null, [(0, vue_exports.createVNode)("span", { class: ["font-mono text-[12px]", (0, vue_exports.unref)(wishKeyClass)(k)] }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_KIND_PREFIX)[k]), 3), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_KIND_LABEL)[k]) + ": vorausgefüllt im Formular", 1)])]),
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
								modelValue: cfg.value.templates[k],
								"onUpdate:modelValue": ($event) => cfg.value.templates[k] = $event,
								as: "textarea",
								rows: "4",
								maxlength: (0, vue_exports.unref)(TICKET_LIMITS).text,
								placeholder: "keine Vorlage",
								"data-testid": `ticket-template-${k}`
							}, null, 8, [
								"modelValue",
								"onUpdate:modelValue",
								"maxlength",
								"data-testid"
							])]),
							_: 2
						}, 1024);
					}), 128))])];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "ticket-canned" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`SCHNELLANTWORTEN (${(0, server_renderer_exports.ssrInterpolate)(cfg.value.canned.length)})`);
											else return [(0, vue_exports.createTextVNode)("SCHNELLANTWORTEN (" + (0, vue_exports.toDisplayString)(cfg.value.canned.length) + ")", 1)];
										}),
										_: 1
									}, _parent, _scopeId));
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										disabled: cfg.value.canned.length >= (0, vue_exports.unref)(TICKET_LIMITS).canned,
										"data-testid": "ticket-canned-add",
										onClick: addCanned
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) {
												_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "plus" }, null, _parent, _scopeId));
												_push(` Antwort `);
											} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Antwort ")];
										}),
										_: 1
									}, _parent, _scopeId));
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SCHNELLANTWORTEN (" + (0, vue_exports.toDisplayString)(cfg.value.canned.length) + ")", 1)]),
									_: 1
								}), (0, vue_exports.createVNode)(Button_default, {
									size: "s",
									disabled: cfg.value.canned.length >= (0, vue_exports.unref)(TICKET_LIMITS).canned,
									"data-testid": "ticket-canned-add",
									onClick: addCanned
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Antwort ")]),
									_: 1
								}, 8, ["disabled"])];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-2.5 px-5 py-4"${_scopeId}><!--[-->`);
						ssrRenderList(cfg.value.canned, (c) => {
							_push(`<div class="flex flex-col gap-1.5 rounded-sm border border-line bg-surface-100 p-2.5" data-testid="ticket-canned-row"${_scopeId}><div class="flex items-center gap-2"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: c.name,
								"onUpdate:modelValue": ($event) => c.name = $event,
								size: "s",
								maxlength: (0, vue_exports.unref)(TICKET_LIMITS).name,
								placeholder: "Name, z. B. Mehr Infos",
								class: "min-w-0 flex-1 font-semibold",
								"aria-label": "Name der Schnellantwort"
							}, null, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "icon",
								variant: "ghost",
								class: "text-danger-text",
								"aria-label": `${c.name || "Schnellantwort"} löschen`,
								onClick: ($event) => confirmDel.value = c.id
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "trash" }, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`</div>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: c.text,
								"onUpdate:modelValue": ($event) => c.text = $event,
								as: "textarea",
								rows: "2",
								maxlength: (0, vue_exports.unref)(TICKET_LIMITS).text,
								placeholder: "Text an die Person",
								"aria-label": `Text der Schnellantwort ${c.name}`
							}, null, _parent, _scopeId));
							if ((0, vue_exports.unref)(confirmDel) === c.id) {
								_push(`<div class="flex flex-wrap items-center gap-2 text-[13px] text-warn-text"${_scopeId}><span class="flex-1"${_scopeId}>„${(0, server_renderer_exports.ssrInterpolate)(c.name)}“ löschen?</span>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									onClick: ($event) => confirmDel.value = null
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Abbrechen `);
										else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
									}),
									_: 2
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									variant: "danger",
									onClick: ($event) => remove(c.id)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Wirklich löschen `);
										else return [(0, vue_exports.createTextVNode)(" Wirklich löschen ")];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`</div>`);
							} else _push(`<!---->`);
							_push(`</div>`);
						});
						_push(`<!--]-->`);
						if (!cfg.value.canned.length) _push(`<p class="m-0 text-[13px] text-ink-dim"${_scopeId}> Noch keine Schnellantworten. </p>`);
						else _push(`<!---->`);
						_push(`<p class="m-0 text-[12px] text-ink-dim"${_scopeId}> In der Schublade über „Schnellantwort“ am Kommentarfeld einfügbar. </p></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SCHNELLANTWORTEN (" + (0, vue_exports.toDisplayString)(cfg.value.canned.length) + ")", 1)]),
							_: 1
						}), (0, vue_exports.createVNode)(Button_default, {
							size: "s",
							disabled: cfg.value.canned.length >= (0, vue_exports.unref)(TICKET_LIMITS).canned,
							"data-testid": "ticket-canned-add",
							onClick: addCanned
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "plus" }), (0, vue_exports.createTextVNode)(" Antwort ")]),
							_: 1
						}, 8, ["disabled"])]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2.5 px-5 py-4" }, [
						((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(cfg.value.canned, (c) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: c.id,
								class: "flex flex-col gap-1.5 rounded-sm border border-line bg-surface-100 p-2.5",
								"data-testid": "ticket-canned-row"
							}, [
								(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2" }, [(0, vue_exports.createVNode)(Input_default, {
									modelValue: c.name,
									"onUpdate:modelValue": ($event) => c.name = $event,
									size: "s",
									maxlength: (0, vue_exports.unref)(TICKET_LIMITS).name,
									placeholder: "Name, z. B. Mehr Infos",
									class: "min-w-0 flex-1 font-semibold",
									"aria-label": "Name der Schnellantwort"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"maxlength"
								]), (0, vue_exports.createVNode)(Button_default, {
									size: "icon",
									variant: "ghost",
									class: "text-danger-text",
									"aria-label": `${c.name || "Schnellantwort"} löschen`,
									onClick: ($event) => confirmDel.value = c.id
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })]),
									_: 1
								}, 8, ["aria-label", "onClick"])]),
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: c.text,
									"onUpdate:modelValue": ($event) => c.text = $event,
									as: "textarea",
									rows: "2",
									maxlength: (0, vue_exports.unref)(TICKET_LIMITS).text,
									placeholder: "Text an die Person",
									"aria-label": `Text der Schnellantwort ${c.name}`
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"maxlength",
									"aria-label"
								]),
								(0, vue_exports.unref)(confirmDel) === c.id ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
									key: 0,
									class: "flex flex-wrap items-center gap-2 text-[13px] text-warn-text"
								}, [
									(0, vue_exports.createVNode)("span", { class: "flex-1" }, "„" + (0, vue_exports.toDisplayString)(c.name) + "“ löschen?", 1),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										onClick: ($event) => confirmDel.value = null
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
										_: 1
									}, 8, ["onClick"]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										variant: "danger",
										onClick: ($event) => remove(c.id)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich löschen ")]),
										_: 1
									}, 8, ["onClick"])
								])) : (0, vue_exports.createCommentVNode)("", true)
							]);
						}), 128)),
						!cfg.value.canned.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 0,
							class: "m-0 text-[13px] text-ink-dim"
						}, " Noch keine Schnellantworten. ")) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)("p", { class: "m-0 text-[12px] text-ink-dim" }, " In der Schublade über „Schnellantwort“ am Kommentarfeld einfügbar. ")
					])];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
		};
	}
});
// app/components/ticket/config/Templates.vue
var _sfc_setup$12 = Templates_vue_vue_type_script_setup_true_lang_default.setup;
Templates_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/config/Templates.vue");
	return _sfc_setup$12 ? _sfc_setup$12(props, ctx) : void 0;
};
var Templates_default = Object.assign(Templates_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfigTemplates" });
// app/components/ticket/Config.vue?vue&type=script&setup=true&lang.ts
var Config_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Config",
	__ssrInlineRender: true,
	props: {
		data: {},
		myId: {}
	},
	emits: ["saved"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = useToast();
		const TABS = [
			{
				key: "fields",
				label: "Felder"
			},
			{
				key: "presets",
				label: "Presets"
			},
			{
				key: "components",
				label: "Komponenten & Labels"
			},
			{
				key: "workflow",
				label: "Workflow & Regeln"
			},
			{
				key: "templates",
				label: "Vorlagen & Antworten"
			}
		];
		const tab = (0, vue_exports.ref)("fields");
		const clone = (c) => JSON.parse(JSON.stringify(c));
		const base = (0, vue_exports.ref)(clone(props.data.config));
		const cfg = (0, vue_exports.ref)(clone(props.data.config));
		function canon(v) {
			if (Array.isArray(v)) return v.map(canon);
			if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]));
			return v;
		}
		const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
		/** Zahl der Änderungen: je Eintrag neu, weg oder geändert, dazu eine geänderte Reihenfolge je Liste */
		function countChanges(now, was) {
			let n = 0;
			const list = (a, b) => {
				const old = new Map(b.map((x) => [x.id, x]));
				for (const x of a) {
					const y = old.get(x.id);
					if (!y || !same(x, y)) n++;
				}
				n += b.filter((y) => !a.some((x) => x.id === y.id)).length;
				if (a.filter((x) => old.has(x.id)).map((x) => x.id).join() !== b.filter((y) => a.some((x) => x.id === y.id)).map((y) => y.id).join()) n++;
			};
			list(now.fields, was.fields);
			list(now.stages, was.stages);
			list(now.workflows, was.workflows);
			list(now.components, was.components);
			list(now.presets, was.presets);
			list(now.canned, was.canned);
			for (const k of TICKET_SYS_FIELDS) if (!same(now.sys[k], was.sys[k])) n++;
			for (const k of TICKET_RULES) if (now.rules[k] !== was.rules[k]) n++;
			for (const k of WISH_KINDS) if (now.templates[k] !== was.templates[k]) n++;
			n += now.labels.filter((l) => !was.labels.includes(l)).length + was.labels.filter((l) => !now.labels.includes(l)).length;
			return n;
		}
		const changes = (0, vue_exports.computed)(() => countChanges(cfg.value, base.value));
		const dirty = (0, vue_exports.computed)(() => changes.value > 0);
		const errors = (0, vue_exports.computed)(() => {
			const c = cfg.value;
			const out = ticketConfigErrors(c);
			if (c.fields.some((f) => !f.name.trim())) out.push("Ein Feld hat keinen Namen.");
			if (c.stages.some((s) => !s.name.trim())) out.push("Ein Stand hat keinen Namen.");
			for (const w of c.workflows) if (!w.name.trim()) out.push("Ein Workflow hat keinen Namen.");
			else if (w.transitions.some((t) => !t.name.trim())) out.push(`Workflow „${w.name}“: ein Übergang ohne Namen.`);
			if (c.components.some((x) => !x.name.trim())) out.push("Eine Komponente hat keinen Namen.");
			for (const p of c.presets) if (!p.name.trim()) out.push("Ein Preset hat keinen Namen.");
			else if (p.items.some((i) => !i.t.trim())) out.push(`Preset „${p.name}“: ein Punkt ohne Text.`);
			if (c.canned.some((x) => !x.name.trim() || !x.text.trim())) out.push("Eine Schnellantwort hat keinen Namen oder Text.");
			return out;
		});
		(0, vue_exports.watch)(() => props.data.config, (c) => {
			if (dirty.value) return;
			base.value = clone(c);
			cfg.value = clone(c);
		});
		function discard() {
			cfg.value = clone(base.value);
		}
		const busy = (0, vue_exports.ref)(false);
		async function save() {
			if (errors.value.length || busy.value) return;
			busy.value = true;
			try {
				const r = await $fetch$1("/api/admin/tickets/config", {
					method: "PUT",
					body: cfg.value
				});
				base.value = clone(r);
				cfg.value = clone(r);
				toast.add({
					title: "Konfiguration gespeichert. Board, Schublade und Formular nutzen sie ab jetzt.",
					color: "success"
				});
				emit("saved");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				busy.value = false;
			}
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col gap-4",
				"data-testid": "ticket-config"
			}, _attrs))}><div class="flex flex-wrap items-center gap-x-3 gap-y-2"><div class="inline-flex flex-wrap overflow-hidden rounded-sm border border-line-control" role="group" aria-label="Bereich der Konfiguration"><!--[-->`);
			ssrRenderList(TABS, (t) => {
				_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(tab) === t.key ? "bg-surface-300 text-ink" : "text-ink-muted hover:text-ink", "min-h-9 cursor-pointer px-3 text-[13px] font-semibold"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(tab) === t.key)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `ticket-config-tab-${t.key}`)}>${(0, server_renderer_exports.ssrInterpolate)(t.label)}</button>`);
			});
			_push(`<!--]--></div><span class="text-[12px] text-ink-dim">Nach dem Speichern gilt es sofort für Board, Schublade und das Formular „Feedback &amp; Wünsche“.</span></div>`);
			if ((0, vue_exports.unref)(tab) === "fields") _push((0, server_renderer_exports.ssrRenderComponent)(Fields_default, {
				modelValue: (0, vue_exports.unref)(cfg),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(cfg) ? cfg.value = $event : null,
				data: __props.data
			}, null, _parent));
			else if ((0, vue_exports.unref)(tab) === "presets") _push((0, server_renderer_exports.ssrRenderComponent)(Presets_default, {
				modelValue: (0, vue_exports.unref)(cfg),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(cfg) ? cfg.value = $event : null,
				data: __props.data
			}, null, _parent));
			else if ((0, vue_exports.unref)(tab) === "components") _push((0, server_renderer_exports.ssrRenderComponent)(Components_default, {
				modelValue: (0, vue_exports.unref)(cfg),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(cfg) ? cfg.value = $event : null,
				data: __props.data
			}, null, _parent));
			else if ((0, vue_exports.unref)(tab) === "workflow") _push((0, server_renderer_exports.ssrRenderComponent)(Workflow_default, {
				modelValue: (0, vue_exports.unref)(cfg),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(cfg) ? cfg.value = $event : null,
				data: __props.data
			}, null, _parent));
			else _push((0, server_renderer_exports.ssrRenderComponent)(Templates_default, {
				modelValue: (0, vue_exports.unref)(cfg),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(cfg) ? cfg.value = $event : null
			}, null, _parent));
			if ((0, vue_exports.unref)(dirty)) {
				_push(`<div class="sticky bottom-0 z-20 flex flex-col gap-2 rounded-md border border-accent bg-surface-100 px-4 py-3" data-testid="ticket-config-bar">`);
				if ((0, vue_exports.unref)(errors).length) {
					_push(`<ul class="m-0 flex list-none flex-col gap-0.5 p-0 text-[13px] text-warn-text" data-testid="ticket-config-errors"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(errors), (e) => {
						_push(`<li>${(0, server_renderer_exports.ssrInterpolate)(e)}</li>`);
					});
					_push(`<!--]--></ul>`);
				} else _push(`<!---->`);
				_push(`<div class="flex flex-wrap items-center gap-2"><span class="flex-1 text-[13px] font-semibold" data-testid="ticket-config-changes">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(changes))} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(changes) === 1 ? "ungespeicherte Änderung" : "ungespeicherte Änderungen")}</span>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					disabled: (0, vue_exports.unref)(busy),
					"data-testid": "ticket-config-discard",
					onClick: discard
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Verwerfen `);
						else return [(0, vue_exports.createTextVNode)(" Verwerfen ")];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					variant: "primary",
					disabled: (0, vue_exports.unref)(busy) || (0, vue_exports.unref)(errors).length > 0,
					"data-testid": "ticket-config-save",
					onClick: save
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(busy) ? "Speichert …" : "Speichern")}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy) ? "Speichert …" : "Speichern"), 1)];
					}),
					_: 1
				}, _parent));
				_push(`</div></div>`);
			} else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/ticket/Config.vue
var _sfc_setup$11 = Config_vue_vue_type_script_setup_true_lang_default.setup;
Config_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/Config.vue");
	return _sfc_setup$11 ? _sfc_setup$11(props, ctx) : void 0;
};
var Config_default = Object.assign(Config_vue_vue_type_script_setup_true_lang_default, { __name: "TicketConfig" });
// app/components/ticket/drawer/Checklist.vue?vue&type=script&setup=true&lang.ts
var Checklist_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Checklist",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({ data: {} }, {
		"draft": { required: true },
		"draftModifiers": {}
	}),
	emits: ["update:draft"],
	setup(__props) {
		const draft = (0, vue_exports.useModel)(__props, "draft");
		const props = __props;
		useToast();
		const items = (0, vue_exports.computed)(() => draft.value.checklist);
		const done = (0, vue_exports.computed)(() => items.value.filter((x) => x.d).length);
		const openReq = (0, vue_exports.computed)(() => items.value.filter((x) => x.req && !x.d).length);
		const sources = (0, vue_exports.computed)(() => [...new Set(items.value.map((x) => x.preset).filter(Boolean))]);
		const fitting = (0, vue_exports.computed)(() => presetsFor(props.data.config, draft.value.kind, draft.value.component));
		const others = (0, vue_exports.computed)(() => props.data.config.presets.filter((p) => !fitting.value.includes(p)));
		const text = (0, vue_exports.ref)("");
		function add() {
			const t = text.value.trim().slice(0, 200);
			text.value = "";
			if (!t) return;
			draft.value.checklist = [...items.value, {
				id: newCheckId(),
				t,
				d: false,
				req: false,
				after: false,
				link: "",
				preset: ""
			}];
		}
		function toggle(id) {
			draft.value.checklist = items.value.map((x) => x.id === id ? {
				...x,
				d: !x.d
			} : x);
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<section${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col gap-2",
				"data-testid": "ticket-checklist"
			}, _attrs))}><div class="flex flex-wrap items-center gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`CHECKLISTE`);
					else return [(0, vue_exports.createTextVNode)("CHECKLISTE")];
				}),
				_: 1
			}, _parent));
			_push(`<!--[-->`);
			ssrRenderList((0, vue_exports.unref)(sources), (s) => {
				_push(`<span class="font-mono text-[11px] text-ink-dim">· ${(0, server_renderer_exports.ssrInterpolate)(s)}</span>`);
			});
			_push(`<!--]--><span class="flex-1"></span>`);
			if ((0, vue_exports.unref)(openReq)) _push(`<span class="text-[11px] text-gold-text" data-testid="ticket-checklist-required">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(openReq))} Pflicht offen</span>`);
			else _push(`<!---->`);
			if ((0, vue_exports.unref)(items).length) _push(`<span class="font-mono text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(done))}/${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(items).length)}</span>`);
			else _push(`<!---->`);
			_push(`</div>`);
			if ((0, vue_exports.unref)(items).length) _push((0, server_renderer_exports.ssrRenderComponent)(Progress_default, { percent: Math.round((0, vue_exports.unref)(done) / (0, vue_exports.unref)(items).length * 100) }, null, _parent));
			else _push(`<!---->`);
			if ((0, vue_exports.unref)(items).length) {
				_push(`<ul class="m-0 flex list-none flex-col gap-1 p-0"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(items), (x) => {
					_push(`<li class="flex items-center gap-2 rounded-sm border border-line bg-bg px-2.5 py-1.5 text-[13px]" data-testid="ticket-check-item">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Check_default, {
						class: "size-4",
						checked: x.d,
						"aria-label": x.t,
						onChange: ($event) => toggle(x.id)
					}, null, _parent));
					_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([x.d && "text-ink-dim line-through", "min-w-0 flex-1"])}">${(0, server_renderer_exports.ssrInterpolate)(x.t)}</span>`);
					if (x.req) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: "gold"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` PFLICHT `);
							else return [(0, vue_exports.createTextVNode)(" PFLICHT ")];
						}),
						_: 2
					}, _parent));
					else _push(`<!---->`);
					if (x.after) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: "dim"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` NACH DEPLOY `);
							else return [(0, vue_exports.createTextVNode)(" NACH DEPLOY ")];
						}),
						_: 2
					}, _parent));
					else _push(`<!---->`);
					if (x.link) _push(ssrRenderNuxtLink(NuxtLink, {
						to: x.link,
						target: "_blank",
						class: "font-mono text-[11px] text-accent-text",
						title: `öffnet ${x.link}`
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`↗ ${(0, server_renderer_exports.ssrInterpolate)(x.link.replace(/^\/entwickler\/?/, "") || "Entwickler")}`);
							else return [(0, vue_exports.createTextVNode)("↗ " + (0, vue_exports.toDisplayString)(x.link.replace(/^\/entwickler\/?/, "") || "Entwickler"), 1)];
						}),
						_: 2
					}, _parent));
					else _push(`<!---->`);
					_push(`<button type="button" class="grid size-6 place-items-center rounded-sm text-ink-dim hover:bg-surface-300 hover:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${x.t} entfernen`)}>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent));
					_push(`</button></li>`);
				});
				_push(`<!--]--></ul>`);
			} else _push(`<p class="m-0 text-[12px] text-ink-dim"> Noch keine Punkte. Gut für Schritte eines größeren Tickets oder als Preset (z. B. Bugfix, Migration). </p>`);
			_push(`<div class="flex flex-wrap items-center gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: (0, vue_exports.unref)(text),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(text) ? text.value = $event : null,
				size: "s",
				class: "min-w-0 flex-1",
				maxlength: "200",
				placeholder: "+ Unteraufgabe, Enter",
				"aria-label": "Unteraufgabe hinzufügen",
				"data-testid": "ticket-check-add",
				onKeydown: add
			}, null, _parent));
			if (__props.data.config.presets.length) {
				_push(`<select class="box-border min-h-8.5 max-w-full min-w-0 rounded-md border border-line-control bg-bg px-2 text-[13px] text-ink-soft [color-scheme:dark]" aria-label="Preset anwenden" data-testid="ticket-preset-apply"><option value=""> + Preset </option>`);
				if ((0, vue_exports.unref)(fitting).length) {
					_push(`<optgroup label="Passend"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(fitting), (p) => {
						_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", p.id)}>${(0, server_renderer_exports.ssrInterpolate)(p.name)} (${(0, server_renderer_exports.ssrInterpolate)(p.items.length)}) </option>`);
					});
					_push(`<!--]--></optgroup>`);
				} else _push(`<!---->`);
				if ((0, vue_exports.unref)(others).length) {
					_push(`<optgroup label="Alle Presets"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(others), (p) => {
						_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", p.id)}>${(0, server_renderer_exports.ssrInterpolate)(p.name)} · ${(0, server_renderer_exports.ssrInterpolate)(p.kinds.map((k) => (0, vue_exports.unref)(WISH_KIND_PREFIX)[k]).join(" "))}</option>`);
					});
					_push(`<!--]--></optgroup>`);
				} else _push(`<!---->`);
				_push(`</select>`);
			} else _push(`<!---->`);
			_push(`</div></section>`);
		};
	}
});
// app/components/ticket/drawer/Checklist.vue
var _sfc_setup$10 = Checklist_vue_vue_type_script_setup_true_lang_default.setup;
Checklist_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/drawer/Checklist.vue");
	return _sfc_setup$10 ? _sfc_setup$10(props, ctx) : void 0;
};
var Checklist_default = Object.assign(Checklist_vue_vue_type_script_setup_true_lang_default, { __name: "TicketDrawerChecklist" });
// app/components/ticket/drawer/Links.vue?vue&type=script&setup=true&lang.ts
var Links_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Links",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		data: {},
		wish: {}
	}, {
		"draft": { required: true },
		"draftModifiers": {}
	}),
	emits: /*@__PURE__*/ (0, vue_exports.mergeModels)(["open"], ["update:draft"]),
	setup(__props, { emit: __emit }) {
		const draft = (0, vue_exports.useModel)(__props, "draft");
		const props = __props;
		const VIEWS = [
			"blocks",
			"blockedBy",
			"relates",
			"duplicates",
			"duplicatedBy"
		];
		const adding = (0, vue_exports.ref)(false);
		const view = (0, vue_exports.ref)("relates");
		const q = (0, vue_exports.ref)("");
		const byId = (id) => props.data.wishes.find((w) => w.id === id);
		const hits = (0, vue_exports.computed)(() => {
			const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
			return props.data.wishes.filter((w) => w.id !== props.wish.id && !draft.value.links.some((l) => l.id === w.id)).filter((w) => words.every((t) => `${w.key} ${w.formerKey ?? ""} ${w.title}`.toLowerCase().includes(t))).slice(0, 6);
		});
		const stageOfLink = (id) => {
			const w = byId(id);
			return w ? ticketStage(props.data.config, w) : null;
		};
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<section${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col gap-2",
				"data-testid": "ticket-links"
			}, _attrs))}><div class="flex items-center gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, { class: "flex-1" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` VERKNÜPFTE TICKETS `);
					else return [(0, vue_exports.createTextVNode)(" VERKNÜPFTE TICKETS ")];
				}),
				_: 1
			}, _parent));
			if (!(0, vue_exports.unref)(adding)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				variant: "ghost",
				"data-testid": "ticket-link-add",
				onClick: ($event) => adding.value = true
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` + Verknüpfung `);
					else return [(0, vue_exports.createTextVNode)(" + Verknüpfung ")];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`</div>`);
			if (draft.value.links.length) {
				_push(`<ul class="m-0 flex list-none flex-col gap-1 p-0"><!--[-->`);
				ssrRenderList(draft.value.links, (l) => {
					_push(`<li class="flex items-center gap-2 rounded-sm border border-line bg-bg px-2.5 py-1.5 text-[13px]" data-testid="ticket-link"><span class="w-36 shrink-0 text-[12px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_LINK_LABEL)[l.view])}</span><button type="button" class="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline"><span class="${(0, server_renderer_exports.ssrRenderClass)([byId(l.id) ? (0, vue_exports.unref)(wishKeyClass)(byId(l.id).kind) : "text-ink-muted", "font-mono text-[12px]"])}">${(0, server_renderer_exports.ssrInterpolate)(l.key)}</span><span class="truncate font-semibold">${(0, server_renderer_exports.ssrInterpolate)(l.title)}</span></button>`);
					if (stageOfLink(l.id)) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: (0, vue_exports.unref)(stageVariant)(stageOfLink(l.id))
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(stageOfLink(l.id).name)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(stageOfLink(l.id).name), 1)];
						}),
						_: 2
					}, _parent));
					else _push(`<!---->`);
					_push(`<button type="button" class="grid size-6 place-items-center rounded-sm text-ink-dim hover:bg-surface-300 hover:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Verknüpfung mit ${l.key} lösen`)}>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent));
					_push(`</button></li>`);
				});
				_push(`<!--]--></ul>`);
			} else _push(`<!---->`);
			if ((0, vue_exports.unref)(adding)) {
				_push(`<div class="flex flex-col gap-1.5 rounded-sm border border-line-control bg-surface-200 p-2"><div class="flex flex-wrap gap-2">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
					modelValue: (0, vue_exports.unref)(view),
					"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(view) ? view.value = $event : null,
					as: "select",
					size: "s",
					"aria-label": "Art der Verknüpfung",
					"data-testid": "ticket-link-view"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(`<!--[-->`);
							ssrRenderList(VIEWS, (v) => {
								_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", v)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.wish.key)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_LINK_LABEL)[v])} … </option>`);
							});
							_push(`<!--]-->`);
						} else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(VIEWS, (v) => {
							return (0, vue_exports.createVNode)("option", {
								key: v,
								value: v
							}, (0, vue_exports.toDisplayString)(__props.wish.key) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_LINK_LABEL)[v]) + " … ", 9, ["value"]);
						}), 64))];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
					modelValue: (0, vue_exports.unref)(q),
					"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
					size: "s",
					type: "search",
					class: "min-w-0 flex-1",
					placeholder: "Ticket suchen: Nummer oder Titel",
					"aria-label": "Ticket suchen",
					"data-testid": "ticket-link-search"
				}, null, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					variant: "ghost",
					onClick: ($event) => {
						adding.value = false;
						q.value = "";
					}
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Abbrechen `);
						else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
					}),
					_: 1
				}, _parent));
				_push(`</div><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(hits), (w) => {
					_push(`<button type="button" class="flex items-center gap-2 rounded-xs px-2 py-1.5 text-left text-[13px] hover:bg-surface-300" data-testid="ticket-link-hit"><span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishKeyClass)(w.kind), "font-mono text-[12px]"])}">${(0, server_renderer_exports.ssrInterpolate)(w.key)}</span><span class="truncate">${(0, server_renderer_exports.ssrInterpolate)(w.title)}</span></button>`);
				});
				_push(`<!--]-->`);
				if ((0, vue_exports.unref)(view) === "duplicates" && __props.data.config.rules.duplicate && __props.wish.status !== "done" && __props.wish.status !== "declined") _push(`<p class="m-0 text-[12px] text-gold-text"> Regel „Duplikat“: ${(0, server_renderer_exports.ssrInterpolate)(__props.wish.key)} wird beim Speichern abgelehnt, ${(0, server_renderer_exports.ssrInterpolate)(__props.wish.by ?? "die Person")} bekommt einen Hinweis auf das andere Ticket. </p>`);
				else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
			_push(`</section>`);
		};
	}
});
// app/components/ticket/drawer/Links.vue
var _sfc_setup$9 = Links_vue_vue_type_script_setup_true_lang_default.setup;
Links_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/drawer/Links.vue");
	return _sfc_setup$9 ? _sfc_setup$9(props, ctx) : void 0;
};
var Links_default = Object.assign(Links_vue_vue_type_script_setup_true_lang_default, { __name: "TicketDrawerLinks" });
// app/components/wish/FilePicker.vue?vue&type=script&setup=true&lang.ts
var FilePicker_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "FilePicker",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		withInternal: {
			type: Boolean,
			default: false
		},
		hint: { default: "" }
	}, {
		"modelValue": { required: true },
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props, { expose: __expose }) {
		const files = (0, vue_exports.useModel)(__props, "modelValue");
		const over = (0, vue_exports.ref)(false);
		const input = (0, vue_exports.ref)(null);
		function remove(f) {
			if (f.id) $fetch$1(`/api/wishes/files/${f.id}`, { method: "DELETE" }).catch(() => {});
			if (f.preview) URL.revokeObjectURL(f.preview);
			files.value = files.value.filter((x) => x.tmp !== f.tmp);
		}
		__expose({
			busy: (0, vue_exports.computed)(() => files.value.some((f) => !f.id && !f.error)),
			clear: () => files.value = []
		});
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col gap-2",
				"data-testid": "wish-files"
			}, _attrs))}>`);
			if (files.value.length) {
				_push(`<ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2 p-0"><!--[-->`);
				ssrRenderList(files.value, (f) => {
					_push(`<li class="${(0, server_renderer_exports.ssrRenderClass)([f.error ? "border-danger-text" : "border-accent", "flex flex-col gap-1 rounded-sm border border-dashed bg-bg p-1.5 text-[12px]"])}" data-testid="wish-staged-file">`);
					if (f.preview) _push(`<img${(0, server_renderer_exports.ssrRenderAttr)("src", f.preview)} alt="" class="h-16 w-full rounded-xs object-cover">`);
					else _push(`<span class="grid h-16 place-items-center rounded-xs bg-surface-300 font-mono text-[10px] tracking-[0.08em] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((f.name.split(".").pop() || "").toUpperCase().slice(0, 4))}</span>`);
					_push(`<span class="truncate text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)(f.name)}</span>`);
					if (f.error) _push(`<span class="text-danger-text">${(0, server_renderer_exports.ssrInterpolate)(f.error)}</span>`);
					else _push(`<span class="text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(f.id ? (0, vue_exports.unref)(fmtBytes)(f.bytes) : "lädt hoch …")}</span>`);
					if (__props.withInternal && !f.error) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						class: "min-h-7 text-[11px]",
						"aria-pressed": !f.internal,
						"data-testid": "wish-file-visibility",
						onClick: ($event) => f.internal = !f.internal
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(f.internal ? "Nur intern" : "Für Person sichtbar")}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.internal ? "Nur intern" : "Für Person sichtbar"), 1)];
						}),
						_: 2
					}, _parent));
					else _push(`<!---->`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						variant: "ghost",
						class: "min-h-7 text-[11px]",
						"aria-label": `${f.name} entfernen`,
						onClick: ($event) => remove(f)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Entfernen `);
							else return [(0, vue_exports.createTextVNode)(" Entfernen ")];
						}),
						_: 2
					}, _parent));
					_push(`</li>`);
				});
				_push(`<!--]--></ul>`);
			} else _push(`<!---->`);
			_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(over) ? "border-accent bg-accent-soft" : "border-line-control", "flex flex-col items-center gap-1.5 rounded-sm border border-dashed p-3 text-center text-[13px] text-ink-muted"])}"><span>${(0, server_renderer_exports.ssrInterpolate)(__props.hint || "Dateien hierher ziehen, mit Strg+V einfügen oder")}</span>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				onClick: ($event) => (0, vue_exports.unref)(input)?.click()
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Dateien auswählen `);
					else return [(0, vue_exports.createTextVNode)(" Dateien auswählen ")];
				}),
				_: 1
			}, _parent));
			_push(`<input type="file" multiple class="sr-only"${(0, server_renderer_exports.ssrRenderAttr)("accept", (0, vue_exports.unref)(WISH_FILES).accept)} aria-label="Dateien auswählen" data-testid="wish-file-input"><span class="text-[11px] text-ink-dim">Bilder, PDF, TXT/LOG · bis ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_FILES).maxBytes / 1024 / 1024)} MB je Datei</span></div></div>`);
		};
	}
});
// app/components/wish/FilePicker.vue
var _sfc_setup$8 = FilePicker_vue_vue_type_script_setup_true_lang_default.setup;
FilePicker_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/wish/FilePicker.vue");
	return _sfc_setup$8 ? _sfc_setup$8(props, ctx) : void 0;
};
var FilePicker_default = Object.assign(FilePicker_vue_vue_type_script_setup_true_lang_default, { __name: "WishFilePicker" });
// app/components/wish/EntryEdit.vue?vue&type=script&setup=true&lang.ts
var EntryEdit_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "EntryEdit",
	__ssrInlineRender: true,
	props: {
		body: {},
		url: {}
	},
	emits: ["saved", "cancel"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		useToast();
		const text = (0, vue_exports.ref)(props.body);
		const busy = (0, vue_exports.ref)(false);
		const dirty = (0, vue_exports.computed)(() => !!text.value.trim() && text.value.trim() !== props.body);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<form${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col gap-2",
				"data-testid": "wish-entry-edit"
			}, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: (0, vue_exports.unref)(text),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(text) ? text.value = $event : null,
				as: "textarea",
				rows: "3",
				maxlength: "5000",
				"aria-label": "Text bearbeiten",
				autofocus: "",
				"data-testid": "wish-entry-edit-body"
			}, null, _parent));
			_push(`<div class="flex justify-end gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				variant: "ghost",
				disabled: (0, vue_exports.unref)(busy),
				onClick: ($event) => emit("cancel")
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Abbrechen `);
					else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				type: "submit",
				size: "s",
				variant: "primary",
				disabled: (0, vue_exports.unref)(busy) || !(0, vue_exports.unref)(dirty),
				"data-testid": "wish-entry-edit-save"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Speichern `);
					else return [(0, vue_exports.createTextVNode)(" Speichern ")];
				}),
				_: 1
			}, _parent));
			_push(`</div></form>`);
		};
	}
});
// app/components/wish/EntryEdit.vue
var _sfc_setup$7 = EntryEdit_vue_vue_type_script_setup_true_lang_default.setup;
EntryEdit_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/wish/EntryEdit.vue");
	return _sfc_setup$7 ? _sfc_setup$7(props, ctx) : void 0;
};
var EntryEdit_default = Object.assign(EntryEdit_vue_vue_type_script_setup_true_lang_default, { __name: "WishEntryEdit" });
// app/components/ticket/drawer/Activity.vue?vue&type=script&setup=true&lang.ts
var Activity_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Activity",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		data: {},
		wish: {},
		myId: {}
	}, {
		"draft": { required: true },
		"draftModifiers": {}
	}),
	emits: /*@__PURE__*/ (0, vue_exports.mergeModels)(["changed"], ["update:draft"]),
	setup(__props, { emit: __emit }) {
		const draft = (0, vue_exports.useModel)(__props, "draft");
		const props = __props;
		const emit = __emit;
		/** Kommentar, der gerade bearbeitet wird */
		const editing = (0, vue_exports.ref)(null);
		(0, vue_exports.watch)(() => props.wish.id, () => {
			editing.value = null;
		});
		function edited() {
			editing.value = null;
			emit("changed");
		}
		const tab = (0, vue_exports.ref)("all");
		const tabs = (0, vue_exports.computed)(() => [
			{
				key: "all",
				label: `Alle ${props.wish.entries.length}`
			},
			{
				key: "comments",
				label: `Kommentare ${props.wish.entries.filter((e) => e.type === "comment").length}`
			},
			{
				key: "history",
				label: "Verlauf"
			}
		]);
		const shown = (0, vue_exports.computed)(() => props.wish.entries.filter((e) => tab.value === "all" || (tab.value === "comments" ? e.type === "comment" : e.type === "event")).slice().reverse());
		/** @Name hervorheben (nur Anzeige) */
		const parts = (body) => body.split(/(@[\p{L}\d_.-]+)/u).map((t) => ({
			t,
			at: t.startsWith("@")
		}));
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<section${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col gap-2",
				"data-testid": "ticket-activity"
			}, _attrs))}><div class="inline-flex self-start overflow-hidden rounded-sm border border-line-control" role="tablist" aria-label="Aktivität"><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(tabs), (t) => {
				_push(`<button type="button" role="tab" class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(tab) === t.key ? "bg-surface-300 text-ink" : "text-ink-muted", "min-h-8 px-3 text-[12px] font-semibold"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-selected", (0, vue_exports.unref)(tab) === t.key)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `ticket-activity-${t.key}`)}>${(0, server_renderer_exports.ssrInterpolate)(t.label)}</button>`);
			});
			_push(`<!--]--></div><div class="flex flex-col gap-2"><div class="inline-flex flex-wrap items-center gap-2"><div class="inline-flex overflow-hidden rounded-sm border border-line-control" role="group" aria-label="Kommentar-Art"><button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([!draft.value.internal ? "bg-surface-300 text-ink" : "text-ink-muted", "min-h-8 px-3 text-[12px] font-semibold"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", !draft.value.internal)} data-testid="wish-comment-public"> An ${(0, server_renderer_exports.ssrInterpolate)(__props.wish.by ?? "die Person")}</button><button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([draft.value.internal ? "bg-surface-300 text-ink" : "text-ink-muted", "min-h-8 px-3 text-[12px] font-semibold"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", draft.value.internal)} data-testid="wish-comment-internal"> Interne Notiz </button></div><span class="flex-1"></span>`);
			if (__props.data.config.canned.length) {
				_push(`<select class="box-border min-h-8 max-w-full min-w-0 rounded-md border border-line-control bg-bg px-2 text-[12px] text-ink-soft [color-scheme:dark]" aria-label="Schnellantwort einfügen" data-testid="ticket-canned"><option value=""> Schnellantwort … </option><!--[-->`);
				ssrRenderList(__props.data.config.canned, (c) => {
					_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", c.id)}>${(0, server_renderer_exports.ssrInterpolate)(c.name)}</option>`);
				});
				_push(`<!--]--></select>`);
			} else _push(`<!---->`);
			_push(`</div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: draft.value.comment,
				"onUpdate:modelValue": ($event) => draft.value.comment = $event,
				as: "textarea",
				rows: "3",
				maxlength: "5000",
				placeholder: draft.value.internal ? "Nur Superuser sehen das. Mit @Name bekommt ein Superuser eine Glocke." : "Antwort an die Person. Geht mit Stand und Feldern in EINE Benachrichtigung.",
				"aria-label": "Kommentar",
				"data-testid": "wish-comment",
				class: draft.value.internal && "border-dashed border-gold-line"
			}, null, _parent));
			_push(`</div>`);
			if (!(0, vue_exports.unref)(shown).length) _push(`<p class="m-0 text-[12px] text-ink-dim"> Noch nichts passiert. </p>`);
			else _push(`<!---->`);
			_push(`<ol class="m-0 flex list-none flex-col p-0"><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(shown), (e) => {
				_push(`<li class="border-t border-line py-2.5 text-[14px] first:border-t-0" data-testid="wish-entry">`);
				if (e.type === "event") {
					_push(`<p class="m-0 text-[13px] text-ink-muted"><span class="mr-1 text-ink-dim">•</span>${(0, server_renderer_exports.ssrInterpolate)(e.by)}: ${(0, server_renderer_exports.ssrInterpolate)(e.body)}`);
					if (e.internal) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: "dim",
						class: "ml-2"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` INTERN `);
							else return [(0, vue_exports.createTextVNode)(" INTERN ")];
						}),
						_: 2
					}, _parent));
					else _push(`<!---->`);
					_push(` · <span class="font-mono text-[11px]">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(e.createdAt))}</span></p>`);
				} else {
					_push(`<div class="flex gap-2.5"><span class="${(0, server_renderer_exports.ssrRenderClass)([e.fromMember ? "bg-[rgba(224,164,58,0.18)] text-gold-text" : "bg-surface-300 text-ink-soft", "grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold"])}">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ticketInitials)(e.by))}</span><div class="${(0, server_renderer_exports.ssrRenderClass)([e.internal ? "border-dashed border-gold-line bg-[rgba(224,164,58,0.08)]" : e.fromMember ? "border-accent bg-accent-soft" : "border-line bg-surface-200", "min-w-0 flex-1 rounded-sm border px-3 py-2"])}"><div class="mb-1 flex items-baseline gap-2 font-mono text-[11px] text-ink-dim"><span class="min-w-0 flex-1">${(0, server_renderer_exports.ssrInterpolate)(e.by)} · ${(0, server_renderer_exports.ssrInterpolate)(e.internal ? "intern" : e.fromMember ? "Nachfrage" : `an ${__props.wish.by ?? "die Person"}`)} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(e.createdAt))}`);
					if (e.editedAt) _push(`<span${(0, server_renderer_exports.ssrRenderAttr)("title", `Bearbeitet ${(0, vue_exports.unref)(fmtWhen)(e.editedAt)}`)} data-testid="wish-entry-edited"> · bearbeitet</span>`);
					else _push(`<!---->`);
					_push(`</span>`);
					if (__props.myId !== null && e.authorId === __props.myId && (0, vue_exports.unref)(editing) !== e.id) _push(`<button type="button" class="shrink-0 font-sans text-[12px] font-semibold text-ink-muted hover:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${e.internal ? "Notiz" : "Nachricht"} bearbeiten`)} data-testid="wish-entry-edit-open"> Bearbeiten </button>`);
					else _push(`<!---->`);
					_push(`</div>`);
					if ((0, vue_exports.unref)(editing) === e.id) _push((0, server_renderer_exports.ssrRenderComponent)(EntryEdit_default, {
						body: e.body,
						url: `/api/admin/wishes/${__props.wish.id}/entries/${e.id}`,
						onSaved: edited,
						onCancel: ($event) => editing.value = null
					}, null, _parent));
					else {
						_push(`<div class="break-words whitespace-pre-line"><!--[-->`);
						ssrRenderList(parts(e.body), (p, i) => {
							_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)(p.at && "font-bold text-accent-text")}">${(0, server_renderer_exports.ssrInterpolate)(p.t)}</span>`);
						});
						_push(`<!--]--></div>`);
					}
					_push(`</div></div>`);
				}
				_push(`</li>`);
			});
			_push(`<!--]--></ol></section>`);
		};
	}
});
// app/components/ticket/drawer/Activity.vue
var _sfc_setup$6 = Activity_vue_vue_type_script_setup_true_lang_default.setup;
Activity_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/drawer/Activity.vue");
	return _sfc_setup$6 ? _sfc_setup$6(props, ctx) : void 0;
};
var Activity_default = Object.assign(Activity_vue_vue_type_script_setup_true_lang_default, { __name: "TicketDrawerActivity" });
// app/components/wish/Assignees.vue?vue&type=script&setup=true&lang.ts
var Assignees_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Assignees",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		superusers: {},
		myId: {},
		testid: {},
		selfLabel: {},
		addLabel: {},
		inner: {}
	}, {
		"modelValue": { required: true },
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		const model = (0, vue_exports.useModel)(__props, "modelValue");
		const props = __props;
		const nameOf = (id) => props.superusers.find((s) => s.id === id)?.name ?? "?";
		const rest = (0, vue_exports.computed)(() => props.superusers.filter((s) => !model.value.includes(s.id)));
		const canSelf = (0, vue_exports.computed)(() => props.myId != null && props.superusers.some((s) => s.id === props.myId) && !model.value.includes(props.myId));
		function add(id) {
			if (!model.value.includes(id)) model.value = [...model.value, id];
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-wrap items-center gap-1.5",
				"data-testid": __props.testid
			}, _attrs))}><!--[-->`);
			ssrRenderList(model.value, (id) => {
				_push(`<span class="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface-300 py-0.5 pr-1 pl-2.5 text-[13px] text-ink"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", __props.inner === "watch" ? "ticket-watcher-chip" : "wish-assignee-chip")}>${(0, server_renderer_exports.ssrInterpolate)(nameOf(id))}${(0, server_renderer_exports.ssrInterpolate)(id === __props.myId ? " (ich)" : "")} <button type="button" class="grid size-5 place-items-center rounded-full text-ink-muted hover:bg-surface-200 hover:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${nameOf(id)} entfernen`)}>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent));
				_push(`</button></span>`);
			});
			_push(`<!--]-->`);
			if (!model.value.length) _push(`<span class="text-[13px] text-ink-dim">Niemand</span>`);
			else _push(`<!---->`);
			if ((0, vue_exports.unref)(rest).length) {
				_push(`<select class="box-border min-h-8 max-w-full min-w-0 rounded-md border border-line-control bg-bg px-2 text-[13px] text-ink-soft [color-scheme:dark]"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", __props.addLabel ?? "Zuständige Person hinzufügen")}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", __props.inner === "watch" ? "ticket-watcher-add" : "wish-assignee-add")}><option value=""> + Person </option><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(rest), (su) => {
					_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", su.id)}>${(0, server_renderer_exports.ssrInterpolate)(su.name)}${(0, server_renderer_exports.ssrInterpolate)(su.id === __props.myId ? " (ich)" : "")}</option>`);
				});
				_push(`<!--]--></select>`);
			} else _push(`<!---->`);
			if ((0, vue_exports.unref)(canSelf)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				variant: "ghost",
				"data-testid": __props.inner === "watch" ? "ticket-watch-me" : "wish-assign-me",
				onClick: ($event) => add(__props.myId)
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.selfLabel ?? "Mir zuweisen")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.selfLabel ?? "Mir zuweisen"), 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/wish/Assignees.vue
var _sfc_setup$5 = Assignees_vue_vue_type_script_setup_true_lang_default.setup;
Assignees_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/wish/Assignees.vue");
	return _sfc_setup$5 ? _sfc_setup$5(props, ctx) : void 0;
};
var Assignees_default = Object.assign(Assignees_vue_vue_type_script_setup_true_lang_default, { __name: "WishAssignees" });
// app/components/ticket/FieldInput.vue?vue&type=script&setup=true&lang.ts
var FieldInput_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "FieldInput",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		field: {},
		superusers: {}
	}, {
		"modelValue": {
			type: [
				String,
				Number,
				Boolean,
				Array,
				null
			],
			required: true
		},
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		const model = (0, vue_exports.useModel)(__props, "modelValue");
		const props = __props;
		const text = (0, vue_exports.computed)({
			get: () => model.value === null || model.value === void 0 || Array.isArray(model.value) ? "" : String(model.value),
			set: (v) => {
				const f = props.field;
				if (!v.trim()) model.value = null;
				else if (f.type === "number") {
					const n = Number(v.replace(",", "."));
					model.value = Number.isFinite(n) ? n : v;
				} else if (f.type === "person") model.value = Number(v);
				else model.value = v;
			}
		});
		const bool = (0, vue_exports.computed)({
			get: () => model.value === true ? "1" : model.value === false ? "0" : "",
			set: (v) => {
				model.value = v === "" ? null : v === "1";
			}
		});
		const multi = (0, vue_exports.computed)(() => Array.isArray(model.value) ? model.value : []);
		function toggle(o, on) {
			const next = on ? [...multi.value, o] : multi.value.filter((x) => x !== o);
			model.value = next.length ? props.field.options.filter((x) => next.includes(x)) : null;
		}
		const inputType = (0, vue_exports.computed)(() => ({
			number: "number",
			date: "date",
			link: "url"
		})[props.field.type] ?? "text");
		return (_ctx, _push, _parent, _attrs) => {
			if (__props.field.type === "multi") {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-wrap gap-x-3 gap-y-1" }, _attrs))}><!--[-->`);
				ssrRenderList(__props.field.options, (o) => {
					_push(`<label class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-soft">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Check_default, {
						class: "size-4",
						checked: (0, vue_exports.unref)(multi).includes(o),
						onChange: ($event) => toggle(o, $event.target.checked)
					}, null, _parent));
					_push(` ${(0, server_renderer_exports.ssrInterpolate)(o)}</label>`);
				});
				_push(`<!--]--></div>`);
			} else if (__props.field.type === "bool") _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, (0, vue_exports.mergeProps)({
				modelValue: (0, vue_exports.unref)(bool),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(bool) ? bool.value = $event : null,
				as: "select",
				size: "s",
				"aria-label": __props.field.name
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<option value=""${_scopeId}> leer </option><option value="1"${_scopeId}> Ja </option><option value="0"${_scopeId}> Nein </option>`);
					else return [
						(0, vue_exports.createVNode)("option", { value: "" }, " leer "),
						(0, vue_exports.createVNode)("option", { value: "1" }, " Ja "),
						(0, vue_exports.createVNode)("option", { value: "0" }, " Nein ")
					];
				}),
				_: 1
			}, _parent));
			else if (__props.field.type === "select" || __props.field.type === "person") _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, (0, vue_exports.mergeProps)({
				modelValue: (0, vue_exports.unref)(text),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(text) ? text.value = $event : null,
				as: "select",
				size: "s",
				"aria-label": __props.field.name
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<option value=""${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.field.type === "person" ? "niemand" : "leer")}</option>`);
						if (__props.field.type === "person") {
							_push(`<!--[-->`);
							ssrRenderList(__props.superusers, (s) => {
								_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", String(s.id))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(s.name)}</option>`);
							});
							_push(`<!--]-->`);
						} else {
							_push(`<!--[-->`);
							ssrRenderList(__props.field.options, (o) => {
								_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", o)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(o)}</option>`);
							});
							_push(`<!--]-->`);
						}
					} else return [(0, vue_exports.createVNode)("option", { value: "" }, (0, vue_exports.toDisplayString)(__props.field.type === "person" ? "niemand" : "leer"), 1), __props.field.type === "person" ? ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, renderList(__props.superusers, (s) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
							key: s.id,
							value: String(s.id)
						}, (0, vue_exports.toDisplayString)(s.name), 9, ["value"]);
					}), 128)) : ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, renderList(__props.field.options, (o) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
							key: o,
							value: o
						}, (0, vue_exports.toDisplayString)(o), 9, ["value"]);
					}), 128))];
				}),
				_: 1
			}, _parent));
			else if (__props.field.type === "long") _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, (0, vue_exports.mergeProps)({
				modelValue: (0, vue_exports.unref)(text),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(text) ? text.value = $event : null,
				as: "textarea",
				rows: "3",
				maxlength: "2000",
				"aria-label": __props.field.name
			}, _attrs), null, _parent));
			else _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, (0, vue_exports.mergeProps)({
				modelValue: (0, vue_exports.unref)(text),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(text) ? text.value = $event : null,
				size: "s",
				type: (0, vue_exports.unref)(inputType),
				maxlength: __props.field.type === "text" ? 300 : 2e3,
				"aria-label": __props.field.name
			}, _attrs), null, _parent));
		};
	}
});
// app/components/ticket/FieldInput.vue
var _sfc_setup$4 = FieldInput_vue_vue_type_script_setup_true_lang_default.setup;
FieldInput_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/FieldInput.vue");
	return _sfc_setup$4 ? _sfc_setup$4(props, ctx) : void 0;
};
var FieldInput_default = Object.assign(FieldInput_vue_vue_type_script_setup_true_lang_default, { __name: "TicketFieldInput" });
// app/components/ticket/drawer/Details.vue?vue&type=script&setup=true&lang.ts
var Details_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Details",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		data: {},
		wish: {},
		myId: {}
	}, {
		"draft": { required: true },
		"draftModifiers": {}
	}),
	emits: /*@__PURE__*/ (0, vue_exports.mergeModels)(["config"], ["update:draft"]),
	setup(__props, { emit: __emit }) {
		const draft = (0, vue_exports.useModel)(__props, "draft");
		const props = __props;
		const toast = useToast();
		const cfg = (0, vue_exports.computed)(() => props.data.config);
		const sysOn = (k) => cfg.value.sys[k]?.on !== false;
		const sees = (k) => cfg.value.sys[k]?.member !== "none" && cfg.value.sys[k]?.member !== void 0;
		const people = (0, vue_exports.computed)(() => [...props.data.superusers, ...props.wish.assignees.filter((a) => !props.data.superusers.some((s) => s.id === a.id))]);
		const workflow = (0, vue_exports.computed)(() => workflowFor(cfg.value, draft.value.kind));
		const savedStage = (0, vue_exports.computed)(() => ticketStage(cfg.value, props.wish).id);
		const allowed = (0, vue_exports.computed)(() => allowedTargets(cfg.value, workflow.value, savedStage.value));
		const stages = (0, vue_exports.computed)(() => cfg.value.stages.filter((s) => s.on && allowed.value.includes(s.id) || s.id === draft.value.stage || s.id === savedStage.value));
		const curStage = (0, vue_exports.computed)(() => cfg.value.stages.find((s) => s.id === draft.value.stage) ?? stages.value[0]);
		/** Übergänge als Knöpfe (wie Jira) */
		const transitions = (0, vue_exports.computed)(() => transitionsFrom(cfg.value, workflow.value, savedStage.value));
		const stageName = (id) => cfg.value.stages.find((s) => s.id === id)?.name ?? id;
		function useTransition(t) {
			if (draft.value.transition === t.id) {
				draft.value.transition = null;
				draft.value.stage = savedStage.value;
				return;
			}
			draft.value.stage = t.to;
			draft.value.transition = t.id;
			if (t.assignMe && props.myId && !draft.value.assigneeIds.includes(props.myId)) draft.value.assigneeIds = [...draft.value.assigneeIds, props.myId];
			if (t.comment || cfg.value.stages.find((s) => s.id === t.to)?.wait) draft.value.internal = false;
		}
		const stageSel = (0, vue_exports.computed)({
			get: () => draft.value.stage,
			set: (v) => {
				draft.value.stage = v;
				draft.value.transition = null;
			}
		});
		const component = (0, vue_exports.computed)({
			get: () => draft.value.component ?? "",
			set: (v) => {
				draft.value.component = v || null;
				const c = cfg.value.components.find((x) => x.id === v);
				if (c && cfg.value.rules.component_leads && !draft.value.assigneeIds.length) {
					const leads = c.leads.filter((id) => props.data.superusers.some((s) => s.id === id));
					if (leads.length) {
						draft.value.assigneeIds = leads;
						toast.add({
							title: `Regel: Standard-Zuständige von „${c.name}“ eingetragen`,
							color: "neutral"
						});
					}
				}
			}
		});
		const epic = (0, vue_exports.computed)({
			get: () => draft.value.epicId ?? "",
			set: (v) => {
				draft.value.epicId = v === "" ? null : Number(v);
			}
		});
		const release = (0, vue_exports.computed)({
			get: () => draft.value.releaseId ?? "",
			set: (v) => {
				draft.value.releaseId = v === "" ? null : Number(v);
			}
		});
		const releases = (0, vue_exports.computed)(() => props.data.releases.filter((r) => r.state !== "live" || r.id === draft.value.releaseId));
		const due = (0, vue_exports.computed)({
			get: () => draft.value.dueOn ?? "",
			set: (v) => {
				draft.value.dueOn = v ? String(v) : null;
			}
		});
		const points = (0, vue_exports.computed)({
			get: () => draft.value.points ?? "",
			set: (v) => {
				const n = Number(v);
				draft.value.points = v === "" || !Number.isFinite(n) ? null : Math.max(0, Math.min(999, Math.round(n)));
			}
		});
		const labelText = (0, vue_exports.ref)("");
		const fields = (0, vue_exports.computed)(() => fieldsForKind(cfg.value, draft.value.kind));
		const kindChanged = (0, vue_exports.computed)(() => draft.value.kind !== props.wish.kind);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col gap-4",
				"data-testid": "ticket-details"
			}, _attrs))} data-v-8326a9b0><div class="flex flex-col gap-2" data-v-8326a9b0>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: (0, vue_exports.unref)(stageSel),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(stageSel) ? stageSel.value = $event : null,
				as: "select",
				"aria-label": "Stand",
				class: "font-semibold",
				"data-testid": "wish-status"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<!--[-->`);
						ssrRenderList((0, vue_exports.unref)(stages), (s) => {
							_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", s.id)} data-v-8326a9b0${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(s.name)}</option>`);
						});
						_push(`<!--]-->`);
					} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(stages), (s) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
							key: s.id,
							value: s.id
						}, (0, vue_exports.toDisplayString)(s.name), 9, ["value"]);
					}), 128))];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(transitions).length) {
				_push(`<div class="flex flex-wrap gap-1.5" data-testid="ticket-transitions" data-v-8326a9b0><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(transitions), (t) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						key: t.id,
						size: "s",
						variant: draft.value.transition === t.id ? "primary" : "secondary",
						"aria-pressed": draft.value.transition === t.id,
						title: `→ ${stageName(t.to)}${t.comment ? " · Nachricht an die Person Pflicht" : ""}${t.assignMe ? " · du wirst zuständig" : ""}`,
						"data-testid": `ticket-transition-${t.id}`,
						onClick: ($event) => useTransition(t)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
								_push(` ${(0, server_renderer_exports.ssrInterpolate)(t.name)}`);
							} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" }), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(t.name), 1)];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]--></div>`);
			} else _push(`<!---->`);
			_push(`<p class="m-0 flex items-center gap-1.5 text-[12px] text-ink-dim" data-v-8326a9b0>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
				size: "s",
				variant: (0, vue_exports.unref)(stageVariant)((0, vue_exports.unref)(curStage))
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(curStage).name)}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(curStage).name), 1)];
				}),
				_: 1
			}, _parent));
			if (__props.wish.by) _push(`<span data-v-8326a9b0>${(0, server_renderer_exports.ssrInterpolate)(__props.wish.by)} sieht: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(curStage).wait ? "Wartet auf deine Antwort" : {
				new: "Neu",
				planned: "Eingeplant",
				progress: "In Arbeit",
				done: "Umgesetzt",
				declined: "Abgelehnt"
			}[(0, vue_exports.unref)(curStage).base])}</span>`);
			else _push(`<!---->`);
			_push(`</p>`);
			if ((0, vue_exports.unref)(workflow).strict || (0, vue_exports.unref)(cfg).workflows.length > 1) _push(`<p class="m-0 text-[11px] text-ink-dim" data-v-8326a9b0> Workflow „${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(workflow).name)}“${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(workflow).strict ? " · nur erlaubte Übergänge" : "")}</p>`);
			else _push(`<!---->`);
			_push(`</div><section class="overflow-hidden rounded-md border border-line" data-v-8326a9b0><div class="border-b border-line bg-surface-200 px-3 py-2" data-v-8326a9b0>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`DETAILS`);
					else return [(0, vue_exports.createTextVNode)("DETAILS")];
				}),
				_: 1
			}, _parent));
			_push(`</div><dl class="m-0 flex flex-col divide-y divide-line" data-v-8326a9b0><div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0>Zuständig</dt><dd data-v-8326a9b0>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Assignees_default, {
				modelValue: draft.value.assigneeIds,
				"onUpdate:modelValue": ($event) => draft.value.assigneeIds = $event,
				superusers: (0, vue_exports.unref)(people),
				"my-id": __props.myId,
				testid: "wish-assignees"
			}, null, _parent));
			_push(`</dd></div><div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0>Eingereicht</dt><dd class="text-[13px] text-ink-soft" data-v-8326a9b0>${(0, server_renderer_exports.ssrInterpolate)(__props.wish.by ?? "Gelöschtes Mitglied")}</dd></div><div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0>Art</dt><dd class="flex flex-col gap-1" data-v-8326a9b0>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: draft.value.kind,
				"onUpdate:modelValue": ($event) => draft.value.kind = $event,
				as: "select",
				size: "s",
				"aria-label": "Art",
				"data-testid": "wish-kind"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<!--[-->`);
						ssrRenderList((0, vue_exports.unref)(WISH_KIND_OPTIONS), (k) => {
							_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", k.key)} data-v-8326a9b0${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_KIND_PREFIX)[k.key])} · ${(0, server_renderer_exports.ssrInterpolate)(k.label)}</option>`);
						});
						_push(`<!--]-->`);
					} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_KIND_OPTIONS), (k) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
							key: k.key,
							value: k.key
						}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_KIND_PREFIX)[k.key]) + " · " + (0, vue_exports.toDisplayString)(k.label), 9, ["value"]);
					}), 128))];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(kindChanged)) _push(`<span class="text-[11px] text-gold-text" data-v-8326a9b0>Umstufen gibt eine neue Nummer, ${(0, server_renderer_exports.ssrInterpolate)(__props.wish.key)} leitet weiter.</span>`);
			else _push(`<!---->`);
			_push(`</dd></div><div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0>Priorität</dt><dd data-v-8326a9b0>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: draft.value.priority,
				"onUpdate:modelValue": ($event) => draft.value.priority = $event,
				as: "select",
				size: "s",
				"aria-label": "Priorität",
				"data-testid": "wish-priority"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<!--[-->`);
						ssrRenderList([...(0, vue_exports.unref)(WISH_PRIORITIES)].reverse(), (p) => {
							_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", p)} data-v-8326a9b0${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[p])}</option>`);
						});
						_push(`<!--]-->`);
					} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList([...(0, vue_exports.unref)(WISH_PRIORITIES)].reverse(), (p) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
							key: p,
							value: p
						}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[p]), 9, ["value"]);
					}), 128))];
				}),
				_: 1
			}, _parent));
			_push(`</dd></div>`);
			if (sysOn("component")) {
				_push(`<div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0> Komponente`);
				if (sees("component")) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
					name: "eye",
					class: "ml-1 text-accent-text",
					title: (0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[(0, vue_exports.unref)(cfg).sys.component.member]
				}, null, _parent));
				else _push(`<!---->`);
				_push(`</dt><dd data-v-8326a9b0>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
					modelValue: (0, vue_exports.unref)(component),
					"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(component) ? component.value = $event : null,
					as: "select",
					size: "s",
					"aria-label": "Komponente",
					"data-testid": "ticket-component"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(`<option value="" data-v-8326a9b0${_scopeId}> keine </option><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(cfg).components, (c) => {
								_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", c.id)} data-v-8326a9b0${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.name)}</option>`);
							});
							_push(`<!--]-->`);
						} else return [(0, vue_exports.createVNode)("option", { value: "" }, " keine "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(cfg).components, (c) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
								key: c.id,
								value: c.id
							}, (0, vue_exports.toDisplayString)(c.name), 9, ["value"]);
						}), 128))];
					}),
					_: 1
				}, _parent));
				_push(`</dd></div>`);
			} else _push(`<!---->`);
			if (sysOn("labels")) {
				_push(`<div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0>Labels</dt><dd class="flex flex-wrap items-center gap-1" data-testid="ticket-labels" data-v-8326a9b0><!--[-->`);
				ssrRenderList(draft.value.labels, (l) => {
					_push(`<span class="inline-flex items-center gap-0.5 rounded-xs border border-line-strong px-1.5 font-mono text-[11px] text-ink-soft" data-v-8326a9b0>#${(0, server_renderer_exports.ssrInterpolate)(l)}<button type="button" class="text-ink-dim hover:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Label ${l} entfernen`)} data-v-8326a9b0>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent));
					_push(`</button></span>`);
				});
				_push(`<!--]--><input${(0, server_renderer_exports.ssrRenderAttr)("value", (0, vue_exports.unref)(labelText))} list="ticket-label-list" class="box-border min-h-7 w-28 rounded-sm border border-line-control bg-bg px-1.5 text-[12px] text-ink [color-scheme:dark]" placeholder="+ Label" aria-label="Label hinzufügen" data-testid="ticket-label-add" data-v-8326a9b0><datalist id="ticket-label-list" data-v-8326a9b0><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(cfg).labels.filter((x) => !draft.value.labels.includes(x)), (l) => {
					_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", l)} data-v-8326a9b0></option>`);
				});
				_push(`<!--]--></datalist></dd></div>`);
			} else _push(`<!---->`);
			if (sysOn("epic")) {
				_push(`<div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0>Epic</dt><dd data-v-8326a9b0>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
					modelValue: (0, vue_exports.unref)(epic),
					"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(epic) ? epic.value = $event : null,
					as: "select",
					size: "s",
					"aria-label": "Epic",
					"data-testid": "ticket-epic"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(`<option value="" data-v-8326a9b0${_scopeId}> keins </option><!--[-->`);
							ssrRenderList(__props.data.epics.filter((x) => !x.closed || x.id === draft.value.epicId), (e) => {
								_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", e.id)} data-v-8326a9b0${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(e.key)} · ${(0, server_renderer_exports.ssrInterpolate)(e.title)}</option>`);
							});
							_push(`<!--]-->`);
						} else return [(0, vue_exports.createVNode)("option", { value: "" }, " keins "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(__props.data.epics.filter((x) => !x.closed || x.id === draft.value.epicId), (e) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
								key: e.id,
								value: e.id
							}, (0, vue_exports.toDisplayString)(e.key) + " · " + (0, vue_exports.toDisplayString)(e.title), 9, ["value"]);
						}), 128))];
					}),
					_: 1
				}, _parent));
				_push(`</dd></div>`);
			} else _push(`<!---->`);
			if (sysOn("release")) {
				_push(`<div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0> Release`);
				if (sees("release")) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
					name: "eye",
					class: "ml-1 text-accent-text",
					title: (0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[(0, vue_exports.unref)(cfg).sys.release.member]
				}, null, _parent));
				else _push(`<!---->`);
				_push(`</dt><dd data-v-8326a9b0>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
					modelValue: (0, vue_exports.unref)(release),
					"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(release) ? release.value = $event : null,
					as: "select",
					size: "s",
					"aria-label": "Release",
					"data-testid": "ticket-release-pick"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(`<option value="" data-v-8326a9b0${_scopeId}> keins (Backlog) </option><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(releases), (r) => {
								_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", r.id)} data-v-8326a9b0${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.name)}${(0, server_renderer_exports.ssrInterpolate)(r.state === "live" ? " (live)" : "")}</option>`);
							});
							_push(`<!--]-->`);
						} else return [(0, vue_exports.createVNode)("option", { value: "" }, " keins (Backlog) "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(releases), (r) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
								key: r.id,
								value: r.id
							}, (0, vue_exports.toDisplayString)(r.name) + (0, vue_exports.toDisplayString)(r.state === "live" ? " (live)" : ""), 9, ["value"]);
						}), 128))];
					}),
					_: 1
				}, _parent));
				_push(`</dd></div>`);
			} else _push(`<!---->`);
			if (sysOn("due")) {
				_push(`<div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0>Fällig</dt><dd data-v-8326a9b0>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
					modelValue: (0, vue_exports.unref)(due),
					"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(due) ? due.value = $event : null,
					size: "s",
					type: "date",
					"aria-label": "Fällig am",
					"data-testid": "ticket-due"
				}, null, _parent));
				_push(`</dd></div>`);
			} else _push(`<!---->`);
			if (sysOn("points")) {
				_push(`<div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0>Schätzung</dt><dd data-v-8326a9b0>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
					modelValue: (0, vue_exports.unref)(points),
					"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(points) ? points.value = $event : null,
					size: "s",
					type: "number",
					min: "0",
					max: "999",
					class: "w-24",
					"aria-label": "Punkte",
					"data-testid": "ticket-points"
				}, null, _parent));
				_push(`</dd></div>`);
			} else _push(`<!---->`);
			if (sysOn("watchers")) {
				_push(`<div class="ticket-row" data-v-8326a9b0><dt data-v-8326a9b0>Beobachter</dt><dd data-v-8326a9b0>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Assignees_default, {
					modelValue: draft.value.watcherIds,
					"onUpdate:modelValue": ($event) => draft.value.watcherIds = $event,
					superusers: __props.data.superusers,
					"my-id": __props.myId,
					"self-label": "Ich beobachte",
					"add-label": "Beobachter hinzufügen",
					inner: "watch",
					testid: "ticket-watchers"
				}, null, _parent));
				_push(`</dd></div>`);
			} else _push(`<!---->`);
			_push(`</dl></section>`);
			if ((0, vue_exports.unref)(fields).length) {
				_push(`<section class="overflow-hidden rounded-md border border-line" data-testid="ticket-fields" data-v-8326a9b0><div class="flex items-center border-b border-line bg-surface-200 px-3 py-2" data-v-8326a9b0>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, { class: "flex-1" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` WEITERE FELDER `);
						else return [(0, vue_exports.createTextVNode)(" WEITERE FELDER ")];
					}),
					_: 1
				}, _parent));
				_push(`<button type="button" class="text-[12px] text-accent-text hover:underline" data-v-8326a9b0> anpassen </button></div><dl class="m-0 flex flex-col divide-y divide-line" data-v-8326a9b0><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(fields), (f) => {
					_push(`<div class="ticket-row"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `ticket-field-${f.id}`)} data-v-8326a9b0><dt${(0, server_renderer_exports.ssrRenderAttr)("title", f.help || void 0)} data-v-8326a9b0>${(0, server_renderer_exports.ssrInterpolate)(f.name)}${(0, server_renderer_exports.ssrInterpolate)(f.required ? " *" : "")}`);
					if (f.member !== "none") _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
						name: "eye",
						class: "ml-1 text-accent-text",
						title: (0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member]
					}, null, _parent));
					else _push(`<!---->`);
					_push(`</dt><dd data-v-8326a9b0>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(FieldInput_default, {
						modelValue: draft.value.fields[f.id],
						"onUpdate:modelValue": ($event) => draft.value.fields[f.id] = $event,
						field: f,
						superusers: __props.data.superusers
					}, null, _parent));
					_push(`</dd></div>`);
				});
				_push(`<!--]--></dl></section>`);
			} else _push(`<!---->`);
			_push(`<p class="m-0 font-mono text-[11px] leading-relaxed text-ink-dim" data-v-8326a9b0> Erstellt ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(__props.wish.createdAt))}<br data-v-8326a9b0> Aktualisiert ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(ticketUpdatedAt)(__props.wish)))}`);
			if (__props.wish.statusChangedAt && (__props.wish.status === "done" || __props.wish.status === "declined")) _push(`<!--[--><br data-v-8326a9b0>Geschlossen ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(__props.wish.statusChangedAt))}<!--]-->`);
			else _push(`<!---->`);
			_push(`</p></div>`);
		};
	}
});
// app/components/ticket/drawer/Details.vue
var _sfc_setup$3 = Details_vue_vue_type_script_setup_true_lang_default.setup;
Details_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/ticket/drawer/Details.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
var Details_default = /*#__PURE__*/ Object.assign(_plugin_vue_export_helper_default(Details_vue_vue_type_script_setup_true_lang_default, [["__scopeId", "data-v-8326a9b0"]]), { __name: "TicketDrawerDetails" });
// app/components/wish/TicketDrawer.vue?vue&type=script&setup=true&lang.ts
var TicketDrawer_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "TicketDrawer",
	__ssrInlineRender: true,
	props: {
		wish: {},
		data: {},
		myId: {}
	},
	emits: [
		"close",
		"saved",
		"deleted",
		"open",
		"config"
	],
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = useToast();
		const cfg = (0, vue_exports.computed)(() => props.data.config);
		const sysOn = (k) => cfg.value.sys[k]?.on !== false;
		const d = (0, vue_exports.ref)(ticketDraftOf(cfg.value, props.wish));
		(0, vue_exports.watch)(() => props.wish, (w, old) => {
			if (!old || old.id !== w.id) d.value = ticketDraftOf(cfg.value, w);
		});
		const nameOf = (id) => props.data.superusers.find((s) => s.id === id)?.name ?? props.wish.assignees.find((a) => a.id === id)?.name ?? "?";
		const idList = (ids) => [...ids].sort((a, b) => a - b).join(",");
		const pullNums = (p) => p.map((x) => x.number).sort((a, b) => a - b).join(",");
		const linkSig = (l) => l.map((x) => `${x.view}:${x.id}`).sort().join(",");
		const stageById = (id) => cfg.value.stages.find((s) => s.id === id) ?? ticketStage(cfg.value, props.wish);
		const fromStage = (0, vue_exports.computed)(() => ticketStage(cfg.value, props.wish));
		const toStage = (0, vue_exports.computed)(() => stageById(d.value.stage));
		const kindFields = (0, vue_exports.computed)(() => fieldsForKind(cfg.value, d.value.kind));
		const changedFields = (0, vue_exports.computed)(() => kindFields.value.filter((f) => !sameFieldValue(d.value.fields[f.id], props.wish.fields[f.id])));
		const addedLinks = (0, vue_exports.computed)(() => d.value.links.filter((l) => !props.wish.links.some((o) => o.id === l.id && o.view === l.view)));
		const removedLinks = (0, vue_exports.computed)(() => props.wish.links.filter((o) => !d.value.links.some((l) => l.id === o.id && l.view === o.view)));
		/** Regel „Duplikat“: dieses Ticket wird beim Speichern abgelehnt */
		const dupRule = (0, vue_exports.computed)(() => {
			const l = addedLinks.value.find((x) => x.view === "duplicates");
			return l && cfg.value.rules.duplicate && props.wish.status !== "done" && props.wish.status !== "declined" && toStage.value.base !== "declined" ? l : null;
		});
		const changes = (0, vue_exports.computed)(() => {
			const w = props.wish;
			const x = d.value;
			const c = cfg.value;
			const out = [];
			const push = (text, sees = false) => out.push({
				text,
				sees
			});
			if (x.kind !== w.kind) push(`Art ${WISH_KIND_LABEL[w.kind]} → ${WISH_KIND_LABEL[x.kind]}: neue Nummer ${WISH_KIND_PREFIX[x.kind]}-…, ${w.key} leitet weiter`, true);
			if (x.title.trim() && x.title.trim() !== w.title) push("Titel", true);
			if (toStage.value.id !== fromStage.value.id) {
				const t = moveCheck.value.transition;
				push(`${t ? `${t.name}: ` : ""}Stand ${fromStage.value.name} → ${toStage.value.name}`, toStage.value.base !== w.status || asking.value);
			}
			if (x.priority !== w.priority) push(`Priorität → ${WISH_PRIORITY_LABEL[x.priority]}`);
			const was = w.assignees.map((a) => a.id);
			const added = x.assigneeIds.filter((id) => !was.includes(id));
			const removed = was.filter((id) => !x.assigneeIds.includes(id));
			if (added.length || removed.length) push(`Zuständig: ${[...added.map((id) => `+ ${nameOf(id)}`), ...removed.map((id) => `− ${nameOf(id)}`)].join(", ")}${added.some((id) => id !== props.myId) ? " (bekommt Nachricht)" : ""}`);
			if (x.component !== w.component) push(`Komponente: ${c.components.find((k) => k.id === x.component)?.name ?? "keine"}`, c.sys.component.member !== "none" && !!x.component);
			if ([...x.labels].sort().join() !== [...w.labels].sort().join()) push("Labels");
			for (const f of changedFields.value) push(f.name, f.member !== "none" && f.type !== "person");
			if (JSON.stringify(x.checklist) !== JSON.stringify(w.checklist)) push(`Checkliste ${x.checklist.filter((i) => i.d).length}/${x.checklist.length}`);
			if (x.epicId !== w.epicId) push(`Epic: ${props.data.epics.find((e) => e.id === x.epicId)?.title ?? "keins"}`);
			if (x.releaseId !== w.releaseId) {
				const r = props.data.releases.find((e) => e.id === x.releaseId);
				push(`Release: ${r?.name ?? "Backlog"}`, c.sys.release.member !== "none" && !!r && r.state !== "live");
			}
			if (x.dueOn !== w.dueOn) push(`Fällig: ${x.dueOn ? `${x.dueOn.slice(8, 10)}.${x.dueOn.slice(5, 7)}.` : "kein Datum"}`);
			if (x.points !== w.points) push(`Schätzung: ${x.points ?? "–"}`);
			if (idList(x.watcherIds) !== idList(w.watcherIds)) push("Beobachter");
			for (const l of addedLinks.value) push(`Verknüpfen: ${TICKET_LINK_LABEL[l.view]} ${l.key}`);
			for (const l of removedLinks.value) push(`Verknüpfung lösen: ${l.key}`);
			for (const p of x.pulls.filter((p) => !w.pulls.some((q) => q.number === p.number))) push(`PR #${p.number} verknüpfen`);
			for (const p of w.pulls.filter((p) => !x.pulls.some((q) => q.number === p.number))) push(`PR #${p.number} lösen`);
			if (x.autoDone !== w.autoDone) push(x.autoDone ? "Automatisch umsetzen, sobald die PRs live sind" : "Nicht automatisch umsetzen");
			const ok = x.files.filter((f) => f.id);
			if (ok.length) {
				const intern = ok.filter((f) => f.internal).length;
				push(`${ok.length} ${ok.length === 1 ? "Datei" : "Dateien"} anhängen${intern ? ` (${intern} nur intern)` : ""}`, ok.length > intern);
			}
			if (x.comment.trim()) push(`${x.internal ? "Interne Notiz" : `Antwort an ${w.by ?? "die Person"}`}: „${x.comment.trim().slice(0, 60)}${x.comment.trim().length > 60 ? " …" : ""}“`, !x.internal);
			return out;
		});
		/** Hinweise auf Regeln, die beim Speichern greifen */
		const ruleNotes = (0, vue_exports.computed)(() => {
			const out = [];
			const w = props.wish;
			if (dupRule.value) out.push(`Regel Duplikat: Stand → Abgelehnt mit Hinweis auf ${dupRule.value.key}`);
			if (toStage.value.base === "progress" && !toStage.value.wait && (w.status === "new" || w.status === "planned") && sysOn("subtasks")) for (const p of presetsFor(cfg.value, d.value.kind, d.value.component).filter((p) => p.auto === "progress")) out.push(`Preset „${p.name}“ kommt automatisch dazu`);
			return out;
		});
		const dirty = (0, vue_exports.computed)(() => changes.value.length > 0);
		const sees = (0, vue_exports.computed)(() => changes.value.filter((c) => c.sees));
		const notifies = (0, vue_exports.computed)(() => !!props.wish.by && !(props.wish.memberId === props.myId) && (sees.value.length > 0 || !!dupRule.value));
		const uploading = (0, vue_exports.computed)(() => d.value.files.some((f) => !f.id && !f.error));
		/** Offene Pflichtpunkte beim Wechsel nach „Im Test“/„Umgesetzt“: fragen nur nach */
		const openReq = (0, vue_exports.computed)(() => toStage.value.id !== fromStage.value.id ? openRequiredFor(d.value.checklist, toStage.value) : []);
		/** Workflow: streng nur Übergänge, Pflichtnachricht (Rückfrage) – wie der Server prüft */
		const moveCheck = (0, vue_exports.computed)(() => checkMove(cfg.value, d.value.kind, fromStage.value.id, toStage.value.id, {
			transitionId: d.value.transition,
			publicComment: !!d.value.comment.trim() && !d.value.internal,
			hasMember: !!props.wish.by && !(props.wish.memberId === props.myId)
		}));
		/** Mit diesem Speichern geht eine Rückfrage an die Person */
		const asking = (0, vue_exports.computed)(() => toStage.value.wait && !fromStage.value.wait && !!props.wish.by && !(props.wish.memberId === props.myId));
		const blockedBy = (0, vue_exports.computed)(() => d.value.links.filter((l) => l.view === "blockedBy" && l.status !== "done" && l.status !== "declined"));
		const epic = (0, vue_exports.computed)(() => sysOn("epic") ? props.data.epics.find((e) => e.id === d.value.epicId) ?? null : null);
		const prq = (0, vue_exports.ref)("");
		const prHits = (0, vue_exports.ref)([]);
		const prError = (0, vue_exports.ref)("");
		let prTimer;
		(0, vue_exports.watch)(prq, (q) => {
			clearTimeout(prTimer);
			prError.value = "";
			if (!q.trim()) {
				prHits.value = [];
				return;
			}
			prTimer = setTimeout(async () => {
				try {
					const r = await $fetch$1("/api/admin/wishes/pulls", { query: { q } });
					prHits.value = r.pulls.filter((p) => !d.value.pulls.some((x) => x.number === p.number));
				} catch (e) {
					prError.value = apiError(e).message;
				}
			}, 250);
		});
		function addPull(p) {
			d.value.pulls = [...d.value.pulls, p];
			prq.value = "";
		}
		function addPullByNumber() {
			const n = Number(prq.value.trim().replace(/^#/, ""));
			if (!Number.isInteger(n) || n <= 0 || d.value.pulls.some((p) => p.number === n)) return;
			addPull(prHits.value.find((p) => p.number === n) ?? {
				number: n,
				title: "",
				url: "",
				state: "unknown"
			});
		}
		/** Nur Geändertes schicken */
		function bodyOf() {
			const w = props.wish;
			const x = d.value;
			const b = {};
			if (x.kind !== w.kind) b.kind = x.kind;
			if (x.title.trim() && x.title.trim() !== w.title) b.title = x.title.trim();
			if (toStage.value.id !== fromStage.value.id) b.stage = toStage.value.id;
			if (b.stage && x.transition) b.transition = x.transition;
			if (x.priority !== w.priority) b.priority = x.priority;
			if (idList(x.assigneeIds) !== idList(w.assignees.map((a) => a.id))) b.assigneeIds = x.assigneeIds;
			if (x.component !== w.component) b.component = x.component;
			if ([...x.labels].sort().join() !== [...w.labels].sort().join()) b.labels = x.labels;
			if (changedFields.value.length) b.fields = Object.fromEntries(changedFields.value.map((f) => [f.id, x.fields[f.id] ?? null]));
			if (JSON.stringify(x.checklist) !== JSON.stringify(w.checklist)) b.checklist = x.checklist;
			if (x.epicId !== w.epicId) b.epicId = x.epicId;
			if (x.releaseId !== w.releaseId) b.releaseId = x.releaseId;
			if (x.dueOn !== w.dueOn) b.dueOn = x.dueOn;
			if (x.points !== w.points) b.points = x.points;
			if (idList(x.watcherIds) !== idList(w.watcherIds)) b.watcherIds = x.watcherIds;
			if (linkSig(x.links) !== linkSig(w.links)) b.links = x.links.map((l) => ({
				view: l.view,
				id: l.id
			}));
			if (pullNums(x.pulls) !== pullNums(w.pulls)) b.pulls = x.pulls.map((p) => p.number);
			if (x.autoDone !== w.autoDone) b.autoDone = x.autoDone;
			if (x.comment.trim()) {
				b.comment = x.comment.trim();
				b.internal = x.internal;
			}
			const files = x.files.filter((f) => f.id).map((f) => ({
				id: f.id,
				internal: f.internal
			}));
			if (files.length) b.files = files;
			return b;
		}
		let resync = false;
		const busy = (0, vue_exports.ref)(false);
		async function save() {
			const w = props.wish;
			busy.value = true;
			try {
				const r = await $fetch$1(`/api/admin/wishes/${w.id}`, {
					method: "PATCH",
					body: bodyOf()
				});
				const pc = r.prComments;
				const prNote = pc?.posted.length ? ` · Kommentar in ${pc.posted.map((n) => `#${n}`).join(", ")}` : "";
				toast.add({
					title: `${r.key} gespeichert · ${r.notified ? `1 Benachrichtigung an ${w.by ?? "die Person"}` : `keine Benachrichtigung an ${w.by ?? "die Person"}`}${prNote}`,
					color: "success"
				});
				if (pc?.failed.length) toast.add({
					title: `Kommentar in ${pc.failed.map((n) => `PR #${n}`).join(", ")} nicht möglich: GitHub-Token mit Schreibrecht fehlt oder GitHub nicht erreichbar.`,
					color: "warning"
				});
				resync = true;
				emit("saved");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				busy.value = false;
			}
		}
		(0, vue_exports.watch)(() => props.wish, (w) => {
			if (!resync) return;
			resync = false;
			d.value = ticketDraftOf(cfg.value, w);
		});
		async function markRead() {
			busy.value = true;
			try {
				await $fetch$1(`/api/admin/wishes/${props.wish.id}`, {
					method: "PATCH",
					body: {}
				});
				emit("saved");
			} finally {
				busy.value = false;
			}
		}
		const confirmFile = (0, vue_exports.ref)(null);
		async function removeFile(id) {
			try {
				await $fetch$1(`/api/admin/wishes/${props.wish.id}/files/${id}`, { method: "DELETE" });
				confirmFile.value = null;
				emit("saved");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			}
		}
		const confirmDelete = (0, vue_exports.ref)(false);
		async function remove() {
			busy.value = true;
			try {
				await $fetch$1(`/api/admin/wishes/${props.wish.id}`, { method: "DELETE" });
				toast.add({
					title: `${props.wish.key} gelöscht.`,
					color: "success"
				});
				emit("deleted");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				busy.value = false;
			}
		}
		const watching = (0, vue_exports.computed)(() => props.myId !== null && d.value.watcherIds.includes(props.myId));
		function toggleWatch() {
			if (props.myId === null) return;
			d.value.watcherIds = watching.value ? d.value.watcherIds.filter((x) => x !== props.myId) : [...d.value.watcherIds, props.myId];
		}
		async function copyLink() {
			const url = `${(void 0).origin}/entwickler/tickets?t=${props.wish.key}`;
			try {
				await (void 0).clipboard.writeText(url);
				toast.add({
					title: `Link kopiert: ${url}`,
					color: "success"
				});
			} catch {
				toast.add({
					title: url,
					color: "neutral"
				});
			}
		}
		const askLeave = (0, vue_exports.ref)(null);
		function leave(to) {
			if (to.open) emit("open", to.open);
			else if (to.config) emit("config");
			else emit("close");
		}
		function tryLeave(to = {}) {
			if (dirty.value && !askLeave.value) {
				askLeave.value = to;
				return;
			}
			askLeave.value = null;
			leave(to);
		}
		const tryClose = () => tryLeave();
		__expose({ tryClose });
		const fileUrl = (id) => `/api/wishes/files/${id}`;
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<aside${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "fixed inset-y-0 right-0 z-50 flex w-[min(1040px,100%)] flex-col border-l border-line bg-surface-100",
				"aria-label": `Ticket ${__props.wish.key}`,
				"data-testid": "wish-drawer"
			}, _attrs))}><div class="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3"><span class="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-muted">`);
			if ((0, vue_exports.unref)(epic)) _push(`<!--[--><span class="truncate font-semibold" style="${(0, server_renderer_exports.ssrRenderStyle)({ color: (0, vue_exports.unref)(epic).color })}">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(epic).title)}</span><span>/</span><!--]-->`);
			else _push(`<!---->`);
			_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishKeyClass)(__props.wish.kind), "font-mono text-[14px] font-medium tracking-[0.04em]"])}" data-testid="wish-drawer-key">${(0, server_renderer_exports.ssrInterpolate)(__props.wish.key)}</span>`);
			if (__props.wish.formerKey) _push(`<span class="text-[12px] text-ink-dim">früher ${(0, server_renderer_exports.ssrInterpolate)(__props.wish.formerKey)}</span>`);
			else _push(`<!---->`);
			_push(`</span><span class="flex-1"></span>`);
			if (sysOn("watchers") && __props.myId !== null) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-pressed": (0, vue_exports.unref)(watching),
				title: "Bei Änderungen eine Glocke bekommen (mit Speichern)",
				"data-testid": "ticket-watch",
				onClick: toggleWatch
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: (0, vue_exports.unref)(watching) ? "eye" : "eye-off" }, null, _parent, _scopeId));
						_push(` Beobachten <span class="font-mono text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(d).watcherIds.length)}</span>`);
					} else return [
						(0, vue_exports.createVNode)(Glyph_default, { name: (0, vue_exports.unref)(watching) ? "eye" : "eye-off" }, null, 8, ["name"]),
						(0, vue_exports.createTextVNode)(" Beobachten "),
						(0, vue_exports.createVNode)("span", { class: "font-mono text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(d).watcherIds.length), 1)
					];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				title: "Link kopieren",
				onClick: copyLink
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "copy" }, null, _parent, _scopeId));
						_push(` Link `);
					} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "copy" }), (0, vue_exports.createTextVNode)(" Link ")];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-label": "Ticket schließen",
				onClick: tryClose
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(` Schließen `);
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent, _scopeId));
					} else return [(0, vue_exports.createTextVNode)(" Schließen "), (0, vue_exports.createVNode)(Glyph_default, { name: "x" })];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
			if ((0, vue_exports.unref)(askLeave)) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
				variant: "warn",
				class: "mx-5 mt-3"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<div class="flex flex-wrap items-center gap-2"${_scopeId}><span class="flex-1"${_scopeId}>Ungespeicherte Änderungen verwerfen?</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							onClick: ($event) => askLeave.value = null
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Weiter bearbeiten `);
								else return [(0, vue_exports.createTextVNode)(" Weiter bearbeiten ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "danger",
							"data-testid": "ticket-discard-leave",
							onClick: ($event) => tryLeave((0, vue_exports.unref)(askLeave))
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Verwerfen `);
								else return [(0, vue_exports.createTextVNode)(" Verwerfen ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</div>`);
					} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
						(0, vue_exports.createVNode)("span", { class: "flex-1" }, "Ungespeicherte Änderungen verwerfen?"),
						(0, vue_exports.createVNode)(Button_default, {
							size: "s",
							onClick: ($event) => askLeave.value = null
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Weiter bearbeiten ")]),
							_: 1
						}, 8, ["onClick"]),
						(0, vue_exports.createVNode)(Button_default, {
							size: "s",
							variant: "danger",
							"data-testid": "ticket-discard-leave",
							onClick: ($event) => tryLeave((0, vue_exports.unref)(askLeave))
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Verwerfen ")]),
							_: 1
						}, 8, ["onClick"])
					])];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`<div class="min-h-0 flex-1 overflow-y-auto"><div class="grid grid-cols-1 gap-5 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_320px]"><div class="flex min-w-0 flex-col gap-5"><div><input${(0, server_renderer_exports.ssrRenderAttr)("value", (0, vue_exports.unref)(d).title)} class="m-0 box-border w-full rounded-sm border border-transparent bg-transparent px-1 py-0.5 font-display text-[24px] leading-tight font-bold text-ink uppercase hover:border-line-control focus:border-accent focus:outline-none" maxlength="140" aria-label="Titel" data-testid="ticket-title"><p class="m-0 mt-1 px-1 font-mono text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_KIND_LABEL)[__props.wish.kind])} · eingereicht von ${(0, server_renderer_exports.ssrInterpolate)(__props.wish.by ?? "Gelöschtes Mitglied")} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(__props.wish.createdAt))}</p></div>`);
			if ((0, vue_exports.unref)(blockedBy).length) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
				variant: "warn",
				"data-testid": "ticket-blocked"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(` Wird blockiert von <!--[-->`);
						ssrRenderList((0, vue_exports.unref)(blockedBy), (l, i) => {
							_push(`<!--[--><button type="button" class="font-mono underline"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(l.key)}</button>${(0, server_renderer_exports.ssrInterpolate)(i < (0, vue_exports.unref)(blockedBy).length - 1 ? ", " : "")}<!--]-->`);
						});
						_push(`<!--]-->: erst danach sinnvoll. `);
					} else return [
						(0, vue_exports.createTextVNode)(" Wird blockiert von "),
						((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(blockedBy), (l, i) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: l.id }, [(0, vue_exports.createVNode)("button", {
								type: "button",
								class: "font-mono underline",
								onClick: ($event) => tryLeave({ open: l.key })
							}, (0, vue_exports.toDisplayString)(l.key), 9, ["onClick"]), (0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(i < (0, vue_exports.unref)(blockedBy).length - 1 ? ", " : ""), 1)], 64);
						}), 128)),
						(0, vue_exports.createTextVNode)(": erst danach sinnvoll. ")
					];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`<section class="overflow-hidden rounded-md border border-line bg-surface-200" data-testid="wish-description"><div class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`BESCHREIBUNG`);
					else return [(0, vue_exports.createTextVNode)("BESCHREIBUNG")];
				}),
				_: 1
			}, _parent));
			_push(`<span class="font-mono text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(__props.wish.by ?? "Gelöschtes Mitglied")} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(__props.wish.createdAt))}</span></div><p class="m-0 px-4 py-3.5 text-[15px] leading-relaxed break-words whitespace-pre-line text-ink">${(0, server_renderer_exports.ssrInterpolate)(__props.wish.body)}</p>`);
			if (__props.wish.page || __props.wish.client) {
				_push(`<dl class="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-t border-line bg-surface-100/60 px-4 py-2.5 text-[12px]">`);
				if (__props.wish.page) {
					_push(`<!--[--><dt class="text-ink-muted"> Seite </dt><dd class="m-0 min-w-0 truncate">`);
					_push(ssrRenderNuxtLink(NuxtLink, {
						to: __props.wish.page,
						class: "font-mono text-accent-text"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.wish.page)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.wish.page), 1)];
						}),
						_: 1
					}, _parent));
					_push(`</dd><!--]-->`);
				} else _push(`<!---->`);
				if (__props.wish.client) {
					_push(`<!--[--><dt class="text-ink-muted"> Umgebung </dt><dd class="m-0 min-w-0 text-ink-soft"${(0, server_renderer_exports.ssrRenderAttr)("title", __props.wish.client.ua)} data-testid="wish-client">${(0, server_renderer_exports.ssrInterpolate)(__props.wish.client.summary)}`);
					if (__props.wish.client.lang || __props.wish.client.dark !== null) _push(`<span class="text-ink-dim"> · ${(0, server_renderer_exports.ssrInterpolate)([__props.wish.client.lang, __props.wish.client.dark === null ? "" : __props.wish.client.dark ? "dunkel" : "hell"].filter(Boolean).join(" · "))}</span>`);
					else _push(`<!---->`);
					_push(`</dd><!--]-->`);
				} else _push(`<!---->`);
				_push(`</dl>`);
			} else _push(`<!---->`);
			_push(`</section>`);
			if (__props.wish.memberReplied) {
				_push(`<div class="flex flex-wrap items-center gap-2 rounded-sm border border-accent bg-accent-soft px-3 py-2 text-[13px]"><span class="flex-1">${(0, server_renderer_exports.ssrInterpolate)(__props.wish.by ?? "Die Person")} hat nachgefragt (siehe Aktivität).</span>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					disabled: (0, vue_exports.unref)(busy),
					"data-testid": "wish-mark-read",
					onClick: markRead
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Als gelesen markieren `);
						else return [(0, vue_exports.createTextVNode)(" Als gelesen markieren ")];
					}),
					_: 1
				}, _parent));
				_push(`</div>`);
			} else _push(`<!---->`);
			if (sysOn("subtasks")) _push((0, server_renderer_exports.ssrRenderComponent)(Checklist_default, {
				draft: (0, vue_exports.unref)(d),
				"onUpdate:draft": ($event) => (0, vue_exports.isRef)(d) ? d.value = $event : null,
				data: __props.data
			}, null, _parent));
			else _push(`<!---->`);
			if (sysOn("links")) _push((0, server_renderer_exports.ssrRenderComponent)(Links_default, {
				draft: (0, vue_exports.unref)(d),
				"onUpdate:draft": ($event) => (0, vue_exports.isRef)(d) ? d.value = $event : null,
				data: __props.data,
				wish: __props.wish,
				onOpen: (key) => tryLeave({ open: key })
			}, null, _parent));
			else _push(`<!---->`);
			_push(`<section class="flex flex-col gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`PULL REQUESTS`);
					else return [(0, vue_exports.createTextVNode)("PULL REQUESTS")];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(d).pulls.length) {
				_push(`<ul class="m-0 flex list-none flex-col gap-1.5 p-0"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(d).pulls, (p) => {
					_push(`<li class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-sm border border-line bg-bg px-2.5 py-2 text-[13px]" data-testid="wish-pull">`);
					if (p.url) _push(`<a${(0, server_renderer_exports.ssrRenderAttr)("href", p.url)} target="_blank" rel="noopener" class="font-mono text-accent-text">#${(0, server_renderer_exports.ssrInterpolate)(p.number)}</a>`);
					else _push(`<span class="font-mono text-accent-text">#${(0, server_renderer_exports.ssrInterpolate)(p.number)}</span>`);
					_push(`<span class="truncate">${(0, server_renderer_exports.ssrInterpolate)(p.title || "Titel unbekannt")}</span><span class="flex items-center gap-1.5">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: (0, vue_exports.unref)(wishPullVariant)(p.state)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_PULL_LABEL)[p.state])}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_PULL_LABEL)[p.state]), 1)];
						}),
						_: 2
					}, _parent));
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						variant: "ghost",
						"aria-label": `PR #${p.number} lösen`,
						onClick: ($event) => (0, vue_exports.unref)(d).pulls = (0, vue_exports.unref)(d).pulls.filter((x) => x.number !== p.number)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent, _scopeId));
							else return [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })];
						}),
						_: 2
					}, _parent));
					_push(`</span></li>`);
				});
				_push(`<!--]--></ul>`);
			} else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: (0, vue_exports.unref)(prq),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(prq) ? prq.value = $event : null,
				size: "s",
				type: "search",
				placeholder: "PR verknüpfen: Nummer oder Titel",
				"aria-label": "PR suchen",
				"data-testid": "wish-pull-search",
				onKeydown: addPullByNumber
			}, null, _parent));
			if ((0, vue_exports.unref)(prError)) _push(`<p class="m-0 text-[12px] text-danger-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(prError))} Mit Enter lässt sich eine PR-Nummer trotzdem verknüpfen. </p>`);
			else _push(`<!---->`);
			if ((0, vue_exports.unref)(prHits).length) {
				_push(`<ul class="m-0 flex list-none flex-col rounded-sm border border-line-control bg-surface-200 p-0"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(prHits), (p) => {
					_push(`<li class="border-t border-line first:border-t-0"><button type="button" class="flex w-full items-center gap-2 px-2.5 py-2 text-left text-[13px] hover:bg-surface-300" data-testid="wish-pull-hit"><span class="font-mono text-accent-text">#${(0, server_renderer_exports.ssrInterpolate)(p.number)}</span><span class="flex-1 truncate">${(0, server_renderer_exports.ssrInterpolate)(p.title)}</span>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: (0, vue_exports.unref)(wishPullVariant)(p.state)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_PULL_LABEL)[p.state])}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_PULL_LABEL)[p.state]), 1)];
						}),
						_: 2
					}, _parent));
					_push(`</button></li>`);
				});
				_push(`<!--]--></ul>`);
			} else _push(`<!---->`);
			if ((0, vue_exports.unref)(d).pulls.length) _push(`<label class="flex items-start gap-2 text-[13px] text-ink-soft"><input${(0, server_renderer_exports.ssrRenderDynamicModel)("checkbox", (0, vue_exports.unref)(d).autoDone, void 0)} type="checkbox" class="mt-0.5" data-testid="wish-auto-done"><span>Sobald alle PRs live sind: automatisch auf <b>Umgesetzt</b> setzen und ${(0, server_renderer_exports.ssrInterpolate)(__props.wish.by ?? "die Person")} einmal benachrichtigen</span></label>`);
			else _push(`<!---->`);
			_push(`</section><section class="flex flex-col gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`ANHÄNGE`);
					else return [(0, vue_exports.createTextVNode)("ANHÄNGE")];
				}),
				_: 1
			}, _parent));
			if (__props.wish.files.length) {
				_push(`<ul class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2 p-0"><!--[-->`);
				ssrRenderList(__props.wish.files, (f) => {
					_push(`<li class="flex flex-col gap-1 rounded-sm border border-line bg-bg p-1.5 text-[12px]" data-testid="wish-file"><a${(0, server_renderer_exports.ssrRenderAttr)("href", fileUrl(f.id))} target="_blank" rel="noopener" class="flex flex-col gap-1 text-ink-soft no-underline">`);
					if (f.mime.startsWith("image/")) _push(`<img${(0, server_renderer_exports.ssrRenderAttr)("src", fileUrl(f.id))} alt="" loading="lazy" class="h-16 w-full rounded-xs object-cover">`);
					else _push(`<span class="grid h-16 place-items-center rounded-xs bg-surface-300 font-mono text-[10px] tracking-[0.08em] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((f.name.split(".").pop() || "").toUpperCase().slice(0, 4))}</span>`);
					_push(`<span class="truncate">${(0, server_renderer_exports.ssrInterpolate)(f.name)}</span></a><span class="text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(f.by ?? "–")} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtBytes)(f.bytes))}</span>`);
					if (f.internal) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: "gold",
						class: "self-start"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` INTERN `);
							else return [(0, vue_exports.createTextVNode)(" INTERN ")];
						}),
						_: 2
					}, _parent));
					else _push(`<!---->`);
					if ((0, vue_exports.unref)(confirmFile) !== f.id) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						variant: "ghost",
						class: "min-h-7 text-[11px]",
						"aria-label": `${f.name} löschen`,
						onClick: ($event) => confirmFile.value = f.id
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Löschen `);
							else return [(0, vue_exports.createTextVNode)(" Löschen ")];
						}),
						_: 2
					}, _parent));
					else _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						variant: "danger",
						class: "min-h-7 text-[11px]",
						onClick: ($event) => removeFile(f.id)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Wirklich löschen `);
							else return [(0, vue_exports.createTextVNode)(" Wirklich löschen ")];
						}),
						_: 2
					}, _parent));
					_push(`</li>`);
				});
				_push(`<!--]--></ul>`);
			} else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(FilePicker_default, {
				modelValue: (0, vue_exports.unref)(d).files,
				"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).files = $event,
				"with-internal": ""
			}, null, _parent));
			_push(`</section>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Activity_default, {
				draft: (0, vue_exports.unref)(d),
				"onUpdate:draft": ($event) => (0, vue_exports.isRef)(d) ? d.value = $event : null,
				data: __props.data,
				wish: __props.wish,
				"my-id": __props.myId,
				onChanged: ($event) => emit("saved")
			}, null, _parent));
			_push(`</div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Details_default, {
				draft: (0, vue_exports.unref)(d),
				"onUpdate:draft": ($event) => (0, vue_exports.isRef)(d) ? d.value = $event : null,
				data: __props.data,
				wish: __props.wish,
				"my-id": __props.myId,
				class: "lg:sticky lg:top-0 lg:self-start",
				onConfig: ($event) => tryLeave({ config: true })
			}, null, _parent));
			_push(`</div></div><div class="border-t border-line bg-surface-100 px-5 py-3">`);
			if ((0, vue_exports.unref)(moveCheck).error) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
				variant: "warn",
				class: "mb-2",
				"data-testid": "ticket-move-error"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(moveCheck).error)}${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(moveCheck).needsComment ? ` Schreib sie unter Aktivität (nicht als interne Notiz).` : "")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(moveCheck).error) + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(moveCheck).needsComment ? ` Schreib sie unter Aktivität (nicht als interne Notiz).` : ""), 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if ((0, vue_exports.unref)(openReq).length) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
				variant: "warn",
				class: "mb-2",
				"data-testid": "ticket-open-required"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(openReq).length)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(openReq).length === 1 ? "Pflichtpunkt" : "Pflichtpunkte")} offen für „${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(toStage).name)}“: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(openReq).map((x) => x.t).join(" · "))}. Speichern geht trotzdem und steht im Verlauf. `);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(openReq).length) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(openReq).length === 1 ? "Pflichtpunkt" : "Pflichtpunkte") + " offen für „" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(toStage).name) + "“: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(openReq).map((x) => x.t).join(" · ")) + ". Speichern geht trotzdem und steht im Verlauf. ", 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if ((0, vue_exports.unref)(dirty)) {
				_push(`<div class="mb-2 flex max-h-32 flex-col gap-0.5 overflow-y-auto rounded-sm border border-accent bg-accent-soft px-3 py-2 text-[13px]" data-testid="wish-changes"><span><b>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(changes).length)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(changes).length === 1 ? "Änderung" : "Änderungen")}:</b> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(changes).map((c) => c.text).join(" · "))}</span><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(ruleNotes), (n) => {
					_push(`<span class="text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(n)}</span>`);
				});
				_push(`<!--]--><span class="text-accent-text" data-testid="wish-notify-line">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent));
				_push(` ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(notifies) ? `genau 1 Benachrichtigung an ${__props.wish.by}${(0, vue_exports.unref)(asking) ? " („Rückfrage an dich“)" : ""}${(0, vue_exports.unref)(sees).length ? ` (${(0, vue_exports.unref)(sees).map((c) => c.text.split(":")[0]).join(", ")})` : ""}` : `keine Benachrichtigung an ${__props.wish.by ?? "die einreichende Person"}`)}</span></div>`);
			} else _push(`<!---->`);
			_push(`<div class="flex flex-wrap items-center gap-2">`);
			if (!(0, vue_exports.unref)(confirmDelete)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				variant: "danger",
				onClick: ($event) => confirmDelete.value = true
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Ticket löschen `);
					else return [(0, vue_exports.createTextVNode)(" Ticket löschen ")];
				}),
				_: 1
			}, _parent));
			else {
				_push(`<!--[-->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					variant: "ghost",
					onClick: ($event) => confirmDelete.value = false
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Abbrechen `);
						else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					variant: "danger",
					disabled: (0, vue_exports.unref)(busy),
					"data-testid": "wish-delete-confirm",
					onClick: remove
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Wirklich löschen `);
						else return [(0, vue_exports.createTextVNode)(" Wirklich löschen ")];
					}),
					_: 1
				}, _parent));
				_push(`<!--]-->`);
			}
			if (!(0, vue_exports.unref)(dirty)) _push(`<span class="text-[12px] text-ink-dim">Nichts geändert.</span>`);
			else _push(`<!---->`);
			_push(`<span class="flex-1"></span>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				disabled: !(0, vue_exports.unref)(dirty) || (0, vue_exports.unref)(busy),
				onClick: ($event) => d.value = (0, vue_exports.unref)(ticketDraftOf)((0, vue_exports.unref)(cfg), __props.wish)
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Verwerfen `);
					else return [(0, vue_exports.createTextVNode)(" Verwerfen ")];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				variant: "primary",
				disabled: !(0, vue_exports.unref)(dirty) || (0, vue_exports.unref)(busy) || (0, vue_exports.unref)(uploading) || !!(0, vue_exports.unref)(moveCheck).error,
				"data-testid": "wish-save",
				onClick: save
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(uploading) ? "Lädt hoch …" : "Speichern")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(uploading) ? "Lädt hoch …" : "Speichern"), 1)];
				}),
				_: 1
			}, _parent));
			_push(`</div></div></aside>`);
		};
	}
});
// app/components/wish/TicketDrawer.vue
var _sfc_setup$2 = TicketDrawer_vue_vue_type_script_setup_true_lang_default.setup;
TicketDrawer_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/wish/TicketDrawer.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var TicketDrawer_default = Object.assign(TicketDrawer_vue_vue_type_script_setup_true_lang_default, { __name: "WishTicketDrawer" });
// app/components/wish/CreateDialog.vue?vue&type=script&setup=true&lang.ts
var LINK_HINT = "https://…";
var CreateDialog_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "CreateDialog",
	__ssrInlineRender: true,
	props: {
		data: {},
		superusers: {},
		myId: {}
	},
	emits: ["close", "created"],
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		useToast();
		const sus = (0, vue_exports.computed)(() => props.superusers ?? props.data?.superusers ?? []);
		const cfg = (0, vue_exports.computed)(() => props.data?.config ?? null);
		const sysOn = (k) => !!cfg.value?.sys[k].on;
		const tplOf = (k) => cfg.value?.templates[k] ?? "";
		const START = [
			"new",
			"planned",
			"progress"
		];
		const d = (0, vue_exports.reactive)({
			kind: "wish",
			title: "",
			body: tplOf("wish"),
			status: "new",
			priority: "mid",
			assigneeIds: sus.value.some((s) => s.id === props.myId) ? [props.myId] : [],
			files: [],
			preset: "",
			component: "",
			epicId: "",
			releaseId: "",
			dueOn: "",
			points: "",
			labels: []
		});
		const presets = (0, vue_exports.computed)(() => cfg.value ? presetsFor(cfg.value, d.kind, d.component || null) : []);
		const chosen = (0, vue_exports.computed)(() => presets.value.find((p) => p.id === d.preset) ?? null);
		const autoProgress = (0, vue_exports.computed)(() => presets.value.find((p) => p.auto === "progress" && p.id !== d.preset) ?? null);
		const autoCreate = (0, vue_exports.computed)(() => presets.value.filter((p) => p.auto === "create" && p.id !== d.preset));
		const epics = (0, vue_exports.computed)(() => (props.data?.epics ?? []).filter((e) => !e.closed));
		const releases = (0, vue_exports.computed)(() => (props.data?.releases ?? []).filter((r) => r.state !== "live"));
		const fields = (0, vue_exports.computed)(() => cfg.value ? fieldsForKind(cfg.value, d.kind) : []);
		const untouched = () => {
			const b = d.body.trim();
			return !b || b === tplOf(d.kind).trim() || (cfg.value?.presets ?? []).some((p) => p.body && b === p.body.trim());
		};
		(0, vue_exports.watch)(() => d.kind, (k, old) => {
			if (!(!untouched() && d.body.trim() !== tplOf(old).trim())) d.body = tplOf(k);
		});
		(0, vue_exports.watch)(presets, (list) => {
			if (d.preset && !list.some((p) => p.id === d.preset)) d.preset = "";
		});
		function pickPreset(id) {
			const wasUntouched = untouched();
			d.preset = id;
			const p = chosen.value;
			if (p?.priority) d.priority = p.priority;
			if (wasUntouched) d.body = p?.body || tplOf(d.kind);
		}
		const vals = (0, vue_exports.reactive)({});
		const multi = (0, vue_exports.reactive)({});
		const flag = (0, vue_exports.reactive)({});
		function toggleMulti(id, o, on) {
			const cur = multi[id] ?? [];
			multi[id] = on ? [...cur, o] : cur.filter((x) => x !== o);
		}
		const choices = (f) => f.type === "person" ? sus.value.map((su) => ({
			value: String(su.id),
			label: su.name
		})) : f.options.map((o) => ({
			value: o,
			label: o
		}));
		const inputType = (t) => t === "number" ? "number" : t === "date" ? "date" : t === "link" ? "url" : "text";
		const busy = (0, vue_exports.ref)(false);
		const uploading = (0, vue_exports.computed)(() => d.files.some((f) => !f.id && !f.error));
		const ready = (0, vue_exports.computed)(() => d.title.trim().length >= 3 && !!d.body.trim() && !uploading.value && !busy.value);
		const dirty = (0, vue_exports.computed)(() => !!d.title.trim() || !untouched() || d.files.length > 0);
		const askClose = (0, vue_exports.ref)(false);
		function tryClose() {
			if (dirty.value && !askClose.value) askClose.value = true;
			else emit("close");
		}
		__expose({ tryClose });
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4" }, _attrs))}><form class="flex w-[min(720px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5" role="dialog" aria-modal="true" aria-label="Neues Ticket" data-testid="wish-create-dialog"><div class="flex items-center gap-3">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`NEUES TICKET`);
					else return [(0, vue_exports.createTextVNode)("NEUES TICKET")];
				}),
				_: 1
			}, _parent));
			_push(`<span class="flex-1"></span>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-label": "Schließen",
				onClick: tryClose
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Schließen ✕ `);
					else return [(0, vue_exports.createTextVNode)(" Schließen ✕ ")];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
			if ((0, vue_exports.unref)(askClose)) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<div class="flex flex-wrap items-center gap-2"${_scopeId}><span class="flex-1"${_scopeId}>Entwurf verwerfen?</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							onClick: ($event) => askClose.value = false
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Weiter schreiben `);
								else return [(0, vue_exports.createTextVNode)(" Weiter schreiben ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "danger",
							onClick: ($event) => emit("close")
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Verwerfen `);
								else return [(0, vue_exports.createTextVNode)(" Verwerfen ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</div>`);
					} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
						(0, vue_exports.createVNode)("span", { class: "flex-1" }, "Entwurf verwerfen?"),
						(0, vue_exports.createVNode)(Button_default, {
							size: "s",
							onClick: ($event) => askClose.value = false
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Weiter schreiben ")]),
							_: 1
						}, 8, ["onClick"]),
						(0, vue_exports.createVNode)(Button_default, {
							size: "s",
							variant: "danger",
							onClick: ($event) => emit("close")
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Verwerfen ")]),
							_: 1
						}, 8, ["onClick"])
					])];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`<div class="grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Art"><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(WISH_KIND_OPTIONS), (k) => {
				_push(`<button type="button" role="radio"${(0, server_renderer_exports.ssrRenderAttr)("aria-checked", (0, vue_exports.unref)(d).kind === k.key)} class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(d).kind === k.key ? "border-accent shadow-[inset_0_0_0_1px_var(--accent)]" : "border-line-control hover:border-line-strong", "flex cursor-pointer items-center gap-2 rounded-md border bg-bg px-3.5 py-2.5 text-left font-sans text-[14px] font-semibold text-ink"])}"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `wish-create-kind-${k.key}`)}>${(0, server_renderer_exports.ssrInterpolate)(k.label)}<span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishKeyClass)(k.key), "ml-auto font-mono text-[10px]"])}">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_KIND_PREFIX)[k.key])}</span></button>`);
			});
			_push(`<!--]--></div>`);
			if ((0, vue_exports.unref)(presets).length) {
				_push(`<div class="flex flex-col gap-1.5 text-[13px] text-ink-muted"><span>Preset</span><div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Preset">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					role: "radio",
					"aria-checked": !(0, vue_exports.unref)(d).preset,
					variant: !(0, vue_exports.unref)(d).preset ? "primary" : "secondary",
					"data-testid": "wish-create-preset-none",
					onClick: ($event) => pickPreset("")
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` keins `);
						else return [(0, vue_exports.createTextVNode)(" keins ")];
					}),
					_: 1
				}, _parent));
				_push(`<!--[-->`);
				ssrRenderList((0, vue_exports.unref)(presets), (p) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						key: p.id,
						size: "s",
						role: "radio",
						"aria-checked": (0, vue_exports.unref)(d).preset === p.id,
						variant: (0, vue_exports.unref)(d).preset === p.id ? "primary" : "secondary",
						"data-testid": `wish-create-preset-${p.id}`,
						onClick: ($event) => pickPreset(p.id)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(p.name)} <span class="font-mono text-[10px] opacity-70"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(p.items.length)}</span>`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(p.name) + " ", 1), (0, vue_exports.createVNode)("span", { class: "font-mono text-[10px] opacity-70" }, (0, vue_exports.toDisplayString)(p.items.length), 1)];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]--></div>`);
				if ((0, vue_exports.unref)(chosen)) _push(`<p class="m-0 text-[12px] text-ink-dim" data-testid="wish-create-preset-preview"> Checkliste: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(chosen).items.map((it) => it.t + (it.req ? " *" : "")).join(" · "))}${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(chosen).note ? ` (${(0, vue_exports.unref)(chosen).note})` : "")}</p>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(autoProgress)) _push(`<p class="m-0 text-[12px] text-ink-dim"> „${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(autoProgress).name)}“ kommt automatisch beim Wechsel nach „In Arbeit“. </p>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(autoCreate).length) _push(`<p class="m-0 text-[12px] text-ink-dim"> Beim Anlegen kommt automatisch dazu: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(autoCreate).map((p) => `„${p.name}“`).join(", "))}. </p>`);
				else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Titel" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).title,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).title = $event,
						required: "",
						minlength: "3",
						maxlength: "160",
						placeholder: (0, vue_exports.unref)(d).kind === "bug" ? "z. B. Slot lässt sich nicht tauschen" : "Kurz zusammengefasst",
						"data-testid": "wish-create-title"
					}, null, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).title,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).title = $event,
						required: "",
						minlength: "3",
						maxlength: "160",
						placeholder: (0, vue_exports.unref)(d).kind === "bug" ? "z. B. Slot lässt sich nicht tauschen" : "Kurz zusammengefasst",
						"data-testid": "wish-create-title"
					}, null, 8, [
						"modelValue",
						"onUpdate:modelValue",
						"placeholder"
					])];
				}),
				_: 1
			}, _parent));
			_push(`<div class="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">`);
			if (sysOn("component") && (0, vue_exports.unref)(cfg)) _push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
				label: "Komponente",
				size: "s"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).component,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).component = $event,
						as: "select",
						size: "s",
						"data-testid": "wish-create-component"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<option value=""${_scopeId}> keine </option><!--[-->`);
								ssrRenderList((0, vue_exports.unref)(cfg).components, (c) => {
									_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", c.id)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.name)}</option>`);
								});
								_push(`<!--]-->`);
							} else return [(0, vue_exports.createVNode)("option", { value: "" }, " keine "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(cfg).components, (c) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
									key: c.id,
									value: c.id
								}, (0, vue_exports.toDisplayString)(c.name), 9, ["value"]);
							}), 128))];
						}),
						_: 1
					}, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).component,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).component = $event,
						as: "select",
						size: "s",
						"data-testid": "wish-create-component"
					}, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " keine "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(cfg).components, (c) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
								key: c.id,
								value: c.id
							}, (0, vue_exports.toDisplayString)(c.name), 9, ["value"]);
						}), 128))]),
						_: 1
					}, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
				label: "Stand",
				size: "s"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).status,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).status = $event,
						as: "select",
						size: "s",
						"data-testid": "wish-create-status"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<!--[-->`);
								ssrRenderList(START, (st) => {
									_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", st)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_STATUS_LABEL)[st])}</option>`);
								});
								_push(`<!--]-->`);
							} else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(START, (st) => {
								return (0, vue_exports.createVNode)("option", {
									key: st,
									value: st
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_STATUS_LABEL)[st]), 9, ["value"]);
							}), 64))];
						}),
						_: 1
					}, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).status,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).status = $event,
						as: "select",
						size: "s",
						"data-testid": "wish-create-status"
					}, {
						default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(START, (st) => {
							return (0, vue_exports.createVNode)("option", {
								key: st,
								value: st
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_STATUS_LABEL)[st]), 9, ["value"]);
						}), 64))]),
						_: 1
					}, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
				label: "Priorität",
				size: "s"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).priority,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).priority = $event,
						as: "select",
						size: "s",
						"data-testid": "wish-create-priority"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<!--[-->`);
								ssrRenderList((0, vue_exports.unref)(WISH_PRIORITIES), (p) => {
									_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", p)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[p])}</option>`);
								});
								_push(`<!--]-->`);
							} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_PRIORITIES), (p) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
									key: p,
									value: p
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[p]), 9, ["value"]);
							}), 128))];
						}),
						_: 1
					}, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).priority,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).priority = $event,
						as: "select",
						size: "s",
						"data-testid": "wish-create-priority"
					}, {
						default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(WISH_PRIORITIES), (p) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
								key: p,
								value: p
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(WISH_PRIORITY_LABEL)[p]), 9, ["value"]);
						}), 128))]),
						_: 1
					}, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			if (sysOn("epic")) _push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
				label: "Epic",
				size: "s"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).epicId,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).epicId = $event,
						as: "select",
						size: "s",
						"data-testid": "wish-create-epic"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<option value=""${_scopeId}> keins </option><!--[-->`);
								ssrRenderList((0, vue_exports.unref)(epics), (e) => {
									_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", e.id)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(e.key)} · ${(0, server_renderer_exports.ssrInterpolate)(e.title)}</option>`);
								});
								_push(`<!--]-->`);
							} else return [(0, vue_exports.createVNode)("option", { value: "" }, " keins "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(epics), (e) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
									key: e.id,
									value: e.id
								}, (0, vue_exports.toDisplayString)(e.key) + " · " + (0, vue_exports.toDisplayString)(e.title), 9, ["value"]);
							}), 128))];
						}),
						_: 1
					}, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).epicId,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).epicId = $event,
						as: "select",
						size: "s",
						"data-testid": "wish-create-epic"
					}, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " keins "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(epics), (e) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
								key: e.id,
								value: e.id
							}, (0, vue_exports.toDisplayString)(e.key) + " · " + (0, vue_exports.toDisplayString)(e.title), 9, ["value"]);
						}), 128))]),
						_: 1
					}, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (sysOn("release")) _push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
				label: "Release",
				size: "s"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).releaseId,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).releaseId = $event,
						as: "select",
						size: "s",
						"data-testid": "wish-create-release"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<option value=""${_scopeId}> Backlog </option><!--[-->`);
								ssrRenderList((0, vue_exports.unref)(releases), (r) => {
									_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", r.id)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.name)}${(0, server_renderer_exports.ssrInterpolate)(r.state === "next" ? " (nächstes Update)" : "")}</option>`);
								});
								_push(`<!--]-->`);
							} else return [(0, vue_exports.createVNode)("option", { value: "" }, " Backlog "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(releases), (r) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
									key: r.id,
									value: r.id
								}, (0, vue_exports.toDisplayString)(r.name) + (0, vue_exports.toDisplayString)(r.state === "next" ? " (nächstes Update)" : ""), 9, ["value"]);
							}), 128))];
						}),
						_: 1
					}, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).releaseId,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).releaseId = $event,
						as: "select",
						size: "s",
						"data-testid": "wish-create-release"
					}, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " Backlog "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(releases), (r) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
								key: r.id,
								value: r.id
							}, (0, vue_exports.toDisplayString)(r.name) + (0, vue_exports.toDisplayString)(r.state === "next" ? " (nächstes Update)" : ""), 9, ["value"]);
						}), 128))]),
						_: 1
					}, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (sysOn("due")) _push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
				label: "Fällig",
				size: "s"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).dueOn,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).dueOn = $event,
						type: "date",
						size: "s",
						"data-testid": "wish-create-due"
					}, null, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).dueOn,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).dueOn = $event,
						type: "date",
						size: "s",
						"data-testid": "wish-create-due"
					}, null, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (sysOn("points")) _push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
				label: "Schätzung (Punkte)",
				size: "s"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).points,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).points = $event,
						type: "number",
						min: "0",
						max: "999",
						step: "1",
						size: "s",
						"data-testid": "wish-create-points"
					}, null, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).points,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).points = $event,
						type: "number",
						min: "0",
						max: "999",
						step: "1",
						size: "s",
						"data-testid": "wish-create-points"
					}, null, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`</div>`);
			if (sysOn("labels") && (0, vue_exports.unref)(cfg)?.labels.length) {
				_push(`<div class="flex flex-col gap-1.5 text-[13px] text-ink-muted"><span>Labels</span><div class="flex flex-wrap gap-1.5" data-testid="wish-create-labels"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(cfg).labels, (l) => {
					_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(d).labels.includes(l) ? "border-accent bg-accent-soft text-accent-text" : "border-line-strong text-ink-muted hover:text-ink", "cursor-pointer rounded-xs border px-2 py-0.5 font-mono text-[11px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(d).labels.includes(l))}> #${(0, server_renderer_exports.ssrInterpolate)(l)}</button>`);
				});
				_push(`<!--]--></div></div>`);
			} else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Beschreibung" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).body,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).body = $event,
						as: "textarea",
						rows: "6",
						required: "",
						maxlength: "5000",
						placeholder: (0, vue_exports.unref)(d).kind === "bug" ? "Was passiert, wie lässt es sich nachstellen, was wäre richtig?" : "Worum geht es, was soll am Ende gehen?",
						"data-testid": "wish-create-body"
					}, null, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(d).body,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).body = $event,
						as: "textarea",
						rows: "6",
						required: "",
						maxlength: "5000",
						placeholder: (0, vue_exports.unref)(d).kind === "bug" ? "Was passiert, wie lässt es sich nachstellen, was wäre richtig?" : "Worum geht es, was soll am Ende gehen?",
						"data-testid": "wish-create-body"
					}, null, 8, [
						"modelValue",
						"onUpdate:modelValue",
						"placeholder"
					])];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(fields).length) {
				_push(`<div class="flex flex-col gap-2">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`WEITERE FELDER`);
						else return [(0, vue_exports.createTextVNode)("WEITERE FELDER")];
					}),
					_: 1
				}, _parent));
				_push(`<div class="grid grid-cols-1 gap-3 sm:grid-cols-2"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(fields), (f) => {
					_push(`<!--[-->`);
					if (f.type === "multi") {
						_push(`<fieldset class="m-0 flex flex-col gap-1 border-0 p-0 text-[12px] text-ink-muted"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `wish-create-field-${f.id}`)}><legend class="mb-1 flex items-center gap-1.5 p-0">${(0, server_renderer_exports.ssrInterpolate)(f.name)}${(0, server_renderer_exports.ssrInterpolate)(f.required ? " *" : "")}`);
						if (f.member !== "none") _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
							name: "eye",
							class: "text-accent-text",
							title: (0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member]
						}, null, _parent));
						else _push(`<!---->`);
						if (f.member !== "none") _push(`<span class="sr-only">(${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member])})</span>`);
						else _push(`<!---->`);
						_push(`</legend><div class="flex flex-wrap gap-x-3 gap-y-1.5"><!--[-->`);
						ssrRenderList(f.options, (o) => {
							_push(`<label class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-ink-soft">`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Check_default, {
								class: "size-4",
								checked: ((0, vue_exports.unref)(multi)[f.id] ?? []).includes(o),
								onChange: ($event) => toggleMulti(f.id, o, $event.target.checked)
							}, null, _parent));
							_push(` ${(0, server_renderer_exports.ssrInterpolate)(o)}</label>`);
						});
						_push(`<!--]--></div>`);
						if (f.help) _push(`<span class="text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(f.help)}</span>`);
						else _push(`<!---->`);
						_push(`</fieldset>`);
					} else if (f.type === "bool") {
						_push(`<div class="flex flex-col justify-end gap-1"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `wish-create-field-${f.id}`)}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(CheckLabel_default, {
							modelValue: (0, vue_exports.unref)(flag)[f.id],
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(flag)[f.id] = $event
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push(`${(0, server_renderer_exports.ssrInterpolate)(f.name)}${(0, server_renderer_exports.ssrInterpolate)(f.required ? " *" : "")}`);
									if (f.member !== "none") _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
										name: "eye",
										class: "text-accent-text",
										title: (0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member]
									}, null, _parent, _scopeId));
									else _push(`<!---->`);
									if (f.member !== "none") _push(`<span class="sr-only"${_scopeId}>(${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member])})</span>`);
									else _push(`<!---->`);
								} else return [
									(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.name) + (0, vue_exports.toDisplayString)(f.required ? " *" : ""), 1),
									f.member !== "none" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Glyph_default, {
										key: 0,
										name: "eye",
										class: "text-accent-text",
										title: (0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member]
									}, null, 8, ["title"])) : (0, vue_exports.createCommentVNode)("", true),
									f.member !== "none" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 1,
										class: "sr-only"
									}, "(" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member]) + ")", 1)) : (0, vue_exports.createCommentVNode)("", true)
								];
							}),
							_: 2
						}, _parent));
						if (f.help) _push(`<span class="text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(f.help)}</span>`);
						else _push(`<!---->`);
						_push(`</div>`);
					} else _push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
						size: "s",
						hint: f.help,
						class: f.type === "long" ? "sm:col-span-2" : "",
						"data-testid": `wish-create-field-${f.id}`
					}, {
						label: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<span class="flex items-center gap-1.5"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.name)}${(0, server_renderer_exports.ssrInterpolate)(f.required ? " *" : "")}`);
								if (f.member !== "none") _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
									name: "eye",
									class: "text-accent-text",
									title: (0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member]
								}, null, _parent, _scopeId));
								else _push(`<!---->`);
								if (f.member !== "none") _push(`<span class="sr-only"${_scopeId}>(${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member])})</span>`);
								else _push(`<!---->`);
								_push(`</span>`);
							} else return [(0, vue_exports.createVNode)("span", { class: "flex items-center gap-1.5" }, [
								(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.name) + (0, vue_exports.toDisplayString)(f.required ? " *" : ""), 1),
								f.member !== "none" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Glyph_default, {
									key: 0,
									name: "eye",
									class: "text-accent-text",
									title: (0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member]
								}, null, 8, ["title"])) : (0, vue_exports.createCommentVNode)("", true),
								f.member !== "none" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 1,
									class: "sr-only"
								}, "(" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(TICKET_VISIBILITY_LABEL)[f.member]) + ")", 1)) : (0, vue_exports.createCommentVNode)("", true)
							])];
						}),
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								if (f.type === "select" || f.type === "person") _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: (0, vue_exports.unref)(vals)[f.id],
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(vals)[f.id] = $event,
									as: "select",
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push(`<option value=""${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.type === "person" ? "niemand" : "bitte wählen")}</option><!--[-->`);
											ssrRenderList(choices(f), (o) => {
												_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", o.value)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(o.label)}</option>`);
											});
											_push(`<!--]-->`);
										} else return [(0, vue_exports.createVNode)("option", { value: "" }, (0, vue_exports.toDisplayString)(f.type === "person" ? "niemand" : "bitte wählen"), 1), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(choices(f), (o) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
												key: o.value,
												value: o.value
											}, (0, vue_exports.toDisplayString)(o.label), 9, ["value"]);
										}), 128))];
									}),
									_: 2
								}, _parent, _scopeId));
								else if (f.type === "long") _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: (0, vue_exports.unref)(vals)[f.id],
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(vals)[f.id] = $event,
									as: "textarea",
									rows: "3",
									maxlength: "2000"
								}, null, _parent, _scopeId));
								else _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: (0, vue_exports.unref)(vals)[f.id],
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(vals)[f.id] = $event,
									size: "s",
									type: inputType(f.type),
									maxlength: f.type === "text" ? 300 : f.type === "link" ? 500 : void 0,
									step: f.type === "number" ? "any" : void 0,
									placeholder: f.type === "link" ? LINK_HINT : void 0
								}, null, _parent, _scopeId));
							} else return [f.type === "select" || f.type === "person" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
								key: 0,
								modelValue: (0, vue_exports.unref)(vals)[f.id],
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(vals)[f.id] = $event,
								as: "select",
								size: "s"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, (0, vue_exports.toDisplayString)(f.type === "person" ? "niemand" : "bitte wählen"), 1), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(choices(f), (o) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: o.value,
										value: o.value
									}, (0, vue_exports.toDisplayString)(o.label), 9, ["value"]);
								}), 128))]),
								_: 2
							}, 1032, ["modelValue", "onUpdate:modelValue"])) : f.type === "long" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
								key: 1,
								modelValue: (0, vue_exports.unref)(vals)[f.id],
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(vals)[f.id] = $event,
								as: "textarea",
								rows: "3",
								maxlength: "2000"
							}, null, 8, ["modelValue", "onUpdate:modelValue"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
								key: 2,
								modelValue: (0, vue_exports.unref)(vals)[f.id],
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(vals)[f.id] = $event,
								size: "s",
								type: inputType(f.type),
								maxlength: f.type === "text" ? 300 : f.type === "link" ? 500 : void 0,
								step: f.type === "number" ? "any" : void 0,
								placeholder: f.type === "link" ? LINK_HINT : void 0
							}, null, 8, [
								"modelValue",
								"onUpdate:modelValue",
								"type",
								"maxlength",
								"step",
								"placeholder"
							]))];
						}),
						_: 2
					}, _parent));
					_push(`<!--]-->`);
				});
				_push(`<!--]--></div><p class="m-0 flex items-center gap-1.5 text-[12px] text-ink-dim">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
					name: "eye",
					class: "text-accent-text"
				}, null, _parent));
				_push(` = die einreichende Person sieht den Wert unter „Feedback &amp; Wünsche“. </p></div>`);
			} else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
				label: "Zuständig",
				size: "s"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Assignees_default, {
						modelValue: (0, vue_exports.unref)(d).assigneeIds,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).assigneeIds = $event,
						superusers: (0, vue_exports.unref)(sus),
						"my-id": __props.myId,
						testid: "wish-create-assignee"
					}, null, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Assignees_default, {
						modelValue: (0, vue_exports.unref)(d).assigneeIds,
						"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).assigneeIds = $event,
						superusers: (0, vue_exports.unref)(sus),
						"my-id": __props.myId,
						testid: "wish-create-assignee"
					}, null, 8, [
						"modelValue",
						"onUpdate:modelValue",
						"superusers",
						"my-id"
					])];
				}),
				_: 1
			}, _parent));
			_push(`<div class="flex flex-col gap-1.5"><span class="text-[13px] text-ink-muted">Dateien (optional)</span>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(FilePicker_default, {
				modelValue: (0, vue_exports.unref)(d).files,
				"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(d).files = $event,
				hint: "Screenshot hierher ziehen, mit Strg+V einfügen oder"
			}, null, _parent));
			_push(`</div><p class="m-0 text-[12px] text-ink-muted">`);
			if (sysOn("component")) _push(`<!--[--> Komponente mit Standard-Zuständigen trägt diese ein (Regel). <!--]-->`);
			else _push(`<!---->`);
			_push(` Anlegende = Einreichende, keine Nachricht. Du siehst das Ticket auch unter „Feedback &amp; Wünsche“. </p><div class="flex justify-end gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, { onClick: tryClose }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Abbrechen `);
					else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				type: "submit",
				variant: "primary",
				disabled: !(0, vue_exports.unref)(ready),
				"data-testid": "wish-create-submit"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(uploading) ? "Lädt hoch …" : "Ticket anlegen")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(uploading) ? "Lädt hoch …" : "Ticket anlegen"), 1)];
				}),
				_: 1
			}, _parent));
			_push(`</div></form></div>`);
		};
	}
});
// app/components/wish/CreateDialog.vue
var _sfc_setup$1 = CreateDialog_vue_vue_type_script_setup_true_lang_default.setup;
CreateDialog_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/wish/CreateDialog.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var CreateDialog_default = Object.assign(CreateDialog_vue_vue_type_script_setup_true_lang_default, { __name: "WishCreateDialog" });
// app/pages/entwickler/tickets.vue?vue&type=script&setup=true&lang.ts
var tickets_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "tickets",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Tickets · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const toast = useToast();
		const route = useRoute();
		const router = useRouter();
		const { me } = useAuth();
		const myId = (0, vue_exports.computed)(() => me.value && "member" in me.value && me.value.member ? me.value.member.id : null);
		const navCount = useState("portal-wish-count", () => 0);
		const { data, refresh, error } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/admin/wishes", "$qf2k527dNf")), __temp = await __temp, __restore(), __temp);
		(0, vue_exports.watch)(() => data.value?.counts.new, (n) => n !== void 0 && (navCount.value = n), { immediate: true });
		const cfg = (0, vue_exports.computed)(() => data.value?.config);
		const sysOn = (k) => cfg.value?.sys[k]?.on !== false;
		const VIEWS = [
			"board",
			"list",
			"backlog",
			"config"
		];
		const view = (0, vue_exports.computed)({
			get: () => VIEWS.includes(route.query.v) ? route.query.v : "board",
			set: (v) => {
				const { v: _v, ...rest } = route.query;
				router.replace({ query: v === "board" ? rest : {
					...rest,
					v
				} });
			}
		});
		const isOpen = (w) => w.status !== "done" && w.status !== "declined";
		const tabs = (0, vue_exports.computed)(() => [
			{
				key: "board",
				label: `Board ${(data.value?.wishes ?? []).filter(isOpen).length}`
			},
			{
				key: "list",
				label: `Liste ${(data.value?.wishes ?? []).length}`
			},
			{
				key: "backlog",
				label: "Backlog & Releases"
			},
			{
				key: "config",
				label: "Konfiguration"
			}
		]);
		const kind = (0, vue_exports.ref)("");
		const archive = (0, vue_exports.ref)(false);
		const search = (0, vue_exports.ref)("");
		const emptyFilter = () => ({
			mine: false,
			unassigned: false,
			open: false,
			assignee: [],
			component: [],
			priority: [],
			labels: [],
			epic: [],
			release: []
		});
		const f = (0, vue_exports.ref)(emptyFilter());
		/** als TicketFilter (nur Gesetztes; Art aus der Leiste) */
		const filter = (0, vue_exports.computed)(() => {
			const x = f.value;
			const out = {};
			if (x.mine) out.mine = true;
			if (x.unassigned) out.unassigned = true;
			if (x.open) out.open = true;
			for (const k of [
				"assignee",
				"component",
				"priority",
				"labels",
				"epic",
				"release"
			]) if (x[k].length) out[k] = [...x[k]];
			if (kind.value) out.kind = [kind.value];
			return out;
		});
		const visible = (0, vue_exports.computed)(() => {
			const d = data.value;
			if (!d) return [];
			return d.wishes.filter((w) => ticketMatches(d, w, filter.value, search.value, myId.value));
		});
		const kinds = (0, vue_exports.computed)(() => [{
			key: "",
			label: "Alle",
			prefix: "",
			n: (data.value?.wishes ?? []).filter(isOpen).length
		}, ...WISH_KIND_OPTIONS.map((k) => ({
			key: k.key,
			label: k.label,
			prefix: WISH_KIND_PREFIX[k.key],
			n: (data.value?.wishes ?? []).filter((w) => w.kind === k.key && isOpen(w)).length
		}))]);
		const opts = (0, vue_exports.computed)(() => {
			const d = data.value;
			if (!d) return null;
			return {
				assignee: [...d.superusers, ...d.wishes.flatMap((w) => w.assignees).filter((a, i, all) => !d.superusers.some((s) => s.id === a.id) && all.findIndex((b) => b.id === a.id) === i)].map((p) => ({
					value: p.id,
					label: `${p.name}${p.id === myId.value ? " (ich)" : ""}`
				})),
				component: d.config.components.map((c) => ({
					value: c.id,
					label: c.name
				})),
				priority: [...WISH_PRIORITIES].reverse().map((p) => ({
					value: p,
					label: WISH_PRIORITY_LABEL[p]
				})),
				labels: [.../* @__PURE__ */ new Set([...d.config.labels, ...d.wishes.flatMap((w) => w.labels)])].sort().map((l) => ({
					value: l,
					label: `#${l}`
				})),
				epic: d.epics.map((e) => ({
					value: e.id,
					label: `${e.key} · ${e.title}`
				})),
				release: d.releases.map((r) => ({
					value: r.id,
					label: r.name
				}))
			};
		});
		const LIST_LABEL = {
			assignee: "Zuständig",
			component: "Komponente",
			priority: "Priorität",
			labels: "Label",
			epic: "Epic",
			release: "Release"
		};
		function clearKey(k) {
			f.value = {
				...f.value,
				[k]: emptyFilter()[k]
			};
		}
		const chips = (0, vue_exports.computed)(() => {
			const o = opts.value;
			if (!o) return [];
			const out = [];
			for (const k of Object.keys(LIST_LABEL)) {
				const vals = f.value[k];
				if (!vals.length) continue;
				const names = vals.map((v) => o[k].find((x) => x.value === v)?.label ?? String(v));
				out.push({
					key: k,
					text: `${LIST_LABEL[k]} = ${names.join(" oder ")}`,
					clear: () => clearKey(k)
				});
			}
			if (f.value.mine) out.push({
				key: "mine",
				text: "Mir zugewiesen",
				clear: () => clearKey("mine")
			});
			if (f.value.unassigned) out.push({
				key: "unassigned",
				text: "Ohne Zuständige",
				clear: () => clearKey("unassigned")
			});
			if (f.value.open) out.push({
				key: "open",
				text: "Nur offene",
				clear: () => clearKey("open")
			});
			return out;
		});
		const anyFilter = (0, vue_exports.computed)(() => chips.value.length > 0);
		const savedOpen = (0, vue_exports.ref)(false);
		const savedRoot = (0, vue_exports.ref)(null);
		const savedFilters = (0, vue_exports.computed)(() => (cfg.value?.filters ?? []).filter((x) => x.ownerId === null || x.ownerId === myId.value));
		function applyFilter(x) {
			const e = emptyFilter();
			f.value = {
				...e,
				mine: !!x.mine,
				unassigned: !!x.unassigned,
				open: !!x.open,
				assignee: [...x.assignee ?? []],
				component: [...x.component ?? []],
				priority: [...x.priority ?? []],
				labels: [...x.labels ?? []],
				epic: [...x.epic ?? []],
				release: [...x.release ?? []]
			};
			kind.value = x.kind?.length === 1 ? x.kind[0] : "";
			savedOpen.value = false;
		}
		const naming = (0, vue_exports.ref)(null);
		const savingFilter = (0, vue_exports.ref)(false);
		async function putFilters(filters) {
			if (!cfg.value) return;
			savingFilter.value = true;
			try {
				await $fetch$1("/api/admin/tickets/config", {
					method: "PUT",
					body: {
						...cfg.value,
						filters
					}
				});
				await refresh();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				savingFilter.value = false;
			}
		}
		async function saveFilter() {
			const n = naming.value;
			if (!n || !n.name.trim() || !cfg.value) return;
			const { kind: k, ...rest } = filter.value;
			await putFilters([...cfg.value.filters, {
				id: newCfgId("flt"),
				name: n.name.trim().slice(0, 60),
				ownerId: n.shared ? null : myId.value,
				filter: {
					...rest,
					...k ? { kind: k } : {}
				}
			}]);
			toast.add({
				title: `Filter „${n.name.trim()}“ gespeichert${n.shared ? " (für alle Superuser)" : ""}`,
				color: "success"
			});
			naming.value = null;
		}
		async function deleteFilter(id) {
			if (!cfg.value) return;
			await putFilters(cfg.value.filters.filter((x) => x.id !== id));
		}
		const selId = (0, vue_exports.ref)(null);
		const sel = (0, vue_exports.computed)(() => data.value?.wishes.find((w) => w.id === selId.value) ?? null);
		function open(w) {
			selId.value = w.id;
			router.replace({ query: {
				...route.query,
				t: w.key
			} });
		}
		function openKey(key) {
			const up = key.toUpperCase();
			const w = data.value?.wishes.find((x) => x.key === up || x.formerKey === up);
			if (w) open(w);
			else toast.add({
				title: `${key} nicht gefunden.`,
				color: "warning"
			});
		}
		function close() {
			selId.value = null;
			const { t: _t, ...rest } = route.query;
			router.replace({ query: rest });
		}
		(0, vue_exports.watch)([() => route.query.t, data], ([t]) => {
			if (typeof t !== "string" || !data.value) return;
			const up = t.toUpperCase();
			const w = data.value.wishes.find((x) => x.key === up || x.formerKey === up);
			if (w) selId.value = w.id;
		}, { immediate: true });
		const drawer = (0, vue_exports.ref)(null);
		function toConfig() {
			close();
			view.value = "config";
		}
		const creating = (0, vue_exports.ref)(false);
		const createDialog = (0, vue_exports.ref)(null);
		async function onCreated(key) {
			creating.value = false;
			await refresh();
			const w = data.value?.wishes.find((x) => x.key === key);
			if (w) open(w);
		}
		const searchBox = (0, vue_exports.ref)(null);
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "Tickets" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(error)) _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "p-6 text-ink-muted" }, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Nur Superuser. `);
								else return [(0, vue_exports.createTextVNode)(" Nur Superuser. ")];
							}),
							_: 1
						}, _parent, _scopeId));
						else if ((0, vue_exports.unref)(data) && (0, vue_exports.unref)(cfg)) {
							_push(`<div class="flex flex-col gap-4" data-testid="admin-wishes"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Tabs_default, {
								modelValue: (0, vue_exports.unref)(view),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(view) ? view.value = $event : null,
								items: (0, vue_exports.unref)(tabs),
								label: "Ansicht",
								"testid-prefix": "ticket-tab-"
							}, null, _parent, _scopeId));
							if ((0, vue_exports.unref)(view) !== "config") {
								_push(`<!--[--><div class="flex flex-wrap items-center gap-2"${_scopeId}><div class="inline-flex flex-wrap overflow-hidden rounded-sm border border-line-control" role="group" aria-label="Art"${_scopeId}><!--[-->`);
								ssrRenderList((0, vue_exports.unref)(kinds), (k) => {
									_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(kind) === k.key ? "bg-surface-300 text-ink" : "text-ink-muted", "min-h-9 px-3 text-[13px] font-semibold"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(kind) === k.key)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `wish-kind-filter-${k.key || "all"}`)}${_scopeId}>`);
									if (k.prefix) _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(wishKeyClass)(k.key), "font-mono text-[12px]"])}"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(k.prefix)}</span>`);
									else _push(`<!---->`);
									_push(` ${(0, server_renderer_exports.ssrInterpolate)(k.label)} <span class="font-mono text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(k.n)}</span></button>`);
								});
								_push(`<!--]--></div>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									"aria-pressed": (0, vue_exports.unref)(f).mine,
									"data-testid": "ticket-filter-mine",
									onClick: ($event) => (0, vue_exports.unref)(f).mine = !(0, vue_exports.unref)(f).mine
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Nur mir zugewiesen `);
										else return [(0, vue_exports.createTextVNode)(" Nur mir zugewiesen ")];
									}),
									_: 1
								}, _parent, _scopeId));
								if ((0, vue_exports.unref)(opts)) {
									_push(`<!--[-->`);
									_push((0, server_renderer_exports.ssrRenderComponent)(FilterMenu_default, {
										modelValue: (0, vue_exports.unref)(f).assignee,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).assignee = $event,
										label: "Zuständig",
										options: (0, vue_exports.unref)(opts).assignee,
										testid: "ticket-filter-assignee"
									}, null, _parent, _scopeId));
									if (sysOn("component")) _push((0, server_renderer_exports.ssrRenderComponent)(FilterMenu_default, {
										modelValue: (0, vue_exports.unref)(f).component,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).component = $event,
										label: "Komponente",
										options: (0, vue_exports.unref)(opts).component,
										testid: "ticket-filter-component"
									}, null, _parent, _scopeId));
									else _push(`<!---->`);
									_push((0, server_renderer_exports.ssrRenderComponent)(FilterMenu_default, {
										modelValue: (0, vue_exports.unref)(f).priority,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).priority = $event,
										label: "Priorität",
										options: (0, vue_exports.unref)(opts).priority,
										testid: "ticket-filter-priority"
									}, null, _parent, _scopeId));
									if (sysOn("labels")) _push((0, server_renderer_exports.ssrRenderComponent)(FilterMenu_default, {
										modelValue: (0, vue_exports.unref)(f).labels,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).labels = $event,
										label: "Label",
										options: (0, vue_exports.unref)(opts).labels,
										testid: "ticket-filter-labels"
									}, null, _parent, _scopeId));
									else _push(`<!---->`);
									if (sysOn("epic")) _push((0, server_renderer_exports.ssrRenderComponent)(FilterMenu_default, {
										modelValue: (0, vue_exports.unref)(f).epic,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).epic = $event,
										label: "Epic",
										options: (0, vue_exports.unref)(opts).epic,
										testid: "ticket-filter-epic"
									}, null, _parent, _scopeId));
									else _push(`<!---->`);
									if (sysOn("release")) _push((0, server_renderer_exports.ssrRenderComponent)(FilterMenu_default, {
										modelValue: (0, vue_exports.unref)(f).release,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).release = $event,
										label: "Release",
										options: (0, vue_exports.unref)(opts).release,
										testid: "ticket-filter-release"
									}, null, _parent, _scopeId));
									else _push(`<!---->`);
									_push(`<!--]-->`);
								} else _push(`<!---->`);
								_push(`<div class="relative"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									variant: "ghost",
									"aria-expanded": (0, vue_exports.unref)(savedOpen),
									"data-testid": "ticket-saved-filters",
									onClick: ($event) => savedOpen.value = !(0, vue_exports.unref)(savedOpen)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` ★ Gespeicherte Filter <span class="text-ink-dim"${_scopeId}>▾</span>`);
										else return [(0, vue_exports.createTextVNode)(" ★ Gespeicherte Filter "), (0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "▾")];
									}),
									_: 1
								}, _parent, _scopeId));
								if ((0, vue_exports.unref)(savedOpen)) {
									_push(`<div class="absolute top-full left-0 z-30 mt-1 flex max-h-96 min-w-64 flex-col overflow-y-auto rounded-md border border-line-control bg-surface-200 p-1 shadow-lg" role="menu" data-testid="ticket-saved-filters-menu"${_scopeId}>`);
									if (!(0, vue_exports.unref)(savedFilters).length) _push(`<p class="m-0 px-2 py-1.5 text-[12px] text-ink-dim"${_scopeId}> Noch keine. Filter setzen und „Als Filter speichern“. </p>`);
									else _push(`<!---->`);
									_push(`<!--[-->`);
									ssrRenderList((0, vue_exports.unref)(savedFilters), (s) => {
										_push(`<div class="flex items-center gap-1 rounded-xs hover:bg-surface-300"${_scopeId}><button type="button" class="flex-1 px-2 py-1.5 text-left text-[13px] text-ink-soft" role="menuitem"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `ticket-saved-${s.id}`)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(s.name)}`);
										if (s.ownerId === null) _push(`<span class="text-[11px] text-ink-dim"${_scopeId}> · für alle</span>`);
										else _push(`<!---->`);
										_push(`</button>`);
										if (s.ownerId === (0, vue_exports.unref)(myId) || s.ownerId === null) {
											_push(`<button type="button" class="grid size-7 place-items-center rounded-xs text-ink-dim hover:text-danger-text"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Filter ${s.name} löschen`)}${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, vue_exports.unref)(savingFilter)) ? " disabled" : ""}${_scopeId}>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "trash" }, null, _parent, _scopeId));
											_push(`</button>`);
										} else _push(`<!---->`);
										_push(`</div>`);
									});
									_push(`<!--]--></div>`);
								} else _push(`<!---->`);
								_push(`</div>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									ref_key: "searchBox",
									ref: searchBox,
									modelValue: (0, vue_exports.unref)(search),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
									size: "s",
									type: "search",
									placeholder: "Suchen: Titel, Name, BUG-7, #231, Label …  ( / )",
									class: "ml-auto w-[min(330px,100%)]",
									"aria-label": "Suchen",
									"data-testid": "ticket-search"
								}, null, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									variant: "primary",
									"data-testid": "wish-create",
									onClick: ($event) => creating.value = true
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` + Neues Ticket <span class="font-mono text-[10px] opacity-70"${_scopeId}>C</span>`);
										else return [(0, vue_exports.createTextVNode)(" + Neues Ticket "), (0, vue_exports.createVNode)("span", { class: "font-mono text-[10px] opacity-70" }, "C")];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`</div>`);
								if ((0, vue_exports.unref)(anyFilter)) {
									_push(`<div class="-mt-1 flex flex-wrap items-center gap-1.5"${_scopeId}><!--[-->`);
									ssrRenderList((0, vue_exports.unref)(chips), (c) => {
										_push(`<span class="inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface-200 py-0.5 pr-1 pl-2.5 text-[12px] text-ink-soft" data-testid="ticket-filter-chip"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.text)} <button type="button" class="grid size-5 place-items-center rounded-full text-ink-muted hover:bg-surface-300 hover:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Filter ${c.text} entfernen`)}${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent, _scopeId));
										_push(`</button></span>`);
									});
									_push(`<!--]-->`);
									if ((0, vue_exports.unref)(anyFilter)) {
										_push(`<!--[-->`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "s",
											variant: "ghost",
											"data-testid": "ticket-filter-clear",
											onClick: ($event) => f.value = emptyFilter()
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Alle Filter entfernen `);
												else return [(0, vue_exports.createTextVNode)(" Alle Filter entfernen ")];
											}),
											_: 1
										}, _parent, _scopeId));
										if (!(0, vue_exports.unref)(naming)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "s",
											variant: "ghost",
											"data-testid": "ticket-filter-save",
											onClick: ($event) => naming.value = {
												name: "",
												shared: false
											}
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` ★ Als Filter speichern `);
												else return [(0, vue_exports.createTextVNode)(" ★ Als Filter speichern ")];
											}),
											_: 1
										}, _parent, _scopeId));
										else {
											_push(`<span class="inline-flex flex-wrap items-center gap-2"${_scopeId}>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
												modelValue: (0, vue_exports.unref)(naming).name,
												"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(naming).name = $event,
												size: "s",
												maxlength: "60",
												placeholder: "Name des Filters",
												"aria-label": "Name des Filters",
												"data-testid": "ticket-filter-name",
												onKeydown: saveFilter
											}, null, _parent, _scopeId));
											_push(`<label class="inline-flex items-center gap-1.5 text-[12px] text-ink-soft"${_scopeId}>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(Check_default, {
												class: "size-4",
												checked: (0, vue_exports.unref)(naming).shared,
												onChange: ($event) => (0, vue_exports.unref)(naming).shared = $event.target.checked
											}, null, _parent, _scopeId));
											_push(` für alle Superuser </label>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
												size: "s",
												variant: "primary",
												disabled: !(0, vue_exports.unref)(naming).name.trim() || (0, vue_exports.unref)(savingFilter),
												"data-testid": "ticket-filter-name-save",
												onClick: saveFilter
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Speichern `);
													else return [(0, vue_exports.createTextVNode)(" Speichern ")];
												}),
												_: 1
											}, _parent, _scopeId));
											_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
												size: "s",
												variant: "ghost",
												onClick: ($event) => naming.value = null
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Abbrechen `);
													else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
												}),
												_: 1
											}, _parent, _scopeId));
											_push(`</span>`);
										}
										_push(`<!--]-->`);
									} else _push(`<!---->`);
									_push(`</div>`);
								} else _push(`<!---->`);
								_push(`<!--]-->`);
							} else _push(`<!---->`);
							if (!(0, vue_exports.unref)(data).wishes.length && (0, vue_exports.unref)(view) !== "config") _push(`<p class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"${_scopeId}> Noch keine Tickets. Mitglieder reichen über den Knopf „Feedback“ im Seitenkopf ein, Superuser legen mit „Neues Ticket“ direkt an. </p>`);
							else _push(`<!---->`);
							if ((0, vue_exports.unref)(view) === "board") _push((0, server_renderer_exports.ssrRenderComponent)(Board_default, {
								archive: (0, vue_exports.unref)(archive),
								"onUpdate:archive": ($event) => (0, vue_exports.isRef)(archive) ? archive.value = $event : null,
								data: (0, vue_exports.unref)(data),
								visible: (0, vue_exports.unref)(visible),
								"my-id": (0, vue_exports.unref)(myId),
								"sel-id": (0, vue_exports.unref)(selId),
								onOpen: open,
								onChanged: ($event) => (0, vue_exports.unref)(refresh)()
							}, null, _parent, _scopeId));
							else if ((0, vue_exports.unref)(view) === "list") _push((0, server_renderer_exports.ssrRenderComponent)(List_default, {
								data: (0, vue_exports.unref)(data),
								visible: (0, vue_exports.unref)(visible),
								"my-id": (0, vue_exports.unref)(myId),
								onOpen: open,
								onChanged: ($event) => (0, vue_exports.unref)(refresh)()
							}, null, _parent, _scopeId));
							else if ((0, vue_exports.unref)(view) === "backlog") _push((0, server_renderer_exports.ssrRenderComponent)(Backlog_default, {
								data: (0, vue_exports.unref)(data),
								visible: (0, vue_exports.unref)(visible),
								"my-id": (0, vue_exports.unref)(myId),
								onOpen: open,
								onChanged: ($event) => (0, vue_exports.unref)(refresh)()
							}, null, _parent, _scopeId));
							else _push((0, server_renderer_exports.ssrRenderComponent)(Config_default, {
								data: (0, vue_exports.unref)(data),
								"my-id": (0, vue_exports.unref)(myId),
								onSaved: ($event) => (0, vue_exports.unref)(refresh)()
							}, null, _parent, _scopeId));
							_push(`</div>`);
						} else _push(`<!---->`);
						(0, server_renderer_exports.ssrRenderTeleport)(_push, (_push) => {
							if ((0, vue_exports.unref)(sel) && (0, vue_exports.unref)(data)) {
								_push(`<!--[--><div class="fixed inset-0 z-40 bg-black/50" aria-hidden="true"${_scopeId}></div>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(TicketDrawer_default, {
									ref_key: "drawer",
									ref: drawer,
									wish: (0, vue_exports.unref)(sel),
									data: (0, vue_exports.unref)(data),
									"my-id": (0, vue_exports.unref)(myId),
									onClose: close,
									onSaved: ($event) => (0, vue_exports.unref)(refresh)(),
									onDeleted: ($event) => {
										close();
										(0, vue_exports.unref)(refresh)();
									},
									onOpen: openKey,
									onConfig: toConfig
								}, null, _parent, _scopeId));
								_push(`<!--]-->`);
							} else _push(`<!---->`);
							if ((0, vue_exports.unref)(creating) && (0, vue_exports.unref)(data)) _push((0, server_renderer_exports.ssrRenderComponent)(CreateDialog_default, {
								ref_key: "createDialog",
								ref: createDialog,
								data: (0, vue_exports.unref)(data),
								superusers: (0, vue_exports.unref)(data).superusers,
								"my-id": (0, vue_exports.unref)(myId),
								onClose: ($event) => creating.value = false,
								onCreated
							}, null, _parent, _scopeId));
							else _push(`<!---->`);
						}, "body", false, _parent);
					} else return [(0, vue_exports.unref)(error) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Card_default, {
						key: 0,
						class: "p-6 text-ink-muted"
					}, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nur Superuser. ")]),
						_: 1
					})) : (0, vue_exports.unref)(data) && (0, vue_exports.unref)(cfg) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-4",
						"data-testid": "admin-wishes"
					}, [
						(0, vue_exports.createVNode)(Tabs_default, {
							modelValue: (0, vue_exports.unref)(view),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(view) ? view.value = $event : null,
							items: (0, vue_exports.unref)(tabs),
							label: "Ansicht",
							"testid-prefix": "ticket-tab-"
						}, null, 8, [
							"modelValue",
							"onUpdate:modelValue",
							"items"
						]),
						(0, vue_exports.unref)(view) !== "config" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [
							(0, vue_exports.createVNode)("div", {
								class: "inline-flex flex-wrap overflow-hidden rounded-sm border border-line-control",
								role: "group",
								"aria-label": "Art"
							}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(kinds), (k) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
									key: k.key,
									type: "button",
									class: ["min-h-9 px-3 text-[13px] font-semibold", (0, vue_exports.unref)(kind) === k.key ? "bg-surface-300 text-ink" : "text-ink-muted"],
									"aria-pressed": (0, vue_exports.unref)(kind) === k.key,
									"data-testid": `wish-kind-filter-${k.key || "all"}`,
									onClick: ($event) => kind.value = k.key
								}, [
									k.prefix ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 0,
										class: ["font-mono text-[12px]", (0, vue_exports.unref)(wishKeyClass)(k.key)]
									}, (0, vue_exports.toDisplayString)(k.prefix), 3)) : (0, vue_exports.createCommentVNode)("", true),
									(0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(k.label) + " ", 1),
									(0, vue_exports.createVNode)("span", { class: "font-mono text-ink-dim" }, (0, vue_exports.toDisplayString)(k.n), 1)
								], 10, [
									"aria-pressed",
									"data-testid",
									"onClick"
								]);
							}), 128))]),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								"aria-pressed": (0, vue_exports.unref)(f).mine,
								"data-testid": "ticket-filter-mine",
								onClick: ($event) => (0, vue_exports.unref)(f).mine = !(0, vue_exports.unref)(f).mine
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nur mir zugewiesen ")]),
								_: 1
							}, 8, ["aria-pressed", "onClick"]),
							(0, vue_exports.unref)(opts) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [
								(0, vue_exports.createVNode)(FilterMenu_default, {
									modelValue: (0, vue_exports.unref)(f).assignee,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).assignee = $event,
									label: "Zuständig",
									options: (0, vue_exports.unref)(opts).assignee,
									testid: "ticket-filter-assignee"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"options"
								]),
								sysOn("component") ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(FilterMenu_default, {
									key: 0,
									modelValue: (0, vue_exports.unref)(f).component,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).component = $event,
									label: "Komponente",
									options: (0, vue_exports.unref)(opts).component,
									testid: "ticket-filter-component"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"options"
								])) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.createVNode)(FilterMenu_default, {
									modelValue: (0, vue_exports.unref)(f).priority,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).priority = $event,
									label: "Priorität",
									options: (0, vue_exports.unref)(opts).priority,
									testid: "ticket-filter-priority"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"options"
								]),
								sysOn("labels") ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(FilterMenu_default, {
									key: 1,
									modelValue: (0, vue_exports.unref)(f).labels,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).labels = $event,
									label: "Label",
									options: (0, vue_exports.unref)(opts).labels,
									testid: "ticket-filter-labels"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"options"
								])) : (0, vue_exports.createCommentVNode)("", true),
								sysOn("epic") ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(FilterMenu_default, {
									key: 2,
									modelValue: (0, vue_exports.unref)(f).epic,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).epic = $event,
									label: "Epic",
									options: (0, vue_exports.unref)(opts).epic,
									testid: "ticket-filter-epic"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"options"
								])) : (0, vue_exports.createCommentVNode)("", true),
								sysOn("release") ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(FilterMenu_default, {
									key: 3,
									modelValue: (0, vue_exports.unref)(f).release,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(f).release = $event,
									label: "Release",
									options: (0, vue_exports.unref)(opts).release,
									testid: "ticket-filter-release"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"options"
								])) : (0, vue_exports.createCommentVNode)("", true)
							], 64)) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)("div", {
								ref_key: "savedRoot",
								ref: savedRoot,
								class: "relative"
							}, [(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "ghost",
								"aria-expanded": (0, vue_exports.unref)(savedOpen),
								"data-testid": "ticket-saved-filters",
								onClick: ($event) => savedOpen.value = !(0, vue_exports.unref)(savedOpen)
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" ★ Gespeicherte Filter "), (0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "▾")]),
								_: 1
							}, 8, ["aria-expanded", "onClick"]), (0, vue_exports.unref)(savedOpen) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: 0,
								class: "absolute top-full left-0 z-30 mt-1 flex max-h-96 min-w-64 flex-col overflow-y-auto rounded-md border border-line-control bg-surface-200 p-1 shadow-lg",
								role: "menu",
								"data-testid": "ticket-saved-filters-menu"
							}, [!(0, vue_exports.unref)(savedFilters).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 px-2 py-1.5 text-[12px] text-ink-dim"
							}, " Noch keine. Filter setzen und „Als Filter speichern“. ")) : (0, vue_exports.createCommentVNode)("", true), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(savedFilters), (s) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
									key: s.id,
									class: "flex items-center gap-1 rounded-xs hover:bg-surface-300"
								}, [(0, vue_exports.createVNode)("button", {
									type: "button",
									class: "flex-1 px-2 py-1.5 text-left text-[13px] text-ink-soft",
									role: "menuitem",
									"data-testid": `ticket-saved-${s.id}`,
									onClick: ($event) => applyFilter(s.filter)
								}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(s.name), 1), s.ownerId === null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 0,
									class: "text-[11px] text-ink-dim"
								}, " · für alle")) : (0, vue_exports.createCommentVNode)("", true)], 8, ["data-testid", "onClick"]), s.ownerId === (0, vue_exports.unref)(myId) || s.ownerId === null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
									key: 0,
									type: "button",
									class: "grid size-7 place-items-center rounded-xs text-ink-dim hover:text-danger-text",
									"aria-label": `Filter ${s.name} löschen`,
									disabled: (0, vue_exports.unref)(savingFilter),
									onClick: ($event) => deleteFilter(s.id)
								}, [(0, vue_exports.createVNode)(Glyph_default, { name: "trash" })], 8, [
									"aria-label",
									"disabled",
									"onClick"
								])) : (0, vue_exports.createCommentVNode)("", true)]);
							}), 128))])) : (0, vue_exports.createCommentVNode)("", true)], 512),
							(0, vue_exports.createVNode)(Input_default, {
								ref_key: "searchBox",
								ref: searchBox,
								modelValue: (0, vue_exports.unref)(search),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
								size: "s",
								type: "search",
								placeholder: "Suchen: Titel, Name, BUG-7, #231, Label …  ( / )",
								class: "ml-auto w-[min(330px,100%)]",
								"aria-label": "Suchen",
								"data-testid": "ticket-search"
							}, null, 8, ["modelValue", "onUpdate:modelValue"]),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "primary",
								"data-testid": "wish-create",
								onClick: ($event) => creating.value = true
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" + Neues Ticket "), (0, vue_exports.createVNode)("span", { class: "font-mono text-[10px] opacity-70" }, "C")]),
								_: 1
							}, 8, ["onClick"])
						]), (0, vue_exports.unref)(anyFilter) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "-mt-1 flex flex-wrap items-center gap-1.5"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(chips), (c) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: c.key,
								class: "inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface-200 py-0.5 pr-1 pl-2.5 text-[12px] text-ink-soft",
								"data-testid": "ticket-filter-chip"
							}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.text) + " ", 1), (0, vue_exports.createVNode)("button", {
								type: "button",
								class: "grid size-5 place-items-center rounded-full text-ink-muted hover:bg-surface-300 hover:text-ink",
								"aria-label": `Filter ${c.text} entfernen`,
								onClick: ($event) => c.clear()
							}, [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })], 8, ["aria-label", "onClick"])]);
						}), 128)), (0, vue_exports.unref)(anyFilter) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)(Button_default, {
							size: "s",
							variant: "ghost",
							"data-testid": "ticket-filter-clear",
							onClick: ($event) => f.value = emptyFilter()
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Alle Filter entfernen ")]),
							_: 1
						}, 8, ["onClick"]), !(0, vue_exports.unref)(naming) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
							key: 0,
							size: "s",
							variant: "ghost",
							"data-testid": "ticket-filter-save",
							onClick: ($event) => naming.value = {
								name: "",
								shared: false
							}
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" ★ Als Filter speichern ")]),
							_: 1
						}, 8, ["onClick"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 1,
							class: "inline-flex flex-wrap items-center gap-2"
						}, [
							(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(naming).name,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(naming).name = $event,
								size: "s",
								maxlength: "60",
								placeholder: "Name des Filters",
								"aria-label": "Name des Filters",
								"data-testid": "ticket-filter-name",
								onKeydown: (0, vue_exports.withKeys)((0, vue_exports.withModifiers)(saveFilter, ["prevent"]), ["enter"])
							}, null, 8, [
								"modelValue",
								"onUpdate:modelValue",
								"onKeydown"
							]),
							(0, vue_exports.createVNode)("label", { class: "inline-flex items-center gap-1.5 text-[12px] text-ink-soft" }, [(0, vue_exports.createVNode)(Check_default, {
								class: "size-4",
								checked: (0, vue_exports.unref)(naming).shared,
								onChange: ($event) => (0, vue_exports.unref)(naming).shared = $event.target.checked
							}, null, 8, ["checked", "onChange"]), (0, vue_exports.createTextVNode)(" für alle Superuser ")]),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "primary",
								disabled: !(0, vue_exports.unref)(naming).name.trim() || (0, vue_exports.unref)(savingFilter),
								"data-testid": "ticket-filter-name-save",
								onClick: saveFilter
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Speichern ")]),
								_: 1
							}, 8, ["disabled"]),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "ghost",
								onClick: ($event) => naming.value = null
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
								_: 1
							}, 8, ["onClick"])
						]))], 64)) : (0, vue_exports.createCommentVNode)("", true)])) : (0, vue_exports.createCommentVNode)("", true)], 64)) : (0, vue_exports.createCommentVNode)("", true),
						!(0, vue_exports.unref)(data).wishes.length && (0, vue_exports.unref)(view) !== "config" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 1,
							class: "m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
						}, " Noch keine Tickets. Mitglieder reichen über den Knopf „Feedback“ im Seitenkopf ein, Superuser legen mit „Neues Ticket“ direkt an. ")) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(view) === "board" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Board_default, {
							key: 2,
							archive: (0, vue_exports.unref)(archive),
							"onUpdate:archive": ($event) => (0, vue_exports.isRef)(archive) ? archive.value = $event : null,
							data: (0, vue_exports.unref)(data),
							visible: (0, vue_exports.unref)(visible),
							"my-id": (0, vue_exports.unref)(myId),
							"sel-id": (0, vue_exports.unref)(selId),
							onOpen: open,
							onChanged: ($event) => (0, vue_exports.unref)(refresh)()
						}, null, 8, [
							"archive",
							"onUpdate:archive",
							"data",
							"visible",
							"my-id",
							"sel-id",
							"onChanged"
						])) : (0, vue_exports.unref)(view) === "list" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(List_default, {
							key: 3,
							data: (0, vue_exports.unref)(data),
							visible: (0, vue_exports.unref)(visible),
							"my-id": (0, vue_exports.unref)(myId),
							onOpen: open,
							onChanged: ($event) => (0, vue_exports.unref)(refresh)()
						}, null, 8, [
							"data",
							"visible",
							"my-id",
							"onChanged"
						])) : (0, vue_exports.unref)(view) === "backlog" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Backlog_default, {
							key: 4,
							data: (0, vue_exports.unref)(data),
							visible: (0, vue_exports.unref)(visible),
							"my-id": (0, vue_exports.unref)(myId),
							onOpen: open,
							onChanged: ($event) => (0, vue_exports.unref)(refresh)()
						}, null, 8, [
							"data",
							"visible",
							"my-id",
							"onChanged"
						])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Config_default, {
							key: 5,
							data: (0, vue_exports.unref)(data),
							"my-id": (0, vue_exports.unref)(myId),
							onSaved: ($event) => (0, vue_exports.unref)(refresh)()
						}, null, 8, [
							"data",
							"my-id",
							"onSaved"
						]))
					])) : (0, vue_exports.createCommentVNode)("", true), ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Teleport, { to: "body" }, [(0, vue_exports.unref)(sel) && (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("div", {
						class: "fixed inset-0 z-40 bg-black/50",
						"aria-hidden": "true",
						onClick: ($event) => (0, vue_exports.unref)(drawer)?.tryClose()
					}, null, 8, ["onClick"]), (0, vue_exports.createVNode)(TicketDrawer_default, {
						ref_key: "drawer",
						ref: drawer,
						wish: (0, vue_exports.unref)(sel),
						data: (0, vue_exports.unref)(data),
						"my-id": (0, vue_exports.unref)(myId),
						onClose: close,
						onSaved: ($event) => (0, vue_exports.unref)(refresh)(),
						onDeleted: ($event) => {
							close();
							(0, vue_exports.unref)(refresh)();
						},
						onOpen: openKey,
						onConfig: toConfig
					}, null, 8, [
						"wish",
						"data",
						"my-id",
						"onSaved",
						"onDeleted"
					])], 64)) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.unref)(creating) && (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(CreateDialog_default, {
						key: 1,
						ref_key: "createDialog",
						ref: createDialog,
						data: (0, vue_exports.unref)(data),
						superusers: (0, vue_exports.unref)(data).superusers,
						"my-id": (0, vue_exports.unref)(myId),
						onClose: ($event) => creating.value = false,
						onCreated
					}, null, 8, [
						"data",
						"superusers",
						"my-id",
						"onClose"
					])) : (0, vue_exports.createCommentVNode)("", true)]))];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/tickets.vue
var _sfc_setup = tickets_vue_vue_type_script_setup_true_lang_default.setup;
tickets_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/tickets.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var tickets_default = tickets_vue_vue_type_script_setup_true_lang_default;

export { tickets_default as default };
//# sourceMappingURL=tickets-B3MIaPVK.mjs.map

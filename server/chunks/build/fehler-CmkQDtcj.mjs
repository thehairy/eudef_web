import { P as PortalPage_default } from './PortalPage-CAyjgVSO.mjs';
import { v as vue_exports, u as useSeoMeta, a as useRoute, H as useRouter, s as server_renderer_exports, f as ssrRenderList, B as Button_default, C as Chip_default, r as renderList, c as useToast, $ as $fetch$1 } from '../virtual/entry.mjs';
import { u as useDevStatus } from './useNotifications-LIJBtyXb.mjs';
import { u as useFetch, L as Label_default, a as useLazyFetch, G as Glyph_default } from './Label-DPJgve_-.mjs';
import { S as Stats_default, a as Stat_default } from './Stat-CeMCyeQ5.mjs';
import { I as Input_default } from './Input-_IgyprrZ.mjs';
import { C as Card_default, a as CardHead_default } from './Card-et5gkEb7.mjs';
import { N as Notice_default } from './Notice-9OWhwVjJ.mjs';
import { T as Tabs_default } from './Tabs-DRTDG117.mjs';
import { F as Field_default } from './Field-JSWsMAsI.mjs';
import { a as apiError, d as fmtAgo, f as fmtWhen } from './format-D9GGgBv1.mjs';
import './nuxt-link-ssr-render-Bman5bA9.mjs';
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
import './components-C96-skW-.mjs';
import './asyncData-eM90hhfx.mjs';
import './Icon-BNb5r-MO.mjs';

// ../../packages/domain/src/errors-log.ts
var ERROR_SOURCE_LABEL = {
	server: "Server",
	browser: "Browser"
};
var ERROR_STATE_LABEL = {
	open: "Offen",
	expected: "Nach Deploy erwartet",
	ticket: "Ticket",
	ignored: "Ignoriert",
	fixed: "Behoben"
};
/** Begrenzte Wiederholungen und Start nur an einer Wortgrenze, damit lange Zeichenketten nicht quadratisch laufen (CodeQL) */
var EMAIL = /(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}/g;
/** Eine Zeile höchstens so lang, bevor Regeln darüber laufen (Meldung und Stacktrace kommen aus dem Browser) */
var LINE_CHARS = 1e3;
/** Abfragen in Adressen weglassen: in jedem Wort alles ab dem ersten ? oder # nach dem ersten / */
function stripQueries(text) {
	return text.replace(/[^\s'"]+/g, (tok) => {
		const slash = tok.indexOf("/");
		if (slash < 0) return tok;
		const q = tok.slice(slash).search(/[?#]/);
		return q < 0 ? tok : tok.slice(0, slash + q);
	});
}
var DIGITS = /^\d+$/;
var OWN_DIRS = /* @__PURE__ */ new Set([
	"app",
	"server",
	"shared",
	"layers"
]);
/** „datei:12:3“ → Datei, Zeile, Spalte (Zahlen am Ende abschneiden, ohne Regex über die ganze Zeile) */
function splitLocation(loc) {
	const nums = [];
	let file = loc;
	while (nums.length < 2) {
		const i = file.lastIndexOf(":");
		if (i <= 0 || !DIGITS.test(file.slice(i + 1))) break;
		nums.unshift(Number(file.slice(i + 1)));
		file = file.slice(0, i);
	}
	return {
		file,
		line: nums[0] ?? null,
		col: nums[1] ?? null
	};
}
/** Datei eines Frames: Pfad ab Projekt bzw. node_modules, und ob es eigener Code ist */
function frameFile(raw) {
	let f = raw.trim().replace(/^file:\/\//, "").replace(/^async\s+/, "");
	const url = /^[a-z][\w+.-]*:\/\/[^/]+(\/[^?#]*)/i.exec(f);
	if (url) f = url[1];
	const q = f.search(/[?#]/);
	if (q >= 0) f = f.slice(0, q);
	f = f.replace(/\\/g, "/");
	if (!f || f === "<anonymous>" || f === "native" || /^(?:node|internal|bun|deno):/.test(f) || f.startsWith("internal/") || !f.includes("/")) return {
		file: f || "<anonymous>",
		own: false
	};
	const nm = f.lastIndexOf("node_modules/");
	if (nm >= 0) return {
		file: f.slice(nm),
		own: false
	};
	const nuxt = f.indexOf("/_nuxt/");
	if (nuxt >= 0) {
		const rest = f.slice(nuxt + 7);
		if (!rest.includes("/")) return {
			file: `_nuxt/${rest}`,
			own: false
		};
		f = `/${rest.replace(/^@fs\//, "")}`;
	}
	const web = f.lastIndexOf("/apps/web/");
	if (web >= 0) return {
		file: f.slice(web + 10),
		own: true
	};
	const out = f.lastIndexOf(".output/server/");
	if (out >= 0) return {
		file: f.slice(out + 15),
		own: true
	};
	const pkg = f.lastIndexOf("/packages/");
	if (pkg >= 0) return {
		file: f.slice(pkg + 1),
		own: true
	};
	const parts = f.split("/");
	const k = parts.findIndex((seg, i) => OWN_DIRS.has(seg) && parts.slice(i + 1).join("/") !== "");
	if (k >= 0) return {
		file: parts.slice(k).join("/"),
		own: true
	};
	return {
		file: f.replace(/^\/+/, ""),
		own: false
	};
}
/** Eine Zeile des Stacktraces (V8: „at fn (datei:1:2)“, Firefox/Safari: „fn@datei:1:2“) */
function parseFrame(line) {
	const t = line.slice(0, LINE_CHARS).trim();
	let fnRaw;
	let loc;
	if (/^at\s/.test(t)) {
		const rest = t.slice(2).trim();
		const open = rest.lastIndexOf(" (");
		if (open > 0 && rest.endsWith(")")) {
			fnRaw = rest.slice(0, open);
			loc = rest.slice(open + 2, -1);
		} else {
			fnRaw = "";
			loc = rest.endsWith(")") ? rest.slice(0, -1) : rest;
		}
	} else {
		const at = t.indexOf("@");
		if (at < 0) return null;
		fnRaw = t.slice(0, at);
		if (/\s/.test(fnRaw)) return null;
		loc = t.slice(at + 1);
	}
	loc = loc.trim();
	if (!loc) return null;
	const fn = fnRaw.replace(/^async\s+/, "").trim() || null;
	const where = splitLocation(loc);
	const { file, own } = frameFile(where.file);
	return {
		fn,
		file,
		line: where.line,
		col: where.col,
		own
	};
}
/** Zeilen für die Anzeige: Meldung, eigene Frames hell, Bibliotheken grau; Abfragen in Adressen fallen weg */
function stackView(stack) {
	const lines = String(stack ?? "").split("\n").filter((l) => l.trim());
	let inFrames = false;
	return lines.map((raw) => {
		const text = stripQueries(raw.slice(0, LINE_CHARS)).replace(EMAIL, "<E-Mail>");
		const f = parseFrame(raw);
		if (f) {
			inFrames = true;
			return {
				text,
				kind: f.own ? "app" : "dim"
			};
		}
		return {
			text,
			kind: inFrames ? "dim" : "err"
		};
	});
}
/** Balkenhöhen in Prozent: 0 → flacher Strich (4), sonst mindestens 15 */
function sparkHeights(values) {
	const max = Math.max(1, ...values);
	return values.map((v) => v ? Math.max(15, Math.round(v / max * 100)) : 4);
}
/** Vorausgefüllter Titel und Text für „BUG-Ticket anlegen“ (bearbeitbar) */
function bugTicketDraft(g) {
	const title = g.title.length > 150 ? `${g.title.slice(0, 149)}…` : g.title;
	const frames = stackView(g.stack).slice(0, 6).map((l) => l.text);
	return {
		title,
		body: [
			`${g.count}× seit ${g.firstSeen} (${g.release}), ${g.people} ${g.people === 1 ? "Person" : "Personen"}.`,
			`Ort: ${g.where}`,
			...g.file ? [`Datei: ${g.file}`] : [],
			...g.page ? [`Seite: ${g.page}`] : [],
			...frames.length ? ["", ...frames] : [],
			"",
			`→ Fehlergruppe im Entwicklerportal: /entwickler/fehler?g=${g.id}`
		].join("\n").slice(0, 5e3)
	};
}
// app/components/dev/BugDialog.vue?vue&type=script&setup=true&lang.ts
var BugDialog_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "BugDialog",
	__ssrInlineRender: true,
	props: { group: {} },
	emits: ["close", "done"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const draft = bugTicketDraft({
			id: props.group.id,
			title: props.group.title,
			where: props.group.location,
			file: props.group.file,
			page: props.group.page,
			count: props.group.count,
			people: props.group.people,
			firstSeen: fmtWhen(props.group.firstSeenAt),
			release: props.group.firstRelease,
			stack: props.group.stackRaw
		});
		const title = (0, vue_exports.ref)(draft.title);
		const body = (0, vue_exports.ref)(draft.body);
		const priority = (0, vue_exports.ref)("high");
		const assignee = (0, vue_exports.ref)("me");
		const busy = (0, vue_exports.ref)(false);
		const ready = (0, vue_exports.computed)(() => title.value.trim().length >= 3 && !!body.value.trim());
		useToast();
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4" }, _attrs))}><form class="flex w-[min(640px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5" role="dialog" aria-modal="true" aria-label="BUG-Ticket anlegen" data-testid="errors-bug-dialog"><div class="flex items-center justify-between gap-3"><h2 class="m-0 font-display text-[22px] font-bold uppercase"> BUG-Ticket anlegen </h2>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "icon",
				variant: "ghost",
				"aria-label": "Schließen",
				disabled: (0, vue_exports.unref)(busy),
				onClick: ($event) => emit("close")
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Titel" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(title),
						"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(title) ? title.value = $event : null,
						maxlength: "160",
						"data-testid": "errors-bug-title"
					}, null, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(title),
						"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(title) ? title.value = $event : null,
						maxlength: "160",
						"data-testid": "errors-bug-title"
					}, null, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Beschreibung (vorausgefüllt, bearbeitbar)" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(body),
						"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(body) ? body.value = $event : null,
						as: "textarea",
						rows: "10",
						maxlength: "5000",
						class: "font-mono text-[12px]",
						"data-testid": "errors-bug-body"
					}, null, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(body),
						"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(body) ? body.value = $event : null,
						as: "textarea",
						rows: "10",
						maxlength: "5000",
						class: "font-mono text-[12px]",
						"data-testid": "errors-bug-body"
					}, null, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			_push(`<div class="flex flex-wrap items-end gap-3">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Priorität" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(priority),
						"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(priority) ? priority.value = $event : null,
						as: "select",
						"data-testid": "errors-bug-priority"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`<option value="crit"${_scopeId}> Kritisch </option><option value="high"${_scopeId}> Hoch </option><option value="mid"${_scopeId}> Mittel </option><option value="low"${_scopeId}> Niedrig </option>`);
							else return [
								(0, vue_exports.createVNode)("option", { value: "crit" }, " Kritisch "),
								(0, vue_exports.createVNode)("option", { value: "high" }, " Hoch "),
								(0, vue_exports.createVNode)("option", { value: "mid" }, " Mittel "),
								(0, vue_exports.createVNode)("option", { value: "low" }, " Niedrig ")
							];
						}),
						_: 1
					}, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(priority),
						"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(priority) ? priority.value = $event : null,
						as: "select",
						"data-testid": "errors-bug-priority"
					}, {
						default: (0, vue_exports.withCtx)(() => [
							(0, vue_exports.createVNode)("option", { value: "crit" }, " Kritisch "),
							(0, vue_exports.createVNode)("option", { value: "high" }, " Hoch "),
							(0, vue_exports.createVNode)("option", { value: "mid" }, " Mittel "),
							(0, vue_exports.createVNode)("option", { value: "low" }, " Niedrig ")
						]),
						_: 1
					}, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Zuständig" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
						modelValue: (0, vue_exports.unref)(assignee),
						"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(assignee) ? assignee.value = $event : null,
						as: "select"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`<option value="me"${_scopeId}> ich </option><option value="none"${_scopeId}> niemand </option>`);
							else return [(0, vue_exports.createVNode)("option", { value: "me" }, " ich "), (0, vue_exports.createVNode)("option", { value: "none" }, " niemand ")];
						}),
						_: 1
					}, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Input_default, {
						modelValue: (0, vue_exports.unref)(assignee),
						"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(assignee) ? assignee.value = $event : null,
						as: "select"
					}, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "me" }, " ich "), (0, vue_exports.createVNode)("option", { value: "none" }, " niemand ")]),
						_: 1
					}, 8, ["modelValue", "onUpdate:modelValue"])];
				}),
				_: 1
			}, _parent));
			_push(`</div><p class="m-0 text-[12px] text-ink-dim"> Landet als BUG-xx unter 09 Tickets (Spalte „Neu“). Die Fehlergruppe zeigt dann die Ticketnummer und zählt neue Vorkommen weiter. </p><div class="flex flex-wrap justify-end gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				disabled: (0, vue_exports.unref)(busy),
				onClick: ($event) => emit("close")
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Abbrechen `);
					else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				type: "submit",
				variant: "primary",
				disabled: !(0, vue_exports.unref)(ready) || (0, vue_exports.unref)(busy),
				"data-testid": "errors-bug-submit"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(busy) ? "Einen Moment …" : "Ticket anlegen")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy) ? "Einen Moment …" : "Ticket anlegen"), 1)];
				}),
				_: 1
			}, _parent));
			_push(`</div></form></div>`);
		};
	}
});
// app/components/dev/BugDialog.vue
var _sfc_setup$2 = BugDialog_vue_vue_type_script_setup_true_lang_default.setup;
BugDialog_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/BugDialog.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var BugDialog_default = Object.assign(BugDialog_vue_vue_type_script_setup_true_lang_default, { __name: "DevBugDialog" });
// app/components/dev/ErrorDrawer.vue?vue&type=script&setup=true&lang.ts
var ErrorDrawer_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "ErrorDrawer",
	__ssrInlineRender: true,
	props: {
		id: {},
		live: {},
		fresh: { type: Boolean }
	},
	emits: ["close", "changed"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = useToast();
		const { data, error, refresh } = useLazyFetch(() => `/api/dev/errors/${props.id}`, { server: false }, "$NfYOmHl8GH");
		const g = (0, vue_exports.computed)(() => data.value ?? null);
		const tab = (0, vue_exports.ref)("stack");
		(0, vue_exports.watch)(() => props.id, () => tab.value = "stack");
		const tabs = (0, vue_exports.computed)(() => [
			{
				key: "stack",
				label: "Stacktrace"
			},
			{
				key: "occ",
				label: `Vorkommen (${g.value?.occurrences.length ?? 0})`
			},
			{
				key: "req",
				label: "Anfrage"
			}
		]);
		const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
		const can = (a) => !!g.value?.actions.includes(a);
		const busy = (0, vue_exports.ref)(false);
		const TOAST = {
			ignore: "Ignoriert. Taucht nur noch unter „Ignoriert“ auf.",
			unignore: "Wird nicht mehr ignoriert.",
			fixed: "Als behoben markiert. Kommt der Fehler nach dem nächsten Deploy wieder, geht die Gruppe wieder auf.",
			reopen: "Wieder geöffnet."
		};
		async function act(op) {
			busy.value = true;
			try {
				await $fetch$1(`/api/dev/errors/${props.id}`, {
					method: "POST",
					body: { op }
				});
				toast.add({
					title: TOAST[op],
					color: "success"
				});
				await refresh();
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
		const bugOpen = (0, vue_exports.ref)(false);
		async function onTicket(key) {
			bugOpen.value = false;
			toast.add({
				title: `${key} unter Tickets angelegt.`,
				color: "success"
			});
			await refresh();
			emit("changed");
		}
		const LINE = {
			err: "text-danger-text",
			app: "text-ink",
			dim: "text-ink-dim"
		};
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<aside${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "fixed inset-y-0 right-0 z-50 flex w-[min(680px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100",
				"aria-label": (0, vue_exports.unref)(g) ? `Fehlergruppe: ${(0, vue_exports.unref)(g).title}` : "Fehlergruppe",
				"data-testid": "errors-drawer"
			}, _attrs))}><div class="sticky top-0 z-10 flex flex-col gap-2 border-b border-line bg-surface-100 px-5 py-3"><div class="flex flex-wrap items-center gap-2">`);
			if ((0, vue_exports.unref)(g)) {
				_push(`<!--[-->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					size: "s",
					variant: "muted"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ERROR_SOURCE_LABEL)[(0, vue_exports.unref)(g).source])}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ERROR_SOURCE_LABEL)[(0, vue_exports.unref)(g).source]), 1)];
					}),
					_: 1
				}, _parent));
				if (__props.fresh) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					size: "s",
					variant: "danger"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.live ? `NEU SEIT ${__props.live}` : "NEU")}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.live ? `NEU SEIT ${__props.live}` : "NEU"), 1)];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					size: "s",
					variant: (0, vue_exports.unref)(g).state === "open" ? "danger" : (0, vue_exports.unref)(g).state === "expected" ? "reserve" : (0, vue_exports.unref)(g).state === "fixed" ? "free" : (0, vue_exports.unref)(g).state === "ticket" ? "ok" : "dim",
					"data-testid": "errors-drawer-state"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ERROR_STATE_LABEL)[(0, vue_exports.unref)(g).state])}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ERROR_STATE_LABEL)[(0, vue_exports.unref)(g).state]), 1)];
					}),
					_: 1
				}, _parent));
				if ((0, vue_exports.unref)(g).ticket) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					size: "s",
					variant: "ok",
					"data-testid": "errors-drawer-ticket"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).ticket.key)} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).ticket.statusLabel)}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(g).ticket.key) + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(g).ticket.statusLabel), 1)];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`<!--]-->`);
			} else _push(`<!---->`);
			_push(`<span class="flex-1"></span>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-label": "Fehlergruppe schließen",
				onClick: ($event) => emit("close")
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
			if ((0, vue_exports.unref)(g)) {
				_push(`<!--[--><h2 class="m-0 font-mono text-[15px] leading-snug font-medium break-words text-ink" data-testid="errors-drawer-title">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).title)}</h2><p class="m-0 flex flex-wrap gap-x-4.5 gap-y-1 text-[12px] text-ink-muted"><span><b class="text-ink" data-testid="errors-drawer-count">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).count)}×</b> · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).people ? pl((0, vue_exports.unref)(g).people, "Person", "Personen") : "ohne angemeldete Person")}</span><span>erstmals ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(g).firstSeenAt))}</span><span>zuletzt ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(g).lastSeenAt))}</span>`);
				if ((0, vue_exports.unref)(g).file) _push(`<span class="font-mono">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).file)}</span>`);
				else _push(`<!---->`);
				_push(`</p><!--]-->`);
			} else _push(`<!---->`);
			_push(`</div>`);
			if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(g)) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
			else if (!(0, vue_exports.unref)(g)) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"> Lädt … </p>`);
			else {
				_push(`<div class="flex flex-col gap-4 px-5 py-4">`);
				if ((0, vue_exports.unref)(g).state === "expected") _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Typisch direkt nach einem Deploy: Ein Tab mit der alten Version will eine Datei laden, die es nicht mehr gibt. Nuxt lädt die Seite dann selbst neu. Solche Gruppen heißen „Nach Deploy erwartet“ und zählen oben nicht mit; sie schließen sich nach 2 h ohne neues Vorkommen. `);
						else return [(0, vue_exports.createTextVNode)(" Typisch direkt nach einem Deploy: Ein Tab mit der alten Version will eine Datei laden, die es nicht mehr gibt. Nuxt lädt die Seite dann selbst neu. Solche Gruppen heißen „Nach Deploy erwartet“ und zählen oben nicht mit; sie schließen sich nach 2 h ohne neues Vorkommen. ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(g).stateChangedAt && (0, vue_exports.unref)(g).state !== "open") {
					_push(`<p class="m-0 text-[12px] text-ink-dim" data-testid="errors-drawer-changed">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ERROR_STATE_LABEL)[(0, vue_exports.unref)(g).state])} seit ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(g).stateChangedAt))}${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).stateChangedBy ? ` · ${(0, vue_exports.unref)(g).stateChangedBy}` : " · automatisch")}`);
					if ((0, vue_exports.unref)(g).ticket && (0, vue_exports.unref)(g).sinceTicket !== null) _push(`<!--[--> · seit dem Ticket ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).sinceTicket)}× mehr <!--]-->`);
					else _push(`<!---->`);
					_push(`</p>`);
				} else _push(`<!---->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Tabs_default, {
					modelValue: (0, vue_exports.unref)(tab),
					"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(tab) ? tab.value = $event : null,
					items: (0, vue_exports.unref)(tabs),
					label: "Ansicht",
					"testid-prefix": "errors-tab-",
					presence: false
				}, null, _parent));
				if ((0, vue_exports.unref)(tab) === "stack") {
					_push(`<!--[-->`);
					if ((0, vue_exports.unref)(g).stack.length) {
						_push(`<pre class="m-0 overflow-x-auto rounded-md border border-line bg-bg p-3.5 font-mono text-[12px] leading-[1.6]" data-testid="errors-stack"><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(g).stack, (l, i) => {
							_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([LINE[l.kind], "block whitespace-pre"])}"${(0, server_renderer_exports.ssrRenderAttr)("data-kind", l.kind)}>${(0, server_renderer_exports.ssrInterpolate)(l.text)}</span>`);
						});
						_push(`<!--]--></pre>`);
					} else _push(`<p class="m-0 text-[13px] text-ink-muted"> Kein Stacktrace übermittelt. </p>`);
					_push(`<p class="m-0 text-[12px] text-ink-dim"> Eigene Dateien hell, Bibliotheken grau. Im Browser sind die Dateien des Live-Portals gebündelt; dort hilft meist die Seite. </p><!--]-->`);
				} else if ((0, vue_exports.unref)(tab) === "occ") {
					_push(`<table class="w-full border-collapse text-[13px]" data-testid="errors-occurrences"><thead><tr class="text-left font-mono text-[11px] tracking-[0.08em] text-ink-dim uppercase"><th class="border-b border-line py-1.5 pr-3 font-normal"> Wann </th><th class="border-b border-line py-1.5 pr-3 font-normal"> Browser </th><th class="border-b border-line py-1.5 pr-3 font-normal"> Seite </th><th class="border-b border-line py-1.5 font-normal"> Stand </th></tr></thead><tbody><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(g).occurrences, (o, i) => {
						_push(`<tr><td class="border-b border-line py-1.5 pr-3 font-mono text-[12px] whitespace-nowrap">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(o.at))}</td><td class="border-b border-line py-1.5 pr-3">${(0, server_renderer_exports.ssrInterpolate)(o.browser ?? "–")}</td><td class="border-b border-line py-1.5 pr-3 font-mono text-[12px] break-all">${(0, server_renderer_exports.ssrInterpolate)(o.page ?? "–")}</td><td class="border-b border-line py-1.5 text-[12px] whitespace-nowrap">${(0, server_renderer_exports.ssrInterpolate)(o.release)}</td></tr>`);
					});
					_push(`<!--]-->`);
					if (!(0, vue_exports.unref)(g).occurrences.length) _push(`<tr><td colspan="4" class="py-2 text-ink-muted"> Keine Vorkommen der letzten 30 Tage gespeichert. </td></tr>`);
					else _push(`<!---->`);
					_push(`</tbody></table>`);
				} else _push(`<!---->`);
				if ((0, vue_exports.unref)(tab) === "occ") _push(`<p class="m-0 text-[12px] text-ink-dim"> Die letzten 20 Vorkommen, ohne Personen. Bei einer Fehlerflut speichert das Portal je Gruppe höchstens 30 Vorkommen je Minute; der Zähler zählt alle. </p>`);
				else if ((0, vue_exports.unref)(tab) === "req") {
					_push(`<dl class="m-0 grid grid-cols-[140px_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]" data-testid="errors-request"><dt class="text-ink-muted"> Ort </dt><dd class="m-0 font-mono">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).location)}</dd><dt class="text-ink-muted"> Seiten </dt><dd class="m-0 font-mono" data-testid="errors-pages"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(g).pages, (p) => {
						_push(`<span class="block">${(0, server_renderer_exports.ssrInterpolate)(p.page)} <span class="text-ink-dim">(${(0, server_renderer_exports.ssrInterpolate)(p.n)}×)</span></span>`);
					});
					_push(`<!--]-->`);
					if (!(0, vue_exports.unref)(g).pages.length) _push(`<span>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).page ?? "–")}</span>`);
					else _push(`<!---->`);
					_push(`</dd><dt class="text-ink-muted"> Stand </dt><dd class="m-0"> zuletzt ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).lastRelease)} · erstmals ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).firstRelease)}</dd><dt class="text-ink-muted"> Browser </dt><dd class="m-0" data-testid="errors-browsers">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).browsers.length ? (0, vue_exports.unref)(g).browsers.map((b) => `${b.browser} (${b.n}×)`).join(", ") : "–")}</dd><dt class="text-ink-muted"> Personen </dt><dd class="m-0">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).people ? pl((0, vue_exports.unref)(g).people, "Person", "Personen") : "keine angemeldete Person")} (ohne Namen) </dd><dt class="text-ink-muted"> Inhalt </dt><dd class="m-0 text-ink-dim"> wird nicht gespeichert (Datenschutz) </dd></dl>`);
				} else _push(`<!---->`);
				_push(`</div>`);
			}
			if ((0, vue_exports.unref)(g)) {
				_push(`<div class="sticky bottom-0 mt-auto flex flex-wrap items-center gap-2 border-t border-line bg-surface-100 px-5 py-3">`);
				if ((0, vue_exports.unref)(g).ticket) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					to: `/entwickler/tickets?t=${(0, vue_exports.unref)(g).ticket.key}`,
					size: "s",
					"data-testid": "errors-ticket-open"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(g).ticket.key)} öffnen `);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(g).ticket.key) + " öffnen ", 1)];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				if (can("ticket")) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					variant: "primary",
					disabled: (0, vue_exports.unref)(busy),
					"data-testid": "errors-bug-open",
					onClick: ($event) => bugOpen.value = true
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` BUG-Ticket anlegen `);
						else return [(0, vue_exports.createTextVNode)(" BUG-Ticket anlegen ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				if (can("ignore")) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					disabled: (0, vue_exports.unref)(busy),
					"data-testid": "errors-ignore",
					onClick: ($event) => act("ignore")
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Ignorieren `);
						else return [(0, vue_exports.createTextVNode)(" Ignorieren ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				if (can("unignore")) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					disabled: (0, vue_exports.unref)(busy),
					"data-testid": "errors-unignore",
					onClick: ($event) => act("unignore")
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Nicht mehr ignorieren `);
						else return [(0, vue_exports.createTextVNode)(" Nicht mehr ignorieren ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				if (can("fixed")) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					disabled: (0, vue_exports.unref)(busy),
					title: "Kommt der Fehler nach dem nächsten Deploy wieder, geht die Gruppe von selbst wieder auf.",
					"data-testid": "errors-fixed",
					onClick: ($event) => act("fixed")
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Als behoben markieren `);
						else return [(0, vue_exports.createTextVNode)(" Als behoben markieren ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				if (can("reopen")) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					disabled: (0, vue_exports.unref)(busy),
					"data-testid": "errors-reopen",
					onClick: ($event) => act("reopen")
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Wieder öffnen `);
						else return [(0, vue_exports.createTextVNode)(" Wieder öffnen ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
			if ((0, vue_exports.unref)(bugOpen) && (0, vue_exports.unref)(g)) _push((0, server_renderer_exports.ssrRenderComponent)(BugDialog_default, {
				group: (0, vue_exports.unref)(g),
				onClose: ($event) => bugOpen.value = false,
				onDone: onTicket
			}, null, _parent));
			else _push(`<!---->`);
			_push(`</aside>`);
		};
	}
});
// app/components/dev/ErrorDrawer.vue
var _sfc_setup$1 = ErrorDrawer_vue_vue_type_script_setup_true_lang_default.setup;
ErrorDrawer_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/ErrorDrawer.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var ErrorDrawer_default = Object.assign(ErrorDrawer_vue_vue_type_script_setup_true_lang_default, { __name: "DevErrorDrawer" });
// app/pages/entwickler/fehler.vue?vue&type=script&setup=true&lang.ts
var fehler_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "fehler",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Fehlerprotokoll · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const { data, error, refresh } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/dev/errors", "$hAFrYX5Cf6")), __temp = await __temp, __restore(), __temp);
		const { refresh: refreshStatus } = useDevStatus();
		const route = useRoute();
		const router = useRouter();
		const now = (0, vue_exports.ref)(Date.now());
		const STATE_FILTERS = [
			{
				key: "open",
				label: "Offen"
			},
			{
				key: "all",
				label: "Alle"
			},
			{
				key: "expected",
				label: "Nach Deploy erwartet"
			},
			{
				key: "ticket",
				label: "Mit Ticket"
			},
			{
				key: "ignored",
				label: "Ignoriert"
			},
			{
				key: "fixed",
				label: "Behoben"
			}
		];
		const SOURCE_FILTERS = [
			{
				key: "all",
				label: "Alle Quellen"
			},
			{
				key: "server",
				label: "Server"
			},
			{
				key: "browser",
				label: "Browser"
			}
		];
		const stateFilter = (0, vue_exports.ref)("open");
		const sourceFilter = (0, vue_exports.ref)("all");
		const search = (0, vue_exports.ref)("");
		const groups = (0, vue_exports.computed)(() => data.value?.groups ?? []);
		const countOf = (f) => groups.value.filter((g) => f === "all" || g.state === f).length;
		const visible = (0, vue_exports.computed)(() => {
			const q = search.value.trim().toLowerCase();
			return groups.value.filter((g) => {
				if (stateFilter.value !== "all" && g.state !== stateFilter.value) return false;
				if (sourceFilter.value !== "all" && g.source !== sourceFilter.value) return false;
				if (!q) return true;
				const hay = [
					g.title,
					g.location,
					g.file ?? "",
					g.page ?? "",
					g.ticket?.key ?? ""
				].join("\n").toLowerCase();
				return q.split(/\s+/).every((t) => hay.includes(t));
			});
		});
		const live = (0, vue_exports.computed)(() => data.value?.live);
		const liveLabel = (0, vue_exports.computed)(() => live.value?.number ? `#${live.value.number}` : live.value?.short ?? null);
		const EDGE = {
			open: "bg-danger-text",
			expected: "bg-warn",
			ticket: "bg-accent",
			ignored: "bg-line-strong",
			fixed: "bg-ok-text"
		};
		const SPARK = {
			open: "bg-danger-text",
			expected: "bg-warn",
			ticket: "bg-accent",
			ignored: "bg-ink-dim",
			fixed: "bg-ok-text"
		};
		const CHIP = {
			open: "danger",
			expected: "reserve",
			ticket: "ok",
			ignored: "dim",
			fixed: "free"
		};
		const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
		const selId = (0, vue_exports.computed)(() => {
			const g = Number(route.query.g);
			return Number.isInteger(g) && g > 0 ? g : null;
		});
		function open(g) {
			router.replace({ query: {
				...route.query,
				g: String(g.id)
			} });
		}
		function close() {
			const { g: _g, ...rest } = route.query;
			router.replace({ query: rest });
		}
		async function onChanged() {
			await refresh();
			refreshStatus();
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "Fehlerprotokoll" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted" data-testid="errors-error"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
						else if ((0, vue_exports.unref)(data)) {
							_push(`<div class="flex flex-col gap-5"${_scopeId}><p class="m-0 max-w-[820px] text-[14px] text-ink-soft"${_scopeId}> Serverfehler (500er) und Abstürze im Browser, <b class="text-ink"${_scopeId}>gleiche Ursache = eine Gruppe</b> (Meldung + oberste eigene Code-Zeile). 400er wie „keine Berechtigung“ zählen nicht. </p>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Stats_default, {
								min: "170px",
								"data-testid": "errors-stats"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
											label: "Fehler 24 h",
											value: (0, vue_exports.unref)(data).stats.events24h,
											sub: "ohne erwartete und ignorierte",
											"data-testid": "errors-stat-24h"
										}, null, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
											label: "Offene Gruppen",
											value: (0, vue_exports.unref)(data).stats.open,
											"data-testid": "errors-stat-open"
										}, null, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
											label: (0, vue_exports.unref)(liveLabel) ? `Neu seit ${(0, vue_exports.unref)(liveLabel)}` : "Neu seit dem Start",
											value: (0, vue_exports.unref)(data).stats.fresh,
											sub: `Stand läuft seit ${(0, vue_exports.unref)(fmtAgo)((0, vue_exports.unref)(data).live.since, (0, vue_exports.unref)(now))}`,
											"data-testid": "errors-stat-fresh"
										}, null, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
											label: "Betroffene Personen",
											value: (0, vue_exports.unref)(data).stats.people24h,
											sub: "angemeldet, letzte 24 h",
											"data-testid": "errors-stat-people"
										}, null, _parent, _scopeId));
									} else return [
										(0, vue_exports.createVNode)(Stat_default, {
											label: "Fehler 24 h",
											value: (0, vue_exports.unref)(data).stats.events24h,
											sub: "ohne erwartete und ignorierte",
											"data-testid": "errors-stat-24h"
										}, null, 8, ["value"]),
										(0, vue_exports.createVNode)(Stat_default, {
											label: "Offene Gruppen",
											value: (0, vue_exports.unref)(data).stats.open,
											"data-testid": "errors-stat-open"
										}, null, 8, ["value"]),
										(0, vue_exports.createVNode)(Stat_default, {
											label: (0, vue_exports.unref)(liveLabel) ? `Neu seit ${(0, vue_exports.unref)(liveLabel)}` : "Neu seit dem Start",
											value: (0, vue_exports.unref)(data).stats.fresh,
											sub: `Stand läuft seit ${(0, vue_exports.unref)(fmtAgo)((0, vue_exports.unref)(data).live.since, (0, vue_exports.unref)(now))}`,
											"data-testid": "errors-stat-fresh"
										}, null, 8, [
											"label",
											"value",
											"sub"
										]),
										(0, vue_exports.createVNode)(Stat_default, {
											label: "Betroffene Personen",
											value: (0, vue_exports.unref)(data).stats.people24h,
											sub: "angemeldet, letzte 24 h",
											"data-testid": "errors-stat-people"
										}, null, 8, ["value"])
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<div class="flex flex-wrap items-end gap-3"${_scopeId}><div class="flex flex-wrap gap-1.5" role="group" aria-label="Stand"${_scopeId}><!--[-->`);
							ssrRenderList(STATE_FILTERS, (f) => {
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									key: f.key,
									size: "s",
									"aria-pressed": (0, vue_exports.unref)(stateFilter) === f.key,
									"data-testid": `errors-filter-${f.key}`,
									onClick: ($event) => stateFilter.value = f.key
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(f.label)} <span class="font-mono text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(countOf(f.key))}</span>`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.label) + " ", 1), (0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(countOf(f.key)), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
							});
							_push(`<!--]--></div><div class="flex flex-wrap gap-1.5" role="group" aria-label="Quelle"${_scopeId}><!--[-->`);
							ssrRenderList(SOURCE_FILTERS, (f) => {
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									key: f.key,
									size: "s",
									"aria-pressed": (0, vue_exports.unref)(sourceFilter) === f.key,
									"data-testid": `errors-source-${f.key}`,
									onClick: ($event) => sourceFilter.value = f.key
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(f.label)}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.label), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
							});
							_push(`<!--]--></div>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(search),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
								size: "s",
								type: "search",
								class: "min-w-[240px] flex-1",
								placeholder: "Suchen: Meldung, Datei, Seite",
								"aria-label": "Fehlergruppen durchsuchen",
								"data-testid": "errors-search"
							}, null, _parent, _scopeId));
							_push(`</div>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "errors-list" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`FEHLERGRUPPEN (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(visible).length)})`);
															else return [(0, vue_exports.createTextVNode)("FEHLERGRUPPEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(visible).length) + ")", 1)];
														}),
														_: 1
													}, _parent, _scopeId));
													_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>Balken = letzte 24 h je Stunde</span>`);
												} else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("FEHLERGRUPPEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(visible).length) + ")", 1)]),
													_: 1
												}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Balken = letzte 24 h je Stunde")];
											}),
											_: 1
										}, _parent, _scopeId));
										if (!(0, vue_exports.unref)(visible).length) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"${_scopeId}> Keine Fehler in dieser Auswahl. </p>`);
										else {
											_push(`<ul class="m-0 list-none p-0"${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(visible), (g) => {
												_push(`<li class="border-t border-line first:border-t-0"${_scopeId}><button type="button" class="grid w-full cursor-pointer grid-cols-[4px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 bg-transparent py-3 pr-5 pl-0 text-left font-sans hover:bg-surface-300 aria-[current=true]:bg-surface-300 min-[900px]:grid-cols-[4px_minmax(0,1fr)_90px_150px_140px]"${(0, server_renderer_exports.ssrRenderAttr)("aria-current", (0, vue_exports.unref)(selId) === g.id)}${(0, server_renderer_exports.ssrRenderAttr)("data-state", g.state)} data-testid="errors-row"${_scopeId}><span class="${(0, server_renderer_exports.ssrRenderClass)([EDGE[g.state], "h-full min-h-10 self-stretch rounded-r-xs"])}"${_scopeId}></span><span class="flex min-w-0 flex-col gap-1.5"${_scopeId}><span class="truncate font-mono text-[13px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(g.title)}</span><span class="flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted"${_scopeId}>`);
												_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
													size: "s",
													variant: "muted"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ERROR_SOURCE_LABEL)[g.source])}`);
														else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ERROR_SOURCE_LABEL)[g.source]), 1)];
													}),
													_: 2
												}, _parent, _scopeId));
												_push(`<span class="font-mono"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(g.location)}</span>`);
												if (g.fresh) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
													size: "s",
													variant: "danger",
													"data-testid": "errors-fresh"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(liveLabel) ? `NEU SEIT ${(0, vue_exports.unref)(liveLabel)}` : "NEU")}`);
														else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(liveLabel) ? `NEU SEIT ${(0, vue_exports.unref)(liveLabel)}` : "NEU"), 1)];
													}),
													_: 2
												}, _parent, _scopeId));
												else _push(`<!---->`);
												if (g.ticket) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
													size: "s",
													variant: "ok",
													"data-testid": "errors-ticket"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(g.ticket.key)} · ${(0, server_renderer_exports.ssrInterpolate)(g.ticket.statusLabel)}`);
														else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(g.ticket.key) + " · " + (0, vue_exports.toDisplayString)(g.ticket.statusLabel), 1)];
													}),
													_: 2
												}, _parent, _scopeId));
												else _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
													size: "s",
													variant: CHIP[g.state],
													"data-testid": "errors-state"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ERROR_STATE_LABEL)[g.state])}`);
														else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ERROR_STATE_LABEL)[g.state]), 1)];
													}),
													_: 2
												}, _parent, _scopeId));
												_push(`</span></span><span class="flex flex-col items-end text-right"${_scopeId}><span class="font-display text-[22px] leading-none font-bold text-ink" data-testid="errors-count"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(g.count)}×</span><small class="text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(g.people ? pl(g.people, "Person", "Personen") : "ohne Person")}</small></span><span class="flex h-7 items-end gap-px max-[899px]:col-span-2 max-[899px]:col-start-2"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${g.count24h} in den letzten 24 Stunden`)} role="img"${_scopeId}><!--[-->`);
												ssrRenderList((0, vue_exports.unref)(sparkHeights)(g.spark), (h, i) => {
													_push(`<i class="${(0, server_renderer_exports.ssrRenderClass)([[SPARK[g.state], g.spark[i] ? "" : "opacity-25"], "block flex-1 rounded-t-[1px]"])}" style="${(0, server_renderer_exports.ssrRenderStyle)({ height: `${h}%` })}"${_scopeId}></i>`);
												});
												_push(`<!--]--></span><span class="text-[12px] leading-[1.5] text-ink-muted max-[899px]:hidden"${_scopeId}> zuletzt ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtAgo)(g.lastSeenAt, (0, vue_exports.unref)(now)))}<br${_scopeId}>erstmals ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(g.firstSeenAt))}</span></button></li>`);
											});
											_push(`<!--]--></ul>`);
										}
									} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("FEHLERGRUPPEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(visible).length) + ")", 1)]),
											_: 1
										}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Balken = letzte 24 h je Stunde")]),
										_: 1
									}), !(0, vue_exports.unref)(visible).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 0,
										class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
									}, " Keine Fehler in dieser Auswahl. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
										key: 1,
										class: "m-0 list-none p-0"
									}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(visible), (g) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
											key: g.id,
											class: "border-t border-line first:border-t-0"
										}, [(0, vue_exports.createVNode)("button", {
											type: "button",
											class: "grid w-full cursor-pointer grid-cols-[4px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 bg-transparent py-3 pr-5 pl-0 text-left font-sans hover:bg-surface-300 aria-[current=true]:bg-surface-300 min-[900px]:grid-cols-[4px_minmax(0,1fr)_90px_150px_140px]",
											"aria-current": (0, vue_exports.unref)(selId) === g.id,
											"data-state": g.state,
											"data-testid": "errors-row",
											onClick: ($event) => open(g)
										}, [
											(0, vue_exports.createVNode)("span", { class: ["h-full min-h-10 self-stretch rounded-r-xs", EDGE[g.state]] }, null, 2),
											(0, vue_exports.createVNode)("span", { class: "flex min-w-0 flex-col gap-1.5" }, [(0, vue_exports.createVNode)("span", { class: "truncate font-mono text-[13px] text-ink" }, (0, vue_exports.toDisplayString)(g.title), 1), (0, vue_exports.createVNode)("span", { class: "flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted" }, [
												(0, vue_exports.createVNode)(Chip_default, {
													size: "s",
													variant: "muted"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ERROR_SOURCE_LABEL)[g.source]), 1)]),
													_: 2
												}, 1024),
												(0, vue_exports.createVNode)("span", { class: "font-mono" }, (0, vue_exports.toDisplayString)(g.location), 1),
												g.fresh ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
													key: 0,
													size: "s",
													variant: "danger",
													"data-testid": "errors-fresh"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(liveLabel) ? `NEU SEIT ${(0, vue_exports.unref)(liveLabel)}` : "NEU"), 1)]),
													_: 1
												})) : (0, vue_exports.createCommentVNode)("", true),
												g.ticket ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
													key: 1,
													size: "s",
													variant: "ok",
													"data-testid": "errors-ticket"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(g.ticket.key) + " · " + (0, vue_exports.toDisplayString)(g.ticket.statusLabel), 1)]),
													_: 2
												}, 1024)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
													key: 2,
													size: "s",
													variant: CHIP[g.state],
													"data-testid": "errors-state"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ERROR_STATE_LABEL)[g.state]), 1)]),
													_: 2
												}, 1032, ["variant"]))
											])]),
											(0, vue_exports.createVNode)("span", { class: "flex flex-col items-end text-right" }, [(0, vue_exports.createVNode)("span", {
												class: "font-display text-[22px] leading-none font-bold text-ink",
												"data-testid": "errors-count"
											}, (0, vue_exports.toDisplayString)(g.count) + "×", 1), (0, vue_exports.createVNode)("small", { class: "text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(g.people ? pl(g.people, "Person", "Personen") : "ohne Person"), 1)]),
											(0, vue_exports.createVNode)("span", {
												class: "flex h-7 items-end gap-px max-[899px]:col-span-2 max-[899px]:col-start-2",
												"aria-label": `${g.count24h} in den letzten 24 Stunden`,
												role: "img"
											}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(sparkHeights)(g.spark), (h, i) => {
												return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("i", {
													key: i,
													class: ["block flex-1 rounded-t-[1px]", [SPARK[g.state], g.spark[i] ? "" : "opacity-25"]],
													style: { height: `${h}%` }
												}, null, 6);
											}), 128))], 8, ["aria-label"]),
											(0, vue_exports.createVNode)("span", { class: "text-[12px] leading-[1.5] text-ink-muted max-[899px]:hidden" }, [
												(0, vue_exports.createTextVNode)(" zuletzt " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtAgo)(g.lastSeenAt, (0, vue_exports.unref)(now))), 1),
												(0, vue_exports.createVNode)("br"),
												(0, vue_exports.createTextVNode)("erstmals " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)(g.firstSeenAt)), 1)
											])
										], 8, [
											"aria-current",
											"data-state",
											"onClick"
										])]);
									}), 128))]))];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<p class="m-0 max-w-[820px] text-[12px] text-ink-dim"${_scopeId}> Gespeichert werden Meldung, Stacktrace, Ort (Anfrage ohne Inhalt bzw. Pfad der Seite ohne Abfrage), Browser (Name, Version, System) und bei Angemeldeten die Person, nur um sie zu zählen. Keine IP. Einzelne Vorkommen werden nach 30 Tagen gelöscht, Gruppen bleiben. </p></div>`);
						} else _push(`<!---->`);
						(0, server_renderer_exports.ssrRenderTeleport)(_push, (_push) => {
							if ((0, vue_exports.unref)(selId)) {
								_push(`<!--[--><div class="fixed inset-0 z-40 bg-black/50" aria-hidden="true"${_scopeId}></div>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(ErrorDrawer_default, {
									id: (0, vue_exports.unref)(selId),
									live: (0, vue_exports.unref)(liveLabel),
									fresh: (0, vue_exports.unref)(groups).find((g) => g.id === (0, vue_exports.unref)(selId))?.fresh ?? false,
									onClose: close,
									onChanged
								}, null, _parent, _scopeId));
								_push(`<!--]-->`);
							} else _push(`<!---->`);
						}, "body", false, _parent);
					} else return [(0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted",
						"data-testid": "errors-error"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message), 1)) : (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-5"
					}, [
						(0, vue_exports.createVNode)("p", { class: "m-0 max-w-[820px] text-[14px] text-ink-soft" }, [
							(0, vue_exports.createTextVNode)(" Serverfehler (500er) und Abstürze im Browser, "),
							(0, vue_exports.createVNode)("b", { class: "text-ink" }, "gleiche Ursache = eine Gruppe"),
							(0, vue_exports.createTextVNode)(" (Meldung + oberste eigene Code-Zeile). 400er wie „keine Berechtigung“ zählen nicht. ")
						]),
						(0, vue_exports.createVNode)(Stats_default, {
							min: "170px",
							"data-testid": "errors-stats"
						}, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)(Stat_default, {
									label: "Fehler 24 h",
									value: (0, vue_exports.unref)(data).stats.events24h,
									sub: "ohne erwartete und ignorierte",
									"data-testid": "errors-stat-24h"
								}, null, 8, ["value"]),
								(0, vue_exports.createVNode)(Stat_default, {
									label: "Offene Gruppen",
									value: (0, vue_exports.unref)(data).stats.open,
									"data-testid": "errors-stat-open"
								}, null, 8, ["value"]),
								(0, vue_exports.createVNode)(Stat_default, {
									label: (0, vue_exports.unref)(liveLabel) ? `Neu seit ${(0, vue_exports.unref)(liveLabel)}` : "Neu seit dem Start",
									value: (0, vue_exports.unref)(data).stats.fresh,
									sub: `Stand läuft seit ${(0, vue_exports.unref)(fmtAgo)((0, vue_exports.unref)(data).live.since, (0, vue_exports.unref)(now))}`,
									"data-testid": "errors-stat-fresh"
								}, null, 8, [
									"label",
									"value",
									"sub"
								]),
								(0, vue_exports.createVNode)(Stat_default, {
									label: "Betroffene Personen",
									value: (0, vue_exports.unref)(data).stats.people24h,
									sub: "angemeldet, letzte 24 h",
									"data-testid": "errors-stat-people"
								}, null, 8, ["value"])
							]),
							_: 1
						}),
						(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-end gap-3" }, [
							(0, vue_exports.createVNode)("div", {
								class: "flex flex-wrap gap-1.5",
								role: "group",
								"aria-label": "Stand"
							}, [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(STATE_FILTERS, (f) => {
								return (0, vue_exports.createVNode)(Button_default, {
									key: f.key,
									size: "s",
									"aria-pressed": (0, vue_exports.unref)(stateFilter) === f.key,
									"data-testid": `errors-filter-${f.key}`,
									onClick: ($event) => stateFilter.value = f.key
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.label) + " ", 1), (0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(countOf(f.key)), 1)]),
									_: 2
								}, 1032, [
									"aria-pressed",
									"data-testid",
									"onClick"
								]);
							}), 64))]),
							(0, vue_exports.createVNode)("div", {
								class: "flex flex-wrap gap-1.5",
								role: "group",
								"aria-label": "Quelle"
							}, [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(SOURCE_FILTERS, (f) => {
								return (0, vue_exports.createVNode)(Button_default, {
									key: f.key,
									size: "s",
									"aria-pressed": (0, vue_exports.unref)(sourceFilter) === f.key,
									"data-testid": `errors-source-${f.key}`,
									onClick: ($event) => sourceFilter.value = f.key
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.label), 1)]),
									_: 2
								}, 1032, [
									"aria-pressed",
									"data-testid",
									"onClick"
								]);
							}), 64))]),
							(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(search),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
								size: "s",
								type: "search",
								class: "min-w-[240px] flex-1",
								placeholder: "Suchen: Meldung, Datei, Seite",
								"aria-label": "Fehlergruppen durchsuchen",
								"data-testid": "errors-search"
							}, null, 8, ["modelValue", "onUpdate:modelValue"])
						]),
						(0, vue_exports.createVNode)(Card_default, { "data-testid": "errors-list" }, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("FEHLERGRUPPEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(visible).length) + ")", 1)]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Balken = letzte 24 h je Stunde")]),
								_: 1
							}), !(0, vue_exports.unref)(visible).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
							}, " Keine Fehler in dieser Auswahl. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
								key: 1,
								class: "m-0 list-none p-0"
							}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(visible), (g) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
									key: g.id,
									class: "border-t border-line first:border-t-0"
								}, [(0, vue_exports.createVNode)("button", {
									type: "button",
									class: "grid w-full cursor-pointer grid-cols-[4px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 bg-transparent py-3 pr-5 pl-0 text-left font-sans hover:bg-surface-300 aria-[current=true]:bg-surface-300 min-[900px]:grid-cols-[4px_minmax(0,1fr)_90px_150px_140px]",
									"aria-current": (0, vue_exports.unref)(selId) === g.id,
									"data-state": g.state,
									"data-testid": "errors-row",
									onClick: ($event) => open(g)
								}, [
									(0, vue_exports.createVNode)("span", { class: ["h-full min-h-10 self-stretch rounded-r-xs", EDGE[g.state]] }, null, 2),
									(0, vue_exports.createVNode)("span", { class: "flex min-w-0 flex-col gap-1.5" }, [(0, vue_exports.createVNode)("span", { class: "truncate font-mono text-[13px] text-ink" }, (0, vue_exports.toDisplayString)(g.title), 1), (0, vue_exports.createVNode)("span", { class: "flex flex-wrap items-center gap-1.5 text-[12px] text-ink-muted" }, [
										(0, vue_exports.createVNode)(Chip_default, {
											size: "s",
											variant: "muted"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ERROR_SOURCE_LABEL)[g.source]), 1)]),
											_: 2
										}, 1024),
										(0, vue_exports.createVNode)("span", { class: "font-mono" }, (0, vue_exports.toDisplayString)(g.location), 1),
										g.fresh ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
											key: 0,
											size: "s",
											variant: "danger",
											"data-testid": "errors-fresh"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(liveLabel) ? `NEU SEIT ${(0, vue_exports.unref)(liveLabel)}` : "NEU"), 1)]),
											_: 1
										})) : (0, vue_exports.createCommentVNode)("", true),
										g.ticket ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
											key: 1,
											size: "s",
											variant: "ok",
											"data-testid": "errors-ticket"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(g.ticket.key) + " · " + (0, vue_exports.toDisplayString)(g.ticket.statusLabel), 1)]),
											_: 2
										}, 1024)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
											key: 2,
											size: "s",
											variant: CHIP[g.state],
											"data-testid": "errors-state"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ERROR_STATE_LABEL)[g.state]), 1)]),
											_: 2
										}, 1032, ["variant"]))
									])]),
									(0, vue_exports.createVNode)("span", { class: "flex flex-col items-end text-right" }, [(0, vue_exports.createVNode)("span", {
										class: "font-display text-[22px] leading-none font-bold text-ink",
										"data-testid": "errors-count"
									}, (0, vue_exports.toDisplayString)(g.count) + "×", 1), (0, vue_exports.createVNode)("small", { class: "text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(g.people ? pl(g.people, "Person", "Personen") : "ohne Person"), 1)]),
									(0, vue_exports.createVNode)("span", {
										class: "flex h-7 items-end gap-px max-[899px]:col-span-2 max-[899px]:col-start-2",
										"aria-label": `${g.count24h} in den letzten 24 Stunden`,
										role: "img"
									}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(sparkHeights)(g.spark), (h, i) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("i", {
											key: i,
											class: ["block flex-1 rounded-t-[1px]", [SPARK[g.state], g.spark[i] ? "" : "opacity-25"]],
											style: { height: `${h}%` }
										}, null, 6);
									}), 128))], 8, ["aria-label"]),
									(0, vue_exports.createVNode)("span", { class: "text-[12px] leading-[1.5] text-ink-muted max-[899px]:hidden" }, [
										(0, vue_exports.createTextVNode)(" zuletzt " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtAgo)(g.lastSeenAt, (0, vue_exports.unref)(now))), 1),
										(0, vue_exports.createVNode)("br"),
										(0, vue_exports.createTextVNode)("erstmals " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)(g.firstSeenAt)), 1)
									])
								], 8, [
									"aria-current",
									"data-state",
									"onClick"
								])]);
							}), 128))]))]),
							_: 1
						}),
						(0, vue_exports.createVNode)("p", { class: "m-0 max-w-[820px] text-[12px] text-ink-dim" }, " Gespeichert werden Meldung, Stacktrace, Ort (Anfrage ohne Inhalt bzw. Pfad der Seite ohne Abfrage), Browser (Name, Version, System) und bei Angemeldeten die Person, nur um sie zu zählen. Keine IP. Einzelne Vorkommen werden nach 30 Tagen gelöscht, Gruppen bleiben. ")
					])) : (0, vue_exports.createCommentVNode)("", true), ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Teleport, { to: "body" }, [(0, vue_exports.unref)(selId) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("div", {
						class: "fixed inset-0 z-40 bg-black/50",
						"aria-hidden": "true",
						onClick: close
					}), (0, vue_exports.createVNode)(ErrorDrawer_default, {
						id: (0, vue_exports.unref)(selId),
						live: (0, vue_exports.unref)(liveLabel),
						fresh: (0, vue_exports.unref)(groups).find((g) => g.id === (0, vue_exports.unref)(selId))?.fresh ?? false,
						onClose: close,
						onChanged
					}, null, 8, [
						"id",
						"live",
						"fresh"
					])], 64)) : (0, vue_exports.createCommentVNode)("", true)]))];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/fehler.vue
var _sfc_setup = fehler_vue_vue_type_script_setup_true_lang_default.setup;
fehler_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/fehler.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var fehler_default = fehler_vue_vue_type_script_setup_true_lang_default;

export { fehler_default as default };
//# sourceMappingURL=fehler-CmkQDtcj.mjs.map

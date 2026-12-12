import { P as PortalPage_default } from './PortalPage-CAyjgVSO.mjs';
import { v as vue_exports, u as useSeoMeta, a as useRoute, H as useRouter, s as server_renderer_exports, c as useToast, a4 as berlinDate, B as Button_default, f as ssrRenderList, C as Chip_default, a5 as formatGermanDate, N as NuxtLink, r as renderList, $ as $fetch$1 } from '../virtual/entry.mjs';
import { u as useFetch, G as Glyph_default, L as Label_default } from './Label-DPJgve_-.mjs';
import { T as Tabs_default } from './Tabs-DRTDG117.mjs';
import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-Bman5bA9.mjs';
import { S as Stats_default, a as Stat_default } from './Stat-CeMCyeQ5.mjs';
import { N as Notice_default } from './Notice-9OWhwVjJ.mjs';
import { F as Field_default } from './Field-JSWsMAsI.mjs';
import { I as Input_default } from './Input-_IgyprrZ.mjs';
import { a as apiError, f as fmtWhen, b as fmtSlotTime, d as fmtAgo } from './format-D9GGgBv1.mjs';
import { C as CheckLabel_default } from './CheckLabel-CC9nx3oQ.mjs';
import { C as Card_default } from './Card-et5gkEb7.mjs';
import './useNotifications-LIJBtyXb.mjs';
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
import './Check-BPDZPWPJ.mjs';

// ../../packages/domain/src/changelog.ts
/** Wer einen Punkt sieht: alle, wer das Adminpanel öffnen darf (irgendeine Seite darin), nur Superuser */
var CHANGELOG_VISIBILITY = [
	"all",
	"admin",
	"superuser"
];
var CHANGELOG_VISIBILITY_LABELS = {
	all: "Alle",
	admin: "Adminpanel",
	superuser: "Superuser"
};
/** Vorschläge für den Bereich; eigene Bereiche sind erlaubt */
var CHANGELOG_AREAS = [
	"Portal",
	"Dashboard",
	"Missionen",
	"Mitglieder",
	"Profil",
	"Lexikon & Technik",
	"Modset",
	"Adminpanel",
	"Discord",
	"TeamSpeak"
];
var CHANGELOG_LIMITS = {
	title: 160,
	summary: 300,
	area: 40,
	text: 2e3,
	items: 60
};
// ../../packages/domain/src/github.ts
/**
* Entwicklerportal › GitHub: Themen der Repos (Farbe je Repo), Eingaben prüfen und Verweise lesbar machen.
* Das Portal-Repo kommt aus NUXT_GITHUB_REPO, weitere Repos (Mods, Server-Skripte …) trägt man im Portal ein.
*/
var GITHUB_THEME_COLORS = [
	"blau",
	"gruen",
	"lila",
	"tuerkis",
	"rosa",
	"gelb"
];
/** Farbe je Thema: gut lesbar auf dunklem Grund (Text, Rand und Fläche leiten sich davon ab) */
var GITHUB_THEME_HEX = {
	blau: "#8db8e8",
	gruen: "#9cbf4a",
	lila: "#b4a5f8",
	tuerkis: "#4fd1e0",
	rosa: "#f58ba5",
	gelb: "#f2c14e"
};
var GITHUB_THEME_LABELS = {
	blau: "Blau",
	gruen: "Grün",
	lila: "Lila",
	tuerkis: "Türkis",
	rosa: "Rosa",
	gelb: "Gelb"
};
function isGithubThemeColor(v) {
	return typeof v === "string" && GITHUB_THEME_COLORS.includes(v);
}
// ../../packages/domain/src/github-merge.ts
function mergeRunText(state, count, message) {
	const what = count > 1 ? `Die ${count} PRs` : "Der PR";
	if (state === "merged") return `${what} ${count > 1 ? "sind" : "ist"} gemergt.`;
	if (state === "enqueued") return `${what} ${count > 1 ? "stehen" : "steht"} in der Merge-Warteschlange von GitHub.`;
	if (state === "pending") return "GitHub merged gerade …";
	return `GitHub hat nicht gemergt${message ? `: ${message}` : "."}`;
}
var PULL_VERDICT_LABEL = {
	tested: "Getestet",
	broken: "Fehlerhaft"
};
/** 03 GitHub: Filter nach Testvermerk. Gilt nur für Portal-PRs; Commits und andere Repos fallen bei allem außer „Alle“ raus. */
var PULL_TEST_FILTERS = [
	"all",
	"untested",
	"tested",
	"broken"
];
var PULL_TEST_FILTER_LABEL = {
	all: "Alle",
	untested: "Ungetestet",
	tested: "Getestet",
	broken: "Fehlerhaft"
};
// app/utils/github-theme.ts
/** Farbe eines Repo-Themas (unbekannt = Türkis) */
function themeHex(color) {
	return GITHUB_THEME_HEX[isGithubThemeColor(color) ? color : "tuerkis"];
}
// app/components/github/ThemeChip.vue?vue&type=script&setup=true&lang.ts
var ThemeChip_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "ThemeChip",
	__ssrInlineRender: true,
	props: {
		theme: {},
		color: {},
		title: {}
	},
	setup(__props) {
		const props = __props;
		const hex = (0, vue_exports.computed)(() => themeHex(props.color));
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<span${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "inline-flex items-center self-center rounded-xs border px-1.5 font-mono text-[10px] leading-[1.7] tracking-[0.06em] whitespace-nowrap uppercase",
				style: {
					color: (0, vue_exports.unref)(hex),
					borderColor: `color-mix(in srgb, ${(0, vue_exports.unref)(hex)} 55%, transparent)`,
					background: `color-mix(in srgb, ${(0, vue_exports.unref)(hex)} 13%, transparent)`
				},
				title: __props.title,
				"data-testid": "theme-chip"
			}, _attrs))}>${(0, server_renderer_exports.ssrInterpolate)(__props.theme)}</span>`);
		};
	}
});
// app/components/github/ThemeChip.vue
var _sfc_setup$6 = ThemeChip_vue_vue_type_script_setup_true_lang_default.setup;
ThemeChip_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/github/ThemeChip.vue");
	return _sfc_setup$6 ? _sfc_setup$6(props, ctx) : void 0;
};
var ThemeChip_default = Object.assign(ThemeChip_vue_vue_type_script_setup_true_lang_default, { __name: "GithubThemeChip" });
// app/components/dev/PullTestChip.vue?vue&type=script&setup=true&lang.ts
var PullTestChip_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PullTestChip",
	__ssrInlineRender: true,
	props: { test: {} },
	setup(__props) {
		/** 03 GitHub: Chip mit dem neuesten Testvermerk eines PRs; Kommentar, Person und Zeit im Tooltip */
		const props = __props;
		const tip = (0, vue_exports.computed)(() => {
			const t = props.test;
			const head = `${PULL_VERDICT_LABEL[t.verdict]} von ${t.by ?? "Unbekannt"}, ${fmtWhen(t.at)}${t.outdated ? " (seitdem neue Commits)" : ""}`;
			return t.comment ? `${head}\n${t.comment}` : head;
		});
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, (0, vue_exports.mergeProps)({
				variant: __props.test.outdated ? "dim" : __props.test.verdict === "tested" ? "ok" : "danger",
				size: "s",
				title: (0, vue_exports.unref)(tip),
				"data-testid": `github-test-${__props.test.verdict}`
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(PULL_VERDICT_LABEL)[__props.test.verdict])}${(0, server_renderer_exports.ssrInterpolate)(__props.test.outdated ? " · älter" : "")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(PULL_VERDICT_LABEL)[__props.test.verdict]) + (0, vue_exports.toDisplayString)(__props.test.outdated ? " · älter" : ""), 1)];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/components/dev/PullTestChip.vue
var _sfc_setup$5 = PullTestChip_vue_vue_type_script_setup_true_lang_default.setup;
PullTestChip_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/PullTestChip.vue");
	return _sfc_setup$5 ? _sfc_setup$5(props, ctx) : void 0;
};
var PullTestChip_default = Object.assign(PullTestChip_vue_vue_type_script_setup_true_lang_default, { __name: "DevPullTestChip" });
// app/components/dev/PullTest.vue?vue&type=script&setup=true&lang.ts
var PullTest_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PullTest",
	__ssrInlineRender: true,
	props: {
		number: {},
		sha: {},
		reviews: {},
		open: { type: Boolean }
	},
	emits: ["changed"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = useToast();
		const verdict = (0, vue_exports.ref)(null);
		const comment = (0, vue_exports.ref)("");
		const ticket = (0, vue_exports.ref)(true);
		const priority = (0, vue_exports.ref)("high");
		const assignee = (0, vue_exports.ref)("me");
		const busy = (0, vue_exports.ref)(false);
		(0, vue_exports.watch)(() => props.number, () => {
			verdict.value = null;
			comment.value = "";
			ticket.value = true;
		});
		const latest = (0, vue_exports.computed)(() => props.reviews[0] ?? null);
		const outdated = (r) => r.headSha.toLowerCase() !== props.sha.toLowerCase();
		const chip = (v) => v === "tested" ? "ok" : "danger";
		async function save() {
			if (!verdict.value || busy.value) return;
			busy.value = true;
			try {
				const withTicket = verdict.value === "broken" && ticket.value;
				const r = await $fetch$1(`/api/dev/github/pulls/${props.number}/reviews`, {
					method: "POST",
					body: {
						verdict: verdict.value,
						comment: comment.value,
						sha: props.sha,
						ticket: withTicket ? {
							priority: priority.value,
							assignToMe: assignee.value === "me"
						} : null
					}
				});
				toast.add({
					title: r.ticket ? `Als fehlerhaft markiert, ${r.ticket} angelegt.` : `Als ${PULL_VERDICT_LABEL[verdict.value].toLowerCase()} markiert.`,
					color: "success"
				});
				verdict.value = null;
				comment.value = "";
				ticket.value = true;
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
		const removing = (0, vue_exports.ref)(null);
		async function remove(r) {
			removing.value = r.id;
			try {
				await $fetch$1(`/api/dev/github/pulls/${props.number}/reviews/${r.id}`, { method: "DELETE" });
				toast.add({
					title: r.ticket ? `Vermerk zurückgenommen, ${r.ticket} bleibt bestehen.` : "Vermerk zurückgenommen.",
					color: "success"
				});
				emit("changed");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				removing.value = null;
			}
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<section${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col gap-2.5 rounded-md border border-line bg-surface-200 p-4",
				"data-testid": "pull-test"
			}, _attrs))}><div class="flex flex-wrap items-center gap-2"><h3 class="m-0 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase"> Test </h3>`);
			if ((0, vue_exports.unref)(latest)) {
				_push(`<!--[-->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					variant: chip((0, vue_exports.unref)(latest).verdict),
					size: "s",
					"data-testid": "pull-test-state"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(PULL_VERDICT_LABEL)[(0, vue_exports.unref)(latest).verdict])}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(PULL_VERDICT_LABEL)[(0, vue_exports.unref)(latest).verdict]), 1)];
					}),
					_: 1
				}, _parent));
				if (outdated((0, vue_exports.unref)(latest))) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					variant: "dim",
					size: "s",
					title: `Getestet wurde ${(0, vue_exports.unref)(latest).headSha.slice(0, 7)}, aktuell ist ${__props.sha.slice(0, 7)}`,
					"data-testid": "pull-test-outdated"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Älterer Stand `);
						else return [(0, vue_exports.createTextVNode)(" Älterer Stand ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`<span class="text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(latest).by ?? "Unbekannt")} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtAgo)((0, vue_exports.unref)(latest).at))}</span><!--]-->`);
			} else _push(`<span class="text-[12px] text-ink-dim">Noch nicht getestet</span>`);
			_push(`</div><div class="flex flex-wrap gap-2" role="group" aria-label="Testergebnis">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-pressed": (0, vue_exports.unref)(verdict) === "tested",
				"data-testid": "pull-test-tested",
				onClick: ($event) => verdict.value = (0, vue_exports.unref)(verdict) === "tested" ? null : "tested"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "check" }, null, _parent, _scopeId));
						_push(` Getestet `);
					} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "check" }), (0, vue_exports.createTextVNode)(" Getestet ")];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-pressed": (0, vue_exports.unref)(verdict) === "broken",
				"data-testid": "pull-test-broken",
				onClick: ($event) => verdict.value = (0, vue_exports.unref)(verdict) === "broken" ? null : "broken"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "warning" }, null, _parent, _scopeId));
						_push(` Fehlerhaft `);
					} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "warning" }), (0, vue_exports.createTextVNode)(" Fehlerhaft ")];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
			if ((0, vue_exports.unref)(verdict)) {
				_push(`<!--[-->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: (0, vue_exports.unref)(verdict) === "broken" ? "Was geht nicht? (optional)" : "Kommentar (optional)" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(comment),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(comment) ? comment.value = $event : null,
							as: "textarea",
							rows: "3",
							maxlength: "2000",
							placeholder: (0, vue_exports.unref)(verdict) === "broken" ? "Schritte, Seite, erwartet vs. passiert …" : "Was hast du geprüft?",
							"data-testid": "pull-test-comment"
						}, null, _parent, _scopeId));
						else return [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(comment),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(comment) ? comment.value = $event : null,
							as: "textarea",
							rows: "3",
							maxlength: "2000",
							placeholder: (0, vue_exports.unref)(verdict) === "broken" ? "Schritte, Seite, erwartet vs. passiert …" : "Was hast du geprüft?",
							"data-testid": "pull-test-comment"
						}, null, 8, [
							"modelValue",
							"onUpdate:modelValue",
							"placeholder"
						])];
					}),
					_: 1
				}, _parent));
				if ((0, vue_exports.unref)(verdict) === "broken") {
					_push(`<!--[-->`);
					_push((0, server_renderer_exports.ssrRenderComponent)(CheckLabel_default, {
						modelValue: (0, vue_exports.unref)(ticket),
						"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(ticket) ? ticket.value = $event : null,
						"data-testid": "pull-test-ticket"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` BUG-Ticket anlegen `);
							else return [(0, vue_exports.createTextVNode)(" BUG-Ticket anlegen ")];
						}),
						_: 1
					}, _parent));
					if ((0, vue_exports.unref)(ticket)) {
						_push(`<div class="flex flex-wrap items-end gap-3">`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Priorität" }, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: (0, vue_exports.unref)(priority),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(priority) ? priority.value = $event : null,
									as: "select",
									"data-testid": "pull-test-priority"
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
									"data-testid": "pull-test-priority"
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
						_push(`<p class="m-0 basis-full text-[12px] text-ink-dim"> Landet als BUG-xx unter 09 Tickets (Spalte „Neu“), mit PR-Nummer im Titel und deinem Kommentar als Beschreibung. </p></div>`);
					} else _push(`<!---->`);
					_push(`<!--]-->`);
				} else _push(`<!---->`);
				if (!__props.open) _push(`<p class="m-0 text-[12px] text-ink-dim"> Der PR ist nicht mehr offen; der Vermerk gilt für seinen letzten Stand ${(0, server_renderer_exports.ssrInterpolate)(__props.sha.slice(0, 7))}. </p>`);
				else _push(`<!---->`);
				_push(`<div class="flex flex-wrap gap-2">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					variant: (0, vue_exports.unref)(verdict) === "broken" ? "danger" : "primary",
					disabled: (0, vue_exports.unref)(busy),
					"data-testid": "pull-test-save",
					onClick: save
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(busy) ? "Speichert …" : (0, vue_exports.unref)(verdict) === "broken" ? (0, vue_exports.unref)(ticket) ? "Fehlerhaft + Ticket anlegen" : "Als fehlerhaft markieren" : "Als getestet markieren")}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy) ? "Speichert …" : (0, vue_exports.unref)(verdict) === "broken" ? (0, vue_exports.unref)(ticket) ? "Fehlerhaft + Ticket anlegen" : "Als fehlerhaft markieren" : "Als getestet markieren"), 1)];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					variant: "ghost",
					disabled: (0, vue_exports.unref)(busy),
					onClick: ($event) => verdict.value = null
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Abbrechen `);
						else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
					}),
					_: 1
				}, _parent));
				_push(`</div><!--]-->`);
			} else _push(`<!---->`);
			if (__props.reviews.length) {
				_push(`<ul class="m-0 flex list-none flex-col rounded-md border border-line bg-surface-100 p-0"><!--[-->`);
				ssrRenderList(__props.reviews, (r) => {
					_push(`<li class="flex flex-col gap-1 border-b border-line px-3 py-2 last:border-b-0" data-testid="pull-test-entry"><div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						variant: chip(r.verdict),
						size: "s"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(PULL_VERDICT_LABEL)[r.verdict])}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(PULL_VERDICT_LABEL)[r.verdict]), 1)];
						}),
						_: 2
					}, _parent));
					_push(`<span class="text-[13px] text-ink">${(0, server_renderer_exports.ssrInterpolate)(r.by ?? "Unbekannt")}</span><span class="font-mono text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(r.at))} · Stand ${(0, server_renderer_exports.ssrInterpolate)(r.headSha.slice(0, 7))}${(0, server_renderer_exports.ssrInterpolate)(outdated(r) ? " (älter)" : "")}</span>`);
					if (r.ticket) _push(ssrRenderNuxtLink(NuxtLink, {
						to: `/entwickler/tickets?t=${r.ticket}`,
						class: "font-mono text-[12px] text-accent-text no-underline hover:underline",
						"data-testid": "pull-test-ticket-link"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(r.ticket)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.ticket), 1)];
						}),
						_: 2
					}, _parent));
					else _push(`<!---->`);
					_push(`<span class="flex-1"></span>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						variant: "ghost",
						disabled: (0, vue_exports.unref)(removing) === r.id,
						"aria-label": `Vermerk von ${r.by ?? "Unbekannt"} zurücknehmen`,
						"data-testid": "pull-test-remove",
						onClick: ($event) => remove(r)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "undo" }, null, _parent, _scopeId));
								_push(` Zurücknehmen `);
							} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "undo" }), (0, vue_exports.createTextVNode)(" Zurücknehmen ")];
						}),
						_: 2
					}, _parent));
					_push(`</div>`);
					if (r.comment) _push(`<p class="m-0 text-[13px] leading-normal whitespace-pre-line text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)(r.comment)}</p>`);
					else _push(`<!---->`);
					_push(`</li>`);
				});
				_push(`<!--]--></ul>`);
			} else _push(`<!---->`);
			_push(`</section>`);
		};
	}
});
// app/components/dev/PullTest.vue
var _sfc_setup$4 = PullTest_vue_vue_type_script_setup_true_lang_default.setup;
PullTest_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/PullTest.vue");
	return _sfc_setup$4 ? _sfc_setup$4(props, ctx) : void 0;
};
var PullTest_default = Object.assign(PullTest_vue_vue_type_script_setup_true_lang_default, { __name: "DevPullTest" });
// app/components/dev/PullDrawer.vue?vue&type=script&setup=true&lang.ts
var PullDrawer_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PullDrawer",
	__ssrInlineRender: true,
	props: { number: {} },
	emits: [
		"close",
		"merged",
		"reviewed"
	],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = useToast();
		const { data, error, pending } = useFetch(() => `/api/dev/github/pulls/${props.number}`, "$-JzpR1DdYX");
		const reloading = (0, vue_exports.ref)(false);
		async function reload() {
			reloading.value = true;
			try {
				data.value = await $fetch$1(`/api/dev/github/pulls/${props.number}`, { query: { refresh: 1 } });
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				reloading.value = false;
			}
		}
		async function onReviewed() {
			await reload();
			emit("reviewed");
		}
		const STATE_LABEL = {
			open: "Offen",
			closed: "Geschlossen",
			merged: "Gemergt"
		};
		const stateChip = (d) => d.state === "open" ? d.draft ? {
			label: "Entwurf",
			variant: "dim"
		} : {
			label: "Offen",
			variant: "pending"
		} : {
			label: STATE_LABEL[d.state],
			variant: d.state === "merged" ? "ok" : "danger"
		};
		const CHECKS = {
			ok: {
				label: "Checks grün",
				variant: "ok"
			},
			failed: {
				label: "Checks rot",
				variant: "danger"
			},
			running: {
				label: "Checks laufen",
				variant: "pending"
			},
			none: {
				label: "Keine Checks",
				variant: "dim"
			}
		};
		function checkChip(c) {
			if (c.status !== "completed") return {
				label: c.status === "queued" ? "Wartet" : "Läuft",
				variant: "pending"
			};
			if (c.conclusion === "success") return {
				label: "Erfolg",
				variant: "ok"
			};
			if (c.conclusion === "skipped") return {
				label: "Übersprungen",
				variant: "dim"
			};
			if (c.conclusion === "neutral") return {
				label: "Neutral",
				variant: "dim"
			};
			return {
				label: "Fehlgeschlagen",
				variant: "danger"
			};
		}
		function duration(c) {
			if (!c.startedAt || !c.completedAt) return "";
			const sec = Math.max(0, Math.round((new Date(c.completedAt).getTime() - new Date(c.startedAt).getTime()) / 1e3));
			return sec >= 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec} s`;
		}
		const TOKEN_LABEL = {
			own: "dein eigenes Token",
			deploy: "das Deploy-Token",
			portal: "das Portal-Token"
		};
		const FILE_STATUS = {
			added: "neu",
			removed: "gelöscht",
			modified: "geändert",
			renamed: "umbenannt"
		};
		const stackTop = (0, vue_exports.computed)(() => [...data.value?.stack?.members ?? []].reverse());
		const mergeLabel = (0, vue_exports.computed)(() => {
			const n = data.value?.plan.numbers.length ?? 0;
			if (!data.value?.stack || n <= 1) return "Mergen (Merge-Commit)";
			return data.value.stack.position === data.value.stack.size ? `Ganzen Stack mergen (${n} PRs)` : `Stack bis hier mergen (${n} PRs)`;
		});
		const confirm = (0, vue_exports.ref)(false);
		const force = (0, vue_exports.ref)(false);
		const busy = (0, vue_exports.ref)(false);
		const run = (0, vue_exports.ref)(null);
		let poll;
		(0, vue_exports.watch)(() => props.number, () => {
			confirm.value = false;
			force.value = false;
			run.value = null;
			clearTimeout(poll);
		});
		async function finish(state, message, count) {
			run.value = {
				state,
				message,
				count
			};
			if (state === "merged") {
				toast.add({
					title: mergeRunText(state, count, message),
					color: "success"
				});
				emit("merged");
				await reload();
			}
		}
		async function watchRun(uuid, count, tries = 0) {
			try {
				const r = await $fetch$1(`/api/dev/github/pulls/${props.number}/merge`, { query: { uuid } });
				if (r.state === "pending" || r.state === "enqueued") {
					run.value = {
						state: r.state,
						message: r.message,
						count
					};
					if (tries < 45) poll = setTimeout(() => void watchRun(uuid, count, tries + 1), 2e3);
					else run.value = {
						state: r.state,
						message: "GitHub ist nach 90 Sekunden noch nicht fertig. Stand auf GitHub prüfen oder neu laden.",
						count
					};
					return;
				}
				await finish(r.state, r.message, count);
			} catch (e) {
				run.value = {
					state: "failed",
					message: apiError(e).message,
					count
				};
			}
		}
		async function merge() {
			const d = data.value;
			if (!d) return;
			busy.value = true;
			run.value = null;
			try {
				const r = await $fetch$1(`/api/dev/github/pulls/${props.number}/merge`, {
					method: "POST",
					body: {
						sha: d.head.sha,
						force: force.value
					}
				});
				confirm.value = false;
				const count = r.numbers.length;
				if ((r.state === "pending" || r.state === "enqueued") && r.uuid) {
					run.value = {
						state: r.state,
						message: r.message,
						count
					};
					poll = setTimeout(() => void watchRun(r.uuid, count), 1500);
				} else await finish(r.state, r.message, count);
			} catch (e) {
				run.value = {
					state: "failed",
					message: apiError(e).message,
					count: d.plan.numbers.length
				};
			} finally {
				busy.value = false;
			}
		}
		const running = (0, vue_exports.computed)(() => run.value?.state === "pending" || run.value?.state === "enqueued");
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<aside${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "fixed inset-y-0 right-0 z-50 flex w-[min(680px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100",
				"aria-label": `PR #${__props.number}`,
				"data-testid": "pull-drawer"
			}, _attrs))}><div class="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface-100 px-5 py-3"><a${(0, server_renderer_exports.ssrRenderAttr)("href", (0, vue_exports.unref)(data)?.url ?? "#")} target="_blank" rel="noopener" class="font-mono text-[14px] font-medium text-accent-text no-underline hover:underline">#${(0, server_renderer_exports.ssrInterpolate)(__props.number)} `);
			_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "external" }, null, _parent));
			_push(`</a>`);
			if ((0, vue_exports.unref)(data)) _push(`<span class="text-[12px] text-ink-dim">Stand ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtAgo)((0, vue_exports.unref)(data).fetchedAt))}</span>`);
			else _push(`<!---->`);
			_push(`<span class="flex-1"></span>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				variant: "ghost",
				disabled: (0, vue_exports.unref)(reloading),
				"data-testid": "pull-reload",
				onClick: reload
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "refresh" }, null, _parent, _scopeId));
						_push(` Neu laden `);
					} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "refresh" }), (0, vue_exports.createTextVNode)(" Neu laden ")];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-label": "Schließen",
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
			if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) {
				_push(`<div class="px-5 py-4">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "danger" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message), 1)];
					}),
					_: 1
				}, _parent));
				_push(`</div>`);
			} else if ((0, vue_exports.unref)(pending) && !(0, vue_exports.unref)(data)) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"> Lädt … </p>`);
			else if ((0, vue_exports.unref)(data)) {
				_push(`<div class="flex flex-col gap-5 px-5 py-4"><header class="flex flex-col gap-2"><h2 class="m-0 text-[19px] leading-snug font-semibold text-ink" data-testid="pull-title">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).title)}</h2><div class="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					variant: stateChip((0, vue_exports.unref)(data)).variant,
					size: "s",
					"data-testid": "pull-state"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(stateChip((0, vue_exports.unref)(data)).label)}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(stateChip((0, vue_exports.unref)(data)).label), 1)];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					variant: CHECKS[(0, vue_exports.unref)(data).checks.state].variant,
					size: "s",
					"data-testid": "pull-checks-state"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(CHECKS[(0, vue_exports.unref)(data).checks.state].label)}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(CHECKS[(0, vue_exports.unref)(data).checks.state].label), 1)];
					}),
					_: 1
				}, _parent));
				if ((0, vue_exports.unref)(data).stack) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { size: "s" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Stack ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).stack.position)}/${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).stack.size)}`);
						else return [(0, vue_exports.createTextVNode)(" Stack " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).stack.position) + "/" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).stack.size), 1)];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`<!--[-->`);
				ssrRenderList((0, vue_exports.unref)(data).migrations, (m) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						key: m,
						variant: "danger",
						size: "s"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Migration ${(0, server_renderer_exports.ssrInterpolate)(m)}`);
							else return [(0, vue_exports.createTextVNode)(" Migration " + (0, vue_exports.toDisplayString)(m), 1)];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]-->`);
				if ((0, vue_exports.unref)(data).state === "open" && (0, vue_exports.unref)(data).mergeable === false) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
					variant: "danger",
					size: "s"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Konflikt `);
						else return [(0, vue_exports.createTextVNode)(" Konflikt ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`</div><div class="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[12px] text-ink-muted"><span>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).head.ref)} `);
				_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent));
				_push(` ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).base)}</span><span>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).author)}</span><span><span class="text-ok-text">+${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).additions)}</span> <span class="text-danger-text">−${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).deletions)}</span> · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).changedFiles)} Dateien · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).commitCount)} Commits</span>`);
				if ((0, vue_exports.unref)(data).mergedAt) _push(`<span>gemergt ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(data).mergedAt))}${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).mergedBy ? ` von ${(0, vue_exports.unref)(data).mergedBy}` : "")}</span>`);
				else _push(`<span>geändert ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(data).updatedAt))}</span>`);
				_push(`</div></header>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(PullTest_default, {
					number: __props.number,
					sha: (0, vue_exports.unref)(data).head.sha,
					reviews: (0, vue_exports.unref)(data).reviews,
					open: (0, vue_exports.unref)(data).state === "open",
					onChanged: onReviewed
				}, null, _parent));
				if ((0, vue_exports.unref)(data).state === "open" || (0, vue_exports.unref)(run)) {
					_push(`<section class="flex flex-col gap-2.5 rounded-md border border-line bg-surface-200 p-4" data-testid="pull-merge"><h3 class="m-0 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase"> Mergen in ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branch)}</h3>`);
					if ((0, vue_exports.unref)(run)) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
						variant: (0, vue_exports.unref)(run).state === "failed" ? "danger" : (0, vue_exports.unref)(run).state === "merged" ? "info" : "warn",
						"data-testid": "pull-merge-run"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mergeRunText)((0, vue_exports.unref)(run).state, (0, vue_exports.unref)(run).count, (0, vue_exports.unref)(run).message))} `);
								if ((0, vue_exports.unref)(run).state !== "failed" && (0, vue_exports.unref)(run).message && (0, vue_exports.unref)(run).state !== "merged") _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(run).message)}<!--]-->`);
								else _push(`<!---->`);
							} else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(mergeRunText)((0, vue_exports.unref)(run).state, (0, vue_exports.unref)(run).count, (0, vue_exports.unref)(run).message)) + " ", 1), (0, vue_exports.unref)(run).state !== "failed" && (0, vue_exports.unref)(run).message && (0, vue_exports.unref)(run).state !== "merged" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(run).message), 1)], 64)) : (0, vue_exports.createCommentVNode)("", true)];
						}),
						_: 1
					}, _parent));
					else _push(`<!---->`);
					if ((0, vue_exports.unref)(data).state === "open" && (0, vue_exports.unref)(run)?.state !== "merged") {
						_push(`<!--[--><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(data).plan.blockers, (b) => {
							_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
								key: b,
								variant: "danger",
								"data-testid": "pull-merge-blocker"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(b)}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(b), 1)];
								}),
								_: 2
							}, _parent));
						});
						_push(`<!--]-->`);
						if (!(0, vue_exports.unref)(data).plan.blockers.length) {
							_push(`<!--[--><p class="m-0 text-[13px] leading-normal text-ink-soft">`);
							if ((0, vue_exports.unref)(data).plan.numbers.length > 1) _push(`<!--[--> GitHub merged den Stack bis hier auf einmal: <span class="font-mono text-ink">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).plan.numbers.map((n) => `#${n}`).join(", "))}</span>. Klappt einer nicht, bleibt alles offen. <!--]-->`);
							else _push(`<!--[--> Der PR geht mit einem Merge-Commit nach ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branch)}. <!--]-->`);
							_push(` Über ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).token.source ? TOKEN_LABEL[(0, vue_exports.unref)(data).token.source] : "kein Token")}${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).token.login ? ` (${(0, vue_exports.unref)(data).token.login})` : "")}. </p>`);
							if ((0, vue_exports.unref)(data).plan.warnings.length) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
								variant: "warn",
								"data-testid": "pull-merge-warning"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).plan.warnings.join(" "))}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).plan.warnings.join(" ")), 1)];
								}),
								_: 1
							}, _parent));
							else _push(`<!---->`);
							if ((0, vue_exports.unref)(data).plan.warnings.length) _push((0, server_renderer_exports.ssrRenderComponent)(CheckLabel_default, {
								modelValue: (0, vue_exports.unref)(force),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(force) ? force.value = $event : null,
								"data-testid": "pull-merge-force"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Trotzdem mergen `);
									else return [(0, vue_exports.createTextVNode)(" Trotzdem mergen ")];
								}),
								_: 1
							}, _parent));
							else _push(`<!---->`);
							_push(`<div class="flex flex-wrap items-center gap-2">`);
							if (!(0, vue_exports.unref)(confirm)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								variant: "primary",
								disabled: (0, vue_exports.unref)(busy) || (0, vue_exports.unref)(running) || (0, vue_exports.unref)(data).plan.warnings.length > 0 && !(0, vue_exports.unref)(force),
								"data-testid": "pull-merge-button",
								onClick: ($event) => confirm.value = true
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mergeLabel))}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(mergeLabel)), 1)];
								}),
								_: 1
							}, _parent));
							else {
								_push(`<!--[--><span class="text-[13px] text-ink"> Wirklich ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).plan.numbers.map((n) => `#${n}`).join(", "))} nach ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branch)} mergen? </span>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									variant: "primary",
									disabled: (0, vue_exports.unref)(busy),
									"data-testid": "pull-merge-confirm",
									onClick: merge
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(busy) ? "Wird angestoßen …" : "Ja, mergen")}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy) ? "Wird angestoßen …" : "Ja, mergen"), 1)];
									}),
									_: 1
								}, _parent));
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									variant: "ghost",
									disabled: (0, vue_exports.unref)(busy),
									onClick: ($event) => confirm.value = false
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Abbrechen `);
										else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
									}),
									_: 1
								}, _parent));
								_push(`<!--]-->`);
							}
							_push(`</div><!--]-->`);
						} else _push(`<!---->`);
						_push(`<!--]-->`);
					} else _push(`<!---->`);
					_push(`</section>`);
				} else _push(`<!---->`);
				if ((0, vue_exports.unref)(data).stack) {
					_push(`<section class="flex flex-col gap-2" data-testid="pull-stack"><h3 class="m-0 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase"> Stack #${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).stack.number)} auf ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).stack.base)} · oben zuerst </h3><ul class="m-0 flex list-none flex-col rounded-md border border-line p-0"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(stackTop), (m) => {
						_push(`<li class="${(0, server_renderer_exports.ssrRenderClass)([m.number === __props.number ? "bg-accent-soft" : "", "flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line px-3 py-2 last:border-b-0"])}" data-testid="pull-stack-member"><a${(0, server_renderer_exports.ssrRenderAttr)("href", m.url)} target="_blank" rel="noopener" class="font-mono text-[12px] text-accent-text no-underline hover:underline">#${(0, server_renderer_exports.ssrInterpolate)(m.number)}</a><span class="min-w-0 flex-1 text-[13px] text-ink">${(0, server_renderer_exports.ssrInterpolate)(m.title)}</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							variant: stateChip(m).variant,
							size: "s"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(stateChip(m).label)}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(stateChip(m).label), 1)];
							}),
							_: 2
						}, _parent));
						if (m.state === "open") _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							variant: CHECKS[m.checks].variant,
							size: "s"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(CHECKS[m.checks].label)}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(CHECKS[m.checks].label), 1)];
							}),
							_: 2
						}, _parent));
						else _push(`<!---->`);
						if (m.along) _push(`<span class="font-mono text-[11px] text-accent-text" data-testid="pull-stack-along">geht mit</span>`);
						else _push(`<!---->`);
						_push(`</li>`);
					});
					_push(`<!--]--></ul></section>`);
				} else _push(`<!---->`);
				_push(`<section class="flex flex-col gap-2" data-testid="pull-checks"><h3 class="m-0 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase"> Checks · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).head.sha.slice(0, 7))}</h3>`);
				if (!(0, vue_exports.unref)(data).checks.list.length) _push(`<p class="m-0 text-[13px] text-ink-muted"> Für diesen Stand gibt es keine Checks. </p>`);
				else {
					_push(`<ul class="m-0 flex list-none flex-col rounded-md border border-line p-0"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(data).checks.list, (c) => {
						_push(`<li class="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line px-3 py-2 last:border-b-0" data-testid="pull-check">`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							variant: checkChip(c).variant,
							size: "s"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(checkChip(c).label)}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(checkChip(c).label), 1)];
							}),
							_: 2
						}, _parent));
						(0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(c.url ? "a" : "span"), {
							href: c.url ?? void 0,
							target: "_blank",
							rel: "noopener",
							class: "min-w-0 flex-1 text-[13px] text-ink no-underline hover:underline"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(c.name)}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.name), 1)];
							}),
							_: 2
						}), _parent);
						_push(`<span class="font-mono text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)([c.app, duration(c)].filter(Boolean).join(" · "))}</span></li>`);
					});
					_push(`<!--]--></ul>`);
				}
				_push(`</section>`);
				if ((0, vue_exports.unref)(data).body.length) {
					_push(`<section class="flex flex-col gap-1.5 text-[13px] leading-normal text-ink-soft" data-testid="pull-body"><h3 class="m-0 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase"> Beschreibung </h3><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(data).body, (b, bi) => {
						_push(`<!--[-->`);
						if (b.kind === "h") _push(`<h4 class="m-0 mt-1 text-[13px] font-semibold text-ink">${(0, server_renderer_exports.ssrInterpolate)(b.text)}</h4>`);
						else _push(`<p class="${(0, server_renderer_exports.ssrRenderClass)([b.kind === "li" && "pl-4 -indent-3", "m-0"])}">${(0, server_renderer_exports.ssrInterpolate)(b.kind === "li" ? "• " : "")}${(0, server_renderer_exports.ssrInterpolate)(b.text)}</p>`);
						_push(`<!--]-->`);
					});
					_push(`<!--]--></section>`);
				} else _push(`<!---->`);
				_push(`<details class="text-[13px]" data-testid="pull-files"><summary class="cursor-pointer font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase select-none"> Dateien (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).changedFiles)}) </summary><ul class="m-0 mt-2 flex list-none flex-col gap-1 p-0"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(data).files, (f) => {
					_push(`<li class="flex items-baseline gap-2.5 font-mono text-[12px]"><span class="w-[72px] shrink-0 text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(FILE_STATUS[f.status] ?? f.status)}</span><span class="min-w-0 flex-1 break-all text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)(f.name)}</span><span class="shrink-0"><span class="text-ok-text">+${(0, server_renderer_exports.ssrInterpolate)(f.additions)}</span> <span class="text-danger-text">−${(0, server_renderer_exports.ssrInterpolate)(f.deletions)}</span></span></li>`);
				});
				_push(`<!--]--></ul>`);
				if ((0, vue_exports.unref)(data).changedFiles > (0, vue_exports.unref)(data).files.length) _push(`<p class="m-0 mt-2 text-ink-muted"> … und ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).changedFiles - (0, vue_exports.unref)(data).files.length)} weitere auf GitHub. </p>`);
				else _push(`<!---->`);
				_push(`</details><details class="text-[13px]" data-testid="pull-commits"><summary class="cursor-pointer font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase select-none"> Commits (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).commits.length)}) </summary><ul class="m-0 mt-2 flex list-none flex-col gap-1 p-0"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(data).commits, (cm) => {
					_push(`<li class="flex flex-wrap items-baseline gap-x-2.5"><a${(0, server_renderer_exports.ssrRenderAttr)("href", cm.url)} target="_blank" rel="noopener" class="font-mono text-[12px] text-ink-muted no-underline hover:underline">${(0, server_renderer_exports.ssrInterpolate)(cm.shortSha)}</a><span class="text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)(cm.title)}</span></li>`);
				});
				_push(`<!--]--></ul></details></div>`);
			} else _push(`<!---->`);
			_push(`</aside>`);
		};
	}
});
// app/components/dev/PullDrawer.vue
var _sfc_setup$3 = PullDrawer_vue_vue_type_script_setup_true_lang_default.setup;
PullDrawer_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/PullDrawer.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
var PullDrawer_default = Object.assign(PullDrawer_vue_vue_type_script_setup_true_lang_default, { __name: "DevPullDrawer" });
// app/utils/github-stacks.ts
function stackRows(pulls) {
	const out = [];
	const done = /* @__PURE__ */ new Set();
	const id = (p) => p.key ?? String(p.number);
	const stackId = (p) => `${p.repo ?? ""}#${p.stack?.number ?? ""}`;
	for (const p of pulls) {
		if (done.has(id(p))) continue;
		if (!p.stack) {
			done.add(id(p));
			out.push({
				pull: p,
				head: null,
				inStack: false,
				last: false
			});
			continue;
		}
		const sid = stackId(p);
		const group = pulls.filter((o) => o.stack && stackId(o) === sid && !done.has(id(o))).sort((a, b) => b.stack.position - a.stack.position);
		group.forEach((g, i) => {
			done.add(id(g));
			out.push({
				pull: g,
				head: i === 0 ? {
					number: p.stack.number,
					size: p.stack.size,
					shown: group.length
				} : null,
				inStack: true,
				last: i === group.length - 1
			});
		});
	}
	return out;
}
// app/components/dev/GithubChanges.vue?vue&type=script&setup=true&lang.ts
var STACK_ROW = "border-l-2 border-l-accent bg-surface-300/40 pl-[18px]";
var GithubChanges_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "GithubChanges",
	__ssrInlineRender: true,
	props: { repos: {} },
	emits: ["manage"],
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const search = (0, vue_exports.ref)("");
		const q = (0, vue_exports.ref)("");
		let timer;
		(0, vue_exports.watch)(search, (v) => {
			clearTimeout(timer);
			timer = setTimeout(() => q.value = v.trim(), 300);
		});
		const repo = (0, vue_exports.ref)("all");
		const filter = (0, vue_exports.ref)("all");
		const FILTERS = [
			{
				key: "all",
				label: "Alle"
			},
			{
				key: "pending",
				label: "Noch nicht live"
			},
			{
				key: "migration",
				label: "Mit Migration"
			},
			{
				key: "nochangelog",
				label: "Nicht im Changelog"
			}
		];
		const test = (0, vue_exports.ref)("all");
		const { data, error, pending, refresh } = useFetch("/api/dev/github/changes", { query: {
			q,
			filter,
			repo,
			test
		} }, "$7wdwRC7QpQ");
		const { data: totals, refresh: refreshTotals } = useFetch("/api/dev/github/changes", {
			query: { repo: "all" },
			pick: ["states"]
		}, "$ceLLVz49p2");
		const repoOf = (key) => props.repos.find((r) => r.key === key);
		const stateOf = (key) => totals.value?.states.find((s) => s.key === key) ?? null;
		function cardSub(r) {
			const st = stateOf(r.key);
			if (!st) return "lädt …";
			if (st.error) return st.error;
			if (st.pendingCount) return `${st.pendingCount} ${r.releaseBranch ? `nicht in ${r.releaseBranch}` : "nicht live"}`;
			return r.releaseBranch ? `alles in ${r.releaseBranch}` : "live beim Merge";
		}
		const toast = useToast();
		const taking = (0, vue_exports.ref)(null);
		async function take(c) {
			taking.value = c.key;
			try {
				await $fetch$1("/api/dev/github/take", {
					method: "POST",
					body: {
						repo: c.repo,
						ref: c.ref
					}
				});
				toast.add({
					title: `${c.label} steht jetzt im neuesten Changelog-Entwurf.`,
					color: "success"
				});
				await refresh();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				taking.value = null;
			}
		}
		const refreshing = (0, vue_exports.ref)(false);
		async function refreshNow() {
			refreshing.value = true;
			const before = data.value?.fetchedAt;
			try {
				const r = await $fetch$1("/api/dev/github/changes", { query: {
					q: q.value,
					filter: filter.value,
					repo: repo.value,
					test: test.value,
					refresh: 1
				} });
				data.value = r;
				for (const k of Object.keys(commits)) delete commits[k];
				refreshTotals();
				if (r.stale) toast.add({
					title: "GitHub ist gerade nicht erreichbar, es bleibt beim letzten Stand.",
					color: "warning"
				});
				else if (r.fetchedAt === before) toast.add({
					title: "Der Stand ist erst wenige Sekunden alt. In 30 Sekunden geht es wieder.",
					color: "neutral"
				});
				else toast.add({
					title: `Aktualisiert, Stand ${r.fetchedAt ? fmtSlotTime(r.fetchedAt) : "–"}.`,
					color: "success"
				});
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				refreshing.value = false;
			}
		}
		__expose({ refresh: async () => Promise.all([refresh(), refreshTotals()]) });
		const route = useRoute();
		const router = useRouter();
		const detail = (0, vue_exports.computed)(() => {
			const n = Number(route.query.pr);
			return Number.isInteger(n) && n > 0 ? n : null;
		});
		function openDetail(n) {
			const query = { ...route.query };
			if (n) query.pr = String(n);
			else delete query.pr;
			router.replace({ query });
		}
		async function onMerged() {
			await Promise.all([refresh(), refreshTotals()]);
		}
		const extra = (0, vue_exports.ref)([]);
		const page = (0, vue_exports.ref)(1);
		const hasMore = (0, vue_exports.ref)(false);
		const loading = (0, vue_exports.ref)(false);
		const moreError = (0, vue_exports.ref)("");
		(0, vue_exports.watch)(data, (d) => {
			extra.value = [];
			page.value = 1;
			moreError.value = "";
			hasMore.value = d?.hasMore ?? false;
		}, { immediate: true });
		async function loadMore() {
			loading.value = true;
			moreError.value = "";
			try {
				const next = await $fetch$1("/api/dev/github/changes", { query: {
					page: page.value + 1,
					q: q.value,
					filter: filter.value,
					repo: repo.value,
					test: test.value
				} });
				page.value += 1;
				extra.value.push(...next.changes);
				hasMore.value = next.hasMore;
			} catch (e) {
				moreError.value = apiError(e).message;
			} finally {
				loading.value = false;
			}
		}
		const all = (0, vue_exports.computed)(() => {
			const seen = /* @__PURE__ */ new Set();
			return [...data.value?.changes ?? [], ...extra.value].filter((c) => !seen.has(c.key) && seen.add(c.key));
		});
		const days = (0, vue_exports.computed)(() => {
			const groups = [];
			for (const c of all.value) {
				const day = berlinDate(new Date(c.at));
				const last = groups.at(-1);
				if (last?.day === day) last.list.push(c);
				else groups.push({
					day,
					list: [c]
				});
			}
			return groups.map((g) => ({
				day: g.day,
				rows: stackRows(g.list)
			}));
		});
		const openRows = (0, vue_exports.computed)(() => stackRows(data.value?.open ?? []));
		const errors = (0, vue_exports.computed)(() => (data.value?.states ?? []).filter((s) => s.error));
		const pendingSub = (0, vue_exports.computed)(() => {
			const parts = (data.value?.states ?? []).filter((s) => s.pendingCount).map((s) => `${repoOf(s.key)?.theme ?? s.key} ${s.pendingCount}`);
			return parts.length ? parts.join(" · ") : "alles live";
		});
		function stackHead(h) {
			return h.shown < h.size ? `Stack #${h.number} · ${h.shown} von ${h.size} PRs` : `Stack #${h.number} · ${h.size} PRs`;
		}
		function notLive(c) {
			const r = repoOf(c.repo);
			return r?.releaseBranch && c.repo !== "portal" ? `Nicht in ${r.releaseBranch}` : "Noch nicht live";
		}
		const commits = (0, vue_exports.reactive)({});
		return (_ctx, _push, _parent, _attrs) => {
			if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) _push(`<p${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted",
				"data-testid": "github-error"
			}, _attrs))}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
			else if ((0, vue_exports.unref)(data)) {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-col gap-4" }, _attrs))}><div class="flex flex-wrap items-center justify-between gap-3"><p class="m-0 text-[14px] text-ink-soft"> Jede Änderung aus allen eingetragenen Repos, die zuletzt übernommenen oben. Die Redaktion (07.1 im Einsatzportal) verweist weiter darauf. </p><div class="flex flex-wrap gap-2">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					disabled: (0, vue_exports.unref)(refreshing) || (0, vue_exports.unref)(pending),
					"data-testid": "github-refresh",
					onClick: refreshNow
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)((0, vue_exports.unref)(refreshing) ? "animate-spin" : "")}" aria-hidden="true"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "refresh" }, null, _parent, _scopeId));
							_push(`</span> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(refreshing) ? "Aktualisiert …" : "Aktualisieren")}`);
						} else return [(0, vue_exports.createVNode)("span", {
							class: (0, vue_exports.unref)(refreshing) ? "animate-spin" : "",
							"aria-hidden": "true"
						}, [(0, vue_exports.createVNode)(Glyph_default, { name: "refresh" })], 2), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(refreshing) ? "Aktualisiert …" : "Aktualisieren"), 1)];
					}),
					_: 1
				}, _parent));
				if ((0, vue_exports.unref)(data).deployUrl && stateOf("portal")?.pendingCount) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					to: "/entwickler/deploy",
					size: "s",
					"data-testid": "github-deploy"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(` Zum Deploy (${(0, server_renderer_exports.ssrInterpolate)(stateOf("portal")?.pendingCount)} warten) `);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
						} else return [(0, vue_exports.createTextVNode)(" Zum Deploy (" + (0, vue_exports.toDisplayString)(stateOf("portal")?.pendingCount) + " warten) ", 1), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					"data-testid": "github-manage",
					onClick: ($event) => emit("manage")
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Repos verwalten `);
						else return [(0, vue_exports.createTextVNode)(" Repos verwalten ")];
					}),
					_: 1
				}, _parent));
				_push(`</div></div><div class="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2.5" role="group" aria-label="Repo"><button type="button" class="flex cursor-pointer flex-col gap-1 rounded-md border border-l-[3px] border-line border-l-line-strong bg-surface-200 px-3.5 py-3 text-left font-sans text-[13px] text-ink-soft hover:border-line-strong aria-pressed:border-accent aria-pressed:bg-surface-300 aria-pressed:shadow-[0_0_0_1px_var(--accent)]"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(repo) === "all")} data-testid="github-repo-all"><span class="flex items-center gap-2 text-[15px] text-ink"><b class="font-semibold">Alle Repos</b><span class="ml-auto font-display text-[20px] leading-none font-semibold">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(totals)?.states.reduce((n, s) => n + s.total, 0) ?? "–")}</span></span><span class="truncate font-mono text-[12px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(__props.repos.length)} ${(0, server_renderer_exports.ssrInterpolate)(__props.repos.length === 1 ? "Repo" : "Repos")}</span><span class="text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(totals)?.states.reduce((n, s) => n + s.week, 0) ?? 0)} Änderungen diese Woche</span></button><!--[-->`);
				ssrRenderList(__props.repos, (r) => {
					_push(`<button type="button" class="flex cursor-pointer flex-col gap-1 rounded-md border border-l-[3px] border-line bg-surface-200 px-3.5 py-3 text-left font-sans text-[13px] text-ink-soft hover:border-line-strong aria-pressed:border-accent aria-pressed:bg-surface-300 aria-pressed:shadow-[0_0_0_1px_var(--accent)]" style="${(0, server_renderer_exports.ssrRenderStyle)({ borderLeftColor: (0, vue_exports.unref)(themeHex)(r.color) })}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(repo) === r.key)} data-testid="github-repo-card"><span class="flex items-center gap-2 text-[15px] text-ink"><span class="inline-block size-2.25 shrink-0 rounded-full" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: (0, vue_exports.unref)(themeHex)(r.color) })}"></span><b class="truncate font-semibold">${(0, server_renderer_exports.ssrInterpolate)(r.theme)}</b><span class="ml-auto font-display text-[20px] leading-none font-semibold">${(0, server_renderer_exports.ssrInterpolate)(stateOf(r.key)?.total ?? "–")}</span></span><span class="truncate font-mono text-[12px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(r.repo)}</span><span class="${(0, server_renderer_exports.ssrRenderClass)([stateOf(r.key)?.error ? "text-danger-text" : "text-ink-dim", "text-[12px]"])}">${(0, server_renderer_exports.ssrInterpolate)(cardSub(r))}</span></button>`);
				});
				_push(`<!--]--></div>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Stats_default, { min: "180px" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							if ((0, vue_exports.unref)(data).pendingCount !== null) _push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
								label: "NOCH NICHT LIVE",
								value: (0, vue_exports.unref)(data).pendingCount,
								sub: (0, vue_exports.unref)(pendingSub),
								"data-testid": "github-pending"
							}, null, _parent, _scopeId));
							else _push(`<!---->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
								label: "NICHT IM CHANGELOG",
								value: (0, vue_exports.unref)(data).notInChangelog,
								sub: "offen im Eingang",
								"data-testid": "github-not-in-changelog"
							}, null, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
								label: (0, vue_exports.unref)(q) ? "TREFFER" : "DIESE WOCHE",
								value: (0, vue_exports.unref)(q) ? (0, vue_exports.unref)(data).total : (0, vue_exports.unref)(data).weekCount,
								sub: "Änderungen"
							}, null, _parent, _scopeId));
							if ((0, vue_exports.unref)(data).liveSince && ((0, vue_exports.unref)(repo) === "all" || (0, vue_exports.unref)(repo) === "portal")) _push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
								label: "PORTAL LIVE SEIT",
								value: (0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(data).liveSince),
								sub: "letzter Deploy",
								"data-testid": "github-live-since"
							}, null, _parent, _scopeId));
							else _push(`<!---->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
								label: "STAND",
								value: (0, vue_exports.unref)(data).fetchedAt ? (0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).fetchedAt) : "–",
								sub: (0, vue_exports.unref)(data).stale ? "GitHub nicht erreichbar, letzter Stand" : "alle 10 Minuten oder per „Aktualisieren“"
							}, null, _parent, _scopeId));
						} else return [
							(0, vue_exports.unref)(data).pendingCount !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Stat_default, {
								key: 0,
								label: "NOCH NICHT LIVE",
								value: (0, vue_exports.unref)(data).pendingCount,
								sub: (0, vue_exports.unref)(pendingSub),
								"data-testid": "github-pending"
							}, null, 8, ["value", "sub"])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)(Stat_default, {
								label: "NICHT IM CHANGELOG",
								value: (0, vue_exports.unref)(data).notInChangelog,
								sub: "offen im Eingang",
								"data-testid": "github-not-in-changelog"
							}, null, 8, ["value"]),
							(0, vue_exports.createVNode)(Stat_default, {
								label: (0, vue_exports.unref)(q) ? "TREFFER" : "DIESE WOCHE",
								value: (0, vue_exports.unref)(q) ? (0, vue_exports.unref)(data).total : (0, vue_exports.unref)(data).weekCount,
								sub: "Änderungen"
							}, null, 8, ["label", "value"]),
							(0, vue_exports.unref)(data).liveSince && ((0, vue_exports.unref)(repo) === "all" || (0, vue_exports.unref)(repo) === "portal") ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Stat_default, {
								key: 1,
								label: "PORTAL LIVE SEIT",
								value: (0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(data).liveSince),
								sub: "letzter Deploy",
								"data-testid": "github-live-since"
							}, null, 8, ["value"])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)(Stat_default, {
								label: "STAND",
								value: (0, vue_exports.unref)(data).fetchedAt ? (0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).fetchedAt) : "–",
								sub: (0, vue_exports.unref)(data).stale ? "GitHub nicht erreichbar, letzter Stand" : "alle 10 Minuten oder per „Aktualisieren“"
							}, null, 8, ["value", "sub"])
						];
					}),
					_: 1
				}, _parent));
				if (!(0, vue_exports.unref)(data).hasToken) _push(`<p class="m-0 text-[12px] text-ink-dim"> Ohne NUXT_GITHUB_TOKEN lädt das Portal Umfang (+/−, Dateien) und Migrationen gedrosselt nach: ein PR alle 10 Minuten, damit das Abfragelimit von GitHub reicht. Mit Token geht es sofort. </p>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(data).stale) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` GitHub war gerade nicht erreichbar. Angezeigt wird der letzte bekannte Stand. `);
						else return [(0, vue_exports.createTextVNode)(" GitHub war gerade nicht erreichbar. Angezeigt wird der letzte bekannte Stand. ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`<!--[-->`);
				ssrRenderList((0, vue_exports.unref)(errors), (s) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
						key: s.key,
						variant: "warn",
						"data-testid": "github-repo-error"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(repoOf(s.key)?.theme ?? s.key)} (${(0, server_renderer_exports.ssrInterpolate)(repoOf(s.key)?.repo)}): ${(0, server_renderer_exports.ssrInterpolate)(s.error)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(repoOf(s.key)?.theme ?? s.key) + " (" + (0, vue_exports.toDisplayString)(repoOf(s.key)?.repo) + "): " + (0, vue_exports.toDisplayString)(s.error), 1)];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]--><div class="flex flex-wrap items-end gap-3"><div class="flex flex-wrap gap-2" role="group" aria-label="Filter"><!--[-->`);
				ssrRenderList(FILTERS, (f) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						key: f.key,
						size: "s",
						"aria-pressed": (0, vue_exports.unref)(filter) === f.key,
						"data-testid": `github-filter-${f.key}`,
						onClick: ($event) => filter.value = f.key
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(f.label)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.label), 1)];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]--></div><div class="flex flex-wrap items-center gap-2" role="group" aria-label="Testvermerk" title="Nur PRs des Portal-Repos. Ein Vermerk auf einem älteren Stand zählt als ungetestet."><span class="font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase">Test</span><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(PULL_TEST_FILTERS), (t) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						key: t,
						size: "s",
						"aria-pressed": (0, vue_exports.unref)(test) === t,
						"data-testid": `github-test-filter-${t}`,
						onClick: ($event) => test.value = t
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(PULL_TEST_FILTER_LABEL)[t])}`);
								if ((0, vue_exports.unref)(data)?.testCounts) _push(`<span class="ml-1.5 text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).testCounts[t])}</span>`);
								else _push(`<!---->`);
							} else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(PULL_TEST_FILTER_LABEL)[t]), 1), (0, vue_exports.unref)(data)?.testCounts ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 0,
								class: "ml-1.5 text-ink-dim"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).testCounts[t]), 1)) : (0, vue_exports.createCommentVNode)("", true)];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]--></div>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
					label: "Suche",
					class: "ml-auto w-full max-w-[340px]"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(search),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
							type: "search",
							placeholder: "Titel, Nummer, Commit, Autor, Thema …",
							"data-testid": "github-search"
						}, null, _parent, _scopeId));
						else return [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(search),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
							type: "search",
							placeholder: "Titel, Nummer, Commit, Autor, Thema …",
							"data-testid": "github-search"
						}, null, 8, ["modelValue", "onUpdate:modelValue"])];
					}),
					_: 1
				}, _parent));
				_push(`</div>`);
				if ((0, vue_exports.unref)(data).open.length) {
					_push(`<section class="rounded-md border border-line bg-surface-200" data-testid="github-open"><h2 class="m-0 flex flex-wrap items-baseline gap-3 border-b border-line px-5 py-3 font-mono text-[12px] font-normal tracking-[0.06em] text-warn-text"> IN ARBEIT / IM TEST <span class="text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).open.length)} offene PRs, noch nicht gemergt</span></h2><ul class="m-0 flex list-none flex-col p-0"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(openRows), ({ pull: o, head, inStack, last }) => {
						_push(`<!--[-->`);
						if (head) _push(`<li class="${(0, server_renderer_exports.ssrRenderClass)([STACK_ROW, "px-5 pt-3 pb-0 font-mono text-[11px] tracking-[0.08em] text-accent-text uppercase"])}" data-testid="github-stack-head">${(0, server_renderer_exports.ssrInterpolate)(stackHead(head))}</li>`);
						else _push(`<!---->`);
						_push(`<li class="${(0, server_renderer_exports.ssrRenderClass)([[inStack && STACK_ROW, inStack && !last ? "border-b border-b-surface-300" : "border-b border-line last:border-b-0"], "px-5 py-3"])}" data-testid="github-open-pull"><div class="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">`);
						if (repoOf(o.repo)) _push((0, server_renderer_exports.ssrRenderComponent)(ThemeChip_default, {
							theme: repoOf(o.repo).theme,
							color: repoOf(o.repo).color,
							title: repoOf(o.repo).repo
						}, null, _parent));
						else _push(`<!---->`);
						_push(`<span class="text-[15px] font-semibold text-ink">${(0, server_renderer_exports.ssrInterpolate)(o.title)}</span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							variant: o.draft ? "dim" : "pending",
							size: "s"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(o.draft ? "In Arbeit" : "Im Test")}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(o.draft ? "In Arbeit" : "Im Test"), 1)];
							}),
							_: 2
						}, _parent));
						if (o.stack) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							size: "s",
							title: `Gestapelter PR: Teil ${o.stack.position} von ${o.stack.size} in Stack #${o.stack.number}`,
							"data-testid": "github-stack"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Stack ${(0, server_renderer_exports.ssrInterpolate)(o.stack.position)}/${(0, server_renderer_exports.ssrInterpolate)(o.stack.size)}`);
								else return [(0, vue_exports.createTextVNode)(" Stack " + (0, vue_exports.toDisplayString)(o.stack.position) + "/" + (0, vue_exports.toDisplayString)(o.stack.size), 1)];
							}),
							_: 2
						}, _parent));
						else _push(`<!---->`);
						if (o.test) _push((0, server_renderer_exports.ssrRenderComponent)(PullTestChip_default, { test: o.test }, null, _parent));
						else _push(`<!---->`);
						_push(`<span class="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[12px] text-ink-muted"><a${(0, server_renderer_exports.ssrRenderAttr)("href", o.url)} target="_blank" rel="noopener" class="text-accent-text no-underline hover:underline">#${(0, server_renderer_exports.ssrInterpolate)(o.number)}</a><span>${(0, server_renderer_exports.ssrInterpolate)(o.author)}</span>`);
						if (o.updatedAt) _push(`<span>geändert ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(o.updatedAt))}</span>`);
						else _push(`<!---->`);
						if (o.repo === "portal") _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							"data-testid": "github-open-detail",
							onClick: ($event) => openDetail(o.number)
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Details &amp; Mergen `);
								else return [(0, vue_exports.createTextVNode)(" Details & Mergen ")];
							}),
							_: 2
						}, _parent));
						else _push(`<!---->`);
						_push(`</span></div>`);
						if (o.body.length) {
							_push(`<details class="mt-1.5 text-[13px] text-ink-soft"><summary class="cursor-pointer text-ink-muted select-none"> Beschreibung </summary><div class="mt-2 flex flex-col gap-1.5 leading-normal"><!--[-->`);
							ssrRenderList(o.body, (b, bi) => {
								_push(`<p class="${(0, server_renderer_exports.ssrRenderClass)([b.kind === "h" ? "mt-1 font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase" : b.kind === "li" ? "pl-4 -indent-3" : "", "m-0"])}">${(0, server_renderer_exports.ssrInterpolate)(b.kind === "li" ? "• " : "")}${(0, server_renderer_exports.ssrInterpolate)(b.text)}</p>`);
							});
							_push(`<!--]--></div></details>`);
						} else _push(`<!---->`);
						_push(`</li><!--]-->`);
					});
					_push(`<!--]--></ul></section>`);
				} else _push(`<!---->`);
				if (!(0, vue_exports.unref)(days).length) _push(`<p class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(q) || (0, vue_exports.unref)(filter) !== "all" || (0, vue_exports.unref)(test) !== "all" ? "Keine Änderungen für diesen Filter." : "Noch keine Änderungen.")}</p>`);
				else _push(`<!---->`);
				_push(`<!--[-->`);
				ssrRenderList((0, vue_exports.unref)(days), (g) => {
					_push(`<section class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(pending) && "opacity-60", "rounded-md border border-line bg-surface-200"])}" data-testid="github-day"><h2 class="m-0 border-b border-line px-5 py-3 font-mono text-[12px] font-normal tracking-[0.06em] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(formatGermanDate)(g.day))}</h2><ul class="m-0 flex list-none flex-col p-0"><!--[-->`);
					ssrRenderList(g.rows, ({ pull: c, head, inStack, last }) => {
						_push(`<!--[-->`);
						if (head) _push(`<li class="${(0, server_renderer_exports.ssrRenderClass)([STACK_ROW, "px-5 pt-3 pb-0 font-mono text-[11px] tracking-[0.08em] text-accent-text uppercase"])}" data-testid="github-stack-head">${(0, server_renderer_exports.ssrInterpolate)(stackHead(head))}</li>`);
						else _push(`<!---->`);
						_push(`<li class="${(0, server_renderer_exports.ssrRenderClass)([[inStack && STACK_ROW, inStack && !last ? "border-b border-b-surface-300" : "border-b border-line last:border-b-0"], "px-5 py-3"])}"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", c.kind === "pull" ? "github-pull" : "github-commit")}><div class="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">`);
						if (repoOf(c.repo)) _push((0, server_renderer_exports.ssrRenderComponent)(ThemeChip_default, {
							theme: repoOf(c.repo).theme,
							color: repoOf(c.repo).color,
							title: repoOf(c.repo).repo
						}, null, _parent));
						else _push(`<!---->`);
						_push(`<span class="text-[15px] font-semibold text-ink">${(0, server_renderer_exports.ssrInterpolate)(c.title)}</span>`);
						if (c.live === false) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							variant: "pending",
							size: "s",
							title: c.repo === "portal" ? "Gemergt, noch nicht ausgerollt" : "Noch nicht im Release-Zweig",
							"data-testid": "github-not-live"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(notLive(c))}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(notLive(c)), 1)];
							}),
							_: 2
						}, _parent));
						else _push(`<!---->`);
						if (c.stack) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							size: "s",
							title: `Gestapelter PR: Teil ${c.stack.position} von ${c.stack.size} in Stack #${c.stack.number}`,
							"data-testid": "github-stack"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Stack ${(0, server_renderer_exports.ssrInterpolate)(c.stack.position)}/${(0, server_renderer_exports.ssrInterpolate)(c.stack.size)}`);
								else return [(0, vue_exports.createTextVNode)(" Stack " + (0, vue_exports.toDisplayString)(c.stack.position) + "/" + (0, vue_exports.toDisplayString)(c.stack.size), 1)];
							}),
							_: 2
						}, _parent));
						else _push(`<!---->`);
						if (c.test) _push((0, server_renderer_exports.ssrRenderComponent)(PullTestChip_default, { test: c.test }, null, _parent));
						else _push(`<!---->`);
						_push(`<!--[-->`);
						ssrRenderList(c.info?.migrations ?? [], (m) => {
							_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
								key: m,
								variant: "danger",
								size: "s",
								title: `Neue Migration ${m}`,
								"data-testid": "github-migration"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` DB ${(0, server_renderer_exports.ssrInterpolate)(m.slice(0, 4))}`);
									else return [(0, vue_exports.createTextVNode)(" DB " + (0, vue_exports.toDisplayString)(m.slice(0, 4)), 1)];
								}),
								_: 2
							}, _parent));
						});
						_push(`<!--]--><span class="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[12px] text-ink-muted">`);
						if (c.kind === "commit") _push(`<span class="text-ink-dim">Commit</span>`);
						else _push(`<!---->`);
						_push(`<a${(0, server_renderer_exports.ssrRenderAttr)("href", c.url)} target="_blank" rel="noopener" class="text-accent-text no-underline hover:underline">${(0, server_renderer_exports.ssrInterpolate)(c.label)}</a><span>${(0, server_renderer_exports.ssrInterpolate)(c.author)}</span><span>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSlotTime)(c.at))}</span></span></div><div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-ink-muted">`);
						if (c.info) _push(`<span class="font-mono" data-testid="github-size"><span class="text-ok-text">+${(0, server_renderer_exports.ssrInterpolate)(c.info.additions)}</span> <span class="text-danger-text">−${(0, server_renderer_exports.ssrInterpolate)(c.info.deletions)}</span> · ${(0, server_renderer_exports.ssrInterpolate)(c.info.changedFiles)} Dateien</span>`);
						else if (c.kind === "commit") _push(`<span class="font-mono">direkt auf ${(0, server_renderer_exports.ssrInterpolate)(repoOf(c.repo)?.branch)}</span>`);
						else _push(`<!---->`);
						_push(`<span class="flex-1"></span>`);
						if (c.kind === "pull" && c.repo === "portal") _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "ghost",
							"data-testid": "github-pull-detail",
							onClick: ($event) => openDetail(c.number)
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Details `);
								else return [(0, vue_exports.createTextVNode)(" Details ")];
							}),
							_: 2
						}, _parent));
						else _push(`<!---->`);
						if (c.changelog?.status === "taken" && c.changelog.entryId) _push(ssrRenderNuxtLink(NuxtLink, {
							to: `/portal/changelog/redaktion?id=${c.changelog.entryId}`,
							class: "no-underline",
							"data-testid": "github-in-changelog"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
									variant: "ok",
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(c.changelog.edition ? `Im Changelog · ${c.changelog.edition}` : "Im Changelog-Entwurf")}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.changelog.edition ? `Im Changelog · ${c.changelog.edition}` : "Im Changelog-Entwurf"), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Chip_default, {
									variant: "ok",
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.changelog.edition ? `Im Changelog · ${c.changelog.edition}` : "Im Changelog-Entwurf"), 1)]),
									_: 2
								}, 1024)];
							}),
							_: 2
						}, _parent));
						else if (c.changelog?.status === "internal") _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { size: "s" }, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Intern `);
								else return [(0, vue_exports.createTextVNode)(" Intern ")];
							}),
							_: 2
						}, _parent));
						else _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							disabled: (0, vue_exports.unref)(taking) === c.key,
							"data-testid": "github-take",
							onClick: ($event) => take(c)
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` In Entwurf übernehmen `);
								else return [(0, vue_exports.createTextVNode)(" In Entwurf übernehmen ")];
							}),
							_: 2
						}, _parent));
						_push(`</div><div class="mt-1.5 flex flex-col gap-1.5 text-[13px] text-ink-soft">`);
						if (c.body.length) {
							_push(`<details><summary class="cursor-pointer text-ink-muted select-none"> Beschreibung </summary><div class="mt-2 flex flex-col gap-1.5 leading-normal"><!--[-->`);
							ssrRenderList(c.body, (b, bi) => {
								_push(`<!--[-->`);
								if (b.kind === "h") _push(`<h3 class="m-0 mt-1 font-mono text-[11px] font-normal tracking-[0.08em] text-ink-muted uppercase">${(0, server_renderer_exports.ssrInterpolate)(b.text)}</h3>`);
								else if (b.kind === "li") _push(`<p class="m-0 pl-4 -indent-3"> • ${(0, server_renderer_exports.ssrInterpolate)(b.text)}</p>`);
								else _push(`<p class="m-0">${(0, server_renderer_exports.ssrInterpolate)(b.text)}</p>`);
								_push(`<!--]-->`);
							});
							_push(`<!--]--></div></details>`);
						} else _push(`<!---->`);
						if (c.kind === "pull") {
							_push(`<details data-testid="github-commits"><summary class="cursor-pointer text-ink-muted select-none"> Commits </summary>`);
							if ((0, vue_exports.unref)(commits)[c.key]) {
								_push(`<!--[-->`);
								if ((0, vue_exports.unref)(commits)[c.key].state === "loading") _push(`<p class="m-0 mt-2 text-ink-muted"> Lädt … </p>`);
								else if ((0, vue_exports.unref)(commits)[c.key].state === "error") _push(`<p class="m-0 mt-2 text-danger-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(commits)[c.key].message)}</p>`);
								else {
									_push(`<ul class="m-0 mt-2 flex list-none flex-col gap-1 p-0"><!--[-->`);
									ssrRenderList((0, vue_exports.unref)(commits)[c.key].list, (cm) => {
										_push(`<li class="flex flex-wrap items-baseline gap-x-2.5"><a${(0, server_renderer_exports.ssrRenderAttr)("href", cm.url)} target="_blank" rel="noopener" class="font-mono text-[12px] text-ink-muted no-underline hover:underline">${(0, server_renderer_exports.ssrInterpolate)(cm.shortSha)}</a><span>${(0, server_renderer_exports.ssrInterpolate)(cm.title)}</span></li>`);
									});
									_push(`<!--]--></ul>`);
								}
								_push(`<!--]-->`);
							} else _push(`<!---->`);
							_push(`</details>`);
						} else _push(`<!---->`);
						_push(`</div></li><!--]-->`);
					});
					_push(`<!--]--></ul></section>`);
				});
				_push(`<!--]-->`);
				if ((0, vue_exports.unref)(hasMore) || (0, vue_exports.unref)(moreError)) {
					_push(`<div class="flex flex-wrap items-center justify-center gap-3">`);
					if ((0, vue_exports.unref)(hasMore)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						disabled: (0, vue_exports.unref)(loading),
						"data-testid": "github-more",
						onClick: loadMore
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(loading) ? "Lädt …" : "Ältere laden")}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(loading) ? "Lädt …" : "Ältere laden"), 1)];
						}),
						_: 1
					}, _parent));
					else _push(`<!---->`);
					if ((0, vue_exports.unref)(moreError)) _push(`<span class="text-[13px] text-danger-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(moreError))}</span>`);
					else _push(`<!---->`);
					_push(`</div>`);
				} else _push(`<!---->`);
				if ((0, vue_exports.unref)(detail)) {
					_push(`<!--[--><div class="fixed inset-0 z-40 bg-black/50" aria-hidden="true"></div>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(PullDrawer_default, {
						number: (0, vue_exports.unref)(detail),
						onClose: ($event) => openDetail(null),
						onMerged,
						onReviewed: (0, vue_exports.unref)(refresh)
					}, null, _parent));
					_push(`<!--]-->`);
				} else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
		};
	}
});
// app/components/dev/GithubChanges.vue
var _sfc_setup$2 = GithubChanges_vue_vue_type_script_setup_true_lang_default.setup;
GithubChanges_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/GithubChanges.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var GithubChanges_default = Object.assign(GithubChanges_vue_vue_type_script_setup_true_lang_default, { __name: "DevGithubChanges" });
// app/components/dev/GithubRepos.vue?vue&type=script&setup=true&lang.ts
var GithubRepos_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "GithubRepos",
	__ssrInlineRender: true,
	emits: ["changed"],
	setup(__props, { emit: __emit }) {
		const emit = __emit;
		const { data, error, refresh } = useFetch("/api/dev/github/repos", "$Joc57GkWe1");
		const toast = useToast();
		const EMPTY = {
			id: null,
			fixed: false,
			repo: "",
			theme: "",
			color: "tuerkis",
			source: "pulls",
			branch: "main",
			releaseBranch: "",
			inbox: true,
			area: "",
			visibility: "all",
			tokenMode: "portal",
			token: "",
			hadToken: false
		};
		const form = (0, vue_exports.reactive)({ ...EMPTY });
		const open = (0, vue_exports.ref)(false);
		const check = (0, vue_exports.ref)(null);
		const confirmDelete = (0, vue_exports.ref)(false);
		function edit(r) {
			check.value = null;
			confirmDelete.value = false;
			Object.assign(form, r ? {
				id: r.id,
				fixed: r.fixed,
				repo: r.repo,
				theme: r.theme,
				color: r.color,
				source: r.source,
				branch: r.branch,
				releaseBranch: r.releaseBranch,
				inbox: r.inbox,
				area: r.area,
				visibility: r.visibility,
				tokenMode: r.ownToken ? "own" : "portal",
				token: "",
				hadToken: r.ownToken
			} : EMPTY);
			open.value = true;
		}
		const busy = (0, vue_exports.ref)(false);
		async function post(body) {
			busy.value = true;
			try {
				return await $fetch$1("/api/dev/github/repos", {
					method: "POST",
					body
				});
			} finally {
				busy.value = false;
			}
		}
		async function runCheck() {
			const f = form;
			check.value = null;
			try {
				const c = (await post({
					op: "check",
					repo: f.repo,
					branch: f.branch.trim(),
					releaseBranch: f.releaseBranch.trim(),
					token: f.tokenMode === "own" ? f.token : "",
					id: f.tokenMode === "own" && f.id ? f.id : void 0
				})).check;
				const parts = [`${c.repo} gefunden (${c.private ? "privat" : "öffentlich"}, Standardzweig ${c.defaultBranch}).`];
				parts.push(c.branchOk ? `Zweig ${f.branch} ok.` : `Zweig ${f.branch} gibt es nicht.`);
				if (c.releaseBranchOk !== null) parts.push(c.releaseBranchOk ? `Release-Zweig ${f.releaseBranch} ok.` : `Release-Zweig ${f.releaseBranch} gibt es nicht.`);
				check.value = {
					ok: c.branchOk && c.releaseBranchOk !== false,
					text: parts.join(" ")
				};
				if (!f.theme.trim()) f.theme = c.repo.split("/")[1]?.slice(0, 40) ?? "";
			} catch (e) {
				check.value = {
					ok: false,
					text: apiError(e).message
				};
			}
		}
		async function save() {
			const f = form;
			try {
				if (f.fixed) await post({
					op: "portal",
					theme: f.theme,
					color: f.color
				});
				else {
					const repo = {
						repo: f.repo,
						theme: f.theme,
						color: f.color,
						source: f.source,
						branch: f.branch.trim(),
						releaseBranch: f.releaseBranch.trim(),
						inbox: f.inbox,
						area: f.area.trim(),
						visibility: f.visibility,
						token: f.tokenMode === "own" ? f.token.trim() : "",
						clearToken: f.tokenMode === "portal" && f.hadToken
					};
					if (f.tokenMode === "own" && !f.hadToken && !repo.token) {
						toast.add({
							title: "Bitte das eigene Token eintragen oder „Portal-Token“ wählen.",
							color: "error"
						});
						return;
					}
					await post(f.id ? {
						op: "update",
						id: f.id,
						repo
					} : {
						op: "create",
						repo
					});
				}
				toast.add({
					title: f.id || f.fixed ? "Gespeichert." : `${f.repo} eingetragen. Der erste Abgleich läuft im nächsten Takt.`,
					color: "success"
				});
				open.value = false;
				await refresh();
				emit("changed");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			}
		}
		async function remove() {
			const f = form;
			if (!f.id) return;
			try {
				await post({
					op: "delete",
					id: f.id
				});
				toast.add({
					title: `${f.repo} entfernt.`,
					color: "success"
				});
				open.value = false;
				await refresh();
				emit("changed");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			}
		}
		function liveText(r) {
			return r.releaseBranch ? `im Zweig ${r.releaseBranch}` : "sofort (gemergt = live)";
		}
		return (_ctx, _push, _parent, _attrs) => {
			if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) _push(`<p${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted" }, _attrs))}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
			else if ((0, vue_exports.unref)(data)) {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-col gap-4" }, _attrs))}>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(`<div class="flex flex-wrap items-center justify-between gap-2.5 border-b border-line px-5 py-3"${_scopeId}><span class="font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase"${_scopeId}>Repositories · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).repos.length)}</span>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								variant: "primary",
								"data-testid": "repo-new",
								onClick: ($event) => edit(null)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` + Repository hinzufügen `);
									else return [(0, vue_exports.createTextVNode)(" + Repository hinzufügen ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div><div class="overflow-x-auto"${_scopeId}><table class="w-full min-w-[860px] border-collapse text-left text-[13px]"${_scopeId}><thead${_scopeId}><tr class="font-mono text-[11px] tracking-[0.06em] text-ink-dim uppercase"${_scopeId}><th class="px-5 py-2.5 font-normal"${_scopeId}> Thema </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Repository </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Quelle </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Live, wenn … </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Changelog-Eingang </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Zugriff </th><th class="px-5 py-2.5"${_scopeId}></th></tr></thead><tbody${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(data).repos, (r) => {
								_push(`<tr class="border-t border-line align-top" data-testid="repo-row"${_scopeId}><td class="px-5 py-3"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(ThemeChip_default, {
									theme: r.theme,
									color: r.color
								}, null, _parent, _scopeId));
								_push(`</td><td class="px-3 py-3"${_scopeId}><a${(0, server_renderer_exports.ssrRenderAttr)("href", r.url)} target="_blank" rel="noopener" class="font-mono font-medium text-ink no-underline hover:underline"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.repo)}</a><br${_scopeId}><span class="text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.fixed ? "fest (NUXT_GITHUB_REPO) · steuert den Deploy" : "weiteres Repo")}</span></td><td class="px-3 py-3 text-ink-soft"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.source === "pulls" ? "Gemergte PRs" : "Commits auf dem Hauptzweig")} <br${_scopeId}><span class="text-[12px] text-ink-dim"${_scopeId}>Zweig ${(0, server_renderer_exports.ssrInterpolate)(r.branch)}</span></td><td class="px-3 py-3 text-ink-soft"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(liveText(r))}</td><td class="px-3 py-3 text-ink-soft"${_scopeId}>`);
								if (r.inbox) _push(`<!--[--> an<br${_scopeId}><span class="text-[12px] text-ink-dim"${_scopeId}>Bereich ${(0, server_renderer_exports.ssrInterpolate)(r.area || "aus PR")} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(CHANGELOG_VISIBILITY_LABELS)[r.visibility])}</span><!--]-->`);
								else _push(`<span class="text-ink-dim"${_scopeId}>aus</span>`);
								_push(`</td><td class="px-3 py-3 text-ink-soft"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.ownToken ? "eigenes Token" : "Portal-Token")}</td><td class="px-5 py-3 text-right"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									"data-testid": "repo-edit",
									onClick: ($event) => edit(r)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Bearbeiten `);
										else return [(0, vue_exports.createTextVNode)(" Bearbeiten ")];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`</td></tr>`);
							});
							_push(`<!--]--></tbody></table></div>`);
						} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center justify-between gap-2.5 border-b border-line px-5 py-3" }, [(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase" }, "Repositories · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).repos.length), 1), (0, vue_exports.createVNode)(Button_default, {
							size: "s",
							variant: "primary",
							"data-testid": "repo-new",
							onClick: ($event) => edit(null)
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" + Repository hinzufügen ")]),
							_: 1
						}, 8, ["onClick"])]), (0, vue_exports.createVNode)("div", { class: "overflow-x-auto" }, [(0, vue_exports.createVNode)("table", { class: "w-full min-w-[860px] border-collapse text-left text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", { class: "font-mono text-[11px] tracking-[0.06em] text-ink-dim uppercase" }, [
							(0, vue_exports.createVNode)("th", { class: "px-5 py-2.5 font-normal" }, " Thema "),
							(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Repository "),
							(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Quelle "),
							(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Live, wenn … "),
							(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Changelog-Eingang "),
							(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Zugriff "),
							(0, vue_exports.createVNode)("th", { class: "px-5 py-2.5" })
						])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).repos, (r) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
								key: r.key,
								class: "border-t border-line align-top",
								"data-testid": "repo-row"
							}, [
								(0, vue_exports.createVNode)("td", { class: "px-5 py-3" }, [(0, vue_exports.createVNode)(ThemeChip_default, {
									theme: r.theme,
									color: r.color
								}, null, 8, ["theme", "color"])]),
								(0, vue_exports.createVNode)("td", { class: "px-3 py-3" }, [
									(0, vue_exports.createVNode)("a", {
										href: r.url,
										target: "_blank",
										rel: "noopener",
										class: "font-mono font-medium text-ink no-underline hover:underline"
									}, (0, vue_exports.toDisplayString)(r.repo), 9, ["href"]),
									(0, vue_exports.createVNode)("br"),
									(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)(r.fixed ? "fest (NUXT_GITHUB_REPO) · steuert den Deploy" : "weiteres Repo"), 1)
								]),
								(0, vue_exports.createVNode)("td", { class: "px-3 py-3 text-ink-soft" }, [
									(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.source === "pulls" ? "Gemergte PRs" : "Commits auf dem Hauptzweig") + " ", 1),
									(0, vue_exports.createVNode)("br"),
									(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Zweig " + (0, vue_exports.toDisplayString)(r.branch), 1)
								]),
								(0, vue_exports.createVNode)("td", { class: "px-3 py-3 text-ink-soft" }, (0, vue_exports.toDisplayString)(liveText(r)), 1),
								(0, vue_exports.createVNode)("td", { class: "px-3 py-3 text-ink-soft" }, [r.inbox ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [
									(0, vue_exports.createTextVNode)(" an"),
									(0, vue_exports.createVNode)("br"),
									(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Bereich " + (0, vue_exports.toDisplayString)(r.area || "aus PR") + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(CHANGELOG_VISIBILITY_LABELS)[r.visibility]), 1)
								], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 1,
									class: "text-ink-dim"
								}, "aus"))]),
								(0, vue_exports.createVNode)("td", { class: "px-3 py-3 text-ink-soft" }, (0, vue_exports.toDisplayString)(r.ownToken ? "eigenes Token" : "Portal-Token"), 1),
								(0, vue_exports.createVNode)("td", { class: "px-5 py-3 text-right" }, [(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									"data-testid": "repo-edit",
									onClick: ($event) => edit(r)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Bearbeiten ")]),
									_: 1
								}, 8, ["onClick"])])
							]);
						}), 128))])])])];
					}),
					_: 1
				}, _parent));
				_push(`<div class="grid gap-4 min-[900px]:grid-cols-2">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`ABFRAGEN AN GITHUB`);
									else return [(0, vue_exports.createTextVNode)("ABFRAGEN AN GITHUB")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<p class="m-0"${_scopeId}> Jedes Repo wird höchstens alle 10 Minuten abgeglichen (gemergte und offene PRs bzw. Commits, Abgleich mit dem Release-Zweig). „Aktualisieren“ fragt alle Repos sofort, höchstens alle 30 Sekunden. </p><p class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(data).hasToken ? "" : "text-warn-text", "m-0"])}"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).hasToken ? "Portal-Token gesetzt: 5.000 Abfragen pro Stunde." : "Ohne NUXT_GITHUB_TOKEN sind es nur 60 Abfragen pro Stunde. Das reicht schon für das Portal-Repo allein kaum.")}</p><p class="m-0 text-ink-dim"${_scopeId}> Öffentliche Repos anderer Nutzer liest jedes Token. Ein eigenes Token braucht es nur für fremde private Repos (nur Lesen: Contents, Pull requests, Metadata). </p>`);
						} else return [
							(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ABFRAGEN AN GITHUB")]),
								_: 1
							}),
							(0, vue_exports.createVNode)("p", { class: "m-0" }, " Jedes Repo wird höchstens alle 10 Minuten abgeglichen (gemergte und offene PRs bzw. Commits, Abgleich mit dem Release-Zweig). „Aktualisieren“ fragt alle Repos sofort, höchstens alle 30 Sekunden. "),
							(0, vue_exports.createVNode)("p", { class: ["m-0", (0, vue_exports.unref)(data).hasToken ? "" : "text-warn-text"] }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).hasToken ? "Portal-Token gesetzt: 5.000 Abfragen pro Stunde." : "Ohne NUXT_GITHUB_TOKEN sind es nur 60 Abfragen pro Stunde. Das reicht schon für das Portal-Repo allein kaum."), 3),
							(0, vue_exports.createVNode)("p", { class: "m-0 text-ink-dim" }, " Öffentliche Repos anderer Nutzer liest jedes Token. Ein eigenes Token braucht es nur für fremde private Repos (nur Lesen: Contents, Pull requests, Metadata). ")
						];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`SO WIRKT DAS THEMA`);
									else return [(0, vue_exports.createTextVNode)("SO WIRKT DAS THEMA")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<p class="m-0"${_scopeId}> • <b class="text-ink"${_scopeId}>Hier und in der Redaktion</b>: farbiger Chip an jeder Änderung, Filter je Repo. </p><p class="m-0"${_scopeId}> • <b class="text-ink"${_scopeId}>Eingang</b>: neue Änderungen kommen mit Standard-Bereich und -Sichtbarkeit des Repos. </p><p class="m-0"${_scopeId}> • <b class="text-ink"${_scopeId}>„Sobald live“</b> beim Veröffentlichen wartet, bis alle verknüpften Änderungen im Release-Zweig ihres Repos sind. </p><p class="m-0"${_scopeId}> • <b class="text-ink"${_scopeId}>Mitglieder</b> sehen im Changelog nur den Bereich, keine Repos und keine Nummern. </p>`);
						} else return [
							(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SO WIRKT DAS THEMA")]),
								_: 1
							}),
							(0, vue_exports.createVNode)("p", { class: "m-0" }, [
								(0, vue_exports.createTextVNode)(" • "),
								(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Hier und in der Redaktion"),
								(0, vue_exports.createTextVNode)(": farbiger Chip an jeder Änderung, Filter je Repo. ")
							]),
							(0, vue_exports.createVNode)("p", { class: "m-0" }, [
								(0, vue_exports.createTextVNode)(" • "),
								(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Eingang"),
								(0, vue_exports.createTextVNode)(": neue Änderungen kommen mit Standard-Bereich und -Sichtbarkeit des Repos. ")
							]),
							(0, vue_exports.createVNode)("p", { class: "m-0" }, [
								(0, vue_exports.createTextVNode)(" • "),
								(0, vue_exports.createVNode)("b", { class: "text-ink" }, "„Sobald live“"),
								(0, vue_exports.createTextVNode)(" beim Veröffentlichen wartet, bis alle verknüpften Änderungen im Release-Zweig ihres Repos sind. ")
							]),
							(0, vue_exports.createVNode)("p", { class: "m-0" }, [
								(0, vue_exports.createTextVNode)(" • "),
								(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Mitglieder"),
								(0, vue_exports.createTextVNode)(" sehen im Changelog nur den Bereich, keine Repos und keine Nummern. ")
							])
						];
					}),
					_: 1
				}, _parent));
				_push(`</div>`);
				if ((0, vue_exports.unref)(open)) {
					_push(`<div class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"><div class="flex w-[min(620px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5" role="dialog" aria-modal="true"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", (0, vue_exports.unref)(form).id || (0, vue_exports.unref)(form).fixed ? "Repository bearbeiten" : "Repository hinzufügen")} data-testid="repo-dialog"><div class="flex items-center justify-between gap-3"><h2 class="m-0 font-display text-[22px] font-bold uppercase">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(form).id || (0, vue_exports.unref)(form).fixed ? "Repository bearbeiten" : "Repository hinzufügen")}</h2>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "icon",
						variant: "ghost",
						"aria-label": "Schließen",
						onClick: ($event) => open.value = false
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` × `);
							else return [(0, vue_exports.createTextVNode)(" × ")];
						}),
						_: 1
					}, _parent));
					_push(`</div>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
						label: "Repository",
						hint: (0, vue_exports.unref)(form).fixed ? "Kommt aus NUXT_GITHUB_REPO und steuert den Deploy. Repo, Quelle und Zweige sind hier fest." : "besitzer/name oder Link, z. B. https://github.com/besitzer/name"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<div class="flex gap-2"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: (0, vue_exports.unref)(form).repo,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).repo = $event,
									class: "flex-1",
									placeholder: "besitzer/name",
									disabled: (0, vue_exports.unref)(form).fixed,
									"data-testid": "repo-name"
								}, null, _parent, _scopeId));
								if (!(0, vue_exports.unref)(form).fixed) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									disabled: (0, vue_exports.unref)(busy) || !(0, vue_exports.unref)(form).repo.trim(),
									"data-testid": "repo-check",
									onClick: runCheck
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Prüfen `);
										else return [(0, vue_exports.createTextVNode)(" Prüfen ")];
									}),
									_: 1
								}, _parent, _scopeId));
								else _push(`<!---->`);
								_push(`</div>`);
							} else return [(0, vue_exports.createVNode)("div", { class: "flex gap-2" }, [(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(form).repo,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).repo = $event,
								class: "flex-1",
								placeholder: "besitzer/name",
								disabled: (0, vue_exports.unref)(form).fixed,
								"data-testid": "repo-name"
							}, null, 8, [
								"modelValue",
								"onUpdate:modelValue",
								"disabled"
							]), !(0, vue_exports.unref)(form).fixed ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
								key: 0,
								disabled: (0, vue_exports.unref)(busy) || !(0, vue_exports.unref)(form).repo.trim(),
								"data-testid": "repo-check",
								onClick: runCheck
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Prüfen ")]),
								_: 1
							}, 8, ["disabled"])) : (0, vue_exports.createCommentVNode)("", true)])];
						}),
						_: 1
					}, _parent));
					if ((0, vue_exports.unref)(check)) _push(`<p class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(check).ok ? "text-ok-text" : "text-danger-text", "m-0 -mt-2 text-[13px]"])}" data-testid="repo-check-result">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(check).text)}</p>`);
					else _push(`<!---->`);
					_push(`<div class="flex flex-wrap items-end gap-3.5">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
						label: "Thema",
						class: "flex-[1_1_200px]"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(form).theme,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).theme = $event,
								placeholder: "z. B. Mods",
								maxlength: 40,
								"data-testid": "repo-theme"
							}, null, _parent, _scopeId));
							else return [(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(form).theme,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).theme = $event,
								placeholder: "z. B. Mods",
								maxlength: 40,
								"data-testid": "repo-theme"
							}, null, 8, ["modelValue", "onUpdate:modelValue"])];
						}),
						_: 1
					}, _parent));
					_push(`<div class="flex flex-col gap-1.5 text-[13px] text-ink-muted" role="radiogroup" aria-label="Farbe"> Farbe <div class="flex gap-2"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(GITHUB_THEME_COLORS), (c) => {
						_push(`<label${(0, server_renderer_exports.ssrRenderAttr)("title", (0, vue_exports.unref)(GITHUB_THEME_LABELS)[c])} class="cursor-pointer"><input${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, server_renderer_exports.ssrLooseEqual)((0, vue_exports.unref)(form).color, c)) ? " checked" : ""} type="radio"${(0, server_renderer_exports.ssrRenderAttr)("value", c)} class="peer sr-only"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", (0, vue_exports.unref)(GITHUB_THEME_LABELS)[c])}><span class="block size-6 rounded-full border-2 border-transparent shadow-[0_0_0_1px_var(--line-strong)] peer-checked:border-bg peer-focus-visible:outline-2 peer-focus-visible:outline-accent" style="${(0, server_renderer_exports.ssrRenderStyle)({
							background: (0, vue_exports.unref)(themeHex)(c),
							boxShadow: (0, vue_exports.unref)(form).color === c ? `0 0 0 2px ${(0, vue_exports.unref)(themeHex)(c)}` : void 0
						})}"></span></label>`);
					});
					_push(`<!--]--></div></div></div><fieldset class="m-0 flex flex-col gap-2 border-0 p-0"${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, vue_exports.unref)(form).fixed) ? " disabled" : ""}><legend class="mb-1.5 p-0 text-[13px] text-ink-muted"> Was zählt als Änderung? </legend><label class="flex cursor-pointer items-start gap-2.5 text-[14px]"><input${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, server_renderer_exports.ssrLooseEqual)((0, vue_exports.unref)(form).source, "pulls")) ? " checked" : ""} type="radio" value="pulls" class="mt-1 [accent-color:var(--accent)]"><span><b class="font-semibold">Gemergte Pull Requests</b><br><span class="text-[12px] text-ink-muted">Ein Eintrag je PR, wie beim Portal. Abschnitt „Für Mitglieder“ wird gelesen.</span></span></label><label class="flex cursor-pointer items-start gap-2.5 text-[14px]"><input${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, server_renderer_exports.ssrLooseEqual)((0, vue_exports.unref)(form).source, "commits")) ? " checked" : ""} type="radio" value="commits" class="mt-1 [accent-color:var(--accent)]" data-testid="repo-source-commits"><span><b class="font-semibold">Commits auf dem Hauptzweig</b><br><span class="text-[12px] text-ink-muted">Für Repos, in die direkt gepusht wird. Ein Eintrag je Commit, Merge-Commits fallen weg.</span></span></label><div class="mt-1 flex flex-wrap gap-3.5">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
						label: "Hauptzweig",
						class: "w-[200px]"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(form).branch,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).branch = $event,
								"data-testid": "repo-branch"
							}, null, _parent, _scopeId));
							else return [(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(form).branch,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).branch = $event,
								"data-testid": "repo-branch"
							}, null, 8, ["modelValue", "onUpdate:modelValue"])];
						}),
						_: 1
					}, _parent));
					_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
						label: "Release-Zweig (optional)",
						hint: "Live = im Release-Zweig angekommen. Leer = live, sobald gemergt.",
						class: "flex-[1_1_220px]"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(form).releaseBranch,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).releaseBranch = $event,
								placeholder: "z. B. release oder live",
								"data-testid": "repo-release"
							}, null, _parent, _scopeId));
							else return [(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(form).releaseBranch,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).releaseBranch = $event,
								placeholder: "z. B. release oder live",
								"data-testid": "repo-release"
							}, null, 8, ["modelValue", "onUpdate:modelValue"])];
						}),
						_: 1
					}, _parent));
					_push(`</div></fieldset>`);
					if (!(0, vue_exports.unref)(form).fixed) {
						_push(`<fieldset class="m-0 flex flex-col gap-2 border-0 p-0"><legend class="mb-1.5 p-0 text-[13px] text-ink-muted"> Changelog </legend><label class="flex cursor-pointer items-center gap-2.5 text-[14px]"><input${(0, server_renderer_exports.ssrRenderDynamicModel)("checkbox", (0, vue_exports.unref)(form).inbox, void 0)} type="checkbox" class="m-0 size-5 cursor-pointer [accent-color:var(--accent)]" data-testid="repo-inbox"> Neue Änderungen landen im Eingang der Redaktion </label><div class="flex flex-wrap gap-3.5 pl-7.5">`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
							label: "Standard-Bereich",
							class: "w-[200px]"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: (0, vue_exports.unref)(form).area,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).area = $event,
									list: "repo-areas",
									placeholder: "aus dem PR",
									maxlength: (0, vue_exports.unref)(CHANGELOG_LIMITS).area
								}, null, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(form).area,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).area = $event,
									list: "repo-areas",
									placeholder: "aus dem PR",
									maxlength: (0, vue_exports.unref)(CHANGELOG_LIMITS).area
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"maxlength"
								])];
							}),
							_: 1
						}, _parent));
						_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
							label: "Standard-Sichtbarkeit",
							class: "w-[180px]"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
									modelValue: (0, vue_exports.unref)(form).visibility,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).visibility = $event,
									as: "select"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push(`<!--[-->`);
											ssrRenderList((0, vue_exports.unref)(CHANGELOG_VISIBILITY), (v) => {
												_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", v)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(CHANGELOG_VISIBILITY_LABELS)[v])}</option>`);
											});
											_push(`<!--]-->`);
										} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(CHANGELOG_VISIBILITY), (v) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
												key: v,
												value: v
											}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(CHANGELOG_VISIBILITY_LABELS)[v]), 9, ["value"]);
										}), 128))];
									}),
									_: 1
								}, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(form).visibility,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).visibility = $event,
									as: "select"
								}, {
									default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(CHANGELOG_VISIBILITY), (v) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: v,
											value: v
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(CHANGELOG_VISIBILITY_LABELS)[v]), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"])];
							}),
							_: 1
						}, _parent));
						_push(`</div><datalist id="repo-areas"><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(CHANGELOG_AREAS), (a) => {
							_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", a)}></option>`);
						});
						_push(`<!--]--></datalist></fieldset>`);
					} else _push(`<!---->`);
					if (!(0, vue_exports.unref)(form).fixed) {
						_push(`<fieldset class="m-0 flex flex-col gap-2 border-0 p-0"><legend class="mb-1.5 p-0 text-[13px] text-ink-muted"> Zugriff </legend><label class="flex cursor-pointer items-start gap-2.5 text-[14px]"><input${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, server_renderer_exports.ssrLooseEqual)((0, vue_exports.unref)(form).tokenMode, "portal")) ? " checked" : ""} type="radio" value="portal" class="mt-1 [accent-color:var(--accent)]"><span><b class="font-semibold">Portal-Token (NUXT_GITHUB_TOKEN)</b><br><span class="text-[12px] text-ink-muted">Reicht für öffentliche Repos, auch von anderen Nutzern.</span></span></label><label class="flex cursor-pointer items-start gap-2.5 text-[14px]"><input${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, server_renderer_exports.ssrLooseEqual)((0, vue_exports.unref)(form).tokenMode, "own")) ? " checked" : ""} type="radio" value="own" class="mt-1 [accent-color:var(--accent)]"${(0, server_renderer_exports.ssrIncludeBooleanAttr)(!(0, vue_exports.unref)(data).canStoreToken) ? " disabled" : ""}><span><b class="font-semibold">Eigenes Token</b><br><span class="text-[12px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).canStoreToken ? "Für fremde private Repos. Wird verschlüsselt gespeichert (NUXT_SECRET_KEY)." : "Geht erst mit NUXT_SECRET_KEY.")}</span></span></label>`);
						if ((0, vue_exports.unref)(form).tokenMode === "own") _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(form).token,
							"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).token = $event,
							type: "password",
							autocomplete: "off",
							class: "ml-7.5 max-w-[320px]",
							placeholder: (0, vue_exports.unref)(form).hadToken ? "•••••••• (gespeichert, leer lassen = behalten)" : "github_pat_…"
						}, null, _parent));
						else _push(`<!---->`);
						_push(`</fieldset>`);
					} else _push(`<!---->`);
					_push(`<div class="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">`);
					if ((0, vue_exports.unref)(form).id) {
						_push(`<!--[-->`);
						if (!(0, vue_exports.unref)(confirmDelete)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							variant: "danger",
							class: "mr-auto",
							"data-testid": "repo-delete",
							onClick: ($event) => confirmDelete.value = true
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Entfernen `);
								else return [(0, vue_exports.createTextVNode)(" Entfernen ")];
							}),
							_: 1
						}, _parent));
						else {
							_push(`<span class="mr-auto flex flex-wrap items-center gap-2 text-[13px] text-ink-muted"> Verweise in Ausgaben bleiben, zeigen aber nichts mehr. `);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								variant: "danger",
								size: "s",
								disabled: (0, vue_exports.unref)(busy),
								"data-testid": "repo-delete-confirm",
								onClick: remove
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Wirklich entfernen `);
									else return [(0, vue_exports.createTextVNode)(" Wirklich entfernen ")];
								}),
								_: 1
							}, _parent));
							_push(`</span>`);
						}
						_push(`<!--]-->`);
					} else _push(`<!---->`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, { onClick: ($event) => open.value = false }, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Abbrechen `);
							else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
						}),
						_: 1
					}, _parent));
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						variant: "primary",
						disabled: (0, vue_exports.unref)(busy) || !(0, vue_exports.unref)(form).theme.trim() || !(0, vue_exports.unref)(form).fixed && !(0, vue_exports.unref)(form).repo.trim(),
						"data-testid": "repo-save",
						onClick: save
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Speichern `);
							else return [(0, vue_exports.createTextVNode)(" Speichern ")];
						}),
						_: 1
					}, _parent));
					_push(`</div></div></div>`);
				} else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
		};
	}
});
// app/components/dev/GithubRepos.vue
var _sfc_setup$1 = GithubRepos_vue_vue_type_script_setup_true_lang_default.setup;
GithubRepos_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/GithubRepos.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var GithubRepos_default = Object.assign(GithubRepos_vue_vue_type_script_setup_true_lang_default, { __name: "DevGithubRepos" });
// app/pages/entwickler/github.vue?vue&type=script&setup=true&lang.ts
var github_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "github",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "GitHub · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const route = useRoute();
		const router = useRouter();
		const tab = (0, vue_exports.ref)(route.query.tab === "repos" ? "repos" : "aenderungen");
		(0, vue_exports.watch)(tab, (t) => router.replace({ query: t === "repos" ? { tab: t } : {} }));
		const TABS = [{
			key: "aenderungen",
			label: "Änderungen"
		}, {
			key: "repos",
			label: "Repositories"
		}];
		const { data: repos, refresh: refreshRepos } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/dev/github/repos", { pick: ["repos"] }, "$9JpsVF-13t")), __temp = await __temp, __restore(), __temp);
		const changes = (0, vue_exports.ref)(null);
		async function onReposChanged() {
			await refreshRepos();
			await changes.value?.refresh();
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "GitHub" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<div class="flex flex-col gap-5"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Tabs_default, {
							modelValue: (0, vue_exports.unref)(tab),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(tab) ? tab.value = $event : null,
							items: TABS,
							label: "GitHub",
							"testid-prefix": "github-tab-"
						}, null, _parent, _scopeId));
						if ((0, vue_exports.unref)(tab) === "aenderungen") _push((0, server_renderer_exports.ssrRenderComponent)(GithubChanges_default, {
							ref_key: "changes",
							ref: changes,
							repos: (0, vue_exports.unref)(repos)?.repos ?? [],
							onManage: ($event) => tab.value = "repos"
						}, null, _parent, _scopeId));
						else _push((0, server_renderer_exports.ssrRenderComponent)(GithubRepos_default, { onChanged: onReposChanged }, null, _parent, _scopeId));
						_push(`</div>`);
					} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-5" }, [(0, vue_exports.createVNode)(Tabs_default, {
						modelValue: (0, vue_exports.unref)(tab),
						"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(tab) ? tab.value = $event : null,
						items: TABS,
						label: "GitHub",
						"testid-prefix": "github-tab-"
					}, null, 8, ["modelValue", "onUpdate:modelValue"]), (0, vue_exports.unref)(tab) === "aenderungen" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(GithubChanges_default, {
						key: 0,
						ref_key: "changes",
						ref: changes,
						repos: (0, vue_exports.unref)(repos)?.repos ?? [],
						onManage: ($event) => tab.value = "repos"
					}, null, 8, ["repos", "onManage"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(GithubRepos_default, {
						key: 1,
						onChanged: onReposChanged
					}))])];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/github.vue
var _sfc_setup = github_vue_vue_type_script_setup_true_lang_default.setup;
github_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/github.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var github_default = github_vue_vue_type_script_setup_true_lang_default;

export { github_default as default };
//# sourceMappingURL=github-DyxwdHFX.mjs.map

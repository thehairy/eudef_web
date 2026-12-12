import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-Bman5bA9.mjs';
import { P as PortalPage_default } from './PortalPage-CAyjgVSO.mjs';
import { v as vue_exports, u as useSeoMeta, g as useAuth, c as useToast, s as server_renderer_exports, f as ssrRenderList, C as Chip_default, N as NuxtLink, r as renderList, Z as deployWhen, $ as $fetch$1 } from '../virtual/entry.mjs';
import { u as useFetch, L as Label_default } from './Label-DPJgve_-.mjs';
import { C as Card_default, a as CardHead_default } from './Card-et5gkEb7.mjs';
import { I as Input_default } from './Input-_IgyprrZ.mjs';
import { a as apiError, f as fmtWhen } from './format-D9GGgBv1.mjs';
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

// ../../packages/domain/src/feature-flags.ts
var FEATURE_STAGES = [
	"off",
	"su",
	"test",
	"all"
];
var FEATURE_STAGE_LABEL = {
	off: "Aus",
	su: "Superuser",
	test: "Tester",
	all: "Alle"
};
var FEATURE_STAGE_TEXT = {
	off: "Niemand sieht es, auch du nicht.",
	su: "Nur Superuser.",
	test: "Superuser und die Tester-Liste.",
	all: "Alle Mitglieder."
};
/** Stufen in Erprobung: dort tragen die Teile „BETA“ und den Knopf „Rückmeldung“ */
var isBetaStage = (stage) => stage === "su" || stage === "test";
// app/components/eu/SearchAdd.vue?vue&type=script&setup=true&lang.ts
var SearchAdd_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "SearchAdd",
	__ssrInlineRender: true,
	props: {
		options: {},
		placeholder: {},
		label: {},
		testid: {}
	},
	emits: ["add"],
	setup(__props, { emit: __emit }) {
		/**
		* Suchfeld „+ … hinzufügen“ mit aufklappender Trefferliste (Combobox). Für lange Auswahllisten neben Chips,
		* wo ein <select> unübersichtlich wird. Die Reihenfolge der Optionen bleibt erhalten, die Suche filtert nur.
		*/
		const props = __props;
		const emit = __emit;
		const listId = (0, vue_exports.useId)();
		const query = (0, vue_exports.ref)("");
		const open = (0, vue_exports.ref)(false);
		const active = (0, vue_exports.ref)(0);
		const list = (0, vue_exports.ref)(null);
		const norm = (s) => s.toLocaleLowerCase("de").normalize("NFD").replace(/\p{Diacritic}/gu, "");
		const hits = (0, vue_exports.computed)(() => {
			const q = norm(query.value.trim());
			return q ? props.options.filter((o) => norm(o.label).includes(q)) : props.options;
		});
		(0, vue_exports.watch)(hits, () => {
			active.value = 0;
		});
		function pick(o) {
			if (!o) return;
			emit("add", o.value);
			query.value = "";
			active.value = 0;
		}
		function move(step) {
			open.value = true;
			if (!hits.value.length) return;
			active.value = (active.value + step + hits.value.length) % hits.value.length;
			(0, vue_exports.nextTick)(() => list.value?.children[active.value]?.scrollIntoView({ block: "nearest" }));
		}
		function onKey(e) {
			if (e.key === "ArrowDown") move(1);
			else if (e.key === "ArrowUp") move(-1);
			else if (e.key === "Enter") {
				if (open.value && hits.value.length) {
					e.preventDefault();
					pick(hits.value[active.value]);
				}
			} else if (e.key === "Escape") open.value = false;
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "relative w-56 max-w-full" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: (0, vue_exports.unref)(query),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(query) ? query.value = $event : null,
				role: "combobox",
				autocomplete: "off",
				"aria-label": __props.label,
				"aria-expanded": (0, vue_exports.unref)(open),
				"aria-controls": (0, vue_exports.unref)(listId),
				"aria-activedescendant": (0, vue_exports.unref)(open) && (0, vue_exports.unref)(hits).length ? `${(0, vue_exports.unref)(listId)}-${(0, vue_exports.unref)(active)}` : void 0,
				placeholder: __props.placeholder,
				class: "w-full",
				"data-testid": __props.testid,
				onFocus: ($event) => open.value = true,
				onClick: ($event) => open.value = true,
				onInput: ($event) => open.value = true,
				onBlur: ($event) => open.value = false,
				onKeydown: onKey
			}, null, _parent));
			_push(`<ul${(0, server_renderer_exports.ssrRenderAttr)("id", (0, vue_exports.unref)(listId))} role="listbox"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", __props.label)} class="absolute top-full left-0 z-30 mt-1 max-h-72 w-full min-w-56 overflow-y-auto rounded-md border border-line-control bg-surface-100 py-1 text-[13px] text-ink shadow-lg" style="${(0, server_renderer_exports.ssrRenderStyle)((0, vue_exports.unref)(open) ? null : { display: "none" })}"><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(hits), (o, i) => {
				_push(`<li${(0, server_renderer_exports.ssrRenderAttr)("id", `${(0, vue_exports.unref)(listId)}-${i}`)} role="option"${(0, server_renderer_exports.ssrRenderAttr)("aria-selected", i === (0, vue_exports.unref)(active))} class="${(0, server_renderer_exports.ssrRenderClass)([i === (0, vue_exports.unref)(active) ? "bg-surface-300" : "hover:bg-surface-200", "cursor-pointer px-2.5 py-1.5"])}">${(0, server_renderer_exports.ssrInterpolate)(o.label)}</li>`);
			});
			_push(`<!--]-->`);
			if (!(0, vue_exports.unref)(hits).length) _push(`<li class="px-2.5 py-1.5 text-ink-dim"> Keine Treffer </li>`);
			else _push(`<!---->`);
			_push(`</ul></div>`);
		};
	}
});
// app/components/eu/SearchAdd.vue
var _sfc_setup$1 = SearchAdd_vue_vue_type_script_setup_true_lang_default.setup;
SearchAdd_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/SearchAdd.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var SearchAdd_default = Object.assign(SearchAdd_vue_vue_type_script_setup_true_lang_default, { __name: "EuSearchAdd" });
// app/pages/entwickler/schalter.vue?vue&type=script&setup=true&lang.ts
var schalter_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "schalter",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Feature-Schalter · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const { data, error, refresh } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/dev/flags", "$Z7vIDppeyA")), __temp = await __temp, __restore(), __temp);
		const { refresh: refreshMe } = useAuth();
		const toast = useToast();
		const busy = (0, vue_exports.ref)("");
		async function send(id, body, done) {
			busy.value = id;
			try {
				await $fetch$1("/api/dev/flags", {
					method: "POST",
					body
				});
				toast.add({
					title: done,
					color: "success"
				});
				await refresh();
				refreshMe();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				busy.value = "";
			}
		}
		function setStage(f, stage) {
			if (f.stage === stage || busy.value) return;
			send(`stage-${f.key}`, {
				op: "stage",
				key: f.key,
				stage
			}, `${f.key} → ${FEATURE_STAGE_LABEL[stage]}`);
		}
		function addTester(memberId) {
			const m = data.value?.candidates.find((c) => c.id === memberId);
			send(`tester-${memberId}`, {
				op: "tester-add",
				memberId
			}, `${m?.callsign ?? "Person"} ist jetzt Tester.`);
		}
		function removeTester(t) {
			send(`tester-${t.id}`, {
				op: "tester-remove",
				memberId: t.id
			}, `${t.callsign} ist kein Tester mehr.`);
		}
		const candidateOptions = (0, vue_exports.computed)(() => (data.value?.candidates ?? []).map((m) => ({
			value: m.id,
			label: m.callsign
		})));
		const now = /* @__PURE__ */ new Date();
		const when = (iso) => deployWhen(iso, now);
		const SEG = {
			off: "aria-pressed:bg-surface-300 aria-pressed:text-ink",
			su: "aria-pressed:bg-warn-soft aria-pressed:text-warn-text",
			test: "aria-pressed:bg-accent-soft aria-pressed:text-accent-text",
			all: "aria-pressed:bg-ok-text/15 aria-pressed:text-ok-text"
		};
		const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "Feature-Schalter" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
						else if ((0, vue_exports.unref)(data)) {
							_push(`<div class="flex flex-col gap-5"${_scopeId}><p class="m-0 max-w-[760px] text-[14px] text-ink-soft"${_scopeId}> Neues geht hinter einen Schalter live und wird stufenweise freigegeben: <b class="text-ink"${_scopeId}>Aus → Superuser → Tester → Alle</b>. Der Server prüft den Schalter (nicht nur die Anzeige). Schalter legt der Code an; hier wird nur umgestellt. </p><div class="grid items-start gap-4 min-[1100px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "flags" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`SCHALTER (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).flags.length)})`);
															else return [(0, vue_exports.createTextVNode)("SCHALTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).flags.length) + ")", 1)];
														}),
														_: 1
													}, _parent, _scopeId));
													_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>wirkt sofort, ohne Deploy</span>`);
												} else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SCHALTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).flags.length) + ")", 1)]),
													_: 1
												}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "wirkt sofort, ohne Deploy")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<div${_scopeId}><!--[-->`);
										ssrRenderList((0, vue_exports.unref)(data).flags, (f) => {
											_push(`<div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-line px-5 py-4 first:border-t-0 max-[800px]:grid-cols-[minmax(0,1fr)]"${(0, server_renderer_exports.ssrRenderAttr)("data-flag", f.key)}${(0, server_renderer_exports.ssrRenderAttr)("data-stage", f.stage)} data-testid="flag-row"${_scopeId}><div class="min-w-0"${_scopeId}><div class="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.title)} `);
											_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { size: "s" }, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(f.key)}`);
													else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.key), 1)];
												}),
												_: 2
											}, _parent, _scopeId));
											if ((0, vue_exports.unref)(isBetaStage)(f.stage)) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
												variant: "reserve",
												size: "s"
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` BETA `);
													else return [(0, vue_exports.createTextVNode)(" BETA ")];
												}),
												_: 2
											}, _parent, _scopeId));
											else _push(`<!---->`);
											_push(`</div><div class="mt-0.5 text-[13px] leading-[1.45] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.description)}</div><div class="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12px] text-ink-dim"${_scopeId}><span${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.area)}</span>`);
											if (f.pr && (0, vue_exports.unref)(data).repoUrl) _push(`<a${(0, server_renderer_exports.ssrRenderAttr)("href", `${(0, vue_exports.unref)(data).repoUrl}/pull/${f.pr}`)} target="_blank" rel="noopener" class="text-ink-dim"${_scopeId}>PR #${(0, server_renderer_exports.ssrInterpolate)(f.pr)}</a>`);
											else _push(`<!---->`);
											if (f.changedAt) _push(`<span${(0, server_renderer_exports.ssrRenderAttr)("title", (0, vue_exports.unref)(fmtWhen)(f.changedAt))} data-testid="flag-since"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[f.stage])} seit ${(0, server_renderer_exports.ssrInterpolate)(when(f.changedAt))} · ${(0, server_renderer_exports.ssrInterpolate)(f.changedBy)}</span>`);
											else _push(`<span data-testid="flag-since"${_scopeId}>Standard aus dem Code (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[f.defaultStage])}), noch nie umgestellt</span>`);
											_push(`<span${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(FEATURE_STAGE_TEXT)[f.stage])}</span>`);
											if (f.feedback.total) _push(ssrRenderNuxtLink(NuxtLink, {
												to: "/entwickler/tickets",
												class: "text-accent-text",
												"data-testid": "flag-feedback"
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(pl(f.feedback.total, "Rückmeldung", "Rückmeldungen"))}${(0, server_renderer_exports.ssrInterpolate)(f.feedback.open ? ` (${f.feedback.open} offen)` : "")}`);
													else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(pl(f.feedback.total, "Rückmeldung", "Rückmeldungen")) + (0, vue_exports.toDisplayString)(f.feedback.open ? ` (${f.feedback.open} offen)` : ""), 1)];
												}),
												_: 2
											}, _parent, _scopeId));
											else if ((0, vue_exports.unref)(isBetaStage)(f.stage)) _push(`<span${_scopeId}>noch keine Rückmeldung</span>`);
											else _push(`<!---->`);
											if (f.cleanup) _push(`<span class="text-warn-text"${_scopeId}>Seit 14 Tagen für alle ohne offene Rückmeldung → Schalter im Code ausbauen?</span>`);
											else _push(`<!---->`);
											_push(`</div></div><div class="inline-flex flex-none overflow-hidden rounded-xs border border-line-control" role="group"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Stufe für ${f.title}`)}${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(FEATURE_STAGES), (st) => {
												_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([SEG[st], "cursor-pointer border-0 border-l border-line-control bg-transparent px-2.75 py-1.75 text-[12px] font-semibold whitespace-nowrap text-ink-muted first:border-l-0 hover:text-ink disabled:cursor-wait"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", f.stage === st)}${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, vue_exports.unref)(busy) === `stage-${f.key}`) ? " disabled" : ""}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `flag-stage-${st}`)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[st])}</button>`);
											});
											_push(`<!--]--></div></div>`);
										});
										_push(`<!--]--></div>`);
									} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SCHALTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).flags.length) + ")", 1)]),
											_: 1
										}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "wirkt sofort, ohne Deploy")]),
										_: 1
									}), (0, vue_exports.createVNode)("div", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).flags, (f) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
											key: f.key,
											class: "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-line px-5 py-4 first:border-t-0 max-[800px]:grid-cols-[minmax(0,1fr)]",
											"data-flag": f.key,
											"data-stage": f.stage,
											"data-testid": "flag-row"
										}, [(0, vue_exports.createVNode)("div", { class: "min-w-0" }, [
											(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink" }, [
												(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.title) + " ", 1),
												(0, vue_exports.createVNode)(Chip_default, { size: "s" }, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.key), 1)]),
													_: 2
												}, 1024),
												(0, vue_exports.unref)(isBetaStage)(f.stage) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
													key: 0,
													variant: "reserve",
													size: "s"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" BETA ")]),
													_: 1
												})) : (0, vue_exports.createCommentVNode)("", true)
											]),
											(0, vue_exports.createVNode)("div", { class: "mt-0.5 text-[13px] leading-[1.45] text-ink-muted" }, (0, vue_exports.toDisplayString)(f.description), 1),
											(0, vue_exports.createVNode)("div", { class: "mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12px] text-ink-dim" }, [
												(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)(f.area), 1),
												f.pr && (0, vue_exports.unref)(data).repoUrl ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", {
													key: 0,
													href: `${(0, vue_exports.unref)(data).repoUrl}/pull/${f.pr}`,
													target: "_blank",
													rel: "noopener",
													class: "text-ink-dim"
												}, "PR #" + (0, vue_exports.toDisplayString)(f.pr), 9, ["href"])) : (0, vue_exports.createCommentVNode)("", true),
												f.changedAt ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
													key: 1,
													title: (0, vue_exports.unref)(fmtWhen)(f.changedAt),
													"data-testid": "flag-since"
												}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[f.stage]) + " seit " + (0, vue_exports.toDisplayString)(when(f.changedAt)) + " · " + (0, vue_exports.toDisplayString)(f.changedBy), 9, ["title"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
													key: 2,
													"data-testid": "flag-since"
												}, "Standard aus dem Code (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[f.defaultStage]) + "), noch nie umgestellt", 1)),
												(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_TEXT)[f.stage]), 1),
												f.feedback.total ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(NuxtLink, {
													key: 3,
													to: "/entwickler/tickets",
													class: "text-accent-text",
													"data-testid": "flag-feedback"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(pl(f.feedback.total, "Rückmeldung", "Rückmeldungen")) + (0, vue_exports.toDisplayString)(f.feedback.open ? ` (${f.feedback.open} offen)` : ""), 1)]),
													_: 2
												}, 1024)) : (0, vue_exports.unref)(isBetaStage)(f.stage) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 4 }, "noch keine Rückmeldung")) : (0, vue_exports.createCommentVNode)("", true),
												f.cleanup ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
													key: 5,
													class: "text-warn-text"
												}, "Seit 14 Tagen für alle ohne offene Rückmeldung → Schalter im Code ausbauen?")) : (0, vue_exports.createCommentVNode)("", true)
											])
										]), (0, vue_exports.createVNode)("div", {
											class: "inline-flex flex-none overflow-hidden rounded-xs border border-line-control",
											role: "group",
											"aria-label": `Stufe für ${f.title}`
										}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(FEATURE_STAGES), (st) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
												key: st,
												type: "button",
												class: ["cursor-pointer border-0 border-l border-line-control bg-transparent px-2.75 py-1.75 text-[12px] font-semibold whitespace-nowrap text-ink-muted first:border-l-0 hover:text-ink disabled:cursor-wait", SEG[st]],
												"aria-pressed": f.stage === st,
												disabled: (0, vue_exports.unref)(busy) === `stage-${f.key}`,
												"data-testid": `flag-stage-${st}`,
												onClick: ($event) => setStage(f, st)
											}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[st]), 11, [
												"aria-pressed",
												"disabled",
												"data-testid",
												"onClick"
											]);
										}), 128))], 8, ["aria-label"])], 8, ["data-flag", "data-stage"]);
									}), 128))])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<div class="flex flex-col gap-4"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "flag-testers" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`TESTER (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).testers.length)})`);
														else return [(0, vue_exports.createTextVNode)("TESTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).testers.length) + ")", 1)];
													}),
													_: 1
												}, _parent, _scopeId));
												else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("TESTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).testers.length) + ")", 1)]),
													_: 1
												})];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<div class="flex flex-col gap-3 px-5 py-4"${_scopeId}>`);
										if ((0, vue_exports.unref)(data).testers.length) {
											_push(`<div class="flex flex-wrap gap-1.5"${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(data).testers, (t) => {
												_push(`<span class="inline-flex items-center gap-1.5 rounded-xs border border-line-strong bg-surface-200 py-0.75 pr-1 pl-2 text-[12px] text-ink-soft"${(0, server_renderer_exports.ssrRenderAttr)("title", `Tester seit ${(0, vue_exports.unref)(fmtWhen)(t.addedAt)}`)} data-testid="flag-tester"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.callsign)} <button type="button" class="cursor-pointer border-0 bg-transparent px-1 text-ink-dim hover:text-danger-text"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${t.callsign} entfernen`)}${(0, server_renderer_exports.ssrIncludeBooleanAttr)((0, vue_exports.unref)(busy) === `tester-${t.id}`) ? " disabled" : ""} data-testid="flag-tester-remove"${_scopeId}>×</button></span>`);
											});
											_push(`<!--]--></div>`);
										} else _push(`<p class="m-0 text-[13px] text-ink-muted"${_scopeId}> Noch keine Tester. In der Stufe „Tester“ sehen den Schalter dann nur Superuser. </p>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(SearchAdd_default, {
											options: (0, vue_exports.unref)(candidateOptions),
											placeholder: "+ Person hinzufügen …",
											label: "Tester hinzufügen (Callsign suchen)",
											testid: "flag-tester-add",
											onAdd: addTester
										}, null, _parent, _scopeId));
										_push(`<span class="text-[12px] leading-[1.45] text-ink-dim"${_scopeId}> Tester sehen an neuen Teilen „BETA“ und einen Knopf „Rückmeldung“. Die Rückmeldung landet als FED-Ticket unter 09 Tickets. Superuser sehen Schalter in der Stufe „Tester“ ohnehin. </span></div>`);
									} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("TESTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).testers.length) + ")", 1)]),
											_: 1
										})]),
										_: 1
									}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4" }, [
										(0, vue_exports.unref)(data).testers.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
											key: 0,
											class: "flex flex-wrap gap-1.5"
										}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).testers, (t) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: t.id,
												class: "inline-flex items-center gap-1.5 rounded-xs border border-line-strong bg-surface-200 py-0.75 pr-1 pl-2 text-[12px] text-ink-soft",
												title: `Tester seit ${(0, vue_exports.unref)(fmtWhen)(t.addedAt)}`,
												"data-testid": "flag-tester"
											}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(t.callsign) + " ", 1), (0, vue_exports.createVNode)("button", {
												type: "button",
												class: "cursor-pointer border-0 bg-transparent px-1 text-ink-dim hover:text-danger-text",
												"aria-label": `${t.callsign} entfernen`,
												disabled: (0, vue_exports.unref)(busy) === `tester-${t.id}`,
												"data-testid": "flag-tester-remove",
												onClick: ($event) => removeTester(t)
											}, "×", 8, [
												"aria-label",
												"disabled",
												"onClick"
											])], 8, ["title"]);
										}), 128))])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 1,
											class: "m-0 text-[13px] text-ink-muted"
										}, " Noch keine Tester. In der Stufe „Tester“ sehen den Schalter dann nur Superuser. ")),
										(0, vue_exports.createVNode)(SearchAdd_default, {
											options: (0, vue_exports.unref)(candidateOptions),
											placeholder: "+ Person hinzufügen …",
											label: "Tester hinzufügen (Callsign suchen)",
											testid: "flag-tester-add",
											onAdd: addTester
										}, null, 8, ["options"]),
										(0, vue_exports.createVNode)("span", { class: "text-[12px] leading-[1.45] text-ink-dim" }, " Tester sehen an neuen Teilen „BETA“ und einen Knopf „Rückmeldung“. Die Rückmeldung landet als FED-Ticket unter 09 Tickets. Superuser sehen Schalter in der Stufe „Tester“ ohnehin. ")
									])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "flag-history" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`VERLAUF`);
														else return [(0, vue_exports.createTextVNode)("VERLAUF")];
													}),
													_: 1
												}, _parent, _scopeId));
												else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VERLAUF")]),
													_: 1
												})];
											}),
											_: 1
										}, _parent, _scopeId));
										if (!(0, vue_exports.unref)(data).history.length) _push(`<p class="m-0 px-5 py-4 text-[13px] text-ink-muted"${_scopeId}> Noch nichts umgestellt. </p>`);
										else {
											_push(`<ul class="m-0 flex list-none flex-col p-0"${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(data).history, (h, i) => {
												_push(`<li class="flex items-baseline gap-3 border-t border-line px-5 py-2 text-[13px] text-ink-soft first:border-t-0" data-testid="flag-history-entry"${_scopeId}><time class="w-[86px] shrink-0 font-mono text-[11px] text-ink-dim"${(0, server_renderer_exports.ssrRenderAttr)("datetime", h.at)}${(0, server_renderer_exports.ssrRenderAttr)("title", (0, vue_exports.unref)(fmtWhen)(h.at))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(when(h.at))}</time><span class="min-w-0"${_scopeId}><b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(h.by)}</b>: ${(0, server_renderer_exports.ssrInterpolate)(h.text)}</span></li>`);
											});
											_push(`<!--]--></ul>`);
										}
									} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VERLAUF")]),
											_: 1
										})]),
										_: 1
									}), !(0, vue_exports.unref)(data).history.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 0,
										class: "m-0 px-5 py-4 text-[13px] text-ink-muted"
									}, " Noch nichts umgestellt. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
										key: 1,
										class: "m-0 flex list-none flex-col p-0"
									}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).history, (h, i) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
											key: i,
											class: "flex items-baseline gap-3 border-t border-line px-5 py-2 text-[13px] text-ink-soft first:border-t-0",
											"data-testid": "flag-history-entry"
										}, [(0, vue_exports.createVNode)("time", {
											class: "w-[86px] shrink-0 font-mono text-[11px] text-ink-dim",
											datetime: h.at,
											title: (0, vue_exports.unref)(fmtWhen)(h.at)
										}, (0, vue_exports.toDisplayString)(when(h.at)), 9, ["datetime", "title"]), (0, vue_exports.createVNode)("span", { class: "min-w-0" }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)(h.by), 1), (0, vue_exports.createTextVNode)(": " + (0, vue_exports.toDisplayString)(h.text), 1)])]);
									}), 128))]))];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div></div></div>`);
						} else _push(`<!---->`);
					} else return [(0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message), 1)) : (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-5"
					}, [(0, vue_exports.createVNode)("p", { class: "m-0 max-w-[760px] text-[14px] text-ink-soft" }, [
						(0, vue_exports.createTextVNode)(" Neues geht hinter einen Schalter live und wird stufenweise freigegeben: "),
						(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Aus → Superuser → Tester → Alle"),
						(0, vue_exports.createTextVNode)(". Der Server prüft den Schalter (nicht nur die Anzeige). Schalter legt der Code an; hier wird nur umgestellt. ")
					]), (0, vue_exports.createVNode)("div", { class: "grid items-start gap-4 min-[1100px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" }, [(0, vue_exports.createVNode)(Card_default, { "data-testid": "flags" }, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SCHALTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).flags.length) + ")", 1)]),
								_: 1
							}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "wirkt sofort, ohne Deploy")]),
							_: 1
						}), (0, vue_exports.createVNode)("div", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).flags, (f) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: f.key,
								class: "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-line px-5 py-4 first:border-t-0 max-[800px]:grid-cols-[minmax(0,1fr)]",
								"data-flag": f.key,
								"data-stage": f.stage,
								"data-testid": "flag-row"
							}, [(0, vue_exports.createVNode)("div", { class: "min-w-0" }, [
								(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink" }, [
									(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.title) + " ", 1),
									(0, vue_exports.createVNode)(Chip_default, { size: "s" }, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.key), 1)]),
										_: 2
									}, 1024),
									(0, vue_exports.unref)(isBetaStage)(f.stage) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
										key: 0,
										variant: "reserve",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" BETA ")]),
										_: 1
									})) : (0, vue_exports.createCommentVNode)("", true)
								]),
								(0, vue_exports.createVNode)("div", { class: "mt-0.5 text-[13px] leading-[1.45] text-ink-muted" }, (0, vue_exports.toDisplayString)(f.description), 1),
								(0, vue_exports.createVNode)("div", { class: "mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12px] text-ink-dim" }, [
									(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)(f.area), 1),
									f.pr && (0, vue_exports.unref)(data).repoUrl ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", {
										key: 0,
										href: `${(0, vue_exports.unref)(data).repoUrl}/pull/${f.pr}`,
										target: "_blank",
										rel: "noopener",
										class: "text-ink-dim"
									}, "PR #" + (0, vue_exports.toDisplayString)(f.pr), 9, ["href"])) : (0, vue_exports.createCommentVNode)("", true),
									f.changedAt ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 1,
										title: (0, vue_exports.unref)(fmtWhen)(f.changedAt),
										"data-testid": "flag-since"
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[f.stage]) + " seit " + (0, vue_exports.toDisplayString)(when(f.changedAt)) + " · " + (0, vue_exports.toDisplayString)(f.changedBy), 9, ["title"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 2,
										"data-testid": "flag-since"
									}, "Standard aus dem Code (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[f.defaultStage]) + "), noch nie umgestellt", 1)),
									(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_TEXT)[f.stage]), 1),
									f.feedback.total ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(NuxtLink, {
										key: 3,
										to: "/entwickler/tickets",
										class: "text-accent-text",
										"data-testid": "flag-feedback"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(pl(f.feedback.total, "Rückmeldung", "Rückmeldungen")) + (0, vue_exports.toDisplayString)(f.feedback.open ? ` (${f.feedback.open} offen)` : ""), 1)]),
										_: 2
									}, 1024)) : (0, vue_exports.unref)(isBetaStage)(f.stage) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 4 }, "noch keine Rückmeldung")) : (0, vue_exports.createCommentVNode)("", true),
									f.cleanup ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 5,
										class: "text-warn-text"
									}, "Seit 14 Tagen für alle ohne offene Rückmeldung → Schalter im Code ausbauen?")) : (0, vue_exports.createCommentVNode)("", true)
								])
							]), (0, vue_exports.createVNode)("div", {
								class: "inline-flex flex-none overflow-hidden rounded-xs border border-line-control",
								role: "group",
								"aria-label": `Stufe für ${f.title}`
							}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(FEATURE_STAGES), (st) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
									key: st,
									type: "button",
									class: ["cursor-pointer border-0 border-l border-line-control bg-transparent px-2.75 py-1.75 text-[12px] font-semibold whitespace-nowrap text-ink-muted first:border-l-0 hover:text-ink disabled:cursor-wait", SEG[st]],
									"aria-pressed": f.stage === st,
									disabled: (0, vue_exports.unref)(busy) === `stage-${f.key}`,
									"data-testid": `flag-stage-${st}`,
									onClick: ($event) => setStage(f, st)
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[st]), 11, [
									"aria-pressed",
									"disabled",
									"data-testid",
									"onClick"
								]);
							}), 128))], 8, ["aria-label"])], 8, ["data-flag", "data-stage"]);
						}), 128))])]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4" }, [(0, vue_exports.createVNode)(Card_default, { "data-testid": "flag-testers" }, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("TESTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).testers.length) + ")", 1)]),
								_: 1
							})]),
							_: 1
						}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4" }, [
							(0, vue_exports.unref)(data).testers.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: 0,
								class: "flex flex-wrap gap-1.5"
							}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).testers, (t) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: t.id,
									class: "inline-flex items-center gap-1.5 rounded-xs border border-line-strong bg-surface-200 py-0.75 pr-1 pl-2 text-[12px] text-ink-soft",
									title: `Tester seit ${(0, vue_exports.unref)(fmtWhen)(t.addedAt)}`,
									"data-testid": "flag-tester"
								}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(t.callsign) + " ", 1), (0, vue_exports.createVNode)("button", {
									type: "button",
									class: "cursor-pointer border-0 bg-transparent px-1 text-ink-dim hover:text-danger-text",
									"aria-label": `${t.callsign} entfernen`,
									disabled: (0, vue_exports.unref)(busy) === `tester-${t.id}`,
									"data-testid": "flag-tester-remove",
									onClick: ($event) => removeTester(t)
								}, "×", 8, [
									"aria-label",
									"disabled",
									"onClick"
								])], 8, ["title"]);
							}), 128))])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 1,
								class: "m-0 text-[13px] text-ink-muted"
							}, " Noch keine Tester. In der Stufe „Tester“ sehen den Schalter dann nur Superuser. ")),
							(0, vue_exports.createVNode)(SearchAdd_default, {
								options: (0, vue_exports.unref)(candidateOptions),
								placeholder: "+ Person hinzufügen …",
								label: "Tester hinzufügen (Callsign suchen)",
								testid: "flag-tester-add",
								onAdd: addTester
							}, null, 8, ["options"]),
							(0, vue_exports.createVNode)("span", { class: "text-[12px] leading-[1.45] text-ink-dim" }, " Tester sehen an neuen Teilen „BETA“ und einen Knopf „Rückmeldung“. Die Rückmeldung landet als FED-Ticket unter 09 Tickets. Superuser sehen Schalter in der Stufe „Tester“ ohnehin. ")
						])]),
						_: 1
					}), (0, vue_exports.createVNode)(Card_default, { "data-testid": "flag-history" }, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VERLAUF")]),
								_: 1
							})]),
							_: 1
						}), !(0, vue_exports.unref)(data).history.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 0,
							class: "m-0 px-5 py-4 text-[13px] text-ink-muted"
						}, " Noch nichts umgestellt. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
							key: 1,
							class: "m-0 flex list-none flex-col p-0"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).history, (h, i) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
								key: i,
								class: "flex items-baseline gap-3 border-t border-line px-5 py-2 text-[13px] text-ink-soft first:border-t-0",
								"data-testid": "flag-history-entry"
							}, [(0, vue_exports.createVNode)("time", {
								class: "w-[86px] shrink-0 font-mono text-[11px] text-ink-dim",
								datetime: h.at,
								title: (0, vue_exports.unref)(fmtWhen)(h.at)
							}, (0, vue_exports.toDisplayString)(when(h.at)), 9, ["datetime", "title"]), (0, vue_exports.createVNode)("span", { class: "min-w-0" }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)(h.by), 1), (0, vue_exports.createTextVNode)(": " + (0, vue_exports.toDisplayString)(h.text), 1)])]);
						}), 128))]))]),
						_: 1
					})])])])) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/schalter.vue
var _sfc_setup = schalter_vue_vue_type_script_setup_true_lang_default.setup;
schalter_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/schalter.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var schalter_default = schalter_vue_vue_type_script_setup_true_lang_default;

export { schalter_default as default };
//# sourceMappingURL=schalter-BL4vnnlw.mjs.map

import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-NO8QLTlM.mjs';
import { P as PortalPage_default } from './PortalPage-BZ_6bPDc.mjs';
import { v as vue_exports, u as useSeoMeta, g as useAuth, c as useToast, a as useRoute, K as useRouter, s as server_renderer_exports, f as ssrRenderList, r as renderList, C as Chip_default, N as NuxtLink, a2 as deployWhen, $ as $fetch$1 } from '../virtual/entry.mjs';
import { u as useFetch, L as Label_default } from './Glyph-BlTatmFn.mjs';
import { C as Card_default, a as CardHead_default } from './Card-09W1wTL0.mjs';
import { I as Input_default } from './Input-DgOifBhw.mjs';
import { C as CheckLabel_default } from './CheckLabel-CU_sa5Ws.mjs';
import { a as apiError, f as fmtWhen } from './format-D9GGgBv1.mjs';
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
import './Check-BCRUqJAX.mjs';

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
/**
* Seiten für die Gruppierung im Entwicklerportal, in der Reihenfolge der Navigation. „Ganzes Portal“ = wirkt überall
* (Kopfleiste, Navigation); „Konto“ = Seite /portal/konto.
*/
var FEATURE_PAGES = [
	"Ganzes Portal",
	"Dashboard",
	"Missionen",
	"Konto",
	"Adminpanel",
	"Shop",
	"Wunschwand"
];
/** Stufen in Erprobung: dort tragen die Teile „BETA“ und den Knopf „Rückmeldung“ */
var isBetaStage = (stage) => stage === "su" || stage === "test";
var FEATURE_SORTS = {
	title: "Name",
	key: "Schlüssel",
	stage: "Stufe (Aus → Alle)",
	changed: "Zuletzt umgestellt",
	feedback: "Offene Rückmeldungen"
};
/** Stufen-Filter: eine Stufe oder ein Zustand („In Erprobung“ = Superuser/Tester) */
var FEATURE_STAGE_FILTERS = {
	"": "Jede Stufe",
	"off": "Aus",
	"su": "Superuser",
	"test": "Tester",
	"all": "Alle",
	"beta": "In Erprobung (BETA)",
	"feedback": "Mit offener Rückmeldung",
	"cleanup": "Zum Ausbauen"
};
var pageRank = (p) => {
	const i = FEATURE_PAGES.indexOf(p);
	return i < 0 ? FEATURE_PAGES.length : i;
};
function stageMatches(r, f) {
	switch (f) {
		case "": return true;
		case "beta": return isBetaStage(r.stage);
		case "feedback": return r.feedback.open > 0;
		case "cleanup": return r.cleanup;
		default: return r.stage === f;
	}
}
var byTitle = (a, b) => a.title.localeCompare(b.title, "de") || a.key.localeCompare(b.key);
function compare(sort) {
	switch (sort) {
		case "key": return (a, b) => a.key.localeCompare(b.key);
		case "stage": return (a, b) => FEATURE_STAGES.indexOf(a.stage) - FEATURE_STAGES.indexOf(b.stage) || byTitle(a, b);
		case "changed": return (a, b) => (b.changedAt ?? "").localeCompare(a.changedAt ?? "") || byTitle(a, b);
		case "feedback": return (a, b) => b.feedback.open - a.feedback.open || b.feedback.total - a.feedback.total || byTitle(a, b);
		default: return byTitle;
	}
}
/** Die Liste der Schalter gefiltert, sortiert und (Standard) nach Seite gruppiert, Seiten in Navigations-Reihenfolge */
function featureListView(rows, query = {}) {
	const words = (query.q ?? "").toLocaleLowerCase("de").split(/\s+/).filter(Boolean);
	const hit = rows.filter((r) => {
		if (query.page && r.area !== query.page) return false;
		if (!stageMatches(r, query.stage ?? "")) return false;
		if (!words.length) return true;
		const hay = `${r.title} ${r.key} ${r.description} ${r.area}`.toLocaleLowerCase("de");
		return words.every((w) => hay.includes(w));
	}).sort(compare(query.sort ?? "title"));
	if (query.group === false) return hit.length ? [{
		page: null,
		rows: hit
	}] : [];
	const groups = /* @__PURE__ */ new Map();
	for (const r of hit) groups.set(r.area, [...groups.get(r.area) ?? [], r]);
	return [...groups.entries()].sort(([a], [b]) => pageRank(a) - pageRank(b) || a.localeCompare(b, "de")).map(([page, list]) => ({
		page,
		rows: list
	}));
}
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
		const route = useRoute();
		const router = useRouter();
		const qs = (k) => typeof route.query[k] === "string" ? route.query[k] : "";
		const pick = (v, allowed, fallback) => v in allowed ? v : fallback;
		const search = (0, vue_exports.ref)(qs("q"));
		const stageFilter = (0, vue_exports.ref)(pick(qs("stufe"), FEATURE_STAGE_FILTERS, ""));
		const pageFilter = (0, vue_exports.ref)(qs("seite"));
		const sort = (0, vue_exports.ref)(pick(qs("sort"), FEATURE_SORTS, "title"));
		const grouped = (0, vue_exports.ref)(qs("gruppe") !== "0");
		(0, vue_exports.watch)([
			search,
			stageFilter,
			pageFilter,
			sort,
			grouped
		], () => {
			const query = {};
			if (search.value.trim()) query.q = search.value.trim();
			if (stageFilter.value) query.stufe = stageFilter.value;
			if (pageFilter.value) query.seite = pageFilter.value;
			if (sort.value !== "title") query.sort = sort.value;
			if (!grouped.value) query.gruppe = "0";
			router.replace({ query });
		});
		const filtered = (0, vue_exports.computed)(() => !!(search.value.trim() || stageFilter.value || pageFilter.value));
		function resetFilters() {
			search.value = "";
			stageFilter.value = "";
			pageFilter.value = "";
		}
		const pageOptions = (0, vue_exports.computed)(() => {
			const present = new Set((data.value?.flags ?? []).map((f) => f.area));
			return FEATURE_PAGES.filter((p) => present.has(p)).map((p) => ({
				value: p,
				label: `${p} (${data.value.flags.filter((f) => f.area === p).length})`
			}));
		});
		const groups = (0, vue_exports.computed)(() => featureListView(data.value?.flags ?? [], {
			q: search.value,
			stage: stageFilter.value,
			page: pageFilter.value,
			sort: sort.value,
			group: grouped.value
		}));
		const shown = (0, vue_exports.computed)(() => groups.value.reduce((n, g) => n + g.rows.length, 0));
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
															if (_push) _push(`SCHALTER (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(filtered) ? `${(0, vue_exports.unref)(shown)} von ${(0, vue_exports.unref)(data).flags.length}` : (0, vue_exports.unref)(data).flags.length)})`);
															else return [(0, vue_exports.createTextVNode)("SCHALTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(filtered) ? `${(0, vue_exports.unref)(shown)} von ${(0, vue_exports.unref)(data).flags.length}` : (0, vue_exports.unref)(data).flags.length) + ")", 1)];
														}),
														_: 1
													}, _parent, _scopeId));
													_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>wirkt sofort, ohne Deploy</span>`);
												} else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SCHALTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(filtered) ? `${(0, vue_exports.unref)(shown)} von ${(0, vue_exports.unref)(data).flags.length}` : (0, vue_exports.unref)(data).flags.length) + ")", 1)]),
													_: 1
												}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "wirkt sofort, ohne Deploy")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<div class="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3" data-testid="flags-toolbar"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(search),
											"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
											size: "s",
											type: "search",
											class: "min-w-[200px] flex-1",
											placeholder: "Suchen: Name, Schlüssel, Beschreibung",
											"aria-label": "Schalter durchsuchen",
											"data-testid": "flags-search"
										}, null, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(stageFilter),
											"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(stageFilter) ? stageFilter.value = $event : null,
											as: "select",
											size: "s",
											"aria-label": "Nach Stufe filtern",
											"data-testid": "flags-stage"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push(`<!--[-->`);
													ssrRenderList((0, vue_exports.unref)(FEATURE_STAGE_FILTERS), (label, k) => {
														_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", k)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(label)}</option>`);
													});
													_push(`<!--]-->`);
												} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(FEATURE_STAGE_FILTERS), (label, k) => {
													return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
														key: k,
														value: k
													}, (0, vue_exports.toDisplayString)(label), 9, ["value"]);
												}), 128))];
											}),
											_: 1
										}, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(pageFilter),
											"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(pageFilter) ? pageFilter.value = $event : null,
											as: "select",
											size: "s",
											"aria-label": "Nach Seite filtern",
											"data-testid": "flags-page"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push(`<option value=""${_scopeId}> Jede Seite </option><!--[-->`);
													ssrRenderList((0, vue_exports.unref)(pageOptions), (o) => {
														_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", o.value)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(o.label)}</option>`);
													});
													_push(`<!--]-->`);
												} else return [(0, vue_exports.createVNode)("option", { value: "" }, " Jede Seite "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(pageOptions), (o) => {
													return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
														key: o.value,
														value: o.value
													}, (0, vue_exports.toDisplayString)(o.label), 9, ["value"]);
												}), 128))];
											}),
											_: 1
										}, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(sort),
											"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(sort) ? sort.value = $event : null,
											as: "select",
											size: "s",
											"aria-label": "Sortieren",
											"data-testid": "flags-sort"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push(`<!--[-->`);
													ssrRenderList((0, vue_exports.unref)(FEATURE_SORTS), (label, k) => {
														_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", k)}${_scopeId}> Sortieren: ${(0, server_renderer_exports.ssrInterpolate)(label)}</option>`);
													});
													_push(`<!--]-->`);
												} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(FEATURE_SORTS), (label, k) => {
													return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
														key: k,
														value: k
													}, " Sortieren: " + (0, vue_exports.toDisplayString)(label), 9, ["value"]);
												}), 128))];
											}),
											_: 1
										}, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(CheckLabel_default, {
											modelValue: (0, vue_exports.unref)(grouped),
											"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(grouped) ? grouped.value = $event : null,
											"data-testid": "flags-group"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Nach Seite gruppieren `);
												else return [(0, vue_exports.createTextVNode)(" Nach Seite gruppieren ")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`</div>`);
										if (!(0, vue_exports.unref)(groups).length) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted" data-testid="flags-empty"${_scopeId}> Kein Schalter passt zur Auswahl. <button type="button" class="cursor-pointer border-0 bg-transparent p-0 font-sans text-[14px] text-accent-text hover:underline"${_scopeId}> Filter zurücksetzen </button></p>`);
										else _push(`<!---->`);
										_push(`<!--[-->`);
										ssrRenderList((0, vue_exports.unref)(groups), (g) => {
											_push(`<section class="border-t border-line first-of-type:border-t-0"${(0, server_renderer_exports.ssrRenderAttr)("data-page", g.page ?? "")} data-testid="flag-group"${_scopeId}>`);
											if (g.page) _push(`<h3 class="m-0 flex items-baseline gap-2 border-b border-line bg-surface-200 px-5 py-2 font-mono text-[11px] font-medium tracking-[0.08em] text-ink-muted uppercase"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(g.page)} <span class="text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(g.rows.length)}</span></h3>`);
											else _push(`<!---->`);
											_push(`<!--[-->`);
											ssrRenderList(g.rows, (f) => {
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
												_push(`</div><div class="mt-0.5 text-[13px] leading-[1.45] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.description)}</div><div class="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12px] text-ink-dim"${_scopeId}>`);
												if (!g.page) _push(`<span${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.area)}</span>`);
												else _push(`<!---->`);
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
											_push(`<!--]--></section>`);
										});
										_push(`<!--]-->`);
									} else return [
										(0, vue_exports.createVNode)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SCHALTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(filtered) ? `${(0, vue_exports.unref)(shown)} von ${(0, vue_exports.unref)(data).flags.length}` : (0, vue_exports.unref)(data).flags.length) + ")", 1)]),
												_: 1
											}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "wirkt sofort, ohne Deploy")]),
											_: 1
										}),
										(0, vue_exports.createVNode)("div", {
											class: "flex flex-wrap items-center gap-2 border-b border-line px-5 py-3",
											"data-testid": "flags-toolbar"
										}, [
											(0, vue_exports.createVNode)(Input_default, {
												modelValue: (0, vue_exports.unref)(search),
												"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
												size: "s",
												type: "search",
												class: "min-w-[200px] flex-1",
												placeholder: "Suchen: Name, Schlüssel, Beschreibung",
												"aria-label": "Schalter durchsuchen",
												"data-testid": "flags-search"
											}, null, 8, ["modelValue", "onUpdate:modelValue"]),
											(0, vue_exports.createVNode)(Input_default, {
												modelValue: (0, vue_exports.unref)(stageFilter),
												"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(stageFilter) ? stageFilter.value = $event : null,
												as: "select",
												size: "s",
												"aria-label": "Nach Stufe filtern",
												"data-testid": "flags-stage"
											}, {
												default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(FEATURE_STAGE_FILTERS), (label, k) => {
													return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
														key: k,
														value: k
													}, (0, vue_exports.toDisplayString)(label), 9, ["value"]);
												}), 128))]),
												_: 1
											}, 8, ["modelValue", "onUpdate:modelValue"]),
											(0, vue_exports.createVNode)(Input_default, {
												modelValue: (0, vue_exports.unref)(pageFilter),
												"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(pageFilter) ? pageFilter.value = $event : null,
												as: "select",
												size: "s",
												"aria-label": "Nach Seite filtern",
												"data-testid": "flags-page"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " Jede Seite "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(pageOptions), (o) => {
													return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
														key: o.value,
														value: o.value
													}, (0, vue_exports.toDisplayString)(o.label), 9, ["value"]);
												}), 128))]),
												_: 1
											}, 8, ["modelValue", "onUpdate:modelValue"]),
											(0, vue_exports.createVNode)(Input_default, {
												modelValue: (0, vue_exports.unref)(sort),
												"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(sort) ? sort.value = $event : null,
												as: "select",
												size: "s",
												"aria-label": "Sortieren",
												"data-testid": "flags-sort"
											}, {
												default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(FEATURE_SORTS), (label, k) => {
													return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
														key: k,
														value: k
													}, " Sortieren: " + (0, vue_exports.toDisplayString)(label), 9, ["value"]);
												}), 128))]),
												_: 1
											}, 8, ["modelValue", "onUpdate:modelValue"]),
											(0, vue_exports.createVNode)(CheckLabel_default, {
												modelValue: (0, vue_exports.unref)(grouped),
												"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(grouped) ? grouped.value = $event : null,
												"data-testid": "flags-group"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nach Seite gruppieren ")]),
												_: 1
											}, 8, ["modelValue", "onUpdate:modelValue"])
										]),
										!(0, vue_exports.unref)(groups).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 0,
											class: "m-0 px-5 py-4 text-[14px] text-ink-muted",
											"data-testid": "flags-empty"
										}, [(0, vue_exports.createTextVNode)(" Kein Schalter passt zur Auswahl. "), (0, vue_exports.createVNode)("button", {
											type: "button",
											class: "cursor-pointer border-0 bg-transparent p-0 font-sans text-[14px] text-accent-text hover:underline",
											onClick: resetFilters
										}, " Filter zurücksetzen ")])) : (0, vue_exports.createCommentVNode)("", true),
										((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(groups), (g) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("section", {
												key: g.page ?? "alle",
												class: "border-t border-line first-of-type:border-t-0",
												"data-page": g.page ?? "",
												"data-testid": "flag-group"
											}, [g.page ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("h3", {
												key: 0,
												class: "m-0 flex items-baseline gap-2 border-b border-line bg-surface-200 px-5 py-2 font-mono text-[11px] font-medium tracking-[0.08em] text-ink-muted uppercase"
											}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(g.page) + " ", 1), (0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, (0, vue_exports.toDisplayString)(g.rows.length), 1)])) : (0, vue_exports.createCommentVNode)("", true), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(g.rows, (f) => {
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
														!g.page ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 0 }, (0, vue_exports.toDisplayString)(f.area), 1)) : (0, vue_exports.createCommentVNode)("", true),
														f.pr && (0, vue_exports.unref)(data).repoUrl ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", {
															key: 1,
															href: `${(0, vue_exports.unref)(data).repoUrl}/pull/${f.pr}`,
															target: "_blank",
															rel: "noopener",
															class: "text-ink-dim"
														}, "PR #" + (0, vue_exports.toDisplayString)(f.pr), 9, ["href"])) : (0, vue_exports.createCommentVNode)("", true),
														f.changedAt ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
															key: 2,
															title: (0, vue_exports.unref)(fmtWhen)(f.changedAt),
															"data-testid": "flag-since"
														}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[f.stage]) + " seit " + (0, vue_exports.toDisplayString)(when(f.changedAt)) + " · " + (0, vue_exports.toDisplayString)(f.changedBy), 9, ["title"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
															key: 3,
															"data-testid": "flag-since"
														}, "Standard aus dem Code (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[f.defaultStage]) + "), noch nie umgestellt", 1)),
														(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_TEXT)[f.stage]), 1),
														f.feedback.total ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(NuxtLink, {
															key: 4,
															to: "/entwickler/tickets",
															class: "text-accent-text",
															"data-testid": "flag-feedback"
														}, {
															default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(pl(f.feedback.total, "Rückmeldung", "Rückmeldungen")) + (0, vue_exports.toDisplayString)(f.feedback.open ? ` (${f.feedback.open} offen)` : ""), 1)]),
															_: 2
														}, 1024)) : (0, vue_exports.unref)(isBetaStage)(f.stage) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 5 }, "noch keine Rückmeldung")) : (0, vue_exports.createCommentVNode)("", true),
														f.cleanup ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
															key: 6,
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
											}), 128))], 8, ["data-page"]);
										}), 128))
									];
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
						default: (0, vue_exports.withCtx)(() => [
							(0, vue_exports.createVNode)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SCHALTER (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(filtered) ? `${(0, vue_exports.unref)(shown)} von ${(0, vue_exports.unref)(data).flags.length}` : (0, vue_exports.unref)(data).flags.length) + ")", 1)]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "wirkt sofort, ohne Deploy")]),
								_: 1
							}),
							(0, vue_exports.createVNode)("div", {
								class: "flex flex-wrap items-center gap-2 border-b border-line px-5 py-3",
								"data-testid": "flags-toolbar"
							}, [
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(search),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
									size: "s",
									type: "search",
									class: "min-w-[200px] flex-1",
									placeholder: "Suchen: Name, Schlüssel, Beschreibung",
									"aria-label": "Schalter durchsuchen",
									"data-testid": "flags-search"
								}, null, 8, ["modelValue", "onUpdate:modelValue"]),
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(stageFilter),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(stageFilter) ? stageFilter.value = $event : null,
									as: "select",
									size: "s",
									"aria-label": "Nach Stufe filtern",
									"data-testid": "flags-stage"
								}, {
									default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(FEATURE_STAGE_FILTERS), (label, k) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: k,
											value: k
										}, (0, vue_exports.toDisplayString)(label), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"]),
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(pageFilter),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(pageFilter) ? pageFilter.value = $event : null,
									as: "select",
									size: "s",
									"aria-label": "Nach Seite filtern",
									"data-testid": "flags-page"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " Jede Seite "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(pageOptions), (o) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: o.value,
											value: o.value
										}, (0, vue_exports.toDisplayString)(o.label), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"]),
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(sort),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(sort) ? sort.value = $event : null,
									as: "select",
									size: "s",
									"aria-label": "Sortieren",
									"data-testid": "flags-sort"
								}, {
									default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(FEATURE_SORTS), (label, k) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: k,
											value: k
										}, " Sortieren: " + (0, vue_exports.toDisplayString)(label), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"]),
								(0, vue_exports.createVNode)(CheckLabel_default, {
									modelValue: (0, vue_exports.unref)(grouped),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(grouped) ? grouped.value = $event : null,
									"data-testid": "flags-group"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nach Seite gruppieren ")]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"])
							]),
							!(0, vue_exports.unref)(groups).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 px-5 py-4 text-[14px] text-ink-muted",
								"data-testid": "flags-empty"
							}, [(0, vue_exports.createTextVNode)(" Kein Schalter passt zur Auswahl. "), (0, vue_exports.createVNode)("button", {
								type: "button",
								class: "cursor-pointer border-0 bg-transparent p-0 font-sans text-[14px] text-accent-text hover:underline",
								onClick: resetFilters
							}, " Filter zurücksetzen ")])) : (0, vue_exports.createCommentVNode)("", true),
							((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(groups), (g) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("section", {
									key: g.page ?? "alle",
									class: "border-t border-line first-of-type:border-t-0",
									"data-page": g.page ?? "",
									"data-testid": "flag-group"
								}, [g.page ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("h3", {
									key: 0,
									class: "m-0 flex items-baseline gap-2 border-b border-line bg-surface-200 px-5 py-2 font-mono text-[11px] font-medium tracking-[0.08em] text-ink-muted uppercase"
								}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(g.page) + " ", 1), (0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, (0, vue_exports.toDisplayString)(g.rows.length), 1)])) : (0, vue_exports.createCommentVNode)("", true), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(g.rows, (f) => {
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
											!g.page ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 0 }, (0, vue_exports.toDisplayString)(f.area), 1)) : (0, vue_exports.createCommentVNode)("", true),
											f.pr && (0, vue_exports.unref)(data).repoUrl ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", {
												key: 1,
												href: `${(0, vue_exports.unref)(data).repoUrl}/pull/${f.pr}`,
												target: "_blank",
												rel: "noopener",
												class: "text-ink-dim"
											}, "PR #" + (0, vue_exports.toDisplayString)(f.pr), 9, ["href"])) : (0, vue_exports.createCommentVNode)("", true),
											f.changedAt ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 2,
												title: (0, vue_exports.unref)(fmtWhen)(f.changedAt),
												"data-testid": "flag-since"
											}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[f.stage]) + " seit " + (0, vue_exports.toDisplayString)(when(f.changedAt)) + " · " + (0, vue_exports.toDisplayString)(f.changedBy), 9, ["title"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 3,
												"data-testid": "flag-since"
											}, "Standard aus dem Code (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_LABEL)[f.defaultStage]) + "), noch nie umgestellt", 1)),
											(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(FEATURE_STAGE_TEXT)[f.stage]), 1),
											f.feedback.total ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(NuxtLink, {
												key: 4,
												to: "/entwickler/tickets",
												class: "text-accent-text",
												"data-testid": "flag-feedback"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(pl(f.feedback.total, "Rückmeldung", "Rückmeldungen")) + (0, vue_exports.toDisplayString)(f.feedback.open ? ` (${f.feedback.open} offen)` : ""), 1)]),
												_: 2
											}, 1024)) : (0, vue_exports.unref)(isBetaStage)(f.stage) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 5 }, "noch keine Rückmeldung")) : (0, vue_exports.createCommentVNode)("", true),
											f.cleanup ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 6,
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
								}), 128))], 8, ["data-page"]);
							}), 128))
						]),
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
//# sourceMappingURL=schalter-mZG_gMWR.mjs.map

import { P as PortalPage_default } from './PortalPage-BZ_6bPDc.mjs';
import { v as vue_exports, u as useSeoMeta, c as useToast, s as server_renderer_exports, f as ssrRenderList, C as Chip_default, B as Button_default, r as renderList, a2 as deployWhen, $ as $fetch$1, N as NuxtLink, ag as fmtHours } from '../virtual/entry.mjs';
import { u as useFetch, G as Glyph_default, L as Label_default } from './Glyph-BlTatmFn.mjs';
import { C as Card_default, a as CardHead_default } from './Card-09W1wTL0.mjs';
import { N as Notice_default } from './Notice-ES9dLjRn.mjs';
import { S as Stats_default, a as Stat_default } from './Stat-B_v0dwn3.mjs';
import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-NO8QLTlM.mjs';
import { I as Input_default } from './Input-DgOifBhw.mjs';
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

// app/components/dev/RuleCompare.vue?vue&type=script&setup=true&lang.ts
var RuleCompare_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "RuleCompare",
	__ssrInlineRender: true,
	props: {
		comparison: {},
		role: {}
	},
	setup(__props) {
		const props = __props;
		const all = (0, vue_exports.ref)(false);
		const q = (0, vue_exports.ref)("");
		const rows = (0, vue_exports.computed)(() => {
			const needle = q.value.trim().toLowerCase();
			return props.comparison.rows.filter((r) => (all.value || r.changed) && (!needle || r.callsign.toLowerCase().includes(needle)));
		});
		const FIELD = {
			operation: "Einsatz",
			training: "Ausbildung",
			held: "zurückgeh."
		};
		const h = (n) => fmtHours(n);
		const diff = (x) => Math.abs(x.a - x.b) >= .005;
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col",
				"data-testid": "rule-compare"
			}, _attrs))}><div class="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3"><div class="inline-flex overflow-hidden rounded-xs border border-line-control" role="group" aria-label="Welche Personen"><!--[-->`);
			ssrRenderList([false, true], (opt) => {
				_push(`<button type="button" class="cursor-pointer border-0 border-l border-line-control bg-transparent px-2.75 py-1.75 text-[12px] font-semibold whitespace-nowrap text-ink-muted first:border-l-0 hover:text-ink aria-pressed:bg-surface-300 aria-pressed:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(all) === opt)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", opt ? "rule-compare-all" : "rule-compare-changed")}>${(0, server_renderer_exports.ssrInterpolate)(opt ? `Alle (${__props.comparison.members})` : `Abweichungen (${__props.comparison.changed})`)}</button>`);
			});
			_push(`<!--]--></div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: (0, vue_exports.unref)(q),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
				class: "w-[220px]",
				placeholder: "Callsign suchen …",
				"aria-label": "Callsign suchen"
			}, null, _parent));
			_push(`</div>`);
			if (!(0, vue_exports.unref)(rows).length) _push(`<p class="m-0 border-t border-line px-5 py-4 text-[13px] text-ink-muted" data-testid="rule-compare-empty">${(0, server_renderer_exports.ssrInterpolate)(__props.comparison.changed || (0, vue_exports.unref)(all) ? "Niemand gefunden." : `Keine Abweichung: Version ${__props.comparison.b} rechnet für alle ${__props.comparison.members} Mitglieder dasselbe.`)}</p>`);
			else {
				_push(`<div class="relative grid grid-cols-[minmax(0,1fr)] overflow-x-auto border-t border-line"><table class="w-full min-w-[860px] border-collapse text-[13px]"><thead><tr class="text-left font-mono text-[11px] tracking-[0.08em] text-ink-dim uppercase"><th class="px-5 py-2 font-normal" rowspan="2"> Person </th><th class="px-2 pt-2 font-normal" colspan="2"> Einsatzzeit </th><th class="px-2 pt-2 font-normal" colspan="2"> Ausbildungszeit </th><th class="px-2 pt-2 font-normal" colspan="2"> Beförderung </th><th class="px-5 py-2 font-normal" rowspan="2"> Abweichungen </th></tr><tr class="text-left font-mono text-[10px] tracking-[0.08em] text-ink-dim uppercase"><!--[-->`);
				ssrRenderList(3, (n) => {
					_push(`<!--[--><th class="px-2 pb-2 font-normal"> V${(0, server_renderer_exports.ssrInterpolate)(__props.comparison.a)} zählt </th><th class="px-2 pb-2 font-normal"> V${(0, server_renderer_exports.ssrInterpolate)(__props.comparison.b)} ${(0, server_renderer_exports.ssrInterpolate)(__props.role)}</th><!--]-->`);
				});
				_push(`<!--]--></tr></thead><tbody><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(rows), (r) => {
					_push(`<tr class="border-t border-line align-top"${(0, server_renderer_exports.ssrRenderAttr)("data-member", r.callsign)}${(0, server_renderer_exports.ssrRenderAttr)("data-changed", r.changed)} data-testid="rule-compare-row"><td class="px-5 py-2.5 whitespace-nowrap">`);
					_push(ssrRenderNuxtLink(NuxtLink, {
						to: `/portal/mitglieder/${r.id}`,
						class: "font-semibold text-ink"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(r.callsign)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.callsign), 1)];
						}),
						_: 2
					}, _parent));
					_push(`<span class="ml-1.5 text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(r.rank)}</span></td><td class="px-2 py-2.5 font-mono whitespace-nowrap text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)(h(r.operation.a))}</td><td class="${(0, server_renderer_exports.ssrRenderClass)([diff(r.operation) ? "text-warn-text" : "text-ink-dim", "px-2 py-2.5 font-mono whitespace-nowrap"])}">${(0, server_renderer_exports.ssrInterpolate)(h(r.operation.b))}</td><td class="px-2 py-2.5 font-mono whitespace-nowrap text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)(h(r.training.a))}</td><td class="${(0, server_renderer_exports.ssrRenderClass)([diff(r.training) ? "text-warn-text" : "text-ink-dim", "px-2 py-2.5 font-mono whitespace-nowrap"])}">${(0, server_renderer_exports.ssrInterpolate)(h(r.training.b))}</td><td class="px-2 py-2.5">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { size: "s" }, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(r.promotion.a)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.promotion.a), 1)];
						}),
						_: 2
					}, _parent));
					_push(`</td><td class="px-2 py-2.5">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						size: "s",
						variant: r.promotion.changed ? "reserve" : "dim",
						"data-testid": "rule-compare-promotion"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(r.promotion.b)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.promotion.b), 1)];
						}),
						_: 2
					}, _parent));
					_push(`</td><td class="px-5 py-2.5"><div class="flex flex-wrap gap-1.5"><!--[-->`);
					ssrRenderList(r.areas, (d, i) => {
						_push(`<span class="inline-flex items-center gap-1 rounded-xs border border-line-strong px-1.5 py-px text-[12px] text-ink-soft"${(0, server_renderer_exports.ssrRenderAttr)("title", `${d.name}, ${FIELD[d.field]}`)} data-testid="rule-compare-area"><span class="size-2 rounded-full" style="${(0, server_renderer_exports.ssrRenderStyle)({ background: d.color })}"></span> ${(0, server_renderer_exports.ssrInterpolate)(d.code)} ${(0, server_renderer_exports.ssrInterpolate)(FIELD[d.field])} ${(0, server_renderer_exports.ssrInterpolate)(h(d.a))} `);
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent));
						_push(` ${(0, server_renderer_exports.ssrInterpolate)(h(d.b))}</span>`);
					});
					_push(`<!--]--><!--[-->`);
					ssrRenderList(r.reqs, (d, i) => {
						_push(`<span class="inline-flex items-center gap-1 rounded-xs border border-line-strong px-1.5 py-px text-[12px] text-ink-soft" data-testid="rule-compare-req">${(0, server_renderer_exports.ssrInterpolate)(d.a)} `);
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent));
						_push(` ${(0, server_renderer_exports.ssrInterpolate)(d.b)}</span>`);
					});
					_push(`<!--]--><!--[-->`);
					ssrRenderList(r.careers.onlyB, (c) => {
						_push(`<span class="rounded-xs border border-line-strong px-1.5 py-px text-[12px] text-ink-soft">wechselbereit: ${(0, server_renderer_exports.ssrInterpolate)(c)}</span>`);
					});
					_push(`<!--]--><!--[-->`);
					ssrRenderList(r.careers.onlyA, (c) => {
						_push(`<span class="rounded-xs border border-line-strong px-1.5 py-px text-[12px] text-ink-dim line-through">wechselbereit: ${(0, server_renderer_exports.ssrInterpolate)(c)}</span>`);
					});
					_push(`<!--]--><!--[-->`);
					ssrRenderList(r.grants, (g) => {
						_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							key: `g${g}`,
							size: "s",
							variant: "pending",
							"data-testid": "rule-compare-grant"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Freigabe ${(0, server_renderer_exports.ssrInterpolate)(g)}`);
								else return [(0, vue_exports.createTextVNode)(" Freigabe " + (0, vue_exports.toDisplayString)(g), 1)];
							}),
							_: 2
						}, _parent));
					});
					_push(`<!--]--><!--[-->`);
					ssrRenderList(r.reports, (x) => {
						_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							key: `l${x}`,
							size: "s",
							variant: "pending",
							"data-testid": "rule-compare-report"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` LMS ${(0, server_renderer_exports.ssrInterpolate)(x)}`);
								else return [(0, vue_exports.createTextVNode)(" LMS " + (0, vue_exports.toDisplayString)(x), 1)];
							}),
							_: 2
						}, _parent));
					});
					_push(`<!--]-->`);
					if (!r.changed) _push(`<span class="text-[12px] text-ink-dim">gleich</span>`);
					else _push(`<!---->`);
					_push(`</div></td></tr>`);
				});
				_push(`<!--]--></tbody></table></div>`);
			}
			_push(`</div>`);
		};
	}
});
// app/components/dev/RuleCompare.vue
var _sfc_setup$2 = RuleCompare_vue_vue_type_script_setup_true_lang_default.setup;
RuleCompare_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/RuleCompare.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var RuleCompare_default = Object.assign(RuleCompare_vue_vue_type_script_setup_true_lang_default, { __name: "DevRuleCompare" });
// app/components/dev/RuleSwitchDialog.vue?vue&type=script&setup=true&lang.ts
var RuleSwitchDialog_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "RuleSwitchDialog",
	__ssrInlineRender: true,
	props: {
		title: {},
		from: {},
		to: {},
		comparison: {},
		busy: { type: Boolean }
	},
	emits: ["close", "confirm"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const preview = (0, vue_exports.computed)(() => props.comparison && props.comparison.b === props.to ? props.comparison : null);
		const promo = (0, vue_exports.computed)(() => preview.value?.rows.filter((r) => r.promotion.changed) ?? []);
		const grants = (0, vue_exports.computed)(() => preview.value?.rows.flatMap((r) => r.grants.map((g) => `${r.callsign}: ${g}`)) ?? []);
		const reports = (0, vue_exports.computed)(() => preview.value?.rows.flatMap((r) => r.reports.map((x) => `${r.callsign}: ${x}`)) ?? []);
		const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
		return (_ctx, _push, _parent, _attrs) => {
			(0, server_renderer_exports.ssrRenderTeleport)(_push, (_push) => {
				_push(`<div class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"><form class="flex w-[min(620px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5 text-left" role="dialog" aria-modal="true"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${__props.title}: auf Version ${__props.to} umschalten`)} data-testid="rule-switch-dialog"><div class="flex items-center justify-between gap-3"><h2 class="m-0 font-display text-[22px] font-bold uppercase"> Auf Version ${(0, server_renderer_exports.ssrInterpolate)(__props.to)} umschalten </h2>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "icon",
					variant: "ghost",
					"aria-label": "Schließen",
					disabled: __props.busy,
					onClick: ($event) => emit("close")
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent, _scopeId));
						else return [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })];
					}),
					_: 1
				}, _parent));
				_push(`</div><p class="m-0 text-[14px] text-ink-soft"><b class="text-ink">${(0, server_renderer_exports.ssrInterpolate)(__props.title)}</b>: Ab sofort zählt für alle Version ${(0, server_renderer_exports.ssrInterpolate)(__props.to)} statt ${(0, server_renderer_exports.ssrInterpolate)(__props.from)}. Version ${(0, server_renderer_exports.ssrInterpolate)(__props.from)} rechnet danach als Rückfall mit; zurückschalten geht jederzeit. Gespeicherte Daten ändern sich nicht. </p>`);
				if ((0, vue_exports.unref)(preview)) {
					_push(`<!--[--><p class="m-0 text-[14px] text-ink-soft" data-testid="rule-switch-summary">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(preview).changed ? `${pl((0, vue_exports.unref)(preview).changed, "Mitglied hat", "Mitglieder haben")} danach andere Zahlen (von ${(0, vue_exports.unref)(preview).members}).` : `Für alle ${(0, vue_exports.unref)(preview).members} Mitglieder bleiben die Zahlen gleich.`)}</p>`);
					if ((0, vue_exports.unref)(promo).length || (0, vue_exports.unref)(grants).length || (0, vue_exports.unref)(reports).length) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
						variant: "warn",
						title: "Sofort nach dem Umschalten",
						as: "div",
						"data-testid": "rule-switch-consequences"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<ul class="m-0 flex list-disc flex-col gap-1 pl-5"${_scopeId}>`);
								if ((0, vue_exports.unref)(promo).length) _push(`<li${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(pl((0, vue_exports.unref)(promo).length, "Beförderungsstand ändert", "Beförderungsstände ändern"))} sich: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(promo).map((r) => `${r.callsign} (${r.promotion.a} → ${r.promotion.b})`).join(", "))}</li>`);
								else _push(`<!---->`);
								if ((0, vue_exports.unref)(grants).length) _push(`<li${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(pl((0, vue_exports.unref)(grants).length, "Freigabe wird", "Freigaben werden"))} innerhalb einer Minute vergeben (Akteneintrag und Nachricht): ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(grants).join(", "))}</li>`);
								else _push(`<!---->`);
								if ((0, vue_exports.unref)(reports).length) _push(`<li${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(pl((0, vue_exports.unref)(reports).length, "Meldung geht", "Meldungen gehen"))} beim nächsten Lauf ans LMS: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(reports).join(", "))}</li>`);
								else _push(`<!---->`);
								_push(`</ul><span class="mt-2 block"${_scopeId}>Zurückschalten nimmt vergebene Freigaben und LMS-Meldungen nicht zurück, und ausgesprochene Beförderungen bleiben.</span>`);
							} else return [(0, vue_exports.createVNode)("ul", { class: "m-0 flex list-disc flex-col gap-1 pl-5" }, [
								(0, vue_exports.unref)(promo).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", { key: 0 }, (0, vue_exports.toDisplayString)(pl((0, vue_exports.unref)(promo).length, "Beförderungsstand ändert", "Beförderungsstände ändern")) + " sich: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(promo).map((r) => `${r.callsign} (${r.promotion.a} → ${r.promotion.b})`).join(", ")), 1)) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.unref)(grants).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", { key: 1 }, (0, vue_exports.toDisplayString)(pl((0, vue_exports.unref)(grants).length, "Freigabe wird", "Freigaben werden")) + " innerhalb einer Minute vergeben (Akteneintrag und Nachricht): " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(grants).join(", ")), 1)) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.unref)(reports).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", { key: 2 }, (0, vue_exports.toDisplayString)(pl((0, vue_exports.unref)(reports).length, "Meldung geht", "Meldungen gehen")) + " beim nächsten Lauf ans LMS: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(reports).join(", ")), 1)) : (0, vue_exports.createCommentVNode)("", true)
							]), (0, vue_exports.createVNode)("span", { class: "mt-2 block" }, "Zurückschalten nimmt vergebene Freigaben und LMS-Meldungen nicht zurück, und ausgesprochene Beförderungen bleiben.")];
						}),
						_: 1
					}, _parent));
					else _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
						variant: "plain",
						"data-testid": "rule-switch-consequences"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Keine einmaligen Folgen: Kein Beförderungsstand ändert sich, keine Freigabe und keine LMS-Meldung würde ausgelöst. `);
							else return [(0, vue_exports.createTextVNode)(" Keine einmaligen Folgen: Kein Beförderungsstand ändert sich, keine Freigabe und keine LMS-Meldung würde ausgelöst. ")];
						}),
						_: 1
					}, _parent));
					_push(`<!--]-->`);
				} else _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Für Version ${(0, server_renderer_exports.ssrInterpolate)(__props.to)} gibt es keine Vorschau (die Seite vergleicht nur mit Version ${(0, server_renderer_exports.ssrInterpolate)(__props.comparison?.b ?? "–")}). Einmalige Folgen wie Freigaben und LMS-Meldungen können sofort ausgelöst werden und bleiben auch nach dem Zurückschalten. `);
						else return [(0, vue_exports.createTextVNode)(" Für Version " + (0, vue_exports.toDisplayString)(__props.to) + " gibt es keine Vorschau (die Seite vergleicht nur mit Version " + (0, vue_exports.toDisplayString)(__props.comparison?.b ?? "–") + "). Einmalige Folgen wie Freigaben und LMS-Meldungen können sofort ausgelöst werden und bleiben auch nach dem Zurückschalten. ", 1)];
					}),
					_: 1
				}, _parent));
				_push(`<div class="flex justify-end gap-2">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					variant: "ghost",
					disabled: __props.busy,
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
					disabled: __props.busy,
					"data-testid": "rule-switch-confirm"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Version ${(0, server_renderer_exports.ssrInterpolate)(__props.to)} zählen lassen `);
						else return [(0, vue_exports.createTextVNode)(" Version " + (0, vue_exports.toDisplayString)(__props.to) + " zählen lassen ", 1)];
					}),
					_: 1
				}, _parent));
				_push(`</div></form></div>`);
			}, "body", false, _parent);
		};
	}
});
// app/components/dev/RuleSwitchDialog.vue
var _sfc_setup$1 = RuleSwitchDialog_vue_vue_type_script_setup_true_lang_default.setup;
RuleSwitchDialog_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/RuleSwitchDialog.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var RuleSwitchDialog_default = Object.assign(RuleSwitchDialog_vue_vue_type_script_setup_true_lang_default, { __name: "DevRuleSwitchDialog" });
// app/pages/entwickler/rechenregeln.vue?vue&type=script&setup=true&lang.ts
var rechenregeln_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "rechenregeln",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Rechenregeln · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const { data, error, refresh } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/dev/rules", "$krPttniJ8L")), __temp = await __temp, __restore(), __temp);
		const toast = useToast();
		const busy = (0, vue_exports.ref)(false);
		const target = (0, vue_exports.ref)(null);
		async function confirmSwitch() {
			const t = target.value;
			if (!t || busy.value) return;
			busy.value = true;
			try {
				await $fetch$1("/api/dev/rules", {
					method: "POST",
					body: {
						key: t.rule.key,
						version: t.version
					}
				});
				toast.add({
					title: `${t.rule.title}: Version ${t.version} zählt jetzt.`,
					color: "success"
				});
				target.value = null;
				await refresh();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				busy.value = false;
			}
		}
		const now = /* @__PURE__ */ new Date();
		const when = (iso) => deployWhen(iso, now);
		const MODE = {
			single: {
				chip: "EINE VERSION",
				variant: "muted"
			},
			shadow: {
				chip: "SCHATTEN",
				variant: "reserve"
			},
			switched: {
				chip: "UMGESCHALTET",
				variant: "ok"
			}
		};
		function versionChip(r, v) {
			if (v === r.state.active) return {
				text: "ZÄHLT",
				variant: "ok"
			};
			if (v === r.state.compare) return r.state.mode === "shadow" ? {
				text: "SCHATTEN",
				variant: "reserve"
			} : {
				text: "RÜCKFALL",
				variant: "muted"
			};
			return {
				text: "IM CODE",
				variant: "dim"
			};
		}
		const role = (r) => r.state.mode === "shadow" ? "Schatten" : "Rückfall";
		const docs = (0, vue_exports.computed)(() => data.value?.repoUrl ? `${data.value.repoUrl}/blob/main/docs/rechenregeln.md` : null);
		const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "Rechenregeln" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
						else if ((0, vue_exports.unref)(data)) {
							_push(`<div class="flex flex-col gap-5"${_scopeId}><p class="m-0 max-w-[820px] text-[14px] text-ink-soft"${_scopeId}> Rechenregeln gibt es in Versionen. Eine neue Version kommt per Deploy und rechnet zuerst <b class="text-ink"${_scopeId}>im Schatten</b> mit, ohne zu zählen. Umschalten wirkt sofort für alle und lässt sich jederzeit zurückdrehen; Stunden und Beförderungsstand werden immer aus den Rohdaten berechnet, gespeicherte Daten ändern sich dabei nicht. Einmalige Folgen (Freigaben, LMS-Meldungen) zeigt der Dialog vor dem Umschalten. `);
							if ((0, vue_exports.unref)(docs)) {
								_push(`<a${(0, server_renderer_exports.ssrRenderAttr)("href", (0, vue_exports.unref)(docs))} target="_blank" rel="noopener" class="text-accent-text"${_scopeId}>Anleitung `);
								_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "external" }, null, _parent, _scopeId));
								_push(`</a>`);
							} else _push(`<!---->`);
							_push(`</p><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(data).rules, (r) => {
								_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
									key: r.key,
									"data-rule": r.key,
									"data-mode": r.state.mode,
									"data-active": r.state.active,
									"data-testid": "rule-card"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) {
														_push(`<div class="flex flex-wrap items-center gap-2"${_scopeId}>`);
														_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
															default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
																if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(r.title.toUpperCase())}`);
																else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.title.toUpperCase()), 1)];
															}),
															_: 2
														}, _parent, _scopeId));
														_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
															size: "s",
															variant: MODE[r.state.mode].variant,
															"data-testid": "rule-mode"
														}, {
															default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
																if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(MODE[r.state.mode].chip)}`);
																else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(MODE[r.state.mode].chip), 1)];
															}),
															_: 2
														}, _parent, _scopeId));
														_push(`</div><span class="text-[12px] text-ink-dim" data-testid="rule-since"${_scopeId}> Version ${(0, server_renderer_exports.ssrInterpolate)(r.state.active)} zählt${(0, server_renderer_exports.ssrInterpolate)(r.state.since ? ` seit ${when(r.state.since)}${r.state.byName ? ` · ${r.state.byName}` : ""}` : " (Standard aus dem Code)")}</span>`);
													} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [(0, vue_exports.createVNode)(Label_default, null, {
														default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.title.toUpperCase()), 1)]),
														_: 2
													}, 1024), (0, vue_exports.createVNode)(Chip_default, {
														size: "s",
														variant: MODE[r.state.mode].variant,
														"data-testid": "rule-mode"
													}, {
														default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(MODE[r.state.mode].chip), 1)]),
														_: 2
													}, 1032, ["variant"])]), (0, vue_exports.createVNode)("span", {
														class: "text-[12px] text-ink-dim",
														"data-testid": "rule-since"
													}, " Version " + (0, vue_exports.toDisplayString)(r.state.active) + " zählt" + (0, vue_exports.toDisplayString)(r.state.since ? ` seit ${when(r.state.since)}${r.state.byName ? ` · ${r.state.byName}` : ""}` : " (Standard aus dem Code)"), 1)];
												}),
												_: 2
											}, _parent, _scopeId));
											_push(`<div class="flex flex-col gap-3 px-5 py-4"${_scopeId}><p class="m-0 max-w-[820px] text-[13px] leading-[1.45] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.description)}</p>`);
											if (r.state.missing) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
												variant: "warn",
												"data-testid": "rule-missing"
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Gespeichert ist Version ${(0, server_renderer_exports.ssrInterpolate)(r.state.missing)}, die es im Code nicht mehr gibt. Es zählt Version ${(0, server_renderer_exports.ssrInterpolate)(r.state.active)} (Standard aus dem Code). `);
													else return [(0, vue_exports.createTextVNode)(" Gespeichert ist Version " + (0, vue_exports.toDisplayString)(r.state.missing) + ", die es im Code nicht mehr gibt. Es zählt Version " + (0, vue_exports.toDisplayString)(r.state.active) + " (Standard aus dem Code). ", 1)];
												}),
												_: 2
											}, _parent, _scopeId));
											else _push(`<!---->`);
											if (r.state.cleanup) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
												variant: "warn",
												title: "Auflösen",
												"data-testid": "rule-cleanup"
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Version ${(0, server_renderer_exports.ssrInterpolate)(r.state.active)} zählt seit ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).cleanupDays)} Tagen ohne Zurückschalten. Version ${(0, server_renderer_exports.ssrInterpolate)(r.state.compare)} kann im Code ausgebaut werden: Version entfernen und <code${_scopeId}>stable</code> auf ${(0, server_renderer_exports.ssrInterpolate)(r.state.active)} setzen (Anleitung, Abschnitt „Auflösen“). `);
													else return [
														(0, vue_exports.createTextVNode)(" Version " + (0, vue_exports.toDisplayString)(r.state.active) + " zählt seit " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).cleanupDays) + " Tagen ohne Zurückschalten. Version " + (0, vue_exports.toDisplayString)(r.state.compare) + " kann im Code ausgebaut werden: Version entfernen und ", 1),
														(0, vue_exports.createVNode)("code", null, "stable"),
														(0, vue_exports.createTextVNode)(" auf " + (0, vue_exports.toDisplayString)(r.state.active) + " setzen (Anleitung, Abschnitt „Auflösen“). ", 1)
													];
												}),
												_: 2
											}, _parent, _scopeId));
											else _push(`<!---->`);
											if (r.state.mode === "single") _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
												variant: "plain",
												"data-testid": "rule-single"
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(` Nur eine Version im Code, es gibt nichts zu vergleichen. Sobald eine neue Version deployt ist, rechnet sie hier im Schatten mit. `);
													else return [(0, vue_exports.createTextVNode)(" Nur eine Version im Code, es gibt nichts zu vergleichen. Sobald eine neue Version deployt ist, rechnet sie hier im Schatten mit. ")];
												}),
												_: 2
											}, _parent, _scopeId));
											else _push(`<!---->`);
											_push(`<div class="flex flex-col"${_scopeId}><!--[-->`);
											ssrRenderList([...r.versions].reverse(), (v) => {
												_push(`<div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-line py-3 first:border-t-0 max-[800px]:grid-cols-[minmax(0,1fr)]"${(0, server_renderer_exports.ssrRenderAttr)("data-version", v.version)} data-testid="rule-version"${_scopeId}><div class="min-w-0"${_scopeId}><div class="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink"${_scopeId}> Version ${(0, server_renderer_exports.ssrInterpolate)(v.version)} · ${(0, server_renderer_exports.ssrInterpolate)(v.title)} `);
												_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
													size: "s",
													variant: versionChip(r, v.version).variant,
													"data-testid": "rule-version-chip"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(versionChip(r, v.version).text)}`);
														else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(versionChip(r, v.version).text), 1)];
													}),
													_: 2
												}, _parent, _scopeId));
												_push(`</div><div class="mt-0.5 text-[13px] leading-[1.45] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(v.description)} `);
												if (v.pr && (0, vue_exports.unref)(data).repoUrl) _push(`<a${(0, server_renderer_exports.ssrRenderAttr)("href", `${(0, vue_exports.unref)(data).repoUrl}/pull/${v.pr}`)} target="_blank" rel="noopener" class="text-ink-dim"${_scopeId}>PR #${(0, server_renderer_exports.ssrInterpolate)(v.pr)}</a>`);
												else _push(`<!---->`);
												_push(`</div></div>`);
												if (v.version !== r.state.active) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
													size: "s",
													variant: r.state.mode === "shadow" && v.version === r.state.compare ? "primary" : "secondary",
													disabled: (0, vue_exports.unref)(busy),
													"data-testid": "rule-switch",
													onClick: ($event) => target.value = {
														rule: r,
														version: v.version
													}
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(r.state.mode === "shadow" && v.version === r.state.compare ? `Version ${v.version} zählen lassen` : `Zurück auf Version ${v.version}`)}`);
														else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.state.mode === "shadow" && v.version === r.state.compare ? `Version ${v.version} zählen lassen` : `Zurück auf Version ${v.version}`), 1)];
													}),
													_: 2
												}, _parent, _scopeId));
												else _push(`<!---->`);
												_push(`</div>`);
											});
											_push(`<!--]--></div></div>`);
											if (r.comparison) {
												_push(`<!--[-->`);
												_push((0, server_renderer_exports.ssrRenderComponent)(Stats_default, {
													class: "mx-5 mb-4",
													min: "150px",
													"data-testid": "rule-stats"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) {
															_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
																label: "Mitglieder",
																value: r.comparison.members,
																sub: "aktiv, gerechnet"
															}, null, _parent, _scopeId));
															_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
																label: "Weichen ab",
																value: r.comparison.changed,
																sub: `V${r.comparison.b} gegen V${r.comparison.a}`
															}, null, _parent, _scopeId));
															_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
																label: "Beförderung",
																value: r.comparison.consequences.promotion,
																sub: "anderer Stand"
															}, null, _parent, _scopeId));
															_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
																label: "Freigaben",
																value: r.comparison.consequences.grants,
																sub: `beim Umschalten auf V${r.comparison.b}`
															}, null, _parent, _scopeId));
															_push((0, server_renderer_exports.ssrRenderComponent)(Stat_default, {
																label: "LMS-Meldungen",
																value: r.comparison.consequences.reports,
																sub: `beim Umschalten auf V${r.comparison.b}`
															}, null, _parent, _scopeId));
														} else return [
															(0, vue_exports.createVNode)(Stat_default, {
																label: "Mitglieder",
																value: r.comparison.members,
																sub: "aktiv, gerechnet"
															}, null, 8, ["value"]),
															(0, vue_exports.createVNode)(Stat_default, {
																label: "Weichen ab",
																value: r.comparison.changed,
																sub: `V${r.comparison.b} gegen V${r.comparison.a}`
															}, null, 8, ["value", "sub"]),
															(0, vue_exports.createVNode)(Stat_default, {
																label: "Beförderung",
																value: r.comparison.consequences.promotion,
																sub: "anderer Stand"
															}, null, 8, ["value"]),
															(0, vue_exports.createVNode)(Stat_default, {
																label: "Freigaben",
																value: r.comparison.consequences.grants,
																sub: `beim Umschalten auf V${r.comparison.b}`
															}, null, 8, ["value", "sub"]),
															(0, vue_exports.createVNode)(Stat_default, {
																label: "LMS-Meldungen",
																value: r.comparison.consequences.reports,
																sub: `beim Umschalten auf V${r.comparison.b}`
															}, null, 8, ["value", "sub"])
														];
													}),
													_: 2
												}, _parent, _scopeId));
												_push((0, server_renderer_exports.ssrRenderComponent)(RuleCompare_default, {
													comparison: r.comparison,
													role: role(r)
												}, null, _parent, _scopeId));
												_push(`<!--]-->`);
											} else _push(`<!---->`);
										} else return [
											(0, vue_exports.createVNode)(CardHead_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.title.toUpperCase()), 1)]),
													_: 2
												}, 1024), (0, vue_exports.createVNode)(Chip_default, {
													size: "s",
													variant: MODE[r.state.mode].variant,
													"data-testid": "rule-mode"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(MODE[r.state.mode].chip), 1)]),
													_: 2
												}, 1032, ["variant"])]), (0, vue_exports.createVNode)("span", {
													class: "text-[12px] text-ink-dim",
													"data-testid": "rule-since"
												}, " Version " + (0, vue_exports.toDisplayString)(r.state.active) + " zählt" + (0, vue_exports.toDisplayString)(r.state.since ? ` seit ${when(r.state.since)}${r.state.byName ? ` · ${r.state.byName}` : ""}` : " (Standard aus dem Code)"), 1)]),
												_: 2
											}, 1024),
											(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4" }, [
												(0, vue_exports.createVNode)("p", { class: "m-0 max-w-[820px] text-[13px] leading-[1.45] text-ink-muted" }, (0, vue_exports.toDisplayString)(r.description), 1),
												r.state.missing ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
													key: 0,
													variant: "warn",
													"data-testid": "rule-missing"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Gespeichert ist Version " + (0, vue_exports.toDisplayString)(r.state.missing) + ", die es im Code nicht mehr gibt. Es zählt Version " + (0, vue_exports.toDisplayString)(r.state.active) + " (Standard aus dem Code). ", 1)]),
													_: 2
												}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
												r.state.cleanup ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
													key: 1,
													variant: "warn",
													title: "Auflösen",
													"data-testid": "rule-cleanup"
												}, {
													default: (0, vue_exports.withCtx)(() => [
														(0, vue_exports.createTextVNode)(" Version " + (0, vue_exports.toDisplayString)(r.state.active) + " zählt seit " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).cleanupDays) + " Tagen ohne Zurückschalten. Version " + (0, vue_exports.toDisplayString)(r.state.compare) + " kann im Code ausgebaut werden: Version entfernen und ", 1),
														(0, vue_exports.createVNode)("code", null, "stable"),
														(0, vue_exports.createTextVNode)(" auf " + (0, vue_exports.toDisplayString)(r.state.active) + " setzen (Anleitung, Abschnitt „Auflösen“). ", 1)
													]),
													_: 2
												}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
												r.state.mode === "single" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
													key: 2,
													variant: "plain",
													"data-testid": "rule-single"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nur eine Version im Code, es gibt nichts zu vergleichen. Sobald eine neue Version deployt ist, rechnet sie hier im Schatten mit. ")]),
													_: 1
												})) : (0, vue_exports.createCommentVNode)("", true),
												(0, vue_exports.createVNode)("div", { class: "flex flex-col" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList([...r.versions].reverse(), (v) => {
													return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
														key: v.version,
														class: "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-line py-3 first:border-t-0 max-[800px]:grid-cols-[minmax(0,1fr)]",
														"data-version": v.version,
														"data-testid": "rule-version"
													}, [(0, vue_exports.createVNode)("div", { class: "min-w-0" }, [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink" }, [(0, vue_exports.createTextVNode)(" Version " + (0, vue_exports.toDisplayString)(v.version) + " · " + (0, vue_exports.toDisplayString)(v.title) + " ", 1), (0, vue_exports.createVNode)(Chip_default, {
														size: "s",
														variant: versionChip(r, v.version).variant,
														"data-testid": "rule-version-chip"
													}, {
														default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(versionChip(r, v.version).text), 1)]),
														_: 2
													}, 1032, ["variant"])]), (0, vue_exports.createVNode)("div", { class: "mt-0.5 text-[13px] leading-[1.45] text-ink-muted" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(v.description) + " ", 1), v.pr && (0, vue_exports.unref)(data).repoUrl ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", {
														key: 0,
														href: `${(0, vue_exports.unref)(data).repoUrl}/pull/${v.pr}`,
														target: "_blank",
														rel: "noopener",
														class: "text-ink-dim"
													}, "PR #" + (0, vue_exports.toDisplayString)(v.pr), 9, ["href"])) : (0, vue_exports.createCommentVNode)("", true)])]), v.version !== r.state.active ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
														key: 0,
														size: "s",
														variant: r.state.mode === "shadow" && v.version === r.state.compare ? "primary" : "secondary",
														disabled: (0, vue_exports.unref)(busy),
														"data-testid": "rule-switch",
														onClick: ($event) => target.value = {
															rule: r,
															version: v.version
														}
													}, {
														default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.state.mode === "shadow" && v.version === r.state.compare ? `Version ${v.version} zählen lassen` : `Zurück auf Version ${v.version}`), 1)]),
														_: 2
													}, 1032, [
														"variant",
														"disabled",
														"onClick"
													])) : (0, vue_exports.createCommentVNode)("", true)], 8, ["data-version"]);
												}), 128))])
											]),
											r.comparison ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)(Stats_default, {
												class: "mx-5 mb-4",
												min: "150px",
												"data-testid": "rule-stats"
											}, {
												default: (0, vue_exports.withCtx)(() => [
													(0, vue_exports.createVNode)(Stat_default, {
														label: "Mitglieder",
														value: r.comparison.members,
														sub: "aktiv, gerechnet"
													}, null, 8, ["value"]),
													(0, vue_exports.createVNode)(Stat_default, {
														label: "Weichen ab",
														value: r.comparison.changed,
														sub: `V${r.comparison.b} gegen V${r.comparison.a}`
													}, null, 8, ["value", "sub"]),
													(0, vue_exports.createVNode)(Stat_default, {
														label: "Beförderung",
														value: r.comparison.consequences.promotion,
														sub: "anderer Stand"
													}, null, 8, ["value"]),
													(0, vue_exports.createVNode)(Stat_default, {
														label: "Freigaben",
														value: r.comparison.consequences.grants,
														sub: `beim Umschalten auf V${r.comparison.b}`
													}, null, 8, ["value", "sub"]),
													(0, vue_exports.createVNode)(Stat_default, {
														label: "LMS-Meldungen",
														value: r.comparison.consequences.reports,
														sub: `beim Umschalten auf V${r.comparison.b}`
													}, null, 8, ["value", "sub"])
												]),
												_: 2
											}, 1024), (0, vue_exports.createVNode)(RuleCompare_default, {
												comparison: r.comparison,
												role: role(r)
											}, null, 8, ["comparison", "role"])], 64)) : (0, vue_exports.createCommentVNode)("", true)
										];
									}),
									_: 2
								}, _parent, _scopeId));
							});
							_push(`<!--]-->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "rule-history" }, {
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
										if (!(0, vue_exports.unref)(data).history.length) _push(`<p class="m-0 px-5 py-4 text-[13px] text-ink-muted"${_scopeId}> Noch nie umgeschaltet. </p>`);
										else {
											_push(`<ul class="m-0 flex list-none flex-col p-0"${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(data).history, (h, i) => {
												_push(`<li class="flex items-baseline gap-3 border-t border-line px-5 py-2 text-[13px] text-ink-soft first:border-t-0" data-testid="rule-history-entry"${_scopeId}><time class="w-[86px] shrink-0 font-mono text-[11px] text-ink-dim"${(0, server_renderer_exports.ssrRenderAttr)("datetime", h.at)}${(0, server_renderer_exports.ssrRenderAttr)("title", (0, vue_exports.unref)(fmtWhen)(h.at))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(when(h.at))}</time><span class="min-w-0"${_scopeId}><b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(h.by)}</b>: ${(0, server_renderer_exports.ssrInterpolate)(h.title)} Version ${(0, server_renderer_exports.ssrInterpolate)(h.from)} `);
												_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
												_push(` ${(0, server_renderer_exports.ssrInterpolate)(h.to)}</span></li>`);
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
									}, " Noch nie umgeschaltet. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
										key: 1,
										class: "m-0 flex list-none flex-col p-0"
									}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).history, (h, i) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
											key: i,
											class: "flex items-baseline gap-3 border-t border-line px-5 py-2 text-[13px] text-ink-soft first:border-t-0",
											"data-testid": "rule-history-entry"
										}, [(0, vue_exports.createVNode)("time", {
											class: "w-[86px] shrink-0 font-mono text-[11px] text-ink-dim",
											datetime: h.at,
											title: (0, vue_exports.unref)(fmtWhen)(h.at)
										}, (0, vue_exports.toDisplayString)(when(h.at)), 9, ["datetime", "title"]), (0, vue_exports.createVNode)("span", { class: "min-w-0" }, [
											(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)(h.by), 1),
											(0, vue_exports.createTextVNode)(": " + (0, vue_exports.toDisplayString)(h.title) + " Version " + (0, vue_exports.toDisplayString)(h.from) + " ", 1),
											(0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" }),
											(0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(h.to), 1)
										])]);
									}), 128))]))];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<p class="m-0 text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(pl((0, vue_exports.unref)(data).rules.length, "Rechenregel", "Rechenregeln"))} · Vergleich frisch gerechnet bei jedem Öffnen. </p></div>`);
						} else _push(`<!---->`);
						if ((0, vue_exports.unref)(target)) _push((0, server_renderer_exports.ssrRenderComponent)(RuleSwitchDialog_default, {
							title: (0, vue_exports.unref)(target).rule.title,
							from: (0, vue_exports.unref)(target).rule.state.active,
							to: (0, vue_exports.unref)(target).version,
							comparison: (0, vue_exports.unref)(target).rule.comparison,
							busy: (0, vue_exports.unref)(busy),
							onClose: ($event) => target.value = null,
							onConfirm: confirmSwitch
						}, null, _parent, _scopeId));
						else _push(`<!---->`);
					} else return [(0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message), 1)) : (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-5"
					}, [
						(0, vue_exports.createVNode)("p", { class: "m-0 max-w-[820px] text-[14px] text-ink-soft" }, [
							(0, vue_exports.createTextVNode)(" Rechenregeln gibt es in Versionen. Eine neue Version kommt per Deploy und rechnet zuerst "),
							(0, vue_exports.createVNode)("b", { class: "text-ink" }, "im Schatten"),
							(0, vue_exports.createTextVNode)(" mit, ohne zu zählen. Umschalten wirkt sofort für alle und lässt sich jederzeit zurückdrehen; Stunden und Beförderungsstand werden immer aus den Rohdaten berechnet, gespeicherte Daten ändern sich dabei nicht. Einmalige Folgen (Freigaben, LMS-Meldungen) zeigt der Dialog vor dem Umschalten. "),
							(0, vue_exports.unref)(docs) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", {
								key: 0,
								href: (0, vue_exports.unref)(docs),
								target: "_blank",
								rel: "noopener",
								class: "text-accent-text"
							}, [(0, vue_exports.createTextVNode)("Anleitung "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })], 8, ["href"])) : (0, vue_exports.createCommentVNode)("", true)
						]),
						((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).rules, (r) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Card_default, {
								key: r.key,
								"data-rule": r.key,
								"data-mode": r.state.mode,
								"data-active": r.state.active,
								"data-testid": "rule-card"
							}, {
								default: (0, vue_exports.withCtx)(() => [
									(0, vue_exports.createVNode)(CardHead_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.title.toUpperCase()), 1)]),
											_: 2
										}, 1024), (0, vue_exports.createVNode)(Chip_default, {
											size: "s",
											variant: MODE[r.state.mode].variant,
											"data-testid": "rule-mode"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(MODE[r.state.mode].chip), 1)]),
											_: 2
										}, 1032, ["variant"])]), (0, vue_exports.createVNode)("span", {
											class: "text-[12px] text-ink-dim",
											"data-testid": "rule-since"
										}, " Version " + (0, vue_exports.toDisplayString)(r.state.active) + " zählt" + (0, vue_exports.toDisplayString)(r.state.since ? ` seit ${when(r.state.since)}${r.state.byName ? ` · ${r.state.byName}` : ""}` : " (Standard aus dem Code)"), 1)]),
										_: 2
									}, 1024),
									(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4" }, [
										(0, vue_exports.createVNode)("p", { class: "m-0 max-w-[820px] text-[13px] leading-[1.45] text-ink-muted" }, (0, vue_exports.toDisplayString)(r.description), 1),
										r.state.missing ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
											key: 0,
											variant: "warn",
											"data-testid": "rule-missing"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Gespeichert ist Version " + (0, vue_exports.toDisplayString)(r.state.missing) + ", die es im Code nicht mehr gibt. Es zählt Version " + (0, vue_exports.toDisplayString)(r.state.active) + " (Standard aus dem Code). ", 1)]),
											_: 2
										}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
										r.state.cleanup ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
											key: 1,
											variant: "warn",
											title: "Auflösen",
											"data-testid": "rule-cleanup"
										}, {
											default: (0, vue_exports.withCtx)(() => [
												(0, vue_exports.createTextVNode)(" Version " + (0, vue_exports.toDisplayString)(r.state.active) + " zählt seit " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).cleanupDays) + " Tagen ohne Zurückschalten. Version " + (0, vue_exports.toDisplayString)(r.state.compare) + " kann im Code ausgebaut werden: Version entfernen und ", 1),
												(0, vue_exports.createVNode)("code", null, "stable"),
												(0, vue_exports.createTextVNode)(" auf " + (0, vue_exports.toDisplayString)(r.state.active) + " setzen (Anleitung, Abschnitt „Auflösen“). ", 1)
											]),
											_: 2
										}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
										r.state.mode === "single" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
											key: 2,
											variant: "plain",
											"data-testid": "rule-single"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nur eine Version im Code, es gibt nichts zu vergleichen. Sobald eine neue Version deployt ist, rechnet sie hier im Schatten mit. ")]),
											_: 1
										})) : (0, vue_exports.createCommentVNode)("", true),
										(0, vue_exports.createVNode)("div", { class: "flex flex-col" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList([...r.versions].reverse(), (v) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
												key: v.version,
												class: "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-line py-3 first:border-t-0 max-[800px]:grid-cols-[minmax(0,1fr)]",
												"data-version": v.version,
												"data-testid": "rule-version"
											}, [(0, vue_exports.createVNode)("div", { class: "min-w-0" }, [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink" }, [(0, vue_exports.createTextVNode)(" Version " + (0, vue_exports.toDisplayString)(v.version) + " · " + (0, vue_exports.toDisplayString)(v.title) + " ", 1), (0, vue_exports.createVNode)(Chip_default, {
												size: "s",
												variant: versionChip(r, v.version).variant,
												"data-testid": "rule-version-chip"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(versionChip(r, v.version).text), 1)]),
												_: 2
											}, 1032, ["variant"])]), (0, vue_exports.createVNode)("div", { class: "mt-0.5 text-[13px] leading-[1.45] text-ink-muted" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(v.description) + " ", 1), v.pr && (0, vue_exports.unref)(data).repoUrl ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", {
												key: 0,
												href: `${(0, vue_exports.unref)(data).repoUrl}/pull/${v.pr}`,
												target: "_blank",
												rel: "noopener",
												class: "text-ink-dim"
											}, "PR #" + (0, vue_exports.toDisplayString)(v.pr), 9, ["href"])) : (0, vue_exports.createCommentVNode)("", true)])]), v.version !== r.state.active ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
												key: 0,
												size: "s",
												variant: r.state.mode === "shadow" && v.version === r.state.compare ? "primary" : "secondary",
												disabled: (0, vue_exports.unref)(busy),
												"data-testid": "rule-switch",
												onClick: ($event) => target.value = {
													rule: r,
													version: v.version
												}
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(r.state.mode === "shadow" && v.version === r.state.compare ? `Version ${v.version} zählen lassen` : `Zurück auf Version ${v.version}`), 1)]),
												_: 2
											}, 1032, [
												"variant",
												"disabled",
												"onClick"
											])) : (0, vue_exports.createCommentVNode)("", true)], 8, ["data-version"]);
										}), 128))])
									]),
									r.comparison ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)(Stats_default, {
										class: "mx-5 mb-4",
										min: "150px",
										"data-testid": "rule-stats"
									}, {
										default: (0, vue_exports.withCtx)(() => [
											(0, vue_exports.createVNode)(Stat_default, {
												label: "Mitglieder",
												value: r.comparison.members,
												sub: "aktiv, gerechnet"
											}, null, 8, ["value"]),
											(0, vue_exports.createVNode)(Stat_default, {
												label: "Weichen ab",
												value: r.comparison.changed,
												sub: `V${r.comparison.b} gegen V${r.comparison.a}`
											}, null, 8, ["value", "sub"]),
											(0, vue_exports.createVNode)(Stat_default, {
												label: "Beförderung",
												value: r.comparison.consequences.promotion,
												sub: "anderer Stand"
											}, null, 8, ["value"]),
											(0, vue_exports.createVNode)(Stat_default, {
												label: "Freigaben",
												value: r.comparison.consequences.grants,
												sub: `beim Umschalten auf V${r.comparison.b}`
											}, null, 8, ["value", "sub"]),
											(0, vue_exports.createVNode)(Stat_default, {
												label: "LMS-Meldungen",
												value: r.comparison.consequences.reports,
												sub: `beim Umschalten auf V${r.comparison.b}`
											}, null, 8, ["value", "sub"])
										]),
										_: 2
									}, 1024), (0, vue_exports.createVNode)(RuleCompare_default, {
										comparison: r.comparison,
										role: role(r)
									}, null, 8, ["comparison", "role"])], 64)) : (0, vue_exports.createCommentVNode)("", true)
								]),
								_: 2
							}, 1032, [
								"data-rule",
								"data-mode",
								"data-active"
							]);
						}), 128)),
						(0, vue_exports.createVNode)(Card_default, { "data-testid": "rule-history" }, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VERLAUF")]),
									_: 1
								})]),
								_: 1
							}), !(0, vue_exports.unref)(data).history.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 px-5 py-4 text-[13px] text-ink-muted"
							}, " Noch nie umgeschaltet. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
								key: 1,
								class: "m-0 flex list-none flex-col p-0"
							}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).history, (h, i) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
									key: i,
									class: "flex items-baseline gap-3 border-t border-line px-5 py-2 text-[13px] text-ink-soft first:border-t-0",
									"data-testid": "rule-history-entry"
								}, [(0, vue_exports.createVNode)("time", {
									class: "w-[86px] shrink-0 font-mono text-[11px] text-ink-dim",
									datetime: h.at,
									title: (0, vue_exports.unref)(fmtWhen)(h.at)
								}, (0, vue_exports.toDisplayString)(when(h.at)), 9, ["datetime", "title"]), (0, vue_exports.createVNode)("span", { class: "min-w-0" }, [
									(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)(h.by), 1),
									(0, vue_exports.createTextVNode)(": " + (0, vue_exports.toDisplayString)(h.title) + " Version " + (0, vue_exports.toDisplayString)(h.from) + " ", 1),
									(0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" }),
									(0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(h.to), 1)
								])]);
							}), 128))]))]),
							_: 1
						}),
						(0, vue_exports.createVNode)("p", { class: "m-0 text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)(pl((0, vue_exports.unref)(data).rules.length, "Rechenregel", "Rechenregeln")) + " · Vergleich frisch gerechnet bei jedem Öffnen. ", 1)
					])) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.unref)(target) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(RuleSwitchDialog_default, {
						key: 2,
						title: (0, vue_exports.unref)(target).rule.title,
						from: (0, vue_exports.unref)(target).rule.state.active,
						to: (0, vue_exports.unref)(target).version,
						comparison: (0, vue_exports.unref)(target).rule.comparison,
						busy: (0, vue_exports.unref)(busy),
						onClose: ($event) => target.value = null,
						onConfirm: confirmSwitch
					}, null, 8, [
						"title",
						"from",
						"to",
						"comparison",
						"busy",
						"onClose"
					])) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/rechenregeln.vue
var _sfc_setup = rechenregeln_vue_vue_type_script_setup_true_lang_default.setup;
rechenregeln_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/rechenregeln.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var rechenregeln_default = rechenregeln_vue_vue_type_script_setup_true_lang_default;

export { rechenregeln_default as default };
//# sourceMappingURL=rechenregeln-BqOjAyws.mjs.map

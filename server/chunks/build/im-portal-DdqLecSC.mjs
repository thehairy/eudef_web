import { P as PortalPage_default } from './PortalPage-CAyjgVSO.mjs';
import { e as ADMIN_AREAS, A as ADMIN_GROUPS } from './useNotifications-LIJBtyXb.mjs';
import { v as vue_exports, u as useSeoMeta, c as useToast, s as server_renderer_exports, f as ssrRenderList, C as Chip_default, B as Button_default, r as renderList, $ as $fetch$1, N as NuxtLink } from '../virtual/entry.mjs';
import { u as useFetch, L as Label_default, G as Glyph_default } from './Label-DPJgve_-.mjs';
import { C as Card_default } from './Card-et5gkEb7.mjs';
import { I as Input_default } from './Input-_IgyprrZ.mjs';
import { a as apiError, b as fmtSlotTime, f as fmtWhen, d as fmtAgo } from './format-D9GGgBv1.mjs';
import { C as Check_default } from './Check-BPDZPWPJ.mjs';
import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-Bman5bA9.mjs';
import { P as PRESENCE_DEVICE_LABEL, p as presenceMissionId, D as DEV_NAV, a as PORTAL_NAV, b as PRESENCE_LABEL } from './navigation-ClCqCv_o.mjs';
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

// app/components/PresenceDot.vue?vue&type=script&setup=true&lang.ts
var PresenceDot_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PresenceDot",
	__ssrInlineRender: true,
	props: {
		state: {},
		lastSeenAt: {},
		idleSince: {}
	},
	setup(__props) {
		const props = __props;
		const text = (0, vue_exports.computed)(() => {
			if (props.state === "idle") return props.idleSince ? `Abwesend · keine Eingabe seit ${fmtAgo(props.idleSince).replace(/^vor /, "")}` : "Abwesend";
			if (props.state === "offline") return props.lastSeenAt ? `Offline · zuletzt im Portal ${fmtAgo(props.lastSeenAt)}` : "Offline · noch nie im Portal";
			return PRESENCE_LABEL.online;
		});
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<span${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				role: "img",
				"aria-label": (0, vue_exports.unref)(text),
				title: (0, vue_exports.unref)(text),
				"data-presence": __props.state,
				class: ["inline-block size-2.5 shrink-0 rounded-full", {
					"bg-ok-text shadow-[0_0_0_3px_rgba(127,209,174,0.16)]": __props.state === "online",
					"bg-warn-text shadow-[0_0_0_3px_rgba(217,119,6,0.16)]": __props.state === "idle",
					"border-[1.5px] border-ink-dim bg-transparent": __props.state === "offline"
				}]
			}, _attrs))}></span>`);
		};
	}
});
// app/components/PresenceDot.vue
var _sfc_setup$5 = PresenceDot_vue_vue_type_script_setup_true_lang_default.setup;
PresenceDot_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/PresenceDot.vue");
	return _sfc_setup$5 ? _sfc_setup$5(props, ctx) : void 0;
};
var PresenceDot_default = Object.assign(PresenceDot_vue_vue_type_script_setup_true_lang_default, { __name: "PresenceDot" });
// app/components/dev/PresencePlace.vue?vue&type=script&setup=true&lang.ts
var PresencePlace_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PresencePlace",
	__ssrInlineRender: true,
	props: {
		crumbs: {},
		short: { type: Boolean }
	},
	setup(__props) {
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<span${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "inline-flex flex-wrap items-center gap-1 text-ink" }, _attrs))}><!--[-->`);
			ssrRenderList(__props.crumbs, (c, i) => {
				_push(`<!--[-->`);
				if (i) _push(`<span class="text-[11px] text-ink-dim">›</span>`);
				else _push(`<!---->`);
				_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)(c.priv ? "italic text-ink-muted" : "")}"${(0, server_renderer_exports.ssrRenderAttr)("title", c.priv ? "Wessen Akte jemand ansieht, erfasst das Portal nicht." : void 0)}>`);
				if (c.no && !__props.short) _push(`<span class="mr-1 font-mono text-[10.5px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(c.no)}</span>`);
				else _push(`<!---->`);
				_push(`${(0, server_renderer_exports.ssrInterpolate)(c.label)}</span><!--]-->`);
			});
			_push(`<!--]--></span>`);
		};
	}
});
// app/components/dev/PresencePlace.vue
var _sfc_setup$4 = PresencePlace_vue_vue_type_script_setup_true_lang_default.setup;
PresencePlace_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/PresencePlace.vue");
	return _sfc_setup$4 ? _sfc_setup$4(props, ctx) : void 0;
};
var PresencePlace_default = Object.assign(PresencePlace_vue_vue_type_script_setup_true_lang_default, { __name: "DevPresencePlace" });
// app/components/dev/PresenceBadges.vue?vue&type=script&setup=true&lang.ts
var PresenceBadges_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PresenceBadges",
	__ssrInlineRender: true,
	props: {
		p: {},
		me: {}
	},
	setup(__props) {
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-wrap gap-1" }, _attrs))}>`);
			if (__props.p.superuser) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
				size: "s",
				variant: "pending",
				title: "Superuser"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` SU `);
					else return [(0, vue_exports.createTextVNode)(" SU ")];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (__props.p.id === __props.me) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { size: "s" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Du `);
					else return [(0, vue_exports.createTextVNode)(" Du ")];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (__props.p.viewAs) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
				size: "s",
				variant: "reserve",
				title: "08 Als Mitglied ansehen läuft"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Als ${(0, server_renderer_exports.ssrInterpolate)(__props.p.viewAs)}`);
					else return [(0, vue_exports.createTextVNode)(" Als " + (0, vue_exports.toDisplayString)(__props.p.viewAs), 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (__props.p.typing && __props.p.state !== "offline") _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
				size: "s",
				variant: "ok",
				title: "Fokus in einem Eingabefeld, kürzlich getippt",
				"data-testid": "presence-typing"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "pencil" }, null, _parent, _scopeId));
						_push(` Tippt `);
					} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "pencil" }), (0, vue_exports.createTextVNode)(" Tippt ")];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (__props.p.old && __props.p.state !== "offline") _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
				size: "s",
				variant: "reserve",
				title: "Lädt das Portal noch mit dem alten Stand",
				"data-testid": "presence-old-chip"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Alter Stand${(0, server_renderer_exports.ssrInterpolate)(__props.p.nudged ? " · aufgefordert" : "")}`);
					else return [(0, vue_exports.createTextVNode)(" Alter Stand" + (0, vue_exports.toDisplayString)(__props.p.nudged ? " · aufgefordert" : ""), 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (__props.p.errors) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
				size: "s",
				variant: "danger",
				title: "Abstürze, die ein Tab dieser Person gemeldet hat"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.p.errors)} Fehler `);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.p.errors) + " Fehler ", 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (__props.p.tabs > 1) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
				size: "s",
				title: "Offene Portal-Tabs"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.p.tabs)} Tabs `);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.p.tabs) + " Tabs ", 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/dev/PresenceBadges.vue
var _sfc_setup$3 = PresenceBadges_vue_vue_type_script_setup_true_lang_default.setup;
PresenceBadges_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/PresenceBadges.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
var PresenceBadges_default = Object.assign(PresenceBadges_vue_vue_type_script_setup_true_lang_default, { __name: "DevPresenceBadges" });
// app/components/dev/PresenceChart.vue?vue&type=script&setup=true&lang.ts
var H = 150;
var PresenceChart_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PresenceChart",
	__ssrInlineRender: true,
	props: { points: {} },
	setup(__props) {
		const props = __props;
		const box = (0, vue_exports.ref)(null);
		const W = (0, vue_exports.ref)(480);
		const pad = {
			l: 26,
			r: 6,
			t: 10,
			b: 20
		};
		const max = (0, vue_exports.computed)(() => Math.max(4, ...props.points.map((p) => Math.max(p.present, p.avg ?? 0))));
		const x = (i) => pad.l + i / Math.max(1, props.points.length - 1) * (W.value - pad.l - pad.r);
		const y = (v) => H - pad.b - v / max.value * (H - pad.t - pad.b);
		const line = (0, vue_exports.computed)(() => props.points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.present).toFixed(1)}`).join(" "));
		const area = (0, vue_exports.computed)(() => props.points.length ? `${line.value} L${x(props.points.length - 1).toFixed(1)} ${H - pad.b} L${x(0).toFixed(1)} ${H - pad.b} Z` : "");
		const avg = (0, vue_exports.computed)(() => {
			let d = "";
			props.points.forEach((p, i) => {
				if (p.avg == null) return;
				d += `${d && props.points[i - 1]?.avg != null ? "L" : "M"}${x(i).toFixed(1)} ${y(p.avg).toFixed(1)} `;
			});
			return d;
		});
		const ticks = (0, vue_exports.computed)(() => {
			const step = W.value < 360 ? props.points.length - 1 : 24;
			const out = [];
			for (let i = 0; i < props.points.length; i += Math.max(1, step)) out.push({
				x: x(i),
				label: fmtSlotTime(props.points[i].at)
			});
			return out;
		});
		const yTicks = (0, vue_exports.computed)(() => [
			0,
			Math.round(max.value / 2),
			max.value
		]);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				ref_key: "box",
				ref: box,
				class: "relative h-[150px] w-full"
			}, _attrs))}><svg${(0, server_renderer_exports.ssrRenderAttr)("width", (0, vue_exports.unref)(W))}${(0, server_renderer_exports.ssrRenderAttr)("height", H)} role="img" aria-label="Personen im Portal in den letzten 24 Stunden" class="block"><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(yTicks), (v) => {
				_push(`<line${(0, server_renderer_exports.ssrRenderAttr)("x1", pad.l)}${(0, server_renderer_exports.ssrRenderAttr)("x2", (0, vue_exports.unref)(W) - pad.r)}${(0, server_renderer_exports.ssrRenderAttr)("y1", y(v))}${(0, server_renderer_exports.ssrRenderAttr)("y2", y(v))} stroke="var(--line)"></line>`);
			});
			_push(`<!--]--><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(yTicks), (v) => {
				_push(`<text${(0, server_renderer_exports.ssrRenderAttr)("x", pad.l - 6)}${(0, server_renderer_exports.ssrRenderAttr)("y", y(v) + 3)} text-anchor="end" font-size="10" fill="var(--ink-dim)" font-family="var(--font-mono)">${(0, server_renderer_exports.ssrInterpolate)(v)}</text>`);
			});
			_push(`<!--]--><path${(0, server_renderer_exports.ssrRenderAttr)("d", (0, vue_exports.unref)(area))} fill="var(--accent-soft)"></path><path${(0, server_renderer_exports.ssrRenderAttr)("d", (0, vue_exports.unref)(avg))} fill="none" stroke="var(--ink-dim)" stroke-width="1.5" stroke-dasharray="4 4"></path><path${(0, server_renderer_exports.ssrRenderAttr)("d", (0, vue_exports.unref)(line))} fill="none" stroke="var(--accent)" stroke-width="2"></path><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(ticks), (t) => {
				_push(`<text${(0, server_renderer_exports.ssrRenderAttr)("x", t.x)}${(0, server_renderer_exports.ssrRenderAttr)("y", 145)} text-anchor="middle" font-size="10" fill="var(--ink-dim)" font-family="var(--font-mono)">${(0, server_renderer_exports.ssrInterpolate)(t.label)}</text>`);
			});
			_push(`<!--]--></svg></div>`);
		};
	}
});
// app/components/dev/PresenceChart.vue
var _sfc_setup$2 = PresenceChart_vue_vue_type_script_setup_true_lang_default.setup;
PresenceChart_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/PresenceChart.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var PresenceChart_default = Object.assign(PresenceChart_vue_vue_type_script_setup_true_lang_default, { __name: "DevPresenceChart" });
// app/utils/presence-place.ts
var EXTRA = {
	"/portal/missionen/neu": [{
		no: "02",
		label: "Missionen"
	}, {
		no: "",
		label: "Neue Mission"
	}],
	"/portal/mitglieder/:id": [{
		no: "03",
		label: "Mitglieder"
	}, {
		no: "",
		label: "Personalakte (anderes Mitglied)",
		priv: true
	}],
	"/portal/konto": [{
		no: "",
		label: "Konto & Datenschutz"
	}],
	"/portal/benachrichtigungen": [{
		no: "",
		label: "Benachrichtigungen"
	}],
	"/portal/feedback": [{
		no: "",
		label: "Feedback & Wünsche"
	}],
	"/portal/status": [{
		no: "",
		label: "Serverstatus"
	}],
	"/portal/freischaltung": [{
		no: "",
		label: "Freischaltung"
	}],
	"/portal/gesperrt": [{
		no: "",
		label: "Gesperrt"
	}]
};
function placeCrumbs(path, missions = {}) {
	const mid = presenceMissionId(path);
	if (mid != null) return [{
		no: "02",
		label: "Missionen"
	}, {
		no: "",
		label: missions[mid] ?? `Mission ${mid}`
	}];
	if (EXTRA[path]) return EXTRA[path];
	const dev = DEV_NAV.find((n) => n.to === path);
	if (dev) return [{
		no: "",
		label: "Entwicklerportal"
	}, {
		no: dev.no,
		label: dev.label
	}];
	if (path.startsWith("/entwickler")) return [{
		no: "",
		label: "Entwicklerportal"
	}];
	const admin = /^\/portal\/admin\/([\w-]+)/.exec(path)?.[1];
	if (admin) {
		const area = ADMIN_AREAS.find((a) => a.key === admin);
		const group = ADMIN_GROUPS.find((g) => g.key === (area?.group ?? admin));
		const out = [{
			no: "06",
			label: "Adminpanel"
		}];
		if (group) out.push({
			no: group.no,
			label: group.label
		});
		if (area && area.label !== group?.label) out.push({
			no: "",
			label: area.label
		});
		return out;
	}
	if (path === "/portal/admin") return [{
		no: "06",
		label: "Adminpanel"
	}];
	const nav = [...PORTAL_NAV].filter((n) => path === n.to || path.startsWith(`${n.to}/`)).sort((a, b) => b.to.length - a.to.length)[0];
	if (nav) {
		const out = [{
			no: nav.no,
			label: nav.label
		}];
		if (nav.to !== path) out.push({
			no: "",
			label: path.slice(nav.to.length + 1).replace(/[-/]/g, " ")
		});
		return out;
	}
	return [{
		no: "",
		label: path
	}];
}
/** Bereich für „Nach Seite“: erster Teil des Orts */
function placeArea(crumbs) {
	const c = crumbs[0];
	return c ? `${c.no ? `${c.no} ` : ""}${c.label}` : "–";
}
function placeText(crumbs, tab) {
	return [...crumbs.map((c) => c.label), ...tab ? [tab] : []].join(" › ");
}
// app/components/dev/PresenceDrawer.vue?vue&type=script&setup=true&lang.ts
var PresenceDrawer_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PresenceDrawer",
	__ssrInlineRender: true,
	props: {
		p: {},
		me: {},
		missions: {},
		placeOn: { type: Boolean },
		busy: { type: Boolean }
	},
	emits: ["close", "nudge"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = useToast();
		const crumbs = (path) => placeCrumbs(path, props.missions);
		const canOpen = (0, vue_exports.computed)(() => !!props.p.place && !props.p.place.path.includes(":id"));
		const minutes = (a, b) => Math.max(1, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 6e4));
		const trail = (0, vue_exports.computed)(() => props.p.trail.map((t, i) => ({
			...t,
			dur: i === 0 ? props.p.state === "offline" ? `${minutes(t.at, props.p.lastSeenAt)} min` : "jetzt" : `${minutes(t.at, props.p.trail[i - 1].at)} min`
		})));
		const writing = (0, vue_exports.ref)(false);
		const text = (0, vue_exports.ref)("");
		const sending = (0, vue_exports.ref)(false);
		async function send() {
			if (!text.value.trim()) return;
			sending.value = true;
			try {
				await $fetch$1("/api/admin/notifications", {
					method: "POST",
					body: {
						op: "send",
						message: {
							kind: "system",
							audience: {
								careerIds: [],
								postIds: [],
								memberIds: [props.p.id],
								permissions: []
							},
							title: "Nachricht aus dem Entwicklerportal",
							body: text.value.trim()
						}
					}
				});
				toast.add({
					title: `Nachricht an ${props.p.callsign} geschickt (Glocke und Push).`,
					color: "success"
				});
				writing.value = false;
				text.value = "";
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				sending.value = false;
			}
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<aside${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "fixed inset-y-0 right-0 z-50 flex w-[min(520px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100",
				"aria-label": `Im Portal: ${__props.p.callsign}`,
				"data-testid": "presence-drawer"
			}, _attrs))}><div class="sticky top-0 z-10 flex items-start gap-3 border-b border-line bg-surface-100 px-5 py-4">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(PresenceDot_default, {
				state: __props.p.state,
				"last-seen-at": __props.p.lastSeenAt,
				class: "mt-2.5"
			}, null, _parent));
			_push(`<div class="min-w-0 flex-1"><h2 class="m-0 font-display text-[24px] leading-[1.1] font-bold text-ink">${(0, server_renderer_exports.ssrInterpolate)(__props.p.callsign)}</h2><p class="m-0 text-[13px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(__props.p.rank?.name ?? "ohne Rang")}</p><p class="mx-0 mt-1 mb-0 text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(PRESENCE_LABEL)[__props.p.state])} · im Portal seit ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSlotTime)(__props.p.startedAt))}</p></div>`);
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
			_push(`</div><section class="flex flex-col gap-2 border-b border-line px-5 py-4">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.p.state === "offline" ? "ZULETZT" : "JETZT")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.p.state === "offline" ? "ZULETZT" : "JETZT"), 1)];
				}),
				_: 1
			}, _parent));
			if (__props.p.place) {
				_push(`<div class="text-[15px]" data-testid="presence-drawer-place">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(PresencePlace_default, { crumbs: crumbs(__props.p.place.path) }, null, _parent));
				if (__props.p.place.tab) _push(`<div><span class="mt-1 inline-flex rounded-xs bg-accent-soft px-1.75 py-px font-mono text-[11px] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(__props.p.place.tab)}</span></div>`);
				else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<p class="m-0 text-[13px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(__props.placeOn ? "Ort noch nicht gemeldet." : "Erfassung von Seite und Reiter ist aus.")}</p>`);
			if (__props.p.typing && __props.p.state !== "offline") {
				_push(`<p class="m-0 text-[13px] text-ink-soft">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "pencil" }, null, _parent));
				_push(` Tippt gerade. </p>`);
			} else _push(`<!---->`);
			if (__props.p.viewAs) _push(`<p class="m-0 text-[13px] text-warn-text"> Sieht das Portal gerade als ${(0, server_renderer_exports.ssrInterpolate)(__props.p.viewAs)} (08 Als Mitglied ansehen). </p>`);
			else _push(`<!---->`);
			_push(`<div class="mt-1 flex flex-wrap gap-2">`);
			if ((0, vue_exports.unref)(canOpen) && __props.p.place) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				to: __props.p.place.path,
				target: "_blank"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(` Seite selbst öffnen `);
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "external" }, null, _parent, _scopeId));
					} else return [(0, vue_exports.createTextVNode)(" Seite selbst öffnen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (!__props.p.superuser) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				to: `/entwickler/ansicht?q=${encodeURIComponent(__props.p.callsign)}`
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Als ${(0, server_renderer_exports.ssrInterpolate)(__props.p.callsign)} ansehen `);
					else return [(0, vue_exports.createTextVNode)(" Als " + (0, vue_exports.toDisplayString)(__props.p.callsign) + " ansehen ", 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (__props.p.id !== __props.me) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				"aria-pressed": (0, vue_exports.unref)(writing),
				"data-testid": "presence-msg",
				onClick: ($event) => writing.value = !(0, vue_exports.unref)(writing)
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Nachricht senden `);
					else return [(0, vue_exports.createTextVNode)(" Nachricht senden ")];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (__props.p.old && __props.p.state !== "offline") _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "s",
				variant: "warn",
				disabled: __props.busy || __props.p.nudged,
				onClick: ($event) => emit("nudge")
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.p.nudged ? "Aufgefordert" : "Zum Neuladen auffordern")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.p.nudged ? "Aufgefordert" : "Zum Neuladen auffordern"), 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`</div>`);
			if ((0, vue_exports.unref)(writing)) {
				_push(`<div class="mt-2 flex flex-col gap-2"><textarea rows="3" maxlength="5000" class="w-full rounded-sm border border-line-control bg-bg px-3 py-2 font-sans text-[14px] text-ink focus:border-accent focus:outline-none"${(0, server_renderer_exports.ssrRenderAttr)("placeholder", `Kurze Nachricht an ${__props.p.callsign} (erscheint an der Glocke)`)} data-testid="presence-msg-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(text))}</textarea><div class="flex gap-2">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					variant: "primary",
					disabled: (0, vue_exports.unref)(sending) || !(0, vue_exports.unref)(text).trim(),
					"data-testid": "presence-msg-send",
					onClick: send
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Senden `);
						else return [(0, vue_exports.createTextVNode)(" Senden ")];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					onClick: ($event) => writing.value = false
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Abbrechen `);
						else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
					}),
					_: 1
				}, _parent));
				_push(`</div></div>`);
			} else _push(`<!---->`);
			_push(`</section><section class="flex flex-col gap-2 border-b border-line px-5 py-4"><div class="flex items-center justify-between">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`SPUR · LETZTE 30 MIN`);
					else return [(0, vue_exports.createTextVNode)("SPUR · LETZTE 30 MIN")];
				}),
				_: 1
			}, _parent));
			_push(`<span class="text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(__props.p.trail.length)} ${(0, server_renderer_exports.ssrInterpolate)(__props.p.trail.length === 1 ? "Seite" : "Seiten")}</span></div>`);
			if (!__props.placeOn) _push(`<p class="m-0 text-[12px] text-ink-dim"> Erfassung von Seite und Reiter ist aus. </p>`);
			else if (!(0, vue_exports.unref)(trail).length) _push(`<p class="m-0 text-[12px] text-ink-dim"> Keine Seitenwechsel in den letzten 30 Minuten. </p>`);
			else {
				_push(`<ol class="m-0 flex list-none flex-col p-0" data-testid="presence-trail"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(trail), (t, i) => {
					_push(`<li class="grid grid-cols-[44px_12px_minmax(0,1fr)_auto] items-start gap-2 py-1.5 text-[13px]"><span class="pt-px font-mono text-[11.5px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSlotTime)(t.at))}</span><span class="${(0, server_renderer_exports.ssrRenderClass)([i === 0 ? "border-accent bg-accent" : "border-line-strong", "mt-1 size-2.5 rounded-full border-2"])}"></span><span>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(PresencePlace_default, {
						crumbs: crumbs(t.path),
						short: ""
					}, null, _parent));
					if (t.tab) _push(`<span class="ml-1.5 inline-flex rounded-xs bg-accent-soft px-1.5 py-px font-mono text-[10.5px] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(t.tab)}</span>`);
					else _push(`<!---->`);
					_push(`</span><span class="font-mono text-[11px] whitespace-nowrap text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(t.dur)}</span></li>`);
				});
				_push(`<!--]--></ol>`);
			}
			_push(`</section><section class="flex flex-col gap-2 px-5 py-4">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`GERÄT &amp; STAND`);
					else return [(0, vue_exports.createTextVNode)("GERÄT & STAND")];
				}),
				_: 1
			}, _parent));
			_push(`<dl class="m-0 grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]"><dt class="text-ink-dim"> Gerät </dt><dd class="m-0 text-ink">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(PRESENCE_DEVICE_LABEL)[__props.p.device])}${(0, server_renderer_exports.ssrInterpolate)(__props.p.app ? " · als App installiert" : "")}</dd><dt class="text-ink-dim"> Browser </dt><dd class="m-0 text-ink">${(0, server_renderer_exports.ssrInterpolate)(__props.p.browser || "–")} · ${(0, server_renderer_exports.ssrInterpolate)(__props.p.os || "–")}</dd><dt class="text-ink-dim"> Fenster </dt><dd class="m-0 font-mono text-ink">${(0, server_renderer_exports.ssrInterpolate)(__props.p.viewport || "–")}</dd><dt class="text-ink-dim"> Offene Tabs </dt><dd class="m-0 text-ink">${(0, server_renderer_exports.ssrInterpolate)(__props.p.tabs || "–")}</dd><dt class="text-ink-dim"> Portal-Stand </dt><dd class="m-0">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
				size: "s",
				variant: __props.p.old ? "reserve" : "free"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.p.old ? "Alter Stand" : "Aktuell")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.p.old ? "Alter Stand" : "Aktuell"), 1)];
				}),
				_: 1
			}, _parent));
			_push(`</dd><dt class="text-ink-dim"> Abstürze </dt><dd class="m-0 text-ink">`);
			if (__props.p.errors) _push(ssrRenderNuxtLink(NuxtLink, {
				to: "/entwickler/fehler",
				class: "text-danger-text"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.p.errors)} in dieser Sitzung · 05 Fehlerprotokoll`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.p.errors) + " in dieser Sitzung · 05 Fehlerprotokoll", 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!--[--> keine <!--]-->`);
			_push(`</dd></dl></section></aside>`);
		};
	}
});
// app/components/dev/PresenceDrawer.vue
var _sfc_setup$1 = PresenceDrawer_vue_vue_type_script_setup_true_lang_default.setup;
PresenceDrawer_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/PresenceDrawer.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var PresenceDrawer_default = Object.assign(PresenceDrawer_vue_vue_type_script_setup_true_lang_default, { __name: "DevPresenceDrawer" });
// app/pages/entwickler/im-portal.vue?vue&type=script&setup=true&lang.ts
var BTN = "inline-flex items-center justify-center gap-2 border font-sans font-semibold no-underline cursor-pointer aria-pressed:border-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent-text border-line-control bg-bg text-ink min-h-9 rounded-sm px-3 text-[12px]";
var im_portal_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "im-portal",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Im Portal · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const { data, error, refresh } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/dev/presence", "$WEKiJwFvlG")), __temp = await __temp, __restore(), __temp);
		const poll = () => $fetch$1("/api/dev/presence", { query: { poll: "1" } }).then((d) => {
			data.value = d;
		}).catch(() => {});
		const paused = (0, vue_exports.ref)(false);
		const tick = (0, vue_exports.ref)(Date.now());
		const people = (0, vue_exports.computed)(() => data.value?.people ?? []);
		const missions = (0, vue_exports.computed)(() => data.value?.missions ?? {});
		const here = (0, vue_exports.computed)(() => people.value.filter((p) => p.state !== "offline"));
		const crumbsOf = (path) => placeCrumbs(path, missions.value);
		const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
		const mins = (iso) => Math.max(0, Math.floor((tick.value - new Date(iso).getTime()) / 6e4));
		function dur(iso) {
			const m = mins(iso);
			if (m < 1) return `${Math.max(0, Math.floor((tick.value - new Date(iso).getTime()) / 1e3))} s`;
			return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
		}
		const updated = (0, vue_exports.computed)(() => data.value ? Math.max(0, Math.round((tick.value - new Date(data.value.now).getTime()) / 1e3)) : 0);
		const counts = (0, vue_exports.computed)(() => {
			const h = here.value;
			return {
				online: h.filter((p) => p.state === "online").length,
				idle: h.filter((p) => p.state === "idle").length,
				off: people.value.length - h.length,
				old: h.filter((p) => p.old),
				typing: h.filter((p) => p.typing),
				errors: h.filter((p) => p.errors),
				mission: h.filter((p) => p.place && /^\/portal\/(missionen|einsaetze)\/\d+$/.test(p.place.path)).length,
				mobile: h.filter((p) => p.device !== "desktop").length,
				app: h.filter((p) => p.app).length,
				devices: [
					"desktop",
					"phone",
					"tablet"
				].map((d) => [d, h.filter((p) => p.device === d).length]).filter(([, n]) => n)
			};
		});
		const filter = (0, vue_exports.ref)("all");
		const view = (0, vue_exports.ref)("people");
		const q = (0, vue_exports.ref)("");
		const FILTERS = (0, vue_exports.computed)(() => [
			{
				key: "all",
				label: "Alle da",
				n: here.value.length
			},
			{
				key: "online",
				label: "Online",
				n: counts.value.online
			},
			{
				key: "idle",
				label: "Abwesend",
				n: counts.value.idle
			},
			{
				key: "old",
				label: "Alter Stand",
				n: counts.value.old.length
			},
			{
				key: "typing",
				label: "Tippt",
				n: counts.value.typing.length
			},
			{
				key: "off",
				label: "Kürzlich weg",
				n: counts.value.off
			}
		]);
		const shown = (0, vue_exports.computed)(() => {
			const needle = q.value.trim().toLowerCase();
			return people.value.filter((p) => {
				if (needle && !`${p.callsign} ${p.place ? placeText(crumbsOf(p.place.path), p.place.tab) : ""}`.toLowerCase().includes(needle)) return false;
				switch (filter.value) {
					case "online": return p.state === "online";
					case "idle": return p.state === "idle";
					case "old": return p.state !== "offline" && p.old;
					case "typing": return p.state !== "offline" && p.typing;
					case "off": return p.state === "offline";
					default: return p.state !== "offline";
				}
			});
		});
		const tree = (0, vue_exports.computed)(() => {
			const areas = /* @__PURE__ */ new Map();
			for (const p of shown.value) {
				if (p.state === "offline") continue;
				const crumbs = p.place ? crumbsOf(p.place.path) : [{
					no: "",
					label: "Ort unbekannt"
				}];
				const area = placeArea(crumbs);
				const a = areas.get(area) ?? {
					n: 0,
					pages: /* @__PURE__ */ new Map()
				};
				a.n++;
				const key = crumbs.map((c) => c.label).join(" › ");
				const page = a.pages.get(key) ?? {
					crumbs,
					n: 0,
					tabs: /* @__PURE__ */ new Map()
				};
				page.n++;
				const tab = p.place?.tab ?? "";
				page.tabs.set(tab, [...page.tabs.get(tab) ?? [], p]);
				a.pages.set(key, page);
				areas.set(area, a);
			}
			const max = Math.max(1, ...[...areas.values()].map((a) => a.n));
			return [...areas.entries()].sort((x, y) => y[1].n - x[1].n).map(([label, a]) => ({
				label,
				n: a.n,
				share: a.n / max,
				pages: [...a.pages.values()].sort((x, y) => y.n - x.n).map((pg) => ({
					...pg,
					tabs: [...pg.tabs.entries()]
				}))
			}));
		});
		const openId = (0, vue_exports.ref)(null);
		const open = (0, vue_exports.computed)(() => people.value.find((p) => p.id === openId.value) ?? null);
		const toast = useToast();
		const busy = (0, vue_exports.ref)(false);
		async function nudge(memberIds) {
			busy.value = true;
			try {
				const res = await $fetch$1("/api/dev/presence/nudge", {
					method: "POST",
					body: memberIds ? { memberIds } : {}
				});
				toast.add({
					title: res.tabs ? `Hinweis „Bitte neu laden“ an ${pl(res.tabs, "Tab", "Tabs")} geschickt. Er erscheint mit dem nächsten Herzschlag, nie während jemand tippt.` : "Kein offener Tab mit altem Stand (mehr).",
					color: "success"
				});
				await poll();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				busy.value = false;
			}
		}
		async function saveSettings(patch) {
			if (!data.value) return;
			try {
				const body = {
					...data.value.settings,
					...patch
				};
				await $fetch$1("/api/dev/presence/settings", {
					method: "POST",
					body
				});
				toast.add({
					title: patch.place === false ? "Aus: Seite und Reiter werden nicht mehr erfasst, Spuren sind gelöscht." : "Gespeichert.",
					color: "success"
				});
				await refresh();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			}
		}
		const deployState = (0, vue_exports.computed)(() => {
			if ((data.value?.mission)?.running) return "err";
			return counts.value.typing.length ? "warn" : "ok";
		});
		const AMPEL = {
			ok: "bg-ok-text",
			warn: "bg-warn",
			err: "bg-danger-text"
		};
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "Im Portal" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
						else if ((0, vue_exports.unref)(data)) {
							_push(`<div class="flex flex-col gap-5"${_scopeId}><div class="flex flex-wrap items-start justify-between gap-3"${_scopeId}><p class="m-0 max-w-[820px] text-[14px] text-ink-soft"${_scopeId}> Wer gerade im Portal ist, <b class="text-ink"${_scopeId}>auf welcher Seite und in welchem Reiter</b>. Gemeldet wird beim Seitenwechsel und mit dem Herzschlag jede Minute; die Liste fragt alle 10 s nach. Klick auf eine Person zeigt ihre Spur der letzten 30 Minuten. </p><button type="button" class="inline-flex cursor-pointer items-center gap-2 rounded-xs border border-line-strong bg-transparent px-3 py-2.5 font-mono text-[12px] leading-none text-ink-muted hover:border-accent"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(paused))} data-testid="presence-pause"${_scopeId}><span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(paused) ? "bg-ink-dim" : "bg-ok-text motion-safe:animate-pulse", "size-2 rounded-full"])}"${_scopeId}></span> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(paused) ? "ANGEHALTEN · WEITER" : `LIVE · VOR ${(0, vue_exports.unref)(updated)} S`)}</button></div><div class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3" data-testid="presence-tiles"${_scopeId}><!--[-->`);
							ssrRenderList([
								{
									key: "online",
									label: "Online",
									value: (0, vue_exports.unref)(counts).online,
									sub: "aktiv in den letzten 5 min",
									state: "ok"
								},
								{
									key: "idle",
									label: "Abwesend",
									value: (0, vue_exports.unref)(counts).idle,
									sub: "Fenster offen, keine Eingabe",
									state: (0, vue_exports.unref)(counts).idle ? "warn" : "ok"
								},
								{
									key: "day",
									label: "Letzte 24 h",
									value: (0, vue_exports.unref)(data).day.people,
									sub: (0, vue_exports.unref)(data).day.peak ? `Spitze ${(0, vue_exports.unref)(data).day.peak}${(0, vue_exports.unref)(data).day.peakAt ? ` um ${(0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).day.peakAt)}` : ""}` : "noch kein Verlauf",
									state: "run"
								},
								{
									key: "old",
									label: "Alter Stand",
									value: (0, vue_exports.unref)(counts).old.length,
									sub: (0, vue_exports.unref)(counts).old.length ? "laden das Portal noch mit dem alten Stand" : "alle auf dem laufenden Stand",
									state: (0, vue_exports.unref)(counts).old.length ? "warn" : "ok"
								},
								{
									key: "typing",
									label: "Tippen gerade",
									value: (0, vue_exports.unref)(counts).typing.length,
									sub: (0, vue_exports.unref)(counts).typing.length ? (0, vue_exports.unref)(counts).typing.map((p) => p.callsign).join(", ") : "keine offenen Eingaben",
									state: (0, vue_exports.unref)(counts).typing.length ? "warn" : "ok"
								},
								{
									key: "pages",
									label: "Auf Missionsseiten",
									value: (0, vue_exports.unref)(counts).mission,
									sub: "Slotliste, Briefing, AAR …",
									state: "run"
								},
								{
									key: "mobile",
									label: "Handy & Tablet",
									value: (0, vue_exports.unref)(counts).mobile,
									sub: `${(0, vue_exports.unref)(counts).devices.map(([d, n]) => `${n} ${(0, vue_exports.unref)(PRESENCE_DEVICE_LABEL)[d]}`).join(" · ") || "–"} · ${(0, vue_exports.unref)(counts).app} als App`,
									state: "run"
								},
								{
									key: "errors",
									label: "Fehler in Sitzungen",
									value: (0, vue_exports.unref)(counts).errors.length,
									sub: (0, vue_exports.unref)(counts).errors.length ? "mit Absturz in einem offenen Tab" : "keine Abstürze",
									state: (0, vue_exports.unref)(counts).errors.length ? "err" : "ok"
								}
							], (t) => {
								_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([{
									ok: "border-l-ok-text",
									warn: "border-l-warn",
									err: "border-l-danger-text",
									run: "border-l-accent"
								}[t.state], "flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-md border border-l-[3px] border-line bg-surface-200 px-4 py-3.5 text-left font-sans text-inherit hover:border-accent"])}"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `presence-tile-${t.key}`)}${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(t.label)}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(t.label), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`<span class="font-display text-[30px] leading-none font-bold text-ink uppercase"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.value)}</span><span class="text-[12px] leading-[1.4] break-words text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.sub)}</span></button>`);
							});
							_push(`<!--]--></div>`);
							if ((0, vue_exports.unref)(counts).old.length) {
								_push(`<div class="flex flex-wrap items-center gap-3 rounded-md border border-warn bg-warn-soft px-5 py-3 text-[14px]" data-testid="presence-old"${_scopeId}><span class="size-2.5 shrink-0 rounded-full bg-warn"${_scopeId}></span><span class="min-w-[240px] flex-1 text-ink-soft"${_scopeId}><b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(pl((0, vue_exports.unref)(counts).old.length, "Person läuft", "Personen laufen"))} noch mit dem alten Stand</b> (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(counts).old.map((p) => p.callsign).join(", "))}). Bis sie neu laden, fehlen ihnen neue Knöpfe, und alte Seitenteile können abstürzen. </span>`);
								if ((0, vue_exports.unref)(counts).old.every((p) => p.nudged)) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { variant: "free" }, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Aufgefordert `);
										else return [(0, vue_exports.createTextVNode)(" Aufgefordert ")];
									}),
									_: 1
								}, _parent, _scopeId));
								else _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									variant: "warn",
									size: "s",
									disabled: (0, vue_exports.unref)(busy),
									"data-testid": "presence-nudge",
									onClick: ($event) => nudge()
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Zum Neuladen auffordern `);
										else return [(0, vue_exports.createTextVNode)(" Zum Neuladen auffordern ")];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`</div>`);
							} else _push(`<!---->`);
							_push(`<div class="grid items-start gap-4 min-[1200px]:grid-cols-[minmax(0,1.65fr)_minmax(340px,1fr)]"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "presence-list" }, {
								head: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(view) === "people" ? "WER IST DA" : "WO SIND DIE LEUTE")}`);
											else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(view) === "people" ? "WER IST DA" : "WO SIND DIE LEUTE"), 1)];
										}),
										_: 1
									}, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(view) === "people" ? "WER IST DA" : "WO SIND DIE LEUTE"), 1)]),
										_: 1
									})];
								}),
								aside: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(here).length)} im Portal · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(counts).off)} kürzlich weg</span>`);
									else return [(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(here).length) + " im Portal · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(counts).off) + " kürzlich weg", 1)];
								}),
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<div class="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3"${_scopeId}><div class="flex gap-1.5" role="group" aria-label="Ansicht"${_scopeId}><!--[-->`);
										ssrRenderList([{
											key: "people",
											label: "Nach Person"
										}, {
											key: "pages",
											label: "Nach Seite"
										}], (v) => {
											_push(`<button type="button"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(view) === v.key)} class="${(0, server_renderer_exports.ssrRenderClass)(BTN)}"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `presence-view-${v.key}`)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(v.label)}</button>`);
										});
										_push(`<!--]--></div><div class="flex flex-wrap gap-1.5" role="group" aria-label="Filter"${_scopeId}><!--[-->`);
										ssrRenderList((0, vue_exports.unref)(FILTERS), (f) => {
											_push(`<button type="button"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(filter) === f.key)} class="${(0, server_renderer_exports.ssrRenderClass)(BTN)}"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `presence-filter-${f.key}`)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.label)} <span class="font-mono text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.n)}</span></button>`);
										});
										_push(`<!--]--></div>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(q),
											"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
											type: "search",
											placeholder: "Rufname oder Seite",
											"aria-label": "Rufname oder Seite suchen",
											class: "ml-auto min-w-[200px]"
										}, null, _parent, _scopeId));
										_push(`</div>`);
										if (!(0, vue_exports.unref)(shown).length) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(filter) === "all" && !(0, vue_exports.unref)(q) ? "Gerade ist niemand im Portal." : "Niemand passt zum Filter.")}</p>`);
										else if ((0, vue_exports.unref)(view) === "people") {
											_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-[13px]"${_scopeId}><thead${_scopeId}><tr class="text-left font-mono text-[10.5px] tracking-[0.12em] text-ink-dim uppercase"${_scopeId}><th class="px-3 py-2.5 font-medium"${_scopeId}> Person </th><th class="px-3 py-2.5 font-medium"${_scopeId}> Wo </th><th class="px-3 py-2.5 font-medium whitespace-nowrap"${_scopeId}> Hier seit </th><th class="px-3 py-2.5 font-medium max-[899px]:hidden"${_scopeId}> Gerät </th><th class="px-3 py-2.5 font-medium"${_scopeId}> Hinweise </th></tr></thead><tbody${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(shown), (p) => {
												_push(`<tr class="${(0, server_renderer_exports.ssrRenderClass)([p.state === "offline" ? "opacity-60" : "", "cursor-pointer border-t border-line align-top hover:bg-surface-300 aria-selected:bg-accent-soft"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-selected", (0, vue_exports.unref)(openId) === p.id)} data-testid="presence-row"${_scopeId}><td class="px-3 py-2.5"${_scopeId}><div class="flex items-center gap-2.5"${_scopeId}>`);
												_push((0, server_renderer_exports.ssrRenderComponent)(PresenceDot_default, {
													state: p.state,
													"last-seen-at": p.lastSeenAt
												}, null, _parent, _scopeId));
												_push(`<div class="min-w-0"${_scopeId}><b class="text-[14px] font-semibold whitespace-nowrap text-ink" data-testid="presence-name"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(p.callsign)}</b><div class="text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(p.rank?.name ?? "ohne Rang")}</div></div></div></td><td class="px-3 py-2.5" data-testid="presence-place"${_scopeId}>`);
												if (p.state === "offline") _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>zuletzt: ${(0, server_renderer_exports.ssrInterpolate)(p.place ? (0, vue_exports.unref)(placeText)(crumbsOf(p.place.path), p.place.tab) : "–")}</span>`);
												else if (p.place) {
													_push(`<!--[-->`);
													_push((0, server_renderer_exports.ssrRenderComponent)(PresencePlace_default, { crumbs: crumbsOf(p.place.path) }, null, _parent, _scopeId));
													if (p.place.tab) _push(`<div${_scopeId}><span class="mt-1 inline-flex rounded-xs bg-accent-soft px-1.75 py-px font-mono text-[11px] text-accent-text" data-testid="presence-tab"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(p.place.tab)}</span></div>`);
													else _push(`<!---->`);
													_push(`<!--]-->`);
												} else _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).settings.place ? "Ort noch nicht gemeldet" : "Erfassung aus")}</span>`);
												_push(`</td><td class="px-3 py-2.5 whitespace-nowrap"${_scopeId}>`);
												if (p.state === "offline") _push(`<span class="font-mono text-[12px] text-ink-muted"${_scopeId}>weg seit ${(0, server_renderer_exports.ssrInterpolate)(dur(p.lastSeenAt))}</span>`);
												else _push(`<!--[--><span class="font-mono text-[12px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(p.place ? dur(p.place.at) : "–")}</span><div class="text-[12px] text-ink-dim"${_scopeId}> Sitzung ${(0, server_renderer_exports.ssrInterpolate)(dur(p.startedAt))}</div><!--]-->`);
												_push(`</td><td class="px-3 py-2.5 max-[899px]:hidden"${_scopeId}><span class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(PRESENCE_DEVICE_LABEL)[p.device])}</span><div class="text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(p.browser || "–")}${(0, server_renderer_exports.ssrInterpolate)(p.app ? " · App" : "")}</div></td><td class="px-3 py-2.5"${_scopeId}>`);
												_push((0, server_renderer_exports.ssrRenderComponent)(PresenceBadges_default, {
													p,
													me: (0, vue_exports.unref)(data).me
												}, null, _parent, _scopeId));
												_push(`</td></tr>`);
											});
											_push(`<!--]--></tbody></table></div>`);
										} else {
											_push(`<div class="flex flex-col" data-testid="presence-tree"${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(tree), (a) => {
												_push(`<div class="border-t border-line px-5 py-3 first:border-t-0"${_scopeId}><div class="flex items-center gap-2.5 text-[14px] font-semibold text-ink"${_scopeId}><span class="min-w-[170px]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(a.label)}</span><span class="h-1.5 max-w-[220px] flex-1 overflow-hidden rounded-full bg-surface-300"${_scopeId}><span class="block h-full rounded-full bg-accent" style="${(0, server_renderer_exports.ssrRenderStyle)({ width: `${Math.round(a.share * 100)}%` })}"${_scopeId}></span></span><span class="min-w-6 text-right font-display text-[20px] font-bold"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(a.n)}</span></div><!--[-->`);
												ssrRenderList(a.pages, (pg) => {
													_push(`<div class="mt-2 ml-3.5 border-l border-line-strong pl-3"${_scopeId}><div class="flex items-center gap-2 text-[13px] text-ink-soft"${_scopeId}>`);
													_push((0, server_renderer_exports.ssrRenderComponent)(PresencePlace_default, {
														crumbs: pg.crumbs,
														short: ""
													}, null, _parent, _scopeId));
													_push(`<span class="font-mono text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(pg.n)}</span></div><!--[-->`);
													ssrRenderList(pg.tabs, ([tab, list]) => {
														_push(`<div class="mt-1.5 ml-1 flex items-start gap-2 text-[12px]"${_scopeId}>`);
														if (tab) _push(`<span class="inline-flex rounded-xs bg-accent-soft px-1.75 py-px font-mono text-[11px] text-accent-text"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(tab)}</span>`);
														else _push(`<span class="min-w-[60px] text-ink-dim"${_scopeId}>ohne Reiter</span>`);
														_push(`<span class="flex flex-wrap gap-1"${_scopeId}><!--[-->`);
														ssrRenderList(list, (p) => {
															_push(`<button type="button" class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-bg py-px pr-2 pl-1.5 font-sans text-[12px] text-ink hover:border-accent" data-testid="presence-person"${_scopeId}>`);
															_push((0, server_renderer_exports.ssrRenderComponent)(PresenceDot_default, { state: p.state }, null, _parent, _scopeId));
															_push(`${(0, server_renderer_exports.ssrInterpolate)(p.callsign)}`);
															if (p.typing) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "pencil" }, null, _parent, _scopeId));
															else _push(`<!---->`);
															_push(`</button>`);
														});
														_push(`<!--]--></span></div>`);
													});
													_push(`<!--]--></div>`);
												});
												_push(`<!--]--></div>`);
											});
											_push(`<!--]--></div>`);
										}
									} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-3 border-b border-line px-5 py-3" }, [
										(0, vue_exports.createVNode)("div", {
											class: "flex gap-1.5",
											role: "group",
											"aria-label": "Ansicht"
										}, [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList([{
											key: "people",
											label: "Nach Person"
										}, {
											key: "pages",
											label: "Nach Seite"
										}], (v) => {
											return (0, vue_exports.createVNode)("button", {
												key: v.key,
												type: "button",
												"aria-pressed": (0, vue_exports.unref)(view) === v.key,
												class: BTN,
												"data-testid": `presence-view-${v.key}`,
												onClick: ($event) => view.value = v.key
											}, (0, vue_exports.toDisplayString)(v.label), 9, [
												"aria-pressed",
												"data-testid",
												"onClick"
											]);
										}), 64))]),
										(0, vue_exports.createVNode)("div", {
											class: "flex flex-wrap gap-1.5",
											role: "group",
											"aria-label": "Filter"
										}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(FILTERS), (f) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
												key: f.key,
												type: "button",
												"aria-pressed": (0, vue_exports.unref)(filter) === f.key,
												class: BTN,
												"data-testid": `presence-filter-${f.key}`,
												onClick: ($event) => filter.value = f.key
											}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.label) + " ", 1), (0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(f.n), 1)], 8, [
												"aria-pressed",
												"data-testid",
												"onClick"
											]);
										}), 128))]),
										(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(q),
											"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
											type: "search",
											placeholder: "Rufname oder Seite",
											"aria-label": "Rufname oder Seite suchen",
											class: "ml-auto min-w-[200px]"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])
									]), !(0, vue_exports.unref)(shown).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 0,
										class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(filter) === "all" && !(0, vue_exports.unref)(q) ? "Gerade ist niemand im Portal." : "Niemand passt zum Filter."), 1)) : (0, vue_exports.unref)(view) === "people" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
										key: 1,
										class: "overflow-x-auto"
									}, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", { class: "text-left font-mono text-[10.5px] tracking-[0.12em] text-ink-dim uppercase" }, [
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-medium" }, " Person "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-medium" }, " Wo "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-medium whitespace-nowrap" }, " Hier seit "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-medium max-[899px]:hidden" }, " Gerät "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-medium" }, " Hinweise ")
									])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(shown), (p) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
											key: p.id,
											class: ["cursor-pointer border-t border-line align-top hover:bg-surface-300 aria-selected:bg-accent-soft", p.state === "offline" ? "opacity-60" : ""],
											"aria-selected": (0, vue_exports.unref)(openId) === p.id,
											"data-testid": "presence-row",
											onClick: ($event) => openId.value = p.id
										}, [
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5" }, [(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2.5" }, [(0, vue_exports.createVNode)(PresenceDot_default, {
												state: p.state,
												"last-seen-at": p.lastSeenAt
											}, null, 8, ["state", "last-seen-at"]), (0, vue_exports.createVNode)("div", { class: "min-w-0" }, [(0, vue_exports.createVNode)("b", {
												class: "text-[14px] font-semibold whitespace-nowrap text-ink",
												"data-testid": "presence-name"
											}, (0, vue_exports.toDisplayString)(p.callsign), 1), (0, vue_exports.createVNode)("div", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)(p.rank?.name ?? "ohne Rang"), 1)])])]),
											(0, vue_exports.createVNode)("td", {
												class: "px-3 py-2.5",
												"data-testid": "presence-place"
											}, [p.state === "offline" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 0,
												class: "text-[12px] text-ink-dim"
											}, "zuletzt: " + (0, vue_exports.toDisplayString)(p.place ? (0, vue_exports.unref)(placeText)(crumbsOf(p.place.path), p.place.tab) : "–"), 1)) : p.place ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createVNode)(PresencePlace_default, { crumbs: crumbsOf(p.place.path) }, null, 8, ["crumbs"]), p.place.tab ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", { key: 0 }, [(0, vue_exports.createVNode)("span", {
												class: "mt-1 inline-flex rounded-xs bg-accent-soft px-1.75 py-px font-mono text-[11px] text-accent-text",
												"data-testid": "presence-tab"
											}, (0, vue_exports.toDisplayString)(p.place.tab), 1)])) : (0, vue_exports.createCommentVNode)("", true)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 2,
												class: "text-[12px] text-ink-dim"
											}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).settings.place ? "Ort noch nicht gemeldet" : "Erfassung aus"), 1))]),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 whitespace-nowrap" }, [p.state === "offline" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 0,
												class: "font-mono text-[12px] text-ink-muted"
											}, "weg seit " + (0, vue_exports.toDisplayString)(dur(p.lastSeenAt)), 1)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createVNode)("span", { class: "font-mono text-[12px] text-ink" }, (0, vue_exports.toDisplayString)(p.place ? dur(p.place.at) : "–"), 1), (0, vue_exports.createVNode)("div", { class: "text-[12px] text-ink-dim" }, " Sitzung " + (0, vue_exports.toDisplayString)(dur(p.startedAt)), 1)], 64))]),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 max-[899px]:hidden" }, [(0, vue_exports.createVNode)("span", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(PRESENCE_DEVICE_LABEL)[p.device]), 1), (0, vue_exports.createVNode)("div", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)(p.browser || "–") + (0, vue_exports.toDisplayString)(p.app ? " · App" : ""), 1)]),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5" }, [(0, vue_exports.createVNode)(PresenceBadges_default, {
												p,
												me: (0, vue_exports.unref)(data).me
											}, null, 8, ["p", "me"])])
										], 10, ["aria-selected", "onClick"]);
									}), 128))])])])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
										key: 2,
										class: "flex flex-col",
										"data-testid": "presence-tree"
									}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(tree), (a) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
											key: a.label,
											class: "border-t border-line px-5 py-3 first:border-t-0"
										}, [(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2.5 text-[14px] font-semibold text-ink" }, [
											(0, vue_exports.createVNode)("span", { class: "min-w-[170px]" }, (0, vue_exports.toDisplayString)(a.label), 1),
											(0, vue_exports.createVNode)("span", { class: "h-1.5 max-w-[220px] flex-1 overflow-hidden rounded-full bg-surface-300" }, [(0, vue_exports.createVNode)("span", {
												class: "block h-full rounded-full bg-accent",
												style: { width: `${Math.round(a.share * 100)}%` }
											}, null, 4)]),
											(0, vue_exports.createVNode)("span", { class: "min-w-6 text-right font-display text-[20px] font-bold" }, (0, vue_exports.toDisplayString)(a.n), 1)
										]), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(a.pages, (pg) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
												key: pg.crumbs.map((c) => c.label).join(">"),
												class: "mt-2 ml-3.5 border-l border-line-strong pl-3"
											}, [(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2 text-[13px] text-ink-soft" }, [(0, vue_exports.createVNode)(PresencePlace_default, {
												crumbs: pg.crumbs,
												short: ""
											}, null, 8, ["crumbs"]), (0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(pg.n), 1)]), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(pg.tabs, ([tab, list]) => {
												return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
													key: tab,
													class: "mt-1.5 ml-1 flex items-start gap-2 text-[12px]"
												}, [tab ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
													key: 0,
													class: "inline-flex rounded-xs bg-accent-soft px-1.75 py-px font-mono text-[11px] text-accent-text"
												}, (0, vue_exports.toDisplayString)(tab), 1)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
													key: 1,
													class: "min-w-[60px] text-ink-dim"
												}, "ohne Reiter")), (0, vue_exports.createVNode)("span", { class: "flex flex-wrap gap-1" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(list, (p) => {
													return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
														key: p.id,
														type: "button",
														class: "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-bg py-px pr-2 pl-1.5 font-sans text-[12px] text-ink hover:border-accent",
														"data-testid": "presence-person",
														onClick: ($event) => openId.value = p.id
													}, [
														(0, vue_exports.createVNode)(PresenceDot_default, { state: p.state }, null, 8, ["state"]),
														(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(p.callsign), 1),
														p.typing ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Glyph_default, {
															key: 0,
															name: "pencil"
														})) : (0, vue_exports.createCommentVNode)("", true)
													], 8, ["onClick"]);
												}), 128))])]);
											}), 128))]);
										}), 128))]);
									}), 128))]))];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<div class="flex flex-col gap-4"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
								label: "DEPLOY-ZEITPUNKT",
								"data-testid": "presence-deploy"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<div class="flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-soft"${_scopeId}><div class="flex items-start gap-3"${_scopeId}><span class="${(0, server_renderer_exports.ssrRenderClass)([AMPEL[(0, vue_exports.unref)(deployState)], "mt-0.5 size-3.5 shrink-0 rounded-full"])}"${_scopeId}></span><p class="m-0" data-testid="presence-deploy-text"${_scopeId}>`);
										if ((0, vue_exports.unref)(data).mission.running) _push(`<!--[--><b class="text-ink"${_scopeId}>Lieber warten.</b> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).mission.running.title)} läuft gerade. <!--]-->`);
										else if ((0, vue_exports.unref)(counts).typing.length) _push(`<!--[--><b class="text-ink"${_scopeId}>Lieber kurz warten.</b> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(counts).typing.length === 1 ? "Eine Person tippt" : `${(0, vue_exports.unref)(counts).typing.length} Personen tippen`)} gerade: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(counts).typing.map((p) => `${p.callsign}${p.place ? ` (${(0, vue_exports.unref)(placeText)(crumbsOf(p.place.path), p.place.tab)})` : ""}`).join(", "))}. Ein Deploy startet das Portal neu; Missionsentwürfe speichern sich selbst, andere Eingaben nicht. <!--]-->`);
										else _push(`<!--[--><b class="text-ink"${_scopeId}>Guter Moment.</b> Niemand tippt gerade, keine Mission läuft. <!--]-->`);
										_push(`</p></div><ul class="m-0 flex list-disc flex-col gap-1 pl-5"${_scopeId}>`);
										if (!(0, vue_exports.unref)(data).mission.running) _push(`<li${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).mission.next ? `Nächste Mission: ${(0, vue_exports.unref)(data).mission.next.title}, ${(0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(data).mission.next.startsAt)}` : "Keine Mission geplant")}</li>`);
										else _push(`<!---->`);
										_push(`<li${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(pl((0, vue_exports.unref)(here).length, "Person", "Personen"))} im Portal, ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(counts).mission)} davon auf Missionsseiten</li></ul></div>`);
									} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-soft" }, [(0, vue_exports.createVNode)("div", { class: "flex items-start gap-3" }, [(0, vue_exports.createVNode)("span", { class: ["mt-0.5 size-3.5 shrink-0 rounded-full", AMPEL[(0, vue_exports.unref)(deployState)]] }, null, 2), (0, vue_exports.createVNode)("p", {
										class: "m-0",
										"data-testid": "presence-deploy-text"
									}, [(0, vue_exports.unref)(data).mission.running ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Lieber warten."), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).mission.running.title) + " läuft gerade. ", 1)], 64)) : (0, vue_exports.unref)(counts).typing.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Lieber kurz warten."), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(counts).typing.length === 1 ? "Eine Person tippt" : `${(0, vue_exports.unref)(counts).typing.length} Personen tippen`) + " gerade: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(counts).typing.map((p) => `${p.callsign}${p.place ? ` (${(0, vue_exports.unref)(placeText)(crumbsOf(p.place.path), p.place.tab)})` : ""}`).join(", ")) + ". Ein Deploy startet das Portal neu; Missionsentwürfe speichern sich selbst, andere Eingaben nicht. ", 1)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Guter Moment."), (0, vue_exports.createTextVNode)(" Niemand tippt gerade, keine Mission läuft. ")], 64))])]), (0, vue_exports.createVNode)("ul", { class: "m-0 flex list-disc flex-col gap-1 pl-5" }, [!(0, vue_exports.unref)(data).mission.running ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", { key: 0 }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).mission.next ? `Nächste Mission: ${(0, vue_exports.unref)(data).mission.next.title}, ${(0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(data).mission.next.startsAt)}` : "Keine Mission geplant"), 1)) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.createVNode)("li", null, (0, vue_exports.toDisplayString)(pl((0, vue_exports.unref)(here).length, "Person", "Personen")) + " im Portal, " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(counts).mission) + " davon auf Missionsseiten", 1)])])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "presence-chart" }, {
								head: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`VERLAUF · LETZTE 24 H`);
											else return [(0, vue_exports.createTextVNode)("VERLAUF · LETZTE 24 H")];
										}),
										_: 1
									}, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VERLAUF · LETZTE 24 H")]),
										_: 1
									})];
								}),
								aside: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>nur Anzahlen, keine Namen</span>`);
									else return [(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "nur Anzahlen, keine Namen")];
								}),
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<div class="flex flex-col gap-2 px-5 py-4"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(PresenceChart_default, { points: (0, vue_exports.unref)(data).chart }, null, _parent, _scopeId));
										_push(`<div class="flex flex-wrap gap-3.5 text-[12px] text-ink-muted"${_scopeId}><span${_scopeId}><i class="mr-1.5 inline-block h-0.75 w-3.5 rounded-full bg-accent align-middle"${_scopeId}></i>Im Portal (höchster Stand je 15 min)</span><span${_scopeId}><i class="mr-1.5 inline-block h-0.75 w-3.5 rounded-full bg-ink-dim align-middle"${_scopeId}></i>Ø gleiche Uhrzeit, 7 Tage davor</span></div></div>`);
									} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2 px-5 py-4" }, [(0, vue_exports.createVNode)(PresenceChart_default, { points: (0, vue_exports.unref)(data).chart }, null, 8, ["points"]), (0, vue_exports.createVNode)("div", { class: "flex flex-wrap gap-3.5 text-[12px] text-ink-muted" }, [(0, vue_exports.createVNode)("span", null, [(0, vue_exports.createVNode)("i", { class: "mr-1.5 inline-block h-0.75 w-3.5 rounded-full bg-accent align-middle" }), (0, vue_exports.createTextVNode)("Im Portal (höchster Stand je 15 min)")]), (0, vue_exports.createVNode)("span", null, [(0, vue_exports.createVNode)("i", { class: "mr-1.5 inline-block h-0.75 w-3.5 rounded-full bg-ink-dim align-middle" }), (0, vue_exports.createTextVNode)("Ø gleiche Uhrzeit, 7 Tage davor")])])])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
								label: "WAS ERFASST WIRD",
								"data-testid": "presence-privacy"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<div class="flex flex-col gap-4 px-5 py-4 text-[13px]"${_scopeId}><label class="flex cursor-pointer items-start gap-3"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Check_default, {
											checked: (0, vue_exports.unref)(data).settings.place,
											"data-testid": "presence-setting-place",
											onChange: ($event) => saveSettings({ place: $event.target.checked })
										}, null, _parent, _scopeId));
										_push(`<span${_scopeId}><b class="text-ink"${_scopeId}>Seite und Reiter erfassen</b><br${_scopeId}><span class="text-ink-muted"${_scopeId}>Aus = hier nur noch online/abwesend wie in 03 Mitglieder; Spuren werden sofort gelöscht.</span></span></label><label class="flex cursor-pointer items-start gap-3"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Check_default, {
											checked: (0, vue_exports.unref)(data).settings.log,
											"data-testid": "presence-setting-log",
											onChange: ($event) => saveSettings({ log: $event.target.checked })
										}, null, _parent, _scopeId));
										_push(`<span${_scopeId}><b class="text-ink"${_scopeId}>Aufrufe dieser Seite protokollieren</b><br${_scopeId}><span class="text-ink-muted"${_scopeId}>Wer „Im Portal“ geöffnet hat und wann (höchstens alle 10 min ein Eintrag).</span></span></label><div${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`ERFASST`);
												else return [(0, vue_exports.createTextVNode)("ERFASST")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<ul class="mt-1.5 mb-0 flex list-disc flex-col gap-1 pl-5 text-ink-soft"${_scopeId}><li${_scopeId}>Seite und Reiter als Name aus der Navigation, keine Inhalte und keine Eingaben</li><li${_scopeId}>„Tippt“ nur als Ja/Nein</li><li${_scopeId}>Gerätetyp, Browser-Familie, System, Fenstergröße, App ja/nein, Portal-Stand, Zahl der Abstürze</li><li${_scopeId}>Spur der letzten 30 min, danach gelöscht</li><li${_scopeId}>Verlauf nur als Anzahl je 15 min (ohne Namen), 30 Tage</li></ul></div><div${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`NICHT ERFASST`);
												else return [(0, vue_exports.createTextVNode)("NICHT ERFASST")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<ul class="mt-1.5 mb-0 flex list-disc flex-col gap-1 pl-5 text-ink-soft"${_scopeId}><li${_scopeId}>IP-Adresse, voller Browser-Kennstring, Klicks, Scrollen, Mausbewegungen</li><li${_scopeId}>Wessen Personalakte jemand ansieht (nur „anderes Mitglied“)</li><li${_scopeId}>Gäste auf der Startseite</li></ul></div>`);
										if ((0, vue_exports.unref)(data).settings.log && (0, vue_exports.unref)(data).views.length) _push(`<p class="m-0 text-[12px] text-ink-dim" data-testid="presence-views"${_scopeId}> Zuletzt angesehen: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).views.map((v) => `${v.callsign} ${(0, vue_exports.unref)(fmtSlotTime)(v.at)}`).join(" · "))}</p>`);
										else _push(`<!---->`);
										_push(`<p class="m-0 text-[12px] text-ink-dim"${_scopeId}> Sichtbar nur für Superuser. Mitglieder sehen weiter nur den Punkt. Steht in der Datenschutzerklärung (Abschnitt 6) und in der Datenauskunft. </p></div>`);
									} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4 px-5 py-4 text-[13px]" }, [
										(0, vue_exports.createVNode)("label", { class: "flex cursor-pointer items-start gap-3" }, [(0, vue_exports.createVNode)(Check_default, {
											checked: (0, vue_exports.unref)(data).settings.place,
											"data-testid": "presence-setting-place",
											onChange: ($event) => saveSettings({ place: $event.target.checked })
										}, null, 8, ["checked", "onChange"]), (0, vue_exports.createVNode)("span", null, [
											(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Seite und Reiter erfassen"),
											(0, vue_exports.createVNode)("br"),
											(0, vue_exports.createVNode)("span", { class: "text-ink-muted" }, "Aus = hier nur noch online/abwesend wie in 03 Mitglieder; Spuren werden sofort gelöscht.")
										])]),
										(0, vue_exports.createVNode)("label", { class: "flex cursor-pointer items-start gap-3" }, [(0, vue_exports.createVNode)(Check_default, {
											checked: (0, vue_exports.unref)(data).settings.log,
											"data-testid": "presence-setting-log",
											onChange: ($event) => saveSettings({ log: $event.target.checked })
										}, null, 8, ["checked", "onChange"]), (0, vue_exports.createVNode)("span", null, [
											(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Aufrufe dieser Seite protokollieren"),
											(0, vue_exports.createVNode)("br"),
											(0, vue_exports.createVNode)("span", { class: "text-ink-muted" }, "Wer „Im Portal“ geöffnet hat und wann (höchstens alle 10 min ein Eintrag).")
										])]),
										(0, vue_exports.createVNode)("div", null, [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ERFASST")]),
											_: 1
										}), (0, vue_exports.createVNode)("ul", { class: "mt-1.5 mb-0 flex list-disc flex-col gap-1 pl-5 text-ink-soft" }, [
											(0, vue_exports.createVNode)("li", null, "Seite und Reiter als Name aus der Navigation, keine Inhalte und keine Eingaben"),
											(0, vue_exports.createVNode)("li", null, "„Tippt“ nur als Ja/Nein"),
											(0, vue_exports.createVNode)("li", null, "Gerätetyp, Browser-Familie, System, Fenstergröße, App ja/nein, Portal-Stand, Zahl der Abstürze"),
											(0, vue_exports.createVNode)("li", null, "Spur der letzten 30 min, danach gelöscht"),
											(0, vue_exports.createVNode)("li", null, "Verlauf nur als Anzahl je 15 min (ohne Namen), 30 Tage")
										])]),
										(0, vue_exports.createVNode)("div", null, [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("NICHT ERFASST")]),
											_: 1
										}), (0, vue_exports.createVNode)("ul", { class: "mt-1.5 mb-0 flex list-disc flex-col gap-1 pl-5 text-ink-soft" }, [
											(0, vue_exports.createVNode)("li", null, "IP-Adresse, voller Browser-Kennstring, Klicks, Scrollen, Mausbewegungen"),
											(0, vue_exports.createVNode)("li", null, "Wessen Personalakte jemand ansieht (nur „anderes Mitglied“)"),
											(0, vue_exports.createVNode)("li", null, "Gäste auf der Startseite")
										])]),
										(0, vue_exports.unref)(data).settings.log && (0, vue_exports.unref)(data).views.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 0,
											class: "m-0 text-[12px] text-ink-dim",
											"data-testid": "presence-views"
										}, " Zuletzt angesehen: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).views.map((v) => `${v.callsign} ${(0, vue_exports.unref)(fmtSlotTime)(v.at)}`).join(" · ")), 1)) : (0, vue_exports.createCommentVNode)("", true),
										(0, vue_exports.createVNode)("p", { class: "m-0 text-[12px] text-ink-dim" }, " Sichtbar nur für Superuser. Mitglieder sehen weiter nur den Punkt. Steht in der Datenschutzerklärung (Abschnitt 6) und in der Datenauskunft. ")
									])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div></div></div>`);
						} else _push(`<!---->`);
						if ((0, vue_exports.unref)(open) && (0, vue_exports.unref)(data)) {
							_push(`<!--[--><div class="fixed inset-0 z-40 bg-black/50" aria-hidden="true"${_scopeId}></div>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(PresenceDrawer_default, {
								p: (0, vue_exports.unref)(open),
								me: (0, vue_exports.unref)(data).me,
								missions: (0, vue_exports.unref)(data).missions,
								"place-on": (0, vue_exports.unref)(data).settings.place,
								busy: (0, vue_exports.unref)(busy),
								onClose: ($event) => openId.value = null,
								onNudge: ($event) => nudge([(0, vue_exports.unref)(open).id])
							}, null, _parent, _scopeId));
							_push(`<!--]-->`);
						} else _push(`<!---->`);
					} else return [(0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message), 1)) : (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-5"
					}, [
						(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-start justify-between gap-3" }, [(0, vue_exports.createVNode)("p", { class: "m-0 max-w-[820px] text-[14px] text-ink-soft" }, [
							(0, vue_exports.createTextVNode)(" Wer gerade im Portal ist, "),
							(0, vue_exports.createVNode)("b", { class: "text-ink" }, "auf welcher Seite und in welchem Reiter"),
							(0, vue_exports.createTextVNode)(". Gemeldet wird beim Seitenwechsel und mit dem Herzschlag jede Minute; die Liste fragt alle 10 s nach. Klick auf eine Person zeigt ihre Spur der letzten 30 Minuten. ")
						]), (0, vue_exports.createVNode)("button", {
							type: "button",
							class: "inline-flex cursor-pointer items-center gap-2 rounded-xs border border-line-strong bg-transparent px-3 py-2.5 font-mono text-[12px] leading-none text-ink-muted hover:border-accent",
							"aria-pressed": (0, vue_exports.unref)(paused),
							"data-testid": "presence-pause",
							onClick: ($event) => paused.value = !(0, vue_exports.unref)(paused)
						}, [(0, vue_exports.createVNode)("span", { class: ["size-2 rounded-full", (0, vue_exports.unref)(paused) ? "bg-ink-dim" : "bg-ok-text motion-safe:animate-pulse"] }, null, 2), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(paused) ? "ANGEHALTEN · WEITER" : `LIVE · VOR ${(0, vue_exports.unref)(updated)} S`), 1)], 8, ["aria-pressed", "onClick"])]),
						(0, vue_exports.createVNode)("div", {
							class: "grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3",
							"data-testid": "presence-tiles"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList([
							{
								key: "online",
								label: "Online",
								value: (0, vue_exports.unref)(counts).online,
								sub: "aktiv in den letzten 5 min",
								state: "ok"
							},
							{
								key: "idle",
								label: "Abwesend",
								value: (0, vue_exports.unref)(counts).idle,
								sub: "Fenster offen, keine Eingabe",
								state: (0, vue_exports.unref)(counts).idle ? "warn" : "ok"
							},
							{
								key: "day",
								label: "Letzte 24 h",
								value: (0, vue_exports.unref)(data).day.people,
								sub: (0, vue_exports.unref)(data).day.peak ? `Spitze ${(0, vue_exports.unref)(data).day.peak}${(0, vue_exports.unref)(data).day.peakAt ? ` um ${(0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).day.peakAt)}` : ""}` : "noch kein Verlauf",
								state: "run"
							},
							{
								key: "old",
								label: "Alter Stand",
								value: (0, vue_exports.unref)(counts).old.length,
								sub: (0, vue_exports.unref)(counts).old.length ? "laden das Portal noch mit dem alten Stand" : "alle auf dem laufenden Stand",
								state: (0, vue_exports.unref)(counts).old.length ? "warn" : "ok"
							},
							{
								key: "typing",
								label: "Tippen gerade",
								value: (0, vue_exports.unref)(counts).typing.length,
								sub: (0, vue_exports.unref)(counts).typing.length ? (0, vue_exports.unref)(counts).typing.map((p) => p.callsign).join(", ") : "keine offenen Eingaben",
								state: (0, vue_exports.unref)(counts).typing.length ? "warn" : "ok"
							},
							{
								key: "pages",
								label: "Auf Missionsseiten",
								value: (0, vue_exports.unref)(counts).mission,
								sub: "Slotliste, Briefing, AAR …",
								state: "run"
							},
							{
								key: "mobile",
								label: "Handy & Tablet",
								value: (0, vue_exports.unref)(counts).mobile,
								sub: `${(0, vue_exports.unref)(counts).devices.map(([d, n]) => `${n} ${(0, vue_exports.unref)(PRESENCE_DEVICE_LABEL)[d]}`).join(" · ") || "–"} · ${(0, vue_exports.unref)(counts).app} als App`,
								state: "run"
							},
							{
								key: "errors",
								label: "Fehler in Sitzungen",
								value: (0, vue_exports.unref)(counts).errors.length,
								sub: (0, vue_exports.unref)(counts).errors.length ? "mit Absturz in einem offenen Tab" : "keine Abstürze",
								state: (0, vue_exports.unref)(counts).errors.length ? "err" : "ok"
							}
						], (t) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
								key: t.key,
								type: "button",
								class: ["flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-md border border-l-[3px] border-line bg-surface-200 px-4 py-3.5 text-left font-sans text-inherit hover:border-accent", {
									ok: "border-l-ok-text",
									warn: "border-l-warn",
									err: "border-l-danger-text",
									run: "border-l-accent"
								}[t.state]],
								"data-testid": `presence-tile-${t.key}`,
								onClick: ($event) => t.key === "pages" ? (view.value = "pages", filter.value = "all") : [
									"online",
									"idle",
									"old",
									"typing"
								].includes(t.key) ? (view.value = "people", filter.value = t.key) : t.key === "errors" && (0, vue_exports.unref)(counts).errors[0] ? openId.value = (0, vue_exports.unref)(counts).errors[0].id : null
							}, [
								(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(t.label), 1)]),
									_: 2
								}, 1024),
								(0, vue_exports.createVNode)("span", { class: "font-display text-[30px] leading-none font-bold text-ink uppercase" }, (0, vue_exports.toDisplayString)(t.value), 1),
								(0, vue_exports.createVNode)("span", { class: "text-[12px] leading-[1.4] break-words text-ink-muted" }, (0, vue_exports.toDisplayString)(t.sub), 1)
							], 10, ["data-testid", "onClick"]);
						}), 128))]),
						(0, vue_exports.unref)(counts).old.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex flex-wrap items-center gap-3 rounded-md border border-warn bg-warn-soft px-5 py-3 text-[14px]",
							"data-testid": "presence-old"
						}, [
							(0, vue_exports.createVNode)("span", { class: "size-2.5 shrink-0 rounded-full bg-warn" }),
							(0, vue_exports.createVNode)("span", { class: "min-w-[240px] flex-1 text-ink-soft" }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)(pl((0, vue_exports.unref)(counts).old.length, "Person läuft", "Personen laufen")) + " noch mit dem alten Stand", 1), (0, vue_exports.createTextVNode)(" (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(counts).old.map((p) => p.callsign).join(", ")) + "). Bis sie neu laden, fehlen ihnen neue Knöpfe, und alte Seitenteile können abstürzen. ", 1)]),
							(0, vue_exports.unref)(counts).old.every((p) => p.nudged) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
								key: 0,
								variant: "free"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Aufgefordert ")]),
								_: 1
							})) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
								key: 1,
								variant: "warn",
								size: "s",
								disabled: (0, vue_exports.unref)(busy),
								"data-testid": "presence-nudge",
								onClick: ($event) => nudge()
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Zum Neuladen auffordern ")]),
								_: 1
							}, 8, ["disabled", "onClick"]))
						])) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)("div", { class: "grid items-start gap-4 min-[1200px]:grid-cols-[minmax(0,1.65fr)_minmax(340px,1fr)]" }, [(0, vue_exports.createVNode)(Card_default, { "data-testid": "presence-list" }, {
							head: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(view) === "people" ? "WER IST DA" : "WO SIND DIE LEUTE"), 1)]),
								_: 1
							})]),
							aside: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(here).length) + " im Portal · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(counts).off) + " kürzlich weg", 1)]),
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-3 border-b border-line px-5 py-3" }, [
								(0, vue_exports.createVNode)("div", {
									class: "flex gap-1.5",
									role: "group",
									"aria-label": "Ansicht"
								}, [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList([{
									key: "people",
									label: "Nach Person"
								}, {
									key: "pages",
									label: "Nach Seite"
								}], (v) => {
									return (0, vue_exports.createVNode)("button", {
										key: v.key,
										type: "button",
										"aria-pressed": (0, vue_exports.unref)(view) === v.key,
										class: BTN,
										"data-testid": `presence-view-${v.key}`,
										onClick: ($event) => view.value = v.key
									}, (0, vue_exports.toDisplayString)(v.label), 9, [
										"aria-pressed",
										"data-testid",
										"onClick"
									]);
								}), 64))]),
								(0, vue_exports.createVNode)("div", {
									class: "flex flex-wrap gap-1.5",
									role: "group",
									"aria-label": "Filter"
								}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(FILTERS), (f) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
										key: f.key,
										type: "button",
										"aria-pressed": (0, vue_exports.unref)(filter) === f.key,
										class: BTN,
										"data-testid": `presence-filter-${f.key}`,
										onClick: ($event) => filter.value = f.key
									}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.label) + " ", 1), (0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(f.n), 1)], 8, [
										"aria-pressed",
										"data-testid",
										"onClick"
									]);
								}), 128))]),
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(q),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
									type: "search",
									placeholder: "Rufname oder Seite",
									"aria-label": "Rufname oder Seite suchen",
									class: "ml-auto min-w-[200px]"
								}, null, 8, ["modelValue", "onUpdate:modelValue"])
							]), !(0, vue_exports.unref)(shown).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(filter) === "all" && !(0, vue_exports.unref)(q) ? "Gerade ist niemand im Portal." : "Niemand passt zum Filter."), 1)) : (0, vue_exports.unref)(view) === "people" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: 1,
								class: "overflow-x-auto"
							}, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", { class: "text-left font-mono text-[10.5px] tracking-[0.12em] text-ink-dim uppercase" }, [
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-medium" }, " Person "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-medium" }, " Wo "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-medium whitespace-nowrap" }, " Hier seit "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-medium max-[899px]:hidden" }, " Gerät "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-medium" }, " Hinweise ")
							])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(shown), (p) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
									key: p.id,
									class: ["cursor-pointer border-t border-line align-top hover:bg-surface-300 aria-selected:bg-accent-soft", p.state === "offline" ? "opacity-60" : ""],
									"aria-selected": (0, vue_exports.unref)(openId) === p.id,
									"data-testid": "presence-row",
									onClick: ($event) => openId.value = p.id
								}, [
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5" }, [(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2.5" }, [(0, vue_exports.createVNode)(PresenceDot_default, {
										state: p.state,
										"last-seen-at": p.lastSeenAt
									}, null, 8, ["state", "last-seen-at"]), (0, vue_exports.createVNode)("div", { class: "min-w-0" }, [(0, vue_exports.createVNode)("b", {
										class: "text-[14px] font-semibold whitespace-nowrap text-ink",
										"data-testid": "presence-name"
									}, (0, vue_exports.toDisplayString)(p.callsign), 1), (0, vue_exports.createVNode)("div", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)(p.rank?.name ?? "ohne Rang"), 1)])])]),
									(0, vue_exports.createVNode)("td", {
										class: "px-3 py-2.5",
										"data-testid": "presence-place"
									}, [p.state === "offline" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 0,
										class: "text-[12px] text-ink-dim"
									}, "zuletzt: " + (0, vue_exports.toDisplayString)(p.place ? (0, vue_exports.unref)(placeText)(crumbsOf(p.place.path), p.place.tab) : "–"), 1)) : p.place ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createVNode)(PresencePlace_default, { crumbs: crumbsOf(p.place.path) }, null, 8, ["crumbs"]), p.place.tab ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", { key: 0 }, [(0, vue_exports.createVNode)("span", {
										class: "mt-1 inline-flex rounded-xs bg-accent-soft px-1.75 py-px font-mono text-[11px] text-accent-text",
										"data-testid": "presence-tab"
									}, (0, vue_exports.toDisplayString)(p.place.tab), 1)])) : (0, vue_exports.createCommentVNode)("", true)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 2,
										class: "text-[12px] text-ink-dim"
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).settings.place ? "Ort noch nicht gemeldet" : "Erfassung aus"), 1))]),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 whitespace-nowrap" }, [p.state === "offline" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 0,
										class: "font-mono text-[12px] text-ink-muted"
									}, "weg seit " + (0, vue_exports.toDisplayString)(dur(p.lastSeenAt)), 1)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createVNode)("span", { class: "font-mono text-[12px] text-ink" }, (0, vue_exports.toDisplayString)(p.place ? dur(p.place.at) : "–"), 1), (0, vue_exports.createVNode)("div", { class: "text-[12px] text-ink-dim" }, " Sitzung " + (0, vue_exports.toDisplayString)(dur(p.startedAt)), 1)], 64))]),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 max-[899px]:hidden" }, [(0, vue_exports.createVNode)("span", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(PRESENCE_DEVICE_LABEL)[p.device]), 1), (0, vue_exports.createVNode)("div", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)(p.browser || "–") + (0, vue_exports.toDisplayString)(p.app ? " · App" : ""), 1)]),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5" }, [(0, vue_exports.createVNode)(PresenceBadges_default, {
										p,
										me: (0, vue_exports.unref)(data).me
									}, null, 8, ["p", "me"])])
								], 10, ["aria-selected", "onClick"]);
							}), 128))])])])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: 2,
								class: "flex flex-col",
								"data-testid": "presence-tree"
							}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(tree), (a) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
									key: a.label,
									class: "border-t border-line px-5 py-3 first:border-t-0"
								}, [(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2.5 text-[14px] font-semibold text-ink" }, [
									(0, vue_exports.createVNode)("span", { class: "min-w-[170px]" }, (0, vue_exports.toDisplayString)(a.label), 1),
									(0, vue_exports.createVNode)("span", { class: "h-1.5 max-w-[220px] flex-1 overflow-hidden rounded-full bg-surface-300" }, [(0, vue_exports.createVNode)("span", {
										class: "block h-full rounded-full bg-accent",
										style: { width: `${Math.round(a.share * 100)}%` }
									}, null, 4)]),
									(0, vue_exports.createVNode)("span", { class: "min-w-6 text-right font-display text-[20px] font-bold" }, (0, vue_exports.toDisplayString)(a.n), 1)
								]), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(a.pages, (pg) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
										key: pg.crumbs.map((c) => c.label).join(">"),
										class: "mt-2 ml-3.5 border-l border-line-strong pl-3"
									}, [(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2 text-[13px] text-ink-soft" }, [(0, vue_exports.createVNode)(PresencePlace_default, {
										crumbs: pg.crumbs,
										short: ""
									}, null, 8, ["crumbs"]), (0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(pg.n), 1)]), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(pg.tabs, ([tab, list]) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
											key: tab,
											class: "mt-1.5 ml-1 flex items-start gap-2 text-[12px]"
										}, [tab ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
											key: 0,
											class: "inline-flex rounded-xs bg-accent-soft px-1.75 py-px font-mono text-[11px] text-accent-text"
										}, (0, vue_exports.toDisplayString)(tab), 1)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
											key: 1,
											class: "min-w-[60px] text-ink-dim"
										}, "ohne Reiter")), (0, vue_exports.createVNode)("span", { class: "flex flex-wrap gap-1" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(list, (p) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
												key: p.id,
												type: "button",
												class: "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-bg py-px pr-2 pl-1.5 font-sans text-[12px] text-ink hover:border-accent",
												"data-testid": "presence-person",
												onClick: ($event) => openId.value = p.id
											}, [
												(0, vue_exports.createVNode)(PresenceDot_default, { state: p.state }, null, 8, ["state"]),
												(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(p.callsign), 1),
												p.typing ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Glyph_default, {
													key: 0,
													name: "pencil"
												})) : (0, vue_exports.createCommentVNode)("", true)
											], 8, ["onClick"]);
										}), 128))])]);
									}), 128))]);
								}), 128))]);
							}), 128))]))]),
							_: 1
						}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4" }, [
							(0, vue_exports.createVNode)(Card_default, {
								label: "DEPLOY-ZEITPUNKT",
								"data-testid": "presence-deploy"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-soft" }, [(0, vue_exports.createVNode)("div", { class: "flex items-start gap-3" }, [(0, vue_exports.createVNode)("span", { class: ["mt-0.5 size-3.5 shrink-0 rounded-full", AMPEL[(0, vue_exports.unref)(deployState)]] }, null, 2), (0, vue_exports.createVNode)("p", {
									class: "m-0",
									"data-testid": "presence-deploy-text"
								}, [(0, vue_exports.unref)(data).mission.running ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Lieber warten."), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).mission.running.title) + " läuft gerade. ", 1)], 64)) : (0, vue_exports.unref)(counts).typing.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Lieber kurz warten."), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(counts).typing.length === 1 ? "Eine Person tippt" : `${(0, vue_exports.unref)(counts).typing.length} Personen tippen`) + " gerade: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(counts).typing.map((p) => `${p.callsign}${p.place ? ` (${(0, vue_exports.unref)(placeText)(crumbsOf(p.place.path), p.place.tab)})` : ""}`).join(", ")) + ". Ein Deploy startet das Portal neu; Missionsentwürfe speichern sich selbst, andere Eingaben nicht. ", 1)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Guter Moment."), (0, vue_exports.createTextVNode)(" Niemand tippt gerade, keine Mission läuft. ")], 64))])]), (0, vue_exports.createVNode)("ul", { class: "m-0 flex list-disc flex-col gap-1 pl-5" }, [!(0, vue_exports.unref)(data).mission.running ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", { key: 0 }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).mission.next ? `Nächste Mission: ${(0, vue_exports.unref)(data).mission.next.title}, ${(0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(data).mission.next.startsAt)}` : "Keine Mission geplant"), 1)) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.createVNode)("li", null, (0, vue_exports.toDisplayString)(pl((0, vue_exports.unref)(here).length, "Person", "Personen")) + " im Portal, " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(counts).mission) + " davon auf Missionsseiten", 1)])])]),
								_: 1
							}),
							(0, vue_exports.createVNode)(Card_default, { "data-testid": "presence-chart" }, {
								head: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VERLAUF · LETZTE 24 H")]),
									_: 1
								})]),
								aside: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "nur Anzahlen, keine Namen")]),
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2 px-5 py-4" }, [(0, vue_exports.createVNode)(PresenceChart_default, { points: (0, vue_exports.unref)(data).chart }, null, 8, ["points"]), (0, vue_exports.createVNode)("div", { class: "flex flex-wrap gap-3.5 text-[12px] text-ink-muted" }, [(0, vue_exports.createVNode)("span", null, [(0, vue_exports.createVNode)("i", { class: "mr-1.5 inline-block h-0.75 w-3.5 rounded-full bg-accent align-middle" }), (0, vue_exports.createTextVNode)("Im Portal (höchster Stand je 15 min)")]), (0, vue_exports.createVNode)("span", null, [(0, vue_exports.createVNode)("i", { class: "mr-1.5 inline-block h-0.75 w-3.5 rounded-full bg-ink-dim align-middle" }), (0, vue_exports.createTextVNode)("Ø gleiche Uhrzeit, 7 Tage davor")])])])]),
								_: 1
							}),
							(0, vue_exports.createVNode)(Card_default, {
								label: "WAS ERFASST WIRD",
								"data-testid": "presence-privacy"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4 px-5 py-4 text-[13px]" }, [
									(0, vue_exports.createVNode)("label", { class: "flex cursor-pointer items-start gap-3" }, [(0, vue_exports.createVNode)(Check_default, {
										checked: (0, vue_exports.unref)(data).settings.place,
										"data-testid": "presence-setting-place",
										onChange: ($event) => saveSettings({ place: $event.target.checked })
									}, null, 8, ["checked", "onChange"]), (0, vue_exports.createVNode)("span", null, [
										(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Seite und Reiter erfassen"),
										(0, vue_exports.createVNode)("br"),
										(0, vue_exports.createVNode)("span", { class: "text-ink-muted" }, "Aus = hier nur noch online/abwesend wie in 03 Mitglieder; Spuren werden sofort gelöscht.")
									])]),
									(0, vue_exports.createVNode)("label", { class: "flex cursor-pointer items-start gap-3" }, [(0, vue_exports.createVNode)(Check_default, {
										checked: (0, vue_exports.unref)(data).settings.log,
										"data-testid": "presence-setting-log",
										onChange: ($event) => saveSettings({ log: $event.target.checked })
									}, null, 8, ["checked", "onChange"]), (0, vue_exports.createVNode)("span", null, [
										(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Aufrufe dieser Seite protokollieren"),
										(0, vue_exports.createVNode)("br"),
										(0, vue_exports.createVNode)("span", { class: "text-ink-muted" }, "Wer „Im Portal“ geöffnet hat und wann (höchstens alle 10 min ein Eintrag).")
									])]),
									(0, vue_exports.createVNode)("div", null, [(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ERFASST")]),
										_: 1
									}), (0, vue_exports.createVNode)("ul", { class: "mt-1.5 mb-0 flex list-disc flex-col gap-1 pl-5 text-ink-soft" }, [
										(0, vue_exports.createVNode)("li", null, "Seite und Reiter als Name aus der Navigation, keine Inhalte und keine Eingaben"),
										(0, vue_exports.createVNode)("li", null, "„Tippt“ nur als Ja/Nein"),
										(0, vue_exports.createVNode)("li", null, "Gerätetyp, Browser-Familie, System, Fenstergröße, App ja/nein, Portal-Stand, Zahl der Abstürze"),
										(0, vue_exports.createVNode)("li", null, "Spur der letzten 30 min, danach gelöscht"),
										(0, vue_exports.createVNode)("li", null, "Verlauf nur als Anzahl je 15 min (ohne Namen), 30 Tage")
									])]),
									(0, vue_exports.createVNode)("div", null, [(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("NICHT ERFASST")]),
										_: 1
									}), (0, vue_exports.createVNode)("ul", { class: "mt-1.5 mb-0 flex list-disc flex-col gap-1 pl-5 text-ink-soft" }, [
										(0, vue_exports.createVNode)("li", null, "IP-Adresse, voller Browser-Kennstring, Klicks, Scrollen, Mausbewegungen"),
										(0, vue_exports.createVNode)("li", null, "Wessen Personalakte jemand ansieht (nur „anderes Mitglied“)"),
										(0, vue_exports.createVNode)("li", null, "Gäste auf der Startseite")
									])]),
									(0, vue_exports.unref)(data).settings.log && (0, vue_exports.unref)(data).views.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 0,
										class: "m-0 text-[12px] text-ink-dim",
										"data-testid": "presence-views"
									}, " Zuletzt angesehen: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).views.map((v) => `${v.callsign} ${(0, vue_exports.unref)(fmtSlotTime)(v.at)}`).join(" · ")), 1)) : (0, vue_exports.createCommentVNode)("", true),
									(0, vue_exports.createVNode)("p", { class: "m-0 text-[12px] text-ink-dim" }, " Sichtbar nur für Superuser. Mitglieder sehen weiter nur den Punkt. Steht in der Datenschutzerklärung (Abschnitt 6) und in der Datenauskunft. ")
								])]),
								_: 1
							})
						])])
					])) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.unref)(open) && (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createVNode)("div", {
						class: "fixed inset-0 z-40 bg-black/50",
						"aria-hidden": "true",
						onClick: ($event) => openId.value = null
					}, null, 8, ["onClick"]), (0, vue_exports.createVNode)(PresenceDrawer_default, {
						p: (0, vue_exports.unref)(open),
						me: (0, vue_exports.unref)(data).me,
						missions: (0, vue_exports.unref)(data).missions,
						"place-on": (0, vue_exports.unref)(data).settings.place,
						busy: (0, vue_exports.unref)(busy),
						onClose: ($event) => openId.value = null,
						onNudge: ($event) => nudge([(0, vue_exports.unref)(open).id])
					}, null, 8, [
						"p",
						"me",
						"missions",
						"place-on",
						"busy",
						"onClose",
						"onNudge"
					])], 64)) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/im-portal.vue
var _sfc_setup = im_portal_vue_vue_type_script_setup_true_lang_default.setup;
im_portal_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/im-portal.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var im_portal_default = im_portal_vue_vue_type_script_setup_true_lang_default;

export { im_portal_default as default };
//# sourceMappingURL=im-portal-DdqLecSC.mjs.map

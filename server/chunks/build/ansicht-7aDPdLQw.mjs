import { P as PortalPage_default } from './PortalPage-CAyjgVSO.mjs';
import { v as vue_exports, u as useSeoMeta, a as useRoute, c as useToast, d as useViewAs, $ as $fetch$1, e as viewAsMinutesLeft, s as server_renderer_exports, B as Button_default, f as ssrRenderList, r as renderList, C as Chip_default, V as VIEW_AS_END_TEXT } from '../virtual/entry.mjs';
import { u as useFetch, L as Label_default } from './Label-DPJgve_-.mjs';
import { u as useAsyncData } from './asyncData-eM90hhfx.mjs';
import { N as Notice_default } from './Notice-9OWhwVjJ.mjs';
import { C as Card_default } from './Card-et5gkEb7.mjs';
import { I as Input_default } from './Input-_IgyprrZ.mjs';
import { a as apiError, f as fmtWhen } from './format-D9GGgBv1.mjs';
import './useNotifications-LIJBtyXb.mjs';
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
import './Icon-BNb5r-MO.mjs';

// app/pages/entwickler/ansicht.vue?vue&type=script&setup=true&lang.ts
var ansicht_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "ansicht",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Als Mitglied ansehen · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const route = useRoute();
		const toast = useToast();
		const { end } = useViewAs();
		const { data, error } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/dev/view-as", "$4JDIAam3PV")), __temp = await __temp, __restore(), __temp);
		const active = (0, vue_exports.computed)(() => data.value?.active ?? null);
		const expired = (0, vue_exports.computed)(() => route.query.abgelaufen === "1" && !active.value);
		const q = (0, vue_exports.ref)(typeof route.query.q === "string" ? route.query.q : "");
		const query = (0, vue_exports.ref)(q.value.trim());
		let debounce;
		(0, vue_exports.watch)(q, (v) => {
			clearTimeout(debounce);
			debounce = setTimeout(() => query.value = v.trim(), 250);
		});
		const { data: found, status: searchStatus } = useFetch("/api/dev/view-as/members", {
			query: { q: query },
			server: false,
			immediate: !active.value,
			default: () => ({ members: [] })
		}, "$U-0-aCsNnp");
		const members = (0, vue_exports.computed)(() => found.value.members);
		const picked = (0, vue_exports.ref)(null);
		(0, vue_exports.watch)(members, (list) => {
			if (picked.value === null || !list.some((m) => m.id === picked.value)) picked.value = list[0]?.id ?? null;
		});
		const { data: preview, status: previewStatus, error: previewError } = useAsyncData("dev-view-as-preview", () => picked.value ? $fetch$1(`/api/dev/view-as/${picked.value}`) : Promise.resolve(null), {
			server: false,
			watch: [picked]
		});
		const starting = (0, vue_exports.ref)(false);
		async function start() {
			if (!preview.value) return;
			starting.value = true;
			try {
				await $fetch$1("/api/dev/view-as/start", {
					method: "POST",
					body: { memberId: preview.value.id }
				});
				(void 0).location.assign("/portal");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
				starting.value = false;
			}
		}
		const ending = (0, vue_exports.ref)(false);
		async function onEnd() {
			ending.value = true;
			await end();
		}
		const now = (0, vue_exports.ref)(Date.now());
		const left = (0, vue_exports.computed)(() => active.value ? viewAsMinutesLeft(active.value.until, new Date(now.value)) : 0);
		const endText = (r) => r ? VIEW_AS_END_TEXT[r] ?? r : "";
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "Als Mitglied ansehen" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
						else if ((0, vue_exports.unref)(data)) {
							_push(`<div class="flex flex-col gap-5"${_scopeId}><p class="m-0 max-w-[760px] text-[14px] text-ink-soft"${_scopeId}> Öffnet das <b class="text-ink"${_scopeId}>Einsatzportal mit den Rechten einer Person</b>: dieselben Menüs, Knöpfe, Slotfreigaben und Seiten. Nur lesend, damit man Meldungen wie „bei mir fehlt der Knopf“ nachstellen kann. </p>`);
							if ((0, vue_exports.unref)(expired)) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
								variant: "warn",
								"data-testid": "view-as-expired"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Die Ansicht ist nach ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).minutes)} Minuten abgelaufen. Du bist wieder du selbst. `);
									else return [(0, vue_exports.createTextVNode)(" Die Ansicht ist nach " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).minutes) + " Minuten abgelaufen. Du bist wieder du selbst. ", 1)];
								}),
								_: 1
							}, _parent, _scopeId));
							else _push(`<!---->`);
							if ((0, vue_exports.unref)(active)) _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
								class: "border-warn",
								"data-testid": "view-as-active"
							}, {
								head: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, { class: "text-warn-text" }, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` ANSICHT LÄUFT `);
											else return [(0, vue_exports.createTextVNode)(" ANSICHT LÄUFT ")];
										}),
										_: 1
									}, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Label_default, { class: "text-warn-text" }, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" ANSICHT LÄUFT ")]),
										_: 1
									})];
								}),
								aside: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`<span class="font-mono text-[11px] text-ink-muted"${_scopeId}>noch ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(left))} min</span>`);
									else return [(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] text-ink-muted" }, "noch " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(left)) + " min", 1)];
								}),
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<div class="flex flex-col gap-3 px-5 py-4 text-[14px] text-ink-soft"${_scopeId}><p class="m-0"${_scopeId}> Du siehst das Portal gerade als <b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(active).callsign)}</b>, seit ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(active).startedAt))}. Das Entwicklerportal ist so lange zu; nach dem Beenden bist du wieder du selbst. </p><div class="flex flex-wrap gap-2"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											to: "/portal",
											variant: "secondary"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Weiter ansehen `);
												else return [(0, vue_exports.createTextVNode)(" Weiter ansehen ")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											variant: "warn",
											disabled: (0, vue_exports.unref)(ending),
											"data-testid": "view-as-end-page",
											onClick: onEnd
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Ansicht beenden `);
												else return [(0, vue_exports.createTextVNode)(" Ansicht beenden ")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`</div></div>`);
									} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4 text-[14px] text-ink-soft" }, [(0, vue_exports.createVNode)("p", { class: "m-0" }, [
										(0, vue_exports.createTextVNode)(" Du siehst das Portal gerade als "),
										(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(active).callsign), 1),
										(0, vue_exports.createTextVNode)(", seit " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(active).startedAt)) + ". Das Entwicklerportal ist so lange zu; nach dem Beenden bist du wieder du selbst. ", 1)
									]), (0, vue_exports.createVNode)("div", { class: "flex flex-wrap gap-2" }, [(0, vue_exports.createVNode)(Button_default, {
										to: "/portal",
										variant: "secondary"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Weiter ansehen ")]),
										_: 1
									}), (0, vue_exports.createVNode)(Button_default, {
										variant: "warn",
										disabled: (0, vue_exports.unref)(ending),
										"data-testid": "view-as-end-page",
										onClick: onEnd
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Ansicht beenden ")]),
										_: 1
									}, 8, ["disabled"])])])];
								}),
								_: 1
							}, _parent, _scopeId));
							else {
								_push(`<div class="grid items-start gap-4 min-[1000px]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { label: "PERSON WÄHLEN" }, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push(`<div class="px-5 pt-4 pb-3"${_scopeId}>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
												modelValue: (0, vue_exports.unref)(q),
												"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
												type: "search",
												placeholder: "Rufname suchen",
												"aria-label": "Rufname suchen",
												class: "w-full",
												"data-testid": "view-as-search"
											}, null, _parent, _scopeId));
											_push(`</div>`);
											if ((0, vue_exports.unref)(searchStatus) !== "pending" && !(0, vue_exports.unref)(members).length) _push(`<p class="m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"${_scopeId}> Niemand gefunden. </p>`);
											else {
												_push(`<ul class="m-0 flex list-none flex-col p-0"${_scopeId}><!--[-->`);
												ssrRenderList((0, vue_exports.unref)(members), (m) => {
													_push(`<li${_scopeId}><button type="button" class="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 border-0 border-t border-line bg-transparent px-5 py-2.5 text-left font-sans text-inherit hover:bg-surface-300 aria-pressed:bg-accent-soft aria-pressed:shadow-[inset_3px_0_0_var(--accent)]"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", (0, vue_exports.unref)(picked) === m.id)} data-testid="view-as-person"${_scopeId}><b class="truncate text-[14px] font-semibold text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(m.callsign)}</b><span class="text-right text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(m.orgUnit ?? "Ohne Zuordnung")}</span><span class="col-span-2 text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(m.rank ?? "ohne Rang")}</span></button></li>`);
												});
												_push(`<!--]--></ul>`);
											}
											_push(`<p class="m-0 border-t border-line px-5 py-3 text-[12px] text-ink-dim"${_scopeId}> Andere Superuser und Entlassene stehen nicht in der Liste. </p>`);
										} else return [
											(0, vue_exports.createVNode)("div", { class: "px-5 pt-4 pb-3" }, [(0, vue_exports.createVNode)(Input_default, {
												modelValue: (0, vue_exports.unref)(q),
												"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
												type: "search",
												placeholder: "Rufname suchen",
												"aria-label": "Rufname suchen",
												class: "w-full",
												"data-testid": "view-as-search"
											}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
											(0, vue_exports.unref)(searchStatus) !== "pending" && !(0, vue_exports.unref)(members).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
												key: 0,
												class: "m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"
											}, " Niemand gefunden. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
												key: 1,
												class: "m-0 flex list-none flex-col p-0"
											}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(members), (m) => {
												return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", { key: m.id }, [(0, vue_exports.createVNode)("button", {
													type: "button",
													class: "grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 border-0 border-t border-line bg-transparent px-5 py-2.5 text-left font-sans text-inherit hover:bg-surface-300 aria-pressed:bg-accent-soft aria-pressed:shadow-[inset_3px_0_0_var(--accent)]",
													"aria-pressed": (0, vue_exports.unref)(picked) === m.id,
													"data-testid": "view-as-person",
													onClick: ($event) => picked.value = m.id
												}, [
													(0, vue_exports.createVNode)("b", { class: "truncate text-[14px] font-semibold text-ink" }, (0, vue_exports.toDisplayString)(m.callsign), 1),
													(0, vue_exports.createVNode)("span", { class: "text-right text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)(m.orgUnit ?? "Ohne Zuordnung"), 1),
													(0, vue_exports.createVNode)("span", { class: "col-span-2 text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)(m.rank ?? "ohne Rang"), 1)
												], 8, ["aria-pressed", "onClick"])]);
											}), 128))])),
											(0, vue_exports.createVNode)("p", { class: "m-0 border-t border-line px-5 py-3 text-[12px] text-ink-dim" }, " Andere Superuser und Entlassene stehen nicht in der Liste. ")
										];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`<div class="flex flex-col gap-4"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
									label: (0, vue_exports.unref)(preview) ? `WAS ${(0, vue_exports.unref)(preview).callsign.toUpperCase()} SIEHT` : "WAS DIE PERSON SIEHT",
									"data-testid": "view-as-preview"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push(`<div class="flex flex-col gap-4 px-5 py-4"${_scopeId}>`);
											if (!(0, vue_exports.unref)(picked)) _push(`<p class="m-0 text-[14px] text-ink-muted"${_scopeId}> Links eine Person wählen. </p>`);
											else if ((0, vue_exports.unref)(previewError)) _push(`<p class="m-0 text-[14px] text-danger-text"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(previewError)).message)}</p>`);
											else if ((0, vue_exports.unref)(preview)) {
												_push(`<!--[--><dl class="m-0 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-5 gap-y-2 text-[14px]"${_scopeId}><dt class="text-ink-muted"${_scopeId}> Rang </dt><dd class="m-0 text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)([(0, vue_exports.unref)(preview).rank, (0, vue_exports.unref)(preview).career].filter(Boolean).join(" · ") || "–")}</dd><dt class="text-ink-muted"${_scopeId}> Einheit </dt><dd class="m-0 text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)([(0, vue_exports.unref)(preview).orgUnit ?? "Ohne Zuordnung", ...(0, vue_exports.unref)(preview).posts].join(" · "))}</dd><dt class="text-ink-muted"${_scopeId}> Rechte </dt><dd class="m-0 text-ink" data-testid="view-as-rights"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(preview).permissions.length ? (0, vue_exports.unref)(preview).permissions.join(", ") : "keine Sonderrechte")}</dd><dt class="text-ink-muted"${_scopeId}> Adminpanel </dt><dd class="m-0 text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(preview).adminGroups.length ? `nur ${(0, vue_exports.unref)(preview).adminGroups.join(", ")}` : "nicht sichtbar")}</dd></dl><div${_scopeId}>`);
												_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
													variant: "primary",
													disabled: (0, vue_exports.unref)(starting),
													"data-testid": "view-as-start",
													onClick: start
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(` Portal als ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(preview).callsign)} öffnen `);
														else return [(0, vue_exports.createTextVNode)(" Portal als " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(preview).callsign) + " öffnen ", 1)];
													}),
													_: 1
												}, _parent, _scopeId));
												_push(`</div><!--]-->`);
											} else if ((0, vue_exports.unref)(previewStatus) === "pending") _push(`<p class="m-0 text-[14px] text-ink-muted"${_scopeId}> Lädt … </p>`);
											else _push(`<!---->`);
											_push(`</div>`);
										} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4 px-5 py-4" }, [!(0, vue_exports.unref)(picked) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 0,
											class: "m-0 text-[14px] text-ink-muted"
										}, " Links eine Person wählen. ")) : (0, vue_exports.unref)(previewError) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 1,
											class: "m-0 text-[14px] text-danger-text"
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(previewError)).message), 1)) : (0, vue_exports.unref)(preview) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createVNode)("dl", { class: "m-0 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-5 gap-y-2 text-[14px]" }, [
											(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Rang "),
											(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)([(0, vue_exports.unref)(preview).rank, (0, vue_exports.unref)(preview).career].filter(Boolean).join(" · ") || "–"), 1),
											(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Einheit "),
											(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)([(0, vue_exports.unref)(preview).orgUnit ?? "Ohne Zuordnung", ...(0, vue_exports.unref)(preview).posts].join(" · ")), 1),
											(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Rechte "),
											(0, vue_exports.createVNode)("dd", {
												class: "m-0 text-ink",
												"data-testid": "view-as-rights"
											}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(preview).permissions.length ? (0, vue_exports.unref)(preview).permissions.join(", ") : "keine Sonderrechte"), 1),
											(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Adminpanel "),
											(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(preview).adminGroups.length ? `nur ${(0, vue_exports.unref)(preview).adminGroups.join(", ")}` : "nicht sichtbar"), 1)
										]), (0, vue_exports.createVNode)("div", null, [(0, vue_exports.createVNode)(Button_default, {
											variant: "primary",
											disabled: (0, vue_exports.unref)(starting),
											"data-testid": "view-as-start",
											onClick: start
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Portal als " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(preview).callsign) + " öffnen ", 1)]),
											_: 1
										}, 8, ["disabled"])])], 64)) : (0, vue_exports.unref)(previewStatus) === "pending" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 3,
											class: "m-0 text-[14px] text-ink-muted"
										}, " Lädt … ")) : (0, vue_exports.createCommentVNode)("", true)])];
									}),
									_: 1
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { label: "REGELN" }, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`<ul class="m-0 flex flex-col gap-1.5 py-4 pr-5 pl-9 text-[13px] text-ink-soft"${_scopeId}><li${_scopeId}><b class="text-ink"${_scopeId}>Nur lesen:</b> Der Server lehnt in der Ansicht jede Änderung ab (Anmelden, Speichern, Hochladen, Abhaken).</li><li${_scopeId}>Nichts wird als gelesen markiert, kein Online-Status und kein „zuletzt aktiv“, weder für die Person noch für dich.</li><li${_scopeId}>Endet nach <b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).minutes)} Minuten</b> oder mit „Beenden“. Bis dahin ist das Entwicklerportal zu.</li><li${_scopeId}>Die Person erfährt nichts davon. Jede Ansicht steht im Protokoll: wer, wen, wann, wie lange.</li></ul>`);
										else return [(0, vue_exports.createVNode)("ul", { class: "m-0 flex flex-col gap-1.5 py-4 pr-5 pl-9 text-[13px] text-ink-soft" }, [
											(0, vue_exports.createVNode)("li", null, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Nur lesen:"), (0, vue_exports.createTextVNode)(" Der Server lehnt in der Ansicht jede Änderung ab (Anmelden, Speichern, Hochladen, Abhaken).")]),
											(0, vue_exports.createVNode)("li", null, "Nichts wird als gelesen markiert, kein Online-Status und kein „zuletzt aktiv“, weder für die Person noch für dich."),
											(0, vue_exports.createVNode)("li", null, [
												(0, vue_exports.createTextVNode)("Endet nach "),
												(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).minutes) + " Minuten", 1),
												(0, vue_exports.createTextVNode)(" oder mit „Beenden“. Bis dahin ist das Entwicklerportal zu.")
											]),
											(0, vue_exports.createVNode)("li", null, "Die Person erfährt nichts davon. Jede Ansicht steht im Protokoll: wer, wen, wann, wie lange.")
										])];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`</div></div>`);
							}
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { label: "ZULETZT ANGESEHEN" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										if (!(0, vue_exports.unref)(data).recent.length) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"${_scopeId}> Noch keine Ansicht. </p>`);
										else {
											_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-[13px]"${_scopeId}><tbody${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(data).recent, (r) => {
												_push(`<tr class="border-t border-line first:border-t-0" data-testid="view-as-log"${_scopeId}><td class="px-5 py-2.5 whitespace-nowrap text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(r.startedAt))}</td><td class="px-3 py-2.5"${_scopeId}><b class="font-semibold text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.callsign)}</b></td><td class="px-3 py-2.5 text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.viewer)} · ${(0, server_renderer_exports.ssrInterpolate)(r.minutes)} min </td><td class="px-5 py-2.5 text-right"${_scopeId}>`);
												if (r.running) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
													variant: "pending",
													size: "s"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(` Läuft `);
														else return [(0, vue_exports.createTextVNode)(" Läuft ")];
													}),
													_: 2
												}, _parent, _scopeId));
												else _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(endText(r.endReason))}</span>`);
												_push(`</td></tr>`);
											});
											_push(`<!--]--></tbody></table></div>`);
										}
									} else return [!(0, vue_exports.unref)(data).recent.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 0,
										class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
									}, " Noch keine Ansicht. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
										key: 1,
										class: "overflow-x-auto"
									}, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-[13px]" }, [(0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).recent, (r) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
											key: r.id,
											class: "border-t border-line first:border-t-0",
											"data-testid": "view-as-log"
										}, [
											(0, vue_exports.createVNode)("td", { class: "px-5 py-2.5 whitespace-nowrap text-ink-muted" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)(r.startedAt)), 1),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5" }, [(0, vue_exports.createVNode)("b", { class: "font-semibold text-ink" }, (0, vue_exports.toDisplayString)(r.callsign), 1)]),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 text-ink-muted" }, (0, vue_exports.toDisplayString)(r.viewer) + " · " + (0, vue_exports.toDisplayString)(r.minutes) + " min ", 1),
											(0, vue_exports.createVNode)("td", { class: "px-5 py-2.5 text-right" }, [r.running ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
												key: 0,
												variant: "pending",
												size: "s"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Läuft ")]),
												_: 1
											})) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 1,
												class: "text-[12px] text-ink-dim"
											}, (0, vue_exports.toDisplayString)(endText(r.endReason)), 1))])
										]);
									}), 128))])])]))];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div>`);
						} else _push(`<!---->`);
					} else return [(0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message), 1)) : (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-5"
					}, [
						(0, vue_exports.createVNode)("p", { class: "m-0 max-w-[760px] text-[14px] text-ink-soft" }, [
							(0, vue_exports.createTextVNode)(" Öffnet das "),
							(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Einsatzportal mit den Rechten einer Person"),
							(0, vue_exports.createTextVNode)(": dieselben Menüs, Knöpfe, Slotfreigaben und Seiten. Nur lesend, damit man Meldungen wie „bei mir fehlt der Knopf“ nachstellen kann. ")
						]),
						(0, vue_exports.unref)(expired) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
							key: 0,
							variant: "warn",
							"data-testid": "view-as-expired"
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Die Ansicht ist nach " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).minutes) + " Minuten abgelaufen. Du bist wieder du selbst. ", 1)]),
							_: 1
						})) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(active) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Card_default, {
							key: 1,
							class: "border-warn",
							"data-testid": "view-as-active"
						}, {
							head: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, { class: "text-warn-text" }, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" ANSICHT LÄUFT ")]),
								_: 1
							})]),
							aside: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] text-ink-muted" }, "noch " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(left)) + " min", 1)]),
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4 text-[14px] text-ink-soft" }, [(0, vue_exports.createVNode)("p", { class: "m-0" }, [
								(0, vue_exports.createTextVNode)(" Du siehst das Portal gerade als "),
								(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(active).callsign), 1),
								(0, vue_exports.createTextVNode)(", seit " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(active).startedAt)) + ". Das Entwicklerportal ist so lange zu; nach dem Beenden bist du wieder du selbst. ", 1)
							]), (0, vue_exports.createVNode)("div", { class: "flex flex-wrap gap-2" }, [(0, vue_exports.createVNode)(Button_default, {
								to: "/portal",
								variant: "secondary"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Weiter ansehen ")]),
								_: 1
							}), (0, vue_exports.createVNode)(Button_default, {
								variant: "warn",
								disabled: (0, vue_exports.unref)(ending),
								"data-testid": "view-as-end-page",
								onClick: onEnd
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Ansicht beenden ")]),
								_: 1
							}, 8, ["disabled"])])])]),
							_: 1
						})) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 2,
							class: "grid items-start gap-4 min-[1000px]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
						}, [(0, vue_exports.createVNode)(Card_default, { label: "PERSON WÄHLEN" }, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)("div", { class: "px-5 pt-4 pb-3" }, [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(q),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
									type: "search",
									placeholder: "Rufname suchen",
									"aria-label": "Rufname suchen",
									class: "w-full",
									"data-testid": "view-as-search"
								}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
								(0, vue_exports.unref)(searchStatus) !== "pending" && !(0, vue_exports.unref)(members).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
									key: 0,
									class: "m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"
								}, " Niemand gefunden. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
									key: 1,
									class: "m-0 flex list-none flex-col p-0"
								}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(members), (m) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", { key: m.id }, [(0, vue_exports.createVNode)("button", {
										type: "button",
										class: "grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 border-0 border-t border-line bg-transparent px-5 py-2.5 text-left font-sans text-inherit hover:bg-surface-300 aria-pressed:bg-accent-soft aria-pressed:shadow-[inset_3px_0_0_var(--accent)]",
										"aria-pressed": (0, vue_exports.unref)(picked) === m.id,
										"data-testid": "view-as-person",
										onClick: ($event) => picked.value = m.id
									}, [
										(0, vue_exports.createVNode)("b", { class: "truncate text-[14px] font-semibold text-ink" }, (0, vue_exports.toDisplayString)(m.callsign), 1),
										(0, vue_exports.createVNode)("span", { class: "text-right text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)(m.orgUnit ?? "Ohne Zuordnung"), 1),
										(0, vue_exports.createVNode)("span", { class: "col-span-2 text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)(m.rank ?? "ohne Rang"), 1)
									], 8, ["aria-pressed", "onClick"])]);
								}), 128))])),
								(0, vue_exports.createVNode)("p", { class: "m-0 border-t border-line px-5 py-3 text-[12px] text-ink-dim" }, " Andere Superuser und Entlassene stehen nicht in der Liste. ")
							]),
							_: 1
						}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4" }, [(0, vue_exports.createVNode)(Card_default, {
							label: (0, vue_exports.unref)(preview) ? `WAS ${(0, vue_exports.unref)(preview).callsign.toUpperCase()} SIEHT` : "WAS DIE PERSON SIEHT",
							"data-testid": "view-as-preview"
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4 px-5 py-4" }, [!(0, vue_exports.unref)(picked) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 text-[14px] text-ink-muted"
							}, " Links eine Person wählen. ")) : (0, vue_exports.unref)(previewError) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 1,
								class: "m-0 text-[14px] text-danger-text"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(previewError)).message), 1)) : (0, vue_exports.unref)(preview) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createVNode)("dl", { class: "m-0 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-5 gap-y-2 text-[14px]" }, [
								(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Rang "),
								(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)([(0, vue_exports.unref)(preview).rank, (0, vue_exports.unref)(preview).career].filter(Boolean).join(" · ") || "–"), 1),
								(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Einheit "),
								(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)([(0, vue_exports.unref)(preview).orgUnit ?? "Ohne Zuordnung", ...(0, vue_exports.unref)(preview).posts].join(" · ")), 1),
								(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Rechte "),
								(0, vue_exports.createVNode)("dd", {
									class: "m-0 text-ink",
									"data-testid": "view-as-rights"
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(preview).permissions.length ? (0, vue_exports.unref)(preview).permissions.join(", ") : "keine Sonderrechte"), 1),
								(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Adminpanel "),
								(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(preview).adminGroups.length ? `nur ${(0, vue_exports.unref)(preview).adminGroups.join(", ")}` : "nicht sichtbar"), 1)
							]), (0, vue_exports.createVNode)("div", null, [(0, vue_exports.createVNode)(Button_default, {
								variant: "primary",
								disabled: (0, vue_exports.unref)(starting),
								"data-testid": "view-as-start",
								onClick: start
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Portal als " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(preview).callsign) + " öffnen ", 1)]),
								_: 1
							}, 8, ["disabled"])])], 64)) : (0, vue_exports.unref)(previewStatus) === "pending" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 3,
								class: "m-0 text-[14px] text-ink-muted"
							}, " Lädt … ")) : (0, vue_exports.createCommentVNode)("", true)])]),
							_: 1
						}, 8, ["label"]), (0, vue_exports.createVNode)(Card_default, { label: "REGELN" }, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("ul", { class: "m-0 flex flex-col gap-1.5 py-4 pr-5 pl-9 text-[13px] text-ink-soft" }, [
								(0, vue_exports.createVNode)("li", null, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Nur lesen:"), (0, vue_exports.createTextVNode)(" Der Server lehnt in der Ansicht jede Änderung ab (Anmelden, Speichern, Hochladen, Abhaken).")]),
								(0, vue_exports.createVNode)("li", null, "Nichts wird als gelesen markiert, kein Online-Status und kein „zuletzt aktiv“, weder für die Person noch für dich."),
								(0, vue_exports.createVNode)("li", null, [
									(0, vue_exports.createTextVNode)("Endet nach "),
									(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).minutes) + " Minuten", 1),
									(0, vue_exports.createTextVNode)(" oder mit „Beenden“. Bis dahin ist das Entwicklerportal zu.")
								]),
								(0, vue_exports.createVNode)("li", null, "Die Person erfährt nichts davon. Jede Ansicht steht im Protokoll: wer, wen, wann, wie lange.")
							])]),
							_: 1
						})])])),
						(0, vue_exports.createVNode)(Card_default, { label: "ZULETZT ANGESEHEN" }, {
							default: (0, vue_exports.withCtx)(() => [!(0, vue_exports.unref)(data).recent.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
							}, " Noch keine Ansicht. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: 1,
								class: "overflow-x-auto"
							}, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-[13px]" }, [(0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).recent, (r) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
									key: r.id,
									class: "border-t border-line first:border-t-0",
									"data-testid": "view-as-log"
								}, [
									(0, vue_exports.createVNode)("td", { class: "px-5 py-2.5 whitespace-nowrap text-ink-muted" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)(r.startedAt)), 1),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5" }, [(0, vue_exports.createVNode)("b", { class: "font-semibold text-ink" }, (0, vue_exports.toDisplayString)(r.callsign), 1)]),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 text-ink-muted" }, (0, vue_exports.toDisplayString)(r.viewer) + " · " + (0, vue_exports.toDisplayString)(r.minutes) + " min ", 1),
									(0, vue_exports.createVNode)("td", { class: "px-5 py-2.5 text-right" }, [r.running ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
										key: 0,
										variant: "pending",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Läuft ")]),
										_: 1
									})) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 1,
										class: "text-[12px] text-ink-dim"
									}, (0, vue_exports.toDisplayString)(endText(r.endReason)), 1))])
								]);
							}), 128))])])]))]),
							_: 1
						})
					])) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/ansicht.vue
var _sfc_setup = ansicht_vue_vue_type_script_setup_true_lang_default.setup;
ansicht_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/ansicht.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var ansicht_default = ansicht_vue_vue_type_script_setup_true_lang_default;

export { ansicht_default as default };
//# sourceMappingURL=ansicht-7aDPdLQw.mjs.map

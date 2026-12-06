import { v as vue_exports, x as useAuth, s as server_renderer_exports, aa as useRoute, a as ssrRenderList } from '../virtual/entry.mjs';
import { s as ssrRenderNuxtLink, N as NuxtLink } from './nuxt-link-KxEcA1lD.mjs';
import { _ as _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default, B as Button_default, u as useEuAttrs } from './Button-CC1iwYN5.mjs';
import { C as Card_default, L as Label_default } from './Card-CHRYWm60.mjs';
import { tv } from 'tailwind-variants';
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
import 'node:events';
import 'node:crypto';
import '@iconify/utils';
import 'consola';
import 'vue-bundle-renderer/runtime';
import 'nostics';
import 'devalue';
import 'node:module';
import 'tailwind-merge';

// app/components/eu/NavItem.vue?vue&type=script&setup=true&lang.ts
/** Navigationspunkt der Portal-Sidebar (NavItem im Design System): Kennziffer + Text, aktiv mit surface-300 und 3px accent-Kante. */
var NavItem_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "NavItem",
	__ssrInlineRender: true,
	props: {
		to: {},
		no: {},
		label: {},
		active: { type: Boolean },
		sub: { type: Boolean }
	},
	setup(__props) {
		return (_ctx, _push, _parent, _attrs) => {
			_push(ssrRenderNuxtLink(NuxtLink, (0, vue_exports.mergeProps)({
				to: __props.to,
				"aria-current": __props.active ? "page" : void 0,
				class: ["group flex items-center gap-3 rounded-md border border-transparent bg-transparent px-3 text-left font-medium text-ink-muted no-underline aria-[current=page]:border-line-strong aria-[current=page]:bg-surface-300 aria-[current=page]:text-ink aria-[current=page]:shadow-[inset_3px_0_0_var(--accent)]", __props.sub ? "ml-5.5 min-h-10 text-[13px]" : "min-h-11 text-[14px]"]
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if (__props.no) _push(`<span class="font-mono text-[11px] text-ink-dim group-aria-[current=page]:text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.no)}</span>`);
						else _push(`<!---->`);
						_push(`<span${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.label)}</span>`);
					} else return [__props.no ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
						key: 0,
						class: "font-mono text-[11px] text-ink-dim group-aria-[current=page]:text-ink-muted"
					}, (0, vue_exports.toDisplayString)(__props.no), 1)) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)(__props.label), 1)];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/components/eu/NavItem.vue
var _sfc_setup$3 = NavItem_vue_vue_type_script_setup_true_lang_default.setup;
NavItem_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/NavItem.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
var NavItem_default = Object.assign(NavItem_vue_vue_type_script_setup_true_lang_default, { __name: "EuNavItem" });
// app/components/eu/Chip.vue?vue&type=script&setup=true&lang.ts
/**
* Chip aus dem Design System (StatusChip, Badge): Mono, Versalien, Farbe nach fester Zuordnung,
* der Text trägt immer die Bedeutung. Für Mitglieds- und Teilnahmestatus <EuStatusChip> nehmen.
*/
var Chip_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	inheritAttrs: false,
	__name: "Chip",
	__ssrInlineRender: true,
	props: {
		variant: { default: "muted" },
		size: { default: "m" }
	},
	setup(__props) {
		const props = __props;
		const chip = tv({
			base: "inline-flex items-center gap-1 whitespace-nowrap rounded-xs border border-transparent font-mono uppercase tracking-[0.06em]",
			variants: {
				variant: {
					ok: "bg-accent-soft text-accent-text",
					pending: "border-warn text-warn-text",
					reserve: "bg-warn-soft text-warn-text",
					muted: "border-line-strong text-ink-muted",
					dim: "border-dashed border-line-strong text-ink-dim",
					danger: "border-danger-text bg-danger-soft text-danger-text",
					gold: "border-gold-line bg-[rgba(224,164,58,0.14)] text-gold-text",
					rule: "bg-[rgba(180,165,248,0.14)] text-rule-text",
					free: "bg-[rgba(127,209,174,0.14)] text-ok-text"
				},
				size: {
					s: "px-1.5 py-px text-[10px]",
					m: "px-1.75 py-0.5 text-[11px]"
				}
			}
		});
		const { rest, cls } = useEuAttrs(() => chip({
			variant: props.variant,
			size: props.size
		}));
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<span${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)((0, vue_exports.unref)(rest), { class: (0, vue_exports.unref)(cls) }, _attrs))}>`);
			(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent);
			_push(`</span>`);
		};
	}
});
// app/components/eu/Chip.vue
var _sfc_setup$2 = Chip_vue_vue_type_script_setup_true_lang_default.setup;
Chip_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Chip.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var Chip_default = Object.assign(Chip_vue_vue_type_script_setup_true_lang_default, { __name: "EuChip" });
// app/utils/navigation.ts
/** Navigation im Portal laut Funktionsdokumentation (Stand 04.12.2026). Ausgeblendet, nicht deaktiviert. */
var PORTAL_NAV = [
	{
		no: "01",
		label: "Dashboard",
		to: "/portal"
	},
	{
		no: "02",
		label: "Missionen",
		to: "/portal/missionen"
	},
	{
		no: "02.1",
		label: "Meine Vorlagen",
		to: "/portal/vorlagen",
		sub: true,
		anyOf: ["slots.own"]
	},
	{
		no: "03",
		label: "Mitglieder",
		to: "/portal/mitglieder"
	},
	{
		no: "03.1",
		label: "Organigramm",
		to: "/portal/organigramm",
		sub: true
	},
	{
		no: "03.2",
		label: "Organisationseinheiten",
		to: "/portal/oes",
		sub: true
	},
	{
		no: "04",
		label: "Mein Profil",
		to: "/portal/profil"
	},
	{
		no: "05",
		label: "Lexikon & Technik",
		to: "/portal/lexikon"
	},
	{
		no: "05.1",
		label: "Modset",
		to: "/portal/modset",
		sub: true
	},
	{
		no: "05.2",
		label: "Skilltree",
		to: "/portal/skilltree",
		sub: true
	},
	{
		no: "06",
		label: "Adminpanel",
		to: "/portal/admin",
		anyOf: [
			"slots.templates",
			"catalog.edit",
			"ranks.edit",
			"sanctions.rules",
			"org.edit"
		],
		superuser: true
	},
	{
		no: "06.1",
		label: "Slotvorlagen",
		to: "/portal/admin/slotvorlagen",
		sub: true,
		anyOf: ["slots.templates"]
	},
	{
		no: "06.2",
		label: "Rollen & Bereiche",
		to: "/portal/admin/rollen",
		sub: true,
		anyOf: ["slots.templates"]
	},
	{
		no: "06.3",
		label: "Karten & Loadouts",
		to: "/portal/admin/katalog",
		sub: true,
		anyOf: ["catalog.edit"]
	},
	{
		no: "06.4",
		label: "Ränge & Beförderung",
		to: "/portal/admin/raenge",
		sub: true,
		anyOf: ["ranks.edit"]
	},
	{
		no: "06.5",
		label: "Sanktionen",
		to: "/portal/admin/sanktionen",
		sub: true,
		anyOf: ["sanctions.rules"]
	},
	{
		no: "06.6",
		label: "Organisation",
		to: "/portal/admin/organisation",
		sub: true,
		anyOf: ["org.edit"]
	},
	{
		no: "07",
		label: "Changelog",
		to: "/portal/changelog"
	},
	{
		no: "07.1",
		label: "GitHub-Changelog",
		to: "/portal/changelog/github",
		sub: true,
		superuser: true
	}
];
/** Filtert die Navigation nach den wirksamen Rechten. Der Server prüft unabhängig davon jede Aktion. */
function visibleNav(items, can, isSuperuser) {
	return items.filter((item) => {
		if (!item.anyOf && !item.superuser) return true;
		if (item.superuser && isSuperuser) return true;
		return (item.anyOf ?? []).some(can);
	});
}
// app/components/PortalNav.vue?vue&type=script&setup=true&lang.ts
var PortalNav_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PortalNav",
	__ssrInlineRender: true,
	props: { me: {} },
	setup(__props) {
		const props = __props;
		const { logout } = useAuth();
		const route = useRoute();
		const member = (0, vue_exports.computed)(() => props.me.member);
		const isMember = (0, vue_exports.computed)(() => props.me.state === "member");
		const hasAccount = (0, vue_exports.computed)(() => props.me.state === "member" || props.me.state === "discharged");
		const items = (0, vue_exports.computed)(() => {
			if (isMember.value && member.value) {
				const perms = member.value.permissions;
				return visibleNav(PORTAL_NAV, (key) => perms.includes(key), member.value.isSuperuser);
			}
			if (props.me.state === "discharged") return [];
			return [{
				no: "04",
				label: "Mein Profil",
				to: "/portal/freischaltung"
			}];
		});
		const name = (0, vue_exports.computed)(() => member.value?.callsign ?? props.me.discord.name);
		const locked = (0, vue_exports.computed)(() => props.me.state === "discharged");
		function isActive(to) {
			if (to === "/portal") return route.path === "/portal";
			if (to === "/portal/admin") return route.path === "/portal/admin" || route.path.startsWith("/portal/admin/rechte");
			if (to === "/portal/changelog") return route.path.replace(/\/+$/, "") === "/portal/changelog";
			return route.path.startsWith(to);
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<!--[-->`);
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "flex items-center gap-3 no-underline text-ink",
				to: (0, vue_exports.unref)(isMember) ? "/portal" : "/"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<img class="block w-11 h-11"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default)} alt="" width="44" height="44"${_scopeId}><span class="flex flex-col leading-[1.1]"${_scopeId}><span class="font-display font-bold text-[22px] tracking-[0.08em]"${_scopeId}>EUDEF</span><span class="font-mono text-ink-muted text-[11px] tracking-[0.08em]"${_scopeId}>EINSATZPORTAL</span></span>`);
					else return [(0, vue_exports.createVNode)("img", {
						class: "block w-11 h-11",
						src: _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default,
						alt: "",
						width: "44",
						height: "44"
					}), (0, vue_exports.createVNode)("span", { class: "flex flex-col leading-[1.1]" }, [(0, vue_exports.createVNode)("span", { class: "font-display font-bold text-[22px] tracking-[0.08em]" }, "EUDEF"), (0, vue_exports.createVNode)("span", { class: "font-mono text-ink-muted text-[11px] tracking-[0.08em]" }, "EINSATZPORTAL")])];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(items).length) {
				_push(`<nav aria-label="Portal-Navigation" class="flex flex-col gap-1"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(items), (item) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(NavItem_default, {
						key: item.to,
						to: item.to,
						no: item.no,
						label: item.label,
						sub: item.sub,
						active: isActive(item.to)
					}, null, _parent));
				});
				_push(`<!--]--></nav>`);
			} else _push(`<!---->`);
			_push(`<div class="flex flex-col gap-3 mt-auto">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
				as: "div",
				class: "p-3.5",
				"data-testid": "logged-in-as"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, {
							as: "p",
							class: "m-0"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` EINGELOGGT ALS `);
								else return [(0, vue_exports.createTextVNode)(" EINGELOGGT ALS ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<p class="mx-0 mt-1.5 mb-0 font-display font-bold text-[22px] leading-[1.1]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(name))}</p>`);
						if ((0, vue_exports.unref)(isMember) && (0, vue_exports.unref)(member)) _push(`<!--[--><p class="text-ink-muted text-[13px] mx-0 mt-0.5 mb-0"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)([(0, vue_exports.unref)(member).rank, (0, vue_exports.unref)(member).posts[0]].filter(Boolean).join(" · "))}</p><p class="text-ink-muted text-[13px] mx-0 mt-0.5 mb-0"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(member).orgUnit ?? "Ohne Zuordnung")}</p><!--]-->`);
						else if (!(0, vue_exports.unref)(locked)) _push(`<p class="text-ink-muted text-[13px] mx-0 mt-0.5 mb-0"${_scopeId}> Nicht freigeschaltet </p>`);
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(locked)) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							variant: "danger",
							class: "mt-2 border-danger bg-transparent"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` ZUGANG GESPERRT `);
								else return [(0, vue_exports.createTextVNode)(" ZUGANG GESPERRT ")];
							}),
							_: 1
						}, _parent, _scopeId));
						else _push(`<!---->`);
						_push(`<div${_scopeId}>`);
						if ((0, vue_exports.unref)(hasAccount)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							to: "/portal/konto",
							size: "s",
							class: "mr-1.5 mt-3 border-line-strong"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><circle cx="12" cy="8" r="4"${_scopeId}></circle><path d="M4 21c0-4 4-6 8-6s8 2 8 6"${_scopeId}></path></svg>Konto &amp; Datenschutz `);
								else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
									width: "16",
									height: "16",
									viewBox: "0 0 24 24",
									fill: "none",
									stroke: "currentColor",
									"stroke-width": "2",
									"stroke-linecap": "round",
									"stroke-linejoin": "round",
									"aria-hidden": "true"
								}, [(0, vue_exports.createVNode)("circle", {
									cx: "12",
									cy: "8",
									r: "4"
								}), (0, vue_exports.createVNode)("path", { d: "M4 21c0-4 4-6 8-6s8 2 8 6" })])), (0, vue_exports.createTextVNode)("Konto & Datenschutz ")];
							}),
							_: 1
						}, _parent, _scopeId));
						else _push(`<!---->`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							class: "mt-3 border-line-strong",
							onClick: (0, vue_exports.unref)(logout)
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"${_scopeId}></path><path d="M16 17l5-5-5-5"${_scopeId}></path><path d="M21 12H9"${_scopeId}></path></svg>Abmelden `);
								else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
									width: "16",
									height: "16",
									viewBox: "0 0 24 24",
									fill: "none",
									stroke: "currentColor",
									"stroke-width": "2",
									"stroke-linecap": "round",
									"stroke-linejoin": "round",
									"aria-hidden": "true"
								}, [
									(0, vue_exports.createVNode)("path", { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" }),
									(0, vue_exports.createVNode)("path", { d: "M16 17l5-5-5-5" }),
									(0, vue_exports.createVNode)("path", { d: "M21 12H9" })
								])), (0, vue_exports.createTextVNode)("Abmelden ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</div>`);
					} else return [
						(0, vue_exports.createVNode)(Label_default, {
							as: "p",
							class: "m-0"
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" EINGELOGGT ALS ")]),
							_: 1
						}),
						(0, vue_exports.createVNode)("p", { class: "mx-0 mt-1.5 mb-0 font-display font-bold text-[22px] leading-[1.1]" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(name)), 1),
						(0, vue_exports.unref)(isMember) && (0, vue_exports.unref)(member) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("p", { class: "text-ink-muted text-[13px] mx-0 mt-0.5 mb-0" }, (0, vue_exports.toDisplayString)([(0, vue_exports.unref)(member).rank, (0, vue_exports.unref)(member).posts[0]].filter(Boolean).join(" · ")), 1), (0, vue_exports.createVNode)("p", { class: "text-ink-muted text-[13px] mx-0 mt-0.5 mb-0" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(member).orgUnit ?? "Ohne Zuordnung"), 1)], 64)) : !(0, vue_exports.unref)(locked) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 1,
							class: "text-ink-muted text-[13px] mx-0 mt-0.5 mb-0"
						}, " Nicht freigeschaltet ")) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(locked) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
							key: 2,
							variant: "danger",
							class: "mt-2 border-danger bg-transparent"
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" ZUGANG GESPERRT ")]),
							_: 1
						})) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)("div", null, [(0, vue_exports.unref)(hasAccount) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
							key: 0,
							to: "/portal/konto",
							size: "s",
							class: "mr-1.5 mt-3 border-line-strong"
						}, {
							default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
								width: "16",
								height: "16",
								viewBox: "0 0 24 24",
								fill: "none",
								stroke: "currentColor",
								"stroke-width": "2",
								"stroke-linecap": "round",
								"stroke-linejoin": "round",
								"aria-hidden": "true"
							}, [(0, vue_exports.createVNode)("circle", {
								cx: "12",
								cy: "8",
								r: "4"
							}), (0, vue_exports.createVNode)("path", { d: "M4 21c0-4 4-6 8-6s8 2 8 6" })])), (0, vue_exports.createTextVNode)("Konto & Datenschutz ")]),
							_: 1
						})) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.createVNode)(Button_default, {
							size: "s",
							class: "mt-3 border-line-strong",
							onClick: (0, vue_exports.unref)(logout)
						}, {
							default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
								width: "16",
								height: "16",
								viewBox: "0 0 24 24",
								fill: "none",
								stroke: "currentColor",
								"stroke-width": "2",
								"stroke-linecap": "round",
								"stroke-linejoin": "round",
								"aria-hidden": "true"
							}, [
								(0, vue_exports.createVNode)("path", { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" }),
								(0, vue_exports.createVNode)("path", { d: "M16 17l5-5-5-5" }),
								(0, vue_exports.createVNode)("path", { d: "M21 12H9" })
							])), (0, vue_exports.createTextVNode)("Abmelden ")]),
							_: 1
						}, 8, ["onClick"])])
					];
				}),
				_: 1
			}, _parent));
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "text-[13px] no-underline py-2 px-0.5",
				to: "/"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` ← Zur öffentlichen Seite `);
					else return [(0, vue_exports.createTextVNode)(" ← Zur öffentlichen Seite ")];
				}),
				_: 1
			}, _parent));
			_push(`</div><!--]-->`);
		};
	}
});
// app/components/PortalNav.vue
var _sfc_setup$1 = PortalNav_vue_vue_type_script_setup_true_lang_default.setup;
PortalNav_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/PortalNav.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var PortalNav_default = Object.assign(PortalNav_vue_vue_type_script_setup_true_lang_default, { __name: "PortalNav" });
// app/layouts/portal.vue?vue&type=script&setup=true&lang.ts
var portal_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "portal",
	__ssrInlineRender: true,
	setup(__props) {
		const { me } = useAuth();
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "text-ink text-[15px] flex flex-wrap min-h-[100vh] bg-bg font-sans leading-[1.5]" }, _attrs))}><aside class="eu-side flex-[1_1_248px] box-border bg-surface-100 border-r border-r-line py-5.5 px-4.5 flex flex-col gap-6">`);
			if ((0, vue_exports.unref)(me) && (0, vue_exports.unref)(me).state !== "anonymous") _push((0, server_renderer_exports.ssrRenderComponent)(PortalNav_default, { me: (0, vue_exports.unref)(me) }, null, _parent));
			else _push(`<!---->`);
			_push(`</aside><main class="flex flex-[999_1_560px] min-w-0 flex-col">`);
			(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent);
			_push(`</main></div>`);
		};
	}
});
// app/layouts/portal.vue
var _sfc_setup = portal_vue_vue_type_script_setup_true_lang_default.setup;
portal_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("layouts/portal.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var portal_default = portal_vue_vue_type_script_setup_true_lang_default;

export { portal_default as default };
//# sourceMappingURL=portal-BWxbsrFJ.mjs.map

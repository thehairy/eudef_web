import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-Bman5bA9.mjs';
import { v as vue_exports, g as useAuth, H as useRouter, s as server_renderer_exports, N as NuxtLink, f as ssrRenderList, B as Button_default, D as useRuntimeConfig } from '../virtual/entry.mjs';
import { _ as _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default } from './_virtual_public-BZJ5mG-b.mjs';

// app/components/SiteHeader.vue?vue&type=script&setup=true&lang.ts
var SiteHeader_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "SiteHeader",
	__ssrInlineRender: true,
	props: {
		links: { type: Boolean },
		sticky: { type: Boolean },
		menu: {}
	},
	setup(__props) {
		const { me } = useAuth();
		const config = useRuntimeConfig();
		const loggedIn = (0, vue_exports.computed)(() => !!me.value && me.value.state !== "anonymous");
		const menuOpen = (0, vue_exports.ref)(false);
		const router = useRouter();
		(0, vue_exports.watch)(() => router.currentRoute.value.fullPath, () => {
			menuOpen.value = false;
		});
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<header${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: ["border-b border-line bg-[rgba(15,17,21,0.94)]", __props.sticky ? "sticky top-0 z-20 backdrop-blur-[8px]" : ""] }, _attrs))}><div class="flex flex-wrap items-center max-w-[1440px] my-0 mx-auto py-3 px-4 sm:py-3.5 sm:px-8 box-border justify-between gap-y-3 gap-x-8">`);
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "flex items-center gap-3 no-underline text-ink",
				to: "/"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<img class="block w-12 h-12"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default)} alt="EUDEF-Emblem" width="48" height="48"${_scopeId}><span class="flex flex-col leading-[1.05]"${_scopeId}><span class="font-display font-bold text-[24px] tracking-[0.08em]"${_scopeId}>EUDEF</span><span class="font-mono text-ink-muted text-[11px] tracking-[0.06em]"${_scopeId}>European Defence Force</span></span>`);
					else return [(0, vue_exports.createVNode)("img", {
						class: "block w-12 h-12",
						src: _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default,
						alt: "EUDEF-Emblem",
						width: "48",
						height: "48"
					}), (0, vue_exports.createVNode)("span", { class: "flex flex-col leading-[1.05]" }, [(0, vue_exports.createVNode)("span", { class: "font-display font-bold text-[24px] tracking-[0.08em]" }, "EUDEF"), (0, vue_exports.createVNode)("span", { class: "font-mono text-ink-muted text-[11px] tracking-[0.06em]" }, "European Defence Force")])];
				}),
				_: 1
			}, _parent));
			if (__props.links) {
				_push(`<button type="button" class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line-control bg-bg text-ink hover:border-accent md:hidden"${(0, server_renderer_exports.ssrRenderAttr)("aria-expanded", (0, vue_exports.unref)(menuOpen))} aria-controls="site-menu"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", (0, vue_exports.unref)(menuOpen) ? "Menü schließen" : "Menü öffnen")} data-testid="site-menu-toggle"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`);
				if ((0, vue_exports.unref)(menuOpen)) _push(`<path d="M18 6 6 18M6 6l12 12"></path>`);
				else _push(`<path d="M4 7h16M4 12h16M4 17h16"></path>`);
				_push(`</svg></button>`);
			} else _push(`<!---->`);
			if (__props.links) {
				_push(`<div id="site-menu" class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(menuOpen) ? "max-md:flex" : "max-md:hidden", "contents max-md:w-full max-md:flex-col max-md:gap-3 max-md:pb-2"])}"><nav aria-label="Hauptnavigation" class="text-[14px] flex flex-wrap font-medium gap-y-1 gap-x-7 max-md:flex-col max-md:gap-0">`);
				if (__props.menu) {
					_push(`<!--[-->`);
					ssrRenderList(__props.menu, (m) => {
						_push(`<a class="no-underline py-2.5 px-0 max-md:py-3 max-md:border-b max-md:border-line"${(0, server_renderer_exports.ssrRenderAttr)("href", m.href)}>${(0, server_renderer_exports.ssrInterpolate)(m.label)}</a>`);
					});
					_push(`<!--]-->`);
				} else _push(`<!--[--><a class="no-underline py-2.5 px-0 max-md:py-3 max-md:border-b max-md:border-line" href="#ueber">Über uns</a><a class="no-underline py-2.5 px-0 max-md:py-3 max-md:border-b max-md:border-line" href="#einsaetze">Einsätze</a><a class="no-underline py-2.5 px-0 max-md:py-3 max-md:border-b max-md:border-line" href="#technik">Modset &amp; Technik</a><a class="no-underline py-2.5 px-0 max-md:py-3 max-md:border-b max-md:border-line" href="/portal/lexikon">Lexikon</a><!--]-->`);
				_push(`</nav><div class="flex flex-wrap gap-2.5 max-md:flex-col max-md:[&amp;&gt;*]:w-full">`);
				if ((0, vue_exports.unref)(config).public.discordInvite) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					variant: "primary",
					href: (0, vue_exports.unref)(config).public.discordInvite,
					target: "_blank",
					rel: "noopener noreferrer"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"${_scopeId}></path></svg> Discord `);
						else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
							width: "18",
							height: "18",
							viewBox: "0 0 24 24",
							fill: "none",
							stroke: "currentColor",
							"stroke-width": "2",
							"stroke-linecap": "round",
							"stroke-linejoin": "round",
							"aria-hidden": "true"
						}, [(0, vue_exports.createVNode)("path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" })])), (0, vue_exports.createTextVNode)(" Discord ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					to: "/portal",
					class: "border-line-strong bg-transparent"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><rect x="4" y="11" width="16" height="10" rx="1"${_scopeId}></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"${_scopeId}></path></svg> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(loggedIn) ? "Zum Portal" : "Member-Login")}`);
						else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
							width: "18",
							height: "18",
							viewBox: "0 0 24 24",
							fill: "none",
							stroke: "currentColor",
							"stroke-width": "2",
							"stroke-linecap": "round",
							"stroke-linejoin": "round",
							"aria-hidden": "true"
						}, [(0, vue_exports.createVNode)("rect", {
							x: "4",
							y: "11",
							width: "16",
							height: "10",
							rx: "1"
						}), (0, vue_exports.createVNode)("path", { d: "M8 11V7a4 4 0 0 1 8 0v4" })])), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(loggedIn) ? "Zum Portal" : "Member-Login"), 1)];
					}),
					_: 1
				}, _parent));
				_push(`</div></div>`);
			} else _push(ssrRenderNuxtLink(NuxtLink, {
				class: "inline-flex items-center gap-2 min-h-11 text-[14px] font-medium no-underline",
				to: "/"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><path d="M19 12H5"${_scopeId}></path><path d="M12 19l-7-7 7-7"${_scopeId}></path></svg> Zur Startseite `);
					else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
						width: "18",
						height: "18",
						viewBox: "0 0 24 24",
						fill: "none",
						stroke: "currentColor",
						"stroke-width": "2",
						"stroke-linecap": "round",
						"stroke-linejoin": "round",
						"aria-hidden": "true"
					}, [(0, vue_exports.createVNode)("path", { d: "M19 12H5" }), (0, vue_exports.createVNode)("path", { d: "M12 19l-7-7 7-7" })])), (0, vue_exports.createTextVNode)(" Zur Startseite ")];
				}),
				_: 1
			}, _parent));
			_push(`</div></header>`);
		};
	}
});
// app/components/SiteHeader.vue
var _sfc_setup = SiteHeader_vue_vue_type_script_setup_true_lang_default.setup;
SiteHeader_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/SiteHeader.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var SiteHeader_default = Object.assign(SiteHeader_vue_vue_type_script_setup_true_lang_default, { __name: "SiteHeader" });

export { SiteHeader_default as S };
//# sourceMappingURL=SiteHeader-Dl256MN7.mjs.map

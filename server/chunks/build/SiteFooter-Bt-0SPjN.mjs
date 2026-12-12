import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-Bman5bA9.mjs';
import { v as vue_exports, s as server_renderer_exports, N as NuxtLink } from '../virtual/entry.mjs';

// app/components/SiteFooter.vue?vue&type=script&setup=true&lang.ts
var SiteFooter_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "SiteFooter",
	__ssrInlineRender: true,
	setup(__props) {
		const year = (/* @__PURE__ */ new Date()).getFullYear();
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<footer${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "border-t border-t-line bg-bg-deep" }, _attrs))}><div class="text-ink-dim text-[12px] flex flex-wrap gap-3 max-w-[1440px] my-0 mx-auto py-5 px-8 box-border justify-between"><span>© ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(year))} EUDEF – European Defence Force</span><span class="flex gap-5">`);
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "text-ink-muted",
				to: "/impressum"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`Impressum`);
					else return [(0, vue_exports.createTextVNode)("Impressum")];
				}),
				_: 1
			}, _parent));
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "text-ink-muted",
				to: "/datenschutz"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`Datenschutz`);
					else return [(0, vue_exports.createTextVNode)("Datenschutz")];
				}),
				_: 1
			}, _parent));
			_push(`</span></div></footer>`);
		};
	}
});
// app/components/SiteFooter.vue
var _sfc_setup = SiteFooter_vue_vue_type_script_setup_true_lang_default.setup;
SiteFooter_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/SiteFooter.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var SiteFooter_default = Object.assign(SiteFooter_vue_vue_type_script_setup_true_lang_default, { __name: "SiteFooter" });

export { SiteFooter_default as S };
//# sourceMappingURL=SiteFooter-Bt-0SPjN.mjs.map

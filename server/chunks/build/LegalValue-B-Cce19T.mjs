import { c as useRuntimeConfig, v as vue_exports, s as server_renderer_exports } from '../virtual/entry.mjs';
import { _ as _plugin_vue_export_helper_default } from './_plugin-vue_export-helper-DjkACiAr.mjs';
import { s as ssrRenderNuxtLink, N as NuxtLink } from './nuxt-link-KxEcA1lD.mjs';
import { S as SiteHeader_default } from './SiteHeader-pxDahZKf.mjs';

// app/composables/useLegal.ts
/** Pflichtangaben: fehlt eine, zeigen die Seiten den Entwurfs-Hinweis */
var REQUIRED_LEGAL_FIELDS = [
	"name",
	"street",
	"city",
	"email",
	"hostingLocation"
];
function legalFromConfig(raw) {
	const v = (k) => String(raw?.[k] ?? "").trim();
	return {
		name: v("name"),
		representative: v("representative"),
		street: v("street"),
		city: v("city"),
		country: v("country") || "Deutschland",
		email: v("email"),
		phone: v("phone"),
		register: v("register"),
		hostingLocation: v("hostingLocation") || "Deutschland",
		serverLogDays: /^\d+$/.test(v("serverLogDays")) ? v("serverLogDays") : "7"
	};
}
function missingLegalFields(info) {
	return REQUIRED_LEGAL_FIELDS.filter((k) => !info[k]);
}
function useLegal() {
	const info = legalFromConfig(useRuntimeConfig().public.legal);
	return {
		info,
		missing: missingLegalFields(info),
		complete: missingLegalFields(info).length === 0
	};
}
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
var _sfc_setup$2 = SiteFooter_vue_vue_type_script_setup_true_lang_default.setup;
SiteFooter_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/SiteFooter.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var SiteFooter_default = Object.assign(SiteFooter_vue_vue_type_script_setup_true_lang_default, { __name: "SiteFooter" });
// app/components/LegalPage.vue?vue&type=script&setup=true&lang.ts
var LegalPage_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "LegalPage",
	__ssrInlineRender: true,
	props: {
		title: {},
		eyebrow: {}
	},
	setup(__props) {
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex min-h-dvh flex-col" }, _attrs))} data-v-0e1b25f6>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(SiteHeader_default, null, null, _parent));
			_push(`<main class="mx-auto w-full max-w-[80ch] flex-1 px-4 py-12 sm:px-8" data-v-0e1b25f6><p class="type-label text-accent-text" data-v-0e1b25f6>${(0, server_renderer_exports.ssrInterpolate)(__props.eyebrow)}</p><h1 class="mt-1 type-heading-xl uppercase" data-v-0e1b25f6>${(0, server_renderer_exports.ssrInterpolate)(__props.title)}</h1><div class="legal mt-8 flex flex-col gap-4 type-body text-ink-soft" data-v-0e1b25f6>`);
			(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent);
			_push(`</div></main>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(SiteFooter_default, null, null, _parent));
			_push(`</div>`);
		};
	}
});
// app/components/LegalPage.vue
var _sfc_setup$1 = LegalPage_vue_vue_type_script_setup_true_lang_default.setup;
LegalPage_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/LegalPage.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var LegalPage_default = /*#__PURE__*/ Object.assign(_plugin_vue_export_helper_default(LegalPage_vue_vue_type_script_setup_true_lang_default, [["__scopeId", "data-v-0e1b25f6"]]), { __name: "LegalPage" });
// app/components/LegalValue.vue?vue&type=script&setup=true&lang.ts
var LegalValue_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "LegalValue",
	__ssrInlineRender: true,
	props: {
		value: {},
		placeholder: {}
	},
	setup(__props) {
		return (_ctx, _push, _parent, _attrs) => {
			if (__props.value) _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)(__props.value)}<!--]-->`);
			else _push(`<span${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "placeholder" }, _attrs))}>[${(0, server_renderer_exports.ssrInterpolate)(__props.placeholder)}]</span>`);
		};
	}
});
// app/components/LegalValue.vue
var _sfc_setup = LegalValue_vue_vue_type_script_setup_true_lang_default.setup;
LegalValue_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/LegalValue.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var LegalValue_default = Object.assign(LegalValue_vue_vue_type_script_setup_true_lang_default, { __name: "LegalValue" });

export { LegalPage_default as L, LegalValue_default as a, useLegal as u };
//# sourceMappingURL=LegalValue-B-Cce19T.mjs.map

import { v as vue_exports, s as server_renderer_exports } from '../virtual/entry.mjs';
import { N as NuxtLink } from './nuxt-link-KxEcA1lD.mjs';
import { p as publicAssetsURL } from '../routes/renderer.mjs';
import { twMerge } from 'tailwind-merge';
import { tv } from 'tailwind-variants';

// \0virtual:public?%2Fimg%2Flogo%2Feudef-emblem-hd.webp
var _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default = publicAssetsURL("/img/logo/eudef-emblem-hd.webp");
// app/composables/useEuAttrs.ts
/**
* Für die Design-System-Komponenten (components/eu): Klassen des Aufrufers mit den Grundklassen
* zusammenführen, sodass z. B. ein übergebenes `px-3` das eingebaute `px-2.5` ersetzt statt mit ihm zu konkurrieren.
* Die Komponente setzt dazu `inheritAttrs: false` und bindet `rest` selbst.
*/
function useEuAttrs(base) {
	const attrs = (0, vue_exports.useAttrs)();
	return {
		rest: (0, vue_exports.computed)(() => {
			const { class: _c, ...r } = attrs;
			return r;
		}),
		cls: (0, vue_exports.computed)(() => twMerge(base(), attrs.class))
	};
}
// app/components/eu/Button.vue?vue&type=script&setup=true&lang.ts
/**
* Button aus dem Design System (3-Design-System/components/Button, DiscordButton).
* Primär für die eine Hauptaktion, Sekundär für Nebenaktionen, Akzent für Folgeaktionen,
* Warn unter Vorbehalt, Gefahr für Entfernen/Zurückziehen, Ghost für Zurück-Links, Discord nur zu Discord.
* Mit `to` oder `href` ein Link, sonst ein <button>. Umschalter über aria-pressed.
*/
var Button_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	inheritAttrs: false,
	__name: "Button",
	__ssrInlineRender: true,
	props: {
		variant: { default: "secondary" },
		size: { default: "m" },
		to: {},
		href: {},
		type: { default: "button" }
	},
	setup(__props) {
		const props = __props;
		const button = tv({
			base: "inline-flex items-center justify-center gap-2 rounded-md border border-transparent bg-transparent font-sans text-[14px] font-semibold leading-[1.2] text-ink no-underline cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:border-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent-text",
			variants: {
				variant: {
					primary: "border-accent bg-accent text-on-accent hover:text-on-accent",
					secondary: "border-line-control bg-bg text-ink",
					accent: "border-accent text-accent-text",
					warn: "border-warn text-warn-text",
					ghost: "text-ink-soft",
					danger: "border-line-strong text-danger-text",
					discord: "border-discord bg-discord text-on-discord hover:text-on-discord"
				},
				size: {
					s: "min-h-9 rounded-sm px-3 text-[12px]",
					m: "min-h-11 px-4.5",
					l: "min-h-13 px-6.5 text-[16px]",
					icon: "min-h-9 min-w-9 rounded-sm p-0"
				}
			},
			compoundVariants: [{
				variant: "ghost",
				size: [
					"s",
					"m",
					"l"
				],
				class: "px-1"
			}]
		});
		const { rest, cls } = useEuAttrs(() => button({
			variant: props.variant,
			size: props.size
		}));
		const tag = (0, vue_exports.computed)(() => props.to ? NuxtLink : props.href ? "a" : "button");
		return (_ctx, _push, _parent, _attrs) => {
			(0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)((0, vue_exports.unref)(tag)), (0, vue_exports.mergeProps)({
				to: __props.to,
				href: __props.href,
				type: __props.to || __props.href ? void 0 : __props.type
			}, (0, vue_exports.unref)(rest), { class: (0, vue_exports.unref)(cls) }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent, _scopeId);
					else return [(0, vue_exports.renderSlot)(_ctx.$slots, "default")];
				}),
				_: 3
			}), _parent);
		};
	}
});
// app/components/eu/Button.vue
var _sfc_setup = Button_vue_vue_type_script_setup_true_lang_default.setup;
Button_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Button.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var Button_default = Object.assign(Button_vue_vue_type_script_setup_true_lang_default, { __name: "EuButton" });

export { Button_default as B, _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default as _, useEuAttrs as u };
//# sourceMappingURL=Button-CC1iwYN5.mjs.map

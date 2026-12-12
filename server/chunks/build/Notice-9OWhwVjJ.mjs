import { v as vue_exports, k as useEuAttrs, s as server_renderer_exports } from '../virtual/entry.mjs';
import { tv } from 'tailwind-variants';

// app/components/eu/Notice.vue?vue&type=script&setup=true&lang.ts
/** Hinweis im Fluss (Notice im Design System): info, warn, danger, plain. Optional mit Titel. */
var Notice_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	inheritAttrs: false,
	__name: "Notice",
	__ssrInlineRender: true,
	props: {
		variant: { default: "plain" },
		title: {},
		as: {}
	},
	setup(__props) {
		const props = __props;
		const notice = tv({
			base: "m-0 rounded-md px-3 py-2 text-[13px]",
			variants: { variant: {
				info: "border border-accent bg-accent-soft text-ink",
				warn: "border border-warn bg-warn-soft text-warn-text",
				danger: "border border-danger-text bg-danger-soft text-danger-text",
				plain: "border border-dashed border-line-strong text-ink-muted"
			} }
		});
		const { rest, cls } = useEuAttrs(() => notice({ variant: props.variant }));
		return (_ctx, _push, _parent, _attrs) => {
			(0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(__props.as ?? "p"), (0, vue_exports.mergeProps)((0, vue_exports.unref)(rest), { class: (0, vue_exports.unref)(cls) }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if (__props.title) _push(`<span class="mb-1 block font-mono text-[11px] uppercase tracking-[0.12em]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.title)}</span>`);
						else _push(`<!---->`);
						(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent, _scopeId);
					} else return [__props.title ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
						key: 0,
						class: "mb-1 block font-mono text-[11px] uppercase tracking-[0.12em]"
					}, (0, vue_exports.toDisplayString)(__props.title), 1)) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.renderSlot)(_ctx.$slots, "default")];
				}),
				_: 3
			}), _parent);
		};
	}
});
// app/components/eu/Notice.vue
var _sfc_setup = Notice_vue_vue_type_script_setup_true_lang_default.setup;
Notice_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Notice.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var Notice_default = Object.assign(Notice_vue_vue_type_script_setup_true_lang_default, { __name: "EuNotice" });

export { Notice_default as N };
//# sourceMappingURL=Notice-9OWhwVjJ.mjs.map

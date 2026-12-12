import { v as vue_exports, s as server_renderer_exports } from '../virtual/entry.mjs';

// app/components/eu/Check.vue?vue&type=script&setup=true&lang.ts
var Check_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Check",
	__ssrInlineRender: true,
	setup(__props) {
		/** Checkbox (eu-check): 20px, accent-color accent; ohne sichtbare Beschriftung immer mit aria-label. */
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<input${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				type: "checkbox",
				class: "m-0 size-5 cursor-pointer [accent-color:var(--accent)]"
			}, _attrs))}>`);
		};
	}
});
// app/components/eu/Check.vue
var _sfc_setup = Check_vue_vue_type_script_setup_true_lang_default.setup;
Check_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Check.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var Check_default = Object.assign(Check_vue_vue_type_script_setup_true_lang_default, { __name: "EuCheck" });

export { Check_default as C };
//# sourceMappingURL=Check-BPDZPWPJ.mjs.map

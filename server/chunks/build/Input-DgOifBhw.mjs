import { v as vue_exports, m as useEuAttrs, s as server_renderer_exports } from '../virtual/entry.mjs';

// app/components/eu/Input.vue?vue&type=script&setup=true&lang.ts
var Input_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	inheritAttrs: false,
	__name: "Input",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		size: { default: "m" },
		as: { default: "input" }
	}, {
		"modelValue": {},
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		/**
		* Eingabefeld (eu-input / eu-select / eu-textarea): 40px, radius-md, Rahmen line-control, Grund bg, Text 14px;
		* `size="s"` 34px und 13px für dichte Formulare. Textareas lassen sich unten rechts in der Höhe ziehen (sichtbarer Griff). Mit v-model oder ungebunden über :value und @change.
		*/
		const props = __props;
		const model = (0, vue_exports.useModel)(__props, "modelValue");
		const vnodeProps = (0, vue_exports.getCurrentInstance)()?.vnode.props ?? {};
		const controlled = "modelValue" in vnodeProps || "onUpdate:modelValue" in vnodeProps;
		const attrs = (0, vue_exports.useAttrs)();
		const { rest, cls } = useEuAttrs(() => [
			"box-border rounded-md border border-line-control bg-bg font-sans text-ink placeholder:text-ink-dim disabled:opacity-60 [color-scheme:dark]",
			props.as === "select" ? "max-w-full min-w-0" : "",
			props.as === "textarea" ? "eu-textarea-grip resize-y px-3 py-2.5 leading-[1.5] text-[14px]" : props.size === "s" ? "min-h-8.5 px-2 text-[13px]" : "min-h-10 px-2.5 text-[14px]"
		]);
		const bound = (0, vue_exports.computed)(() => {
			const { value: _v, ...r } = rest.value;
			return r;
		});
		const el = (0, vue_exports.useTemplateRef)("el");
		attrs.value;
		let shown = attrs.value;
		const current = () => controlled ? model.value ?? "" : shown;
		return (_ctx, _push, _parent, _attrs) => {
			let _temp0;
			if (__props.as === "select") {
				_push(`<select${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
					ref_key: "el",
					ref: el
				}, (0, vue_exports.unref)(bound), {
					value: current(),
					class: (0, vue_exports.unref)(cls)
				}, _attrs))}>`);
				(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent);
				_push(`</select>`);
			} else if (__props.as === "textarea") _push(`<textarea${(0, server_renderer_exports.ssrRenderAttrs)(_temp0 = (0, vue_exports.mergeProps)({
				ref_key: "el",
				ref: el
			}, (0, vue_exports.unref)(bound), {
				value: current(),
				class: (0, vue_exports.unref)(cls)
			}, _attrs), "textarea")}>${(0, server_renderer_exports.ssrInterpolate)("value" in _temp0 ? _temp0.value : "")}</textarea>`);
			else _push(`<input${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				ref_key: "el",
				ref: el
			}, (0, vue_exports.unref)(bound), {
				value: current(),
				class: (0, vue_exports.unref)(cls)
			}, _attrs))}>`);
		};
	}
});
// app/components/eu/Input.vue
var _sfc_setup = Input_vue_vue_type_script_setup_true_lang_default.setup;
Input_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Input.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var Input_default = Object.assign(Input_vue_vue_type_script_setup_true_lang_default, { __name: "EuInput" });

export { Input_default as I };
//# sourceMappingURL=Input-DgOifBhw.mjs.map

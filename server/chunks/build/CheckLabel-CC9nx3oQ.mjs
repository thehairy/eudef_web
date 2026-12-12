import { v as vue_exports, s as server_renderer_exports } from '../virtual/entry.mjs';
import { C as Check_default } from './Check-BPDZPWPJ.mjs';

// app/components/eu/CheckLabel.vue?vue&type=script&setup=true&lang.ts
var CheckLabel_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "CheckLabel",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({ disabled: { type: Boolean } }, {
		"modelValue": {
			type: Boolean,
			default: false
		},
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		/** Checkbox mit Beschriftung daneben (eu-check + Text 13px), v-model als Boolean */
		const model = (0, vue_exports.useModel)(__props, "modelValue");
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<label${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "inline-flex cursor-pointer items-center gap-2 text-[13px] text-ink-soft" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Check_default, {
				class: "shrink-0",
				checked: model.value,
				disabled: __props.disabled,
				onChange: ($event) => model.value = $event.target.checked
			}, null, _parent));
			(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent);
			_push(`</label>`);
		};
	}
});
// app/components/eu/CheckLabel.vue
var _sfc_setup = CheckLabel_vue_vue_type_script_setup_true_lang_default.setup;
CheckLabel_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/CheckLabel.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var CheckLabel_default = Object.assign(CheckLabel_vue_vue_type_script_setup_true_lang_default, { __name: "EuCheckLabel" });

export { CheckLabel_default as C };
//# sourceMappingURL=CheckLabel-CC9nx3oQ.mjs.map

import { v as vue_exports, k as useEuAttrs, s as server_renderer_exports } from '../virtual/entry.mjs';

// app/components/eu/FieldMark.vue?vue&type=script&setup=true&lang.ts
var FieldMark_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "FieldMark",
	__ssrInlineRender: true,
	props: {
		required: { type: Boolean },
		optional: { type: Boolean }
	},
	setup(__props) {
		/**
		* Kennzeichen hinter einer Feldbeschriftung (FormField im Design System): Pflichtfelder enden auf „ *“, optionale auf
		* „(optional)“; unter dem Formular steht „* Pflichtfeld“. Für Beschriftungen ohne EuField (Gruppen, Auswahllisten).
		*/
		return (_ctx, _push, _parent, _attrs) => {
			if (__props.required) _push(`<!--[--><span class="text-accent-text" aria-hidden="true"> *</span><span class="sr-only"> (Pflichtfeld)</span><!--]-->`);
			else if (__props.optional) _push(`<span${(0, server_renderer_exports.ssrRenderAttrs)(_attrs)}> (optional)</span>`);
			else _push(`<!---->`);
		};
	}
});
// app/components/eu/FieldMark.vue
var _sfc_setup$1 = FieldMark_vue_vue_type_script_setup_true_lang_default.setup;
FieldMark_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/FieldMark.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var FieldMark_default = Object.assign(FieldMark_vue_vue_type_script_setup_true_lang_default, { __name: "EuFieldMark" });
// app/components/eu/Field.vue?vue&type=script&setup=true&lang.ts
var Field_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	inheritAttrs: false,
	__name: "Field",
	__ssrInlineRender: true,
	props: {
		label: {},
		hint: {},
		size: {},
		required: { type: Boolean },
		optional: { type: Boolean }
	},
	setup(__props) {
		/**
		* Beschriftetes Feld (FormField im Design System): Beschriftung 13px ink-muted, 6px über dem Feld; Hinweis darunter.
		* `required` hängt „ *“ an die Beschriftung, `optional` „(optional)“ (siehe EuFieldMark).
		*/
		const props = __props;
		const { rest, cls } = useEuAttrs(() => ["flex flex-col text-ink-muted", props.size === "s" ? "gap-1 text-[12px]" : "gap-1.5 text-[13px]"]);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<label${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)((0, vue_exports.unref)(rest), { class: (0, vue_exports.unref)(cls) }, _attrs))}>`);
			if (__props.required || __props.optional) {
				_push(`<span>${(0, server_renderer_exports.ssrInterpolate)(__props.label)}`);
				_push((0, server_renderer_exports.ssrRenderComponent)(FieldMark_default, {
					required: __props.required,
					optional: __props.optional
				}, null, _parent));
				_push(`</span>`);
			} else (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "label", {}, () => {
				_push(`${(0, server_renderer_exports.ssrInterpolate)(__props.label)}`);
			}, _push, _parent);
			(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent);
			if (__props.hint) _push(`<span class="text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(__props.hint)}</span>`);
			else _push(`<!---->`);
			_push(`</label>`);
		};
	}
});
// app/components/eu/Field.vue
var _sfc_setup = Field_vue_vue_type_script_setup_true_lang_default.setup;
Field_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Field.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var Field_default = Object.assign(Field_vue_vue_type_script_setup_true_lang_default, { __name: "EuField" });

export { Field_default as F };
//# sourceMappingURL=Field-JSWsMAsI.mjs.map

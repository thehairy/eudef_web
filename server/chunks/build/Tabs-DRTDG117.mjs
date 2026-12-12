import { v as vue_exports, s as server_renderer_exports, f as ssrRenderList } from '../virtual/entry.mjs';

// app/components/eu/Tabs.vue?vue&type=script&setup=true&lang.ts
var Tabs_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Tabs",
	__ssrInlineRender: true,
	props: /*@__PURE__*/ (0, vue_exports.mergeModels)({
		items: {},
		label: {},
		testidPrefix: { default: void 0 },
		presence: {
			type: Boolean,
			default: true
		}
	}, {
		"modelValue": { required: true },
		"modelModifiers": {}
	}),
	emits: ["update:modelValue"],
	setup(__props) {
		const model = (0, vue_exports.useModel)(__props, "modelValue");
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				role: "tablist",
				"aria-label": __props.label,
				class: "flex flex-wrap border-b border-line"
			}, _attrs))}><!--[-->`);
			ssrRenderList(__props.items, (t) => {
				_push(`<button type="button" role="tab"${(0, server_renderer_exports.ssrRenderAttr)("aria-selected", model.value === t.key)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", __props.testidPrefix ? `${__props.testidPrefix}${t.key}` : void 0)} class="-mb-px min-h-12 cursor-pointer border-0 border-b-2 border-transparent bg-transparent px-3 sm:px-4.5 text-[14px] font-semibold text-ink-muted aria-selected:border-accent aria-selected:text-ink">`);
				if (t.num) _push(`<span class="mr-2 font-mono text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(t.num)}</span>`);
				else _push(`<!---->`);
				_push(`${(0, server_renderer_exports.ssrInterpolate)(t.label)}</button>`);
			});
			_push(`<!--]--></div>`);
		};
	}
});
// app/components/eu/Tabs.vue
var _sfc_setup = Tabs_vue_vue_type_script_setup_true_lang_default.setup;
Tabs_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Tabs.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var Tabs_default = Object.assign(Tabs_vue_vue_type_script_setup_true_lang_default, { __name: "EuTabs" });

export { Tabs_default as T };
//# sourceMappingURL=Tabs-DRTDG117.mjs.map

import { v as vue_exports, s as server_renderer_exports } from '../virtual/entry.mjs';

// app/components/eu/Progress.vue?vue&type=script&setup=true&lang.ts
var Progress_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Progress",
	__ssrInlineRender: true,
	props: {
		percent: {},
		label: {},
		value: {},
		open: { type: Boolean }
	},
	setup(__props) {
		/** Fortschrittsbalken (ProgressBar im Design System): optional Kopf mit Beschriftung und Mono-Wert, 6px Spur auf line. */
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)(_attrs)}>`);
			if (__props.label || __props.value) _push(`<div class="mb-2 flex justify-between gap-3 text-[13px]"><span class="text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(__props.label)}</span><span class="font-mono">${(0, server_renderer_exports.ssrInterpolate)(__props.value)}</span></div>`);
			else _push(`<!---->`);
			_push(`<div class="h-1.5 rounded-[3px] bg-line"><div class="${(0, server_renderer_exports.ssrRenderClass)([__props.open ? "bg-ink-muted" : "bg-accent", "h-1.5 rounded-[3px]"])}" style="${(0, server_renderer_exports.ssrRenderStyle)({ width: `${Math.max(0, Math.min(100, __props.percent))}%` })}"></div></div></div>`);
		};
	}
});
// app/components/eu/Progress.vue
var _sfc_setup = Progress_vue_vue_type_script_setup_true_lang_default.setup;
Progress_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Progress.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var Progress_default = Object.assign(Progress_vue_vue_type_script_setup_true_lang_default, { __name: "EuProgress" });

export { Progress_default as P };
//# sourceMappingURL=Progress-DINXVyVl.mjs.map

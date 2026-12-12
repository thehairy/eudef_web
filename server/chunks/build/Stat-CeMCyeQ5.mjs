import { v as vue_exports, s as server_renderer_exports } from '../virtual/entry.mjs';

// app/components/eu/Stats.vue?vue&type=script&setup=true&lang.ts
var Stats_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Stats",
	__ssrInlineRender: true,
	props: {
		min: {},
		as: {}
	},
	setup(__props) {
		/** Kachelgruppe (StatTile im Design System): Kacheln mit 1px Lücke auf line statt einzelner Karten. */
		return (_ctx, _push, _parent, _attrs) => {
			(0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(__props.as ?? "div"), (0, vue_exports.mergeProps)({
				class: "grid gap-px overflow-hidden rounded-md border border-line bg-line",
				style: { gridTemplateColumns: `repeat(auto-fit, minmax(${__props.min ?? "170px"}, 1fr))` }
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent, _scopeId);
					else return [(0, vue_exports.renderSlot)(_ctx.$slots, "default")];
				}),
				_: 3
			}), _parent);
		};
	}
});
// app/components/eu/Stats.vue
var _sfc_setup$1 = Stats_vue_vue_type_script_setup_true_lang_default.setup;
Stats_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Stats.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var Stats_default = Object.assign(Stats_vue_vue_type_script_setup_true_lang_default, { __name: "EuStats" });
// app/components/eu/Stat.vue?vue&type=script&setup=true&lang.ts
var Stat_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Stat",
	__ssrInlineRender: true,
	props: {
		label: {},
		value: {},
		sub: {},
		as: {}
	},
	setup(__props) {
		/** Kennzahl-Kachel (eu-stat): Mono-Label, Display-Wert, optionale Unterzeile. */
		return (_ctx, _push, _parent, _attrs) => {
			(0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(__props.as ?? "div"), (0, vue_exports.mergeProps)({ class: "bg-surface-200 px-5 py-4.5" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<div class="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.label)}</div><div class="mt-1.5 font-display text-[36px] font-bold leading-none"${_scopeId}>`);
						(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, () => {
							_push(`${(0, server_renderer_exports.ssrInterpolate)(__props.value)}`);
						}, _push, _parent, _scopeId);
						_push(`</div>`);
						if (__props.sub || _ctx.$slots.sub) {
							_push(`<div class="mt-1 text-[13px] text-ink-muted"${_scopeId}>`);
							(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "sub", {}, () => {
								_push(`${(0, server_renderer_exports.ssrInterpolate)(__props.sub)}`);
							}, _push, _parent, _scopeId);
							_push(`</div>`);
						} else _push(`<!---->`);
					} else return [
						(0, vue_exports.createVNode)("div", { class: "font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim" }, (0, vue_exports.toDisplayString)(__props.label), 1),
						(0, vue_exports.createVNode)("div", { class: "mt-1.5 font-display text-[36px] font-bold leading-none" }, [(0, vue_exports.renderSlot)(_ctx.$slots, "default", {}, () => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.value), 1)])]),
						__props.sub || _ctx.$slots.sub ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "mt-1 text-[13px] text-ink-muted"
						}, [(0, vue_exports.renderSlot)(_ctx.$slots, "sub", {}, () => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.sub), 1)])])) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 3
			}), _parent);
		};
	}
});
// app/components/eu/Stat.vue
var _sfc_setup = Stat_vue_vue_type_script_setup_true_lang_default.setup;
Stat_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Stat.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var Stat_default = Object.assign(Stat_vue_vue_type_script_setup_true_lang_default, { __name: "EuStat" });

export { Stats_default as S, Stat_default as a };
//# sourceMappingURL=Stat-CeMCyeQ5.mjs.map

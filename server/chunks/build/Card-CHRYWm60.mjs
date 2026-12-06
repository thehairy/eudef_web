import { u as useEuAttrs } from './Button-CC1iwYN5.mjs';
import { v as vue_exports, s as server_renderer_exports } from '../virtual/entry.mjs';

// app/components/eu/CardHead.vue?vue&type=script&setup=true&lang.ts
var CardHead_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	inheritAttrs: false,
	__name: "CardHead",
	__ssrInlineRender: true,
	setup(__props) {
		/** Kopfzeile einer Karte (eu-card__head): Mono-Label links, Zähler oder Chip rechts, 14px × 20px, Haarlinie unten. */
		const { rest, cls } = useEuAttrs(() => "flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5");
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)((0, vue_exports.unref)(rest), { class: (0, vue_exports.unref)(cls) }, _attrs))}>`);
			(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent);
			_push(`</div>`);
		};
	}
});
// app/components/eu/CardHead.vue
var _sfc_setup$2 = CardHead_vue_vue_type_script_setup_true_lang_default.setup;
CardHead_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/CardHead.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var CardHead_default = Object.assign(CardHead_vue_vue_type_script_setup_true_lang_default, { __name: "EuCardHead" });
// app/components/eu/Label.vue?vue&type=script&setup=true&lang.ts
var Label_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	inheritAttrs: false,
	__name: "Label",
	__ssrInlineRender: true,
	props: { as: {} },
	setup(__props) {
		/** Mono-Label (eu-label): Kartenköpfe, Spaltenköpfe, Legenden. Text in VERSALIEN im Markup. */
		const { rest, cls } = useEuAttrs(() => "font-mono text-[11px] tracking-[0.12em] text-ink-dim");
		return (_ctx, _push, _parent, _attrs) => {
			(0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(__props.as ?? "span"), (0, vue_exports.mergeProps)((0, vue_exports.unref)(rest), { class: (0, vue_exports.unref)(cls) }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent, _scopeId);
					else return [(0, vue_exports.renderSlot)(_ctx.$slots, "default")];
				}),
				_: 3
			}), _parent);
		};
	}
});
// app/components/eu/Label.vue
var _sfc_setup$1 = Label_vue_vue_type_script_setup_true_lang_default.setup;
Label_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Label.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var Label_default = Object.assign(Label_vue_vue_type_script_setup_true_lang_default, { __name: "EuLabel" });
// app/components/eu/Card.vue?vue&type=script&setup=true&lang.ts
var Card_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	inheritAttrs: false,
	__name: "Card",
	__ssrInlineRender: true,
	props: {
		label: {},
		dashed: { type: Boolean },
		as: {}
	},
	setup(__props) {
		/**
		* Karte aus dem Design System: surface-200, 1px line, radius-md, keine Schatten.
		* Kopfzeile (#head) mit Mono-Label links und optionalem Zusatz rechts (#aside), Inhalt im Standard-Slot.
		* `label` setzt das Mono-Label ohne eigenen Kopf-Slot; `dashed` für Platzhalter.
		*/
		const props = __props;
		const { rest, cls } = useEuAttrs(() => ["rounded-md border bg-surface-200", props.dashed ? "border-dashed border-line-strong" : "border-line"]);
		return (_ctx, _push, _parent, _attrs) => {
			(0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(__props.as ?? "section"), (0, vue_exports.mergeProps)((0, vue_exports.unref)(rest), { class: (0, vue_exports.unref)(cls) }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if (__props.label || _ctx.$slots.head || _ctx.$slots.aside) _push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "head", {}, () => {
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.label)}`);
												else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.label), 1)];
											}),
											_: 1
										}, _parent, _scopeId));
									}, _push, _parent, _scopeId);
									(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "aside", {}, null, _push, _parent, _scopeId);
								} else return [(0, vue_exports.renderSlot)(_ctx.$slots, "head", {}, () => [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.label), 1)]),
									_: 1
								})]), (0, vue_exports.renderSlot)(_ctx.$slots, "aside")];
							}),
							_: 3
						}, _parent, _scopeId));
						else _push(`<!---->`);
						(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent, _scopeId);
					} else return [__props.label || _ctx.$slots.head || _ctx.$slots.aside ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(CardHead_default, { key: 0 }, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.renderSlot)(_ctx.$slots, "head", {}, () => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.label), 1)]),
							_: 1
						})]), (0, vue_exports.renderSlot)(_ctx.$slots, "aside")]),
						_: 3
					})) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.renderSlot)(_ctx.$slots, "default")];
				}),
				_: 3
			}), _parent);
		};
	}
});
// app/components/eu/Card.vue
var _sfc_setup = Card_vue_vue_type_script_setup_true_lang_default.setup;
Card_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Card.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var Card_default = Object.assign(Card_vue_vue_type_script_setup_true_lang_default, { __name: "EuCard" });

export { Card_default as C, Label_default as L };
//# sourceMappingURL=Card-CHRYWm60.mjs.map

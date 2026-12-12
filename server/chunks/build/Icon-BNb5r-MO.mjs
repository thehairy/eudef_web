import { F as useForwardProps$1, v as vue_exports, s as server_renderer_exports, G as isUnsafeComponent } from '../virtual/entry.mjs';
import { t as components_default } from './components-C96-skW-.mjs';

// ../../node_modules/.pnpm/@nuxt+ui@4.13.1_ee13eddb378cdbc0b074d984ab5705aa/node_modules/@nuxt/ui/dist/runtime/components/Icon.vue
var _sfc_main = {
	__name: "UIcon",
	__ssrInlineRender: true,
	props: {
		name: {
			type: null,
			required: true
		},
		mode: {
			type: String,
			required: false
		},
		size: {
			type: [String, Number],
			required: false
		},
		customize: {
			type: [
				Function,
				Boolean,
				null
			],
			required: false
		}
	},
	setup(__props) {
		const props = __props;
		const iconProps = useForwardProps$1((0, vue_exports.computed)(() => ({
			mode: props.mode,
			size: props.size,
			customize: props.customize
		})));
		return (_ctx, _push, _parent, _attrs) => {
			if (typeof __props.name === "string") _push((0, server_renderer_exports.ssrRenderComponent)((0, vue_exports.unref)(components_default), (0, vue_exports.mergeProps)({ name: __props.name }, (0, vue_exports.unref)(iconProps), _attrs), null, _parent));
			else if (!(0, vue_exports.unref)(isUnsafeComponent)(__props.name)) (0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(__props.name), _attrs, null), _parent);
			else _push(`<!---->`);
		};
	}
};
var _sfc_setup = _sfc_main.setup;
_sfc_main.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("../../../node_modules/.pnpm/@nuxt+ui@4.13.1_ee13eddb378cdbc0b074d984ab5705aa/node_modules/@nuxt/ui/dist/runtime/components/Icon.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};

export { _sfc_main as _ };
//# sourceMappingURL=Icon-BNb5r-MO.mjs.map

import { v as vue_exports, m as useEuAttrs, s as server_renderer_exports, n as fetchDefaults, o as useRequestFetch, p as require_shared_cjs_prod, $ as $fetch$1 } from '../virtual/entry.mjs';
import { a as fnv1a64Base36 } from './components-Dn-z1qBs.mjs';
import { d as dataDiagnostics, u as useAsyncData } from './asyncData-CG7WXqV7.mjs';
import { _ as _sfc_main } from './Icon-CksJ2l1Z.mjs';

// app/composables/usePageActive.ts
var active = (0, vue_exports.ref)(true);
/** true, solange der Tab sichtbar und das Fenster fokussiert ist (im Server-Rendern immer true) */
function usePageActive() {
	return (0, vue_exports.readonly)(active);
}
// ../../node_modules/.pnpm/object-identity@0.2.3/node_modules/object-identity/index.js
var import_shared_cjs_prod = require_shared_cjs_prod();
function walk(input, seen) {
	if (input === null) return "L";
	let out, i = 0, keys = input, tmp = typeof input;
	if (tmp !== "object") {
		if (tmp === "number") return input - input === 0 ? "n" + input : "L";
		if (tmp === "string") return "s" + input;
		if (tmp === "bigint") return "n" + input;
		if (tmp === "boolean") return input ? "T" : "F";
		return;
	}
	let is_arr = Array.isArray(input);
	if (!is_arr) {
		if (input instanceof Date) return "d" + +input;
		if (input instanceof RegExp) return "r" + input.source + input.flags;
	}
	tmp = seen.indexOf(input);
	if (~tmp) return "~" + (tmp + 1);
	if (typeof input.toJSON === "function" && !ArrayBuffer.isView(input)) {
		input = input.toJSON();
		if (input === null || typeof input !== "object") return walk(input, seen);
		tmp = seen.indexOf(input);
		if (~tmp) return "~" + (tmp + 1);
		is_arr = Array.isArray(input);
	}
	seen.push(keys);
	if (is_arr) for (out = "a"; i < input.length; out += (tmp = walk(input[i++], seen)) === void 0 ? "L" : tmp);
	else if (input instanceof Set) {
		out = "e";
		for (let value of input) out += (tmp = walk(value, seen)) === void 0 ? "L" : tmp;
	} else if (input instanceof Map) {
		keys = [...input.keys()];
		if (keys.length > 1) keys.sort();
		for (out = "o"; i < keys.length; i++) if ((tmp = walk(input.get(keys[i]), seen)) !== void 0) out += keys[i] + tmp;
	} else if (input[Symbol.toStringTag] === void 0 || ArrayBuffer.isView(input)) {
		keys = Object.keys(input);
		if (keys.length > 1) keys.sort();
		for (out = "o"; i < keys.length; i++) if ((tmp = walk(input[keys[i]], seen)) !== void 0) out += keys[i] + tmp;
	} else throw new Error("Unsupported value");
	seen.pop();
	return out;
}
/**
* Canonicalize a value into a stable identity string. Two structurally-equal
* inputs return the same id, regardless of key order.
*
* @example
* ```ts
* identify({ a: 1, b: 2 }) === identify({ b: 2, a: 1 }); // true
* ```
*/
function identify(input) {
	return walk(input, []) ?? "U";
}
// ../../node_modules/.pnpm/nuxt@4.7.1_@babel+plugin-syntax-jsx@7.29.17_@babel+core@7.29.17_supports-color@10.2.2___2d81af66d26c7f86c765f5887161e11d/node_modules/nuxt/dist/app/utils/hash.js
/**
* Hash an arbitrary value into a short, stable string key.
*
* Values are serialized to a canonical, locale-independent representation
* (equal structures hash equally regardless of key order or runtime locale),
* then digested with a fast non-cryptographic hash. This is what `useFetch` and
* `useAsyncData` use internally to derive their cache keys, so it is safe to use
* for the same purpose in your own code.
*
* The digest is non-cryptographic and must not be used for integrity checks.
*
* @since 4.5.0
*/
function hashKey(value) {
	return fnv1a64Base36(identify(value));
}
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
// ../../node_modules/.pnpm/nuxt@4.7.1_@babel+plugin-syntax-jsx@7.29.17_@babel+core@7.29.17_supports-color@10.2.2___2d81af66d26c7f86c765f5887161e11d/node_modules/nuxt/dist/app/composables/fetch.js
var $fetch = $fetch$1;
var MAYBE_REF_OR_GETTER_OPTION_KEYS = [
	"method",
	"baseURL",
	"query",
	"params",
	"body",
	"headers"
];
function generateOptionSegments(opts) {
	const segments = [(0, vue_exports.toValue)(opts.method)?.toUpperCase() || "GET", (0, vue_exports.toValue)(opts.baseURL)];
	for (const _obj of [opts.query || opts.params]) {
		const obj = (0, vue_exports.toValue)(_obj);
		if (!obj) continue;
		const unwrapped = {};
		for (const [key, value] of Object.entries(obj)) unwrapped[(0, vue_exports.toValue)(key)] = (0, vue_exports.toValue)(value);
		segments.push(unwrapped);
	}
	if (opts.body != null) {
		const value = (0, vue_exports.toValue)(opts.body);
		if (!value) segments.push(hashKey(value));
		else if (value instanceof ArrayBuffer) segments.push(hashKey(Object.fromEntries([...new Uint8Array(value).entries()].map(([k, v]) => [k, v.toString()]))));
		else if (value instanceof FormData) {
			const entries = [];
			for (const entry of value.entries()) {
				const [key, val] = entry;
				entries.push([key, val instanceof File ? `${val.name}:${val.size}:${val.lastModified}` : val]);
			}
			segments.push(hashKey(entries));
		} else if ((0, import_shared_cjs_prod.isPlainObject)(value)) segments.push(hashKey((0, vue_exports.reactive)(value)));
		else try {
			segments.push(hashKey(value));
		} catch {
			dataDiagnostics.NUXT_E3002({ cause: value });
		}
	}
	return segments;
}
/** @internal */
function _createUseFetch(options = {}) {
	{
		function useFetch(request, arg1, arg2) {
			const [opts = {}, autoKey] = typeof arg1 === "string" ? [{}, arg1] : [arg1, arg2];
			const factoryOptions = typeof options === "function" ? options(opts) : options;
			const { key: keyOption, $fetch: customFetch, server, lazy, default: defaultFn, transform, pick, watch: watchSources, immediate, getCachedData, deep, dedupe, timeout, enabled, serialize, middleware, _keySegments: keySegments, ...fetchOptions } = {
				...typeof options === "function" ? {} : factoryOptions,
				...opts,
				...typeof options === "function" ? factoryOptions : {}
			};
			const _request = (0, vue_exports.computed)(() => (0, vue_exports.toValue)(request));
			const key = (0, vue_exports.computed)(() => (0, vue_exports.toValue)(keyOption) || "$f" + hashKey([
				autoKey,
				typeof _request.value === "string" ? _request.value : "",
				...generateOptionSegments(fetchOptions),
				...keySegments ? keySegments.map((segment) => (0, vue_exports.toValue)(segment)) : []
			]));
			if (!fetchOptions.baseURL && typeof _request.value === "string" && _request.value[0] === "/" && _request.value[1] === "/") throw dataDiagnostics.NUXT_E3001({ url: _request.value });
			const _fetchOptions = (0, vue_exports.reactive)({
				...fetchDefaults,
				...fetchOptions,
				cache: typeof fetchOptions.cache === "boolean" ? void 0 : fetchOptions.cache
			});
			const _asyncDataOptions = {
				server,
				lazy,
				default: defaultFn,
				transform,
				pick,
				immediate,
				getCachedData,
				deep,
				dedupe,
				timeout,
				enabled,
				serialize,
				middleware,
				watch: watchSources === false ? [] : [...watchSources || [], _fetchOptions]
			};
			if (watchSources === false) _asyncDataOptions._keyTriggersExecute = false;
			return useAsyncData(key, (_, { signal }) => {
				let _$fetch = customFetch || $fetch;
				if (!customFetch) {
					if (typeof _request.value === "string" && _request.value[0] === "/" && (!(0, vue_exports.toValue)(fetchOptions.baseURL) || (0, vue_exports.toValue)(fetchOptions.baseURL)[0] === "/")) _$fetch = useRequestFetch();
				}
				const resolvedOptions = {
					signal,
					..._fetchOptions
				};
				for (const key of MAYBE_REF_OR_GETTER_OPTION_KEYS) if (typeof resolvedOptions[key] === "function") resolvedOptions[key] = (0, vue_exports.toValue)(resolvedOptions[key]);
				return _$fetch(_request.value, resolvedOptions);
			}, _asyncDataOptions);
		}
		return useFetch;
	}
}
var useFetch = _createUseFetch();
var useLazyFetch = _createUseFetch({
	lazy: true,
	_functionName: "useLazyFetch"
});
// app/components/eu/Glyph.vue?vue&type=script&setup=true&lang.ts
var Glyph_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	inheritAttrs: false,
	__name: "Glyph",
	__ssrInlineRender: true,
	props: { name: {} },
	setup(__props) {
		/**
		* Kleines Symbol im Text (Pfeil, Haken, Kreuz …) als Icon statt Unicode-Zeichen.
		* Die Schriften des Design Systems (Rajdhani, Inter, JetBrains Mono, je latin + latin-ext) enthalten
		* diese Zeichen nicht; der Browser nähme sonst eine Systemschrift, die je nach Gerät anders aussieht.
		* Größe 1em, sitzt auf der Grundlinie und erbt die Textfarbe. Rein dekorativ (aria-hidden):
		* steht das Symbol allein in einem Knopf, braucht der Knopf ein aria-label.
		*/
		const ICONS = {
			"arrow-right": "i-lucide-arrow-right",
			"arrow-left": "i-lucide-arrow-left",
			"external": "i-lucide-arrow-up-right",
			"x": "i-lucide-x",
			"check": "i-lucide-check",
			"chevron-down": "i-lucide-chevron-down",
			"chevron-right": "i-lucide-chevron-right",
			"chevron-up": "i-lucide-chevron-up",
			"chevron-left": "i-lucide-chevron-left",
			"triangle-up": "i-lucide-triangle",
			"refresh": "i-lucide-refresh-cw",
			"undo": "i-lucide-undo-2",
			"pencil": "i-lucide-pencil",
			"expand": "i-lucide-maximize-2",
			"minimize": "i-lucide-minimize-2",
			"star": "i-lucide-star",
			"play": "i-lucide-play",
			"pause": "i-lucide-pause",
			"warning": "i-lucide-triangle-alert",
			"heart": "i-lucide-heart",
			"circle": "i-lucide-circle",
			"clock": "i-lucide-clock",
			"info": "i-lucide-info",
			"link": "i-lucide-link",
			"key": "i-lucide-key-round",
			"lock": "i-lucide-lock",
			"message": "i-lucide-message-circle",
			"megaphone": "i-lucide-megaphone",
			"eye": "i-lucide-eye",
			"eye-off": "i-lucide-eye-off",
			"list-checks": "i-lucide-list-checks",
			"ban": "i-lucide-ban",
			"grip": "i-lucide-grip-vertical",
			"plus": "i-lucide-plus",
			"paperclip": "i-lucide-paperclip",
			"filter": "i-lucide-filter",
			"bell": "i-lucide-bell",
			"settings": "i-lucide-settings",
			"copy": "i-lucide-copy",
			"calendar": "i-lucide-calendar",
			"trash": "i-lucide-trash-2",
			"arrow-up": "i-lucide-arrow-up",
			"indent": "i-lucide-corner-down-right",
			"outdent": "i-lucide-corner-up-left"
		};
		const { rest, cls } = useEuAttrs(() => "inline-block size-[1em] shrink-0 align-[-0.125em]");
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(_sfc_main, (0, vue_exports.mergeProps)({
				name: ICONS[__props.name],
				"aria-hidden": "true"
			}, (0, vue_exports.unref)(rest), { class: (0, vue_exports.unref)(cls) }, _attrs), null, _parent));
		};
	}
});
// app/components/eu/Glyph.vue
var _sfc_setup = Glyph_vue_vue_type_script_setup_true_lang_default.setup;
Glyph_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Glyph.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var Glyph_default = Object.assign(Glyph_vue_vue_type_script_setup_true_lang_default, { __name: "EuGlyph" });

export { Glyph_default as G, Label_default as L, useLazyFetch as a, usePageActive as b, useFetch as u };
//# sourceMappingURL=Glyph-BlTatmFn.mjs.map

import { v as vue_exports, w as useNuxtApp, A as useAppConfig, D as useRuntimeConfig, E as useHead, h as useState, _ as __exportAll } from '../virtual/entry.mjs';
import 'node:http';
import 'node:https';
import 'node:zlib';
import 'node:stream';
import 'node:buffer';
import 'node:util';
import 'node:url';
import 'node:net';
import 'node:fs';
import 'node:path';
import '../routes/renderer.mjs';
import '../nitro/nitro.mjs';
import 'unhead/server';
import '../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'drizzle-orm';
import 'node:events';
import 'node:crypto';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import 'node:fs/promises';
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:dgram';
import '@iconify/utils';
import 'consola';
import 'vue-bundle-renderer/runtime';
import 'nostics';
import 'devalue';
import 'tailwind-variants';
import 'tailwind-merge';
import 'node:module';

// ../../node_modules/.pnpm/fnv1a-64@0.1.2/node_modules/fnv1a-64/dist/index.mjs
/**
* Compute the 64-bit FNV-1a hash of a string as two 32-bit lanes.
*
* This is the fast core: no BigInt, no allocations, plain `Math.imul`-free
* 32-bit arithmetic. Prefer {@link fnv1a64Hex} or {@link fnv1a64Base36} for a
* usable key; use this directly only when you want to avoid string formatting.
*
* The hash is computed over UTF-16 code units (`str.charCodeAt(i)`), not UTF-8
* bytes. For ASCII input this matches a canonical FNV-1a-64; for non-ASCII it
* does not. See the README for details.
*
* @param str - The string to hash.
* @returns The `{ high, low }` 32-bit lanes of the 64-bit hash.
*/
function fnv1a64(str) {
	const len = str.length;
	let i = 0;
	let t0 = 0;
	let v0 = 8997;
	let t1 = 0;
	let v1 = 33826;
	let t2 = 0;
	let v2 = 40164;
	let t3 = 0;
	let v3 = 52210;
	while (i < len) {
		v0 ^= str.charCodeAt(i++);
		t0 = v0 * 435;
		t1 = v1 * 435;
		t2 = v2 * 435;
		t3 = v3 * 435;
		t2 += v0 << 8;
		t3 += v1 << 8;
		t1 += t0 >>> 16;
		v0 = t0 & 65535;
		t2 += t1 >>> 16;
		v1 = t1 & 65535;
		v3 = t3 + (t2 >>> 16) & 65535;
		v2 = t2 & 65535;
	}
	return {
		high: (v3 << 16 | v2) >>> 0,
		low: (v1 << 16 | v0) >>> 0
	};
}
/**
* Compute the 64-bit FNV-1a hash of a string as a `bigint`.
*
* Ergonomic and comparable, at the cost of composing the two lanes into a
* `bigint`. For a compact string key, prefer {@link fnv1a64Base36}.
*
* @param str - The string to hash.
* @returns The 64-bit hash as an unsigned `bigint`.
*/
function fnv1a64BigInt(str) {
	const { high, low } = fnv1a64(str);
	return BigInt(high) << 32n | BigInt(low);
}
var hexDigits = "0123456789abcdef";
Array.from({ length: 256 }, (_, i) => hexDigits.charAt(i >> 4) + hexDigits.charAt(i & 15));
/**
* Compute the 64-bit FNV-1a hash of a string as a base36 string.
*
* This is the shortest textual form (up to 13 characters) and is ideal for
* cache keys. The length varies with the value; it is not zero-padded. Equal
* inputs always produce identical strings.
*
* @param str - The string to hash.
* @returns A base36 string of the 64-bit hash.
*/
function fnv1a64Base36(str) {
	return fnv1a64BigInt(str).toString(36);
}
// ../../node_modules/.pnpm/@nuxt+icon@2.6.4_@nuxt+schema@4.7.1_confbox@0.3.2_dotenv@17.4.2_giget@3.3.1_jiti@2.7.0__c0fc11615c97633a545fa034c9f9c37e/node_modules/@nuxt/icon/dist/runtime/components/customize-hash.js
function useCustomizeHash(getCustomize) {
	const customize = getCustomize();
	if (typeof customize === "function") {
		const id = (0, vue_exports.useId)();
		const ssrHashes = useState("nuxt-icon-customize", () => ({}));
		const sourceHash = fnv1a64Base36(customize.toString());
		ssrHashes.value[id] = sourceHash;
	}
	return (0, vue_exports.computed)(() => {
		const customize2 = getCustomize();
		if (typeof customize2 !== "function") return;
		return fnv1a64Base36(customize2.toString());
	});
}
// ../../node_modules/.pnpm/@nuxt+icon@2.6.4_@nuxt+schema@4.7.1_confbox@0.3.2_dotenv@17.4.2_giget@3.3.1_jiti@2.7.0__c0fc11615c97633a545fa034c9f9c37e/node_modules/@nuxt/icon/dist/runtime/components/css-selectors.js
function escapeCssSelector(selector) {
	return selector.replace(/([^\w-])/g, "\\$1");
}
// ../../node_modules/.pnpm/@nuxt+icon@2.6.4_@nuxt+schema@4.7.1_confbox@0.3.2_dotenv@17.4.2_giget@3.3.1_jiti@2.7.0__c0fc11615c97633a545fa034c9f9c37e/node_modules/@nuxt/icon/dist/runtime/components/resolve-name.js
var collectionSetCache = /* @__PURE__ */ new WeakMap();
function getCollectionSet(collections) {
	if (!collections) return;
	const key = (0, vue_exports.toRaw)(collections);
	let set = collectionSetCache.get(key);
	if (!set) {
		set = { value: new Set(key) };
		collectionSetCache.set(key, set);
	}
	return set.value;
}
function findCollection(name, collections) {
	let index = name.lastIndexOf("-");
	while (index > 0) {
		const collection = name.slice(0, index);
		if (collections.has(collection)) return collection;
		index = name.lastIndexOf("-", index - 1);
	}
}
function resolveName(name, options) {
	const bare = name.startsWith(options.cssSelectorPrefix) ? name.slice(options.cssSelectorPrefix.length) : name;
	const resolved = options.aliases?.[bare] || bare;
	if (!resolved.includes(":")) {
		const collections = getCollectionSet(options.collections);
		const collection = collections && findCollection(resolved, collections);
		return collection ? collection + ":" + resolved.slice(collection.length + 1) : resolved;
	}
	return resolved;
}
// ../../node_modules/.pnpm/@nuxt+icon@2.6.4_@nuxt+schema@4.7.1_confbox@0.3.2_dotenv@17.4.2_giget@3.3.1_jiti@2.7.0__c0fc11615c97633a545fa034c9f9c37e/node_modules/@nuxt/icon/dist/runtime/components/name.js
function useResolvedName(getName) {
	const options = useAppConfig().icon;
	return (0, vue_exports.computed)(() => resolveName(getName(), options));
}
function resolveCustomizeFn(customize, globalCustomize) {
	if (customize === false) return void 0;
	if (customize === true || customize === null) return globalCustomize;
	return customize;
}
// ../../node_modules/.pnpm/@nuxt+icon@2.6.4_@nuxt+schema@4.7.1_confbox@0.3.2_dotenv@17.4.2_giget@3.3.1_jiti@2.7.0__c0fc11615c97633a545fa034c9f9c37e/node_modules/@nuxt/icon/dist/runtime/components/css.js
var runtime;
function loadRuntime() {
	return runtime ? Promise.resolve(runtime) : import('./css-runtime-_ytAcz6t.mjs').then((r) => runtime = r);
}
var SYMBOL_SERVER_CSS = "NUXT_ICONS_SERVER_CSS";
var NuxtIconCss = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	name: "NuxtIconCss",
	props: {
		name: {
			type: String,
			required: true
		},
		customize: {
			type: [
				Function,
				Boolean,
				null
			],
			default: null,
			required: false
		}
	},
	setup(props) {
		const nuxt = useNuxtApp();
		const options = useAppConfig().icon;
		const customizeHash = useCustomizeHash(() => props.customize);
		const cssClass = (0, vue_exports.computed)(() => {
			if (!props.name) return "";
			const base = options.cssSelectorPrefix + props.name;
			if (customizeHash.value) return base + "--customized-" + customizeHash.value;
			return base;
		});
		const selector = (0, vue_exports.computed)(() => "." + escapeCssSelector(cssClass.value));
		function getCSS(rt, icon, withLayer = true, iconSelector = selector.value) {
			if (options.cssWherePseudo) iconSelector = `:where(${iconSelector})`;
			const css = rt.getCachedIconCSS(icon, iconSelector, resolveCustomizeFn(props.customize, options.customize));
			if (options.cssLayer && withLayer) return `@layer ${options.cssLayer} { ${css} }`;
			return css;
		}
		(0, vue_exports.onServerPrefetch)(async () => {
			if (!(useRuntimeConfig().icon || {})?.serverKnownCssClasses?.includes(cssClass.value)) {
				const rt = await loadRuntime();
				const icon = await rt.loadIcon(props.name, options.fetchTimeout).catch(() => null);
				if (!icon) return null;
				let ssrCSS = nuxt.vueApp._context.provides[SYMBOL_SERVER_CSS];
				if (!ssrCSS) {
					ssrCSS = nuxt.vueApp._context.provides[SYMBOL_SERVER_CSS] = /* @__PURE__ */ new Map();
					nuxt.runWithContext(() => {
						useHead({ style: [() => {
							const sep = "";
							let css = Array.from(ssrCSS.values()).sort().join(sep);
							if (options.cssLayer) css = `@layer ${options.cssLayer} {${sep}${css}${sep}}`;
							return { innerHTML: css };
						}] }, {
							tagPriority: "low",
							head: nuxt.ssrContext?.head
						});
					});
				}
				if (cssClass.value && !ssrCSS.has(cssClass.value)) {
					const css = getCSS(rt, icon, false);
					ssrCSS.set(cssClass.value, css);
				}
				return null;
			}
		});
		return () => (0, vue_exports.h)("span", { class: ["iconify", cssClass.value] });
	}
});
// virtual:nuxt:%23build%2Fnuxt-icon-svg.mjs
var NuxtIconSvg = /* @__PURE__ */ (0, vue_exports.defineAsyncComponent)(() => import('./svg-BAVzMUiX.mjs').then((r) => r.NuxtIconSvg));
// ../../node_modules/.pnpm/@nuxt+icon@2.6.4_@nuxt+schema@4.7.1_confbox@0.3.2_dotenv@17.4.2_giget@3.3.1_jiti@2.7.0__c0fc11615c97633a545fa034c9f9c37e/node_modules/@nuxt/icon/dist/runtime/components/index.js
var components_exports = /* @__PURE__ */ __exportAll({ default: () => components_default });
var components_default = (0, vue_exports.defineComponent)({
	name: "NuxtIcon",
	props: {
		name: {
			type: String,
			required: true
		},
		mode: {
			type: String,
			required: false,
			default: null
		},
		size: {
			type: [Number, String],
			required: false,
			default: null
		},
		customize: {
			type: [
				Function,
				Boolean,
				null
			],
			default: null,
			required: false
		}
	},
	setup(props, { slots }) {
		const nuxtApp = useNuxtApp();
		const runtimeOptions = useAppConfig().icon;
		const name = useResolvedName(() => props.name);
		const component = (0, vue_exports.computed)(() => nuxtApp.vueApp?.component(name.value) || ((props.mode || runtimeOptions.mode) === "svg" ? NuxtIconSvg : NuxtIconCss));
		const style = (0, vue_exports.computed)(() => {
			const size = props.size || runtimeOptions.size;
			return size ? { fontSize: Number.isNaN(+size) ? size : size + "px" } : null;
		});
		return () => (0, vue_exports.h)(component.value, {
			...runtimeOptions.attrs,
			name: name.value,
			class: runtimeOptions.class,
			style: style.value,
			customize: props.customize
		}, slots);
	}
});

export { fnv1a64Base36 as a, useResolvedName as i, components_exports as n, resolveCustomizeFn as r, components_default as t };
//# sourceMappingURL=components-C96-skW-.mjs.map

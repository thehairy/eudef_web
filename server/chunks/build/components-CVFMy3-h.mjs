import { v as vue_exports, k as useNuxtApp, H as useAppConfig, c as useRuntimeConfig, I as useHead, J as useState, _ as __exportAll } from '../virtual/entry.mjs';
import { f as fnv1a64Base36 } from './dist-DoKdccrn.mjs';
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
import 'node:events';
import 'node:crypto';
import '@iconify/utils';
import 'consola';
import 'vue-bundle-renderer/runtime';
import 'nostics';
import 'devalue';
import 'tailwind-variants';
import 'node:module';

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
// ../../node_modules/.pnpm/@nuxt+icon@2.6.4_@nuxt+schema@4.7.1_confbox@0.3.2_dotenv@17.4.2_giget@3.3.1_jiti@2.7.0__c0fc11615c97633a545fa034c9f9c37e/node_modules/@nuxt/icon/dist/runtime/components/css.js
var runtime;
function loadRuntime() {
	return runtime ? Promise.resolve(runtime) : import('./css-runtime-DSRWPL4E.mjs').then((r) => runtime = r);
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
var NuxtIconSvg = /* @__PURE__ */ (0, vue_exports.defineAsyncComponent)(() => import('./svg-Dp2v-ZpP.mjs').then((r) => r.NuxtIconSvg));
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

export { useResolvedName as i, components_exports as n, resolveCustomizeFn as r, components_default as t };
//# sourceMappingURL=components-CVFMy3-h.mjs.map

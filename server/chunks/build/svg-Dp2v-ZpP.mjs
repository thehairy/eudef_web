import { u as useAsyncData } from './asyncData-BZmoSvvN.mjs';
import { v as vue_exports, k as useNuxtApp, H as useAppConfig } from '../virtual/entry.mjs';
import { getIcon, Icon, addIcon } from './iconify-C-_KaXug.mjs';
import { i as init, l as loadIcon, s as setupIconify } from './shared-DdLKdVt6.mjs';
import { i as useResolvedName, r as resolveCustomizeFn } from './components-CVFMy3-h.mjs';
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
import './dist-DoKdccrn.mjs';

// ../../node_modules/.pnpm/@nuxt+icon@2.6.4_@nuxt+schema@4.7.1_confbox@0.3.2_dotenv@17.4.2_giget@3.3.1_jiti@2.7.0__c0fc11615c97633a545fa034c9f9c37e/node_modules/@nuxt/icon/dist/runtime/components/svg.js
var NuxtIconSvg = /* @__PURE__ */ (0, vue_exports.defineComponent)({
	name: "NuxtIconSvg",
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
	setup(props, { slots }) {
		setupIconify();
		const nuxt = useNuxtApp();
		const options = useAppConfig().icon;
		const name = useResolvedName(() => props.name);
		const storeKey = "i-" + name.value;
		if (name.value) (0, vue_exports.onServerPrefetch)(async () => {
			{
				if (storeKey in nuxt.payload.data) return;
				init(addIcon);
				const icon = getIcon(name.value);
				if (icon) {
					nuxt.payload.data[storeKey] = icon;
					return;
				}
				await useAsyncData(storeKey, async () => await loadIcon(name.value, options.fetchTimeout), { deep: false });
			}
		});
		const idPrefix = (0, vue_exports.useId)().replace(/-/g, "_") + "ID";
		return () => {
			const customize = resolveCustomizeFn(props.customize, options.customize);
			return (0, vue_exports.h)(Icon, {
				icon: name.value,
				ssr: true,
				customise: (body, ...args) => replaceIDs(customize?.(body, ...args) ?? body, idPrefix)
			}, slots);
		};
	}
});
var idRE = /\sid="(\S+)"/g;
function replaceIDs(body, prefix) {
	const ids = new Set(Array.from(body.matchAll(idRE), (m) => m[1]));
	let index = 0;
	for (const id of ids) {
		const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		body = body.replace(new RegExp(`([#;"])(${escaped})([")]|\\.[a-z])`, "g"), `$1${prefix}${index++}\0$3`);
	}
	return body.replace(/\sid="([^"]*)\0"/g, ` id='$1'`).replaceAll("\0", "");
}

export { NuxtIconSvg };
//# sourceMappingURL=svg-Dp2v-ZpP.mjs.map

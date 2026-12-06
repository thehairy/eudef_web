import { s as ssrRenderNuxtLink, N as NuxtLink } from './nuxt-link-KxEcA1lD.mjs';
import { v as vue_exports, u as useSeoMeta, x as useAuth, s as server_renderer_exports, a as ssrRenderList, r as renderList, c as useRuntimeConfig, y as fetchDefaults, z as useRequestFetch, o as require_shared_cjs_prod, $ as $fetch$1 } from '../virtual/entry.mjs';
import { u as useAsyncData, d as dataDiagnostics } from './asyncData-BZmoSvvN.mjs';
import { f as fnv1a64Base36 } from './dist-DoKdccrn.mjs';
import { S as SiteHeader_default } from './SiteHeader-pxDahZKf.mjs';
import { p as publicAssetsURL } from '../routes/renderer.mjs';
import { B as Button_default, _ as _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default } from './Button-CC1iwYN5.mjs';
import { L as Label_default, C as Card_default } from './Card-CHRYWm60.mjs';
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
import 'tailwind-variants';
import 'node:module';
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
import 'tailwind-merge';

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
// \0virtual:public?%2Fimg%2Fhero%2Feudef-flag.mp4
var _virtual_public__2Fimg_2Fhero_2Feudef_flag_default$1 = publicAssetsURL("/img/hero/eudef-flag.mp4");
// \0virtual:public?%2Fimg%2Fhero%2Feudef-flag.webp
var _virtual_public__2Fimg_2Fhero_2Feudef_flag_default = publicAssetsURL("/img/hero/eudef-flag.webp");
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
var _sfc_setup$1 = Progress_vue_vue_type_script_setup_true_lang_default.setup;
Progress_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/Progress.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var Progress_default = Object.assign(Progress_vue_vue_type_script_setup_true_lang_default, { __name: "EuProgress" });
// app/pages/index.vue?vue&type=script&setup=true&lang.ts
var portalHref = "/portal";
var index_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "index",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "EUDEF · European Defence Force",
			description: "Deutscher Arma 3 MilSim-Clan: taktisches MilSim mit Fokus auf Spielspaß. Fiktive Kampagnen, dynamische Zeus-Missionen, keine schriftliche Bewerbung.",
			ogTitle: "EUDEF · European Defence Force",
			ogDescription: "Taktisches MilSim mit Fokus auf Spielspaß.",
			ogType: "website"
		});
		const config = useRuntimeConfig();
		const { me, refresh } = useAuth();
		[__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useAsyncData("landing:me", () => refresh().catch(() => null))), await __temp, __restore();
		const { data: missions } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/public/missions", { default: () => [] }, "$QD8d9NkvSp")), __temp = await __temp, __restore(), __temp);
		const loggedIn = (0, vue_exports.computed)(() => !!me.value && me.value.state !== "anonymous");
		const TYPE_LABEL = {
			main_event: "Hauptevent",
			off_duty: "Offduty",
			drill: "Manöver",
			training: "Ausbildung"
		};
		const dayFmt = new Intl.DateTimeFormat("de-DE", {
			timeZone: "Europe/Berlin",
			weekday: "short",
			day: "2-digit",
			month: "2-digit",
			year: "numeric"
		});
		const timeFmt = new Intl.DateTimeFormat("de-DE", {
			timeZone: "Europe/Berlin",
			hour: "2-digit",
			minute: "2-digit"
		});
		function when(value) {
			const d = new Date(value);
			return `${dayFmt.format(d).replace(",", "").toUpperCase()} · ${timeFmt.format(d)}`;
		}
		const discordHref = (0, vue_exports.computed)(() => config.public.discordInvite || "#");
		const loginLabel = (0, vue_exports.computed)(() => loggedIn.value ? "Zum Portal" : "Member-Login");
		const pct = (m) => m.slots.total ? Math.round(m.slots.taken / m.slots.total * 100) : 0;
		const facts = [
			{
				label: "Spielzeiten",
				value: "Fr & Sa ab 19:00 Uhr"
			},
			{
				label: "Stärke",
				value: "20–25 aktive Spieler"
			},
			{
				label: "Voraussetzung",
				value: "Keine DLCs nötig"
			},
			{
				label: "Einstieg",
				value: "Direktes Kennenlernen & Techcheck"
			}
		];
		const concept = [
			{
				title: "Erfahrene Gemeinschaft",
				text: "Gegründet im November 2023 aus zwei etablierten Clans, die seit 2020 bzw. 2021 bestehen. Strukturierte Gruppen und Trupps bei 20–25 aktiven Mitgliedern."
			},
			{
				title: "Dynamisches MilSim",
				text: "Eigene Missionen aus dem 3DEN-Editor, live gesteuert durch einen eventleitenden Zeus. Realistischer Simulationsgrad gepaart mit echtem Spielspaß."
			},
			{
				title: "Unkomplizierter Einstieg",
				text: "Keine Bewerbungsschreiben. Erstes Gespräch & Techcheck auf dem TeamSpeak – den Termin wählst du nach dem Discord-Login selbst. Erstmal mitspielen, danach entscheiden."
			},
			{
				title: "Anfänger & Veteranen",
				text: "Umfangreiches eigenes Lexikon mit Guides zu ACE, ACRE und Performance-Optimierung – für einen reibungslosen Start.",
				link: {
					to: "/portal/lexikon",
					label: "Zum Lexikon →"
				},
				id: "lexikon"
			}
		];
		const tech = [
			{
				code: "SRV",
				text: "Eigener dedizierter Gameserver"
			},
			{
				code: "DLC",
				text: "Keine Pflicht-DLCs bei Hauptevents"
			},
			{
				code: "SYN",
				text: "Modset-Preset & Sync-Anleitung im Panel"
			}
		];
		const coreMods = [
			"ACE",
			"ACRE",
			"RHS",
			"CUP",
			"NIArms",
			"KAT Medical",
			"EUFOR Mod"
		];
		(0, vue_exports.ref)(null);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				id: "top",
				class: "text-ink min-h-[100vh] bg-bg font-sans text-[16px] leading-[1.55]"
			}, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(SiteHeader_default, {
				links: "",
				sticky: ""
			}, null, _parent));
			_push(`<main><section class="hero-bg relative overflow-hidden border-b border-b-line"><video class="hero-flag"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Fhero_2Feudef_flag_default$1)}${(0, server_renderer_exports.ssrRenderAttr)("poster", _virtual_public__2Fimg_2Fhero_2Feudef_flag_default)} autoplay muted loop playsinline preload="auto" disablepictureinpicture aria-hidden="true" tabindex="-1"></video><img class="hero-flag hero-flag-still"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Fhero_2Feudef_flag_default)} alt="" aria-hidden="true"><div class="hero-flag-fade" aria-hidden="true"></div><div class="relative z-1 max-w-[1440px] my-0 mx-auto px-8 pt-32 pb-18 box-border"><p class="mx-0 mt-0 mb-5 font-mono text-[13px] tracking-[0.12em] text-accent-text"> // ARMA 3 · MILSIM-CLAN · GEGRÜNDET 11/2023 </p><h1 class="font-display font-bold uppercase m-0 text-[clamp(48px,7vw,92px)] leading-[0.95] tracking-[0.02em] max-w-[960px]"> European Defence Force </h1><p class="text-ink-soft font-semibold mx-0 mt-3.5 mb-0 font-display text-[clamp(24px,3vw,36px)] leading-[1.15] max-w-[820px]"> Taktisches MilSim mit Fokus auf Spielspaß. </p><p class="text-ink-muted mx-0 mt-6 mb-0 text-[18px] max-w-[640px]"> Fiktive Kampagnen weltweit. Dynamische Zeus-Missionen. Keine schriftliche Bewerbung – werde Teil einer eingespielten Gemeinschaft. </p><div class="flex flex-wrap gap-3 mt-9">`);
			if ((0, vue_exports.unref)(config).public.discordInvite) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "l",
				variant: "primary",
				href: (0, vue_exports.unref)(discordHref),
				target: "_blank",
				rel: "noopener noreferrer"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Jetzt auf Discord melden <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><path d="M5 12h14M13 6l6 6-6 6"${_scopeId}></path></svg>`);
					else return [(0, vue_exports.createTextVNode)(" Jetzt auf Discord melden "), ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
						width: "18",
						height: "18",
						viewBox: "0 0 24 24",
						fill: "none",
						stroke: "currentColor",
						"stroke-width": "2",
						"stroke-linecap": "round",
						"stroke-linejoin": "round",
						"aria-hidden": "true"
					}, [(0, vue_exports.createVNode)("path", { d: "M5 12h14M13 6l6 6-6 6" })]))];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "l",
				href: "#einsaetze"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Nächste Missionen ansehen `);
					else return [(0, vue_exports.createTextVNode)(" Nächste Missionen ansehen ")];
				}),
				_: 1
			}, _parent));
			_push(`</div></div><div class="relative z-1 max-w-[1440px] my-0 mx-auto px-8 pt-0 pb-14 box-border"><dl class="m-0 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] border border-line rounded-md bg-[rgba(22,25,32,0.88)]"><!--[-->`);
			ssrRenderList(facts, (f) => {
				_push(`<div class="border-r border-line px-5.5 py-4.5 last:border-r-0">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, {
					as: "dt",
					class: "uppercase"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(f.label)}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.label), 1)];
					}),
					_: 2
				}, _parent));
				_push(`<dd class="font-semibold mx-0 mt-1.5 mb-0">${(0, server_renderer_exports.ssrInterpolate)(f.value)}</dd></div>`);
			});
			_push(`<!--]--></dl></div></section><section id="einsaetze" class="max-w-[1440px] my-0 mx-auto px-8 pt-24 pb-0 box-border scroll-mt-20"><div class="flex flex-wrap gap-4 items-end justify-between mb-8"><div><p class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text"> 01 / NÄCHSTE EINSÄTZE </p><h2 class="font-display font-bold uppercase m-0 text-[44px] leading-[1]"> Live aus dem Einsatzportal </h2></div>`);
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "text-[14px] font-semibold no-underline py-2.5 px-0",
				to: "/portal/missionen"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Alle Missionen im Panel → `);
					else return [(0, vue_exports.createTextVNode)(" Alle Missionen im Panel → ")];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
			if ((0, vue_exports.unref)(missions).length) {
				_push(`<div class="gap-5 grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))]" data-testid="missions"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(missions), (m) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
						key: m.id,
						as: "article",
						class: "flex flex-col"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<div class="border-b border-line flex items-center gap-2 justify-between py-4 px-5"${_scopeId}><span class="flex flex-wrap gap-1.5"${_scopeId}><span class="font-mono text-[11px] font-medium tracking-[0.1em] py-1 px-2 rounded-xs bg-accent text-bg"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((TYPE_LABEL[m.type] ?? m.type).toUpperCase())}</span><!--[-->`);
								ssrRenderList(m.dlcs, (d) => {
									_push(`<span class="font-mono text-warn-text text-[11px] font-medium tracking-[0.1em] py-0.75 px-1.75 rounded-xs border border-warn"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(d.toUpperCase())} NÖTIG</span>`);
								});
								_push(`<!--]--></span><span class="font-mono text-ink-soft text-[13px] whitespace-nowrap"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(when(m.startsAt))}</span></div><div class="flex flex-col gap-4 p-5 grow"${_scopeId}><h3 class="font-display font-bold uppercase m-0 text-[28px] leading-[1.05]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(m.title)}</h3><dl class="text-[14px] m-0 grid grid-cols-[120px_1fr] gap-y-1.5 gap-x-3"${_scopeId}><dt class="text-ink-dim"${_scopeId}> Karte </dt><dd class="m-0"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(m.map || "–")}</dd><dt class="text-ink-dim"${_scopeId}> Hauptzeus </dt><dd class="m-0"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(m.zeus ?? "–")}</dd><dt class="text-ink-dim"${_scopeId}> Missionsbauer </dt><dd class="m-0"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(m.builder ?? "–")}</dd></dl>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Progress_default, {
									class: "mt-auto",
									label: "Freigegebene Slots",
									value: `${m.slots.taken} / ${m.slots.total} belegt`,
									percent: pct(m)
								}, null, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									variant: "accent",
									class: "flex",
									to: `/portal/missionen/${m.id}`
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Zum Briefing &amp; Slotten `);
										else return [(0, vue_exports.createTextVNode)(" Zum Briefing & Slotten ")];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`</div>`);
							} else return [(0, vue_exports.createVNode)("div", { class: "border-b border-line flex items-center gap-2 justify-between py-4 px-5" }, [(0, vue_exports.createVNode)("span", { class: "flex flex-wrap gap-1.5" }, [(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] font-medium tracking-[0.1em] py-1 px-2 rounded-xs bg-accent text-bg" }, (0, vue_exports.toDisplayString)((TYPE_LABEL[m.type] ?? m.type).toUpperCase()), 1), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(m.dlcs, (d) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: d,
									class: "font-mono text-warn-text text-[11px] font-medium tracking-[0.1em] py-0.75 px-1.75 rounded-xs border border-warn"
								}, (0, vue_exports.toDisplayString)(d.toUpperCase()) + " NÖTIG", 1);
							}), 128))]), (0, vue_exports.createVNode)("span", { class: "font-mono text-ink-soft text-[13px] whitespace-nowrap" }, (0, vue_exports.toDisplayString)(when(m.startsAt)), 1)]), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4 p-5 grow" }, [
								(0, vue_exports.createVNode)("h3", { class: "font-display font-bold uppercase m-0 text-[28px] leading-[1.05]" }, (0, vue_exports.toDisplayString)(m.title), 1),
								(0, vue_exports.createVNode)("dl", { class: "text-[14px] m-0 grid grid-cols-[120px_1fr] gap-y-1.5 gap-x-3" }, [
									(0, vue_exports.createVNode)("dt", { class: "text-ink-dim" }, " Karte "),
									(0, vue_exports.createVNode)("dd", { class: "m-0" }, (0, vue_exports.toDisplayString)(m.map || "–"), 1),
									(0, vue_exports.createVNode)("dt", { class: "text-ink-dim" }, " Hauptzeus "),
									(0, vue_exports.createVNode)("dd", { class: "m-0" }, (0, vue_exports.toDisplayString)(m.zeus ?? "–"), 1),
									(0, vue_exports.createVNode)("dt", { class: "text-ink-dim" }, " Missionsbauer "),
									(0, vue_exports.createVNode)("dd", { class: "m-0" }, (0, vue_exports.toDisplayString)(m.builder ?? "–"), 1)
								]),
								(0, vue_exports.createVNode)(Progress_default, {
									class: "mt-auto",
									label: "Freigegebene Slots",
									value: `${m.slots.taken} / ${m.slots.total} belegt`,
									percent: pct(m)
								}, null, 8, ["value", "percent"]),
								(0, vue_exports.createVNode)(Button_default, {
									variant: "accent",
									class: "flex",
									to: `/portal/missionen/${m.id}`
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Zum Briefing & Slotten ")]),
									_: 1
								}, 8, ["to"])
							])];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]--></div>`);
			} else _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-6 text-ink-soft" data-testid="missions-empty"> Gerade ist keine Mission veröffentlicht. Gespielt wird freitags und samstags ab 19:00 Uhr – schau auf unserem Discord vorbei. </p>`);
			_push(`</section><section id="ueber" class="max-w-[1440px] my-0 mx-auto px-8 pt-28 pb-0 box-border scroll-mt-20"><p class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text"> 02 / ÜBER EUDEF </p><h2 class="font-display font-bold uppercase mx-0 mt-0 mb-8 text-[44px] leading-[1]"> Unser Konzept </h2><div class="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-px bg-line border border-line rounded-md overflow-hidden"><!--[-->`);
			ssrRenderList(concept, (c, i) => {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttr)("id", c.id)} class="flex flex-col bg-surface-200 py-8 px-7 gap-3.5 scroll-mt-20"><div class="flex items-center justify-between"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--accent-text)" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`);
				if (i === 0) _push(`<!--[--><circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"></path><circle cx="17" cy="9" r="2.5"></circle><path d="M17 14c2.8 0 4.5 2 4.5 5"></path><!--]-->`);
				else if (i === 1) _push(`<!--[--><circle cx="12" cy="12" r="8.5"></circle><circle cx="12" cy="12" r="3"></circle><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"></path><!--]-->`);
				else if (i === 2) _push(`<path d="M4 12.5l5 5L20 6.5"></path>`);
				else _push(`<!--[--><path d="M4 4.5h6a2 2 0 0 1 2 2V20a1.5 1.5 0 0 0-1.5-1.5H4z"></path><path d="M20 4.5h-6a2 2 0 0 0-2 2V20a1.5 1.5 0 0 1 1.5-1.5H20z"></path><!--]-->`);
				_push(`</svg><span class="font-mono text-ink-dim text-[12px]">0${(0, server_renderer_exports.ssrInterpolate)(i + 1)}</span></div><h3 class="font-display font-bold uppercase m-0 text-[24px]">${(0, server_renderer_exports.ssrInterpolate)(c.title)}</h3><p class="text-ink-muted text-[15px] m-0">${(0, server_renderer_exports.ssrInterpolate)(c.text)}</p>`);
				if (c.link) _push(ssrRenderNuxtLink(NuxtLink, {
					class: "text-[14px] font-semibold no-underline py-1.5 px-0 text-accent-text",
					to: c.link.to
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(c.link.label)}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.link.label), 1)];
					}),
					_: 2
				}, _parent));
				else _push(`<!---->`);
				_push(`</div>`);
			});
			_push(`<!--]--></div></section><section id="technik" class="max-w-[1440px] my-0 mx-auto px-8 pt-28 pb-0 box-border scroll-mt-20"><div class="flex flex-wrap gap-12"><div class="flex-[1_1_380px] min-w-0"><p class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text"> 03 / MODSET &amp; TECHNIK </p><h2 class="font-display font-bold uppercase mx-0 mt-0 mb-5 text-[44px] leading-[1]"> Flüssige Events,<br>schlankes Modset </h2><p class="text-ink-muted m-0 max-w-[520px]"> Unsere Einsätze laufen auf einem eigenen dedizierten Gameserver. Bei Hauptevents setzen wir keine DLCs voraus – das Modset bekommst du als Preset direkt aus dem Missions-Briefing. </p><ul class="flex flex-col list-none mx-0 mt-7 mb-0 p-0 gap-px bg-line border border-line rounded-md overflow-hidden"><!--[-->`);
			ssrRenderList(tech, (t) => {
				_push(`<li class="flex items-center gap-3.5 py-4 px-4.5 bg-surface-200"><span class="font-mono text-[12px] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(t.code)}</span><span>${(0, server_renderer_exports.ssrInterpolate)(t.text)}</span></li>`);
			});
			_push(`<!--]--></ul></div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
				as: "div",
				class: "flex-[1_1_420px] min-w-0 p-7"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<p class="font-mono text-ink-dim text-[12px] mx-0 mt-0 mb-4.5 tracking-[0.12em]"${_scopeId}> KERN-MODS </p><div class="flex flex-wrap gap-2.5"${_scopeId}><!--[-->`);
						ssrRenderList(coreMods, (mod) => {
							_push(`<span class="font-mono text-[15px] font-medium py-2.5 px-4 border border-line-strong rounded-sm bg-bg"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(mod)}</span>`);
						});
						_push(`<!--]--><span class="font-mono text-[15px] font-medium py-2.25 px-3.75 border-2 border-accent rounded-sm text-accent-text bg-bg"${_scopeId}>EUDEF-Mods</span></div><p class="text-ink-dim text-[14px] mx-0 mt-6 mb-0"${_scopeId}> Vollständige Liste und Versionsstände im Member-Panel unter „Lexikon &amp; Technik“. </p>`);
					} else return [
						(0, vue_exports.createVNode)("p", { class: "font-mono text-ink-dim text-[12px] mx-0 mt-0 mb-4.5 tracking-[0.12em]" }, " KERN-MODS "),
						(0, vue_exports.createVNode)("div", { class: "flex flex-wrap gap-2.5" }, [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(coreMods, (mod) => {
							return (0, vue_exports.createVNode)("span", {
								key: mod,
								class: "font-mono text-[15px] font-medium py-2.5 px-4 border border-line-strong rounded-sm bg-bg"
							}, (0, vue_exports.toDisplayString)(mod), 1);
						}), 64)), (0, vue_exports.createVNode)("span", { class: "font-mono text-[15px] font-medium py-2.25 px-3.75 border-2 border-accent rounded-sm text-accent-text bg-bg" }, "EUDEF-Mods")]),
						(0, vue_exports.createVNode)("p", { class: "text-ink-dim text-[14px] mx-0 mt-6 mb-0" }, " Vollständige Liste und Versionsstände im Member-Panel unter „Lexikon & Technik“. ")
					];
				}),
				_: 1
			}, _parent));
			_push(`</div></section></main><footer class="mt-32 border-t border-t-line bg-bg-deep"><div class="max-w-[1440px] my-0 mx-auto px-8 pt-14 pb-8 box-border grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-10"><div><div class="flex items-center gap-3"><img class="block w-14 h-14"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default)} alt="" width="56" height="56"><p class="m-0 font-display font-bold text-[26px] tracking-[0.08em]"> EUDEF </p></div><p class="text-ink-muted text-[14px] mx-0 mt-1.5 mb-0"> European Defence Force – deutscher Arma 3 MilSim-Clan seit November 2023. </p></div><div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, {
				as: "p",
				class: "mx-0 mt-0 mb-3.5"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` KONTAKT `);
					else return [(0, vue_exports.createTextVNode)(" KONTAKT ")];
				}),
				_: 1
			}, _parent));
			_push(`<dl class="text-[14px] flex flex-col m-0 gap-2.5"><div><dt class="text-ink-dim"> Discord </dt><dd class="mx-0 mt-0.5 mb-0">`);
			if ((0, vue_exports.unref)(config).public.discordInvite) _push(`<a${(0, server_renderer_exports.ssrRenderAttr)("href", (0, vue_exports.unref)(discordHref))} target="_blank" rel="noopener noreferrer">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(config).public.discordInvite)}</a>`);
			else _push(`<span>–</span>`);
			_push(`</dd></div><div><dt class="text-ink-dim"> TeamSpeak </dt><dd class="font-mono text-[13px] mx-0 mt-0.5 mb-0">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(config).public.teamspeakAddress || "–")}</dd></div></dl></div><div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, {
				as: "p",
				class: "mx-0 mt-0 mb-3.5"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` KENNENLERNEN &amp; TECHCHECK `);
					else return [(0, vue_exports.createTextVNode)(" KENNENLERNEN & TECHCHECK ")];
				}),
				_: 1
			}, _parent));
			_push(`<p class="text-[14px] m-0">`);
			_push(ssrRenderNuxtLink(NuxtLink, {
				to: "/login",
				class: "text-ink underline underline-offset-3",
				"data-testid": "footer-booking"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`Termin buchen`);
					else return [(0, vue_exports.createTextVNode)("Termin buchen")];
				}),
				_: 1
			}, _parent));
			_push(`<br><span class="text-ink-muted">Nach dem Discord-Login Wunschtermine wählen, Gespräch auf dem TeamSpeak</span></p></div><nav aria-label="Footer">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, {
				as: "p",
				class: "mx-0 mt-0 mb-3.5"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` LINKS `);
					else return [(0, vue_exports.createTextVNode)(" LINKS ")];
				}),
				_: 1
			}, _parent));
			_push(`<div class="text-[14px] flex flex-col gap-1"><a class="no-underline py-1 px-0" href="#lexikon">Lexikon</a>`);
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "no-underline py-1 px-0",
				to: portalHref
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(loginLabel))}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(loginLabel)), 1)];
				}),
				_: 1
			}, _parent));
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "no-underline py-1 px-0",
				to: "/impressum"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`Impressum`);
					else return [(0, vue_exports.createTextVNode)("Impressum")];
				}),
				_: 1
			}, _parent));
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "no-underline py-1 px-0",
				to: "/datenschutz"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`Datenschutz`);
					else return [(0, vue_exports.createTextVNode)("Datenschutz")];
				}),
				_: 1
			}, _parent));
			_push(`</div></nav></div><div class="text-ink-dim text-[12px] flex flex-wrap gap-3 max-w-[1440px] my-0 mx-auto px-8 pt-5 pb-8 box-border border-t border-t-line justify-between"><span>© ${(0, server_renderer_exports.ssrInterpolate)((/* @__PURE__ */ new Date()).getFullYear())} EUDEF – European Defence Force</span><span>Community-Projekt. Arma 3 ist eine Marke von Bohemia Interactive.</span></div></footer></div>`);
		};
	}
});
// app/pages/index.vue
var _sfc_setup = index_vue_vue_type_script_setup_true_lang_default.setup;
index_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/index.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var pages_default = index_vue_vue_type_script_setup_true_lang_default;

export { pages_default as default };
//# sourceMappingURL=pages-BnAdfHtH.mjs.map

import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-NO8QLTlM.mjs';
import { v as vue_exports, a as useRoute, g as useAuth, E as createError, u as useSeoMeta, ah as useSiteOrigin, H as useHead, s as server_renderer_exports, N as NuxtLink, f as ssrRenderList, B as Button_default, G as useRuntimeConfig, ai as EVENT_TYPES } from '../virtual/entry.mjs';
import { u as useFetch, G as Glyph_default, L as Label_default } from './Glyph-BlTatmFn.mjs';
import { u as useAsyncData } from './asyncData-CG7WXqV7.mjs';
import { S as SiteHeader_default } from './SiteHeader-B9hsXvdo.mjs';
import { S as SiteFooter_default } from './SiteFooter-CQwjaprG.mjs';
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
import './components-Dn-z1qBs.mjs';
import './Icon-CksJ2l1Z.mjs';
import './_virtual_public-BZJ5mG-b.mjs';

// ../../packages/domain/src/missions/map-art.ts
var PALETTE = {
	insel: [
		"#173246",
		"#2C5C74",
		"#C9B27A",
		"#5E8A6A"
	],
	wald: [
		"#16251B",
		"#2F4A32",
		"#4F6B3E",
		"#7E8F5A"
	],
	wueste: [
		"#2E2416",
		"#6B5130",
		"#A88654",
		"#C9A86E"
	],
	winter: [
		"#1C2530",
		"#4C5D6E",
		"#A9B8C6",
		"#E3EAF0"
	],
	tropen: [
		"#0F2A26",
		"#1F5A4E",
		"#3E8A5E",
		"#8CC07A"
	],
	steppe: [
		"#26261A",
		"#55553A",
		"#8A8A5C",
		"#B8A974"
	]
};
/** Biom einer Freitext-Karte aus dem Namen */
function guessBiome(map) {
	const b = [
		"wald",
		"steppe",
		"insel",
		"wueste",
		"tropen",
		"winter"
	];
	let h = 0;
	for (const ch of map) h = (h + ch.charCodeAt(0)) % 997;
	return b[h % b.length];
}
function mapArtSvg(name, biome, w, h) {
	const pal = PALETTE[biome] ?? PALETTE.wald;
	let seed = 0;
	for (let i = 0; i < name.length; i++) seed = seed * 31 + name.charCodeAt(i) >>> 0;
	const rnd = () => {
		seed = seed * 1664525 + 0x3c6ef35f >>> 0;
		return seed / 4294967296;
	};
	const ridge = (base, amp, steps) => {
		const pts = [];
		for (let x = 0; x <= steps; x++) pts.push([Math.round(x / steps * w), Math.round(base + (rnd() - .5) * amp)]);
		return pts;
	};
	const poly = (pts) => `M0 ${h} L${pts.map((p) => `${p[0]} ${p[1]}`).join(" L")} L${w} ${h} Z`;
	const line = (pts) => `M${pts.map((p) => `${p[0]} ${p[1]}`).join(" L")}`;
	let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><rect width="${w}" height="${h}" fill="${pal[0]}"/>`;
	if (biome === "insel") {
		const cx = w * (.35 + rnd() * .3);
		const cy = h * (.45 + rnd() * .2);
		const rx = w * (.22 + rnd() * .12);
		const ry = h * (.28 + rnd() * .12);
		const pts = [];
		for (let i = 0; i < 18; i++) {
			const a = i / 18 * Math.PI * 2;
			const f = .75 + rnd() * .4;
			pts.push([Math.round(cx + Math.cos(a) * rx * f), Math.round(cy + Math.sin(a) * ry * f)]);
		}
		out += `<rect width="${w}" height="${h}" fill="${pal[1]}" opacity="0.35"/>`;
		out += `<path d="${line(pts)} Z" fill="${pal[2]}" stroke="${pal[2]}" stroke-width="${Math.max(2, w / 80)}" stroke-linejoin="round" opacity="0.9"/>`;
		out += `<path d="${line(pts.map((p) => [Math.round(cx + (p[0] - cx) * .62), Math.round(cy + (p[1] - cy) * .62)]))} Z" fill="${pal[3]}" opacity="0.85"/>`;
	} else [
		[
			.38,
			.35,
			pal[1]
		],
		[
			.58,
			.3,
			pal[2]
		],
		[
			.8,
			.22,
			pal[3]
		]
	].forEach((l, k) => {
		out += `<path d="${poly(ridge(h * l[0], h * l[1], 7 + k * 3))}" fill="${l[2]}" opacity="${.75 + k * .08}"/>`;
	});
	for (let i = 0; i < 3; i++) out += `<path d="${line(ridge(h * (.25 + i * .25), h * .18, 9))}" fill="none" stroke="#E8EAED" stroke-opacity="0.13" stroke-width="1"/>`;
	const g = Math.max(12, Math.round(h / 4));
	for (let i = g; i < w; i += g) out += `<path d="M${i} 0 V${h}" stroke="#E8EAED" stroke-opacity="0.06"/>`;
	for (let i = g; i < h; i += g) out += `<path d="M0 ${i} H${w}" stroke="#E8EAED" stroke-opacity="0.06"/>`;
	return `${out}</svg>`;
}
function mapArtUrl(name, biome, w, h) {
	return `data:image/svg+xml;utf8,${encodeURIComponent(mapArtSvg(name, biome || guessBiome(name), w, h))}`;
}
// app/components/eu/TypeChip.vue?vue&type=script&setup=true&lang.ts
var TypeChip_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "TypeChip",
	__ssrInlineRender: true,
	props: {
		type: {},
		size: {}
	},
	setup(__props) {
		/** Art eines Events als Chip (Hauptevent gefüllt, sonst Kontur in der Farbe der Art), wie in der Demo */
		const props = __props;
		const t = (0, vue_exports.computed)(() => EVENT_TYPES.find((x) => x.key === props.type) ?? {
			label: props.type,
			color: "#7C8595",
			key: props.type
		});
		const style = (0, vue_exports.computed)(() => props.type === "main_event" ? {
			background: t.value.color,
			color: "#0B0D10",
			borderColor: t.value.color
		} : {
			color: t.value.color,
			borderColor: t.value.color
		});
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<span${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: ["inline-flex items-center whitespace-nowrap rounded-xs border font-mono uppercase tracking-[0.08em]", __props.size === "s" ? "px-1.5 py-px text-[10px]" : "px-2 py-0.5 text-[11px]"],
				style: (0, vue_exports.unref)(style)
			}, _attrs))}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(t).label)}</span>`);
		};
	}
});
// app/components/eu/TypeChip.vue
var _sfc_setup$1 = TypeChip_vue_vue_type_script_setup_true_lang_default.setup;
TypeChip_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/TypeChip.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var TypeChip_default = Object.assign(TypeChip_vue_vue_type_script_setup_true_lang_default, { __name: "EuTypeChip" });
// app/pages/einsatz/[id].vue?vue&type=script&setup=true&lang.ts
var _id__vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "[id]",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		const route = useRoute();
		const config = useRuntimeConfig();
		const { me, refresh } = useAuth();
		[__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useAsyncData("einsatz:me", () => refresh().catch(() => null))), await __temp, __restore();
		const member = (0, vue_exports.computed)(() => me.value?.state === "member");
		const id = (0, vue_exports.computed)(() => Number(route.params.id));
		const { data: m, error } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch(() => `/api/public/missions/${id.value}`, "$fFofMGAdVT")), __temp = await __temp, __restore(), __temp);
		if (error.value || !m.value) throw createError({
			statusCode: 404,
			message: "Diesen Einsatz gibt es nicht oder er ist nicht veröffentlicht.",
			fatal: true
		});
		const TIME = new Intl.DateTimeFormat("de-DE", {
			timeZone: "Europe/Berlin",
			hour: "2-digit",
			minute: "2-digit"
		});
		const DAY = new Intl.DateTimeFormat("de-DE", {
			timeZone: "Europe/Berlin",
			weekday: "short",
			day: "2-digit",
			month: "2-digit",
			year: "numeric"
		});
		const time = (d) => TIME.format(new Date(d));
		const day = (d) => DAY.format(new Date(d)).replace(",", "");
		const mission = (0, vue_exports.computed)(() => m.value);
		const when = (0, vue_exports.computed)(() => `${day(mission.value.startsAt)} · ${time(mission.value.startsAt)} Uhr`);
		useSeoMeta({
			title: () => `${mission.value.title} · EUDEF`,
			description: () => `${when.value} · ${mission.value.map.name || "Karte offen"} · ${mission.value.slots.taken} / ${mission.value.slots.total} Slots belegt. So sieht ein Einsatzabend bei EUDEF aus.`,
			ogTitle: () => `${mission.value.title} · EUDEF`,
			ogDescription: () => `${when.value} · ${mission.value.slots.taken} / ${mission.value.slots.total} Slots belegt`,
			ogType: "website"
		});
		const origin = useSiteOrigin();
		const mapImage = (0, vue_exports.computed)(() => {
			const img = mission.value.map.image;
			if (!img || img.startsWith("data:")) return null;
			return img.startsWith("/") ? origin + img : img;
		});
		if (mapImage.value) useSeoMeta({
			ogImage: () => mapImage.value,
			ogImageWidth: null,
			ogImageHeight: null,
			ogImageAlt: () => mission.value.map.name || mission.value.title
		});
		useHead({ script: [{
			type: "application/ld+json",
			innerHTML: () => JSON.stringify({
				"@context": "https://schema.org",
				"@type": "Event",
				"name": mission.value.title,
				"startDate": new Date(mission.value.startsAt).toISOString(),
				"endDate": new Date(mission.value.endsAt).toISOString(),
				"eventAttendanceMode": "https://schema.org/OnlineEventAttendanceMode",
				"eventStatus": "https://schema.org/EventScheduled",
				"location": {
					"@type": "VirtualLocation",
					"url": `${origin}/einsatz/${mission.value.id}`
				},
				"description": `Arma 3 MilSim-Einsatz der EUDEF${mission.value.map.name ? ` auf ${mission.value.map.name}` : ""}.`,
				"image": [mapImage.value ?? `${origin}/img/og/eudef-og.jpg`],
				"organizer": {
					"@type": "Organization",
					"name": "European Defence Force",
					"url": `${origin}/`
				},
				"isAccessibleForFree": true
			})
		}] });
		const now = (0, vue_exports.ref)(null);
		const pad = (n) => String(n).padStart(2, "0");
		const phase = (0, vue_exports.computed)(() => {
			const t = now.value ?? 0;
			if (mission.value.over) return "over";
			if (now.value !== null ? t >= new Date(mission.value.startsAt).getTime() : mission.value.running) return "running";
			return "upcoming";
		});
		const countdown = (0, vue_exports.computed)(() => {
			if (now.value === null) return "–";
			const diff = Math.max(0, new Date(mission.value.startsAt).getTime() - now.value);
			return `${Math.floor(diff / 864e5)}T ${pad(Math.floor(diff / 36e5) % 24)}:${pad(Math.floor(diff / 6e4) % 60)}:${pad(Math.floor(diff / 1e3) % 60)}`;
		});
		const mapFailed = (0, vue_exports.ref)(false);
		const heroImage = (0, vue_exports.computed)(() => mission.value.map.image || mapArtUrl(mission.value.map.name || "Karte", mission.value.map.biome, 1440, 480));
		const briefing = (0, vue_exports.computed)(() => [
			{
				key: "lage",
				label: "Lage",
				text: mission.value.briefing.lage
			},
			{
				key: "auftrag",
				label: "Auftrag",
				text: mission.value.briefing.auftrag
			},
			{
				key: "absicht",
				label: "Absicht der Führung",
				text: mission.value.briefing.absicht
			},
			...mission.value.briefing.more ?? []
		].filter((x) => x.text));
		const sections = (0, vue_exports.computed)(() => [
			"ablauf",
			"aufstellung",
			"briefing",
			"bedarf"
		].filter((k) => k !== "ablauf" || mission.value.steps.length));
		const num = (k) => `${pad(sections.value.indexOf(k) + 1)} /`;
		const teamspeak = (0, vue_exports.computed)(() => String(config.public.teamspeakAddress ?? ""));
		const discord = (0, vue_exports.computed)(() => String(config.public.discordInvite ?? ""));
		const missionHref = (0, vue_exports.computed)(() => `/portal/missionen/${mission.value.id}`);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "min-h-dvh bg-bg font-sans text-[15px] leading-[1.5] text-ink" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(SiteHeader_default, null, null, _parent));
			if ((0, vue_exports.unref)(member)) {
				_push(`<div class="border-b border-line bg-accent-soft" data-testid="guest-member-bar"><p class="m-0 mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-8 py-2.5 text-[14px] text-ink-soft"><span><span class="mr-2.5 font-mono text-accent-text">GASTANSICHT</span>So sehen Gäste diesen Einsatz.</span>`);
				_push(ssrRenderNuxtLink(NuxtLink, { to: (0, vue_exports.unref)(missionHref) }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(`Zur Mission &amp; slotten `);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
						} else return [(0, vue_exports.createTextVNode)("Zur Mission & slotten "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })];
					}),
					_: 1
				}, _parent));
				_push(`</p></div>`);
			} else _push(`<!---->`);
			_push(`<section class="relative overflow-hidden border-b border-line bg-bg-deep" data-testid="guest-hero"><img${(0, server_renderer_exports.ssrRenderAttr)("src", (0, vue_exports.unref)(heroImage))}${(0, server_renderer_exports.ssrRenderAttr)("alt", `Karte ${(0, vue_exports.unref)(mission).map.name || "des Einsatzes"}`)} class="absolute inset-0 h-full w-full object-cover opacity-35"><div aria-hidden="true" class="absolute inset-0 bg-[linear-gradient(var(--line)_1px,transparent_1px),linear-gradient(90deg,var(--line)_1px,transparent_1px)] bg-size-[64px_64px] opacity-60"></div><div aria-hidden="true" class="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,13,16,0.55),rgba(11,13,16,0.95))]"></div><div class="relative mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-8 px-8 pb-16 pt-20"><div class="flex min-w-0 flex-[1_1_640px] flex-col gap-3.5"><span class="flex flex-wrap items-center gap-2.5">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(TypeChip_default, { type: (0, vue_exports.unref)(mission).type }, null, _parent));
			_push(`<span class="font-mono text-[11px] tracking-[0.12em] text-accent-text">EINSATZAKTE`);
			if ((0, vue_exports.unref)(mission).eventNo) _push(`<!--[--> · EVENT #${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).eventNo)}<!--]-->`);
			else _push(`<!---->`);
			_push(`</span></span><h1 class="m-0 font-display text-[clamp(44px,7vw,92px)] font-bold uppercase leading-[0.95] break-words" data-testid="guest-title">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).title)}</h1><p class="m-0 max-w-[720px] text-[clamp(18px,2vw,24px)] text-ink-soft"> So sieht ein Einsatzabend bei uns aus, live aus dem Einsatzportal. </p>`);
			if ((0, vue_exports.unref)(mission).dlcs.length) {
				_push(`<span class="flex flex-wrap gap-1.5"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(mission).dlcs, (d) => {
					_push(`<span class="rounded-xs border border-warn px-1.75 py-0.75 font-mono text-[11px] font-medium tracking-[0.1em] text-warn-text">${(0, server_renderer_exports.ssrInterpolate)(d.toUpperCase())} NÖTIG</span>`);
				});
				_push(`<!--]--></span>`);
			} else _push(`<!---->`);
			_push(`</div><div class="flex flex-col gap-2 rounded-md border border-line bg-bg px-6 py-5" data-testid="guest-when"><span class="font-mono text-[11px] tracking-[0.12em] text-ink-dim">BEGINN ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(when).toUpperCase())}</span>`);
			if ((0, vue_exports.unref)(phase) === "upcoming") _push(`<span class="font-mono text-[40px] leading-[1.1] text-accent-text" role="timer" aria-label="Zeit bis Missionsbeginn">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(countdown))}</span>`);
			else _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(phase) === "running" ? "text-accent-text" : "text-ink-muted", "font-display text-[36px] font-bold uppercase leading-[1.1]"])}">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(phase) === "running" ? "Läuft gerade" : "Beendet")}</span>`);
			_push(`<span class="text-[13px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).map.name || "Karte offen")} · bis ${(0, server_renderer_exports.ssrInterpolate)(time((0, vue_exports.unref)(mission).endsAt))} Uhr</span></div></div></section><main class="mx-auto flex max-w-[1200px] flex-col gap-20 px-8 pb-24 pt-16">`);
			if ((0, vue_exports.unref)(mission).steps.length) {
				_push(`<section class="flex flex-col gap-6" data-testid="guest-steps"><div>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, { class: "text-accent-text" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(num("ablauf"))} DER ABEND `);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(num("ablauf")) + " DER ABEND ", 1)];
					}),
					_: 1
				}, _parent));
				_push(`<h2 class="m-0 mt-1 font-display text-[44px] font-bold uppercase leading-[1.05]"> So läuft es ab </h2></div><ol class="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-px overflow-hidden rounded-md border border-line bg-line p-0"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(mission).steps, (st, i) => {
					_push(`<li class="flex flex-col gap-1.5 bg-surface-200 px-5 py-4.5"><span class="font-mono text-[20px] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(time(st.at))}</span><span class="font-semibold">${(0, server_renderer_exports.ssrInterpolate)(st.title)}</span>`);
					if (st.text) _push(`<span class="text-[13px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(st.text)}</span>`);
					else _push(`<!---->`);
					_push(`</li>`);
				});
				_push(`<!--]--></ol></section>`);
			} else _push(`<!---->`);
			_push(`<section class="flex flex-col gap-6" data-testid="guest-teams"><div class="flex flex-wrap items-end justify-between gap-3"><div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, { class: "text-accent-text" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(num("aufstellung"))} AUFSTELLUNG `);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(num("aufstellung")) + " AUFSTELLUNG ", 1)];
				}),
				_: 1
			}, _parent));
			_push(`<h2 class="m-0 mt-1 font-display text-[44px] font-bold uppercase leading-[1.05]"> Wer ist dabei </h2></div><span class="font-mono text-[14px] text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).slots.taken)} / ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).slots.total)} Slots belegt · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).yesCount)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).yesCount === 1 ? "Zusage" : "Zusagen")}</span></div>`);
			if ((0, vue_exports.unref)(mission).teams.length) {
				_push(`<div class="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(mission).teams, (t) => {
					_push(`<article class="flex flex-col gap-3 rounded-md border border-line bg-surface-200 px-5 py-4.5" data-testid="guest-team"><div class="flex items-baseline justify-between gap-3"><h3 class="m-0 font-display text-[22px] font-bold uppercase leading-[1.1]">${(0, server_renderer_exports.ssrInterpolate)(t.name)}</h3><span class="whitespace-nowrap font-mono text-[13px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(t.filled)} / ${(0, server_renderer_exports.ssrInterpolate)(t.total)}</span></div><span class="text-[13px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(t.roles.join(", "))}</span><span class="flex flex-wrap gap-1.5" role="img"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${t.filled} von ${t.total} Slots belegt`)}><!--[-->`);
					ssrRenderList(t.slots, (taken, i) => {
						_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([taken ? "bg-accent" : "border border-line-control", "size-3.5 rounded-xs"])}"></span>`);
					});
					_push(`<!--]--></span>`);
					if (t.names.length) _push(`<span class="text-[13px] text-ink-soft" data-testid="guest-team-names">${(0, server_renderer_exports.ssrInterpolate)(t.names.join(", "))}</span>`);
					else _push(`<!---->`);
					_push(`</article>`);
				});
				_push(`<!--]--></div>`);
			} else _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-ink-muted"> Die Slotliste ist noch nicht freigegeben. </p>`);
			_push(`<p class="m-0 text-[13px] text-ink-dim"> Gefüllt heißt belegt, mit Rahmen heißt frei.`);
			if ((0, vue_exports.unref)(mission).zeus) {
				_push(`<!--[--> Zeus: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).zeus)}`);
				if ((0, vue_exports.unref)(mission).builder && (0, vue_exports.unref)(mission).builder !== (0, vue_exports.unref)(mission).zeus) _push(`<!--[--> · Missionsbau: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).builder)}<!--]-->`);
				else _push(`<!---->`);
				_push(`<!--]-->`);
			} else _push(`<!---->`);
			_push(`</p></section><section class="flex flex-col gap-6" data-testid="guest-briefing"><div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, { class: "text-accent-text" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(num("briefing"))} BRIEFING `);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(num("briefing")) + " BRIEFING ", 1)];
				}),
				_: 1
			}, _parent));
			_push(`<h2 class="m-0 mt-1 font-display text-[44px] font-bold uppercase leading-[1.05]"> Die Lage </h2></div>`);
			if ((0, vue_exports.unref)(briefing).length) {
				_push(`<div class="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-8"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(briefing), (x) => {
					_push(`<div>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(x.label.toUpperCase())}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(x.label.toUpperCase()), 1)];
						}),
						_: 2
					}, _parent));
					_push(`<p class="m-0 mt-1.5 whitespace-pre-line text-[17px] text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)(x.text)}</p></div>`);
				});
				_push(`<!--]--></div>`);
			} else _push(`<p class="m-0 text-ink-muted"> Das Briefing steht noch aus. </p>`);
			if ((0, vue_exports.unref)(mission).mapPreview && !(0, vue_exports.unref)(mapFailed)) {
				_push(`<figure class="m-0 flex max-w-2xl flex-col gap-2" data-testid="guest-map">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`LAGEKARTE`);
						else return [(0, vue_exports.createTextVNode)("LAGEKARTE")];
					}),
					_: 1
				}, _parent));
				_push(`<img${(0, server_renderer_exports.ssrRenderAttr)("src", (0, vue_exports.unref)(mission).mapPreview)} alt="Lagekarte der Mission" loading="lazy" class="block w-full rounded-md border border-line"></figure>`);
			} else _push(`<!---->`);
			_push(`<p class="m-0 text-[13px] text-ink-dim"> Durchführung im Detail, Funk und ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).mapPreview ? "die Live-Karte" : "Lagekarten")} gibt es nur für Mitglieder. </p></section><section class="flex flex-wrap gap-6" data-testid="guest-join"><div class="flex min-w-0 flex-[1_1_520px] flex-col gap-3.5 rounded-md border border-line bg-surface-200 p-6">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, { class: "text-accent-text" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(num("bedarf"))} WAS DU BRAUCHST `);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(num("bedarf")) + " WAS DU BRAUCHST ", 1)];
				}),
				_: 1
			}, _parent));
			_push(`<ul class="m-0 flex list-none flex-col gap-2.5 p-0"><li class="flex flex-wrap justify-between gap-3 border-b border-line pb-2.5"><span>Arma 3 und unser Modset</span><span class="text-[13px] text-ink-muted">richten wir beim Techcheck ein</span></li><li class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(teamspeak) ? "border-b border-line pb-2.5" : "", "flex flex-wrap justify-between gap-3"])}"><span>DLCs</span>`);
			if ((0, vue_exports.unref)(mission).dlcs.length) _push(`<span class="font-mono text-[13px] text-warn-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(mission).dlcs.join(", ").toUpperCase())}</span>`);
			else _push(`<span class="text-[13px] text-ink-muted">für diesen Einsatz keine</span>`);
			_push(`</li>`);
			if ((0, vue_exports.unref)(teamspeak)) _push(`<li class="flex flex-wrap justify-between gap-3"><span>TeamSpeak</span><span class="font-mono text-[13px] text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(teamspeak))}</span></li>`);
			else _push(`<!---->`);
			_push(`</ul></div><div class="flex flex-[1_1_420px] flex-col justify-center gap-3.5 rounded-md border border-line bg-bg-deep p-6">`);
			if ((0, vue_exports.unref)(member)) {
				_push(`<!--[--><h2 class="m-0 font-display text-[32px] font-bold uppercase leading-[1.05]"> Du bist Mitglied </h2><p class="m-0 text-ink-muted"> Briefing, Funk und Slotliste findest du in der Mission. </p>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					variant: "primary",
					size: "l",
					to: (0, vue_exports.unref)(missionHref)
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Zur Mission &amp; slotten `);
						else return [(0, vue_exports.createTextVNode)(" Zur Mission & slotten ")];
					}),
					_: 1
				}, _parent));
				_push(`<!--]-->`);
			} else {
				_push(`<!--[--><h2 class="m-0 font-display text-[32px] font-bold uppercase leading-[1.05]"> Beim nächsten Mal dabei? </h2><p class="m-0 text-ink-muted"> Meld dich auf unserem Discord. Nach Gespräch und Techcheck slottest du selbst. </p>`);
				if ((0, vue_exports.unref)(discord)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					variant: "discord",
					size: "l",
					href: (0, vue_exports.unref)(discord),
					target: "_blank",
					rel: "noopener noreferrer",
					"data-testid": "guest-discord"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Discord-Server beitreten `);
						else return [(0, vue_exports.createTextVNode)(" Discord-Server beitreten ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(ssrRenderNuxtLink(NuxtLink, {
					to: `/login?redirect=${encodeURIComponent((0, vue_exports.unref)(missionHref))}`,
					class: "text-center text-[14px]"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Schon Mitglied? Anmelden und slotten `);
						else return [(0, vue_exports.createTextVNode)(" Schon Mitglied? Anmelden und slotten ")];
					}),
					_: 1
				}, _parent));
				_push(`<!--]-->`);
			}
			_push(`</div></section></main>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(SiteFooter_default, null, null, _parent));
			_push(`</div>`);
		};
	}
});
// app/pages/einsatz/[id].vue
var _sfc_setup = _id__vue_vue_type_script_setup_true_lang_default.setup;
_id__vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/einsatz/[id].vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var _id__default = _id__vue_vue_type_script_setup_true_lang_default;

export { _id__default as default };
//# sourceMappingURL=_id_-DVdiDVl-.mjs.map

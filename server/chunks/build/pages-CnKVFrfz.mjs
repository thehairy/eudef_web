import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-NO8QLTlM.mjs';
import { v as vue_exports, u as useSeoMeta, ah as useSiteOrigin, H as useHead, g as useAuth, am as defaultLandingPage, s as server_renderer_exports, N as NuxtLink, G as useRuntimeConfig, f as ssrRenderList, B as Button_default, an as formatEuro, ao as safeLandingHref, ap as youtubeId, r as renderList } from '../virtual/entry.mjs';
import { u as useAsyncData } from './asyncData-CG7WXqV7.mjs';
import { u as useFetch, L as Label_default, b as usePageActive, G as Glyph_default } from './Glyph-BlTatmFn.mjs';
import { p as publicAssetsURL } from '../routes/renderer.mjs';
import { S as SiteHeader_default } from './SiteHeader-B9hsXvdo.mjs';
import { C as Card_default } from './Card-09W1wTL0.mjs';
import { N as Notice_default } from './Notice-ES9dLjRn.mjs';
import { P as Progress_default } from './Progress-o4nQ7gcr.mjs';
import { _ as _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default } from './_virtual_public-BZJ5mG-b.mjs';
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
import 'tailwind-merge';
import 'node:module';
import './components-Dn-z1qBs.mjs';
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
import './Icon-CksJ2l1Z.mjs';

// \0virtual:public?%2Fimg%2Fhero%2Feudef-flag.webp
var _virtual_public__2Fimg_2Fhero_2Feudef_flag_default$1 = publicAssetsURL("/img/hero/eudef-flag.webp");
// app/utils/landing-fx.ts
/** Pseudozufall mit festem Startwert: Karte und Sterne sehen bei jedem Besuch gleich aus */
function seeded(seed) {
	let s = seed;
	return () => (s = s * 16807 % 0x7fffffff) / 0x7fffffff;
}
var topoCache = null;
/**
* Höhenlinien mit Planquadraten als PNG (Data-URL), einmal je Seitenaufruf erzeugt (~30 ms).
* Rauschfeld aus drei Oktaven, Linien per Marching Squares, jede fünfte Linie kräftiger.
*/
function topoImage() {
	if (topoCache) return topoCache;
	const W = 1400, H = 1e3, S = 8, cols = 176, rows = 126;
	const rnd = seeded(7);
	const g = 32;
	const perm = Array.from({ length: 1024 }, rnd);
	const at = (a, b) => perm[(b % g + g) % g * g + (a % g + g) % g];
	const smooth = (t) => t * t * (3 - 2 * t);
	const noise = (x, y) => {
		const xi = Math.floor(x), yi = Math.floor(y), xf = smooth(x - xi), yf = smooth(y - yi);
		const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
		return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
	};
	const f = /* @__PURE__ */ new Float32Array(22176);
	for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
		const x = i / cols * 6, y = j / rows * 4.3;
		f[j * cols + i] = noise(x, y) * .6 + noise(x * 2.1, y * 2.1) * .28 + noise(x * 4.3, y * 4.3) * .12;
	}
	const canvas = (void 0).createElement("canvas");
	canvas.width = W;
	canvas.height = H;
	const ctx = canvas.getContext("2d");
	if (!ctx) return "";
	let n = 0;
	for (let lv = .12; lv < .9; lv += .028, n++) {
		ctx.beginPath();
		ctx.strokeStyle = n % 5 === 0 ? "rgba(141,184,232,.55)" : "rgba(130,150,185,.3)";
		ctx.lineWidth = n % 5 === 0 ? 1.4 : .9;
		for (let j = 0; j < 125; j++) for (let i = 0; i < 175; i++) {
			const a = f[j * cols + i], b = f[j * cols + i + 1], c = f[(j + 1) * cols + i + 1], d = f[(j + 1) * cols + i];
			const k = Number(a > lv) | Number(b > lv) << 1 | Number(c > lv) << 2 | Number(d > lv) << 3;
			if (k === 0 || k === 15) continue;
			const x = i * S, y = j * S;
			const t = (p, q) => (lv - p) / (q - p);
			const T = [x + S * t(a, b), y], R = [x + S, y + S * t(b, c)], B = [x + S * t(d, c), y + S], L = [x, y + S * t(a, d)];
			const pts = {
				1: [L, T],
				2: [T, R],
				3: [L, R],
				4: [R, B],
				5: [
					L,
					T,
					R,
					B
				],
				6: [T, B],
				7: [L, B],
				8: [B, L],
				9: [B, T],
				10: [
					T,
					R,
					B,
					L
				],
				11: [B, R],
				12: [R, L],
				13: [R, T],
				14: [T, L]
			}[k];
			for (let s = 0; s < pts.length; s += 2) {
				ctx.moveTo(...pts[s]);
				ctx.lineTo(...pts[s + 1]);
			}
		}
		ctx.stroke();
	}
	ctx.strokeStyle = "rgba(74,134,197,.22)";
	ctx.lineWidth = 1;
	for (let x = 0; x <= W; x += 175) {
		ctx.beginPath();
		ctx.moveTo(x + .5, 0);
		ctx.lineTo(x + .5, H);
		ctx.stroke();
	}
	for (let y = 0; y <= H; y += 175) {
		ctx.beginPath();
		ctx.moveTo(0, y + .5);
		ctx.lineTo(W, y + .5);
		ctx.stroke();
	}
	ctx.fillStyle = "rgba(141,184,232,.35)";
	ctx.font = "500 10px \"JetBrains Mono\", monospace";
	for (let x = 0; x < W; x += 175) for (let y = 0; y < H; y += 175) ctx.fillText(`${String(48 + x / 175).padStart(2, "0")}${String(17 + y / 175).padStart(2, "0")}`, x + 6, y + 14);
	topoCache = canvas.toDataURL("image/png");
	return topoCache;
}
/** Lichtpunkte in drei Tiefen, etwa jeder zwölfte ein goldener Stern */
function makeStars(w, h, count = 170) {
	const r = seeded(3);
	return Array.from({ length: count }, () => {
		const z = r() < .55 ? 1 : r() < .7 ? 2 : 3;
		return {
			x: r() * w,
			y: r() * h * 1.5,
			z,
			gold: r() < .08,
			ph: r() * 6.28,
			vx: (r() - .5) * .05 * z,
			vy: -0.03 * z
		};
	});
}
/** Ein Bild des Sternenfelds; `move` lässt die Punkte treiben (aus bei reduzierter Bewegung) */
function drawStars(ctx, stars, o) {
	ctx.clearRect(0, 0, o.w, o.h);
	const H = o.h * 1.5;
	for (const p of stars) {
		{
			p.x += p.vx;
			p.y += p.vy;
		}
		if (p.x < -10) p.x = o.w + 10;
		if (p.x > o.w + 10) p.x = -10;
		if (p.y < -10) p.y += H;
		const y = ((p.y - o.scroll * .08 * p.z) % H + H) % H - o.h * .25;
		const tw = .6 + .4 * Math.sin(o.t / 900 + p.ph) ;
		if (p.gold) {
			ctx.fillStyle = `rgba(240,195,106,${.55 * tw * Math.min(o.k, 1.4)})`;
			const R = 2.2 + p.z;
			ctx.beginPath();
			for (let i = 0; i < 10; i++) {
				const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R * .45 : R;
				ctx.lineTo(p.x + Math.cos(a) * rr, y + Math.sin(a) * rr);
			}
			ctx.closePath();
			ctx.fill();
		} else {
			ctx.fillStyle = `rgba(141,184,232,${(.2 + .2 * p.z) * tw * o.k})`;
			ctx.beginPath();
			ctx.arc(p.x, y, .6 + p.z * .6, 0, 6.28);
			ctx.fill();
		}
	}
}
/** Lage der drei Lichtkegel (vw/vh) je Abschnitt; danach bleibt die letzte */
var ORB_POSITIONS = [
	[
		[-10, -20],
		[70, 10],
		[40, 60]
	],
	[
		[55, -10],
		[-5, 40],
		[10, 70]
	],
	[
		[-15, 30],
		[75, 55],
		[50, -10]
	],
	[
		[60, 40],
		[5, 0],
		[-10, 70]
	],
	[
		[20, 60],
		[70, 70],
		[40, 30]
	]
];
/** Abschnittsname für die Lageleiste aus der Kennzeile („02 / ÜBER EUDEF“) */
function sectionLabel(el) {
	if (el.tagName === "FOOTER") return {
		nr: "—",
		title: "KONTAKT"
	};
	if (el.getAttribute("data-testid") === "landing-hero") return {
		nr: "00",
		title: "START"
	};
	const m = (el.querySelector("p.font-mono")?.textContent?.trim() ?? "").match(/^(\d+)\s*\/\s*(.+)$/);
	if (m) return {
		nr: m[1],
		title: m[2].toUpperCase()
	};
	return {
		nr: "··",
		title: (el.querySelector("h2")?.textContent?.trim() || el.id).toUpperCase().slice(0, 28)
	};
}
// app/components/landing/Backdrop.vue?vue&type=script&setup=true&lang.ts
var Backdrop_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Backdrop",
	__ssrInlineRender: true,
	props: {
		bg: {},
		scroller: {}
	},
	setup(__props) {
		const props = __props;
		const layer = (0, vue_exports.ref)(null);
		const map = (0, vue_exports.ref)(null);
		const canvas = (0, vue_exports.ref)(null);
		const orbs = (0, vue_exports.ref)([]);
		const tag = (0, vue_exports.reactive)({
			nr: "00",
			title: "START",
			grid: ""
		});
		const fx = (0, vue_exports.computed)(() => props.bg.fx);
		const contained = (0, vue_exports.computed)(() => props.scroller !== void 0);
		let reduce = false;
		let stars = [];
		let raf = 0;
		let scrollRaf = 0;
		function view() {
			const s = props.scroller;
			if (s) return {
				top: s.scrollTop,
				max: s.scrollHeight - s.clientHeight,
				h: s.clientHeight,
				y0: s.getBoundingClientRect().top
			};
			return {
				top: (void 0).scrollY,
				max: (void 0).documentElement.scrollHeight - (void 0).innerHeight,
				h: (void 0).innerHeight,
				y0: 0
			};
		}
		function sections() {
			const root = layer.value?.closest("[data-landing-root]");
			return root ? [...root.querySelectorAll("[data-testid=\"landing-hero\"], [data-testid^=\"landing-block-\"], footer")] : [];
		}
		function currentSection(v) {
			const mid = v.y0 + v.h * .45;
			let cur = null;
			for (const s of sections()) if (s.getBoundingClientRect().top < mid) cur = s;
			return cur;
		}
		function update() {
			scrollRaf = 0;
			const el = layer.value;
			if (!el || fx.value === "none") return;
			const v = view();
			const p = v.max > 0 ? Math.min(1, v.top / v.max) : 0;
			if (fx.value === "raster") el.style.setProperty("--lfx-py", `${-(v.top * .25) % 128}px`);
			if (fx.value === "topo") {
				map.value?.style.setProperty("--lfx-py", `${-v.top * .12}px`);
				el.style.setProperty("--lfx-prog", `${(p * 100).toFixed(1)}%`);
				el.style.setProperty("--lfx-tag", `${Math.max(0, p * (v.h - 124) - 10)}px`);
				const cur = currentSection(v);
				if (cur) Object.assign(tag, sectionLabel(cur));
				tag.grid = `32U MA ${String(4810 + Math.round(v.top / 9)).slice(-4)} ${String(1760 + Math.round(v.top / 23)).slice(-4)}`;
			}
			if (fx.value === "licht") {
				const all = sections();
				const cur = currentSection(v);
				const i = Math.max(0, cur ? all.indexOf(cur) : 0);
				const pos = ORB_POSITIONS[Math.min(i, ORB_POSITIONS.length - 1)];
				orbs.value.forEach((o, k) => {
					const [x, y] = pos[k];
					o.style.left = `${x}%`;
					o.style.top = `${y}%`;
				});
			}
			if (fx.value === "flagge") el.style.setProperty("--lfx-fs", (1.05 + p * .18).toFixed(3));
			if (fx.value === "sterne" && reduce);
		}
		function onScroll() {
			if (!scrollRaf) scrollRaf = requestAnimationFrame(update);
		}
		function sizeCanvas() {
			const c = canvas.value;
			if (!c) return;
			const dpr = Math.min((void 0).devicePixelRatio || 1, 2);
			c.width = c.clientWidth * dpr;
			c.height = c.clientHeight * dpr;
			c.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
			stars = makeStars(c.clientWidth, c.clientHeight);
		}
		function paintStars(t) {
			const c = canvas.value;
			const ctx = c?.getContext("2d");
			if (!c || !ctx) return;
			const k = props.bg.k === 1 ? .6 : props.bg.k === 3 ? 1.6 : 1;
			drawStars(ctx, stars, {
				w: c.clientWidth,
				h: c.clientHeight,
				scroll: view().top,
				t,
				k});
		}
		function loop(t) {
			paintStars(t);
			raf = requestAnimationFrame(loop);
		}
		function stopLoop() {
			cancelAnimationFrame(raf);
			raf = 0;
		}
		function startLoop() {
			stopLoop();
			if (fx.value !== "sterne" || false) return;
			raf = requestAnimationFrame(loop);
		}
		function onVisibility() {
			startLoop();
		}
		(0, vue_exports.watch)(usePageActive(), onVisibility);
		async function setup() {
			await (0, vue_exports.nextTick)();
			if (fx.value === "topo" && map.value) map.value.style.backgroundImage = `url(${topoImage()})`;
			if (fx.value === "sterne") sizeCanvas();
			startLoop();
			update();
		}
		let bound = null;
		function bindScroll() {
			bound?.removeEventListener("scroll", onScroll);
			bound = props.scroller ?? void 0;
			bound.addEventListener("scroll", onScroll, { passive: true });
		}
		(0, vue_exports.watch)(() => props.scroller, bindScroll);
		(0, vue_exports.watch)(fx, () => {
			stopLoop();
			setup();
		});
		(0, vue_exports.watch)(() => props.bg.k, () => {
			if (fx.value === "sterne" && reduce);
		});
		return (_ctx, _push, _parent, _attrs) => {
			if ((0, vue_exports.unref)(fx) !== "none") {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
					"aria-hidden": "true",
					class: ["pointer-events-none z-0", (0, vue_exports.unref)(contained) ? "sticky top-0 h-0" : "fixed inset-0"],
					"data-testid": "landing-backdrop",
					"data-fx": (0, vue_exports.unref)(fx)
				}, _attrs))}><div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(contained) ? "h-[calc(100dvh-6rem)]" : "h-full", "lfx absolute inset-x-0 top-0 overflow-hidden"])}"${(0, server_renderer_exports.ssrRenderAttr)("data-k", __props.bg.k)}>`);
				if ((0, vue_exports.unref)(fx) === "raster") _push(`<!--[--><div class="lfx-grid"></div><div class="lfx-grid-glow"></div><div class="lfx-layer lfx-spot"></div><div class="lfx-layer lfx-vignette"></div><!--]-->`);
				else if ((0, vue_exports.unref)(fx) === "topo") {
					_push(`<!--[--><div class="lfx-map"></div><div class="lfx-layer lfx-map-shade"></div>`);
					if (!(0, vue_exports.unref)(contained)) _push(`<div class="max-md:hidden"><div class="lfx-rail-bar"><i></i></div><p class="lfx-rail-tag m-0 hidden font-mono text-[10px] leading-[1.5] tracking-[0.14em] whitespace-nowrap text-accent-text min-[1560px]:block"> SEKTOR ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(tag).nr)} <span class="block text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(tag).title)}</span><span class="block text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(tag).grid)}</span></p></div>`);
					else _push(`<!---->`);
					_push(`<!--]-->`);
				} else if ((0, vue_exports.unref)(fx) === "licht") {
					_push(`<!--[--><!--[-->`);
					ssrRenderList(3, (n) => {
						_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([`lfx-orb-${n}`, "lfx-orb"])}"></div>`);
					});
					_push(`<!--]--><div class="lfx-layer lfx-grain"></div><!--]-->`);
				} else if ((0, vue_exports.unref)(fx) === "flagge") _push(`<!--[--><img class="lfx-flag"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Fhero_2Feudef_flag_default$1)} alt=""><div class="lfx-layer lfx-flag-shade"></div><!--]-->`);
				else if ((0, vue_exports.unref)(fx) === "sterne") _push(`<canvas class="block h-full w-full"></canvas>`);
				else _push(`<!---->`);
				_push(`</div></div>`);
			} else _push(`<!---->`);
		};
	}
});
// app/components/landing/Backdrop.vue
var _sfc_setup$9 = Backdrop_vue_vue_type_script_setup_true_lang_default.setup;
Backdrop_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/landing/Backdrop.vue");
	return _sfc_setup$9 ? _sfc_setup$9(props, ctx) : void 0;
};
var Backdrop_default = Object.assign(Backdrop_vue_vue_type_script_setup_true_lang_default, { __name: "LandingBackdrop" });
// \0virtual:public?%2Fimg%2Fhero%2Feudef-flag.mp4
var _virtual_public__2Fimg_2Fhero_2Feudef_flag_default = publicAssetsURL("/img/hero/eudef-flag.mp4");
// app/utils/landing.ts
var landingImageUrl = (id) => id ? `/api/landing/images/${id}` : "";
/** Absätze an Leerzeilen trennen */
var paragraphs = (text) => (text ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
/** Hat ein Live-Baustein gerade nichts zu zeigen? (Dann blendet er sich aus.) */
function landingBlockEmpty(b, src) {
	if (b.type === "org") return src.live.org.length === 0;
	if (b.type === "online") return src.live.online === null;
	if (b.type === "weekly") return !src.live.weekly;
	if (b.type === "donations") return !src.live.donations;
	return false;
}
/** Menüeinträge der Kopfzeile aus den sichtbaren Bausteinen */
function landingMenu(blocks) {
	return blocks.filter((b) => b.menu.trim()).map((b) => ({
		href: `#${b.id}`,
		label: b.menu.trim()
	}));
}
// app/components/landing/Hero.vue?vue&type=script&setup=true&lang.ts
var Hero_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Hero",
	__ssrInlineRender: true,
	props: {
		block: {},
		facts: {},
		missionsAnchor: {}
	},
	setup(__props) {
		const props = __props;
		const config = useRuntimeConfig();
		const f = (0, vue_exports.computed)(() => props.block.f);
		const v = (0, vue_exports.computed)(() => props.block.variant);
		const discordHref = (0, vue_exports.computed)(() => config.public.discordInvite || "");
		const flag = (0, vue_exports.ref)(null);
		const pageActive = usePageActive();
		(0, vue_exports.watch)(pageActive, (on) => {
			const el = flag.value;
			if (!el || (void 0).matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
			if (on) el.play().catch(() => {});
			else el.pause();
		});
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<section${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				id: __props.block.id,
				class: "hero-bg relative overflow-hidden border-b border-b-line",
				"data-testid": "landing-hero"
			}, _attrs))}>`);
			if ((0, vue_exports.unref)(v) === "video") _push(`<!--[--><video class="hero-flag"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Fhero_2Feudef_flag_default)}${(0, server_renderer_exports.ssrRenderAttr)("poster", _virtual_public__2Fimg_2Fhero_2Feudef_flag_default$1)} autoplay muted loop playsinline preload="auto" disablepictureinpicture aria-hidden="true" tabindex="-1"></video><img class="hero-flag hero-flag-still"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Fhero_2Feudef_flag_default$1)} alt="Wehende Flagge der EUDEF"><div class="hero-flag-fade" aria-hidden="true"></div><!--]-->`);
			else if ((0, vue_exports.unref)(v) === "bild" && (0, vue_exports.unref)(f).img) _push(`<!--[--><img class="hero-flag"${(0, server_renderer_exports.ssrRenderAttr)("src", (0, vue_exports.unref)(landingImageUrl)((0, vue_exports.unref)(f).img))}${(0, server_renderer_exports.ssrRenderAttr)("alt", (0, vue_exports.unref)(f).alt)}><div class="hero-flag-fade" aria-hidden="true"></div><!--]-->`);
			else _push(`<!---->`);
			_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "kompakt" ? "pt-16 pb-10" : "pt-32 pb-18", "relative z-1 max-w-[1440px] my-0 mx-auto px-8 box-border"])}">`);
			if ((0, vue_exports.unref)(f).eyebrow) _push(`<p class="mx-0 mt-0 mb-5 font-mono text-[13px] tracking-[0.12em] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).eyebrow)}</p>`);
			else _push(`<!---->`);
			_push(`<h1 class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "kompakt" ? "text-[clamp(40px,5vw,64px)]" : "text-[clamp(48px,7vw,92px)]", "font-display font-bold uppercase m-0 leading-[0.95] tracking-[0.02em] max-w-[960px]"])}">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).title)}</h1>`);
			if ((0, vue_exports.unref)(f).sub) _push(`<p class="text-ink-soft font-semibold mx-0 mt-3.5 mb-0 font-display text-[clamp(24px,3vw,36px)] leading-[1.15] max-w-[820px]">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).sub)}</p>`);
			else _push(`<!---->`);
			if ((0, vue_exports.unref)(f).text) _push(`<p class="text-ink-muted mx-0 mt-6 mb-0 text-[18px] max-w-[640px] whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).text)}</p>`);
			else _push(`<!---->`);
			_push(`<div class="flex flex-wrap gap-3 mt-9">`);
			if ((0, vue_exports.unref)(discordHref)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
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
			if ((0, vue_exports.unref)(f).cta2 && __props.missionsAnchor) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "l",
				href: `#${__props.missionsAnchor}`
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).cta2)}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(f).cta2), 1)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`</div></div>`);
			if (__props.facts) {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttr)("id", __props.facts.id)} class="relative z-1 max-w-[1440px] my-0 mx-auto px-8 pt-0 pb-14 box-border"><dl class="m-0 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] border border-line rounded-md bg-[rgba(22,25,32,0.88)]"><!--[-->`);
				ssrRenderList(__props.facts.items, (it, i) => {
					_push(`<div class="border-r border-line px-5.5 py-4.5 last:border-r-0">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, {
						as: "dt",
						class: "uppercase"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(it.label)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(it.label), 1)];
						}),
						_: 2
					}, _parent));
					_push(`<dd class="font-semibold mx-0 mt-1.5 mb-0">${(0, server_renderer_exports.ssrInterpolate)(it.value)}</dd></div>`);
				});
				_push(`<!--]--></dl></div>`);
			} else _push(`<!---->`);
			_push(`</section>`);
		};
	}
});
// app/components/landing/Hero.vue
var _sfc_setup$8 = Hero_vue_vue_type_script_setup_true_lang_default.setup;
Hero_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/landing/Hero.vue");
	return _sfc_setup$8 ? _sfc_setup$8(props, ctx) : void 0;
};
var Hero_default = Object.assign(Hero_vue_vue_type_script_setup_true_lang_default, { __name: "LandingHero" });
// app/components/landing/Icon.vue?vue&type=script&setup=true&lang.ts
var Icon_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Icon",
	__ssrInlineRender: true,
	props: {
		name: {},
		size: {}
	},
	setup(__props) {
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<svg${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				width: __props.size ?? 28,
				height: __props.size ?? 28,
				viewBox: "0 0 24 24",
				fill: "none",
				stroke: "var(--accent-text)",
				"stroke-width": "1.75",
				"stroke-linecap": "round",
				"stroke-linejoin": "round",
				"aria-hidden": "true"
			}, _attrs), "svg")}>`);
			if (__props.name === "people") _push(`<!--[--><circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"></path><circle cx="17" cy="9" r="2.5"></circle><path d="M17 14c2.8 0 4.5 2 4.5 5"></path><!--]-->`);
			else if (__props.name === "target") _push(`<!--[--><circle cx="12" cy="12" r="8.5"></circle><circle cx="12" cy="12" r="3"></circle><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"></path><!--]-->`);
			else if (__props.name === "check") _push(`<path d="M4 12.5l5 5L20 6.5"></path>`);
			else if (__props.name === "book") _push(`<!--[--><path d="M4 4.5h6a2 2 0 0 1 2 2V20a1.5 1.5 0 0 0-1.5-1.5H4z"></path><path d="M20 4.5h-6a2 2 0 0 0-2 2V20a1.5 1.5 0 0 1 1.5-1.5H20z"></path><!--]-->`);
			else if (__props.name === "shield") _push(`<path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"></path>`);
			else if (__props.name === "radio") _push(`<!--[--><rect x="5" y="8" width="14" height="13" rx="2"></rect><path d="M9 8l6-5.5M9 13h6M9 17h3"></path><!--]-->`);
			else if (__props.name === "map") _push(`<!--[--><path d="M9 4.5l-5.5 2v13l5.5-2 6 2 5.5-2v-13l-5.5 2z"></path><path d="M9 4.5v13M15 6.5v13"></path><!--]-->`);
			else if (__props.name === "clock") _push(`<!--[--><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3.5 2"></path><!--]-->`);
			else if (__props.name === "star") _push(`<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"></path>`);
			else if (__props.name === "server") _push(`<!--[--><rect x="3.5" y="4" width="17" height="7" rx="1.5"></rect><rect x="3.5" y="13" width="17" height="7" rx="1.5"></rect><path d="M7 7.5h.01M7 16.5h.01"></path><!--]-->`);
			else _push(`<!---->`);
			_push(`</svg>`);
		};
	}
});
// app/components/landing/Icon.vue
var _sfc_setup$7 = Icon_vue_vue_type_script_setup_true_lang_default.setup;
Icon_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/landing/Icon.vue");
	return _sfc_setup$7 ? _sfc_setup$7(props, ctx) : void 0;
};
var Icon_default = Object.assign(Icon_vue_vue_type_script_setup_true_lang_default, { __name: "LandingIcon" });
// app/components/landing/Slideshow.vue?vue&type=script&setup=true&lang.ts
var Slideshow_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Slideshow",
	__ssrInlineRender: true,
	props: {
		items: {},
		interval: {},
		format: {},
		title: {}
	},
	setup(__props) {
		const props = __props;
		const slides = (0, vue_exports.computed)(() => props.items.filter((x) => x.img));
		const ms = (0, vue_exports.computed)(() => (Number(props.interval) || 6) * 1e3);
		const index = (0, vue_exports.ref)(0);
		const stopped = (0, vue_exports.ref)(false);
		const hover = (0, vue_exports.ref)(false);
		const visible = (0, vue_exports.ref)(true);
		const pageVisible = (0, vue_exports.ref)(true);
		const running = (0, vue_exports.computed)(() => !stopped.value && !hover.value && visible.value && pageVisible.value && slides.value.length > 1);
		(0, vue_exports.watch)(() => slides.value.length, (n) => {
			if (index.value >= n) index.value = 0;
		});
		function go(i) {
			const n = slides.value.length;
			if (n) index.value = (i + n) % n;
		}
		let timer;
		function schedule() {
			clearTimeout(timer);
			if (running.value) timer = setTimeout(() => go(index.value + 1), ms.value);
		}
		(0, vue_exports.watch)([
			running,
			index,
			ms
		], schedule);
		const root = (0, vue_exports.ref)();
		return (_ctx, _push, _parent, _attrs) => {
			if ((0, vue_exports.unref)(slides).length) {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
					ref_key: "root",
					ref: root,
					class: "w-full",
					role: "region",
					"aria-roledescription": "Diashow",
					"aria-label": __props.title || "Bilder aus Einsätzen",
					"data-testid": "landing-slideshow"
				}, _attrs))}><div class="${(0, server_renderer_exports.ssrRenderClass)([__props.format === "16x9" ? "" : "md:aspect-[2/1] xl:aspect-[21/9]", "relative aspect-video w-full overflow-hidden rounded-md border border-line bg-surface-300"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-live", (0, vue_exports.unref)(running) ? "off" : "polite")}><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(slides), (it, i) => {
					_push(`<img class="${(0, server_renderer_exports.ssrRenderClass)([i === (0, vue_exports.unref)(index) ? "opacity-100 blur-0 scale-100" : "opacity-0 blur-[18px] scale-[1.04]", "absolute inset-0 h-full w-full object-cover transition-[opacity,filter,transform] duration-[1400ms] ease-in-out motion-reduce:transition-opacity motion-reduce:blur-none motion-reduce:scale-100"])}"${(0, server_renderer_exports.ssrRenderAttr)("src", (0, vue_exports.unref)(landingImageUrl)(it.img))}${(0, server_renderer_exports.ssrRenderAttr)("alt", it.alt)}${(0, server_renderer_exports.ssrRenderAttr)("aria-hidden", i !== (0, vue_exports.unref)(index) || void 0)}${(0, server_renderer_exports.ssrRenderAttr)("loading", i === 0 ? "eager" : "lazy")}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", i === (0, vue_exports.unref)(index) ? "landing-slide-active" : void 0)}>`);
				});
				_push(`<!--]-->`);
				if ((0, vue_exports.unref)(slides).length > 1) _push(`<!--[--><button type="button" class="absolute top-1/2 left-3 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line bg-bg/70 text-ink hover:bg-bg" aria-label="Vorheriges Bild" data-testid="landing-slide-prev"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 6l-6 6 6 6"></path></svg></button><button type="button" class="absolute top-1/2 right-3 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-line bg-bg/70 text-ink hover:bg-bg" aria-label="Nächstes Bild" data-testid="landing-slide-next"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg></button><!--]-->`);
				else _push(`<!---->`);
				_push(`</div>`);
				if ((0, vue_exports.unref)(slides).length > 1) {
					_push(`<div class="mt-3 flex items-center gap-3"><button type="button" class="grid size-9 cursor-pointer place-items-center rounded-full border border-line-control bg-bg text-ink hover:border-accent"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", (0, vue_exports.unref)(stopped) ? "Diashow abspielen" : "Diashow anhalten")} data-testid="landing-slide-toggle">`);
					if ((0, vue_exports.unref)(stopped)) _push(`<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5l12 7-12 7z"></path></svg>`);
					else _push(`<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"></path></svg>`);
					_push(`</button><div class="flex flex-wrap items-center gap-1"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(slides), (it, i) => {
						_push(`<button type="button" class="grid size-6 cursor-pointer place-items-center border-0 bg-transparent p-0"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Bild ${i + 1} von ${(0, vue_exports.unref)(slides).length}`)}${(0, server_renderer_exports.ssrRenderAttr)("aria-current", i === (0, vue_exports.unref)(index) || void 0)}><span class="${(0, server_renderer_exports.ssrRenderClass)([i === (0, vue_exports.unref)(index) ? "w-5 bg-accent" : "w-1.5 bg-line-control", "block h-1.5 rounded-full transition-[width,background-color] duration-300"])}"></span></button>`);
					});
					_push(`<!--]--></div><span class="ml-auto font-mono text-[12px] tracking-[0.14em] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(String((0, vue_exports.unref)(index) + 1).padStart(2, "0"))} / ${(0, server_renderer_exports.ssrInterpolate)(String((0, vue_exports.unref)(slides).length).padStart(2, "0"))}</span></div>`);
				} else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
		};
	}
});
// app/components/landing/Slideshow.vue
var _sfc_setup$6 = Slideshow_vue_vue_type_script_setup_true_lang_default.setup;
Slideshow_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/landing/Slideshow.vue");
	return _sfc_setup$6 ? _sfc_setup$6(props, ctx) : void 0;
};
var Slideshow_default = Object.assign(Slideshow_vue_vue_type_script_setup_true_lang_default, { __name: "LandingSlideshow" });
// app/components/landing/Video.vue?vue&type=script&setup=true&lang.ts
var Video_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Video",
	__ssrInlineRender: true,
	props: {
		url: {},
		title: {}
	},
	setup(__props) {
		const props = __props;
		const id = (0, vue_exports.computed)(() => youtubeId(props.url));
		const play = (0, vue_exports.ref)(false);
		return (_ctx, _push, _parent, _attrs) => {
			if ((0, vue_exports.unref)(id)) {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "relative aspect-video w-full overflow-hidden rounded-md border border-line bg-surface-300" }, _attrs))}>`);
				if ((0, vue_exports.unref)(play)) _push(`<iframe class="absolute inset-0 h-full w-full border-0"${(0, server_renderer_exports.ssrRenderAttr)("src", `https://www.youtube-nocookie.com/embed/${(0, vue_exports.unref)(id)}?autoplay=1&rel=0`)}${(0, server_renderer_exports.ssrRenderAttr)("title", __props.title || "Video")} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`);
				else _push(`<button type="button" class="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-3 border-0 bg-transparent p-6 text-center text-ink" data-testid="landing-video-play"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="var(--accent-text)" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M10 8l6 4-6 4z"></path></svg><span class="font-semibold">Video abspielen</span><span class="max-w-[420px] text-[13px] text-ink-muted">Das Video kommt von YouTube. Erst mit dem Klick wird es geladen, dabei gehen Daten an YouTube (Google).</span></button>`);
				_push(`</div>`);
			} else _push(`<!---->`);
		};
	}
});
// app/components/landing/Video.vue
var _sfc_setup$5 = Video_vue_vue_type_script_setup_true_lang_default.setup;
Video_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/landing/Video.vue");
	return _sfc_setup$5 ? _sfc_setup$5(props, ctx) : void 0;
};
var Video_default = Object.assign(Video_vue_vue_type_script_setup_true_lang_default, { __name: "LandingVideo" });
// app/components/landing/Missions.vue?vue&type=script&setup=true&lang.ts
var Missions_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Missions",
	__ssrInlineRender: true,
	props: {
		block: {},
		missions: {}
	},
	setup(__props) {
		const props = __props;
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
		const pct = (m) => m.slots.total ? Math.round(m.slots.taken / m.slots.total * 100) : 0;
		const shown = (0, vue_exports.computed)(() => props.missions.slice(0, Math.max(1, Number(props.block.f.count) || 3)));
		const typeLabel = (t) => (TYPE_LABEL[t] ?? t).toUpperCase();
		const { me } = useAuth();
		const member = (0, vue_exports.computed)(() => me.value?.state === "member");
		const href = (m) => member.value ? `/portal/missionen/${m.id}` : `/einsatz/${m.id}`;
		const cta = (0, vue_exports.computed)(() => member.value ? "Zum Briefing & Slotten" : "Einsatz ansehen");
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)(_attrs)}>`);
			if ((0, vue_exports.unref)(shown).length && __props.block.variant === "karten") {
				_push(`<div class="gap-5 grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))]" data-testid="missions"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(shown), (m) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
						key: m.id,
						as: "article",
						class: "flex flex-col"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<div class="border-b border-line flex items-center gap-2 justify-between py-4 px-5"${_scopeId}><span class="flex flex-wrap gap-1.5"${_scopeId}><span class="font-mono text-[11px] font-medium tracking-[0.1em] py-1 px-2 rounded-xs bg-accent text-bg"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(typeLabel(m.type))}</span><!--[-->`);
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
									to: href(m)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(cta))}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(cta)), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`</div>`);
							} else return [(0, vue_exports.createVNode)("div", { class: "border-b border-line flex items-center gap-2 justify-between py-4 px-5" }, [(0, vue_exports.createVNode)("span", { class: "flex flex-wrap gap-1.5" }, [(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] font-medium tracking-[0.1em] py-1 px-2 rounded-xs bg-accent text-bg" }, (0, vue_exports.toDisplayString)(typeLabel(m.type)), 1), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(m.dlcs, (d) => {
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
									to: href(m)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(cta)), 1)]),
									_: 1
								}, 8, ["to"])
							])];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]--></div>`);
			} else if ((0, vue_exports.unref)(shown).length) {
				_push(`<ul class="m-0 flex list-none flex-col gap-px overflow-hidden rounded-md border border-line bg-line p-0" data-testid="missions"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(shown), (m) => {
					_push(`<li><article class="flex flex-wrap items-center gap-x-5 gap-y-2 bg-surface-200 px-5 py-4"><span class="font-mono text-[11px] font-medium tracking-[0.1em] py-1 px-2 rounded-xs bg-accent text-bg">${(0, server_renderer_exports.ssrInterpolate)(typeLabel(m.type))}</span><h3 class="m-0 min-w-[200px] flex-1 font-display text-[22px] font-bold uppercase leading-[1.1]">${(0, server_renderer_exports.ssrInterpolate)(m.title)}</h3><span class="font-mono text-[13px] text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)(when(m.startsAt))}</span><span class="text-[13px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(m.map || "–")} · ${(0, server_renderer_exports.ssrInterpolate)(m.slots.taken)} / ${(0, server_renderer_exports.ssrInterpolate)(m.slots.total)} belegt</span>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						variant: "accent",
						size: "s",
						to: href(m)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(cta))}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(cta)), 1)];
						}),
						_: 2
					}, _parent));
					_push(`</article></li>`);
				});
				_push(`<!--]--></ul>`);
			} else _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-6 text-ink-soft whitespace-pre-line" data-testid="missions-empty">${(0, server_renderer_exports.ssrInterpolate)(__props.block.f.empty || "Gerade ist keine Mission veröffentlicht.")}</p>`);
			_push(`</div>`);
		};
	}
});
// app/components/landing/Missions.vue
var _sfc_setup$4 = Missions_vue_vue_type_script_setup_true_lang_default.setup;
Missions_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/landing/Missions.vue");
	return _sfc_setup$4 ? _sfc_setup$4(props, ctx) : void 0;
};
var Missions_default = Object.assign(Missions_vue_vue_type_script_setup_true_lang_default, { __name: "LandingMissions" });
// app/components/landing/Mods.vue?vue&type=script&setup=true&lang.ts
var WORKSHOP = "https://steamcommunity.com/sharedfiles/filedetails/?id=";
var Mods_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Mods",
	__ssrInlineRender: true,
	props: { featured: {} },
	setup(__props) {
		const props = __props;
		const DEMO_MODS = [
			"ACE",
			"ACRE",
			"RHS",
			"CUP",
			"NIArms",
			"KAT Medical",
			"EUFOR Mod"
		];
		const open = (0, vue_exports.ref)(null);
		const current = (0, vue_exports.computed)(() => props.featured.find((f) => f.workshopId === open.value) ?? null);
		function toggle(id) {
			open.value = open.value === id ? null : id;
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, (0, vue_exports.mergeProps)({
				as: "div",
				class: "flex-[1_1_420px] min-w-0 p-7",
				"data-testid": "landing-featured-mods"
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<p class="font-mono text-ink-dim text-[12px] mx-0 mt-0 mb-4.5 tracking-[0.12em]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.featured.length ? "UNSERE MODS" : "KERN-MODS")}</p>`);
						if (__props.featured.length) {
							_push(`<div class="flex flex-wrap gap-2.5"${_scopeId}><!--[-->`);
							ssrRenderList(__props.featured, (mod) => {
								_push(`<button type="button" class="cursor-pointer font-mono text-[15px] font-medium py-2.5 px-4 border border-line-strong rounded-sm bg-bg text-ink hover:border-accent aria-expanded:border-accent aria-expanded:bg-accent-soft aria-expanded:text-accent-text"${(0, server_renderer_exports.ssrRenderAttr)("aria-expanded", (0, vue_exports.unref)(open) === mod.workshopId)}${(0, server_renderer_exports.ssrRenderAttr)("aria-controls", `mod-info-${mod.workshopId}`)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(mod.name)}</button>`);
							});
							_push(`<!--]--></div>`);
						} else {
							_push(`<div class="flex flex-wrap gap-2.5"${_scopeId}><!--[-->`);
							ssrRenderList(DEMO_MODS, (mod) => {
								_push(`<span class="font-mono text-[15px] font-medium py-2.5 px-4 border border-line-strong rounded-sm bg-bg"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(mod)}</span>`);
							});
							_push(`<!--]--></div>`);
						}
						if ((0, vue_exports.unref)(current)) {
							_push(`<div${(0, server_renderer_exports.ssrRenderAttr)("id", `mod-info-${(0, vue_exports.unref)(current).workshopId}`)} class="mt-5 flex flex-col gap-2.5 border-t border-line pt-5" data-testid="landing-mod-info"${_scopeId}><h3 class="m-0 font-display text-[22px] leading-[1.1] font-bold uppercase"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(current).name)}</h3>`);
							if ((0, vue_exports.unref)(current).summary) _push(`<p class="m-0 text-[14px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(current).summary)}</p>`);
							else _push(`<!---->`);
							_push(`<a${(0, server_renderer_exports.ssrRenderAttr)("href", WORKSHOP + (0, vue_exports.unref)(current).workshopId)} target="_blank" rel="noopener noreferrer" class="self-start font-mono text-[12px] tracking-[0.06em] text-accent-text no-underline"${_scopeId}>STEAM WORKSHOP `);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "external" }, null, _parent, _scopeId));
							_push(`</a></div>`);
						} else _push(`<p class="text-ink-dim text-[14px] mx-0 mt-6 mb-0"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.featured.length ? "Mod anklicken für Beschreibung und Link zum Steam Workshop." : "Vollständige Liste und Versionsstände im Member-Panel unter „Lexikon & Technik“.")}</p>`);
					} else return [
						(0, vue_exports.createVNode)("p", { class: "font-mono text-ink-dim text-[12px] mx-0 mt-0 mb-4.5 tracking-[0.12em]" }, (0, vue_exports.toDisplayString)(__props.featured.length ? "UNSERE MODS" : "KERN-MODS"), 1),
						__props.featured.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex flex-wrap gap-2.5"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(__props.featured, (mod) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
								key: mod.workshopId,
								type: "button",
								class: "cursor-pointer font-mono text-[15px] font-medium py-2.5 px-4 border border-line-strong rounded-sm bg-bg text-ink hover:border-accent aria-expanded:border-accent aria-expanded:bg-accent-soft aria-expanded:text-accent-text",
								"aria-expanded": (0, vue_exports.unref)(open) === mod.workshopId,
								"aria-controls": `mod-info-${mod.workshopId}`,
								onClick: ($event) => toggle(mod.workshopId)
							}, (0, vue_exports.toDisplayString)(mod.name), 9, [
								"aria-expanded",
								"aria-controls",
								"onClick"
							]);
						}), 128))])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 1,
							class: "flex flex-wrap gap-2.5"
						}, [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(DEMO_MODS, (mod) => {
							return (0, vue_exports.createVNode)("span", {
								key: mod,
								class: "font-mono text-[15px] font-medium py-2.5 px-4 border border-line-strong rounded-sm bg-bg"
							}, (0, vue_exports.toDisplayString)(mod), 1);
						}), 64))])),
						(0, vue_exports.unref)(current) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 2,
							id: `mod-info-${(0, vue_exports.unref)(current).workshopId}`,
							class: "mt-5 flex flex-col gap-2.5 border-t border-line pt-5",
							"data-testid": "landing-mod-info"
						}, [
							(0, vue_exports.createVNode)("h3", { class: "m-0 font-display text-[22px] leading-[1.1] font-bold uppercase" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(current).name), 1),
							(0, vue_exports.unref)(current).summary ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 text-[14px] text-ink-muted"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(current).summary), 1)) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)("a", {
								href: WORKSHOP + (0, vue_exports.unref)(current).workshopId,
								target: "_blank",
								rel: "noopener noreferrer",
								class: "self-start font-mono text-[12px] tracking-[0.06em] text-accent-text no-underline"
							}, [(0, vue_exports.createTextVNode)("STEAM WORKSHOP "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })], 8, ["href"])
						], 8, ["id"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 3,
							class: "text-ink-dim text-[14px] mx-0 mt-6 mb-0"
						}, (0, vue_exports.toDisplayString)(__props.featured.length ? "Mod anklicken für Beschreibung und Link zum Steam Workshop." : "Vollständige Liste und Versionsstände im Member-Panel unter „Lexikon & Technik“."), 1))
					];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/components/landing/Mods.vue
var _sfc_setup$3 = Mods_vue_vue_type_script_setup_true_lang_default.setup;
Mods_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/landing/Mods.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
var Mods_default = Object.assign(Mods_vue_vue_type_script_setup_true_lang_default, { __name: "LandingMods" });
// app/components/landing/Section.vue?vue&type=script&setup=true&lang.ts
var Section_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Section",
	__ssrInlineRender: true,
	props: {
		block: {},
		src: {}
	},
	setup(__props) {
		const props = __props;
		const config = useRuntimeConfig();
		const b = (0, vue_exports.computed)(() => props.block);
		const f = (0, vue_exports.computed)(() => props.block.f);
		const v = (0, vue_exports.computed)(() => props.block.variant);
		const href = (s) => safeLandingHref(s ?? "");
		const external = (s) => !!s && /^https:/.test(s);
		const slim = (0, vue_exports.computed)(() => b.value.type === "notice" || b.value.type === "cta");
		const hasHead = (0, vue_exports.computed)(() => !slim.value && !!(f.value.title || f.value.eyebrow));
		const ctaHref = (0, vue_exports.computed)(() => {
			if (v.value === "portal") return "/portal";
			if (v.value === "termin") return "/login";
			return config.public.discordInvite || "";
		});
		const ctaLabel = (0, vue_exports.computed)(() => f.value.button || (v.value === "portal" ? "Zum Portal" : v.value === "termin" ? "Termin buchen" : "Discord beitreten"));
		const quotes = (0, vue_exports.computed)(() => v.value === "gross" ? b.value.items.slice(0, 1) : b.value.items);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<section${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				id: (0, vue_exports.unref)(b).id,
				class: ["scroll-mt-20", (0, vue_exports.unref)(b).bg === "alt" ? "mt-24 border-y border-line bg-surface-100 py-20" : (0, vue_exports.unref)(slim) ? "pt-12" : "pt-28"],
				"data-testid": `landing-block-${(0, vue_exports.unref)(b).type}`
			}, _attrs))}><div class="max-w-[1440px] my-0 mx-auto px-8 box-border">`);
			if ((0, vue_exports.unref)(hasHead) && (0, vue_exports.unref)(b).type !== "modset" && !((0, vue_exports.unref)(b).type === "video" && (0, vue_exports.unref)(v) === "text")) {
				_push(`<div>`);
				if ((0, vue_exports.unref)(f).eyebrow) _push(`<p class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).eyebrow)}</p>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(f).title) _push(`<h2 class="font-display font-bold uppercase mx-0 mt-0 mb-8 text-[44px] leading-[1] whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).title)}</h2>`);
				else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
			if ((0, vue_exports.unref)(b).type === "facts") {
				_push(`<dl class="m-0 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(b).items, (it, i) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
						key: i,
						as: "div",
						class: "px-5.5 py-4.5"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, {
									as: "dt",
									class: "uppercase"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(it.label)}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(it.label), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`<dd class="font-semibold mx-0 mt-1.5 mb-0"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(it.value)}</dd>`);
							} else return [(0, vue_exports.createVNode)(Label_default, {
								as: "dt",
								class: "uppercase"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(it.label), 1)]),
								_: 2
							}, 1024), (0, vue_exports.createVNode)("dd", { class: "font-semibold mx-0 mt-1.5 mb-0" }, (0, vue_exports.toDisplayString)(it.value), 1)];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]--></dl>`);
			} else if ((0, vue_exports.unref)(b).type === "cards") {
				_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)((0, vue_exports.unref)(v) === "raster" ? "grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-px bg-line border border-line rounded-md overflow-hidden" : (0, vue_exports.unref)(v) === "zwei" ? "grid grid-cols-[repeat(auto-fit,minmax(420px,1fr))] gap-5" : "flex flex-col gap-4")}"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(b).items, (it, i) => {
					_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "raster" ? "flex-col py-8 px-7" : (0, vue_exports.unref)(v) === "zwei" ? "flex-col rounded-md border border-line py-7 px-7" : "flex-row items-start rounded-md border border-line px-6 py-5", "flex bg-surface-200 gap-3.5"])}"><div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "liste" ? "shrink-0 pt-1" : "", "flex items-center justify-between"])}">`);
					if (it.icon) _push((0, server_renderer_exports.ssrRenderComponent)(Icon_default, { name: it.icon }, null, _parent));
					else _push(`<!---->`);
					if ((0, vue_exports.unref)(v) !== "liste") _push(`<span class="font-mono text-ink-dim text-[12px]">${(0, server_renderer_exports.ssrInterpolate)(String(i + 1).padStart(2, "0"))}</span>`);
					else _push(`<!---->`);
					_push(`</div><div class="flex flex-col gap-3.5 min-w-0"><h3 class="font-display font-bold uppercase m-0 text-[24px]">${(0, server_renderer_exports.ssrInterpolate)(it.title)}</h3>`);
					if (it.text) _push(`<p class="text-ink-muted text-[15px] m-0 whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)(it.text)}</p>`);
					else _push(`<!---->`);
					if (href(it.href)) {
						_push(`<a${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
							class: "self-start text-[14px] font-semibold no-underline py-1.5 px-0 text-accent-text",
							href: href(it.href)
						}, { ref_for: true }, external(href(it.href)) ? {
							target: "_blank",
							rel: "noopener noreferrer"
						} : {}))}>`);
						if (it.linkLabel) _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)(it.linkLabel)}<!--]-->`);
						else {
							_push(`<!--[-->Mehr `);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent));
							_push(`<!--]-->`);
						}
						_push(`</a>`);
					} else _push(`<!---->`);
					_push(`</div></div>`);
				});
				_push(`<!--]--></div>`);
			} else if ((0, vue_exports.unref)(b).type === "textimg") {
				_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "ohne" ? "max-w-[820px]" : "grid-cols-[repeat(auto-fit,minmax(340px,1fr))]", "grid items-center gap-10"])}">`);
				if ((0, vue_exports.unref)(v) !== "ohne" && (0, vue_exports.unref)(f).img) _push(`<img class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "rechts" ? "order-2" : "", "block aspect-[4/3] w-full rounded-md border border-line object-cover"])}"${(0, server_renderer_exports.ssrRenderAttr)("src", (0, vue_exports.unref)(landingImageUrl)((0, vue_exports.unref)(f).img))}${(0, server_renderer_exports.ssrRenderAttr)("alt", (0, vue_exports.unref)(f).alt)} loading="lazy">`);
				else _push(`<!---->`);
				_push(`<div class="flex flex-col gap-4"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(paragraphs)((0, vue_exports.unref)(f).text), (p, i) => {
					_push(`<p class="m-0 text-[17px] text-ink-muted whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)(p)}</p>`);
				});
				_push(`<!--]--></div></div>`);
			} else if ((0, vue_exports.unref)(b).type === "stats") {
				_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "kacheln" ? "gap-4" : "gap-8", "grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))]"])}"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(b).items, (it, i) => {
					_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "kacheln" ? "rounded-md border border-line bg-surface-200 px-6 py-5" : "", "flex flex-col gap-1"])}"><span class="font-display text-[56px] font-bold leading-none">${(0, server_renderer_exports.ssrInterpolate)(it.value)}</span><span class="text-[14px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(it.label)}</span></div>`);
				});
				_push(`<!--]--></div>`);
			} else if ((0, vue_exports.unref)(b).type === "steps") {
				_push(`<ol class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "reihe" ? "grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-6" : "flex max-w-[820px] flex-col gap-6", "m-0 list-none p-0"])}"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(b).items, (it, i) => {
					_push(`<li class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "reihe" ? "flex-col" : "flex-row items-start", "flex gap-4"])}"><span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-accent font-mono text-[15px] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(i + 1)}</span><span class="flex flex-col gap-1.5"><span class="font-display text-[22px] font-bold uppercase leading-[1.1]">${(0, server_renderer_exports.ssrInterpolate)(it.title)}</span>`);
					if (it.text) _push(`<span class="text-[15px] text-ink-muted whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)(it.text)}</span>`);
					else _push(`<!---->`);
					_push(`</span></li>`);
				});
				_push(`<!--]--></ol>`);
			} else if ((0, vue_exports.unref)(b).type === "faq") {
				_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "zwei" ? "grid-cols-[repeat(auto-fit,minmax(420px,1fr))] items-start" : "max-w-[900px]", "grid gap-3"])}"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(b).items, (it, i) => {
					_push(`<details class="group rounded-md border border-line bg-surface-200"><summary class="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 font-semibold">${(0, server_renderer_exports.ssrInterpolate)(it.q)} <span class="font-mono text-ink-dim transition-transform group-open:rotate-45" aria-hidden="true">+</span></summary><p class="m-0 border-t border-line px-5 py-4 text-[15px] text-ink-muted whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)(it.a)}</p></details>`);
				});
				_push(`<!--]--></div>`);
			} else if ((0, vue_exports.unref)(b).type === "quotes") {
				_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "gross" ? "max-w-[900px]" : "grid-cols-[repeat(auto-fit,minmax(300px,1fr))]", "grid gap-5"])}"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(quotes), (it, i) => {
					_push(`<figure class="m-0 flex flex-col gap-4 rounded-md border border-line bg-surface-200 px-7 py-6"><blockquote class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "gross" ? "font-display text-[30px] font-semibold leading-[1.2]" : "text-[17px]", "m-0 whitespace-pre-line text-ink"])}"> „${(0, server_renderer_exports.ssrInterpolate)(it.quote)}“ </blockquote><figcaption class="font-mono text-[13px] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(it.name)}`);
					if (it.role) _push(`<span class="text-ink-dim"> · ${(0, server_renderer_exports.ssrInterpolate)(it.role)}</span>`);
					else _push(`<!---->`);
					_push(`</figcaption></figure>`);
				});
				_push(`<!--]--></div>`);
			} else if ((0, vue_exports.unref)(b).type === "gallery" && (0, vue_exports.unref)(v) === "diashow") _push((0, server_renderer_exports.ssrRenderComponent)(Slideshow_default, {
				items: (0, vue_exports.unref)(b).items,
				interval: (0, vue_exports.unref)(f).interval ?? "6",
				format: (0, vue_exports.unref)(f).format ?? "breit",
				title: (0, vue_exports.unref)(f).title ?? ""
			}, null, _parent));
			else if ((0, vue_exports.unref)(b).type === "gallery") {
				_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)((0, vue_exports.unref)(v) === "raster" ? "grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4" : "flex snap-x gap-4 overflow-x-auto pb-2")}"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(b).items.filter((x) => x.img), (it, i) => {
					_push(`<img class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "raster" ? "w-full" : "w-[min(420px,80vw)] shrink-0 snap-start", "block aspect-[16/10] rounded-md border border-line object-cover"])}"${(0, server_renderer_exports.ssrRenderAttr)("src", (0, vue_exports.unref)(landingImageUrl)(it.img))}${(0, server_renderer_exports.ssrRenderAttr)("alt", it.alt)} loading="lazy">`);
				});
				_push(`<!--]--></div>`);
			} else if ((0, vue_exports.unref)(b).type === "video") {
				_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)((0, vue_exports.unref)(v) === "text" ? "grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] items-center gap-10" : "max-w-[1100px]")}">`);
				if ((0, vue_exports.unref)(v) === "text") {
					_push(`<div class="flex flex-col">`);
					if ((0, vue_exports.unref)(f).eyebrow) _push(`<p class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).eyebrow)}</p>`);
					else _push(`<!---->`);
					if ((0, vue_exports.unref)(f).title) _push(`<h2 class="font-display font-bold uppercase mx-0 mt-0 mb-5 text-[44px] leading-[1]">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).title)}</h2>`);
					else _push(`<!---->`);
					_push(`<!--[-->`);
					ssrRenderList((0, vue_exports.unref)(paragraphs)((0, vue_exports.unref)(f).text), (p, i) => {
						_push(`<p class="m-0 mb-3 text-ink-muted whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)(p)}</p>`);
					});
					_push(`<!--]--></div>`);
				} else _push(`<!---->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Video_default, {
					url: (0, vue_exports.unref)(f).url ?? "",
					title: (0, vue_exports.unref)(f).title ?? ""
				}, null, _parent));
				_push(`</div>`);
			} else if ((0, vue_exports.unref)(b).type === "notice") _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
				variant: (0, vue_exports.unref)(v) === "wichtig" ? "warn" : "info",
				as: "div",
				class: "flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 text-[15px]"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<span class="whitespace-pre-line"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).text)}</span>`);
						if (href((0, vue_exports.unref)(f).href)) {
							_push(`<a${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
								class: "font-semibold",
								href: href((0, vue_exports.unref)(f).href)
							}, external(href((0, vue_exports.unref)(f).href)) ? {
								target: "_blank",
								rel: "noopener noreferrer"
							} : {}))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).linkLabel || "Mehr")} `);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
							_push(`</a>`);
						} else _push(`<!---->`);
					} else return [(0, vue_exports.createVNode)("span", { class: "whitespace-pre-line" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(f).text), 1), href((0, vue_exports.unref)(f).href) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", (0, vue_exports.mergeProps)({
						key: 0,
						class: "font-semibold",
						href: href((0, vue_exports.unref)(f).href)
					}, external(href((0, vue_exports.unref)(f).href)) ? {
						target: "_blank",
						rel: "noopener noreferrer"
					} : {}), [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(f).linkLabel || "Mehr") + " ", 1), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })], 16, ["href"])) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 1
			}, _parent));
			else if ((0, vue_exports.unref)(b).type === "cta") {
				_push(`<div class="flex flex-wrap items-center justify-between gap-6 rounded-md border border-accent bg-accent-soft px-8 py-7"><div class="flex min-w-0 flex-col gap-2"><p class="m-0 font-display text-[32px] font-bold uppercase leading-[1.05]">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).title)}</p>`);
				if ((0, vue_exports.unref)(f).text) _push(`<p class="m-0 text-ink-soft whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).text)}</p>`);
				else _push(`<!---->`);
				_push(`</div>`);
				if ((0, vue_exports.unref)(ctaHref)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, (0, vue_exports.mergeProps)({
					size: "l",
					variant: "primary"
				}, (0, vue_exports.unref)(v) === "discord" ? {
					href: (0, vue_exports.unref)(ctaHref),
					target: "_blank",
					rel: "noopener noreferrer"
				} : { to: (0, vue_exports.unref)(ctaHref) }), {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ctaLabel))}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ctaLabel)), 1)];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`</div>`);
			} else if ((0, vue_exports.unref)(b).type === "partners") {
				_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)((0, vue_exports.unref)(v) === "chips" ? "flex flex-wrap gap-3" : "grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4")}"><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(b).items, (it, i) => {
					_push(`<!--[-->`);
					if ((0, vue_exports.unref)(v) === "chips") (0, server_renderer_exports.ssrRenderVNode)(_push, (0, vue_exports.createVNode)((0, vue_exports.resolveDynamicComponent)(href(it.href) ? "a" : "span"), (0, vue_exports.mergeProps)({ class: "inline-flex min-h-11 items-center rounded-sm border border-line-strong bg-bg px-4 font-mono text-[15px] text-ink no-underline" }, { ref_for: true }, href(it.href) ? {
						href: href(it.href),
						...external(href(it.href)) ? {
							target: "_blank",
							rel: "noopener noreferrer"
						} : {}
					} : {}), {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(it.name)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(it.name), 1)];
						}),
						_: 2
					}), _parent);
					else {
						_push(`<div class="flex flex-col gap-2 rounded-md border border-line bg-surface-200 px-6 py-5"><span class="font-display text-[22px] font-bold uppercase leading-[1.1]">${(0, server_renderer_exports.ssrInterpolate)(it.name)}</span>`);
						if (it.text) _push(`<span class="text-[14px] text-ink-muted whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)(it.text)}</span>`);
						else _push(`<!---->`);
						if (href(it.href)) {
							_push(`<a${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
								class: "self-start font-mono text-[12px] tracking-[0.06em] text-accent-text no-underline",
								href: href(it.href)
							}, { ref_for: true }, external(href(it.href)) ? {
								target: "_blank",
								rel: "noopener noreferrer"
							} : {}))}>BESUCHEN `);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "external" }, null, _parent));
							_push(`</a>`);
						} else _push(`<!---->`);
						_push(`</div>`);
					}
					_push(`<!--]-->`);
				});
				_push(`<!--]--></div>`);
			} else if ((0, vue_exports.unref)(b).type === "missions") _push((0, server_renderer_exports.ssrRenderComponent)(Missions_default, {
				block: (0, vue_exports.unref)(b),
				missions: __props.src.missions
			}, null, _parent));
			else if ((0, vue_exports.unref)(b).type === "modset") {
				_push(`<div class="flex flex-wrap gap-12"><div class="flex-[1_1_380px] min-w-0">`);
				if ((0, vue_exports.unref)(f).eyebrow) _push(`<p class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).eyebrow)}</p>`);
				else _push(`<!---->`);
				_push(`<h2 class="font-display font-bold uppercase mx-0 mt-0 mb-5 text-[44px] leading-[1] whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).title)}</h2>`);
				if ((0, vue_exports.unref)(f).text) _push(`<p class="text-ink-muted m-0 max-w-[520px] whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).text)}</p>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(b).items.length) {
					_push(`<ul class="flex flex-col list-none mx-0 mt-7 mb-0 p-0 gap-px bg-line border border-line rounded-md overflow-hidden"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(b).items, (t, i) => {
						_push(`<li class="flex items-center gap-3.5 py-4 px-4.5 bg-surface-200"><span class="font-mono text-[12px] text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(t.code)}</span><span>${(0, server_renderer_exports.ssrInterpolate)(t.text)}</span></li>`);
					});
					_push(`<!--]--></ul>`);
				} else _push(`<!---->`);
				_push(`</div>`);
				if ((0, vue_exports.unref)(v) === "mods") _push((0, server_renderer_exports.ssrRenderComponent)(Mods_default, { featured: __props.src.featured }, null, _parent));
				else _push(`<!---->`);
				_push(`</div>`);
			} else if ((0, vue_exports.unref)(b).type === "org") {
				_push(`<div class="flex flex-col gap-6">`);
				if ((0, vue_exports.unref)(f).text) _push(`<p class="m-0 max-w-[720px] text-ink-muted whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).text)}</p>`);
				else _push(`<!---->`);
				_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)((0, vue_exports.unref)(v) === "karten" ? "grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4" : "grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-px overflow-hidden rounded-md border border-line bg-line")}"><!--[-->`);
				ssrRenderList(__props.src.live.org, (u) => {
					_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(v) === "karten" ? "rounded-md border border-line border-t-4" : "", "flex flex-col gap-1.5 bg-surface-200 px-5 py-4.5"])}" style="${(0, server_renderer_exports.ssrRenderStyle)((0, vue_exports.unref)(v) === "karten" ? { borderTopColor: u.color } : void 0)}"><span class="font-display text-[22px] font-bold uppercase leading-[1.1]">${(0, server_renderer_exports.ssrInterpolate)(u.name)}</span><span class="text-[14px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(u.strength)} ${(0, server_renderer_exports.ssrInterpolate)(u.strength === 1 ? "Mitglied" : "Mitglieder")}, davon ${(0, server_renderer_exports.ssrInterpolate)(u.active)} aktiv</span></div>`);
				});
				_push(`<!--]--></div></div>`);
			} else if ((0, vue_exports.unref)(b).type === "weekly" && __props.src.live.weekly) _push(`<figure class="m-0 flex flex-col overflow-hidden rounded-md border border-line bg-surface-200"><img${(0, server_renderer_exports.ssrRenderAttr)("src", __props.src.live.weekly.image)}${(0, server_renderer_exports.ssrRenderAttr)("alt", __props.src.live.weekly.title || "Bild der Woche")} class="block max-h-[70vh] w-full object-cover" loading="lazy"><figcaption class="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-6 py-4"><span class="font-mono text-[12px] uppercase tracking-wider text-gold-text">Bild der Woche · KW ${(0, server_renderer_exports.ssrInterpolate)(__props.src.live.weekly.weekNo)}</span><strong class="text-[16px]">${(0, server_renderer_exports.ssrInterpolate)(__props.src.live.weekly.title || __props.src.live.weekly.mission)}</strong><span class="text-[14px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(__props.src.live.weekly.title ? __props.src.live.weekly.mission : "")}${(0, server_renderer_exports.ssrInterpolate)(__props.src.live.weekly.by ? ` · von ${__props.src.live.weekly.by}` : "")}</span></figcaption></figure>`);
			else if ((0, vue_exports.unref)(b).type === "online" && __props.src.live.online) {
				_push(`<div class="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4"><div class="flex flex-col gap-1 rounded-md border border-line bg-surface-200 px-6 py-5"><span class="font-display text-[56px] font-bold leading-none">${(0, server_renderer_exports.ssrInterpolate)(__props.src.live.online.teamspeak)}</span><span class="text-[14px] text-ink-muted">gerade auf dem TeamSpeak</span></div>`);
				if (__props.src.live.online.ingame !== null) _push(`<div class="flex flex-col gap-1 rounded-md border border-line bg-surface-200 px-6 py-5"><span class="font-display text-[56px] font-bold leading-none">${(0, server_renderer_exports.ssrInterpolate)(__props.src.live.online.ingame)}</span><span class="text-[14px] text-ink-muted">gerade im Einsatz</span></div>`);
				else _push(`<!---->`);
				_push(`</div>`);
			} else if ((0, vue_exports.unref)(b).type === "donations" && __props.src.live.donations) {
				_push(`<div class="flex flex-col gap-4 rounded-md border border-line bg-surface-200 px-6 py-5" data-testid="landing-donations">`);
				if ((0, vue_exports.unref)(f).text) _push(`<p class="m-0 max-w-[720px] text-ink-soft whitespace-pre-line">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).text)}</p>`);
				else _push(`<!---->`);
				_push(`<div class="flex flex-wrap items-baseline justify-between gap-3"><span class="font-mono text-[12px] uppercase tracking-wider text-ink-muted">Spendenziel ${(0, server_renderer_exports.ssrInterpolate)(__props.src.live.donations.label)}</span><span class="font-display text-[32px] font-bold leading-none">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(formatEuro)(__props.src.live.donations.counted))} <span class="text-[18px] font-normal text-ink-muted">von ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(formatEuro)(__props.src.live.donations.goal))}</span></span></div><div class="h-3 overflow-hidden rounded-full bg-bg-deep" role="progressbar"${(0, server_renderer_exports.ssrRenderAttr)("aria-valuenow", Math.min(100, __props.src.live.donations.pct))} aria-valuemin="0" aria-valuemax="100"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Spendenziel zu ${__props.src.live.donations.pct} % erreicht`)}><div class="${(0, server_renderer_exports.ssrRenderClass)([__props.src.live.donations.reached ? "bg-ok-text" : "bg-accent", "h-full rounded-full"])}" style="${(0, server_renderer_exports.ssrRenderStyle)({ width: `${Math.min(100, __props.src.live.donations.pct)}%` })}"></div></div><div class="flex flex-wrap items-center justify-between gap-3"><span class="text-[14px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(__props.src.live.donations.reached ? "Ziel erreicht. Danke!" : `${__props.src.live.donations.pct} % erreicht`)}</span>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					variant: "primary",
					to: "/portal/bibliothek?reiter=spenden"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(f).button || "Im Portal spenden")}`);
						else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(f).button || "Im Portal spenden"), 1)];
					}),
					_: 1
				}, _parent));
				_push(`</div></div>`);
			} else _push(`<!---->`);
			_push(`</div></section>`);
		};
	}
});
// app/components/landing/Section.vue
var _sfc_setup$2 = Section_vue_vue_type_script_setup_true_lang_default.setup;
Section_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/landing/Section.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var Section_default = Object.assign(Section_vue_vue_type_script_setup_true_lang_default, { __name: "LandingSection" });
// app/components/landing/Blocks.vue?vue&type=script&setup=true&lang.ts
var Blocks_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Blocks",
	__ssrInlineRender: true,
	props: {
		blocks: {},
		src: {}
	},
	setup(__props) {
		const props = __props;
		const hero = (0, vue_exports.computed)(() => props.blocks[0]?.type === "hero" ? props.blocks[0] : null);
		const attachedFacts = (0, vue_exports.computed)(() => {
			const next = hero.value ? props.blocks[1] : void 0;
			return next?.type === "facts" && next.variant === "leiste" ? next : null;
		});
		const rest = (0, vue_exports.computed)(() => props.blocks.slice((hero.value ? 1 : 0) + (attachedFacts.value ? 1 : 0)).filter((b) => b.type !== "hero" && !landingBlockEmpty(b, props.src)));
		const missionsAnchor = (0, vue_exports.computed)(() => rest.value.find((b) => b.type === "missions")?.id ?? null);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)(_attrs)}>`);
			if ((0, vue_exports.unref)(hero)) _push((0, server_renderer_exports.ssrRenderComponent)(Hero_default, {
				block: (0, vue_exports.unref)(hero),
				facts: (0, vue_exports.unref)(attachedFacts),
				"missions-anchor": (0, vue_exports.unref)(missionsAnchor)
			}, null, _parent));
			else _push(`<!---->`);
			_push(`<!--[-->`);
			ssrRenderList((0, vue_exports.unref)(rest), (b) => {
				_push((0, server_renderer_exports.ssrRenderComponent)(Section_default, {
					key: b.id,
					block: b,
					src: __props.src
				}, null, _parent));
			});
			_push(`<!--]--></div>`);
		};
	}
});
// app/components/landing/Blocks.vue
var _sfc_setup$1 = Blocks_vue_vue_type_script_setup_true_lang_default.setup;
Blocks_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/landing/Blocks.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var Blocks_default = Object.assign(Blocks_vue_vue_type_script_setup_true_lang_default, { __name: "LandingBlocks" });
// app/pages/index.vue?vue&type=script&setup=true&lang.ts
var TITLE = "EUDEF · Arma 3 MilSim-Clan | European Defence Force";
var DESCRIPTION = "Deutscher Arma 3 MilSim-Clan: taktisches MilSim mit Fokus auf Spielspaß. Fiktive Kampagnen, dynamische Zeus-Missionen, keine schriftliche Bewerbung.";
var portalHref = "/portal";
var index_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "index",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: TITLE,
			description: DESCRIPTION,
			ogTitle: TITLE,
			ogDescription: "Taktisches Arma 3 MilSim mit Fokus auf Spielspaß. Fiktive Kampagnen, dynamische Zeus-Missionen, Einstieg ohne Bewerbung.",
			ogType: "website"
		});
		const config = useRuntimeConfig();
		const origin = useSiteOrigin();
		useHead({ script: [{
			type: "application/ld+json",
			innerHTML: JSON.stringify({
				"@context": "https://schema.org",
				"@graph": [{
					"@type": "Organization",
					"@id": `${origin}/#organization`,
					"name": "European Defence Force",
					"alternateName": "EUDEF",
					"url": `${origin}/`,
					"logo": `${origin}/img/logo/eudef-emblem.png`,
					"description": DESCRIPTION,
					"foundingDate": "2023-11",
					"sameAs": [config.public.discordInvite].filter(Boolean)
				}, {
					"@type": "WebSite",
					"@id": `${origin}/#website`,
					"name": "EUDEF · European Defence Force",
					"url": `${origin}/`,
					"inLanguage": "de-DE",
					"publisher": { "@id": `${origin}/#organization` }
				}]
			})
		}] });
		const { me, refresh } = useAuth();
		[__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useAsyncData("landing:me", () => refresh().catch(() => null))), await __temp, __restore();
		const [{ data: page }, { data: missions }, { data: featured }, { data: live }] = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => Promise.all([
			useFetch("/api/public/landing", { default: () => ({
				blocks: defaultLandingPage().blocks,
				bg: defaultLandingPage().bg
			}) }, "$QD8d9NkvSp"),
			useFetch("/api/public/missions", { default: () => [] }, "$36R8oiM1IC"),
			useFetch("/api/public/featured-mods", { default: () => [] }, "$D3Tu_z7k5M"),
			useFetch("/api/public/landing-live", { default: () => ({
				org: [],
				online: null
			}) }, "$Ip8pe3gf1m")
		])), __temp = await __temp, __restore(), __temp);
		const blocks = (0, vue_exports.computed)(() => page.value.blocks);
		const bg = (0, vue_exports.computed)(() => page.value.bg ?? defaultLandingPage().bg);
		const src = (0, vue_exports.computed)(() => ({
			missions: missions.value,
			featured: featured.value,
			live: live.value
		}));
		const menu = (0, vue_exports.computed)(() => landingMenu(blocks.value));
		const loggedIn = (0, vue_exports.computed)(() => !!me.value && me.value.state !== "anonymous");
		const discordHref = (0, vue_exports.computed)(() => config.public.discordInvite || "#");
		const loginLabel = (0, vue_exports.computed)(() => loggedIn.value ? "Zum Portal" : "Member-Login");
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: ["text-ink min-h-[100vh] bg-bg font-sans text-[16px] leading-[1.55]", {
					"lfx-reveal": (0, vue_exports.unref)(bg).reveal,
					"lfx-glass": (0, vue_exports.unref)(bg).glass && (0, vue_exports.unref)(bg).fx !== "none"
				}],
				"data-landing-root": ""
			}, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Backdrop_default, { bg: (0, vue_exports.unref)(bg) }, null, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(SiteHeader_default, {
				links: "",
				sticky: "",
				menu: (0, vue_exports.unref)(menu)
			}, null, _parent));
			_push(`<main class="relative z-1">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Blocks_default, {
				blocks: (0, vue_exports.unref)(blocks),
				src: (0, vue_exports.unref)(src)
			}, null, _parent));
			_push(`</main><footer class="relative z-1 mt-32 border-t border-t-line bg-bg-deep"><div class="max-w-[1440px] my-0 mx-auto px-8 pt-14 pb-8 box-border grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-10"><div><div class="flex items-center gap-3"><img class="block w-14 h-14"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default)} alt="EUDEF-Emblem" width="56" height="56"><p class="m-0 font-display font-bold text-[26px] tracking-[0.08em]"> EUDEF </p></div><p class="text-ink-muted text-[14px] mx-0 mt-1.5 mb-0"> European Defence Force – deutscher Arma 3 MilSim-Clan seit November 2023. </p></div><div>`);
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
			_push(`<div class="text-[14px] flex flex-col gap-1">`);
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "no-underline py-1 px-0",
				to: "/portal/lexikon"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`Lexikon`);
					else return [(0, vue_exports.createTextVNode)("Lexikon")];
				}),
				_: 1
			}, _parent));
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
//# sourceMappingURL=pages-CnKVFrfz.mjs.map

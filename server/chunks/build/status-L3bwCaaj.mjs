import { v as vue_exports, u as useSeoMeta, s as server_renderer_exports, f as ssrRenderList, N as NuxtLink, ae as STATUS_STATE_LABEL, B as Button_default, D as useRuntimeConfig, af as NOTICE_KIND_LABEL } from '../virtual/entry.mjs';
import { u as useFetch, L as Label_default, G as Glyph_default } from './Label-DPJgve_-.mjs';
import { S as SiteHeader_default } from './SiteHeader-Dl256MN7.mjs';
import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-Bman5bA9.mjs';
import { f as fmtWhen, d as fmtAgo, c as fmtDay } from './format-D9GGgBv1.mjs';
import { C as Card_default } from './Card-et5gkEb7.mjs';
import { S as SiteFooter_default } from './SiteFooter-Bt-0SPjN.mjs';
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
import './components-C96-skW-.mjs';
import './asyncData-eM90hhfx.mjs';
import './Icon-BNb5r-MO.mjs';
import './_virtual_public-BZJ5mG-b.mjs';

// ../../packages/domain/src/gameserver.ts
var PREFIX = "gs:";
/** Server-ID aus einem Status-Schlüssel; null bei anderen Diensten */
function gameserverIdOf(key) {
	if (!key.startsWith(PREFIX)) return null;
	const id = Number(key.slice(3));
	return Number.isInteger(id) && id > 0 ? id : null;
}
function isGameserverKey(key) {
	return gameserverIdOf(key) !== null;
}
// app/components/status/Dot.vue?vue&type=script&setup=true&lang.ts
var Dot_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Dot",
	__ssrInlineRender: true,
	props: {
		state: {},
		size: {}
	},
	setup(__props) {
		/** Zustand eines Dienstes als Punkt; der Text steht im Tooltip und für Screenreader */
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<span${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				role: "img",
				"aria-label": (0, vue_exports.unref)(STATUS_STATE_LABEL)[__props.state],
				title: (0, vue_exports.unref)(STATUS_STATE_LABEL)[__props.state],
				"data-state": __props.state,
				class: ["inline-block shrink-0 rounded-full", [__props.size === "l" ? "size-3.5" : "size-2.5", {
					"bg-ok-text shadow-[0_0_0_3px_rgba(127,209,174,0.16)]": __props.state === "ok",
					"bg-warn shadow-[0_0_0_3px_rgba(217,119,6,0.16)]": __props.state === "slow",
					"bg-danger shadow-[0_0_0_3px_rgba(185,28,28,0.22)]": __props.state === "down",
					"bg-accent shadow-[0_0_0_3px_var(--accent-soft)]": __props.state === "maint",
					"bg-ink-dim": __props.state === "off",
					"border-[1.5px] border-dashed border-ink-dim bg-transparent": __props.state === "unknown"
				}]]
			}, _attrs))}></span>`);
		};
	}
});
// app/components/status/Dot.vue
var _sfc_setup$6 = Dot_vue_vue_type_script_setup_true_lang_default.setup;
Dot_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/status/Dot.vue");
	return _sfc_setup$6 ? _sfc_setup$6(props, ctx) : void 0;
};
var Dot_default = Object.assign(Dot_vue_vue_type_script_setup_true_lang_default, { __name: "StatusDot" });
// app/components/status/Chip.vue?vue&type=script&setup=true&lang.ts
var Chip_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Chip",
	__ssrInlineRender: true,
	props: {
		state: {},
		text: {}
	},
	setup(__props) {
		/** Zustand als Chip in Versalien (Design System: Chips in Mono, 10 px); Text optional überschreibbar */
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<span${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: ["inline-flex shrink-0 items-center gap-1.5 rounded-xs border px-1.5 font-mono text-[10px] leading-[1.8] font-medium tracking-[0.1em] whitespace-nowrap uppercase", {
					"border-ok-text text-ok-text": __props.state === "ok",
					"border-warn bg-warn-soft text-warn-text": __props.state === "slow",
					"border-danger bg-danger-soft text-danger-text": __props.state === "down",
					"border-accent bg-accent-soft text-accent-text": __props.state === "maint",
					"border-line-strong text-ink-dim": __props.state === "off",
					"border-dashed border-line-strong text-ink-dim": __props.state === "unknown"
				}],
				"data-state": __props.state
			}, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Dot_default, {
				state: __props.state,
				class: "size-1.5! shadow-none!"
			}, null, _parent));
			_push(` ${(0, server_renderer_exports.ssrInterpolate)(__props.text ?? (0, vue_exports.unref)(STATUS_STATE_LABEL)[__props.state])}</span>`);
		};
	}
});
// app/components/status/Chip.vue
var _sfc_setup$5 = Chip_vue_vue_type_script_setup_true_lang_default.setup;
Chip_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/status/Chip.vue");
	return _sfc_setup$5 ? _sfc_setup$5(props, ctx) : void 0;
};
var Chip_default = Object.assign(Chip_vue_vue_type_script_setup_true_lang_default, { __name: "StatusChip" });
// app/components/status/History.vue?vue&type=script&setup=true&lang.ts
var History_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "History",
	__ssrInlineRender: true,
	props: {
		days: {},
		availability: {}
	},
	setup(__props) {
		/** Verlauf der letzten 30 Tage: ein Balken je Tag, Farbe = schlimmster Zustand des Tages; Text im Tooltip */
		const props = __props;
		const min = (n) => n >= 60 ? `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, "0")} min` : `${n} min`;
		function text(d) {
			const parts = [];
			if (d.downMinutes) parts.push(`${min(d.downMinutes)} ausgefallen`);
			if (d.slowMinutes) parts.push(`${min(d.slowMinutes)} eingeschränkt`);
			if (d.maintMinutes) parts.push(`${min(d.maintMinutes)} Wartung`);
			if (!parts.length) parts.push(d.code === "n" ? "keine Messung bzw. aus" : "ohne Störung");
			return `${fmtDay(d.date)}: ${parts.join(", ")}`;
		}
		const pct = (0, vue_exports.computed)(() => props.availability === null ? "–" : `${props.availability.toLocaleString("de-DE", { maximumFractionDigits: 2 })} %`);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)(_attrs)}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`VERLAUF ${(0, server_renderer_exports.ssrInterpolate)(__props.days.length)} TAGE`);
					else return [(0, vue_exports.createTextVNode)("VERLAUF " + (0, vue_exports.toDisplayString)(__props.days.length) + " TAGE", 1)];
				}),
				_: 1
			}, _parent));
			_push(`<div class="mt-1.5 mb-1 flex h-7 items-stretch gap-0.5" role="list"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Verlauf der letzten ${__props.days.length} Tage`)}><!--[-->`);
			ssrRenderList(__props.days, (d) => {
				_push(`<span role="listitem"${(0, server_renderer_exports.ssrRenderAttr)("title", text(d))}${(0, server_renderer_exports.ssrRenderAttr)("aria-label", text(d))}${(0, server_renderer_exports.ssrRenderAttr)("data-code", d.code)} class="${(0, server_renderer_exports.ssrRenderClass)([{
					"bg-ok-text/75": d.code === "o",
					"bg-warn": d.code === "w",
					"bg-danger": d.code === "d",
					"bg-accent": d.code === "m",
					"bg-surface-300": d.code === "n"
				}, "min-w-0 flex-1 rounded-[1px] hover:outline hover:outline-ink"])}"></span>`);
			});
			_push(`<!--]--></div><div class="flex justify-between font-mono text-[10px] tracking-[0.04em] text-ink-dim"><span>vor ${(0, server_renderer_exports.ssrInterpolate)(__props.days.length)} Tagen</span><span><b class="font-medium text-ink-soft">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(pct))}</b> verfügbar</span><span>heute</span></div></div>`);
		};
	}
});
// app/components/status/History.vue
var _sfc_setup$4 = History_vue_vue_type_script_setup_true_lang_default.setup;
History_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/status/History.vue");
	return _sfc_setup$4 ? _sfc_setup$4(props, ctx) : void 0;
};
var History_default = Object.assign(History_vue_vue_type_script_setup_true_lang_default, { __name: "StatusHistory" });
// app/components/status/Service.vue?vue&type=script&setup=true&lang.ts
var Service_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Service",
	__ssrInlineRender: true,
	props: {
		service: {},
		audience: {}
	},
	setup(__props) {
		/**
		* Karte eines Dienstes auf der Statusseite: Zustand, Kennzahlen, Aktion (Verbinden, IP kopieren …) und Verlauf.
		* Öffentlich ohne Adressen, Namen und Fehlertexte (die liefert der Server dort gar nicht erst).
		*/
		const props = __props;
		const config = useRuntimeConfig();
		const pub = (0, vue_exports.computed)(() => props.audience === "public");
		const info = (0, vue_exports.computed)(() => props.service.info);
		const num = (v) => typeof v === "number" && Number.isFinite(v) ? v : null;
		const str = (v) => typeof v === "string" && v ? v : null;
		const KIND = {
			teamspeak: "TeamSpeak 3 · ServerQuery",
			skilltree: "Lernplattform · HTTPS-Abruf",
			portal: "Panel · Eigenprüfung"
		};
		const game = (0, vue_exports.computed)(() => isGameserverKey(props.service.key));
		const kindText = (0, vue_exports.computed)(() => game.value ? "Arma 3 · Steam-Abfrage" : KIND[props.service.key] ?? "");
		const uptime = (sec) => {
			if (!sec) return null;
			const d = Math.floor(sec / 86400);
			const h = Math.floor(sec % 86400 / 3600);
			return d ? `${d} T ${h} h` : `${h} h ${Math.floor(sec % 3600 / 60)} min`;
		};
		const kv = (0, vue_exports.computed)(() => {
			const i = info.value;
			const up = props.service.state === "ok" || props.service.state === "slow" || props.service.state === "maint";
			switch (game.value ? "gameserver" : props.service.key) {
				case "teamspeak": {
					const out = [];
					if (num(i.online) !== null) out.push({
						label: "Personen",
						value: String(i.online),
						big: true,
						unit: num(i.max) && !pub.value ? `/ ${i.max}` : void 0
					});
					if (pub.value) return out;
					if (num(i.ingame) !== null) out.push({
						label: "Im Einsatz",
						value: String(i.ingame)
					});
					if (props.service.latencyMs !== null) out.push({
						label: "Antwort",
						value: `${props.service.latencyMs} ms`
					});
					if (uptime(num(i.uptime))) out.push({
						label: "Läuft seit",
						value: uptime(num(i.uptime))
					});
					return out;
				}
				case "gameserver": {
					const out = [];
					if (num(i.players) !== null && up && !i.stale) out.push({
						label: "Spieler",
						value: String(i.players),
						big: true,
						unit: num(i.max) ? `/ ${i.max}` : void 0
					});
					if (pub.value) return out;
					if (up && !i.stale) {
						if (str(i.mission)) out.push({
							label: "Mission",
							value: str(i.mission)
						});
						if (str(i.map)) out.push({
							label: "Karte",
							value: str(i.map)
						});
					}
					if (str(i.version)) out.push({
						label: "Version",
						value: `${str(i.version)}${i.password ? " · Passwort an" : ""}`
					});
					return out;
				}
				case "skilltree": {
					if (pub.value) return [];
					const out = [];
					if (props.service.latencyMs !== null) out.push({
						label: "Antwort",
						value: props.service.latencyMs >= 1e3 ? (props.service.latencyMs / 1e3).toLocaleString("de-DE", { maximumFractionDigits: 1 }) : String(props.service.latencyMs),
						big: true,
						unit: props.service.latencyMs >= 1e3 ? "s" : "ms"
					});
					if (num(i.http)) out.push({
						label: "HTTP",
						value: String(i.http)
					});
					if (str(i.certUntil)) out.push({
						label: "Zertifikat",
						value: `bis ${new Date(str(i.certUntil)).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })}`
					});
					return out;
				}
				case "portal": {
					if (pub.value) return [];
					const out = [];
					if (num(i.db) !== null) out.push({
						label: "Datenbank",
						value: String(i.db),
						big: true,
						unit: "ms"
					});
					if (str(i.lastTick)) out.push({
						label: "Hintergrund-Takt",
						value: fmtAgo(str(i.lastTick))
					});
					const jobs = Array.isArray(i.jobs) ? i.jobs : [];
					const label = {
						"discord:roles": "Discord-Abgleich",
						"teamspeak:sync": "TS-Abgleich"
					};
					for (const j of jobs) {
						if (!label[j.name] || !j.lastOk) continue;
						out.push({
							label: label[j.name],
							value: j.stale ? "hängt" : j.error ? `Fehler · ${fmtAgo(j.lastOk)} ok` : `ok · ${fmtAgo(j.lastOk)}`
						});
					}
					return out;
				}
			}
			return [];
		});
		/** Erklärung unter dem Kopf: warum der Zustand so ist */
		const why = (0, vue_exports.computed)(() => {
			const s = props.service;
			const since = fmtWhen(s.since);
			if (s.state === "down") {
				if (pub.value) return `Seit ${since} nicht erreichbar. Wir kümmern uns.`;
				const last = game.value && str(info.value.mission) ? ` Letzter Stand: ${str(info.value.mission)}${num(info.value.players) !== null ? `, ${info.value.players} Spieler` : ""}.` : "";
				return `Seit ${since} nicht erreichbar (${fmtAgo(s.since).replace(/^vor /, "")}).${last}`;
			}
			if (s.state === "maint") return "Wartung läuft, siehe Meldungen unten.";
			if (s.state === "off") return "Heute kein Einsatz. Der Server ist planmäßig aus und zählt nicht als Ausfall.";
			if (s.state === "unknown") return pub.value ? "Zustand gerade nicht prüfbar." : "Das Portal kann den Dienst gerade nicht prüfen (Zugang, Sperre oder Port). Das zählt nicht als Ausfall.";
			if (s.state === "slow") return pub.value ? "Erreichbar, aber eingeschränkt." : s.key === "portal" ? "Ein Hintergrund-Job hängt." : "Erreichbar, aber langsam.";
			return "";
		});
		const players = (0, vue_exports.computed)(() => Array.isArray(info.value.playerNames) ? info.value.playerNames : null);
		const showPlayers = (0, vue_exports.ref)(false);
		const tsAddr = (0, vue_exports.computed)(() => String(config.public.teamspeakAddress || ""));
		const tsJoin = (0, vue_exports.computed)(() => {
			const [host, port] = tsAddr.value.split(":");
			return host ? `ts3server://${host}${port ? `?port=${port}` : ""}` : "";
		});
		const server = (0, vue_exports.computed)(() => str(info.value.address) ?? "");
		const channel = (0, vue_exports.computed)(() => String(config.public.gameserverPasswordChannel || ""));
		const copied = (0, vue_exports.ref)(false);
		async function copyIp() {
			try {
				await (void 0).clipboard.writeText(server.value);
			} catch {}
			copied.value = true;
			setTimeout(() => copied.value = false, 1600);
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<article${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex min-w-0 flex-col rounded-md border border-line bg-surface-200",
				"data-testid": `status-${__props.service.key}`,
				"data-state": __props.service.state
			}, _attrs))}><div class="flex items-center gap-2.5 border-b border-line px-5 py-3.5">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Dot_default, { state: __props.service.state }, null, _parent));
			_push(`<div class="min-w-0"><h3 class="m-0 font-display text-[20px] leading-none font-bold uppercase">${(0, server_renderer_exports.ssrInterpolate)(__props.service.label)}</h3>`);
			if (!(0, vue_exports.unref)(pub)) _push(`<div class="mt-0.5 font-mono text-[11px] tracking-[0.04em] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(kindText))}</div>`);
			else _push(`<!---->`);
			_push(`</div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
				state: __props.service.state,
				class: "ml-auto"
			}, null, _parent));
			_push(`</div>`);
			if ((0, vue_exports.unref)(why) || (0, vue_exports.unref)(kv).length || !(0, vue_exports.unref)(pub)) {
				_push(`<div class="flex flex-1 flex-col gap-3 px-5 py-3.5">`);
				if ((0, vue_exports.unref)(why)) _push(`<p class="${(0, server_renderer_exports.ssrRenderClass)([{
					"border-danger bg-danger-soft": __props.service.state === "down",
					"border-warn bg-warn-soft": __props.service.state === "slow",
					"border-accent bg-accent-soft": __props.service.state === "maint",
					"border-ink-dim bg-surface-100": __props.service.state === "off" || __props.service.state === "unknown"
				}, "m-0 rounded-r-[3px] border-l-2 px-2.5 py-1.5 text-[13px] text-ink-soft"])}" data-testid="status-why">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(why))}</p>`);
				else _push(`<!---->`);
				if (__props.service.error && __props.audience === "manager" && __props.service.state !== "ok") _push(`<p class="m-0 font-mono text-[11px] break-words text-ink-dim" data-testid="status-error"> Prüfung: ${(0, server_renderer_exports.ssrInterpolate)(__props.service.error)}</p>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(kv).length) {
					_push(`<dl class="m-0 grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-x-4 gap-y-2.5"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(kv), (k) => {
						_push(`<div class="flex min-w-0 flex-col gap-0.5"><dt class="font-mono text-[10px] tracking-[0.12em] text-ink-dim uppercase">${(0, server_renderer_exports.ssrInterpolate)(k.label)}</dt><dd class="${(0, server_renderer_exports.ssrRenderClass)([k.big ? "font-display text-[26px] leading-none font-bold" : "text-[14px]", "m-0 [overflow-wrap:anywhere] text-ink"])}">${(0, server_renderer_exports.ssrInterpolate)(k.value)}`);
						if (k.unit) _push(`<small class="ml-1 font-sans text-[12px] font-normal text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(k.unit)}</small>`);
						else _push(`<!---->`);
						_push(`</dd></div>`);
					});
					_push(`<!--]--></dl>`);
				} else _push(`<!---->`);
				if (!(0, vue_exports.unref)(pub) && (0, vue_exports.unref)(players) && (0, vue_exports.unref)(players).length) {
					_push(`<div class="flex flex-col gap-2">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						class: "self-start",
						"aria-expanded": (0, vue_exports.unref)(showPlayers),
						onClick: ($event) => showPlayers.value = !(0, vue_exports.unref)(showPlayers)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(showPlayers) ? "Spielerliste ausblenden" : `Wer ist auf dem Server? (${(0, vue_exports.unref)(players).length})`)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(showPlayers) ? "Spielerliste ausblenden" : `Wer ist auf dem Server? (${(0, vue_exports.unref)(players).length})`), 1)];
						}),
						_: 1
					}, _parent));
					if ((0, vue_exports.unref)(showPlayers)) {
						_push(`<!--[--><ul class="m-0 flex list-none flex-wrap gap-1.5 p-0" data-testid="status-players"><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(players), (p, i) => {
							_push(`<li class="${(0, server_renderer_exports.ssrRenderClass)([p.me ? "border-accent text-accent-text" : p.member ? "border-line-strong bg-surface-100 text-ink-soft" : "border-dashed border-line-strong text-ink-dim", "rounded-[3px] border px-1.5 py-0.5 text-[12px]"])}">${(0, server_renderer_exports.ssrInterpolate)(p.name)}</li>`);
						});
						_push(`<!--]--></ul><span class="text-[12px] text-ink-dim">Namen aus der Steam-Abfrage, abgeglichen mit den Rufnamen. Gestrichelt = keine Akte gefunden.</span><!--]-->`);
					} else _push(`<!---->`);
					_push(`</div>`);
				} else _push(`<!---->`);
				if (!(0, vue_exports.unref)(pub)) {
					_push(`<div class="mt-auto flex flex-wrap items-center gap-2">`);
					if (__props.service.key === "teamspeak" && (0, vue_exports.unref)(tsJoin)) {
						_push(`<!--[-->`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							href: (0, vue_exports.unref)(tsJoin)
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Verbinden `);
								else return [(0, vue_exports.createTextVNode)(" Verbinden ")];
							}),
							_: 1
						}, _parent));
						_push(`<span class="font-mono text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(tsAddr))}</span><!--]-->`);
					} else if ((0, vue_exports.unref)(game) && (0, vue_exports.unref)(server)) {
						_push(`<!--[-->`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							onClick: copyIp
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									if ((0, vue_exports.unref)(copied)) {
										_push(`<!--[--> Kopiert `);
										_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "check" }, null, _parent, _scopeId));
										_push(`<!--]-->`);
									} else _push(`<!--[--> IP kopieren <!--]-->`);
								} else return [(0, vue_exports.unref)(copied) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" Kopiert "), (0, vue_exports.createVNode)(Glyph_default, { name: "check" })], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)(" IP kopieren ")], 64))];
							}),
							_: 1
						}, _parent));
						_push(`<span class="font-mono text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(server))} · Passwort auf der Missionsseite${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(channel) ? ` bzw. im Discord-Kanal ${(0, vue_exports.unref)(channel)}` : "")}</span><!--]-->`);
					} else if (__props.service.key === "skilltree") _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						to: "/portal/skilltree"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Zum Skilltree `);
							else return [(0, vue_exports.createTextVNode)(" Zum Skilltree ")];
						}),
						_: 1
					}, _parent));
					else _push(`<!---->`);
					if (__props.service.checkedAt) _push(`<span class="ml-auto font-mono text-[10px] text-ink-dim"${(0, server_renderer_exports.ssrRenderAttr)("title", (0, vue_exports.unref)(STATUS_STATE_LABEL)[__props.service.state])}>geprüft ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtAgo)(__props.service.checkedAt))}</span>`);
					else _push(`<!---->`);
					_push(`</div>`);
				} else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
			_push(`<div class="border-t border-line px-5 pt-3 pb-3.5">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(History_default, {
				days: __props.service.history,
				availability: __props.service.availability
			}, null, _parent));
			_push(`</div></article>`);
		};
	}
});
// app/components/status/Service.vue
var _sfc_setup$3 = Service_vue_vue_type_script_setup_true_lang_default.setup;
Service_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/status/Service.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
var Service_default = Object.assign(Service_vue_vue_type_script_setup_true_lang_default, { __name: "StatusService" });
// app/components/status/Notices.vue?vue&type=script&setup=true&lang.ts
var Notices_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Notices",
	__ssrInlineRender: true,
	props: { notices: {} },
	setup(__props) {
		/** Meldungen: laufend, geplant, vorbei (30 Tage), je mit Verlauf; in der Leitung mit Knöpfen über den Slot */
		const dtf = new Intl.DateTimeFormat("de-DE", {
			timeZone: "Europe/Berlin",
			weekday: "short",
			day: "2-digit",
			month: "2-digit"
		});
		const tf = new Intl.DateTimeFormat("de-DE", {
			timeZone: "Europe/Berlin",
			hour: "2-digit",
			minute: "2-digit"
		});
		const day = (iso) => dtf.format(new Date(iso)).replace(",", "");
		const time = (iso) => tf.format(new Date(iso));
		function when(n) {
			const end = n.endedAt ?? (n.kind !== "incident" ? n.endsAt : null);
			const start = `${day(n.startsAt)} ${time(n.startsAt)}`;
			const endTxt = end ? day(end) === day(n.startsAt) ? time(end) : `${day(end)} ${time(end)}` : "";
			if (n.phase === "planned") return `geplant · ${start}${endTxt ? `–${endTxt}` : ""}`;
			if (n.phase === "active") return `seit ${start} · läuft${n.endsAt && n.kind !== "incident" ? ` bis ca. ${time(n.endsAt)}` : ""}`;
			return `${start}${endTxt ? `–${endTxt}` : ""}`;
		}
		function chip(n) {
			if (n.phase === "past") return {
				state: "ok",
				text: n.kind === "incident" ? "Behoben" : "Beendet"
			};
			if (n.phase === "planned") return {
				state: "maint",
				text: "Geplant"
			};
			if (n.kind === "incident") return {
				state: "down",
				text: "Störung"
			};
			if (n.kind === "maintenance") return {
				state: "maint",
				text: "Wartung"
			};
			return {
				state: "off",
				text: NOTICE_KIND_LABEL.info
			};
		}
		function duration(n) {
			if (n.phase !== "past" || !n.endedAt) return "";
			const min = Math.max(1, Math.round((new Date(n.endedAt).getTime() - new Date(n.startsAt).getTime()) / 6e4));
			return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min` : `${min} min`;
		}
		return (_ctx, _push, _parent, _attrs) => {
			if (!__props.notices.length) _push(`<p${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "m-0 px-5 py-4 text-[14px] text-ink-muted" }, _attrs))}> Keine Störungen oder Wartungen in den letzten 30 Tagen. </p>`);
			else {
				_push(`<ul${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "m-0 list-none p-0" }, _attrs))}><!--[-->`);
				ssrRenderList(__props.notices, (n) => {
					_push(`<li class="grid grid-cols-1 gap-x-5 gap-y-1 border-t border-line px-5 py-3.5 first:border-t-0 sm:grid-cols-[170px_minmax(0,1fr)]"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `notice-${n.id}`)}${(0, server_renderer_exports.ssrRenderAttr)("data-phase", n.phase)}><div class="font-mono text-[11px] leading-[1.6] tracking-[0.03em] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(when(n))}</div><div class="min-w-0"><div class="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						state: chip(n).state,
						text: chip(n).text
					}, null, _parent));
					_push(`<span>${(0, server_renderer_exports.ssrInterpolate)(n.title)}</span><!--[-->`);
					ssrRenderList(n.services, (k, i) => {
						_push(`<span class="rounded-xs border border-line-strong px-1.5 font-mono text-[10px] leading-[1.7] font-medium tracking-[0.06em] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(n.serviceLabels[i] ?? k)}</span>`);
					});
					_push(`<!--]-->`);
					if (duration(n)) _push(`<span class="rounded-xs border border-line-strong px-1.5 font-mono text-[10px] leading-[1.7] font-medium text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(duration(n))}</span>`);
					else _push(`<!---->`);
					_push(`</div>`);
					if (n.body) _push(`<p class="mt-1 mb-0 text-[13px] whitespace-pre-line text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(n.body)}</p>`);
					else _push(`<!---->`);
					if (n.updates.length) {
						_push(`<ul class="mt-2 mb-0 flex list-none flex-col gap-1 border-l border-line-strong py-0 pr-0 pl-3 text-[13px] text-ink-soft"><!--[-->`);
						ssrRenderList(n.updates, (u) => {
							_push(`<li><b class="mr-1.5 font-mono text-[11px] font-medium text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(time(u.at))}</b>${(0, server_renderer_exports.ssrInterpolate)(u.author ? `${u.author}: ` : "")}${(0, server_renderer_exports.ssrInterpolate)(u.text)}</li>`);
						});
						_push(`<!--]--></ul>`);
					} else _push(`<!---->`);
					if (n.author) _push(`<div class="mt-1 text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(n.auto ? "automatisch erkannt" : `eingetragen von ${n.author}`)}</div>`);
					else _push(`<!---->`);
					(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "actions", { notice: n }, null, _push, _parent);
					_push(`</div></li>`);
				});
				_push(`<!--]--></ul>`);
			}
		};
	}
});
// app/components/status/Notices.vue
var _sfc_setup$2 = Notices_vue_vue_type_script_setup_true_lang_default.setup;
Notices_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/status/Notices.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var Notices_default = Object.assign(Notices_vue_vue_type_script_setup_true_lang_default, { __name: "StatusNotices" });
// app/components/status/Board.vue?vue&type=script&setup=true&lang.ts
var Board_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Board",
	__ssrInlineRender: true,
	props: {
		data: {},
		audience: {}
	},
	setup(__props) {
		/** Ganze Statusseite: Gesamtstatus, Dienste, Meldungen. Für 05.3 (Mitglieder) und /status (öffentlich). */
		const props = __props;
		const banner = (0, vue_exports.computed)(() => {
			const d = props.data;
			const bad = (st) => d.services.filter((s) => s.state === st).map((s) => s.label);
			const names = (list) => list.join(", ").replace(/, ([^,]*)$/, " und $1");
			const offGame = d.services.some((s) => isGameserverKey(s.key) && s.state === "off");
			switch (d.overall) {
				case "down": return {
					state: "down",
					title: `Störung: ${names(bad("down"))}`,
					sub: d.services.length > bad("down").length ? "Alle anderen Dienste laufen." : "Kein Dienst erreichbar."
				};
				case "maint": return {
					state: "maint",
					title: `Wartung: ${names(bad("maint"))}`,
					sub: "Details in den Meldungen unten."
				};
				case "slow": return {
					state: "slow",
					title: "Teilweise eingeschränkt",
					sub: `${names(bad("slow"))} ${bad("slow").length > 1 ? "antworten" : "antwortet"} langsam. Alles andere läuft normal.`
				};
				case "partial-unknown": return {
					state: "unknown",
					title: "Betriebsbereit – eine Prüfung fehlt",
					sub: `${names(bad("unknown"))} lässt sich gerade nicht prüfen. Alle geprüften Dienste laufen.`
				};
				case "unknown": return {
					state: "unknown",
					title: d.services.length ? "Zustand unbekannt" : "Noch keine Prüfung",
					sub: d.services.length ? "Die Prüfungen liefern gerade kein Ergebnis." : "Die erste Prüfung läuft im nächsten Minutentakt."
				};
				default: return {
					state: "ok",
					title: "Alle Systeme betriebsbereit",
					sub: offGame ? "Gameserver planmäßig aus – heute kein Einsatz." : `${names(d.services.map((s) => s.label))} antworten normal.`
				};
			}
		});
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-col gap-5" }, _attrs))}><div class="${(0, server_renderer_exports.ssrRenderClass)([{
				"border-l-ok-text": (0, vue_exports.unref)(banner).state === "ok",
				"border-l-warn": (0, vue_exports.unref)(banner).state === "slow",
				"border-l-danger": (0, vue_exports.unref)(banner).state === "down",
				"border-l-accent": (0, vue_exports.unref)(banner).state === "maint",
				"border-l-ink-dim": (0, vue_exports.unref)(banner).state === "unknown"
			}, "flex flex-wrap items-center gap-x-6 gap-y-3.5 rounded-md border border-l-4 border-line bg-surface-200 px-5.5 py-4.5"])}" data-testid="status-banner"${(0, server_renderer_exports.ssrRenderAttr)("data-state", __props.data.overall)}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Dot_default, {
				state: (0, vue_exports.unref)(banner).state,
				size: "l"
			}, null, _parent));
			_push(`<div class="min-w-0"><h2 class="m-0 font-display text-[24px] leading-[1.1] font-bold uppercase">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(banner).title)}</h2><p class="mt-1 mb-0 text-[13px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(banner).sub)}</p></div><div class="ml-auto flex flex-col items-end gap-1 font-mono text-[11px] tracking-[0.04em] text-ink-dim">`);
			if (__props.data.checkedAt) _push(`<span>Zuletzt geprüft ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(__props.data.checkedAt))}</span>`);
			else _push(`<!---->`);
			_push(`<span>Prüfung jede Minute</span></div></div>`);
			if (__props.data.services.length) {
				_push(`<div class="grid grid-cols-1 gap-4 min-[1000px]:grid-cols-2"><!--[-->`);
				ssrRenderList(__props.data.services, (s) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Service_default, {
						key: s.key,
						service: s,
						audience: __props.audience
					}, null, _parent));
				});
				_push(`<!--]--></div>`);
			} else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "status-notices" }, {
				head: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`MELDUNGEN · STÖRUNGEN &amp; WARTUNGEN`);
							else return [(0, vue_exports.createTextVNode)("MELDUNGEN · STÖRUNGEN & WARTUNGEN")];
						}),
						_: 1
					}, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Label_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("MELDUNGEN · STÖRUNGEN & WARTUNGEN")]),
						_: 1
					})];
				}),
				aside: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) (0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "notices-aside", {}, null, _push, _parent, _scopeId);
					else return [(0, vue_exports.renderSlot)(_ctx.$slots, "notices-aside")];
				}),
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Notices_default, { notices: __props.data.notices }, null, _parent, _scopeId));
					else return [(0, vue_exports.createVNode)(Notices_default, { notices: __props.data.notices }, null, 8, ["notices"])];
				}),
				_: 3
			}, _parent));
			_push(`<div class="flex flex-wrap gap-x-4.5 gap-y-1.5 text-[12px] text-ink-dim">`);
			if (__props.audience === "public") _push(`<!--[--><span>Mitglieder sehen im Portal (Statussymbol oben rechts) Adressen, Spielerzahlen und Details.</span><span>Störung bemerkt? Sag im Discord Bescheid.</span><!--]-->`);
			else {
				_push(`<!--[--><span>Die Prüfung läuft auf dem Portal-Server. Ist das Portal selbst weg, kann es das nicht anzeigen.</span>`);
				if (__props.data.publicPage) {
					_push(`<span>Öffentliche Fassung ohne Adressen und Namen: `);
					_push(ssrRenderNuxtLink(NuxtLink, {
						to: "/status",
						class: "text-accent-text"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`/status`);
							else return [(0, vue_exports.createTextVNode)("/status")];
						}),
						_: 1
					}, _parent));
					_push(`</span>`);
				} else _push(`<!---->`);
				_push(`<!--]-->`);
			}
			_push(`</div></div>`);
		};
	}
});
// app/components/status/Board.vue
var _sfc_setup$1 = Board_vue_vue_type_script_setup_true_lang_default.setup;
Board_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/status/Board.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var Board_default = Object.assign(Board_vue_vue_type_script_setup_true_lang_default, { __name: "StatusBoard" });
// app/pages/status.vue?vue&type=script&setup=true&lang.ts
var status_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "status",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Serverstatus · EUDEF",
			description: "Aktueller Zustand von TeamSpeak, Gameserver, Skilltree und Portal der EUDEF."
		});
		const { data, error, refresh } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/public/status", "$vamj2hMbih")), __temp = await __temp, __restore(), __temp);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex min-h-dvh flex-col" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(SiteHeader_default, null, null, _parent));
			_push(`<main class="mx-auto w-full max-w-[1120px] flex-1 px-4 py-12 sm:px-8"><p class="type-label text-accent-text"> EUDEF </p><h1 class="mt-1 mb-8 type-heading-xl uppercase"> Serverstatus </h1>`);
			if ((0, vue_exports.unref)(error)) _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted" data-testid="status-public-off"> Die Statusseite ist nicht öffentlich. Mitglieder finden sie im Portal über das Statussymbol oben rechts. </p>`);
			else if ((0, vue_exports.unref)(data)) _push((0, server_renderer_exports.ssrRenderComponent)(Board_default, {
				data: (0, vue_exports.unref)(data),
				audience: "public"
			}, null, _parent));
			else _push(`<!---->`);
			_push(`</main>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(SiteFooter_default, null, null, _parent));
			_push(`</div>`);
		};
	}
});
// app/pages/status.vue
var _sfc_setup = status_vue_vue_type_script_setup_true_lang_default.setup;
status_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/status.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var status_default = status_vue_vue_type_script_setup_true_lang_default;

export { status_default as default };
//# sourceMappingURL=status-L3bwCaaj.mjs.map

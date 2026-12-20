import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-NO8QLTlM.mjs';
import { b as PRESENCE_ROUTE_DEBOUNCE_MS, c as presenceDevice, d as PRESENCE_IDLE_MS } from './presence-DFzsqz0l.mjs';
import { i as useState, v as vue_exports, g as useAuth, K as useRouter, j as headerStatus, s as server_renderer_exports, N as NuxtLink, a as useRoute, c as useToast, G as useRuntimeConfig, $ as $fetch$1, d as useViewAs, a9 as DEV_NAV, aX as visibleNav, aY as arrangePortalNav, aZ as groupNav, f as ssrRenderList, C as Chip_default, B as Button_default, ab as PORTAL_NAV, h as adminGroupOf } from '../virtual/entry.mjs';
import { a as useNuxtData, r as refreshNuxtData } from './asyncData-CG7WXqV7.mjs';
import { a as apiError, f as fmtWhen } from './format-D9GGgBv1.mjs';
import { _ as _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default } from './_virtual_public-BZJ5mG-b.mjs';
import { L as Label_default, G as Glyph_default } from './Glyph-BlTatmFn.mjs';
import { u as useDevStatus, a as useNotifications, N as NOTIFICATION_KIND_LABEL } from './useNotifications-CSfZ-Y-9.mjs';
import { C as Card_default } from './Card-09W1wTL0.mjs';
import { _ as _plugin_vue_export_helper_default } from './_plugin-vue_export-helper-DjkACiAr.mjs';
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

// app/composables/useLiveRefresh.ts
/** Hat gerade ein Feld zum Tippen den Fokus? (Knöpfe, Haken und Umschalter zählen nicht) */
function isTyping() {
	const el = (void 0).activeElement;
	if (!el || el === (void 0).body) return false;
	if (el.isContentEditable) return true;
	if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
	if (el instanceof HTMLInputElement) return ![
		"button",
		"submit",
		"reset",
		"checkbox",
		"radio",
		"range",
		"color",
		"file",
		"image"
	].includes(el.type);
	return false;
}

// app/composables/usePresenceTabs.ts
function usePresenceTabs() {
	return useState("presence-tabs", () => []);
}

// app/utils/error-count.ts
/**
* Zahl der Abstürze, die dieser Tab ans Fehlerprotokoll gemeldet hat (plugins/error-log.client.ts zählt hoch).
* Der Herzschlag schickt sie mit, damit Entwicklerportal › 11 Im Portal „Fehler in dieser Sitzung“ zeigen kann.
*/
var reported = 0;
var reportedErrors = () => reported;
// app/composables/usePresenceHeartbeat.ts
function usePresenceHeartbeat() {
	const { me } = useAuth();
	const route = useRoute();
	const tabs = usePresenceTabs();
	const toast = useToast();
	const build = String(useRuntimeConfig().app.buildId ?? "");
	let lastInput = Date.now();
	let lastKey = 0;
	let reportedActive = null;
	let soon;
	let client = "";
	let reloadAsked = false;
	function typingNow() {
		return isTyping() && Date.now() - lastKey < 9e4;
	}
	function describe() {
		const touch = ((void 0).maxTouchPoints ?? 0) > 0;
		const dev = presenceDevice((void 0).userAgent, touch, (void 0).innerWidth);
		return {
			client,
			path: route.path,
			tab: tabs.value.map((t) => t.label).filter(Boolean).join(" › ") || null,
			typing: typingNow(),
			...dev,
			viewport: `${Math.round((void 0).innerWidth)}×${Math.round((void 0).innerHeight)}`,
			app: !!(void 0).matchMedia?.("(display-mode: standalone)").matches,
			build,
			errors: reportedErrors()
		};
	}
	function askReload() {
		if (reloadAsked) return;
		reloadAsked = true;
		toast.add({
			title: "Neue Version des Portals",
			description: "Bitte die Seite neu laden, damit alles wie vorgesehen funktioniert.",
			color: "primary",
			duration: 0,
			actions: [{
				label: "Neu laden",
				onClick: () => (void 0).reload()
			}]
		});
	}
	async function beat() {
		if (me.value?.state !== "member") return;
		if (me.value.viewAs) return;
		clearTimeout(soon);
		const active = Date.now() - lastInput < PRESENCE_IDLE_MS;
		const changed = reportedActive !== active;
		reportedActive = active;
		const body = {
			active,
			...describe()
		};
		body.typing;
		try {
			const res = await $fetch$1("/api/presence", {
				method: "POST",
				body
			});
			if (changed) await refreshNuxtData("portal-presence");
			if (res.reload && !typingNow()) askReload();
		} catch {}
	}
	/** Seiten- oder Reiterwechsel, Tippen beginnt/endet: kurz sammeln, dann melden */
	function beatSoon() {
		clearTimeout(soon);
		soon = setTimeout(() => void beat(), PRESENCE_ROUTE_DEBOUNCE_MS);
	}
	(0, vue_exports.watch)(() => route.path, beatSoon);
	(0, vue_exports.watch)(() => tabs.value.map((t) => t.label).join("|"), beatSoon);
}
function urlBase64ToUint8Array(base64) {
	const padded = (base64 + "=".repeat((4 - base64.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/");
	const raw = atob(padded);
	const out = new Uint8Array(new ArrayBuffer(raw.length));
	for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
	return out;
}
function sameKey(sub, publicKey) {
	const key = sub.options?.applicationServerKey;
	if (!key) return true;
	const a = new Uint8Array(key);
	const b = urlBase64ToUint8Array(publicKey);
	return a.length === b.length && a.every((v, i) => v === b[i]);
}
/**
* Fehler beim Einschalten mit dem Schritt, an dem es hing. Die Meldung ist für Mitglieder gedacht und erscheint
* sichtbar in der Karte (BUG-15: auf dem Handy blieb der Knopf grau, weil ein Schritt nie fertig wurde).
*/
var PushSetupError = class extends Error {
	step;
	constructor(step, message) {
		super(message);
		this.step = step;
		this.name = "PushSetupError";
	}
};
/** Promise mit Zeitlimit: Browser-Schritte wie serviceWorker.ready oder pushManager.subscribe können ewig hängen */
function within(p, ms, onTimeout) {
	let timer;
	const timeout = new Promise((_, reject) => {
		timer = setTimeout(() => reject(onTimeout()), ms);
	});
	return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}
function browserReason(e) {
	const err = e;
	return [err.name, err.message].filter(Boolean).join(": ") || String(e);
}
/**
* Registrierung mit aktivem Service Worker. Ist schon einer aktiv, wird nicht auf serviceWorker.ready gewartet;
* sonst höchstens `ms` lang (ready wird nie fertig, wenn der Worker nicht installiert werden konnte).
*/
async function registration(ms = 15e3) {
	let reg = await (void 0).serviceWorker.getRegistration("/");
	reg ??= await (void 0).serviceWorker.register("/sw.js", { scope: "/" });
	if (reg.active) return reg;
	if (!reg.installing && !reg.waiting) await reg.update().catch(() => {});
	return within((void 0).serviceWorker.ready, ms, () => new PushSetupError("worker", "Der Hintergrunddienst des Portals (Service Worker) startet nicht. Schließe die App bzw. den Tab ganz, öffne das Portal neu und versuche es noch einmal."));
}
async function sendToServer(sub) {
	const json = sub.toJSON();
	await $fetch$1("/api/push/subscribe", {
		method: "POST",
		body: {
			endpoint: json.endpoint,
			keys: json.keys
		}
	});
}
function usePwa() {
	const installPrompt = useState("pwa-install", () => null);
	/** Abo dieses Geräts, falls vorhanden */
	async function currentSubscription() {
		return null;
	}
	/**
	* Einschalten: Erlaubnis erfragen (muss direkt aus dem Tipp heraus passieren, sonst verweigern iOS und Android die
	* Abfrage), abonnieren, beim Server speichern. Jeder Schritt hat ein Zeitlimit und wirft PushSetupError mit einer
	* verständlichen Meldung, statt still zu hängen.
	*/
	async function enable(publicKey) {
		const permission = await within(Notification.requestPermission(), 9e4, () => new PushSetupError("permission", "Die Abfrage für Benachrichtigungen kam nicht zurück. Prüfe in den Geräte-Einstellungen, ob die App bzw. der Browser Mitteilungen senden darf, und versuche es dann noch einmal."));
		if (permission === "denied") return "denied";
		if (permission !== "granted") return "dismissed";
		const reg = await registration();
		let sub = await within(reg.pushManager.getSubscription(), 1e4, () => new PushSetupError("subscribe", "Der Browser antwortet nicht (Push-Abo lesen)."));
		if (sub && !sameKey(sub, publicKey)) {
			await sub.unsubscribe().catch(() => {});
			sub = null;
		}
		if (!sub) try {
			sub = await within(reg.pushManager.subscribe({
				userVisibleOnly: true,
				applicationServerKey: urlBase64ToUint8Array(publicKey)
			}), 3e4, () => new PushSetupError("subscribe", "Der Push-Dienst des Geräts antwortet nicht. Android braucht dafür die Google-Play-Dienste; prüfe auch Datensparmodus/Akku-Optimierung und versuche es noch einmal."));
		} catch (e) {
			if (e instanceof PushSetupError) throw e;
			throw new PushSetupError("subscribe", `Der Browser konnte kein Push-Abo anlegen (${browserReason(e)}).`);
		}
		try {
			await sendToServer(sub);
		} catch (e) {
			throw new PushSetupError("server", `Das Portal hat das Abo nicht gespeichert: ${apiError(e).message}`);
		}
		return "ok";
	}
	async function disable() {
		const sub = await currentSubscription();
		if (!sub) return;
		await $fetch$1("/api/push/unsubscribe", {
			method: "POST",
			body: { endpoint: sub.endpoint }
		}).catch(() => {});
		await sub.unsubscribe();
	}
	/**
	* Beim Öffnen des Portals (einmal je Sitzung): ein bestehendes Abo dem Server erneut melden. So bleibt es nach
	* einem Wechsel des Kontos auf dem Gerät, einem neuen Server-Schlüssel oder einem vom Dienst erneuerten Abo aktuell.
	*/
	async function sync() {
		return;
	}
	async function install() {
		const e = installPrompt.value;
		if (!e) return false;
		await e.prompt();
		const { outcome } = await e.userChoice;
		installPrompt.value = null;
		return outcome === "accepted";
	}
	return {
		installPrompt,
		currentSubscription,
		enable,
		disable,
		sync,
		install
	};
}
// app/components/eu/NavItem.vue?vue&type=script&setup=true&lang.ts
/** Navigationspunkt der Portal-Sidebar (NavItem im Design System): Kennziffer + Text, Abstand nur gap-3 (keine feste Spalte mehr, Wunsch thehairy 19.12.2026).
*  Aktiv: surface-300 und „▸“ vor der Kennziffer in Akzentfarbe; die Zielmarke (HUD-Ecken) zeichnet <PortalNav> als
*  eine gleitende Marke über den Punkten (BUG-33, Variante C2 „Gleiten“). Zu lange Namen enden mit „…“, der volle Name steht im Tooltip. */
var NavItem_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "NavItem",
	__ssrInlineRender: true,
	props: {
		to: {},
		no: {},
		noIcon: {},
		label: {},
		active: { type: Boolean },
		sub: { type: Boolean },
		section: { type: Boolean },
		count: {},
		tone: { default: "accent" }
	},
	setup(__props) {
		const TONE = {
			accent: "bg-accent text-on-accent",
			warn: "bg-warn text-bg",
			danger: "bg-danger-text text-bg"
		};
		return (_ctx, _push, _parent, _attrs) => {
			_push(ssrRenderNuxtLink(NuxtLink, (0, vue_exports.mergeProps)({
				to: __props.to,
				"aria-current": __props.active ? "page" : void 0,
				title: __props.label,
				class: ["relative flex items-center gap-3 rounded-[2px] bg-transparent px-3 text-left font-medium text-ink-muted no-underline hover:text-ink aria-[current=page]:bg-surface-300 aria-[current=page]:text-ink", __props.sub ? "ml-3.5 min-h-10 border-l border-dashed border-line pl-2.5 text-[13px] aria-[current=page]:border-l-transparent" : "min-h-11 text-[14px]"]
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([__props.active ? "-ml-[11px] text-accent-text" : __props.section ? "text-accent-text" : "text-ink-dim", "flex shrink-0 items-center font-mono text-[11px]"])}"${_scopeId}>`);
						if (__props.active) _push(`<span class="w-[11px] text-[9px] text-accent" aria-hidden="true"${_scopeId}>▸</span>`);
						else _push(`<!---->`);
						if (__props.noIcon) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: __props.noIcon }, null, _parent, _scopeId));
						else if (__props.no) _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)(__props.no)}<!--]-->`);
						else _push(`<!---->`);
						_push(`</span><span class="min-w-0 flex-1 truncate"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.label)}</span>`);
						if (__props.count) _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([TONE[__props.tone], "shrink-0 min-w-5 rounded-full px-1.5 text-center font-mono text-[10px] leading-4.5 font-medium"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", typeof __props.count === "number" ? `${__props.count} neu` : __props.count)} data-testid="nav-count"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(typeof __props.count === "number" && __props.count > 99 ? "99+" : __props.count)}</span>`);
						else _push(`<!---->`);
					} else return [
						(0, vue_exports.createVNode)("span", { class: ["flex shrink-0 items-center font-mono text-[11px]", __props.active ? "-ml-[11px] text-accent-text" : __props.section ? "text-accent-text" : "text-ink-dim"] }, [__props.active ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 0,
							class: "w-[11px] text-[9px] text-accent",
							"aria-hidden": "true"
						}, "▸")) : (0, vue_exports.createCommentVNode)("", true), __props.noIcon ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Glyph_default, {
							key: 1,
							name: __props.noIcon
						}, null, 8, ["name"])) : __props.no ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.no), 1)], 64)) : (0, vue_exports.createCommentVNode)("", true)], 2),
						(0, vue_exports.createVNode)("span", { class: "min-w-0 flex-1 truncate" }, (0, vue_exports.toDisplayString)(__props.label), 1),
						__props.count ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 0,
							class: ["shrink-0 min-w-5 rounded-full px-1.5 text-center font-mono text-[10px] leading-4.5 font-medium", TONE[__props.tone]],
							"aria-label": typeof __props.count === "number" ? `${__props.count} neu` : __props.count,
							"data-testid": "nav-count"
						}, (0, vue_exports.toDisplayString)(typeof __props.count === "number" && __props.count > 99 ? "99+" : __props.count), 11, ["aria-label"])) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/components/eu/NavItem.vue
var _sfc_setup$3 = NavItem_vue_vue_type_script_setup_true_lang_default.setup;
NavItem_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/eu/NavItem.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
var NavItem_default = Object.assign(NavItem_vue_vue_type_script_setup_true_lang_default, { __name: "EuNavItem" });
// app/components/PortalNav.vue?vue&type=script&setup=true&lang.ts
var TICKETS_TO = "/entwickler/tickets";
var PortalNav_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PortalNav",
	__ssrInlineRender: true,
	props: { me: {} },
	setup(__props) {
		const props = __props;
		const { logout } = useAuth();
		const route = useRoute();
		const member = (0, vue_exports.computed)(() => props.me.member);
		const isMember = (0, vue_exports.computed)(() => props.me.state === "member");
		const hasAccount = (0, vue_exports.computed)(() => props.me.state === "member" || props.me.state === "discharged");
		const dev = (0, vue_exports.computed)(() => route.path === "/entwickler" || route.path.startsWith("/entwickler/"));
		const { viewAs, end: endViewAs } = useViewAs();
		const items = (0, vue_exports.computed)(() => {
			if (dev.value) return viewAs.value ? DEV_NAV.filter((i) => i.to === "/entwickler/ansicht") : DEV_NAV;
			if (isMember.value && member.value) {
				const perms = member.value.permissions;
				const on = "features" in props.me ? props.me.features?.on ?? [] : [];
				const nav = "nav" in props.me ? props.me.nav : null;
				return visibleNav(arrangePortalNav(PORTAL_NAV, nav), (key) => perms.includes(key), member.value.isSuperuser, (key) => on.includes(key));
			}
			if (props.me.state === "discharged") return [];
			return [{
				no: "04",
				label: "Mein Profil",
				to: "/portal/freischaltung"
			}];
		});
		const groups = (0, vue_exports.computed)(() => groupNav(items.value));
		const openGroups = useState("portal-nav-open", () => []);
		function inGroup(to) {
			return route.path === to || route.path.startsWith(`${to}/`);
		}
		function isOpen(to) {
			return openGroups.value.includes(to);
		}
		(0, vue_exports.watch)(() => route.path, () => {
			for (const g of groups.value) if (g.children.length && inGroup(g.item.to) && !isOpen(g.item.to)) openGroups.value = [...openGroups.value, g.item.to];
		}, { immediate: true });
		const wishCount = useState("portal-wish-count", () => 0);
		async function loadWishCount() {
			if (!isMember.value || !member.value?.isSuperuser) return;
			try {
				wishCount.value = (await $fetch$1("/api/admin/wishes/count")).new;
			} catch {}
		}
		(0, vue_exports.watch)(() => route.path, () => void loadWishCount());
		const { data: devStatus, refresh: refreshDevStatus } = useDevStatus();
		(0, vue_exports.watch)(() => route.path, () => {
			if (dev.value) refreshDevStatus();
		});
		function devCount(to) {
			if (to === TICKETS_TO) return wishCount.value ? {
				count: wishCount.value,
				tone: "accent"
			} : null;
			const j = devStatus.value?.jobs;
			if (to === "/entwickler/jobs") return j?.failing ? {
				count: j.failing,
				tone: "danger"
			} : j?.tick === "late" ? {
				count: "!",
				tone: "danger"
			} : null;
			if (to === "/entwickler/fehler") {
				const open = devStatus.value?.errors?.open ?? 0;
				return open ? {
					count: open,
					tone: "danger"
				} : null;
			}
			const db = devStatus.value?.db;
			if (to === "/entwickler/datenbank" && db) {
				if (!db.migrationsOk) return {
					count: "!",
					tone: "danger"
				};
				if (db.share !== null && db.share >= .8) return {
					count: "!",
					tone: "warn"
				};
				return null;
			}
			const d = devStatus.value?.deploy;
			if (!d || to !== "/entwickler/deploy") return null;
			if (d.scene === "stuck" || d.scene === "failed") return {
				count: "!",
				tone: "danger"
			};
			if ((d.scene === "waiting" || d.scene === "pr") && d.waiting) return {
				count: d.waiting,
				tone: "warn"
			};
			return null;
		}
		function countOf(to) {
			return dev.value ? devCount(to)?.count ?? 0 : 0;
		}
		function toneOf(to) {
			return dev.value ? devCount(to)?.tone ?? "accent" : "accent";
		}
		function inSection(to) {
			const list = items.value;
			const i = list.findIndex((x) => x.to === to && !x.sub);
			if (i < 0 || isActive(to)) return false;
			for (let j = i + 1; j < list.length && list[j].sub; j++) if (isActive(list[j].to)) return true;
			return false;
		}
		const navEl = (0, vue_exports.ref)();
		const mark = (0, vue_exports.ref)();
		function aim(el, hover, instant = false) {
			const nav = navEl.value;
			const m = mark.value;
			if (!nav || !m) return;
			if (!el || !el.offsetParent) {
				m.classList.remove("is-on");
				return;
			}
			const nr = nav.getBoundingClientRect();
			const r = el.getBoundingClientRect();
			if (instant || !m.classList.contains("is-on")) m.classList.add("no-anim");
			m.style.transform = `translate(${r.left - nr.left}px, ${r.top - nr.top}px)`;
			m.style.width = `${r.width}px`;
			m.style.height = `${r.height}px`;
			m.classList.toggle("is-hover", hover);
			m.classList.add("is-on");
			if (m.classList.contains("no-anim")) {
				m.offsetWidth;
				m.classList.remove("no-anim");
			}
		}
		function aimActive(instant = false) {
			aim(navEl.value?.querySelector("a[aria-current=\"page\"]"), false, instant);
		}
		(0, vue_exports.watch)([
			() => route.path,
			openGroups,
			items
		], () => (0, vue_exports.nextTick)(() => aimActive()), { deep: true });
		const name = (0, vue_exports.computed)(() => member.value?.callsign ?? props.me.discord.name);
		const locked = (0, vue_exports.computed)(() => props.me.state === "discharged");
		function isActive(to) {
			if (to === "/portal" || to === "/entwickler") return route.path.replace(/\/+$/, "") === to;
			if (to === "/portal/admin") return route.path.replace(/\/+$/, "") === "/portal/admin";
			if (to.startsWith("/portal/admin/")) {
				const seg = route.path.split("/")[3] ?? "";
				return to === `/portal/admin/${adminGroupOf(seg) ?? seg}`;
			}
			if (to === "/portal/changelog") return route.path.replace(/\/+$/, "") === "/portal/changelog";
			return route.path.startsWith(to);
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<!--[-->`);
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "flex items-center gap-3 no-underline text-ink max-[899px]:hidden",
				to: (0, vue_exports.unref)(dev) ? "/entwickler" : (0, vue_exports.unref)(isMember) ? "/portal" : "/"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<img class="block w-11 h-11"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default)} alt="EUDEF-Emblem" width="44" height="44" data-v-55d95dcb${_scopeId}><span class="flex flex-col leading-[1.1]" data-v-55d95dcb${_scopeId}><span class="font-display font-bold text-[22px] tracking-[0.08em]" data-v-55d95dcb${_scopeId}>EUDEF</span><span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(dev) ? "text-warn-text" : "text-ink-muted", "font-mono text-[11px] tracking-[0.08em]"])}" data-testid="portal-subtitle" data-v-55d95dcb${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(dev) ? "ENTWICKLERPORTAL" : "EINSATZPORTAL")}</span></span>`);
					else return [(0, vue_exports.createVNode)("img", {
						class: "block w-11 h-11",
						src: _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default,
						alt: "EUDEF-Emblem",
						width: "44",
						height: "44"
					}), (0, vue_exports.createVNode)("span", { class: "flex flex-col leading-[1.1]" }, [(0, vue_exports.createVNode)("span", { class: "font-display font-bold text-[22px] tracking-[0.08em]" }, "EUDEF"), (0, vue_exports.createVNode)("span", {
						class: ["font-mono text-[11px] tracking-[0.08em]", (0, vue_exports.unref)(dev) ? "text-warn-text" : "text-ink-muted"],
						"data-testid": "portal-subtitle"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(dev) ? "ENTWICKLERPORTAL" : "EINSATZPORTAL"), 3)])];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(items).length) {
				_push(`<nav${(0, server_renderer_exports.ssrRenderAttr)("aria-label", (0, vue_exports.unref)(dev) ? "Entwicklerportal-Navigation" : "Portal-Navigation")} class="relative flex flex-col gap-0.5" data-v-55d95dcb><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(groups), (group) => {
					_push(`<!--[-->`);
					if (!group.children.length) _push((0, server_renderer_exports.ssrRenderComponent)(NavItem_default, {
						to: group.item.to,
						no: group.item.no,
						label: group.item.label,
						sub: group.item.sub,
						active: isActive(group.item.to),
						section: inSection(group.item.to),
						count: countOf(group.item.to),
						tone: toneOf(group.item.to)
					}, null, _parent));
					else {
						_push(`<!--[--><div class="flex items-center gap-1" data-v-55d95dcb>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(NavItem_default, {
							class: "flex-1",
							to: group.item.to,
							no: group.item.no,
							label: group.item.label,
							active: isActive(group.item.to),
							section: group.children.some((c) => isActive(c.to)),
							count: isOpen(group.item.to) ? 0 : countOf(group.item.to)
						}, null, _parent));
						_push(`<button type="button" class="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-md border border-transparent bg-transparent text-ink-muted hover:border-line hover:bg-surface-200 hover:text-ink"${(0, server_renderer_exports.ssrRenderAttr)("aria-expanded", isOpen(group.item.to))}${(0, server_renderer_exports.ssrRenderAttr)("aria-controls", `nav-group-${group.item.no}`)}${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${group.item.label}: Unterpunkte ${isOpen(group.item.to) ? "einklappen" : "ausklappen"}`)}${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `nav-toggle-${group.item.no}`)} data-v-55d95dcb><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${(0, server_renderer_exports.ssrRenderClass)([isOpen(group.item.to) ? "rotate-180" : "", "transition-transform duration-150"])}" data-v-55d95dcb><path d="M6 9l6 6 6-6" data-v-55d95dcb></path></svg></button></div><div${(0, server_renderer_exports.ssrRenderAttr)("id", `nav-group-${group.item.no}`)} class="flex flex-col gap-0.5" style="${(0, server_renderer_exports.ssrRenderStyle)(isOpen(group.item.to) ? null : { display: "none" })}" data-v-55d95dcb><!--[-->`);
						ssrRenderList(group.children, (item) => {
							_push((0, server_renderer_exports.ssrRenderComponent)(NavItem_default, {
								key: item.to,
								to: item.to,
								no: item.no,
								label: item.label,
								sub: item.sub,
								active: isActive(item.to),
								count: countOf(item.to)
							}, null, _parent));
						});
						_push(`<!--]--></div><!--]-->`);
					}
					_push(`<!--]-->`);
				});
				_push(`<!--]-->`);
				if ((0, vue_exports.unref)(dev)) {
					_push(`<!--[--><div class="mx-1 my-2.5 h-px bg-line" data-v-55d95dcb></div>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(NavItem_default, {
						to: "/portal",
						"no-icon": "arrow-left",
						label: "Zum Einsatzportal",
						"data-testid": "dev-back"
					}, null, _parent));
					_push(`<!--]-->`);
				} else _push(`<!---->`);
				_push(`<div class="eu-nav-mark" aria-hidden="true" data-testid="nav-mark" data-v-55d95dcb></div></nav>`);
			} else _push(`<!---->`);
			_push(`<div class="flex flex-col gap-3 mt-auto" data-v-55d95dcb>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
				as: "div",
				class: ["p-3.5", (0, vue_exports.unref)(viewAs) ? "border-[1.5px] border-dashed border-warn" : ""],
				"data-testid": "logged-in-as"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, {
							as: "p",
							class: ["m-0", (0, vue_exports.unref)(viewAs) ? "text-warn-text" : ""]
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(viewAs) ? "ANSICHT ALS" : "EINGELOGGT ALS")}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(viewAs) ? "ANSICHT ALS" : "EINGELOGGT ALS"), 1)];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<p class="mx-0 mt-1.5 mb-0 font-display font-bold text-[22px] leading-[1.1]" data-v-55d95dcb${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(name))}</p>`);
						if ((0, vue_exports.unref)(isMember) && (0, vue_exports.unref)(member)) _push(`<!--[--><p class="text-ink-muted text-[13px] mx-0 mt-0.5 mb-0" data-v-55d95dcb${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)([(0, vue_exports.unref)(member).rank, (0, vue_exports.unref)(member).posts[0]].filter(Boolean).join(" · "))}</p><p class="text-ink-muted text-[13px] mx-0 mt-0.5 mb-0" data-v-55d95dcb${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(member).orgUnit ?? "Ohne Zuordnung")}</p><!--]-->`);
						else if (!(0, vue_exports.unref)(locked)) _push(`<p class="text-ink-muted text-[13px] mx-0 mt-0.5 mb-0" data-v-55d95dcb${_scopeId}> Nicht freigeschaltet </p>`);
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(locked)) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							variant: "danger",
							class: "mt-2 border-danger bg-transparent"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` ZUGANG GESPERRT `);
								else return [(0, vue_exports.createTextVNode)(" ZUGANG GESPERRT ")];
							}),
							_: 1
						}, _parent, _scopeId));
						else _push(`<!---->`);
						_push(`<div data-v-55d95dcb${_scopeId}>`);
						if ((0, vue_exports.unref)(hasAccount)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							to: "/portal/konto",
							size: "s",
							class: "mr-1.5 mt-3 border-line-strong"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-v-55d95dcb${_scopeId}><circle cx="12" cy="8" r="4" data-v-55d95dcb${_scopeId}></circle><path d="M4 21c0-4 4-6 8-6s8 2 8 6" data-v-55d95dcb${_scopeId}></path></svg>Konto &amp; Datenschutz `);
								else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
									width: "16",
									height: "16",
									viewBox: "0 0 24 24",
									fill: "none",
									stroke: "currentColor",
									"stroke-width": "2",
									"stroke-linecap": "round",
									"stroke-linejoin": "round",
									"aria-hidden": "true"
								}, [(0, vue_exports.createVNode)("circle", {
									cx: "12",
									cy: "8",
									r: "4"
								}), (0, vue_exports.createVNode)("path", { d: "M4 21c0-4 4-6 8-6s8 2 8 6" })])), (0, vue_exports.createTextVNode)("Konto & Datenschutz ")];
							}),
							_: 1
						}, _parent, _scopeId));
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(viewAs)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							class: "mt-3 border-warn text-warn-text",
							"data-testid": "view-as-end-side",
							onClick: ($event) => (0, vue_exports.unref)(endViewAs)()
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Ansicht beenden `);
								else return [(0, vue_exports.createTextVNode)(" Ansicht beenden ")];
							}),
							_: 1
						}, _parent, _scopeId));
						else _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							class: "mt-3 border-line-strong",
							onClick: (0, vue_exports.unref)(logout)
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-v-55d95dcb${_scopeId}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" data-v-55d95dcb${_scopeId}></path><path d="M16 17l5-5-5-5" data-v-55d95dcb${_scopeId}></path><path d="M21 12H9" data-v-55d95dcb${_scopeId}></path></svg>Abmelden `);
								else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
									width: "16",
									height: "16",
									viewBox: "0 0 24 24",
									fill: "none",
									stroke: "currentColor",
									"stroke-width": "2",
									"stroke-linecap": "round",
									"stroke-linejoin": "round",
									"aria-hidden": "true"
								}, [
									(0, vue_exports.createVNode)("path", { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" }),
									(0, vue_exports.createVNode)("path", { d: "M16 17l5-5-5-5" }),
									(0, vue_exports.createVNode)("path", { d: "M21 12H9" })
								])), (0, vue_exports.createTextVNode)("Abmelden ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</div>`);
						if ((0, vue_exports.unref)(viewAs)) _push(`<p class="mx-0 mt-2.5 mb-0 border-l-2 border-warn pl-2 text-[12px] leading-[1.45] text-ink-muted" data-v-55d95dcb${_scopeId}> Du bist <b class="text-ink" data-v-55d95dcb${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(viewAs).viewer)}</b>. Nichts wird gespeichert, nichts als gelesen markiert. </p>`);
						else if ((0, vue_exports.unref)(dev)) _push(`<p class="mx-0 mt-2.5 mb-0 border-l-2 border-warn pl-2 text-[12px] leading-[1.45] text-ink-muted" data-v-55d95dcb${_scopeId}> Nur Superuser. Alles hier wirkt auf das <b class="text-ink" data-v-55d95dcb${_scopeId}>Live-Portal</b>. </p>`);
						else _push(`<!---->`);
					} else return [
						(0, vue_exports.createVNode)(Label_default, {
							as: "p",
							class: ["m-0", (0, vue_exports.unref)(viewAs) ? "text-warn-text" : ""]
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(viewAs) ? "ANSICHT ALS" : "EINGELOGGT ALS"), 1)]),
							_: 1
						}, 8, ["class"]),
						(0, vue_exports.createVNode)("p", { class: "mx-0 mt-1.5 mb-0 font-display font-bold text-[22px] leading-[1.1]" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(name)), 1),
						(0, vue_exports.unref)(isMember) && (0, vue_exports.unref)(member) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("p", { class: "text-ink-muted text-[13px] mx-0 mt-0.5 mb-0" }, (0, vue_exports.toDisplayString)([(0, vue_exports.unref)(member).rank, (0, vue_exports.unref)(member).posts[0]].filter(Boolean).join(" · ")), 1), (0, vue_exports.createVNode)("p", { class: "text-ink-muted text-[13px] mx-0 mt-0.5 mb-0" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(member).orgUnit ?? "Ohne Zuordnung"), 1)], 64)) : !(0, vue_exports.unref)(locked) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 1,
							class: "text-ink-muted text-[13px] mx-0 mt-0.5 mb-0"
						}, " Nicht freigeschaltet ")) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(locked) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
							key: 2,
							variant: "danger",
							class: "mt-2 border-danger bg-transparent"
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" ZUGANG GESPERRT ")]),
							_: 1
						})) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)("div", null, [(0, vue_exports.unref)(hasAccount) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
							key: 0,
							to: "/portal/konto",
							size: "s",
							class: "mr-1.5 mt-3 border-line-strong"
						}, {
							default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
								width: "16",
								height: "16",
								viewBox: "0 0 24 24",
								fill: "none",
								stroke: "currentColor",
								"stroke-width": "2",
								"stroke-linecap": "round",
								"stroke-linejoin": "round",
								"aria-hidden": "true"
							}, [(0, vue_exports.createVNode)("circle", {
								cx: "12",
								cy: "8",
								r: "4"
							}), (0, vue_exports.createVNode)("path", { d: "M4 21c0-4 4-6 8-6s8 2 8 6" })])), (0, vue_exports.createTextVNode)("Konto & Datenschutz ")]),
							_: 1
						})) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.unref)(viewAs) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
							key: 1,
							size: "s",
							class: "mt-3 border-warn text-warn-text",
							"data-testid": "view-as-end-side",
							onClick: ($event) => (0, vue_exports.unref)(endViewAs)()
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Ansicht beenden ")]),
							_: 1
						}, 8, ["onClick"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
							key: 2,
							size: "s",
							class: "mt-3 border-line-strong",
							onClick: (0, vue_exports.unref)(logout)
						}, {
							default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
								width: "16",
								height: "16",
								viewBox: "0 0 24 24",
								fill: "none",
								stroke: "currentColor",
								"stroke-width": "2",
								"stroke-linecap": "round",
								"stroke-linejoin": "round",
								"aria-hidden": "true"
							}, [
								(0, vue_exports.createVNode)("path", { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" }),
								(0, vue_exports.createVNode)("path", { d: "M16 17l5-5-5-5" }),
								(0, vue_exports.createVNode)("path", { d: "M21 12H9" })
							])), (0, vue_exports.createTextVNode)("Abmelden ")]),
							_: 1
						}, 8, ["onClick"]))]),
						(0, vue_exports.unref)(viewAs) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 3,
							class: "mx-0 mt-2.5 mb-0 border-l-2 border-warn pl-2 text-[12px] leading-[1.45] text-ink-muted"
						}, [
							(0, vue_exports.createTextVNode)(" Du bist "),
							(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(viewAs).viewer), 1),
							(0, vue_exports.createTextVNode)(". Nichts wird gespeichert, nichts als gelesen markiert. ")
						])) : (0, vue_exports.unref)(dev) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 4,
							class: "mx-0 mt-2.5 mb-0 border-l-2 border-warn pl-2 text-[12px] leading-[1.45] text-ink-muted"
						}, [
							(0, vue_exports.createTextVNode)(" Nur Superuser. Alles hier wirkt auf das "),
							(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Live-Portal"),
							(0, vue_exports.createTextVNode)(". ")
						])) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 1
			}, _parent));
			if (!(0, vue_exports.unref)(dev)) _push(ssrRenderNuxtLink(NuxtLink, {
				class: "text-[13px] no-underline py-2 px-0.5",
				to: "/"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-left" }, null, _parent, _scopeId));
						_push(` Zur öffentlichen Seite `);
					} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "arrow-left" }), (0, vue_exports.createTextVNode)(" Zur öffentlichen Seite ")];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push(`</div><!--]-->`);
		};
	}
});
// app/components/PortalNav.vue
var _sfc_setup$2 = PortalNav_vue_vue_type_script_setup_true_lang_default.setup;
PortalNav_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/PortalNav.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var PortalNav_default = /*#__PURE__*/ Object.assign(_plugin_vue_export_helper_default(PortalNav_vue_vue_type_script_setup_true_lang_default, [["__scopeId", "data-v-55d95dcb"]]), { __name: "PortalNav" });
// app/components/NotificationAckGate.vue?vue&type=script&setup=true&lang.ts
var NotificationAckGate_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "NotificationAckGate",
	__ssrInlineRender: true,
	setup(__props) {
		const { me } = useAuth();
		const { data, acknowledge } = useNotifications();
		const toast = useToast();
		const busy = (0, vue_exports.ref)(false);
		const { viewAs } = useViewAs();
		const hidden = (0, vue_exports.ref)([]);
		const current = (0, vue_exports.computed)(() => me.value?.state === "member" ? data.value.pending.find((n) => !hidden.value.includes(n.id)) ?? null : null);
		const button = (0, vue_exports.ref)(null);
		(0, vue_exports.watch)(current, async (n) => {
			if (!n) return;
			await (0, vue_exports.nextTick)();
			button.value?.$el?.focus?.();
		});
		async function confirm() {
			if (!current.value) return;
			busy.value = true;
			try {
				await acknowledge(current.value.id);
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				busy.value = false;
			}
		}
		return (_ctx, _push, _parent, _attrs) => {
			if ((0, vue_exports.unref)(current)) {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
					class: "fixed inset-0 z-[100] flex items-center justify-center bg-bg-deep/85 p-4",
					"data-testid": "notification-ack-gate"
				}, _attrs))}>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
					role: "alertdialog",
					"aria-modal": "true",
					"aria-labelledby": `ack-title-${(0, vue_exports.unref)(current).id}`,
					class: "flex max-h-[90vh] w-full max-w-[640px] flex-col border-accent bg-surface-100"
				}, {
					head: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(NOTIFICATION_KIND_LABEL)[(0, vue_exports.unref)(current).kind].toUpperCase())} · BITTE BESTÄTIGEN`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(NOTIFICATION_KIND_LABEL)[(0, vue_exports.unref)(current).kind].toUpperCase()) + " · BITTE BESTÄTIGEN", 1)];
							}),
							_: 1
						}, _parent, _scopeId));
						else return [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(NOTIFICATION_KIND_LABEL)[(0, vue_exports.unref)(current).kind].toUpperCase()) + " · BITTE BESTÄTIGEN", 1)]),
							_: 1
						})];
					}),
					aside: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							if ((0, vue_exports.unref)(data).pending.length > 1) _push(`<span class="font-mono text-[11px] text-ink-dim"${_scopeId}>1 von ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).pending.length)}</span>`);
							else _push(`<!---->`);
						} else return [(0, vue_exports.unref)(data).pending.length > 1 ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 0,
							class: "font-mono text-[11px] text-ink-dim"
						}, "1 von " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).pending.length), 1)) : (0, vue_exports.createCommentVNode)("", true)];
					}),
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(`<div class="flex flex-col gap-3 overflow-y-auto px-5 py-4"${_scopeId}><h2${(0, server_renderer_exports.ssrRenderAttr)("id", `ack-title-${(0, vue_exports.unref)(current).id}`)} class="m-0 font-display text-[24px] leading-[1.15] font-bold uppercase"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(current).title)}</h2><p class="m-0 font-mono text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(current).createdAt))}`);
							if ((0, vue_exports.unref)(current).by) _push(`<!--[--> · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(current).by)}<!--]-->`);
							else _push(`<!---->`);
							_push(`</p><p class="m-0 text-[15px] leading-normal whitespace-pre-line text-ink-soft"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(current).body)}</p></div><div class="flex flex-wrap items-center justify-end gap-2.5 border-t border-line px-5 py-3.5"${_scopeId}>`);
							if ((0, vue_exports.unref)(viewAs)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								"data-testid": "notification-ack-skip",
								onClick: ($event) => hidden.value = [...(0, vue_exports.unref)(hidden), (0, vue_exports.unref)(current).id]
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Ausblenden (nur in der Ansicht) `);
									else return [(0, vue_exports.createTextVNode)(" Ausblenden (nur in der Ansicht) ")];
								}),
								_: 1
							}, _parent, _scopeId));
							else _push(`<!---->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								ref_key: "button",
								ref: button,
								variant: "primary",
								disabled: (0, vue_exports.unref)(busy),
								"data-testid": "notification-ack",
								onClick: confirm
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Gelesen und bestätigt `);
									else return [(0, vue_exports.createTextVNode)(" Gelesen und bestätigt ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div>`);
						} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 overflow-y-auto px-5 py-4" }, [
							(0, vue_exports.createVNode)("h2", {
								id: `ack-title-${(0, vue_exports.unref)(current).id}`,
								class: "m-0 font-display text-[24px] leading-[1.15] font-bold uppercase"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(current).title), 9, ["id"]),
							(0, vue_exports.createVNode)("p", { class: "m-0 font-mono text-[11px] text-ink-dim" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(current).createdAt)), 1), (0, vue_exports.unref)(current).by ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(current).by), 1)], 64)) : (0, vue_exports.createCommentVNode)("", true)]),
							(0, vue_exports.createVNode)("p", { class: "m-0 text-[15px] leading-normal whitespace-pre-line text-ink-soft" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(current).body), 1)
						]), (0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center justify-end gap-2.5 border-t border-line px-5 py-3.5" }, [(0, vue_exports.unref)(viewAs) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
							key: 0,
							"data-testid": "notification-ack-skip",
							onClick: ($event) => hidden.value = [...(0, vue_exports.unref)(hidden), (0, vue_exports.unref)(current).id]
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Ausblenden (nur in der Ansicht) ")]),
							_: 1
						}, 8, ["onClick"])) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.createVNode)(Button_default, {
							ref_key: "button",
							ref: button,
							variant: "primary",
							disabled: (0, vue_exports.unref)(busy),
							"data-testid": "notification-ack",
							onClick: confirm
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Gelesen und bestätigt ")]),
							_: 1
						}, 8, ["disabled"])])];
					}),
					_: 1
				}, _parent));
				_push(`</div>`);
			} else _push(`<!---->`);
		};
	}
});
// app/components/NotificationAckGate.vue
var _sfc_setup$1 = NotificationAckGate_vue_vue_type_script_setup_true_lang_default.setup;
NotificationAckGate_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/NotificationAckGate.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var NotificationAckGate_default = Object.assign(NotificationAckGate_vue_vue_type_script_setup_true_lang_default, { __name: "NotificationAckGate" });
// app/layouts/portal.vue?vue&type=script&setup=true&lang.ts
var portal_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "portal",
	__ssrInlineRender: true,
	setup(__props) {
		const { me } = useAuth();
		usePresenceHeartbeat();
		usePwa();
		const router = useRouter();
		const menuOpen = (0, vue_exports.ref)(false);
		const isMember = (0, vue_exports.computed)(() => me.value?.state === "member");
		const ticketCount = useState("portal-wish-count", () => 0);
		const { data: statusData } = useNuxtData("status-summary");
		const menuAlert = (0, vue_exports.computed)(() => {
			if (!isMember.value) return "";
			const parts = [];
			if (ticketCount.value > 0) parts.push(`${ticketCount.value} neue Tickets`);
			const d = statusData.value;
			if (d?.services?.length) {
				const st = headerStatus({
					services: d.services,
					notices: d.notices,
					planned: d.planned ?? []
				}, /* @__PURE__ */ new Date());
				if (st && [
					"down",
					"slow",
					"maint"
				].includes(st.state)) parts.push(st.sentence);
			}
			return parts.join(" · ");
		});
		const dev = (0, vue_exports.computed)(() => /^\/entwickler(?:\/|$)/.test(router.currentRoute.value.path));
		(0, vue_exports.watch)(() => router.currentRoute.value.fullPath, () => {
			menuOpen.value = false;
		});
		(0, vue_exports.watch)(menuOpen, (open) => {});
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: ["text-ink text-[15px] flex flex-wrap max-[899px]:content-start min-h-[100vh] bg-bg font-sans leading-[1.5]", (0, vue_exports.unref)(dev) ? "shadow-[inset_0_3px_0_var(--warn)]" : ""],
				"data-portal": (0, vue_exports.unref)(dev) ? "entwickler" : "einsatz"
			}, _attrs))}><div class="sticky top-0 z-40 w-full min-[900px]:hidden" data-testid="mobile-head"><div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(dev) ? "shadow-[inset_0_3px_0_var(--warn)]" : "", "flex h-15 w-full items-center gap-2.5 border-b border-line bg-surface-100 px-3 box-border"])}" data-testid="mobile-bar">`);
			_push(ssrRenderNuxtLink(NuxtLink, {
				class: "flex shrink-0 items-center no-underline text-ink",
				to: (0, vue_exports.unref)(dev) ? "/entwickler" : (0, vue_exports.unref)(isMember) ? "/portal" : "/",
				"aria-label": (0, vue_exports.unref)(dev) ? "EUDEF Entwicklerportal" : "EUDEF Einsatzportal"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<img class="block w-8 h-8"${(0, server_renderer_exports.ssrRenderAttr)("src", _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default)} alt="EUDEF-Emblem" width="32" height="32"${_scopeId}>`);
					else return [(0, vue_exports.createVNode)("img", {
						class: "block w-8 h-8",
						src: _virtual_public__2Fimg_2Flogo_2Feudef_emblem_hd_default,
						alt: "EUDEF-Emblem",
						width: "32",
						height: "32"
					})];
				}),
				_: 1
			}, _parent));
			_push(`<div id="mobile-title" class="flex min-w-0 flex-1 flex-col"></div><div id="mobile-actions" class="flex shrink-0 items-center gap-2"></div>`);
			if ((0, vue_exports.unref)(me) && (0, vue_exports.unref)(me).state !== "anonymous") {
				_push(`<button type="button" class="relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line-control bg-bg text-ink hover:border-accent"${(0, server_renderer_exports.ssrRenderAttr)("aria-expanded", (0, vue_exports.unref)(menuOpen))} aria-controls="portal-side"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", (0, vue_exports.unref)(menuOpen) ? "Menü schließen" : (0, vue_exports.unref)(menuAlert) ? `Menü öffnen (${(0, vue_exports.unref)(menuAlert)})` : "Menü öffnen")} data-testid="menu-toggle"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">`);
				if ((0, vue_exports.unref)(menuOpen)) _push(`<path d="M18 6 6 18M6 6l12 12"></path>`);
				else _push(`<path d="M4 7h16M4 12h16M4 17h16"></path>`);
				_push(`</svg>`);
				if ((0, vue_exports.unref)(menuAlert) && !(0, vue_exports.unref)(menuOpen)) _push(`<span class="absolute -top-1 -right-1 size-3 rounded-full border-2 border-surface-100 bg-accent" aria-hidden="true" data-testid="menu-alert"></span>`);
				else _push(`<!---->`);
				_push(`</button>`);
			} else _push(`<!---->`);
			_push(`</div><div id="mobile-strip"></div></div>`);
			if ((0, vue_exports.unref)(menuOpen)) _push(`<div class="fixed inset-x-0 top-15 bottom-0 z-[45] bg-[rgba(11,13,16,0.72)] min-[900px]:hidden" aria-hidden="true" data-testid="menu-backdrop"></div>`);
			else _push(`<!---->`);
			_push(`<aside id="portal-side" class="${(0, server_renderer_exports.ssrRenderClass)([[(0, vue_exports.unref)(menuOpen) ? "" : "max-[899px]:-translate-x-full max-[899px]:invisible", (0, vue_exports.unref)(dev) ? "min-[900px]:shadow-[inset_0_3px_0_var(--warn)]" : ""], "eu-side flex-[1_1_264px] box-border bg-surface-100 border-r border-r-line py-5.5 px-4.5 flex flex-col gap-6 max-[899px]:fixed max-[899px]:top-15 max-[899px]:bottom-0 max-[899px]:left-0 max-[899px]:z-50 max-[899px]:w-[min(320px,86vw)] max-[899px]:overflow-y-auto max-[899px]:overscroll-contain max-[899px]:transition-[translate,visibility] max-[899px]:duration-200 max-[899px]:ease-out"])}" data-testid="portal-side">`);
			if ((0, vue_exports.unref)(isMember)) {
				_push(`<section class="min-[900px]:hidden" aria-label="Schnellzugriff" data-testid="mobile-quick">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, {
					as: "p",
					class: "m-0 mb-2"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` SCHNELLZUGRIFF `);
						else return [(0, vue_exports.createTextVNode)(" SCHNELLZUGRIFF ")];
					}),
					_: 1
				}, _parent));
				_push(`<div id="mobile-quick" class="grid grid-cols-2 gap-2"></div></section>`);
			} else _push(`<!---->`);
			if ((0, vue_exports.unref)(me) && (0, vue_exports.unref)(me).state !== "anonymous") _push((0, server_renderer_exports.ssrRenderComponent)(PortalNav_default, { me: (0, vue_exports.unref)(me) }, null, _parent));
			else _push(`<!---->`);
			_push(`</aside><main class="flex flex-[999_1_560px] min-w-0 flex-col">`);
			(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent);
			_push(`</main>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(NotificationAckGate_default, null, null, _parent));
			_push(`</div>`);
		};
	}
});
// app/layouts/portal.vue
var _sfc_setup = portal_vue_vue_type_script_setup_true_lang_default.setup;
portal_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("layouts/portal.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var portal_default = portal_vue_vue_type_script_setup_true_lang_default;

export { portal_default as default };
//# sourceMappingURL=portal-Y2fNsdlk.mjs.map

import { v as vue_exports, g as useAuth, a as useRoute, h as adminGroupOf, i as useState, A as ADMIN_GROUPS, s as server_renderer_exports, N as NuxtLink, j as headerStatus, k as formatCredits, B as Button_default, f as ssrRenderList, C as Chip_default, l as adminAreas } from '../virtual/entry.mjs';
import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-NO8QLTlM.mjs';
import { L as Label_default, u as useFetch, G as Glyph_default, a as useLazyFetch } from './Glyph-BlTatmFn.mjs';
import { f as fmtWhen } from './format-D9GGgBv1.mjs';
import { u as useDevStatus, d as devDeployChip, a as useNotifications, N as NOTIFICATION_KIND_LABEL } from './useNotifications-CSfZ-Y-9.mjs';

// app/composables/useNextMission.ts
function useNextMission(opts = {}) {
	const { me } = useAuth();
	const member = me.value?.state === "member";
	const { data, refresh: load, status } = useFetch("/api/missions", {
		key: "portal-missions",
		immediate: member,
		dedupe: "defer",
		default: () => ({
			upcoming: [],
			waiting: [],
			past: [],
			pastTotal: 0,
			canCreate: false
		})
	}, "$8BbEdxZ9GB");
	const now = useState("countdown-now", () => null);
	const refresh = () => member ? load() : Promise.resolve();
	if (opts.live && member) ;
	if (opts.poll) opts.poll;
	const upcoming = (0, vue_exports.computed)(() => (data.value?.upcoming ?? []).filter((m) => now.value === null || new Date(m.startsAt).getTime() > now.value));
	const next = (0, vue_exports.computed)(() => upcoming.value[0] ?? null);
	const pad = (n) => String(n).padStart(2, "0");
	const parts = (0, vue_exports.computed)(() => {
		if (!next.value || now.value === null) return null;
		const diff = Math.max(0, new Date(next.value.startsAt).getTime() - now.value);
		return {
			d: Math.floor(diff / 864e5),
			h: Math.floor(diff / 36e5) % 24,
			m: Math.floor(diff / 6e4) % 60,
			s: Math.floor(diff / 1e3) % 60
		};
	});
	return {
		upcoming,
		next,
		short: (0, vue_exports.computed)(() => parts.value ? `${parts.value.d}T ${pad(parts.value.h)}:${pad(parts.value.m)}:${pad(parts.value.s)}` : "–"),
		tiles: (0, vue_exports.computed)(() => {
			const p = parts.value;
			return [
				{
					v: p ? pad(p.d) : "--",
					l: "TAGE"
				},
				{
					v: p ? pad(p.h) : "--",
					l: "STD"
				},
				{
					v: p ? pad(p.m) : "--",
					l: "MIN"
				},
				{
					v: p ? pad(p.s) : "--",
					l: "SEK"
				}
			];
		}),
		refresh,
		all: (0, vue_exports.computed)(() => data.value?.upcoming ?? []),
		now
	};
}
// app/composables/useStatusSummary.ts
/**
* Kurzfassung des Serverstatus (Dashboard „Jetzt“, 05 Lexikon & Technik), einmal je Seite geladen und jede Minute
* aufgefrischt. Erst im Browser, damit die Seite nicht auf die Statusabfrage wartet.
*/
function useStatusSummary() {
	return useLazyFetch("/api/status/summary", {
		key: "status-summary",
		server: false,
		dedupe: "defer"
	}, "$wgE3YRVuzL");
}
// app/components/status/HeaderButton.vue?vue&type=script&setup=true&lang.ts
var HeaderButton_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "HeaderButton",
	__ssrInlineRender: true,
	props: { tile: { type: Boolean } },
	setup(__props) {
		/**
		* Statussymbol im Seitenkopf neben „Feedback“: führt zu 05.3 Serverstatus. Läuft alles, nur das Symbol; bei Ausfall,
		* Wartung, Langsamkeit oder einer Wartung in den nächsten 24 Stunden steht daneben ein Kurztext mit Punkt
		* (pulsierend, solange etwas nicht läuft). Unter 900 px fällt der Text weg, der Punkt rückt in die Ecke.
		* tile: Kachel im Schnellzugriff der Handy-Navigation, immer beschriftet („Serverstatus“ oder Kurztext).
		*/
		const props = __props;
		const { data } = useStatusSummary();
		const now = (0, vue_exports.ref)(/* @__PURE__ */ new Date());
		const status = (0, vue_exports.computed)(() => {
			const d = data.value;
			if (!d || !d.services.length) return null;
			return headerStatus({
				services: d.services,
				notices: d.notices,
				planned: d.planned ?? []
			}, now.value);
		});
		const pulse = (0, vue_exports.computed)(() => status.value?.state === "down" || status.value?.state === "slow" || status.value?.state === "maint");
		const dotColor = (0, vue_exports.computed)(() => ({
			down: "bg-danger",
			slow: "bg-warn",
			maint: "bg-accent",
			planned: "bg-accent"
		})[status.value?.state ?? ""] ?? "");
		return (_ctx, _push, _parent, _attrs) => {
			if ((0, vue_exports.unref)(status)) _push(ssrRenderNuxtLink(NuxtLink, (0, vue_exports.mergeProps)({
				to: "/portal/status",
				class: ["relative items-center gap-2 rounded-md border text-[13px] font-medium no-underline", [
					props.tile ? ["flex h-11 min-w-0 justify-start gap-2.5 px-3", (0, vue_exports.unref)(status).text ? "col-span-2" : ""] : "inline-flex h-10 min-w-10 justify-center",
					props.tile ? "" : (0, vue_exports.unref)(status).text ? "px-3" : "w-10",
					{
						"border-line-control bg-bg text-ink hover:border-accent hover:text-accent-text": (0, vue_exports.unref)(status).state !== "down" && (0, vue_exports.unref)(status).state !== "slow" && (0, vue_exports.unref)(status).state !== "maint",
						"border-danger bg-danger-soft text-danger-text": (0, vue_exports.unref)(status).state === "down",
						"border-warn bg-warn-soft text-warn-text": (0, vue_exports.unref)(status).state === "slow",
						"border-accent bg-accent-soft text-accent-text": (0, vue_exports.unref)(status).state === "maint"
					}
				]],
				title: `${(0, vue_exports.unref)(status).sentence} Klick: zur Statusseite.`,
				"aria-label": `Serverstatus: ${(0, vue_exports.unref)(status).sentence}`,
				"data-state": (0, vue_exports.unref)(status).state,
				"data-testid": "status-header"
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><path d="M22 12h-4l-3 9L9 3l-3 9H2"${_scopeId}></path></svg>`);
						if ((0, vue_exports.unref)(status).text) {
							_push(`<!--[--><span class="${(0, server_renderer_exports.ssrRenderClass)([{ "order-last ml-auto": props.tile }, "relative flex size-2 shrink-0"])}" aria-hidden="true"${_scopeId}>`);
							if ((0, vue_exports.unref)(pulse)) _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(dotColor), "absolute inline-flex size-full rounded-full opacity-75 motion-safe:animate-ping"])}"${_scopeId}></span>`);
							else _push(`<!---->`);
							_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(dotColor), "relative inline-flex size-2 rounded-full"])}"${_scopeId}></span></span><span class="${(0, server_renderer_exports.ssrRenderClass)([{ truncate: props.tile }, "whitespace-nowrap"])}" data-testid="status-header-text"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(status).text)}</span><!--]-->`);
						} else if (props.tile) _push(`<span class="truncate"${_scopeId}>Serverstatus</span>`);
						else _push(`<!---->`);
					} else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
						width: "18",
						height: "18",
						viewBox: "0 0 24 24",
						fill: "none",
						stroke: "currentColor",
						"stroke-width": "2",
						"stroke-linecap": "round",
						"stroke-linejoin": "round",
						"aria-hidden": "true"
					}, [(0, vue_exports.createVNode)("path", { d: "M22 12h-4l-3 9L9 3l-3 9H2" })])), (0, vue_exports.unref)(status).text ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("span", {
						class: ["relative flex size-2 shrink-0", { "order-last ml-auto": props.tile }],
						"aria-hidden": "true"
					}, [(0, vue_exports.unref)(pulse) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
						key: 0,
						class: ["absolute inline-flex size-full rounded-full opacity-75 motion-safe:animate-ping", (0, vue_exports.unref)(dotColor)]
					}, null, 2)) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.createVNode)("span", { class: ["relative inline-flex size-2 rounded-full", (0, vue_exports.unref)(dotColor)] }, null, 2)], 2), (0, vue_exports.createVNode)("span", {
						class: ["whitespace-nowrap", { truncate: props.tile }],
						"data-testid": "status-header-text"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(status).text), 3)], 64)) : props.tile ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
						key: 1,
						class: "truncate"
					}, "Serverstatus")) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
		};
	}
});
// app/components/status/HeaderButton.vue
var _sfc_setup$4 = HeaderButton_vue_vue_type_script_setup_true_lang_default.setup;
HeaderButton_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/status/HeaderButton.vue");
	return _sfc_setup$4 ? _sfc_setup$4(props, ctx) : void 0;
};
var HeaderButton_default = Object.assign(HeaderButton_vue_vue_type_script_setup_true_lang_default, { __name: "StatusHeaderButton" });
// app/composables/useFeature.ts
function features() {
	const { me } = useAuth();
	return (0, vue_exports.computed)(() => me.value && "features" in me.value ? me.value.features : null);
}
function useFeature(key) {
	const f = features();
	return (0, vue_exports.computed)(() => !!f.value?.on.includes(key));
}
function useCredits(opts = {}) {
	const on = useFeature("shop.credits");
	const { me } = useAuth();
	const member = (0, vue_exports.computed)(() => me.value?.state === "member");
	const { data, refresh: load, status } = useFetch("/api/credits/summary", {
		key: "credits-summary",
		immediate: on.value && member.value,
		dedupe: "defer",
		default: () => null
	}, "$m6W2GXkIXJ");
	const refresh = () => on.value && member.value ? load() : Promise.resolve();
	if (opts.poll) {
		const route = useRoute();
		(0, vue_exports.watch)(() => route.path, () => void refresh());
	}
	return {
		on,
		summary: data,
		refresh
	};
}
// app/components/CreditsBalance.vue?vue&type=script&setup=true&lang.ts
var CreditsBalance_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "CreditsBalance",
	__ssrInlineRender: true,
	props: { tile: { type: Boolean } },
	setup(__props) {
		const props = __props;
		const { on, summary } = useCredits({ poll: true });
		const show = (0, vue_exports.computed)(() => on.value && !!summary.value?.account);
		const title = (0, vue_exports.computed)(() => {
			const s = summary.value;
			if (!s) return "";
			const held = s.held ? `, vorgemerkt ${formatCredits(s.held)}` : "";
			return `${s.currency}: verfügbar ${formatCredits(s.available)} (Kontostand ${formatCredits(s.balance)}${held})`;
		});
		return (_ctx, _push, _parent, _attrs) => {
			if ((0, vue_exports.unref)(show) && (0, vue_exports.unref)(summary)) _push(ssrRenderNuxtLink(NuxtLink, (0, vue_exports.mergeProps)({
				to: "/portal/bibliothek?reiter=konto",
				class: ["items-center gap-2 rounded-md border border-line-control bg-bg px-3 text-[13px] font-medium no-underline hover:border-accent hover:text-accent-text", [(0, vue_exports.unref)(summary).available < 0 ? "text-danger-text" : "text-ink", props.tile ? "col-span-2 flex h-11 min-w-0 gap-2.5" : "inline-flex h-10"]],
				title: (0, vue_exports.unref)(title),
				"aria-label": (0, vue_exports.unref)(title),
				"data-testid": "credits-balance"
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<svg class="shrink-0" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><circle cx="12" cy="12" r="9"${_scopeId}></circle><path d="M14.5 9.5a2.5 2.5 0 0 0-2.5-1.5c-1.4 0-2.5.8-2.5 2s1.1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2a2.5 2.5 0 0 1-2.5-1.5M12 6.5v1.5M12 16v1.5"${_scopeId}></path></svg><span class="font-mono tabular-nums" data-testid="credits-balance-value"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(formatCredits)((0, vue_exports.unref)(summary).available))}</span><span class="${(0, server_renderer_exports.ssrRenderClass)([props.tile ? "truncate" : "max-[1099px]:sr-only", "text-ink-muted"])}"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(summary).currency)}</span>`);
					else return [
						((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
							class: "shrink-0",
							width: "18",
							height: "18",
							viewBox: "0 0 24 24",
							fill: "none",
							stroke: "currentColor",
							"stroke-width": "2",
							"stroke-linecap": "round",
							"stroke-linejoin": "round",
							"aria-hidden": "true"
						}, [(0, vue_exports.createVNode)("circle", {
							cx: "12",
							cy: "12",
							r: "9"
						}), (0, vue_exports.createVNode)("path", { d: "M14.5 9.5a2.5 2.5 0 0 0-2.5-1.5c-1.4 0-2.5.8-2.5 2s1.1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2a2.5 2.5 0 0 1-2.5-1.5M12 6.5v1.5M12 16v1.5" })])),
						(0, vue_exports.createVNode)("span", {
							class: "font-mono tabular-nums",
							"data-testid": "credits-balance-value"
						}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(formatCredits)((0, vue_exports.unref)(summary).available)), 1),
						(0, vue_exports.createVNode)("span", { class: ["text-ink-muted", props.tile ? "truncate" : "max-[1099px]:sr-only"] }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(summary).currency), 3)
					];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
		};
	}
});
// app/components/CreditsBalance.vue
var _sfc_setup$3 = CreditsBalance_vue_vue_type_script_setup_true_lang_default.setup;
CreditsBalance_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/CreditsBalance.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
var CreditsBalance_default = Object.assign(CreditsBalance_vue_vue_type_script_setup_true_lang_default, { __name: "CreditsBalance" });
// app/components/NotificationBell.vue?vue&type=script&setup=true&lang.ts
var NotificationBell_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "NotificationBell",
	__ssrInlineRender: true,
	setup(__props) {
		const { me } = useAuth();
		const { data, markRead } = useNotifications({ poll: true });
		const open = (0, vue_exports.ref)(false);
		const root = (0, vue_exports.ref)(null);
		const canSend = (0, vue_exports.computed)(() => {
			const m = me.value && "member" in me.value ? me.value.member : null;
			return !!m && m.permissions.includes("notify.send");
		});
		const latest = (0, vue_exports.computed)(() => data.value.items.slice(0, 8));
		const badge = (0, vue_exports.computed)(() => data.value.unread > 99 ? "99+" : String(data.value.unread));
		const route = useRoute();
		(0, vue_exports.watch)(() => route.fullPath, () => open.value = false);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				ref_key: "root",
				ref: root,
				class: "relative"
			}, _attrs))}><button type="button" class="relative inline-flex size-10 cursor-pointer items-center justify-center rounded-md border border-line-control bg-bg text-ink aria-expanded:border-accent aria-expanded:text-accent-text"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", (0, vue_exports.unref)(data).unread ? `Benachrichtigungen, ${(0, vue_exports.unref)(data).unread} ungelesen` : "Benachrichtigungen")}${(0, server_renderer_exports.ssrRenderAttr)("aria-expanded", (0, vue_exports.unref)(open))} aria-haspopup="dialog" data-testid="notification-bell"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path></svg>`);
			if ((0, vue_exports.unref)(data).unread) _push(`<span class="absolute -top-1.5 -right-1.5 min-w-5 rounded-full border-2 border-bg bg-accent px-1 font-mono text-[10px] leading-4 font-medium text-on-accent" data-testid="notification-count">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(badge))}</span>`);
			else _push(`<!---->`);
			_push(`</button>`);
			if ((0, vue_exports.unref)(open)) {
				_push(`<div role="dialog" aria-label="Benachrichtigungen" class="absolute top-full right-0 z-50 mt-2 flex max-h-[min(560px,80vh)] w-[min(400px,calc(100vw-32px))] flex-col rounded-md border border-line-strong bg-surface-100 max-[899px]:fixed max-[899px]:inset-x-2 max-[899px]:top-16 max-[899px]:mt-0 max-[899px]:w-auto max-[899px]:max-h-[calc(100dvh-72px)] max-[899px]:shadow-[0_12px_32px_rgba(0,0,0,0.6)]" data-testid="notification-panel"><div class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`BENACHRICHTIGUNGEN`);
						else return [(0, vue_exports.createTextVNode)("BENACHRICHTIGUNGEN")];
					}),
					_: 1
				}, _parent));
				if ((0, vue_exports.unref)(data).unread) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					variant: "ghost",
					"data-testid": "notification-read-all",
					onClick: ($event) => (0, vue_exports.unref)(markRead)()
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Alle gelesen `);
						else return [(0, vue_exports.createTextVNode)(" Alle gelesen ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`</div>`);
				if ((0, vue_exports.unref)(latest).length) {
					_push(`<ol class="m-0 flex list-none flex-col overflow-y-auto p-0"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(latest), (n) => {
						_push(`<li class="border-b border-line last:border-b-0"><button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([n.readAt ? "border-l-transparent" : "border-l-accent", "flex w-full cursor-pointer flex-col gap-1 border-0 border-l-2 bg-transparent px-4 py-3 text-left font-sans text-ink hover:bg-surface-200"])}" data-testid="notification-item"><span class="flex flex-wrap items-center gap-2">`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							size: "s",
							variant: n.kind === "announcement" ? "ok" : n.kind === "welcome" ? "gold" : "muted"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(NOTIFICATION_KIND_LABEL)[n.kind])}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(NOTIFICATION_KIND_LABEL)[n.kind]), 1)];
							}),
							_: 2
						}, _parent));
						if (n.requiresAck && !n.ackAt) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
							size: "s",
							variant: "pending"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`Bestätigen`);
								else return [(0, vue_exports.createTextVNode)("Bestätigen")];
							}),
							_: 2
						}, _parent));
						else _push(`<!---->`);
						_push(`<span class="ml-auto font-mono text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(n.createdAt))}</span></span><span class="${(0, server_renderer_exports.ssrRenderClass)([n.readAt ? "font-medium text-ink-soft" : "font-semibold", "text-[14px] leading-[1.3]"])}">${(0, server_renderer_exports.ssrInterpolate)(n.title)}</span><span class="line-clamp-2 text-[13px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(n.body)}</span></button></li>`);
					});
					_push(`<!--]--></ol>`);
				} else _push(`<p class="m-0 px-4 py-6 text-center text-[13px] text-ink-muted"> Keine Benachrichtigungen. </p>`);
				_push(`<div class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5">`);
				_push(ssrRenderNuxtLink(NuxtLink, {
					to: "/portal/benachrichtigungen",
					class: "text-[13px] no-underline",
					"data-testid": "notification-all"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(` Alle anzeigen `);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
						} else return [(0, vue_exports.createTextVNode)(" Alle anzeigen "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })];
					}),
					_: 1
				}, _parent));
				if ((0, vue_exports.unref)(canSend)) _push(ssrRenderNuxtLink(NuxtLink, {
					to: "/portal/benachrichtigungen?tab=senden",
					class: "text-[13px] no-underline"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` + Benachrichtigung senden `);
						else return [(0, vue_exports.createTextVNode)(" + Benachrichtigung senden ")];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`</div></div>`);
			} else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/NotificationBell.vue
var _sfc_setup$2 = NotificationBell_vue_vue_type_script_setup_true_lang_default.setup;
NotificationBell_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/NotificationBell.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var NotificationBell_default = Object.assign(NotificationBell_vue_vue_type_script_setup_true_lang_default, { __name: "NotificationBell" });
// app/components/AdminTabs.vue?vue&type=script&setup=true&lang.ts
var AdminTabs_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "AdminTabs",
	__ssrInlineRender: true,
	props: {
		group: {},
		current: {}
	},
	setup(__props) {
		/**
		* Reiter eines Bereichs im Adminpanel (Missionen, Personal, Verbindungen, Portal & Rechte).
		* Jede Seite behält ihre eigene Adresse; die Reiter sind Links, damit Neuladen und Lesezeichen funktionieren.
		* Optik wie EuTabs (Unterstrich-Reiter, aktiver Reiter mit 2px accent-Linie).
		*/
		const props = __props;
		const { me } = useAuth();
		const member = (0, vue_exports.computed)(() => me.value && "member" in me.value ? me.value.member : null);
		const tabs = (0, vue_exports.computed)(() => {
			const m = member.value;
			return m ? adminAreas(m.permissions, m.isSuperuser, props.group) : [];
		});
		return (_ctx, _push, _parent, _attrs) => {
			if ((0, vue_exports.unref)(tabs).length > 1) {
				_push(`<nav${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
					"aria-label": "Adminpanel-Reiter",
					class: "flex flex-wrap",
					"data-testid": "admin-tabs"
				}, _attrs))}><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(tabs), (t) => {
					_push(ssrRenderNuxtLink(NuxtLink, {
						key: t.key,
						to: `/portal/admin/${t.key}`,
						"aria-current": t.key === __props.current ? "page" : void 0,
						"data-testid": `admin-tab-${t.key}`,
						class: "-mb-px flex min-h-12 items-center gap-2 border-0 border-b-2 border-transparent px-3 sm:px-4.5 text-[14px] font-semibold text-ink-muted no-underline hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-ink"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(t.label)}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(t.label), 1)];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]--></nav>`);
			} else _push(`<!---->`);
		};
	}
});
// app/components/AdminTabs.vue
var _sfc_setup$1 = AdminTabs_vue_vue_type_script_setup_true_lang_default.setup;
AdminTabs_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/AdminTabs.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var AdminTabs_default = Object.assign(AdminTabs_vue_vue_type_script_setup_true_lang_default, { __name: "AdminTabs" });
// app/components/PortalPage.vue?vue&type=script&setup=true&lang.ts
var TILE = "flex h-11 min-w-0 items-center gap-2.5 rounded-md border border-line-control bg-bg px-3 text-[13px] font-medium text-ink no-underline hover:border-accent hover:text-accent-text";
var BTN_BASE = "inline-flex h-10 items-center gap-2 rounded-md border border-line-control bg-bg px-3 text-[13px] font-medium text-ink no-underline hover:border-accent hover:text-accent-text";
var PortalPage_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "PortalPage",
	__ssrInlineRender: true,
	props: {
		title: {},
		crumb: {},
		maxWidth: {},
		noCountdown: { type: Boolean }
	},
	setup(__props) {
		const props = __props;
		const width = (0, vue_exports.computed)(() => `${props.maxWidth ?? 2560}px`);
		const { short } = useNextMission();
		const { me } = useAuth();
		const isMember = (0, vue_exports.computed)(() => me.value?.state === "member");
		const isSuperuser = (0, vue_exports.computed)(() => me.value?.state === "member" && !!me.value.member?.isSuperuser);
		const narrow = (0, vue_exports.ref)(false);
		const quick = (0, vue_exports.computed)(() => narrow.value && isMember.value);
		const route = useRoute();
		const dev = (0, vue_exports.computed)(() => route.path === "/entwickler" || route.path.startsWith("/entwickler/"));
		const hideCountdown = (0, vue_exports.computed)(() => props.noCountdown || dev.value);
		const BTN = (0, vue_exports.computed)(() => quick.value ? TILE : BTN_BASE);
		const adminPage = (0, vue_exports.computed)(() => route.path.startsWith("/portal/admin/") ? route.path.split("/")[3] ?? "" : "");
		const adminGroup = (0, vue_exports.computed)(() => adminGroupOf(adminPage.value));
		const { data: devStatus } = useDevStatus();
		const ticketCount = useState("portal-wish-count", () => 0);
		const devChip = (0, vue_exports.computed)(() => dev.value ? devDeployChip(devStatus.value?.deploy ?? null) : null);
		const DEV_DOT = {
			ok: "bg-ok-text",
			run: "bg-accent animate-pulse",
			warn: "bg-warn",
			err: "bg-danger-text",
			off: "bg-ink-dim"
		};
		const crumb = (0, vue_exports.computed)(() => {
			if (dev.value) return `Entwicklerportal / ${props.crumb ?? props.title}`.toUpperCase();
			if (props.crumb) return props.crumb.toUpperCase();
			const group = ADMIN_GROUPS.find((g) => g.key === adminGroup.value);
			return (group ? `Adminpanel / ${group.label}` : props.title).toUpperCase();
		});
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<!--[--><div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(adminGroup) ? "" : "max-[899px]:hidden", "border-b border-line"])}"><div class="flex flex-wrap items-center gap-3 py-4.5 px-8 box-border my-0 mx-auto justify-between max-[899px]:hidden" style="${(0, server_renderer_exports.ssrRenderStyle)({
				maxWidth: (0, vue_exports.unref)(width),
				margin: __props.maxWidth ? "0" : "0 auto"
			})}">`);
			if (!(0, vue_exports.unref)(narrow)) {
				_push(`<div>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, {
					as: "p",
					class: "m-0"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` EUDEF / ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(crumb))}`);
						else return [(0, vue_exports.createTextVNode)(" EUDEF / " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(crumb)), 1)];
					}),
					_: 1
				}, _parent));
				_push(`<h1 class="font-display font-bold uppercase mx-0 mt-0.5 mb-0 text-[32px] leading-[1.1] [overflow-wrap:anywhere] hyphens-auto">${(0, server_renderer_exports.ssrInterpolate)(__props.title)}</h1></div>`);
			} else _push(`<!---->`);
			if (!(0, vue_exports.unref)(hideCountdown) || (0, vue_exports.unref)(isMember)) {
				_push(`<div class="flex flex-wrap items-center gap-x-5 gap-y-2">`);
				if (!(0, vue_exports.unref)(hideCountdown) && !(0, vue_exports.unref)(narrow)) _push(`<div class="font-mono text-ink-muted text-[12px] flex items-center gap-2.5"><span>Nächster Einsatz in</span><span class="text-accent-text font-medium" data-testid="countdown">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(short))}</span></div>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(devChip) && !(0, vue_exports.unref)(narrow)) _push(ssrRenderNuxtLink(NuxtLink, {
					to: "/entwickler/deploy",
					class: "inline-flex items-center gap-2 rounded-xs border border-line-strong px-3 py-2.5 font-mono text-[12px] leading-none font-medium tracking-[0.03em] text-ink-muted no-underline hover:border-accent",
					title: "Deploy-Stand",
					"data-testid": "dev-env"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([DEV_DOT[(0, vue_exports.unref)(devChip).state], "size-2 shrink-0 rounded-full"])}"${_scopeId}></span>`);
							if ((0, vue_exports.unref)(devChip).live) _push(`<span${_scopeId}>LIVE <b class="font-semibold text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(devChip).live)}</b> ·</span>`);
							else _push(`<!---->`);
							_push(`<span${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(devChip).text)}</span>`);
						} else return [
							(0, vue_exports.createVNode)("span", { class: ["size-2 shrink-0 rounded-full", DEV_DOT[(0, vue_exports.unref)(devChip).state]] }, null, 2),
							(0, vue_exports.unref)(devChip).live ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 0 }, [
								(0, vue_exports.createTextVNode)("LIVE "),
								(0, vue_exports.createVNode)("b", { class: "font-semibold text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(devChip).live), 1),
								(0, vue_exports.createTextVNode)(" ·")
							])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(devChip).text), 1)
						];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(isMember)) {
					_push(`<div class="flex items-center gap-2">`);
					(0, server_renderer_exports.ssrRenderTeleport)(_push, (_push) => {
						_push((0, server_renderer_exports.ssrRenderComponent)(HeaderButton_default, { tile: (0, vue_exports.unref)(quick) }, null, _parent));
						if ((0, vue_exports.unref)(isSuperuser) && !(0, vue_exports.unref)(dev)) _push(ssrRenderNuxtLink(NuxtLink, {
							to: "/entwickler",
							class: [(0, vue_exports.unref)(BTN), "relative outline-[1.5px] outline-offset-[3px] outline-accent outline-dashed"],
							title: "Entwicklerportal (nur Superuser)",
							"data-testid": "dev-button"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push(`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><path d="M16 18l6-6-6-6M8 6l-6 6 6 6"${_scopeId}></path></svg><span class="truncate"${_scopeId}>Entwickler</span>`);
									if ((0, vue_exports.unref)(ticketCount) > 0) _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([{ "ml-auto": (0, vue_exports.unref)(quick) }, "min-w-5 rounded-full bg-accent px-1.5 text-center font-mono text-[10px] leading-4.5 font-medium text-on-accent"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${(0, vue_exports.unref)(ticketCount)} neue Tickets`)} data-testid="dev-button-count"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ticketCount) > 99 ? "99+" : (0, vue_exports.unref)(ticketCount))}</span>`);
									else _push(`<!---->`);
								} else return [
									((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
										width: "18",
										height: "18",
										viewBox: "0 0 24 24",
										fill: "none",
										stroke: "currentColor",
										"stroke-width": "2",
										"stroke-linecap": "round",
										"stroke-linejoin": "round",
										"aria-hidden": "true"
									}, [(0, vue_exports.createVNode)("path", { d: "M16 18l6-6-6-6M8 6l-6 6 6 6" })])),
									(0, vue_exports.createVNode)("span", { class: "truncate" }, "Entwickler"),
									(0, vue_exports.unref)(ticketCount) > 0 ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 0,
										class: ["min-w-5 rounded-full bg-accent px-1.5 text-center font-mono text-[10px] leading-4.5 font-medium text-on-accent", { "ml-auto": (0, vue_exports.unref)(quick) }],
										"aria-label": `${(0, vue_exports.unref)(ticketCount)} neue Tickets`,
										"data-testid": "dev-button-count"
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(ticketCount) > 99 ? "99+" : (0, vue_exports.unref)(ticketCount)), 11, ["aria-label"])) : (0, vue_exports.createCommentVNode)("", true)
								];
							}),
							_: 1
						}, _parent));
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(dev)) _push(ssrRenderNuxtLink(NuxtLink, {
							to: "/portal",
							class: (0, vue_exports.unref)(BTN),
							title: "Zurück ins Einsatzportal",
							"data-testid": "dev-portal-button"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><path d="M3 12l9-9 9 9"${_scopeId}></path><path d="M5 10v10h14V10"${_scopeId}></path></svg><span class="truncate"${_scopeId}>Einsatzportal</span>`);
								else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
									width: "18",
									height: "18",
									viewBox: "0 0 24 24",
									fill: "none",
									stroke: "currentColor",
									"stroke-width": "2",
									"stroke-linecap": "round",
									"stroke-linejoin": "round",
									"aria-hidden": "true"
								}, [(0, vue_exports.createVNode)("path", { d: "M3 12l9-9 9 9" }), (0, vue_exports.createVNode)("path", { d: "M5 10v10h14V10" })])), (0, vue_exports.createVNode)("span", { class: "truncate" }, "Einsatzportal")];
							}),
							_: 1
						}, _parent));
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(isMember) && !(0, vue_exports.unref)(dev)) _push(ssrRenderNuxtLink(NuxtLink, {
							to: {
								path: "/portal/wunschwand",
								query: { neu: "" }
							},
							class: (0, vue_exports.unref)(BTN),
							title: "Wunsch an EUDEF auf die Wunschwand schreiben",
							"data-testid": "clanwish-button"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><path d="M9 18h6M10 22h4"${_scopeId}></path><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"${_scopeId}></path></svg><span class="truncate"${_scopeId}>Wunsch</span>`);
								else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
									width: "18",
									height: "18",
									viewBox: "0 0 24 24",
									fill: "none",
									stroke: "currentColor",
									"stroke-width": "2",
									"stroke-linecap": "round",
									"stroke-linejoin": "round",
									"aria-hidden": "true"
								}, [(0, vue_exports.createVNode)("path", { d: "M9 18h6M10 22h4" }), (0, vue_exports.createVNode)("path", { d: "M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" })])), (0, vue_exports.createVNode)("span", { class: "truncate" }, "Wunsch")];
							}),
							_: 1
						}, _parent));
						else _push(`<!---->`);
						_push(ssrRenderNuxtLink(NuxtLink, {
							to: {
								path: "/portal/feedback",
								query: (0, vue_exports.unref)(route).path === "/portal/feedback" ? {} : { von: (0, vue_exports.unref)(route).fullPath }
							},
							class: (0, vue_exports.unref)(BTN),
							title: "Feedback oder Wunsch zum Portal einreichen",
							"data-testid": "feedback-button"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${_scopeId}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"${_scopeId}></path><path d="M8 9h8M8 13h5"${_scopeId}></path></svg><span class="truncate"${_scopeId}>Feedback</span>`);
								else return [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("svg", {
									width: "18",
									height: "18",
									viewBox: "0 0 24 24",
									fill: "none",
									stroke: "currentColor",
									"stroke-width": "2",
									"stroke-linecap": "round",
									"stroke-linejoin": "round",
									"aria-hidden": "true"
								}, [(0, vue_exports.createVNode)("path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" }), (0, vue_exports.createVNode)("path", { d: "M8 9h8M8 13h5" })])), (0, vue_exports.createVNode)("span", { class: "truncate" }, "Feedback")];
							}),
							_: 1
						}, _parent));
						_push((0, server_renderer_exports.ssrRenderComponent)(CreditsBalance_default, { tile: (0, vue_exports.unref)(quick) }, null, _parent));
					}, "#mobile-quick", !(0, vue_exports.unref)(narrow), _parent);
					(0, server_renderer_exports.ssrRenderTeleport)(_push, (_push) => {
						_push((0, server_renderer_exports.ssrRenderComponent)(NotificationBell_default, null, null, _parent));
					}, "#mobile-actions", !(0, vue_exports.unref)(narrow), _parent);
					_push(`</div>`);
				} else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
			_push(`</div>`);
			if ((0, vue_exports.unref)(adminGroup)) {
				_push(`<div class="px-4 sm:px-8 box-border" style="${(0, server_renderer_exports.ssrRenderStyle)({
					maxWidth: (0, vue_exports.unref)(width),
					margin: __props.maxWidth ? "0" : "0 auto"
				})}">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(AdminTabs_default, {
					group: (0, vue_exports.unref)(adminGroup),
					current: (0, vue_exports.unref)(adminPage)
				}, null, _parent));
				_push(`</div>`);
			} else _push(`<!---->`);
			_push(`</div>`);
			(0, server_renderer_exports.ssrRenderTeleport)(_push, (_push) => {
				if ((0, vue_exports.unref)(narrow)) {
					_push(`<!--[-->`);
					if ((0, vue_exports.unref)(crumb) !== __props.title.toUpperCase()) _push(`<p class="m-0 truncate font-mono text-[10px] tracking-[0.08em] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(crumb))}</p>`);
					else _push(`<!---->`);
					_push(`<h1 class="m-0 truncate font-display text-[21px] leading-[1.05] font-bold tracking-[0.02em] uppercase"${(0, server_renderer_exports.ssrRenderAttr)("title", __props.title)}>${(0, server_renderer_exports.ssrInterpolate)(__props.title)}</h1><!--]-->`);
				} else _push(`<!---->`);
			}, "#mobile-title", !(0, vue_exports.unref)(narrow), _parent);
			(0, server_renderer_exports.ssrRenderTeleport)(_push, (_push) => {
				if ((0, vue_exports.unref)(narrow) && !(0, vue_exports.unref)(hideCountdown)) _push(`<div class="flex h-7.5 items-center justify-between gap-3 border-b border-line bg-bg px-3.5 font-mono text-[11px] text-ink-muted"><span>Nächster Einsatz in</span><span class="font-medium text-accent-text" data-testid="countdown">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(short))}</span></div>`);
				else _push(`<!---->`);
			}, "#mobile-strip", !(0, vue_exports.unref)(narrow), _parent);
			_push(`<div class="px-4 pt-5 pb-12 sm:px-8 sm:pt-7 sm:pb-16 box-border w-full" style="${(0, server_renderer_exports.ssrRenderStyle)({
				maxWidth: (0, vue_exports.unref)(width),
				margin: __props.maxWidth ? "0" : "0 auto"
			})}">`);
			(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent);
			_push(`</div><!--]-->`);
		};
	}
});
// app/components/PortalPage.vue
var _sfc_setup = PortalPage_vue_vue_type_script_setup_true_lang_default.setup;
PortalPage_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/PortalPage.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var PortalPage_default = Object.assign(PortalPage_vue_vue_type_script_setup_true_lang_default, { __name: "PortalPage" });

export { PortalPage_default as P };
//# sourceMappingURL=PortalPage-BZ_6bPDc.mjs.map

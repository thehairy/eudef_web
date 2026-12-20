import { P as PortalPage_default } from './PortalPage-BZ_6bPDc.mjs';
import { v as vue_exports, u as useSeoMeta, a as useRoute, K as useRouter, s as server_renderer_exports, f as ssrRenderList, B as Button_default, r as renderList, L as DB_CONNECTION_KEY, c as useToast, M as DB_WRITE, C as Chip_default, O as DB_LOG_LABEL, P as DB_LOG_KINDS, Q as parseDbFilters, $ as $fetch$1, R as DB_BUNDLE_PRESETS, S as dbLabelColumn, T as DB_CONSOLE, U as classifySql, W as ClientOnly, X as formatDbFilters, Y as dbToCsv, Z as dbToJson, a0 as deployDuration } from '../virtual/entry.mjs';
import { m as mbToBytes, f as fmtSize, a as fmtQuota } from './db-usage-CQJJ3EMh.mjs';
import { u as useFetch, G as Glyph_default, a as useLazyFetch, L as Label_default } from './Glyph-BlTatmFn.mjs';
import { u as useDevStatus } from './useNotifications-CSfZ-Y-9.mjs';
import { F as Field_default } from './Field-BRM0NlkJ.mjs';
import { I as Input_default } from './Input-DgOifBhw.mjs';
import { a as apiError, b as fmtSlotTime, f as fmtWhen, c as fmtDay } from './format-D9GGgBv1.mjs';
import { N as Notice_default } from './Notice-ES9dLjRn.mjs';
import { T as Tabs_default } from './Tabs-DV6Nc0UK.mjs';
import { C as Card_default, a as CardHead_default } from './Card-09W1wTL0.mjs';
import { B as BackupButton_default } from './BackupButton-C6zX-FZY.mjs';
import { C as CheckLabel_default } from './CheckLabel-CU_sa5Ws.mjs';
import './nuxt-link-ssr-render-NO8QLTlM.mjs';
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
import './asyncData-CG7WXqV7.mjs';
import './Icon-CksJ2l1Z.mjs';
import './wishes-Bm0OLlLr.mjs';
import './Check-BCRUqJAX.mjs';

// app/composables/useDbConnection.ts
/**
* 06 Datenbank: gewählte Verbindung steht in der Adresse als ?c=<schlüssel> (Portal ohne). Alle Abfragen des Werkzeugs
* hängen sie an, Sprünge innerhalb der Seite behalten sie. Die Liste der Verbindungen (Portal + im Reiter
* „Verbindungen“ angelegte) holt die Seite einmal; Umschalter, Protokoll und Änderungen lesen daraus die Namen.
*/
var DB_CONNECTIONS_KEY = "dev-db-connections";
function useDbConnection() {
	const route = useRoute();
	const conn = (0, vue_exports.computed)(() => typeof route.query.c === "string" && DB_CONNECTION_KEY.test(route.query.c) ? route.query.c : "portal");
	/** Abfrage (Adresse oder API) um die Verbindung ergänzen; Portal ist Standard und fehlt deshalb */
	function withConn(query) {
		return conn.value === "portal" ? query : {
			...query,
			c: conn.value
		};
	}
	return {
		conn,
		withConn
	};
}
/** Verbindungen samt Namen; die Seite lädt sie (gleicher Schlüssel), Unterkomponenten lesen mit */
function useDbConnectionList() {
	const { data: view, refresh } = useFetch("/api/dev/db/connections", { key: DB_CONNECTIONS_KEY }, "$td_ULmJu7f");
	const list = (0, vue_exports.computed)(() => [{
		key: "portal",
		label: "Portal"
	}, ...(view.value?.connections ?? []).map((c) => ({
		key: c.key,
		label: c.label
	}))]);
	const labelOf = (key) => list.value.find((c) => c.key === key)?.label ?? key;
	return {
		view,
		list,
		labelOf,
		refresh
	};
}
// app/components/dev/DbWriteBar.vue?vue&type=script&setup=true&lang.ts
var DbWriteBar_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbWriteBar",
	__ssrInlineRender: true,
	props: {
		writer: { type: Boolean },
		mode: {}
	},
	emits: ["changed"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = useToast();
		const asking = (0, vue_exports.ref)(false);
		const reason = (0, vue_exports.ref)("");
		const busy = (0, vue_exports.ref)(false);
		const now = (0, vue_exports.ref)(Date.now());
		const minutesLeft = (0, vue_exports.computed)(() => props.mode ? Math.max(0, Math.ceil((Date.parse(props.mode.until) - now.value) / 6e4)) : 0);
		async function start() {
			busy.value = true;
			try {
				await $fetch$1("/api/dev/db/write/mode", {
					method: "POST",
					body: { reason: reason.value }
				});
				asking.value = false;
				reason.value = "";
				emit("changed");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				busy.value = false;
			}
		}
		async function stop() {
			await $fetch$1("/api/dev/db/write/mode", { method: "DELETE" }).catch(() => {});
			emit("changed");
		}
		return (_ctx, _push, _parent, _attrs) => {
			if (__props.mode) {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
					class: "flex flex-wrap items-center gap-3 rounded-md border border-danger-text bg-danger-soft px-4 py-2.5 text-[13px] text-danger-text",
					"data-testid": "db-write-bar"
				}, _attrs))}><b class="font-mono text-[11px] tracking-[0.12em]">SCHREIBMODUS</b><span>bis ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSlotTime)(__props.mode.until))} Uhr (noch ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(minutesLeft))} min) · ${(0, server_renderer_exports.ssrInterpolate)(__props.mode.reason)}</span><span class="flex-1"></span>`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					"data-testid": "db-write-stop",
					onClick: stop
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Beenden `);
						else return [(0, vue_exports.createTextVNode)(" Beenden ")];
					}),
					_: 1
				}, _parent));
				_push(`</div>`);
			} else if (__props.writer) {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-wrap items-end gap-3" }, _attrs))}>`);
				if (!(0, vue_exports.unref)(asking)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
					size: "s",
					"data-testid": "db-write-start",
					onClick: ($event) => asking.value = true
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "pencil" }, null, _parent, _scopeId));
							_push(` Schreibmodus … `);
						} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "pencil" }), (0, vue_exports.createTextVNode)(" Schreibmodus … ")];
					}),
					_: 1
				}, _parent));
				else {
					_push(`<!--[-->`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
						label: `Wozu? (gilt ${(0, vue_exports.unref)(DB_WRITE).modeMinutes} Minuten, steht im Protokoll)`,
						size: "s",
						class: "min-w-80 flex-1"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(reason),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(reason) ? reason.value = $event : null,
								size: "s",
								maxlength: (0, vue_exports.unref)(DB_WRITE).reasonMax,
								placeholder: "z. B. Doppelte Anmeldung von Mission 12 entfernen",
								"data-testid": "db-write-reason",
								onKeydown: start
							}, null, _parent, _scopeId));
							else return [(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(reason),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(reason) ? reason.value = $event : null,
								size: "s",
								maxlength: (0, vue_exports.unref)(DB_WRITE).reasonMax,
								placeholder: "z. B. Doppelte Anmeldung von Mission 12 entfernen",
								"data-testid": "db-write-reason",
								onKeydown: (0, vue_exports.withKeys)(start, ["enter"])
							}, null, 8, [
								"modelValue",
								"onUpdate:modelValue",
								"maxlength"
							])];
						}),
						_: 1
					}, _parent));
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						variant: "primary",
						disabled: (0, vue_exports.unref)(busy) || (0, vue_exports.unref)(reason).trim().length < (0, vue_exports.unref)(DB_WRITE).reasonMin,
						"data-testid": "db-write-go",
						onClick: start
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Starten `);
							else return [(0, vue_exports.createTextVNode)(" Starten ")];
						}),
						_: 1
					}, _parent));
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						variant: "ghost",
						onClick: ($event) => asking.value = false
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Abbrechen `);
							else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
						}),
						_: 1
					}, _parent));
					_push(`<!--]-->`);
				}
				_push(`</div>`);
			} else _push(`<!---->`);
		};
	}
});
// app/components/dev/DbWriteBar.vue
var _sfc_setup$13 = DbWriteBar_vue_vue_type_script_setup_true_lang_default.setup;
DbWriteBar_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbWriteBar.vue");
	return _sfc_setup$13 ? _sfc_setup$13(props, ctx) : void 0;
};
var DbWriteBar_default = Object.assign(DbWriteBar_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbWriteBar" });
// app/components/dev/DbWrites.vue?vue&type=script&setup=true&lang.ts
var DbWrites_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbWrites",
	__ssrInlineRender: true,
	props: { access: {} },
	emits: ["changed"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = useToast();
		const { labelOf } = useDbConnectionList();
		const { data: writes, refresh } = useLazyFetch("/api/dev/db/write/log", { default: () => [] }, "$NPbt8tInuX");
		(0, vue_exports.watch)(() => props.access.mode, () => void refresh());
		const adding = (0, vue_exports.ref)("");
		const addable = (0, vue_exports.computed)(() => props.access.candidates.filter((c) => !props.access.writers.some((w) => w.id === c.id)));
		async function setWriters(ids) {
			try {
				await $fetch$1("/api/dev/db/write/writers", {
					method: "PUT",
					body: { ids }
				});
				adding.value = "";
				emit("changed");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			}
		}
		const ids = (0, vue_exports.computed)(() => props.access.writers.map((w) => w.id));
		const undoing = (0, vue_exports.ref)(null);
		async function undo(w) {
			undoing.value = w.id;
			try {
				const res = await $fetch$1(`/api/dev/db/write/log/${w.id}/undo`, { method: "POST" });
				toast.add({
					title: `Änderung #${w.id} zurückgenommen (${res.rows} ${res.rows === 1 ? "Zeile" : "Zeilen"}).`,
					color: "success"
				});
				await refresh();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				undoing.value = null;
			}
		}
		const KIND = {
			update: "UPDATE",
			delete: "DELETE",
			insert: "INSERT",
			edit: "Datagrid",
			undo: "Rückgängig",
			raw: "Frei",
			ddl: "Struktur"
		};
		/** Freie Anweisungen und Struktur haben keinen Vorher-Stand */
		const NO_UNDO = /* @__PURE__ */ new Set([
			"undo",
			"raw",
			"ddl"
		]);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "grid grid-cols-[minmax(0,1fr)] gap-5 min-[1200px]:grid-cols-[minmax(0,1fr)_320px]" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "db-writes" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`ÄNDERUNGEN`);
											else return [(0, vue_exports.createTextVNode)("ÄNDERUNGEN")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push(`<span class="text-[12px] text-ink-muted"${_scopeId}>die letzten 50, einfache Änderungen mit Vorher/Nachher (180 Tage)</span>`);
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ÄNDERUNGEN")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, "die letzten 50, einfache Änderungen mit Vorher/Nachher (180 Tage)")];
							}),
							_: 1
						}, _parent, _scopeId));
						if (!(0, vue_exports.unref)(writes).length) _push(`<p class="m-0 px-5 py-4 text-[13px] text-ink-muted"${_scopeId}> Noch keine Änderungen über das Portal. </p>`);
						else {
							_push(`<ul class="m-0 list-none p-0"${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(writes), (w) => {
								_push(`<li class="flex flex-col gap-1 border-b border-line px-5 py-3 last:border-b-0"${(0, server_renderer_exports.ssrRenderAttr)("data-kind", w.kind)} data-testid="db-write-entry"${_scopeId}><div class="flex flex-wrap items-center gap-2 text-[13px]"${_scopeId}><b class="font-mono text-ink"${_scopeId}>#${(0, server_renderer_exports.ssrInterpolate)(w.id)}</b>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
									size: "s",
									variant: w.kind === "delete" || w.kind === "ddl" ? "danger" : w.kind === "raw" ? "reserve" : w.kind === "undo" ? "muted" : "ok"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(KIND[w.kind] ?? w.kind)}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(KIND[w.kind] ?? w.kind), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
								if (w.connection !== "portal") _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
									size: "s",
									variant: "muted",
									"data-testid": "db-write-conn"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(labelOf)(w.connection))}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(labelOf)(w.connection)), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
								else _push(`<!---->`);
								_push(`<span class="font-mono text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(w.table)}</span><span class="text-ink-muted"${_scopeId}>· ${(0, server_renderer_exports.ssrInterpolate)(w.rows)} ${(0, server_renderer_exports.ssrInterpolate)(w.rows === 1 ? "Zeile" : "Zeilen")} · ${(0, server_renderer_exports.ssrInterpolate)(w.callsign ?? "–")} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(w.at))}</span><span class="flex-1"${_scopeId}></span>`);
								if (w.undoneAt) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
									size: "s",
									variant: "dim",
									"data-testid": "db-write-undone"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` zurückgenommen${(0, server_renderer_exports.ssrInterpolate)(w.undoneBy ? ` von ${w.undoneBy}` : "")}`);
										else return [(0, vue_exports.createTextVNode)(" zurückgenommen" + (0, vue_exports.toDisplayString)(w.undoneBy ? ` von ${w.undoneBy}` : ""), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
								else if (w.kind === "raw" || w.kind === "ddl") _push(`<span class="text-[12px] text-ink-dim" data-testid="db-write-no-undo"${_scopeId}>ohne Rückgängig</span>`);
								else if (!(0, vue_exports.unref)(NO_UNDO).has(w.kind)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									disabled: !w.canUndo || (0, vue_exports.unref)(undoing) === w.id,
									title: w.canUndo ? void 0 : "Nur im Schreibmodus",
									"data-testid": "db-write-undo",
									onClick: ($event) => undo(w)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "undo" }, null, _parent, _scopeId));
											_push(` Rückgängig `);
										} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "undo" }), (0, vue_exports.createTextVNode)(" Rückgängig ")];
									}),
									_: 2
								}, _parent, _scopeId));
								else _push(`<!---->`);
								_push(`</div><code class="font-mono text-[12px] break-all whitespace-pre-wrap text-ink-soft"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(w.statement)}</code><span class="text-[12px] text-ink-muted"${_scopeId}>Grund: ${(0, server_renderer_exports.ssrInterpolate)(w.reason)}</span></li>`);
							});
							_push(`<!--]--></ul>`);
						}
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ÄNDERUNGEN")]),
							_: 1
						}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, "die letzten 50, einfache Änderungen mit Vorher/Nachher (180 Tage)")]),
						_: 1
					}), !(0, vue_exports.unref)(writes).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 px-5 py-4 text-[13px] text-ink-muted"
					}, " Noch keine Änderungen über das Portal. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
						key: 1,
						class: "m-0 list-none p-0"
					}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(writes), (w) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
							key: w.id,
							class: "flex flex-col gap-1 border-b border-line px-5 py-3 last:border-b-0",
							"data-kind": w.kind,
							"data-testid": "db-write-entry"
						}, [
							(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2 text-[13px]" }, [
								(0, vue_exports.createVNode)("b", { class: "font-mono text-ink" }, "#" + (0, vue_exports.toDisplayString)(w.id), 1),
								(0, vue_exports.createVNode)(Chip_default, {
									size: "s",
									variant: w.kind === "delete" || w.kind === "ddl" ? "danger" : w.kind === "raw" ? "reserve" : w.kind === "undo" ? "muted" : "ok"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(KIND[w.kind] ?? w.kind), 1)]),
									_: 2
								}, 1032, ["variant"]),
								w.connection !== "portal" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
									key: 0,
									size: "s",
									variant: "muted",
									"data-testid": "db-write-conn"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(labelOf)(w.connection)), 1)]),
									_: 2
								}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.createVNode)("span", { class: "font-mono text-ink" }, (0, vue_exports.toDisplayString)(w.table), 1),
								(0, vue_exports.createVNode)("span", { class: "text-ink-muted" }, "· " + (0, vue_exports.toDisplayString)(w.rows) + " " + (0, vue_exports.toDisplayString)(w.rows === 1 ? "Zeile" : "Zeilen") + " · " + (0, vue_exports.toDisplayString)(w.callsign ?? "–") + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)(w.at)), 1),
								(0, vue_exports.createVNode)("span", { class: "flex-1" }),
								w.undoneAt ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
									key: 1,
									size: "s",
									variant: "dim",
									"data-testid": "db-write-undone"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" zurückgenommen" + (0, vue_exports.toDisplayString)(w.undoneBy ? ` von ${w.undoneBy}` : ""), 1)]),
									_: 2
								}, 1024)) : w.kind === "raw" || w.kind === "ddl" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 2,
									class: "text-[12px] text-ink-dim",
									"data-testid": "db-write-no-undo"
								}, "ohne Rückgängig")) : !(0, vue_exports.unref)(NO_UNDO).has(w.kind) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
									key: 3,
									size: "s",
									disabled: !w.canUndo || (0, vue_exports.unref)(undoing) === w.id,
									title: w.canUndo ? void 0 : "Nur im Schreibmodus",
									"data-testid": "db-write-undo",
									onClick: ($event) => undo(w)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "undo" }), (0, vue_exports.createTextVNode)(" Rückgängig ")]),
									_: 1
								}, 8, [
									"disabled",
									"title",
									"onClick"
								])) : (0, vue_exports.createCommentVNode)("", true)
							]),
							(0, vue_exports.createVNode)("code", { class: "font-mono text-[12px] break-all whitespace-pre-wrap text-ink-soft" }, (0, vue_exports.toDisplayString)(w.statement), 1),
							(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, "Grund: " + (0, vue_exports.toDisplayString)(w.reason), 1)
						], 8, ["data-kind"]);
					}), 128))]))];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "db-writers" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`DARF SCHREIBEN`);
										else return [(0, vue_exports.createTextVNode)("DARF SCHREIBEN")];
									}),
									_: 1
								}, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("DARF SCHREIBEN")]),
									_: 1
								})];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-muted"${_scopeId}><p class="m-0"${_scopeId}> Nur diese Personen können den Schreibmodus starten. ${(0, server_renderer_exports.ssrInterpolate)(__props.access.writers.length ? "Ändern dürfen die Liste nur sie selbst." : "Die Liste ist leer: Der erste Superuser, der sich einträgt, verwaltet sie danach.")}</p><div class="flex flex-wrap gap-2"${_scopeId}><!--[-->`);
						ssrRenderList(__props.access.writers, (w) => {
							_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
								key: w.id,
								variant: "ok",
								"data-testid": "db-writer"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`${(0, server_renderer_exports.ssrInterpolate)(w.callsign)} `);
										if (__props.access.canManage) {
											_push(`<button type="button" class="cursor-pointer border-0 bg-transparent p-0 text-inherit"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${w.callsign} entfernen`)} data-testid="db-writer-remove"${_scopeId}>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent, _scopeId));
											_push(`</button>`);
										} else _push(`<!---->`);
									} else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(w.callsign) + " ", 1), __props.access.canManage ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
										key: 0,
										type: "button",
										class: "cursor-pointer border-0 bg-transparent p-0 text-inherit",
										"aria-label": `${w.callsign} entfernen`,
										"data-testid": "db-writer-remove",
										onClick: ($event) => setWriters((0, vue_exports.unref)(ids).filter((i) => i !== w.id))
									}, [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })], 8, ["aria-label", "onClick"])) : (0, vue_exports.createCommentVNode)("", true)];
								}),
								_: 2
							}, _parent, _scopeId));
						});
						_push(`<!--]-->`);
						if (!__props.access.writers.length) _push(`<span${_scopeId}>niemand</span>`);
						else _push(`<!---->`);
						_push(`</div>`);
						if (__props.access.canManage && (0, vue_exports.unref)(addable).length) {
							_push(`<div class="flex gap-2"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(adding),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(adding) ? adding.value = $event : null,
								as: "select",
								size: "s",
								class: "flex-1",
								"aria-label": "Superuser hinzufügen",
								"data-testid": "db-writer-pick"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<option value=""${_scopeId}> Superuser wählen … </option><!--[-->`);
										ssrRenderList((0, vue_exports.unref)(addable), (c) => {
											_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", String(c.id))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.callsign)}</option>`);
										});
										_push(`<!--]-->`);
									} else return [(0, vue_exports.createVNode)("option", { value: "" }, " Superuser wählen … "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(addable), (c) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: c.id,
											value: String(c.id)
										}, (0, vue_exports.toDisplayString)(c.callsign), 9, ["value"]);
									}), 128))];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								disabled: !(0, vue_exports.unref)(adding),
								"data-testid": "db-writer-add",
								onClick: ($event) => setWriters([...(0, vue_exports.unref)(ids), Number((0, vue_exports.unref)(adding))])
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Hinzufügen `);
									else return [(0, vue_exports.createTextVNode)(" Hinzufügen ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div>`);
						} else _push(`<!---->`);
						_push(`<p class="m-0 text-[12px]"${_scopeId}> Je Änderung höchstens ${(0, server_renderer_exports.ssrInterpolate)(__props.access.limits.maxRows.toLocaleString("de-DE"))} Zeilen; ab ${(0, server_renderer_exports.ssrInterpolate)(__props.access.limits.confirmFrom)} Zeilen oder ohne WHERE den Tabellennamen eintippen. Struktur (CREATE, ALTER, DROP …) ändert nur eine Migration. </p></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("DARF SCHREIBEN")]),
							_: 1
						})]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-muted" }, [
						(0, vue_exports.createVNode)("p", { class: "m-0" }, " Nur diese Personen können den Schreibmodus starten. " + (0, vue_exports.toDisplayString)(__props.access.writers.length ? "Ändern dürfen die Liste nur sie selbst." : "Die Liste ist leer: Der erste Superuser, der sich einträgt, verwaltet sie danach."), 1),
						(0, vue_exports.createVNode)("div", { class: "flex flex-wrap gap-2" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(__props.access.writers, (w) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
								key: w.id,
								variant: "ok",
								"data-testid": "db-writer"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(w.callsign) + " ", 1), __props.access.canManage ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
									key: 0,
									type: "button",
									class: "cursor-pointer border-0 bg-transparent p-0 text-inherit",
									"aria-label": `${w.callsign} entfernen`,
									"data-testid": "db-writer-remove",
									onClick: ($event) => setWriters((0, vue_exports.unref)(ids).filter((i) => i !== w.id))
								}, [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })], 8, ["aria-label", "onClick"])) : (0, vue_exports.createCommentVNode)("", true)]),
								_: 2
							}, 1024);
						}), 128)), !__props.access.writers.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 0 }, "niemand")) : (0, vue_exports.createCommentVNode)("", true)]),
						__props.access.canManage && (0, vue_exports.unref)(addable).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex gap-2"
						}, [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(adding),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(adding) ? adding.value = $event : null,
							as: "select",
							size: "s",
							class: "flex-1",
							"aria-label": "Superuser hinzufügen",
							"data-testid": "db-writer-pick"
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " Superuser wählen … "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(addable), (c) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
									key: c.id,
									value: String(c.id)
								}, (0, vue_exports.toDisplayString)(c.callsign), 9, ["value"]);
							}), 128))]),
							_: 1
						}, 8, ["modelValue", "onUpdate:modelValue"]), (0, vue_exports.createVNode)(Button_default, {
							size: "s",
							disabled: !(0, vue_exports.unref)(adding),
							"data-testid": "db-writer-add",
							onClick: ($event) => setWriters([...(0, vue_exports.unref)(ids), Number((0, vue_exports.unref)(adding))])
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Hinzufügen ")]),
							_: 1
						}, 8, ["disabled", "onClick"])])) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)("p", { class: "m-0 text-[12px]" }, " Je Änderung höchstens " + (0, vue_exports.toDisplayString)(__props.access.limits.maxRows.toLocaleString("de-DE")) + " Zeilen; ab " + (0, vue_exports.toDisplayString)(__props.access.limits.confirmFrom) + " Zeilen oder ohne WHERE den Tabellennamen eintippen. Struktur (CREATE, ALTER, DROP …) ändert nur eine Migration. ", 1)
					])];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
		};
	}
});
// app/components/dev/DbWrites.vue
var _sfc_setup$12 = DbWrites_vue_vue_type_script_setup_true_lang_default.setup;
DbWrites_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbWrites.vue");
	return _sfc_setup$12 ? _sfc_setup$12(props, ctx) : void 0;
};
var DbWrites_default = Object.assign(DbWrites_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbWrites" });
// app/components/dev/DbConnections.vue?vue&type=script&setup=true&lang.ts
var DbConnections_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbConnections",
	__ssrInlineRender: true,
	emits: ["changed"],
	setup(__props, { emit: __emit }) {
		const emit = __emit;
		const toast = useToast();
		const { view, refresh } = useDbConnectionList();
		const form = (0, vue_exports.reactive)({
			open: false,
			key: "",
			label: "",
			host: "",
			port: 3306,
			database: "",
			user: "",
			password: ""
		});
		const ro = (0, vue_exports.reactive)({
			user: "",
			password: ""
		});
		(0, vue_exports.watch)(view, (v) => {
			if (v) Object.assign(ro, {
				user: v.portalRo.user,
				password: ""
			});
		}, { immediate: true });
		function startNew() {
			const d = view.value?.defaults;
			Object.assign(form, {
				open: true,
				key: "",
				label: "",
				host: d?.host ?? "",
				port: d?.port ?? 3306,
				database: "",
				user: "",
				password: ""
			});
		}
		function startEdit(c) {
			Object.assign(form, {
				open: true,
				key: c.key,
				label: c.label,
				host: c.host,
				port: c.port,
				database: c.database,
				user: c.user,
				password: ""
			});
		}
		const busy = (0, vue_exports.ref)("");
		const removing = (0, vue_exports.ref)("");
		async function put(body, done) {
			busy.value = body.target;
			try {
				const res = await $fetch$1("/api/dev/db/connections", {
					method: "PUT",
					body
				});
				toast.add({
					title: done(res),
					color: "success"
				});
				await refresh();
				emit("changed");
				return true;
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
				return false;
			} finally {
				busy.value = "";
			}
		}
		const tested = (res) => `Verbindung klappt und ist gespeichert (${res.tested?.version ?? "?"}, ${res.tested?.tables ?? 0} Tabellen).`;
		async function saveExternal() {
			if (await put({
				target: "external",
				...form.key ? { key: form.key } : {},
				label: form.label,
				host: form.host,
				port: Number(form.port),
				database: form.database,
				user: form.user,
				password: form.password
			}, tested)) form.open = false;
		}
		async function remove(key) {
			removing.value = "";
			if (form.key === key) form.open = false;
			await put({
				target: "external",
				key,
				remove: true
			}, () => "Verbindung entfernt.");
		}
		async function save(target, removeIt = false) {
			await put(removeIt ? {
				target,
				remove: true
			} : {
				target,
				user: ro.user,
				password: ro.password
			}, (res) => removeIt ? "Lese-Benutzer entfernt." : tested(res));
		}
		const locked = (0, vue_exports.computed)(() => !view.value?.canEdit || !view.value.canStore);
		return (_ctx, _push, _parent, _attrs) => {
			if ((0, vue_exports.unref)(view)) {
				_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
					class: "flex flex-col gap-5",
					"data-testid": "db-connections"
				}, _attrs))}>`);
				if (!(0, vue_exports.unref)(view).canStore) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
					variant: "warn",
					title: "NUXT_SECRET_KEY fehlt"
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Ohne Server-Schlüssel lässt sich kein Passwort speichern. `);
						else return [(0, vue_exports.createTextVNode)(" Ohne Server-Schlüssel lässt sich kein Passwort speichern. ")];
					}),
					_: 1
				}, _parent));
				else if (!(0, vue_exports.unref)(view).canEdit) _push(`<p class="m-0 text-[13px] text-ink-muted" data-testid="db-connections-readonly"> Verbindungen ändern nur Personen auf der Schreib-Freigabeliste (Reiter „Änderungen“). </p>`);
				else _push(`<!---->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "db-conn-list" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`WEITERE DATENBANKEN`);
												else return [(0, vue_exports.createTextVNode)("WEITERE DATENBANKEN")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<span class="text-[13px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(view).connections.length)} von ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(view).max)} · MySQL/MariaDB</span><span class="flex-1"${_scopeId}></span>`);
										if ((0, vue_exports.unref)(view).canEdit) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "s",
											disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(busy) !== "" || (0, vue_exports.unref)(form).open || (0, vue_exports.unref)(view).connections.length >= (0, vue_exports.unref)(view).max,
											"data-testid": "db-conn-new",
											onClick: startNew
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` + Verbindung `);
												else return [(0, vue_exports.createTextVNode)(" + Verbindung ")];
											}),
											_: 1
										}, _parent, _scopeId));
										else _push(`<!---->`);
									} else return [
										(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WEITERE DATENBANKEN")]),
											_: 1
										}),
										(0, vue_exports.createVNode)("span", { class: "text-[13px] text-ink-muted" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(view).connections.length) + " von " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(view).max) + " · MySQL/MariaDB", 1),
										(0, vue_exports.createVNode)("span", { class: "flex-1" }),
										(0, vue_exports.unref)(view).canEdit ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
											key: 0,
											size: "s",
											disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(busy) !== "" || (0, vue_exports.unref)(form).open || (0, vue_exports.unref)(view).connections.length >= (0, vue_exports.unref)(view).max,
											"data-testid": "db-conn-new",
											onClick: startNew
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" + Verbindung ")]),
											_: 1
										}, 8, ["disabled"])) : (0, vue_exports.createCommentVNode)("", true)
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<ul class="m-0 flex list-none flex-col p-0"${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(view).connections, (c) => {
								_push(`<li class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3 last:border-b-0" data-testid="db-conn-item"${(0, server_renderer_exports.ssrRenderAttr)("data-key", c.key)}${_scopeId}><div class="flex min-w-0 flex-1 flex-col gap-0.5"${_scopeId}><span class="flex flex-wrap items-center gap-2"${_scopeId}><b class="text-[14px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.label)}</b>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
									size: "s",
									variant: c.broken ? "danger" : "ok",
									"data-testid": "db-conn-state"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(c.broken ? "Passwort nicht lesbar" : "Eingerichtet")}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.broken ? "Passwort nicht lesbar" : "Eingerichtet"), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`</span><span class="truncate font-mono text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.user)}@${(0, server_renderer_exports.ssrInterpolate)(c.host)}:${(0, server_renderer_exports.ssrInterpolate)(c.port)}/${(0, server_renderer_exports.ssrInterpolate)(c.database)} · ?c=${(0, server_renderer_exports.ssrInterpolate)(c.key)}</span>`);
								if (c.broken) _push(`<span class="text-[12px] text-danger-text"${_scopeId}>Der Server-Schlüssel hat sich geändert. Bitte „Bearbeiten“ und das Passwort neu eingeben.</span>`);
								else _push(`<!---->`);
								_push(`</div>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									to: { query: {
										c: c.key,
										tab: "daten"
									} },
									"data-testid": "db-conn-open"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Öffnen `);
										else return [(0, vue_exports.createTextVNode)(" Öffnen ")];
									}),
									_: 2
								}, _parent, _scopeId));
								if ((0, vue_exports.unref)(view).canEdit) {
									_push(`<!--[-->`);
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										variant: "ghost",
										disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(busy) !== "",
										"data-testid": "db-conn-edit",
										onClick: ($event) => startEdit(c)
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` Bearbeiten `);
											else return [(0, vue_exports.createTextVNode)(" Bearbeiten ")];
										}),
										_: 2
									}, _parent, _scopeId));
									if ((0, vue_exports.unref)(removing) !== c.key) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										variant: "ghost",
										disabled: (0, vue_exports.unref)(busy) !== "",
										"data-testid": "db-conn-remove",
										onClick: ($event) => removing.value = c.key
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` Entfernen `);
											else return [(0, vue_exports.createTextVNode)(" Entfernen ")];
										}),
										_: 2
									}, _parent, _scopeId));
									else _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										variant: "danger",
										disabled: (0, vue_exports.unref)(busy) !== "",
										"data-testid": "db-conn-remove-confirm",
										onClick: ($event) => remove(c.key)
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` Wirklich entfernen `);
											else return [(0, vue_exports.createTextVNode)(" Wirklich entfernen ")];
										}),
										_: 2
									}, _parent, _scopeId));
									_push(`<!--]-->`);
								} else _push(`<!---->`);
								_push(`</li>`);
							});
							_push(`<!--]-->`);
							if (!(0, vue_exports.unref)(view).connections.length && !(0, vue_exports.unref)(form).open) _push(`<li class="px-5 py-4 text-[13px] text-ink-muted"${_scopeId}> Noch keine. „+ Verbindung“ legt eine an, zum Beispiel die Arma-3-Datenbank. </li>`);
							else _push(`<!---->`);
							_push(`</ul>`);
							if ((0, vue_exports.unref)(form).open) {
								_push(`<div class="flex flex-col gap-3 border-t border-line px-5 py-4 text-[13px] text-ink-muted" data-testid="db-conn-form"${_scopeId}><p class="m-0"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(form).key ? `„${(0, vue_exports.unref)(form).label || (0, vue_exports.unref)(form).key}“ ändern.` : "Neue Verbindung.")} Nur MySQL oder MariaDB. Vorgabe ist derselbe Server wie das Portal. Lesen und Schreiben laufen mit diesem Benutzer, Schreiben nur im Schreibmodus. Das Protokoll steht in der Portal-Datenbank. </p><div class="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
									label: "Name (für Umschalter und Protokoll)",
									size: "s",
									class: "sm:col-span-2"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).label,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).label = $event,
											size: "s",
											maxlength: "40",
											autocomplete: "off",
											"data-testid": "db-conn-label"
										}, null, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).label,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).label = $event,
											size: "s",
											maxlength: "40",
											autocomplete: "off",
											"data-testid": "db-conn-label"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])];
									}),
									_: 1
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
									label: "Server",
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).host,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).host = $event,
											size: "s",
											autocomplete: "off",
											"data-testid": "db-conn-host"
										}, null, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).host,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).host = $event,
											size: "s",
											autocomplete: "off",
											"data-testid": "db-conn-host"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])];
									}),
									_: 1
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
									label: "Port",
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).port,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).port = $event,
											size: "s",
											type: "number",
											"data-testid": "db-conn-port"
										}, null, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).port,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).port = $event,
											size: "s",
											type: "number",
											"data-testid": "db-conn-port"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])];
									}),
									_: 1
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
									label: "Datenbank",
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).database,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).database = $event,
											size: "s",
											autocomplete: "off",
											"data-testid": "db-conn-database"
										}, null, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).database,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).database = $event,
											size: "s",
											autocomplete: "off",
											"data-testid": "db-conn-database"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])];
									}),
									_: 1
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
									label: "Benutzer",
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).user,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).user = $event,
											size: "s",
											autocomplete: "off",
											"data-testid": "db-conn-user"
										}, null, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).user,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).user = $event,
											size: "s",
											autocomplete: "off",
											"data-testid": "db-conn-user"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])];
									}),
									_: 1
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
									label: "Passwort",
									size: "s",
									hint: (0, vue_exports.unref)(form).key ? "Leer lassen = bisheriges behalten (gleicher Benutzer)" : void 0,
									class: "sm:col-span-2"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).password,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).password = $event,
											size: "s",
											type: "password",
											autocomplete: "new-password",
											"data-testid": "db-conn-password"
										}, null, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).password,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).password = $event,
											size: "s",
											type: "password",
											autocomplete: "new-password",
											"data-testid": "db-conn-password"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`</div><div class="flex justify-end gap-3"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									variant: "ghost",
									disabled: (0, vue_exports.unref)(busy) !== "",
									"data-testid": "db-conn-cancel",
									onClick: ($event) => (0, vue_exports.unref)(form).open = false
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Abbrechen `);
										else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
									}),
									_: 1
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									variant: "primary",
									disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(busy) !== "" || !(0, vue_exports.unref)(form).label.trim() || !(0, vue_exports.unref)(form).host || !(0, vue_exports.unref)(form).database || !(0, vue_exports.unref)(form).user,
									"data-testid": "db-conn-save",
									onClick: saveExternal
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(busy) === "external" ? "Prüfe …" : "Prüfen und speichern")}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy) === "external" ? "Prüfe …" : "Prüfen und speichern"), 1)];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`</div></div>`);
							} else _push(`<!---->`);
						} else return [
							(0, vue_exports.createVNode)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)(() => [
									(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WEITERE DATENBANKEN")]),
										_: 1
									}),
									(0, vue_exports.createVNode)("span", { class: "text-[13px] text-ink-muted" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(view).connections.length) + " von " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(view).max) + " · MySQL/MariaDB", 1),
									(0, vue_exports.createVNode)("span", { class: "flex-1" }),
									(0, vue_exports.unref)(view).canEdit ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 0,
										size: "s",
										disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(busy) !== "" || (0, vue_exports.unref)(form).open || (0, vue_exports.unref)(view).connections.length >= (0, vue_exports.unref)(view).max,
										"data-testid": "db-conn-new",
										onClick: startNew
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" + Verbindung ")]),
										_: 1
									}, 8, ["disabled"])) : (0, vue_exports.createCommentVNode)("", true)
								]),
								_: 1
							}),
							(0, vue_exports.createVNode)("ul", { class: "m-0 flex list-none flex-col p-0" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(view).connections, (c) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
									key: c.key,
									class: "flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3 last:border-b-0",
									"data-testid": "db-conn-item",
									"data-key": c.key
								}, [
									(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-1 flex-col gap-0.5" }, [
										(0, vue_exports.createVNode)("span", { class: "flex flex-wrap items-center gap-2" }, [(0, vue_exports.createVNode)("b", { class: "text-[14px] text-ink" }, (0, vue_exports.toDisplayString)(c.label), 1), (0, vue_exports.createVNode)(Chip_default, {
											size: "s",
											variant: c.broken ? "danger" : "ok",
											"data-testid": "db-conn-state"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.broken ? "Passwort nicht lesbar" : "Eingerichtet"), 1)]),
											_: 2
										}, 1032, ["variant"])]),
										(0, vue_exports.createVNode)("span", { class: "truncate font-mono text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)(c.user) + "@" + (0, vue_exports.toDisplayString)(c.host) + ":" + (0, vue_exports.toDisplayString)(c.port) + "/" + (0, vue_exports.toDisplayString)(c.database) + " · ?c=" + (0, vue_exports.toDisplayString)(c.key), 1),
										c.broken ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
											key: 0,
											class: "text-[12px] text-danger-text"
										}, "Der Server-Schlüssel hat sich geändert. Bitte „Bearbeiten“ und das Passwort neu eingeben.")) : (0, vue_exports.createCommentVNode)("", true)
									]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										to: { query: {
											c: c.key,
											tab: "daten"
										} },
										"data-testid": "db-conn-open"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Öffnen ")]),
										_: 1
									}, 8, ["to"]),
									(0, vue_exports.unref)(view).canEdit ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										variant: "ghost",
										disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(busy) !== "",
										"data-testid": "db-conn-edit",
										onClick: ($event) => startEdit(c)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Bearbeiten ")]),
										_: 1
									}, 8, ["disabled", "onClick"]), (0, vue_exports.unref)(removing) !== c.key ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 0,
										size: "s",
										variant: "ghost",
										disabled: (0, vue_exports.unref)(busy) !== "",
										"data-testid": "db-conn-remove",
										onClick: ($event) => removing.value = c.key
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Entfernen ")]),
										_: 1
									}, 8, ["disabled", "onClick"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 1,
										size: "s",
										variant: "danger",
										disabled: (0, vue_exports.unref)(busy) !== "",
										"data-testid": "db-conn-remove-confirm",
										onClick: ($event) => remove(c.key)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wirklich entfernen ")]),
										_: 1
									}, 8, ["disabled", "onClick"]))], 64)) : (0, vue_exports.createCommentVNode)("", true)
								], 8, ["data-key"]);
							}), 128)), !(0, vue_exports.unref)(view).connections.length && !(0, vue_exports.unref)(form).open ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
								key: 0,
								class: "px-5 py-4 text-[13px] text-ink-muted"
							}, " Noch keine. „+ Verbindung“ legt eine an, zum Beispiel die Arma-3-Datenbank. ")) : (0, vue_exports.createCommentVNode)("", true)]),
							(0, vue_exports.unref)(form).open ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: 0,
								class: "flex flex-col gap-3 border-t border-line px-5 py-4 text-[13px] text-ink-muted",
								"data-testid": "db-conn-form"
							}, [
								(0, vue_exports.createVNode)("p", { class: "m-0" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(form).key ? `„${(0, vue_exports.unref)(form).label || (0, vue_exports.unref)(form).key}“ ändern.` : "Neue Verbindung.") + " Nur MySQL oder MariaDB. Vorgabe ist derselbe Server wie das Portal. Lesen und Schreiben laufen mit diesem Benutzer, Schreiben nur im Schreibmodus. Das Protokoll steht in der Portal-Datenbank. ", 1),
								(0, vue_exports.createVNode)("div", { class: "grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" }, [
									(0, vue_exports.createVNode)(Field_default, {
										label: "Name (für Umschalter und Protokoll)",
										size: "s",
										class: "sm:col-span-2"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).label,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).label = $event,
											size: "s",
											maxlength: "40",
											autocomplete: "off",
											"data-testid": "db-conn-label"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
										_: 1
									}),
									(0, vue_exports.createVNode)(Field_default, {
										label: "Server",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).host,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).host = $event,
											size: "s",
											autocomplete: "off",
											"data-testid": "db-conn-host"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
										_: 1
									}),
									(0, vue_exports.createVNode)(Field_default, {
										label: "Port",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).port,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).port = $event,
											size: "s",
											type: "number",
											"data-testid": "db-conn-port"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
										_: 1
									}),
									(0, vue_exports.createVNode)(Field_default, {
										label: "Datenbank",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).database,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).database = $event,
											size: "s",
											autocomplete: "off",
											"data-testid": "db-conn-database"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
										_: 1
									}),
									(0, vue_exports.createVNode)(Field_default, {
										label: "Benutzer",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).user,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).user = $event,
											size: "s",
											autocomplete: "off",
											"data-testid": "db-conn-user"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
										_: 1
									}),
									(0, vue_exports.createVNode)(Field_default, {
										label: "Passwort",
										size: "s",
										hint: (0, vue_exports.unref)(form).key ? "Leer lassen = bisheriges behalten (gleicher Benutzer)" : void 0,
										class: "sm:col-span-2"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(form).password,
											"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).password = $event,
											size: "s",
											type: "password",
											autocomplete: "new-password",
											"data-testid": "db-conn-password"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
										_: 1
									}, 8, ["hint"])
								]),
								(0, vue_exports.createVNode)("div", { class: "flex justify-end gap-3" }, [(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									variant: "ghost",
									disabled: (0, vue_exports.unref)(busy) !== "",
									"data-testid": "db-conn-cancel",
									onClick: ($event) => (0, vue_exports.unref)(form).open = false
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
									_: 1
								}, 8, ["disabled", "onClick"]), (0, vue_exports.createVNode)(Button_default, {
									size: "s",
									variant: "primary",
									disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(busy) !== "" || !(0, vue_exports.unref)(form).label.trim() || !(0, vue_exports.unref)(form).host || !(0, vue_exports.unref)(form).database || !(0, vue_exports.unref)(form).user,
									"data-testid": "db-conn-save",
									onClick: saveExternal
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy) === "external" ? "Prüfe …" : "Prüfen und speichern"), 1)]),
									_: 1
								}, 8, ["disabled"])])
							])) : (0, vue_exports.createCommentVNode)("", true)
						];
					}),
					_: 1
				}, _parent));
				_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "db-conn-card-ro" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`PORTAL · LESE-BENUTZER`);
												else return [(0, vue_exports.createTextVNode)("PORTAL · LESE-BENUTZER")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<span class="text-[13px] text-ink-muted" data-testid="db-conn-ro-state"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(view).portalRo.source === "env" ? "Aus der Umgebung (NUXT_DATABASE_RO_URL), geht vor" : (0, vue_exports.unref)(view).portalRo.source === "portal" ? (0, vue_exports.unref)(view).portalRo.broken ? "Passwort nicht mehr lesbar, bitte neu eingeben" : `Im Portal hinterlegt: ${(0, vue_exports.unref)(view).portalRo.user}` : "Keiner, Abfragen laufen als Portal-Benutzer in einer READ-ONLY-Transaktion")}</span><span class="flex-1"${_scopeId}></span>`);
										if ((0, vue_exports.unref)(view).portalRo.source === "portal" && (0, vue_exports.unref)(view).canEdit) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "s",
											variant: "ghost",
											disabled: (0, vue_exports.unref)(busy) !== "",
											"data-testid": "db-conn-ro-remove",
											onClick: ($event) => save("portalRo", true)
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Entfernen `);
												else return [(0, vue_exports.createTextVNode)(" Entfernen ")];
											}),
											_: 1
										}, _parent, _scopeId));
										else _push(`<!---->`);
									} else return [
										(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("PORTAL · LESE-BENUTZER")]),
											_: 1
										}),
										(0, vue_exports.createVNode)("span", {
											class: "text-[13px] text-ink-muted",
											"data-testid": "db-conn-ro-state"
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(view).portalRo.source === "env" ? "Aus der Umgebung (NUXT_DATABASE_RO_URL), geht vor" : (0, vue_exports.unref)(view).portalRo.source === "portal" ? (0, vue_exports.unref)(view).portalRo.broken ? "Passwort nicht mehr lesbar, bitte neu eingeben" : `Im Portal hinterlegt: ${(0, vue_exports.unref)(view).portalRo.user}` : "Keiner, Abfragen laufen als Portal-Benutzer in einer READ-ONLY-Transaktion"), 1),
										(0, vue_exports.createVNode)("span", { class: "flex-1" }),
										(0, vue_exports.unref)(view).portalRo.source === "portal" && (0, vue_exports.unref)(view).canEdit ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
											key: 0,
											size: "s",
											variant: "ghost",
											disabled: (0, vue_exports.unref)(busy) !== "",
											"data-testid": "db-conn-ro-remove",
											onClick: ($event) => save("portalRo", true)
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Entfernen ")]),
											_: 1
										}, 8, ["disabled", "onClick"])) : (0, vue_exports.createCommentVNode)("", true)
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<div class="flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-muted"${_scopeId}><p class="m-0"${_scopeId}> Ein Datenbank-Benutzer nur mit SELECT-Recht auf die Portal-Datenbank (in Plesk anlegen). Gleicher Server und gleiche Datenbank wie das Portal, nur andere Zugangsdaten. </p><div class="flex flex-wrap items-end gap-3"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Benutzer",
								size: "s",
								class: "min-w-48 flex-1"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										modelValue: (0, vue_exports.unref)(ro).user,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(ro).user = $event,
										size: "s",
										disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(view).portalRo.source === "env",
										autocomplete: "off",
										"data-testid": "db-conn-ro-user"
									}, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										modelValue: (0, vue_exports.unref)(ro).user,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(ro).user = $event,
										size: "s",
										disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(view).portalRo.source === "env",
										autocomplete: "off",
										"data-testid": "db-conn-ro-user"
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"disabled"
									])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Passwort",
								size: "s",
								class: "min-w-48 flex-1"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										modelValue: (0, vue_exports.unref)(ro).password,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(ro).password = $event,
										size: "s",
										type: "password",
										disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(view).portalRo.source === "env",
										autocomplete: "new-password",
										"data-testid": "db-conn-ro-password"
									}, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										modelValue: (0, vue_exports.unref)(ro).password,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(ro).password = $event,
										size: "s",
										type: "password",
										disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(view).portalRo.source === "env",
										autocomplete: "new-password",
										"data-testid": "db-conn-ro-password"
									}, null, 8, [
										"modelValue",
										"onUpdate:modelValue",
										"disabled"
									])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								variant: "primary",
								disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(busy) !== "" || !(0, vue_exports.unref)(ro).user || (0, vue_exports.unref)(view).portalRo.source === "env",
								"data-testid": "db-conn-ro-save",
								onClick: ($event) => save("portalRo")
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(busy) === "portalRo" ? "Prüfe …" : "Prüfen und speichern")}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy) === "portalRo" ? "Prüfe …" : "Prüfen und speichern"), 1)];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div></div>`);
						} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("PORTAL · LESE-BENUTZER")]),
									_: 1
								}),
								(0, vue_exports.createVNode)("span", {
									class: "text-[13px] text-ink-muted",
									"data-testid": "db-conn-ro-state"
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(view).portalRo.source === "env" ? "Aus der Umgebung (NUXT_DATABASE_RO_URL), geht vor" : (0, vue_exports.unref)(view).portalRo.source === "portal" ? (0, vue_exports.unref)(view).portalRo.broken ? "Passwort nicht mehr lesbar, bitte neu eingeben" : `Im Portal hinterlegt: ${(0, vue_exports.unref)(view).portalRo.user}` : "Keiner, Abfragen laufen als Portal-Benutzer in einer READ-ONLY-Transaktion"), 1),
								(0, vue_exports.createVNode)("span", { class: "flex-1" }),
								(0, vue_exports.unref)(view).portalRo.source === "portal" && (0, vue_exports.unref)(view).canEdit ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
									key: 0,
									size: "s",
									variant: "ghost",
									disabled: (0, vue_exports.unref)(busy) !== "",
									"data-testid": "db-conn-ro-remove",
									onClick: ($event) => save("portalRo", true)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Entfernen ")]),
									_: 1
								}, 8, ["disabled", "onClick"])) : (0, vue_exports.createCommentVNode)("", true)
							]),
							_: 1
						}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-muted" }, [(0, vue_exports.createVNode)("p", { class: "m-0" }, " Ein Datenbank-Benutzer nur mit SELECT-Recht auf die Portal-Datenbank (in Plesk anlegen). Gleicher Server und gleiche Datenbank wie das Portal, nur andere Zugangsdaten. "), (0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-end gap-3" }, [
							(0, vue_exports.createVNode)(Field_default, {
								label: "Benutzer",
								size: "s",
								class: "min-w-48 flex-1"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(ro).user,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(ro).user = $event,
									size: "s",
									disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(view).portalRo.source === "env",
									autocomplete: "off",
									"data-testid": "db-conn-ro-user"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"disabled"
								])]),
								_: 1
							}),
							(0, vue_exports.createVNode)(Field_default, {
								label: "Passwort",
								size: "s",
								class: "min-w-48 flex-1"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(ro).password,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(ro).password = $event,
									size: "s",
									type: "password",
									disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(view).portalRo.source === "env",
									autocomplete: "new-password",
									"data-testid": "db-conn-ro-password"
								}, null, 8, [
									"modelValue",
									"onUpdate:modelValue",
									"disabled"
								])]),
								_: 1
							}),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "primary",
								disabled: (0, vue_exports.unref)(locked) || (0, vue_exports.unref)(busy) !== "" || !(0, vue_exports.unref)(ro).user || (0, vue_exports.unref)(view).portalRo.source === "env",
								"data-testid": "db-conn-ro-save",
								onClick: ($event) => save("portalRo")
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy) === "portalRo" ? "Prüfe …" : "Prüfen und speichern"), 1)]),
								_: 1
							}, 8, ["disabled", "onClick"])
						])])];
					}),
					_: 1
				}, _parent));
				_push(`</div>`);
			} else _push(`<!---->`);
		};
	}
});
// app/components/dev/DbConnections.vue
var _sfc_setup$11 = DbConnections_vue_vue_type_script_setup_true_lang_default.setup;
DbConnections_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbConnections.vue");
	return _sfc_setup$11 ? _sfc_setup$11(props, ctx) : void 0;
};
var DbConnections_default = Object.assign(DbConnections_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbConnections" });
// app/components/dev/DbLog.vue?vue&type=script&setup=true&lang.ts
var DbLog_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbLog",
	__ssrInlineRender: true,
	props: { compact: {
		type: Boolean,
		default: false
	} },
	emits: ["all"],
	setup(__props, { expose: __expose, emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const { labelOf } = useDbConnectionList();
		const kind = (0, vue_exports.ref)("");
		const member = (0, vue_exports.ref)("");
		const q = (0, vue_exports.ref)("");
		const qDebounced = (0, vue_exports.ref)("");
		let qTimer;
		(0, vue_exports.watch)(q, (v) => {
			clearTimeout(qTimer);
			qTimer = setTimeout(() => qDebounced.value = v, 300);
		});
		const entries = (0, vue_exports.ref)([]);
		const people = (0, vue_exports.ref)([]);
		const more = (0, vue_exports.ref)(false);
		const loading = (0, vue_exports.ref)(false);
		const error = (0, vue_exports.ref)("");
		const open = (0, vue_exports.ref)(null);
		async function load(append = false) {
			loading.value = true;
			error.value = "";
			try {
				const query = {};
				if (kind.value) query.kind = kind.value;
				if (member.value) query.member = member.value;
				if (qDebounced.value.trim()) query.q = qDebounced.value.trim();
				if (append && entries.value.length) query.before = entries.value.at(-1).id;
				const page = await $fetch$1("/api/dev/db/log", { query });
				entries.value = append ? [...entries.value, ...page.entries] : page.entries;
				more.value = page.more;
				people.value = page.people;
			} catch (e) {
				error.value = apiError(e).message;
			} finally {
				loading.value = false;
			}
		}
		(0, vue_exports.watch)([
			kind,
			member,
			qDebounced
		], () => load());
		__expose({ reload: () => load() });
		const shown = (0, vue_exports.computed)(() => props.compact ? entries.value.slice(0, 6) : entries.value);
		const label = (k) => DB_LOG_LABEL[k] ?? k;
		function variant(k) {
			if (k === "blocked" || k === "error") return "danger";
			if (k === "refused") return "pending";
			if (k === "browse") return "muted";
			return "ok";
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, (0, vue_exports.mergeProps)({ "data-testid": "db-log" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.compact ? "ZULETZT" : "PROTOKOLL")}`);
											else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.compact ? "ZULETZT" : "PROTOKOLL"), 1)];
										}),
										_: 1
									}, _parent, _scopeId));
									_push(`<span class="text-[12px] text-ink-muted"${_scopeId}>alle Abfragen, 180 Tage, nicht löschbar</span><span class="flex-1"${_scopeId}></span>`);
									if (__props.compact) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										variant: "ghost",
										"data-testid": "db-log-all",
										onClick: ($event) => emit("all")
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) {
												_push(` Ganzes Protokoll `);
												_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
											} else return [(0, vue_exports.createTextVNode)(" Ganzes Protokoll "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })];
										}),
										_: 1
									}, _parent, _scopeId));
									else _push(`<!---->`);
								} else return [
									(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.compact ? "ZULETZT" : "PROTOKOLL"), 1)]),
										_: 1
									}),
									(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, "alle Abfragen, 180 Tage, nicht löschbar"),
									(0, vue_exports.createVNode)("span", { class: "flex-1" }),
									__props.compact ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 0,
										size: "s",
										variant: "ghost",
										"data-testid": "db-log-all",
										onClick: ($event) => emit("all")
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Ganzes Protokoll "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })]),
										_: 1
									}, 8, ["onClick"])) : (0, vue_exports.createCommentVNode)("", true)
								];
							}),
							_: 1
						}, _parent, _scopeId));
						if (!__props.compact) {
							_push(`<div class="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(kind),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(kind) ? kind.value = $event : null,
								as: "select",
								size: "s",
								"aria-label": "Art",
								"data-testid": "db-log-kind"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<option value=""${_scopeId}> Alle Arten </option><!--[-->`);
										ssrRenderList((0, vue_exports.unref)(DB_LOG_KINDS), (k) => {
											_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", k)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(DB_LOG_LABEL)[k])}</option>`);
										});
										_push(`<!--]-->`);
									} else return [(0, vue_exports.createVNode)("option", { value: "" }, " Alle Arten "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(DB_LOG_KINDS), (k) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: k,
											value: k
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(DB_LOG_LABEL)[k]), 9, ["value"]);
									}), 128))];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(member),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(member) ? member.value = $event : null,
								as: "select",
								size: "s",
								"aria-label": "Person",
								"data-testid": "db-log-member"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<option value=""${_scopeId}> Alle Personen </option><!--[-->`);
										ssrRenderList((0, vue_exports.unref)(people), (p) => {
											_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", String(p.id))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(p.callsign)}</option>`);
										});
										_push(`<!--]-->`);
									} else return [(0, vue_exports.createVNode)("option", { value: "" }, " Alle Personen "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(people), (p) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: p.id,
											value: String(p.id)
										}, (0, vue_exports.toDisplayString)(p.callsign), 9, ["value"]);
									}), 128))];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(q),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
								size: "s",
								class: "w-64",
								placeholder: "In Anweisungen suchen …",
								"aria-label": "Im Protokoll suchen",
								"data-testid": "db-log-search"
							}, null, _parent, _scopeId));
							_push(`</div>`);
						} else _push(`<!---->`);
						if ((0, vue_exports.unref)(error)) _push(`<p class="m-0 px-4 py-3 text-[13px] text-danger-text"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(error))}</p>`);
						else if (!(0, vue_exports.unref)(loading) && !(0, vue_exports.unref)(shown).length) _push(`<p class="m-0 px-4 py-5 text-[13px] text-ink-muted" data-testid="db-log-empty"${_scopeId}> Noch keine Abfragen${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(kind) || (0, vue_exports.unref)(member) || (0, vue_exports.unref)(q) ? " zu diesem Filter" : "")}. </p>`);
						else {
							_push(`<ul class="m-0 list-none p-0"${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(shown), (e) => {
								_push(`<li class="border-b border-line last:border-b-0"${(0, server_renderer_exports.ssrRenderAttr)("data-kind", e.kind)} data-testid="db-log-entry"${_scopeId}><button type="button" class="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 border-0 bg-transparent px-4 py-2.5 text-left hover:bg-surface-100 min-[900px]:grid-cols-[150px_110px_96px_minmax(0,1fr)_auto]"${(0, server_renderer_exports.ssrRenderAttr)("aria-expanded", (0, vue_exports.unref)(open) === e.id)}${_scopeId}><span class="font-mono text-[11.5px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(e.at))}</span><span class="text-[13px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(e.callsign ?? "–")}</span><span class="flex flex-wrap gap-1"${_scopeId}>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
									size: "s",
									variant: variant(e.kind)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(label(e.kind))}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(label(e.kind)), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
								if (e.connection !== "portal") _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
									size: "s",
									variant: "muted",
									"data-testid": "db-log-conn"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(labelOf)(e.connection))}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(labelOf)(e.connection)), 1)];
									}),
									_: 2
								}, _parent, _scopeId));
								else _push(`<!---->`);
								_push(`</span><code class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(open) === e.id ? "whitespace-pre-wrap break-all" : "", "min-w-0 truncate font-mono text-[12px] text-ink-soft"])}" data-testid="db-log-sql"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(e.statement)}</code><span class="font-mono text-[11px] whitespace-nowrap text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(e.rows != null ? `${e.rows} Z.` : "")}${(0, server_renderer_exports.ssrInterpolate)(e.durationMs != null ? ` · ${e.durationMs} ms` : "")}</span></button>`);
								if (e.note && ((0, vue_exports.unref)(open) === e.id || e.kind === "refused" || e.kind === "blocked" || e.kind === "error")) _push(`<p class="m-0 px-4 pb-2.5 text-[12px] text-ink-muted min-[900px]:pl-[372px]" data-testid="db-log-note"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(e.note)}</p>`);
								else _push(`<!---->`);
								_push(`</li>`);
							});
							_push(`<!--]--></ul>`);
						}
						if (!__props.compact && (0, vue_exports.unref)(more)) {
							_push(`<div class="border-t border-line px-4 py-3"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								disabled: (0, vue_exports.unref)(loading),
								"data-testid": "db-log-more",
								onClick: ($event) => load(true)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Ältere laden `);
									else return [(0, vue_exports.createTextVNode)(" Ältere laden ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div>`);
						} else _push(`<!---->`);
					} else return [
						(0, vue_exports.createVNode)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.compact ? "ZULETZT" : "PROTOKOLL"), 1)]),
									_: 1
								}),
								(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, "alle Abfragen, 180 Tage, nicht löschbar"),
								(0, vue_exports.createVNode)("span", { class: "flex-1" }),
								__props.compact ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
									key: 0,
									size: "s",
									variant: "ghost",
									"data-testid": "db-log-all",
									onClick: ($event) => emit("all")
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Ganzes Protokoll "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })]),
									_: 1
								}, 8, ["onClick"])) : (0, vue_exports.createCommentVNode)("", true)
							]),
							_: 1
						}),
						!__props.compact ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex flex-wrap items-center gap-2 border-b border-line px-4 py-3"
						}, [
							(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(kind),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(kind) ? kind.value = $event : null,
								as: "select",
								size: "s",
								"aria-label": "Art",
								"data-testid": "db-log-kind"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " Alle Arten "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(DB_LOG_KINDS), (k) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: k,
										value: k
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(DB_LOG_LABEL)[k]), 9, ["value"]);
								}), 128))]),
								_: 1
							}, 8, ["modelValue", "onUpdate:modelValue"]),
							(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(member),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(member) ? member.value = $event : null,
								as: "select",
								size: "s",
								"aria-label": "Person",
								"data-testid": "db-log-member"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " Alle Personen "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(people), (p) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: p.id,
										value: String(p.id)
									}, (0, vue_exports.toDisplayString)(p.callsign), 9, ["value"]);
								}), 128))]),
								_: 1
							}, 8, ["modelValue", "onUpdate:modelValue"]),
							(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(q),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
								size: "s",
								class: "w-64",
								placeholder: "In Anweisungen suchen …",
								"aria-label": "Im Protokoll suchen",
								"data-testid": "db-log-search"
							}, null, 8, ["modelValue", "onUpdate:modelValue"])
						])) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(error) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 1,
							class: "m-0 px-4 py-3 text-[13px] text-danger-text"
						}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(error)), 1)) : !(0, vue_exports.unref)(loading) && !(0, vue_exports.unref)(shown).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 2,
							class: "m-0 px-4 py-5 text-[13px] text-ink-muted",
							"data-testid": "db-log-empty"
						}, " Noch keine Abfragen" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(kind) || (0, vue_exports.unref)(member) || (0, vue_exports.unref)(q) ? " zu diesem Filter" : "") + ". ", 1)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
							key: 3,
							class: "m-0 list-none p-0"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(shown), (e) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
								key: e.id,
								class: "border-b border-line last:border-b-0",
								"data-kind": e.kind,
								"data-testid": "db-log-entry"
							}, [(0, vue_exports.createVNode)("button", {
								type: "button",
								class: "grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 border-0 bg-transparent px-4 py-2.5 text-left hover:bg-surface-100 min-[900px]:grid-cols-[150px_110px_96px_minmax(0,1fr)_auto]",
								"aria-expanded": (0, vue_exports.unref)(open) === e.id,
								onClick: ($event) => open.value = (0, vue_exports.unref)(open) === e.id ? null : e.id
							}, [
								(0, vue_exports.createVNode)("span", { class: "font-mono text-[11.5px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)(e.at)), 1),
								(0, vue_exports.createVNode)("span", { class: "text-[13px] text-ink" }, (0, vue_exports.toDisplayString)(e.callsign ?? "–"), 1),
								(0, vue_exports.createVNode)("span", { class: "flex flex-wrap gap-1" }, [(0, vue_exports.createVNode)(Chip_default, {
									size: "s",
									variant: variant(e.kind)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(label(e.kind)), 1)]),
									_: 2
								}, 1032, ["variant"]), e.connection !== "portal" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
									key: 0,
									size: "s",
									variant: "muted",
									"data-testid": "db-log-conn"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(labelOf)(e.connection)), 1)]),
									_: 2
								}, 1024)) : (0, vue_exports.createCommentVNode)("", true)]),
								(0, vue_exports.createVNode)("code", {
									class: ["min-w-0 truncate font-mono text-[12px] text-ink-soft", (0, vue_exports.unref)(open) === e.id ? "whitespace-pre-wrap break-all" : ""],
									"data-testid": "db-log-sql"
								}, (0, vue_exports.toDisplayString)(e.statement), 3),
								(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] whitespace-nowrap text-ink-dim" }, (0, vue_exports.toDisplayString)(e.rows != null ? `${e.rows} Z.` : "") + (0, vue_exports.toDisplayString)(e.durationMs != null ? ` · ${e.durationMs} ms` : ""), 1)
							], 8, ["aria-expanded", "onClick"]), e.note && ((0, vue_exports.unref)(open) === e.id || e.kind === "refused" || e.kind === "blocked" || e.kind === "error") ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 px-4 pb-2.5 text-[12px] text-ink-muted min-[900px]:pl-[372px]",
								"data-testid": "db-log-note"
							}, (0, vue_exports.toDisplayString)(e.note), 1)) : (0, vue_exports.createCommentVNode)("", true)], 8, ["data-kind"]);
						}), 128))])),
						!__props.compact && (0, vue_exports.unref)(more) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 4,
							class: "border-t border-line px-4 py-3"
						}, [(0, vue_exports.createVNode)(Button_default, {
							size: "s",
							disabled: (0, vue_exports.unref)(loading),
							"data-testid": "db-log-more",
							onClick: ($event) => load(true)
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Ältere laden ")]),
							_: 1
						}, 8, ["disabled", "onClick"])])) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/components/dev/DbLog.vue
var _sfc_setup$10 = DbLog_vue_vue_type_script_setup_true_lang_default.setup;
DbLog_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbLog.vue");
	return _sfc_setup$10 ? _sfc_setup$10(props, ctx) : void 0;
};
var DbLog_default = Object.assign(DbLog_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbLog" });
// app/components/dev/DbStorage.vue?vue&type=script&setup=true&lang.ts
var FORECAST_WEEKS = 8;
var DbStorage_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbStorage",
	__ssrInlineRender: true,
	props: { data: {} },
	emits: ["saved"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		/** Farbe je Bereich (Balken und Legende) */
		const AREA_BG = {
			galerie: "bg-accent",
			bilder: "bg-warn",
			missionen: "bg-ok-text",
			akten: "bg-gold-text",
			protokolle: "bg-ink-dim",
			sonstiges: "bg-line-strong"
		};
		const pct = (share) => `${Math.round(share * 100).toLocaleString("de-DE")} %`;
		const pctDigits = (share) => `${(share * 100).toLocaleString("de-DE", { maximumFractionDigits: share < .1 ? 1 : 0 })} %`;
		const sum = (0, vue_exports.computed)(() => props.data.summary);
		const quotaBytes = (0, vue_exports.computed)(() => sum.value.quota.dbMb ? mbToBytes(sum.value.quota.dbMb) : null);
		/** Breite eines Bereichs im Balken: Anteil am Kontingent, ohne Kontingent Anteil an der Belegung */
		const scale = (0, vue_exports.computed)(() => Math.max(quotaBytes.value ?? 0, sum.value.totalBytes) || 1);
		const shareState = (0, vue_exports.computed)(() => sum.value.share === null ? "none" : sum.value.share >= 1 ? "err" : sum.value.share >= .8 ? "warn" : "ok");
		const editing = (0, vue_exports.ref)(false);
		const form = (0, vue_exports.reactive)({
			dbMb: "",
			webMb: ""
		});
		const formError = (0, vue_exports.ref)("");
		const saving = (0, vue_exports.ref)(false);
		function startEdit() {
			form.dbMb = sum.value.quota.dbMb ?? "";
			form.webMb = sum.value.quota.webMb ?? "";
			formError.value = "";
			editing.value = true;
		}
		const toNumber = (v) => String(v).trim() === "" ? null : Number(String(v).replace(",", "."));
		const toast = useToast();
		async function save() {
			const dbMb = toNumber(form.dbMb);
			const webMb = toNumber(form.webMb);
			for (const v of [dbMb, webMb]) if (v !== null && (!Number.isFinite(v) || v < 1)) {
				formError.value = "Bitte ganze MB eintragen (z. B. 5120 für 5 GB) oder das Feld leer lassen.";
				return;
			}
			saving.value = true;
			try {
				await $fetch$1("/api/dev/database/quota", {
					method: "PUT",
					body: {
						dbMb: dbMb === null ? null : Math.round(dbMb),
						webMb: webMb === null ? null : Math.round(webMb)
					}
				});
				editing.value = false;
				toast.add({
					title: "Kontingent gespeichert.",
					color: "success"
				});
				emit("saved");
			} catch (e) {
				formError.value = apiError(e).message;
			} finally {
				saving.value = false;
			}
		}
		const growth = (0, vue_exports.computed)(() => sum.value.growth);
		const perWeek = (0, vue_exports.computed)(() => growth.value.enough ? growth.value.perWeek : null);
		/** Balken: Tage der letzten 30 Tage, danach Prognose je Woche (nur bei Wachstum) */
		const bars = (0, vue_exports.computed)(() => {
			const days = props.data.history.map((p) => ({
				key: p.day,
				bytes: p.bytes,
				forecast: false,
				tip: `${fmtDay(p.day)}: ${fmtSize(p.bytes)}`
			}));
			const last = props.data.history.at(-1);
			const fc = last && perWeek.value && perWeek.value > 0 ? Array.from({ length: FORECAST_WEEKS }, (_, i) => {
				const bytes = last.bytes + perWeek.value * (i + 1);
				return {
					key: `w${i}`,
					bytes,
					forecast: true,
					tip: `Prognose Woche ${i + 1}: ${fmtSize(bytes)}`
				};
			}) : [];
			return [...days, ...fc];
		});
		const barMax = (0, vue_exports.computed)(() => Math.max(1, ...bars.value.map((b) => b.bytes)));
		const growthTop = (0, vue_exports.computed)(() => [...props.data.areas].filter((a) => a.perWeek !== null && a.perWeek > 0).sort((a, b) => b.perWeek - a.perWeek)[0] ?? null);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-col gap-5" }, _attrs))}><div class="grid gap-4 min-[1100px]:grid-cols-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "db-usage" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`BELEGUNG`);
											else return [(0, vue_exports.createTextVNode)("BELEGUNG")];
										}),
										_: 1
									}, _parent, _scopeId));
									if (!(0, vue_exports.unref)(editing)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										"data-testid": "db-quota-edit",
										onClick: startEdit
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` Kontingent ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(sum).quota.dbMb || (0, vue_exports.unref)(sum).quota.webMb ? "ändern" : "eintragen")}`);
											else return [(0, vue_exports.createTextVNode)(" Kontingent " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(sum).quota.dbMb || (0, vue_exports.unref)(sum).quota.webMb ? "ändern" : "eintragen"), 1)];
										}),
										_: 1
									}, _parent, _scopeId));
									else _push(`<!---->`);
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("BELEGUNG")]),
									_: 1
								}), !(0, vue_exports.unref)(editing) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
									key: 0,
									size: "s",
									"data-testid": "db-quota-edit",
									onClick: startEdit
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Kontingent " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(sum).quota.dbMb || (0, vue_exports.unref)(sum).quota.webMb ? "ändern" : "eintragen"), 1)]),
									_: 1
								})) : (0, vue_exports.createCommentVNode)("", true)];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-4.5 px-5 py-4"${_scopeId}><div class="flex flex-col gap-2"${_scopeId}><div class="flex flex-wrap items-baseline gap-x-3 gap-y-1"${_scopeId}><b class="text-[14px] text-ink"${_scopeId}>Datenbank</b><span class="ml-auto font-mono text-[13px] text-ink-soft" data-testid="db-total"${_scopeId}><b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSize)((0, vue_exports.unref)(sum).totalBytes))}</b>`);
						if ((0, vue_exports.unref)(sum).quota.dbMb && (0, vue_exports.unref)(sum).share !== null) _push(`<!--[--> von ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtQuota)((0, vue_exports.unref)(sum).quota.dbMb))} · <span class="${(0, server_renderer_exports.ssrRenderClass)((0, vue_exports.unref)(shareState) === "ok" ? "" : (0, vue_exports.unref)(shareState) === "warn" ? "text-warn-text" : "text-danger-text")}"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(pct((0, vue_exports.unref)(sum).share))}</span><!--]-->`);
						else _push(`<!--[--> · Kontingent nicht hinterlegt<!--]-->`);
						_push(`</span></div><div class="flex h-2.5 overflow-hidden rounded-full bg-surface-300" role="img"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Belegung ${(0, vue_exports.unref)(fmtSize)((0, vue_exports.unref)(sum).totalBytes)}`)}${_scopeId}><!--[-->`);
						ssrRenderList(__props.data.areas, (a) => {
							_push(`<i class="${(0, server_renderer_exports.ssrRenderClass)([AREA_BG[a.key], "block h-full"])}" style="${(0, server_renderer_exports.ssrRenderStyle)({ width: `${a.bytes / (0, vue_exports.unref)(scale) * 100}%` })}"${(0, server_renderer_exports.ssrRenderAttr)("title", `${a.label}: ${(0, vue_exports.unref)(fmtSize)(a.bytes)}`)}${_scopeId}></i>`);
						});
						_push(`<!--]--></div><ul class="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-[12px] text-ink-muted"${_scopeId}><!--[-->`);
						ssrRenderList(__props.data.areas, (a) => {
							_push(`<li class="flex items-center gap-1.5"${(0, server_renderer_exports.ssrRenderAttr)("title", a.hint)} data-testid="db-area"${_scopeId}><i class="${(0, server_renderer_exports.ssrRenderClass)([AREA_BG[a.key], "inline-block size-2.5 rounded-xs"])}"${_scopeId}></i><span${_scopeId}><b class="font-semibold text-ink-soft"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(a.label)}</b> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSize)(a.bytes))} · ${(0, server_renderer_exports.ssrInterpolate)(pctDigits(a.share))}</span></li>`);
						});
						_push(`<!--]--></ul></div><div class="flex flex-col gap-2"${_scopeId}><div class="flex flex-wrap items-baseline gap-x-3 gap-y-1"${_scopeId}><b class="text-[14px] text-ink"${_scopeId}>Webspace</b><span class="text-[12px] text-ink-dim"${_scopeId}>Anwendungsordner</span><span class="ml-auto font-mono text-[13px] text-ink-soft"${_scopeId}>`);
						if (__props.data.webspace) {
							_push(`<!--[--><b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSize)(__props.data.webspace.bytes))}</b>`);
							if ((0, vue_exports.unref)(sum).quota.webMb && __props.data.webspace.share !== null) _push(`<!--[--> von ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtQuota)((0, vue_exports.unref)(sum).quota.webMb))} · ${(0, server_renderer_exports.ssrInterpolate)(pctDigits(__props.data.webspace.share))}<!--]-->`);
							else _push(`<!---->`);
							_push(`<!--]-->`);
						} else _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(sum).quota.webMb ? `Kontingent ${(0, vue_exports.unref)(fmtQuota)((0, vue_exports.unref)(sum).quota.webMb)}` : "Kontingent nicht hinterlegt")}<!--]-->`);
						_push(`</span></div>`);
						if (__props.data.webspace && __props.data.webspace.share !== null) _push(`<div class="flex h-2.5 overflow-hidden rounded-full bg-surface-300"${_scopeId}><i class="block h-full bg-accent" style="${(0, server_renderer_exports.ssrRenderStyle)({ width: `${Math.min(100, __props.data.webspace.share * 100)}%` })}"${_scopeId}></i></div>`);
						else _push(`<!---->`);
						_push(`<span class="text-[12px] text-ink-muted"${_scopeId}>`);
						if (__props.data.webspace) _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)(__props.data.webspace.files.toLocaleString("de-DE"))} Dateien im Paket${(0, server_renderer_exports.ssrInterpolate)(__props.data.webspace.truncated ? " (nicht alle gezählt)" : "")}. Bilder und Anhänge liegen nicht hier, sondern in der Datenbank.<!--]-->`);
						else _push(`<!--[-->Misst das Portal nur, wenn es aus dem Paket läuft (Webhosting). Bilder und Anhänge liegen in der Datenbank, nicht auf dem Webspace.<!--]-->`);
						_push(`</span></div>`);
						if ((0, vue_exports.unref)(editing)) {
							_push(`<form class="flex flex-col gap-3 rounded-md border border-line bg-surface-100 p-4" data-testid="db-quota-form"${_scopeId}><div class="grid gap-3 sm:grid-cols-2"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Datenbank-Kontingent (MB)",
								hint: "z. B. 5120 für 5 GB; leer = nicht hinterlegt"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										modelValue: (0, vue_exports.unref)(form).dbMb,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).dbMb = $event,
										inputmode: "numeric",
										"data-testid": "db-quota-db"
									}, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										modelValue: (0, vue_exports.unref)(form).dbMb,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).dbMb = $event,
										inputmode: "numeric",
										"data-testid": "db-quota-db"
									}, null, 8, ["modelValue", "onUpdate:modelValue"])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Webspace-Kontingent (MB)",
								hint: "optional"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										modelValue: (0, vue_exports.unref)(form).webMb,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).webMb = $event,
										inputmode: "numeric",
										"data-testid": "db-quota-web"
									}, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										modelValue: (0, vue_exports.unref)(form).webMb,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).webMb = $event,
										inputmode: "numeric",
										"data-testid": "db-quota-web"
									}, null, 8, ["modelValue", "onUpdate:modelValue"])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div>`);
							if ((0, vue_exports.unref)(formError)) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "danger" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(formError))}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(formError)), 1)];
								}),
								_: 1
							}, _parent, _scopeId));
							else _push(`<!---->`);
							_push(`<div class="flex flex-wrap gap-2"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								type: "submit",
								variant: "primary",
								size: "s",
								disabled: (0, vue_exports.unref)(saving),
								"data-testid": "db-quota-save"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Speichern `);
									else return [(0, vue_exports.createTextVNode)(" Speichern ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								variant: "ghost",
								onClick: ($event) => editing.value = false
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Abbrechen `);
									else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div></form>`);
						} else _push(`<!---->`);
						_push(`<span class="text-[12px] leading-[1.5] text-ink-dim"${_scopeId}> Belegung misst das Portal selbst (information_schema: Daten + Index je Tabelle). Die Kontingente trägt man von Hand ein, weil das Webhosting dem Portal keinen Zugriff auf die Plesk-Werte gibt. `);
						if ((0, vue_exports.unref)(sum).quota.updatedAt) _push(`<!--[--> Zuletzt geändert ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(sum).quota.updatedAt))}.<!--]-->`);
						else _push(`<!---->`);
						_push(`</span></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("BELEGUNG")]),
							_: 1
						}), !(0, vue_exports.unref)(editing) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
							key: 0,
							size: "s",
							"data-testid": "db-quota-edit",
							onClick: startEdit
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Kontingent " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(sum).quota.dbMb || (0, vue_exports.unref)(sum).quota.webMb ? "ändern" : "eintragen"), 1)]),
							_: 1
						})) : (0, vue_exports.createCommentVNode)("", true)]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-4.5 px-5 py-4" }, [
						(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2" }, [
							(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-baseline gap-x-3 gap-y-1" }, [(0, vue_exports.createVNode)("b", { class: "text-[14px] text-ink" }, "Datenbank"), (0, vue_exports.createVNode)("span", {
								class: "ml-auto font-mono text-[13px] text-ink-soft",
								"data-testid": "db-total"
							}, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtSize)((0, vue_exports.unref)(sum).totalBytes)), 1), (0, vue_exports.unref)(sum).quota.dbMb && (0, vue_exports.unref)(sum).share !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" von " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtQuota)((0, vue_exports.unref)(sum).quota.dbMb)) + " · ", 1), (0, vue_exports.createVNode)("span", { class: (0, vue_exports.unref)(shareState) === "ok" ? "" : (0, vue_exports.unref)(shareState) === "warn" ? "text-warn-text" : "text-danger-text" }, (0, vue_exports.toDisplayString)(pct((0, vue_exports.unref)(sum).share)), 3)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)(" · Kontingent nicht hinterlegt")], 64))])]),
							(0, vue_exports.createVNode)("div", {
								class: "flex h-2.5 overflow-hidden rounded-full bg-surface-300",
								role: "img",
								"aria-label": `Belegung ${(0, vue_exports.unref)(fmtSize)((0, vue_exports.unref)(sum).totalBytes)}`
							}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(__props.data.areas, (a) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("i", {
									key: a.key,
									class: ["block h-full", AREA_BG[a.key]],
									style: { width: `${a.bytes / (0, vue_exports.unref)(scale) * 100}%` },
									title: `${a.label}: ${(0, vue_exports.unref)(fmtSize)(a.bytes)}`
								}, null, 14, ["title"]);
							}), 128))], 8, ["aria-label"]),
							(0, vue_exports.createVNode)("ul", { class: "m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-[12px] text-ink-muted" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(__props.data.areas, (a) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
									key: a.key,
									class: "flex items-center gap-1.5",
									title: a.hint,
									"data-testid": "db-area"
								}, [(0, vue_exports.createVNode)("i", { class: ["inline-block size-2.5 rounded-xs", AREA_BG[a.key]] }, null, 2), (0, vue_exports.createVNode)("span", null, [(0, vue_exports.createVNode)("b", { class: "font-semibold text-ink-soft" }, (0, vue_exports.toDisplayString)(a.label), 1), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtSize)(a.bytes)) + " · " + (0, vue_exports.toDisplayString)(pctDigits(a.share)), 1)])], 8, ["title"]);
							}), 128))])
						]),
						(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-2" }, [
							(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-baseline gap-x-3 gap-y-1" }, [
								(0, vue_exports.createVNode)("b", { class: "text-[14px] text-ink" }, "Webspace"),
								(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Anwendungsordner"),
								(0, vue_exports.createVNode)("span", { class: "ml-auto font-mono text-[13px] text-ink-soft" }, [__props.data.webspace ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtSize)(__props.data.webspace.bytes)), 1), (0, vue_exports.unref)(sum).quota.webMb && __props.data.webspace.share !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" von " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtQuota)((0, vue_exports.unref)(sum).quota.webMb)) + " · " + (0, vue_exports.toDisplayString)(pctDigits(__props.data.webspace.share)), 1)], 64)) : (0, vue_exports.createCommentVNode)("", true)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(sum).quota.webMb ? `Kontingent ${(0, vue_exports.unref)(fmtQuota)((0, vue_exports.unref)(sum).quota.webMb)}` : "Kontingent nicht hinterlegt"), 1)], 64))])
							]),
							__props.data.webspace && __props.data.webspace.share !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: 0,
								class: "flex h-2.5 overflow-hidden rounded-full bg-surface-300"
							}, [(0, vue_exports.createVNode)("i", {
								class: "block h-full bg-accent",
								style: { width: `${Math.min(100, __props.data.webspace.share * 100)}%` }
							}, null, 4)])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, [__props.data.webspace ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.data.webspace.files.toLocaleString("de-DE")) + " Dateien im Paket" + (0, vue_exports.toDisplayString)(__props.data.webspace.truncated ? " (nicht alle gezählt)" : "") + ". Bilder und Anhänge liegen nicht hier, sondern in der Datenbank.", 1)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)("Misst das Portal nur, wenn es aus dem Paket läuft (Webhosting). Bilder und Anhänge liegen in der Datenbank, nicht auf dem Webspace.")], 64))])
						]),
						(0, vue_exports.unref)(editing) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("form", {
							key: 0,
							class: "flex flex-col gap-3 rounded-md border border-line bg-surface-100 p-4",
							"data-testid": "db-quota-form",
							onSubmit: (0, vue_exports.withModifiers)(save, ["prevent"])
						}, [
							(0, vue_exports.createVNode)("div", { class: "grid gap-3 sm:grid-cols-2" }, [(0, vue_exports.createVNode)(Field_default, {
								label: "Datenbank-Kontingent (MB)",
								hint: "z. B. 5120 für 5 GB; leer = nicht hinterlegt"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(form).dbMb,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).dbMb = $event,
									inputmode: "numeric",
									"data-testid": "db-quota-db"
								}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
								_: 1
							}), (0, vue_exports.createVNode)(Field_default, {
								label: "Webspace-Kontingent (MB)",
								hint: "optional"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(form).webMb,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).webMb = $event,
									inputmode: "numeric",
									"data-testid": "db-quota-web"
								}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
								_: 1
							})]),
							(0, vue_exports.unref)(formError) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
								key: 0,
								variant: "danger"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(formError)), 1)]),
								_: 1
							})) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)("div", { class: "flex flex-wrap gap-2" }, [(0, vue_exports.createVNode)(Button_default, {
								type: "submit",
								variant: "primary",
								size: "s",
								disabled: (0, vue_exports.unref)(saving),
								"data-testid": "db-quota-save"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Speichern ")]),
								_: 1
							}, 8, ["disabled"]), (0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "ghost",
								onClick: ($event) => editing.value = false
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
								_: 1
							}, 8, ["onClick"])])
						], 32)) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)("span", { class: "text-[12px] leading-[1.5] text-ink-dim" }, [(0, vue_exports.createTextVNode)(" Belegung misst das Portal selbst (information_schema: Daten + Index je Tabelle). Die Kontingente trägt man von Hand ein, weil das Webhosting dem Portal keinen Zugriff auf die Plesk-Werte gibt. "), (0, vue_exports.unref)(sum).quota.updatedAt ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" Zuletzt geändert " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(sum).quota.updatedAt)) + ".", 1)], 64)) : (0, vue_exports.createCommentVNode)("", true)])
					])];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "db-growth" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`WACHSTUM`);
											else return [(0, vue_exports.createTextVNode)("WACHSTUM")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>30 Tage${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(perWeek) && (0, vue_exports.unref)(perWeek) > 0 ? ` + Prognose ${FORECAST_WEEKS} Wochen` : "")}</span>`);
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WACHSTUM")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "30 Tage" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(perWeek) && (0, vue_exports.unref)(perWeek) > 0 ? ` + Prognose ${FORECAST_WEEKS} Wochen` : ""), 1)];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-3 px-5 py-4"${_scopeId}>`);
						if ((0, vue_exports.unref)(bars).length) {
							_push(`<div class="flex h-28 items-end gap-[2px]" role="img" aria-label="Belegung je Tag"${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(bars), (b) => {
								_push(`<i class="${(0, server_renderer_exports.ssrRenderClass)([b.forecast ? "border border-b-0 border-dashed border-accent bg-accent-soft" : "bg-accent", "block max-w-4 min-w-0 flex-1 rounded-t-xs"])}" style="${(0, server_renderer_exports.ssrRenderStyle)({ height: `${Math.max(2, b.bytes / (0, vue_exports.unref)(barMax) * 100)}%` })}"${(0, server_renderer_exports.ssrRenderAttr)("title", b.tip)}${_scopeId}></i>`);
							});
							_push(`<!--]--></div>`);
						} else _push(`<!---->`);
						if ((0, vue_exports.unref)(growth).enough) {
							_push(`<p class="m-0 text-[13px] text-ink-soft" data-testid="db-growth-note"${_scopeId}>`);
							if ((0, vue_exports.unref)(growth).perWeek > 0) {
								_push(`<!--[--> ~<b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSize)((0, vue_exports.unref)(growth).perWeek))} pro Woche</b>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(growthTop) ? `, am meisten ${(0, vue_exports.unref)(growthTop).label} (${(0, vue_exports.unref)(fmtSize)((0, vue_exports.unref)(growthTop).perWeek)})` : "")}. `);
								if ((0, vue_exports.unref)(sum).quota.dbMb) {
									_push(`<!--[-->`);
									if ((0, vue_exports.unref)(sum).weeksLeft === 0) _push(`<!--[--> Das Kontingent von ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtQuota)((0, vue_exports.unref)(sum).quota.dbMb))} ist erreicht. <!--]-->`);
									else if ((0, vue_exports.unref)(sum).weeksLeft !== null) _push(`<!--[--> Bei ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtQuota)((0, vue_exports.unref)(sum).quota.dbMb))} reicht es noch etwa <b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(sum).weeksLeft)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(sum).weeksLeft === 1 ? "Woche" : "Wochen")}</b>. <!--]-->`);
									else _push(`<!---->`);
									_push(`<!--]-->`);
								} else _push(`<!--[--> Für eine Prognose das Kontingent eintragen. <!--]-->`);
								_push(`<!--]-->`);
							} else _push(`<!--[--> Die Datenbank wächst gerade nicht (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSize)((0, vue_exports.unref)(growth).perWeek))} pro Woche). <!--]-->`);
							_push(`<span class="text-ink-dim"${_scopeId}> Gerade über ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(growth).days)} Tagesmessungen.</span></p>`);
						} else _push(`<p class="m-0 text-[13px] text-ink-muted" data-testid="db-growth-note"${_scopeId}> Noch zu wenige Messungen für eine Aussage: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(growth).days)} von ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(growth).needDays)} Tagen. Der Job db:snapshot misst einmal am Tag (04:15 UTC)${(0, server_renderer_exports.ssrInterpolate)(__props.data.firstSnapshot ? `, erste Messung am ${(0, vue_exports.unref)(fmtDay)(__props.data.firstSnapshot)}` : "")}. </p>`);
						if ((0, vue_exports.unref)(growth).enough) {
							_push(`<ul class="m-0 flex list-none flex-col gap-1 p-0 text-[12px] text-ink-muted"${_scopeId}><!--[-->`);
							ssrRenderList(__props.data.areas, (a) => {
								_push(`<li class="flex items-center gap-2"${_scopeId}><i class="${(0, server_renderer_exports.ssrRenderClass)([AREA_BG[a.key], "inline-block size-2.5 rounded-xs"])}"${_scopeId}></i><span class="flex-1"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(a.label)}</span><span class="font-mono"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(a.perWeek === null ? "–" : `${a.perWeek >= 0 ? "+" : "−"}${(0, vue_exports.unref)(fmtSize)(Math.abs(a.perWeek))}`)} / Woche</span></li>`);
							});
							_push(`<!--]--></ul>`);
						} else _push(`<!---->`);
						_push(`</div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WACHSTUM")]),
							_: 1
						}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "30 Tage" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(perWeek) && (0, vue_exports.unref)(perWeek) > 0 ? ` + Prognose ${FORECAST_WEEKS} Wochen` : ""), 1)]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4" }, [
						(0, vue_exports.unref)(bars).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex h-28 items-end gap-[2px]",
							role: "img",
							"aria-label": "Belegung je Tag"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(bars), (b) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("i", {
								key: b.key,
								class: ["block max-w-4 min-w-0 flex-1 rounded-t-xs", b.forecast ? "border border-b-0 border-dashed border-accent bg-accent-soft" : "bg-accent"],
								style: { height: `${Math.max(2, b.bytes / (0, vue_exports.unref)(barMax) * 100)}%` },
								title: b.tip
							}, null, 14, ["title"]);
						}), 128))])) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(growth).enough ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 1,
							class: "m-0 text-[13px] text-ink-soft",
							"data-testid": "db-growth-note"
						}, [(0, vue_exports.unref)(growth).perWeek > 0 ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [
							(0, vue_exports.createTextVNode)(" ~"),
							(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtSize)((0, vue_exports.unref)(growth).perWeek)) + " pro Woche", 1),
							(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(growthTop) ? `, am meisten ${(0, vue_exports.unref)(growthTop).label} (${(0, vue_exports.unref)(fmtSize)((0, vue_exports.unref)(growthTop).perWeek)})` : "") + ". ", 1),
							(0, vue_exports.unref)(sum).quota.dbMb ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.unref)(sum).weeksLeft === 0 ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" Das Kontingent von " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtQuota)((0, vue_exports.unref)(sum).quota.dbMb)) + " ist erreicht. ", 1)], 64)) : (0, vue_exports.unref)(sum).weeksLeft !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [
								(0, vue_exports.createTextVNode)(" Bei " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtQuota)((0, vue_exports.unref)(sum).quota.dbMb)) + " reicht es noch etwa ", 1),
								(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(sum).weeksLeft) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(sum).weeksLeft === 1 ? "Woche" : "Wochen"), 1),
								(0, vue_exports.createTextVNode)(". ")
							], 64)) : (0, vue_exports.createCommentVNode)("", true)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)(" Für eine Prognose das Kontingent eintragen. ")], 64))
						], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)(" Die Datenbank wächst gerade nicht (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtSize)((0, vue_exports.unref)(growth).perWeek)) + " pro Woche). ", 1)], 64)), (0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, " Gerade über " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(growth).days) + " Tagesmessungen.", 1)])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 2,
							class: "m-0 text-[13px] text-ink-muted",
							"data-testid": "db-growth-note"
						}, " Noch zu wenige Messungen für eine Aussage: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(growth).days) + " von " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(growth).needDays) + " Tagen. Der Job db:snapshot misst einmal am Tag (04:15 UTC)" + (0, vue_exports.toDisplayString)(__props.data.firstSnapshot ? `, erste Messung am ${(0, vue_exports.unref)(fmtDay)(__props.data.firstSnapshot)}` : "") + ". ", 1)),
						(0, vue_exports.unref)(growth).enough ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
							key: 3,
							class: "m-0 flex list-none flex-col gap-1 p-0 text-[12px] text-ink-muted"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(__props.data.areas, (a) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
								key: a.key,
								class: "flex items-center gap-2"
							}, [
								(0, vue_exports.createVNode)("i", { class: ["inline-block size-2.5 rounded-xs", AREA_BG[a.key]] }, null, 2),
								(0, vue_exports.createVNode)("span", { class: "flex-1" }, (0, vue_exports.toDisplayString)(a.label), 1),
								(0, vue_exports.createVNode)("span", { class: "font-mono" }, (0, vue_exports.toDisplayString)(a.perWeek === null ? "–" : `${a.perWeek >= 0 ? "+" : "−"}${(0, vue_exports.unref)(fmtSize)(Math.abs(a.perWeek))}`) + " / Woche", 1)
							]);
						}), 128))])) : (0, vue_exports.createCommentVNode)("", true)
					])];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "db-server" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`SERVER`);
										else return [(0, vue_exports.createTextVNode)("SERVER")];
									}),
									_: 1
								}, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SERVER")]),
									_: 1
								})];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<dl class="m-0 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4.5 gap-y-3 px-5 py-4"${_scopeId}><div class="flex min-w-0 flex-col gap-0.5"${_scopeId}><dt${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`VERSION`);
								else return [(0, vue_exports.createTextVNode)("VERSION")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</dt><dd class="m-0 text-[14px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.data.server.version)}</dd></div><div class="flex min-w-0 flex-col gap-0.5"${_scopeId}><dt${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`ANTWORTZEIT`);
								else return [(0, vue_exports.createTextVNode)("ANTWORTZEIT")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</dt><dd class="m-0 text-[14px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.data.server.pingMs.toLocaleString("de-DE"))} ms <small class="text-[12px] text-ink-dim"${_scopeId}>jetzt</small></dd></div><div class="flex min-w-0 flex-col gap-0.5"${_scopeId}><dt${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`ZEITZONE SITZUNG`);
								else return [(0, vue_exports.createTextVNode)("ZEITZONE SITZUNG")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</dt><dd class="m-0 text-[14px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.data.server.timeZone === "+00:00" ? "UTC" : __props.data.server.timeZone)}</dd></div><div class="flex min-w-0 flex-col gap-0.5"${_scopeId}><dt${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`ZEICHENSATZ`);
								else return [(0, vue_exports.createTextVNode)("ZEICHENSATZ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</dt><dd class="m-0 text-[14px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.data.server.charset)}</dd></div><div class="flex min-w-0 flex-col gap-0.5"${_scopeId}><dt${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`TABELLEN`);
								else return [(0, vue_exports.createTextVNode)("TABELLEN")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</dt><dd class="m-0 text-[14px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(sum).tables)}</dd></div></dl>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SERVER")]),
							_: 1
						})]),
						_: 1
					}), (0, vue_exports.createVNode)("dl", { class: "m-0 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4.5 gap-y-3 px-5 py-4" }, [
						(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VERSION")]),
							_: 1
						})]), (0, vue_exports.createVNode)("dd", { class: "m-0 text-[14px] text-ink" }, (0, vue_exports.toDisplayString)(__props.data.server.version), 1)]),
						(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ANTWORTZEIT")]),
							_: 1
						})]), (0, vue_exports.createVNode)("dd", { class: "m-0 text-[14px] text-ink" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.data.server.pingMs.toLocaleString("de-DE")) + " ms ", 1), (0, vue_exports.createVNode)("small", { class: "text-[12px] text-ink-dim" }, "jetzt")])]),
						(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ZEITZONE SITZUNG")]),
							_: 1
						})]), (0, vue_exports.createVNode)("dd", { class: "m-0 text-[14px] text-ink" }, (0, vue_exports.toDisplayString)(__props.data.server.timeZone === "+00:00" ? "UTC" : __props.data.server.timeZone), 1)]),
						(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ZEICHENSATZ")]),
							_: 1
						})]), (0, vue_exports.createVNode)("dd", { class: "m-0 text-[14px] text-ink" }, (0, vue_exports.toDisplayString)(__props.data.server.charset), 1)]),
						(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("TABELLEN")]),
							_: 1
						})]), (0, vue_exports.createVNode)("dd", { class: "m-0 text-[14px] text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(sum).tables), 1)])
					])];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
		};
	}
});
// app/components/dev/DbStorage.vue
var _sfc_setup$9 = DbStorage_vue_vue_type_script_setup_true_lang_default.setup;
DbStorage_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbStorage.vue");
	return _sfc_setup$9 ? _sfc_setup$9(props, ctx) : void 0;
};
var DbStorage_default = Object.assign(DbStorage_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbStorage" });
// app/utils/db-cell.ts
/** Entwicklerportal › 06 Datenbank: Zelle als Text (NULL, Binärgröße, Zeitstempel ohne T/Z) */
function dbCellText(v, shape) {
	if (v === null) return "NULL";
	if (shape === "binary") return `‹${Number(v).toLocaleString("de-DE")} B›`;
	if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) return v.replace("T", " ").replace(/\.\d{3}Z$/, "").replace(/Z$/, "");
	return String(v);
}
// app/components/dev/DbTableList.vue?vue&type=script&setup=true&lang.ts
var DbTableList_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbTableList",
	__ssrInlineRender: true,
	props: {
		tables: {},
		selected: {}
	},
	emits: ["select"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const q = (0, vue_exports.ref)("");
		const open = (0, vue_exports.ref)(/* @__PURE__ */ new Set());
		const groups = (0, vue_exports.computed)(() => {
			const needle = q.value.trim().toLowerCase();
			const list = needle ? props.tables.filter((t) => t.name.includes(needle) || t.area.toLowerCase().includes(needle)) : props.tables;
			const by = /* @__PURE__ */ new Map();
			for (const t of list) by.set(t.area, [...by.get(t.area) ?? [], t]);
			return [...by].sort(([a], [b]) => a === "Sonstiges" ? 1 : b === "Sonstiges" ? -1 : a.localeCompare(b, "de"));
		});
		const selectedArea = (0, vue_exports.computed)(() => props.tables.find((t) => t.name === props.selected)?.area ?? null);
		const isOpen = (area) => !!q.value.trim() || open.value.has(area) || area === selectedArea.value;
		function toggle(area) {
			const next = new Set(open.value);
			if (isOpen(area) && area !== selectedArea.value) next.delete(area);
			else next.add(area);
			open.value = next;
		}
		const fmtRows = (n) => n.toLocaleString("de-DE");
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex min-w-0 flex-col gap-2" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: (0, vue_exports.unref)(q),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
				size: "s",
				placeholder: "Tabelle suchen",
				"aria-label": "Tabelle suchen",
				"data-testid": "db-table-search"
			}, null, _parent));
			_push(`<p class="m-0 text-[12px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)(__props.tables.length)} Tabellen · nach Bereich </p>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "max-h-[70vh] overflow-y-auto" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<!--[-->`);
						ssrRenderList((0, vue_exports.unref)(groups), ([area, list]) => {
							_push(`<div class="border-b border-line last:border-b-0"${_scopeId}><button type="button" class="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3 py-2 text-left font-mono text-[11px] tracking-[0.1em] text-ink-muted uppercase"${(0, server_renderer_exports.ssrRenderAttr)("aria-expanded", isOpen(area))} data-testid="db-area"${_scopeId}><span class="w-2"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: isOpen(area) ? "chevron-down" : "chevron-right" }, null, _parent, _scopeId));
							_push(`</span><span class="flex-1"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(area)}</span><span class="text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(list.length)}</span></button>`);
							if (isOpen(area)) {
								_push(`<ul class="m-0 list-none p-0 pb-1"${_scopeId}><!--[-->`);
								ssrRenderList(list, (t) => {
									_push(`<li${_scopeId}><button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([t.name === __props.selected ? "border-accent bg-accent-soft text-ink" : "border-transparent text-ink-soft hover:text-ink", "flex w-full cursor-pointer items-center gap-2 border-0 border-l-2 bg-transparent py-1.5 pr-3 pl-6 text-left font-mono text-[12.5px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-current", t.name === __props.selected ? "true" : void 0)}${(0, server_renderer_exports.ssrRenderAttr)("data-table", t.name)} data-testid="db-table-item"${_scopeId}><span class="min-w-0 flex-1 truncate"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.name)}</span>`);
									if (t.protected) {
										_push(`<span class="text-[10px] text-ink-dim" title="hat geschützte Spalten"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "lock" }, null, _parent, _scopeId));
										_push(`</span>`);
									} else _push(`<!---->`);
									_push(`<span class="text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(fmtRows(t.rows))}</span></button></li>`);
								});
								_push(`<!--]--></ul>`);
							} else _push(`<!---->`);
							_push(`</div>`);
						});
						_push(`<!--]-->`);
						if (!(0, vue_exports.unref)(groups).length) _push(`<p class="m-0 p-4 text-[13px] text-ink-muted"${_scopeId}> Keine Tabelle gefunden. </p>`);
						else _push(`<!---->`);
					} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(groups), ([area, list]) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: area,
							class: "border-b border-line last:border-b-0"
						}, [(0, vue_exports.createVNode)("button", {
							type: "button",
							class: "flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-3 py-2 text-left font-mono text-[11px] tracking-[0.1em] text-ink-muted uppercase",
							"aria-expanded": isOpen(area),
							"data-testid": "db-area",
							onClick: ($event) => toggle(area)
						}, [
							(0, vue_exports.createVNode)("span", { class: "w-2" }, [(0, vue_exports.createVNode)(Glyph_default, { name: isOpen(area) ? "chevron-down" : "chevron-right" }, null, 8, ["name"])]),
							(0, vue_exports.createVNode)("span", { class: "flex-1" }, (0, vue_exports.toDisplayString)(area), 1),
							(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, (0, vue_exports.toDisplayString)(list.length), 1)
						], 8, ["aria-expanded", "onClick"]), isOpen(area) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
							key: 0,
							class: "m-0 list-none p-0 pb-1"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(list, (t) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", { key: t.name }, [(0, vue_exports.createVNode)("button", {
								type: "button",
								class: ["flex w-full cursor-pointer items-center gap-2 border-0 border-l-2 bg-transparent py-1.5 pr-3 pl-6 text-left font-mono text-[12.5px]", t.name === __props.selected ? "border-accent bg-accent-soft text-ink" : "border-transparent text-ink-soft hover:text-ink"],
								"aria-current": t.name === __props.selected ? "true" : void 0,
								"data-table": t.name,
								"data-testid": "db-table-item",
								onClick: ($event) => emit("select", t.name)
							}, [
								(0, vue_exports.createVNode)("span", { class: "min-w-0 flex-1 truncate" }, (0, vue_exports.toDisplayString)(t.name), 1),
								t.protected ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 0,
									class: "text-[10px] text-ink-dim",
									title: "hat geschützte Spalten"
								}, [(0, vue_exports.createVNode)(Glyph_default, { name: "lock" })])) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.createVNode)("span", { class: "text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(fmtRows(t.rows)), 1)
							], 10, [
								"aria-current",
								"data-table",
								"onClick"
							])]);
						}), 128))])) : (0, vue_exports.createCommentVNode)("", true)]);
					}), 128)), !(0, vue_exports.unref)(groups).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 p-4 text-[13px] text-ink-muted"
					}, " Keine Tabelle gefunden. ")) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
		};
	}
});
// app/components/dev/DbTableList.vue
var _sfc_setup$8 = DbTableList_vue_vue_type_script_setup_true_lang_default.setup;
DbTableList_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbTableList.vue");
	return _sfc_setup$8 ? _sfc_setup$8(props, ctx) : void 0;
};
var DbTableList_default = Object.assign(DbTableList_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbTableList" });
// app/components/dev/DbBrowse.vue?vue&type=script&setup=true&lang.ts
var DbBrowse_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbBrowse",
	__ssrInlineRender: true,
	props: {
		tables: {},
		ops: {},
		writeActive: { type: Boolean }
	},
	emits: ["schema", "bundle"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const route = useRoute();
		const { withConn } = useDbConnection();
		const toast = useToast();
		const router = useRouter();
		const table = (0, vue_exports.computed)(() => typeof route.query.t === "string" && props.tables.some((t) => t.name === route.query.t) ? route.query.t : null);
		const page = (0, vue_exports.computed)(() => Math.max(1, Number(route.query.p) || 1));
		const sort = (0, vue_exports.computed)(() => typeof route.query.s === "string" ? route.query.s : "");
		const dir = (0, vue_exports.computed)(() => route.query.d === "desc" ? "desc" : "asc");
		const filters = (0, vue_exports.computed)(() => parseDbFilters(route.query.f));
		const search = (0, vue_exports.computed)(() => typeof route.query.q === "string" ? route.query.q : "");
		const size = (0, vue_exports.ref)(100);
		function go(next, reset = true) {
			const query = { tab: "daten" };
			const merged = {
				t: table.value ?? void 0,
				p: reset ? void 0 : page.value,
				s: sort.value || void 0,
				d: dir.value === "desc" ? "desc" : void 0,
				f: formatDbFilters(filters.value) || void 0,
				q: search.value || void 0,
				...next
			};
			for (const [k, v] of Object.entries(merged)) if (v !== void 0 && v !== "" && !(k === "p" && Number(v) === 1)) query[k] = String(v);
			router.replace({ query: withConn(query) });
		}
		const data = (0, vue_exports.ref)(null);
		const error = (0, vue_exports.ref)("");
		const loading = (0, vue_exports.ref)(false);
		let seq = 0;
		async function load() {
			if (!table.value) {
				data.value = null;
				return;
			}
			const mine = ++seq;
			loading.value = true;
			error.value = "";
			try {
				const res = await $fetch$1(`/api/dev/db/tables/${encodeURIComponent(table.value)}/rows`, { query: withConn({
					page: page.value,
					size: size.value,
					sort: sort.value || void 0,
					dir: dir.value,
					q: search.value || void 0,
					f: formatDbFilters(filters.value) || void 0
				}) });
				if (mine === seq) data.value = res;
			} catch (e) {
				if (mine === seq) {
					error.value = apiError(e).message;
					data.value = null;
				}
			} finally {
				if (mine === seq) loading.value = false;
			}
		}
		(0, vue_exports.watch)(() => [
			table.value,
			page.value,
			sort.value,
			dir.value,
			route.query.f,
			search.value,
			size.value
		], () => void load(), { immediate: true });
		const searchInput = (0, vue_exports.ref)(search.value);
		(0, vue_exports.watch)(search, (v) => searchInput.value = v);
		let searchTimer;
		(0, vue_exports.watch)(searchInput, (v) => {
			clearTimeout(searchTimer);
			searchTimer = setTimeout(() => {
				if (v !== search.value) go({ q: v || void 0 });
			}, 350);
		});
		function sortBy(col) {
			if (sort.value === col) go({
				s: col,
				d: dir.value === "asc" ? "desc" : "asc"
			});
			else go({
				s: col,
				d: void 0
			});
		}
		const adding = (0, vue_exports.ref)(false);
		const draft = (0, vue_exports.reactive)({
			column: "",
			op: "contains",
			value: ""
		});
		const filterable = (0, vue_exports.computed)(() => data.value?.columns.filter((c) => !c.protected) ?? []);
		function openFilter() {
			draft.column = filterable.value[0]?.name ?? "";
			draft.op = "contains";
			draft.value = "";
			adding.value = true;
		}
		function addFilter() {
			const def = props.ops.find((o) => o.op === draft.op);
			if (!draft.column || !def) return;
			const f = def.needsValue ? {
				column: draft.column,
				op: draft.op,
				value: draft.value
			} : {
				column: draft.column,
				op: draft.op
			};
			go({ f: formatDbFilters([...filters.value, f]) });
			adding.value = false;
		}
		function removeFilter(i) {
			go({ f: formatDbFilters(filters.value.filter((_, k) => k !== i)) || void 0 });
		}
		const opLabel = (op) => props.ops.find((o) => o.op === op)?.label ?? op;
		const hidden = (0, vue_exports.ref)({});
		const colsOpen = (0, vue_exports.ref)(false);
		const visible = (0, vue_exports.computed)(() => data.value ? data.value.columns.map((c, i) => ({
			c,
			i
		})).filter(({ c }) => !(hidden.value[data.value.table] ?? []).includes(c.name)) : []);
		function toggleCol(name) {
			const t = data.value?.table;
			if (!t) return;
			const cur = hidden.value[t] ?? [];
			hidden.value = {
				...hidden.value,
				[t]: cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name]
			};
		}
		function follow(ref, value) {
			router.replace({ query: withConn({
				tab: "daten",
				t: ref.table,
				f: formatDbFilters([{
					column: ref.column,
					op: "eq",
					value: String(value)
				}])
			}) });
		}
		const label = (col, v) => v === null ? null : data.value?.labels[col]?.[String(v)] ?? null;
		const drawer = (0, vue_exports.ref)(null);
		const drawerRow = (0, vue_exports.computed)(() => drawer.value === null ? null : data.value?.rows[drawer.value] ?? null);
		const edits = (0, vue_exports.ref)({});
		(0, vue_exports.watch)(drawer, () => edits.value = {});
		function editable(c, v) {
			return !!props.writeActive && c.key !== "PRI" && !c.protected && c.shape !== "binary" && !(c.shape === "long" && typeof v === "string" && v.length > DB_CONSOLE.cellMaxChars);
		}
		function fieldValue(name, v) {
			return edits.value[name] ?? {
				value: v === null ? "" : String(v),
				isNull: v === null
			};
		}
		function setField(name, v, patch) {
			edits.value = {
				...edits.value,
				[name]: {
					...fieldValue(name, v),
					...patch
				}
			};
		}
		const dirty = (0, vue_exports.computed)(() => {
			if (!data.value || drawerRow.value === null) return [];
			return Object.entries(edits.value).filter(([name, e]) => {
				const v = drawerRow.value[data.value.columns.findIndex((c) => c.name === name)] ?? null;
				return e.isNull ? v !== null : v === null || e.value !== String(v);
			}).map(([name]) => name);
		});
		const saving = (0, vue_exports.ref)(false);
		async function saveEdits() {
			if (!data.value || drawerRow.value === null || !dirty.value.length) return;
			const row = drawerRow.value;
			const cols = data.value.columns;
			const at = (name) => row[cols.findIndex((c) => c.name === name)] ?? null;
			saving.value = true;
			try {
				const res = await $fetch$1("/api/dev/db/write/edit", {
					query: withConn({}),
					method: "POST",
					body: {
						table: data.value.table,
						changes: [{
							key: Object.fromEntries(pk.value.map((c) => [c.name, at(c.name)])),
							set: Object.fromEntries(dirty.value.map((n) => [n, edits.value[n].isNull ? null : edits.value[n].value])),
							old: Object.fromEntries(dirty.value.map((n) => [n, at(n)]))
						}]
					}
				});
				toast.add({
					title: `Gespeichert (Änderung #${res.writeId}).`,
					color: "success"
				});
				edits.value = {};
				await load();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				saving.value = false;
			}
		}
		const pk = (0, vue_exports.computed)(() => data.value?.columns.filter((c) => c.key === "PRI") ?? []);
		const refs = (0, vue_exports.ref)(null);
		(0, vue_exports.watch)(drawer, async (i) => {
			refs.value = null;
			if (i === null || !data.value || pk.value.length !== 1) return;
			const col = pk.value[0];
			const v = data.value.rows[i]?.[data.value.columns.indexOf(col)];
			if (v === null || v === void 0) return;
			refs.value = await $fetch$1(`/api/dev/db/tables/${encodeURIComponent(data.value.table)}/refs`, { query: withConn({
				column: col.name,
				value: String(v)
			}) }).catch(() => null);
		});
		(0, vue_exports.watch)(() => data.value?.table, () => drawer.value = null);
		/** Schlüssel der offenen Zeile für „Datensatz“ (nur bei einfachem Primärschlüssel) */
		const drawerKey = (0, vue_exports.computed)(() => {
			if (!data.value || drawerRow.value === null || pk.value.length !== 1) return null;
			const v = drawerRow.value[data.value.columns.indexOf(pk.value[0])];
			return v === null || v === void 0 ? null : String(v);
		});
		const memberLink = (0, vue_exports.computed)(() => {
			if (data.value?.table !== "member" || drawerRow.value === null) return null;
			const id = drawerRow.value[data.value.columns.findIndex((c) => c.name === "id")];
			return id ? `/portal/mitglieder/${id}` : null;
		});
		function download(kind) {
			if (!data.value) return;
			const cols = data.value.columns.map((c) => c.name);
			const body = kind === "csv" ? dbToCsv(cols, data.value.rows) : dbToJson(cols, data.value.rows);
			const blob = new Blob([kind === "csv" ? `\uFEFF${body}` : body], { type: kind === "csv" ? "text/csv;charset=utf-8" : "application/json" });
			const a = (void 0).createElement("a");
			a.href = URL.createObjectURL(blob);
			a.download = `${data.value.table}-seite-${data.value.page}.${kind}`;
			a.click();
			URL.revokeObjectURL(a.href);
		}
		const pages = (0, vue_exports.computed)(() => data.value ? Math.max(1, Math.ceil(data.value.total / data.value.size)) : 1);
		const fmtNum = (n) => n.toLocaleString("de-DE");
		const cellText = dbCellText;
		const isJson = (v) => typeof v === "string" && /^[[{]/.test(v.trim());
		function pretty(v) {
			if (typeof v !== "string") return String(v);
			try {
				return JSON.stringify(JSON.parse(v), null, 2);
			} catch {
				return v;
			}
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "grid grid-cols-[minmax(0,1fr)] gap-5 min-[1100px]:grid-cols-[260px_minmax(0,1fr)]" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(DbTableList_default, {
				tables: __props.tables,
				selected: (0, vue_exports.unref)(table),
				onSelect: (t) => go({
					t,
					s: void 0,
					d: void 0,
					f: void 0,
					q: void 0
				})
			}, null, _parent));
			_push(`<div class="min-w-0">`);
			if (!(0, vue_exports.unref)(table)) _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "p-6 text-[14px] text-ink-muted" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Links eine Tabelle wählen. `);
					else return [(0, vue_exports.createTextVNode)(" Links eine Tabelle wählen. ")];
				}),
				_: 1
			}, _parent));
			else _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
				class: "min-w-0",
				"data-testid": "db-grid"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, { class: "flex-wrap gap-3" }, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push(`<b class="font-mono text-[15px] text-ink" data-testid="db-grid-table"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(table))}</b>`);
									if ((0, vue_exports.unref)(data)) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { size: "s" }, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).area)}`);
											else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).area), 1)];
										}),
										_: 1
									}, _parent, _scopeId));
									else _push(`<!---->`);
									if ((0, vue_exports.unref)(data)) _push(`<span class="text-[12px] text-ink-muted" data-testid="db-grid-total"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(fmtNum((0, vue_exports.unref)(data).total))} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).total === 1 ? "Zeile" : "Zeilen")} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).ms)} ms</span>`);
									else _push(`<!---->`);
									_push(`<span class="flex-1"${_scopeId}></span><div class="relative"${_scopeId}>`);
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										"aria-expanded": (0, vue_exports.unref)(colsOpen),
										"data-testid": "db-cols",
										onClick: ($event) => colsOpen.value = !(0, vue_exports.unref)(colsOpen)
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) {
												_push(` Spalten `);
												_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "chevron-down" }, null, _parent, _scopeId));
											} else return [(0, vue_exports.createTextVNode)(" Spalten "), (0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })];
										}),
										_: 1
									}, _parent, _scopeId));
									if ((0, vue_exports.unref)(colsOpen) && (0, vue_exports.unref)(data)) {
										_push(`<div class="absolute right-0 z-20 mt-1 flex max-h-80 w-60 flex-col gap-1 overflow-y-auto rounded-md border border-line bg-surface-200 p-2"${_scopeId}><!--[-->`);
										ssrRenderList((0, vue_exports.unref)(data).columns, (c) => {
											_push(`<label class="flex items-center gap-2 font-mono text-[12px] text-ink-soft"${_scopeId}><input type="checkbox"${(0, server_renderer_exports.ssrIncludeBooleanAttr)(!((0, vue_exports.unref)(hidden)[(0, vue_exports.unref)(data).table] ?? []).includes(c.name)) ? " checked" : ""}${_scopeId}> ${(0, server_renderer_exports.ssrInterpolate)(c.name)}</label>`);
										});
										_push(`<!--]--></div>`);
									} else _push(`<!---->`);
									_push(`</div>`);
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										disabled: !(0, vue_exports.unref)(data),
										"data-testid": "db-export-csv",
										onClick: ($event) => download("csv")
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` CSV `);
											else return [(0, vue_exports.createTextVNode)(" CSV ")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										disabled: !(0, vue_exports.unref)(data),
										onClick: ($event) => download("json")
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` JSON `);
											else return [(0, vue_exports.createTextVNode)(" JSON ")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										"data-testid": "db-to-schema",
										onClick: ($event) => emit("schema", (0, vue_exports.unref)(table))
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` Schema `);
											else return [(0, vue_exports.createTextVNode)(" Schema ")];
										}),
										_: 1
									}, _parent, _scopeId));
								} else return [
									(0, vue_exports.createVNode)("b", {
										class: "font-mono text-[15px] text-ink",
										"data-testid": "db-grid-table"
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(table)), 1),
									(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
										key: 0,
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).area), 1)]),
										_: 1
									})) : (0, vue_exports.createCommentVNode)("", true),
									(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 1,
										class: "text-[12px] text-ink-muted",
										"data-testid": "db-grid-total"
									}, (0, vue_exports.toDisplayString)(fmtNum((0, vue_exports.unref)(data).total)) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).total === 1 ? "Zeile" : "Zeilen") + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).ms) + " ms", 1)) : (0, vue_exports.createCommentVNode)("", true),
									(0, vue_exports.createVNode)("span", { class: "flex-1" }),
									(0, vue_exports.createVNode)("div", { class: "relative" }, [(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										"aria-expanded": (0, vue_exports.unref)(colsOpen),
										"data-testid": "db-cols",
										onClick: ($event) => colsOpen.value = !(0, vue_exports.unref)(colsOpen)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Spalten "), (0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })]),
										_: 1
									}, 8, ["aria-expanded", "onClick"]), (0, vue_exports.unref)(colsOpen) && (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
										key: 0,
										class: "absolute right-0 z-20 mt-1 flex max-h-80 w-60 flex-col gap-1 overflow-y-auto rounded-md border border-line bg-surface-200 p-2"
									}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).columns, (c) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("label", {
											key: c.name,
											class: "flex items-center gap-2 font-mono text-[12px] text-ink-soft"
										}, [(0, vue_exports.createVNode)("input", {
											type: "checkbox",
											checked: !((0, vue_exports.unref)(hidden)[(0, vue_exports.unref)(data).table] ?? []).includes(c.name),
											onChange: ($event) => toggleCol(c.name)
										}, null, 40, ["checked", "onChange"]), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(c.name), 1)]);
									}), 128))])) : (0, vue_exports.createCommentVNode)("", true)]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										disabled: !(0, vue_exports.unref)(data),
										"data-testid": "db-export-csv",
										onClick: ($event) => download("csv")
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" CSV ")]),
										_: 1
									}, 8, ["disabled", "onClick"]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										disabled: !(0, vue_exports.unref)(data),
										onClick: ($event) => download("json")
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" JSON ")]),
										_: 1
									}, 8, ["disabled", "onClick"]),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										"data-testid": "db-to-schema",
										onClick: ($event) => emit("schema", (0, vue_exports.unref)(table))
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Schema ")]),
										_: 1
									}, 8, ["onClick"])
								];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(searchInput),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(searchInput) ? searchInput.value = $event : null,
							size: "s",
							class: "w-64",
							placeholder: `In ${(0, vue_exports.unref)(table)} suchen …`,
							"aria-label": "In der Tabelle suchen",
							"data-testid": "db-grid-search"
						}, null, _parent, _scopeId));
						_push(`<!--[-->`);
						ssrRenderList((0, vue_exports.unref)(filters), (f, i) => {
							_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
								key: i,
								size: "s",
								variant: "ok",
								"data-testid": "db-filter-chip"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`${(0, server_renderer_exports.ssrInterpolate)(f.column)} ${(0, server_renderer_exports.ssrInterpolate)(opLabel(f.op))} ${(0, server_renderer_exports.ssrInterpolate)(f.value ?? "")} <button type="button" class="cursor-pointer border-0 bg-transparent p-0 text-inherit"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Filter ${f.column} entfernen`)}${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent, _scopeId));
										_push(`</button>`);
									} else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.column) + " " + (0, vue_exports.toDisplayString)(opLabel(f.op)) + " " + (0, vue_exports.toDisplayString)(f.value ?? "") + " ", 1), (0, vue_exports.createVNode)("button", {
										type: "button",
										class: "cursor-pointer border-0 bg-transparent p-0 text-inherit",
										"aria-label": `Filter ${f.column} entfernen`,
										onClick: ($event) => removeFilter(i)
									}, [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })], 8, ["aria-label", "onClick"])];
								}),
								_: 2
							}, _parent, _scopeId));
						});
						_push(`<!--]-->`);
						if ((0, vue_exports.unref)(adding)) {
							_push(`<!--[-->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(draft).column,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(draft).column = $event,
								as: "select",
								size: "s",
								"aria-label": "Spalte",
								"data-testid": "db-filter-column"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<!--[-->`);
										ssrRenderList((0, vue_exports.unref)(filterable), (c) => {
											_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", c.name)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.name)}</option>`);
										});
										_push(`<!--]-->`);
									} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(filterable), (c) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: c.name,
											value: c.name
										}, (0, vue_exports.toDisplayString)(c.name), 9, ["value"]);
									}), 128))];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(draft).op,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(draft).op = $event,
								as: "select",
								size: "s",
								"aria-label": "Bedingung",
								"data-testid": "db-filter-op"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<!--[-->`);
										ssrRenderList(__props.ops, (o) => {
											_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", o.op)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(o.label)}</option>`);
										});
										_push(`<!--]-->`);
									} else return [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(__props.ops, (o) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: o.op,
											value: o.op
										}, (0, vue_exports.toDisplayString)(o.label), 9, ["value"]);
									}), 128))];
								}),
								_: 1
							}, _parent, _scopeId));
							if (__props.ops.find((o) => o.op === (0, vue_exports.unref)(draft).op)?.needsValue) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(draft).value,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(draft).value = $event,
								size: "s",
								class: "w-40",
								"aria-label": "Wert",
								"data-testid": "db-filter-value",
								onKeydown: addFilter
							}, null, _parent, _scopeId));
							else _push(`<!---->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								variant: "primary",
								"data-testid": "db-filter-add",
								onClick: addFilter
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Filtern `);
									else return [(0, vue_exports.createTextVNode)(" Filtern ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								variant: "ghost",
								onClick: ($event) => adding.value = false
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Abbrechen `);
									else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<!--]-->`);
						} else _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							"data-testid": "db-filter-open",
							onClick: openFilter
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` + Filter `);
								else return [(0, vue_exports.createTextVNode)(" + Filter ")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<span class="flex-1"${_scopeId}></span><span class="text-[12px] text-ink-dim"${_scopeId}>nur lesen</span></div>`);
						if ((0, vue_exports.unref)(error)) _push(`<p class="m-0 p-5 text-[13px] text-danger-text" data-testid="db-grid-error"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(error))}</p>`);
						else if ((0, vue_exports.unref)(data)) {
							_push(`<div class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(loading) ? "opacity-60" : "", "max-h-[65vh] overflow-auto"])}"${_scopeId}><table class="w-full border-collapse text-left text-[13px]"${_scopeId}><thead class="sticky top-0 z-10 bg-surface-100"${_scopeId}><tr class="border-b border-line"${_scopeId}><th class="px-3 py-2 font-mono text-[11px] font-normal text-ink-dim"${_scopeId}> # </th><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(visible), ({ c }) => {
								_push(`<th class="px-3 py-2 align-bottom font-normal whitespace-nowrap"${(0, server_renderer_exports.ssrRenderAttr)("aria-sort", (0, vue_exports.unref)(sort) === c.name ? (0, vue_exports.unref)(dir) === "desc" ? "descending" : "ascending" : void 0)}${_scopeId}><button type="button" class="flex cursor-pointer flex-col items-start border-0 bg-transparent p-0 text-left disabled:cursor-default"${(0, server_renderer_exports.ssrIncludeBooleanAttr)(c.protected) ? " disabled" : ""}${(0, server_renderer_exports.ssrRenderAttr)("data-col", c.name)} data-testid="db-col-head"${_scopeId}><span class="font-mono text-[12.5px] font-medium text-ink"${_scopeId}>`);
								if (c.key === "PRI") _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
									name: "key",
									class: "mr-1"
								}, null, _parent, _scopeId));
								else if (c.ref) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
									name: "external",
									class: "mr-1"
								}, null, _parent, _scopeId));
								else _push(`<!---->`);
								_push(`${(0, server_renderer_exports.ssrInterpolate)(c.name)}${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(sort) === c.name ? (0, vue_exports.unref)(dir) === "desc" ? " ↓" : " ↑" : "")}</span><span class="font-mono text-[10.5px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.type)}${(0, server_renderer_exports.ssrInterpolate)(c.protected ? " · geschützt" : "")}</span></button></th>`);
							});
							_push(`<!--]--></tr></thead><tbody${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(data).rows, (row, ri) => {
								_push(`<tr class="border-b border-line hover:bg-surface-200" data-testid="db-row"${_scopeId}><td class="px-3 py-1.5"${_scopeId}><button type="button" class="cursor-pointer border-0 bg-transparent p-0 font-mono text-[12px] text-accent-text underline-offset-2 hover:underline"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Zeile ${((0, vue_exports.unref)(data).page - 1) * (0, vue_exports.unref)(data).size + ri + 1} öffnen`)} data-testid="db-row-open"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(((0, vue_exports.unref)(data).page - 1) * (0, vue_exports.unref)(data).size + ri + 1)}</button></td><!--[-->`);
								ssrRenderList((0, vue_exports.unref)(visible), ({ c, i }) => {
									_push(`<td class="${(0, server_renderer_exports.ssrRenderClass)([row[i] === null ? "text-ink-dim italic" : "text-ink-soft", "max-w-[320px] truncate px-3 py-1.5 font-mono text-[12.5px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("title", c.protected ? "geschützt" : row[i] === null ? "NULL" : String(row[i]))}${(0, server_renderer_exports.ssrRenderAttr)("data-col", c.name)}${_scopeId}>`);
									if (c.protected) _push(`<span class="text-ink-dim not-italic"${_scopeId}>geschützt</span>`);
									else if (c.ref && row[i] !== null) _push(`<button type="button" class="cursor-pointer rounded-xs border border-line-strong bg-transparent px-1.5 py-px font-mono text-[12px] text-ink-soft hover:border-accent"${(0, server_renderer_exports.ssrRenderAttr)("title", `${c.ref.table}.${c.ref.column} = ${row[i]}`)} data-testid="db-fk"${_scopeId}><span class="text-accent-text"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(row[i])}</span>${(0, server_renderer_exports.ssrInterpolate)(label(c.name, row[i] ?? null) ? ` ${label(c.name, row[i] ?? null)}` : "")}</button>`);
									else _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(cellText)(row[i] ?? null, c.shape))}<!--]-->`);
									_push(`</td>`);
								});
								_push(`<!--]--></tr>`);
							});
							_push(`<!--]-->`);
							if (!(0, vue_exports.unref)(data).rows.length) _push(`<tr${_scopeId}><td${(0, server_renderer_exports.ssrRenderAttr)("colspan", (0, vue_exports.unref)(visible).length + 1)} class="px-4 py-6 text-[13px] text-ink-muted"${_scopeId}> Keine Zeilen. </td></tr>`);
							else _push(`<!---->`);
							_push(`</tbody></table></div>`);
						} else _push(`<!---->`);
						if ((0, vue_exports.unref)(data)) {
							_push(`<div class="flex flex-wrap items-center gap-3 px-4 py-3 text-[12px] text-ink-muted"${_scopeId}><span data-testid="db-grid-range"${_scopeId}>Zeilen ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).total ? fmtNum(((0, vue_exports.unref)(data).page - 1) * (0, vue_exports.unref)(data).size + 1) : 0)}–${(0, server_renderer_exports.ssrInterpolate)(fmtNum(((0, vue_exports.unref)(data).page - 1) * (0, vue_exports.unref)(data).size + (0, vue_exports.unref)(data).rows.length))} von ${(0, server_renderer_exports.ssrInterpolate)(fmtNum((0, vue_exports.unref)(data).total))}</span><span class="flex-1"${_scopeId}></span>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								disabled: (0, vue_exports.unref)(data).page <= 1,
								"aria-label": "Vorige Seite",
								onClick: ($event) => go({ p: (0, vue_exports.unref)(page) - 1 }, false)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` ‹ `);
									else return [(0, vue_exports.createTextVNode)(" ‹ ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<span${_scopeId}>Seite ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).page)} / ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(pages))}</span>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								disabled: (0, vue_exports.unref)(data).page >= (0, vue_exports.unref)(pages),
								"aria-label": "Nächste Seite",
								"data-testid": "db-next",
								onClick: ($event) => go({ p: (0, vue_exports.unref)(page) + 1 }, false)
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` › `);
									else return [(0, vue_exports.createTextVNode)(" › ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								modelValue: (0, vue_exports.unref)(size),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(size) ? size.value = $event : null,
								modelModifiers: { number: true },
								as: "select",
								size: "s",
								"aria-label": "Zeilen je Seite"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", 25)}${_scopeId}> 25 </option><option${(0, server_renderer_exports.ssrRenderAttr)("value", 50)}${_scopeId}> 50 </option><option${(0, server_renderer_exports.ssrRenderAttr)("value", 100)}${_scopeId}> 100 </option><option${(0, server_renderer_exports.ssrRenderAttr)("value", 200)}${_scopeId}> 200 </option>`);
									else return [
										(0, vue_exports.createVNode)("option", { value: 25 }, " 25 "),
										(0, vue_exports.createVNode)("option", { value: 50 }, " 50 "),
										(0, vue_exports.createVNode)("option", { value: 100 }, " 100 "),
										(0, vue_exports.createVNode)("option", { value: 200 }, " 200 ")
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<span${_scopeId}>je Seite</span></div>`);
						} else _push(`<!---->`);
					} else return [
						(0, vue_exports.createVNode)(CardHead_default, { class: "flex-wrap gap-3" }, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)("b", {
									class: "font-mono text-[15px] text-ink",
									"data-testid": "db-grid-table"
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(table)), 1),
								(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
									key: 0,
									size: "s"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).area), 1)]),
									_: 1
								})) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 1,
									class: "text-[12px] text-ink-muted",
									"data-testid": "db-grid-total"
								}, (0, vue_exports.toDisplayString)(fmtNum((0, vue_exports.unref)(data).total)) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).total === 1 ? "Zeile" : "Zeilen") + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).ms) + " ms", 1)) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.createVNode)("span", { class: "flex-1" }),
								(0, vue_exports.createVNode)("div", { class: "relative" }, [(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									"aria-expanded": (0, vue_exports.unref)(colsOpen),
									"data-testid": "db-cols",
									onClick: ($event) => colsOpen.value = !(0, vue_exports.unref)(colsOpen)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Spalten "), (0, vue_exports.createVNode)(Glyph_default, { name: "chevron-down" })]),
									_: 1
								}, 8, ["aria-expanded", "onClick"]), (0, vue_exports.unref)(colsOpen) && (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
									key: 0,
									class: "absolute right-0 z-20 mt-1 flex max-h-80 w-60 flex-col gap-1 overflow-y-auto rounded-md border border-line bg-surface-200 p-2"
								}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).columns, (c) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("label", {
										key: c.name,
										class: "flex items-center gap-2 font-mono text-[12px] text-ink-soft"
									}, [(0, vue_exports.createVNode)("input", {
										type: "checkbox",
										checked: !((0, vue_exports.unref)(hidden)[(0, vue_exports.unref)(data).table] ?? []).includes(c.name),
										onChange: ($event) => toggleCol(c.name)
									}, null, 40, ["checked", "onChange"]), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(c.name), 1)]);
								}), 128))])) : (0, vue_exports.createCommentVNode)("", true)]),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									disabled: !(0, vue_exports.unref)(data),
									"data-testid": "db-export-csv",
									onClick: ($event) => download("csv")
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" CSV ")]),
									_: 1
								}, 8, ["disabled", "onClick"]),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									disabled: !(0, vue_exports.unref)(data),
									onClick: ($event) => download("json")
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" JSON ")]),
									_: 1
								}, 8, ["disabled", "onClick"]),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									"data-testid": "db-to-schema",
									onClick: ($event) => emit("schema", (0, vue_exports.unref)(table))
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Schema ")]),
									_: 1
								}, 8, ["onClick"])
							]),
							_: 1
						}),
						(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2 border-b border-line px-4 py-3" }, [
							(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(searchInput),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(searchInput) ? searchInput.value = $event : null,
								size: "s",
								class: "w-64",
								placeholder: `In ${(0, vue_exports.unref)(table)} suchen …`,
								"aria-label": "In der Tabelle suchen",
								"data-testid": "db-grid-search"
							}, null, 8, [
								"modelValue",
								"onUpdate:modelValue",
								"placeholder"
							]),
							((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(filters), (f, i) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
									key: i,
									size: "s",
									variant: "ok",
									"data-testid": "db-filter-chip"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(f.column) + " " + (0, vue_exports.toDisplayString)(opLabel(f.op)) + " " + (0, vue_exports.toDisplayString)(f.value ?? "") + " ", 1), (0, vue_exports.createVNode)("button", {
										type: "button",
										class: "cursor-pointer border-0 bg-transparent p-0 text-inherit",
										"aria-label": `Filter ${f.column} entfernen`,
										onClick: ($event) => removeFilter(i)
									}, [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })], 8, ["aria-label", "onClick"])]),
									_: 2
								}, 1024);
							}), 128)),
							(0, vue_exports.unref)(adding) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(draft).column,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(draft).column = $event,
									as: "select",
									size: "s",
									"aria-label": "Spalte",
									"data-testid": "db-filter-column"
								}, {
									default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(filterable), (c) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: c.name,
											value: c.name
										}, (0, vue_exports.toDisplayString)(c.name), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"]),
								(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(draft).op,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(draft).op = $event,
									as: "select",
									size: "s",
									"aria-label": "Bedingung",
									"data-testid": "db-filter-op"
								}, {
									default: (0, vue_exports.withCtx)(() => [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(__props.ops, (o) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
											key: o.op,
											value: o.op
										}, (0, vue_exports.toDisplayString)(o.label), 9, ["value"]);
									}), 128))]),
									_: 1
								}, 8, ["modelValue", "onUpdate:modelValue"]),
								__props.ops.find((o) => o.op === (0, vue_exports.unref)(draft).op)?.needsValue ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Input_default, {
									key: 0,
									modelValue: (0, vue_exports.unref)(draft).value,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(draft).value = $event,
									size: "s",
									class: "w-40",
									"aria-label": "Wert",
									"data-testid": "db-filter-value",
									onKeydown: (0, vue_exports.withKeys)(addFilter, ["enter"])
								}, null, 8, ["modelValue", "onUpdate:modelValue"])) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									variant: "primary",
									"data-testid": "db-filter-add",
									onClick: addFilter
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Filtern ")]),
									_: 1
								}),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									variant: "ghost",
									onClick: ($event) => adding.value = false
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
									_: 1
								}, 8, ["onClick"])
							], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
								key: 1,
								size: "s",
								"data-testid": "db-filter-open",
								onClick: openFilter
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" + Filter ")]),
								_: 1
							})),
							(0, vue_exports.createVNode)("span", { class: "flex-1" }),
							(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "nur lesen")
						]),
						(0, vue_exports.unref)(error) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 0,
							class: "m-0 p-5 text-[13px] text-danger-text",
							"data-testid": "db-grid-error"
						}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(error)), 1)) : (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 1,
							class: ["max-h-[65vh] overflow-auto", (0, vue_exports.unref)(loading) ? "opacity-60" : ""]
						}, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[13px]" }, [(0, vue_exports.createVNode)("thead", { class: "sticky top-0 z-10 bg-surface-100" }, [(0, vue_exports.createVNode)("tr", { class: "border-b border-line" }, [(0, vue_exports.createVNode)("th", { class: "px-3 py-2 font-mono text-[11px] font-normal text-ink-dim" }, " # "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(visible), ({ c }) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("th", {
								key: c.name,
								class: "px-3 py-2 align-bottom font-normal whitespace-nowrap",
								"aria-sort": (0, vue_exports.unref)(sort) === c.name ? (0, vue_exports.unref)(dir) === "desc" ? "descending" : "ascending" : void 0
							}, [(0, vue_exports.createVNode)("button", {
								type: "button",
								class: "flex cursor-pointer flex-col items-start border-0 bg-transparent p-0 text-left disabled:cursor-default",
								disabled: c.protected,
								"data-col": c.name,
								"data-testid": "db-col-head",
								onClick: ($event) => sortBy(c.name)
							}, [(0, vue_exports.createVNode)("span", { class: "font-mono text-[12.5px] font-medium text-ink" }, [c.key === "PRI" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Glyph_default, {
								key: 0,
								name: "key",
								class: "mr-1"
							})) : c.ref ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Glyph_default, {
								key: 1,
								name: "external",
								class: "mr-1"
							})) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.name) + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(sort) === c.name ? (0, vue_exports.unref)(dir) === "desc" ? " ↓" : " ↑" : ""), 1)]), (0, vue_exports.createVNode)("span", { class: "font-mono text-[10.5px] text-ink-dim" }, (0, vue_exports.toDisplayString)(c.type) + (0, vue_exports.toDisplayString)(c.protected ? " · geschützt" : ""), 1)], 8, [
								"disabled",
								"data-col",
								"onClick"
							])], 8, ["aria-sort"]);
						}), 128))])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).rows, (row, ri) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
								key: ri,
								class: "border-b border-line hover:bg-surface-200",
								"data-testid": "db-row"
							}, [(0, vue_exports.createVNode)("td", { class: "px-3 py-1.5" }, [(0, vue_exports.createVNode)("button", {
								type: "button",
								class: "cursor-pointer border-0 bg-transparent p-0 font-mono text-[12px] text-accent-text underline-offset-2 hover:underline",
								"aria-label": `Zeile ${((0, vue_exports.unref)(data).page - 1) * (0, vue_exports.unref)(data).size + ri + 1} öffnen`,
								"data-testid": "db-row-open",
								onClick: ($event) => drawer.value = ri
							}, (0, vue_exports.toDisplayString)(((0, vue_exports.unref)(data).page - 1) * (0, vue_exports.unref)(data).size + ri + 1), 9, ["aria-label", "onClick"])]), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(visible), ({ c, i }) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("td", {
									key: c.name,
									class: ["max-w-[320px] truncate px-3 py-1.5 font-mono text-[12.5px]", row[i] === null ? "text-ink-dim italic" : "text-ink-soft"],
									title: c.protected ? "geschützt" : row[i] === null ? "NULL" : String(row[i]),
									"data-col": c.name
								}, [c.protected ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 0,
									class: "text-ink-dim not-italic"
								}, "geschützt")) : c.ref && row[i] !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
									key: 1,
									type: "button",
									class: "cursor-pointer rounded-xs border border-line-strong bg-transparent px-1.5 py-px font-mono text-[12px] text-ink-soft hover:border-accent",
									title: `${c.ref.table}.${c.ref.column} = ${row[i]}`,
									"data-testid": "db-fk",
									onClick: ($event) => follow(c.ref, row[i] ?? null)
								}, [(0, vue_exports.createVNode)("span", { class: "text-accent-text" }, (0, vue_exports.toDisplayString)(row[i]), 1), (0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(label(c.name, row[i] ?? null) ? ` ${label(c.name, row[i] ?? null)}` : ""), 1)], 8, ["title", "onClick"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(cellText)(row[i] ?? null, c.shape)), 1)], 64))], 10, ["title", "data-col"]);
							}), 128))]);
						}), 128)), !(0, vue_exports.unref)(data).rows.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", { key: 0 }, [(0, vue_exports.createVNode)("td", {
							colspan: (0, vue_exports.unref)(visible).length + 1,
							class: "px-4 py-6 text-[13px] text-ink-muted"
						}, " Keine Zeilen. ", 8, ["colspan"])])) : (0, vue_exports.createCommentVNode)("", true)])])], 2)) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 2,
							class: "flex flex-wrap items-center gap-3 px-4 py-3 text-[12px] text-ink-muted"
						}, [
							(0, vue_exports.createVNode)("span", { "data-testid": "db-grid-range" }, "Zeilen " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).total ? fmtNum(((0, vue_exports.unref)(data).page - 1) * (0, vue_exports.unref)(data).size + 1) : 0) + "–" + (0, vue_exports.toDisplayString)(fmtNum(((0, vue_exports.unref)(data).page - 1) * (0, vue_exports.unref)(data).size + (0, vue_exports.unref)(data).rows.length)) + " von " + (0, vue_exports.toDisplayString)(fmtNum((0, vue_exports.unref)(data).total)), 1),
							(0, vue_exports.createVNode)("span", { class: "flex-1" }),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								disabled: (0, vue_exports.unref)(data).page <= 1,
								"aria-label": "Vorige Seite",
								onClick: ($event) => go({ p: (0, vue_exports.unref)(page) - 1 }, false)
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" ‹ ")]),
								_: 1
							}, 8, ["disabled", "onClick"]),
							(0, vue_exports.createVNode)("span", null, "Seite " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).page) + " / " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(pages)), 1),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								disabled: (0, vue_exports.unref)(data).page >= (0, vue_exports.unref)(pages),
								"aria-label": "Nächste Seite",
								"data-testid": "db-next",
								onClick: ($event) => go({ p: (0, vue_exports.unref)(page) + 1 }, false)
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" › ")]),
								_: 1
							}, 8, ["disabled", "onClick"]),
							(0, vue_exports.createVNode)(Input_default, {
								modelValue: (0, vue_exports.unref)(size),
								"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(size) ? size.value = $event : null,
								modelModifiers: { number: true },
								as: "select",
								size: "s",
								"aria-label": "Zeilen je Seite"
							}, {
								default: (0, vue_exports.withCtx)(() => [
									(0, vue_exports.createVNode)("option", { value: 25 }, " 25 "),
									(0, vue_exports.createVNode)("option", { value: 50 }, " 50 "),
									(0, vue_exports.createVNode)("option", { value: 100 }, " 100 "),
									(0, vue_exports.createVNode)("option", { value: 200 }, " 200 ")
								]),
								_: 1
							}, 8, ["modelValue", "onUpdate:modelValue"]),
							(0, vue_exports.createVNode)("span", null, "je Seite")
						])) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
			(0, server_renderer_exports.ssrRenderTeleport)(_push, (_push) => {
				if ((0, vue_exports.unref)(drawerRow) && (0, vue_exports.unref)(data)) _push(`<div class="fixed inset-0 z-40 bg-black/40"></div>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(drawerRow) && (0, vue_exports.unref)(data)) {
					_push(`<aside class="fixed inset-y-0 right-0 z-50 flex w-[min(560px,100%)] flex-col overflow-y-auto border-l border-line bg-surface-100"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `Zeile aus ${(0, vue_exports.unref)(data).table}`)} data-testid="db-drawer"><div class="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface-100 px-5 py-3"><div class="flex min-w-0 flex-1 flex-col">`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).table.toUpperCase())}`);
							else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).table.toUpperCase()), 1)];
						}),
						_: 1
					}, _parent));
					_push(`<b class="font-display text-[20px] text-ink">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(pk).length === 1 ? `${(0, vue_exports.unref)(pk)[0].name.toUpperCase()} ${(0, vue_exports.unref)(drawerRow)[(0, vue_exports.unref)(data).columns.indexOf((0, vue_exports.unref)(pk)[0])]}` : `Zeile ${((0, vue_exports.unref)(data).page - 1) * (0, vue_exports.unref)(data).size + (0, vue_exports.unref)(drawer) + 1}`)}</b></div>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "s",
						"aria-label": "Zeile schließen",
						onClick: ($event) => drawer.value = null
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent, _scopeId));
							else return [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })];
						}),
						_: 1
					}, _parent));
					_push(`</div>`);
					if ((0, vue_exports.unref)(memberLink) || (0, vue_exports.unref)(drawerKey)) {
						_push(`<div class="flex flex-wrap gap-2 px-5 pt-4">`);
						if ((0, vue_exports.unref)(drawerKey)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							"data-testid": "db-drawer-bundle",
							onClick: ($event) => {
								emit("bundle", (0, vue_exports.unref)(data).table, (0, vue_exports.unref)(drawerKey));
								drawer.value = null;
							}
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Alles dazu (Datensatz) `);
								else return [(0, vue_exports.createTextVNode)(" Alles dazu (Datensatz) ")];
							}),
							_: 1
						}, _parent));
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(memberLink)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							to: (0, vue_exports.unref)(memberLink)
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push(` Personalakte öffnen `);
									_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "external" }, null, _parent, _scopeId));
								} else return [(0, vue_exports.createTextVNode)(" Personalakte öffnen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })];
							}),
							_: 1
						}, _parent));
						else _push(`<!---->`);
						_push(`</div>`);
					} else _push(`<!---->`);
					_push(`<dl class="m-0 flex flex-col px-5 py-3"><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(data).columns, (c, i) => {
						_push(`<div class="grid grid-cols-[180px_minmax(0,1fr)] gap-3 border-b border-line py-2.5" data-testid="db-drawer-field"><dt class="flex flex-col"><span class="font-mono text-[12.5px] font-medium text-ink">`);
						if (c.key === "PRI") _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, {
							name: "key",
							class: "mr-1"
						}, null, _parent));
						else _push(`<!---->`);
						_push(`${(0, server_renderer_exports.ssrInterpolate)(c.name)}</span><span class="font-mono text-[10.5px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(c.type)}${(0, server_renderer_exports.ssrInterpolate)(c.nullable ? " · NULL" : "")}</span></dt><dd class="m-0 min-w-0 font-mono text-[12.5px] break-words text-ink-soft">`);
						if (editable(c, (0, vue_exports.unref)(drawerRow)[i] ?? null)) {
							_push(`<div class="flex flex-col gap-1">`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
								as: c.shape === "long" ? "textarea" : void 0,
								size: "s",
								"model-value": fieldValue(c.name, (0, vue_exports.unref)(drawerRow)[i] ?? null).value,
								disabled: fieldValue(c.name, (0, vue_exports.unref)(drawerRow)[i] ?? null).isNull,
								"aria-label": c.name,
								"data-col": c.name,
								"data-testid": "db-edit-field",
								"onUpdate:modelValue": (v) => setField(c.name, (0, vue_exports.unref)(drawerRow)[i] ?? null, { value: String(v ?? "") })
							}, null, _parent));
							if (c.nullable) _push(`<label class="flex items-center gap-1.5 text-[11px] text-ink-dim"><input type="checkbox"${(0, server_renderer_exports.ssrIncludeBooleanAttr)(fieldValue(c.name, (0, vue_exports.unref)(drawerRow)[i] ?? null).isNull) ? " checked" : ""}> NULL </label>`);
							else _push(`<!---->`);
							_push(`</div>`);
						} else if (c.protected) _push(`<span class="text-ink-dim">geschützt</span>`);
						else if ((0, vue_exports.unref)(drawerRow)[i] === null) _push(`<span class="text-ink-dim italic">NULL</span>`);
						else if (c.ref) _push(`<button type="button" class="cursor-pointer rounded-xs border border-line-strong bg-transparent px-1.5 py-px font-mono text-[12px] text-ink-soft hover:border-accent"><span class="text-accent-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(drawerRow)[i])}</span>${(0, server_renderer_exports.ssrInterpolate)(label(c.name, (0, vue_exports.unref)(drawerRow)[i] ?? null) ? ` ${label(c.name, (0, vue_exports.unref)(drawerRow)[i] ?? null)}` : "")}</button>`);
						else if (isJson((0, vue_exports.unref)(drawerRow)[i] ?? null)) _push(`<pre class="m-0 max-h-60 overflow-auto rounded-sm bg-bg p-2 text-[11.5px] whitespace-pre-wrap">${(0, server_renderer_exports.ssrInterpolate)(pretty((0, vue_exports.unref)(drawerRow)[i] ?? null))}</pre>`);
						else _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(cellText)((0, vue_exports.unref)(drawerRow)[i] ?? null, c.shape))}<!--]-->`);
						_push(`</dd></div>`);
					});
					_push(`<!--]--></dl>`);
					if (__props.writeActive) {
						_push(`<div class="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-danger-text bg-surface-100 px-5 py-3"><span class="text-[12px] text-danger-text">Schreibmodus: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(dirty).length ? `${(0, vue_exports.unref)(dirty).length} ${(0, vue_exports.unref)(dirty).length === 1 ? "Feld" : "Felder"} geändert` : "Felder ändern, dann speichern")}</span><span class="flex-1"></span>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "ghost",
							disabled: !(0, vue_exports.unref)(dirty).length,
							onClick: ($event) => edits.value = {}
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Verwerfen `);
								else return [(0, vue_exports.createTextVNode)(" Verwerfen ")];
							}),
							_: 1
						}, _parent));
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							size: "s",
							variant: "primary",
							disabled: !(0, vue_exports.unref)(dirty).length || (0, vue_exports.unref)(saving),
							"data-testid": "db-edit-save",
							onClick: saveEdits
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Speichern `);
								else return [(0, vue_exports.createTextVNode)(" Speichern ")];
							}),
							_: 1
						}, _parent));
						_push(`</div>`);
					} else _push(`<!---->`);
					if ((0, vue_exports.unref)(refs) && (0, vue_exports.unref)(refs).refs.length) {
						_push(`<div class="flex flex-col gap-2 px-5 pb-5">`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`VERWEISE AUF DIESE ZEILE`);
								else return [(0, vue_exports.createTextVNode)("VERWEISE AUF DIESE ZEILE")];
							}),
							_: 1
						}, _parent));
						_push(`<div class="flex flex-wrap gap-2"><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(refs).refs, (r) => {
							_push(`<button type="button" class="cursor-pointer rounded-xs border border-line-strong bg-transparent px-2 py-1 font-mono text-[12px] text-ink-soft hover:border-accent disabled:cursor-default disabled:opacity-50"${(0, server_renderer_exports.ssrIncludeBooleanAttr)(!r.count) ? " disabled" : ""} data-testid="db-drawer-ref"><b class="text-ink">${(0, server_renderer_exports.ssrInterpolate)(r.table)}</b>.${(0, server_renderer_exports.ssrInterpolate)(r.column)} · ${(0, server_renderer_exports.ssrInterpolate)(r.count ?? "?")}</button>`);
						});
						_push(`<!--]--></div>`);
						if ((0, vue_exports.unref)(refs).more) _push(`<span class="text-[12px] text-ink-dim">und ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(refs).more)} weitere Verweise</span>`);
						else _push(`<!---->`);
						_push(`</div>`);
					} else _push(`<!---->`);
					_push(`<p class="mt-auto border-t border-line px-5 py-3 text-[12px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(__props.writeActive ? "Schlüssel, geschützte Spalten, Binärdaten und gekürzte Texte lassen sich hier nicht ändern." : "Nur lesen.")} Lange Texte sind nach 2.000 Zeichen gekürzt, Binärdaten zeigen nur ihre Größe. </p></aside>`);
				} else _push(`<!---->`);
			}, "body", false, _parent);
			_push(`</div>`);
		};
	}
});
// app/components/dev/DbBrowse.vue
var _sfc_setup$7 = DbBrowse_vue_vue_type_script_setup_true_lang_default.setup;
DbBrowse_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbBrowse.vue");
	return _sfc_setup$7 ? _sfc_setup$7(props, ctx) : void 0;
};
var DbBrowse_default = Object.assign(DbBrowse_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbBrowse" });
// app/components/dev/DbBundle.vue?vue&type=script&setup=true&lang.ts
var DbBundle_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbBundle",
	__ssrInlineRender: true,
	props: { tables: {} },
	emits: ["browse"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const route = useRoute();
		const { conn, withConn } = useDbConnection();
		const router = useRouter();
		const root = (0, vue_exports.computed)(() => typeof route.query.root === "string" && props.tables.some((t) => t.name === route.query.root) ? route.query.root : props.tables.some((t) => t.name === "member") ? "member" : props.tables[0]?.name ?? "");
		const id = (0, vue_exports.computed)(() => typeof route.query.id === "string" && route.query.id ? route.query.id : null);
		function go(next) {
			const query = {
				tab: "datensatz",
				root: next.root ?? root.value
			};
			const i = next.id === void 0 ? id.value : next.id;
			if (i) query.id = i;
			router.replace({ query: withConn(query) });
		}
		const presets = (0, vue_exports.computed)(() => conn.value === "portal" ? DB_BUNDLE_PRESETS.filter((p) => props.tables.some((t) => t.name === p.table)) : []);
		const preset = (0, vue_exports.computed)(() => presets.value.find((p) => p.table === root.value) ?? null);
		const otherTables = (0, vue_exports.computed)(() => props.tables.filter((t) => !presets.value.some((p) => p.table === t.name)));
		const search = (0, vue_exports.ref)("");
		const hits = (0, vue_exports.ref)([]);
		const searching = (0, vue_exports.ref)(false);
		let timer;
		(0, vue_exports.watch)([search, root], () => {
			clearTimeout(timer);
			hits.value = [];
			const needle = search.value.trim();
			if (!needle) return;
			timer = setTimeout(async () => {
				searching.value = true;
				try {
					const res = await $fetch$1(`/api/dev/db/tables/${encodeURIComponent(root.value)}/rows`, { query: withConn({
						q: needle,
						size: 25
					}) });
					const pkIdx = res.columns.findIndex((c) => c.key === "PRI");
					const label = dbLabelColumn(res.columns.filter((c) => !c.protected).map((c) => c.name));
					const lIdx = label ? res.columns.findIndex((c) => c.name === label) : -1;
					hits.value = pkIdx < 0 ? [] : res.rows.slice(0, 8).map((r) => ({
						id: String(r[pkIdx]),
						label: lIdx >= 0 ? String(r[lIdx] ?? "") : ""
					}));
				} catch {
					hits.value = [];
				} finally {
					searching.value = false;
				}
			}, 350);
		});
		function pickTable(v) {
			if (v) go({
				root: String(v),
				id: null
			});
		}
		function pick(i) {
			search.value = "";
			go({ id: i });
		}
		const data = (0, vue_exports.ref)(null);
		const error = (0, vue_exports.ref)("");
		const loading = (0, vue_exports.ref)(false);
		const open = (0, vue_exports.ref)(/* @__PURE__ */ new Set());
		(0, vue_exports.watch)([root, id], async ([r, i]) => {
			data.value = null;
			error.value = "";
			open.value = /* @__PURE__ */ new Set();
			if (!i) return;
			loading.value = true;
			try {
				data.value = await $fetch$1("/api/dev/db/bundle", { query: withConn({
					table: r,
					id: i
				}) });
				if (data.value.groups.length <= 4) open.value = new Set(data.value.groups.map((g) => g.via));
			} catch (e) {
				error.value = apiError(e).message;
			} finally {
				loading.value = false;
			}
		}, { immediate: true });
		const level1 = (0, vue_exports.computed)(() => data.value?.groups.filter((g) => g.level === 1) ?? []);
		const level2 = (0, vue_exports.computed)(() => data.value?.groups.filter((g) => g.level === 2) ?? []);
		const rowCount = (0, vue_exports.computed)(() => data.value ? data.value.groups.reduce((n, g) => n + g.rows.length, 1) : 0);
		function toggle(via) {
			const next = new Set(open.value);
			if (next.has(via)) next.delete(via);
			else next.add(via);
			open.value = next;
		}
		function toggleAll() {
			if (!data.value) return;
			open.value = open.value.size === data.value.groups.length ? /* @__PURE__ */ new Set() : new Set(data.value.groups.map((g) => g.via));
		}
		const label = (labels, col, v) => v === null ? "" : labels[col]?.[String(v)] ?? "";
		/** Spalte, über die die Gruppe an der Wurzel hängt (für den Sprung ins Datagrid) */
		function viaColumn(g) {
			return g.level === 1 ? g.via.split(".")[1] ?? null : null;
		}
		function exportJson() {
			if (!data.value) return;
			const asObjects = (cols, rows) => rows.map((r) => Object.fromEntries(cols.map((c, i) => [c.name, r[i] ?? null])));
			const out = {
				root: {
					table: data.value.root.table,
					[data.value.root.key]: data.value.root.id,
					row: asObjects(data.value.root.columns, [data.value.root.row])[0]
				},
				tables: data.value.groups.map((g) => ({
					table: g.table,
					via: g.via,
					total: g.total,
					rows: asObjects(g.columns, g.rows)
				})),
				note: `Je Tabelle höchstens ${DB_CONSOLE.bundleRows} Zeilen; geschützte Spalten sind leer.`
			};
			const a = (void 0).createElement("a");
			a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
			a.download = `datensatz-${data.value.root.table}-${data.value.root.id}.json`;
			a.click();
			URL.revokeObjectURL(a.href);
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-col gap-5" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`DATENSATZ`);
											else return [(0, vue_exports.createTextVNode)("DATENSATZ")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push(`<span class="text-[12px] text-ink-muted"${_scopeId}>eine Zeile und alles, was per Fremdschlüssel daran hängt</span>`);
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("DATENSATZ")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, "eine Zeile und alles, was per Fremdschlüssel daran hängt")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-3 px-5 py-4"${_scopeId}><div class="flex flex-wrap items-center gap-2"${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(presets), (p) => {
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								key: p.table,
								size: "s",
								variant: (0, vue_exports.unref)(root) === p.table ? "primary" : void 0,
								"data-testid": `db-bundle-preset-${p.table}`,
								onClick: ($event) => go({
									root: p.table,
									id: null
								})
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(p.label)}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(p.label), 1)];
								}),
								_: 2
							}, _parent, _scopeId));
						});
						_push(`<!--]-->`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							"model-value": (0, vue_exports.unref)(preset) ? "" : (0, vue_exports.unref)(root),
							as: "select",
							size: "s",
							"aria-label": "Andere Tabelle",
							"data-testid": "db-bundle-table",
							"onUpdate:modelValue": pickTable
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push(`<option value=""${_scopeId}> Andere Tabelle … </option><!--[-->`);
									ssrRenderList((0, vue_exports.unref)(otherTables), (t) => {
										_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", t.name)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.name)}</option>`);
									});
									_push(`<!--]-->`);
								} else return [(0, vue_exports.createVNode)("option", { value: "" }, " Andere Tabelle … "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(otherTables), (t) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
										key: t.name,
										value: t.name
									}, (0, vue_exports.toDisplayString)(t.name), 9, ["value"]);
								}), 128))];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`</div><div class="relative flex flex-wrap items-center gap-2"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(search),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
							size: "s",
							class: "w-80",
							placeholder: `${(0, vue_exports.unref)(preset)?.label ?? (0, vue_exports.unref)(root)} suchen: ${(0, vue_exports.unref)(preset)?.hint ?? "Text oder ID"}`,
							"aria-label": `${(0, vue_exports.unref)(preset)?.label ?? (0, vue_exports.unref)(root)} suchen`,
							"data-testid": "db-bundle-search",
							onKeydown: ($event) => (0, vue_exports.unref)(hits)[0] ? pick((0, vue_exports.unref)(hits)[0].id) : /^\d+$/.test((0, vue_exports.unref)(search).trim()) && pick((0, vue_exports.unref)(search).trim())
						}, null, _parent, _scopeId));
						if ((0, vue_exports.unref)(searching)) _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>sucht …</span>`);
						else if ((0, vue_exports.unref)(search).trim() && !(0, vue_exports.unref)(hits).length) _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>nichts gefunden${(0, server_renderer_exports.ssrInterpolate)(/^\d+$/.test((0, vue_exports.unref)(search).trim()) ? ", Enter öffnet die ID" : "")}</span>`);
						else _push(`<!---->`);
						_push(`</div>`);
						if ((0, vue_exports.unref)(hits).length) {
							_push(`<div class="flex flex-wrap gap-2"${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(hits), (h) => {
								_push(`<button type="button" class="cursor-pointer rounded-xs border border-line-strong bg-transparent px-2 py-1 font-mono text-[12.5px] text-ink-soft hover:border-accent" data-testid="db-bundle-hit"${_scopeId}><span class="text-accent-text"${_scopeId}>#${(0, server_renderer_exports.ssrInterpolate)(h.id)}</span> ${(0, server_renderer_exports.ssrInterpolate)(h.label)}</button>`);
							});
							_push(`<!--]--></div>`);
						} else _push(`<!---->`);
						_push(`</div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("DATENSATZ")]),
							_: 1
						}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, "eine Zeile und alles, was per Fremdschlüssel daran hängt")]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4" }, [
						(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(presets), (p) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
								key: p.table,
								size: "s",
								variant: (0, vue_exports.unref)(root) === p.table ? "primary" : void 0,
								"data-testid": `db-bundle-preset-${p.table}`,
								onClick: ($event) => go({
									root: p.table,
									id: null
								})
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(p.label), 1)]),
								_: 2
							}, 1032, [
								"variant",
								"data-testid",
								"onClick"
							]);
						}), 128)), (0, vue_exports.createVNode)(Input_default, {
							"model-value": (0, vue_exports.unref)(preset) ? "" : (0, vue_exports.unref)(root),
							as: "select",
							size: "s",
							"aria-label": "Andere Tabelle",
							"data-testid": "db-bundle-table",
							"onUpdate:modelValue": pickTable
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("option", { value: "" }, " Andere Tabelle … "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(otherTables), (t) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
									key: t.name,
									value: t.name
								}, (0, vue_exports.toDisplayString)(t.name), 9, ["value"]);
							}), 128))]),
							_: 1
						}, 8, ["model-value"])]),
						(0, vue_exports.createVNode)("div", { class: "relative flex flex-wrap items-center gap-2" }, [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(search),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(search) ? search.value = $event : null,
							size: "s",
							class: "w-80",
							placeholder: `${(0, vue_exports.unref)(preset)?.label ?? (0, vue_exports.unref)(root)} suchen: ${(0, vue_exports.unref)(preset)?.hint ?? "Text oder ID"}`,
							"aria-label": `${(0, vue_exports.unref)(preset)?.label ?? (0, vue_exports.unref)(root)} suchen`,
							"data-testid": "db-bundle-search",
							onKeydown: (0, vue_exports.withKeys)(($event) => (0, vue_exports.unref)(hits)[0] ? pick((0, vue_exports.unref)(hits)[0].id) : /^\d+$/.test((0, vue_exports.unref)(search).trim()) && pick((0, vue_exports.unref)(search).trim()), ["enter"])
						}, null, 8, [
							"modelValue",
							"onUpdate:modelValue",
							"placeholder",
							"aria-label",
							"onKeydown"
						]), (0, vue_exports.unref)(searching) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 0,
							class: "text-[12px] text-ink-dim"
						}, "sucht …")) : (0, vue_exports.unref)(search).trim() && !(0, vue_exports.unref)(hits).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 1,
							class: "text-[12px] text-ink-dim"
						}, "nichts gefunden" + (0, vue_exports.toDisplayString)(/^\d+$/.test((0, vue_exports.unref)(search).trim()) ? ", Enter öffnet die ID" : ""), 1)) : (0, vue_exports.createCommentVNode)("", true)]),
						(0, vue_exports.unref)(hits).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex flex-wrap gap-2"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(hits), (h) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
								key: h.id,
								type: "button",
								class: "cursor-pointer rounded-xs border border-line-strong bg-transparent px-2 py-1 font-mono text-[12.5px] text-ink-soft hover:border-accent",
								"data-testid": "db-bundle-hit",
								onClick: ($event) => pick(h.id)
							}, [(0, vue_exports.createVNode)("span", { class: "text-accent-text" }, "#" + (0, vue_exports.toDisplayString)(h.id), 1), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)(h.label), 1)], 8, ["onClick"]);
						}), 128))])) : (0, vue_exports.createCommentVNode)("", true)
					])];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(loading)) _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "px-5 py-4 text-[13px] text-ink-muted" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Sammle alle verknüpften Tabellen … `);
					else return [(0, vue_exports.createTextVNode)(" Sammle alle verknüpften Tabellen … ")];
				}),
				_: 1
			}, _parent));
			else if ((0, vue_exports.unref)(error)) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
				variant: "danger",
				"data-testid": "db-bundle-error"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(error))}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(error)), 1)];
				}),
				_: 1
			}, _parent));
			else if (!(0, vue_exports.unref)(id)) _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "px-5 py-4 text-[13px] text-ink-muted" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Oben suchen und eine Zeile wählen. Aus dem Datagrid geht es auch: Zeile öffnen › „Alles dazu (Datensatz)“. `);
					else return [(0, vue_exports.createTextVNode)(" Oben suchen und eine Zeile wählen. Aus dem Datagrid geht es auch: Zeile öffnen › „Alles dazu (Datensatz)“. ")];
				}),
				_: 1
			}, _parent));
			else if ((0, vue_exports.unref)(data)) {
				_push(`<!--[-->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "db-bundle-root" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, { class: "flex-wrap gap-3" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<div class="flex min-w-0 flex-col"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(((0, vue_exports.unref)(preset)?.label ?? (0, vue_exports.unref)(data).root.table).toUpperCase())} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).root.key)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).root.id)}`);
												else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(((0, vue_exports.unref)(preset)?.label ?? (0, vue_exports.unref)(data).root.table).toUpperCase()) + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).root.key) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).root.id), 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<b class="font-display text-[20px] text-ink" data-testid="db-bundle-title"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).root.label ?? `${(0, vue_exports.unref)(data).root.table} #${(0, vue_exports.unref)(data).root.id}`)}</b></div><span class="text-[12px] text-ink-muted" data-testid="db-bundle-meta"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).groups.length)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).groups.length === 1 ? "Tabelle" : "Tabellen")} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(rowCount).toLocaleString("de-DE"))} Zeilen · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).ms)} ms</span><span class="flex-1"${_scopeId}></span>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "s",
											"data-testid": "db-bundle-toggle-all",
											onClick: toggleAll
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(open).size === (0, vue_exports.unref)(data).groups.length ? "Alle zuklappen" : "Alle aufklappen")}`);
												else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(open).size === (0, vue_exports.unref)(data).groups.length ? "Alle zuklappen" : "Alle aufklappen"), 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "s",
											"data-testid": "db-bundle-export",
											onClick: exportJson
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` JSON `);
												else return [(0, vue_exports.createTextVNode)(" JSON ")];
											}),
											_: 1
										}, _parent, _scopeId));
									} else return [
										(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col" }, [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(((0, vue_exports.unref)(preset)?.label ?? (0, vue_exports.unref)(data).root.table).toUpperCase()) + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).root.key) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).root.id), 1)]),
											_: 1
										}), (0, vue_exports.createVNode)("b", {
											class: "font-display text-[20px] text-ink",
											"data-testid": "db-bundle-title"
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).root.label ?? `${(0, vue_exports.unref)(data).root.table} #${(0, vue_exports.unref)(data).root.id}`), 1)]),
										(0, vue_exports.createVNode)("span", {
											class: "text-[12px] text-ink-muted",
											"data-testid": "db-bundle-meta"
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).groups.length) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).groups.length === 1 ? "Tabelle" : "Tabellen") + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(rowCount).toLocaleString("de-DE")) + " Zeilen · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).ms) + " ms", 1),
										(0, vue_exports.createVNode)("span", { class: "flex-1" }),
										(0, vue_exports.createVNode)(Button_default, {
											size: "s",
											"data-testid": "db-bundle-toggle-all",
											onClick: toggleAll
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(open).size === (0, vue_exports.unref)(data).groups.length ? "Alle zuklappen" : "Alle aufklappen"), 1)]),
											_: 1
										}),
										(0, vue_exports.createVNode)(Button_default, {
											size: "s",
											"data-testid": "db-bundle-export",
											onClick: exportJson
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" JSON ")]),
											_: 1
										})
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<dl class="m-0 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-5 gap-y-2 px-5 py-4"${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(data).root.columns, (c, i) => {
								_push(`<div class="flex min-w-0 flex-col"${_scopeId}><dt class="font-mono text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.name)}</dt><dd class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(data).root.row[i] === null ? "text-ink-dim italic" : "text-ink-soft", "m-0 truncate font-mono text-[12.5px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("title", c.protected ? "geschützt" : String((0, vue_exports.unref)(data).root.row[i] ?? "NULL"))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.protected ? "geschützt" : ("dbCellText" in _ctx ? _ctx.dbCellText : (0, vue_exports.unref)(dbCellText))((0, vue_exports.unref)(data).root.row[i] ?? null, c.shape))}`);
								if (label((0, vue_exports.unref)(data).root.labels, c.name, (0, vue_exports.unref)(data).root.row[i] ?? null)) _push(`<span class="text-ink-muted"${_scopeId}> · ${(0, server_renderer_exports.ssrInterpolate)(label((0, vue_exports.unref)(data).root.labels, c.name, (0, vue_exports.unref)(data).root.row[i] ?? null))}</span>`);
								else _push(`<!---->`);
								_push(`</dd></div>`);
							});
							_push(`<!--]--></dl>`);
						} else return [(0, vue_exports.createVNode)(CardHead_default, { class: "flex-wrap gap-3" }, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col" }, [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(((0, vue_exports.unref)(preset)?.label ?? (0, vue_exports.unref)(data).root.table).toUpperCase()) + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).root.key) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).root.id), 1)]),
									_: 1
								}), (0, vue_exports.createVNode)("b", {
									class: "font-display text-[20px] text-ink",
									"data-testid": "db-bundle-title"
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).root.label ?? `${(0, vue_exports.unref)(data).root.table} #${(0, vue_exports.unref)(data).root.id}`), 1)]),
								(0, vue_exports.createVNode)("span", {
									class: "text-[12px] text-ink-muted",
									"data-testid": "db-bundle-meta"
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).groups.length) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).groups.length === 1 ? "Tabelle" : "Tabellen") + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(rowCount).toLocaleString("de-DE")) + " Zeilen · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).ms) + " ms", 1),
								(0, vue_exports.createVNode)("span", { class: "flex-1" }),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									"data-testid": "db-bundle-toggle-all",
									onClick: toggleAll
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(open).size === (0, vue_exports.unref)(data).groups.length ? "Alle zuklappen" : "Alle aufklappen"), 1)]),
									_: 1
								}),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									"data-testid": "db-bundle-export",
									onClick: exportJson
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" JSON ")]),
									_: 1
								})
							]),
							_: 2
						}, 1024), (0, vue_exports.createVNode)("dl", { class: "m-0 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-5 gap-y-2 px-5 py-4" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).root.columns, (c, i) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: c.name,
								class: "flex min-w-0 flex-col"
							}, [(0, vue_exports.createVNode)("dt", { class: "font-mono text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)(c.name), 1), (0, vue_exports.createVNode)("dd", {
								class: ["m-0 truncate font-mono text-[12.5px]", (0, vue_exports.unref)(data).root.row[i] === null ? "text-ink-dim italic" : "text-ink-soft"],
								title: c.protected ? "geschützt" : String((0, vue_exports.unref)(data).root.row[i] ?? "NULL")
							}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.protected ? "geschützt" : ("dbCellText" in _ctx ? _ctx.dbCellText : (0, vue_exports.unref)(dbCellText))((0, vue_exports.unref)(data).root.row[i] ?? null, c.shape)), 1), label((0, vue_exports.unref)(data).root.labels, c.name, (0, vue_exports.unref)(data).root.row[i] ?? null) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 0,
								class: "text-ink-muted"
							}, " · " + (0, vue_exports.toDisplayString)(label((0, vue_exports.unref)(data).root.labels, c.name, (0, vue_exports.unref)(data).root.row[i] ?? null)), 1)) : (0, vue_exports.createCommentVNode)("", true)], 10, ["title"])]);
						}), 128))])];
					}),
					_: 1
				}, _parent));
				if ((0, vue_exports.unref)(data).skipped.length) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Mehr als ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(DB_CONSOLE).bundleGroups)} Tabellen mit Treffern; nicht geladen: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).skipped.join(", "))}. `);
						else return [(0, vue_exports.createTextVNode)(" Mehr als " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(DB_CONSOLE).bundleGroups) + " Tabellen mit Treffern; nicht geladen: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).skipped.join(", ")) + ". ", 1)];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`<!--[-->`);
				ssrRenderList([{
					key: 1,
					title: "ZEIGT DIREKT HIERHER",
					list: (0, vue_exports.unref)(level1)
				}, {
					key: 2,
					title: "HÄNGT AN ZEILEN, DIE DAZUGEHÖREN",
					list: (0, vue_exports.unref)(level2)
				}], (part) => {
					_push(`<!--[-->`);
					if (part.list.length) {
						_push(`<section class="flex flex-col gap-2">`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(part.title)} (${(0, server_renderer_exports.ssrInterpolate)(part.list.length)})`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(part.title) + " (" + (0, vue_exports.toDisplayString)(part.list.length) + ")", 1)];
							}),
							_: 2
						}, _parent));
						_push(`<!--[-->`);
						ssrRenderList(part.list, (g) => {
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
								key: g.via,
								"data-table": g.table,
								"data-testid": "db-bundle-group"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<button type="button" class="flex w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 border-0 bg-transparent px-5 py-3 text-left"${(0, server_renderer_exports.ssrRenderAttr)("aria-expanded", (0, vue_exports.unref)(open).has(g.via))} data-testid="db-bundle-group-head"${_scopeId}><span class="text-ink-dim"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: (0, vue_exports.unref)(open).has(g.via) ? "chevron-down" : "chevron-right" }, null, _parent, _scopeId));
										_push(`</span><b class="font-mono text-[14px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(g.table)}</b>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { size: "s" }, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(g.area)}`);
												else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(g.area), 1)];
											}),
											_: 2
										}, _parent, _scopeId));
										if (g.owned) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
											size: "s",
											variant: "ok"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` gehört dazu `);
												else return [(0, vue_exports.createTextVNode)(" gehört dazu ")];
											}),
											_: 2
										}, _parent, _scopeId));
										else _push(`<!---->`);
										_push(`<span class="font-mono text-[11.5px] text-ink-dim"${_scopeId}>über ${(0, server_renderer_exports.ssrInterpolate)(g.via)}</span><span class="flex-1"${_scopeId}></span><span class="text-[12px] text-ink-muted" data-testid="db-bundle-count"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(g.total > g.rows.length ? `${g.rows.length} von ${g.total.toLocaleString("de-DE")}` : g.total.toLocaleString("de-DE"))} ${(0, server_renderer_exports.ssrInterpolate)(g.total === 1 ? "Zeile" : "Zeilen")}</span></button>`);
										if ((0, vue_exports.unref)(open).has(g.via)) {
											_push(`<!--[--><div class="max-h-[50vh] overflow-auto border-t border-line"${_scopeId}><table class="w-full border-collapse text-left text-[12.5px]"${_scopeId}><thead class="sticky top-0 bg-surface-100"${_scopeId}><tr class="border-b border-line"${_scopeId}><!--[-->`);
											ssrRenderList(g.columns, (c) => {
												_push(`<th class="px-3 py-2 font-mono font-medium whitespace-nowrap text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.name)}</th>`);
											});
											_push(`<!--]--></tr></thead><tbody${_scopeId}><!--[-->`);
											ssrRenderList(g.rows, (r, ri) => {
												_push(`<tr class="border-b border-line" data-testid="db-bundle-row"${_scopeId}><!--[-->`);
												ssrRenderList(g.columns, (c, ci) => {
													_push(`<td class="${(0, server_renderer_exports.ssrRenderClass)([r[ci] === null ? "text-ink-dim italic" : "text-ink-soft", "max-w-[320px] truncate px-3 py-1.5 font-mono"])}"${(0, server_renderer_exports.ssrRenderAttr)("title", c.protected ? "geschützt" : String(r[ci] ?? "NULL"))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.protected ? "geschützt" : ("dbCellText" in _ctx ? _ctx.dbCellText : (0, vue_exports.unref)(dbCellText))(r[ci] ?? null, c.shape))}`);
													if (label(g.labels, c.name, r[ci] ?? null)) _push(`<span class="text-ink-muted"${_scopeId}> · ${(0, server_renderer_exports.ssrInterpolate)(label(g.labels, c.name, r[ci] ?? null))}</span>`);
													else _push(`<!---->`);
													_push(`</td>`);
												});
												_push(`<!--]--></tr>`);
											});
											_push(`<!--]--></tbody></table></div>`);
											if (viaColumn(g) || g.total > g.rows.length) {
												_push(`<div class="flex flex-wrap items-center gap-3 border-t border-line px-5 py-2.5 text-[12px] text-ink-muted"${_scopeId}>`);
												if (g.total > g.rows.length) _push(`<span${_scopeId}>Gezeigt sind die ersten ${(0, server_renderer_exports.ssrInterpolate)(g.rows.length)}.</span>`);
												else _push(`<!---->`);
												if (viaColumn(g)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
													size: "s",
													variant: "ghost",
													"data-testid": "db-bundle-browse",
													onClick: ($event) => emit("browse", g.table, `${viaColumn(g)}:eq:${(0, vue_exports.unref)(data).root.id}`)
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) {
															_push(` Im Datagrid öffnen `);
															_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
														} else return [(0, vue_exports.createTextVNode)(" Im Datagrid öffnen "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })];
													}),
													_: 2
												}, _parent, _scopeId));
												else _push(`<!---->`);
												_push(`</div>`);
											} else _push(`<!---->`);
											_push(`<!--]-->`);
										} else _push(`<!---->`);
									} else return [(0, vue_exports.createVNode)("button", {
										type: "button",
										class: "flex w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 border-0 bg-transparent px-5 py-3 text-left",
										"aria-expanded": (0, vue_exports.unref)(open).has(g.via),
										"data-testid": "db-bundle-group-head",
										onClick: ($event) => toggle(g.via)
									}, [
										(0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, [(0, vue_exports.createVNode)(Glyph_default, { name: (0, vue_exports.unref)(open).has(g.via) ? "chevron-down" : "chevron-right" }, null, 8, ["name"])]),
										(0, vue_exports.createVNode)("b", { class: "font-mono text-[14px] text-ink" }, (0, vue_exports.toDisplayString)(g.table), 1),
										(0, vue_exports.createVNode)(Chip_default, { size: "s" }, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(g.area), 1)]),
											_: 2
										}, 1024),
										g.owned ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
											key: 0,
											size: "s",
											variant: "ok"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" gehört dazu ")]),
											_: 1
										})) : (0, vue_exports.createCommentVNode)("", true),
										(0, vue_exports.createVNode)("span", { class: "font-mono text-[11.5px] text-ink-dim" }, "über " + (0, vue_exports.toDisplayString)(g.via), 1),
										(0, vue_exports.createVNode)("span", { class: "flex-1" }),
										(0, vue_exports.createVNode)("span", {
											class: "text-[12px] text-ink-muted",
											"data-testid": "db-bundle-count"
										}, (0, vue_exports.toDisplayString)(g.total > g.rows.length ? `${g.rows.length} von ${g.total.toLocaleString("de-DE")}` : g.total.toLocaleString("de-DE")) + " " + (0, vue_exports.toDisplayString)(g.total === 1 ? "Zeile" : "Zeilen"), 1)
									], 8, ["aria-expanded", "onClick"]), (0, vue_exports.unref)(open).has(g.via) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("div", { class: "max-h-[50vh] overflow-auto border-t border-line" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[12.5px]" }, [(0, vue_exports.createVNode)("thead", { class: "sticky top-0 bg-surface-100" }, [(0, vue_exports.createVNode)("tr", { class: "border-b border-line" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(g.columns, (c) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("th", {
											key: c.name,
											class: "px-3 py-2 font-mono font-medium whitespace-nowrap text-ink"
										}, (0, vue_exports.toDisplayString)(c.name), 1);
									}), 128))])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(g.rows, (r, ri) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
											key: ri,
											class: "border-b border-line",
											"data-testid": "db-bundle-row"
										}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(g.columns, (c, ci) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("td", {
												key: c.name,
												class: ["max-w-[320px] truncate px-3 py-1.5 font-mono", r[ci] === null ? "text-ink-dim italic" : "text-ink-soft"],
												title: c.protected ? "geschützt" : String(r[ci] ?? "NULL")
											}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.protected ? "geschützt" : ("dbCellText" in _ctx ? _ctx.dbCellText : (0, vue_exports.unref)(dbCellText))(r[ci] ?? null, c.shape)), 1), label(g.labels, c.name, r[ci] ?? null) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 0,
												class: "text-ink-muted"
											}, " · " + (0, vue_exports.toDisplayString)(label(g.labels, c.name, r[ci] ?? null)), 1)) : (0, vue_exports.createCommentVNode)("", true)], 10, ["title"]);
										}), 128))]);
									}), 128))])])]), viaColumn(g) || g.total > g.rows.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
										key: 0,
										class: "flex flex-wrap items-center gap-3 border-t border-line px-5 py-2.5 text-[12px] text-ink-muted"
									}, [g.total > g.rows.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 0 }, "Gezeigt sind die ersten " + (0, vue_exports.toDisplayString)(g.rows.length) + ".", 1)) : (0, vue_exports.createCommentVNode)("", true), viaColumn(g) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 1,
										size: "s",
										variant: "ghost",
										"data-testid": "db-bundle-browse",
										onClick: ($event) => emit("browse", g.table, `${viaColumn(g)}:eq:${(0, vue_exports.unref)(data).root.id}`)
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Im Datagrid öffnen "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })]),
										_: 1
									}, 8, ["onClick"])) : (0, vue_exports.createCommentVNode)("", true)])) : (0, vue_exports.createCommentVNode)("", true)], 64)) : (0, vue_exports.createCommentVNode)("", true)];
								}),
								_: 2
							}, _parent));
						});
						_push(`<!--]--></section>`);
					} else _push(`<!---->`);
					_push(`<!--]-->`);
				});
				_push(`<!--]-->`);
				if ((0, vue_exports.unref)(data).empty.length) _push(`<p class="m-0 text-[12px] text-ink-dim" data-testid="db-bundle-empty"> Ohne Treffer (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).empty.length)}): ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).empty.join(", "))}</p>`);
				else _push(`<!---->`);
				_push(`<!--]-->`);
			} else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/dev/DbBundle.vue
var _sfc_setup$6 = DbBundle_vue_vue_type_script_setup_true_lang_default.setup;
DbBundle_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbBundle.vue");
	return _sfc_setup$6 ? _sfc_setup$6(props, ctx) : void 0;
};
var DbBundle_default = Object.assign(DbBundle_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbBundle" });
// app/components/dev/DbWritePreview.vue?vue&type=script&setup=true&lang.ts
var DbWritePreview_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbWritePreview",
	__ssrInlineRender: true,
	props: { preview: {} },
	setup(__props) {
		const props = __props;
		const keyCols = (0, vue_exports.computed)(() => props.preview.columns.map((c, i) => ({
			...c,
			i
		})).filter((c) => c.name === "id" || props.preview.changed.includes(c.name)));
		const cell = (v) => v === null || v === void 0 ? "NULL" : String(v);
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "max-h-[50vh] overflow-auto" }, _attrs))}><table class="w-full border-collapse text-left text-[12.5px]"><thead class="sticky top-0 bg-surface-100"><tr class="border-b border-line"><th class="px-3 py-2 font-mono text-[11px] font-normal text-ink-dim"></th><!--[-->`);
			ssrRenderList((0, vue_exports.unref)(keyCols), (c) => {
				_push(`<th class="px-3 py-2 font-mono font-medium whitespace-nowrap text-ink">${(0, server_renderer_exports.ssrInterpolate)(c.name)}</th>`);
			});
			_push(`<!--]--></tr></thead><tbody><!--[-->`);
			ssrRenderList(__props.preview.rows, (r, ri) => {
				_push(`<tr class="${(0, server_renderer_exports.ssrRenderClass)([!r.before ? "bg-ok-text/8" : !r.after ? "bg-danger-soft" : "", "border-b border-line"])}" data-testid="db-write-row"><td class="px-3 py-1.5 font-mono text-[11px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)(!r.before ? "neu" : !r.after ? "weg" : "ändert")}</td><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(keyCols), (c) => {
					_push(`<td class="max-w-[320px] truncate px-3 py-1.5 font-mono">`);
					if (c.protected) _push(`<span class="text-ink-dim">geschützt</span>`);
					else if (r.before && r.after && cell(r.before[c.i]) !== cell(r.after[c.i])) _push(`<!--[--><s class="text-danger-text">${(0, server_renderer_exports.ssrInterpolate)(cell(r.before[c.i]))}</s> → <b class="text-ok-text">${(0, server_renderer_exports.ssrInterpolate)(cell(r.after[c.i]))}</b><!--]-->`);
					else _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)(!r.after ? "text-danger-text line-through" : "text-ink-soft")}">${(0, server_renderer_exports.ssrInterpolate)(cell((r.after ?? r.before)[c.i]))}</span>`);
					_push(`</td>`);
				});
				_push(`<!--]--></tr>`);
			});
			_push(`<!--]--></tbody></table></div>`);
		};
	}
});
// app/components/dev/DbWritePreview.vue
var _sfc_setup$5 = DbWritePreview_vue_vue_type_script_setup_true_lang_default.setup;
DbWritePreview_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbWritePreview.vue");
	return _sfc_setup$5 ? _sfc_setup$5(props, ctx) : void 0;
};
var DbWritePreview_default = Object.assign(DbWritePreview_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbWritePreview" });
// app/components/dev/DbConsole.vue?vue&type=script&setup=true&lang.ts
var DbConsole_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbConsole",
	__ssrInlineRender: true,
	props: {
		user: {},
		mode: {},
		label: {},
		completion: {},
		limits: {},
		writeActive: { type: Boolean },
		writer: { type: Boolean }
	},
	emits: ["schemaChanged"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const toast = useToast();
		const { conn, withConn } = useDbConnection();
		const isPortal = (0, vue_exports.computed)(() => conn.value === "portal");
		const SQL_KEY = conn.value === "portal" ? "eudef-dev-sql" : `eudef-dev-sql-${conn.value}`;
		const sqlText = (0, vue_exports.ref)("");
		(0, vue_exports.watch)(sqlText, (v) => sessionStorage.setItem(SQL_KEY, v));
		const running = (0, vue_exports.ref)(false);
		const result = (0, vue_exports.ref)(null);
		const ranMode = (0, vue_exports.ref)("run");
		const history = (0, vue_exports.ref)([]);
		const sqlClass = (0, vue_exports.computed)(() => classifySql(sqlText.value).cls);
		const isWrite = (0, vue_exports.computed)(() => sqlClass.value === "data" || sqlClass.value === "structure");
		const isStructure = (0, vue_exports.computed)(() => sqlClass.value === "structure");
		const SIMPLE = /* @__PURE__ */ new Set([
			"update",
			"delete",
			"insert"
		]);
		const write = (0, vue_exports.ref)(null);
		const writeSql = (0, vue_exports.ref)("");
		const confirmText = (0, vue_exports.ref)("");
		async function dryRun() {
			running.value = true;
			result.value = null;
			try {
				writeSql.value = sqlText.value;
				confirmText.value = "";
				write.value = await $fetch$1("/api/dev/db/write/run", {
					method: "POST",
					query: withConn({}),
					body: {
						sql: sqlText.value,
						dryRun: true
					}
				});
			} catch (e) {
				write.value = {
					ok: false,
					verdict: "error",
					reason: apiError(e).message
				};
			} finally {
				running.value = false;
			}
		}
		async function commitWrite() {
			if (!write.value?.ok) return;
			running.value = true;
			try {
				const expect = write.value.tested ? write.value.rows : void 0;
				write.value = await $fetch$1("/api/dev/db/write/run", {
					method: "POST",
					query: withConn({}),
					body: {
						sql: writeSql.value,
						dryRun: false,
						expect,
						confirm: confirmText.value
					}
				});
				if (write.value.ok) {
					toast.add({
						title: write.value.kind === "ddl" ? `Ausgeführt (Änderung #${write.value.writeId}).` : `Geändert: ${write.value.rows} ${write.value.rows === 1 ? "Zeile" : "Zeilen"} (Änderung #${write.value.writeId}).`,
						color: "success"
					});
					if (write.value.kind === "ddl") emit("schemaChanged");
				}
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				running.value = false;
			}
		}
		async function undoWrite() {
			if (!write.value?.ok || !write.value.writeId) return;
			try {
				await $fetch$1(`/api/dev/db/write/log/${write.value.writeId}/undo`, { method: "POST" });
				toast.add({
					title: `Änderung #${write.value.writeId} zurückgenommen.`,
					color: "success"
				});
				write.value = null;
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			}
		}
		async function run(mode = "run") {
			if (running.value || !sqlText.value.trim()) return;
			if (mode === "run" && props.writeActive && isWrite.value) return dryRun();
			write.value = null;
			running.value = true;
			ranMode.value = mode;
			try {
				result.value = await $fetch$1("/api/dev/db/query", {
					method: "POST",
					query: withConn({}),
					body: {
						sql: sqlText.value,
						mode
					}
				});
				history.value = [{
					sql: sqlText.value,
					ok: result.value.ok,
					at: Date.now()
				}, ...history.value.filter((h) => h.sql !== sqlText.value)].slice(0, 15);
			} catch (e) {
				result.value = {
					ok: false,
					verdict: "error",
					reason: apiError(e).message,
					logId: 0
				};
			} finally {
				running.value = false;
			}
		}
		const { data: saved, refresh: refreshSaved } = useLazyFetch("/api/dev/db/saved", {
			query: withConn({}),
			default: () => []
		}, "$EbpD6j1myX");
		const saving = (0, vue_exports.ref)(false);
		const form = (0, vue_exports.reactive)({
			name: "",
			shared: false,
			id: 0
		});
		function openSave(s) {
			form.name = s?.name ?? "";
			form.shared = s?.shared ?? false;
			form.id = s?.mine ? s.id : 0;
			saving.value = true;
		}
		async function save() {
			try {
				const body = {
					name: form.name,
					sql: sqlText.value,
					shared: form.shared
				};
				if (form.id) await $fetch$1(`/api/dev/db/saved/${form.id}`, {
					method: "PUT",
					body
				});
				else await $fetch$1("/api/dev/db/saved", {
					method: "POST",
					query: withConn({}),
					body
				});
				saving.value = false;
				toast.add({
					title: "Abfrage gespeichert.",
					color: "success"
				});
				await refreshSaved();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			}
		}
		async function remove(s) {
			try {
				await $fetch$1(`/api/dev/db/saved/${s.id}`, { method: "DELETE" });
				await refreshSaved();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			}
		}
		function exportCsv() {
			if (!result.value?.ok) return;
			const body = dbToCsv(result.value.columns.map((c) => c.name), result.value.rows);
			const a = (void 0).createElement("a");
			a.href = URL.createObjectURL(new Blob([`\uFEFF${body}`], { type: "text/csv;charset=utf-8" }));
			a.download = "abfrage.csv";
			a.click();
			URL.revokeObjectURL(a.href);
		}
		const cell = (v) => v === null ? "NULL" : typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v) ? v.replace("T", " ").replace(/\.\d{3}Z$|Z$/, "") : String(v);
		const VERDICT = {
			refused: "ABGELEHNT",
			blocked: "GESPERRT",
			error: "FEHLER"
		};
		const rowsText = (n) => `${n.toLocaleString("de-DE")} ${n === 1 ? "Zeile" : "Zeilen"}`;
		const writeTitle = (w) => w.dryRun ? w.tested ? "PROBELAUF · NICHTS GEÄNDERT" : "GEPRÜFT · NOCH NICHT AUSGEFÜHRT" : `${w.kind === "ddl" ? "AUSGEFÜHRT" : "GEÄNDERT"} · #${w.writeId}`;
		const writeMeta = (w) => [
			`${w.verb}${w.table ? ` ${w.table}` : ""}`,
			w.kind === "ddl" || w.dryRun && !w.tested ? "" : rowsText(w.rows),
			`${w.ms} ms`
		].filter(Boolean).join(" · ");
		const confirmLabel = (w) => SIMPLE.has(w.kind) ? `Viele Zeilen oder ohne WHERE: zum Bestätigen „${w.confirmWord}“ eintippen` : `${w.tested ? "Viele Zeilen oder ohne WHERE" : "Ohne Probelauf"}: zum Bestätigen den Datenbanknamen „${w.confirmWord}“ eintippen`;
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "grid grid-cols-[minmax(0,1fr)] gap-5 min-[1200px]:grid-cols-[minmax(0,1fr)_320px]" }, _attrs))}><div class="flex min-w-0 flex-col gap-5">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
				class: __props.writeActive ? "border-danger-text" : "",
				"data-testid": "sql-card",
				"data-write": __props.writeActive ? "on" : "off"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`ABFRAGE`);
											else return [(0, vue_exports.createTextVNode)("ABFRAGE")];
										}),
										_: 1
									}, _parent, _scopeId));
									if (__props.writeActive) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
										size: "s",
										variant: "danger",
										"data-testid": "sql-write-mode"
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` SCHREIBMODUS `);
											else return [(0, vue_exports.createTextVNode)(" SCHREIBMODUS ")];
										}),
										_: 1
									}, _parent, _scopeId));
									else _push(`<!---->`);
									_push(`<span class="text-[12px] text-ink-muted" data-testid="sql-head"${_scopeId}>`);
									if (__props.writeActive) _push(`<!--[-->liest als <b class="font-mono text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.user)}</b> · ändert als <b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(conn) === "portal" ? "Portal-Benutzer" : __props.user)}</b> · ${(0, server_renderer_exports.ssrInterpolate)(__props.label)}<!--]-->`);
									else _push(`<!--[-->läuft als <b class="font-mono text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.user)}</b> · READ ONLY · ${(0, server_renderer_exports.ssrInterpolate)(__props.label)}<!--]-->`);
									_push(`</span><span class="flex-1"${_scopeId}></span>`);
									_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										disabled: !(0, vue_exports.unref)(sqlText).trim(),
										"data-testid": "sql-save-open",
										onClick: ($event) => openSave()
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` Speichern … `);
											else return [(0, vue_exports.createTextVNode)(" Speichern … ")];
										}),
										_: 1
									}, _parent, _scopeId));
								} else return [
									(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ABFRAGE")]),
										_: 1
									}),
									__props.writeActive ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
										key: 0,
										size: "s",
										variant: "danger",
										"data-testid": "sql-write-mode"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" SCHREIBMODUS ")]),
										_: 1
									})) : (0, vue_exports.createCommentVNode)("", true),
									(0, vue_exports.createVNode)("span", {
										class: "text-[12px] text-ink-muted",
										"data-testid": "sql-head"
									}, [__props.writeActive ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [
										(0, vue_exports.createTextVNode)("liest als "),
										(0, vue_exports.createVNode)("b", { class: "font-mono text-ink" }, (0, vue_exports.toDisplayString)(__props.user), 1),
										(0, vue_exports.createTextVNode)(" · ändert als "),
										(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(conn) === "portal" ? "Portal-Benutzer" : __props.user), 1),
										(0, vue_exports.createTextVNode)(" · " + (0, vue_exports.toDisplayString)(__props.label), 1)
									], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [
										(0, vue_exports.createTextVNode)("läuft als "),
										(0, vue_exports.createVNode)("b", { class: "font-mono text-ink" }, (0, vue_exports.toDisplayString)(__props.user), 1),
										(0, vue_exports.createTextVNode)(" · READ ONLY · " + (0, vue_exports.toDisplayString)(__props.label), 1)
									], 64))]),
									(0, vue_exports.createVNode)("span", { class: "flex-1" }),
									(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										disabled: !(0, vue_exports.unref)(sqlText).trim(),
										"data-testid": "sql-save-open",
										onClick: ($event) => openSave()
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Speichern … ")]),
										_: 1
									}, 8, ["disabled", "onClick"])
								];
							}),
							_: 1
						}, _parent, _scopeId));
						_push((0, server_renderer_exports.ssrRenderComponent)(ClientOnly, null, {
							fallback: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`<div class="min-h-[180px]"${_scopeId}></div>`);
								else return [(0, vue_exports.createVNode)("div", { class: "min-h-[180px]" })];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3"${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							variant: "primary",
							disabled: (0, vue_exports.unref)(running),
							"data-testid": "sql-run",
							onClick: ($event) => run("run")
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "play" }, null, _parent, _scopeId));
									_push(`${(0, server_renderer_exports.ssrInterpolate)(__props.writeActive && (0, vue_exports.unref)(isWrite) ? (0, vue_exports.unref)(isStructure) ? "Prüfen" : "Probelauf" : "Ausführen")} <small class="font-mono text-[11px] opacity-80"${_scopeId}>Strg+Enter</small>`);
								} else return [
									(0, vue_exports.createVNode)(Glyph_default, { name: "play" }),
									(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.writeActive && (0, vue_exports.unref)(isWrite) ? (0, vue_exports.unref)(isStructure) ? "Prüfen" : "Probelauf" : "Ausführen") + " ", 1),
									(0, vue_exports.createVNode)("small", { class: "font-mono text-[11px] opacity-80" }, "Strg+Enter")
								];
							}),
							_: 1
						}, _parent, _scopeId));
						_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
							disabled: (0, vue_exports.unref)(running),
							"data-testid": "sql-explain",
							onClick: ($event) => run("explain")
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Erklären (EXPLAIN) `);
								else return [(0, vue_exports.createTextVNode)(" Erklären (EXPLAIN) ")];
							}),
							_: 1
						}, _parent, _scopeId));
						if ((0, vue_exports.unref)(running)) _push(`<span class="text-[12px] text-ink-muted"${_scopeId}>läuft …</span>`);
						else _push(`<!---->`);
						if (__props.writeActive && (0, vue_exports.unref)(isPortal)) _push(`<span class="text-[12px] text-ink-dim" data-testid="sql-hint"${_scopeId}>Lesen sofort · Ändern erst als Probelauf · max. ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(DB_WRITE).maxRows.toLocaleString("de-DE"))} Zeilen je Änderung · CREATE/ALTER/DROP nur per Migration</span>`);
						else if (__props.writeActive) _push(`<span class="text-[12px] text-ink-dim" data-testid="sql-hint"${_scopeId}>Lesen sofort · Ändern erst als Probelauf · CREATE/ALTER/DROP ohne Probelauf, mit Bestätigung · freie Anweisungen ohne Rückgängig</span>`);
						else if ((0, vue_exports.unref)(isStructure) && (0, vue_exports.unref)(isPortal)) _push(`<span class="text-[12px] text-warn-text" data-testid="sql-hint"${_scopeId}>Die Struktur der Portal-Datenbank ändert nur eine Migration</span>`);
						else if ((0, vue_exports.unref)(isWrite)) _push(`<span class="text-[12px] text-warn-text" data-testid="sql-hint"${_scopeId}>Ändern geht nur im Schreibmodus${(0, server_renderer_exports.ssrInterpolate)(__props.writer ? ": oben „Schreibmodus …“ starten" : " (freigegebene Personen)")}</span>`);
						else _push(`<span class="text-[12px] text-ink-dim" data-testid="sql-hint"${_scopeId}>Nur SELECT/SHOW/EXPLAIN/DESCRIBE · eine Anweisung je Lauf · Zeitlimit ${(0, server_renderer_exports.ssrInterpolate)(__props.limits.timeoutMs / 1e3)} s · max. ${(0, server_renderer_exports.ssrInterpolate)(__props.limits.maxRows.toLocaleString("de-DE"))} Zeilen</span>`);
						_push(`</div>`);
						if ((0, vue_exports.unref)(saving)) {
							_push(`<div class="flex flex-wrap items-end gap-3 border-t border-line px-4 py-3" data-testid="sql-save-form"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Name",
								size: "s",
								class: "min-w-60 flex-1"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										modelValue: (0, vue_exports.unref)(form).name,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).name = $event,
										size: "s",
										maxlength: "120",
										"data-testid": "sql-save-name"
									}, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										modelValue: (0, vue_exports.unref)(form).name,
										"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).name = $event,
										size: "s",
										maxlength: "120",
										"data-testid": "sql-save-name"
									}, null, 8, ["modelValue", "onUpdate:modelValue"])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(CheckLabel_default, {
								modelValue: (0, vue_exports.unref)(form).shared,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).shared = $event,
								class: "pb-1.5",
								"data-testid": "sql-save-shared"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` für alle Superuser `);
									else return [(0, vue_exports.createTextVNode)(" für alle Superuser ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								variant: "primary",
								disabled: !(0, vue_exports.unref)(form).name.trim(),
								"data-testid": "sql-save",
								onClick: save
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(form).id ? "Ändern" : "Speichern")}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(form).id ? "Ändern" : "Speichern"), 1)];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								variant: "ghost",
								onClick: ($event) => saving.value = false
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Abbrechen `);
									else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div>`);
						} else _push(`<!---->`);
					} else return [
						(0, vue_exports.createVNode)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ABFRAGE")]),
									_: 1
								}),
								__props.writeActive ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
									key: 0,
									size: "s",
									variant: "danger",
									"data-testid": "sql-write-mode"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" SCHREIBMODUS ")]),
									_: 1
								})) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.createVNode)("span", {
									class: "text-[12px] text-ink-muted",
									"data-testid": "sql-head"
								}, [__props.writeActive ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [
									(0, vue_exports.createTextVNode)("liest als "),
									(0, vue_exports.createVNode)("b", { class: "font-mono text-ink" }, (0, vue_exports.toDisplayString)(__props.user), 1),
									(0, vue_exports.createTextVNode)(" · ändert als "),
									(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(conn) === "portal" ? "Portal-Benutzer" : __props.user), 1),
									(0, vue_exports.createTextVNode)(" · " + (0, vue_exports.toDisplayString)(__props.label), 1)
								], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [
									(0, vue_exports.createTextVNode)("läuft als "),
									(0, vue_exports.createVNode)("b", { class: "font-mono text-ink" }, (0, vue_exports.toDisplayString)(__props.user), 1),
									(0, vue_exports.createTextVNode)(" · READ ONLY · " + (0, vue_exports.toDisplayString)(__props.label), 1)
								], 64))]),
								(0, vue_exports.createVNode)("span", { class: "flex-1" }),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									disabled: !(0, vue_exports.unref)(sqlText).trim(),
									"data-testid": "sql-save-open",
									onClick: ($event) => openSave()
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Speichern … ")]),
									_: 1
								}, 8, ["disabled", "onClick"])
							]),
							_: 1
						}),
						(0, vue_exports.createVNode)(ClientOnly, null, {
							fallback: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("div", { class: "min-h-[180px]" })]),
							_: 1
						}),
						(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-3 border-t border-line px-4 py-3" }, [
							(0, vue_exports.createVNode)(Button_default, {
								variant: "primary",
								disabled: (0, vue_exports.unref)(running),
								"data-testid": "sql-run",
								onClick: ($event) => run("run")
							}, {
								default: (0, vue_exports.withCtx)(() => [
									(0, vue_exports.createVNode)(Glyph_default, { name: "play" }),
									(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.writeActive && (0, vue_exports.unref)(isWrite) ? (0, vue_exports.unref)(isStructure) ? "Prüfen" : "Probelauf" : "Ausführen") + " ", 1),
									(0, vue_exports.createVNode)("small", { class: "font-mono text-[11px] opacity-80" }, "Strg+Enter")
								]),
								_: 1
							}, 8, ["disabled", "onClick"]),
							(0, vue_exports.createVNode)(Button_default, {
								disabled: (0, vue_exports.unref)(running),
								"data-testid": "sql-explain",
								onClick: ($event) => run("explain")
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Erklären (EXPLAIN) ")]),
								_: 1
							}, 8, ["disabled", "onClick"]),
							(0, vue_exports.unref)(running) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 0,
								class: "text-[12px] text-ink-muted"
							}, "läuft …")) : (0, vue_exports.createCommentVNode)("", true),
							__props.writeActive && (0, vue_exports.unref)(isPortal) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 1,
								class: "text-[12px] text-ink-dim",
								"data-testid": "sql-hint"
							}, "Lesen sofort · Ändern erst als Probelauf · max. " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(DB_WRITE).maxRows.toLocaleString("de-DE")) + " Zeilen je Änderung · CREATE/ALTER/DROP nur per Migration", 1)) : __props.writeActive ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 2,
								class: "text-[12px] text-ink-dim",
								"data-testid": "sql-hint"
							}, "Lesen sofort · Ändern erst als Probelauf · CREATE/ALTER/DROP ohne Probelauf, mit Bestätigung · freie Anweisungen ohne Rückgängig")) : (0, vue_exports.unref)(isStructure) && (0, vue_exports.unref)(isPortal) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 3,
								class: "text-[12px] text-warn-text",
								"data-testid": "sql-hint"
							}, "Die Struktur der Portal-Datenbank ändert nur eine Migration")) : (0, vue_exports.unref)(isWrite) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 4,
								class: "text-[12px] text-warn-text",
								"data-testid": "sql-hint"
							}, "Ändern geht nur im Schreibmodus" + (0, vue_exports.toDisplayString)(__props.writer ? ": oben „Schreibmodus …“ starten" : " (freigegebene Personen)"), 1)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 5,
								class: "text-[12px] text-ink-dim",
								"data-testid": "sql-hint"
							}, "Nur SELECT/SHOW/EXPLAIN/DESCRIBE · eine Anweisung je Lauf · Zeitlimit " + (0, vue_exports.toDisplayString)(__props.limits.timeoutMs / 1e3) + " s · max. " + (0, vue_exports.toDisplayString)(__props.limits.maxRows.toLocaleString("de-DE")) + " Zeilen", 1))
						]),
						(0, vue_exports.unref)(saving) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex flex-wrap items-end gap-3 border-t border-line px-4 py-3",
							"data-testid": "sql-save-form"
						}, [
							(0, vue_exports.createVNode)(Field_default, {
								label: "Name",
								size: "s",
								class: "min-w-60 flex-1"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(form).name,
									"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).name = $event,
									size: "s",
									maxlength: "120",
									"data-testid": "sql-save-name"
								}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
								_: 1
							}),
							(0, vue_exports.createVNode)(CheckLabel_default, {
								modelValue: (0, vue_exports.unref)(form).shared,
								"onUpdate:modelValue": ($event) => (0, vue_exports.unref)(form).shared = $event,
								class: "pb-1.5",
								"data-testid": "sql-save-shared"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" für alle Superuser ")]),
								_: 1
							}, 8, ["modelValue", "onUpdate:modelValue"]),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "primary",
								disabled: !(0, vue_exports.unref)(form).name.trim(),
								"data-testid": "sql-save",
								onClick: save
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(form).id ? "Ändern" : "Speichern"), 1)]),
								_: 1
							}, 8, ["disabled"]),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "ghost",
								onClick: ($event) => saving.value = false
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
								_: 1
							}, 8, ["onClick"])
						])) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(write)) _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
				class: (0, vue_exports.unref)(write).ok && !(0, vue_exports.unref)(write).dryRun ? "border-ok-text" : (0, vue_exports.unref)(write).ok ? "border-warn" : "",
				"data-testid": "sql-write",
				"data-state": !(0, vue_exports.unref)(write).ok ? "refused" : !(0, vue_exports.unref)(write).dryRun ? "done" : (0, vue_exports.unref)(write).tested ? "dryrun" : "check",
				"data-kind": (0, vue_exports.unref)(write).ok ? (0, vue_exports.unref)(write).kind : void 0
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(write).ok) {
							_push(`<!--[-->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(writeTitle((0, vue_exports.unref)(write)))}`);
												else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(writeTitle((0, vue_exports.unref)(write))), 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<span class="text-[12px] text-ink-muted" data-testid="sql-write-meta"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(writeMeta((0, vue_exports.unref)(write)))}</span>`);
										if (!(0, vue_exports.unref)(SIMPLE).has((0, vue_exports.unref)(write).kind)) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
											size: "s",
											variant: (0, vue_exports.unref)(write).kind === "ddl" ? "danger" : "reserve",
											"data-testid": "sql-write-raw"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(write).kind === "ddl" ? "STRUKTUR" : "FREIE ANWEISUNG")} · OHNE RÜCKGÄNGIG `);
												else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(write).kind === "ddl" ? "STRUKTUR" : "FREIE ANWEISUNG") + " · OHNE RÜCKGÄNGIG ", 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										else _push(`<!---->`);
										_push(`<span class="flex-1"${_scopeId}></span>`);
										if (!(0, vue_exports.unref)(write).dryRun && (0, vue_exports.unref)(write).canUndo) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "s",
											"data-testid": "sql-write-undo",
											onClick: undoWrite
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "undo" }, null, _parent, _scopeId));
													_push(` Rückgängig `);
												} else return [(0, vue_exports.createVNode)(Glyph_default, { name: "undo" }), (0, vue_exports.createTextVNode)(" Rückgängig ")];
											}),
											_: 1
										}, _parent, _scopeId));
										else _push(`<!---->`);
									} else return [
										(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(writeTitle((0, vue_exports.unref)(write))), 1)]),
											_: 1
										}),
										(0, vue_exports.createVNode)("span", {
											class: "text-[12px] text-ink-muted",
											"data-testid": "sql-write-meta"
										}, (0, vue_exports.toDisplayString)(writeMeta((0, vue_exports.unref)(write))), 1),
										!(0, vue_exports.unref)(SIMPLE).has((0, vue_exports.unref)(write).kind) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
											key: 0,
											size: "s",
											variant: (0, vue_exports.unref)(write).kind === "ddl" ? "danger" : "reserve",
											"data-testid": "sql-write-raw"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(write).kind === "ddl" ? "STRUKTUR" : "FREIE ANWEISUNG") + " · OHNE RÜCKGÄNGIG ", 1)]),
											_: 1
										}, 8, ["variant"])) : (0, vue_exports.createCommentVNode)("", true),
										(0, vue_exports.createVNode)("span", { class: "flex-1" }),
										!(0, vue_exports.unref)(write).dryRun && (0, vue_exports.unref)(write).canUndo ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
											key: 1,
											size: "s",
											"data-testid": "sql-write-undo",
											onClick: undoWrite
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "undo" }), (0, vue_exports.createTextVNode)(" Rückgängig ")]),
											_: 1
										})) : (0, vue_exports.createCommentVNode)("", true)
									];
								}),
								_: 1
							}, _parent, _scopeId));
							if ((0, vue_exports.unref)(write).preview && (0, vue_exports.unref)(write).preview.rows.length) _push((0, server_renderer_exports.ssrRenderComponent)(DbWritePreview_default, { preview: (0, vue_exports.unref)(write).preview }, null, _parent, _scopeId));
							else if ((0, vue_exports.unref)(write).preview || (0, vue_exports.unref)(write).tested && !(0, vue_exports.unref)(write).rows) _push(`<p class="m-0 px-5 py-3 text-[13px] text-ink-muted"${_scopeId}> Keine Zeile betroffen. </p>`);
							else if ((0, vue_exports.unref)(write).tested && (0, vue_exports.unref)(write).dryRun) _push(`<p class="m-0 px-5 py-3 text-[13px] text-ink-soft" data-testid="sql-write-count"${_scopeId}> Der Probelauf hat ${(0, server_renderer_exports.ssrInterpolate)(rowsText((0, vue_exports.unref)(write).rows))} geändert und wieder zurückgerollt. Bei freien Anweisungen gibt es kein Vorher/Nachher. </p>`);
							else _push(`<!---->`);
							if ((0, vue_exports.unref)(write).note) _push(`<p class="m-0 border-t border-line px-5 py-3 text-[13px] text-warn-text" data-testid="sql-write-note"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(write).note)}</p>`);
							else _push(`<!---->`);
							if ((0, vue_exports.unref)(write).warnings.length) {
								_push(`<ul class="m-0 list-none border-t border-line px-5 py-3 font-mono text-[12px] text-warn-text" data-testid="sql-write-warnings"${_scopeId}><!--[-->`);
								ssrRenderList((0, vue_exports.unref)(write).warnings, (w, i) => {
									_push(`<li${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(w)}</li>`);
								});
								_push(`<!--]--></ul>`);
							} else _push(`<!---->`);
							if ((0, vue_exports.unref)(write).dryRun && ((0, vue_exports.unref)(write).rows || !(0, vue_exports.unref)(write).tested)) {
								_push(`<div class="flex flex-wrap items-end gap-3 border-t border-line px-5 py-3"${_scopeId}>`);
								if ((0, vue_exports.unref)(write).needsConfirm) _push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
									label: confirmLabel((0, vue_exports.unref)(write)),
									size: "s",
									class: "min-w-72"
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
											modelValue: (0, vue_exports.unref)(confirmText),
											"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(confirmText) ? confirmText.value = $event : null,
											size: "s",
											autocomplete: "off",
											"data-testid": "sql-write-confirm"
										}, null, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Input_default, {
											modelValue: (0, vue_exports.unref)(confirmText),
											"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(confirmText) ? confirmText.value = $event : null,
											size: "s",
											autocomplete: "off",
											"data-testid": "sql-write-confirm"
										}, null, 8, ["modelValue", "onUpdate:modelValue"])];
									}),
									_: 1
								}, _parent, _scopeId));
								else _push(`<!---->`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									variant: (0, vue_exports.unref)(write).tested ? "primary" : "danger",
									disabled: (0, vue_exports.unref)(running) || (0, vue_exports.unref)(write).needsConfirm && (0, vue_exports.unref)(confirmText).trim() !== (0, vue_exports.unref)(write).confirmWord,
									"data-testid": "sql-write-commit",
									onClick: commitWrite
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(write).tested ? `Jetzt ändern (${rowsText((0, vue_exports.unref)(write).rows)})` : "Jetzt ausführen")}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(write).tested ? `Jetzt ändern (${rowsText((0, vue_exports.unref)(write).rows)})` : "Jetzt ausführen"), 1)];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`<span class="text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(write).tested ? "Ändert sich bis dahin die Zeilenzahl, passiert nichts." : "Wirkt sofort und lässt sich nicht zurücknehmen.")}</span></div>`);
							} else _push(`<!---->`);
							_push(`<!--]-->`);
						} else {
							_push(`<div class="flex flex-col gap-1.5 px-5 py-4" data-testid="sql-write-refused"${(0, server_renderer_exports.ssrRenderAttr)("data-verdict", (0, vue_exports.unref)(write).verdict)}${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
								size: "s",
								variant: (0, vue_exports.unref)(write).verdict === "error" ? "reserve" : "danger",
								class: "w-fit"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(VERDICT[(0, vue_exports.unref)(write).verdict])}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(VERDICT[(0, vue_exports.unref)(write).verdict]), 1)];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<p class="m-0 text-[14px] text-ink" data-testid="sql-write-reason"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(write).reason)}</p></div>`);
						}
					} else return [(0, vue_exports.unref)(write).ok ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [
						(0, vue_exports.createVNode)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(writeTitle((0, vue_exports.unref)(write))), 1)]),
									_: 1
								}),
								(0, vue_exports.createVNode)("span", {
									class: "text-[12px] text-ink-muted",
									"data-testid": "sql-write-meta"
								}, (0, vue_exports.toDisplayString)(writeMeta((0, vue_exports.unref)(write))), 1),
								!(0, vue_exports.unref)(SIMPLE).has((0, vue_exports.unref)(write).kind) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
									key: 0,
									size: "s",
									variant: (0, vue_exports.unref)(write).kind === "ddl" ? "danger" : "reserve",
									"data-testid": "sql-write-raw"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(write).kind === "ddl" ? "STRUKTUR" : "FREIE ANWEISUNG") + " · OHNE RÜCKGÄNGIG ", 1)]),
									_: 1
								}, 8, ["variant"])) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.createVNode)("span", { class: "flex-1" }),
								!(0, vue_exports.unref)(write).dryRun && (0, vue_exports.unref)(write).canUndo ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
									key: 1,
									size: "s",
									"data-testid": "sql-write-undo",
									onClick: undoWrite
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "undo" }), (0, vue_exports.createTextVNode)(" Rückgängig ")]),
									_: 1
								})) : (0, vue_exports.createCommentVNode)("", true)
							]),
							_: 1
						}),
						(0, vue_exports.unref)(write).preview && (0, vue_exports.unref)(write).preview.rows.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DbWritePreview_default, {
							key: 0,
							preview: (0, vue_exports.unref)(write).preview
						}, null, 8, ["preview"])) : (0, vue_exports.unref)(write).preview || (0, vue_exports.unref)(write).tested && !(0, vue_exports.unref)(write).rows ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 1,
							class: "m-0 px-5 py-3 text-[13px] text-ink-muted"
						}, " Keine Zeile betroffen. ")) : (0, vue_exports.unref)(write).tested && (0, vue_exports.unref)(write).dryRun ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 2,
							class: "m-0 px-5 py-3 text-[13px] text-ink-soft",
							"data-testid": "sql-write-count"
						}, " Der Probelauf hat " + (0, vue_exports.toDisplayString)(rowsText((0, vue_exports.unref)(write).rows)) + " geändert und wieder zurückgerollt. Bei freien Anweisungen gibt es kein Vorher/Nachher. ", 1)) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(write).note ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 3,
							class: "m-0 border-t border-line px-5 py-3 text-[13px] text-warn-text",
							"data-testid": "sql-write-note"
						}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(write).note), 1)) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(write).warnings.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
							key: 4,
							class: "m-0 list-none border-t border-line px-5 py-3 font-mono text-[12px] text-warn-text",
							"data-testid": "sql-write-warnings"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(write).warnings, (w, i) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", { key: i }, (0, vue_exports.toDisplayString)(w), 1);
						}), 128))])) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(write).dryRun && ((0, vue_exports.unref)(write).rows || !(0, vue_exports.unref)(write).tested) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 5,
							class: "flex flex-wrap items-end gap-3 border-t border-line px-5 py-3"
						}, [
							(0, vue_exports.unref)(write).needsConfirm ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Field_default, {
								key: 0,
								label: confirmLabel((0, vue_exports.unref)(write)),
								size: "s",
								class: "min-w-72"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(confirmText),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(confirmText) ? confirmText.value = $event : null,
									size: "s",
									autocomplete: "off",
									"data-testid": "sql-write-confirm"
								}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
								_: 1
							}, 8, ["label"])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)(Button_default, {
								variant: (0, vue_exports.unref)(write).tested ? "primary" : "danger",
								disabled: (0, vue_exports.unref)(running) || (0, vue_exports.unref)(write).needsConfirm && (0, vue_exports.unref)(confirmText).trim() !== (0, vue_exports.unref)(write).confirmWord,
								"data-testid": "sql-write-commit",
								onClick: commitWrite
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(write).tested ? `Jetzt ändern (${rowsText((0, vue_exports.unref)(write).rows)})` : "Jetzt ausführen"), 1)]),
								_: 1
							}, 8, ["variant", "disabled"]),
							(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(write).tested ? "Ändert sich bis dahin die Zeilenzahl, passiert nichts." : "Wirkt sofort und lässt sich nicht zurücknehmen."), 1)
						])) : (0, vue_exports.createCommentVNode)("", true)
					], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-1.5 px-5 py-4",
						"data-testid": "sql-write-refused",
						"data-verdict": (0, vue_exports.unref)(write).verdict
					}, [(0, vue_exports.createVNode)(Chip_default, {
						size: "s",
						variant: (0, vue_exports.unref)(write).verdict === "error" ? "reserve" : "danger",
						class: "w-fit"
					}, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(VERDICT[(0, vue_exports.unref)(write).verdict]), 1)]),
						_: 1
					}, 8, ["variant"]), (0, vue_exports.createVNode)("p", {
						class: "m-0 text-[14px] text-ink",
						"data-testid": "sql-write-reason"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(write).reason), 1)], 8, ["data-verdict"]))];
				}),
				_: 1
			}, _parent));
			else if ((0, vue_exports.unref)(result)) _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "sql-result" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(result).ok) {
							_push(`<!--[-->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(ranMode) === "explain" ? "PLAN" : "ERGEBNIS")}`);
												else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ranMode) === "explain" ? "PLAN" : "ERGEBNIS"), 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<span class="text-[12px] text-ink-muted" data-testid="sql-result-meta"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(result).rows.length.toLocaleString("de-DE"))} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(result).rows.length === 1 ? "Zeile" : "Zeilen")} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(result).ms)} ms · Protokoll #${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(result).logId)}</span>`);
										if ((0, vue_exports.unref)(result).truncated) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
											size: "s",
											variant: "reserve",
											"data-testid": "sql-truncated"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Nach ${(0, server_renderer_exports.ssrInterpolate)(__props.limits.maxRows.toLocaleString("de-DE"))} Zeilen abgeschnitten `);
												else return [(0, vue_exports.createTextVNode)(" Nach " + (0, vue_exports.toDisplayString)(__props.limits.maxRows.toLocaleString("de-DE")) + " Zeilen abgeschnitten ", 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										else _push(`<!---->`);
										_push(`<span class="flex-1"${_scopeId}></span>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
											size: "s",
											disabled: !(0, vue_exports.unref)(result).rows.length,
											onClick: exportCsv
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` CSV `);
												else return [(0, vue_exports.createTextVNode)(" CSV ")];
											}),
											_: 1
										}, _parent, _scopeId));
									} else return [
										(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ranMode) === "explain" ? "PLAN" : "ERGEBNIS"), 1)]),
											_: 1
										}),
										(0, vue_exports.createVNode)("span", {
											class: "text-[12px] text-ink-muted",
											"data-testid": "sql-result-meta"
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(result).rows.length.toLocaleString("de-DE")) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(result).rows.length === 1 ? "Zeile" : "Zeilen") + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(result).ms) + " ms · Protokoll #" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(result).logId), 1),
										(0, vue_exports.unref)(result).truncated ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
											key: 0,
											size: "s",
											variant: "reserve",
											"data-testid": "sql-truncated"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nach " + (0, vue_exports.toDisplayString)(__props.limits.maxRows.toLocaleString("de-DE")) + " Zeilen abgeschnitten ", 1)]),
											_: 2
										}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
										(0, vue_exports.createVNode)("span", { class: "flex-1" }),
										(0, vue_exports.createVNode)(Button_default, {
											size: "s",
											disabled: !(0, vue_exports.unref)(result).rows.length,
											onClick: exportCsv
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" CSV ")]),
											_: 1
										}, 8, ["disabled"])
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<div class="max-h-[60vh] overflow-auto"${_scopeId}><table class="w-full border-collapse text-left text-[12.5px]"${_scopeId}><thead class="sticky top-0 bg-surface-100"${_scopeId}><tr class="border-b border-line"${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(result).columns, (c) => {
								_push(`<th class="px-3 py-2 font-mono font-medium whitespace-nowrap text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.name)}`);
								if (c.protected) _push(`<small class="ml-1 font-normal text-ink-dim"${_scopeId}>geschützt</small>`);
								else _push(`<!---->`);
								_push(`</th>`);
							});
							_push(`<!--]--></tr></thead><tbody${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(result).rows, (r, i) => {
								_push(`<tr class="border-b border-line" data-testid="sql-row"${_scopeId}><!--[-->`);
								ssrRenderList(r, (v, k) => {
									_push(`<td class="${(0, server_renderer_exports.ssrRenderClass)([v === null ? "text-ink-dim italic" : "text-ink-soft", "max-w-[360px] truncate px-3 py-1.5 font-mono"])}"${(0, server_renderer_exports.ssrRenderAttr)("title", v === null ? "NULL" : String(v))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(cell(v))}</td>`);
								});
								_push(`<!--]--></tr>`);
							});
							_push(`<!--]--></tbody></table></div><!--]-->`);
						} else {
							_push(`<div class="flex flex-col gap-1.5 px-5 py-4" data-testid="sql-refused"${(0, server_renderer_exports.ssrRenderAttr)("data-verdict", (0, vue_exports.unref)(result).verdict)}${_scopeId}><div class="flex items-center gap-2"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
								size: "s",
								variant: (0, vue_exports.unref)(result).verdict === "error" ? "reserve" : "danger"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(VERDICT[(0, vue_exports.unref)(result).verdict])}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(VERDICT[(0, vue_exports.unref)(result).verdict]), 1)];
								}),
								_: 1
							}, _parent, _scopeId));
							if ((0, vue_exports.unref)(result).logId) _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>Protokoll #${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(result).logId)}</span>`);
							else _push(`<!---->`);
							_push(`</div><p class="m-0 text-[14px] text-ink" data-testid="sql-reason"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(result).reason)}</p></div>`);
						}
					} else return [(0, vue_exports.unref)(result).ok ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [
							(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(ranMode) === "explain" ? "PLAN" : "ERGEBNIS"), 1)]),
								_: 1
							}),
							(0, vue_exports.createVNode)("span", {
								class: "text-[12px] text-ink-muted",
								"data-testid": "sql-result-meta"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(result).rows.length.toLocaleString("de-DE")) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(result).rows.length === 1 ? "Zeile" : "Zeilen") + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(result).ms) + " ms · Protokoll #" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(result).logId), 1),
							(0, vue_exports.unref)(result).truncated ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
								key: 0,
								size: "s",
								variant: "reserve",
								"data-testid": "sql-truncated"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nach " + (0, vue_exports.toDisplayString)(__props.limits.maxRows.toLocaleString("de-DE")) + " Zeilen abgeschnitten ", 1)]),
								_: 2
							}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)("span", { class: "flex-1" }),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								disabled: !(0, vue_exports.unref)(result).rows.length,
								onClick: exportCsv
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" CSV ")]),
								_: 1
							}, 8, ["disabled"])
						]),
						_: 2
					}, 1024), (0, vue_exports.createVNode)("div", { class: "max-h-[60vh] overflow-auto" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[12.5px]" }, [(0, vue_exports.createVNode)("thead", { class: "sticky top-0 bg-surface-100" }, [(0, vue_exports.createVNode)("tr", { class: "border-b border-line" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(result).columns, (c) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("th", {
							key: c.name,
							class: "px-3 py-2 font-mono font-medium whitespace-nowrap text-ink"
						}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.name), 1), c.protected ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("small", {
							key: 0,
							class: "ml-1 font-normal text-ink-dim"
						}, "geschützt")) : (0, vue_exports.createCommentVNode)("", true)]);
					}), 128))])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(result).rows, (r, i) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
							key: i,
							class: "border-b border-line",
							"data-testid": "sql-row"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(r, (v, k) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("td", {
								key: k,
								class: ["max-w-[360px] truncate px-3 py-1.5 font-mono", v === null ? "text-ink-dim italic" : "text-ink-soft"],
								title: v === null ? "NULL" : String(v)
							}, (0, vue_exports.toDisplayString)(cell(v)), 11, ["title"]);
						}), 128))]);
					}), 128))])])])], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-1.5 px-5 py-4",
						"data-testid": "sql-refused",
						"data-verdict": (0, vue_exports.unref)(result).verdict
					}, [(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2" }, [(0, vue_exports.createVNode)(Chip_default, {
						size: "s",
						variant: (0, vue_exports.unref)(result).verdict === "error" ? "reserve" : "danger"
					}, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(VERDICT[(0, vue_exports.unref)(result).verdict]), 1)]),
						_: 1
					}, 8, ["variant"]), (0, vue_exports.unref)(result).logId ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
						key: 0,
						class: "text-[12px] text-ink-dim"
					}, "Protokoll #" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(result).logId), 1)) : (0, vue_exports.createCommentVNode)("", true)]), (0, vue_exports.createVNode)("p", {
						class: "m-0 text-[14px] text-ink",
						"data-testid": "sql-reason"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(result).reason), 1)], 8, ["data-verdict"]))];
				}),
				_: 1
			}, _parent));
			else _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "px-5 py-4 text-[13px] text-ink-muted" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Noch nichts ausgeführt. Rechts eine gespeicherte Abfrage wählen oder selbst schreiben, dann <b class="text-ink"${_scopeId}>Ausführen</b>. `);
					else return [
						(0, vue_exports.createTextVNode)(" Noch nichts ausgeführt. Rechts eine gespeicherte Abfrage wählen oder selbst schreiben, dann "),
						(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Ausführen"),
						(0, vue_exports.createTextVNode)(". ")
					];
				}),
				_: 1
			}, _parent));
			_push(`</div><div class="flex flex-col gap-5">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`GESPEICHERTE ABFRAGEN`);
										else return [(0, vue_exports.createTextVNode)("GESPEICHERTE ABFRAGEN")];
									}),
									_: 1
								}, _parent, _scopeId));
								else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("GESPEICHERTE ABFRAGEN")]),
									_: 1
								})];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<ul class="m-0 list-none p-0"${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(saved), (s) => {
							_push(`<li class="group flex items-start gap-2 border-b border-line px-4 py-2.5 last:border-b-0" data-testid="sql-saved"${_scopeId}><button type="button" class="flex min-w-0 flex-1 cursor-pointer flex-col border-0 bg-transparent p-0 text-left" data-testid="sql-saved-load"${_scopeId}><span class="text-[13.5px] font-semibold text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(s.name)}</span><span class="text-[11.5px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(s.mine ? "du" : s.callsign ?? "unbekannt")}${(0, server_renderer_exports.ssrInterpolate)(s.shared ? " · geteilt" : "")}</span></button>`);
							if (s.mine) {
								_push(`<!--[-->`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									variant: "ghost",
									"aria-label": `${s.name} mit aktueller Abfrage überschreiben`,
									title: "Mit der aktuellen Abfrage überschreiben",
									onClick: ($event) => openSave(s)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "pencil" }, null, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Glyph_default, { name: "pencil" })];
									}),
									_: 2
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									variant: "ghost",
									"aria-label": `${s.name} löschen`,
									"data-testid": "sql-saved-delete",
									onClick: ($event) => remove(s)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "x" }, null, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })];
									}),
									_: 2
								}, _parent, _scopeId));
								_push(`<!--]-->`);
							} else _push(`<!---->`);
							_push(`</li>`);
						});
						_push(`<!--]-->`);
						if (!(0, vue_exports.unref)(saved)?.length) _push(`<li class="px-4 py-3 text-[13px] text-ink-muted"${_scopeId}> Noch keine. „Speichern …“ legt die aktuelle Abfrage ab. </li>`);
						else _push(`<!---->`);
						_push(`</ul>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("GESPEICHERTE ABFRAGEN")]),
							_: 1
						})]),
						_: 1
					}), (0, vue_exports.createVNode)("ul", { class: "m-0 list-none p-0" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(saved), (s) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
							key: s.id,
							class: "group flex items-start gap-2 border-b border-line px-4 py-2.5 last:border-b-0",
							"data-testid": "sql-saved"
						}, [(0, vue_exports.createVNode)("button", {
							type: "button",
							class: "flex min-w-0 flex-1 cursor-pointer flex-col border-0 bg-transparent p-0 text-left",
							"data-testid": "sql-saved-load",
							onClick: ($event) => sqlText.value = s.statement
						}, [(0, vue_exports.createVNode)("span", { class: "text-[13.5px] font-semibold text-ink" }, (0, vue_exports.toDisplayString)(s.name), 1), (0, vue_exports.createVNode)("span", { class: "text-[11.5px] text-ink-dim" }, (0, vue_exports.toDisplayString)(s.mine ? "du" : s.callsign ?? "unbekannt") + (0, vue_exports.toDisplayString)(s.shared ? " · geteilt" : ""), 1)], 8, ["onClick"]), s.mine ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)(Button_default, {
							size: "s",
							variant: "ghost",
							"aria-label": `${s.name} mit aktueller Abfrage überschreiben`,
							title: "Mit der aktuellen Abfrage überschreiben",
							onClick: ($event) => openSave(s)
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "pencil" })]),
							_: 1
						}, 8, ["aria-label", "onClick"]), (0, vue_exports.createVNode)(Button_default, {
							size: "s",
							variant: "ghost",
							"aria-label": `${s.name} löschen`,
							"data-testid": "sql-saved-delete",
							onClick: ($event) => remove(s)
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Glyph_default, { name: "x" })]),
							_: 1
						}, 8, ["aria-label", "onClick"])], 64)) : (0, vue_exports.createCommentVNode)("", true)]);
					}), 128)), !(0, vue_exports.unref)(saved)?.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
						key: 0,
						class: "px-4 py-3 text-[13px] text-ink-muted"
					}, " Noch keine. „Speichern …“ legt die aktuelle Abfrage ab. ")) : (0, vue_exports.createCommentVNode)("", true)])];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`MEIN VERLAUF`);
											else return [(0, vue_exports.createTextVNode)("MEIN VERLAUF")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(history).length)}</span>`);
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("MEIN VERLAUF")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(history).length), 1)];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<ul class="m-0 list-none p-0"${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(history), (h) => {
							_push(`<li class="border-b border-line last:border-b-0"${_scopeId}><button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([h.ok ? "text-ink-soft" : "text-danger-text", "w-full cursor-pointer truncate border-0 bg-transparent px-4 py-2 text-left font-mono text-[12px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("title", h.sql)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(h.sql.replace(/\s+/g, " "))}</button></li>`);
						});
						_push(`<!--]-->`);
						if (!(0, vue_exports.unref)(history).length) _push(`<li class="px-4 py-3 text-[13px] text-ink-muted"${_scopeId}> Noch nichts ausgeführt. </li>`);
						else _push(`<!---->`);
						_push(`</ul>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("MEIN VERLAUF")]),
							_: 1
						}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(history).length), 1)]),
						_: 1
					}), (0, vue_exports.createVNode)("ul", { class: "m-0 list-none p-0" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(history), (h) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
							key: h.at,
							class: "border-b border-line last:border-b-0"
						}, [(0, vue_exports.createVNode)("button", {
							type: "button",
							class: ["w-full cursor-pointer truncate border-0 bg-transparent px-4 py-2 text-left font-mono text-[12px]", h.ok ? "text-ink-soft" : "text-danger-text"],
							title: h.sql,
							onClick: ($event) => sqlText.value = h.sql
						}, (0, vue_exports.toDisplayString)(h.sql.replace(/\s+/g, " ")), 11, ["title", "onClick"])]);
					}), 128)), !(0, vue_exports.unref)(history).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
						key: 0,
						class: "px-4 py-3 text-[13px] text-ink-muted"
					}, " Noch nichts ausgeführt. ")) : (0, vue_exports.createCommentVNode)("", true)])];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`REGELN`);
								else return [(0, vue_exports.createTextVNode)("REGELN")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<p class="m-0"${_scopeId}> Lesen läuft über ${(0, server_renderer_exports.ssrInterpolate)(__props.mode === "ro-user" ? "einen eigenen DB-Benutzer, der nur lesen darf" : (0, vue_exports.unref)(isPortal) ? "den Portal-Benutzer in einer Transaktion READ ONLY" : "den Benutzer dieser Verbindung in einer Transaktion READ ONLY")}. Das ist die harte Grenze, nicht die Textprüfung. </p><p class="m-0"${_scopeId}><b class="text-ink"${_scopeId}>Ändern</b> nur im Schreibmodus (freigegebene Personen), erst Probelauf, dann „Jetzt ändern“. Einfache UPDATE, DELETE, INSERT auf eine Tabelle lassen sich danach zurücknehmen; alles andere (Joins, INSERT … SELECT, REPLACE …) ist eine freie Anweisung ohne Rückgängig. </p>`);
						if ((0, vue_exports.unref)(isPortal)) _push(`<p class="m-0"${_scopeId}><b class="text-ink"${_scopeId}>CREATE, ALTER, DROP, TRUNCATE</b> bleiben in der Portal-Datenbank gesperrt: Ihre Struktur ändert nur eine Migration. </p>`);
						else _push(`<p class="m-0"${_scopeId}><b class="text-ink"${_scopeId}>CREATE, ALTER, DROP, TRUNCATE</b>, Prozeduren und Wartung gehen hier im Schreibmodus: ohne Probelauf, mit eingetipptem Datenbanknamen, nicht rückgängig zu machen. Vorher sichern, wenn Daten dranhängen. </p>`);
						_push(`<p class="m-0"${_scopeId}> Immer gesperrt: Benutzer und Rechte, ganze Datenbanken anlegen oder löschen, Dateien auf dem Server, SET, USE und Transaktionsbefehle. Eine Anweisung je Lauf. </p><p class="m-0"${_scopeId}> Spalten mit Geheimnissen (Tokens, Sitzungs-IDs, IPs, Push-Schlüssel) lassen sich nicht abfragen. Auf Tabellen mit solchen Spalten bitte Spalten einzeln nennen statt <code${_scopeId}>*</code>. </p><p class="m-0"${_scopeId}> Alles landet im <b class="text-ink"${_scopeId}>Protokoll</b> (Abgelehntes und Gesperrtes auch). </p>`);
					} else return [
						(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("REGELN")]),
							_: 1
						}),
						(0, vue_exports.createVNode)("p", { class: "m-0" }, " Lesen läuft über " + (0, vue_exports.toDisplayString)(__props.mode === "ro-user" ? "einen eigenen DB-Benutzer, der nur lesen darf" : (0, vue_exports.unref)(isPortal) ? "den Portal-Benutzer in einer Transaktion READ ONLY" : "den Benutzer dieser Verbindung in einer Transaktion READ ONLY") + ". Das ist die harte Grenze, nicht die Textprüfung. ", 1),
						(0, vue_exports.createVNode)("p", { class: "m-0" }, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Ändern"), (0, vue_exports.createTextVNode)(" nur im Schreibmodus (freigegebene Personen), erst Probelauf, dann „Jetzt ändern“. Einfache UPDATE, DELETE, INSERT auf eine Tabelle lassen sich danach zurücknehmen; alles andere (Joins, INSERT … SELECT, REPLACE …) ist eine freie Anweisung ohne Rückgängig. ")]),
						(0, vue_exports.unref)(isPortal) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 0,
							class: "m-0"
						}, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "CREATE, ALTER, DROP, TRUNCATE"), (0, vue_exports.createTextVNode)(" bleiben in der Portal-Datenbank gesperrt: Ihre Struktur ändert nur eine Migration. ")])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 1,
							class: "m-0"
						}, [(0, vue_exports.createVNode)("b", { class: "text-ink" }, "CREATE, ALTER, DROP, TRUNCATE"), (0, vue_exports.createTextVNode)(", Prozeduren und Wartung gehen hier im Schreibmodus: ohne Probelauf, mit eingetipptem Datenbanknamen, nicht rückgängig zu machen. Vorher sichern, wenn Daten dranhängen. ")])),
						(0, vue_exports.createVNode)("p", { class: "m-0" }, " Immer gesperrt: Benutzer und Rechte, ganze Datenbanken anlegen oder löschen, Dateien auf dem Server, SET, USE und Transaktionsbefehle. Eine Anweisung je Lauf. "),
						(0, vue_exports.createVNode)("p", { class: "m-0" }, [
							(0, vue_exports.createTextVNode)(" Spalten mit Geheimnissen (Tokens, Sitzungs-IDs, IPs, Push-Schlüssel) lassen sich nicht abfragen. Auf Tabellen mit solchen Spalten bitte Spalten einzeln nennen statt "),
							(0, vue_exports.createVNode)("code", null, "*"),
							(0, vue_exports.createTextVNode)(". ")
						]),
						(0, vue_exports.createVNode)("p", { class: "m-0" }, [
							(0, vue_exports.createTextVNode)(" Alles landet im "),
							(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Protokoll"),
							(0, vue_exports.createTextVNode)(" (Abgelehntes und Gesperrtes auch). ")
						])
					];
				}),
				_: 1
			}, _parent));
			_push(`</div></div>`);
		};
	}
});
// app/components/dev/DbConsole.vue
var _sfc_setup$4 = DbConsole_vue_vue_type_script_setup_true_lang_default.setup;
DbConsole_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbConsole.vue");
	return _sfc_setup$4 ? _sfc_setup$4(props, ctx) : void 0;
};
var DbConsole_default = Object.assign(DbConsole_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbConsole" });
// app/components/dev/DbTables.vue?vue&type=script&setup=true&lang.ts
var DbTables_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbTables",
	__ssrInlineRender: true,
	props: { data: {} },
	setup(__props) {
		const props = __props;
		const COLS = [
			{
				key: "name",
				label: "Tabelle"
			},
			{
				key: "area",
				label: "Bereich"
			},
			{
				key: "rows",
				label: "Zeilen (ca.)",
				num: true
			},
			{
				key: "data",
				label: "Daten",
				num: true
			},
			{
				key: "index",
				label: "Index",
				num: true
			},
			{
				key: "total",
				label: "Gesamt"
			},
			{
				key: "growth",
				label: "pro Woche",
				num: true
			}
		];
		const SORT_LABEL = {
			name: "Name",
			area: "Bereich",
			rows: "Zeilen",
			data: "Daten",
			index: "Index",
			total: "Größe",
			growth: "Wachstum"
		};
		const sortKey = (0, vue_exports.ref)("total");
		const desc = (0, vue_exports.ref)(true);
		function sortBy(k) {
			if (sortKey.value === k) desc.value = !desc.value;
			else {
				sortKey.value = k;
				desc.value = k !== "name" && k !== "area";
			}
		}
		const q = (0, vue_exports.ref)("");
		const value = (t, k) => {
			switch (k) {
				case "name": return t.name;
				case "area": return t.areaLabel;
				case "rows": return t.rows;
				case "data": return t.dataBytes;
				case "index": return t.indexBytes;
				case "total": return t.dataBytes + t.indexBytes;
				case "growth": return t.perWeek ?? Number.NEGATIVE_INFINITY;
			}
		};
		const rows = (0, vue_exports.computed)(() => {
			const needle = q.value.trim().toLowerCase();
			const list = needle ? props.data.tables.filter((t) => t.name.toLowerCase().includes(needle) || t.areaLabel.toLowerCase().includes(needle)) : [...props.data.tables];
			const dir = desc.value ? -1 : 1;
			return list.sort((a, b) => {
				const x = value(a, sortKey.value);
				const y = value(b, sortKey.value);
				return (typeof x === "string" ? x.localeCompare(String(y), "de") : x - y) * dir || a.name.localeCompare(b.name);
			});
		});
		const max = (0, vue_exports.computed)(() => Math.max(1, ...props.data.tables.map((t) => t.dataBytes + t.indexBytes)));
		const growthKnown = (0, vue_exports.computed)(() => props.data.summary.growth.enough);
		const fmtGrowth = (n) => n === null ? "–" : Math.abs(n) < 1024 ? "±0" : `${n > 0 ? "+" : "−"}${fmtSize(Math.abs(n))}`;
		const hasBlobs = (0, vue_exports.computed)(() => props.data.tables.some((t) => t.name === "upload"));
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-col gap-4" }, _attrs))}><div class="flex flex-wrap items-center gap-3">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
				modelValue: (0, vue_exports.unref)(q),
				"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(q) ? q.value = $event : null,
				type: "search",
				placeholder: "Tabelle oder Bereich suchen",
				class: "min-w-[260px]",
				"aria-label": "Tabelle suchen",
				"data-testid": "db-table-search"
			}, null, _parent));
			_push(`<span class="text-[12px] text-ink-muted">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(rows).length === __props.data.tables.length ? `${__props.data.tables.length} Tabellen` : `${(0, vue_exports.unref)(rows).length} von ${__props.data.tables.length} Tabellen`)} · sortiert nach ${(0, server_renderer_exports.ssrInterpolate)(SORT_LABEL[(0, vue_exports.unref)(sortKey)])}</span></div>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`TABELLEN`);
											else return [(0, vue_exports.createTextVNode)("TABELLEN")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>Zahlen aus information_schema (Zeilen geschätzt)</span>`);
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("TABELLEN")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Zahlen aus information_schema (Zeilen geschätzt)")];
							}),
							_: 1
						}, _parent, _scopeId));
						if (!(0, vue_exports.unref)(rows).length) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"${_scopeId}> Keine Tabelle passt zur Suche. </p>`);
						else {
							_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-left text-[13px]"${_scopeId}><thead${_scopeId}><tr class="font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase"${_scopeId}><!--[-->`);
							ssrRenderList(COLS, (col, i) => {
								_push(`<th class="${(0, server_renderer_exports.ssrRenderClass)([[
									i === 0 ? "pl-5" : "pl-3",
									i === COLS.length - 1 ? "pr-5" : "pr-0",
									col.num ? "text-right" : ""
								], "py-1.5 font-normal"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-sort", (0, vue_exports.unref)(sortKey) === col.key ? (0, vue_exports.unref)(desc) ? "descending" : "ascending" : void 0)}${_scopeId}><button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(sortKey) === col.key ? "text-ink" : "text-ink-muted", "cursor-pointer border-0 bg-transparent p-1 font-mono text-[11px] tracking-[0.06em] uppercase"])}"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `db-sort-${col.key}`)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(col.label)}`);
								if ((0, vue_exports.unref)(sortKey) === col.key) _push(`<span aria-hidden="true"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(desc) ? "↓" : "↑")}</span>`);
								else _push(`<!---->`);
								_push(`</button></th>`);
							});
							_push(`<!--]--></tr></thead><tbody${_scopeId}><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(rows), (t) => {
								_push(`<tr class="border-t border-line text-ink-soft" data-testid="db-table-row"${_scopeId}><td class="py-2 pl-5 font-mono font-medium text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.name)}</td><td class="py-2 pl-3 text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.areaLabel)}</td><td class="py-2 pl-3 text-right font-mono text-[12px]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.rows.toLocaleString("de-DE"))}</td><td class="py-2 pl-3 text-right font-mono text-[12px] whitespace-nowrap"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSize)(t.dataBytes))}</td><td class="py-2 pl-3 text-right font-mono text-[12px] whitespace-nowrap"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSize)(t.indexBytes))}</td><td class="min-w-[140px] py-2 pl-3"${_scopeId}><span class="block h-1.5 overflow-hidden rounded-full bg-surface-300"${(0, server_renderer_exports.ssrRenderAttr)("title", (0, vue_exports.unref)(fmtSize)(t.dataBytes + t.indexBytes))}${_scopeId}><i class="block h-full bg-accent" style="${(0, server_renderer_exports.ssrRenderStyle)({ width: `${Math.max(1, (t.dataBytes + t.indexBytes) / (0, vue_exports.unref)(max) * 100)}%` })}"${_scopeId}></i></span></td><td class="${(0, server_renderer_exports.ssrRenderClass)([t.perWeek !== null && t.perWeek >= 0xa00000 ? "text-warn-text" : "text-ink-muted", "py-2 pr-5 pl-3 text-right font-mono text-[12px] whitespace-nowrap"])}"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(growthKnown) ? fmtGrowth(t.perWeek) : "–")}</td></tr>`);
							});
							_push(`<!--]--></tbody></table></div>`);
						}
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("TABELLEN")]),
							_: 1
						}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Zahlen aus information_schema (Zeilen geschätzt)")]),
						_: 1
					}), !(0, vue_exports.unref)(rows).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
					}, " Keine Tabelle passt zur Suche. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "overflow-x-auto"
					}, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", { class: "font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase" }, [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(COLS, (col, i) => {
						return (0, vue_exports.createVNode)("th", {
							key: col.key,
							class: ["py-1.5 font-normal", [
								i === 0 ? "pl-5" : "pl-3",
								i === COLS.length - 1 ? "pr-5" : "pr-0",
								col.num ? "text-right" : ""
							]],
							"aria-sort": (0, vue_exports.unref)(sortKey) === col.key ? (0, vue_exports.unref)(desc) ? "descending" : "ascending" : void 0
						}, [(0, vue_exports.createVNode)("button", {
							type: "button",
							class: ["cursor-pointer border-0 bg-transparent p-1 font-mono text-[11px] tracking-[0.06em] uppercase", (0, vue_exports.unref)(sortKey) === col.key ? "text-ink" : "text-ink-muted"],
							"data-testid": `db-sort-${col.key}`,
							onClick: ($event) => sortBy(col.key)
						}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(col.label), 1), (0, vue_exports.unref)(sortKey) === col.key ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 0,
							"aria-hidden": "true"
						}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(desc) ? "↓" : "↑"), 1)) : (0, vue_exports.createCommentVNode)("", true)], 10, ["data-testid", "onClick"])], 10, ["aria-sort"]);
					}), 64))])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(rows), (t) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
							key: t.name,
							class: "border-t border-line text-ink-soft",
							"data-testid": "db-table-row"
						}, [
							(0, vue_exports.createVNode)("td", { class: "py-2 pl-5 font-mono font-medium text-ink" }, (0, vue_exports.toDisplayString)(t.name), 1),
							(0, vue_exports.createVNode)("td", { class: "py-2 pl-3 text-ink-muted" }, (0, vue_exports.toDisplayString)(t.areaLabel), 1),
							(0, vue_exports.createVNode)("td", { class: "py-2 pl-3 text-right font-mono text-[12px]" }, (0, vue_exports.toDisplayString)(t.rows.toLocaleString("de-DE")), 1),
							(0, vue_exports.createVNode)("td", { class: "py-2 pl-3 text-right font-mono text-[12px] whitespace-nowrap" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtSize)(t.dataBytes)), 1),
							(0, vue_exports.createVNode)("td", { class: "py-2 pl-3 text-right font-mono text-[12px] whitespace-nowrap" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtSize)(t.indexBytes)), 1),
							(0, vue_exports.createVNode)("td", { class: "min-w-[140px] py-2 pl-3" }, [(0, vue_exports.createVNode)("span", {
								class: "block h-1.5 overflow-hidden rounded-full bg-surface-300",
								title: (0, vue_exports.unref)(fmtSize)(t.dataBytes + t.indexBytes)
							}, [(0, vue_exports.createVNode)("i", {
								class: "block h-full bg-accent",
								style: { width: `${Math.max(1, (t.dataBytes + t.indexBytes) / (0, vue_exports.unref)(max) * 100)}%` }
							}, null, 4)], 8, ["title"])]),
							(0, vue_exports.createVNode)("td", { class: ["py-2 pr-5 pl-3 text-right font-mono text-[12px] whitespace-nowrap", t.perWeek !== null && t.perWeek >= 0xa00000 ? "text-warn-text" : "text-ink-muted"] }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(growthKnown) ? fmtGrowth(t.perWeek) : "–"), 3)
						]);
					}), 128))])])]))];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(hasBlobs)) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "plain" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<b${_scopeId}>upload</b> hält alle hochgeladenen Bilder und Dateien als MEDIUMBLOB (Galerie mit großer Fassung und Vorschau, Changelog, Startseite, Karten, Briefings, Wünsche, Rangabzeichen). Wird es eng: Galerie-Papierkorb kürzer stellen oder Bilder später auf den Webspace auslagern. `);
					else return [(0, vue_exports.createVNode)("b", null, "upload"), (0, vue_exports.createTextVNode)(" hält alle hochgeladenen Bilder und Dateien als MEDIUMBLOB (Galerie mit großer Fassung und Vorschau, Changelog, Startseite, Karten, Briefings, Wünsche, Rangabzeichen). Wird es eng: Galerie-Papierkorb kürzer stellen oder Bilder später auf den Webspace auslagern. ")];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if (!(0, vue_exports.unref)(growthKnown)) _push(`<span class="text-[12px] text-ink-dim">„pro Woche“ erscheint, sobald eine Woche Tagesmessungen da ist.</span>`);
			else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/dev/DbTables.vue
var _sfc_setup$3 = DbTables_vue_vue_type_script_setup_true_lang_default.setup;
DbTables_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbTables.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
var DbTables_default = Object.assign(DbTables_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbTables" });
// app/components/dev/DbMigrations.vue?vue&type=script&setup=true&lang.ts
var DbMigrations_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbMigrations",
	__ssrInlineRender: true,
	props: { data: {} },
	setup(__props) {
		const props = __props;
		const m = (0, vue_exports.computed)(() => props.data.migrations);
		const c = (0, vue_exports.computed)(() => m.value.compare);
		const STATE = {
			applied: {
				variant: "ok",
				text: "Eingespielt"
			},
			pending: {
				variant: "pending",
				text: "Beim nächsten Start"
			},
			skipped: {
				variant: "danger",
				text: "Übersprungen"
			}
		};
		const dot = (0, vue_exports.computed)(() => c.value.skipped || c.value.unknown.length ? "bg-danger-text" : c.value.pending ? "bg-warn" : "bg-ok-text");
		const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-col gap-5" }, _attrs))}>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
				class: "flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4",
				"data-testid": "db-mig-summary"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(dot), "size-2.5 shrink-0 rounded-full"])}"${_scopeId}></span><b class="text-[15px] text-ink" data-testid="db-mig-count"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(c).matched)} von ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(c).expected)} eingespielt</b><span class="text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(c).ok ? "Datenbank passt zum laufenden Code" : "Datenbank passt nicht zum laufenden Code")}${(0, server_renderer_exports.ssrInterpolate)(__props.data.build ? ` (${__props.data.build.slice(0, 7)})` : "")} · __drizzle_migrations: ${(0, server_renderer_exports.ssrInterpolate)(plural((0, vue_exports.unref)(c).applied, "Eintrag", "Einträge"))}</span>`);
						if ((0, vue_exports.unref)(c).pending) _push(`<span class="text-[12px] text-warn-text"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(plural((0, vue_exports.unref)(c).pending, "Migration kommt", "Migrationen kommen"))} beim nächsten Start</span>`);
						else _push(`<!---->`);
					} else return [
						(0, vue_exports.createVNode)("span", { class: ["size-2.5 shrink-0 rounded-full", (0, vue_exports.unref)(dot)] }, null, 2),
						(0, vue_exports.createVNode)("b", {
							class: "text-[15px] text-ink",
							"data-testid": "db-mig-count"
						}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(c).matched) + " von " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(c).expected) + " eingespielt", 1),
						(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(c).ok ? "Datenbank passt zum laufenden Code" : "Datenbank passt nicht zum laufenden Code") + (0, vue_exports.toDisplayString)(__props.data.build ? ` (${__props.data.build.slice(0, 7)})` : "") + " · __drizzle_migrations: " + (0, vue_exports.toDisplayString)(plural((0, vue_exports.unref)(c).applied, "Eintrag", "Einträge")), 1),
						(0, vue_exports.unref)(c).pending ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 0,
							class: "text-[12px] text-warn-text"
						}, (0, vue_exports.toDisplayString)(plural((0, vue_exports.unref)(c).pending, "Migration kommt", "Migrationen kommen")) + " beim nächsten Start", 1)) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(m).tableMissing) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Die Tabelle __drizzle_migrations fehlt: Auf dieser Datenbank lief noch keine Migration. `);
					else return [(0, vue_exports.createTextVNode)(" Die Tabelle __drizzle_migrations fehlt: Auf dieser Datenbank lief noch keine Migration. ")];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if ((0, vue_exports.unref)(c).skipped) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
				variant: "danger",
				"data-testid": "db-mig-skipped"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<b${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(plural((0, vue_exports.unref)(c).skipped, "Migration fehlt", "Migrationen fehlen"))} und ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(c).skipped === 1 ? "wird" : "werden")} nie eingespielt:</b> Drizzle spielt nur ein, was jünger ist als die jüngste eingespielte Migration. Meist kam eine Migration mit älterem Zeitstempel nach einer neueren dazu (Nummern beim Zusammenführen getauscht). Neu erzeugen oder das SQL von Hand einspielen. `);
					else return [(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)(plural((0, vue_exports.unref)(c).skipped, "Migration fehlt", "Migrationen fehlen")) + " und " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(c).skipped === 1 ? "wird" : "werden") + " nie eingespielt:", 1), (0, vue_exports.createTextVNode)(" Drizzle spielt nur ein, was jünger ist als die jüngste eingespielte Migration. Meist kam eine Migration mit älterem Zeitstempel nach einer neueren dazu (Nummern beim Zusammenführen getauscht). Neu erzeugen oder das SQL von Hand einspielen. ")];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			if ((0, vue_exports.unref)(c).unknown.length) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "danger" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<b${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(plural((0, vue_exports.unref)(c).unknown.length, "Eintrag", "Einträge"))} in __drizzle_migrations ohne Migration im Code:</b> Die Datenbank ist weiter als der laufende Stand (z. B. nach einem Zurückrollen des Pakets). `);
					else return [(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)(plural((0, vue_exports.unref)(c).unknown.length, "Eintrag", "Einträge")) + " in __drizzle_migrations ohne Migration im Code:", 1), (0, vue_exports.createTextVNode)(" Die Datenbank ist weiter als der laufende Stand (z. B. nach einem Zurückrollen des Pakets). ")];
				}),
				_: 1
			}, _parent));
			else _push(`<!---->`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`MIGRATIONEN`);
											else return [(0, vue_exports.createTextVNode)("MIGRATIONEN")];
										}),
										_: 1
									}, _parent, _scopeId));
									_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>nur lesen · laufen beim App-Start</span>`);
								} else return [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("MIGRATIONEN")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "nur lesen · laufen beim App-Start")];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-left text-[13px]"${_scopeId}><thead${_scopeId}><tr class="font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase"${_scopeId}><th class="px-5 py-2.5 font-normal"${_scopeId}> Nr </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Name </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Eingespielt </th><th class="px-3 py-2.5 text-right font-normal"${_scopeId}> Dauer Start </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Aus PR </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Hash </th><th class="px-5 py-2.5 font-normal"${_scopeId}></th></tr></thead><tbody${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(m).rows, (r) => {
							_push(`<tr class="border-t border-line text-ink-soft"${(0, server_renderer_exports.ssrRenderAttr)("data-state", r.state)} data-testid="db-mig-row"${_scopeId}><td class="px-5 py-2 font-mono font-medium text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.no)}</td><td class="px-3 py-2 font-mono text-[12px]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.name)}</td><td class="px-3 py-2 whitespace-nowrap"${_scopeId}>`);
							if (r.seenAt) {
								_push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)(r.seenAt))}`);
								if (r.build) _push(`<small class="ml-1.5 font-mono text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.build.slice(0, 7))}</small>`);
								else _push(`<!---->`);
								_push(`<!--]-->`);
							} else if (r.before) _push(`<span class="text-ink-dim"${_scopeId}>vor der Aufzeichnung</span>`);
							else if (r.state === "applied") _push(`<span class="text-ink-dim"${_scopeId}>noch nicht erfasst</span>`);
							else _push(`<!--[--> – <!--]-->`);
							_push(`</td><td class="px-3 py-2 text-right font-mono text-[12px] whitespace-nowrap" title="Alle Migrationen beim Start mit diesem Stand"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.startMs === null ? "–" : (0, vue_exports.unref)(deployDuration)(r.startMs))}</td><td class="px-3 py-2 font-mono text-[12px]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.pr ? `#${r.pr}` : "–")}</td><td class="px-3 py-2 font-mono text-[11px] text-ink-dim"${(0, server_renderer_exports.ssrRenderAttr)("title", r.hash ?? void 0)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(r.hash ? r.hash.slice(0, 10) : "–")}</td><td class="px-5 py-2 text-right"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
								variant: STATE[r.state].variant,
								size: "s"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(STATE[r.state].text)}`);
									else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(STATE[r.state].text), 1)];
								}),
								_: 2
							}, _parent, _scopeId));
							_push(`</td></tr>`);
						});
						_push(`<!--]--></tbody></table></div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("MIGRATIONEN")]),
							_: 1
						}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "nur lesen · laufen beim App-Start")]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "overflow-x-auto" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", { class: "font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase" }, [
						(0, vue_exports.createVNode)("th", { class: "px-5 py-2.5 font-normal" }, " Nr "),
						(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Name "),
						(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Eingespielt "),
						(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 text-right font-normal" }, " Dauer Start "),
						(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Aus PR "),
						(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Hash "),
						(0, vue_exports.createVNode)("th", { class: "px-5 py-2.5 font-normal" })
					])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(m).rows, (r) => {
						return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
							key: r.tag,
							class: "border-t border-line text-ink-soft",
							"data-state": r.state,
							"data-testid": "db-mig-row"
						}, [
							(0, vue_exports.createVNode)("td", { class: "px-5 py-2 font-mono font-medium text-ink" }, (0, vue_exports.toDisplayString)(r.no), 1),
							(0, vue_exports.createVNode)("td", { class: "px-3 py-2 font-mono text-[12px]" }, (0, vue_exports.toDisplayString)(r.name), 1),
							(0, vue_exports.createVNode)("td", { class: "px-3 py-2 whitespace-nowrap" }, [r.seenAt ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)(r.seenAt)), 1), r.build ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("small", {
								key: 0,
								class: "ml-1.5 font-mono text-[11px] text-ink-dim"
							}, (0, vue_exports.toDisplayString)(r.build.slice(0, 7)), 1)) : (0, vue_exports.createCommentVNode)("", true)], 64)) : r.before ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 1,
								class: "text-ink-dim"
							}, "vor der Aufzeichnung")) : r.state === "applied" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 2,
								class: "text-ink-dim"
							}, "noch nicht erfasst")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 3 }, [(0, vue_exports.createTextVNode)(" – ")], 64))]),
							(0, vue_exports.createVNode)("td", {
								class: "px-3 py-2 text-right font-mono text-[12px] whitespace-nowrap",
								title: "Alle Migrationen beim Start mit diesem Stand"
							}, (0, vue_exports.toDisplayString)(r.startMs === null ? "–" : (0, vue_exports.unref)(deployDuration)(r.startMs)), 1),
							(0, vue_exports.createVNode)("td", { class: "px-3 py-2 font-mono text-[12px]" }, (0, vue_exports.toDisplayString)(r.pr ? `#${r.pr}` : "–"), 1),
							(0, vue_exports.createVNode)("td", {
								class: "px-3 py-2 font-mono text-[11px] text-ink-dim",
								title: r.hash ?? void 0
							}, (0, vue_exports.toDisplayString)(r.hash ? r.hash.slice(0, 10) : "–"), 9, ["title"]),
							(0, vue_exports.createVNode)("td", { class: "px-5 py-2 text-right" }, [(0, vue_exports.createVNode)(Chip_default, {
								variant: STATE[r.state].variant,
								size: "s"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(STATE[r.state].text), 1)]),
								_: 2
							}, 1032, ["variant"])])
						], 8, ["data-state"]);
					}), 128))])])])];
				}),
				_: 1
			}, _parent));
			_push(`<span class="text-[12px] text-ink-dim">Bewusst ohne Knopf zum Ausführen oder Zurückrollen: Migrationen laufen nur beim Start (mit Datenbank-Sperre). „Eingespielt“ hält das Portal beim Start fest; was vor der ersten Aufzeichnung da war, hat keinen Zeitpunkt.</span></div>`);
		};
	}
});
// app/components/dev/DbMigrations.vue
var _sfc_setup$2 = DbMigrations_vue_vue_type_script_setup_true_lang_default.setup;
DbMigrations_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbMigrations.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var DbMigrations_default = Object.assign(DbMigrations_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbMigrations" });
// app/components/dev/DbSchema.vue?vue&type=script&setup=true&lang.ts
var DbSchema_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DbSchema",
	__ssrInlineRender: true,
	props: {
		tables: {},
		usage: {}
	},
	emits: ["browse"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const route = useRoute();
		const { withConn } = useDbConnection();
		const router = useRouter();
		const SEGS = [
			{
				key: "struktur",
				label: "Struktur"
			},
			{
				key: "groessen",
				label: "Größen"
			},
			{
				key: "migrationen",
				label: "Migrationen"
			}
		];
		const seg = (0, vue_exports.computed)(() => props.usage && SEGS.some((s) => s.key === route.query.seg) ? route.query.seg : "struktur");
		const table = (0, vue_exports.computed)(() => typeof route.query.t === "string" && props.tables.some((t) => t.name === route.query.t) ? route.query.t : props.tables.find((t) => t.name === "member")?.name ?? props.tables[0]?.name ?? null);
		function go(q) {
			const next = { tab: "schema" };
			const s = q.seg ?? seg.value;
			if (s !== "struktur") next.seg = s;
			const t = q.t ?? table.value;
			if (t) next.t = t;
			router.replace({ query: withConn(next) });
		}
		const detail = (0, vue_exports.ref)(null);
		const error = (0, vue_exports.ref)("");
		const showCreate = (0, vue_exports.ref)(false);
		(0, vue_exports.watch)(table, async (t) => {
			showCreate.value = false;
			if (!t) return;
			error.value = "";
			try {
				detail.value = await $fetch$1(`/api/dev/db/tables/${encodeURIComponent(t)}`, { query: withConn({}) });
			} catch (e) {
				detail.value = null;
				error.value = apiError(e).message;
			}
		}, { immediate: true });
		const fmtSize = (b) => b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(2).replace(".", ",")} MB`;
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "flex flex-col gap-5" }, _attrs))}>`);
			if (__props.usage) {
				_push(`<div class="flex w-fit overflow-hidden rounded-md border border-line-control" role="tablist" aria-label="Schema"><!--[-->`);
				ssrRenderList(SEGS, (s) => {
					_push(`<button type="button" role="tab"${(0, server_renderer_exports.ssrRenderAttr)("aria-selected", (0, vue_exports.unref)(seg) === s.key)} class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(seg) === s.key ? "bg-accent text-on-accent" : "bg-bg text-ink-soft", "cursor-pointer border-0 px-3.5 py-1.5 text-[13px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `db-seg-${s.key}`)}>${(0, server_renderer_exports.ssrInterpolate)(s.label)}</button>`);
				});
				_push(`<!--]--></div>`);
			} else _push(`<!---->`);
			if ((0, vue_exports.unref)(seg) === "struktur") {
				_push(`<div class="grid grid-cols-[minmax(0,1fr)] gap-5 min-[1100px]:grid-cols-[260px_minmax(0,1fr)]">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(DbTableList_default, {
					tables: __props.tables,
					selected: (0, vue_exports.unref)(table),
					onSelect: (t) => go({ t })
				}, null, _parent));
				_push(`<div class="flex min-w-0 flex-col gap-5">`);
				if ((0, vue_exports.unref)(error)) _push(`<p class="m-0 text-[13px] text-danger-text">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(error))}</p>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(detail)) {
					_push(`<!--[-->`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
						class: "flex flex-wrap items-center gap-3 px-5 py-4",
						"data-testid": "db-schema-head"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push(`<b class="font-mono text-[16px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).table.name)}</b>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { size: "s" }, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).table.area)}`);
										else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).table.area), 1)];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`<span class="text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).table.engine)} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).table.collation)} · ≈ ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).table.rows.toLocaleString("de-DE"))} Zeilen · ${(0, server_renderer_exports.ssrInterpolate)(fmtSize((0, vue_exports.unref)(detail).table.bytes))}</span><span class="flex-1"${_scopeId}></span>`);
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									"data-testid": "db-schema-browse",
									onClick: ($event) => emit("browse", (0, vue_exports.unref)(detail).table.name)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` Daten ansehen `);
										else return [(0, vue_exports.createTextVNode)(" Daten ansehen ")];
									}),
									_: 1
								}, _parent, _scopeId));
								_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
									size: "s",
									"aria-pressed": (0, vue_exports.unref)(showCreate),
									"data-testid": "db-schema-create",
									onClick: ($event) => showCreate.value = !(0, vue_exports.unref)(showCreate)
								}, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push(` CREATE TABLE ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(showCreate) ? "ausblenden" : "anzeigen")}`);
										else return [(0, vue_exports.createTextVNode)(" CREATE TABLE " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(showCreate) ? "ausblenden" : "anzeigen"), 1)];
									}),
									_: 1
								}, _parent, _scopeId));
							} else return [
								(0, vue_exports.createVNode)("b", { class: "font-mono text-[16px] text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).table.name), 1),
								(0, vue_exports.createVNode)(Chip_default, { size: "s" }, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).table.area), 1)]),
									_: 1
								}),
								(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).table.engine) + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).table.collation) + " · ≈ " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).table.rows.toLocaleString("de-DE")) + " Zeilen · " + (0, vue_exports.toDisplayString)(fmtSize((0, vue_exports.unref)(detail).table.bytes)), 1),
								(0, vue_exports.createVNode)("span", { class: "flex-1" }),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									"data-testid": "db-schema-browse",
									onClick: ($event) => emit("browse", (0, vue_exports.unref)(detail).table.name)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Daten ansehen ")]),
									_: 1
								}, 8, ["onClick"]),
								(0, vue_exports.createVNode)(Button_default, {
									size: "s",
									"aria-pressed": (0, vue_exports.unref)(showCreate),
									"data-testid": "db-schema-create",
									onClick: ($event) => showCreate.value = !(0, vue_exports.unref)(showCreate)
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" CREATE TABLE " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(showCreate) ? "ausblenden" : "anzeigen"), 1)]),
									_: 1
								}, 8, ["aria-pressed", "onClick"])
							];
						}),
						_: 1
					}, _parent));
					if ((0, vue_exports.unref)(showCreate)) _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(`<pre class="m-0 overflow-x-auto p-4 font-mono text-[12px] text-ink-soft" data-testid="db-schema-create-sql"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).createSql)}</pre>`);
							else return [(0, vue_exports.createVNode)("pre", {
								class: "m-0 overflow-x-auto p-4 font-mono text-[12px] text-ink-soft",
								"data-testid": "db-schema-create-sql"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).createSql), 1)];
						}),
						_: 1
					}, _parent));
					else _push(`<!---->`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`SPALTEN (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).columns.length)})`);
												else return [(0, vue_exports.createTextVNode)("SPALTEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).columns.length) + ")", 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SPALTEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).columns.length) + ")", 1)]),
											_: 1
										})];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-left text-[13px]"${_scopeId}><thead${_scopeId}><tr class="font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase"${_scopeId}><th class="px-5 py-2 font-normal"${_scopeId}> Name </th><th class="px-3 py-2 font-normal"${_scopeId}> Typ </th><th class="px-3 py-2 font-normal"${_scopeId}> Null </th><th class="px-3 py-2 font-normal"${_scopeId}> Standard </th><th class="px-3 py-2 font-normal"${_scopeId}> Schlüssel </th><th class="px-5 py-2 font-normal"${_scopeId}> Extra </th></tr></thead><tbody${_scopeId}><!--[-->`);
								ssrRenderList((0, vue_exports.unref)(detail).columns, (c) => {
									_push(`<tr class="border-t border-line" data-testid="db-schema-col"${_scopeId}><td class="px-5 py-2 font-mono font-medium text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.name)}`);
									if (c.protected) {
										_push(`<small class="ml-1.5 font-normal text-ink-dim"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "lock" }, null, _parent, _scopeId));
										_push(` geschützt</small>`);
									} else _push(`<!---->`);
									_push(`</td><td class="px-3 py-2 font-mono text-[12px] text-ink-soft"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.type)}</td><td class="px-3 py-2 text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.nullable ? "ja" : "–")}</td><td class="px-3 py-2 font-mono text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.default ?? (c.nullable ? "NULL" : ""))}</td><td class="px-3 py-2"${_scopeId}>`);
									if (c.key) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
										size: "s",
										variant: c.key === "PRI" ? "ok" : "muted"
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(c.key === "PRI" ? "Primär" : c.key === "UNI" ? "Eindeutig" : "Index")}`);
											else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.key === "PRI" ? "Primär" : c.key === "UNI" ? "Eindeutig" : "Index"), 1)];
										}),
										_: 2
									}, _parent, _scopeId));
									else _push(`<!---->`);
									_push(`</td><td class="px-5 py-2 font-mono text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.extra)}</td></tr>`);
								});
								_push(`<!--]--></tbody></table></div>`);
							} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("SPALTEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).columns.length) + ")", 1)]),
									_: 1
								})]),
								_: 1
							}), (0, vue_exports.createVNode)("div", { class: "overflow-x-auto" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", { class: "font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase" }, [
								(0, vue_exports.createVNode)("th", { class: "px-5 py-2 font-normal" }, " Name "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2 font-normal" }, " Typ "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2 font-normal" }, " Null "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2 font-normal" }, " Standard "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2 font-normal" }, " Schlüssel "),
								(0, vue_exports.createVNode)("th", { class: "px-5 py-2 font-normal" }, " Extra ")
							])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(detail).columns, (c) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
									key: c.name,
									class: "border-t border-line",
									"data-testid": "db-schema-col"
								}, [
									(0, vue_exports.createVNode)("td", { class: "px-5 py-2 font-mono font-medium text-ink" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.name), 1), c.protected ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("small", {
										key: 0,
										class: "ml-1.5 font-normal text-ink-dim"
									}, [(0, vue_exports.createVNode)(Glyph_default, { name: "lock" }), (0, vue_exports.createTextVNode)(" geschützt")])) : (0, vue_exports.createCommentVNode)("", true)]),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2 font-mono text-[12px] text-ink-soft" }, (0, vue_exports.toDisplayString)(c.type), 1),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2 text-ink-muted" }, (0, vue_exports.toDisplayString)(c.nullable ? "ja" : "–"), 1),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2 font-mono text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)(c.default ?? (c.nullable ? "NULL" : "")), 1),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2" }, [c.key ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
										key: 0,
										size: "s",
										variant: c.key === "PRI" ? "ok" : "muted"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(c.key === "PRI" ? "Primär" : c.key === "UNI" ? "Eindeutig" : "Index"), 1)]),
										_: 2
									}, 1032, ["variant"])) : (0, vue_exports.createCommentVNode)("", true)]),
									(0, vue_exports.createVNode)("td", { class: "px-5 py-2 font-mono text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)(c.extra), 1)
								]);
							}), 128))])])])];
						}),
						_: 1
					}, _parent));
					_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(`BEZIEHUNGEN`);
													else return [(0, vue_exports.createTextVNode)("BEZIEHUNGEN")];
												}),
												_: 1
											}, _parent, _scopeId));
											_push(`<span class="text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).outgoing.length)} ausgehend · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).incoming.length)} eingehend</span>`);
										} else return [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("BEZIEHUNGEN")]),
											_: 1
										}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).outgoing.length) + " ausgehend · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).incoming.length) + " eingehend", 1)];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`<div class="grid gap-5 p-5 min-[900px]:grid-cols-2"${_scopeId}><div class="flex flex-col gap-1.5"${_scopeId}><span class="text-[12px] text-ink-muted"${_scopeId}><b class="font-mono text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).table.name)}</b> zeigt auf</span><!--[-->`);
								ssrRenderList((0, vue_exports.unref)(detail).outgoing, (f) => {
									_push(`<button type="button" class="flex cursor-pointer items-center justify-between gap-3 rounded-xs border border-line bg-bg px-3 py-1.5 text-left font-mono text-[12px] text-ink-soft hover:border-accent" data-testid="db-rel-out"${_scopeId}><span${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.column)}</span><span class="text-ink"${_scopeId}>→ ${(0, server_renderer_exports.ssrInterpolate)(f.refTable)}.${(0, server_renderer_exports.ssrInterpolate)(f.refColumn)}</span></button>`);
								});
								_push(`<!--]-->`);
								if (!(0, vue_exports.unref)(detail).outgoing.length) _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>nichts</span>`);
								else _push(`<!---->`);
								_push(`</div><div class="flex flex-col gap-1.5"${_scopeId}><span class="text-[12px] text-ink-muted"${_scopeId}>auf <b class="font-mono text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).table.name)}</b> zeigen</span><div class="flex max-h-80 flex-col gap-1.5 overflow-y-auto"${_scopeId}><!--[-->`);
								ssrRenderList((0, vue_exports.unref)(detail).incoming, (f) => {
									_push(`<button type="button" class="flex cursor-pointer items-center justify-between gap-3 rounded-xs border border-line bg-bg px-3 py-1.5 text-left font-mono text-[12px] text-ink-soft hover:border-accent" data-testid="db-rel-in"${_scopeId}><span class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.table)}</span><span${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(f.column)} → ${(0, server_renderer_exports.ssrInterpolate)(f.refColumn)}</span></button>`);
								});
								_push(`<!--]--></div>`);
								if (!(0, vue_exports.unref)(detail).incoming.length) _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>niemand</span>`);
								else _push(`<!---->`);
								_push(`</div></div>`);
							} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("BEZIEHUNGEN")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).outgoing.length) + " ausgehend · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).incoming.length) + " eingehend", 1)]),
								_: 1
							}), (0, vue_exports.createVNode)("div", { class: "grid gap-5 p-5 min-[900px]:grid-cols-2" }, [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-1.5" }, [
								(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, [(0, vue_exports.createVNode)("b", { class: "font-mono text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).table.name), 1), (0, vue_exports.createTextVNode)(" zeigt auf")]),
								((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(detail).outgoing, (f) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
										key: f.name,
										type: "button",
										class: "flex cursor-pointer items-center justify-between gap-3 rounded-xs border border-line bg-bg px-3 py-1.5 text-left font-mono text-[12px] text-ink-soft hover:border-accent",
										"data-testid": "db-rel-out",
										onClick: ($event) => go({ t: f.refTable })
									}, [(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)(f.column), 1), (0, vue_exports.createVNode)("span", { class: "text-ink" }, "→ " + (0, vue_exports.toDisplayString)(f.refTable) + "." + (0, vue_exports.toDisplayString)(f.refColumn), 1)], 8, ["onClick"]);
								}), 128)),
								!(0, vue_exports.unref)(detail).outgoing.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 0,
									class: "text-[12px] text-ink-dim"
								}, "nichts")) : (0, vue_exports.createCommentVNode)("", true)
							]), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-1.5" }, [
								(0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, [
									(0, vue_exports.createTextVNode)("auf "),
									(0, vue_exports.createVNode)("b", { class: "font-mono text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).table.name), 1),
									(0, vue_exports.createTextVNode)(" zeigen")
								]),
								(0, vue_exports.createVNode)("div", { class: "flex max-h-80 flex-col gap-1.5 overflow-y-auto" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(detail).incoming, (f) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
										key: f.name,
										type: "button",
										class: "flex cursor-pointer items-center justify-between gap-3 rounded-xs border border-line bg-bg px-3 py-1.5 text-left font-mono text-[12px] text-ink-soft hover:border-accent",
										"data-testid": "db-rel-in",
										onClick: ($event) => go({ t: f.table })
									}, [(0, vue_exports.createVNode)("span", { class: "text-ink" }, (0, vue_exports.toDisplayString)(f.table), 1), (0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)(f.column) + " → " + (0, vue_exports.toDisplayString)(f.refColumn), 1)], 8, ["onClick"]);
								}), 128))]),
								!(0, vue_exports.unref)(detail).incoming.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
									key: 0,
									class: "text-[12px] text-ink-dim"
								}, "niemand")) : (0, vue_exports.createCommentVNode)("", true)
							])])];
						}),
						_: 1
					}, _parent));
					_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) {
								_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`INDIZES (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(detail).indexes.length)})`);
												else return [(0, vue_exports.createTextVNode)("INDIZES (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).indexes.length) + ")", 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										else return [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("INDIZES (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).indexes.length) + ")", 1)]),
											_: 1
										})];
									}),
									_: 1
								}, _parent, _scopeId));
								_push(`<table class="w-full border-collapse text-left text-[13px]"${_scopeId}><tbody${_scopeId}><!--[-->`);
								ssrRenderList((0, vue_exports.unref)(detail).indexes, (i) => {
									_push(`<tr class="border-t border-line first:border-t-0"${_scopeId}><td class="px-5 py-2 font-mono text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(i.name)}</td><td class="px-3 py-2 text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(i.unique ? "eindeutig" : "–")}</td><td class="px-5 py-2 font-mono text-[12px] text-ink-soft"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(i.columns.join(", "))}</td></tr>`);
								});
								_push(`<!--]--></tbody></table>`);
							} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("INDIZES (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(detail).indexes.length) + ")", 1)]),
									_: 1
								})]),
								_: 1
							}), (0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[13px]" }, [(0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(detail).indexes, (i) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
									key: i.name,
									class: "border-t border-line first:border-t-0"
								}, [
									(0, vue_exports.createVNode)("td", { class: "px-5 py-2 font-mono text-ink" }, (0, vue_exports.toDisplayString)(i.name), 1),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2 text-ink-muted" }, (0, vue_exports.toDisplayString)(i.unique ? "eindeutig" : "–"), 1),
									(0, vue_exports.createVNode)("td", { class: "px-5 py-2 font-mono text-[12px] text-ink-soft" }, (0, vue_exports.toDisplayString)(i.columns.join(", ")), 1)
								]);
							}), 128))])])];
						}),
						_: 1
					}, _parent));
					_push(`<!--]-->`);
				} else _push(`<!---->`);
				_push(`</div></div>`);
			} else if (__props.usage) {
				_push(`<!--[-->`);
				if ((0, vue_exports.unref)(seg) === "groessen") _push((0, server_renderer_exports.ssrRenderComponent)(DbTables_default, { data: __props.usage }, null, _parent));
				else _push((0, server_renderer_exports.ssrRenderComponent)(DbMigrations_default, { data: __props.usage }, null, _parent));
				_push(`<!--]-->`);
			} else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/dev/DbSchema.vue
var _sfc_setup$1 = DbSchema_vue_vue_type_script_setup_true_lang_default.setup;
DbSchema_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DbSchema.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var DbSchema_default = Object.assign(DbSchema_vue_vue_type_script_setup_true_lang_default, { __name: "DevDbSchema" });
// app/pages/entwickler/datenbank.vue?vue&type=script&setup=true&lang.ts
var datenbank_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "datenbank",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Datenbank · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const route = useRoute();
		const router = useRouter();
		const TABS = [
			{
				key: "uebersicht",
				label: "Übersicht"
			},
			{
				key: "daten",
				label: "Daten"
			},
			{
				key: "datensatz",
				label: "Datensatz"
			},
			{
				key: "sql",
				label: "SQL-Konsole"
			},
			{
				key: "schema",
				label: "Schema"
			},
			{
				key: "protokoll",
				label: "Protokoll"
			},
			{
				key: "aenderungen",
				label: "Änderungen"
			},
			{
				key: "verbindungen",
				label: "Verbindungen"
			}
		];
		const { conn, withConn } = useDbConnection();
		const oldTab = typeof route.query.tab === "string" ? {
			speicher: {},
			tabellen: {
				tab: "schema",
				seg: "groessen"
			},
			migrationen: {
				tab: "schema",
				seg: "migrationen"
			}
		}[route.query.tab] : void 0;
		if (oldTab) [__temp, __restore] = (0, vue_exports.withAsyncContext)(() => router.replace({ query: oldTab })), await __temp, __restore();
		const tab = (0, vue_exports.computed)({
			get: () => TABS.some((t) => t.key === route.query.tab) ? route.query.tab : "uebersicht",
			set: (t) => void router.replace({ query: withConn(t === "uebersicht" ? {} : { tab: t }) })
		});
		const openTable = (t, table, f) => router.replace({ query: withConn(f ? {
			tab: t,
			t: table,
			f
		} : {
			tab: t,
			t: table
		}) });
		const openBundle = (table, id) => router.replace({ query: withConn({
			tab: "datensatz",
			root: table,
			id
		}) });
		/** Verbindung wechseln: Reiter bleibt, tabellenbezogene Angaben fallen weg */
		function pickConn(c) {
			const q = tab.value === "uebersicht" ? {} : { tab: tab.value };
			router.replace({ query: c === "portal" ? q : {
				...q,
				c
			} });
		}
		const infoQuery = (0, vue_exports.computed)(() => withConn({}));
		const [{ data: info, error: infoError, refresh: refreshInfo }, { data, error, refresh }] = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => Promise.all([
			useFetch("/api/dev/db/info", { query: infoQuery }, "$gea9l4zzH2"),
			useFetch("/api/dev/database", "$Bh5JL_vubA"),
			useFetch("/api/dev/db/connections", { key: DB_CONNECTIONS_KEY }, "$otl2vjTBLR")
		])), __temp = await __temp, __restore(), __temp);
		const { list: conns, refresh: refreshConns } = useDbConnectionList();
		async function onConnectionsChanged() {
			await Promise.all([refreshConns(), refreshInfo()]);
		}
		const { refresh: refreshStatus } = useDevStatus();
		const { data: access, refresh: refreshAccess } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/dev/db/write", "$9UtaCxQHWx")), __temp = await __temp, __restore(), __temp);
		const writeActive = (0, vue_exports.computed)(() => !!access.value?.mode);
		async function onQuotaSaved() {
			await refresh();
			refreshStatus();
		}
		const fault = (0, vue_exports.computed)(() => infoError.value ?? (conn.value === "portal" && error.value && !data.value ? error.value : null));
		const usage = (0, vue_exports.computed)(() => conn.value === "portal" ? data.value ?? null : null);
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "Datenbank" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push(`<div class="flex flex-col gap-5"${_scopeId}><div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-ink-muted" data-testid="db-connection"${_scopeId}><div class="flex w-fit max-w-full flex-wrap overflow-hidden rounded-md border border-line-control" role="tablist" aria-label="Verbindung"${_scopeId}><!--[-->`);
						ssrRenderList((0, vue_exports.unref)(conns), (c) => {
							_push(`<button type="button" role="tab"${(0, server_renderer_exports.ssrRenderAttr)("aria-selected", (0, vue_exports.unref)(conn) === c.key)} class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(conn) === c.key ? "bg-accent text-on-accent" : "bg-bg text-ink-soft", "cursor-pointer border-0 px-3.5 py-1.5 text-[13px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `db-pick-${c.key}`)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.label)}</button>`);
						});
						_push(`<!--]--></div>`);
						if ((0, vue_exports.unref)(info)) _push(`<!--[--><span class="font-mono text-[12px]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).flavor === "mariadb" ? "MariaDB" : "MySQL")} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).version)} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).database)}</span><span${_scopeId}>Nur lesen als <b class="font-mono text-ink" data-testid="db-connection-user"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).user)}</b>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(writeActive) ? ` · Schreiben als ${(0, vue_exports.unref)(conn) === "portal" ? "Portal-Benutzer" : "derselbe Benutzer"}` : "")}</span><!--]-->`);
						else _push(`<!---->`);
						_push(`</div>`);
						if ((0, vue_exports.unref)(access)) _push((0, server_renderer_exports.ssrRenderComponent)(DbWriteBar_default, {
							writer: (0, vue_exports.unref)(access).writer,
							mode: (0, vue_exports.unref)(access).mode,
							onChanged: (0, vue_exports.unref)(refreshAccess)
						}, null, _parent, _scopeId));
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(conn) === "portal" && (0, vue_exports.unref)(info)?.mode === "read-only-tx" && (0, vue_exports.unref)(tab) !== "verbindungen") _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
							variant: "warn",
							title: "Kein eigener Lese-Benutzer",
							"data-testid": "db-ro-warning"
						}, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(` Abfragen laufen über den Portal-Benutzer in einer READ-ONLY-Transaktion; das sperrt Schreiben, aber ein Benutzer nur mit SELECT-Recht ist sicherer. Hinterlegen lässt er sich im Reiter <a href="?tab=verbindungen" class="text-accent-text"${_scopeId}>Verbindungen</a>. `);
								else return [
									(0, vue_exports.createTextVNode)(" Abfragen laufen über den Portal-Benutzer in einer READ-ONLY-Transaktion; das sperrt Schreiben, aber ein Benutzer nur mit SELECT-Recht ist sicherer. Hinterlegen lässt er sich im Reiter "),
									(0, vue_exports.createVNode)("a", {
										href: "?tab=verbindungen",
										class: "text-accent-text",
										onClick: (0, vue_exports.withModifiers)(($event) => tab.value = "verbindungen", ["prevent"])
									}, "Verbindungen", 8, ["onClick"]),
									(0, vue_exports.createTextVNode)(". ")
								];
							}),
							_: 1
						}, _parent, _scopeId));
						else _push(`<!---->`);
						_push((0, server_renderer_exports.ssrRenderComponent)(Tabs_default, {
							modelValue: (0, vue_exports.unref)(tab),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(tab) ? tab.value = $event : null,
							items: TABS,
							label: "Datenbank",
							"testid-prefix": "db-tab-"
						}, null, _parent, _scopeId));
						if ((0, vue_exports.unref)(tab) === "aenderungen" && (0, vue_exports.unref)(access)) _push((0, server_renderer_exports.ssrRenderComponent)(DbWrites_default, {
							access: (0, vue_exports.unref)(access),
							onChanged: (0, vue_exports.unref)(refreshAccess)
						}, null, _parent, _scopeId));
						else if ((0, vue_exports.unref)(tab) === "verbindungen") _push((0, server_renderer_exports.ssrRenderComponent)(DbConnections_default, { onChanged: onConnectionsChanged }, null, _parent, _scopeId));
						else if ((0, vue_exports.unref)(tab) === "protokoll") _push((0, server_renderer_exports.ssrRenderComponent)(DbLog_default, null, null, _parent, _scopeId));
						else if ((0, vue_exports.unref)(fault)) {
							_push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted" data-testid="db-error"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(fault)).message)} `);
							if ((0, vue_exports.unref)(conn) !== "portal") _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								class: "ml-2",
								"data-testid": "db-conn-setup",
								onClick: ($event) => tab.value = "verbindungen"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Verbindung einrichten `);
									else return [(0, vue_exports.createTextVNode)(" Verbindung einrichten ")];
								}),
								_: 1
							}, _parent, _scopeId));
							else _push(`<!---->`);
							_push(`</p>`);
						} else if ((0, vue_exports.unref)(info)) {
							_push(`<div class="contents"${_scopeId}>`);
							if ((0, vue_exports.unref)(tab) === "uebersicht") {
								_push(`<div class="flex flex-col gap-5"${_scopeId}>`);
								if ((0, vue_exports.unref)(conn) === "portal") _push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "px-5 py-4" }, {
									default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
										if (_push) {
											_push(`<h2 class="m-0 mb-2.5 font-mono text-[12px] font-normal tracking-[0.06em] text-accent-text uppercase"${_scopeId}> Sicherung </h2>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(BackupButton_default, null, null, _parent, _scopeId));
										} else return [(0, vue_exports.createVNode)("h2", { class: "m-0 mb-2.5 font-mono text-[12px] font-normal tracking-[0.06em] text-accent-text uppercase" }, " Sicherung "), (0, vue_exports.createVNode)(BackupButton_default)];
									}),
									_: 1
								}, _parent, _scopeId));
								else _push(`<!---->`);
								if ((0, vue_exports.unref)(usage)) _push((0, server_renderer_exports.ssrRenderComponent)(DbStorage_default, {
									data: (0, vue_exports.unref)(usage),
									onSaved: onQuotaSaved
								}, null, _parent, _scopeId));
								else _push(`<!---->`);
								_push((0, server_renderer_exports.ssrRenderComponent)(DbLog_default, {
									compact: "",
									onAll: ($event) => tab.value = "protokoll"
								}, null, _parent, _scopeId));
								_push(`</div>`);
							} else if ((0, vue_exports.unref)(tab) === "daten") _push((0, server_renderer_exports.ssrRenderComponent)(DbBrowse_default, {
								tables: (0, vue_exports.unref)(info).tables,
								ops: (0, vue_exports.unref)(info).filterOps,
								"write-active": (0, vue_exports.unref)(writeActive),
								onSchema: (t) => openTable("schema", t),
								onBundle: openBundle
							}, null, _parent, _scopeId));
							else if ((0, vue_exports.unref)(tab) === "datensatz") _push((0, server_renderer_exports.ssrRenderComponent)(DbBundle_default, {
								tables: (0, vue_exports.unref)(info).tables,
								onBrowse: (t, f) => openTable("daten", t, f)
							}, null, _parent, _scopeId));
							else if ((0, vue_exports.unref)(tab) === "sql") _push((0, server_renderer_exports.ssrRenderComponent)(DbConsole_default, {
								user: (0, vue_exports.unref)(info).user,
								mode: (0, vue_exports.unref)(info).mode,
								label: (0, vue_exports.unref)(info).label,
								completion: (0, vue_exports.unref)(info).completion,
								limits: (0, vue_exports.unref)(info).limits,
								"write-active": (0, vue_exports.unref)(writeActive),
								writer: !!(0, vue_exports.unref)(access)?.writer,
								onSchemaChanged: ($event) => (0, vue_exports.unref)(refreshInfo)()
							}, null, _parent, _scopeId));
							else if ((0, vue_exports.unref)(tab) === "schema") _push((0, server_renderer_exports.ssrRenderComponent)(DbSchema_default, {
								tables: (0, vue_exports.unref)(info).tables,
								usage: (0, vue_exports.unref)(usage),
								onBrowse: (t) => openTable("daten", t)
							}, null, _parent, _scopeId));
							else _push(`<!---->`);
							_push(`</div>`);
						} else _push(`<!---->`);
						_push(`</div>`);
					} else return [(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-5" }, [
						(0, vue_exports.createVNode)("div", {
							class: "flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-ink-muted",
							"data-testid": "db-connection"
						}, [(0, vue_exports.createVNode)("div", {
							class: "flex w-fit max-w-full flex-wrap overflow-hidden rounded-md border border-line-control",
							role: "tablist",
							"aria-label": "Verbindung"
						}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(conns), (c) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("button", {
								key: c.key,
								type: "button",
								role: "tab",
								"aria-selected": (0, vue_exports.unref)(conn) === c.key,
								class: ["cursor-pointer border-0 px-3.5 py-1.5 text-[13px]", (0, vue_exports.unref)(conn) === c.key ? "bg-accent text-on-accent" : "bg-bg text-ink-soft"],
								"data-testid": `db-pick-${c.key}`,
								onClick: ($event) => pickConn(c.key)
							}, (0, vue_exports.toDisplayString)(c.label), 11, [
								"aria-selected",
								"data-testid",
								"onClick"
							]);
						}), 128))]), (0, vue_exports.unref)(info) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)("span", { class: "font-mono text-[12px]" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).flavor === "mariadb" ? "MariaDB" : "MySQL") + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).version) + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).database), 1), (0, vue_exports.createVNode)("span", null, [
							(0, vue_exports.createTextVNode)("Nur lesen als "),
							(0, vue_exports.createVNode)("b", {
								class: "font-mono text-ink",
								"data-testid": "db-connection-user"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).user), 1),
							(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(writeActive) ? ` · Schreiben als ${(0, vue_exports.unref)(conn) === "portal" ? "Portal-Benutzer" : "derselbe Benutzer"}` : ""), 1)
						])], 64)) : (0, vue_exports.createCommentVNode)("", true)]),
						(0, vue_exports.unref)(access) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DbWriteBar_default, {
							key: 0,
							writer: (0, vue_exports.unref)(access).writer,
							mode: (0, vue_exports.unref)(access).mode,
							onChanged: (0, vue_exports.unref)(refreshAccess)
						}, null, 8, [
							"writer",
							"mode",
							"onChanged"
						])) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(conn) === "portal" && (0, vue_exports.unref)(info)?.mode === "read-only-tx" && (0, vue_exports.unref)(tab) !== "verbindungen" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
							key: 1,
							variant: "warn",
							title: "Kein eigener Lese-Benutzer",
							"data-testid": "db-ro-warning"
						}, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createTextVNode)(" Abfragen laufen über den Portal-Benutzer in einer READ-ONLY-Transaktion; das sperrt Schreiben, aber ein Benutzer nur mit SELECT-Recht ist sicherer. Hinterlegen lässt er sich im Reiter "),
								(0, vue_exports.createVNode)("a", {
									href: "?tab=verbindungen",
									class: "text-accent-text",
									onClick: (0, vue_exports.withModifiers)(($event) => tab.value = "verbindungen", ["prevent"])
								}, "Verbindungen", 8, ["onClick"]),
								(0, vue_exports.createTextVNode)(". ")
							]),
							_: 1
						})) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)(Tabs_default, {
							modelValue: (0, vue_exports.unref)(tab),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(tab) ? tab.value = $event : null,
							items: TABS,
							label: "Datenbank",
							"testid-prefix": "db-tab-"
						}, null, 8, ["modelValue", "onUpdate:modelValue"]),
						(0, vue_exports.unref)(tab) === "aenderungen" && (0, vue_exports.unref)(access) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DbWrites_default, {
							key: 2,
							access: (0, vue_exports.unref)(access),
							onChanged: (0, vue_exports.unref)(refreshAccess)
						}, null, 8, ["access", "onChanged"])) : (0, vue_exports.unref)(tab) === "verbindungen" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DbConnections_default, {
							key: 3,
							onChanged: onConnectionsChanged
						})) : (0, vue_exports.unref)(tab) === "protokoll" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DbLog_default, { key: 4 })) : (0, vue_exports.unref)(fault) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 5,
							class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted",
							"data-testid": "db-error"
						}, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(fault)).message) + " ", 1), (0, vue_exports.unref)(conn) !== "portal" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
							key: 0,
							size: "s",
							class: "ml-2",
							"data-testid": "db-conn-setup",
							onClick: ($event) => tab.value = "verbindungen"
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Verbindung einrichten ")]),
							_: 1
						}, 8, ["onClick"])) : (0, vue_exports.createCommentVNode)("", true)])) : (0, vue_exports.unref)(info) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: (0, vue_exports.unref)(conn),
							class: "contents"
						}, [(0, vue_exports.unref)(tab) === "uebersicht" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 0,
							class: "flex flex-col gap-5"
						}, [
							(0, vue_exports.unref)(conn) === "portal" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Card_default, {
								key: 0,
								class: "px-5 py-4"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("h2", { class: "m-0 mb-2.5 font-mono text-[12px] font-normal tracking-[0.06em] text-accent-text uppercase" }, " Sicherung "), (0, vue_exports.createVNode)(BackupButton_default)]),
								_: 1
							})) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.unref)(usage) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DbStorage_default, {
								key: 1,
								data: (0, vue_exports.unref)(usage),
								onSaved: onQuotaSaved
							}, null, 8, ["data"])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)(DbLog_default, {
								compact: "",
								onAll: ($event) => tab.value = "protokoll"
							}, null, 8, ["onAll"])
						])) : (0, vue_exports.unref)(tab) === "daten" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DbBrowse_default, {
							key: 1,
							tables: (0, vue_exports.unref)(info).tables,
							ops: (0, vue_exports.unref)(info).filterOps,
							"write-active": (0, vue_exports.unref)(writeActive),
							onSchema: (t) => openTable("schema", t),
							onBundle: openBundle
						}, null, 8, [
							"tables",
							"ops",
							"write-active",
							"onSchema"
						])) : (0, vue_exports.unref)(tab) === "datensatz" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DbBundle_default, {
							key: 2,
							tables: (0, vue_exports.unref)(info).tables,
							onBrowse: (t, f) => openTable("daten", t, f)
						}, null, 8, ["tables", "onBrowse"])) : (0, vue_exports.unref)(tab) === "sql" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DbConsole_default, {
							key: 3,
							user: (0, vue_exports.unref)(info).user,
							mode: (0, vue_exports.unref)(info).mode,
							label: (0, vue_exports.unref)(info).label,
							completion: (0, vue_exports.unref)(info).completion,
							limits: (0, vue_exports.unref)(info).limits,
							"write-active": (0, vue_exports.unref)(writeActive),
							writer: !!(0, vue_exports.unref)(access)?.writer,
							onSchemaChanged: ($event) => (0, vue_exports.unref)(refreshInfo)()
						}, null, 8, [
							"user",
							"mode",
							"label",
							"completion",
							"limits",
							"write-active",
							"writer",
							"onSchemaChanged"
						])) : (0, vue_exports.unref)(tab) === "schema" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DbSchema_default, {
							key: 4,
							tables: (0, vue_exports.unref)(info).tables,
							usage: (0, vue_exports.unref)(usage),
							onBrowse: (t) => openTable("daten", t)
						}, null, 8, [
							"tables",
							"usage",
							"onBrowse"
						])) : (0, vue_exports.createCommentVNode)("", true)])) : (0, vue_exports.createCommentVNode)("", true)
					])];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/datenbank.vue
var _sfc_setup = datenbank_vue_vue_type_script_setup_true_lang_default.setup;
datenbank_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/datenbank.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var datenbank_default = datenbank_vue_vue_type_script_setup_true_lang_default;

export { datenbank_default as default };
//# sourceMappingURL=datenbank-DX7yAnb4.mjs.map

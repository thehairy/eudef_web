import { P as PortalPage_default } from './PortalPage-CAyjgVSO.mjs';
import { v as vue_exports, u as useSeoMeta, c as useToast, s as server_renderer_exports, f as ssrRenderList, a6 as jobMs, C as Chip_default, B as Button_default, r as renderList, a7 as jobAgo, a8 as jobClock, $ as $fetch$1, a9 as jobTruncate } from '../virtual/entry.mjs';
import { u as useDevStatus } from './useNotifications-LIJBtyXb.mjs';
import { u as useFetch, L as Label_default } from './Label-DPJgve_-.mjs';
import { C as Card_default, a as CardHead_default } from './Card-et5gkEb7.mjs';
import { N as Notice_default } from './Notice-9OWhwVjJ.mjs';
import { a as apiError } from './format-D9GGgBv1.mjs';
import './nuxt-link-ssr-render-Bman5bA9.mjs';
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

// app/components/dev/JobBars.vue?vue&type=script&setup=true&lang.ts
var JobBars_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "JobBars",
	__ssrInlineRender: true,
	props: {
		bars: {},
		size: { default: "s" }
	},
	setup(__props) {
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: ["flex items-end gap-px", __props.size === "s" ? "h-4.5 w-[124px]" : "h-12 w-full max-w-[520px] gap-0.5"],
				"data-testid": "job-bars"
			}, _attrs))}>`);
			if (!__props.bars.length) _push(`<span class="self-center text-[11px] text-ink-dim">noch keine Läufe</span>`);
			else _push(`<!---->`);
			_push(`<!--[-->`);
			ssrRenderList(__props.bars, (b, i) => {
				_push(`<i class="${(0, server_renderer_exports.ssrRenderClass)([b.ok ? b.manual ? "bg-accent-text" : "bg-ok-text/60" : "bg-danger-text", "block min-w-0 flex-1 rounded-t-[1px]"])}" style="${(0, server_renderer_exports.ssrRenderStyle)({ height: `${b.h}%` })}"${(0, server_renderer_exports.ssrRenderAttr)("title", b.tip)}${(0, server_renderer_exports.ssrRenderAttr)("data-ok", b.ok)}></i>`);
			});
			_push(`<!--]--></div>`);
		};
	}
});
// app/components/dev/JobBars.vue
var _sfc_setup$1 = JobBars_vue_vue_type_script_setup_true_lang_default.setup;
JobBars_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/JobBars.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var JobBars_default = Object.assign(JobBars_vue_vue_type_script_setup_true_lang_default, { __name: "DevJobBars" });
// app/pages/entwickler/jobs.vue?vue&type=script&setup=true&lang.ts
var jobs_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "jobs",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Jobs · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const { data, error, refresh } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/dev/jobs", "$ixZKwdNTIz")), __temp = await __temp, __restore(), __temp);
		const { refresh: refreshStatus } = useDevStatus();
		const now = (0, vue_exports.computed)(() => new Date(data.value?.now ?? 0));
		const open = (0, vue_exports.ref)(null);
		function toggle(name) {
			open.value = open.value === name ? null : name;
		}
		const toast = useToast();
		const busy = (0, vue_exports.ref)([]);
		async function runNow(name) {
			if (busy.value.includes(name)) return;
			busy.value = [...busy.value, name];
			try {
				const res = await $fetch$1("/api/dev/jobs/run", {
					method: "POST",
					body: { name }
				});
				if (res.status === "ok") toast.add({
					title: `${name}: ok in ${jobMs(res.ms)}${res.result ? ` · ${res.result}` : ""}`,
					color: "success"
				});
				else if (res.status === "error") toast.add({
					title: `${name}: Fehler · ${jobTruncate(res.error, 160)}`,
					color: "error"
				});
				else toast.add({
					title: `${name} läuft gerade (Sperre). Gleich noch einmal versuchen.`,
					color: "warning"
				});
				await refresh();
				refreshStatus();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				busy.value = busy.value.filter((n) => n !== name);
			}
		}
		const clock = (iso) => iso ? jobClock(new Date(iso), now.value) : "–";
		const ago = (iso) => jobAgo(new Date(iso), now.value);
		const secs = (iso) => new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin" });
		const span = (ms) => ms < 36e5 ? `${Math.round(ms / 6e4)} min` : `${Math.round(ms / 36e5)} h`;
		const failing = (0, vue_exports.computed)(() => data.value?.jobs.filter((j) => j.state === "err").length ?? 0);
		const SOURCE = {
			task: "Nitro-Task im Website-Prozess",
			cron: "Cronjob über /api/cron/tick"
		};
		const DOT = {
			ok: "bg-ok-text",
			err: "bg-danger-text",
			never: "bg-line-strong"
		};
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "Jobs" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
						else if ((0, vue_exports.unref)(data)) {
							_push(`<div class="flex flex-col gap-5"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
								class: "flex flex-wrap items-center gap-x-7 gap-y-2 px-5 py-3.5 text-[13px] text-ink-muted",
								"data-testid": "jobs-tick",
								"data-state": (0, vue_exports.unref)(data).tick.state
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<span class="flex items-center gap-2"${_scopeId}><span class="${(0, server_renderer_exports.ssrRenderClass)([(0, vue_exports.unref)(data).tick.state === "ok" ? "animate-pulse bg-ok-text" : "bg-danger-text", "size-2.5 rounded-full"])}"${_scopeId}></span><b class="text-[14px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).tick.state === "ok" ? "Takt läuft" : (0, vue_exports.unref)(data).tick.state === "late" ? "Takt läuft nicht" : "Noch kein Takt")}</b></span>`);
										if ((0, vue_exports.unref)(data).tick.source) _push(`<span${_scopeId}>Quelle: ${(0, server_renderer_exports.ssrInterpolate)(SOURCE[(0, vue_exports.unref)(data).tick.source])}</span>`);
										else _push(`<!---->`);
										if ((0, vue_exports.unref)(data).tick.at) _push(`<span${_scopeId}>letzter Takt <b class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(secs((0, vue_exports.unref)(data).tick.at))}</b> (${(0, server_renderer_exports.ssrInterpolate)(ago((0, vue_exports.unref)(data).tick.at))})</span>`);
										else _push(`<!---->`);
										_push(`<span${_scopeId}>Prozess seit ${(0, server_renderer_exports.ssrInterpolate)(clock((0, vue_exports.unref)(data).processSince))}</span><span${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(failing) ? `${(0, vue_exports.unref)(failing)} ${(0, vue_exports.unref)(failing) === 1 ? "Job scheitert" : "Jobs scheitern"}` : "alle Jobs ok")}</span>`);
									} else return [
										(0, vue_exports.createVNode)("span", { class: "flex items-center gap-2" }, [(0, vue_exports.createVNode)("span", { class: ["size-2.5 rounded-full", (0, vue_exports.unref)(data).tick.state === "ok" ? "animate-pulse bg-ok-text" : "bg-danger-text"] }, null, 2), (0, vue_exports.createVNode)("b", { class: "text-[14px] text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).tick.state === "ok" ? "Takt läuft" : (0, vue_exports.unref)(data).tick.state === "late" ? "Takt läuft nicht" : "Noch kein Takt"), 1)]),
										(0, vue_exports.unref)(data).tick.source ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 0 }, "Quelle: " + (0, vue_exports.toDisplayString)(SOURCE[(0, vue_exports.unref)(data).tick.source]), 1)) : (0, vue_exports.createCommentVNode)("", true),
										(0, vue_exports.unref)(data).tick.at ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 1 }, [
											(0, vue_exports.createTextVNode)("letzter Takt "),
											(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)(secs((0, vue_exports.unref)(data).tick.at)), 1),
											(0, vue_exports.createTextVNode)(" (" + (0, vue_exports.toDisplayString)(ago((0, vue_exports.unref)(data).tick.at)) + ")", 1)
										])) : (0, vue_exports.createCommentVNode)("", true),
										(0, vue_exports.createVNode)("span", null, "Prozess seit " + (0, vue_exports.toDisplayString)(clock((0, vue_exports.unref)(data).processSince)), 1),
										(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(failing) ? `${(0, vue_exports.unref)(failing)} ${(0, vue_exports.unref)(failing) === 1 ? "Job scheitert" : "Jobs scheitern"}` : "alle Jobs ok"), 1)
									];
								}),
								_: 1
							}, _parent, _scopeId));
							if ((0, vue_exports.unref)(data).tick.state !== "ok") _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
								variant: "danger",
								"data-testid": "jobs-tick-late"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										if ((0, vue_exports.unref)(data).tick.at) _push(`<!--[--> Takt läuft nicht: Seit ${(0, server_renderer_exports.ssrInterpolate)(clock((0, vue_exports.unref)(data).tick.at))} (${(0, server_renderer_exports.ssrInterpolate)(ago((0, vue_exports.unref)(data).tick.at))}) kam kein Takt mehr, die Hintergrund-Jobs laufen nicht. <!--]-->`);
										else _push(`<!--[--> Noch kein Takt festgehalten. <!--]-->`);
										_push(` Auf dem Webhosting gibt ein Cronjob den Takt über <code${_scopeId}>/api/cron/tick</code> (jede Minute), sonst der Website-Prozess selbst. Cronjob und Prozess prüfen. `);
									} else return [
										(0, vue_exports.unref)(data).tick.at ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" Takt läuft nicht: Seit " + (0, vue_exports.toDisplayString)(clock((0, vue_exports.unref)(data).tick.at)) + " (" + (0, vue_exports.toDisplayString)(ago((0, vue_exports.unref)(data).tick.at)) + ") kam kein Takt mehr, die Hintergrund-Jobs laufen nicht. ", 1)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)(" Noch kein Takt festgehalten. ")], 64)),
										(0, vue_exports.createTextVNode)(" Auf dem Webhosting gibt ein Cronjob den Takt über "),
										(0, vue_exports.createVNode)("code", null, "/api/cron/tick"),
										(0, vue_exports.createTextVNode)(" (jede Minute), sonst der Website-Prozess selbst. Cronjob und Prozess prüfen. ")
									];
								}),
								_: 1
							}, _parent, _scopeId));
							else _push(`<!---->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "jobs-list" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`ALLE JOBS (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).jobs.length)})`);
															else return [(0, vue_exports.createTextVNode)("ALLE JOBS (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).jobs.length) + ")", 1)];
														}),
														_: 1
													}, _parent, _scopeId));
													_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>Zeile anklicken für Verlauf und Ergebnis</span>`);
												} else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ALLE JOBS (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).jobs.length) + ")", 1)]),
													_: 1
												}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Zeile anklicken für Verlauf und Ergebnis")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-left text-[13px]"${_scopeId}><thead${_scopeId}><tr class="font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase"${_scopeId}><th class="w-0 py-2.5 pr-1 pl-5 font-normal"${_scopeId}></th><th class="px-3 py-2.5 font-normal"${_scopeId}> Job </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Takt </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Letzter Lauf </th><th class="px-3 py-2.5 text-right font-normal"${_scopeId}> Dauer </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Ergebnis </th><th class="px-3 py-2.5 font-normal max-[900px]:hidden"${_scopeId}> Verlauf </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Nächster </th><th class="px-5 py-2.5 font-normal"${_scopeId}></th></tr></thead><tbody${_scopeId}><!--[-->`);
										ssrRenderList((0, vue_exports.unref)(data).jobs, (j) => {
											_push(`<!--[--><tr class="${(0, server_renderer_exports.ssrRenderClass)([j.state === "err" ? "bg-danger-soft/40" : "", "cursor-pointer border-t border-line text-ink-soft hover:bg-surface-300"])}"${(0, server_renderer_exports.ssrRenderAttr)("data-job", j.name)}${(0, server_renderer_exports.ssrRenderAttr)("data-state", j.state)}${(0, server_renderer_exports.ssrRenderAttr)("aria-expanded", (0, vue_exports.unref)(open) === j.name)} data-testid="job-row"${_scopeId}><td class="py-2.5 pr-1 pl-5"${_scopeId}><span class="${(0, server_renderer_exports.ssrRenderClass)([[DOT[j.state], j.running ? "animate-pulse" : ""], "block size-2.5 rounded-full"])}"${_scopeId}></span></td><td class="min-w-[220px] px-3 py-2.5"${_scopeId}><b class="font-mono text-[13px] text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.name)}</b><div class="text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.text)}</div></td><td class="px-3 py-2.5 whitespace-nowrap text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.schedule)}</td><td class="px-3 py-2.5 whitespace-nowrap" data-testid="job-last"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(clock(j.last?.at ?? j.lastRunAt))}</td><td class="px-3 py-2.5 text-right font-mono text-[12px] whitespace-nowrap"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.last ? (0, vue_exports.unref)(jobMs)(j.last.ms) : "–")}</td><td class="max-w-[260px] px-3 py-2.5" data-testid="job-result"${_scopeId}>`);
											if (j.running) {
												_push(`<span class="mr-1.5"${_scopeId}>`);
												_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { size: "s" }, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`läuft`);
														else return [(0, vue_exports.createTextVNode)("läuft")];
													}),
													_: 2
												}, _parent, _scopeId));
												_push(`</span>`);
											} else _push(`<!---->`);
											if (j.state === "err") {
												_push(`<!--[-->`);
												_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
													variant: "danger",
													size: "s"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(` Fehler `);
														else return [(0, vue_exports.createTextVNode)(" Fehler ")];
													}),
													_: 2
												}, _parent, _scopeId));
												_push(`<span class="ml-1.5 text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.fail?.since ? `seit ${clock(j.fail.since)}` : "")}${(0, server_renderer_exports.ssrInterpolate)(j.fail && j.fail.count > 1 ? ` · ${j.fail.count}×` : "")}</span><!--]-->`);
											} else if (j.state === "never") _push(`<span class="text-[12px] text-ink-dim"${_scopeId}>noch nie gelaufen</span>`);
											else _push(`<span class="text-[12px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.last?.manual ? "von Hand · " : "")}${(0, server_renderer_exports.ssrInterpolate)(j.last?.result || "ok")}</span>`);
											_push(`</td><td class="px-3 py-2.5 max-[900px]:hidden"${_scopeId}>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(JobBars_default, { bars: j.bars }, null, _parent, _scopeId));
											_push(`</td><td class="px-3 py-2.5 whitespace-nowrap text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).tick.state === "late" ? "–" : clock(j.next.at))}`);
											if (j.next.backoff) _push(`<span class="text-[12px] text-ink-dim"${_scopeId}> (Wartezeit)</span>`);
											else _push(`<!---->`);
											_push(`</td><td class="px-5 py-2.5 text-right"${_scopeId}>`);
											_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
												size: "s",
												disabled: (0, vue_exports.unref)(busy).includes(j.name),
												"data-testid": "job-run",
												onClick: ($event) => runNow(j.name)
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(busy).includes(j.name) ? "Läuft …" : "Jetzt ausführen")}`);
													else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy).includes(j.name) ? "Läuft …" : "Jetzt ausführen"), 1)];
												}),
												_: 2
											}, _parent, _scopeId));
											_push(`</td></tr>`);
											if ((0, vue_exports.unref)(open) === j.name) {
												_push(`<tr class="border-t border-line bg-surface-200" data-testid="job-detail"${_scopeId}><td colspan="9" class="px-5 py-4"${_scopeId}><div class="grid gap-5 min-[1000px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"${_scopeId}><div class="flex min-w-0 flex-col gap-2.5"${_scopeId}>`);
												_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`LETZTE ${(0, server_renderer_exports.ssrInterpolate)(j.bars.length)} LÄUFE (HÖHE = DAUER)`);
														else return [(0, vue_exports.createTextVNode)("LETZTE " + (0, vue_exports.toDisplayString)(j.bars.length) + " LÄUFE (HÖHE = DAUER)", 1)];
													}),
													_: 2
												}, _parent, _scopeId));
												_push((0, server_renderer_exports.ssrRenderComponent)(JobBars_default, {
													bars: j.bars,
													size: "m"
												}, null, _parent, _scopeId));
												if (j.state === "err" && j.lastError) {
													_push(`<!--[-->`);
													_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`LETZTER FEHLER · ${(0, server_renderer_exports.ssrInterpolate)(j.lastRunAt ? secs(j.lastRunAt) : "")}`);
															else return [(0, vue_exports.createTextVNode)("LETZTER FEHLER · " + (0, vue_exports.toDisplayString)(j.lastRunAt ? secs(j.lastRunAt) : ""), 1)];
														}),
														_: 2
													}, _parent, _scopeId));
													_push(`<pre class="m-0 max-h-48 overflow-auto rounded-md border border-line bg-bg p-3 font-mono text-[12px] whitespace-pre-wrap text-danger-text" data-testid="job-error"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.lastError)}</pre><!--]-->`);
												} else {
													_push(`<!--[-->`);
													_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`ERGEBNIS DES LETZTEN LAUFS`);
															else return [(0, vue_exports.createTextVNode)("ERGEBNIS DES LETZTEN LAUFS")];
														}),
														_: 2
													}, _parent, _scopeId));
													_push(`<p class="m-0 text-[13px] text-ink-soft"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.last ? `${j.last.result || "ok (ohne Rückmeldung)"} · ${secs(j.last.at)}${j.last.manual ? " · von Hand" : ""}` : "Noch kein Lauf im Protokoll (es hält 7 Tage).")}</p><!--]-->`);
												}
												_push(`</div><dl class="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]"${_scopeId}><dt class="text-ink-muted"${_scopeId}> Takt </dt><dd class="m-0 text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.schedule)}${(0, server_renderer_exports.ssrInterpolate)(j.daily ? " (Berliner Zeit; intern UTC)" : "")}</dd><dt class="text-ink-muted"${_scopeId}> Zuletzt ok </dt><dd class="m-0 text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(clock(j.lastOkAt))}</dd><dt class="text-ink-muted"${_scopeId}> Sperre </dt><dd class="m-0 text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.running ? "gesetzt, der Job läuft gerade" : "frei")} <span class="text-ink-dim"${_scopeId}>(hält höchstens ${(0, server_renderer_exports.ssrInterpolate)(span(j.leaseMs))})</span></dd><dt class="text-ink-muted"${_scopeId}> Gilt als hängend </dt><dd class="m-0 text-ink"${_scopeId}> nach ${(0, server_renderer_exports.ssrInterpolate)(span(j.staleAfterMs))} ohne Erfolg → /api/health „degraded“ </dd><dt class="text-ink-muted"${_scopeId}> Ø Dauer 24 h </dt><dd class="m-0 text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(jobMs)(j.stats.avgMs))}</dd><dt class="text-ink-muted"${_scopeId}> Läufe 24 h </dt><dd class="m-0 text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(j.stats.runs.toLocaleString("de-DE"))} · ${(0, server_renderer_exports.ssrInterpolate)(j.stats.errors)} Fehler </dd></dl></div></td></tr>`);
											} else _push(`<!---->`);
											_push(`<!--]-->`);
										});
										_push(`<!--]--></tbody></table></div>`);
									} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ALLE JOBS (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).jobs.length) + ")", 1)]),
											_: 1
										}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Zeile anklicken für Verlauf und Ergebnis")]),
										_: 1
									}), (0, vue_exports.createVNode)("div", { class: "overflow-x-auto" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", { class: "font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase" }, [
										(0, vue_exports.createVNode)("th", { class: "w-0 py-2.5 pr-1 pl-5 font-normal" }),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Job "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Takt "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Letzter Lauf "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 text-right font-normal" }, " Dauer "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Ergebnis "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal max-[900px]:hidden" }, " Verlauf "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Nächster "),
										(0, vue_exports.createVNode)("th", { class: "px-5 py-2.5 font-normal" })
									])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).jobs, (j) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: j.name }, [(0, vue_exports.createVNode)("tr", {
											class: ["cursor-pointer border-t border-line text-ink-soft hover:bg-surface-300", j.state === "err" ? "bg-danger-soft/40" : ""],
											"data-job": j.name,
											"data-state": j.state,
											"aria-expanded": (0, vue_exports.unref)(open) === j.name,
											"data-testid": "job-row",
											onClick: ($event) => toggle(j.name)
										}, [
											(0, vue_exports.createVNode)("td", { class: "py-2.5 pr-1 pl-5" }, [(0, vue_exports.createVNode)("span", { class: ["block size-2.5 rounded-full", [DOT[j.state], j.running ? "animate-pulse" : ""]] }, null, 2)]),
											(0, vue_exports.createVNode)("td", { class: "min-w-[220px] px-3 py-2.5" }, [(0, vue_exports.createVNode)("b", { class: "font-mono text-[13px] text-ink" }, (0, vue_exports.toDisplayString)(j.name), 1), (0, vue_exports.createVNode)("div", { class: "text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)(j.text), 1)]),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 whitespace-nowrap text-ink-muted" }, (0, vue_exports.toDisplayString)(j.schedule), 1),
											(0, vue_exports.createVNode)("td", {
												class: "px-3 py-2.5 whitespace-nowrap",
												"data-testid": "job-last"
											}, (0, vue_exports.toDisplayString)(clock(j.last?.at ?? j.lastRunAt)), 1),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 text-right font-mono text-[12px] whitespace-nowrap" }, (0, vue_exports.toDisplayString)(j.last ? (0, vue_exports.unref)(jobMs)(j.last.ms) : "–"), 1),
											(0, vue_exports.createVNode)("td", {
												class: "max-w-[260px] px-3 py-2.5",
												"data-testid": "job-result"
											}, [j.running ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 0,
												class: "mr-1.5"
											}, [(0, vue_exports.createVNode)(Chip_default, { size: "s" }, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("läuft")]),
												_: 1
											})])) : (0, vue_exports.createCommentVNode)("", true), j.state === "err" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createVNode)(Chip_default, {
												variant: "danger",
												size: "s"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Fehler ")]),
												_: 1
											}), (0, vue_exports.createVNode)("span", { class: "ml-1.5 text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)(j.fail?.since ? `seit ${clock(j.fail.since)}` : "") + (0, vue_exports.toDisplayString)(j.fail && j.fail.count > 1 ? ` · ${j.fail.count}×` : ""), 1)], 64)) : j.state === "never" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 2,
												class: "text-[12px] text-ink-dim"
											}, "noch nie gelaufen")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 3,
												class: "text-[12px] text-ink-muted"
											}, (0, vue_exports.toDisplayString)(j.last?.manual ? "von Hand · " : "") + (0, vue_exports.toDisplayString)(j.last?.result || "ok"), 1))]),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 max-[900px]:hidden" }, [(0, vue_exports.createVNode)(JobBars_default, { bars: j.bars }, null, 8, ["bars"])]),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 whitespace-nowrap text-ink-muted" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).tick.state === "late" ? "–" : clock(j.next.at)), 1), j.next.backoff ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 0,
												class: "text-[12px] text-ink-dim"
											}, " (Wartezeit)")) : (0, vue_exports.createCommentVNode)("", true)]),
											(0, vue_exports.createVNode)("td", { class: "px-5 py-2.5 text-right" }, [(0, vue_exports.createVNode)(Button_default, {
												size: "s",
												disabled: (0, vue_exports.unref)(busy).includes(j.name),
												"data-testid": "job-run",
												onClick: (0, vue_exports.withModifiers)(($event) => runNow(j.name), ["stop"])
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy).includes(j.name) ? "Läuft …" : "Jetzt ausführen"), 1)]),
												_: 2
											}, 1032, ["disabled", "onClick"])])
										], 10, [
											"data-job",
											"data-state",
											"aria-expanded",
											"onClick"
										]), (0, vue_exports.unref)(open) === j.name ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
											key: 0,
											class: "border-t border-line bg-surface-200",
											"data-testid": "job-detail"
										}, [(0, vue_exports.createVNode)("td", {
											colspan: "9",
											class: "px-5 py-4"
										}, [(0, vue_exports.createVNode)("div", { class: "grid gap-5 min-[1000px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]" }, [(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-2.5" }, [
											(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("LETZTE " + (0, vue_exports.toDisplayString)(j.bars.length) + " LÄUFE (HÖHE = DAUER)", 1)]),
												_: 2
											}, 1024),
											(0, vue_exports.createVNode)(JobBars_default, {
												bars: j.bars,
												size: "m"
											}, null, 8, ["bars"]),
											j.state === "err" && j.lastError ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("LETZTER FEHLER · " + (0, vue_exports.toDisplayString)(j.lastRunAt ? secs(j.lastRunAt) : ""), 1)]),
												_: 2
											}, 1024), (0, vue_exports.createVNode)("pre", {
												class: "m-0 max-h-48 overflow-auto rounded-md border border-line bg-bg p-3 font-mono text-[12px] whitespace-pre-wrap text-danger-text",
												"data-testid": "job-error"
											}, (0, vue_exports.toDisplayString)(j.lastError), 1)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ERGEBNIS DES LETZTEN LAUFS")]),
												_: 1
											}), (0, vue_exports.createVNode)("p", { class: "m-0 text-[13px] text-ink-soft" }, (0, vue_exports.toDisplayString)(j.last ? `${j.last.result || "ok (ohne Rückmeldung)"} · ${secs(j.last.at)}${j.last.manual ? " · von Hand" : ""}` : "Noch kein Lauf im Protokoll (es hält 7 Tage)."), 1)], 64))
										]), (0, vue_exports.createVNode)("dl", { class: "m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]" }, [
											(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Takt "),
											(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)(j.schedule) + (0, vue_exports.toDisplayString)(j.daily ? " (Berliner Zeit; intern UTC)" : ""), 1),
											(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Zuletzt ok "),
											(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)(clock(j.lastOkAt)), 1),
											(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Sperre "),
											(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(j.running ? "gesetzt, der Job läuft gerade" : "frei") + " ", 1), (0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "(hält höchstens " + (0, vue_exports.toDisplayString)(span(j.leaseMs)) + ")", 1)]),
											(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Gilt als hängend "),
											(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, " nach " + (0, vue_exports.toDisplayString)(span(j.staleAfterMs)) + " ohne Erfolg → /api/health „degraded“ ", 1),
											(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Ø Dauer 24 h "),
											(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(jobMs)(j.stats.avgMs)), 1),
											(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Läufe 24 h "),
											(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)(j.stats.runs.toLocaleString("de-DE")) + " · " + (0, vue_exports.toDisplayString)(j.stats.errors) + " Fehler ", 1)
										])])])])) : (0, vue_exports.createCommentVNode)("", true)], 64);
									}), 128))])])])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`<p class="m-0 text-[12px] text-ink-dim"${_scopeId}> „Jetzt ausführen“ nimmt dieselbe Sperre wie der Takt: Läuft der Job gerade, wartet der Knopf bis zu 15 Sekunden. Bei Tagesjobs zählt ein Lauf von Hand nach dem Termin als Lauf des Tages. Das Protokoll hält 7 Tage. </p></div>`);
						} else _push(`<!---->`);
					} else return [(0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message), 1)) : (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-5"
					}, [
						(0, vue_exports.createVNode)(Card_default, {
							class: "flex flex-wrap items-center gap-x-7 gap-y-2 px-5 py-3.5 text-[13px] text-ink-muted",
							"data-testid": "jobs-tick",
							"data-state": (0, vue_exports.unref)(data).tick.state
						}, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)("span", { class: "flex items-center gap-2" }, [(0, vue_exports.createVNode)("span", { class: ["size-2.5 rounded-full", (0, vue_exports.unref)(data).tick.state === "ok" ? "animate-pulse bg-ok-text" : "bg-danger-text"] }, null, 2), (0, vue_exports.createVNode)("b", { class: "text-[14px] text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).tick.state === "ok" ? "Takt läuft" : (0, vue_exports.unref)(data).tick.state === "late" ? "Takt läuft nicht" : "Noch kein Takt"), 1)]),
								(0, vue_exports.unref)(data).tick.source ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 0 }, "Quelle: " + (0, vue_exports.toDisplayString)(SOURCE[(0, vue_exports.unref)(data).tick.source]), 1)) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.unref)(data).tick.at ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 1 }, [
									(0, vue_exports.createTextVNode)("letzter Takt "),
									(0, vue_exports.createVNode)("b", { class: "text-ink" }, (0, vue_exports.toDisplayString)(secs((0, vue_exports.unref)(data).tick.at)), 1),
									(0, vue_exports.createTextVNode)(" (" + (0, vue_exports.toDisplayString)(ago((0, vue_exports.unref)(data).tick.at)) + ")", 1)
								])) : (0, vue_exports.createCommentVNode)("", true),
								(0, vue_exports.createVNode)("span", null, "Prozess seit " + (0, vue_exports.toDisplayString)(clock((0, vue_exports.unref)(data).processSince)), 1),
								(0, vue_exports.createVNode)("span", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(failing) ? `${(0, vue_exports.unref)(failing)} ${(0, vue_exports.unref)(failing) === 1 ? "Job scheitert" : "Jobs scheitern"}` : "alle Jobs ok"), 1)
							]),
							_: 1
						}, 8, ["data-state"]),
						(0, vue_exports.unref)(data).tick.state !== "ok" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
							key: 0,
							variant: "danger",
							"data-testid": "jobs-tick-late"
						}, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.unref)(data).tick.at ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" Takt läuft nicht: Seit " + (0, vue_exports.toDisplayString)(clock((0, vue_exports.unref)(data).tick.at)) + " (" + (0, vue_exports.toDisplayString)(ago((0, vue_exports.unref)(data).tick.at)) + ") kam kein Takt mehr, die Hintergrund-Jobs laufen nicht. ", 1)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)(" Noch kein Takt festgehalten. ")], 64)),
								(0, vue_exports.createTextVNode)(" Auf dem Webhosting gibt ein Cronjob den Takt über "),
								(0, vue_exports.createVNode)("code", null, "/api/cron/tick"),
								(0, vue_exports.createTextVNode)(" (jede Minute), sonst der Website-Prozess selbst. Cronjob und Prozess prüfen. ")
							]),
							_: 1
						})) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)(Card_default, { "data-testid": "jobs-list" }, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ALLE JOBS (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).jobs.length) + ")", 1)]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "Zeile anklicken für Verlauf und Ergebnis")]),
								_: 1
							}), (0, vue_exports.createVNode)("div", { class: "overflow-x-auto" }, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", { class: "font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase" }, [
								(0, vue_exports.createVNode)("th", { class: "w-0 py-2.5 pr-1 pl-5 font-normal" }),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Job "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Takt "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Letzter Lauf "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 text-right font-normal" }, " Dauer "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Ergebnis "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal max-[900px]:hidden" }, " Verlauf "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Nächster "),
								(0, vue_exports.createVNode)("th", { class: "px-5 py-2.5 font-normal" })
							])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).jobs, (j) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: j.name }, [(0, vue_exports.createVNode)("tr", {
									class: ["cursor-pointer border-t border-line text-ink-soft hover:bg-surface-300", j.state === "err" ? "bg-danger-soft/40" : ""],
									"data-job": j.name,
									"data-state": j.state,
									"aria-expanded": (0, vue_exports.unref)(open) === j.name,
									"data-testid": "job-row",
									onClick: ($event) => toggle(j.name)
								}, [
									(0, vue_exports.createVNode)("td", { class: "py-2.5 pr-1 pl-5" }, [(0, vue_exports.createVNode)("span", { class: ["block size-2.5 rounded-full", [DOT[j.state], j.running ? "animate-pulse" : ""]] }, null, 2)]),
									(0, vue_exports.createVNode)("td", { class: "min-w-[220px] px-3 py-2.5" }, [(0, vue_exports.createVNode)("b", { class: "font-mono text-[13px] text-ink" }, (0, vue_exports.toDisplayString)(j.name), 1), (0, vue_exports.createVNode)("div", { class: "text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)(j.text), 1)]),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 whitespace-nowrap text-ink-muted" }, (0, vue_exports.toDisplayString)(j.schedule), 1),
									(0, vue_exports.createVNode)("td", {
										class: "px-3 py-2.5 whitespace-nowrap",
										"data-testid": "job-last"
									}, (0, vue_exports.toDisplayString)(clock(j.last?.at ?? j.lastRunAt)), 1),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 text-right font-mono text-[12px] whitespace-nowrap" }, (0, vue_exports.toDisplayString)(j.last ? (0, vue_exports.unref)(jobMs)(j.last.ms) : "–"), 1),
									(0, vue_exports.createVNode)("td", {
										class: "max-w-[260px] px-3 py-2.5",
										"data-testid": "job-result"
									}, [j.running ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 0,
										class: "mr-1.5"
									}, [(0, vue_exports.createVNode)(Chip_default, { size: "s" }, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("läuft")]),
										_: 1
									})])) : (0, vue_exports.createCommentVNode)("", true), j.state === "err" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createVNode)(Chip_default, {
										variant: "danger",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Fehler ")]),
										_: 1
									}), (0, vue_exports.createVNode)("span", { class: "ml-1.5 text-[12px] text-ink-muted" }, (0, vue_exports.toDisplayString)(j.fail?.since ? `seit ${clock(j.fail.since)}` : "") + (0, vue_exports.toDisplayString)(j.fail && j.fail.count > 1 ? ` · ${j.fail.count}×` : ""), 1)], 64)) : j.state === "never" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 2,
										class: "text-[12px] text-ink-dim"
									}, "noch nie gelaufen")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 3,
										class: "text-[12px] text-ink-muted"
									}, (0, vue_exports.toDisplayString)(j.last?.manual ? "von Hand · " : "") + (0, vue_exports.toDisplayString)(j.last?.result || "ok"), 1))]),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 max-[900px]:hidden" }, [(0, vue_exports.createVNode)(JobBars_default, { bars: j.bars }, null, 8, ["bars"])]),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 whitespace-nowrap text-ink-muted" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).tick.state === "late" ? "–" : clock(j.next.at)), 1), j.next.backoff ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 0,
										class: "text-[12px] text-ink-dim"
									}, " (Wartezeit)")) : (0, vue_exports.createCommentVNode)("", true)]),
									(0, vue_exports.createVNode)("td", { class: "px-5 py-2.5 text-right" }, [(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										disabled: (0, vue_exports.unref)(busy).includes(j.name),
										"data-testid": "job-run",
										onClick: (0, vue_exports.withModifiers)(($event) => runNow(j.name), ["stop"])
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy).includes(j.name) ? "Läuft …" : "Jetzt ausführen"), 1)]),
										_: 2
									}, 1032, ["disabled", "onClick"])])
								], 10, [
									"data-job",
									"data-state",
									"aria-expanded",
									"onClick"
								]), (0, vue_exports.unref)(open) === j.name ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
									key: 0,
									class: "border-t border-line bg-surface-200",
									"data-testid": "job-detail"
								}, [(0, vue_exports.createVNode)("td", {
									colspan: "9",
									class: "px-5 py-4"
								}, [(0, vue_exports.createVNode)("div", { class: "grid gap-5 min-[1000px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]" }, [(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-2.5" }, [
									(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("LETZTE " + (0, vue_exports.toDisplayString)(j.bars.length) + " LÄUFE (HÖHE = DAUER)", 1)]),
										_: 2
									}, 1024),
									(0, vue_exports.createVNode)(JobBars_default, {
										bars: j.bars,
										size: "m"
									}, null, 8, ["bars"]),
									j.state === "err" && j.lastError ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("LETZTER FEHLER · " + (0, vue_exports.toDisplayString)(j.lastRunAt ? secs(j.lastRunAt) : ""), 1)]),
										_: 2
									}, 1024), (0, vue_exports.createVNode)("pre", {
										class: "m-0 max-h-48 overflow-auto rounded-md border border-line bg-bg p-3 font-mono text-[12px] whitespace-pre-wrap text-danger-text",
										"data-testid": "job-error"
									}, (0, vue_exports.toDisplayString)(j.lastError), 1)], 64)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("ERGEBNIS DES LETZTEN LAUFS")]),
										_: 1
									}), (0, vue_exports.createVNode)("p", { class: "m-0 text-[13px] text-ink-soft" }, (0, vue_exports.toDisplayString)(j.last ? `${j.last.result || "ok (ohne Rückmeldung)"} · ${secs(j.last.at)}${j.last.manual ? " · von Hand" : ""}` : "Noch kein Lauf im Protokoll (es hält 7 Tage)."), 1)], 64))
								]), (0, vue_exports.createVNode)("dl", { class: "m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]" }, [
									(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Takt "),
									(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)(j.schedule) + (0, vue_exports.toDisplayString)(j.daily ? " (Berliner Zeit; intern UTC)" : ""), 1),
									(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Zuletzt ok "),
									(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)(clock(j.lastOkAt)), 1),
									(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Sperre "),
									(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(j.running ? "gesetzt, der Job läuft gerade" : "frei") + " ", 1), (0, vue_exports.createVNode)("span", { class: "text-ink-dim" }, "(hält höchstens " + (0, vue_exports.toDisplayString)(span(j.leaseMs)) + ")", 1)]),
									(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Gilt als hängend "),
									(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, " nach " + (0, vue_exports.toDisplayString)(span(j.staleAfterMs)) + " ohne Erfolg → /api/health „degraded“ ", 1),
									(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Ø Dauer 24 h "),
									(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(jobMs)(j.stats.avgMs)), 1),
									(0, vue_exports.createVNode)("dt", { class: "text-ink-muted" }, " Läufe 24 h "),
									(0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, (0, vue_exports.toDisplayString)(j.stats.runs.toLocaleString("de-DE")) + " · " + (0, vue_exports.toDisplayString)(j.stats.errors) + " Fehler ", 1)
								])])])])) : (0, vue_exports.createCommentVNode)("", true)], 64);
							}), 128))])])])]),
							_: 2
						}, 1024),
						(0, vue_exports.createVNode)("p", { class: "m-0 text-[12px] text-ink-dim" }, " „Jetzt ausführen“ nimmt dieselbe Sperre wie der Takt: Läuft der Job gerade, wartet der Knopf bis zu 15 Sekunden. Bei Tagesjobs zählt ein Lauf von Hand nach dem Termin als Lauf des Tages. Das Protokoll hält 7 Tage. ")
					])) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/jobs.vue
var _sfc_setup = jobs_vue_vue_type_script_setup_true_lang_default.setup;
jobs_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/jobs.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var jobs_default = jobs_vue_vue_type_script_setup_true_lang_default;

export { jobs_default as default };
//# sourceMappingURL=jobs-RZYfv7I2.mjs.map

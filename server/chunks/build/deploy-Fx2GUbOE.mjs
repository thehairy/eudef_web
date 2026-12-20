import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-NO8QLTlM.mjs';
import { P as PortalPage_default } from './PortalPage-BZ_6bPDc.mjs';
import { v as vue_exports, u as useSeoMeta, a1 as DEPLOY_IN_FLIGHT, c as useToast, a as useRoute, K as useRouter, s as server_renderer_exports, B as Button_default, f as ssrRenderList, r as renderList, C as Chip_default, N as NuxtLink, a0 as deployDuration, $ as $fetch$1, a2 as deployWhen, a3 as ticketsReferenced, a4 as suggestTickets, a5 as deployPullTitle, a6 as deployPullBody } from '../virtual/entry.mjs';
import { u as useDevStatus } from './useNotifications-CSfZ-Y-9.mjs';
import { u as useFetch, L as Label_default, G as Glyph_default, a as useLazyFetch } from './Glyph-BlTatmFn.mjs';
import { N as Notice_default } from './Notice-ES9dLjRn.mjs';
import { C as Card_default, a as CardHead_default } from './Card-09W1wTL0.mjs';
import { F as Field_default } from './Field-BRM0NlkJ.mjs';
import { I as Input_default } from './Input-DgOifBhw.mjs';
import { a as apiError, b as fmtSlotTime, f as fmtWhen } from './format-D9GGgBv1.mjs';
import { B as BackupButton_default } from './BackupButton-C6zX-FZY.mjs';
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

// app/components/dev/DeployToken.vue?vue&type=script&setup=true&lang.ts
var DeployToken_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DeployToken",
	__ssrInlineRender: true,
	props: { source: {} },
	emits: ["changed"],
	setup(__props, { emit: __emit }) {
		const emit = __emit;
		const toast = useToast();
		const { data: info, refresh } = useLazyFetch("/api/dev/deploy/token", "$Iz4VagLS3I");
		const editing = (0, vue_exports.ref)(false);
		const token = (0, vue_exports.ref)("");
		const saving = (0, vue_exports.ref)(false);
		async function save() {
			saving.value = true;
			try {
				const res = await $fetch$1("/api/dev/deploy/token", {
					method: "PUT",
					body: { token: token.value }
				});
				toast.add({
					title: `Token gespeichert (GitHub: ${res.login}).`,
					color: "success"
				});
				token.value = "";
				editing.value = false;
				await refresh();
				emit("changed");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				saving.value = false;
			}
		}
		async function remove() {
			try {
				await $fetch$1("/api/dev/deploy/token", { method: "DELETE" });
				toast.add({
					title: "Eigenes Token entfernt.",
					color: "success"
				});
				await refresh();
				emit("changed");
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			}
		}
		const SOURCE = {
			own: "Anlegen und Mergen laufen mit deinem Token.",
			deploy: "Ohne eigenes Token laufen Anlegen und Mergen mit dem Token vom Server (NUXT_DEPLOY_TOKEN).",
			portal: "Ohne eigenes Token laufen Anlegen und Mergen mit dem Portal-Token vom Server (NUXT_GITHUB_TOKEN), falls es Schreibrecht hat."
		};
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, (0, vue_exports.mergeProps)({ "data-testid": "deploy-token" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) {
									_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`DEIN GITHUB-TOKEN`);
											else return [(0, vue_exports.createTextVNode)("DEIN GITHUB-TOKEN")];
										}),
										_: 1
									}, _parent, _scopeId));
									if ((0, vue_exports.unref)(info)?.set && !(0, vue_exports.unref)(info).broken) {
										_push(`<span class="flex items-center gap-2 text-[13px] text-ink-muted" data-testid="deploy-token-state"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
											size: "s",
											variant: "ok"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`Hinterlegt`);
												else return [(0, vue_exports.createTextVNode)("Hinterlegt")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(` GitHub: <b class="font-mono text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).login ?? "?")}</b> · seit ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(info).savedAt))}</span>`);
									} else _push(`<span class="text-[13px] text-ink-muted" data-testid="deploy-token-state"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info)?.broken ? "Gespeichert, aber nicht mehr lesbar (Server-Schlüssel geändert). Bitte neu hinterlegen." : "Keins hinterlegt")}</span>`);
									_push(`<span class="flex-1"${_scopeId}></span><div class="flex gap-2"${_scopeId}>`);
									if (!(0, vue_exports.unref)(editing)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										disabled: (0, vue_exports.unref)(info) && !(0, vue_exports.unref)(info).canStore,
										"data-testid": "deploy-token-edit",
										onClick: ($event) => editing.value = true
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info)?.set ? "Ersetzen" : "Token hinterlegen")}`);
											else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(info)?.set ? "Ersetzen" : "Token hinterlegen"), 1)];
										}),
										_: 1
									}, _parent, _scopeId));
									else _push(`<!---->`);
									if ((0, vue_exports.unref)(info)?.set && !(0, vue_exports.unref)(editing)) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
										size: "s",
										variant: "ghost",
										"data-testid": "deploy-token-delete",
										onClick: remove
									}, {
										default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
											if (_push) _push(` Entfernen `);
											else return [(0, vue_exports.createTextVNode)(" Entfernen ")];
										}),
										_: 1
									}, _parent, _scopeId));
									else _push(`<!---->`);
									_push(`</div>`);
								} else return [
									(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("DEIN GITHUB-TOKEN")]),
										_: 1
									}),
									(0, vue_exports.unref)(info)?.set && !(0, vue_exports.unref)(info).broken ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 0,
										class: "flex items-center gap-2 text-[13px] text-ink-muted",
										"data-testid": "deploy-token-state"
									}, [
										(0, vue_exports.createVNode)(Chip_default, {
											size: "s",
											variant: "ok"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("Hinterlegt")]),
											_: 1
										}),
										(0, vue_exports.createTextVNode)(" GitHub: "),
										(0, vue_exports.createVNode)("b", { class: "font-mono text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).login ?? "?"), 1),
										(0, vue_exports.createTextVNode)(" · seit " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(info).savedAt)), 1)
									])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 1,
										class: "text-[13px] text-ink-muted",
										"data-testid": "deploy-token-state"
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info)?.broken ? "Gespeichert, aber nicht mehr lesbar (Server-Schlüssel geändert). Bitte neu hinterlegen." : "Keins hinterlegt"), 1)),
									(0, vue_exports.createVNode)("span", { class: "flex-1" }),
									(0, vue_exports.createVNode)("div", { class: "flex gap-2" }, [!(0, vue_exports.unref)(editing) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 0,
										size: "s",
										disabled: (0, vue_exports.unref)(info) && !(0, vue_exports.unref)(info).canStore,
										"data-testid": "deploy-token-edit",
										onClick: ($event) => editing.value = true
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(info)?.set ? "Ersetzen" : "Token hinterlegen"), 1)]),
										_: 1
									}, 8, ["disabled", "onClick"])) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.unref)(info)?.set && !(0, vue_exports.unref)(editing) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 1,
										size: "s",
										variant: "ghost",
										"data-testid": "deploy-token-delete",
										onClick: remove
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Entfernen ")]),
										_: 1
									})) : (0, vue_exports.createCommentVNode)("", true)])
								];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<div class="flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-muted"${_scopeId}><p class="m-0"${_scopeId}> Jeder Superuser nutzt sein eigenes Token; es gilt nur für dich, wird verschlüsselt gespeichert und nie wieder angezeigt. ${(0, server_renderer_exports.ssrInterpolate)(__props.source ? SOURCE[__props.source] : "Ohne Token geht Anlegen und Mergen nur auf GitHub.")}</p>`);
						if ((0, vue_exports.unref)(info) && !(0, vue_exports.unref)(info).canStore) _push(`<p class="m-0 text-danger-text"${_scopeId}> Auf dem Server fehlt NUXT_SECRET_KEY, deshalb lässt sich kein Token speichern. </p>`);
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(editing)) {
							_push(`<div class="flex flex-col gap-3 rounded-md border border-line bg-surface-200 p-4" data-testid="deploy-token-form"${_scopeId}><ol class="m-0 flex flex-col gap-1 pl-5"${_scopeId}><li${_scopeId}> Auf GitHub ein <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener" class="text-accent-text"${_scopeId}>fine-grained Token anlegen `);
							_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "external" }, null, _parent, _scopeId));
							_push(`</a>, nur für dieses Repo, mit Ablaufdatum. </li><li${_scopeId}>Rechte: „Pull requests: Read and write“ (Deploy-PR anlegen) und „Contents: Read and write“ (mergen).</li><li${_scopeId}>Hier einfügen. Das Portal fragt GitHub, wem es gehört, und speichert es erst dann.</li></ol><div class="flex flex-wrap items-end gap-3"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, {
								label: "Token",
								size: "s",
								class: "min-w-72 flex-1"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
										modelValue: (0, vue_exports.unref)(token),
										"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(token) ? token.value = $event : null,
										type: "password",
										size: "s",
										autocomplete: "off",
										placeholder: "github_pat_…",
										"data-testid": "deploy-token-input",
										onKeydown: save
									}, null, _parent, _scopeId));
									else return [(0, vue_exports.createVNode)(Input_default, {
										modelValue: (0, vue_exports.unref)(token),
										"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(token) ? token.value = $event : null,
										type: "password",
										size: "s",
										autocomplete: "off",
										placeholder: "github_pat_…",
										"data-testid": "deploy-token-input",
										onKeydown: (0, vue_exports.withKeys)(save, ["enter"])
									}, null, 8, ["modelValue", "onUpdate:modelValue"])];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								variant: "primary",
								disabled: (0, vue_exports.unref)(saving) || (0, vue_exports.unref)(token).trim().length < 20,
								"data-testid": "deploy-token-save",
								onClick: save
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Prüfen und speichern `);
									else return [(0, vue_exports.createTextVNode)(" Prüfen und speichern ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
								size: "s",
								variant: "ghost",
								onClick: ($event) => {
									editing.value = false;
									token.value = "";
								}
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` Abbrechen `);
									else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div></div>`);
						} else _push(`<!---->`);
						_push(`</div>`);
					} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
						default: (0, vue_exports.withCtx)(() => [
							(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("DEIN GITHUB-TOKEN")]),
								_: 1
							}),
							(0, vue_exports.unref)(info)?.set && !(0, vue_exports.unref)(info).broken ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 0,
								class: "flex items-center gap-2 text-[13px] text-ink-muted",
								"data-testid": "deploy-token-state"
							}, [
								(0, vue_exports.createVNode)(Chip_default, {
									size: "s",
									variant: "ok"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("Hinterlegt")]),
									_: 1
								}),
								(0, vue_exports.createTextVNode)(" GitHub: "),
								(0, vue_exports.createVNode)("b", { class: "font-mono text-ink" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).login ?? "?"), 1),
								(0, vue_exports.createTextVNode)(" · seit " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(info).savedAt)), 1)
							])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
								key: 1,
								class: "text-[13px] text-ink-muted",
								"data-testid": "deploy-token-state"
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info)?.broken ? "Gespeichert, aber nicht mehr lesbar (Server-Schlüssel geändert). Bitte neu hinterlegen." : "Keins hinterlegt"), 1)),
							(0, vue_exports.createVNode)("span", { class: "flex-1" }),
							(0, vue_exports.createVNode)("div", { class: "flex gap-2" }, [!(0, vue_exports.unref)(editing) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
								key: 0,
								size: "s",
								disabled: (0, vue_exports.unref)(info) && !(0, vue_exports.unref)(info).canStore,
								"data-testid": "deploy-token-edit",
								onClick: ($event) => editing.value = true
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(info)?.set ? "Ersetzen" : "Token hinterlegen"), 1)]),
								_: 1
							}, 8, ["disabled", "onClick"])) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.unref)(info)?.set && !(0, vue_exports.unref)(editing) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
								key: 1,
								size: "s",
								variant: "ghost",
								"data-testid": "deploy-token-delete",
								onClick: remove
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Entfernen ")]),
								_: 1
							})) : (0, vue_exports.createCommentVNode)("", true)])
						]),
						_: 1
					}), (0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 px-5 py-4 text-[13px] text-ink-muted" }, [
						(0, vue_exports.createVNode)("p", { class: "m-0" }, " Jeder Superuser nutzt sein eigenes Token; es gilt nur für dich, wird verschlüsselt gespeichert und nie wieder angezeigt. " + (0, vue_exports.toDisplayString)(__props.source ? SOURCE[__props.source] : "Ohne Token geht Anlegen und Mergen nur auf GitHub."), 1),
						(0, vue_exports.unref)(info) && !(0, vue_exports.unref)(info).canStore ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 0,
							class: "m-0 text-danger-text"
						}, " Auf dem Server fehlt NUXT_SECRET_KEY, deshalb lässt sich kein Token speichern. ")) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.unref)(editing) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
							key: 1,
							class: "flex flex-col gap-3 rounded-md border border-line bg-surface-200 p-4",
							"data-testid": "deploy-token-form"
						}, [(0, vue_exports.createVNode)("ol", { class: "m-0 flex flex-col gap-1 pl-5" }, [
							(0, vue_exports.createVNode)("li", null, [
								(0, vue_exports.createTextVNode)(" Auf GitHub ein "),
								(0, vue_exports.createVNode)("a", {
									href: "https://github.com/settings/personal-access-tokens/new",
									target: "_blank",
									rel: "noopener",
									class: "text-accent-text"
								}, [(0, vue_exports.createTextVNode)("fine-grained Token anlegen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })]),
								(0, vue_exports.createTextVNode)(", nur für dieses Repo, mit Ablaufdatum. ")
							]),
							(0, vue_exports.createVNode)("li", null, "Rechte: „Pull requests: Read and write“ (Deploy-PR anlegen) und „Contents: Read and write“ (mergen)."),
							(0, vue_exports.createVNode)("li", null, "Hier einfügen. Das Portal fragt GitHub, wem es gehört, und speichert es erst dann.")
						]), (0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-end gap-3" }, [
							(0, vue_exports.createVNode)(Field_default, {
								label: "Token",
								size: "s",
								class: "min-w-72 flex-1"
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Input_default, {
									modelValue: (0, vue_exports.unref)(token),
									"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(token) ? token.value = $event : null,
									type: "password",
									size: "s",
									autocomplete: "off",
									placeholder: "github_pat_…",
									"data-testid": "deploy-token-input",
									onKeydown: (0, vue_exports.withKeys)(save, ["enter"])
								}, null, 8, ["modelValue", "onUpdate:modelValue"])]),
								_: 1
							}),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "primary",
								disabled: (0, vue_exports.unref)(saving) || (0, vue_exports.unref)(token).trim().length < 20,
								"data-testid": "deploy-token-save",
								onClick: save
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Prüfen und speichern ")]),
								_: 1
							}, 8, ["disabled"]),
							(0, vue_exports.createVNode)(Button_default, {
								size: "s",
								variant: "ghost",
								onClick: ($event) => {
									editing.value = false;
									token.value = "";
								}
							}, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Abbrechen ")]),
								_: 1
							}, 8, ["onClick"])
						])])) : (0, vue_exports.createCommentVNode)("", true)
					])];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/components/dev/DeployToken.vue
var _sfc_setup$3 = DeployToken_vue_vue_type_script_setup_true_lang_default.setup;
DeployToken_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DeployToken.vue");
	return _sfc_setup$3 ? _sfc_setup$3(props, ctx) : void 0;
};
var DeployToken_default = Object.assign(DeployToken_vue_vue_type_script_setup_true_lang_default, { __name: "DevDeployToken" });
// app/components/dev/DeployPull.vue?vue&type=script&setup=true&lang.ts
var DeployPull_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DeployPull",
	__ssrInlineRender: true,
	props: {
		number: {},
		title: {},
		url: {},
		migrations: {}
	},
	setup(__props) {
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<li${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "grid grid-cols-[48px_minmax(0,1fr)] items-start gap-x-3 border-t border-line px-5 py-2.5 first:border-t-0" }, _attrs))}><a${(0, server_renderer_exports.ssrRenderAttr)("href", __props.url)} target="_blank" rel="noopener" class="font-mono text-[13px] leading-[1.55] font-medium text-accent-text no-underline hover:underline">#${(0, server_renderer_exports.ssrInterpolate)(__props.number)}</a><div class="min-w-0"><div class="text-[13.5px] leading-[1.4] font-semibold text-ink">${(0, server_renderer_exports.ssrInterpolate)(__props.title || "Titel noch nicht geladen")}</div>`);
			if (__props.migrations?.length || _ctx.$slots.default) {
				_push(`<div class="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-dim"><!--[-->`);
				ssrRenderList(__props.migrations, (m) => {
					_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
						key: m,
						variant: "pending",
						size: "s",
						"data-testid": "deploy-migration"
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` Migration ${(0, server_renderer_exports.ssrInterpolate)(m)}`);
							else return [(0, vue_exports.createTextVNode)(" Migration " + (0, vue_exports.toDisplayString)(m), 1)];
						}),
						_: 2
					}, _parent));
				});
				_push(`<!--]-->`);
				(0, server_renderer_exports.ssrRenderSlot)(_ctx.$slots, "default", {}, null, _push, _parent);
				_push(`</div>`);
			} else _push(`<!---->`);
			_push(`</div></li>`);
		};
	}
});
// app/components/dev/DeployPull.vue
var _sfc_setup$2 = DeployPull_vue_vue_type_script_setup_true_lang_default.setup;
DeployPull_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DeployPull.vue");
	return _sfc_setup$2 ? _sfc_setup$2(props, ctx) : void 0;
};
var DeployPull_default = Object.assign(DeployPull_vue_vue_type_script_setup_true_lang_default, { __name: "DevDeployPull" });
// app/components/dev/DeployDialog.vue?vue&type=script&setup=true&lang.ts
var CHECK = "mt-0.5 size-4 shrink-0 accent-[var(--accent)]";
var DeployDialog_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "DeployDialog",
	__ssrInlineRender: true,
	props: {
		mode: {},
		waiting: {},
		migrations: {},
		branches: {},
		open: {},
		presetTickets: {}
	},
	emits: ["close", "done"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const waitingNums = props.waiting.map((p) => p.number);
		const { data: allTickets } = useLazyFetch("/api/dev/deploy/tickets", {
			default: () => [],
			server: false,
			immediate: props.mode === "create"
		}, "$vC2-RaJUHh");
		const picks = (0, vue_exports.ref)([]);
		const nums = (list) => list.map((n) => `#${n}`).join(", ");
		const union = (a, b) => [.../* @__PURE__ */ new Set([...a, ...b])].sort((x, y) => x - y);
		let suggested = false;
		const presetMissing = (0, vue_exports.ref)(0);
		(0, vue_exports.watch)(allTickets, (list) => {
			if (suggested || !list.length) return;
			suggested = true;
			const refs = ticketsReferenced(props.waiting.map((p) => ({
				number: p.number,
				refs: p.refs ?? []
			})), list);
			const preset = new Set(props.presetTickets ?? []);
			presetMissing.value = [...preset].filter((id) => !list.some((t) => t.id === id)).length;
			const out = [];
			for (const t of list) {
				const linked = t.pulls.filter((n) => waitingNums.includes(n));
				const found = refs.get(t.id) ?? [];
				if (!linked.length && !found.length && !preset.has(t.id)) continue;
				let pulls = union(linked, found);
				if (!pulls.length && waitingNums.length === 1) pulls = [...waitingNums];
				const why = [
					found.length ? `erkannt in ${nums(found)}` : "",
					linked.length ? `verknüpft mit ${nums(linked)}` : "",
					preset.has(t.id) ? "aus „Nächster Deploy“" : ""
				].filter(Boolean).join(" · ");
				out.push({
					id: t.id,
					mode: "close",
					pulls,
					why
				});
			}
			picks.value = out;
		}, { immediate: true });
		const ticketOf = (id) => allTickets.value.find((t) => t.id === id);
		const others = (0, vue_exports.computed)(() => allTickets.value.filter((t) => !picks.value.some((p) => p.id === t.id)));
		function addTicket(v) {
			const id = Number(v);
			if (!id || picks.value.some((p) => p.id === id)) return;
			const linked = ticketOf(id)?.pulls.filter((n) => waitingNums.includes(n)) ?? [];
			picks.value = [...picks.value, {
				id,
				mode: "close",
				pulls: linked.length ? linked : waitingNums.length === 1 ? [...waitingNums] : [],
				why: ""
			}];
		}
		const suggestions = (0, vue_exports.computed)(() => suggestTickets(props.waiting, others.value).map((s) => ({
			...s,
			ticket: ticketOf(s.id)
		})));
		const ticketsOk = (0, vue_exports.computed)(() => picks.value.every((p) => p.mode === "work" || p.pulls.length > 0));
		const title = (0, vue_exports.ref)(deployPullTitle(props.waiting.map((p) => p.number)));
		const body = (0, vue_exports.computed)(() => deployPullBody(props.branches, props.waiting, picks.value.map((p) => ({
			key: ticketOf(p.id)?.key ?? "?",
			mode: p.mode
		}))));
		const forMembers = (0, vue_exports.computed)(() => props.waiting.filter((p) => p.changelog === "open"));
		const backup = (0, vue_exports.ref)(false);
		const notes = (0, vue_exports.ref)(forMembers.value.length > 0);
		const force = (0, vue_exports.ref)(false);
		const busy = (0, vue_exports.ref)(false);
		const failed = (0, vue_exports.computed)(() => props.mode === "merge" && props.open?.checks === "failed");
		const ready = (0, vue_exports.computed)(() => (!props.migrations.length || backup.value) && (!failed.value || force.value) && (props.mode === "merge" || !!title.value.trim() && ticketsOk.value));
		useToast();
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({ class: "fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4" }, _attrs))}><form class="flex w-[min(640px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5" role="dialog" aria-modal="true"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", __props.mode === "create" ? "Deploy-PR anlegen" : "Deploy-PR mergen")} data-testid="deploy-dialog"><div class="flex items-center justify-between gap-3"><h2 class="m-0 font-display text-[22px] font-bold uppercase">${(0, server_renderer_exports.ssrInterpolate)(__props.mode === "create" ? "Deploy-PR anlegen" : `Deploy-PR #${__props.open?.number} mergen`)}</h2>`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: "icon",
				variant: "ghost",
				"aria-label": "Schließen",
				disabled: (0, vue_exports.unref)(busy),
				onClick: ($event) => emit("close")
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` × `);
					else return [(0, vue_exports.createTextVNode)(" × ")];
				}),
				_: 1
			}, _parent));
			_push(`</div>`);
			if (__props.mode === "create") {
				_push(`<!--[-->`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Field_default, { label: "Titel" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
							modelValue: (0, vue_exports.unref)(title),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(title) ? title.value = $event : null,
							maxlength: "200",
							"data-testid": "deploy-title"
						}, null, _parent, _scopeId));
						else return [(0, vue_exports.createVNode)(Input_default, {
							modelValue: (0, vue_exports.unref)(title),
							"onUpdate:modelValue": ($event) => (0, vue_exports.isRef)(title) ? title.value = $event : null,
							maxlength: "200",
							"data-testid": "deploy-title"
						}, null, 8, ["modelValue", "onUpdate:modelValue"])];
					}),
					_: 1
				}, _parent));
				_push(`<div class="flex flex-col gap-1.5">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`BESCHREIBUNG (WIRD ERZEUGT)`);
						else return [(0, vue_exports.createTextVNode)("BESCHREIBUNG (WIRD ERZEUGT)")];
					}),
					_: 1
				}, _parent));
				_push(`<pre class="m-0 max-h-[260px] overflow-auto rounded-md border border-line bg-bg px-3 py-2.5 font-mono text-[12px] leading-[1.55] whitespace-pre-wrap text-ink-soft" data-testid="deploy-body">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(body))}</pre></div><!--]-->`);
			} else {
				_push(`<!--[--><p class="m-0 text-[14px] text-ink-soft"> Geht live, sobald der Workflow das Paket gebaut und Plesk es geholt hat (meist 3 bis 5 Minuten): </p><ul class="m-0 flex list-none flex-col gap-1 p-0 text-[13px] text-ink-soft"><!--[-->`);
				ssrRenderList(__props.waiting, (p) => {
					_push(`<li><span class="font-mono text-accent-text">#${(0, server_renderer_exports.ssrInterpolate)(p.number)}</span> ${(0, server_renderer_exports.ssrInterpolate)(p.title)}</li>`);
				});
				_push(`<!--]--></ul>`);
				if ((0, vue_exports.unref)(failed)) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "danger" }, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(` Checks sind rot: ${(0, server_renderer_exports.ssrInterpolate)(__props.open?.failedChecks.join(", ") || "siehe GitHub")}. `);
						else return [(0, vue_exports.createTextVNode)(" Checks sind rot: " + (0, vue_exports.toDisplayString)(__props.open?.failedChecks.join(", ") || "siehe GitHub") + ". ", 1)];
					}),
					_: 1
				}, _parent));
				else _push(`<!---->`);
				_push(`<!--]-->`);
			}
			_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "info" }, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`<b${_scopeId}>Merge-Methode ist fest „Merge-Commit“</b>, nie Squash (sonst laufen ${(0, server_renderer_exports.ssrInterpolate)(__props.branches.branch)} und ${(0, server_renderer_exports.ssrInterpolate)(__props.branches.liveBranch)} auseinander). Das Portal mergt nur über diesen Knopf, nicht automatisch. `);
					else return [(0, vue_exports.createVNode)("b", null, "Merge-Methode ist fest „Merge-Commit“"), (0, vue_exports.createTextVNode)(", nie Squash (sonst laufen " + (0, vue_exports.toDisplayString)(__props.branches.branch) + " und " + (0, vue_exports.toDisplayString)(__props.branches.liveBranch) + " auseinander). Das Portal mergt nur über diesen Knopf, nicht automatisch. ", 1)];
				}),
				_: 1
			}, _parent));
			if (__props.migrations.length) {
				_push(`<div class="flex flex-col gap-2.5 rounded-md border border-line bg-surface-200 p-3">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(BackupButton_default, {
					compact: "",
					onDone: ($event) => backup.value = true
				}, null, _parent));
				_push(`<label class="flex cursor-pointer items-start gap-2.5 text-[14px] text-ink"><input${(0, server_renderer_exports.ssrRenderDynamicModel)("checkbox", (0, vue_exports.unref)(backup), void 0)} type="checkbox" class="${(0, server_renderer_exports.ssrRenderClass)(CHECK)}" data-testid="deploy-backup"><span>Datenbank-Sicherung liegt vor: heruntergeladen oder in Plesk angelegt (Migration ${(0, server_renderer_exports.ssrInterpolate)(__props.migrations.join(", "))} läuft beim Start automatisch)</span></label></div>`);
			} else _push(`<!---->`);
			if (__props.mode === "create" && (0, vue_exports.unref)(forMembers).length) _push(`<label class="flex cursor-pointer items-start gap-2.5 text-[14px] text-ink"><input${(0, server_renderer_exports.ssrRenderDynamicModel)("checkbox", (0, vue_exports.unref)(notes), void 0)} type="checkbox" class="${(0, server_renderer_exports.ssrRenderClass)(CHECK)}" data-testid="deploy-notes"><span>Patchnotes „Für Mitglieder“ als Entwurf in der Redaktion vorbereiten (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(forMembers).map((p) => `#${p.number}`).join(", "))})</span></label>`);
			else _push(`<!---->`);
			if (__props.mode === "create") {
				_push(`<div class="flex flex-col gap-2" data-testid="deploy-tickets">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) _push(`TICKETS`);
						else return [(0, vue_exports.createTextVNode)("TICKETS")];
					}),
					_: 1
				}, _parent));
				_push(`<p class="m-0 text-[12.5px] text-ink-muted"><b class="text-ink-soft">Schließt</b>: wird „Umgesetzt“, sobald die gewählten PRs live sind (eine Nachricht an die Person). <b class="text-ink-soft">Bearbeitet</b>: bleibt offen, Neu oder Eingeplant wird „In Arbeit“. </p><!--[-->`);
				ssrRenderList((0, vue_exports.unref)(picks), (p) => {
					_push(`<div class="flex flex-col gap-1.5 rounded-md border border-line bg-bg px-3 py-2" data-testid="deploy-ticket"${(0, server_renderer_exports.ssrRenderAttr)("data-key", ticketOf(p.id)?.key)}><div class="flex items-center gap-2 text-[13px]"><b class="font-mono text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(ticketOf(p.id)?.key)}</b><span class="min-w-0 flex-1 truncate text-ink">${(0, server_renderer_exports.ssrInterpolate)(ticketOf(p.id)?.title)}</span><div class="flex shrink-0 overflow-hidden rounded-md border border-line-control" role="radiogroup"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${ticketOf(p.id)?.key}: was macht der Deploy?`)}><!--[-->`);
					ssrRenderList(["close", "work"], (m) => {
						_push(`<button type="button" role="radio"${(0, server_renderer_exports.ssrRenderAttr)("aria-checked", p.mode === m)} class="${(0, server_renderer_exports.ssrRenderClass)([p.mode === m ? "bg-accent text-on-accent" : "bg-bg text-ink-soft", "cursor-pointer border-0 px-2.5 py-1 text-[12px]"])}"${(0, server_renderer_exports.ssrRenderAttr)("data-testid", `deploy-ticket-mode-${m}`)}>${(0, server_renderer_exports.ssrInterpolate)(m === "close" ? "Schließt" : "Bearbeitet")}</button>`);
					});
					_push(`<!--]--></div>`);
					_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
						size: "icon",
						variant: "ghost",
						"aria-label": `${ticketOf(p.id)?.key} entfernen`,
						"data-testid": "deploy-ticket-remove",
						onClick: ($event) => picks.value = (0, vue_exports.unref)(picks).filter((x) => x.id !== p.id)
					}, {
						default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
							if (_push) _push(` × `);
							else return [(0, vue_exports.createTextVNode)(" × ")];
						}),
						_: 2
					}, _parent));
					_push(`</div><div class="flex flex-wrap items-center gap-1.5 text-[12px]"><span class="text-ink-muted">PRs:</span><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(waitingNums), (n) => {
						_push(`<button type="button" class="${(0, server_renderer_exports.ssrRenderClass)([p.pulls.includes(n) ? "border-accent bg-accent/15 text-accent-text" : "border-line-control bg-bg text-ink-dim", "cursor-pointer rounded-full border px-2 py-0.5 font-mono"])}"${(0, server_renderer_exports.ssrRenderAttr)("aria-pressed", p.pulls.includes(n))} data-testid="deploy-ticket-pull"${(0, server_renderer_exports.ssrRenderAttr)("data-number", n)}> #${(0, server_renderer_exports.ssrInterpolate)(n)}</button>`);
					});
					_push(`<!--]-->`);
					if (p.mode === "close" && !p.pulls.length) _push(`<span class="text-danger-text">Zum Schließen mindestens einen PR wählen</span>`);
					else _push(`<!---->`);
					if (p.why) _push(`<span class="ml-auto text-ink-dim" data-testid="deploy-ticket-why">${(0, server_renderer_exports.ssrInterpolate)(p.why)}</span>`);
					else _push(`<!---->`);
					_push(`</div></div>`);
				});
				_push(`<!--]-->`);
				if ((0, vue_exports.unref)(presetMissing)) _push(`<p class="m-0 text-[12.5px] text-ink-dim">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(presetMissing) === 1 ? "1 Ticket" : `${(0, vue_exports.unref)(presetMissing)} Tickets`)} aus „Nächster Deploy“ ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(presetMissing) === 1 ? "ist" : "sind")} nicht mehr offen. </p>`);
				else _push(`<!---->`);
				if ((0, vue_exports.unref)(suggestions).length) {
					_push(`<div class="flex flex-col gap-1 rounded-md border border-dashed border-line-strong px-3 py-2" data-testid="deploy-ticket-suggestions"><span class="text-[12px] text-ink-muted">Vorschläge (ähnliche Wörter im PR-Titel, nur per Haken übernehmen):</span><!--[-->`);
					ssrRenderList((0, vue_exports.unref)(suggestions), (s) => {
						_push(`<label class="flex cursor-pointer items-start gap-2 text-[13px]" data-testid="deploy-ticket-suggestion"${(0, server_renderer_exports.ssrRenderAttr)("data-key", s.ticket.key)}><input type="checkbox" class="${(0, server_renderer_exports.ssrRenderClass)(CHECK)}"${(0, server_renderer_exports.ssrRenderAttr)("aria-label", `${s.ticket.key} übernehmen`)}><span class="min-w-0 flex-1"><b class="font-mono text-accent-text">${(0, server_renderer_exports.ssrInterpolate)(s.ticket.key)}</b> ${(0, server_renderer_exports.ssrInterpolate)(s.ticket.title)} <span class="block text-[12px] text-ink-dim">Vorschlag: passt zu ${(0, server_renderer_exports.ssrInterpolate)(s.pulls.map((n) => `#${n}`).join(", "))}</span></span></label>`);
					});
					_push(`<!--]--></div>`);
				} else _push(`<!---->`);
				if ((0, vue_exports.unref)(others).length) _push((0, server_renderer_exports.ssrRenderComponent)(Input_default, {
					"model-value": "",
					as: "select",
					size: "s",
					"aria-label": "Ticket hinzufügen",
					"data-testid": "deploy-ticket-add",
					"onUpdate:modelValue": addTicket
				}, {
					default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
						if (_push) {
							_push(`<option value=""${_scopeId}> + Ticket hinzufügen … </option><!--[-->`);
							ssrRenderList((0, vue_exports.unref)(others), (t) => {
								_push(`<option${(0, server_renderer_exports.ssrRenderAttr)("value", t.id)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.key)} · ${(0, server_renderer_exports.ssrInterpolate)(t.title)}</option>`);
							});
							_push(`<!--]-->`);
						} else return [(0, vue_exports.createVNode)("option", { value: "" }, " + Ticket hinzufügen … "), ((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(others), (t) => {
							return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("option", {
								key: t.id,
								value: t.id
							}, (0, vue_exports.toDisplayString)(t.key) + " · " + (0, vue_exports.toDisplayString)(t.title), 9, ["value"]);
						}), 128))];
					}),
					_: 1
				}, _parent));
				else if (!(0, vue_exports.unref)(picks).length) _push(`<p class="m-0 text-[12.5px] text-ink-dim"> Keine offenen Tickets. </p>`);
				else _push(`<!---->`);
				_push(`</div>`);
			} else _push(`<!---->`);
			if ((0, vue_exports.unref)(failed)) _push(`<label class="flex cursor-pointer items-start gap-2.5 text-[14px] text-danger-text"><input${(0, server_renderer_exports.ssrRenderDynamicModel)("checkbox", (0, vue_exports.unref)(force), void 0)} type="checkbox" class="${(0, server_renderer_exports.ssrRenderClass)(CHECK)}" data-testid="deploy-force"><span>Trotz roter Checks mergen</span></label>`);
			else _push(`<!---->`);
			_push(`<div class="flex flex-wrap justify-end gap-2">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				disabled: (0, vue_exports.unref)(busy),
				onClick: ($event) => emit("close")
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(` Abbrechen `);
					else return [(0, vue_exports.createTextVNode)(" Abbrechen ")];
				}),
				_: 1
			}, _parent));
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				type: "submit",
				variant: "primary",
				disabled: !(0, vue_exports.unref)(ready) || (0, vue_exports.unref)(busy),
				"data-testid": "deploy-submit"
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(busy) ? "Einen Moment …" : __props.mode === "create" ? "PR auf GitHub anlegen" : "Mergen (Merge-Commit)")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy) ? "Einen Moment …" : __props.mode === "create" ? "PR auf GitHub anlegen" : "Mergen (Merge-Commit)"), 1)];
				}),
				_: 1
			}, _parent));
			_push(`</div></form></div>`);
		};
	}
});
// app/components/dev/DeployDialog.vue
var _sfc_setup$1 = DeployDialog_vue_vue_type_script_setup_true_lang_default.setup;
DeployDialog_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/DeployDialog.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var DeployDialog_default = Object.assign(DeployDialog_vue_vue_type_script_setup_true_lang_default, { __name: "DevDeployDialog" });
// app/pages/entwickler/deploy.vue?vue&type=script&setup=true&lang.ts
var deploy_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "deploy",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Deploy · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const { data, error, refresh } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/dev/deploy", "$M-5iivA1n7")), __temp = await __temp, __restore(), __temp);
		const { refresh: refreshStatus } = useDevStatus();
		const now = (0, vue_exports.ref)(Date.now());
		(0, vue_exports.computed)(() => !!data.value && (DEPLOY_IN_FLIGHT.includes(data.value.scene) || data.value.open?.checks === "running"));
		const toast = useToast();
		const refreshing = (0, vue_exports.ref)(false);
		async function refreshNow() {
			refreshing.value = true;
			try {
				data.value = await $fetch$1("/api/dev/deploy", { query: { refresh: "1" } });
				refreshStatus();
			} catch (e) {
				toast.add({
					title: apiError(e).message,
					color: "error"
				});
			} finally {
				refreshing.value = false;
			}
		}
		const dialog = (0, vue_exports.ref)(null);
		const route = useRoute();
		const router = useRouter();
		const presetTickets = (0, vue_exports.computed)(() => String(route.query.tickets ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0));
		function closeDialog() {
			dialog.value = null;
			if (route.query.tickets) {
				const { tickets: _t, ...rest } = route.query;
				router.replace({ query: rest });
			}
		}
		async function onDone(res) {
			closeDialog();
			if (res.merged) toast.add({
				title: "Gemergt. Der Workflow baut jetzt das Paket, Plesk holt es danach.",
				color: "success"
			});
			else if (res.number) {
				const extra = res.notes?.count ? ` Patchnotes-Entwurf mit ${res.notes.count} ${res.notes.count === 1 ? "Punkt" : "Punkten"} liegt in der Redaktion.` : "";
				const linked = (res.tickets ?? 0) - (res.ticketErrors?.length ?? 0);
				const tix = linked > 0 ? ` ${linked} ${linked === 1 ? "Ticket" : "Tickets"} verbunden.` : "";
				toast.add({
					title: `Deploy-PR #${res.number} angelegt.${extra}${tix}`,
					color: "success"
				});
				if (res.ticketErrors?.length) toast.add({
					title: `Tickets nicht verbunden: ${res.ticketErrors.join("; ")}`,
					color: "error"
				});
			}
			await refresh();
			refreshStatus();
		}
		const STEP = {
			ok: {
				ring: "border-ok-text bg-ok-text/15 text-ok-text",
				line: "bg-ok-text/60"
			},
			run: {
				ring: "border-accent bg-surface-200 text-accent-text animate-pulse",
				line: "bg-line-strong"
			},
			err: {
				ring: "border-danger-text bg-danger-soft text-danger-text",
				line: "bg-line-strong"
			},
			idle: {
				ring: "border-line-strong bg-surface-200 text-ink-dim",
				line: "bg-line-strong"
			}
		};
		const CHIP = {
			clean: {
				variant: "ok",
				text: "Live"
			},
			waiting: {
				variant: "ok",
				text: "Live"
			},
			pr: {
				variant: "ok",
				text: "Live"
			},
			building: {
				variant: "pending",
				text: "Neuer Stand kommt"
			},
			pulling: {
				variant: "pending",
				text: "Neuer Stand kommt"
			},
			failed: {
				variant: "danger",
				text: "Deploy gescheitert"
			},
			stuck: {
				variant: "pending",
				text: "Veraltet"
			},
			unknown: {
				variant: "dim",
				text: "Stand unbekannt"
			}
		};
		const FLIGHT = {
			building: {
				variant: "pending",
				text: "Workflow baut",
				edge: "border-l-accent"
			},
			pulling: {
				variant: "pending",
				text: "Plesk holt",
				edge: "border-l-accent"
			},
			stuck: {
				variant: "pending",
				text: "Plesk hat nicht geholt",
				edge: "border-l-warn"
			},
			failed: {
				variant: "danger",
				text: "Workflow gescheitert",
				edge: "border-l-danger-text"
			}
		};
		const deployingCount = (0, vue_exports.computed)(() => data.value?.deploying.reduce((n, d) => n + (d.prs?.length ?? 0), 0) ?? 0);
		const deployingNumbers = (0, vue_exports.computed)(() => new Set(data.value?.deploying.map((d) => d.number) ?? []));
		const short = (sha) => sha ? sha.slice(0, 7) : "–";
		const when = (iso) => deployWhen(iso, new Date(now.value));
		const changelogTag = {
			open: "Für Mitglieder",
			taken: "Im Changelog",
			internal: "Intern"
		};
		const stuckMin = (0, vue_exports.computed)(() => data.value?.packageAt ? Math.floor((now.value - Date.parse(data.value.packageAt)) / 6e4) : 0);
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "Deploy" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted" data-testid="deploy-error"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
						else if ((0, vue_exports.unref)(data)) {
							_push(`<div class="flex flex-col gap-5"${_scopeId}>`);
							if ((0, vue_exports.unref)(data).stale) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) _push(` GitHub war gerade nicht erreichbar. Angezeigt wird der letzte bekannte Stand. `);
									else return [(0, vue_exports.createTextVNode)(" GitHub war gerade nicht erreichbar. Angezeigt wird der letzte bekannte Stand. ")];
								}),
								_: 1
							}, _parent, _scopeId));
							else _push(`<!---->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "deploy-pipeline" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`WEG INS LIVE-PORTAL`);
															else return [(0, vue_exports.createTextVNode)("WEG INS LIVE-PORTAL")];
														}),
														_: 1
													}, _parent, _scopeId));
													_push(`<div class="flex flex-wrap items-center gap-2"${_scopeId}>`);
													_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
														size: "s",
														disabled: (0, vue_exports.unref)(refreshing),
														"data-testid": "deploy-refresh",
														onClick: refreshNow
													}, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) {
																_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)((0, vue_exports.unref)(refreshing) ? "animate-spin" : "")}" aria-hidden="true"${_scopeId}>`);
																_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "refresh" }, null, _parent, _scopeId));
																_push(`</span> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).scene === "stuck" ? "Erneut prüfen" : "Aktualisieren")}`);
															} else return [(0, vue_exports.createVNode)("span", {
																class: (0, vue_exports.unref)(refreshing) ? "animate-spin" : "",
																"aria-hidden": "true"
															}, [(0, vue_exports.createVNode)(Glyph_default, { name: "refresh" })], 2), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).scene === "stuck" ? "Erneut prüfen" : "Aktualisieren"), 1)];
														}),
														_: 1
													}, _parent, _scopeId));
													if ((0, vue_exports.unref)(data).scene === "stuck") {
														_push(`<!--[-->`);
														if ((0, vue_exports.unref)(data).pleskUrl) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
															href: (0, vue_exports.unref)(data).pleskUrl,
															target: "_blank",
															rel: "noopener",
															size: "s",
															variant: "primary",
															"data-testid": "deploy-plesk"
														}, {
															default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
																if (_push) {
																	_push(` Plesk öffnen `);
																	_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "external" }, null, _parent, _scopeId));
																} else return [(0, vue_exports.createTextVNode)(" Plesk öffnen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })];
															}),
															_: 1
														}, _parent, _scopeId));
														else _push(`<!---->`);
														_push(`<!--]-->`);
													} else if ((0, vue_exports.unref)(data).scene === "failed" && (0, vue_exports.unref)(data).run) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
														href: (0, vue_exports.unref)(data).run.url,
														target: "_blank",
														rel: "noopener",
														size: "s",
														variant: "primary"
													}, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) {
																_push(` Workflow ansehen `);
																_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "external" }, null, _parent, _scopeId));
															} else return [(0, vue_exports.createTextVNode)(" Workflow ansehen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })];
														}),
														_: 1
													}, _parent, _scopeId));
													else if ((0, vue_exports.unref)(DEPLOY_IN_FLIGHT).includes((0, vue_exports.unref)(data).scene)) _push(`<span class="text-[12px] text-ink-muted"${_scopeId}>Läuft. Die Seite fragt jede Minute neu.</span>`);
													else if ((0, vue_exports.unref)(data).open) {
														_push(`<!--[-->`);
														_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
															href: (0, vue_exports.unref)(data).open.url,
															target: "_blank",
															rel: "noopener",
															size: "s",
															"data-testid": "deploy-open-link"
														}, {
															default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
																if (_push) {
																	_push(` PR #${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).open.number)} auf GitHub `);
																	_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "external" }, null, _parent, _scopeId));
																} else return [(0, vue_exports.createTextVNode)(" PR #" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).open.number) + " auf GitHub ", 1), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })];
															}),
															_: 1
														}, _parent, _scopeId));
														_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
															size: "s",
															variant: "primary",
															disabled: !(0, vue_exports.unref)(data).canWrite || (0, vue_exports.unref)(data).open.checks === "running" || (0, vue_exports.unref)(data).open.mergeable === false,
															title: !(0, vue_exports.unref)(data).canWrite ? "Braucht ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“)" : (0, vue_exports.unref)(data).open.checks === "running" ? "Die Checks laufen noch" : void 0,
															"data-testid": "deploy-merge",
															onClick: ($event) => dialog.value = "merge"
														}, {
															default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
																if (_push) _push(` Mergen (Merge-Commit) `);
																else return [(0, vue_exports.createTextVNode)(" Mergen (Merge-Commit) ")];
															}),
															_: 1
														}, _parent, _scopeId));
														_push(`<!--]-->`);
													} else if ((0, vue_exports.unref)(data).waiting?.length) _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
														size: "s",
														variant: "primary",
														disabled: !(0, vue_exports.unref)(data).canWrite,
														title: !(0, vue_exports.unref)(data).canWrite ? "Braucht ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“)" : void 0,
														"data-testid": "deploy-create",
														onClick: ($event) => dialog.value = "create"
													}, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(` Deploy-PR anlegen `);
															else return [(0, vue_exports.createTextVNode)(" Deploy-PR anlegen ")];
														}),
														_: 1
													}, _parent, _scopeId));
													else _push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
														size: "s",
														variant: "primary",
														disabled: ""
													}, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(` Nichts zu deployen `);
															else return [(0, vue_exports.createTextVNode)(" Nichts zu deployen ")];
														}),
														_: 1
													}, _parent, _scopeId));
													_push(`</div>`);
												} else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WEG INS LIVE-PORTAL")]),
													_: 1
												}), (0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [(0, vue_exports.createVNode)(Button_default, {
													size: "s",
													disabled: (0, vue_exports.unref)(refreshing),
													"data-testid": "deploy-refresh",
													onClick: refreshNow
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("span", {
														class: (0, vue_exports.unref)(refreshing) ? "animate-spin" : "",
														"aria-hidden": "true"
													}, [(0, vue_exports.createVNode)(Glyph_default, { name: "refresh" })], 2), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).scene === "stuck" ? "Erneut prüfen" : "Aktualisieren"), 1)]),
													_: 1
												}, 8, ["disabled"]), (0, vue_exports.unref)(data).scene === "stuck" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.unref)(data).pleskUrl ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
													key: 0,
													href: (0, vue_exports.unref)(data).pleskUrl,
													target: "_blank",
													rel: "noopener",
													size: "s",
													variant: "primary",
													"data-testid": "deploy-plesk"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Plesk öffnen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })]),
													_: 1
												}, 8, ["href"])) : (0, vue_exports.createCommentVNode)("", true)], 64)) : (0, vue_exports.unref)(data).scene === "failed" && (0, vue_exports.unref)(data).run ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
													key: 1,
													href: (0, vue_exports.unref)(data).run.url,
													target: "_blank",
													rel: "noopener",
													size: "s",
													variant: "primary"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Workflow ansehen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })]),
													_: 1
												}, 8, ["href"])) : (0, vue_exports.unref)(DEPLOY_IN_FLIGHT).includes((0, vue_exports.unref)(data).scene) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
													key: 2,
													class: "text-[12px] text-ink-muted"
												}, "Läuft. Die Seite fragt jede Minute neu.")) : (0, vue_exports.unref)(data).open ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 3 }, [(0, vue_exports.createVNode)(Button_default, {
													href: (0, vue_exports.unref)(data).open.url,
													target: "_blank",
													rel: "noopener",
													size: "s",
													"data-testid": "deploy-open-link"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" PR #" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).open.number) + " auf GitHub ", 1), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })]),
													_: 1
												}, 8, ["href"]), (0, vue_exports.createVNode)(Button_default, {
													size: "s",
													variant: "primary",
													disabled: !(0, vue_exports.unref)(data).canWrite || (0, vue_exports.unref)(data).open.checks === "running" || (0, vue_exports.unref)(data).open.mergeable === false,
													title: !(0, vue_exports.unref)(data).canWrite ? "Braucht ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“)" : (0, vue_exports.unref)(data).open.checks === "running" ? "Die Checks laufen noch" : void 0,
													"data-testid": "deploy-merge",
													onClick: ($event) => dialog.value = "merge"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Mergen (Merge-Commit) ")]),
													_: 1
												}, 8, [
													"disabled",
													"title",
													"onClick"
												])], 64)) : (0, vue_exports.unref)(data).waiting?.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
													key: 4,
													size: "s",
													variant: "primary",
													disabled: !(0, vue_exports.unref)(data).canWrite,
													title: !(0, vue_exports.unref)(data).canWrite ? "Braucht ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“)" : void 0,
													"data-testid": "deploy-create",
													onClick: ($event) => dialog.value = "create"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Deploy-PR anlegen ")]),
													_: 1
												}, 8, [
													"disabled",
													"title",
													"onClick"
												])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
													key: 5,
													size: "s",
													variant: "primary",
													disabled: ""
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nichts zu deployen ")]),
													_: 1
												}))])];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<ol class="m-0 grid list-none grid-cols-5 gap-0 px-5 pt-4.5 pb-5 max-[1000px]:grid-cols-1 max-[1000px]:gap-3"${_scopeId}><!--[-->`);
										ssrRenderList((0, vue_exports.unref)(data).steps, (s, i) => {
											_push(`<li class="flex min-w-0 flex-col gap-1.5 pr-3.5"${(0, server_renderer_exports.ssrRenderAttr)("data-state", s.state)} data-testid="deploy-step"${_scopeId}><div class="flex items-center gap-2"${_scopeId}><span class="${(0, server_renderer_exports.ssrRenderClass)([STEP[s.state].ring, "inline-flex size-6.5 shrink-0 items-center justify-center rounded-full border-[1.5px] font-mono text-[12px] font-medium"])}"${_scopeId}>`);
											if (s.state === "ok") _push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "check" }, null, _parent, _scopeId));
											else _push(`<!--[-->${(0, server_renderer_exports.ssrInterpolate)(s.state === "err" ? "!" : i + 1)}<!--]-->`);
											_push(`</span>`);
											if (i < (0, vue_exports.unref)(data).steps.length - 1) _push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([STEP[s.state].line, "h-0.5 flex-1 rounded-xs max-[1000px]:hidden"])}"${_scopeId}></span>`);
											else _push(`<!---->`);
											_push(`</div><span class="text-[14px] font-semibold text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(s.label)}</span><span class="text-[12px] leading-[1.45] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(s.text)}</span></li>`);
										});
										_push(`<!--]--></ol>`);
										if ((0, vue_exports.unref)(data).scene === "stuck") _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
											variant: "warn",
											class: "mx-5 mb-4.5",
											"data-testid": "deploy-stuck"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Der Workflow hat <code${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branches.packageBranch)}</code> um ${(0, server_renderer_exports.ssrInterpolate)(when((0, vue_exports.unref)(data).packageAt))} auf den Stand <b${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(short((0, vue_exports.unref)(data).heads.live))}</b> gesetzt, das Portal läuft aber seit ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(stuckMin))} Minuten noch mit <b${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).running.short)}</b>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).running.number ? ` (#${(0, vue_exports.unref)(data).running.number})` : "")}. Meist hat Plesk den Webhook verpasst: in Plesk unter Git <b${_scopeId}>„Jetzt Pull“</b>, dann <b${_scopeId}>„Jetzt bereitstellen“</b>. Das Portal merkt den neuen Stand beim nächsten Start von selbst. `);
												else return [
													(0, vue_exports.createTextVNode)(" Der Workflow hat "),
													(0, vue_exports.createVNode)("code", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.packageBranch), 1),
													(0, vue_exports.createTextVNode)(" um " + (0, vue_exports.toDisplayString)(when((0, vue_exports.unref)(data).packageAt)) + " auf den Stand ", 1),
													(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)(short((0, vue_exports.unref)(data).heads.live)), 1),
													(0, vue_exports.createTextVNode)(" gesetzt, das Portal läuft aber seit " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(stuckMin)) + " Minuten noch mit ", 1),
													(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.short), 1),
													(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.number ? ` (#${(0, vue_exports.unref)(data).running.number})` : "") + ". Meist hat Plesk den Webhook verpasst: in Plesk unter Git ", 1),
													(0, vue_exports.createVNode)("b", null, "„Jetzt Pull“"),
													(0, vue_exports.createTextVNode)(", dann "),
													(0, vue_exports.createVNode)("b", null, "„Jetzt bereitstellen“"),
													(0, vue_exports.createTextVNode)(". Das Portal merkt den neuen Stand beim nächsten Start von selbst. ")
												];
											}),
											_: 1
										}, _parent, _scopeId));
										else if ((0, vue_exports.unref)(data).scene === "failed") _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, {
											variant: "danger",
											class: "mx-5 mb-4.5"
										}, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Der Workflow „Deploy netcup Webhosting“ ist für ${(0, server_renderer_exports.ssrInterpolate)(short((0, vue_exports.unref)(data).heads.live))} fehlgeschlagen. Das Portal läuft weiter mit dem alten Stand. Auf GitHub den Lauf ansehen und neu starten. `);
												else return [(0, vue_exports.createTextVNode)(" Der Workflow „Deploy netcup Webhosting“ ist für " + (0, vue_exports.toDisplayString)(short((0, vue_exports.unref)(data).heads.live)) + " fehlgeschlagen. Das Portal läuft weiter mit dem alten Stand. Auf GitHub den Lauf ansehen und neu starten. ", 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										else if ((0, vue_exports.unref)(data).scene === "unknown") _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { class: "mx-5 mb-4.5" }, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Das Portal kennt seinen eigenen Stand nicht (gestartet ohne Datei VERSION, z. B. lokal). Ob Plesk geholt hat, lässt sich so nicht sagen. `);
												else return [(0, vue_exports.createTextVNode)(" Das Portal kennt seinen eigenen Stand nicht (gestartet ohne Datei VERSION, z. B. lokal). Ob Plesk geholt hat, lässt sich so nicht sagen. ")];
											}),
											_: 1
										}, _parent, _scopeId));
										else _push(`<!---->`);
										if (!(0, vue_exports.unref)(data).canWrite && ((0, vue_exports.unref)(data).waiting?.length || (0, vue_exports.unref)(data).open)) _push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { class: "mx-5 mb-4.5" }, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(` Ohne GitHub-Token mit Schreibrecht geht Anlegen und Mergen nur auf GitHub. Unter „Dein GitHub-Token“ kannst du dein eigenes hinterlegen. `);
												else return [(0, vue_exports.createTextVNode)(" Ohne GitHub-Token mit Schreibrecht geht Anlegen und Mergen nur auf GitHub. Unter „Dein GitHub-Token“ kannst du dein eigenes hinterlegen. ")];
											}),
											_: 1
										}, _parent, _scopeId));
										else _push(`<!---->`);
									} else return [
										(0, vue_exports.createVNode)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WEG INS LIVE-PORTAL")]),
												_: 1
											}), (0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [(0, vue_exports.createVNode)(Button_default, {
												size: "s",
												disabled: (0, vue_exports.unref)(refreshing),
												"data-testid": "deploy-refresh",
												onClick: refreshNow
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("span", {
													class: (0, vue_exports.unref)(refreshing) ? "animate-spin" : "",
													"aria-hidden": "true"
												}, [(0, vue_exports.createVNode)(Glyph_default, { name: "refresh" })], 2), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).scene === "stuck" ? "Erneut prüfen" : "Aktualisieren"), 1)]),
												_: 1
											}, 8, ["disabled"]), (0, vue_exports.unref)(data).scene === "stuck" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.unref)(data).pleskUrl ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
												key: 0,
												href: (0, vue_exports.unref)(data).pleskUrl,
												target: "_blank",
												rel: "noopener",
												size: "s",
												variant: "primary",
												"data-testid": "deploy-plesk"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Plesk öffnen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })]),
												_: 1
											}, 8, ["href"])) : (0, vue_exports.createCommentVNode)("", true)], 64)) : (0, vue_exports.unref)(data).scene === "failed" && (0, vue_exports.unref)(data).run ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
												key: 1,
												href: (0, vue_exports.unref)(data).run.url,
												target: "_blank",
												rel: "noopener",
												size: "s",
												variant: "primary"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Workflow ansehen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })]),
												_: 1
											}, 8, ["href"])) : (0, vue_exports.unref)(DEPLOY_IN_FLIGHT).includes((0, vue_exports.unref)(data).scene) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
												key: 2,
												class: "text-[12px] text-ink-muted"
											}, "Läuft. Die Seite fragt jede Minute neu.")) : (0, vue_exports.unref)(data).open ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 3 }, [(0, vue_exports.createVNode)(Button_default, {
												href: (0, vue_exports.unref)(data).open.url,
												target: "_blank",
												rel: "noopener",
												size: "s",
												"data-testid": "deploy-open-link"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" PR #" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).open.number) + " auf GitHub ", 1), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })]),
												_: 1
											}, 8, ["href"]), (0, vue_exports.createVNode)(Button_default, {
												size: "s",
												variant: "primary",
												disabled: !(0, vue_exports.unref)(data).canWrite || (0, vue_exports.unref)(data).open.checks === "running" || (0, vue_exports.unref)(data).open.mergeable === false,
												title: !(0, vue_exports.unref)(data).canWrite ? "Braucht ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“)" : (0, vue_exports.unref)(data).open.checks === "running" ? "Die Checks laufen noch" : void 0,
												"data-testid": "deploy-merge",
												onClick: ($event) => dialog.value = "merge"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Mergen (Merge-Commit) ")]),
												_: 1
											}, 8, [
												"disabled",
												"title",
												"onClick"
											])], 64)) : (0, vue_exports.unref)(data).waiting?.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
												key: 4,
												size: "s",
												variant: "primary",
												disabled: !(0, vue_exports.unref)(data).canWrite,
												title: !(0, vue_exports.unref)(data).canWrite ? "Braucht ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“)" : void 0,
												"data-testid": "deploy-create",
												onClick: ($event) => dialog.value = "create"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Deploy-PR anlegen ")]),
												_: 1
											}, 8, [
												"disabled",
												"title",
												"onClick"
											])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
												key: 5,
												size: "s",
												variant: "primary",
												disabled: ""
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nichts zu deployen ")]),
												_: 1
											}))])]),
											_: 1
										}),
										(0, vue_exports.createVNode)("ol", { class: "m-0 grid list-none grid-cols-5 gap-0 px-5 pt-4.5 pb-5 max-[1000px]:grid-cols-1 max-[1000px]:gap-3" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).steps, (s, i) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
												key: s.key,
												class: "flex min-w-0 flex-col gap-1.5 pr-3.5",
												"data-state": s.state,
												"data-testid": "deploy-step"
											}, [
												(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2" }, [(0, vue_exports.createVNode)("span", { class: ["inline-flex size-6.5 shrink-0 items-center justify-center rounded-full border-[1.5px] font-mono text-[12px] font-medium", STEP[s.state].ring] }, [s.state === "ok" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Glyph_default, {
													key: 0,
													name: "check"
												})) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(s.state === "err" ? "!" : i + 1), 1)], 64))], 2), i < (0, vue_exports.unref)(data).steps.length - 1 ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
													key: 0,
													class: ["h-0.5 flex-1 rounded-xs max-[1000px]:hidden", STEP[s.state].line]
												}, null, 2)) : (0, vue_exports.createCommentVNode)("", true)]),
												(0, vue_exports.createVNode)("span", { class: "text-[14px] font-semibold text-ink" }, (0, vue_exports.toDisplayString)(s.label), 1),
												(0, vue_exports.createVNode)("span", { class: "text-[12px] leading-[1.45] text-ink-muted" }, (0, vue_exports.toDisplayString)(s.text), 1)
											], 8, ["data-state"]);
										}), 128))]),
										(0, vue_exports.unref)(data).scene === "stuck" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
											key: 0,
											variant: "warn",
											class: "mx-5 mb-4.5",
											"data-testid": "deploy-stuck"
										}, {
											default: (0, vue_exports.withCtx)(() => [
												(0, vue_exports.createTextVNode)(" Der Workflow hat "),
												(0, vue_exports.createVNode)("code", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.packageBranch), 1),
												(0, vue_exports.createTextVNode)(" um " + (0, vue_exports.toDisplayString)(when((0, vue_exports.unref)(data).packageAt)) + " auf den Stand ", 1),
												(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)(short((0, vue_exports.unref)(data).heads.live)), 1),
												(0, vue_exports.createTextVNode)(" gesetzt, das Portal läuft aber seit " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(stuckMin)) + " Minuten noch mit ", 1),
												(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.short), 1),
												(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.number ? ` (#${(0, vue_exports.unref)(data).running.number})` : "") + ". Meist hat Plesk den Webhook verpasst: in Plesk unter Git ", 1),
												(0, vue_exports.createVNode)("b", null, "„Jetzt Pull“"),
												(0, vue_exports.createTextVNode)(", dann "),
												(0, vue_exports.createVNode)("b", null, "„Jetzt bereitstellen“"),
												(0, vue_exports.createTextVNode)(". Das Portal merkt den neuen Stand beim nächsten Start von selbst. ")
											]),
											_: 1
										})) : (0, vue_exports.unref)(data).scene === "failed" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
											key: 1,
											variant: "danger",
											class: "mx-5 mb-4.5"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Der Workflow „Deploy netcup Webhosting“ ist für " + (0, vue_exports.toDisplayString)(short((0, vue_exports.unref)(data).heads.live)) + " fehlgeschlagen. Das Portal läuft weiter mit dem alten Stand. Auf GitHub den Lauf ansehen und neu starten. ", 1)]),
											_: 1
										})) : (0, vue_exports.unref)(data).scene === "unknown" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
											key: 2,
											class: "mx-5 mb-4.5"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Das Portal kennt seinen eigenen Stand nicht (gestartet ohne Datei VERSION, z. B. lokal). Ob Plesk geholt hat, lässt sich so nicht sagen. ")]),
											_: 1
										})) : (0, vue_exports.createCommentVNode)("", true),
										!(0, vue_exports.unref)(data).canWrite && ((0, vue_exports.unref)(data).waiting?.length || (0, vue_exports.unref)(data).open) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
											key: 3,
											class: "mx-5 mb-4.5"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Ohne GitHub-Token mit Schreibrecht geht Anlegen und Mergen nur auf GitHub. Unter „Dein GitHub-Token“ kannst du dein eigenes hinterlegen. ")]),
											_: 1
										})) : (0, vue_exports.createCommentVNode)("", true)
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(DeployToken_default, {
								source: (0, vue_exports.unref)(data).writeToken.source,
								onChanged: (0, vue_exports.unref)(refresh)
							}, null, _parent, _scopeId));
							_push(`<div class="grid items-start gap-4 min-[1200px]:grid-cols-3" data-testid="deploy-lanes"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "deploy-waiting" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`OFFEN (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).waiting?.length ?? "?")})`);
															else return [(0, vue_exports.createTextVNode)("OFFEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).waiting?.length ?? "?") + ")", 1)];
														}),
														_: 1
													}, _parent, _scopeId));
													_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).open ? `im Deploy-PR #${(0, vue_exports.unref)(data).open.number}` : (0, vue_exports.unref)(data).waiting?.length ? "wartet auf den Deploy-PR" : "")}</span>`);
												} else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("OFFEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).waiting?.length ?? "?") + ")", 1)]),
													_: 1
												}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).open ? `im Deploy-PR #${(0, vue_exports.unref)(data).open.number}` : (0, vue_exports.unref)(data).waiting?.length ? "wartet auf den Deploy-PR" : ""), 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<p class="m-0 border-b border-line px-5 py-2 text-[12px] text-ink-muted"${_scopeId}> In ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branches.branch)} gemergt, noch nicht in ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branches.liveBranch)}${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).running.number ? ` · seit #${(0, vue_exports.unref)(data).running.number}` : "")}</p>`);
										if (!(0, vue_exports.unref)(data).waiting) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"${_scopeId}> Der Abgleich mit GitHub fehlt gerade. </p>`);
										else if (!(0, vue_exports.unref)(data).waiting.length) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"${_scopeId}> Nichts offen. Neue PRs in ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branches.branch)} erscheinen hier. </p>`);
										else {
											_push(`<!--[--><ul class="m-0 list-none p-0"${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(data).waiting, (p) => {
												_push((0, server_renderer_exports.ssrRenderComponent)(DeployPull_default, {
													key: p.number,
													number: p.number,
													title: p.title,
													url: p.url,
													migrations: p.migrations,
													"data-testid": "deploy-waiting-pull"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) {
															if (p.stack) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, { size: "s" }, {
																default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
																	if (_push) _push(` Stack ${(0, server_renderer_exports.ssrInterpolate)(p.stack.position)}/${(0, server_renderer_exports.ssrInterpolate)(p.stack.size)}`);
																	else return [(0, vue_exports.createTextVNode)(" Stack " + (0, vue_exports.toDisplayString)(p.stack.position) + "/" + (0, vue_exports.toDisplayString)(p.stack.size), 1)];
																}),
																_: 2
															}, _parent, _scopeId));
															else _push(`<!---->`);
															if (p.changelog) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
																variant: p.changelog === "internal" ? "dim" : "muted",
																size: "s"
															}, {
																default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
																	if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(changelogTag[p.changelog])}`);
																	else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(changelogTag[p.changelog]), 1)];
																}),
																_: 2
															}, _parent, _scopeId));
															else _push(`<!---->`);
															if (p.additions !== null) _push(`<span${_scopeId}><span class="text-ok-text"${_scopeId}>+${(0, server_renderer_exports.ssrInterpolate)(p.additions.toLocaleString("de-DE"))}</span> <span class="text-danger-text"${_scopeId}>−${(0, server_renderer_exports.ssrInterpolate)(p.deletions?.toLocaleString("de-DE"))}</span></span>`);
															else _push(`<!---->`);
															_push(`<span class="font-mono text-[11px]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(when(p.mergedAt))} · ${(0, server_renderer_exports.ssrInterpolate)(p.author)}</span>`);
														} else return [
															p.stack ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
																key: 0,
																size: "s"
															}, {
																default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Stack " + (0, vue_exports.toDisplayString)(p.stack.position) + "/" + (0, vue_exports.toDisplayString)(p.stack.size), 1)]),
																_: 2
															}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
															p.changelog ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
																key: 1,
																variant: p.changelog === "internal" ? "dim" : "muted",
																size: "s"
															}, {
																default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(changelogTag[p.changelog]), 1)]),
																_: 2
															}, 1032, ["variant"])) : (0, vue_exports.createCommentVNode)("", true),
															p.additions !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 2 }, [
																(0, vue_exports.createVNode)("span", { class: "text-ok-text" }, "+" + (0, vue_exports.toDisplayString)(p.additions.toLocaleString("de-DE")), 1),
																(0, vue_exports.createTextVNode)(),
																(0, vue_exports.createVNode)("span", { class: "text-danger-text" }, "−" + (0, vue_exports.toDisplayString)(p.deletions?.toLocaleString("de-DE")), 1)
															])) : (0, vue_exports.createCommentVNode)("", true),
															(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px]" }, (0, vue_exports.toDisplayString)(when(p.mergedAt)) + " · " + (0, vue_exports.toDisplayString)(p.author), 1)
														];
													}),
													_: 2
												}, _parent, _scopeId));
											});
											_push(`<!--]--></ul>`);
											if ((0, vue_exports.unref)(data).migrations.length) {
												_push(`<div class="border-t border-line px-5 py-3.5"${_scopeId}>`);
												_push((0, server_renderer_exports.ssrRenderComponent)(Notice_default, { variant: "warn" }, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(`<b${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).migrations.length === 1 ? "Migration" : "Migrationen")} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).migrations.join(", "))}</b> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).migrations.length === 1 ? "läuft" : "laufen")} beim Start automatisch (mit Datenbank-Sperre). Vorher eine Datenbank-Sicherung herunterladen (Knopf hier oder im Dialog) oder in Plesk anlegen; der Dialog fragt danach. `);
														else return [(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).migrations.length === 1 ? "Migration" : "Migrationen") + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).migrations.join(", ")), 1), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).migrations.length === 1 ? "läuft" : "laufen") + " beim Start automatisch (mit Datenbank-Sperre). Vorher eine Datenbank-Sicherung herunterladen (Knopf hier oder im Dialog) oder in Plesk anlegen; der Dialog fragt danach. ", 1)];
													}),
													_: 1
												}, _parent, _scopeId));
												_push((0, server_renderer_exports.ssrRenderComponent)(BackupButton_default, { class: "mt-3" }, null, _parent, _scopeId));
												_push(`</div>`);
											} else _push(`<!---->`);
											_push(`<!--]-->`);
										}
										if ((0, vue_exports.unref)(data).openPulls) {
											_push(`<p class="m-0 border-t border-line px-5 py-3 text-[12px] text-ink-muted"${_scopeId}> Noch nicht in ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branches.branch)}: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).openPulls)} ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).openPulls === 1 ? "offener PR" : "offene PRs")}. `);
											_push(ssrRenderNuxtLink(NuxtLink, {
												to: "/entwickler/github",
												class: "text-accent-text"
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) _push(`Alle Änderungen unter 03 GitHub`);
													else return [(0, vue_exports.createTextVNode)("Alle Änderungen unter 03 GitHub")];
												}),
												_: 1
											}, _parent, _scopeId));
											_push(`</p>`);
										} else _push(`<!---->`);
									} else return [
										(0, vue_exports.createVNode)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("OFFEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).waiting?.length ?? "?") + ")", 1)]),
												_: 1
											}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).open ? `im Deploy-PR #${(0, vue_exports.unref)(data).open.number}` : (0, vue_exports.unref)(data).waiting?.length ? "wartet auf den Deploy-PR" : ""), 1)]),
											_: 1
										}),
										(0, vue_exports.createVNode)("p", { class: "m-0 border-b border-line px-5 py-2 text-[12px] text-ink-muted" }, " In " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.branch) + " gemergt, noch nicht in " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.liveBranch) + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.number ? ` · seit #${(0, vue_exports.unref)(data).running.number}` : ""), 1),
										!(0, vue_exports.unref)(data).waiting ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 0,
											class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
										}, " Der Abgleich mit GitHub fehlt gerade. ")) : !(0, vue_exports.unref)(data).waiting.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 1,
											class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
										}, " Nichts offen. Neue PRs in " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.branch) + " erscheinen hier. ", 1)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createVNode)("ul", { class: "m-0 list-none p-0" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).waiting, (p) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DeployPull_default, {
												key: p.number,
												number: p.number,
												title: p.title,
												url: p.url,
												migrations: p.migrations,
												"data-testid": "deploy-waiting-pull"
											}, {
												default: (0, vue_exports.withCtx)(() => [
													p.stack ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
														key: 0,
														size: "s"
													}, {
														default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Stack " + (0, vue_exports.toDisplayString)(p.stack.position) + "/" + (0, vue_exports.toDisplayString)(p.stack.size), 1)]),
														_: 2
													}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
													p.changelog ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
														key: 1,
														variant: p.changelog === "internal" ? "dim" : "muted",
														size: "s"
													}, {
														default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(changelogTag[p.changelog]), 1)]),
														_: 2
													}, 1032, ["variant"])) : (0, vue_exports.createCommentVNode)("", true),
													p.additions !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 2 }, [
														(0, vue_exports.createVNode)("span", { class: "text-ok-text" }, "+" + (0, vue_exports.toDisplayString)(p.additions.toLocaleString("de-DE")), 1),
														(0, vue_exports.createTextVNode)(),
														(0, vue_exports.createVNode)("span", { class: "text-danger-text" }, "−" + (0, vue_exports.toDisplayString)(p.deletions?.toLocaleString("de-DE")), 1)
													])) : (0, vue_exports.createCommentVNode)("", true),
													(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px]" }, (0, vue_exports.toDisplayString)(when(p.mergedAt)) + " · " + (0, vue_exports.toDisplayString)(p.author), 1)
												]),
												_: 2
											}, 1032, [
												"number",
												"title",
												"url",
												"migrations"
											]);
										}), 128))]), (0, vue_exports.unref)(data).migrations.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
											key: 0,
											class: "border-t border-line px-5 py-3.5"
										}, [(0, vue_exports.createVNode)(Notice_default, { variant: "warn" }, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).migrations.length === 1 ? "Migration" : "Migrationen") + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).migrations.join(", ")), 1), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).migrations.length === 1 ? "läuft" : "laufen") + " beim Start automatisch (mit Datenbank-Sperre). Vorher eine Datenbank-Sicherung herunterladen (Knopf hier oder im Dialog) oder in Plesk anlegen; der Dialog fragt danach. ", 1)]),
											_: 1
										}), (0, vue_exports.createVNode)(BackupButton_default, { class: "mt-3" })])) : (0, vue_exports.createCommentVNode)("", true)], 64)),
										(0, vue_exports.unref)(data).openPulls ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 3,
											class: "m-0 border-t border-line px-5 py-3 text-[12px] text-ink-muted"
										}, [(0, vue_exports.createTextVNode)(" Noch nicht in " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.branch) + ": " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).openPulls) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).openPulls === 1 ? "offener PR" : "offene PRs") + ". ", 1), (0, vue_exports.createVNode)(NuxtLink, {
											to: "/entwickler/github",
											class: "text-accent-text"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("Alle Änderungen unter 03 GitHub")]),
											_: 1
										})])) : (0, vue_exports.createCommentVNode)("", true)
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, {
								class: (0, vue_exports.unref)(data).deploying.length ? `border-l-[3px] ${FLIGHT[(0, vue_exports.unref)(data).scene]?.edge ?? "border-l-accent"}` : "",
								"data-testid": "deploy-deploying"
							}, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`WIRD DEPLOYT (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(deployingCount))})`);
															else return [(0, vue_exports.createTextVNode)("WIRD DEPLOYT (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(deployingCount)) + ")", 1)];
														}),
														_: 1
													}, _parent, _scopeId));
													if ((0, vue_exports.unref)(data).deploying.length && FLIGHT[(0, vue_exports.unref)(data).scene]) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
														variant: FLIGHT[(0, vue_exports.unref)(data).scene].variant,
														size: "s",
														"data-testid": "deploy-deploying-state"
													}, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(FLIGHT[(0, vue_exports.unref)(data).scene].text)}`);
															else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(FLIGHT[(0, vue_exports.unref)(data).scene].text), 1)];
														}),
														_: 1
													}, _parent, _scopeId));
													else _push(`<!---->`);
												} else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WIRD DEPLOYT (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(deployingCount)) + ")", 1)]),
													_: 1
												}), (0, vue_exports.unref)(data).deploying.length && FLIGHT[(0, vue_exports.unref)(data).scene] ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
													key: 0,
													variant: FLIGHT[(0, vue_exports.unref)(data).scene].variant,
													size: "s",
													"data-testid": "deploy-deploying-state"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(FLIGHT[(0, vue_exports.unref)(data).scene].text), 1)]),
													_: 1
												}, 8, ["variant"])) : (0, vue_exports.createCommentVNode)("", true)];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<p class="m-0 px-5 py-2 text-[12px] text-ink-muted"${_scopeId}> In ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branches.liveBranch)} gemergt, Portal läuft noch mit dem alten Stand </p>`);
										if (!(0, vue_exports.unref)(data).deploying.length) _push(`<p class="m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"${_scopeId}> Gerade läuft kein Deploy. Nach dem Mergen des Deploy-PRs stehen seine PRs hier, bis das Portal mit dem neuen Stand neu gestartet ist. </p>`);
										else _push(`<!---->`);
										_push(`<!--[-->`);
										ssrRenderList((0, vue_exports.unref)(data).deploying, (d) => {
											_push(`<div class="border-t border-line"${_scopeId}><div class="flex flex-wrap items-baseline justify-between gap-2 bg-surface-300/40 px-5 py-2 text-[12px] text-ink-muted"${_scopeId}><a${(0, server_renderer_exports.ssrRenderAttr)("href", d.url)} target="_blank" rel="noopener" class="font-semibold text-ink"${_scopeId}>Deploy-PR #${(0, server_renderer_exports.ssrInterpolate)(d.number)}</a><span class="font-mono text-[11px]"${_scopeId}>gemergt ${(0, server_renderer_exports.ssrInterpolate)(when(d.mergedAt))}</span></div>`);
											if (d.prs === null) _push(`<p class="m-0 px-5 py-3 text-[13px] text-ink-muted"${_scopeId}> Welche PRs drin sind, ist nicht bekannt. </p>`);
											else if (!d.prs.length) _push(`<p class="m-0 px-5 py-3 text-[13px] text-ink-muted"${_scopeId}> Keine PRs. </p>`);
											else {
												_push(`<ul class="m-0 list-none p-0"${_scopeId}><!--[-->`);
												ssrRenderList(d.prs, (p) => {
													_push((0, server_renderer_exports.ssrRenderComponent)(DeployPull_default, {
														key: p.number,
														number: p.number,
														title: p.title,
														url: p.url,
														migrations: p.migrations,
														"data-testid": "deploy-deploying-pull"
													}, null, _parent, _scopeId));
												});
												_push(`<!--]--></ul>`);
											}
											_push(`</div>`);
										});
										_push(`<!--]-->`);
									} else return [
										(0, vue_exports.createVNode)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WIRD DEPLOYT (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(deployingCount)) + ")", 1)]),
												_: 1
											}), (0, vue_exports.unref)(data).deploying.length && FLIGHT[(0, vue_exports.unref)(data).scene] ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
												key: 0,
												variant: FLIGHT[(0, vue_exports.unref)(data).scene].variant,
												size: "s",
												"data-testid": "deploy-deploying-state"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(FLIGHT[(0, vue_exports.unref)(data).scene].text), 1)]),
												_: 1
											}, 8, ["variant"])) : (0, vue_exports.createCommentVNode)("", true)]),
											_: 1
										}),
										(0, vue_exports.createVNode)("p", { class: "m-0 px-5 py-2 text-[12px] text-ink-muted" }, " In " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.liveBranch) + " gemergt, Portal läuft noch mit dem alten Stand ", 1),
										!(0, vue_exports.unref)(data).deploying.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 0,
											class: "m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"
										}, " Gerade läuft kein Deploy. Nach dem Mergen des Deploy-PRs stehen seine PRs hier, bis das Portal mit dem neuen Stand neu gestartet ist. ")) : (0, vue_exports.createCommentVNode)("", true),
										((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).deploying, (d) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
												key: d.number,
												class: "border-t border-line"
											}, [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-baseline justify-between gap-2 bg-surface-300/40 px-5 py-2 text-[12px] text-ink-muted" }, [(0, vue_exports.createVNode)("a", {
												href: d.url,
												target: "_blank",
												rel: "noopener",
												class: "font-semibold text-ink"
											}, "Deploy-PR #" + (0, vue_exports.toDisplayString)(d.number), 9, ["href"]), (0, vue_exports.createVNode)("span", { class: "font-mono text-[11px]" }, "gemergt " + (0, vue_exports.toDisplayString)(when(d.mergedAt)), 1)]), d.prs === null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
												key: 0,
												class: "m-0 px-5 py-3 text-[13px] text-ink-muted"
											}, " Welche PRs drin sind, ist nicht bekannt. ")) : !d.prs.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
												key: 1,
												class: "m-0 px-5 py-3 text-[13px] text-ink-muted"
											}, " Keine PRs. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
												key: 2,
												class: "m-0 list-none p-0"
											}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(d.prs, (p) => {
												return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DeployPull_default, {
													key: p.number,
													number: p.number,
													title: p.title,
													url: p.url,
													migrations: p.migrations,
													"data-testid": "deploy-deploying-pull"
												}, null, 8, [
													"number",
													"title",
													"url",
													"migrations"
												]);
											}), 128))]))]);
										}), 128))
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "deploy-live" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`LIVE (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).running.prs.length)})`);
															else return [(0, vue_exports.createTextVNode)("LIVE (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.prs.length) + ")", 1)];
														}),
														_: 1
													}, _parent, _scopeId));
													_push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
														variant: CHIP[(0, vue_exports.unref)(data).scene].variant,
														size: "s"
													}, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(CHIP[(0, vue_exports.unref)(data).scene].text)}`);
															else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(CHIP[(0, vue_exports.unref)(data).scene].text), 1)];
														}),
														_: 1
													}, _parent, _scopeId));
												} else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("LIVE (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.prs.length) + ")", 1)]),
													_: 1
												}), (0, vue_exports.createVNode)(Chip_default, {
													variant: CHIP[(0, vue_exports.unref)(data).scene].variant,
													size: "s"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(CHIP[(0, vue_exports.unref)(data).scene].text), 1)]),
													_: 1
												}, 8, ["variant"])];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<div class="flex flex-col gap-3 border-b border-line px-5 py-3.5"${_scopeId}><div class="flex items-baseline gap-2.5"${_scopeId}><span class="font-display text-[26px] leading-none font-bold text-ink" data-testid="deploy-live-number"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).running.number ? `#${(0, vue_exports.unref)(data).running.number}` : (0, vue_exports.unref)(data).running.short ?? "–")}</span><span class="text-[12px] text-ink-muted"${_scopeId}>läuft seit ${(0, server_renderer_exports.ssrInterpolate)(when((0, vue_exports.unref)(data).running.startedAt))}</span></div><dl class="m-0 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px]"${_scopeId}><div class="flex min-w-0 flex-col gap-0.5"${_scopeId}><dt${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`COMMIT`);
												else return [(0, vue_exports.createTextVNode)("COMMIT")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`</dt><dd class="m-0 font-mono text-ink"${_scopeId}>`);
										if ((0, vue_exports.unref)(data).running.commit) _push(`<a${(0, server_renderer_exports.ssrRenderAttr)("href", `${(0, vue_exports.unref)(data).repoUrl}/commit/${(0, vue_exports.unref)(data).running.commit}`)} target="_blank" rel="noopener" class="text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).running.short)}</a>`);
										else _push(`<!--[--> unbekannt <!--]-->`);
										_push(`<small class="block font-sans text-[11px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branches.liveBranch)} ${(0, server_renderer_exports.ssrInterpolate)(short((0, vue_exports.unref)(data).heads.live))} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).branches.branch)} ${(0, server_renderer_exports.ssrInterpolate)(short((0, vue_exports.unref)(data).heads.main))}</small></dd></div><div class="flex min-w-0 flex-col gap-0.5"${_scopeId}><dt${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`GEBAUT`);
												else return [(0, vue_exports.createTextVNode)("GEBAUT")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`</dt><dd class="m-0 text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).running.builtAt ? when((0, vue_exports.unref)(data).running.builtAt) : "–")} <small class="block text-[11px] text-ink-dim"${_scopeId}>Node ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).running.node.replace(/^v/, ""))}</small></dd></div><div class="col-span-2 flex min-w-0 flex-col gap-0.5"${_scopeId}><dt${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`MIGRATIONEN`);
												else return [(0, vue_exports.createTextVNode)("MIGRATIONEN")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`</dt><dd class="m-0 text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).running.migrations ?? "–")} eingespielt `);
										if ((0, vue_exports.unref)(data).running.migrateMs !== null) _push(`<small class="text-[11px] text-ink-dim"${_scopeId}>Start ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(deployDuration)((0, vue_exports.unref)(data).running.migrateMs))}</small>`);
										else _push(`<!---->`);
										_push(`</dd></div></dl></div>`);
										if (!(0, vue_exports.unref)(data).running.prs.length) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).running.number ? "Dieser Deploy enthält keine bekannten PRs." : "Welche PRs live sind, ist nicht bekannt.")}</p>`);
										else {
											_push(`<ul class="m-0 list-none p-0"${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(data).running.prs, (p) => {
												_push((0, server_renderer_exports.ssrRenderComponent)(DeployPull_default, {
													key: p.number,
													number: p.number,
													title: p.title,
													url: p.url,
													migrations: p.migrations,
													"data-testid": "deploy-live-pull"
												}, null, _parent, _scopeId));
											});
											_push(`<!--]--></ul>`);
										}
										_push(`<p class="m-0 border-t border-line px-5 py-2.5 text-[12px] text-ink-muted"${_scopeId}> Ältere Deploys stehen unten im Verlauf. </p>`);
									} else return [
										(0, vue_exports.createVNode)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("LIVE (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.prs.length) + ")", 1)]),
												_: 1
											}), (0, vue_exports.createVNode)(Chip_default, {
												variant: CHIP[(0, vue_exports.unref)(data).scene].variant,
												size: "s"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(CHIP[(0, vue_exports.unref)(data).scene].text), 1)]),
												_: 1
											}, 8, ["variant"])]),
											_: 1
										}),
										(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 border-b border-line px-5 py-3.5" }, [(0, vue_exports.createVNode)("div", { class: "flex items-baseline gap-2.5" }, [(0, vue_exports.createVNode)("span", {
											class: "font-display text-[26px] leading-none font-bold text-ink",
											"data-testid": "deploy-live-number"
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.number ? `#${(0, vue_exports.unref)(data).running.number}` : (0, vue_exports.unref)(data).running.short ?? "–"), 1), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, "läuft seit " + (0, vue_exports.toDisplayString)(when((0, vue_exports.unref)(data).running.startedAt)), 1)]), (0, vue_exports.createVNode)("dl", { class: "m-0 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px]" }, [
											(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("COMMIT")]),
												_: 1
											})]), (0, vue_exports.createVNode)("dd", { class: "m-0 font-mono text-ink" }, [(0, vue_exports.unref)(data).running.commit ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", {
												key: 0,
												href: `${(0, vue_exports.unref)(data).repoUrl}/commit/${(0, vue_exports.unref)(data).running.commit}`,
												target: "_blank",
												rel: "noopener",
												class: "text-ink"
											}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.short), 9, ["href"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)(" unbekannt ")], 64)), (0, vue_exports.createVNode)("small", { class: "block font-sans text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.liveBranch) + " " + (0, vue_exports.toDisplayString)(short((0, vue_exports.unref)(data).heads.live)) + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.branch) + " " + (0, vue_exports.toDisplayString)(short((0, vue_exports.unref)(data).heads.main)), 1)])]),
											(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("GEBAUT")]),
												_: 1
											})]), (0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.builtAt ? when((0, vue_exports.unref)(data).running.builtAt) : "–") + " ", 1), (0, vue_exports.createVNode)("small", { class: "block text-[11px] text-ink-dim" }, "Node " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.node.replace(/^v/, "")), 1)])]),
											(0, vue_exports.createVNode)("div", { class: "col-span-2 flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("MIGRATIONEN")]),
												_: 1
											})]), (0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.migrations ?? "–") + " eingespielt ", 1), (0, vue_exports.unref)(data).running.migrateMs !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("small", {
												key: 0,
												class: "text-[11px] text-ink-dim"
											}, "Start " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(deployDuration)((0, vue_exports.unref)(data).running.migrateMs)), 1)) : (0, vue_exports.createCommentVNode)("", true)])])
										])]),
										!(0, vue_exports.unref)(data).running.prs.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 0,
											class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.number ? "Dieser Deploy enthält keine bekannten PRs." : "Welche PRs live sind, ist nicht bekannt."), 1)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
											key: 1,
											class: "m-0 list-none p-0"
										}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).running.prs, (p) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DeployPull_default, {
												key: p.number,
												number: p.number,
												title: p.title,
												url: p.url,
												migrations: p.migrations,
												"data-testid": "deploy-live-pull"
											}, null, 8, [
												"number",
												"title",
												"url",
												"migrations"
											]);
										}), 128))])),
										(0, vue_exports.createVNode)("p", { class: "m-0 border-t border-line px-5 py-2.5 text-[12px] text-ink-muted" }, " Ältere Deploys stehen unten im Verlauf. ")
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { "data-testid": "deploy-history" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(CardHead_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) {
													_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
														default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
															if (_push) _push(`VERLAUF`);
															else return [(0, vue_exports.createTextVNode)("VERLAUF")];
														}),
														_: 1
													}, _parent, _scopeId));
													_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>letzte ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).history.length)} Deploys · Stand ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).fetchedAt))}</span>`);
												} else return [(0, vue_exports.createVNode)(Label_default, null, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VERLAUF")]),
													_: 1
												}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "letzte " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).history.length) + " Deploys · Stand " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).fetchedAt)), 1)];
											}),
											_: 1
										}, _parent, _scopeId));
										if (!(0, vue_exports.unref)(data).history.length) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"${_scopeId}> Noch kein Deploy-PR gemergt. </p>`);
										else {
											_push(`<div class="overflow-x-auto"${_scopeId}><table class="w-full border-collapse text-left text-[13px]"${_scopeId}><thead${_scopeId}><tr class="font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase"${_scopeId}><th class="px-5 py-2.5 font-normal"${_scopeId}> Deploy-PR </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Gemergt </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Enthält </th><th class="px-3 py-2.5 font-normal"${_scopeId}> Migrationen </th><th class="px-3 py-2.5 text-right font-normal"${_scopeId}> Bis live </th><th class="px-5 py-2.5 font-normal"${_scopeId}></th></tr></thead><tbody${_scopeId}><!--[-->`);
											ssrRenderList((0, vue_exports.unref)(data).history, (h) => {
												_push(`<tr class="border-t border-line text-ink-soft" data-testid="deploy-history-row"${_scopeId}><td class="px-5 py-2.5"${_scopeId}><a${(0, server_renderer_exports.ssrRenderAttr)("href", h.url)} target="_blank" rel="noopener" class="font-semibold text-ink"${(0, server_renderer_exports.ssrRenderAttr)("title", h.title)}${_scopeId}>#${(0, server_renderer_exports.ssrInterpolate)(h.number)}</a></td><td class="px-3 py-2.5 whitespace-nowrap"${(0, server_renderer_exports.ssrRenderAttr)("title", (0, vue_exports.unref)(fmtWhen)(h.mergedAt))}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(when(h.mergedAt))}</td><td class="px-3 py-2.5"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(h.prs === null ? "–" : h.prs.length ? h.prs.length > 6 ? `${h.prs.slice(0, 4).map((n) => `#${n}`).join(", ")} … (${h.prs.length} PRs)` : h.prs.map((n) => `#${n}`).join(", ") : "keine PRs")}</td><td class="px-3 py-2.5 font-mono text-[12px]"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(h.migrations.length ? h.migrations.map((m) => m.slice(0, 4)).join(", ") : "–")}</td><td class="px-3 py-2.5 text-right font-mono text-[12px] whitespace-nowrap"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(deployDuration)(h.liveAfterMs))}</td><td class="px-5 py-2.5 text-right"${_scopeId}>`);
												if (h.current) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
													variant: "ok",
													size: "s"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(` Live `);
														else return [(0, vue_exports.createTextVNode)(" Live ")];
													}),
													_: 2
												}, _parent, _scopeId));
												else if ((0, vue_exports.unref)(deployingNumbers).has(h.number)) _push((0, server_renderer_exports.ssrRenderComponent)(Chip_default, {
													variant: "pending",
													size: "s"
												}, {
													default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
														if (_push) _push(` Wird deployt `);
														else return [(0, vue_exports.createTextVNode)(" Wird deployt ")];
													}),
													_: 2
												}, _parent, _scopeId));
												else _push(`<!---->`);
												_push(`</td></tr>`);
											});
											_push(`<!--]--></tbody></table></div>`);
										}
									} else return [(0, vue_exports.createVNode)(CardHead_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VERLAUF")]),
											_: 1
										}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "letzte " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).history.length) + " Deploys · Stand " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).fetchedAt)), 1)]),
										_: 1
									}), !(0, vue_exports.unref)(data).history.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 0,
										class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
									}, " Noch kein Deploy-PR gemergt. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
										key: 1,
										class: "overflow-x-auto"
									}, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", { class: "font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase" }, [
										(0, vue_exports.createVNode)("th", { class: "px-5 py-2.5 font-normal" }, " Deploy-PR "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Gemergt "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Enthält "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Migrationen "),
										(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 text-right font-normal" }, " Bis live "),
										(0, vue_exports.createVNode)("th", { class: "px-5 py-2.5 font-normal" })
									])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).history, (h) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
											key: h.number,
											class: "border-t border-line text-ink-soft",
											"data-testid": "deploy-history-row"
										}, [
											(0, vue_exports.createVNode)("td", { class: "px-5 py-2.5" }, [(0, vue_exports.createVNode)("a", {
												href: h.url,
												target: "_blank",
												rel: "noopener",
												class: "font-semibold text-ink",
												title: h.title
											}, "#" + (0, vue_exports.toDisplayString)(h.number), 9, ["href", "title"])]),
											(0, vue_exports.createVNode)("td", {
												class: "px-3 py-2.5 whitespace-nowrap",
												title: (0, vue_exports.unref)(fmtWhen)(h.mergedAt)
											}, (0, vue_exports.toDisplayString)(when(h.mergedAt)), 9, ["title"]),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5" }, (0, vue_exports.toDisplayString)(h.prs === null ? "–" : h.prs.length ? h.prs.length > 6 ? `${h.prs.slice(0, 4).map((n) => `#${n}`).join(", ")} … (${h.prs.length} PRs)` : h.prs.map((n) => `#${n}`).join(", ") : "keine PRs"), 1),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 font-mono text-[12px]" }, (0, vue_exports.toDisplayString)(h.migrations.length ? h.migrations.map((m) => m.slice(0, 4)).join(", ") : "–"), 1),
											(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 text-right font-mono text-[12px] whitespace-nowrap" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(deployDuration)(h.liveAfterMs)), 1),
											(0, vue_exports.createVNode)("td", { class: "px-5 py-2.5 text-right" }, [h.current ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
												key: 0,
												variant: "ok",
												size: "s"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Live ")]),
												_: 1
											})) : (0, vue_exports.unref)(deployingNumbers).has(h.number) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
												key: 1,
												variant: "pending",
												size: "s"
											}, {
												default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wird deployt ")]),
												_: 1
											})) : (0, vue_exports.createCommentVNode)("", true)])
										]);
									}), 128))])])]))];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div>`);
						} else _push(`<!---->`);
						if ((0, vue_exports.unref)(dialog) && (0, vue_exports.unref)(data) && ((0, vue_exports.unref)(dialog) === "create" || (0, vue_exports.unref)(data).open)) _push((0, server_renderer_exports.ssrRenderComponent)(DeployDialog_default, {
							mode: (0, vue_exports.unref)(dialog),
							waiting: (0, vue_exports.unref)(data).waiting ?? [],
							migrations: (0, vue_exports.unref)(data).migrations,
							branches: (0, vue_exports.unref)(data).branches,
							open: (0, vue_exports.unref)(data).open,
							"preset-tickets": (0, vue_exports.unref)(dialog) === "create" ? (0, vue_exports.unref)(presetTickets) : void 0,
							onClose: closeDialog,
							onDone
						}, null, _parent, _scopeId));
						else _push(`<!---->`);
					} else return [(0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted",
						"data-testid": "deploy-error"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message), 1)) : (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-5"
					}, [
						(0, vue_exports.unref)(data).stale ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
							key: 0,
							variant: "warn"
						}, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" GitHub war gerade nicht erreichbar. Angezeigt wird der letzte bekannte Stand. ")]),
							_: 1
						})) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)(Card_default, { "data-testid": "deploy-pipeline" }, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)(CardHead_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WEG INS LIVE-PORTAL")]),
										_: 1
									}), (0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-center gap-2" }, [(0, vue_exports.createVNode)(Button_default, {
										size: "s",
										disabled: (0, vue_exports.unref)(refreshing),
										"data-testid": "deploy-refresh",
										onClick: refreshNow
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("span", {
											class: (0, vue_exports.unref)(refreshing) ? "animate-spin" : "",
											"aria-hidden": "true"
										}, [(0, vue_exports.createVNode)(Glyph_default, { name: "refresh" })], 2), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).scene === "stuck" ? "Erneut prüfen" : "Aktualisieren"), 1)]),
										_: 1
									}, 8, ["disabled"]), (0, vue_exports.unref)(data).scene === "stuck" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.unref)(data).pleskUrl ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 0,
										href: (0, vue_exports.unref)(data).pleskUrl,
										target: "_blank",
										rel: "noopener",
										size: "s",
										variant: "primary",
										"data-testid": "deploy-plesk"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Plesk öffnen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })]),
										_: 1
									}, 8, ["href"])) : (0, vue_exports.createCommentVNode)("", true)], 64)) : (0, vue_exports.unref)(data).scene === "failed" && (0, vue_exports.unref)(data).run ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 1,
										href: (0, vue_exports.unref)(data).run.url,
										target: "_blank",
										rel: "noopener",
										size: "s",
										variant: "primary"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Workflow ansehen "), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })]),
										_: 1
									}, 8, ["href"])) : (0, vue_exports.unref)(DEPLOY_IN_FLIGHT).includes((0, vue_exports.unref)(data).scene) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
										key: 2,
										class: "text-[12px] text-ink-muted"
									}, "Läuft. Die Seite fragt jede Minute neu.")) : (0, vue_exports.unref)(data).open ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 3 }, [(0, vue_exports.createVNode)(Button_default, {
										href: (0, vue_exports.unref)(data).open.url,
										target: "_blank",
										rel: "noopener",
										size: "s",
										"data-testid": "deploy-open-link"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" PR #" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).open.number) + " auf GitHub ", 1), (0, vue_exports.createVNode)(Glyph_default, { name: "external" })]),
										_: 1
									}, 8, ["href"]), (0, vue_exports.createVNode)(Button_default, {
										size: "s",
										variant: "primary",
										disabled: !(0, vue_exports.unref)(data).canWrite || (0, vue_exports.unref)(data).open.checks === "running" || (0, vue_exports.unref)(data).open.mergeable === false,
										title: !(0, vue_exports.unref)(data).canWrite ? "Braucht ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“)" : (0, vue_exports.unref)(data).open.checks === "running" ? "Die Checks laufen noch" : void 0,
										"data-testid": "deploy-merge",
										onClick: ($event) => dialog.value = "merge"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Mergen (Merge-Commit) ")]),
										_: 1
									}, 8, [
										"disabled",
										"title",
										"onClick"
									])], 64)) : (0, vue_exports.unref)(data).waiting?.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 4,
										size: "s",
										variant: "primary",
										disabled: !(0, vue_exports.unref)(data).canWrite,
										title: !(0, vue_exports.unref)(data).canWrite ? "Braucht ein GitHub-Token mit Schreibrecht (unten „Dein GitHub-Token“)" : void 0,
										"data-testid": "deploy-create",
										onClick: ($event) => dialog.value = "create"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Deploy-PR anlegen ")]),
										_: 1
									}, 8, [
										"disabled",
										"title",
										"onClick"
									])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Button_default, {
										key: 5,
										size: "s",
										variant: "primary",
										disabled: ""
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Nichts zu deployen ")]),
										_: 1
									}))])]),
									_: 1
								}),
								(0, vue_exports.createVNode)("ol", { class: "m-0 grid list-none grid-cols-5 gap-0 px-5 pt-4.5 pb-5 max-[1000px]:grid-cols-1 max-[1000px]:gap-3" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).steps, (s, i) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("li", {
										key: s.key,
										class: "flex min-w-0 flex-col gap-1.5 pr-3.5",
										"data-state": s.state,
										"data-testid": "deploy-step"
									}, [
										(0, vue_exports.createVNode)("div", { class: "flex items-center gap-2" }, [(0, vue_exports.createVNode)("span", { class: ["inline-flex size-6.5 shrink-0 items-center justify-center rounded-full border-[1.5px] font-mono text-[12px] font-medium", STEP[s.state].ring] }, [s.state === "ok" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Glyph_default, {
											key: 0,
											name: "check"
										})) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(s.state === "err" ? "!" : i + 1), 1)], 64))], 2), i < (0, vue_exports.unref)(data).steps.length - 1 ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
											key: 0,
											class: ["h-0.5 flex-1 rounded-xs max-[1000px]:hidden", STEP[s.state].line]
										}, null, 2)) : (0, vue_exports.createCommentVNode)("", true)]),
										(0, vue_exports.createVNode)("span", { class: "text-[14px] font-semibold text-ink" }, (0, vue_exports.toDisplayString)(s.label), 1),
										(0, vue_exports.createVNode)("span", { class: "text-[12px] leading-[1.45] text-ink-muted" }, (0, vue_exports.toDisplayString)(s.text), 1)
									], 8, ["data-state"]);
								}), 128))]),
								(0, vue_exports.unref)(data).scene === "stuck" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
									key: 0,
									variant: "warn",
									class: "mx-5 mb-4.5",
									"data-testid": "deploy-stuck"
								}, {
									default: (0, vue_exports.withCtx)(() => [
										(0, vue_exports.createTextVNode)(" Der Workflow hat "),
										(0, vue_exports.createVNode)("code", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.packageBranch), 1),
										(0, vue_exports.createTextVNode)(" um " + (0, vue_exports.toDisplayString)(when((0, vue_exports.unref)(data).packageAt)) + " auf den Stand ", 1),
										(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)(short((0, vue_exports.unref)(data).heads.live)), 1),
										(0, vue_exports.createTextVNode)(" gesetzt, das Portal läuft aber seit " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(stuckMin)) + " Minuten noch mit ", 1),
										(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.short), 1),
										(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.number ? ` (#${(0, vue_exports.unref)(data).running.number})` : "") + ". Meist hat Plesk den Webhook verpasst: in Plesk unter Git ", 1),
										(0, vue_exports.createVNode)("b", null, "„Jetzt Pull“"),
										(0, vue_exports.createTextVNode)(", dann "),
										(0, vue_exports.createVNode)("b", null, "„Jetzt bereitstellen“"),
										(0, vue_exports.createTextVNode)(". Das Portal merkt den neuen Stand beim nächsten Start von selbst. ")
									]),
									_: 1
								})) : (0, vue_exports.unref)(data).scene === "failed" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
									key: 1,
									variant: "danger",
									class: "mx-5 mb-4.5"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Der Workflow „Deploy netcup Webhosting“ ist für " + (0, vue_exports.toDisplayString)(short((0, vue_exports.unref)(data).heads.live)) + " fehlgeschlagen. Das Portal läuft weiter mit dem alten Stand. Auf GitHub den Lauf ansehen und neu starten. ", 1)]),
									_: 1
								})) : (0, vue_exports.unref)(data).scene === "unknown" ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
									key: 2,
									class: "mx-5 mb-4.5"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Das Portal kennt seinen eigenen Stand nicht (gestartet ohne Datei VERSION, z. B. lokal). Ob Plesk geholt hat, lässt sich so nicht sagen. ")]),
									_: 1
								})) : (0, vue_exports.createCommentVNode)("", true),
								!(0, vue_exports.unref)(data).canWrite && ((0, vue_exports.unref)(data).waiting?.length || (0, vue_exports.unref)(data).open) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Notice_default, {
									key: 3,
									class: "mx-5 mb-4.5"
								}, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Ohne GitHub-Token mit Schreibrecht geht Anlegen und Mergen nur auf GitHub. Unter „Dein GitHub-Token“ kannst du dein eigenes hinterlegen. ")]),
									_: 1
								})) : (0, vue_exports.createCommentVNode)("", true)
							]),
							_: 1
						}),
						(0, vue_exports.createVNode)(DeployToken_default, {
							source: (0, vue_exports.unref)(data).writeToken.source,
							onChanged: (0, vue_exports.unref)(refresh)
						}, null, 8, ["source", "onChanged"]),
						(0, vue_exports.createVNode)("div", {
							class: "grid items-start gap-4 min-[1200px]:grid-cols-3",
							"data-testid": "deploy-lanes"
						}, [
							(0, vue_exports.createVNode)(Card_default, { "data-testid": "deploy-waiting" }, {
								default: (0, vue_exports.withCtx)(() => [
									(0, vue_exports.createVNode)(CardHead_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("OFFEN (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).waiting?.length ?? "?") + ")", 1)]),
											_: 1
										}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).open ? `im Deploy-PR #${(0, vue_exports.unref)(data).open.number}` : (0, vue_exports.unref)(data).waiting?.length ? "wartet auf den Deploy-PR" : ""), 1)]),
										_: 1
									}),
									(0, vue_exports.createVNode)("p", { class: "m-0 border-b border-line px-5 py-2 text-[12px] text-ink-muted" }, " In " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.branch) + " gemergt, noch nicht in " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.liveBranch) + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.number ? ` · seit #${(0, vue_exports.unref)(data).running.number}` : ""), 1),
									!(0, vue_exports.unref)(data).waiting ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 0,
										class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
									}, " Der Abgleich mit GitHub fehlt gerade. ")) : !(0, vue_exports.unref)(data).waiting.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 1,
										class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
									}, " Nichts offen. Neue PRs in " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.branch) + " erscheinen hier. ", 1)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createVNode)("ul", { class: "m-0 list-none p-0" }, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).waiting, (p) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DeployPull_default, {
											key: p.number,
											number: p.number,
											title: p.title,
											url: p.url,
											migrations: p.migrations,
											"data-testid": "deploy-waiting-pull"
										}, {
											default: (0, vue_exports.withCtx)(() => [
												p.stack ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
													key: 0,
													size: "s"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Stack " + (0, vue_exports.toDisplayString)(p.stack.position) + "/" + (0, vue_exports.toDisplayString)(p.stack.size), 1)]),
													_: 2
												}, 1024)) : (0, vue_exports.createCommentVNode)("", true),
												p.changelog ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
													key: 1,
													variant: p.changelog === "internal" ? "dim" : "muted",
													size: "s"
												}, {
													default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(changelogTag[p.changelog]), 1)]),
													_: 2
												}, 1032, ["variant"])) : (0, vue_exports.createCommentVNode)("", true),
												p.additions !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", { key: 2 }, [
													(0, vue_exports.createVNode)("span", { class: "text-ok-text" }, "+" + (0, vue_exports.toDisplayString)(p.additions.toLocaleString("de-DE")), 1),
													(0, vue_exports.createTextVNode)(),
													(0, vue_exports.createVNode)("span", { class: "text-danger-text" }, "−" + (0, vue_exports.toDisplayString)(p.deletions?.toLocaleString("de-DE")), 1)
												])) : (0, vue_exports.createCommentVNode)("", true),
												(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px]" }, (0, vue_exports.toDisplayString)(when(p.mergedAt)) + " · " + (0, vue_exports.toDisplayString)(p.author), 1)
											]),
											_: 2
										}, 1032, [
											"number",
											"title",
											"url",
											"migrations"
										]);
									}), 128))]), (0, vue_exports.unref)(data).migrations.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
										key: 0,
										class: "border-t border-line px-5 py-3.5"
									}, [(0, vue_exports.createVNode)(Notice_default, { variant: "warn" }, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)("b", null, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).migrations.length === 1 ? "Migration" : "Migrationen") + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).migrations.join(", ")), 1), (0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).migrations.length === 1 ? "läuft" : "laufen") + " beim Start automatisch (mit Datenbank-Sperre). Vorher eine Datenbank-Sicherung herunterladen (Knopf hier oder im Dialog) oder in Plesk anlegen; der Dialog fragt danach. ", 1)]),
										_: 1
									}), (0, vue_exports.createVNode)(BackupButton_default, { class: "mt-3" })])) : (0, vue_exports.createCommentVNode)("", true)], 64)),
									(0, vue_exports.unref)(data).openPulls ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 3,
										class: "m-0 border-t border-line px-5 py-3 text-[12px] text-ink-muted"
									}, [(0, vue_exports.createTextVNode)(" Noch nicht in " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.branch) + ": " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).openPulls) + " " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).openPulls === 1 ? "offener PR" : "offene PRs") + ". ", 1), (0, vue_exports.createVNode)(NuxtLink, {
										to: "/entwickler/github",
										class: "text-accent-text"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("Alle Änderungen unter 03 GitHub")]),
										_: 1
									})])) : (0, vue_exports.createCommentVNode)("", true)
								]),
								_: 2
							}, 1024),
							(0, vue_exports.createVNode)(Card_default, {
								class: (0, vue_exports.unref)(data).deploying.length ? `border-l-[3px] ${FLIGHT[(0, vue_exports.unref)(data).scene]?.edge ?? "border-l-accent"}` : "",
								"data-testid": "deploy-deploying"
							}, {
								default: (0, vue_exports.withCtx)(() => [
									(0, vue_exports.createVNode)(CardHead_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("WIRD DEPLOYT (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(deployingCount)) + ")", 1)]),
											_: 1
										}), (0, vue_exports.unref)(data).deploying.length && FLIGHT[(0, vue_exports.unref)(data).scene] ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
											key: 0,
											variant: FLIGHT[(0, vue_exports.unref)(data).scene].variant,
											size: "s",
											"data-testid": "deploy-deploying-state"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(FLIGHT[(0, vue_exports.unref)(data).scene].text), 1)]),
											_: 1
										}, 8, ["variant"])) : (0, vue_exports.createCommentVNode)("", true)]),
										_: 1
									}),
									(0, vue_exports.createVNode)("p", { class: "m-0 px-5 py-2 text-[12px] text-ink-muted" }, " In " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.liveBranch) + " gemergt, Portal läuft noch mit dem alten Stand ", 1),
									!(0, vue_exports.unref)(data).deploying.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 0,
										class: "m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"
									}, " Gerade läuft kein Deploy. Nach dem Mergen des Deploy-PRs stehen seine PRs hier, bis das Portal mit dem neuen Stand neu gestartet ist. ")) : (0, vue_exports.createCommentVNode)("", true),
									((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).deploying, (d) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
											key: d.number,
											class: "border-t border-line"
										}, [(0, vue_exports.createVNode)("div", { class: "flex flex-wrap items-baseline justify-between gap-2 bg-surface-300/40 px-5 py-2 text-[12px] text-ink-muted" }, [(0, vue_exports.createVNode)("a", {
											href: d.url,
											target: "_blank",
											rel: "noopener",
											class: "font-semibold text-ink"
										}, "Deploy-PR #" + (0, vue_exports.toDisplayString)(d.number), 9, ["href"]), (0, vue_exports.createVNode)("span", { class: "font-mono text-[11px]" }, "gemergt " + (0, vue_exports.toDisplayString)(when(d.mergedAt)), 1)]), d.prs === null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 0,
											class: "m-0 px-5 py-3 text-[13px] text-ink-muted"
										}, " Welche PRs drin sind, ist nicht bekannt. ")) : !d.prs.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 1,
											class: "m-0 px-5 py-3 text-[13px] text-ink-muted"
										}, " Keine PRs. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
											key: 2,
											class: "m-0 list-none p-0"
										}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(d.prs, (p) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DeployPull_default, {
												key: p.number,
												number: p.number,
												title: p.title,
												url: p.url,
												migrations: p.migrations,
												"data-testid": "deploy-deploying-pull"
											}, null, 8, [
												"number",
												"title",
												"url",
												"migrations"
											]);
										}), 128))]))]);
									}), 128))
								]),
								_: 1
							}, 8, ["class"]),
							(0, vue_exports.createVNode)(Card_default, { "data-testid": "deploy-live" }, {
								default: (0, vue_exports.withCtx)(() => [
									(0, vue_exports.createVNode)(CardHead_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("LIVE (" + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.prs.length) + ")", 1)]),
											_: 1
										}), (0, vue_exports.createVNode)(Chip_default, {
											variant: CHIP[(0, vue_exports.unref)(data).scene].variant,
											size: "s"
										}, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(CHIP[(0, vue_exports.unref)(data).scene].text), 1)]),
											_: 1
										}, 8, ["variant"])]),
										_: 1
									}),
									(0, vue_exports.createVNode)("div", { class: "flex flex-col gap-3 border-b border-line px-5 py-3.5" }, [(0, vue_exports.createVNode)("div", { class: "flex items-baseline gap-2.5" }, [(0, vue_exports.createVNode)("span", {
										class: "font-display text-[26px] leading-none font-bold text-ink",
										"data-testid": "deploy-live-number"
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.number ? `#${(0, vue_exports.unref)(data).running.number}` : (0, vue_exports.unref)(data).running.short ?? "–"), 1), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-muted" }, "läuft seit " + (0, vue_exports.toDisplayString)(when((0, vue_exports.unref)(data).running.startedAt)), 1)]), (0, vue_exports.createVNode)("dl", { class: "m-0 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px]" }, [
										(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("COMMIT")]),
											_: 1
										})]), (0, vue_exports.createVNode)("dd", { class: "m-0 font-mono text-ink" }, [(0, vue_exports.unref)(data).running.commit ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", {
											key: 0,
											href: `${(0, vue_exports.unref)(data).repoUrl}/commit/${(0, vue_exports.unref)(data).running.commit}`,
											target: "_blank",
											rel: "noopener",
											class: "text-ink"
										}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.short), 9, ["href"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 1 }, [(0, vue_exports.createTextVNode)(" unbekannt ")], 64)), (0, vue_exports.createVNode)("small", { class: "block font-sans text-[11px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.liveBranch) + " " + (0, vue_exports.toDisplayString)(short((0, vue_exports.unref)(data).heads.live)) + " · " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).branches.branch) + " " + (0, vue_exports.toDisplayString)(short((0, vue_exports.unref)(data).heads.main)), 1)])]),
										(0, vue_exports.createVNode)("div", { class: "flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("GEBAUT")]),
											_: 1
										})]), (0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.builtAt ? when((0, vue_exports.unref)(data).running.builtAt) : "–") + " ", 1), (0, vue_exports.createVNode)("small", { class: "block text-[11px] text-ink-dim" }, "Node " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.node.replace(/^v/, "")), 1)])]),
										(0, vue_exports.createVNode)("div", { class: "col-span-2 flex min-w-0 flex-col gap-0.5" }, [(0, vue_exports.createVNode)("dt", null, [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("MIGRATIONEN")]),
											_: 1
										})]), (0, vue_exports.createVNode)("dd", { class: "m-0 text-ink" }, [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.migrations ?? "–") + " eingespielt ", 1), (0, vue_exports.unref)(data).running.migrateMs !== null ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("small", {
											key: 0,
											class: "text-[11px] text-ink-dim"
										}, "Start " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(deployDuration)((0, vue_exports.unref)(data).running.migrateMs)), 1)) : (0, vue_exports.createCommentVNode)("", true)])])
									])]),
									!(0, vue_exports.unref)(data).running.prs.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
										key: 0,
										class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
									}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).running.number ? "Dieser Deploy enthält keine bekannten PRs." : "Welche PRs live sind, ist nicht bekannt."), 1)) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("ul", {
										key: 1,
										class: "m-0 list-none p-0"
									}, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).running.prs, (p) => {
										return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DeployPull_default, {
											key: p.number,
											number: p.number,
											title: p.title,
											url: p.url,
											migrations: p.migrations,
											"data-testid": "deploy-live-pull"
										}, null, 8, [
											"number",
											"title",
											"url",
											"migrations"
										]);
									}), 128))])),
									(0, vue_exports.createVNode)("p", { class: "m-0 border-t border-line px-5 py-2.5 text-[12px] text-ink-muted" }, " Ältere Deploys stehen unten im Verlauf. ")
								]),
								_: 1
							})
						]),
						(0, vue_exports.createVNode)(Card_default, { "data-testid": "deploy-history" }, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(CardHead_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("VERLAUF")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, "letzte " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).history.length) + " Deploys · Stand " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).fetchedAt)), 1)]),
								_: 1
							}), !(0, vue_exports.unref)(data).history.length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
								key: 0,
								class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
							}, " Noch kein Deploy-PR gemergt. ")) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
								key: 1,
								class: "overflow-x-auto"
							}, [(0, vue_exports.createVNode)("table", { class: "w-full border-collapse text-left text-[13px]" }, [(0, vue_exports.createVNode)("thead", null, [(0, vue_exports.createVNode)("tr", { class: "font-mono text-[11px] tracking-[0.06em] text-ink-muted uppercase" }, [
								(0, vue_exports.createVNode)("th", { class: "px-5 py-2.5 font-normal" }, " Deploy-PR "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Gemergt "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Enthält "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 font-normal" }, " Migrationen "),
								(0, vue_exports.createVNode)("th", { class: "px-3 py-2.5 text-right font-normal" }, " Bis live "),
								(0, vue_exports.createVNode)("th", { class: "px-5 py-2.5 font-normal" })
							])]), (0, vue_exports.createVNode)("tbody", null, [((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(data).history, (h) => {
								return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("tr", {
									key: h.number,
									class: "border-t border-line text-ink-soft",
									"data-testid": "deploy-history-row"
								}, [
									(0, vue_exports.createVNode)("td", { class: "px-5 py-2.5" }, [(0, vue_exports.createVNode)("a", {
										href: h.url,
										target: "_blank",
										rel: "noopener",
										class: "font-semibold text-ink",
										title: h.title
									}, "#" + (0, vue_exports.toDisplayString)(h.number), 9, ["href", "title"])]),
									(0, vue_exports.createVNode)("td", {
										class: "px-3 py-2.5 whitespace-nowrap",
										title: (0, vue_exports.unref)(fmtWhen)(h.mergedAt)
									}, (0, vue_exports.toDisplayString)(when(h.mergedAt)), 9, ["title"]),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5" }, (0, vue_exports.toDisplayString)(h.prs === null ? "–" : h.prs.length ? h.prs.length > 6 ? `${h.prs.slice(0, 4).map((n) => `#${n}`).join(", ")} … (${h.prs.length} PRs)` : h.prs.map((n) => `#${n}`).join(", ") : "keine PRs"), 1),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 font-mono text-[12px]" }, (0, vue_exports.toDisplayString)(h.migrations.length ? h.migrations.map((m) => m.slice(0, 4)).join(", ") : "–"), 1),
									(0, vue_exports.createVNode)("td", { class: "px-3 py-2.5 text-right font-mono text-[12px] whitespace-nowrap" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(deployDuration)(h.liveAfterMs)), 1),
									(0, vue_exports.createVNode)("td", { class: "px-5 py-2.5 text-right" }, [h.current ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
										key: 0,
										variant: "ok",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Live ")]),
										_: 1
									})) : (0, vue_exports.unref)(deployingNumbers).has(h.number) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Chip_default, {
										key: 1,
										variant: "pending",
										size: "s"
									}, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)(" Wird deployt ")]),
										_: 1
									})) : (0, vue_exports.createCommentVNode)("", true)])
								]);
							}), 128))])])]))]),
							_: 1
						})
					])) : (0, vue_exports.createCommentVNode)("", true), (0, vue_exports.unref)(dialog) && (0, vue_exports.unref)(data) && ((0, vue_exports.unref)(dialog) === "create" || (0, vue_exports.unref)(data).open) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(DeployDialog_default, {
						key: 2,
						mode: (0, vue_exports.unref)(dialog),
						waiting: (0, vue_exports.unref)(data).waiting ?? [],
						migrations: (0, vue_exports.unref)(data).migrations,
						branches: (0, vue_exports.unref)(data).branches,
						open: (0, vue_exports.unref)(data).open,
						"preset-tickets": (0, vue_exports.unref)(dialog) === "create" ? (0, vue_exports.unref)(presetTickets) : void 0,
						onClose: closeDialog,
						onDone
					}, null, 8, [
						"mode",
						"waiting",
						"migrations",
						"branches",
						"open",
						"preset-tickets"
					])) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/deploy.vue
var _sfc_setup = deploy_vue_vue_type_script_setup_true_lang_default.setup;
deploy_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/deploy.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var deploy_default = deploy_vue_vue_type_script_setup_true_lang_default;

export { deploy_default as default };
//# sourceMappingURL=deploy-Fx2GUbOE.mjs.map

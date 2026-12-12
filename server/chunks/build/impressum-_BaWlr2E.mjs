import { v as vue_exports, u as useSeoMeta, s as server_renderer_exports, D as useRuntimeConfig } from '../virtual/entry.mjs';
import { u as useLegal, L as LegalPage_default, a as LegalValue_default } from './LegalValue-btwHbuLQ.mjs';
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
import './_plugin-vue_export-helper-DjkACiAr.mjs';
import './SiteHeader-Dl256MN7.mjs';
import './nuxt-link-ssr-render-Bman5bA9.mjs';
import './_virtual_public-BZJ5mG-b.mjs';
import './SiteFooter-Bt-0SPjN.mjs';

// app/pages/impressum.vue?vue&type=script&setup=true&lang.ts
var impressum_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "impressum",
	__ssrInlineRender: true,
	setup(__props) {
		useSeoMeta({
			title: "Impressum · EUDEF",
			description: "Impressum der EUDEF – European Defence Force, deutscher Arma 3 MilSim-Clan.",
			robots: "noindex, follow"
		});
		const { info, complete } = useLegal();
		const config = useRuntimeConfig();
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(LegalPage_default, (0, vue_exports.mergeProps)({
				eyebrow: "RECHTLICHES",
				title: "Impressum"
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if (!(0, vue_exports.unref)(complete)) _push(`<p class="rounded-md border border-warn bg-warn-soft p-4 text-warn-text" data-testid="legal-draft"${_scopeId}> Entwurf: Die Angaben in eckigen Klammern fehlen noch und müssen vor dem Go-live in der Server-Konfiguration ergänzt werden. </p>`);
						else _push(`<!---->`);
						_push(`<h2${_scopeId}>Angaben gemäß § 5 DDG</h2><p${_scopeId}> EUDEF – European Defence Force<br${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).name,
							placeholder: "Vor- und Nachname der verantwortlichen Person bzw. Name des Vereins"
						}, null, _parent, _scopeId));
						_push(`<br${_scopeId}>`);
						if ((0, vue_exports.unref)(info).representative) _push(`<!--[--> vertreten durch ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).representative)}<br${_scopeId}><!--]-->`);
						else _push(`<!---->`);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).street,
							placeholder: "Straße und Hausnummer"
						}, null, _parent, _scopeId));
						_push(`<br${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).city,
							placeholder: "PLZ und Ort"
						}, null, _parent, _scopeId));
						_push(`<br${_scopeId}> ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).country)}</p>`);
						if ((0, vue_exports.unref)(info).register) _push(`<p${_scopeId}> Registereintrag: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).register)}</p>`);
						else _push(`<!---->`);
						_push(`<h2${_scopeId}>Kontakt</h2><p${_scopeId}> E-Mail: `);
						if ((0, vue_exports.unref)(info).email) _push(`<a${(0, server_renderer_exports.ssrRenderAttr)("href", `mailto:${(0, vue_exports.unref)(info).email}`)}${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).email)}</a>`);
						else _push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: "",
							placeholder: "E-Mail-Adresse"
						}, null, _parent, _scopeId));
						if ((0, vue_exports.unref)(info).phone) _push(`<!--[--><br${_scopeId}>Telefon: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).phone)}<!--]-->`);
						else _push(`<!---->`);
						if ((0, vue_exports.unref)(config).public.discordInvite) _push(`<!--[--><br${_scopeId}>Discord: <a${(0, server_renderer_exports.ssrRenderAttr)("href", (0, vue_exports.unref)(config).public.discordInvite)} target="_blank" rel="noopener noreferrer"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(config).public.discordInvite)}</a><!--]-->`);
						else _push(`<!---->`);
						_push(`</p><h2${_scopeId}>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</h2><p${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).representative || (0, vue_exports.unref)(info).name,
							placeholder: "Vor- und Nachname"
						}, null, _parent, _scopeId));
						_push(`, Anschrift wie oben. </p><h2${_scopeId}>Hinweise</h2><p${_scopeId}> Diese Website ist ein nicht kommerzielles Community-Projekt einer Arma-3-Spielgemeinschaft. Arma 3 ist eine Marke von Bohemia Interactive a.s., Discord eine Marke von Discord Inc.; wir stehen mit beiden in keiner Verbindung. </p><p${_scopeId}> Für Inhalte externer Seiten, auf die wir verlinken, sind deren Betreiber verantwortlich. Erfahren wir von rechtswidrigen Inhalten auf verlinkten Seiten, entfernen wir den Link. </p>`);
					} else return [
						!(0, vue_exports.unref)(complete) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 0,
							class: "rounded-md border border-warn bg-warn-soft p-4 text-warn-text",
							"data-testid": "legal-draft"
						}, " Entwurf: Die Angaben in eckigen Klammern fehlen noch und müssen vor dem Go-live in der Server-Konfiguration ergänzt werden. ")) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)("h2", null, "Angaben gemäß § 5 DDG"),
						(0, vue_exports.createVNode)("p", null, [
							(0, vue_exports.createTextVNode)(" EUDEF – European Defence Force"),
							(0, vue_exports.createVNode)("br"),
							(0, vue_exports.createVNode)(LegalValue_default, {
								value: (0, vue_exports.unref)(info).name,
								placeholder: "Vor- und Nachname der verantwortlichen Person bzw. Name des Vereins"
							}, null, 8, ["value"]),
							(0, vue_exports.createVNode)("br"),
							(0, vue_exports.unref)(info).representative ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" vertreten durch " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).representative), 1), (0, vue_exports.createVNode)("br")], 64)) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)(LegalValue_default, {
								value: (0, vue_exports.unref)(info).street,
								placeholder: "Straße und Hausnummer"
							}, null, 8, ["value"]),
							(0, vue_exports.createVNode)("br"),
							(0, vue_exports.createVNode)(LegalValue_default, {
								value: (0, vue_exports.unref)(info).city,
								placeholder: "PLZ und Ort"
							}, null, 8, ["value"]),
							(0, vue_exports.createVNode)("br"),
							(0, vue_exports.createTextVNode)(" " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).country), 1)
						]),
						(0, vue_exports.unref)(info).register ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", { key: 1 }, " Registereintrag: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).register), 1)) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)("h2", null, "Kontakt"),
						(0, vue_exports.createVNode)("p", null, [
							(0, vue_exports.createTextVNode)(" E-Mail: "),
							(0, vue_exports.unref)(info).email ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("a", {
								key: 0,
								href: `mailto:${(0, vue_exports.unref)(info).email}`
							}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).email), 9, ["href"])) : ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(LegalValue_default, {
								key: 1,
								value: "",
								placeholder: "E-Mail-Adresse"
							})),
							(0, vue_exports.unref)(info).phone ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 2 }, [(0, vue_exports.createVNode)("br"), (0, vue_exports.createTextVNode)("Telefon: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).phone), 1)], 64)) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.unref)(config).public.discordInvite ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 3 }, [
								(0, vue_exports.createVNode)("br"),
								(0, vue_exports.createTextVNode)("Discord: "),
								(0, vue_exports.createVNode)("a", {
									href: (0, vue_exports.unref)(config).public.discordInvite,
									target: "_blank",
									rel: "noopener noreferrer"
								}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(config).public.discordInvite), 9, ["href"])
							], 64)) : (0, vue_exports.createCommentVNode)("", true)
						]),
						(0, vue_exports.createVNode)("h2", null, "Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV"),
						(0, vue_exports.createVNode)("p", null, [(0, vue_exports.createVNode)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).representative || (0, vue_exports.unref)(info).name,
							placeholder: "Vor- und Nachname"
						}, null, 8, ["value"]), (0, vue_exports.createTextVNode)(", Anschrift wie oben. ")]),
						(0, vue_exports.createVNode)("h2", null, "Hinweise"),
						(0, vue_exports.createVNode)("p", null, " Diese Website ist ein nicht kommerzielles Community-Projekt einer Arma-3-Spielgemeinschaft. Arma 3 ist eine Marke von Bohemia Interactive a.s., Discord eine Marke von Discord Inc.; wir stehen mit beiden in keiner Verbindung. "),
						(0, vue_exports.createVNode)("p", null, " Für Inhalte externer Seiten, auf die wir verlinken, sind deren Betreiber verantwortlich. Erfahren wir von rechtswidrigen Inhalten auf verlinkten Seiten, entfernen wir den Link. ")
					];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/impressum.vue
var _sfc_setup = impressum_vue_vue_type_script_setup_true_lang_default.setup;
impressum_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/impressum.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var impressum_default = impressum_vue_vue_type_script_setup_true_lang_default;

export { impressum_default as default };
//# sourceMappingURL=impressum-_BaWlr2E.mjs.map

import { s as ssrRenderNuxtLink } from './nuxt-link-ssr-render-NO8QLTlM.mjs';
import { P as PortalPage_default } from './PortalPage-BZ_6bPDc.mjs';
import { a as fmtQuota, f as fmtSize } from './db-usage-CQJJ3EMh.mjs';
import { v as vue_exports, u as useSeoMeta, af as jobTruncate, aj as jobsTile, s as server_renderer_exports, a2 as deployWhen, f as ssrRenderList, N as NuxtLink, r as renderList, ae as jobClock } from '../virtual/entry.mjs';
import { u as useFetch, L as Label_default, G as Glyph_default } from './Glyph-BlTatmFn.mjs';
import { d as devDeployChip } from './useNotifications-CSfZ-Y-9.mjs';
import { C as Card_default } from './Card-09W1wTL0.mjs';
import { a as apiError, b as fmtSlotTime } from './format-D9GGgBv1.mjs';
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

// app/components/dev/Tile.vue?vue&type=script&setup=true&lang.ts
var Tile_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "Tile",
	__ssrInlineRender: true,
	props: {
		to: {},
		label: {},
		value: {},
		sub: {},
		state: {}
	},
	setup(__props) {
		const EDGE = {
			ok: "border-l-ok-text",
			warn: "border-l-warn",
			err: "border-l-danger-text",
			run: "border-l-accent"
		};
		return (_ctx, _push, _parent, _attrs) => {
			_push(ssrRenderNuxtLink(NuxtLink, (0, vue_exports.mergeProps)({
				to: __props.to,
				class: ["flex min-w-0 flex-col gap-1.5 rounded-md border border-l-[3px] border-line bg-surface-200 px-4 py-3.5 text-inherit no-underline hover:border-accent", EDGE[__props.state ?? "ok"]],
				"data-testid": "dev-tile"
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
							default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
								if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)(__props.label)}`);
								else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.label), 1)];
							}),
							_: 1
						}, _parent, _scopeId));
						_push(`<span class="font-display text-[30px] leading-none font-bold text-ink uppercase"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.value)}</span>`);
						if (__props.sub) _push(`<span class="text-[12px] leading-[1.4] break-words text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(__props.sub)}</span>`);
						else _push(`<!---->`);
					} else return [
						(0, vue_exports.createVNode)(Label_default, null, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(__props.label), 1)]),
							_: 1
						}),
						(0, vue_exports.createVNode)("span", { class: "font-display text-[30px] leading-none font-bold text-ink uppercase" }, (0, vue_exports.toDisplayString)(__props.value), 1),
						__props.sub ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("span", {
							key: 0,
							class: "text-[12px] leading-[1.4] break-words text-ink-muted"
						}, (0, vue_exports.toDisplayString)(__props.sub), 1)) : (0, vue_exports.createCommentVNode)("", true)
					];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/components/dev/Tile.vue
var _sfc_setup$1 = Tile_vue_vue_type_script_setup_true_lang_default.setup;
Tile_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/Tile.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var Tile_default = Object.assign(Tile_vue_vue_type_script_setup_true_lang_default, { __name: "DevTile" });
// app/pages/entwickler/index.vue?vue&type=script&setup=true&lang.ts
var index_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "index",
	__ssrInlineRender: true,
	async setup(__props) {
		let __temp, __restore;
		useSeoMeta({
			title: "Übersicht · Entwicklerportal · EUDEF",
			robots: "noindex"
		});
		const { data, error } = ([__temp, __restore] = (0, vue_exports.withAsyncContext)(() => useFetch("/api/dev/overview", "$HrgPXL0vM9")), __temp = await __temp, __restore(), __temp);
		const deploy = (0, vue_exports.computed)(() => {
			const d = data.value?.deploy;
			return d && !("error" in d) ? d : null;
		});
		const deployError = (0, vue_exports.computed)(() => {
			const d = data.value?.deploy;
			return d && "error" in d ? d.error : null;
		});
		const deployChip = (0, vue_exports.computed)(() => devDeployChip(deploy.value));
		const errors = (0, vue_exports.computed)(() => {
			const e = data.value?.errors;
			return e && !("error" in e) ? e : null;
		});
		const sinceLive = (0, vue_exports.computed)(() => errors.value?.live.number ? `#${errors.value.live.number}` : "dem Deploy");
		const dbSum = (0, vue_exports.computed)(() => {
			const d = data.value?.db;
			return d && !("error" in d) ? d : null;
		});
		const dbError = (0, vue_exports.computed)(() => {
			const d = data.value?.db;
			return d && "error" in d ? d.error : null;
		});
		const dbTile = (0, vue_exports.computed)(() => {
			const d = dbSum.value;
			if (!d) return {
				value: "–",
				state: "err",
				sub: dbError.value ?? ""
			};
			const m = d.migrations;
			const state = m.skipped || m.unknown || d.share !== null && d.share >= 1 ? "err" : m.pending || d.share !== null && d.share >= .8 ? "warn" : "ok";
			const quota = d.share !== null && d.quota.dbMb ? `${Math.round(d.share * 100)} % von ${fmtQuota(d.quota.dbMb)}` : "Kontingent nicht hinterlegt";
			const top = d.top ? ` · ${d.top.label} ${Math.round(d.top.share * 100)} %` : "";
			return {
				value: fmtSize(d.totalBytes),
				state,
				sub: `${quota}${top}`
			};
		});
		const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
		const todos = (0, vue_exports.computed)(() => {
			const g = data.value?.github;
			if (!g) return [];
			const out = [];
			const d = deploy.value;
			const at = (iso) => deployWhen(iso, /* @__PURE__ */ new Date());
			if (deployError.value) out.push({
				state: "err",
				to: "/entwickler/deploy",
				title: "Deploy-Stand lässt sich nicht abfragen",
				text: deployError.value
			});
			if (d?.scene === "stuck") out.push({
				state: "warn",
				to: "/entwickler/deploy",
				title: `Plesk hat #${d.deploying ?? "?"} nicht geholt`,
				text: `Das Paket liegt seit ${at(d.packageAt)} bereit, das Portal läuft noch mit ${d.liveNumber ? `#${d.liveNumber}` : "dem alten Stand"}. In Plesk „Jetzt Pull“ und „Jetzt bereitstellen“.`
			});
			if (d?.scene === "failed") out.push({
				state: "err",
				to: "/entwickler/deploy",
				title: `Deploy #${d.deploying ?? "?"} fehlgeschlagen`,
				text: "Der Workflow hat das Paket nicht gebaut. Das Portal läuft weiter mit dem alten Stand."
			});
			if (d && (d.scene === "waiting" || d.scene === "pr") && d.waiting) out.push({
				state: "warn",
				to: "/entwickler/deploy",
				title: `${pl(d.waiting, "PR wartet", "PRs warten")} auf den Deploy`,
				text: d.open ? `Deploy-PR #${d.open} ist offen.` : d.migrations.length ? `Bringt ${d.migrations.length === 1 ? "Migration" : "Migrationen"} ${d.migrations.join(", ")} mit.` : "Ohne Migration."
			});
			const j = data.value?.jobs;
			if (j) {
				const clock = (iso) => jobClock(new Date(iso), new Date(j.now));
				if (j.tick === "late" && j.tickAt) out.push({
					state: "err",
					to: "/entwickler/jobs",
					title: "Takt läuft nicht",
					text: `Seit ${clock(j.tickAt)} kein Takt: Die Hintergrund-Jobs laufen nicht. Cronjob auf /api/cron/tick bzw. den Prozess prüfen.`
				});
				for (const f of j.failing) {
					const since = f.since ? ` Seit ${clock(f.since)}${f.count > 1 ? `, ${f.count} Fehlversuche` : ""}.` : "";
					out.push({
						state: "err",
						to: "/entwickler/jobs",
						title: `Job ${f.name} scheitert`,
						text: `${jobTruncate(f.error, 160)}${since} Nächster Versuch ${clock(f.next)}.`
					});
				}
			}
			const er = errors.value;
			if (er) {
				for (const f of er.freshGroups) out.push({
					state: "err",
					to: `/entwickler/fehler?g=${f.id}`,
					title: `Neuer Fehler seit Deploy ${sinceLive.value}`,
					text: `${f.title} (${f.file ?? f.location}), ${f.count}× bei ${pl(f.people, "Person", "Personen")}.`
				});
				const older = er.open - er.fresh;
				if (older > 0) out.push({
					state: "warn",
					to: "/entwickler/fehler",
					title: `${pl(older, "offene Fehlergruppe", "offene Fehlergruppen")}`,
					text: "Ansehen und ein Ticket anlegen, ignorieren oder als behoben markieren."
				});
			}
			const db = dbSum.value;
			if (dbError.value) out.push({
				state: "err",
				to: "/entwickler/datenbank",
				title: "Datenbank lässt sich nicht messen",
				text: dbError.value
			});
			if (db) {
				const m = db.migrations;
				if (m.skipped) out.push({
					state: "err",
					to: "/entwickler/datenbank?tab=migrationen",
					title: `${pl(m.skipped, "Migration übersprungen", "Migrationen übersprungen")}`,
					text: "Drizzle spielt sie nie mehr ein (älter als die jüngste eingespielte). Neu erzeugen oder von Hand einspielen."
				});
				if (m.unknown) out.push({
					state: "err",
					to: "/entwickler/datenbank?tab=migrationen",
					title: `${pl(m.unknown, "Migration", "Migrationen")} in der Datenbank, die der Code nicht kennt`,
					text: "Die Datenbank ist weiter als der laufende Stand (Paket zurückgerollt?)."
				});
				if (m.pending) out.push({
					state: "warn",
					to: "/entwickler/datenbank?tab=migrationen",
					title: `${pl(m.pending, "Migration", "Migrationen")} nicht eingespielt`,
					text: `Der Code erwartet ${m.expected}, eingespielt sind ${m.matched}. Sie laufen beim nächsten Start.`
				});
				if (db.share !== null && db.share >= .8 && db.quota.dbMb) out.push({
					state: db.share >= 1 ? "err" : "warn",
					to: "/entwickler/datenbank",
					title: `Datenbank zu ${Math.round(db.share * 100)} % voll`,
					text: `${fmtSize(db.totalBytes)} von ${fmtQuota(db.quota.dbMb)}.${db.weeksLeft !== null && db.weeksLeft > 0 ? ` Reicht noch etwa ${pl(db.weeksLeft, "Woche", "Wochen")}.` : ""} Galerie-Papierkorb kürzer stellen oder das Kontingent erhöhen.`
				});
			}
			for (const e of g.errors) out.push({
				state: "err",
				to: "/entwickler/github",
				title: `GitHub: ${e.theme} lässt sich nicht abfragen`,
				text: e.error
			});
			const f = data.value?.flags;
			for (const c of f?.cleanup ?? []) out.push({
				state: "warn",
				to: "/entwickler/schalter",
				title: `Schalter ${c.key} seit 14 Tagen für alle`,
				text: `${c.title}: ohne offene Rückmeldung. Schalter im Code ausbauen?`
			});
			if (f?.openFeedback) out.push({
				state: "warn",
				to: "/entwickler/tickets",
				title: `${pl(f.openFeedback, "offene Rückmeldung", "offene Rückmeldungen")} zur Beta`,
				text: "FED-Tickets zu Feature-Schaltern unter 09 Tickets."
			});
			const rules = data.value?.rules;
			if (rules && "error" in rules) out.push({
				state: "err",
				to: "/entwickler/rechenregeln",
				title: "Rechenregeln lassen sich nicht vergleichen",
				text: rules.error
			});
			else if (rules) for (const r of rules.rules) {
				if (r.missing) out.push({
					state: "err",
					to: "/entwickler/rechenregeln",
					title: `${r.title}: Version ${r.missing} fehlt im Code`,
					text: `Es zählt Version ${r.active} (Standard aus dem Code).`
				});
				if (r.cleanup) out.push({
					state: "warn",
					to: "/entwickler/rechenregeln",
					title: `${r.title}: Version ${r.compare} ausbauen`,
					text: `Version ${r.active} zählt seit 14 Tagen ohne Zurückschalten. Alte Version im Code entfernen.`
				});
				else if (r.mode === "shadow") out.push({
					state: "warn",
					to: "/entwickler/rechenregeln",
					title: `${r.title}: Version ${r.compare} im Schatten`,
					text: r.changed ? `${pl(r.changed, "Mitglied weicht", "Mitglieder weichen")} ab. Vergleichen und umschalten, wenn es passt.` : "Keine Abweichung zur zählenden Version."
				});
			}
			const pr = data.value?.presence;
			if (pr?.old) out.push({
				state: "warn",
				to: "/entwickler/im-portal",
				title: `${pl(pr.old, "Person läuft", "Personen laufen")} noch mit dem alten Stand`,
				text: "Unter 11 Im Portal zum Neuladen auffordern."
			});
			if (g.notInChangelog) out.push({
				state: "warn",
				to: "/portal/changelog/redaktion?tab=eingang",
				title: `${g.notInChangelog} ${g.notInChangelog === 1 ? "Änderung" : "Änderungen"} nicht im Changelog`,
				text: "Im Eingang der Redaktion übernehmen oder als intern markieren."
			});
			return out;
		});
		const jobs = (0, vue_exports.computed)(() => {
			const j = data.value?.jobs;
			return j ? jobsTile({
				total: j.total,
				failing: j.failing.map((f) => ({
					name: f.name,
					since: f.since ? new Date(f.since) : null
				})),
				tickAt: j.tickAt ? new Date(j.tickAt) : null
			}, new Date(j.now)) : null;
		});
		const RULE_SHORT = {
			hours: "Stunden",
			promotion: "Beförderung"
		};
		const rulesTile = (0, vue_exports.computed)(() => {
			const r = data.value?.rules;
			if (!r) return null;
			if ("error" in r) return {
				value: "–",
				state: "err",
				sub: "Vergleich fehlgeschlagen"
			};
			const shadow = r.rules.filter((x) => x.mode === "shadow");
			const switched = r.rules.filter((x) => x.mode === "switched");
			const short = (x) => RULE_SHORT[x.key] ?? x.title;
			const open = [shadow.length ? `im Schatten: ${shadow.map((x) => `${short(x)} V${x.compare}`).join(", ")}` : "", switched.length ? `umgeschaltet: ${switched.map((x) => `${short(x)} V${x.active} (Rückfall V${x.compare})`).join(", ")}` : ""].filter(Boolean);
			return {
				value: open.length ? shadow.length + switched.length : "aktuell",
				state: r.rules.some((x) => x.missing) ? "err" : shadow.length || r.rules.some((x) => x.cleanup) ? "warn" : "ok",
				sub: open.length ? open.join(" · ") : r.rules.map((x) => `${short(x)} V${x.active}`).join(" · ")
			};
		});
		const DOT = {
			ok: "bg-ok-text",
			warn: "bg-warn",
			err: "bg-danger-text"
		};
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(PortalPage_default, (0, vue_exports.mergeProps)({ title: "Übersicht" }, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if ((0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data)) _push(`<p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message)}</p>`);
						else if ((0, vue_exports.unref)(data)) {
							_push(`<div class="flex flex-col gap-5"${_scopeId}><p class="m-0 max-w-[760px] text-[14px] text-ink-soft"${_scopeId}> Getrennt vom Einsatzportal, nur für Superuser. Hier steht alles, was das <b class="text-ink"${_scopeId}>Live-Portal</b> betrifft: was läuft, was wartet, was kaputt ist. </p><div class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Tile_default, {
								to: "/entwickler/deploy",
								label: "Live",
								value: (0, vue_exports.unref)(deploy)?.liveNumber ? `#${(0, vue_exports.unref)(deploy).liveNumber}` : "–",
								state: !(0, vue_exports.unref)(deploy) ? "err" : (0, vue_exports.unref)(deployChip)?.state === "off" ? "warn" : (0, vue_exports.unref)(deployChip)?.state ?? "ok",
								sub: (0, vue_exports.unref)(deploy) ? ((0, vue_exports.unref)(deployChip)?.text ?? "") + ((0, vue_exports.unref)(deploy).startedAt && (0, vue_exports.unref)(deploy).scene !== "unknown" ? ` · seit ${(0, vue_exports.unref)(deployWhen)((0, vue_exports.unref)(deploy).startedAt, /* @__PURE__ */ new Date())}` : "") : (0, vue_exports.unref)(deployError) ?? ""
							}, null, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Tile_default, {
								to: "/entwickler/deploy",
								label: "Wartet auf Deploy",
								value: (0, vue_exports.unref)(deploy)?.waiting === null || !(0, vue_exports.unref)(deploy) ? "–" : (0, vue_exports.unref)(deploy).waiting === 1 ? "1 PR" : `${(0, vue_exports.unref)(deploy).waiting} PRs`,
								state: (0, vue_exports.unref)(deploy)?.waiting ? "warn" : "ok",
								sub: !(0, vue_exports.unref)(deploy) ? "" : (0, vue_exports.unref)(deploy).waiting ? (0, vue_exports.unref)(deploy).migrations.length ? `mit Migration ${(0, vue_exports.unref)(deploy).migrations.map((m) => m.slice(0, 4)).join(", ")}` : "ohne Migration" : "main ist live"
							}, null, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Tile_default, {
								to: "/entwickler/fehler",
								label: "Fehler 24 h",
								value: (0, vue_exports.unref)(errors) ? (0, vue_exports.unref)(errors).events24h : "–",
								state: !(0, vue_exports.unref)(errors) ? "warn" : (0, vue_exports.unref)(errors).open ? "err" : "ok",
								sub: !(0, vue_exports.unref)(errors) ? "Fehlerprotokoll lässt sich nicht lesen" : (0, vue_exports.unref)(errors).open ? `${pl((0, vue_exports.unref)(errors).open, "offene Gruppe", "offene Gruppen")}${(0, vue_exports.unref)(errors).fresh ? `, ${(0, vue_exports.unref)(errors).fresh} neu seit ${(0, vue_exports.unref)(sinceLive)}` : ""}` : "keine offenen Gruppen"
							}, null, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Tile_default, {
								to: "/entwickler/github",
								label: "GitHub",
								value: `${(0, vue_exports.unref)(data).github.repos} ${(0, vue_exports.unref)(data).github.repos === 1 ? "Repo" : "Repos"}`,
								state: (0, vue_exports.unref)(data).github.errors.length ? "err" : (0, vue_exports.unref)(data).github.pending.length ? "warn" : "ok",
								sub: [`${(0, vue_exports.unref)(data).github.notInChangelog} nicht im Changelog`, ...(0, vue_exports.unref)(data).github.pending.map((p) => `${p.theme}: ${p.count} nicht live`)].join(" · ")
							}, null, _parent, _scopeId));
							if ((0, vue_exports.unref)(jobs)) _push((0, server_renderer_exports.ssrRenderComponent)(Tile_default, {
								to: "/entwickler/jobs",
								label: "Jobs",
								value: (0, vue_exports.unref)(jobs).value,
								state: (0, vue_exports.unref)(jobs).state,
								sub: (0, vue_exports.unref)(jobs).sub
							}, null, _parent, _scopeId));
							else _push(`<!---->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Tile_default, {
								to: "/entwickler/datenbank",
								label: "Datenbank",
								value: (0, vue_exports.unref)(dbTile).value,
								state: (0, vue_exports.unref)(dbTile).state,
								sub: (0, vue_exports.unref)(dbTile).sub
							}, null, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Tile_default, {
								to: "/entwickler/schalter",
								label: "Feature-Schalter",
								value: `${(0, vue_exports.unref)(data).flags.inTest} im Test`,
								state: "ok",
								sub: `Tester: ${(0, vue_exports.unref)(data).flags.testers} ${(0, vue_exports.unref)(data).flags.testers === 1 ? "Person" : "Personen"}`
							}, null, _parent, _scopeId));
							if ((0, vue_exports.unref)(rulesTile)) _push((0, server_renderer_exports.ssrRenderComponent)(Tile_default, {
								to: "/entwickler/rechenregeln",
								label: "Rechenregeln",
								value: (0, vue_exports.unref)(rulesTile).value,
								state: (0, vue_exports.unref)(rulesTile).state,
								sub: (0, vue_exports.unref)(rulesTile).sub
							}, null, _parent, _scopeId));
							else _push(`<!---->`);
							if ((0, vue_exports.unref)(data).presence) _push((0, server_renderer_exports.ssrRenderComponent)(Tile_default, {
								to: "/entwickler/im-portal",
								label: "Im Portal",
								value: `${(0, vue_exports.unref)(data).presence.online} online`,
								state: (0, vue_exports.unref)(data).presence.old ? "warn" : "ok",
								sub: `${(0, vue_exports.unref)(data).presence.idle} abwesend${(0, vue_exports.unref)(data).presence.old ? ` · ${(0, vue_exports.unref)(data).presence.old} auf altem Stand` : ""}`
							}, null, _parent, _scopeId));
							else _push(`<!---->`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Tile_default, {
								to: "/entwickler/ansicht",
								label: "Als Mitglied ansehen",
								value: (0, vue_exports.unref)(data).viewAs.week,
								sub: `${(0, vue_exports.unref)(data).viewAs.week === 1 ? "Ansicht" : "Ansichten"} in 7 Tagen`
							}, null, _parent, _scopeId));
							_push(`</div><div class="grid gap-4 min-[1100px]:grid-cols-2"${_scopeId}>`);
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, null, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push(`<div class="flex items-center justify-between border-b border-line px-5 py-3"${_scopeId}>`);
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`BRAUCHT AUFMERKSAMKEIT`);
												else return [(0, vue_exports.createTextVNode)("BRAUCHT AUFMERKSAMKEIT")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<span class="text-[12px] text-ink-dim"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(todos).length)} offen</span></div>`);
										if (!(0, vue_exports.unref)(todos).length) _push(`<p class="m-0 px-5 py-4 text-[14px] text-ink-muted"${_scopeId}> Nichts offen. </p>`);
										else _push(`<!---->`);
										_push(`<!--[-->`);
										ssrRenderList((0, vue_exports.unref)(todos), (t, i) => {
											_push(ssrRenderNuxtLink(NuxtLink, {
												key: i,
												to: t.to,
												class: "flex items-start gap-3 border-t border-line px-5 py-3 text-inherit no-underline first-of-type:border-t-0 hover:bg-surface-300",
												"data-testid": "dev-todo"
											}, {
												default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
													if (_push) {
														_push(`<span class="${(0, server_renderer_exports.ssrRenderClass)([DOT[t.state], "mt-1.5 size-2.5 shrink-0 rounded-full"])}"${_scopeId}></span><span class="flex min-w-0 flex-1 flex-col text-[13px] text-ink-muted"${_scopeId}><b class="text-[14px] font-semibold text-ink"${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(t.title)}</b>${(0, server_renderer_exports.ssrInterpolate)(t.text)}</span><span class="font-mono text-[11px] tracking-[0.08em] text-accent-text"${_scopeId}>ÖFFNEN `);
														_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "arrow-right" }, null, _parent, _scopeId));
														_push(`</span>`);
													} else return [
														(0, vue_exports.createVNode)("span", { class: ["mt-1.5 size-2.5 shrink-0 rounded-full", DOT[t.state]] }, null, 2),
														(0, vue_exports.createVNode)("span", { class: "flex min-w-0 flex-1 flex-col text-[13px] text-ink-muted" }, [(0, vue_exports.createVNode)("b", { class: "text-[14px] font-semibold text-ink" }, (0, vue_exports.toDisplayString)(t.title), 1), (0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(t.text), 1)]),
														(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] tracking-[0.08em] text-accent-text" }, [(0, vue_exports.createTextVNode)("ÖFFNEN "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })])
													];
												}),
												_: 2
											}, _parent, _scopeId));
										});
										_push(`<!--]-->`);
									} else return [
										(0, vue_exports.createVNode)("div", { class: "flex items-center justify-between border-b border-line px-5 py-3" }, [(0, vue_exports.createVNode)(Label_default, null, {
											default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("BRAUCHT AUFMERKSAMKEIT")]),
											_: 1
										}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(todos).length) + " offen", 1)]),
										!(0, vue_exports.unref)(todos).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
											key: 0,
											class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
										}, " Nichts offen. ")) : (0, vue_exports.createCommentVNode)("", true),
										((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(todos), (t, i) => {
											return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(NuxtLink, {
												key: i,
												to: t.to,
												class: "flex items-start gap-3 border-t border-line px-5 py-3 text-inherit no-underline first-of-type:border-t-0 hover:bg-surface-300",
												"data-testid": "dev-todo"
											}, {
												default: (0, vue_exports.withCtx)(() => [
													(0, vue_exports.createVNode)("span", { class: ["mt-1.5 size-2.5 shrink-0 rounded-full", DOT[t.state]] }, null, 2),
													(0, vue_exports.createVNode)("span", { class: "flex min-w-0 flex-1 flex-col text-[13px] text-ink-muted" }, [(0, vue_exports.createVNode)("b", { class: "text-[14px] font-semibold text-ink" }, (0, vue_exports.toDisplayString)(t.title), 1), (0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(t.text), 1)]),
													(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] tracking-[0.08em] text-accent-text" }, [(0, vue_exports.createTextVNode)("ÖFFNEN "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })])
												]),
												_: 2
											}, 1032, ["to"]);
										}), 128))
									];
								}),
								_: 1
							}, _parent, _scopeId));
							_push((0, server_renderer_exports.ssrRenderComponent)(Card_default, { class: "flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft" }, {
								default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
									if (_push) {
										_push((0, server_renderer_exports.ssrRenderComponent)(Label_default, null, {
											default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
												if (_push) _push(`STAND`);
												else return [(0, vue_exports.createTextVNode)("STAND")];
											}),
											_: 1
										}, _parent, _scopeId));
										_push(`<p class="m-0"${_scopeId}> GitHub zuletzt abgefragt: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(data).github.fetchedAt ? (0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).github.fetchedAt) : "–")} (höchstens alle 10 Minuten je Repo). </p>`);
									} else return [(0, vue_exports.createVNode)(Label_default, null, {
										default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("STAND")]),
										_: 1
									}), (0, vue_exports.createVNode)("p", { class: "m-0" }, " GitHub zuletzt abgefragt: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).github.fetchedAt ? (0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).github.fetchedAt) : "–") + " (höchstens alle 10 Minuten je Repo). ", 1)];
								}),
								_: 1
							}, _parent, _scopeId));
							_push(`</div></div>`);
						} else _push(`<!---->`);
					} else return [(0, vue_exports.unref)(error) && !(0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
						key: 0,
						class: "m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
					}, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(apiError)((0, vue_exports.unref)(error)).message), 1)) : (0, vue_exports.unref)(data) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("div", {
						key: 1,
						class: "flex flex-col gap-5"
					}, [
						(0, vue_exports.createVNode)("p", { class: "m-0 max-w-[760px] text-[14px] text-ink-soft" }, [
							(0, vue_exports.createTextVNode)(" Getrennt vom Einsatzportal, nur für Superuser. Hier steht alles, was das "),
							(0, vue_exports.createVNode)("b", { class: "text-ink" }, "Live-Portal"),
							(0, vue_exports.createTextVNode)(" betrifft: was läuft, was wartet, was kaputt ist. ")
						]),
						(0, vue_exports.createVNode)("div", { class: "grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3" }, [
							(0, vue_exports.createVNode)(Tile_default, {
								to: "/entwickler/deploy",
								label: "Live",
								value: (0, vue_exports.unref)(deploy)?.liveNumber ? `#${(0, vue_exports.unref)(deploy).liveNumber}` : "–",
								state: !(0, vue_exports.unref)(deploy) ? "err" : (0, vue_exports.unref)(deployChip)?.state === "off" ? "warn" : (0, vue_exports.unref)(deployChip)?.state ?? "ok",
								sub: (0, vue_exports.unref)(deploy) ? ((0, vue_exports.unref)(deployChip)?.text ?? "") + ((0, vue_exports.unref)(deploy).startedAt && (0, vue_exports.unref)(deploy).scene !== "unknown" ? ` · seit ${(0, vue_exports.unref)(deployWhen)((0, vue_exports.unref)(deploy).startedAt, /* @__PURE__ */ new Date())}` : "") : (0, vue_exports.unref)(deployError) ?? ""
							}, null, 8, [
								"value",
								"state",
								"sub"
							]),
							(0, vue_exports.createVNode)(Tile_default, {
								to: "/entwickler/deploy",
								label: "Wartet auf Deploy",
								value: (0, vue_exports.unref)(deploy)?.waiting === null || !(0, vue_exports.unref)(deploy) ? "–" : (0, vue_exports.unref)(deploy).waiting === 1 ? "1 PR" : `${(0, vue_exports.unref)(deploy).waiting} PRs`,
								state: (0, vue_exports.unref)(deploy)?.waiting ? "warn" : "ok",
								sub: !(0, vue_exports.unref)(deploy) ? "" : (0, vue_exports.unref)(deploy).waiting ? (0, vue_exports.unref)(deploy).migrations.length ? `mit Migration ${(0, vue_exports.unref)(deploy).migrations.map((m) => m.slice(0, 4)).join(", ")}` : "ohne Migration" : "main ist live"
							}, null, 8, [
								"value",
								"state",
								"sub"
							]),
							(0, vue_exports.createVNode)(Tile_default, {
								to: "/entwickler/fehler",
								label: "Fehler 24 h",
								value: (0, vue_exports.unref)(errors) ? (0, vue_exports.unref)(errors).events24h : "–",
								state: !(0, vue_exports.unref)(errors) ? "warn" : (0, vue_exports.unref)(errors).open ? "err" : "ok",
								sub: !(0, vue_exports.unref)(errors) ? "Fehlerprotokoll lässt sich nicht lesen" : (0, vue_exports.unref)(errors).open ? `${pl((0, vue_exports.unref)(errors).open, "offene Gruppe", "offene Gruppen")}${(0, vue_exports.unref)(errors).fresh ? `, ${(0, vue_exports.unref)(errors).fresh} neu seit ${(0, vue_exports.unref)(sinceLive)}` : ""}` : "keine offenen Gruppen"
							}, null, 8, [
								"value",
								"state",
								"sub"
							]),
							(0, vue_exports.createVNode)(Tile_default, {
								to: "/entwickler/github",
								label: "GitHub",
								value: `${(0, vue_exports.unref)(data).github.repos} ${(0, vue_exports.unref)(data).github.repos === 1 ? "Repo" : "Repos"}`,
								state: (0, vue_exports.unref)(data).github.errors.length ? "err" : (0, vue_exports.unref)(data).github.pending.length ? "warn" : "ok",
								sub: [`${(0, vue_exports.unref)(data).github.notInChangelog} nicht im Changelog`, ...(0, vue_exports.unref)(data).github.pending.map((p) => `${p.theme}: ${p.count} nicht live`)].join(" · ")
							}, null, 8, [
								"value",
								"state",
								"sub"
							]),
							(0, vue_exports.unref)(jobs) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Tile_default, {
								key: 0,
								to: "/entwickler/jobs",
								label: "Jobs",
								value: (0, vue_exports.unref)(jobs).value,
								state: (0, vue_exports.unref)(jobs).state,
								sub: (0, vue_exports.unref)(jobs).sub
							}, null, 8, [
								"value",
								"state",
								"sub"
							])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)(Tile_default, {
								to: "/entwickler/datenbank",
								label: "Datenbank",
								value: (0, vue_exports.unref)(dbTile).value,
								state: (0, vue_exports.unref)(dbTile).state,
								sub: (0, vue_exports.unref)(dbTile).sub
							}, null, 8, [
								"value",
								"state",
								"sub"
							]),
							(0, vue_exports.createVNode)(Tile_default, {
								to: "/entwickler/schalter",
								label: "Feature-Schalter",
								value: `${(0, vue_exports.unref)(data).flags.inTest} im Test`,
								state: "ok",
								sub: `Tester: ${(0, vue_exports.unref)(data).flags.testers} ${(0, vue_exports.unref)(data).flags.testers === 1 ? "Person" : "Personen"}`
							}, null, 8, ["value", "sub"]),
							(0, vue_exports.unref)(rulesTile) ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Tile_default, {
								key: 1,
								to: "/entwickler/rechenregeln",
								label: "Rechenregeln",
								value: (0, vue_exports.unref)(rulesTile).value,
								state: (0, vue_exports.unref)(rulesTile).state,
								sub: (0, vue_exports.unref)(rulesTile).sub
							}, null, 8, [
								"value",
								"state",
								"sub"
							])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.unref)(data).presence ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(Tile_default, {
								key: 2,
								to: "/entwickler/im-portal",
								label: "Im Portal",
								value: `${(0, vue_exports.unref)(data).presence.online} online`,
								state: (0, vue_exports.unref)(data).presence.old ? "warn" : "ok",
								sub: `${(0, vue_exports.unref)(data).presence.idle} abwesend${(0, vue_exports.unref)(data).presence.old ? ` · ${(0, vue_exports.unref)(data).presence.old} auf altem Stand` : ""}`
							}, null, 8, [
								"value",
								"state",
								"sub"
							])) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)(Tile_default, {
								to: "/entwickler/ansicht",
								label: "Als Mitglied ansehen",
								value: (0, vue_exports.unref)(data).viewAs.week,
								sub: `${(0, vue_exports.unref)(data).viewAs.week === 1 ? "Ansicht" : "Ansichten"} in 7 Tagen`
							}, null, 8, ["value", "sub"])
						]),
						(0, vue_exports.createVNode)("div", { class: "grid gap-4 min-[1100px]:grid-cols-2" }, [(0, vue_exports.createVNode)(Card_default, null, {
							default: (0, vue_exports.withCtx)(() => [
								(0, vue_exports.createVNode)("div", { class: "flex items-center justify-between border-b border-line px-5 py-3" }, [(0, vue_exports.createVNode)(Label_default, null, {
									default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("BRAUCHT AUFMERKSAMKEIT")]),
									_: 1
								}), (0, vue_exports.createVNode)("span", { class: "text-[12px] text-ink-dim" }, (0, vue_exports.toDisplayString)((0, vue_exports.unref)(todos).length) + " offen", 1)]),
								!(0, vue_exports.unref)(todos).length ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
									key: 0,
									class: "m-0 px-5 py-4 text-[14px] text-ink-muted"
								}, " Nichts offen. ")) : (0, vue_exports.createCommentVNode)("", true),
								((0, vue_exports.openBlock)(true), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList((0, vue_exports.unref)(todos), (t, i) => {
									return (0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(NuxtLink, {
										key: i,
										to: t.to,
										class: "flex items-start gap-3 border-t border-line px-5 py-3 text-inherit no-underline first-of-type:border-t-0 hover:bg-surface-300",
										"data-testid": "dev-todo"
									}, {
										default: (0, vue_exports.withCtx)(() => [
											(0, vue_exports.createVNode)("span", { class: ["mt-1.5 size-2.5 shrink-0 rounded-full", DOT[t.state]] }, null, 2),
											(0, vue_exports.createVNode)("span", { class: "flex min-w-0 flex-1 flex-col text-[13px] text-ink-muted" }, [(0, vue_exports.createVNode)("b", { class: "text-[14px] font-semibold text-ink" }, (0, vue_exports.toDisplayString)(t.title), 1), (0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)(t.text), 1)]),
											(0, vue_exports.createVNode)("span", { class: "font-mono text-[11px] tracking-[0.08em] text-accent-text" }, [(0, vue_exports.createTextVNode)("ÖFFNEN "), (0, vue_exports.createVNode)(Glyph_default, { name: "arrow-right" })])
										]),
										_: 2
									}, 1032, ["to"]);
								}), 128))
							]),
							_: 1
						}), (0, vue_exports.createVNode)(Card_default, { class: "flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft" }, {
							default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createVNode)(Label_default, null, {
								default: (0, vue_exports.withCtx)(() => [(0, vue_exports.createTextVNode)("STAND")]),
								_: 1
							}), (0, vue_exports.createVNode)("p", { class: "m-0" }, " GitHub zuletzt abgefragt: " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(data).github.fetchedAt ? (0, vue_exports.unref)(fmtSlotTime)((0, vue_exports.unref)(data).github.fetchedAt) : "–") + " (höchstens alle 10 Minuten je Repo). ", 1)]),
							_: 1
						})])
					])) : (0, vue_exports.createCommentVNode)("", true)];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/entwickler/index.vue
var _sfc_setup = index_vue_vue_type_script_setup_true_lang_default.setup;
index_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/entwickler/index.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var entwickler_default = index_vue_vue_type_script_setup_true_lang_default;

export { entwickler_default as default };
//# sourceMappingURL=entwickler-D-9R5kdV.mjs.map

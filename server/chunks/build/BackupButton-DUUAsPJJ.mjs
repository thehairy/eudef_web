import { u as useFetch, G as Glyph_default } from './Label-DPJgve_-.mjs';
import { f as fmtBytes } from './wishes-Bm0OLlLr.mjs';
import { v as vue_exports, s as server_renderer_exports, B as Button_default } from '../virtual/entry.mjs';
import { f as fmtWhen, a as apiError } from './format-D9GGgBv1.mjs';

// app/components/dev/BackupButton.vue?vue&type=script&setup=true&lang.ts
var BackupButton_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "BackupButton",
	__ssrInlineRender: true,
	props: { compact: {
		type: Boolean,
		default: false
	} },
	emits: ["done"],
	setup(__props, { emit: __emit }) {
		const props = __props;
		const emit = __emit;
		const { data: info, refresh } = useFetch("/api/dev/db/backup/info", { server: false }, "$f5z0ziSBLF");
		const busy = (0, vue_exports.ref)(false);
		const received = (0, vue_exports.ref)(0);
		const error = (0, vue_exports.ref)("");
		const done = (0, vue_exports.ref)(null);
		async function download() {
			busy.value = true;
			error.value = "";
			received.value = 0;
			done.value = null;
			try {
				const res = await fetch("/api/dev/db/backup", { credentials: "same-origin" });
				if (!res.ok) {
					const body = await res.json().catch(() => null);
					throw new Error(body?.data?.message ?? body?.message ?? `Fehler ${res.status}`);
				}
				const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "eudef-portal.sql.gz";
				const reader = res.body.getReader();
				const parts = [];
				for (;;) {
					const { done: end, value } = await reader.read();
					if (end) break;
					parts.push(value);
					received.value += value.length;
				}
				const blob = new Blob(parts, { type: "application/gzip" });
				const a = (void 0).createElement("a");
				a.href = URL.createObjectURL(blob);
				a.download = name;
				a.click();
				setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
				done.value = {
					name,
					bytes: blob.size
				};
				emit("done");
				await refresh();
			} catch (e) {
				error.value = e instanceof TypeError ? "Die Verbindung ist abgebrochen, die Sicherung ist unvollständig. Bitte erneut versuchen." : apiError(e).message;
			} finally {
				busy.value = false;
			}
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<div${(0, server_renderer_exports.ssrRenderAttrs)((0, vue_exports.mergeProps)({
				class: "flex flex-col gap-1.5",
				"data-testid": "db-backup"
			}, _attrs))}><div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">`);
			_push((0, server_renderer_exports.ssrRenderComponent)(Button_default, {
				size: props.compact ? "s" : "m",
				disabled: (0, vue_exports.unref)(busy) || (0, vue_exports.unref)(info)?.allowed === false,
				"data-testid": "db-backup-button",
				onClick: download
			}, {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) _push(`${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(busy) ? `Sicherung läuft … ${(0, vue_exports.unref)(fmtBytes)((0, vue_exports.unref)(received))}` : "Sicherung herunterladen (.sql.gz)")}`);
					else return [(0, vue_exports.createTextVNode)((0, vue_exports.toDisplayString)((0, vue_exports.unref)(busy) ? `Sicherung läuft … ${(0, vue_exports.unref)(fmtBytes)((0, vue_exports.unref)(received))}` : "Sicherung herunterladen (.sql.gz)"), 1)];
				}),
				_: 1
			}, _parent));
			if ((0, vue_exports.unref)(done)) {
				_push(`<span class="text-[13px] text-ok-text" data-testid="db-backup-done">`);
				_push((0, server_renderer_exports.ssrRenderComponent)(Glyph_default, { name: "check" }, null, _parent));
				_push(` ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(done).name)} gespeichert (${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtBytes)((0, vue_exports.unref)(done).bytes))})</span>`);
			} else if ((0, vue_exports.unref)(info)?.last) _push(`<span class="text-[12px] text-ink-muted" data-testid="db-backup-last">Letzte: ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(fmtWhen)((0, vue_exports.unref)(info).last.at))} von ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).last.by)} · ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).last.tables)} Tabellen, ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).last.rows.toLocaleString("de-DE"))} Zeilen</span>`);
			else _push(`<!---->`);
			_push(`</div>`);
			if ((0, vue_exports.unref)(error)) _push(`<p class="m-0 text-[13px] text-danger-text" data-testid="db-backup-error">${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(error))}</p>`);
			else if ((0, vue_exports.unref)(info)?.allowed === false) _push(`<p class="m-0 text-[12px] text-ink-muted"> Sicherungen ziehen nur Personen auf der Schreib-Liste der Datenbank (06 Datenbank). </p>`);
			else if (!__props.compact) _push(`<p class="m-0 text-[12px] leading-normal text-ink-muted"> Ganze Portal-Datenbank als SQL (Tabellen + Daten, Zeiten in UTC), einspielbar über phpMyAdmin › Importieren. Anmeldesitzungen nur als Struktur. Die Datei enthält alle Mitgliederdaten: sicher ablegen, nicht weitergeben. </p>`);
			else _push(`<!---->`);
			_push(`</div>`);
		};
	}
});
// app/components/dev/BackupButton.vue
var _sfc_setup = BackupButton_vue_vue_type_script_setup_true_lang_default.setup;
BackupButton_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("components/dev/BackupButton.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var BackupButton_default = Object.assign(BackupButton_vue_vue_type_script_setup_true_lang_default, { __name: "DevBackupButton" });

export { BackupButton_default as B };
//# sourceMappingURL=BackupButton-DUUAsPJJ.mjs.map

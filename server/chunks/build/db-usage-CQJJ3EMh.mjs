// ../../packages/domain/src/db-usage.ts
var MB = 1048576;
var mbToBytes = (mb) => mb * MB;
/** Größe kurz: „1,46 GB“, „312 MB“, „84 KB“ (Basis 1024) */
function fmtSize(bytes) {
	const abs = Math.abs(bytes);
	const de = (n, digits) => n.toLocaleString("de-DE", {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits
	});
	if (abs >= 1024 * MB) return `${de(bytes / 1024 / MB, 2)} GB`;
	if (abs >= 10 * MB) return `${de(bytes / MB, 0)} MB`;
	if (abs >= MB) return `${de(bytes / MB, 1)} MB`;
	return `${de(Math.round(bytes / 1024), 0)} KB`;
}
/** Kontingent in MB als „5 GB“ / „500 MB“ */
function fmtQuota(mb) {
	return mb >= 1024 ? `${(mb / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 })} GB` : `${mb.toLocaleString("de-DE")} MB`;
}

export { fmtQuota as a, fmtSize as f, mbToBytes as m };
//# sourceMappingURL=db-usage-CQJJ3EMh.mjs.map

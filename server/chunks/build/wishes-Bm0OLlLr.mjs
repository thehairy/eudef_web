// ../../packages/domain/src/wishes.ts
/**
* Feedback & Wünsche als Tickets: Arten mit eigener Nummernfolge (WUN-12, BUG-7, FED-3), Stände als Board-Spalten,
* Prioritäten, Dateien und der Stand verknüpfter Pull Requests. Reine Regeln, ohne Datenbank.
*/
var WISH_KINDS = [
	"wish",
	"bug",
	"feedback"
];
var WISH_STATUSES = [
	"new",
	"planned",
	"progress",
	"done",
	"declined"
];
var WISH_KIND_PREFIX = {
	wish: "WUN",
	bug: "BUG",
	feedback: "FED"
};
var WISH_KIND_LABEL = {
	wish: "Wunsch",
	bug: "Fehler",
	feedback: "Feedback"
};
var WISH_STATUS_LABEL = {
	new: "Neu",
	planned: "Eingeplant",
	progress: "In Arbeit",
	done: "Umgesetzt",
	declined: "Abgelehnt"
};
var WISH_PRIORITY_LABEL = {
	low: "Niedrig",
	mid: "Mittel",
	high: "Hoch",
	crit: "Kritisch"
};
var WISH_FILES = {
	/** je Datei; liegt in der Datenbank (MEDIUMBLOB) und geht als Base64 über die Leitung */
	maxBytes: 8388608,
	/** Hochgeladen, aber nicht abgeschickt: so lange aufheben */
	stagedHours: 24,
	accept: "image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,.log,.txt"
};
/** „412 KB“, „1,1 MB“ */
function fmtBytes(n) {
	if (n < 1024) return `${n} B`;
	const kb = n / 1024;
	if (kb < 1024) return `${Math.round(kb)} KB`;
	return `${(kb / 1024).toFixed(1).replace(".", ",")} MB`;
}
var WISH_PULL_LABEL = {
	draft: "Entwurf",
	open: "Offen",
	merged: "Gemergt",
	live: "Live",
	unknown: "Unbekannt"
};

export { WISH_KIND_PREFIX as W, WISH_PRIORITY_LABEL as a, WISH_PULL_LABEL as b, WISH_KIND_LABEL as c, WISH_STATUS_LABEL as d, WISH_KINDS as e, fmtBytes as f, WISH_STATUSES as g, WISH_FILES as h };
//# sourceMappingURL=wishes-Bm0OLlLr.mjs.map

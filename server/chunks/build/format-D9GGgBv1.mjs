// app/utils/format.ts
/** Anzeige-Helfer für Datum und Status (Europe/Berlin, deutsch) */
/** "2026-12-04" → "04.12.2026" */
function fmtDay(day) {
	if (!day) return "–";
	const [y, m, d] = day.slice(0, 10).split("-");
	return `${d}.${m}.${y}`;
}
var dateTime = new Intl.DateTimeFormat("de-DE", {
	timeZone: "Europe/Berlin",
	dateStyle: "medium",
	timeStyle: "short"
});
function fmtWhen(value) {
	return value ? `${dateTime.format(new Date(value))} Uhr` : "–";
}
/** Kurz und relativ: "gerade eben", "vor 12 Min.", "vor 3 Std.", danach Datum mit Uhrzeit */
function fmtAgo(value, now = Date.now()) {
	if (!value) return "–";
	const min = Math.floor((now - new Date(value).getTime()) / 6e4);
	if (min < 1) return "gerade eben";
	if (min < 60) return `vor ${min} Min.`;
	if (min < 1440) return `vor ${Math.floor(min / 60)} Std.`;
	return fmtWhen(value);
}
var slotTimeFmt = new Intl.DateTimeFormat("de-DE", {
	timeZone: "Europe/Berlin",
	hour: "2-digit",
	minute: "2-digit"
});
/** Uhrzeit eines Termins: "16:30" */
function fmtSlotTime(value) {
	return slotTimeFmt.format(new Date(value));
}
/** Fehlermeldung und Bestätigungs-Hinweise einer API-Antwort */
function apiError(e) {
	const err = e;
	const inner = err.data?.data;
	return {
		message: inner?.message ?? err.data?.statusMessage ?? err.data?.message ?? "Das hat nicht geklappt.",
		confirm: inner?.confirm ?? null,
		status: err.statusCode ?? 0
	};
}

export { apiError as a, fmtSlotTime as b, fmtDay as c, fmtAgo as d, fmtWhen as f };
//# sourceMappingURL=format-D9GGgBv1.mjs.map

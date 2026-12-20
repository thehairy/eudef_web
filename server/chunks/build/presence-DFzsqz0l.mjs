// ../../packages/domain/src/presence.ts
/** Ohne Eingabe so lange → abwesend (gelb) */
var PRESENCE_IDLE_MS = 3e5;
var PRESENCE_LABEL = {
	online: "Online",
	idle: "Abwesend",
	offline: "Offline"
};
/** Seitenwechsel so lange sammeln, bevor der Tab sich meldet (Weiterleitungen, schnelles Klicken) */
var PRESENCE_ROUTE_DEBOUNCE_MS = 1500;
/** Missionsnummer aus einem gespeicherten Pfad (für den Titel in der Anzeige) */
function presenceMissionId(path) {
	const m = path ? /^\/portal\/(?:missionen|einsaetze)\/(\d+)$/.exec(path) : null;
	return m ? Number(m[1]) : null;
}
/** Gerät, Browser-Familie und System aus dem Browser-Kennstring; gespeichert werden nur diese drei Wörter */
function presenceDevice(ua, touch, width) {
	const u = ua.toLowerCase();
	const OS = [
		[/iphone|ipad|ipod/, "iOS"],
		[/android/, "Android"],
		[/windows/, "Windows"],
		[/mac os x|macintosh/, touch ? "iPadOS" : "macOS"],
		[/cros/, "ChromeOS"],
		[/linux/, "Linux"]
	];
	const BROWSER = [
		[/edg\//, "Edge"],
		[/opr\/|opera/, "Opera"],
		[/firefox|fxios/, "Firefox"],
		[/samsungbrowser/, "Samsung"],
		[/chrome|crios|chromium/, "Chrome"],
		[/safari/, "Safari"]
	];
	const os = OS.find(([r]) => r.test(u))?.[1] ?? "Andere";
	const browser = BROWSER.find(([r]) => r.test(u))?.[1] ?? "Andere";
	const tablet = /ipad|tablet/.test(u) || os === "iPadOS" || /android/.test(u) && !/mobile/.test(u);
	const phone = !tablet && (/mobi|iphone|ipod/.test(u) || touch && width < 600);
	return {
		device: tablet ? "tablet" : phone ? "phone" : "desktop",
		browser,
		os
	};
}
var PRESENCE_DEVICE_LABEL = {
	desktop: "Desktop",
	phone: "Handy",
	tablet: "Tablet"
};

export { PRESENCE_DEVICE_LABEL as P, PRESENCE_LABEL as a, PRESENCE_ROUTE_DEBOUNCE_MS as b, presenceDevice as c, PRESENCE_IDLE_MS as d, presenceMissionId as p };
//# sourceMappingURL=presence-DFzsqz0l.mjs.map

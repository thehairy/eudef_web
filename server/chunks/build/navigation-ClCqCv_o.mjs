import { A as ADMIN_GROUPS, f as adminGroupPermissions } from './useNotifications-LIJBtyXb.mjs';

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
// app/utils/navigation.ts
/** Navigation im Portal laut Funktionsdokumentation (Stand 04.12.2026). Ausgeblendet, nicht deaktiviert. */
var PORTAL_NAV = [
	{
		no: "01",
		label: "Dashboard",
		to: "/portal"
	},
	{
		no: "02",
		label: "Missionen",
		to: "/portal/missionen"
	},
	{
		no: "02.1",
		label: "Meine Vorlagen",
		to: "/portal/vorlagen",
		sub: true,
		anyOf: ["slots.own"]
	},
	{
		no: "02.2",
		label: "Statistik",
		to: "/portal/statistik",
		sub: true
	},
	{
		no: "03",
		label: "Mitglieder",
		to: "/portal/mitglieder"
	},
	{
		no: "03.1",
		label: "Organigramm",
		to: "/portal/organigramm",
		sub: true
	},
	{
		no: "03.2",
		label: "Organisationseinheiten",
		to: "/portal/oes",
		sub: true
	},
	{
		no: "03.3",
		label: "Beförderungen",
		to: "/portal/befoerderungen",
		sub: true,
		anyOf: [
			"promo.review",
			"promo.direct",
			"promo.approve"
		]
	},
	{
		no: "04",
		label: "Mein Profil",
		to: "/portal/profil"
	},
	{
		no: "05",
		label: "Lexikon & Technik",
		to: "/portal/lexikon"
	},
	{
		no: "05.1",
		label: "Modset",
		to: "/portal/modset",
		sub: true
	},
	{
		no: "05.2",
		label: "Skilltree",
		to: "/portal/skilltree",
		sub: true
	},
	{
		no: "06",
		label: "Adminpanel",
		to: "/portal/admin",
		anyOf: ADMIN_GROUPS.flatMap((g) => adminGroupPermissions(g.key)),
		superuser: true,
		collapsible: true
	},
	...ADMIN_GROUPS.map((g) => ({
		no: g.no,
		label: g.label,
		to: `/portal/admin/${g.key}`,
		sub: true,
		anyOf: adminGroupPermissions(g.key),
		superuser: true
	})),
	{
		no: "07",
		label: "Changelog",
		to: "/portal/changelog"
	},
	{
		no: "07.1",
		label: "Redaktion",
		to: "/portal/changelog/redaktion",
		sub: true,
		anyOf: ["changelog.edit"]
	},
	{
		no: "08",
		label: "Shop",
		to: "/portal/shop",
		feature: "shop.catalog"
	},
	{
		no: "08.1",
		label: "Meine Bibliothek",
		to: "/portal/bibliothek",
		sub: true,
		feature: "shop.credits"
	}
];
/**
* Entwicklerportal (/entwickler), nur für Superuser: eigene Seitenleiste, getrennt vom Einsatzportal.
* Nummern wie im Mockup (07.12.2026); weitere Seiten (Deploy, Jobs, Fehlerprotokoll …) folgen.
*/
var DEV_NAV = [
	{
		no: "01",
		label: "Übersicht",
		to: "/entwickler"
	},
	{
		no: "02",
		label: "Deploy",
		to: "/entwickler/deploy"
	},
	{
		no: "03",
		label: "GitHub",
		to: "/entwickler/github"
	},
	{
		no: "04",
		label: "Jobs",
		to: "/entwickler/jobs"
	},
	{
		no: "05",
		label: "Fehlerprotokoll",
		to: "/entwickler/fehler"
	},
	{
		no: "06",
		label: "Datenbank",
		to: "/entwickler/datenbank"
	},
	{
		no: "07",
		label: "Feature-Schalter",
		to: "/entwickler/schalter"
	},
	{
		no: "08",
		label: "Als Mitglied ansehen",
		to: "/entwickler/ansicht"
	},
	{
		no: "09",
		label: "Tickets",
		to: "/entwickler/tickets"
	},
	{
		no: "10",
		label: "Rechenregeln",
		to: "/entwickler/rechenregeln"
	},
	{
		no: "11",
		label: "Im Portal",
		to: "/entwickler/im-portal"
	}
];
/** Filtert die Navigation nach den wirksamen Rechten. Der Server prüft unabhängig davon jede Aktion. */
function visibleNav(items, can, isSuperuser, feature = () => true) {
	return items.filter((item) => {
		if (item.feature && !feature(item.feature)) return false;
		if (!item.anyOf && !item.superuser) return true;
		if (item.superuser && isSuperuser) return true;
		return (item.anyOf ?? []).some(can);
	});
}
/** Fasst einklappbare Punkte mit ihren direkt folgenden Unterpunkten zusammen; alle anderen bleiben einzeln. */
function groupNav(items) {
	const groups = [];
	for (const item of items) {
		const last = groups.at(-1);
		if (item.sub && last?.item.collapsible) last.children.push(item);
		else groups.push({
			item,
			children: []
		});
	}
	return groups;
}

export { DEV_NAV as D, PRESENCE_DEVICE_LABEL as P, PORTAL_NAV as a, PRESENCE_LABEL as b, PRESENCE_ROUTE_DEBOUNCE_MS as c, presenceDevice as d, PRESENCE_IDLE_MS as e, groupNav as g, presenceMissionId as p, visibleNav as v };
//# sourceMappingURL=navigation-ClCqCv_o.mjs.map

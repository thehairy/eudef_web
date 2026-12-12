import { a as useRoute, g as useAuth, v as vue_exports, $ as $fetch$1 } from '../virtual/entry.mjs';
import { a as useLazyFetch, u as useFetch } from './Label-DPJgve_-.mjs';

// ../../packages/domain/src/organisation.ts
/**
* Bereiche des Adminpanels: In der Navigation steht je Bereich ein Punkt (06.1 bis 06.4), die Seiten darin
* erscheinen oben als Reiter. Wunsch thehairy 06.12.2026: alles zu Missionen in einem Menü, externe Verbindungen
* (Discord, TeamSpeak) in einem anderen.
*/
var ADMIN_GROUPS = [
	{
		key: "missionen",
		no: "06.1",
		label: "Missionen"
	},
	{
		key: "rollen",
		no: "06.2",
		label: "Rollen & Bereiche"
	},
	{
		key: "personal",
		no: "06.3",
		label: "Personal"
	},
	{
		key: "verbindungen",
		no: "06.4",
		label: "Verbindungen"
	},
	{
		key: "portal",
		no: "06.5",
		label: "Portal & Rechte"
	},
	{
		key: "shop",
		no: "06.6",
		label: "Shop"
	}
];
/** Seiten des Adminpanels mit Bereich und Recht, in der Reihenfolge der Reiter */
var ADMIN_AREAS = [
	{
		key: "slotvorlagen",
		group: "missionen",
		label: "Team-Vorlagen",
		permission: "slots.templates"
	},
	{
		key: "presets",
		group: "missionen",
		label: "Presets",
		permission: "slots.templates"
	},
	{
		key: "begrenzungen",
		group: "missionen",
		label: "Begrenzungen",
		permission: "slots.templates"
	},
	{
		key: "briefing-vorlagen",
		group: "missionen",
		label: "Briefing-Vorlagen",
		permission: "slots.templates"
	},
	{
		key: "rollen",
		group: "rollen",
		label: "Rollen & Bereiche",
		permission: "slots.templates"
	},
	{
		key: "aar-fragen",
		group: "missionen",
		label: "AAR-Fragen",
		permission: "aar.questions"
	},
	{
		key: "katalog",
		group: "missionen",
		label: "Karten & Loadouts",
		permission: "catalog.edit"
	},
	{
		key: "arsenal",
		group: "missionen",
		label: "Arsenal",
		permission: "arsenal.view",
		also: ["arsenal.edit"]
	},
	{
		key: "einstellungen",
		group: "missionen",
		label: "Einstellungen",
		permission: "mission.manage"
	},
	{
		key: "organisation",
		group: "personal",
		label: "Organisation",
		permission: "org.edit"
	},
	{
		key: "raenge",
		group: "personal",
		label: "Ränge & Beförderung",
		permission: "ranks.edit"
	},
	{
		key: "sanktionen",
		group: "personal",
		label: "Sanktionen",
		permission: "sanctions.rules"
	},
	{
		key: "anwaerter",
		group: "personal",
		label: "Anwärter",
		permission: "aar.candidate.decide",
		also: ["candidate.mentor", "ranks.edit"]
	},
	{
		key: "discord",
		group: "verbindungen",
		label: "Discord",
		superuser: true
	},
	{
		key: "teamspeak",
		group: "verbindungen",
		label: "TeamSpeak",
		permission: "teamspeak.manage"
	},
	{
		key: "gameserver",
		group: "verbindungen",
		label: "Gameserver",
		superuser: true
	},
	{
		key: "skilltree",
		group: "verbindungen",
		label: "Skilltree",
		permission: "training.milestones"
	},
	{
		key: "status",
		group: "verbindungen",
		label: "Status",
		permission: "status.manage"
	},
	{
		key: "rechte",
		group: "portal",
		label: "Rechte",
		superuser: true
	},
	{
		key: "landingpage",
		group: "portal",
		label: "Landingpage",
		permission: "landing.edit"
	},
	{
		key: "jahresrueckblick",
		group: "portal",
		label: "Jahresrückblick",
		superuser: true
	},
	{
		key: "bingo",
		group: "portal",
		label: "Bingo",
		permission: "bingo.manage"
	},
	{
		key: "galerie",
		group: "portal",
		label: "Galerie",
		permission: "gallery.moderate"
	},
	{
		key: "produkte",
		group: "shop",
		label: "Katalog",
		permission: "shop.catalog"
	},
	{
		key: "individuell",
		group: "shop",
		label: "Individuelle Items",
		permission: "shop.custom"
	},
	{
		key: "dienstleistungen",
		group: "shop",
		label: "Dienstleistungen",
		permission: "shop.services"
	},
	{
		key: "kaeufe",
		group: "shop",
		label: "Käufe",
		permission: "shop.purchases"
	},
	{
		key: "aktionen",
		group: "shop",
		label: "Aktionen & Gutscheine",
		superuser: true
	},
	{
		key: "credits",
		group: "shop",
		label: "Credits",
		superuser: true
	},
	{
		key: "spenden",
		group: "shop",
		label: "Spenden",
		superuser: true
	},
	{
		key: "marktplatz",
		group: "shop",
		label: "Marktplatz",
		permission: "shop.services",
		also: ["shop.purchases"]
	}
];
/** Sichtbare Seiten des Adminpanels; „Rechte“, „Discord“, „Wünsche“ nur für Superuser (NV-05) */
function adminAreas(perms, isSuperuser, group) {
	return ADMIN_AREAS.filter((a) => (!group || a.group === group) && ("superuser" in a ? isSuperuser : areaPermissions(a).some((p) => perms.includes(p))));
}
/** Rechte, mit denen eine Seite sichtbar ist (eins genügt) */
function areaPermissions(a) {
	if ("superuser" in a) return [];
	return [a.permission, ..."also" in a ? a.also : []];
}
/** Bereich einer Seite des Adminpanels anhand ihres Pfadsegments (z. B. „rollen“), sonst null */
function adminGroupOf(key) {
	return ADMIN_AREAS.find((a) => a.key === key)?.group ?? null;
}
/** Rechte, mit denen ein Bereich sichtbar ist (für die Navigation); Superuser sehen jeden Bereich */
function adminGroupPermissions(group) {
	return [...new Set(ADMIN_AREAS.filter((a) => a.group === group).flatMap(areaPermissions))];
}
// app/composables/useDevStatus.ts
/**
* Entwicklerportal: Kurzstand für Kopfzeile (Deploy-Stand) und Seitenleiste (Zähler), beim Seitenwechsel und jede
* Minute aufgefrischt. Erst im Browser, damit die Seite nicht auf GitHub wartet; ohne GitHub ist `deploy` null.
*/
function useDevStatus() {
	useRoute();
	return useLazyFetch("/api/dev/status", {
		key: "dev-status",
		server: false,
		immediate: false,
		dedupe: "defer"
	}, "$bv8lkUIMVc");
}
/** Deploy-Stand als Punkt + Text („LIVE #158 · 3 warten“), Zustand ok | run | warn | err | off */
function devDeployChip(d) {
	if (!d) return null;
	const live = d.liveNumber ? `#${d.liveNumber}` : "";
	const next = d.deploying ? `#${d.deploying}` : "";
	switch (d.scene) {
		case "clean": return {
			state: "ok",
			live,
			text: "aktuell"
		};
		case "waiting":
		case "pr": return {
			state: d.waiting ? "warn" : "ok",
			live,
			text: d.open ? `Deploy-PR #${d.open} offen` : `${d.waiting} warten`
		};
		case "building": return {
			state: "run",
			live,
			text: `Deploy ${next} baut`
		};
		case "pulling": return {
			state: "run",
			live,
			text: `Deploy ${next} · Plesk holt`
		};
		case "stuck": return {
			state: "warn",
			live,
			text: `Plesk hat ${next} nicht geholt`
		};
		case "failed": return {
			state: "err",
			live,
			text: `Deploy ${next} fehlgeschlagen`
		};
		default: return {
			state: "off",
			live: "",
			text: "Stand unbekannt"
		};
	}
}
// app/composables/useNotifications.ts
var NOTIFICATION_KIND_LABEL = {
	announcement: "Ankündigung",
	system: "System",
	welcome: "Willkommen"
};
function useNotifications(opts = {}) {
	const { me } = useAuth();
	const member = (0, vue_exports.computed)(() => me.value?.state === "member");
	const { data, refresh: load, status } = useFetch("/api/notifications", {
		key: "notifications",
		immediate: member.value,
		dedupe: "defer",
		default: () => ({
			items: [],
			pending: [],
			unread: 0,
			total: 0
		})
	}, "$Zkxe5Hsvrm");
	const refresh = () => member.value ? load() : Promise.resolve();
	if (opts.poll) ;
	async function markRead(ids = []) {
		if (me.value?.state === "member" && me.value.viewAs) return;
		const now = (/* @__PURE__ */ new Date()).toISOString();
		let marked = 0;
		for (const n of data.value.items) if (!n.readAt && (!ids.length || ids.includes(n.id))) {
			n.readAt = now;
			marked++;
		}
		data.value.unread = ids.length ? Math.max(0, data.value.unread - marked) : 0;
		await $fetch$1("/api/notifications/read", {
			method: "POST",
			body: { ids }
		});
		await refresh();
	}
	async function acknowledge(id) {
		await $fetch$1(`/api/notifications/${id}/ack`, { method: "POST" });
		await refresh();
	}
	return {
		data,
		refresh,
		markRead,
		acknowledge
	};
}

export { ADMIN_GROUPS as A, NOTIFICATION_KIND_LABEL as N, adminGroupOf as a, useNotifications as b, adminAreas as c, devDeployChip as d, ADMIN_AREAS as e, adminGroupPermissions as f, useDevStatus as u };
//# sourceMappingURL=useNotifications-LIJBtyXb.mjs.map

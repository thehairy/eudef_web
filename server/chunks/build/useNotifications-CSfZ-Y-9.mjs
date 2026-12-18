import { a as useRoute, g as useAuth, v as vue_exports, $ as $fetch$1 } from '../virtual/entry.mjs';
import { a as useLazyFetch, u as useFetch } from './Glyph-BlTatmFn.mjs';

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

export { NOTIFICATION_KIND_LABEL as N, useNotifications as a, devDeployChip as d, useDevStatus as u };
//# sourceMappingURL=useNotifications-CSfZ-Y-9.mjs.map

import { H as groupCategory, I as groupShortName } from './aar.mjs';

const BRIEFING_TEXT_FIELDS = ["feind", "zivil", "gelaende", "auftrag", "absicht", "sanitaet", "versorgung", "codes"];
const str = (v, max = 4e3) => typeof v === "string" ? v.slice(0, max) : "";
const strMap = (v) => {
  const out = {};
  if (v && typeof v === "object") for (const [k, x] of Object.entries(v).slice(0, 60)) out[k.slice(0, 32)] = str(x, 2e3);
  return out;
};
function normalizeBriefing(v) {
  const o = v && typeof v === "object" ? v : {};
  const b = {};
  for (const k of BRIEFING_TEXT_FIELDS) if (str(o[k])) b[k] = str(o[k]);
  const ph = Array.isArray(o.phasen) ? o.phasen.slice(0, 20) : [];
  b.phasen = ph.map((p) => {
    const x = p != null ? p : {};
    return { name: str(x.name, 200), trigger: str(x.trigger, 200), text: str(x.text, 2e3) };
  });
  b.tasks = strMap(o.tasks);
  b.nets = strMap(o.nets);
  b.radio = strMap(o.radio);
  return b;
}
const TOKEN = /\[([^[\]\n]{1,40})\]/g;
function resolvePlaceholders(text, vars) {
  return text.replace(TOKEN, (m, k) => vars.get(k.trim().toLowerCase()) || m);
}
function briefingVars(i) {
  var _a, _b, _c, _d;
  const nets = (_a = i.briefing.nets) != null ? _a : {};
  const inf = i.groups.filter((g) => g.mode !== "off" && groupCategory(g) === "inf");
  const infSup = i.groups.filter((g) => g.mode !== "off" && groupCategory(g) !== "lead");
  return [
    { title: "Mission", items: [["Mission", i.title], ["Typ", i.typeLabel], ["Karte", i.map], ["Datum", i.date], ["Beginn", i.start], ["Ende", i.end], ["1st UP", i.up1], ["2nd UP", i.up2], ["Loadout", i.loadout], ["DLC", i.dlcs.length ? i.dlcs.join(", ") : "kein DLC"]] },
    { title: "F\xFChrung", items: [["Hauptzeus", (_b = i.zeus[0]) != null ? _b : ""], ["Zeus", i.zeus.join(", ")], ["Missionsbauer", i.builder], ["Zugf\xFChrer", i.platoonLead], ...inf.map((g) => {
      var _a2;
      return [`F\xFChrer ${groupShortName(g.name)}`, (_a2 = i.leads[g.key]) != null ? _a2 : ""];
    })] },
    { title: "Funk", items: [["Frequenz/Kanal Kommando", (_c = nets.cmd) != null ? _c : ""], ["Frequenz/Kanal Zug", (_d = nets.zug) != null ? _d : ""], ...infSup.map((g) => {
      var _a2;
      return [`Frequenz/Kanal ${groupShortName(g.name)}`, (_a2 = nets[g.key]) != null ? _a2 : ""];
    })] },
    { title: "Lage", items: [["Eigene Kr\xE4fte", i.ownForces], ["Zusagen", i.yesCount ? `${i.yesCount} Spieler` : ""]] }
  ].map((gr) => ({ title: gr.title, items: gr.items.map(([name, value]) => ({ name, value: value != null ? value : "" })) }));
}
function varMap(groups) {
  const values = /* @__PURE__ */ new Map();
  const known = /* @__PURE__ */ new Set();
  for (const g of groups) {
    for (const it of g.items) {
      const k = it.name.toLowerCase();
      known.add(k);
      if (it.value) values.set(k, it.value);
    }
  }
  return { values, known };
}
function briefingTexts(b) {
  var _a, _b;
  const out = BRIEFING_TEXT_FIELDS.map((k) => {
    var _a2;
    return (_a2 = b[k]) != null ? _a2 : "";
  });
  for (const p of (_a = b.phasen) != null ? _a : []) out.push(p.name, p.trigger, p.text);
  out.push(...Object.values((_b = b.tasks) != null ? _b : {}));
  return out.filter(Boolean);
}
function openPlaceholders(b, vars) {
  const manual = [];
  const pending = [];
  for (const t of briefingTexts(b)) {
    for (const m of t.matchAll(TOKEN)) {
      const k = m[1].trim().toLowerCase();
      if (vars.values.has(k)) continue;
      const list = vars.known.has(k) ? pending : manual;
      if (!list.includes(m[0])) list.push(m[0]);
    }
  }
  return { manual, pending };
}
const SUP_NETS = { sierra: "Truppnetz", lima: "Fahrzeugnetz", papa: "Fahrzeugnetz", oscar: "Fahrzeugnetz", november: "Luftnetz", echo: "Luftnetz" };
function radioNets(groups, b, defaultRadio, leads = {}) {
  const active = groups.filter((g) => g.mode !== "off");
  const base = [
    { key: "cmd", net: "Kommandonetz", lead: leads.zeus || "\u2014" },
    { key: "zug", net: "Zugnetz Foxtrott", lead: leads.platoon || "offen" },
    ...active.filter((g) => groupCategory(g) === "inf").map((g) => {
      var _a;
      return { key: g.key, net: `${groupShortName(g.name)} (Gruppennetz)`, lead: ((_a = leads.groups) == null ? void 0 : _a[g.key]) || "offen" };
    }),
    ...active.filter((g) => groupCategory(g) === "sup").map((g) => {
      var _a, _b;
      return { key: g.key, net: `${groupShortName(g.name)} (${(_a = SUP_NETS[g.key]) != null ? _a : "Gruppennetz"})`, lead: ((_b = leads.groups) == null ? void 0 : _b[g.key]) || "offen" };
    })
  ];
  return base.map((n) => {
    var _a, _b, _c;
    return { ...n, radio: ((_a = b.radio) == null ? void 0 : _a[n.key]) || defaultRadio, channel: (_c = (_b = b.nets) == null ? void 0 : _b[n.key]) != null ? _c : "" };
  });
}

export { resolvePlaceholders as a, briefingVars as b, normalizeBriefing as n, openPlaceholders as o, radioNets as r, varMap as v };
//# sourceMappingURL=briefing.mjs.map

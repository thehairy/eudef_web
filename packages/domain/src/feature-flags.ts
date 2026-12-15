/*
 * Entwicklerportal › 07 Feature-Schalter: Neues geht hinter einem Schalter live und wird stufenweise freigegeben,
 * Aus → Superuser → Tester → Alle. Welche Schalter es gibt, legt der Code fest (FEATURE_FLAGS, damit Prüfungen im Code
 * typsicher sind); die aktuelle Stufe je Schalter steht in der Datenbank (feature_flag) und wirkt sofort, ohne Deploy.
 * Unbekannte Schlüssel aus der Datenbank (ausgebaute Schalter) zählen nicht, fehlende Einträge haben die Standardstufe.
 * Reine Regeln ohne Datenbank: Stufe je Betrachter, Prüfung des Verzeichnisses, Hinweis zum Ausbauen.
 */

export const FEATURE_STAGES = ['off', 'su', 'test', 'all'] as const
export type FeatureStage = (typeof FEATURE_STAGES)[number]

export const FEATURE_STAGE_LABEL: Record<FeatureStage, string> = { off: 'Aus', su: 'Superuser', test: 'Tester', all: 'Alle' }
export const FEATURE_STAGE_TEXT: Record<FeatureStage, string> = {
  off: 'Niemand sieht es, auch du nicht.',
  su: 'Nur Superuser.',
  test: 'Superuser und die Tester-Liste.',
  all: 'Alle Mitglieder.',
}

/**
 * Seiten für die Gruppierung im Entwicklerportal, in der Reihenfolge der Navigation. „Ganzes Portal“ = wirkt überall
 * (Kopfleiste, Navigation); „Konto“ = Seite /portal/konto.
 */
export const FEATURE_PAGES = ['Ganzes Portal', 'Dashboard', 'Missionen', 'Konto', 'Adminpanel', 'Shop', 'Wunschwand'] as const
export type FeaturePage = (typeof FEATURE_PAGES)[number]

/** Ab so vielen Tagen „für alle“ schlägt die Seite vor, den Schalter im Code auszubauen */
export const FEATURE_CLEANUP_DAYS = 14

export interface FeatureFlagDef {
  /** Schlüssel „bereich.name“, klein, z. B. dashboard.tickets */
  key: string
  title: string
  description: string
  /** Seite des Portals, auf der man das Feature sieht (Gruppe im Entwicklerportal, eine aus FEATURE_PAGES) */
  area: FeaturePage
  /** Stufe ohne Eintrag in der Datenbank */
  defaultStage: FeatureStage
  /** PR, mit dem der Schalter kam (Nummer im Portal-Repo) */
  pr?: number
  /** Dauerhaft schaltbares Modul: kein Hinweis „im Code ausbauen“ */
  permanent?: boolean
}

/**
 * Verzeichnis aller Schalter. Neuer Schalter: hier eintragen (Standard meist „off“), im Code mit
 * `featureEnabled(db, key, viewer)` (Server) bzw. `useFeature(key)` (Seite) prüfen und mit `<FeatureBeta flag="…" />`
 * kennzeichnen. Ausbauen: Eintrag und Prüfungen entfernen; der alte Datenbankeintrag stört nicht.
 */
export const FEATURE_FLAGS = [
  {
    key: 'dashboard.tickets',
    title: 'Dashboard: Meine Tickets',
    description: 'Karte auf dem Dashboard mit den eigenen offenen Tickets aus „Feedback & Wünsche“ (Nummer, Titel, Stand) und dem Weg dorthin.',
    area: 'Dashboard',
    defaultStage: 'off',
  },
  {
    key: 'shop.arsenal',
    title: 'Punkteshop: Steam-Verknüpfung und Arsenal',
    description: 'Karte „Steam-Verknüpfung“ im Konto und der Hinweis auf dem Dashboard, solange kein Steam-Konto verknüpft ist. Die SteamID braucht der Arsenal-Abgleich (Rang je SteamID in der Arma-DB) und später der Shop. Die Seite Adminpanel › Missionen › Arsenal hängt nicht an diesem Schalter, sondern an den Rechten „Arsenal ansehen“ und „Arsenal bearbeiten“.',
    area: 'Shop',
    defaultStage: 'off',
  },
  {
    key: 'shop.credits',
    title: 'Punkteshop: Credits',
    description: 'Kontostand oben neben der Glocke und der Kontoauszug unter Meine Bibliothek. Gebucht wird unabhängig davon, sobald unter Adminpanel › Shop › Credits der Hauptschalter an ist; dieser Schalter regelt nur, wer es sieht.',
    area: 'Shop',
    defaultStage: 'off',
  },
  {
    key: 'shop.catalog',
    title: 'Punkteshop: Shop und Bibliothek',
    description: 'Navigation „08 Shop“ mit Katalog und Warenkorb, Kaufen und unter Meine Bibliothek der Reiter Items (Abos verlängern, zurückgeben). Braucht Credits (shop.credits). Die Seiten Adminpanel › Shop › Katalog und Käufe hängen nur an ihren Rechten.',
    area: 'Shop',
    defaultStage: 'off',
  },
  {
    key: 'shop.requests',
    title: 'Punkteshop: Anfragen',
    description: 'Individuelle Items und Dienstleistungen im Shop anfragen, verhandeln und unter Meine Bibliothek › Anfragen verfolgen. Braucht den Shop (shop.catalog). Die Seiten Adminpanel › Shop › Individuelle Items und Dienstleistungen hängen nur an ihren Rechten.',
    area: 'Shop',
    defaultStage: 'off',
  },
  {
    key: 'shop.gifts',
    title: 'Punkteshop: Geschenke',
    description: 'Credits und Items verschenken (Knopf „Verschenken“ im Shop, individuelle Items als Geschenk anfragen) und unter Meine Bibliothek › Geschenke annehmen oder ablehnen. Braucht den Shop (shop.catalog).',
    area: 'Shop',
    defaultStage: 'off',
  },
  {
    key: 'shop.coupons',
    title: 'Punkteshop: Gutscheine',
    description: 'Feld „Gutschein“ im Warenkorb. Events und Aktionen (Adminpanel › Shop › Aktionen & Gutscheine, nur Superuser) wirken auf die Preise, sobald sie angelegt sind, und hängen nicht an diesem Schalter.',
    area: 'Shop',
    defaultStage: 'off',
  },
  {
    key: 'shop.market',
    title: 'Punkteshop: Marktplatz',
    description: 'Angebote von Mitgliedern im Shop (Chip „Marktplatz“) und unter Meine Bibliothek der Reiter Marktplatz: eigene Angebote einstellen (Recht „Auf dem Marktplatz anbieten“) und Aufträge bearbeiten. Braucht Anfragen (shop.requests). Adminpanel › Shop › Marktplatz hängt nur an den Rechten.',
    area: 'Shop',
    defaultStage: 'off',
  },
  {
    key: 'shop.donations',
    title: 'Punkteshop: Spenden',
    description: 'Spendenziel mit Fortschritt und Spenden-Knöpfen auf Dashboard und Shop (je nach Einstellung) und unter Meine Bibliothek der Reiter Spenden. Der Baustein „Spendenziel“ der Startseite erscheint nur, wenn der Schalter für alle gilt. Adminpanel › Shop › Spenden (Superuser) hängt nicht an diesem Schalter.',
    area: 'Shop',
    defaultStage: 'off',
  },
  {
    key: 'shop.grants',
    title: 'Punkteshop: Items vergeben',
    description: 'Unter Adminpanel › Shop › Katalog der Knopf „Item vergeben“ und „Vergeben“ je Produkt (WUN-65): ein Produkt aus dem Katalog oder ein individuelles Item ohne Credits an eine oder mehrere Personen, z. B. als Belohnung oder Gewinn. Braucht das Recht „Käufe bestätigen und erstatten“. Das Item steht sofort aktiv in der Bibliothek mit „Vergeben von …“ und dem Grund. Aus: Knöpfe weg, die API antwortet nicht; schon Vergebenes bleibt.',
    area: 'Shop',
    defaultStage: 'off',
  },
  {
    key: 'shop.rankbonus',
    title: 'Credits: Rang-Zuschlag',
    description: 'Unter Adminpanel › Shop › Credits in der Karte „Beförderung“ der Teil „Dauerhafter Rang-Zuschlag“ und unter Quellen der Schalter „Rang-Zuschlag“ (WUN-70): Stufen „ab Rang +X %“ auf Teilnahme und wahlweise Event, Rollen-Zusatz, Serie, feste Beträge und Meilensteine; maßgeblich ist der Rang zum Beginn des Einsatzes. Gebucht wird, sobald Stufen eingetragen sind; Aus blendet nur die Einstellungen aus.',
    area: 'Shop',
    defaultStage: 'off',
    pr: 394,
  },
  {
    key: 'portal.wunschwand',
    title: 'Wunschwand',
    description: 'Allgemeine Wünsche an Clan und Server ohne Ticket (WUN-51): Navigation „09 Wunschwand“ mit Liste und Pinnwand, Karte „Gerade gewünscht“ auf dem Dashboard und Knopf „Wunsch“ im Seitenkopf. Aus: die Wunschwand-API antwortet nicht, also auch kein Discord-Post. Adminpanel › Personal › Wunschwand bleibt mit dem Recht „Wunschwand verwalten“ erreichbar (Reiter nur sichtbar, wenn der Schalter für dich gilt), damit Themen und Einstellungen vorbereitet werden können.',
    area: 'Wunschwand',
    defaultStage: 'off',
    pr: 347,
  },
  {
    key: 'briefing.reading',
    title: 'Briefing: Further Reading und Dokumente',
    description: 'Abschnitt „Further Reading“ im Briefing mit Links auf cloud.eudef.eu und *.google.com (WUN-60). Briefing-Anlagen nehmen zusätzlich zu Bildern PDF, Word, Excel, PowerPoint und OpenDocument (bis 10 MB). Aus: Abschnitt ausgeblendet, Hochladen nur Bilder; schon hochgeladene Dokumente bleiben sichtbar.',
    area: 'Missionen',
    defaultStage: 'off',
  },
  {
    key: 'briefing.builder',
    title: 'Briefing-Baukasten',
    description: 'Briefing aus Bausteinen wie die Landingpage (WUN-62): Bibliothek mit 29 Bausteinen (5-Punkte-Befehl, Einsatzmittel, Zeit & Regeln, Medien, Frei gestalten), eigene Felder in der Einsatzunterstützung (WUN-61), Aufbau-Vorlagen je Missionstyp, Prüfliste und Fahrzeuge aus dem Fahrzeugkatalog (WUN-59; den Katalog unter Missionen › Karten & Loadouts pflegen Admins unabhängig vom Schalter). Aus: Briefing wie bisher; Briefings, die schon im Baukasten gebaut sind, zeigen dann die abgeleiteten 5-Punkte-Felder und lassen sich ohne Schalter nicht bearbeiten.',
    area: 'Missionen',
    defaultStage: 'off',
  },
  {
    key: 'catalog.vehicle-kinds',
    title: 'Fahrzeugarten selbst pflegen',
    description: 'Unter Missionen › Karten & Loadouts › Fahrzeuge die Karte „Fahrzeugarten“: Arten umbenennen, neue anlegen, sortieren, löschen (nur ungenutzte) und je Art ein eigenes Platzhalterbild hochladen, das Fahrzeuge ohne eigenes Bild im Katalog und im Briefing zeigen. Aus: Karte ausgeblendet, die sieben eingebauten Arten bleiben wie gepflegt; schon gesetzte Platzhalter und neue Arten bleiben sichtbar.',
    area: 'Missionen',
    defaultStage: 'off',
  },
  {
    key: 'arsenal.tables',
    title: 'Arsenal: Waffenklassen, Itemklassen und Arsenale als Tabellen',
    description: 'Neue Struktur der Arma-DB (Wunsch 14.12.2026): drei Tabellen Waffenklassen, Itemklassen und Arsenal statt zehn Tabellen je Waffenklasse, dazu der Haken Rang_Zahl_Custom in der Nutzertabelle (Rang_Zahl von Hand, der Abgleich lässt sie stehen). Schaltet unter Adminpanel › Missionen › Arsenal die Umstellung (Superuser, kopiert die alten Tabellen und vergleicht) und die neuen Reiter frei. Nach der Umstellung gelten die neuen Reiter für alle mit Arsenal-Rechten, unabhängig vom Schalter. Das Arsenal-Script liest die neuen Tabellen erst, wenn es angepasst ist.',
    area: 'Adminpanel',
    defaultStage: 'off',
  },
  {
    key: 'arsenal.roles',
    title: 'Arsenal: Arsenale je Rolle und Seite 05.3 Arsenal',
    description: 'Wunsch 15.12.2026: Unter Adminpanel › Missionen › Arsenal der Reiter „Rollen“ (Waffen- und Itemklassen je Rolle, Liste und Matrix, „Gleich wie“, „Für alle Rollen“) und für Mitglieder die Seite 05.3 Arsenal unter Lexikon & Technik: eigener Rang mit Stufe, eigene Rollen laut Slotfreigaben, Suche „Wo gibt es …?“ und je Rolle die Waffen nach Stufe. Nur zum Nachschauen, das Arsenal im Spiel ändert sich nicht. Braucht die neue Struktur (arsenal.tables).',
    area: 'Adminpanel',
    defaultStage: 'off',
    pr: 379,
  },
  {
    key: 'portal.mobilehead',
    title: 'Handy: aufgeräumte Kopfleiste',
    description: 'Unter 900 px Breite stehen oben nur noch Emblem, Seitentitel, Glocke und Menü. Serverstatus, Entwickler/Einsatzportal, Wunsch, Feedback und Credits wandern als Schnellzugriff oben in die ausklappbare Navigation; ein Punkt am Menüknopf zeigt neue Tickets oder eine Störung. Aus: alle Knöpfe wie bisher in der Kopfleiste (bei vielen Knöpfen wird der Titel abgeschnitten).',
    area: 'Ganzes Portal',
    defaultStage: 'off',
  },
  // Schon fertige Teile, nachträglich schaltbar (Standard „Alle“ = wie bisher); Server-Sperre über FEATURE_API
  {
    key: 'dashboard.recap',
    title: 'Dashboard: Rückblick',
    description: 'Eingeklappte Zeile ganz oben auf dem Dashboard: was seit dem letzten Besuch passiert ist, letzter Einsatz und Mitgliederzahlen.',
    area: 'Dashboard',
    defaultStage: 'all',
    permanent: true,
    pr: 107,
  },
  {
    key: 'dashboard.who',
    title: 'Dashboard: Wer ist da',
    description: 'Liste unter „Jetzt“, wer gerade in TeamSpeak, im Spiel oder im Portal ist.',
    area: 'Dashboard',
    defaultStage: 'all',
    permanent: true,
    pr: 107,
  },
  {
    key: 'portal.year-review',
    title: 'Jahresrückblick',
    description: 'Hinweis auf dem Dashboard und Pop-up mit dem eigenen Jahr. Zeitraum, Kapitel und Designs stellt das Adminpanel ein; die Vorschau dort geht immer.',
    area: 'Dashboard',
    defaultStage: 'all',
    permanent: true,
    pr: 118,
  },
  {
    key: 'missions.bingo',
    title: 'Missions-Bingo',
    description: 'Reiter „05 Bingo“ im Einsatz und die Karte im Konto. Der Hauptschalter im Adminpanel bleibt und steuert weiter Discord-Post und Runden.',
    area: 'Missionen',
    defaultStage: 'all',
    permanent: true,
    pr: 129,
  },
  {
    key: 'missions.gallery',
    title: 'Einsatz-Galerie',
    description: 'Reiter „04 Bilder“ im Einsatz: Hochladen, Markieren, Bild der Woche wählen. Das Bild der Woche auf der Startseite und die Moderation im Adminpanel bleiben.',
    area: 'Missionen',
    defaultStage: 'all',
    permanent: true,
    pr: 128,
  },
  {
    key: 'briefing.tacmap',
    title: 'Lagekarte (PLANOPS) im Briefing',
    description: 'PLANOPS-Link im Briefing eintragen, Vorschaubild und Live-Karte im Portal. Die Gastansicht folgt weiter nur ihrer eigenen Freigabe.',
    area: 'Missionen',
    defaultStage: 'all',
    permanent: true,
    pr: 123,
  },
  {
    key: 'account.push',
    title: 'App & Push-Benachrichtigungen',
    description: 'Karte „App & Push“ im Konto: Push je Gerät einschalten und testen. Aus: keine neuen Abos; bestehende bekommen weiter Nachrichten.',
    area: 'Konto',
    defaultStage: 'all',
    permanent: true,
    pr: 110,
  },
] as const satisfies readonly FeatureFlagDef[]

/**
 * Server-Sperre je Schalter: API-Pfade (ohne Adminpanel), die nur antworten, wenn die angemeldete Person den Schalter
 * sieht (server/middleware/features.ts). Gäste und Nicht-Freigeschaltete prüft der Endpunkt selbst wie bisher.
 */
export const FEATURE_API: readonly { key: string, path: RegExp }[] = [
  { key: 'dashboard.recap', path: /^\/api\/dashboard\/recap(?:\?|$)/ },
  { key: 'portal.year-review', path: /^\/api\/year-review(?:\?|$)/ },
  { key: 'missions.bingo', path: /^\/api\/(?:missions\/\d+\/bingo|bingo\/)/ },
  { key: 'missions.gallery', path: /^\/api\/(?:missions\/\d+\/gallery|gallery\/\d+\/?(?:\?|$))/ },
  { key: 'briefing.tacmap', path: /^\/api\/missions\/\d+\/map-preview(?:\?|$)/ },
  { key: 'portal.wunschwand', path: /^\/api\/clan-wishes(?:\?|\/|$)/ },
  { key: 'account.push', path: /^\/api\/push\/(?:subscribe|test)(?:\?|$)/ },
  { key: 'shop.arsenal', path: /^\/api\/account\/steam(?:\?|\/|$)/ },
  { key: 'arsenal.roles', path: /^\/api\/arsenal(?:\?|\/|$)/ },
  { key: 'shop.credits', path: /^\/api\/credits(?:\?|\/|$)/ },
  { key: 'shop.donations', path: /^\/api\/donations(?:\?|\/|$)/ },
  // vor shop.catalog: der erste Treffer zählt
  { key: 'shop.requests', path: /^\/api\/shop\/requests(?:\?|\/|$)/ },
  { key: 'shop.market', path: /^\/api\/shop\/market(?:\?|\/|$)/ },
  { key: 'shop.gifts', path: /^\/api\/shop\/gifts(?:\?|\/|$)/ },
  { key: 'shop.catalog', path: /^\/api\/shop(?:\?|\/|$)/ },
]

/** Schalter, hinter dem ein API-Pfad liegt (null = keiner) */
export function featureForPath(path: string): FeatureKey | null {
  const hit = FEATURE_API.find(a => a.path.test(path))
  if (!hit) return null
  // Vorschau des Jahresrückblicks im Adminpanel geht immer (der Endpunkt prüft das Recht selbst)
  if (hit.key === 'portal.year-review' && /[?&]preview=1(?:&|$)/.test(path)) return null
  return hit.key as FeatureKey
}

/** Dauerhaft schaltbares Modul (kein Ausbau-Hinweis)? */
export const isPermanentFeature = (key: string) => !!(featureFlagDef(key) as { permanent?: boolean } | null)?.permanent

export type FeatureKey = (typeof FEATURE_FLAGS)[number]['key']

export const isFeatureStage = (v: unknown): v is FeatureStage => typeof v === 'string' && (FEATURE_STAGES as readonly string[]).includes(v)
export const isFeatureKey = (v: unknown): v is FeatureKey => typeof v === 'string' && FEATURE_FLAGS.some(f => f.key === v)
export const featureFlagDef = (key: string): FeatureFlagDef | null => FEATURE_FLAGS.find(f => f.key === key) ?? null

/** Stufen in Erprobung: dort tragen die Teile „BETA“ und den Knopf „Rückmeldung“ */
export const isBetaStage = (stage: FeatureStage) => stage === 'su' || stage === 'test'

const KEY_RE = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/

/** Fehler im Verzeichnis (leer = in Ordnung): Schlüsselform, doppelte Schlüssel, Texte, Standardstufe, PR */
export function featureFlagProblems(defs: readonly FeatureFlagDef[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const d of defs) {
    if (!KEY_RE.test(d.key) || d.key.length > 64) out.push(`${d.key}: Schlüssel muss „bereich.name“ sein (klein, höchstens 64 Zeichen)`)
    if (seen.has(d.key)) out.push(`${d.key}: Schlüssel doppelt`)
    seen.add(d.key)
    if (!d.title.trim() || d.title.length > 120) out.push(`${d.key}: Titel fehlt oder ist zu lang`)
    if (!d.description.trim()) out.push(`${d.key}: Beschreibung fehlt`)
    if (!(FEATURE_PAGES as readonly string[]).includes(d.area)) out.push(`${d.key}: Seite fehlt oder ist unbekannt`)
    if (!isFeatureStage(d.defaultStage)) out.push(`${d.key}: unbekannte Standardstufe`)
    if (d.pr !== undefined && (!Number.isInteger(d.pr) || d.pr <= 0)) out.push(`${d.key}: PR-Nummer ungültig`)
  }
  return out
}

/**
 * Wirksame Stufe je Schalter aus dem Verzeichnis und den Datenbankzeilen: unbekannte Schlüssel und ungültige Stufen
 * zählen nicht, fehlende Schalter haben ihre Standardstufe.
 */
export function resolveFeatureStages<K extends string>(
  defs: readonly { key: K, defaultStage: FeatureStage }[],
  rows: readonly { key: string, stage: string }[],
): Record<K, FeatureStage> {
  const stored = new Map(rows.filter(r => isFeatureStage(r.stage)).map(r => [r.key, r.stage as FeatureStage]))
  const out = {} as Record<K, FeatureStage>
  for (const d of defs) out[d.key] = stored.get(d.key) ?? d.defaultStage
  return out
}

/** Wer schaut: freigeschaltetes Mitglied, ggf. Superuser oder auf der Tester-Liste; null = nicht angemeldet/freigeschaltet */
export interface FeatureViewer {
  isSuperuser: boolean
  isTester: boolean
}

/** Sieht diese Person einen Schalter in dieser Stufe? Aus: niemand · Superuser · Tester: Tester und Superuser · Alle: alle Mitglieder */
export function stageAllows(stage: FeatureStage, viewer: FeatureViewer | null): boolean {
  if (!viewer) return false
  switch (stage) {
    case 'all': return true
    case 'test': return viewer.isSuperuser || viewer.isTester
    case 'su': return viewer.isSuperuser
    default: return false
  }
}

/** Für den Browser: welche Schalter die Person sieht und welche davon als BETA gekennzeichnet sind */
export function viewerFeatures<K extends string>(stages: Record<K, FeatureStage>, viewer: FeatureViewer | null): { on: K[], beta: K[] } {
  const keys = Object.keys(stages) as K[]
  const on = keys.filter(k => stageAllows(stages[k], viewer))
  return { on, beta: on.filter(k => isBetaStage(stages[k])) }
}

/** Seit FEATURE_CLEANUP_DAYS Tagen für alle und keine offene Rückmeldung → Schalter im Code ausbauen? */
export function featureCleanupDue(stage: FeatureStage, since: Date | string | null, openFeedback: number, now: Date): boolean {
  if (stage !== 'all' || !since || openFeedback > 0) return false
  const at = typeof since === 'string' ? Date.parse(since) : since.getTime()
  return Number.isFinite(at) && now.getTime() - at >= FEATURE_CLEANUP_DAYS * 24 * 3600 * 1000
}

/** Titel des FED-Tickets aus einer Beta-Rückmeldung */
export function featureFeedbackTitle(def: Pick<FeatureFlagDef, 'title'>, title: string): string {
  return `Beta ${def.title}: ${title.trim()}`.slice(0, 160)
}

/** Text des FED-Tickets: Rückmeldung und Bezug auf den Schalter (Board ohne eigene Anzeige des Bezugs) */
export function featureFeedbackBody(def: Pick<FeatureFlagDef, 'key'>, stage: FeatureStage, body: string): string {
  return `${body.trim()}\n\n— Rückmeldung zur Beta, Feature-Schalter ${def.key} (Stufe ${FEATURE_STAGE_LABEL[stage]})`
}

/* ---------- Liste im Entwicklerportal: filtern, sortieren, nach Seite gruppieren ---------- */

export const FEATURE_SORTS = {
  title: 'Name',
  key: 'Schlüssel',
  stage: 'Stufe (Aus → Alle)',
  changed: 'Zuletzt umgestellt',
  feedback: 'Offene Rückmeldungen',
} as const
export type FeatureSort = keyof typeof FEATURE_SORTS

/** Stufen-Filter: eine Stufe oder ein Zustand („In Erprobung“ = Superuser/Tester) */
export const FEATURE_STAGE_FILTERS = {
  '': 'Jede Stufe',
  'off': 'Aus',
  'su': 'Superuser',
  'test': 'Tester',
  'all': 'Alle',
  'beta': 'In Erprobung (BETA)',
  'feedback': 'Mit offener Rückmeldung',
  'cleanup': 'Zum Ausbauen',
} as const
export type FeatureStageFilter = keyof typeof FEATURE_STAGE_FILTERS

export interface FeatureListRow {
  key: string
  title: string
  description: string
  area: string
  stage: FeatureStage
  /** ISO-Zeit der letzten Umstellung, null = nie */
  changedAt: string | null
  feedback: { total: number, open: number }
  cleanup: boolean
}

export interface FeatureListQuery {
  /** Suche in Name, Schlüssel, Beschreibung und Seite (Groß/klein egal, alle Wörter müssen vorkommen) */
  q?: string
  stage?: FeatureStageFilter
  /** Nur diese Seite ('' = alle) */
  page?: string
  sort?: FeatureSort
  /** Nach Seite gruppieren (Standard an) */
  group?: boolean
}

export interface FeatureListGroup<T> {
  /** null = ohne Gruppierung */
  page: string | null
  rows: T[]
}

const pageRank = (p: string) => {
  const i = (FEATURE_PAGES as readonly string[]).indexOf(p)
  return i < 0 ? FEATURE_PAGES.length : i
}

function stageMatches(r: FeatureListRow, f: FeatureStageFilter): boolean {
  switch (f) {
    case '': return true
    case 'beta': return isBetaStage(r.stage)
    case 'feedback': return r.feedback.open > 0
    case 'cleanup': return r.cleanup
    default: return r.stage === f
  }
}

const byTitle = (a: FeatureListRow, b: FeatureListRow) => a.title.localeCompare(b.title, 'de') || a.key.localeCompare(b.key)

function compare(sort: FeatureSort): (a: FeatureListRow, b: FeatureListRow) => number {
  switch (sort) {
    case 'key': return (a, b) => a.key.localeCompare(b.key)
    case 'stage': return (a, b) => FEATURE_STAGES.indexOf(a.stage) - FEATURE_STAGES.indexOf(b.stage) || byTitle(a, b)
    // Neueste zuerst, nie umgestellte ans Ende
    case 'changed': return (a, b) => (b.changedAt ?? '').localeCompare(a.changedAt ?? '') || byTitle(a, b)
    case 'feedback': return (a, b) => b.feedback.open - a.feedback.open || b.feedback.total - a.feedback.total || byTitle(a, b)
    default: return byTitle
  }
}

/** Die Liste der Schalter gefiltert, sortiert und (Standard) nach Seite gruppiert, Seiten in Navigations-Reihenfolge */
export function featureListView<T extends FeatureListRow>(rows: readonly T[], query: FeatureListQuery = {}): FeatureListGroup<T>[] {
  const words = (query.q ?? '').toLocaleLowerCase('de').split(/\s+/).filter(Boolean)
  const hit = rows.filter((r) => {
    if (query.page && r.area !== query.page) return false
    if (!stageMatches(r, query.stage ?? '')) return false
    if (!words.length) return true
    const hay = `${r.title} ${r.key} ${r.description} ${r.area}`.toLocaleLowerCase('de')
    return words.every(w => hay.includes(w))
  }).sort(compare(query.sort ?? 'title'))
  if (query.group === false) return hit.length ? [{ page: null, rows: hit }] : []
  const groups = new Map<string, T[]>()
  for (const r of hit) groups.set(r.area, [...(groups.get(r.area) ?? []), r])
  return [...groups.entries()]
    .sort(([a], [b]) => pageRank(a) - pageRank(b) || a.localeCompare(b, 'de'))
    .map(([page, list]) => ({ page, rows: list }))
}

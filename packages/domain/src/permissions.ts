export interface PermissionDefinition {
  key: string
  name: string
  area: string
  description?: string
}

/**
 * Die Funktionen (Berechtigungen) des Portals: die 34 der Demo (Stand 04.12.2026, Quelle Demo-Datenbestand `perms`)
 * plus `changelog.edit` (05.12.2026, in der Demo pflegten nur Superuser den Changelog), `teamspeak.manage`, `promo.review`
 * (06.12.2026, 03.3 Beförderungen), `notify.send` (06.12.2026, Benachrichtigungscenter) `landing.edit` (06.12.2026, Landingpage-Baukasten) `training.milestones` (06.12.2026, Ausbildungscenter) `gallery.moderate` (07.12.2026, Einsatz-Galerie) `status.manage` (07.12.2026, Serverstatus) `aar.questions` (07.12.2026, AAR-Fragenkatalog), `aar.candidate.decide` und `candidate.mentor` (08.12.2026, Anwärter-Bewertung), `slots.assignAny` (08.12.2026, Einteilen ohne Freigabe), `bingo.manage` (09.12.2026, Bingo-Verwaltung), `arsenal.view` und `arsenal.edit` (09.12.2026, Arsenal), `shop.catalog` und `shop.purchases` (10.12.2026, Punkteshop), `shop.custom` und `shop.services` (10.12.2026, Shop-Anfragen), `shop.market` (10.12.2026, Marktplatz), `mission.training` und `mission.drill` (12.12.2026, Missionstyp je Recht), `wishes.clan` (13.12.2026, Wunschwand), `mission.plan` (13.12.2026, Kalender zur Missionsvorplanung), `discord.manage`, `gameserver.manage` und `skilltree.manage` (18.12.2026, WUN-82: je Verbindung ein eigenes Recht). Reihenfolge = Anzeige in 06 Rechte.
 * Die Datenbank-Tabelle `permission` wird aus dieser Liste befüllt; Code prüft nur gegen diese Schlüssel.
 */
export const PERMISSIONS = [
  { key: 'mission.approve', name: 'Abweichende Slotlisten genehmigen', area: 'Missionen', description: 'Missionen genehmigen oder mit Begründung ablehnen, deren Slotliste Begrenzungen missachtet („Slotlimits überschreiben“ mit echtem Verstoß) oder den Bereich eines Slots gegenüber der Team-Vorlage ändert. Das gilt auch für eigene Missionen.' },
  { key: 'mission.create', name: 'Missionen erstellen', area: 'Missionen', description: 'Neue Missionen im Assistenten anlegen. Hauptevents und Offduties gehen damit immer; Ausbildungen und Manöver brauchen zusätzlich ihre eigene Funktion.' },
  { key: 'mission.training', name: 'Ausbildungen erstellen', area: 'Missionen', description: 'Zusammen mit „Missionen erstellen“: Typ Ausbildung im Assistenten wählen und die Art einer Mission auf Ausbildung ändern.' },
  { key: 'mission.drill', name: 'Manöver erstellen', area: 'Missionen', description: 'Zusammen mit „Missionen erstellen“: Typ Manöver im Assistenten wählen und die Art einer Mission auf Manöver ändern.' },
  { key: 'mission.plan', name: 'Missionsvorplanung', area: 'Missionen', description: 'Im Kalender (02.3) Anträge auf vorgeplante Missionen genehmigen oder ablehnen, Einträge direkt eintragen, verschieben, tauschen und absagen, Hauptzeus ändern und Sperrtage anlegen. Wie weit vorgeplant werden darf, legt ein Superuser unter Missionen › Einstellungen fest.' },
  { key: 'slots.own', name: 'Eigene Team-Vorlagen', area: 'Missionen', description: 'Eigene Gruppen- und Trupp-Vorlagen anlegen und beim Missionsbau nutzen – nur für einen selbst sichtbar.' },
  { key: 'mission.manage', name: 'Alle Missionen verwalten', area: 'Missionen', description: 'Briefing, Slots, Zeus-Modus und AAR jeder Mission. Eigene Missionen (Hauptzeus, Zeus, Missionsbauer) gehen immer.' },
  { key: 'slots.assignAny', name: 'Ohne Freigabe einteilen', area: 'Missionen', description: 'Im Zeus-Modus andere auf Slots setzen (auch als festen Inhaber) oder bestätigen, für deren Rolle sie keine Freigabe haben. Ohne diese Funktion geht das nur mit Freigabe – auch für den Hauptzeus.' },
  { key: 'event.edit', name: 'Events nachbearbeiten', area: 'Missionen', description: 'Event-Details, Briefing, Missionszeit, Teilnehmer, Rollen und Beförderungen – auch nach dem AAR.' },
  { key: 'event.offduty', name: 'Offduty-Zeiten werten', area: 'Missionen', description: 'Offduties geben standardmäßig keine Zeiten. Mit dieser Funktion lässt sich das in der Nachbearbeitung freigeben – die Zeiten werden dann gutgeschrieben und zählen für den Mittelwert der Missionsdauer.' },
  { key: 'feedback.worst', name: '„Schlechtester Spieler“ einsehen', area: 'Missionen', description: 'Stimmen und Begründungen für den schlechtesten Spieler in der Feedback-Auswertung. Ohne die Funktion sieht man nur den besten Spieler.' },
  { key: 'feedback.view', name: 'Feedback mit Namen einsehen', area: 'Missionen', description: 'Wer welches Missionsfeedback geschrieben hat und wer noch aussteht, und das Feedback, das Mitglieder einzelnen Personen gegeben haben. Ohne die Funktion ist die Auswertung anonym.' },
  { key: 'promo.direct', name: 'Ränge ändern & Beförderungen vormerken', area: 'Beförderungen', description: 'Befördern, außerordentlich befördern, degradieren – sofort oder vorgemerkt. Vorgemerkte spricht der Zeus bei einer Mission aus, oder man spricht sie im Reiter Beförderungen aus.' },
  { key: 'promo.propose', name: 'Vorgemerkte Beförderungen im AAR aussprechen', area: 'Beförderungen', description: 'Nur bei Hauptevents und Manövern: im AAR abhaken, welche vorgemerkten Beförderungen in der Mission ausgesprochen wurden. Wer die Mission leitet, darf das immer. Vorschlagen im AAR gibt es nicht mehr.' },
  { key: 'promo.review', name: 'Beförderungsübersicht: vormerken & ablehnen', area: 'Beförderungen', description: 'Menü 03.3 Beförderungen: Stand aller Mitglieder einsehen, fällige Beförderungen zum nächsten Rang vormerken oder mit Begründung ablehnen. Vormerkungen spricht der Zeus bei einer Mission aus.' },
  { key: 'promo.approve', name: 'Beförderungen aus AARs freigeben', area: 'Beförderungen', description: 'Offene Beförderungsvorschläge aus früheren AARs freigeben oder ablehnen.' },
  { key: 'modset.edit', name: 'Modset & optionale Mods bearbeiten', area: 'Technik', description: 'Kern-Mods, Creator DLCs, optionale Mods und Version des Modset-Presets.' },
  { key: 'changelog.edit', name: 'Changelog pflegen', area: 'Technik', description: 'Einträge im Changelog anlegen, ändern und löschen.' },
  { key: 'status.manage', name: 'Serverstatus: Meldungen schreiben', area: 'Technik', description: 'Unter Adminpanel › Verbindungen › Status Wartungen ankündigen und Störungen melden, fortschreiben, beenden und löschen. Bekommt eine Glocken-Nachricht, wenn ein Dienst ausfällt. Prüfungen, Discord und die öffentliche Seite stellt nur ein Superuser ein.' },
  { key: 'notify.send', name: 'Benachrichtigungen versenden', area: 'Kommunikation', description: 'Ankündigungen und Systemnachrichten an alle Mitglieder schicken (auf Wunsch mit Pflicht zur Bestätigung), sehen, wer gelesen und bestätigt hat, Nachrichten zurückziehen und die Willkommensnachricht pflegen.' },
  { key: 'signup.offConfirm', name: 'Manöver-Abmeldungen einsehen & bestätigen', area: 'Missionen', description: 'Gründe von Abmeldungen vom Manöver sehen und die Abmeldungen bestätigen oder mit Begründung ablehnen. Wer die Funktion hat, meldet sich selbst und andere direkt bestätigt ab.' },
  { key: 'signup.reserve', name: 'Mitglieder auf Reserve setzen', area: 'Missionen', description: 'In der Teilnahmeübersicht einer Mission. Mitglieder selbst wählen nur Ja, Nein oder Später.' },
  { key: 'slots.templates', name: 'Slotvorlagen, Rollen & Bereiche bearbeiten', area: 'Adminpanel', description: 'Team-Vorlagen für neue Missionen, Begrenzungen (z. B. 1 Sanitäter pro Gruppe), Rollenkatalog und Bereiche.' },
  { key: 'aar.questions', name: 'AAR-Fragen bearbeiten', area: 'Adminpanel', description: 'Fragen des Feedbackbogens nach dem AAR unter Adminpanel › Missionen › AAR-Fragen anlegen, ändern, sortieren und deaktivieren: Typ, Pflicht, Hinweis, für wen und bei welchen Events sie erscheinen.' },
  { key: 'catalog.edit', name: 'Karten, Loadouts & Funkgeräte pflegen', area: 'Adminpanel', description: 'Auswahllisten für die Missionserstellung.' },
  { key: 'arsenal.view', name: 'Arsenal ansehen', area: 'Adminpanel', description: 'Adminpanel › Missionen › Arsenal lesen: Waffenklassen mit Stufen, Spieler-Items, Nutzertabelle der Arma-DB und den Stand des Rang-Abgleichs.' },
  { key: 'arsenal.edit', name: 'Arsenal bearbeiten', area: 'Adminpanel', description: 'Waffenklassen in der Arma-DB ändern (Klassennamen, Stufen, Verschieben), den Import aus dem SQF ausführen, Spieler-Items von Hand vergeben oder entziehen, die Zeile _SP_PLAYER_ ändern und den Abgleich anstoßen. Tabellen einrichten und den Abgleich an- und ausschalten nur Superuser.' },
  { key: 'shop.catalog', name: 'Katalog verwalten', area: 'Shop', description: 'Adminpanel › Shop › Katalog: Produkte und Tags anlegen, ändern und deaktivieren (Preis, Klassennamen, Waffenklassen, Kaufgrenzen, Voraussetzung, Bestätigung, Rückgabe, Abo, Saison).' },
  { key: 'shop.purchases', name: 'Käufe bestätigen und erstatten', area: 'Shop', description: 'Adminpanel › Shop › Käufe: Käufe mit Bestätigungspflicht bestätigen oder mit Begründung ablehnen, erstatten, die Bibliothek anderer Mitglieder und das Kaufprotokoll sehen. Käufe ganz entfernen nur Superuser.' },
  { key: 'shop.custom', name: 'Individuelle Items prüfen', area: 'Shop', description: 'Adminpanel › Shop › Individuelle Items: Anfragen prüfen, limitieren (Waffenklassen), freischalten oder ablehnen (optional mit Ablehnungsgebühr).' },
  { key: 'shop.services', name: 'Dienstleistungen verwalten', area: 'Shop', description: 'Adminpanel › Shop › Dienstleistungen: Anfragen übernehmen, Angebote machen, Zeitplan pflegen, Prerelease und Abschluss; als zuständige Person am Produkt auch ohne dieses Recht.' },
  { key: 'shop.market', name: 'Auf dem Marktplatz anbieten', area: 'Shop', description: 'Unter Meine Bibliothek › Marktplatz eigene Dienstleistungen für Arma 3 gegen Credits einstellen. Jedes Angebot erscheint erst nach Freigabe durch „Dienstleistungen verwalten“. Bezahlt wird bei der Einigung, ausgezahlt beim Abschluss abzüglich der Marktplatzgebühr.' },
  { key: 'org.edit', name: 'Organisation bearbeiten', area: 'Adminpanel', description: 'Organigramm, OEs, Dienstposten (Einheit, Soll-Stärke, Voraussetzungen), Laufbahnen mit Wechselregeln und die Aufnahme-Checkliste.' },
  { key: 'ranks.edit', name: 'Ränge & Beförderungsordnung bearbeiten', area: 'Adminpanel', description: 'Ränge anlegen und ändern: benötigte Stunden, Faktor für die Mindestzeit, feste Tage, Ranggruppe und Reihenfolge.' },
  { key: 'gallery.moderate', name: 'Galerie moderieren', area: 'Kommunikation', description: 'Bilder der Einsatz-Galerie mit Grund löschen (Papierkorb 7 Tage, der Uploader bekommt eine Nachricht ohne deinen Namen), gemeldete Bilder freigeben, Markierungen und Titel entfernen, Papierkorb und Protokoll im Adminpanel unter Portal & Rechte → Galerie.' },
  { key: 'wishes.clan', name: 'Wunschwand verwalten', area: 'Kommunikation', description: 'Wünsche auf der Wunschwand beantworten und ihren Stand setzen, ausblenden, zusammenführen und als Portal-Ticket übernehmen, Kommentare löschen. Sieht auch bei anonymen Wünschen den Namen. Einstellungen unter Adminpanel › Personal › Wunschwand.' },
  { key: 'bingo.manage', name: 'Bingo verwalten', area: 'Adminpanel', description: 'Adminpanel › Portal & Rechte › Bingo: Missions-Bingo an- und ausschalten, Einsprüche und automatische Felder einstellen, Portal-Felder anlegen und bearbeiten und Felder von Mitgliedern löschen.' },
  { key: 'landing.edit', name: 'Landingpage bearbeiten', area: 'Adminpanel', description: 'Die öffentliche Startseite im Baukasten (06.10) ändern: Bausteine einfügen, sortieren, Inhalt, Layout und Sichtbarkeit einstellen, Bilder hochladen, veröffentlichen und frühere Versionen wiederherstellen.' },
  { key: 'discord.manage', name: 'Discord verwalten', area: 'Verbindungen', description: 'Adminpanel › Verbindungen › Discord komplett: Hauptschalter, Zugangsdaten (Bot-Token, Client-Secret), Server und Freischalt-Rollen, Rollen-Zuordnung, Channels, Missions-Channels und alle Nachrichten-Vorlagen.' },
  { key: 'teamspeak.manage', name: 'TeamSpeak verwalten', area: 'Verbindungen', description: 'Adminpanel › Verbindungen › TeamSpeak komplett: Zugangsdaten und An/Aus, Servergruppen den Rängen, Laufbahnen, Dienstposten und OEs zuordnen, In-Game-Channels festlegen, Verknüpfungen lösen und den Abgleich anstoßen.' },
  { key: 'gameserver.manage', name: 'Gameserver verwalten', area: 'Verbindungen', description: 'Adminpanel › Verbindungen › Gameserver komplett: Arma-3-Server anlegen, ändern (Adresse, Ports, Passwort, Standard, Statusprüfung), sortieren und löschen.' },
  { key: 'skilltree.manage', name: 'Skilltree verwalten', area: 'Verbindungen', description: 'Adminpanel › Verbindungen › Skilltree komplett: Adresse und Projekte mit Client-Secret einrichten, Verbindung und Meldungen testen, Verknüpfungen bestätigen und lösen, Rücknahmen. Verknüpfungen bestätigen dürfen auch alle mit „Meilensteine vergeben“.' },
  { key: 'person.career', name: 'Laufbahn, Dienstposten & OE ändern', area: 'Personal' },
  { key: 'member.onboard', name: 'Anwärter aufnehmen', area: 'Personal', description: 'Anwärter anlegen, die Aufnahme-Checkliste abhaken und in die Mannschaft übernehmen.' },
  { key: 'person.discord', name: 'Discord-Konten zuordnen', area: 'Personal', description: 'Anfragen bestätigen oder ablehnen, mit denen ein Discord-Konto einer Personalakte zugeordnet wird.' },
  { key: 'person.unlock', name: 'Slotfreigaben vergeben', area: 'Personal' },
  { key: 'training.milestones', name: 'Meilensteine vergeben', area: 'Personal', description: 'Im Profil im Reiter Ausbildungen erreichte Meilensteine abhaken oder zurücknehmen. Erfüllt das eine Regel im Ausbildungscenter, bekommt das Mitglied die Freigabe sofort. Die eigenen Meilensteine gehen nicht (außer Superuser).' },
  { key: 'aar.candidate.decide', name: 'Anwärter-Bewertungen prüfen', area: 'Personal', description: 'Alle Bewertungen von Anwärtern zu einem Event sehen, kommentieren und entscheiden, ob das Event zählt oder nicht (Eintrag in der Dienstakte, Voraussetzung für die Beförderung). Unter Adminpanel › Personal › Anwärter.' },
  { key: 'candidate.mentor', name: 'Mentoren zuweisen', area: 'Personal', description: 'Anwärtern einen Mentor zuweisen oder ihn wieder entfernen. Der Mentor wird nach jedem Event als Bewerter angefragt, wenn der Rang das vorsieht.' },
  { key: 'person.hours', name: 'Stunden korrigieren & Stichtag setzen', area: 'Personal' },
  { key: 'person.notes', name: 'Interne Notizen lesen & schreiben', area: 'Personal', description: 'Notizen in der Akte sieht nur, wer diese Funktion hat – das Mitglied selbst nur mit dieser Funktion.' },
  { key: 'person.activity', name: 'Inaktive anschreiben & als aktiv markieren', area: 'Personal', description: 'In der Mitgliederliste (Inaktive) und im Profil: Inaktiven eine Discord-Nachricht schicken (Vorlage unter Adminpanel › Verbindungen › Discord › Nachrichten) eine Person von Hand als aktiv markieren (Zuletzt aktiv = heute) und Mitglieder ausklammern, die bewusst inaktiv bleiben (Status „Ausgeklammert“, nicht angeschrieben).' },
  { key: 'person.leave', name: 'Urlaubsanträge bestätigen', area: 'Personal', description: 'Offene Anträge erscheinen in der Mitgliederliste.' },
  { key: 'person.records', name: 'Sanktionen, Entlassungen & Sonstiges eintragen', area: 'Personal' },
  { key: 'person.recordsEdit', name: 'Dienstakte korrigieren', area: 'Personal', description: 'Einträge der Dienstakte bearbeiten (Datum, Art, Text) oder löschen, z. B. bei Tippfehlern. Ändert keine Ränge, Laufbahnen oder Stunden. Jede Korrektur landet im Korrekturprotokoll der Akte.' },
  { key: 'person.sanction', name: 'Sanktionen verhängen & Zähler zurücksetzen', area: 'Personal', description: 'Sanktionen mit Wirkung verhängen (Wartezeit beim Slotten, Rollensperre, Herabstufung) und den Zähler für unentschuldigtes Fehlen zurücksetzen – wahlweise mit Aufheben laufender Sanktionen.' },
  { key: 'sanctions.rules', name: 'Sanktionsstaffel bearbeiten', area: 'Adminpanel', description: 'Stufen der Wartezeit nach unentschuldigtem Fehlen und die Regel für wiederholtes Fehlen in derselben Rolle.' },
  { key: 'sanc.kpf', name: 'Sanktionen: Ebene Kompanieführung', area: 'Sanktionsmatrix', description: 'Darf Vergehen aller Stufen sanktionieren, für die die Matrix die Kompanieführung oder eine niedrigere Ebene vorsieht.' },
  { key: 'sanc.stv', name: 'Sanktionen: Ebene Stv. Kompanieführung', area: 'Sanktionsmatrix', description: 'Darf sanktionieren, wo die Matrix Stv. Kompanieführung, Zeus/Admin oder Zugführung vorsieht.' },
  { key: 'sanc.zeus', name: 'Sanktionen: Ebene Zeus/Admin', area: 'Sanktionsmatrix', description: 'Darf sanktionieren, wo die Matrix Zeus/Admin oder Zugführung vorsieht. Die Zeus einer Mission (Zeus-Slot) haben diese Ebene für Vergehen in ihrer Mission automatisch.' },
  { key: 'sanc.zgf', name: 'Sanktionen: Ebene Zugführung', area: 'Sanktionsmatrix', description: 'Darf sanktionieren, wo die Matrix die Zugführung vorsieht.' },
  { key: 'person.sanctions', name: 'Sanktionen in Dienstakten einsehen', area: 'Personal' },
] as const satisfies readonly PermissionDefinition[]

export type PermissionKey = (typeof PERMISSIONS)[number]['key']

export const PERMISSION_KEYS: readonly PermissionKey[] = PERMISSIONS.map(p => p.key)

const keySet: ReadonlySet<string> = new Set(PERMISSION_KEYS)

export function isPermissionKey(value: string): value is PermissionKey {
  return keySet.has(value)
}

/**
 * Missionstypen, die neben „Missionen erstellen“ eine eigene Funktion brauchen (FED-8). Hauptevent und Offduty
 * sind frei. Die Typen als Zeichenketten, damit diese Datei nicht von missions/ abhängt.
 */
export const MISSION_TYPE_PERMISSION: Readonly<Record<string, PermissionKey>> = {
  training: 'mission.training',
  drill: 'mission.drill',
}

/** Darf jemand mit diesen Funktionen eine Mission dieses Typs anlegen bzw. auf diesen Typ ändern? */
export function mayUseMissionType(permissions: readonly string[], type: string): boolean {
  const need = MISSION_TYPE_PERMISSION[type]
  return !need || permissions.includes(need)
}

/**
 * Funktionen, die es vor ihrer Abspaltung nicht gab: Wer laut Altbestand (Demo-Import) die alte Funktion hat,
 * bekommt die neuen dazu – so wie die Migration 0105 es für das laufende Portal getan hat.
 */
export const SPLIT_PERMISSIONS: Readonly<Partial<Record<PermissionKey, readonly PermissionKey[]>>> = {
  'mission.create': ['mission.training', 'mission.drill'],
}

export function withSplitPermissions(keys: Iterable<string>): string[] {
  const out = new Set(keys)
  for (const k of [...out]) for (const extra of SPLIT_PERMISSIONS[k as PermissionKey] ?? []) out.add(extra)
  return [...out]
}

/** Sanktionsebenen der Matrix, höchste zuerst. Eine höhere Ebene darf alles, was die niedrigeren dürfen. */
export const SANCTION_LEVELS = [
  { key: 'kpf', name: 'Kompanieführung', level: 4, permission: 'sanc.kpf' },
  { key: 'stv', name: 'Stv. Kompanieführung', level: 3, permission: 'sanc.stv' },
  { key: 'zeus', name: 'Zeus/Admin', level: 2, permission: 'sanc.zeus' },
  { key: 'zgf', name: 'Zugführung', level: 1, permission: 'sanc.zgf' },
] as const satisfies readonly { key: string, name: string, level: number, permission: PermissionKey }[]

export type SanctionLevelKey = (typeof SANCTION_LEVELS)[number]['key']

# Paritätsliste

Abnahmekriterium für den Go-live: **Jede Funktion der Demo existiert auch im Neubau.** Quellen sind die
Funktionsdokumentation der Demo vom 04.12.2026 (28 Seiten) und die Demo selbst (Boards Landingpage, Login, Portal,
Gast im Paket vom 04.12.2026; Abgleich Oberfläche für Oberfläche am 05.12.2026). Ein Eintrag je Funktion, je Regel
und je Recht. Neue Funktionen der Demo nach dem 04.12.2026 kommen hier dazu.

**So wird die Liste gepflegt**

- Jeder Eintrag hat genau eine Phase. Wird eine Phase abgeschlossen, ohne einen ihrer Einträge abzuhaken, wandert
  er mit Vermerk in eine spätere Phase; kein offener Eintrag bleibt bei einer abgeschlossenen Phase stehen.
- Jede Phase hakt ihre Einträge ab (`[x]`), sobald die Funktion gebaut **und** geprüft ist.
- Spalte *Prüfung*: `V` = automatischer Test mit Vitest (Regeln, Domain), `P` = automatischer Test mit Playwright
  (Ablauf im Browser), `H` = dokumentierte Handprüfung. Wo `V` oder `P` steht, nennt der Haken den Test.
- Spalte *Phase* nach dem Migrationsplan: 3 Landingpage & Login · 4 Mitglieder & Organisation · 5 Missionen ·
  6 AAR, Zeiten, Feedback, Fehlen, 06.2 Bereiche · 7 Beförderungen, Akte, Sanktionen · 8 Rest & Go-live ·
  9 Discord-Bot · 10 TeamSpeak.
- Go-live erst, wenn kein Eintrag der Phasen 1 bis 8 mehr offen ist. Phase 9 und 10 folgen danach.

Stand: 363 von 376 erledigt (370 davon zählen für den Go-live; offen für den Go-live: 7 Handprüfungen auf dem Server).

| Phase | offen | erledigt |
|---|---|---|
| 1 Fundament | 0 | 1 |
| 3 Landingpage & Login | 0 | 24 |
| 4 Mitglieder & Organisation | 0 | 45 |
| 5 Missionen | 0 | 112 |
| 6 AAR, Zeiten, Feedback, Fehlen | 0 | 58 |
| 7 Beförderungen, Akte, Sanktionen | 0 | 77 |
| 8 Rest & Go-live | 7 | 45 |
| 9 Discord-Bot | 5 | 0 |
| 10 TeamSpeak | 1 | 1 |

**Phase 8 gebaut** (05.12.2026, Branch `claude/project-thread-csznw8`): restliche Dashboard-Karten, DSGVO (Auskunft,
Löschauftrag, Löschung durch Superuser mit Fundstellen und Protokoll, Löschfristen per Nitro-Task `privacy:retention`),
Briefing-Anlagen als Bild-Upload, Go-live-Vorbereitung (`/api/health` mit Job-Lebenszeichen, `ops/Caddyfile`,
`ops/backup.sh`, `ops/restore.sh`, `docs/betrieb.md`). Offen sind nur Handprüfungen, die echte Werte oder den Server
brauchen: LP-06, LP-07, DS-11, GL-01 bis GL-04. Festlegungen: Die Auskunft zeigt erhaltenes Feedback ohne Absender;
Löschung führt nur ein Superuser aus, nie den letzten; nach dem Go-live kein `pnpm data:import` mehr (würde Gelöschte
neu anlegen).

**Phase 7 abgeschlossen** (05.12.2026, Branch `claude/project-thread-qwikqt`): alle Einträge mit dem genannten Test
abgehakt. Der Import übernimmt Sanktionsmatrix, Staffel, Hinweis-Schwellen und Wechselregeln aus dem Demo-Datenbestand
(geschützt gegen Änderungen im Portal, `--force-sanctions`) und die verhängten Vergehen aus dem Blatt „Matrix“ der
Mitgliederliste (Personen ohne Akte nur im Bericht; bereits abgebaute Punkte gelten als abgebaut). Punkteabbau läuft
als Nitro-Task `sanctions:decay` täglich 03:15. Festlegung (Abgleich mit der Demo offen): Importierte Vergehen kann man nicht
zurücknehmen (es gibt keine Wirkungen dazu); Sanktionen mit Wirkung aus dem AAR (Manöver/Ausbildung) richten sich nach
der Matrix in der Datenbank.

**Phase 6 abgeschlossen** (05.12.2026, Branch `claude/project-thread-yiqerb`): alle Einträge mit dem genannten Test
abgehakt. AA-31: Probelauf mit den Originaldaten ohne Abweichung, nachdem abgebrochene Einsätze wie in den Sheets
zählen, Teilnahmen mit leerer Bereichszelle (Abzug als Strafe) 0 h bekommen und vier Formelfehler im Sheet behoben wurden. Bekannte Abweichung (Entscheidung 05.12.2026): Die KI-Formel der Mitgliederliste zählt die
„Extra“-Stunden von San, FzB, Präzi, KSupp, FSupp, LFz und AFz doppelt; das Portal zählt jedes Extra einmal, der
Bericht weist die Differenz als bekannt aus. Abweichung von der Demo: Besondere Einsatzzeit wird wie gespielte Zeit
weitergegeben (wie die Demo es anzeigt, „+ Kern-Inf.“), und der Import nimmt die Weitergabe-Faktoren der
Mitgliederliste statt der Demo.

**Phase 5 abgeschlossen** (05.12.2026, Branch `claude/phase5-abschluss`): alle Phase-5-Einträge gebaut und mit
dem genannten Test abgehakt. 06.2 Rollen (AD-08 bis AD-10) ist gebaut; der Teil Bereiche & Stundenverteilung (AD-11,
AD-25, AD-26) gehört zu Phase 6. Bewusst wie in der Demo: Eine Manöver-Absage ohne Grund wird angenommen und als
unentschuldigt angezeigt (SR-27/MI-21). Abweichung von der Demo: Bedingte Freigaben nehmen eine frei wählbare
Stufenliste statt nur „mindestens“ (Vorgabe 05.12.2026, „mindestens …“ bleibt als Vorbelegung).

**Phase 8 teilweise vorgezogen** (05.12.2026): 05 Lexikon & Technik, 05.1 Modset samt Editor und Preset-Download
(Dashboard und Einsatzseite verlinken ihn) und 07 Changelog sind gebaut und abgehakt (LX-01 bis LX-13, CL-01, DB-15, MI-30,
RE-12, RE-35). Ergänzung zur Demo: Guides haben pflegbare Adressen (`modset.edit`), den Changelog pflegt, wer das neue
Recht `changelog.edit` hat (in der Demo nur Superuser).

Umgehängt am 05.12.2026, weil ihre Phase schon abgeschlossen war: MI-20 (1 → 5, erledigt), SR-07 (2 → 5, erledigt), MI-05 (5 → 6, Teil Genehmigung erledigt),
AA-10 (1 → 6), DS-09 (4 → 6), DO-04 (4 → 7), GR-03 (4 → 8).

## Landingpage

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | LP-01 | Öffentliche Startseite, serverseitig gerendert: Hero, Konzept, Modset & Technik, Kontakt | 3 | P (`apps/web/tests/e2e/smoke.spec.ts`: Landingpage zeigt Hero, Member-Login und Inhalte; wird auf dem Server gerendert) |
| [x] | LP-02 | „Nächste Einsätze“ live aus dem Portal mit Art, Datum, Karte, Hauptzeus und Belegung | 3 | P (`apps/web/tests/e2e/smoke.spec.ts`: Nächste Einsätze live aus dem Portal) |
| [x] | LP-03 | „Member-Login“, angemeldet stattdessen „Zum Portal“ | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Landingpage zeigt „Zum Portal“) |
| [x] | LP-04 | Impressum und Datenschutz erreichbar | 3 | P (`apps/web/tests/e2e/smoke.spec.ts`: Impressum und Datenschutz) |
| [x] | LP-05 | Einsatz-Karte: DLC-Hinweis (z. B. „APEX NÖTIG“) und „Zum Briefing & Slotten“ führt zur Einsatzseite (ohne Anmeldung über den Login) | 5 | P (`apps/web/tests/e2e/smoke.spec.ts`: Nächste Einsätze live aus dem Portal) |
| [ ] | LP-06 | Echte Adressen statt Platzhaltern: Discord-Einladung, TeamSpeak, Gameserver (Landingpage, Freischaltung, Lexikon) | 8 | H – Discord-Einladung und TeamSpeak als Standard in nuxt.config.ts (wie bisherige Seite, auch in docker-compose.yml); Gameserver: Wert für `NUXT_PUBLIC_GAMESERVER_ADDRESS` fehlt noch |
| [ ] | LP-07 | Impressum und Datenschutz vollständig: Angaben per `NUXT_PUBLIC_LEGAL_*` gesetzt, Frist nach dem Austritt festgelegt, kein Entwurfs-Hinweis mehr | 8 | H – Werte für `NUXT_PUBLIC_LEGAL_*` fehlen noch (werden per docker-compose.yml durchgereicht); Prüfung beim Go-live, `docs/betrieb.md` |

## Zugang & Konto

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | ZK-01 | Login nur über Discord, keine E-Mail-Adresse | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: ohne Anmeldung … ZK-01) |
| [x] | ZK-02 | Ergebnis „Akte gefunden“: „Bist du das?“ mit Callsign, Rang, Laufbahn, Posten; „Ja“ verbindet das Discord-Konto einmalig fest | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Akte gefunden) |
| [x] | ZK-03 | Akte wird nur über die Discord-ID gefunden, nie über den Namen | 3 | V (`apps/web/tests/unit/accounts.integration.test.ts`: nur über die Discord-ID) |
| [x] | ZK-04 | Ergebnis „Keine Akte“: „Ich bin neu – Profil anlegen“ oder „Ich bin schon Mitglied“ | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Keine Akte) |
| [x] | ZK-05 | „Konto zuordnen“: Callsign eingeben, Zuordnung anfragen | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Ich bin schon Mitglied) |
| [x] | ZK-06 | „Anfrage gesendet“: Bestätigung, dass die Zuordnung geprüft wird | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Ich bin schon Mitglied) |
| [x] | ZK-07 | „Abgebrochen“: Discord gab keine Freigabe; „Erneut versuchen“ oder zurück zur Startseite | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Abgebrochen) |
| [x] | ZK-08 | „Angemeldet bleiben“ vor dem Anmelden ein- und ausschaltbar | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Angemeldet bleiben) |
| [x] | ZK-09 | Nicht freigeschaltet: nur Profil mit vier Schritten (Discord verbunden, Discord beitreten, Kennenlernen & Techcheck, Mitglieder-Rolle) | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Keine Akte) |
| [x] | ZK-10 | „Freischaltung erneut prüfen“ fragt den Stand neu ab | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: ohne Mitglieder-Rolle; Weg ohne Bot-Token). Mit Bot-Token: H, sobald der Bot steht |
| [x] | ZK-11 | Nicht freigeschaltet mit vorhandener Akte: Zuordnung anfragen möglich | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Ich bin schon Mitglied, Anfrage aus dem Profil) |
| [x] | ZK-12 | Entlassen: Seite „Zugang gesperrt“ mit Datum, Grund und Hinweis auf die Kompanieführung | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Entlassen) + V (`packages/domain/test/access.test.ts`) |
| [x] | ZK-13 | Von „Zugang gesperrt“ aus erreichbar: „Meine Daten & Löschung“ | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Entlassen); Bericht und Löschauftrag selbst: DS-03/DS-04 |
| [x] | ZK-14 | Alle Links ins Portal führen ohne Anmeldung zum Login | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: ohne Anmeldung) |
| [x] | ZK-15 | Kontoseite über „Eingeloggt als“ in der Seitenleiste | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Kontoseite über „Eingeloggt als“) |
| [x] | ZK-16 | Discord-Verknüpfung anzeigen; „Auf allen anderen Geräten abmelden“ widerruft alle anderen Sitzungen | 3 | V (`apps/web/tests/unit/accounts.integration.test.ts`: Auf allen anderen Geräten) + P (`apps/web/tests/e2e/auth.spec.ts`) |
| [x] | ZK-17 | Anmelde-Protokoll mit Zeit, Gerät und IP-Adresse | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Kontoseite) |
| [x] | ZK-18 | Benachrichtigungen per Discord-DM einstellbar: Missionen, mein Slot, Feedback, Beförderung & Akte | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Kontoseite); Versand der DMs: Phase 9 |
| [x] | ZK-19 | Darstellung: Akzentfarbe Blau, Oliv, Amber | 3 | P (`apps/web/tests/e2e/auth.spec.ts`: Kontoseite) |
| [x] | ZK-20 | Darstellung: Slotliste als Kacheln oder Liste (wird gespeichert) | 5 | P (`apps/web/tests/e2e/missions.spec.ts`: Ansicht Liste bleibt gespeichert) |

## Navigation

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | NV-01 | Seitenleiste zeigt nur Punkte, für die man Rechte hat (ausgeblendet, nicht deaktiviert) | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Navigation nach Rechten; `auth.spec.ts`: Seitenleiste) |
| [x] | NV-02 | 01 Dashboard, 02 Missionen, 03 Mitglieder, 03.1 Organigramm, 03.2 OEs, 04 Mein Profil, 05 Lexikon, 05.1 Modset, 07 Changelog für alle | 4 | P (`apps/web/tests/e2e/auth.spec.ts`: Seitenleiste; `apps/web/tests/e2e/members.spec.ts`: Navigation nach Rechten) |
| [x] | NV-03 | 02.1 Meine Vorlagen nur mit „Eigene Team-Vorlagen“ | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Zeus-Modus … Meine Vorlagen nur mit Recht) |
| [x] | NV-04 | 06 Adminpanel, wenn mindestens ein Bereich darin bearbeitet werden darf; führt zum ersten erlaubten Unterpunkt | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Navigation nach Rechten) + V (`packages/domain/test/organisation.test.ts`: Adminpanel) |
| [x] | NV-05 | 06 Rechte nur für Superuser | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Navigation nach Rechten) + V (`packages/domain/test/organisation.test.ts`: Rechte nur für Superuser) |

## 01 Dashboard

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | DB-01 | Countdown bis zur nächsten Mission mit Karte, Art, Zeus und Event-Nummer | 8 | P (`apps/web/tests/e2e/missions.spec.ts`: Dashboard) |
| [x] | DB-02 | Eigene Anmeldungen | 8 | P (`apps/web/tests/e2e/missions.spec.ts`: Dashboard, Dashboard-Zeitachse mit Rückmeldung direkt vom Dashboard) |
| [x] | DB-03 | Mitgliederzahlen (aktiv, Anwärter, Urlaub, inaktiv) und Belegung der nächsten Mission | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Dashboard, Kachel „· n inaktiv“) |
| [x] | DB-04 | Letzter AAR | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Dashboard, letzter Einsatz; `apps/web/tests/unit/phase8.integration.test.ts`: Teilnehmerzahl) |
| [x] | DB-05 | Karte „Feedback ausstehend – Stunden zurückgehalten“ für Teilnehmer mit offenem Pflicht-Feedback | 8 | P (`apps/web/tests/e2e/aar.spec.ts`: Feedback-Pflicht, Karte `dash-feedback`; gebaut in Phase 6) |
| [x] | DB-06 | Karte „AAR fällig“ mit Restzeit für den Hauptzeus nach Missionsende | 8 | P (`apps/web/tests/e2e/aar.spec.ts`: AAR schreiben, Karte `dash-aar` mit Restzeit; gebaut in Phase 6) |
| [x] | DB-07 | Karte „Meine Missionen warten auf Genehmigung / wurden zurückgegeben“ für Ersteller | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Dashboard, Ersteller sieht „wartet“ und „zurückgegeben“ mit Grund; `apps/web/tests/unit/phase8.integration.test.ts`) |
| [x] | DB-08 | Karte „Offene Genehmigungen“ | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Dashboard, Genehmigungen mit Ersteller und Slotzahl; `apps/web/tests/unit/phase8.integration.test.ts`) |
| [x] | DB-09 | Karte „Manöver-Abmeldungen bestätigen“ | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Dashboard, Manöver-Abmeldungen; `apps/web/tests/unit/phase8.integration.test.ts`) |
| [x] | DB-10 | Karte „Wiederholtes Fehlen · Sanktionen prüfen“ für alle, die Sanktionen verhängen dürfen | 8 | P (`apps/web/tests/e2e/personnel.spec.ts`: Dashboard mit Fehl-Hinweis, Karte `dash-absence-alerts`; gebaut in Phase 7) |
| [x] | DB-11 | Karte „Anwärter in Aufnahme“ mit Fortschritt | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Dashboard, Anwärter in Aufnahme) |
| [x] | DB-12 | Karten „Beförderungen zur Freigabe“ und „vorgemerkte Beförderungen“ | 8 | P (`apps/web/tests/e2e/personnel.spec.ts`: Dashboard mit Vorschlägen und Vormerkungen; gebaut in Phase 7) |
| [x] | DB-13 | Karte „Offene Löschaufträge (DSGVO)“ für Superuser | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Datenschutz, Karte „Offene Löschaufträge“ mit Link ins Adminpanel; `apps/web/tests/unit/phase8.integration.test.ts`) |
| [x] | DB-14 | Aufgaben-Karten erscheinen nur, wenn es etwas zu tun gibt und das Recht vorliegt | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Ersteller ohne Rechte sieht keine Verwaltungs-Karten; `apps/web/tests/unit/phase8.integration.test.ts`: nur mit Recht und Inhalt) |
| [x] | DB-15 | Nächster Einsatz mit „Zum Briefing & Slotten“ und „Modset-Preset laden“ | 8 | P (`apps/web/tests/e2e/technik.spec.ts`: Dashboard und Einsatzseite verlinken das Modset-Preset) |
| [x] | DB-16 | Manöver-Abmeldungen direkt auf dem Dashboard bestätigen oder mit Pflicht-Begründung ablehnen; Abgelehnt bleibt „Nein“ und gilt als unentschuldigt | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Dashboard, bestätigen und mit Pflicht-Begründung ablehnen) |
| [x] | DB-17 | Vorgemerkte Beförderungen auf dem Dashboard „Jetzt aussprechen“ oder „Zurückziehen“; Vorschläge führen „Im AAR entscheiden“ zur Einsatzseite | 8 | P (`apps/web/tests/e2e/personnel.spec.ts`: „Jetzt aussprechen“ und „Im AAR entscheiden“; „Zurückziehen“ nutzt denselben Endpunkt wie das Dossier, DO-04; gebaut in Phase 7) |
| [ ] | DB-18 | Karte „Clan-Ankündigungen“ aus dem Discord-Kanal #ankündigungen | 9 | P |

## 02 Missionen

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | MI-01 | Kommende Missionen und Verlauf vergangener Einsätze | 5 | P (`apps/web/tests/e2e/missions.spec.ts`: Mission erstellen) |
| [x] | MI-02 | Durchgehende Event-Nummer (#1, #2 …) über alle Arten | 5 | V (`packages/domain/test/missions.test.ts`: Event-Nummer läuft über alle Arten durch) |
| [x] | MI-03 | Arten farbig: Hauptevent, Offduty, Manöver, Ausbildung | 5 | H (Screenshot `screenshots/phase5/01-missionsliste.png`: Hauptevent blau, Manöver gold; Farben je Art in `packages/domain/src/missions/event.ts`) |
| [x] | MI-04 | Kacheln mit Kartenbild (nach Biom), Datum, Zeit, Zeus und Belegung | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Liste und Einsatzseite) |
| [x] | MI-05 | Hinweise auf der Kachel: „Wartet auf Genehmigung“, „AAR ausstehend“ | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: AAR schreiben – Kachel „AAR ausstehend“; „Wartet auf Genehmigung“: `apps/web/tests/e2e/missions-flow.spec.ts`; umgehängt 5 → 6 am 05.12.2026) |
| [x] | MI-06 | „Mission erstellen“ nur mit Recht; gesperrt, solange ein eigener AAR überfällig ist | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: ausstehender AAR – Sperre für neue Missionen) |
| [x] | MI-07 | Einsatzseite mit Reitern: Slots & Anmeldung, Briefing / OPORD, AAR (vergangen: erster Reiter heißt „Besetzung“) | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Liste und Einsatzseite) |
| [x] | MI-08 | Kopf: Karte, Zeiten, Zeus, Missionsbauer, Loadout, DLCs; bei Ausbildungen Bereich, Ausbilder, Inhalte | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Liste und Einsatzseite) |
| [x] | MI-09 | „Event-Details bearbeiten“ mit Recht | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Briefing-Editor … Event-Details bearbeiten; Liste und Einsatzseite: ohne Recht kein Knopf) |
| [x] | MI-10 | Anmelden mit Ja, Später, Nein und Kommentar | 5 | P (`apps/web/tests/e2e/missions.spec.ts`: Zusagen, Slot nehmen) |
| [x] | MI-11 | „Reserve“ setzen nur mit „Mitglieder auf Reserve setzen“ | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Reserve verliert den Slot) |
| [x] | MI-12 | Wer im Urlaub ist, erscheint automatisch als Urlaub | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Wer im genehmigten Urlaub ist, erscheint automatisch als Urlaub) |
| [x] | MI-13 | Teilnahmeübersicht mit Filtern: Rückmeldungen, ohne Rückmeldung, alle | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Manöver … alle Mitglieder) |
| [x] | MI-14 | Slotten per Klick auf die Kachel ab Öffnung der Anmeldung | 5 | P (`apps/web/tests/e2e/missions.spec.ts`: Zusagen, Slot nehmen) |
| [x] | MI-15 | Übernehmen mit höherer Freigabe nach Rückfrage („Von … übernehmen?“); der Verdrängte wird benachrichtigt | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Übernehmen mit besserer Freigabe nach Rückfrage) |
| [x] | MI-16 | Austragen mit zwei Klicks („Austragen?“), Abbruch nach 4 Sekunden ohne Klick | 5 | P (`apps/web/tests/e2e/missions.spec.ts`: mit zwei Klicks austragen) |
| [x] | MI-17 | Ansicht Kacheln oder Liste; Details und Kommentare beim Überfahren | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Liste und Einsatzseite … Überfahren; `apps/web/tests/e2e/missions.spec.ts`: Ansicht Liste bleibt gespeichert) |
| [x] | MI-18 | Erwartete Stunden für den eigenen Slot | 5 | V (`packages/domain/test/missions.test.ts`: erwartete Stunden) |
| [x] | MI-19 | Slot-Protokoll: wer wann welchen Slot genommen, verloren oder geändert hat | 5 | P (`apps/web/tests/e2e/missions.spec.ts`: Slot-Protokoll) |
| [x] | MI-20 | Gleichzeitiges Slotten: nie zwei Personen im selben Slot, niemand in zwei Slots | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: zwei gleichzeitige Klicks auf denselben Slot; Slot-Wechsel gibt den alten Slot frei) |
| [x] | MI-21 | Manöver: „Vom Manöver abmelden“ mit Grund; mit „Manöver-Abmeldungen einsehen & bestätigen“ sofort entschuldigt, sonst offen; Absage ohne Grund wird als unentschuldigt angezeigt | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Manöver) |
| [x] | MI-22 | Berechtigte melden andere Mitglieder in der Teilnahmeübersicht vom Manöver ab | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Manöver) |
| [x] | MI-23 | Slotliste: Zähler geslottet, fest, offen, gesperrt; UP-Stand; je Gruppe Belegung und „n übernehmbar“ | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Liste und Einsatzseite) |
| [x] | MI-24 | „Ja“ ohne Slot: Anzahl und „Jetzt verteilen“ für Zeus und Missionsverwaltung | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Zusagen mit DLC-Rückfrage … „Jetzt verteilen“) |
| [x] | MI-25 | Zufallsverteilung läuft zum Missionsbeginn automatisch (Worker-Job), ohne Klick | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Zum Missionsbeginn verteilt der Worker alle „Ja“ ohne Slot, genau einmal) |
| [x] | MI-26 | Gruppen mit Seite (z. B. BLUFOR, OPFOR, ZIVIL) und Kommentar je Gruppe und je Trupp, für alle sichtbar | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Liste und Einsatzseite) |
| [x] | MI-27 | Buddyteams: Slots einem farbigen Buddyteam zuordnen; Übersicht „Buddyteams“ an der Slotliste | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Liste und Einsatzseite) |
| [x] | MI-28 | Hilfe „So funktioniert das Slotting“ an der Slotliste | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Liste und Einsatzseite … Slotting-Hilfe) |
| [x] | MI-29 | Verdrängte Person sieht auf der Einsatzseite, wer ihren Slot übernommen hat (DM: AN-02) | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Übernehmen nur mit besserer Freigabe …; zusätzlich P `apps/web/tests/e2e/missions-flow.spec.ts`: Übernehmen …) |
| [x] | MI-30 | „Modset-Preset herunterladen“ auf der Einsatzseite und als Briefing-Anlage | 8 | P (`apps/web/tests/e2e/technik.spec.ts`: Dashboard und Einsatzseite verlinken das Modset-Preset; Anlage im Briefing) |

## Slotregeln

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | SR-01 | Je Mitglied und Rolle genau eine Stufe; steht am Slot („DU: 1st UP“) und im Profil | 5 | V (`packages/domain/test/missions.test.ts`: je Rolle genau eine Stufe) |
| [x] | SR-02 | Freigeschaltet: sofort fest, nicht überschreibbar | 5 | V (`packages/domain/test/missions.test.ts`: freigeschaltet sofort fest) |
| [x] | SR-03 | Fest ab 1st UP: vorläufig bis zum 1st UP, danach fest | 5 | V (`packages/domain/test/missions.test.ts`: freigeschaltet sofort fest; 1st/2nd UP vorläufig) |
| [x] | SR-04 | Fest ab 2nd UP: vorläufig bis zum 2nd UP, danach fest | 5 | V (`packages/domain/test/missions.test.ts`: freigeschaltet sofort fest; 1st/2nd UP vorläufig) |
| [x] | SR-05 | Keine Freigabe: nehmbar, bleibt übernehmbar; fest nur durch Einteilung des Zeus; rot gestreift | 5 | V (`packages/domain/test/missions.test.ts`: ohne Freigabe bleibt übernehmbar) |
| [x] | SR-06 | Verboten: Rolle nicht nehmbar | 5 | V (`packages/domain/test/missions.test.ts`: verboten sperrt die Rolle) |
| [x] | SR-07 | NE (Skilltree „nicht existent“) wird wie verboten behandelt, Herkunft bleibt markiert | 5 | V (`tools/import/test/parse.test.ts`: führt NE wie V als verboten, mit Herkunft; `apps/web/tests/unit/missions.integration.test.ts`: Slotten … verboten gesperrt) |
| [x] | SR-08 | Vorläufiger Slot kann von jemandem übernommen werden, der zu diesem Zeitpunkt schon fest wäre | 5 | V (`packages/domain/test/missions.test.ts`: vorläufiger Slot: übernehmen) |
| [x] | SR-09 | Grundfreigabe: Einsteigerslots darf jedes Mitglied ohne eigene Freigabe fest besetzen | 5 | V (`packages/domain/test/missions.test.ts`: Grundfreigabe) |
| [x] | SR-10 | Bedingte Freigaben „Wenn Rolle A mindestens X, dann Rollen B, C mindestens Y“; lila markiert | 5 | V (`packages/domain/test/missions.test.ts`: bedingte Freigabe) |
| [x] | SR-11 | Hinweis „Freischalt-Bedingung nicht mehr erfüllt“, wenn die Bedingung wegfällt | 5 | V (`packages/domain/test/missions.test.ts`: weggefallener Bedingung) |
| [x] | SR-12 | Bedingung „bei Bedarf“: öffnet, wenn der Zeus freigibt | 5 | V (`packages/domain/test/missions.test.ts`: bei Bedarf öffnet erst) |
| [x] | SR-13 | Bedingung „Einsteigerslots belegt“ | 5 | V (`packages/domain/test/missions.test.ts`: Einsteigerslots belegt) |
| [x] | SR-14 | Bedingung „Spielerzahl gesamt ≥ n“ | 5 | V (`packages/domain/test/missions.test.ts`: Spielerzahl, Anzahl in Gruppe, Team voll) |
| [x] | SR-15 | Bedingung „Anzahl in Gruppe ≥ n“ | 5 | V (`packages/domain/test/missions.test.ts`: Spielerzahl, Anzahl in Gruppe, Team voll) |
| [x] | SR-16 | Bedingung „Team(s) voll“ | 5 | V (`packages/domain/test/missions.test.ts`: Spielerzahl, Anzahl in Gruppe, Team voll) |
| [x] | SR-17 | Bedingung „Slots besetzt“ | 5 | V (`packages/domain/test/missions.test.ts`: Slots besetzt, UND / ODER; Kombinierte Bedingungen), P (`apps/web/tests/e2e/missions-flow.spec.ts`: mehrere Bedingungen mit UND/ODER) |
| [x] | SR-18 | Bedingungen kombiniert mit UND / ODER | 5 | V (`packages/domain/test/missions.test.ts`: Slots besetzt, UND / ODER; Kombinierte Bedingungen), P (`apps/web/tests/e2e/missions-flow.spec.ts`: mehrere Bedingungen mit UND/ODER) |
| [x] | SR-19 | Gesperrter Slot zeigt den Grund | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Liste und Einsatzseite … gesperrter Slot) |
| [x] | SR-20 | Slotten erst ab „Anmeldung (Slots) öffnet“ | 5 | V (`packages/domain/test/missions.test.ts`: Slotten erst ab „Anmeldung öffnet“) |
| [x] | SR-21 | Wartezeit aus Sanktion verschiebt den eigenen Slot-Beginn | 7 | V (`packages/domain/test/sanctions.test.ts`: SR-21 Wartezeit verschiebt den eigenen Slot-Beginn) |
| [x] | SR-22 | DLCs der Mission beim Zusagen bestätigen, DLCs des Slots beim Slotten | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Zusagen mit DLC-Rückfrage) |
| [x] | SR-23 | Zufallsverteilung vor Missionsbeginn für „Ja“ ohne Slot, nur auf Slots mit Freigabe | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Zufallsverteilung bevorzugt Slots) |
| [x] | SR-24 | „Zufälligen Slot mit Freigabe nehmen“ sofort | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Zusagen … zufälliger Slot) |
| [x] | SR-25 | Zufallsreihenfolge: erst sofort feste Slots, dann Teams in Reihenfolge (Alpha, Bravo …), zuletzt Unterstützung und Führung | 5 | V (`packages/domain/test/missions.test.ts`: Zufallsverteilung) |
| [x] | SR-26 | Rollensperre: selbst nicht nehmbar, Zeus kann trotzdem einteilen | 7 | V (`packages/domain/test/sanctions.test.ts`: SR-26/SA-23 Rollensperre = verboten; Zeus-Einteilung prüft keine Freigaben, `zeusAssign` unverändert seit Phase 5) |
| [x] | SR-27 | Manöver sind Pflicht außer für Anwärter und Reservisten; Absage ohne Grund wird angenommen und gilt als unentschuldigt (wie in der Demo) | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Manöver: Absage ohne Grund gilt als unentschuldigt, mit Grund wird die Abmeldung bestätigt) |
| [x] | SR-28 | Manöver-Abmeldungen bestätigen oder mit Begründung ablehnen (mit Recht) | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Manöver … Bestätigen) |
| [x] | SR-29 | Feste Slots (◆) sind für ihren Inhaber reserviert; meldet er sich ab (Nein, Reserve, Urlaub), wird der Slot frei, mit Bedingung erst, wenn sie erfüllt ist | 5 | V (`packages/domain/test/missions.test.ts`: fester Slot wird bei Nein, Reserve und Urlaub frei) |
| [x] | SR-30 | „Team voll“ zählt nur die Slots eines Teams ohne eigene Bedingung | 5 | V (`packages/domain/test/missions.test.ts`: Spielerzahl, Anzahl in Gruppe, Team voll) |
| [x] | SR-31 | Bedingte Freigaben heben nur an: höhere eigene Freigabe bleibt, „Verboten“ gewinnt immer; Regeln bauen aufeinander auf; Wegfall auch durch Herabstufung oder Rollensperre | 5 | V (`apps/web/tests/unit/roles.integration.test.ts`: bedingte Freigaben speichern …: Ketten wirken live, „verboten“ gewinnt, Herabstufung) |
| [x] | SR-32 | Zeus teilt Spieler im Slot-Editor ein (auch ohne Freigabe, dann fest), bestätigt Slots „ohne Freigabe“ als fest oder trägt aus | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Zeus-Modus: Spieler einteilen) |

## Mission erstellen, Zeus-Modus, Genehmigung & Briefing

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | ME-01 | Schritt 1 Eckdaten: Titel, Art, Karte, Datum, Beginn, Ende, 1st/2nd UP, Anmeldung öffnet, Hauptzeus, Zeus, Missionsbauer, Loadout, DLCs | 5 | P (`apps/web/tests/e2e/missions.spec.ts`: Mission erstellen) |
| [x] | ME-02 | Pflichtfelder Titel, Karte, Datum, Ende | 5 | V (`packages/domain/test/missions.test.ts`: Pflichtfelder Titel, Karte, Datum, Ende) |
| [x] | ME-03 | Schritt 2 Ausbildung (nur Art Ausbildung): Bereich, Ausbilder, Inhalte | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Assistent: Ausbildung als eigener Schritt) |
| [x] | ME-04 | Schritt 3 Slotliste aus Team-Vorlage (06.1 oder eigene); Teams ein- und ausschalten | 5 | P (`apps/web/tests/e2e/missions.spec.ts`: Team-Vorlage) |
| [x] | ME-05 | Schritt 4 Briefing / OPORD, ergänzbar bis zu den UPs | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Assistent … Briefing-Schritt) |
| [x] | ME-06 | Schritt 5 Zusammenfassung und „Veröffentlichen“; danach Anmeldung offen, Hauptzeus automatisch geslottet | 5 | P (`apps/web/tests/e2e/missions.spec.ts`: Veröffentlichen, Hauptzeus geslottet) |
| [x] | ME-07 | Hinweis bei Hauptevent mit Pflicht-DLC („Keine DLCs nötig“ auf der Startseite) | 5 | V (`packages/domain/test/missions.test.ts`: DLC-Hinweis bei Hauptevents) |
| [x] | ME-08 | Slot-Editor: Rolle, Bereich, Freigabe, Bedingung, Buddyteam, DLCs, feste Besetzung, Kommentar | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Zeus-Modus … Slot-Editor) |
| [x] | ME-09 | Slot-Editor: Trupps sowie Gruppen- und Trupp-Presets | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Zeus-Modus … Gruppe und Trupp als eigene Vorlage; Verwaltung 06.1: Presets) |
| [x] | ME-10 | Begrenzungen je Mission, Team, Gruppe, Trupp oder Führung | 5 | V (`packages/domain/test/missions.test.ts`: Begrenzungen und Genehmigung) |
| [x] | ME-11 | Rolle, die ein Maximum überschreiten würde, ist im Editor nicht wählbar | 5 | V (`packages/domain/test/missions.test.ts`: Maximum sperrt die Rolle im Editor) |
| [x] | ME-12 | Fehlende Mindestzahl als Warnung „! Mindestzahl fehlt“ | 5 | V (`packages/domain/test/missions.test.ts`: fehlende Mindestzahl als Warnung) |
| [x] | ME-13 | „Slotlimits überschreiten“ (jeder Ersteller) hebt die Sperre auf, macht die Mission bei echtem Verstoß genehmigungspflichtig | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Begrenzung: neuer Slot über dem Maximum) |
| [x] | ME-14 | Genehmigungspflicht nur bei echtem Verstoß gegen Begrenzungen oder abweichendem Slot-Bereich | 5 | V (`packages/domain/test/missions.test.ts`: abweichender Bereich gegenüber Vorlage) |
| [x] | ME-15 | Genehmigen/Ablehnen mit „Abweichende Slotlisten genehmigen“; Ablehnen nur mit Begründung | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Genehmigung) |
| [x] | ME-16 | Genehmigte Abweichung bleibt genehmigt; nur neue Abweichungen brauchen neue Genehmigung | 5 | V (`packages/domain/test/missions.test.ts`: genehmigte Abweichung bleibt genehmigt) |
| [x] | ME-17 | Abgelehnte Missionen gehen mit Begründung an den Ersteller zurück | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Genehmigung … Ersteller sieht die Begründung) |
| [x] | ME-18 | Ohne Abweichung automatisch genehmigt | 5 | V (`packages/domain/test/missions.test.ts`: ohne Abweichung automatisch genehmigt) |
| [x] | ME-19 | Zeus-Modus für Hauptzeus, Zeus, Missionsbauer und „Alle Missionen verwalten“ | 5 | V (`apps/web/tests/e2e/missions.spec.ts`: Zeus-Modus: Slot hinzufügen) |
| [x] | ME-20 | Zeus-Modus: Änderungen gesammelt, erst mit „Prüfen & speichern“ übernommen | 5 | P (`apps/web/tests/e2e/missions.spec.ts`: Prüfen & speichern) |
| [x] | ME-21 | Prüfung warnt, wenn eingetragene Spieler betroffen sind | 5 | V (`packages/domain/test/missions.test.ts`: warnt bei betroffenen Spielern) |
| [x] | ME-22 | Ankündigung für Discord (Vorschau; ab Phase 9 echt über den Bot) | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Zeus-Modus … Ankündigung beim Speichern) |
| [x] | ME-23 | „SLOTLIMITS AUS“ in der Slotliste nur für „Alle Missionen verwalten“ | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Assistent … Slotlimits nur mit Recht) |
| [x] | ME-24 | Briefing nach 5-Punkte-Befehl: Lage, Auftrag, Durchführung, Einsatzunterstützung, Führung & Fernmeldewesen (Funknetze) | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Briefing-Editor) |
| [x] | ME-25 | Platzhalter [Karte], [Hauptzeus], [Beginn], [Gruppe] werden ersetzt | 5 | V (`packages/domain/test/missions.test.ts`: ersetzt bekannte Platzhalter) |
| [x] | ME-26 | Unbekannte Platzhalter bleiben stehen und zählen im Entwurf als offen | 5 | V (`packages/domain/test/missions.test.ts`: zählt offene Platzhalter im Entwurf) |
| [x] | ME-27 | Zeus-Modus: Teams umbenennen, hinzufügen, entfernen und sortieren; „+ Slot“ je Team; Slots nach oben/unten | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Zeus-Modus … Teams sortieren) |
| [x] | ME-28 | „Gruppe als eigene Vorlage speichern“ und Trupp als eigene Vorlage, im Zeus-Modus und im Assistenten (mit „Eigene Team-Vorlagen“) | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Zeus-Modus … Gruppe und Trupp als eigene Vorlage) |
| [x] | ME-29 | Assistent: Team-Vorlage wechseln („Ersetzen“ mit Rückfrage); Bedingungen der Vorlage bleiben erhalten | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Assistent … Vorlage wechseln mit Rückfrage) |
| [x] | ME-30 | Briefing-Inhalt: Lage (Feind, eigene, zivil, Gelände & Wetter), Auftrag, Absicht, Phasen mit Auslöser, Aufträge an Teileinheiten, Sanität, Versorgung, Fahrzeuge, Funknetze (Netz, Gerät, Frequenz, Führung), Codes | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Briefing-Editor) |
| [x] | ME-31 | Briefing-Editor: Textbausteine, Phasen-Vorlage, Phasen sortieren, Platzhalter an der Cursorposition einfügen, Vorschau, Zähler „noch von Hand auszufüllen“ | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Briefing-Editor) |
| [x] | ME-32 | Briefing: Kommandokette aus den Führungs-Slots und Briefing-Updates mit Stand | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Briefing-Editor … Kommandokette) |
| [x] | ME-33 | Briefing-Anlage Lagekarte / Operationsskizze (in der Demo nur Platzhalter; im Portal als Bild-Upload) | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Briefing-Anlage; `apps/web/tests/unit/phase8.integration.test.ts`: nur PNG/JPEG/WebP bis 3 MB, höchstens 6, Bytes werden geprüft) |

## AAR, Fehlen & Nachbearbeitung

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | AA-01 | AAR durch den Hauptzeus; erst der AAR erzeugt Stunden, Fehlzeiten, Beförderungsvorschläge | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: AAR veröffentlichen) |
| [x] | AA-02 | Frist 24 h nach Missionsende bei Hauptevents und Manövern; Restzeit im Dashboard | 6 | V (`packages/domain/test/aar.test.ts`: AAR-Frist; `apps/web/tests/unit/aar.integration.test.ts`: ausstehender AAR) |
| [x] | AA-03 | Frist überschritten: Hauptzeus kann keine neue Mission anlegen | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: ausstehender AAR – Sperre) |
| [x] | AA-04 | 1 Ergebnis & Zusammenfassung | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: AAR schreiben) |
| [x] | AA-05 | 2 Anwesenheit & Slots: Kommen/Gehen je Person, volle oder anteilige Zeit | 6 | V (`packages/domain/test/aar.test.ts`: anteilige Zeit; `apps/web/tests/unit/aar.integration.test.ts`: AAR veröffentlichen) |
| [x] | AA-06 | „Nachslotten“ in freien Slot, Slot eines Nicht-Erschienenen oder neuen Slot; Bereich aus dem Slot, änderbar | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: AAR schreiben – Nachslotten; `apps/web/tests/unit/aar.integration.test.ts`: Nachslotten in neuen Slot) |
| [x] | AA-07 | 3 Verlauf: Zeitleiste mit Uhrzeit und Ereignis | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: AAR schreiben – Verlauf) |
| [x] | AA-08 | 4 Einsatzzeit-Gutschrift: Beginn, Ende, Faktor (über 0 bis 5, ungültig = 1) | 6 | V (`packages/domain/test/aar.test.ts`: Einsatzzeit-Gutschrift) |
| [x] | AA-09 | Volle Zeit im Bereich der Rolle (z. B. Sanitäter → Medizin) | 6 | V (`packages/domain/test/aar.test.ts`: volle Zeit im Bereich der Rolle; `apps/web/tests/unit/aar.integration.test.ts`: AAR veröffentlichen) |
| [x] | AA-10 | Ende nach Mitternacht zählt zum nächsten Tag | 6 | V (`packages/domain/test/aar.test.ts`: Ende nach Mitternacht; `apps/web/tests/unit/aar.integration.test.ts`: Nachbearbeitung 19:00–00:00) |
| [x] | AA-11 | Manöver und Ausbildungen: zusätzliche Ausbildungszeit je Bereich | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: Ausbildung – zusätzliche Ausbildungszeit je Bereich) |
| [x] | AA-12 | ~~5 Beförderungen vorschlagen~~ – entfallen (Wunsch 06.12.2026): im AAR werden nur vorgemerkte Beförderungen ausgesprochen | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Vorgemerkte Beförderung im AAR aussprechen … kein Vorschlagen mehr) |
| [x] | AA-13 | 5 Vorgemerkte Beförderungen aussprechen und abhaken | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Vorgemerkte Beförderung im AAR aussprechen … Dashboard, „Ausgesprochen?“ im AAR) |
| [x] | AA-14 | Gutschrift nach Art: Hauptevent/Manöver Einsatzzeit; Ausbildung Ausbildungszeit, Ausbilder × Faktor; Offduty keine | 6 | V (`packages/domain/test/aar.test.ts`: Gutschrift nach Art; `apps/web/tests/unit/aar.integration.test.ts`: Ausbildung, Offduty) |
| [x] | AA-15 | Offduty-Zeiten mit Recht in der Nachbearbeitung werten | 6 | V (`packages/domain/test/aar.test.ts`: gewertetes Offduty; `apps/web/tests/unit/aar.integration.test.ts`: Offduty nur mit Recht) |
| [x] | AA-16 | Stunden zurückgehalten bis zum Pflicht-Feedback | 6 | V (`packages/domain/test/aar.test.ts`: Pflicht-Feedback; `apps/web/tests/unit/aar.integration.test.ts`: Pflicht-Feedback hält Einsatzzeit zurück) |
| [x] | AA-17 | Unentschuldigt: geslottet und nicht erschienen; bei Manövern jedes Mitglied außer Anwärtern und Reservisten | 6 | V (`packages/domain/test/aar.test.ts`: Fehlen beim AAR; `apps/web/tests/unit/aar.integration.test.ts`: AAR veröffentlichen, Manöver) |
| [x] | AA-18 | Entschuldigt: abgemeldet mit Grund oder im Urlaub; unbestätigte Abmeldung „Abmeldung offen“ | 6 | V (`packages/domain/test/aar.test.ts`: entschuldigt/Abmeldung offen; `apps/web/tests/unit/aar.integration.test.ts`: Manöver) |
| [x] | AA-19 | Zeus kann jeden Fehlen-Eintrag umstellen und einen Vermerk hinzufügen | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: AAR schreiben – Fehlen; `apps/web/tests/unit/aar.integration.test.ts`: Fehlen umstellen) |
| [x] | AA-20 | Unentschuldigtes Fehlen kommt in die Dienstakte und löst die Staffel aus | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Unentschuldigtes Fehlen: Akte, Staffel …) |
| [x] | AA-21 | Warnung wiederholtes Fehlen: 3× in Folge oder 5× in 6 Monaten (Hauptevent, Offduty); Schwellen einstellbar | 7 | V (`packages/domain/test/sanctions.test.ts`: 3× in Folge oder 5× in 6 Monaten; Schwellen aus `absAlert`, 06.5) |
| [x] | AA-22 | Hinweis „zur Kenntnis genommen“ | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Vorgemerkte Beförderung im AAR aussprechen … Dashboard, „Zur Kenntnis genommen“) |
| [x] | AA-23 | Besetzung vergangener Events wie die Slotliste, mit Status, zurückgehaltenen Stunden, Tooltip | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Vergangenes Event – Besetzung, zurückgehaltene Stunden) |
| [x] | AA-24 | Event nachbearbeiten: Details, Briefing, Missionszeit, Teilnahme, Stunden, Fehlen, Ausbildungszeit, Vorschläge | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Nachbearbeitung mit Änderungsprotokoll; `apps/web/tests/unit/aar.integration.test.ts`: Nachbearbeitung) |
| [x] | AA-25 | Jede Nachbearbeitung im Änderungsprotokoll des Events | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: Nachbearbeitung protokolliert; Fehlen umstellen) |
| [x] | AA-26 | AAR-Formular öffnet nach Missionsende für Hauptzeus, Missionsbauer und „Alle Missionen verwalten“; Besetzung kommt aus der Slotliste | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: AAR schreiben) |
| [x] | AA-27 | AAR-Anwesenheit: Slot oder Rolle einer Person ändern, austragen und wieder eintragen | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: AAR schreiben – Slot ändern, austragen, wieder eintragen) |
| [x] | AA-28 | Fehlen in der Besetzung: Abmeldung bestätigen, umstellen (unentschuldigt, entschuldigt, „doch teilgenommen“), Fehlen nachtragen oder löschen; „doch teilgenommen“ bucht Teilnahme und Stunden | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Fehlen „doch teilgenommen“; `apps/web/tests/unit/aar.integration.test.ts`: Fehlen umstellen, nachtragen, löschen) |
| [x] | AA-29 | „AAR veröffentlichen“ archiviert die Mission und startet das Pflicht-Feedback; nur abgehakte vorgemerkte Beförderungen werden eingetragen, die anderen bleiben vorgemerkt | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: AAR veröffentlichen – Archiv, vorgemerkte Beförderungen) |
| [x] | AA-30 | Vergangenes Event zeigt Ergebnis, Zusammenfassung, Verlauf, „Beförderungen & Hinweise“ und Feedback-Zähler | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Vergangenes Event; `apps/web/tests/unit/aar.integration.test.ts`: Auswertung) |
| [x] | AA-31 | Abnahme: Stunden aller Mitglieder stimmen mit den Sheets überein (Toleranz 0,1 h) | 6 | V (`tools/import/test/sources.test.ts`: Stundenabgleich; Lauf mit den Originaldaten am 05.12.2026: 46 Mitglieder, 0 Abweichungen über 0,1 h) |
| [x] | AA-32 | „Mission beenden“ während der Mission (Leitung): früher fertig oder abgebrochen; Ende wird auf jetzt gesetzt, geplantes Ende bleibt sichtbar, AAR öffnet sofort (neu, nicht in der Demo) | 6 | V (`packages/domain/test/aar.test.ts`: Mission vorzeitig beenden; `apps/web/tests/unit/mission-end.integration.test.ts`: früher beenden) |
| [x] | AA-33 | Abbruch mit optionalem Grund und Stundenregel: Normale Zeit (bis geplantes Ende), Keine Zeit, Anteilig (bis Abbruch), Nur Kern-Infanterie; im AAR änder- und nachträglich wählbar; Einsatz zeigt „Abgebrochen“ (neu, nicht in der Demo) | 6 | V (`apps/web/tests/unit/mission-end.integration.test.ts`) + P (`apps/web/tests/e2e/aar.spec.ts`: Abgebrochene Mission im AAR) |

## Feedback

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | FB-01 | Banner „Feedback ausstehend“ auf Einsatzseite und Dashboard nach AAR-Abschluss | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Vergangenes Event – Feedback-Pflicht im Dashboard und auf der Einsatzseite) |
| [x] | FB-02 | Pflicht: 4 Bewertungen 1–5 (Mission, Zeus, Team, Teamleitung) | 6 | V (`packages/domain/test/aar.test.ts`: vier Pflichtbewertungen; `apps/web/tests/unit/aar.integration.test.ts`: Pflicht-Feedback) |
| [x] | FB-03 | Optional: bester Spieler, schlechtester Spieler, Kommentar (gut / ändern / Sonstiges) | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Vergangenes Event – Feedback) |
| [x] | FB-04 | Einsatzzeit bis zur Abgabe zurückgehalten, danach automatisch gutgeschrieben | 6 | V (`packages/domain/test/aar.test.ts`: Stunden zurückgehalten; `apps/web/tests/unit/aar.integration.test.ts`: nach Abgabe gutgeschrieben) |
| [x] | FB-05 | Eigenes Feedback 7 Tage bis 23:59 Uhr bearbeitbar | 6 | V (`packages/domain/test/aar.test.ts`: 7 Tage bis 23:59 Uhr; `apps/web/tests/unit/aar.integration.test.ts`: Pflicht-Feedback) |
| [x] | FB-06 | Auswertung anonym: Durchschnitte, Anzahl, Stimmen bester Spieler | 6 | V (`packages/domain/test/aar.test.ts`: Durchschnitte; `apps/web/tests/unit/aar.integration.test.ts`: Auswertung anonym) |
| [x] | FB-07 | Mit „Feedback mit Namen einsehen“: wer was schrieb und wer aussteht | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: Auswertung – mit Namen nur mit Recht) |
| [x] | FB-08 | Mit „‚Schlechtester Spieler‘ einsehen“: Stimmen und Begründungen | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: Auswertung – „schlechtester Spieler“ nur mit Recht) |
| [x] | FB-09 | Feedback an Personen (Lob, Kritik/Hinweis) aus AAR, Besetzung oder Dossier | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Vergangenes Event – Feedback an Personen; `apps/web/tests/unit/aar.integration.test.ts`: Feedback an Personen) |
| [x] | FB-10 | Feedback an Personen sehen nur die Person und „Feedback mit Namen einsehen“, mit Absender | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: Feedback an Personen – Sichtbarkeit) |

## 03 Mitglieder, Organigramm & OEs

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | MG-01 | Mitgliederliste mit Rang, Laufbahn, Dienstposten, OE, Status, zuletzt aktiv; nach Ranggruppen sortiert; Suche | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Mitgliederliste mit Suche und Filtern) |
| [x] | MG-02 | Filter Alle, Aktiv, Anwärter, Urlaub, Inaktiv (>45 Tage), Entlassen | 4 | V (`packages/domain/test/members.test.ts`: „Alle“ zeigt alle außer Entlassenen) + P (`apps/web/tests/e2e/members.spec.ts`: Mitgliederliste) |
| [x] | MG-03 | Status Aktiv = Einsatz in den letzten 45 Tagen; Inaktiv = länger; Urlaub = bestätigter Urlaub läuft | 4 | V (`packages/domain/test/members.test.ts`: Aktiv bei einem Einsatz …; nur bestätigter Urlaub zählt) + P (`apps/web/tests/e2e/members.spec.ts`: Urlaub) |
| [x] | MG-04 | Neue Mitglieder: Callsign (Pflicht), Discord, Eintritt (leer = heute), geworben von, OE; Anwärter mit Rang Schütze; Eintritt in die Akte | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Anwärter aufnehmen) + V (`apps/web/tests/unit/members.integration.test.ts`: nimmt Anwärter … auf) |
| [x] | MG-05 | Urlaubsanträge bestätigen oder ablehnen | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Urlaub … bestätigen) |
| [x] | MG-06 | Urlaub im eigenen Profil beantragen (von, bis, Anmerkung); ohne Ende „bis auf Weiteres“ | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Urlaub im Profil beantragen) + V (`packages/domain/test/members.test.ts`: prüft den Antrag) |
| [x] | MG-07 | Discord-Zuordnungen bestätigen oder ablehnen; landet in der Dienstakte | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Discord-Zuordnung aus dem Login bestätigen) |
| [x] | MG-08 | Aufnahme-Checkliste im Dossier eines Anwärters | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Anwärter aufnehmen, Checkliste abhaken) |
| [x] | MG-09 | „In die Mannschaft übernehmen“, wenn alle Punkte erledigt sind (Rang Schütze, Laufbahn Mannschaft) | 4 | V (`packages/domain/test/members.test.ts`: Übernahme nur für Anwärter …; `apps/web/tests/unit/members.integration.test.ts`: übernimmt erst nach der vollständigen Checkliste) + P (`apps/web/tests/e2e/members.spec.ts`) |
| [x] | MG-10 | Entlassung als Akteneintrag; markiert entlassen, trägt aus allen kommenden Missionen aus, sperrt den Zugang | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Entlassung trägt aus kommenden Missionen aus …) |
| [x] | MG-11 | „Wieder aufnehmen“ hebt die Entlassung auf | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Rang vormerken … Entlassen und wieder aufnehmen) + V (`apps/web/tests/unit/phase7.integration.test.ts`: Entlassung …) |
| [x] | MG-12 | Organigramm im NATO-Format, automatisch aus den Dienstposten | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Organisation … Organigramm) + V (`apps/web/tests/unit/members.integration.test.ts`: Organigramm füllt sich aus den Posten). NATO-Symbole vereinfacht (Infanterie-Rahmen, Führungsebene); Abgleich mit der Demo: H |
| [x] | MG-13 | Führung, Stab B1–B3 (= S1–S3), Züge/OEs; Klick auf OE öffnet 03.2 | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Organigramm … Kachel filtert die Liste) |
| [x] | MG-14 | Soll-Stärke je Posten; vakante Posten gestrichelt | 4 | V (`apps/web/tests/unit/members.integration.test.ts`: … Dienstposten mit Soll) |
| [x] | MG-15 | OE-Kacheln mit Leitung, Stärke, Aktiven und Band „Anteil Aktiver“ | 4 | V (`apps/web/tests/unit/members.integration.test.ts`: neue OE …, Kacheln) + P (`apps/web/tests/e2e/members.spec.ts`: OE-Kachel) |
| [x] | MG-16 | Klick auf OE-Kachel filtert die Mitgliederliste | 4 | P (`apps/web/tests/e2e/members.spec.ts`: OE-Kachel filtern die Liste) |
| [x] | MG-17 | Leitung einer OE = Inhaber „Leiter … OE“ bzw. „Leiter Reserve“, mit Standardrechten | 4 | V (`packages/domain/test/organisation.test.ts`: neue OE-Leitung bekommt …; `apps/web/tests/unit/members.integration.test.ts`: neue OE bringt Leiter-Posten samt Rechten) |
| [x] | MG-18 | „Ohne Zuordnung“ ohne Leitung und nicht im Organigramm | 4 | V (`apps/web/tests/unit/members.integration.test.ts`: Organisation: Abteilungen …, „Ohne Zuordnung“) |

## 04 Profil / Dossier

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | DO-01 | „Mein Profil“ öffnet das eigene, Klick auf Namen öffnet fremde Dossiers | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Mitgliederliste …; Mein Profil öffnet das eigene Dossier) |
| [x] | DO-02 | Kopf: Rang mit Abzeichen, Status, Laufbahn, Dienstposten, Eintritt, erster Einsatz, letzte Beförderung, zuletzt aktiv, nächster Rang | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Mein Profil öffnet das eigene Dossier) |
| [x] | DO-03 | Hinweis bei Entlassenen mit „Wieder aufnehmen“ | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Rang vormerken … Entlassen und wieder aufnehmen: „Entlassen am … durch …“, „Wieder aufnehmen“) |
| [x] | DO-04 | Reiter Übersicht: Aktivität je Monat, letzte Einsätze, Beförderungsstand, Urlaub, laufende Sanktionen, besondere Zeiten, Aufnahme-Checkliste | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Rang vormerken … Entlassen und wieder aufnehmen: Beförderungsstand; `apps/web/tests/e2e/members.spec.ts`: übrige Teile) + V (`apps/web/tests/unit/phase7.integration.test.ts`: Sanktionen-Box) |
| [x] | DO-05 | Reiter Einsätze: alle Einsätze mit Rolle und Stunden | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Vergangenes Event – Dossier Reiter Einsätze) |
| [x] | DO-06 | Reiter Feedback | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Vergangenes Event – Dossier Reiter Feedback) |
| [x] | DO-07 | Reiter Dienstakte nur mit „Sanktionen in Dienstakten einsehen“ | 7 | V (`apps/web/tests/unit/members.integration.test.ts`: Dossier zeigt Akte, Notizen und Verwaltung nur mit Recht) |
| [x] | DO-08 | Reiter Qualifikationen & Slots: Stunden je Bereich aufklappbar bis Rolle und Mission, Ausbildungszeit, Ausbildungen, Slotfreigaben nach Bereich, Regel-Stufen markiert | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Dossier – Stundennachweis je Bereich; `apps/web/tests/unit/aar.integration.test.ts`: Stundennachweis) |
| [x] | DO-09 | Reiter Interne Notizen nur mit „Interne Notizen lesen & schreiben“, auch bei der eigenen Person | 4 | V (`packages/domain/test/organisation.test.ts`: das eigene Dossier zeigt …, Notizen nur mit Recht; `apps/web/tests/unit/members.integration.test.ts`: Dossier zeigt … nur mit Recht) |
| [x] | DO-10 | Reiter Verwaltung, wenn mindestens ein Personal-Recht oder Sanktionsrecht | 4 | V (`packages/domain/test/organisation.test.ts`: Verwaltung mit einem Personal-Recht oder einer Sanktionsebene) |
| [x] | DO-11 | Dienstakte: Eintritt, Beförderungen, Laufbahn, Dienstposten, Discord, Fehlen, Sanktionen, Entlassung, Wiederaufnahme, Sonstiges | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Rang vormerken … Entlassen und wieder aufnehmen) + V (`apps/web/tests/unit/phase7.integration.test.ts`: Unentschuldigtes Fehlen: Akte) |
| [x] | DO-12 | „Dienstakte korrigieren“: Datum, Art, Text bearbeiten oder löschen; Korrekturprotokoll | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Rang vormerken … Entlassen und wieder aufnehmen: Bearbeiten, Korrekturprotokoll) + V (`apps/web/tests/unit/phase7.integration.test.ts`: Dienstakte korrigieren …) |
| [x] | DO-13 | Korrektur ändert keine Ränge, Laufbahnen oder Stunden | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Dienstakte korrigieren mit Protokoll, ändert keinen Rang …) |
| [x] | DO-14 | Eigene Akte nur lesend; Korrigieren, Sanktionieren, Zurücknehmen, Zähler zurücksetzen bei sich selbst gesperrt, mit Hinweis | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: … eigene Akte gesperrt) |
| [x] | DO-15 | Verwaltung: Rang, Beförderung sofort oder vorgemerkt, Degradierung | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Rang vormerken … Entlassen und wieder aufnehmen; Degradierung vorgemerkt in Vorgemerkte Beförderung im AAR aussprechen … Dashboard) + V (`apps/web/tests/unit/phase7.integration.test.ts`: Rang sofort ändern …) |
| [x] | DO-16 | Verwaltung: Laufbahn & Dienstposten (mit Voraussetzungen), OE | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Verwaltung: Dienstposten mit Voraussetzung) + V (`apps/web/tests/unit/members.integration.test.ts`: Laufbahn, Posten und OE in einem Schritt) |
| [x] | DO-17 | Verwaltung: Slotfreigaben als Schalter je Rolle | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Verwaltung: … Slotfreigabe) + V (`apps/web/tests/unit/members.integration.test.ts`: Slotfreigaben je Rolle) |
| [x] | DO-18 | Verwaltung: besondere Gutschrift oder Abzug mit Grund, Stichtag | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Dossier – besondere Gutschrift; `apps/web/tests/unit/aar.integration.test.ts`: besondere Zeiten) |
| [x] | DO-19 | Verwaltung: Sanktion nach Matrix (Ebene oder Zeus der Mission) | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Sanktion nach Matrix … Sanktion mit Wirkung und Zähler) + V (`apps/web/tests/unit/phase7.integration.test.ts`: Matrix: Ebene prüfen …) |
| [x] | DO-20 | Verwaltung: Sanktion, Entlassung, Sonstiges als Akteneintrag | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Rang vormerken … Entlassen und wieder aufnehmen: Entlassung) + V (`apps/web/tests/unit/phase7.integration.test.ts`: Entlassung …) |
| [x] | DO-21 | Verwaltung: Sanktionen mit Wirkung, Fehlzähler zurücksetzen | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Sanktion nach Matrix … Sanktion mit Wirkung und Zähler: Wartezeit, Zähler zurücksetzen) |
| [x] | DO-22 | Verwaltung: Discord-Konto verbinden oder trennen | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Verwaltung: … Discord) + V (`apps/web/tests/unit/members.integration.test.ts`: Discord verbinden, trennen) |
| [x] | DO-23 | Voraussetzungen eines Dienstpostens (Mindestrang, Laufbahn): Dossier zeigt, ob erfüllt | 4 | V (`packages/domain/test/members.test.ts`: meldet fehlenden Mindestrang und falsche Laufbahn) + P (`apps/web/tests/e2e/members.spec.ts`: Verwaltung) |
| [x] | DO-24 | Kopf zeigt vorgemerkte Beförderung und zurückgehaltene Stunden | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Rang vormerken … Entlassen und wieder aufnehmen: „VORGEMERKT“; `apps/web/tests/e2e/aar.spec.ts`: zurückgehaltene Stunden) |
| [x] | DO-25 | Dienstakte: Sanktionsmatrix-Übersicht mit Punkten, Warnung, Vergehen samt Stufe, Strafen und Status; „Mitteilung“ erneut anzeigen; „Zurücknehmen“; „Entlassen …“ ab der Punktegrenze | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Sanktion nach Matrix … Sanktion mit Wirkung und Zähler: Punkte, Mitteilung, Zurücknehmen) + V (`apps/web/tests/unit/phase7.integration.test.ts`: Matrix …) |
| [x] | DO-26 | Dienstakte: Sanktionen-Box mit laufenden Sanktionen, Fehlen je Rolle und Verlauf; „Zähler zurücksetzen“ optional mit Aufheben laufender Sanktionen (auch manueller) | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Unentschuldigtes Fehlen … Box und Zurücksetzen) |
| [x] | DO-27 | Manuelle Sanktion mit kombinierbarer Wirkung (Wartezeit beim Slotten für n Tage, Rollensperre, Herabstufung); gilt sofort, zählt nicht als unentschuldigtes Fehlen; ohne Wirkung nur Akteneintrag | 7 | V (`packages/domain/test/sanctions.test.ts`: DO-27 Sanktion mit Wirkung; `apps/web/tests/unit/phase7.integration.test.ts`: Unentschuldigtes Fehlen … Sanktion mit Wirkung) |

## Zeiten, Ränge & Beförderung

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | ZR-01 | Einsatzzeit aus Hauptevents, Manövern, gewerteten Offduties, im Bereich des Slots; zählt für Beförderung | 6 | V (`packages/domain/test/aar.test.ts`: Stundenkonten ZR-01) |
| [x] | ZR-02 | Ausbildungszeit aus Ausbildungen (Ausbilder mit Faktor) und Zusatzstunden aus Manövern; zählt nicht | 6 | V (`packages/domain/test/aar.test.ts`: Stundenkonten ZR-02; `apps/web/tests/unit/aar.integration.test.ts`: Ausbildung) |
| [x] | ZR-03 | Besondere Zeiten (manuell oder aus Sanktionen) auf Einsatz- bzw. Ausbildungszeit | 6 | V (`packages/domain/test/aar.test.ts`: Stundenkonten ZR-03; `apps/web/tests/unit/aar.integration.test.ts`: besondere Zeiten) |
| [x] | ZR-04 | Stundenweitergabe zwischen Bereichen per Faktor (Beispiel 3 h Fhr → 3 h Fhr, 3 h KI, 0,75 h ZgF) | 6 | V (`packages/domain/test/aar.test.ts`: Weitergabe per Faktor, nicht verkettet) |
| [x] | ZR-05 | Ranggruppen bestimmen die Sortierung in Liste und Organigramm | 4 | V (`packages/domain/test/members.test.ts`: höhere Ranggruppe steht über jeder niedrigeren; sortiert höchsten Rang zuerst) |
| [x] | ZR-06 | Wechselregeln schlagen Laufbahnwechsel vor („wechselbereit“) | 7 | V (`packages/domain/test/promotion.test.ts`: Wechselregeln; `apps/web/tests/unit/phase7.integration.test.ts`: Wechselregeln schlagen Laufbahnen vor) |
| [x] | ZR-07 | Voraussetzungen je Rang: +KI, ΣKI, Führung, Zugführung, Missionsunterstützung, Mindesttage, Zusatzanforderung | 7 | V (`packages/domain/test/promotion.test.ts`: ZR-07 Voraussetzungen) |
| [x] | ZR-08 | Reguläre Zeit = +KI ÷ Ø Missionsdauer × 7 Tage; Mindestzeit = regulär × Faktor; gerundet | 7 | V (`packages/domain/test/promotion.test.ts`: ZR-08) |
| [x] | ZR-09 | Ø Missionsdauer nur aus Hauptevents und gewerteten Offduties | 7 | V (`packages/domain/test/promotion.test.ts`: ZR-09) |
| [x] | ZR-10 | Feste Mindest-/Regulärtage ersetzen die Formel; ohne Faktor = Ernennung | 7 | V (`packages/domain/test/promotion.test.ts`: ZR-10) |
| [x] | ZR-11 | Stand im Dossier: fällig, bald, in Arbeit, Ernennung, zu prüfen; frühestes und reguläres Datum | 7 | V (`packages/domain/test/promotion.test.ts`: ZR-11) |
| [x] | ZR-12 | „Stichtag letzte Beförderung“ mit Recht korrigierbar | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Dossier – Stichtag; `apps/web/tests/unit/aar.integration.test.ts`: Stichtag nur mit Recht) |
| [x] | ZR-13 | Beförderungsvorschlag → Freigabe (mit optionaler Begründung); neue Vorschläge im AAR und in der Nachbearbeitung entfallen (06.12.2026), offene ältere bleiben freigebbar | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Ältere Vorschläge aus dem AAR freigeben oder ablehnen) |
| [x] | ZR-14 | Sofort befördern im Dossier, wirksam ab Datum (auch rückwirkend), Akteneintrag | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Rang vormerken … Entlassen und wieder aufnehmen: Sofort) + V (`apps/web/tests/unit/phase7.integration.test.ts`: Rang sofort ändern, rückwirkend …) |
| [x] | ZR-15 | Vormerken; der Zeus spricht bei der nächsten Mission aus und hakt im AAR ab; zurückziehbar | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Rang vormerken … Entlassen und wieder aufnehmen, Vorgemerkte Beförderung im AAR aussprechen … Dashboard) + V (`apps/web/tests/unit/phase7.integration.test.ts`: Vormerken, zurückziehen, aussprechen) |
| [x] | ZR-16 | Arten regulär, außerordentlich (Begründung Pflicht), Degradierung; außerordentlich und Degradierung setzen den Stichtag neu | 7 | V (`packages/domain/test/promotion.test.ts`: ZR-16; `apps/web/tests/unit/phase7.integration.test.ts`: Rang sofort ändern …) |
| [x] | ZR-17 | Rangsperre blockiert Beförderungen bis zu ihrem Ende | 7 | V (`packages/domain/test/promotion.test.ts`: ZR-17/SA-24) |

## Sanktionen

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | SA-01 | Wartezeit-Staffel nach unentschuldigtem Fehlen (1: 2 h, 2: 12 h, 3: 24 h, je 30 Tage); höchste Stufe gilt | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-01; `apps/web/tests/unit/phase7.integration.test.ts`: Unentschuldigtes Fehlen …) |
| [x] | SA-02 | Zu- und Absagen geht trotz Wartezeit immer | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: … Slot gesperrt, Zusage frei) |
| [x] | SA-03 | Zähler sinkt nie von selbst; Zurücksetzen nur mit Recht | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-03; Recht: `apps/web/tests/unit/route-permissions.test.ts`) |
| [x] | SA-04 | Wiederholt in derselben Rolle (ab 2.): Rollensperre und/oder Herabstufung für 30 Tage | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-04/SA-06/SA-07) |
| [x] | SA-05 | Herabstufung um eine Stufe oder ganz; nur diese Rolle oder alle Rollen des Bereichs | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-05) |
| [x] | SA-06 | Rolle kommt aus dem Slot; Fehlen ohne Slot beim Manöver zählt nur für die Wartezeit | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-04/SA-06/SA-07) |
| [x] | SA-07 | Jedes weitere Fehlen in der Rolle startet die Frist neu | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-04/SA-06/SA-07) |
| [x] | SA-08 | Hauptevents/Offduties: keine automatische Matrix-Strafe, nur Prüfhinweis | 7 | V (`packages/domain/test/sanctions.test.ts`: Hinweis wiederholtes Fehlen; `apps/web/tests/unit/phase7.integration.test.ts`: Automatisches Vergehen nur bei Manöver) |
| [x] | SA-09 | Matrix: Vergehen mit bis zu drei Stufen, je Stufe Ebene, Min/Max-Text, erlaubte und automatische Strafen | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: 06.5 Sanktionen: Stufe speichern; `tools/import/test/sanctions.test.ts`: Stammdaten aus dem Demo-Datenbestand) |
| [x] | SA-10 | „Unentschuldigt bei Ausbildung/Manöver gefehlt“ automatisch aus dem AAR | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Automatisches Vergehen bei Fehlen im Manöver …) |
| [x] | SA-11 | Ebenen: höhere Ebene darf alles, was niedrigere dürfen | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-11/SA-12; `apps/web/tests/unit/phase7.integration.test.ts`: Matrix: Ebene prüfen) |
| [x] | SA-12 | Zeus einer Mission haben für Vergehen in dieser Mission Ebene Zeus/Admin | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-11/SA-12; `apps/web/tests/unit/phase7.integration.test.ts`: Matrix: Zeus des Einsatzes) |
| [x] | SA-13 | Strafenkatalog mit Wirkung: VW, E1, E2, E4, E5, E6, E7, E8, E9, Z1–Z3 | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-13/SA-17; `apps/web/tests/unit/phase7.integration.test.ts`: 06.5 Sanktionen) |
| [x] | SA-14 | Punkte 1/2/3 je Stufe; ab 5 Punkten Warnung im Dossier | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-14/SA-15) |
| [x] | SA-15 | Punkteabbau: alle 365 Tage 1 Punkt ab dem ältesten offenen Eintrag | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-14/SA-15; `apps/web/tests/unit/phase7.integration.test.ts`: Punkteabbau-Job) |
| [x] | SA-16 | Eskalation: 2× gleiche Stufe → nächste Stufe; nach 365 Tagen ohne gleiches Vergehen eine Stufe zurück | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-16; `apps/web/tests/unit/phase7.integration.test.ts`: Zweimal Stufe 1 → Stufe 2) |
| [x] | SA-17 | Portal schlägt die Stufe vor und erzeugt eine Mitteilung zum Kopieren | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Sanktion nach Matrix … Sanktion mit Wirkung und Zähler: Stufe, Mitteilung) + V (`packages/domain/test/sanctions.test.ts`: SA-13/SA-17) |
| [x] | SA-18 | Rücknahme macht alle Wirkungen rückgängig (Stunden, Sperren, Rangsperre, Entlassung, Degradierung) | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Matrix: … vollständig zurücknehmen) |
| [x] | SA-19 | Rücknahme der Degradierung: alter Rang und alter Stichtag; bei zwischenzeitlicher Änderung nur Prüfhinweis | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Matrix …; Rücknahme der Degradierung nach Rangänderung nur als Prüfhinweis) |
| [x] | SA-20 | Eigene Sanktion kann niemand selbst zurücknehmen | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Matrix: … „selbst“) |
| [x] | SA-21 | E1/E2: Abzug als Vielfaches der Eventzeit von Einsatz- bzw. Ausbildungszeit | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-21) |
| [x] | SA-22 | E5 Event-Sperre: keine Anmeldung zu Missionen für n Tage oder Events | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-22) |
| [x] | SA-23 | E6 Uptiering-Sperre: Freigaben „ab 1st/2nd UP“ gelten als nicht freigeschaltet | 7 | V (`packages/domain/test/sanctions.test.ts`: SR-26/SA-23) |
| [x] | SA-24 | E8 Rangsperre bis Datum, wahlweise nur „keine vorzeitige Beförderung“ (nur reguläre Zeit) | 7 | V (`packages/domain/test/promotion.test.ts`: ZR-17/SA-24; `apps/web/tests/unit/phase7.integration.test.ts`: Matrix: Rangsperre) |

## 05 Lexikon & Technik, 05.1 Modset

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | LX-01 | Technik: TeamSpeak-Adresse mit Sprechzeiten, Gameserver mit Port, Kurzinfo Modset, „Modpack-Sync in 5 Schritten“ | 8 | P (`apps/web/tests/e2e/technik.spec.ts`: Lexikon: Technik, Sync-Anleitung …) |
| [x] | LX-02 | Guides: ACE Medizin & Interaktionsmenü, ACRE Funk, Performance, Ränge & Beförderungen | 8 | P (`apps/web/tests/e2e/technik.spec.ts`: Lexikon …; Guides pflegen) – Adressen der Guides pflegt im Portal, wer `modset.edit` hat |
| [x] | LX-03 | Bereiche & Stundenkonten mit Weitergaben | 8 | P (`apps/web/tests/e2e/technik.spec.ts`: Lexikon … Bereiche) + V (`apps/web/tests/unit/modset.integration.test.ts`: Lexikon: Bereiche mit Weitergabe) |
| [x] | LX-04 | Zeitarten | 8 | P (`apps/web/tests/e2e/technik.spec.ts`: Lexikon … Zeitarten) |
| [x] | LX-05 | Rangordnung je Laufbahn mit +KI, ΣKI, Führung, Tagen aus aktueller Ø Missionsdauer, Ranggruppen-Farben | 8 | V (`packages/domain/test/modset.test.ts`: Beförderungszeiten aus der Ø Missionsdauer) + P (`apps/web/tests/e2e/technik.spec.ts`: Lexikon … Rangordnung) |
| [x] | LX-06 | Modset: Creator DLCs als gekauft/nicht gekauft; Compat-Daten nicht gekaufter ganz oben, gekaufte am Ende | 8 | V (`packages/domain/test/modset.test.ts`: lädt Compat-Daten nicht gekaufter DLCs ganz oben …) + P (`apps/web/tests/e2e/technik.spec.ts`: Modset: DLCs …) |
| [x] | LX-07 | Optionale Mods in Gruppen (mehrere oder genau eine mit „Ohne“); Abhängigkeiten automatisch | 8 | V (`packages/domain/test/modset.test.ts`: nimmt optionale Mods samt Abhängigkeiten …; „genau eine“) + P (`apps/web/tests/e2e/technik.spec.ts`: Modset … „Ohne“) |
| [x] | LX-08 | Mit optionalen Mods heißt das Preset „Additional“ | 8 | V (`packages/domain/test/modset.test.ts`: heißt mit optionalen Mods „Additional“) |
| [x] | LX-09 | Preset-Download (.html), zeichengleich zum Launcher-Export; doppelte Workshop-IDs nur einmal | 8 | V (`packages/domain/test/modset.test.ts`: zeichengleich zum Launcher-Export, Referenz aus der Demo; doppelte Workshop-IDs) + P (`apps/web/tests/e2e/technik.spec.ts`: Modset … Download) |
| [x] | LX-10 | Modset bearbeiten: Kern-Mods (Workshop-ID, Reihenfolge), DLCs (App-ID, Compat-ID), optionale Mods, Version, Preset-Namen | 8 | P (`apps/web/tests/e2e/technik.spec.ts`: Modset bearbeiten) + V (`apps/web/tests/unit/modset.integration.test.ts`: speichert mit SemVer …) |
| [x] | LX-11 | Kern-Mods aus Launcher-Preset übernehmen; Compat-Daten und optionale Mods werden erkannt und ausgelassen | 8 | V (`packages/domain/test/modset.test.ts`: übernimmt nur Kern-Mods …) |
| [x] | LX-12 | Optionale Mods ohne Workshop-ID für Spieler gesperrt | 8 | V (`packages/domain/test/modset.test.ts`: Optionen ohne Workshop-ID sind gesperrt) + P (`apps/web/tests/e2e/technik.spec.ts`: Modset … gesperrt) |
| [x] | LX-13 | SemVer automatisch: entfernt → Major, neu → Minor, umbenannt/umsortiert → Hotfix; Hand-Version hat Vorrang | 8 | V (`packages/domain/test/modset.test.ts`: Modset-Version nach SemVer; `apps/web/tests/unit/modset.integration.test.ts`: Hand-Version hat Vorrang) |

## 06 Adminpanel

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | AD-01 | Rechte (Superuser): Reiter Laufbahnen, Dienstposten, Mitglieder (direkt, „effektiv“, „über“), Superuser, Übersicht mit Änderungsprotokoll | 4 | P (`apps/web/tests/e2e/members.spec.ts`: Rechte: direkte Funktion vergeben, „effektiv“ mit Herkunft) + V (`apps/web/tests/unit/members.integration.test.ts`: Rechte: Vergabe mit Protokoll); Abgleich aller Mitglieder mit der Demo: `pnpm data:verify` + `tools/import/test/write.integration.test.ts` |
| [x] | AD-02 | Superuser kann sich nicht selbst entfernen; mindestens einer bleibt | 4 | V (`packages/domain/test/organisation.test.ts`: niemand entfernt sich selbst; `apps/web/tests/unit/members.integration.test.ts`: Superuser-Regeln) |
| [x] | AD-03 | DSGVO-Löschaufträge in 06 Rechte | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Datenschutz, 06 Rechte mit Bericht, Fundstellen, Löschung, Protokoll) |
| [x] | AD-04 | 06.1 Team-Vorlagen (auch ohne feste Besetzung); Teams aktiv, bei Bedarf oder aus | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Verwaltung 06.1 bis 06.3) |
| [x] | AD-05 | 06.1 Presets für Gruppen und Trupps | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Verwaltung 06.1 bis 06.3 … Presets) |
| [x] | AD-06 | 06.1 Begrenzungen: Min/Max je Rolle(n), Geltungsbereich, zusammen oder „je Rolle“ | 5 | V (`packages/domain/test/missions.test.ts`: je Rolle zählt jede Rolle einzeln) |
| [x] | AD-07 | 02.1 Meine Vorlagen: persönliche Kopien und Presets, nur selbst sichtbar | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Meine Vorlagen: eigene Team-Vorlagen und Presets sieht und ändert nur ihr Besitzer) |
| [x] | AD-08 | 06.2 Rollenkatalog: Standardbereich, Hinweis, Grundfreigabe, Deaktivieren | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Verwaltung … Rollen pflegen) |
| [x] | AD-09 | 06.2 Rolle in Vorlage weder löschbar noch deaktivierbar; nie genutzte löschbar; genutzte nur deaktivierbar | 5 | V (`apps/web/tests/unit/roles.integration.test.ts`: Nutzung, Löschen, Deaktivieren) |
| [x] | AD-10 | 06.2 Bedingte Freigaben pflegen | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Verwaltung … bedingte Freigaben) |
| [x] | AD-11 | 06.2 Bereiche & Stundenverteilung, Ausbilder-Faktor 0–2 (Standard 0,5) | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: 06.2 Bereiche & Stundenverteilung; `packages/domain/test/aar.test.ts`: Ausbilder-Faktor) |
| [x] | AD-12 | 06.3 Karten mit Biom, Loadouts, DLCs, Funkgeräte mit Standardgerät | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Verwaltung … Katalog) |
| [x] | AD-13 | 06.3 Einträge, die eine geplante Mission nutzt, gesperrt; Karten auch als Freitext | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Katalog: genutzte Karte) |
| [x] | AD-14 | 06.4 Ränge je Laufbahn: Name, Abkürzung, Ranggruppe, Abzeichen (PNG/WebP/JPG/SVG, max. 1 MB), Stunden, Faktor, feste Tage, Ernennung, Funktion, Bemerkung, Zusatzanforderung | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Adminpanel 06.4, 06.5, 06.6: Abkürzung) + V (`apps/web/tests/unit/phase7.integration.test.ts`: 06.4 Ränge … Abzeichen) |
| [x] | AD-15 | 06.4 Reihenfolge der Ranggruppen, Anzeige Ø Missionsdauer; Rang nur löschbar, wenn ihn niemand trägt | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: 06.4 Ränge …) |
| [x] | AD-16 | 06.5 Wartezeit-Staffel, Rollenregel, Matrix, Punkte & Abbau, Hinweis-Schwellen, Strafenkatalog, Ebenen | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Adminpanel 06.4, 06.5, 06.6: Matrix-Stufe) + V (`apps/web/tests/unit/phase7.integration.test.ts`: 06.5 Sanktionen) |
| [x] | AD-17 | 06.6 Organigramm: Abteilungen und Einheiten anlegen, umbenennen, sortieren; Leitung je Abteilung | 4 | V (`apps/web/tests/unit/members.integration.test.ts`: Organisation: Abteilungen, Einheiten …) |
| [x] | AD-18 | 06.6 OEs: Name, Farbe, Leitung; Umbenennen benennt den Leiter-Posten mit; neue OE bringt Posten samt Rechten | 4 | V (`apps/web/tests/unit/members.integration.test.ts`: neue OE bringt Leiter-Posten …, Umbenennen benennt mit) + P (`apps/web/tests/e2e/members.spec.ts`: Organisation: neue OE) |
| [x] | AD-19 | 06.6 OE nur leer löschbar; „Ohne Zuordnung“ bleibt immer | 4 | V (`packages/domain/test/organisation.test.ts`: löschen nur leer; `apps/web/tests/unit/members.integration.test.ts`) + P (`apps/web/tests/e2e/members.spec.ts`: OE löschen) |
| [x] | AD-20 | 06.6 Dienstposten: Einheit, Titel, Soll, Voraussetzungen, Inhaber; Vergabe trotz fehlender Voraussetzung mit Bestätigung; löschen nur ohne Inhaber | 4 | V (`packages/domain/test/organisation.test.ts`: löschen nur ohne Inhaber; `apps/web/tests/unit/members.integration.test.ts`: Laufbahn, Posten und OE in einem Schritt; fehlende Voraussetzung nur mit Bestätigung) |
| [x] | AD-21 | 06.6 Laufbahnen: Reihenfolge und Wechselregeln; Liste der Wechselbereiten | 7 | P (`apps/web/tests/e2e/personnel.spec.ts`: Adminpanel 06.4, 06.5, 06.6: Wechselregel, Liste der Wechselbereiten) |
| [x] | AD-22 | 06.6 Aufnahme-Checkliste pflegen | 4 | V (`apps/web/tests/unit/members.integration.test.ts`: Organisation: … Aufnahme-Checkliste) |
| [x] | AD-23 | Alle Änderungen wirken sofort | 4 | H: kein Cache; Rechte und Organisation lädt der Server bei jeder Anfrage neu (`requireMember`) |
| [x] | AD-24 | 06.1 Team-Vorlage löschen mit Rückfrage; bestehende Missionen behalten ihre Slots, „Bereich geändert“ wird dann gegen „Standard“ geprüft; „Standard“ wird bei neuen Missionen vorgeschlagen | 5 | P (`apps/web/tests/e2e/missions-flow.spec.ts`: Verwaltung … Vorlage mit Rückfrage löschen; `apps/web/tests/unit/missions.integration.test.ts`: Team-Vorlage löschen) |
| [x] | AD-25 | 06.2 Bereiche: Kürzel, Name, Weitergabe per Faktor (nicht verkettet); Bereich in Benutzung nicht löschbar | 6 | V (`packages/domain/test/aar.test.ts`: 06.2 Bereiche; `apps/web/tests/unit/aar.integration.test.ts`: Bereich in Benutzung nicht löschbar) |
| [x] | AD-26 | 06.2 Ausbilder-Faktor gilt ab dem nächsten AAR bzw. der nächsten Nachbearbeitung; der Ausbilder erhält nur diesen Anteil, auch mit eigenem Slot | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: Ausbildung – Ausbilder nur Faktor-Anteil) |

## Datenschutz

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | DS-01 | Von Discord nur Name, ID und Server-Rollen; Verknüpfung ändern nur die Verwaltung | 3 | V (`apps/web/tests/unit/accounts.integration.test.ts`: speichert von Discord nur …; `apps/web/tests/unit/discord.test.ts`: fragt nur identify und guilds.members.read ab) |
| [x] | DS-02 | IP-Adressen nur zur Absicherung, Löschfrist 90 Tage (so in der Datenschutzerklärung) per Nitro-Task; auch abgelaufene Sitzungen samt IP löschen | 8 | V (`apps/web/tests/unit/phase8.integration.test.ts`: IP-Adressen nach 90 Tagen; Nitro-Task `privacy:retention` täglich 03:30) |
| [x] | DS-03 | „Bericht erstellen“: alle personenbezogenen Daten als JSON-Download | 8 | V (`apps/web/tests/unit/phase8.integration.test.ts`: DSGVO-Auskunft; P `apps/web/tests/e2e/phase8.spec.ts`: Download als JSON) |
| [x] | DS-04 | Löschung beauftragen (mit Rückfrage), Datum und Frist 1 Monat, zurückziehbar bis zur Ausführung | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Löschauftrag mit Rückfrage, zurückziehen; `apps/web/tests/unit/phase8.integration.test.ts`: Frist 1 Monat) |
| [x] | DS-05 | Superuser sieht Aufträge, kann vorher den Bericht laden und sieht alle Fundstellen in Freitexten | 8 | P (`apps/web/tests/e2e/phase8.spec.ts`: Bericht und Fundstellen im Adminpanel; `apps/web/tests/unit/phase8.integration.test.ts`: Fundstellen ganzes Wort mit Ausschnitt) |
| [x] | DS-06 | „Löschung durchführen“ mit zweiter Bestätigung entfernt Konto, Discord, Protokoll, Akte, Stunden, Freigaben, Sanktionen, Feedback an die Person, Notizen, Einstellungen | 8 | V (`apps/web/tests/unit/phase8.integration.test.ts`: Löschung durchführen; nur Superuser, der letzte Superuser kann nicht gelöscht werden) |
| [x] | DS-07 | In Besetzungen, AARs, Feedback und Freitexten steht danach „Gelöschtes Mitglied #n“ | 8 | V (`apps/web/tests/unit/phase8.integration.test.ts`: Löschung durchführen, Platzhalter „Gelöschtes Mitglied #n“) |
| [x] | DS-08 | Löschprotokoll mit Datum, Ausführendem und Anzahl ersetzter Freitext-Stellen, nie dem Namen | 8 | V (`apps/web/tests/unit/phase8.integration.test.ts`: Protokoll ohne Namen; P `apps/web/tests/e2e/phase8.spec.ts`: Protokollzeile) |
| [x] | DS-09 | Sichtbarkeit: Sanktionen fremder Akten, Notizen, Feedback an Personen, Feedback mit Namen, Abmeldegründe nur mit Recht | 6 | V (Akte, Notizen, Urlaub, Discord: organisation.test.ts + members.integration.test.ts; Abmeldegründe: Phase 5; Feedback an Personen und mit Namen: `apps/web/tests/unit/aar.integration.test.ts`: Feedback an Personen, Auswertung) |
| [x] | DS-10 | Schriften und Icons lokal ausgeliefert, keine Anfragen an Google | 1 | H (Phase 1: @fontsource + lokales Icon-Bundle, Build ohne Netzzugriff auf Google) |
| [x] | DS-12 | 12 Monate nach dem Austritt Konto und Akte löschen (per Nitro-Task); in Besetzungen, AARs und Freitexten steht danach „Ehemaliges Mitglied“ (so in der Datenschutzerklärung) | 8 | V (`apps/web/tests/unit/phase8.integration.test.ts`: 12 Monate nach dem Austritt; Nitro-Task `privacy:retention`) |
| [ ] | DS-11 | Server-Logs des Reverse Proxys mit IP-Adressen höchstens 7 Tage aufbewahren (so in der Datenschutzerklärung) | 8 | H – vorbereitet: `ops/Caddyfile` rollt täglich, behält 7 Tage, kürzt IPs (/24, /48), `caddy validate` ok; Prüfung auf dem Server, `docs/betrieb.md` |

## Changelog

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | CL-01 | 07 Changelog mit Datum, Titel, Tags und Punkten | 8 | P (`apps/web/tests/e2e/technik.spec.ts`: Changelog) + V (`apps/web/tests/unit/modset.integration.test.ts`: Changelog) – pflegen mit `changelog.edit` (RE-35) |

## Grundrechte ohne besondere Funktion

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [x] | GR-01 | Alle Mitglieder: Missionen ansehen, zu- und absagen, slotten, Feedback geben | 5 | V (`apps/web/tests/e2e/missions.spec.ts`: Zusagen, Slot nehmen) |
| [x] | GR-02 | Alle Mitglieder: eigenes Dossier und fremde Profile ohne Akte und Notizen ansehen | 4 | V (`packages/domain/test/organisation.test.ts`: ohne Rechte …; `apps/web/tests/unit/members.integration.test.ts`: Dossier zeigt … nur mit Recht) + P (`apps/web/tests/e2e/members.spec.ts`: Mein Profil) |
| [x] | GR-03 | Alle Mitglieder: Urlaub beantragen, Modset zusammenstellen, eigene Daten verwalten | 8 | V – Urlaub beantragen (P, Phase 4); Modset zusammenstellen (P, `apps/web/tests/e2e/technik.spec.ts`); eigene Daten: Auskunft und Löschauftrag (P, `apps/web/tests/e2e/phase8.spec.ts`: Datenschutz, als einfaches Mitglied) |
| [x] | GR-04 | Hauptzeus, Zeus und Missionsbauer verwalten ihre Mission immer (Briefing, Slots, Zeus-Modus, AAR inkl. Vorschläge) | 5 | V (`apps/web/tests/e2e/missions.spec.ts`: Zeus-Modus: Slot hinzufügen) |
| [x] | GR-05 | Missionsverantwortlicher darf in seiner Mission immer Beförderungen vormerken | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: … Missionsleitung schlägt Beförderungen vor) |

## Rechte (34 Funktionen der Demo + changelog.edit)

Je Funktion: Der Server prüft sie bei jeder betroffenen Aktion (Test), und die Oberfläche blendet aus, was ohne sie nicht geht. Die Standard-Vergabe an Laufbahnen und Dienstposten kommt per Import aus der Demo (Phase 2) und wird in Phase 4 gegen die Demo verglichen.

| | ID | Schlüssel | Funktion | Bereich | Phase | Prüfung |
|---|---|---|---|---|---|---|
| [x] | RE-01 | `mission.approve` | Abweichende Slotlisten genehmigen | Missionen | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Abweichender Bereich braucht Genehmigung) |
| [x] | RE-02 | `mission.create` | Missionen erstellen | Missionen | 5 | V (`apps/web/tests/e2e/missions.spec.ts`: Mission erstellen) |
| [x] | RE-03 | `slots.own` | Eigene Team-Vorlagen | Missionen | 5 | V (`apps/web/tests/unit/route-permissions.test.ts`: slots.own schützt jede Route unter own/) |
| [x] | RE-04 | `mission.manage` | Alle Missionen verwalten | Missionen | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: „Alle Missionen verwalten“ darf fremde Missionen bearbeiten) |
| [x] | RE-05 | `event.edit` | Events nachbearbeiten | Missionen | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: Nachbearbeitung – ohne Recht 403) |
| [x] | RE-06 | `event.offduty` | Offduty-Zeiten werten | Missionen | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: Offduty nur mit Recht) |
| [x] | RE-07 | `feedback.worst` | „Schlechtester Spieler“ einsehen | Missionen | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: Auswertung – „schlechtester Spieler“ nur mit Recht) |
| [x] | RE-08 | `feedback.view` | Feedback mit Namen einsehen | Missionen | 6 | V (`apps/web/tests/unit/aar.integration.test.ts`: Auswertung – mit Namen nur mit Recht) |
| [x] | RE-09 | `promo.direct` | Ränge ändern & Beförderungen vormerken | Beförderungen | 7 | V (`apps/web/tests/unit/route-permissions.test.ts`: promo.direct; `apps/web/tests/unit/phase7.integration.test.ts`: Rang sofort ändern) |
| [x] | RE-10 | `promo.propose` | Vorgemerkte Beförderungen im AAR aussprechen (bis 06.12.2026: im AAR vorschlagen) | Beförderungen | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Missionsleitung ohne Recht darf aussprechen) |
| [x] | RE-11 | `promo.approve` | Beförderungen aus AARs freigeben | Beförderungen | 7 | V (`apps/web/tests/unit/route-permissions.test.ts`: promo.approve) |
| [x] | RE-12 | `modset.edit` | Modset & optionale Mods bearbeiten | Technik | 8 | V (`apps/web/tests/unit/route-permissions.test.ts`: modset.edit schützt jede Route unter admin/modset/) |
| [x] | RE-13 | `signup.offConfirm` | Manöver-Abmeldungen einsehen & bestätigen | Missionen | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Abmeldung wird bestätigt) |
| [x] | RE-14 | `signup.reserve` | Mitglieder auf Reserve setzen | Missionen | 5 | V (`apps/web/tests/unit/missions.integration.test.ts`: Reserve verliert den Slot) |
| [x] | RE-15 | `slots.templates` | Slotvorlagen, Rollen & Bereiche bearbeiten | Adminpanel | 5 | V (`apps/web/tests/unit/route-permissions.test.ts`: slots.templates schützt admin/slots/ und admin/roles/) |
| [x] | RE-16 | `catalog.edit` | Karten, Loadouts & Funkgeräte pflegen | Adminpanel | 5 | V (`apps/web/tests/unit/route-permissions.test.ts`: catalog.edit schützt admin/catalog/) |
| [x] | RE-17 | `org.edit` | Organisation bearbeiten | Adminpanel | 4 | H: jede API-Route der Funktion prüft `requirePermission` (`apps/web/server/api/…`); wirksame Rechte aller Mitglieder = Demo laut `pnpm data:verify` |
| [x] | RE-18 | `ranks.edit` | Ränge & Beförderungsordnung bearbeiten | Adminpanel | 7 | V (`apps/web/tests/unit/route-permissions.test.ts`: ranks.edit) |
| [x] | RE-19 | `person.career` | Laufbahn, Dienstposten & OE ändern | Personal | 4 | H: jede API-Route der Funktion prüft `requirePermission` (`apps/web/server/api/…`); wirksame Rechte aller Mitglieder = Demo laut `pnpm data:verify` |
| [x] | RE-20 | `member.onboard` | Anwärter aufnehmen | Personal | 4 | H: jede API-Route der Funktion prüft `requirePermission` (`apps/web/server/api/…`); wirksame Rechte aller Mitglieder = Demo laut `pnpm data:verify` |
| [x] | RE-21 | `person.discord` | Discord-Konten zuordnen | Personal | 4 | H: jede API-Route der Funktion prüft `requirePermission` (`apps/web/server/api/…`); wirksame Rechte aller Mitglieder = Demo laut `pnpm data:verify` |
| [x] | RE-22 | `person.unlock` | Slotfreigaben vergeben | Personal | 4 | H: jede API-Route der Funktion prüft `requirePermission` (`apps/web/server/api/…`); wirksame Rechte aller Mitglieder = Demo laut `pnpm data:verify` |
| [x] | RE-23 | `person.hours` | Stunden korrigieren & Stichtag setzen | Personal | 6 | P (`apps/web/tests/e2e/aar.spec.ts`: Dossier – ohne Recht 403) |
| [x] | RE-24 | `person.notes` | Interne Notizen lesen & schreiben | Personal | 4 | H: jede API-Route der Funktion prüft `requirePermission` (`apps/web/server/api/…`); wirksame Rechte aller Mitglieder = Demo laut `pnpm data:verify` |
| [x] | RE-25 | `person.leave` | Urlaubsanträge bestätigen | Personal | 4 | H: jede API-Route der Funktion prüft `requirePermission` (`apps/web/server/api/…`); wirksame Rechte aller Mitglieder = Demo laut `pnpm data:verify` |
| [x] | RE-26 | `person.records` | Sanktionen, Entlassungen & Sonstiges eintragen | Personal | 7 | V (`apps/web/tests/unit/route-permissions.test.ts`: person.records; `apps/web/tests/unit/phase7.integration.test.ts`: ohne „person.records“ abgelehnt) |
| [x] | RE-27 | `person.recordsEdit` | Dienstakte korrigieren | Personal | 7 | V (`apps/web/tests/unit/route-permissions.test.ts`: person.recordsEdit) |
| [x] | RE-28 | `person.sanction` | Sanktionen verhängen & Zähler zurücksetzen | Personal | 7 | V (`apps/web/tests/unit/route-permissions.test.ts`: person.sanction; `apps/web/tests/unit/phase7.integration.test.ts`: Wirkung nur mit „person.sanction“) |
| [x] | RE-29 | `sanctions.rules` | Sanktionsstaffel bearbeiten | Adminpanel | 7 | V (`apps/web/tests/unit/route-permissions.test.ts`: sanctions.rules) |
| [x] | RE-30 | `sanc.kpf` | Sanktionen: Ebene Kompanieführung | Sanktionsmatrix | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-11/SA-12) |
| [x] | RE-31 | `sanc.stv` | Sanktionen: Ebene Stv. Kompanieführung | Sanktionsmatrix | 7 | V (`packages/domain/test/sanctions.test.ts`: SA-11/SA-12) |
| [x] | RE-32 | `sanc.zeus` | Sanktionen: Ebene Zeus/Admin | Sanktionsmatrix | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Matrix: `sanc.zeus` darf Stufe 1) |
| [x] | RE-33 | `sanc.zgf` | Sanktionen: Ebene Zugführung | Sanktionsmatrix | 7 | V (`apps/web/tests/unit/phase7.integration.test.ts`: Matrix: `sanc.zgf` reicht nicht) |
| [x] | RE-34 | `person.sanctions` | Sanktionen in Dienstakten einsehen | Personal | 7 | V (`apps/web/tests/unit/route-permissions.test.ts`: person.sanctions; `apps/web/tests/unit/members.integration.test.ts`: DO-07) |
| [x] | RE-35 | `changelog.edit` | Changelog pflegen (neu, nicht in der Demo) | Technik | 8 | V (`apps/web/tests/unit/route-permissions.test.ts`: changelog.edit schützt jede Route unter admin/changelog/) |

## Betrieb & Go-live

Aus dem Migrationsplan, nicht aus der Demo. Ohne diese Punkte kein Umstieg.

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [ ] | GL-01 | Letzter Import aus der Original-Mitgliederliste und den Sheets; Probelauf meldet keine unbekannten Namen | 8 | H – Ablauf in `docs/betrieb.md` (Go-live-Checkliste 1) |
| [ ] | GL-02 | Tägliches Datenbank-Backup außer Haus; Wiederherstellung einmal geprobt | 8 | H – vorbereitet: `ops/backup.sh`/`ops/restore.sh` (lokal mit Probe-Datenbank geprüft), Cron und rclone in `docs/betrieb.md`; Einrichtung auf dem Server offen |
| [ ] | GL-03 | Monitoring: Health-Check, Fehlermeldungen und Worker-Jobs werden überwacht | 8 | H – vorbereitet: `/api/health` meldet Datenbank und Job-Lebenszeichen, 503 bei Ausfall oder überfälligem Job (`apps/web/tests/unit/jobs.test.ts`, `jobs.integration.test.ts`, `smoke.spec.ts`); externer Monitor offen |
| [ ] | GL-04 | Umstieg: Domain zeigt auf das Portal, bisherige Landingpage abgelöst, Discord-App auf die echte Domain umgestellt | 8 | H – Ablauf in `docs/betrieb.md` (Go-live-Checkliste 3 und 6); 301-Weiterleitungen der Forum-Adressen stehen |

## Anbindungen Discord-Bot & TeamSpeak

In der Demo nur angedeutet („die Anbindung folgt“). Kein Go-live-Kriterium; abgenommen mit Phase 9 bzw. 10.

| | ID | Funktion / Regel | Phase | Prüfung |
|---|---|---|---|---|
| [ ] | AN-01 | Mitglieder-Rolle auf Discord schaltet frei; „Freischaltung erneut prüfen“ und Server-Beitritt kommen vom Bot | 9 | V |
| [ ] | AN-02 | DMs nach den Einstellungen im Konto: Missionen, mein Slot (auch „verdrängt“), Feedback, Beförderung & Akte | 9 | V |
| [ ] | AN-03 | Missionsankündigungen und geänderte Slotlisten werden in Discord gepostet (bisher Vorschau, ME-22) | 9 | V |
| [ ] | AN-04 | Discord-Rollen nach Rang, Laufbahn, Dienstposten und OE; täglicher Abgleich meldet Abweichungen ins Audit-Log | 9 | V |
| [x] | AN-05 | TeamSpeak-Identität im Konto verknüpfen | 10 | P (`apps/web/tests/unit/teamspeak.integration.test.ts`: Verknüpfen nur mit dem richtigen Code; Online-Liste, Code per TS-Nachricht, 10 min gültig, 5 Versuche) |
| [ ] | AN-06 | TeamSpeak-Servergruppen nach Rollen-Zuordnung per ServerQuery setzen | 10 | P gegen die Attrappe (`teamspeak.integration.test.ts`: Rang, alle Mitglieder, Beförderung, Entlassung, Trennen, gelöschte Zuordnung, Fehler je Konto); V am echten Nitrado-Server offen |

## Bewusst nicht übernommen

Zählt nicht mit. Steht hier, damit niemand es für vergessen hält.

- Demo-Steuerung: Benutzerwechsel, UP-Stand, Startansicht, Login-Zustände, Knopffarbe, „auf dem Server“ und „Einsatz beenden & AAR anlegen (Demo: vorziehen)“. Im Portal kommt der AAR nach Missionsende (AA-26).
- Bereichsstufen S0–S5, Auszeichnungen und Ausbildungskatalog: abgelöst durch das Rollen-System (Entscheidung vom 04.12.2026).
- Zurücksetzen auf den Demo-Datenbestand beim Neuladen.

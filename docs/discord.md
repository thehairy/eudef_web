# Discord-Sync (06.8 Discord)

Der Bot läuft ohne Dauerverbindung (kein Gateway) über die Discord-REST-API im Minutentakt der Hintergrund-Jobs.
Das klappt auf dem netcup Webhosting genauso wie auf dem Root-Server. Verzögerung: bis etwa eine Minute.

## Was er tut

| Funktion | Auslöser | Ziel |
|---|---|---|
| Rollen abgleichen | Job `discord:roles`, jede Minute | Rollen laut Zuordnung (Rang, Laufbahn, Dienstposten, OE, alle Mitglieder) |
| Missions-Channel | Job `discord:missions`: Mission ist veröffentlicht | neuer Text-Channel in der Missions-Kategorie (ganz oben, ganz unten oder unter einem gewählten Channel), erste Nachricht nach der Vorlage im Reiter „Nachrichten“. Ändern sich Mission oder Vorlage, bearbeitet der Bot diese Nachricht |
| Anmeldung offen | `signupOpensAt` erreicht (oder sofort) | Missions-Channel |
| 1st / 2nd UP | Zeitpunkt des UPs erreicht (älter als 2 h: wird nur vermerkt) | Missions-Channel |
| Server offen | Knopf auf der Missionsseite (Zeus, Missionsbauer, „Alle Missionen verwalten“), höchstens alle 5 Minuten | Missions-Channel |
| Abschluss | AAR geschrieben, Mission abgesagt oder 24 h nach Ende | mit Archiv (z. B. #events): Zusammenfassung nach der Archiv-Vorlage; ist das Archiv ein **Forum**, wird je Mission ein neuer Beitrag „Datum · Titel“ angelegt (optional mit Tag für abgeschlossen bzw. abgesagt). Danach wird der Missions-Channel **gelöscht** (auch ohne Archiv) |
| Abschlussstatistik | mit dem veröffentlichten AAR (nur mit Archiv) | als eigene Nachricht direkt unter der Zusammenfassung (im Forum im Beitrag der Mission): Ergebnis, Dauer, Anwesende mit Rolle und gutgeschriebenen Stunden (anteilig markiert), Stunden gesamt, Fehlen, Zeus, AAR-Zusammenfassung. Kommt der AAR erst nach den 24 h, wird die Statistik als eigener Post nachgereicht (bis 7 Tage nach Veröffentlichung) |
| Changelog | Knopf „Auf Discord posten“ in 07 Changelog | Changelog-Channel |
| Personalankündigung | Beförderung und Degradierung (sofort, ausgesprochene Vormerkung, freigegebener AAR-Vorschlag, Sanktion mit Degradierung und deren Rücknahme); ohne Begründung; nicht beim Import | ein gesammelter Post je Minute; die betroffene Person wird per @-Erwähnung gepingt (abschaltbar, nur bestätigt verknüpfte Konten) |

Pings sind aus. Je Ankündigungsart lässt sich optional eine Rolle zum Pingen einstellen. Ob eine Nachricht gesendet wird und wie sie aussieht, steht im Reiter „Nachrichten“ (siehe unten).

## Einrichten

1. **Schlüssel:** einmalig `NUXT_SECRET_KEY` in die Umgebung (netcup: Node.js › Umgebung › Secrets), mindestens
   32 Zeichen, z. B. `openssl rand -base64 48`. Damit werden Bot-Token und Client-Secret verschlüsselt in der Datenbank
   gespeichert. Der Schlüssel gehört nicht in die Datenbank, sonst schützt die Verschlüsselung nichts. Geht er verloren
   oder wird er geändert, müssen Token und Secret im Adminpanel neu eingegeben werden.
2. **Developer Portal** (https://discord.com/developers/applications), Anwendung des Portals:
   - Bot › **Server Members Intent** einschalten (sonst kann der Bot die Mitgliederliste nicht lesen).
   - Bot › Token zurücksetzen und kopieren.
   - Bot auf den Server einladen (OAuth2 › URL Generator, Scope `bot`) mit den Rechten: Rollen verwalten, Kanäle verwalten,
     Kanäle ansehen, Nachrichten senden, Links einbetten.
3. **Discord-Server:** Die Rolle des Bots in der Rollenliste **über** alle Rollen ziehen, die er vergeben soll.
   Eine Kategorie für neue Missionen und einen Text-Channel fürs Archiv (z. B. #events, für Mitglieder schreibgeschützt) anlegen.
4. **Adminpanel › 06.8 Discord** (nur Superuser): Server-ID, Bot-Token eintragen, „Verbindung testen“ (nimmt die Werte
   aus den Feldern, auch ungespeichert). Danach stehen Rollen, Channels und Foren als Auswahl bereit. Funktionen einschalten, Channels wählen, speichern.
5. **Rollen-Zuordnung** anlegen, mit „Vorschau Abgleich“ prüfen, dann „Rollen abgleichen“ einschalten.

## Nachrichten (Reiter „Nachrichten“)

Hier stehen **alle** Discord-Nachrichten des Portals, nach Gruppen (Missionen, Personal, Persönlich, Anwärter, Portal). Je Nachricht:

- **An/aus.** Das ist der einzige Schalter für die Nachricht (die alten Haken „Anmeldung offen“, „1st/2nd UP“,
  „Server offen“, Changelog, Personalankündigung, Bingo sowie Meldung/Entwarnung auf der Statusseite sind dorthin
  umgezogen). Bis der Reiter einmal gespeichert wurde, gelten die alten Haken weiter.
- **Format:** normale Nachricht (Text, optional mit Einbettung: Titel, Text, Link, Bild, Fußzeile, Farbe oder
  „automatisch“) oder **Components V2** (wie auf [discord.builders](https://discord.builders): Container mit Akzentfarbe,
  Text mit Markdown, Abschnitt mit Bild oder Link-Knopf, Galerie, Trenner, Knopfzeilen; JSON einfügen und kopieren).
- **Ziel** bei personenbezogenen Nachrichten: Direktnachricht, ein fester Channel oder der Missions-Channel (beide mit
  `{erwaehnung}` = @Person). Fehlt der Missions-Channel, geht die Nachricht als Direktnachricht.
  Die Personalankündigung geht im Channel gesammelt (`{liste}`), als Direktnachricht an jede Person einzeln.
  Bei Beförderungen steht die Begründung mit Verfasser in der Zeile („(Grund – von X)“; sofort: wer die Rangänderung
  einträgt, vorgemerkt: wer vorgemerkt hat, AAR-Vorschlag: wer freigibt). Degradierungen und Sanktionen nie mit Begründung.
  In der Direktnachricht: `{grund}`, `{grund_text}`, `{grund_von}`.
- **Channel** bei Archiv, Abschlussstatistik, Feedback-Ergebnis, Bingo, Personalankündigung, Changelog und Status: ohne
  Auswahl der Channel aus den Einstellungen, sonst der gewählte (Statistik und Feedback-Ergebnis dann nicht mehr in den
  Archiv-Beitrag; Forum-Tags nur beim Archiv aus den Einstellungen; die Entwarnung ohne eigenen Channel dorthin, wo die
  Störung stand). Die Nachrichten im Missions-Channel gehen immer in den Channel der jeweiligen Mission.
- **Ping** im Channel (nie in Direktnachrichten): „Wie in den Einstellungen“ (nur wo es dort eine Ping-Rolle gibt),
  kein Ping, `@everyone` oder eine Rolle. Die betroffene Person erwähnt `{erwaehnung}` im Text. Selbst in die Vorlage geschriebene Erwähnungen (`<@&Rollen-ID>`, `<@Nutzer-ID>`, `@everyone`) pingen ebenfalls; eingesetzte Werte (z. B. Texte des Missionserstellers) nie. Testnachrichten pingen wie im Echtbetrieb (nur `{erwaehnung}` bleibt Text).
  Wo der gewählte Ping steht, legt der Platzhalter `{ping}` fest (ohne ihn steht er vorne; ohne Ping bleibt er leer). Bei
  Components V2 zeigt `{ping}` den Ping nur an.
  Bei Components V2 schickt der Bot die Pings als eigene kurze Nachricht direkt davor (nur Erwähnungen), die V2-Nachricht selbst pingt nicht. Beim Bearbeiten wird nicht erneut gepingt; muss eine Nachricht neu gesendet werden (Wechsel V2 → normal), kommt der Ping erneut.

Platzhalter wie `{titel}`, `{beginn}`, `{karte}`, `{link}` werden gefüllt; eine Zeile, deren Platzhalter alle leer sind,
fällt weg, ebenso Knöpfe und Bilder ohne gültige Adresse. Die Vorschau zeigt Beispielwerte (nächste Mission).
Die erste Nachricht im Missions-Channel wird nach einer Änderung beim nächsten Takt bearbeitet; der Wechsel von
Components V2 zurück zu einer normalen Nachricht geht in Discord nicht per Bearbeiten, dann löscht der Bot die alte und
sendet sie neu.

Persönliche Slot-Nachrichten (nur veröffentlichte Missionen, nur bestätigt verknüpfte Konten):

| Nachricht | Auslöser | Standard |
|---|---|---|
| Slot geändert | Slotliste speichern mit „Betroffene benachrichtigen“: besetzter Slot geändert, gelöscht oder Team ausgeschaltet | an, Direktnachricht |
| Aus dem Slot genommen | Zeus/Leitung trägt aus oder setzt jemand anderen auf den Slot | aus |
| In einen Slot eingeteilt | Zeus/Leitung teilt ein (auch fester Inhaber) | aus |

Personal (Ankündigung im Channel; ohne eigenen Channel in den Channel der Personalankündigung, ohne Discord-Konto der
Person ohne Erwähnung):

| Nachricht | Auslöser | Standard |
|---|---|---|
| Aufnahme in die Mannschaft | „In die Mannschaft übernehmen“ | an, @everyone |
| OE-Wechsel | Versetzung in eine andere OE | an, kein Ping, `{erwaehnung}` |
| Laufbahn und Dienstposten | Laufbahn oder Dienstposten geändert (eine Nachricht je Speichern) | an, kein Ping, `{erwaehnung}` |
| Slotfreigabe erteilt | Rolle freigeschaltet oder UP-Stufe verbessert (keine Entzüge) | an, kein Ping, `{erwaehnung}` |
| Personalankündigung | Beförderung, Degradierung, Rücknahme | an, @everyone |

Persönlich (Standard Direktnachricht):

| Nachricht | Auslöser |
|---|---|
| Sanktion | von Hand verhängt: sofort; automatisch (unentschuldigt gefehlt): mit dem AAR, frühestens „Wartezeit“ Tage nach Einsatzende (Standard 2). Zurückgenommen vor dem Versand: keine Nachricht. |
| Zeit gutgeschrieben | besondere Einsatz-/Ausbildungszeit von Hand |
| Urlaub | Antrag bestätigt/abgelehnt, von jemand anderem zurückgenommen oder vorzeitig beendet |
| Reserve | Versetzung in eine OE der Art „Reserve“ oder aus ihr heraus |

Missionen (seit PR „Missions-Extras“):

- **Eigene Texte des Missionserstellers** im Missionsformular: „Ankündigungstext“ (`{hinweis}`, erste Nachricht und
  „Anmeldung offen“) und „Erinnerung zu den UPs“ (`{erinnerung}`). Wer die Vorlagen schon gespeichert hat, muss die
  Platzhalter selbst einfügen oder „Standard“ übernehmen.
- **Slots geöffnet:** Gruppe „Bei Bedarf“ freigegeben oder nachträglich Slots angelegt (nur veröffentlichte Missionen).
  Gesammelt (Outbox-Art `discord.slotsOpened`): frühestens 2 Minuten nach dem ersten Öffnen, dann höchstens alle
  „Abstand“ Minuten (Standard 30) je Mission.
- **Server offen:** auch für wer die Mission erstellt hat, frühestens eine Stunde vor Beginn.
- **Feedback offen** (persönlich): mit dem AAR an Teilnehmer und Zeus, die noch nicht abgegeben haben, mit Frist und
  Staffel aus Missionen › AAR-Gutschrift (`{frist}`, `{staffel}`, `{pflicht}`).
- **Feedback-Ergebnis** (Archiv): nach dem Ende der ersten Stufe der Staffel (ohne Staffel 7 Tage nach dem AAR).
  Fragen „in der Statistik“, nicht vertraulich, ab 3 Bewertern; `{gesamt}` = Mittel der Sterne-Fragen, Vergleich mit
  dem letzten früheren Einsatz derselben Art mit Bewertungen. Ohne genug Bewertungen kein Post.

Direktnachrichten kommen nur an, wenn die Person auf dem Server ist und DMs von Servermitgliedern zulässt; sonst
scheitert der Auftrag in der Outbox (Fehlerprotokoll der Jobs).

Nur **Link-Knöpfe**: Knöpfe mit Aktion (z. B. „Anmelden“ direkt in Discord) bräuchten einen Interactions-Endpunkt, den der
Bot ohne Gateway nicht hat. Kartenbilder (`{karte_bild}`) sind öffentlich abrufbar, damit Discord sie laden kann.

## Regeln und Grenzen

- Der Bot fasst nur **verknüpfte und bestätigte** Konten an und nur Rollen, die in der Zuordnung stehen (oder die er
  früher gesetzt hat). Alle anderen Rollen bleiben, wie sie sind.
- Entlassene verlieren alle verwalteten Rollen. Steht die Mitglieder-Rolle (Freischaltung) in der Zuordnung, verlieren
  sie damit auch den Portalzugang.
- Höchstens 60 Rollenänderungen je Minute, der Rest folgt im nächsten Takt.
- Hauptschalter aus: kein Abgleich, keine Posts, keine DMs. Der Login mit Discord bleibt davon unberührt.
- Panel vor Umgebung: Leere Felder im Panel nehmen die Werte aus `NUXT_DISCORD_*`. Ohne gespeicherte Einstellung ist der
  Hauptschalter an und alle neuen Funktionen sind aus; die DMs der Gesprächstermine laufen also weiter wie bisher.
- Wird eine Mission im Portal gelöscht, bleibt ihr Channel auf Discord stehen (von Hand löschen).
- Gelöschte Missions-Channels lassen sich nicht wiederherstellen; was dort geschrieben wurde, ist weg.

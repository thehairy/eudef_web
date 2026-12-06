# Discord-Sync (06.8 Discord)

Der Bot läuft ohne Dauerverbindung (kein Gateway) über die Discord-REST-API im Minutentakt der Hintergrund-Jobs.
Das klappt auf dem netcup Webhosting genauso wie auf dem Root-Server. Verzögerung: bis etwa eine Minute.

## Was er tut

| Funktion | Auslöser | Ziel |
|---|---|---|
| Rollen abgleichen | Job `discord:roles`, jede Minute | Rollen laut Zuordnung (Rang, Laufbahn, Dienstposten, OE, alle Mitglieder) |
| Missions-Channel | Job `discord:missions`: Mission ist veröffentlicht | neuer Text-Channel in der Missions-Kategorie, erste Nachricht mit Zeiten und Link |
| Anmeldung offen | `signupOpensAt` erreicht (oder sofort) | Missions-Channel |
| 1st / 2nd UP | Zeitpunkt des UPs erreicht (älter als 2 h: wird nur vermerkt) | Missions-Channel |
| Server offen | Knopf auf der Missionsseite (Zeus, Missionsbauer, „Alle Missionen verwalten“), höchstens alle 5 Minuten | Missions-Channel |
| Abschluss | AAR geschrieben, Mission abgesagt oder 24 h nach Ende | mit Archiv-Channel (z. B. #events): dort eine Zusammenfassung wie die erste Nachricht plus Status; danach wird der Missions-Channel **gelöscht** (auch ohne Archiv-Channel) |
| Abschlussstatistik | mit dem veröffentlichten AAR (nur mit Archiv-Channel) | im selben Post wie die Zusammenfassung: Ergebnis, Dauer, Anwesende mit Rolle und gutgeschriebenen Stunden (anteilig markiert), Stunden gesamt, Fehlen, Zeus, AAR-Zusammenfassung. Kommt der AAR erst nach den 24 h, wird die Statistik als eigener Post nachgereicht (bis 7 Tage nach Veröffentlichung) |
| Changelog | Knopf „Auf Discord posten“ in 07 Changelog | Changelog-Channel |
| Personalankündigung | Beförderung und Degradierung (sofort, ausgesprochene Vormerkung, freigegebener AAR-Vorschlag, Sanktion mit Degradierung und deren Rücknahme); ohne Begründung; nicht beim Import | ein gesammelter Post je Minute; die betroffene Person wird per @-Erwähnung gepingt (abschaltbar, nur bestätigt verknüpfte Konten) |

Pings sind aus. Je Ankündigungsart lässt sich optional eine Rolle zum Pingen einstellen.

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
4. **Adminpanel › 06.8 Discord** (nur Superuser): Server-ID, Bot-Token eintragen, speichern, „Verbindung testen“.
   Danach stehen Rollen und Channels als Auswahl bereit. Funktionen einschalten, Channels wählen, speichern.
5. **Rollen-Zuordnung** anlegen, mit „Vorschau Abgleich“ prüfen, dann „Rollen abgleichen“ einschalten.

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

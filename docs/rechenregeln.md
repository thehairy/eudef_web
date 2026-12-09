# Rechenregeln in Versionen

Stundenberechnung und Beförderungsvoraussetzungen gibt es in Versionen. Eine Änderung an der Rechnung geht nicht
sofort live, sondern läuft erst im Schatten mit, wird dann umgeschaltet und zuletzt aufgelöst. Gesteuert wird das im
Entwicklerportal unter **09 Rechenregeln** (nur Superuser).

| Schritt | Was passiert | Wo |
| --- | --- | --- |
| Schatten | Die neue Version ist deployt, zählt aber nicht. Die Seite zeigt je Person alt und neu und die Folgen eines Umschaltens. | Code + Deploy |
| Umschalten | Ab sofort zählt die neue Version für alle, die alte rechnet als Rückfall mit. Zurück geht jederzeit. | 09 Rechenregeln |
| Auflösen | Zählt die neue Version seit 14 Tagen ohne Zurückschalten, zeigt die Seite „Auflösen“. Dann die alte Version im Code entfernen. | Code + Deploy |

Umschalten ändert keine gespeicherten Daten: Stunden und Beförderungsstand werden bei jedem Aufruf aus den Rohdaten
berechnet. **Einmalige Folgen bleiben aber bestehen**, auch nach dem Zurückschalten: Freigaben aus dem
Ausbildungscenter (Minutentakt), Meldungen ans LMS und Beförderungen, die jemand auf Basis der neuen Zahlen
ausgesprochen hat. Der Dialog vor dem Umschalten listet die Freigaben, LMS-Meldungen und geänderten Beförderungsstände.

## Was eine Version rechnet

Code: `packages/domain/src/calc-rules/`. Jede Version ist ein Satz reiner Funktionen.

**Stundenberechnung** (`HoursRule`, Version 1 = `HOURS_V1`)

| Funktion | Bedeutung in Version 1 |
| --- | --- |
| `participationCredit(raw)` | Gutschrift einer Teilnahme ohne Zeitstaffel: der beim AAR gespeicherte Wert. `raw` enthält auch Dauer, Faktor, Abbruchregel, Kommen/Gehen, damit eine neue Version neu rechnen kann. |
| `feedbackCredit`, `scaledCredit` | Zeitstaffel nach Feedback (AAR Schritt 2) |
| `distribute` | Weitergabe je Faktor aus 06.2, nicht verkettet. Gilt auch für +KI und die erwarteten Stunden je Slot. |
| `account(input, distribute)` | Stundenkonto je Bereich (Einsatz-, Ausbildungs-, zurückgehaltene Zeit) |
| `totals(input, account)` | Summen im Stundennachweis |

**Beförderungsvoraussetzungen** (`PromotionRule`, Version 1 = `PROMOTION_V1`)

| Funktion | Bedeutung in Version 1 |
| --- | --- |
| `missionStats` | Ø Missionsdauer (Hauptevents und gewertete Offduties) |
| `rankDays` | Mindest- und Regulärzeit eines Rangs |
| `step` | +KI: KI-Anteil der Teilnahmen nach dem Stichtag, ohne zurückgehaltene |
| `info` | Voraussetzungen und Status der nächsten Beförderung |
| `careerReadiness` | Laufbahnen, deren Wechselregeln erfüllt sind |

Der Server holt die Funktionen immer über `activeCalcRules(db)` (bzw. einen übergebenen `calc`) und nimmt nichts davon
direkt aus der Domain. Nicht versioniert: was beim Schreiben gespeichert wird (Ausbildungsbuchungen samt
Ausbilder-Faktor, der beim Abgeben festgeschriebene Staffel-Prozentsatz) und reine Statistiken (Jahresrückblick,
Discord-Statistik, Dashboard-Zahlen).

## Neue Version anlegen

1. Neben der alten eine Datei anlegen, z. B. `calc-rules/hours-v2.ts`, und nur das überschreiben, was sich ändert:

   ```ts
   import { HOURS_V1, type HoursRule } from './hours.ts'

   /** Version 2: Weitergabe verkettet (Beispiel) */
   export const HOURS_V2: HoursRule = {
     ...HOURS_V1,
     distribute: (areas, areaId, hours) => { /* … */ },
   }
   ```

   Funktionen bekommen die anderen Funktionen ihrer Version übergeben (`account` die `distribute`, `info` die
   `rankDays`, `step` die `distribute` der Stundenberechnung). Eine neue Weitergabe wirkt daher ohne weitere Änderung im
   Konto und bei +KI.
2. In `calc-rules/index.ts` unter `CALC_RULES.<regel>.versions` **hinten** anhängen, mit Titel, Beschreibung (was anders
   ist) und PR-Nummer. `stable` **nicht** ändern, sonst zählt die neue Version sofort nach dem Deploy.
3. Unit-Test in `packages/domain/test/calc-rules.test.ts`: alte und neue Version mit denselben Eingaben.
4. Deployen. Die Seite zeigt die neue Version im Schatten. Mit „Alle“ und „Abweichungen“ prüfen, ob die Zahlen
   stimmen; erst dann umschalten.

Fehlt der neuen Rechnung eine Funktion (etwas, das heute noch nicht über die Version läuft), zuerst die Funktion in
`HoursRule` bzw. `PromotionRule` ergänzen, in Version 1 mit der bisherigen Rechnung, und die Stelle im Server über
`calc` laufen lassen. Dieser Umbau ändert nichts und kann vorab gemergt werden.

## Auflösen

Wenn die Seite „Auflösen“ zeigt (neueste Version zählt seit 14 Tagen ohne Zurückschalten):

1. Die alte Version aus `versions` entfernen und `stable` auf die neue setzen.
2. Ihre Datei löschen, wenn nichts anderes sie nutzt (Version 1 bleibt meist als Grundlage, auf die spätere Versionen
   mit `...HOURS_V1` aufbauen; dann nur aus `versions` nehmen).
3. Tests anpassen, deployen. Der gespeicherte Stand verweist danach auf die neue Version; steht dort noch eine Version,
   die es nicht mehr gibt, zählt `stable` und die Seite zeigt einen Hinweis.

## Browser-Tests

Mit `EUDEF_CALC_PROBE=1` (in `playwright.config.ts` gesetzt) hat die Stundenberechnung eine Version `probe`, die genau
wie Version 1 rechnet. So prüfen die Tests Schatten, Vorschau und Umschalten, ohne die Stunden parallel laufender Tests
zu ändern. Im Betrieb nicht setzen.

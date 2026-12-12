import { v as vue_exports, u as useSeoMeta, s as server_renderer_exports, f as ssrRenderList, r as renderList } from '../virtual/entry.mjs';
import { u as useLegal, L as LegalPage_default, a as LegalValue_default } from './LegalValue-btwHbuLQ.mjs';
import 'node:http';
import 'node:https';
import 'node:zlib';
import 'node:stream';
import 'node:buffer';
import 'node:util';
import 'node:url';
import 'node:net';
import 'node:fs';
import 'node:path';
import '../routes/renderer.mjs';
import '../nitro/nitro.mjs';
import 'unhead/server';
import '../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'drizzle-orm';
import 'node:events';
import 'node:crypto';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import 'node:fs/promises';
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:dgram';
import '@iconify/utils';
import 'consola';
import 'vue-bundle-renderer/runtime';
import 'nostics';
import 'devalue';
import 'tailwind-variants';
import 'tailwind-merge';
import 'node:module';
import './_plugin-vue_export-helper-DjkACiAr.mjs';
import './SiteHeader-Dl256MN7.mjs';
import './nuxt-link-ssr-render-Bman5bA9.mjs';
import './_virtual_public-BZJ5mG-b.mjs';
import './SiteFooter-Bt-0SPjN.mjs';

// app/pages/datenschutz.vue?vue&type=script&setup=true&lang.ts
var RETENTION_AFTER_LEAVE = "12 Monate nach deinem Austritt löschen wir dein Konto und deine Akte. In Besetzungen, AARs und Freitexten steht danach „Ehemaliges Mitglied“ statt deines Callsigns.";
/** Tage, nach denen IP-Adressen im Anmelde-Protokoll gelöscht werden (DS-02) */
var LOGIN_IP_DAYS = 90;
/** Tage, die Datenbank-Backups aufbewahrt werden (Standard BACKUP_KEEP_DAYS in ops/backup.sh) */
var BACKUP_DAYS = 14;
/** Tage, nach denen Terminanfragen von Anwärtern gelöscht werden (server/lib/interviews.ts INTERVIEW_RETENTION_DAYS) */
var INTERVIEW_RETENTION_DAYS = 90;
var datenschutz_vue_vue_type_script_setup_true_lang_default = /*@__PURE__*/ (0, vue_exports.defineComponent)({
	__name: "datenschutz",
	__ssrInlineRender: true,
	setup(__props) {
		useSeoMeta({
			title: "Datenschutz · EUDEF",
			description: "Datenschutzerklärung der EUDEF – European Defence Force: welche Daten Portal und Login verarbeiten und wie lange.",
			robots: "noindex, follow"
		});
		const { info, complete } = useLegal();
		/** Aufbewahrung nach dem Austritt (Entscheidung 05.12.2026, umgesetzt mit DS-12) */
		const cookies = [
			{
				name: "eudef_session",
				purpose: "Hält dich im Portal angemeldet. Enthält nur eine zufällige Kennung.",
				duration: "Bis zum Schließen des Browsers, mit „Angemeldet bleiben“ 30 Tage ab der letzten Nutzung"
			},
			{
				name: "eudef_oauth",
				purpose: "Schützt die Anmeldung über Discord vor gefälschten Rücksprüngen.",
				duration: "Höchstens 10 Minuten, wird nach der Anmeldung gelöscht"
			},
			{
				name: "eudef_steam",
				purpose: "Schützt die Verknüpfung mit Steam vor gefälschten Rücksprüngen.",
				duration: "Höchstens 10 Minuten, wird nach der Rückkehr von Steam gelöscht"
			}
		];
		return (_ctx, _push, _parent, _attrs) => {
			_push((0, server_renderer_exports.ssrRenderComponent)(LegalPage_default, (0, vue_exports.mergeProps)({
				eyebrow: "RECHTLICHES",
				title: "Datenschutz"
			}, _attrs), {
				default: (0, vue_exports.withCtx)((_, _push, _parent, _scopeId) => {
					if (_push) {
						if (!(0, vue_exports.unref)(complete) || false) _push(`<p class="rounded-md border border-warn bg-warn-soft p-4 text-warn-text" data-testid="legal-draft"${_scopeId}> Entwurf: Die Angaben in eckigen Klammern fehlen noch und müssen vor dem Go-live ergänzt werden. </p>`);
						else _push(`<!---->`);
						_push(`<p${_scopeId}> Hier steht, welche personenbezogenen Daten diese Website verarbeitet, wozu und wie lange. Kurz gesagt: Es gibt kein Tracking und keine Werbung. Schriften, Symbole, Bilder und das Video auf der Startseite liefern wir selbst aus. Inhalte von Drittanbietern lädt nur die Live-Lagekarte im Briefing, und erst, wenn du sie ausdrücklich öffnest (Abschnitt 7). </p><h2${_scopeId}>1. Verantwortlich</h2><p${_scopeId}>`);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).name,
							placeholder: "Name"
						}, null, _parent, _scopeId));
						_push(`<br${_scopeId}>`);
						if ((0, vue_exports.unref)(info).representative) _push(`<!--[--> vertreten durch ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).representative)}<br${_scopeId}><!--]-->`);
						else _push(`<!---->`);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).street,
							placeholder: "Straße und Hausnummer"
						}, null, _parent, _scopeId));
						_push(`, `);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).city,
							placeholder: "PLZ und Ort"
						}, null, _parent, _scopeId));
						_push(`<br${_scopeId}> E-Mail: `);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).email,
							placeholder: "E-Mail-Adresse"
						}, null, _parent, _scopeId));
						_push(`</p><p${_scopeId}> Einen Datenschutzbeauftragten haben wir nicht bestellt, weil wir dazu nicht verpflichtet sind (§ 38 BDSG). Fragen zum Datenschutz richtest du an die oben genannte Adresse. </p><h2${_scopeId}>2. Hosting</h2><p${_scopeId}> Die Website läuft auf einem Server der netcup GmbH, Emmy-Noether-Straße 10, 76131 Karlsruhe, in einem Rechenzentrum in `);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).hostingLocation,
							placeholder: "Standort"
						}, null, _parent, _scopeId));
						_push(`. netcup verarbeitet die Daten nur in unserem Auftrag; mit netcup besteht ein Vertrag zur Auftragsverarbeitung nach Art. 28 DSGVO. </p><h2${_scopeId}>3. Aufruf der Website</h2><p${_scopeId}> Bei jedem Aufruf verarbeitet der Server technisch notwendige Daten: IP-Adresse, Zeitpunkt, aufgerufene Adresse, Statuscode, übertragene Datenmenge und die Browser-Kennung. Das ist nötig, um die Seite auszuliefern und Angriffe zu erkennen und abzuwehren. Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren Betrieb (Art. 6 Abs. 1 lit. f DSGVO). Server-Logs mit IP-Adressen werden nach ${(0, server_renderer_exports.ssrInterpolate)((0, vue_exports.unref)(info).serverLogDays)} Tagen gelöscht. </p><p${_scopeId}> Auf der Startseite zeigen wir bei den nächsten Einsätzen das Callsign von Hauptzeus und Missionsbauer. Wir möchten damit zeigen, wie unser Spielbetrieb aussieht (Art. 6 Abs. 1 lit. f DSGVO). Wenn du dort nicht genannt werden willst, sag uns Bescheid. </p><h2${_scopeId}>4. Anmeldung mit Discord</h2><p${_scopeId}> Das Einsatzportal nutzt ausschließlich die Anmeldung über Discord. Wenn du auf „Mit Discord anmelden“ klickst, wirst du zu Discord weitergeleitet. Dort gilt die Datenschutzerklärung von Discord; für Nutzer im EWR ist das die Discord Netherlands BV, Schiphol Boulevard 195, 1118 BG Schiphol, Niederlande. Discord verarbeitet Daten auch in den USA und ist dafür nach dem EU-U.S. Data Privacy Framework zertifiziert. </p><p${_scopeId}> Wir fragen bei Discord nur zwei Berechtigungen an: deine Discord-ID mit Benutzer- und Anzeigename („identify“) und deine Mitgliedschaft samt Rollen auf dem EUDEF-Server („guilds.members.read“). Gespeichert werden Discord-ID, Benutzername, Anzeigename, ob du auf dem Server bist und ob du die Mitglieder-Rolle hast, sowie der Zeitpunkt dieser Prüfung. Keine Nachrichten, keine Kontakte, keine E-Mail-Adresse, kein Passwort. Den Zugangsschlüssel von Discord nutzen wir nur während der Anmeldung und speichern ihn nicht. Rechtsgrundlage ist die Nutzung des Portals, die du mit der Anmeldung anfragst (Art. 6 Abs. 1 lit. b DSGVO). </p><h2${_scopeId}>5. Cookies</h2><p${_scopeId}> Wir setzen nur Cookies, die für die Anmeldung technisch unbedingt nötig sind (§ 25 Abs. 2 Nr. 2 TDDDG). Dafür brauchen wir keine Einwilligung, deshalb gibt es auch kein Cookie-Banner. </p><ul${_scopeId}><!--[-->`);
						ssrRenderList(cookies, (c) => {
							_push(`<li${_scopeId}><code${_scopeId}>${(0, server_renderer_exports.ssrInterpolate)(c.name)}</code>: ${(0, server_renderer_exports.ssrInterpolate)(c.purpose)} Laufzeit: ${(0, server_renderer_exports.ssrInterpolate)(c.duration)}. </li>`);
						});
						_push(`<!--]--></ul><h2${_scopeId}>6. Sitzungen und Anmelde-Protokoll</h2><p${_scopeId}> Zu jeder Sitzung und jeder Anmeldung speichern wir Zeitpunkt, Gerät (Browser und Betriebssystem) und IP-Adresse. Das dient nur der Sicherheit deines Kontos: Du siehst deine letzten Anmeldungen auf deiner Kontoseite und kannst dich dort auf allen anderen Geräten abmelden. Rechtsgrundlage ist unser berechtigtes Interesse am Schutz der Konten (Art. 6 Abs. 1 lit. f DSGVO). IP-Adressen werden nach ${(0, server_renderer_exports.ssrInterpolate)(LOGIN_IP_DAYS)} Tagen gelöscht, abgelaufene Sitzungen ebenfalls. </p><p${_scopeId}> Für den Online-Status im Portal (grün online, gelb abwesend, grau offline) meldet sich ein geöffnetes Portal-Fenster einmal je Minute. Für den Status selbst zählen nur zwei Zeitpunkte: wann das Fenster zuletzt offen war und wann zuletzt Maus, Tastatur oder Touch benutzt wurden. Den Status sehen nur angemeldete Mitglieder. Die Zeitpunkte werden bei jeder Meldung überschrieben und mit deiner Akte gelöscht. </p><p${_scopeId}> Damit wir Fehler finden und Updates zu einem ruhigen Zeitpunkt einspielen können, schickt das Fenster dabei außerdem mit: welche Portal-Seite und welcher Reiter offen ist (nur der Name der Seite, bei Personalakten anderer ohne die Person), ob gerade in ein Eingabefeld getippt wird (nur ja/nein), Gerätetyp, Browser- und Betriebssystem-Familie, Fenstergröße, ob das Portal als App installiert ist, mit welchem Stand des Portals das Fenster läuft und wie viele Abstürze es gemeldet hat. Keine IP-Adresse, keine Eingaben, keine Klicks. Das sehen nur die Administratoren mit Superuser-Zugang im Entwicklerportal; Aufrufe dieser Ansicht werden protokolliert. Seitenwechsel der letzten 30 Minuten bleiben als Spur erhalten und werden danach gelöscht, ebenso Fenster, die seit 30 Minuten nicht mehr offen sind. Zusätzlich zählen wir je Viertelstunde, wie viele Mitglieder im Portal waren, ohne Namen, und löschen diese Zahlen nach 30 Tagen. Rechtsgrundlage ist unser berechtigtes Interesse an einem funktionierenden Portal (Art. 6 Abs. 1 lit. f DSGVO). </p><h2${_scopeId}>7. Daten im Einsatzportal</h2><p${_scopeId}> Als Mitglied entstehen im Portal Daten zu deiner Mitgliedschaft: Callsign, Personalakte (Rang, Laufbahn, Dienstposten, Eintritt), Anmeldungen und Besetzungen bei Einsätzen, Einsatz- und Ausbildungszeiten, Slotfreigaben, Feedback und AARs, Beförderungen, Sanktionen, Abmeldungen und Urlaub. Ein Teil davon stammt aus unserer bisherigen Mitgliederverwaltung und wurde beim Start des Portals übernommen. Wir verarbeiten diese Daten, um den Spielbetrieb zu organisieren (Art. 6 Abs. 1 lit. b DSGVO). </p><p${_scopeId}> Bist du noch nicht freigeschaltet, kannst du Wunschtermine für das Kennenlernen und den Techcheck anfragen. Dafür speichern wir deine Discord-ID, deinen Anzeigenamen, die gewählten Termine und deinen Hinweis. Sehen können das nur Mitglieder, die Anwärter aufnehmen dürfen. Über Bestätigung oder Absage informieren wir dich zusätzlich per Discord-Direktnachricht. Die Anfrage löschen wir ${(0, server_renderer_exports.ssrInterpolate)(INTERVIEW_RETENTION_DAYS)} Tage nach dem Termin bzw. der letzten Änderung (Art. 6 Abs. 1 lit. b DSGVO). </p><p${_scopeId}> Push-Benachrichtigungen sind freiwillig und gelten je Gerät: Nur wenn du sie auf deiner Kontoseite einschaltest und dein Browser bzw. Gerät zustimmt, speichern wir die Adresse, die dein Browser dafür bei seinem Push-Dienst angelegt hat, zwei Schlüssel zum Verschlüsseln und die Gerätebezeichnung (Browser und Betriebssystem). Über diese Adresse schicken wir dir die Benachrichtigungen aus dem Portal. Den Push-Dienst wählt nicht das Portal, sondern dein Browser: bei Chrome und Android Google, bei Safari und iPhone Apple, bei Firefox Mozilla. Diese Anbieter können ihren Sitz außerhalb der EU haben. Die Inhalte sind Ende-zu-Ende verschlüsselt, der Push-Dienst sieht nur, dass und wann eine Nachricht an dein Gerät geht. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst Push dort jederzeit wieder ausschalten; das Abo wird dann gelöscht, ebenso wenn der Push-Dienst es für abgelaufen erklärt, und spätestens mit deiner Akte. </p><p${_scopeId}> Dein Steam-Konto kannst du freiwillig auf deiner Kontoseite verknüpfen. Mit „Mit Steam verknüpfen“ leitet dich das Portal zur Anmeldung bei Steam (steamcommunity.com) weiter; dort gilt die Datenschutzerklärung von Valve, Valve sitzt in den USA. Steam teilt dem Portal nur deine SteamID64 mit, wir speichern sie mit dem Zeitpunkt der Verknüpfung, kein Passwort und keine Daten aus deinem Steam-Profil. Die SteamID64 schreibt das Portal zusammen mit deinem Rangkürzel und der Rangstufe in die Datenbank unseres Arma-3-Servers, damit das Arsenal im Spiel die Ausrüstung deines Rangs freigibt; später kommen dort im Shop gekaufte Gegenstände hinzu. Rechtsgrundlage ist die Organisation des Spielbetriebs (Art. 6 Abs. 1 lit. b DSGVO). Löst du die Verknüpfung, löschen wir die SteamID64 im Portal und setzen Rang und Rangstufe in der Arma-3-Datenbank zurück; mit deiner Akte löschen wir auch deine Zeilen dort. </p><p${_scopeId}> Lagekarten im Briefing zeichnen die Zeus im Dienst PLANOPS (maps.plan-ops.fr). Das Vorschaubild holt das Portal selbst und liefert es aus; beim Ansehen hast du dabei keinen Kontakt zu PLANOPS. Erst wenn du „Live-Karte öffnen“ wählst und „Karte laden“ bestätigst, lädt dein Browser die Karte direkt von maps.plan-ops.fr. Dabei erhält PLANOPS deine IP-Adresse und Browserdaten und kann eigene Cookies setzen; dort gilt die Datenschutzerklärung von PLANOPS. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG). Wählst du „Für dieses Gerät merken“, legt das Portal nur diese Wahl im Speicher deines Browsers ab; „Zustimmung zurücknehmen“ unter der Karte löscht sie wieder. </p><p${_scopeId}> In der Einsatz-Galerie können Teilnehmer eines Einsatzes Screenshots hochladen, andere Teilnehmer darauf markieren, einmal pro Woche für ein Bild stimmen und Bilder melden. Dein Browser verkleinert jedes Bild vor dem Hochladen; dabei fallen eingebettete Kamera- und Ortsdaten (EXIF) weg. Gespeichert werden das Bild, Titel, Phase, wer es hochgeladen hat, wer markiert ist, die Stimmen und Meldungen. Die Bilder sehen nur angemeldete Mitglieder. Das Bild der Woche erscheint auf der öffentlichen Startseite nur, wenn die Einheit das im Adminpanel einschaltet, und dann wahlweise ohne oder mit dem Rufnamen des Uploaders. Markierungen kannst du jederzeit selbst entfernen, eigene Bilder jederzeit löschen. Moderatoren können Bilder mit Grund löschen; sie liegen dann standardmäßig 7 Tage im Papierkorb und werden danach endgültig gelöscht. Rechtsgrundlage ist unser berechtigtes Interesse an einem gemeinsamen Erinnerungsalbum der Einheit (Art. 6 Abs. 1 lit. f DSGVO). Wird dein Konto gelöscht, löschen wir deine Uploads mit, außer du willigst im Löschantrag ausdrücklich ein, sie der Einheit anonym zu überlassen; Markierungen, Stimmen und Meldungen fallen in jedem Fall weg. </p><p${_scopeId}> Über „Feedback“ im Seitenkopf reichst du Wünsche, Fehler und Feedback zum Portal ein. Gespeichert werden Titel, Beschreibung, angehängte Dateien, auf Wunsch die Seite, von der du kamst, und bei Fehlern zusätzlich Browser, Betriebssystem, Fenster- und Bildschirmgröße, Pixelverhältnis, Touch, Sprache und die Einstellung hell/dunkel, damit wir den Fehler nachstellen können. Sehen können das nur du und die Superuser. Rechtsgrundlage ist unser berechtigtes Interesse an einem funktionierenden Portal (Art. 6 Abs. 1 lit. f DSGVO). Wird dein Konto gelöscht, bleiben die Tickets ohne deinen Namen erhalten. </p><p${_scopeId}> Sichtbar sind die Daten nur für angemeldete Mitglieder, vieles davon nur für Mitglieder mit dem passenden Recht. Wir geben sie nicht an Dritte weiter. Außer netcup als Hoster (Abschnitt 2) und, wenn du Push einschaltest, dem Push-Dienst deines Browsers gibt es keine Empfänger; PLANOPS erhält Daten nur direkt von deinem Browser, wenn du die Live-Karte lädst, Steam nur, wenn du dein Steam-Konto verknüpfst. Wir selbst übermitteln sonst keine Daten in Länder außerhalb der EU. </p><h2${_scopeId}>8. Speicherdauer</h2><p${_scopeId}> Wir speichern die Daten zu deiner Mitgliedschaft, solange du Mitglied bist. `);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: RETENTION_AFTER_LEAVE,
							placeholder: "Frist und Vorgehen nach dem Austritt"
						}, null, _parent, _scopeId));
						_push(` Auf deinen Wunsch löschen wir beides schon früher, innerhalb eines Monats; dann steht dort „Gelöschtes Mitglied“. Für IP-Adressen gelten die kürzeren Fristen aus den Abschnitten 3 und 6. Sicherungskopien der Datenbank bewahren wir ${(0, server_renderer_exports.ssrInterpolate)(BACKUP_DAYS)} Tage auf; gelöschte Daten verschwinden spätestens dann auch daraus. </p><h2${_scopeId}>9. Deine Rechte</h2><p${_scopeId}> Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20). Als Mitglied lädst du alle Daten zu dir auf deiner Kontoseite unter „Meine Daten“ herunter und beauftragst dort auch die Löschung. Ansonsten wende dich an die Kompanieführung auf unserem Discord oder an `);
						_push((0, server_renderer_exports.ssrRenderComponent)(LegalValue_default, {
							value: (0, vue_exports.unref)(info).email,
							placeholder: "E-Mail-Adresse"
						}, null, _parent, _scopeId));
						_push(`. </p><p class="rounded-md border border-line bg-surface-200 p-4"${_scopeId}><strong${_scopeId}>Widerspruchsrecht (Art. 21 DSGVO):</strong> Soweit wir Daten auf Grundlage unseres berechtigten Interesses verarbeiten (Art. 6 Abs. 1 lit. f DSGVO), kannst du aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit widersprechen. Wir verarbeiten die Daten dann nicht mehr, es sei denn, wir können zwingende schutzwürdige Gründe nachweisen oder die Verarbeitung dient der Geltendmachung, Ausübung oder Verteidigung von Rechtsansprüchen. </p><p${_scopeId}> Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO), etwa bei der Behörde deines Wohnorts oder der für unseren Sitz zuständigen Behörde. </p><h2${_scopeId}>10. Sonstiges</h2><p${_scopeId}> Du bist weder gesetzlich noch vertraglich verpflichtet, uns Daten zu geben. Ohne die Anmeldung mit Discord kannst du das Portal aber nicht nutzen. Eine automatisierte Entscheidung mit rechtlicher Wirkung (Art. 22 DSGVO) findet nicht statt. </p><p class="text-ink-dim"${_scopeId}> Stand: Dezember 2026 </p>`);
					} else return [
						!(0, vue_exports.unref)(complete) || false ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)("p", {
							key: 0,
							class: "rounded-md border border-warn bg-warn-soft p-4 text-warn-text",
							"data-testid": "legal-draft"
						}, " Entwurf: Die Angaben in eckigen Klammern fehlen noch und müssen vor dem Go-live ergänzt werden. ")) : (0, vue_exports.createCommentVNode)("", true),
						(0, vue_exports.createVNode)("p", null, " Hier steht, welche personenbezogenen Daten diese Website verarbeitet, wozu und wie lange. Kurz gesagt: Es gibt kein Tracking und keine Werbung. Schriften, Symbole, Bilder und das Video auf der Startseite liefern wir selbst aus. Inhalte von Drittanbietern lädt nur die Live-Lagekarte im Briefing, und erst, wenn du sie ausdrücklich öffnest (Abschnitt 7). "),
						(0, vue_exports.createVNode)("h2", null, "1. Verantwortlich"),
						(0, vue_exports.createVNode)("p", null, [
							(0, vue_exports.createVNode)(LegalValue_default, {
								value: (0, vue_exports.unref)(info).name,
								placeholder: "Name"
							}, null, 8, ["value"]),
							(0, vue_exports.createVNode)("br"),
							(0, vue_exports.unref)(info).representative ? ((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, { key: 0 }, [(0, vue_exports.createTextVNode)(" vertreten durch " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).representative), 1), (0, vue_exports.createVNode)("br")], 64)) : (0, vue_exports.createCommentVNode)("", true),
							(0, vue_exports.createVNode)(LegalValue_default, {
								value: (0, vue_exports.unref)(info).street,
								placeholder: "Straße und Hausnummer"
							}, null, 8, ["value"]),
							(0, vue_exports.createTextVNode)(", "),
							(0, vue_exports.createVNode)(LegalValue_default, {
								value: (0, vue_exports.unref)(info).city,
								placeholder: "PLZ und Ort"
							}, null, 8, ["value"]),
							(0, vue_exports.createVNode)("br"),
							(0, vue_exports.createTextVNode)(" E-Mail: "),
							(0, vue_exports.createVNode)(LegalValue_default, {
								value: (0, vue_exports.unref)(info).email,
								placeholder: "E-Mail-Adresse"
							}, null, 8, ["value"])
						]),
						(0, vue_exports.createVNode)("p", null, " Einen Datenschutzbeauftragten haben wir nicht bestellt, weil wir dazu nicht verpflichtet sind (§ 38 BDSG). Fragen zum Datenschutz richtest du an die oben genannte Adresse. "),
						(0, vue_exports.createVNode)("h2", null, "2. Hosting"),
						(0, vue_exports.createVNode)("p", null, [
							(0, vue_exports.createTextVNode)(" Die Website läuft auf einem Server der netcup GmbH, Emmy-Noether-Straße 10, 76131 Karlsruhe, in einem Rechenzentrum in "),
							(0, vue_exports.createVNode)(LegalValue_default, {
								value: (0, vue_exports.unref)(info).hostingLocation,
								placeholder: "Standort"
							}, null, 8, ["value"]),
							(0, vue_exports.createTextVNode)(". netcup verarbeitet die Daten nur in unserem Auftrag; mit netcup besteht ein Vertrag zur Auftragsverarbeitung nach Art. 28 DSGVO. ")
						]),
						(0, vue_exports.createVNode)("h2", null, "3. Aufruf der Website"),
						(0, vue_exports.createVNode)("p", null, " Bei jedem Aufruf verarbeitet der Server technisch notwendige Daten: IP-Adresse, Zeitpunkt, aufgerufene Adresse, Statuscode, übertragene Datenmenge und die Browser-Kennung. Das ist nötig, um die Seite auszuliefern und Angriffe zu erkennen und abzuwehren. Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren Betrieb (Art. 6 Abs. 1 lit. f DSGVO). Server-Logs mit IP-Adressen werden nach " + (0, vue_exports.toDisplayString)((0, vue_exports.unref)(info).serverLogDays) + " Tagen gelöscht. ", 1),
						(0, vue_exports.createVNode)("p", null, " Auf der Startseite zeigen wir bei den nächsten Einsätzen das Callsign von Hauptzeus und Missionsbauer. Wir möchten damit zeigen, wie unser Spielbetrieb aussieht (Art. 6 Abs. 1 lit. f DSGVO). Wenn du dort nicht genannt werden willst, sag uns Bescheid. "),
						(0, vue_exports.createVNode)("h2", null, "4. Anmeldung mit Discord"),
						(0, vue_exports.createVNode)("p", null, " Das Einsatzportal nutzt ausschließlich die Anmeldung über Discord. Wenn du auf „Mit Discord anmelden“ klickst, wirst du zu Discord weitergeleitet. Dort gilt die Datenschutzerklärung von Discord; für Nutzer im EWR ist das die Discord Netherlands BV, Schiphol Boulevard 195, 1118 BG Schiphol, Niederlande. Discord verarbeitet Daten auch in den USA und ist dafür nach dem EU-U.S. Data Privacy Framework zertifiziert. "),
						(0, vue_exports.createVNode)("p", null, " Wir fragen bei Discord nur zwei Berechtigungen an: deine Discord-ID mit Benutzer- und Anzeigename („identify“) und deine Mitgliedschaft samt Rollen auf dem EUDEF-Server („guilds.members.read“). Gespeichert werden Discord-ID, Benutzername, Anzeigename, ob du auf dem Server bist und ob du die Mitglieder-Rolle hast, sowie der Zeitpunkt dieser Prüfung. Keine Nachrichten, keine Kontakte, keine E-Mail-Adresse, kein Passwort. Den Zugangsschlüssel von Discord nutzen wir nur während der Anmeldung und speichern ihn nicht. Rechtsgrundlage ist die Nutzung des Portals, die du mit der Anmeldung anfragst (Art. 6 Abs. 1 lit. b DSGVO). "),
						(0, vue_exports.createVNode)("h2", null, "5. Cookies"),
						(0, vue_exports.createVNode)("p", null, " Wir setzen nur Cookies, die für die Anmeldung technisch unbedingt nötig sind (§ 25 Abs. 2 Nr. 2 TDDDG). Dafür brauchen wir keine Einwilligung, deshalb gibt es auch kein Cookie-Banner. "),
						(0, vue_exports.createVNode)("ul", null, [((0, vue_exports.openBlock)(), (0, vue_exports.createBlock)(vue_exports.Fragment, null, renderList(cookies, (c) => {
							return (0, vue_exports.createVNode)("li", { key: c.name }, [(0, vue_exports.createVNode)("code", null, (0, vue_exports.toDisplayString)(c.name), 1), (0, vue_exports.createTextVNode)(": " + (0, vue_exports.toDisplayString)(c.purpose) + " Laufzeit: " + (0, vue_exports.toDisplayString)(c.duration) + ". ", 1)]);
						}), 64))]),
						(0, vue_exports.createVNode)("h2", null, "6. Sitzungen und Anmelde-Protokoll"),
						(0, vue_exports.createVNode)("p", null, " Zu jeder Sitzung und jeder Anmeldung speichern wir Zeitpunkt, Gerät (Browser und Betriebssystem) und IP-Adresse. Das dient nur der Sicherheit deines Kontos: Du siehst deine letzten Anmeldungen auf deiner Kontoseite und kannst dich dort auf allen anderen Geräten abmelden. Rechtsgrundlage ist unser berechtigtes Interesse am Schutz der Konten (Art. 6 Abs. 1 lit. f DSGVO). IP-Adressen werden nach " + (0, vue_exports.toDisplayString)(LOGIN_IP_DAYS) + " Tagen gelöscht, abgelaufene Sitzungen ebenfalls. "),
						(0, vue_exports.createVNode)("p", null, " Für den Online-Status im Portal (grün online, gelb abwesend, grau offline) meldet sich ein geöffnetes Portal-Fenster einmal je Minute. Für den Status selbst zählen nur zwei Zeitpunkte: wann das Fenster zuletzt offen war und wann zuletzt Maus, Tastatur oder Touch benutzt wurden. Den Status sehen nur angemeldete Mitglieder. Die Zeitpunkte werden bei jeder Meldung überschrieben und mit deiner Akte gelöscht. "),
						(0, vue_exports.createVNode)("p", null, " Damit wir Fehler finden und Updates zu einem ruhigen Zeitpunkt einspielen können, schickt das Fenster dabei außerdem mit: welche Portal-Seite und welcher Reiter offen ist (nur der Name der Seite, bei Personalakten anderer ohne die Person), ob gerade in ein Eingabefeld getippt wird (nur ja/nein), Gerätetyp, Browser- und Betriebssystem-Familie, Fenstergröße, ob das Portal als App installiert ist, mit welchem Stand des Portals das Fenster läuft und wie viele Abstürze es gemeldet hat. Keine IP-Adresse, keine Eingaben, keine Klicks. Das sehen nur die Administratoren mit Superuser-Zugang im Entwicklerportal; Aufrufe dieser Ansicht werden protokolliert. Seitenwechsel der letzten 30 Minuten bleiben als Spur erhalten und werden danach gelöscht, ebenso Fenster, die seit 30 Minuten nicht mehr offen sind. Zusätzlich zählen wir je Viertelstunde, wie viele Mitglieder im Portal waren, ohne Namen, und löschen diese Zahlen nach 30 Tagen. Rechtsgrundlage ist unser berechtigtes Interesse an einem funktionierenden Portal (Art. 6 Abs. 1 lit. f DSGVO). "),
						(0, vue_exports.createVNode)("h2", null, "7. Daten im Einsatzportal"),
						(0, vue_exports.createVNode)("p", null, " Als Mitglied entstehen im Portal Daten zu deiner Mitgliedschaft: Callsign, Personalakte (Rang, Laufbahn, Dienstposten, Eintritt), Anmeldungen und Besetzungen bei Einsätzen, Einsatz- und Ausbildungszeiten, Slotfreigaben, Feedback und AARs, Beförderungen, Sanktionen, Abmeldungen und Urlaub. Ein Teil davon stammt aus unserer bisherigen Mitgliederverwaltung und wurde beim Start des Portals übernommen. Wir verarbeiten diese Daten, um den Spielbetrieb zu organisieren (Art. 6 Abs. 1 lit. b DSGVO). "),
						(0, vue_exports.createVNode)("p", null, " Bist du noch nicht freigeschaltet, kannst du Wunschtermine für das Kennenlernen und den Techcheck anfragen. Dafür speichern wir deine Discord-ID, deinen Anzeigenamen, die gewählten Termine und deinen Hinweis. Sehen können das nur Mitglieder, die Anwärter aufnehmen dürfen. Über Bestätigung oder Absage informieren wir dich zusätzlich per Discord-Direktnachricht. Die Anfrage löschen wir " + (0, vue_exports.toDisplayString)(INTERVIEW_RETENTION_DAYS) + " Tage nach dem Termin bzw. der letzten Änderung (Art. 6 Abs. 1 lit. b DSGVO). "),
						(0, vue_exports.createVNode)("p", null, " Push-Benachrichtigungen sind freiwillig und gelten je Gerät: Nur wenn du sie auf deiner Kontoseite einschaltest und dein Browser bzw. Gerät zustimmt, speichern wir die Adresse, die dein Browser dafür bei seinem Push-Dienst angelegt hat, zwei Schlüssel zum Verschlüsseln und die Gerätebezeichnung (Browser und Betriebssystem). Über diese Adresse schicken wir dir die Benachrichtigungen aus dem Portal. Den Push-Dienst wählt nicht das Portal, sondern dein Browser: bei Chrome und Android Google, bei Safari und iPhone Apple, bei Firefox Mozilla. Diese Anbieter können ihren Sitz außerhalb der EU haben. Die Inhalte sind Ende-zu-Ende verschlüsselt, der Push-Dienst sieht nur, dass und wann eine Nachricht an dein Gerät geht. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du kannst Push dort jederzeit wieder ausschalten; das Abo wird dann gelöscht, ebenso wenn der Push-Dienst es für abgelaufen erklärt, und spätestens mit deiner Akte. "),
						(0, vue_exports.createVNode)("p", null, " Dein Steam-Konto kannst du freiwillig auf deiner Kontoseite verknüpfen. Mit „Mit Steam verknüpfen“ leitet dich das Portal zur Anmeldung bei Steam (steamcommunity.com) weiter; dort gilt die Datenschutzerklärung von Valve, Valve sitzt in den USA. Steam teilt dem Portal nur deine SteamID64 mit, wir speichern sie mit dem Zeitpunkt der Verknüpfung, kein Passwort und keine Daten aus deinem Steam-Profil. Die SteamID64 schreibt das Portal zusammen mit deinem Rangkürzel und der Rangstufe in die Datenbank unseres Arma-3-Servers, damit das Arsenal im Spiel die Ausrüstung deines Rangs freigibt; später kommen dort im Shop gekaufte Gegenstände hinzu. Rechtsgrundlage ist die Organisation des Spielbetriebs (Art. 6 Abs. 1 lit. b DSGVO). Löst du die Verknüpfung, löschen wir die SteamID64 im Portal und setzen Rang und Rangstufe in der Arma-3-Datenbank zurück; mit deiner Akte löschen wir auch deine Zeilen dort. "),
						(0, vue_exports.createVNode)("p", null, " Lagekarten im Briefing zeichnen die Zeus im Dienst PLANOPS (maps.plan-ops.fr). Das Vorschaubild holt das Portal selbst und liefert es aus; beim Ansehen hast du dabei keinen Kontakt zu PLANOPS. Erst wenn du „Live-Karte öffnen“ wählst und „Karte laden“ bestätigst, lädt dein Browser die Karte direkt von maps.plan-ops.fr. Dabei erhält PLANOPS deine IP-Adresse und Browserdaten und kann eigene Cookies setzen; dort gilt die Datenschutzerklärung von PLANOPS. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG). Wählst du „Für dieses Gerät merken“, legt das Portal nur diese Wahl im Speicher deines Browsers ab; „Zustimmung zurücknehmen“ unter der Karte löscht sie wieder. "),
						(0, vue_exports.createVNode)("p", null, " In der Einsatz-Galerie können Teilnehmer eines Einsatzes Screenshots hochladen, andere Teilnehmer darauf markieren, einmal pro Woche für ein Bild stimmen und Bilder melden. Dein Browser verkleinert jedes Bild vor dem Hochladen; dabei fallen eingebettete Kamera- und Ortsdaten (EXIF) weg. Gespeichert werden das Bild, Titel, Phase, wer es hochgeladen hat, wer markiert ist, die Stimmen und Meldungen. Die Bilder sehen nur angemeldete Mitglieder. Das Bild der Woche erscheint auf der öffentlichen Startseite nur, wenn die Einheit das im Adminpanel einschaltet, und dann wahlweise ohne oder mit dem Rufnamen des Uploaders. Markierungen kannst du jederzeit selbst entfernen, eigene Bilder jederzeit löschen. Moderatoren können Bilder mit Grund löschen; sie liegen dann standardmäßig 7 Tage im Papierkorb und werden danach endgültig gelöscht. Rechtsgrundlage ist unser berechtigtes Interesse an einem gemeinsamen Erinnerungsalbum der Einheit (Art. 6 Abs. 1 lit. f DSGVO). Wird dein Konto gelöscht, löschen wir deine Uploads mit, außer du willigst im Löschantrag ausdrücklich ein, sie der Einheit anonym zu überlassen; Markierungen, Stimmen und Meldungen fallen in jedem Fall weg. "),
						(0, vue_exports.createVNode)("p", null, " Über „Feedback“ im Seitenkopf reichst du Wünsche, Fehler und Feedback zum Portal ein. Gespeichert werden Titel, Beschreibung, angehängte Dateien, auf Wunsch die Seite, von der du kamst, und bei Fehlern zusätzlich Browser, Betriebssystem, Fenster- und Bildschirmgröße, Pixelverhältnis, Touch, Sprache und die Einstellung hell/dunkel, damit wir den Fehler nachstellen können. Sehen können das nur du und die Superuser. Rechtsgrundlage ist unser berechtigtes Interesse an einem funktionierenden Portal (Art. 6 Abs. 1 lit. f DSGVO). Wird dein Konto gelöscht, bleiben die Tickets ohne deinen Namen erhalten. "),
						(0, vue_exports.createVNode)("p", null, " Sichtbar sind die Daten nur für angemeldete Mitglieder, vieles davon nur für Mitglieder mit dem passenden Recht. Wir geben sie nicht an Dritte weiter. Außer netcup als Hoster (Abschnitt 2) und, wenn du Push einschaltest, dem Push-Dienst deines Browsers gibt es keine Empfänger; PLANOPS erhält Daten nur direkt von deinem Browser, wenn du die Live-Karte lädst, Steam nur, wenn du dein Steam-Konto verknüpfst. Wir selbst übermitteln sonst keine Daten in Länder außerhalb der EU. "),
						(0, vue_exports.createVNode)("h2", null, "8. Speicherdauer"),
						(0, vue_exports.createVNode)("p", null, [
							(0, vue_exports.createTextVNode)(" Wir speichern die Daten zu deiner Mitgliedschaft, solange du Mitglied bist. "),
							(0, vue_exports.createVNode)(LegalValue_default, {
								value: RETENTION_AFTER_LEAVE,
								placeholder: "Frist und Vorgehen nach dem Austritt"
							}),
							(0, vue_exports.createTextVNode)(" Auf deinen Wunsch löschen wir beides schon früher, innerhalb eines Monats; dann steht dort „Gelöschtes Mitglied“. Für IP-Adressen gelten die kürzeren Fristen aus den Abschnitten 3 und 6. Sicherungskopien der Datenbank bewahren wir " + (0, vue_exports.toDisplayString)(BACKUP_DAYS) + " Tage auf; gelöschte Daten verschwinden spätestens dann auch daraus. ")
						]),
						(0, vue_exports.createVNode)("h2", null, "9. Deine Rechte"),
						(0, vue_exports.createVNode)("p", null, [
							(0, vue_exports.createTextVNode)(" Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20). Als Mitglied lädst du alle Daten zu dir auf deiner Kontoseite unter „Meine Daten“ herunter und beauftragst dort auch die Löschung. Ansonsten wende dich an die Kompanieführung auf unserem Discord oder an "),
							(0, vue_exports.createVNode)(LegalValue_default, {
								value: (0, vue_exports.unref)(info).email,
								placeholder: "E-Mail-Adresse"
							}, null, 8, ["value"]),
							(0, vue_exports.createTextVNode)(". ")
						]),
						(0, vue_exports.createVNode)("p", { class: "rounded-md border border-line bg-surface-200 p-4" }, [(0, vue_exports.createVNode)("strong", null, "Widerspruchsrecht (Art. 21 DSGVO):"), (0, vue_exports.createTextVNode)(" Soweit wir Daten auf Grundlage unseres berechtigten Interesses verarbeiten (Art. 6 Abs. 1 lit. f DSGVO), kannst du aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit widersprechen. Wir verarbeiten die Daten dann nicht mehr, es sei denn, wir können zwingende schutzwürdige Gründe nachweisen oder die Verarbeitung dient der Geltendmachung, Ausübung oder Verteidigung von Rechtsansprüchen. ")]),
						(0, vue_exports.createVNode)("p", null, " Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO), etwa bei der Behörde deines Wohnorts oder der für unseren Sitz zuständigen Behörde. "),
						(0, vue_exports.createVNode)("h2", null, "10. Sonstiges"),
						(0, vue_exports.createVNode)("p", null, " Du bist weder gesetzlich noch vertraglich verpflichtet, uns Daten zu geben. Ohne die Anmeldung mit Discord kannst du das Portal aber nicht nutzen. Eine automatisierte Entscheidung mit rechtlicher Wirkung (Art. 22 DSGVO) findet nicht statt. "),
						(0, vue_exports.createVNode)("p", { class: "text-ink-dim" }, " Stand: Dezember 2026 ")
					];
				}),
				_: 1
			}, _parent));
		};
	}
});
// app/pages/datenschutz.vue
var _sfc_setup = datenschutz_vue_vue_type_script_setup_true_lang_default.setup;
datenschutz_vue_vue_type_script_setup_true_lang_default.setup = (props, ctx) => {
	const ssrContext = (0, vue_exports.useSSRContext)();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("pages/datenschutz.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
var datenschutz_default = datenschutz_vue_vue_type_script_setup_true_lang_default;

export { datenschutz_default as default };
//# sourceMappingURL=datenschutz-CEUFrzx7.mjs.map

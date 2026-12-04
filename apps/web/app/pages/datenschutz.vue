<script setup lang="ts">
/*
 * Entwurf der Datenschutzerklärung, abgeleitet aus dem, was die Website tatsächlich speichert.
 * Vor dem Go-live rechtlich prüfen und Platzhalter ersetzen.
 */
useSeoMeta({ title: 'Datenschutz · EUDEF' })
</script>

<template>
  <LegalPage
    eyebrow="RECHTLICHES"
    title="Datenschutz"
  >
    <p class="rounded-md border border-warn bg-warn-soft p-4 text-warn-text">
      Entwurf: Vor dem Go-live rechtlich prüfen und die Angaben in eckigen Klammern ergänzen.
    </p>

    <h2>Verantwortlich</h2>
    <p>
      <span class="placeholder">[Name und Anschrift wie im Impressum, E-Mail-Adresse]</span>
    </p>

    <h2>Aufruf der Website</h2>
    <p>
      Beim Aufruf verarbeitet der Server technisch notwendige Daten (IP-Adresse, Zeitpunkt, aufgerufene Adresse, Browser-Kennung), um
      die Seite auszuliefern und vor Missbrauch zu schützen (Art. 6 Abs. 1 lit. f DSGVO). Gehostet wird die Website bei
      <span class="placeholder">[Hoster, Standort]</span>. Schriften und Symbole liefern wir selbst aus; es gibt keine Anfragen an Google
      Fonts oder andere Drittanbieter, keine Werbung und kein Tracking.
    </p>

    <h2>Anmeldung mit Discord</h2>
    <p>
      Das Einsatzportal nutzt ausschließlich die Anmeldung über Discord. Wir fragen bei Discord deinen Namen, deine Discord-ID und
      deine Mitgliedschaft und Rollen auf dem EUDEF-Server ab. Gespeichert werden Name, ID und ob du auf dem Server die Mitglieder-Rolle
      hast – keine Nachrichten, keine Kontakte, kein Passwort. Den Zugangsschlüssel von Discord geben wir direkt nach der Anmeldung
      zurück und speichern ihn nicht. Rechtsgrundlage ist die Nutzung des Portals als Mitglied (Art. 6 Abs. 1 lit. b DSGVO).
    </p>

    <h2>Cookies und Anmelde-Protokoll</h2>
    <ul>
      <li>
        Ein Sitzungs-Cookie hält dich angemeldet. Es ist technisch notwendig (§ 25 Abs. 2 Nr. 2 TDDDG) und enthält nur eine zufällige
        Kennung. Ohne „Angemeldet bleiben“ endet es mit dem Browser, sonst nach 30 Tagen ohne Nutzung.
      </li>
      <li>Während der Anmeldung setzen wir für höchstens 10 Minuten ein zweites Cookie zum Schutz vor gefälschten Anmeldungen.</li>
      <li>
        Zu jeder Anmeldung speichern wir Zeit, Gerät (Browser und Betriebssystem) und IP-Adresse. Das dient nur der Absicherung deines
        Kontos; du siehst die Einträge auf deiner Kontoseite. IP-Adressen werden nach <span class="placeholder">[90]</span> Tagen gelöscht.
      </li>
    </ul>

    <h2>Daten im Portal</h2>
    <p>
      Im Portal entstehen Daten zu deiner Mitgliedschaft: Personalakte, Einsätze und Zeiten, Slotfreigaben, Feedback, Beförderungen,
      Sanktionen und Urlaub. Sie sind nur für Mitglieder und, je nach Inhalt, nur für Berechtigte sichtbar.
    </p>

    <h2>Deine Rechte</h2>
    <p>
      Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch
      (Art. 15–21 DSGVO) sowie auf Beschwerde bei einer Datenschutz-Aufsichtsbehörde. Wende dich dafür an die Kompanieführung auf
      unserem Discord oder an <span class="placeholder">[E-Mail-Adresse]</span>.
    </p>
  </LegalPage>
</template>

/**
 * Erfundene Personen für die Browser-Tests. Jede Playwright-Projekt-Variante (Desktop, Handy)
 * bekommt eigene Discord-IDs, damit parallele Läufe sich nicht gegenseitig den Zustand ändern.
 */
export const MOCK_PORT = 3999
export const GUILD_ID = '900000000000000900'
/** Zweiter Discord-Server der Attrappe (06.8: Verbindung testen mit anderer Server-ID) */
export const OTHER_GUILD_ID = '900000000000000800'
export const MEMBER_ROLE_ID = '900000000000000950'

export type PersonKey = 'found' | 'newbie' | 'claimer' | 'active' | 'discharged' | 'norole' | 'chief' | 'soldier' | 'leader' | 'trooper' | 'admin' | 'rookie' | 'planner' | 'private' | 'marshal' | 'grenadier' | 'medic' | 'scout' | 'techie' | 'chronist' | 'reader' | 'commander' | 'musketeer' | 'gunner' | 'duty' | 'cadet' | 'recruit' | 'warden' | 'leaver' | 'curator' | 'praised' | 'examiner' | 'applicant' | 'veteran' | 'coder' | 'bystander' | 'reviewer' | 'promotee' | 'onlooker' | 'herald' | 'tsadmin' | 'tsuser' | 'crier' | 'listener' | 'wisher' | 'keeper' | 'lurker' | 'napper' | 'instructor' | 'trainee' | 'scribe' | 'newsreader' | 'pusher' | 'lmsadmin' | 'lmsmentor' | 'learner' | 'chronicler' | 'yearling' | 'squadmate' | 'mapreader' | 'mapzeus' | 'radiozeus' | 'radiolead' | 'radiocrew' | 'galshooter' | 'galmate' | 'galmod' | 'bingoboss' | 'bingoplayer' | 'bingomate' | 'statusboss' | 'statusviewer' | 'questioner' | 'deployer' | 'deploywatcher' | 'jobber' | 'jobwatcher' | 'bughunter' | 'bugwatcher' | 'dbkeeper' | 'dbwatcher' | 'flagger' | 'flagtester' | 'flagmember' | 'viewer' | 'viewed' | 'sqlkeeper' | 'sqlwatcher' | 'dbwriter' | 'dbreader' | 'dbarma' | 'aspirant' | 'tutor' | 'assessor' | 'missionwart' | 'slotgast' | 'ruler' | 'rulewatcher' | 'livezeus' | 'liveone' | 'livetwo' | 'ticketboss' | 'portalwatch' | 'portalgast' | 'idleboss' | 'idler' | 'steamer' | 'steamtwin' | 'armorer' | 'armwatcher' | 'banker' | 'saver' | 'shopkeeper' | 'shopper' | 'wallboss' | 'wallfan' | 'calbuilder' | 'calplanner' | 'briefer' | 'fleeter' | 'peeker' | 'visboss' | 'librarian' | 'drafter' | 'quartermaster' | 'armguest' | 'kindkeeper' | 'navboss' | 'navtester' | 'navmember' | 'pager' | 'markzeus' | 'markone' | 'marktwo' | 'gunsmith'

export interface Person {
  key: PersonKey
  name: string
  /** Akte: unbestätigt eingetragen, bestätigt oder keine */
  record: 'pending' | 'confirmed' | null
  onServer: boolean
  memberRole: boolean
  discharged?: boolean
  /** Superuser: alle Funktionen (Verwaltung, 06 Rechte, 06.6) */
  superuser?: boolean
  /** Direkt vergebene Funktionen (Rechte-Schlüssel) */
  permissions?: string[]
}

export const PEOPLE: Record<PersonKey, Person> = {
  found: { key: 'found', name: 'Testmann', record: 'pending', onServer: true, memberRole: true },
  newbie: { key: 'newbie', name: 'Neuling', record: null, onServer: false, memberRole: false },
  claimer: { key: 'claimer', name: 'Altgedienter', record: null, onServer: true, memberRole: false },
  active: { key: 'active', name: 'Aktiver', record: 'confirmed', onServer: true, memberRole: true },
  discharged: { key: 'discharged', name: 'Entlassener', record: 'confirmed', onServer: true, memberRole: true, discharged: true },
  norole: { key: 'norole', name: 'Ohnerolle', record: 'confirmed', onServer: false, memberRole: false },
  chief: { key: 'chief', name: 'Chef', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  // Eigene Person für members.spec.ts, damit parallele Dateien sich nicht gegenseitig zurücksetzen
  soldier: { key: 'soldier', name: 'Soldat', record: 'confirmed', onServer: true, memberRole: true },
  // Eigene Personen für missions.spec.ts: Missionsersteller (Hauptzeus) und einfaches Mitglied
  leader: { key: 'leader', name: 'Einsatzleiter', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.create'] },
  trooper: { key: 'trooper', name: 'Funker', record: 'confirmed', onServer: true, memberRole: true },
  // Eigene Personen für missions-flow.spec.ts: Verwaltung mit allen Missions- und Vorlagenrechten, einfaches Mitglied
  admin: {
    key: 'admin',
    name: 'Verwalter',
    record: 'confirmed',
    onServer: true,
    memberRole: true,
    permissions: ['mission.create', 'mission.training', 'mission.drill', 'mission.manage', 'mission.approve', 'signup.offConfirm', 'signup.reserve', 'slots.own', 'slots.templates', 'catalog.edit'],
  },
  rookie: { key: 'rookie', name: 'Kadett', record: 'confirmed', onServer: true, memberRole: true },
  // nur missions-flow.spec.ts (Einsatzleiter/Funker gehören missions.spec.ts, das parallel läuft)
  planner: { key: 'planner', name: 'Planer', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.create'] },
  private: { key: 'private', name: 'Flieger', record: 'confirmed', onServer: true, memberRole: true },
  // nur aar.spec.ts (Phase 6): Hauptzeus mit Nachbearbeitung, Stunden und 06.2; drei Teilnehmer
  marshal: {
    key: 'marshal',
    name: 'Lagezeus',
    record: 'confirmed',
    onServer: true,
    memberRole: true,
    permissions: ['mission.create', 'event.edit', 'event.offduty', 'feedback.view', 'feedback.worst', 'person.hours', 'slots.templates'],
  },
  grenadier: { key: 'grenadier', name: 'Grenadier', record: 'confirmed', onServer: true, memberRole: true },
  medic: { key: 'medic', name: 'Feldscher', record: 'confirmed', onServer: true, memberRole: true },
  scout: { key: 'scout', name: 'Späher', record: 'confirmed', onServer: true, memberRole: true },
  // nur technik.spec.ts: Modset-Verwaltung; chronist nur changelog.spec.ts
  techie: { key: 'techie', name: 'Techniker', record: 'confirmed', onServer: true, memberRole: true, permissions: ['modset.edit'] },
  chronist: { key: 'chronist', name: 'Chronist', record: 'confirmed', onServer: true, memberRole: true, permissions: ['changelog.edit'] },
  reader: { key: 'reader', name: 'Leser', record: 'confirmed', onServer: true, memberRole: true },
  // nur personnel.spec.ts (Phase 7): Kompanieführung (Superuser) und zwei Mitglieder
  commander: { key: 'commander', name: 'Kommandeur', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  musketeer: { key: 'musketeer', name: 'Musketier', record: 'confirmed', onServer: true, memberRole: true },
  gunner: { key: 'gunner', name: 'Kanonier', record: 'confirmed', onServer: true, memberRole: true },
  // nur phase8.spec.ts: Dashboard-Aufgaben (Genehmigen, Abmeldungen, Aufnahme) und DSGVO (Superuser, Löschkandidat)
  duty: { key: 'duty', name: 'Spieß', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.approve', 'signup.offConfirm', 'member.onboard'] },
  cadet: { key: 'cadet', name: 'Rekrut', record: 'confirmed', onServer: true, memberRole: true },
  recruit: { key: 'recruit', name: 'Bewerber', record: 'confirmed', onServer: true, memberRole: true },
  warden: { key: 'warden', name: 'Datenwart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  leaver: { key: 'leaver', name: 'Abgänger', record: 'confirmed', onServer: true, memberRole: true },
  // Event und Feedback löschen, neues Feedback auf dem Dashboard
  curator: { key: 'curator', name: 'Archivar', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  praised: { key: 'praised', name: 'Gelobter', record: 'confirmed', onServer: true, memberRole: true },
  // nur interviews.spec.ts: Prüfer mit Anwesenheit und ein Anwärter ohne Akte
  examiner: { key: 'examiner', name: 'Prüfer', record: 'confirmed', onServer: true, memberRole: true, permissions: ['member.onboard'] },
  applicant: { key: 'applicant', name: 'Prüfling', record: null, onServer: true, memberRole: false },
  // nur past.spec.ts: liest „Vergangene Einsätze & AAR“
  veteran: { key: 'veteran', name: 'Rückblicker', record: 'confirmed', onServer: true, memberRole: true },
  // nur github.spec.ts: 07.1 GitHub-Changelog (Superuser) und ein Mitglied ohne Zugriff
  coder: { key: 'coder', name: 'Entwickler', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  bystander: { key: 'bystander', name: 'Zuschauer', record: 'confirmed', onServer: true, memberRole: true },
  // nur promotions.spec.ts: 03.3 Beförderungen mit dem Recht „Beförderungsübersicht“, ein Kandidat, ein Mitglied ohne Recht
  reviewer: { key: 'reviewer', name: 'Personaler', record: 'confirmed', onServer: true, memberRole: true, permissions: ['promo.review'] },
  promotee: { key: 'promotee', name: 'Kandidat', record: 'confirmed', onServer: true, memberRole: true },
  onlooker: { key: 'onlooker', name: 'Beobachter', record: 'confirmed', onServer: true, memberRole: true },
  // nur discord.spec.ts: 06.8 Discord (Superuser)
  herald: { key: 'herald', name: 'Herold', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  // nur teamspeak.spec.ts: richtet die Anbindung ein (Superuser) und verknüpft sich
  tsadmin: { key: 'tsadmin', name: 'Funkmeister', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  tsuser: { key: 'tsuser', name: 'Lauscher', record: 'confirmed', onServer: true, memberRole: true },
  // nur notifications.spec.ts: versendet Benachrichtigungen; empfängt und bestätigt
  crier: { key: 'crier', name: 'Ausrufer', record: 'confirmed', onServer: true, memberRole: true, permissions: ['notify.send'] },
  listener: { key: 'listener', name: 'Hörer', record: 'confirmed', onServer: true, memberRole: true },
  // nur wishes.spec.ts: reicht einen Wunsch ein; Superuser bearbeitet ihn
  wisher: { key: 'wisher', name: 'Wünscher', record: 'confirmed', onServer: true, memberRole: true },
  keeper: { key: 'keeper', name: 'Wunschwart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  // nur presence.spec.ts: schaut, wer online ist; der andere ist abwesend (gelb)
  lurker: { key: 'lurker', name: 'Wachposten', record: 'confirmed', onServer: true, memberRole: true },
  napper: { key: 'napper', name: 'Schläfer', record: 'confirmed', onServer: true, memberRole: true },
  // nur training.spec.ts: pflegt das Ausbildungscenter und hakt Meilensteine ab; ein Auszubildender
  instructor: { key: 'instructor', name: 'Ausbilder', record: 'confirmed', onServer: true, memberRole: true, permissions: ['slots.templates', 'training.milestones'] },
  trainee: { key: 'trainee', name: 'Azubi', record: 'confirmed', onServer: true, memberRole: true },
  // nur changelog.spec.ts: Eingang + 07.1 (Superuser mit Changelog-Recht) und ein Leser, dessen Besuch niemand anders verschiebt
  scribe: { key: 'scribe', name: 'Schreiber', record: 'confirmed', onServer: true, memberRole: true, superuser: true, permissions: ['changelog.edit'] },
  newsreader: { key: 'newsreader', name: 'Neugieriger', record: 'confirmed', onServer: true, memberRole: true },
  // nur pwa.spec.ts: Portal als App, Push-Geräte im Konto
  pusher: { key: 'pusher', name: 'Melder', record: 'confirmed', onServer: true, memberRole: true },
  // nur skilltree.spec.ts: richtet die Anbindung ein (Superuser), bestätigt Verknüpfungen (Ausbilder), verknüpft sein Konto
  lmsadmin: { key: 'lmsadmin', name: 'Lernwart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  lmsmentor: { key: 'lmsmentor', name: 'Lehrgangsleiter', record: 'confirmed', onServer: true, memberRole: true, permissions: ['training.milestones'] },
  learner: { key: 'learner', name: 'Lernender', record: 'confirmed', onServer: true, memberRole: true },
  // nur year-review.spec.ts: stellt den Jahresrückblick ein (Superuser, auch Zeus der Einsätze), ein Mitglied sieht ihn, ein Truppkamerad
  chronicler: { key: 'chronicler', name: 'Chronist', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  yearling: { key: 'yearling', name: 'Jahrgang', record: 'confirmed', onServer: true, memberRole: true },
  squadmate: { key: 'squadmate', name: 'Truppkamerad', record: 'confirmed', onServer: true, memberRole: true },
  // nur tacmap.spec.ts: einfaches Mitglied, das die Lagekarte ansieht (bearbeiten tut der Verwalter)
  mapreader: { key: 'mapreader', name: 'Kartenleser', record: 'confirmed', onServer: true, memberRole: true },
  // nur tacmap.spec.ts: bearbeitet das Briefing über „Alle Missionen verwalten“ (der Verwalter gehört missions-flow.spec.ts)
  mapzeus: { key: 'mapzeus', name: 'Kartenzeichner', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.manage'] },
  // nur radio.spec.ts: pflegt Funkgeräte und Team-Vorlagen und ist Zeus; Teamführer und Mannschaft im Funkplan
  radiozeus: { key: 'radiozeus', name: 'Fernmelder', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.create', 'slots.templates', 'catalog.edit'] },
  radiolead: { key: 'radiolead', name: 'Netzführer', record: 'confirmed', onServer: true, memberRole: true },
  radiocrew: { key: 'radiocrew', name: 'Truppfunker', record: 'confirmed', onServer: true, memberRole: true },
  galshooter: { key: 'galshooter', name: 'Bildschütze', record: 'confirmed', onServer: true, memberRole: true },
  galmate: { key: 'galmate', name: 'Bildkamerad', record: 'confirmed', onServer: true, memberRole: true },
  galmod: { key: 'galmod', name: 'Bildwächter', record: 'confirmed', onServer: true, memberRole: true, permissions: ['gallery.moderate'] },
  // nur bingo.spec.ts: schaltet das Modul an; zwei Mitspieler in einer laufenden Mission
  bingoboss: { key: 'bingoboss', name: 'Bingowart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  bingoplayer: { key: 'bingoplayer', name: 'Bingospieler', record: 'confirmed', onServer: true, memberRole: true },
  bingomate: { key: 'bingomate', name: 'Bingokamerad', record: 'confirmed', onServer: true, memberRole: true },
  // nur status.spec.ts: richtet den Serverstatus ein (global) und schreibt eine Meldung; ein Mitglied liest mit
  statusboss: { key: 'statusboss', name: 'Statuswart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  statusviewer: { key: 'statusviewer', name: 'Statusleser', record: 'confirmed', onServer: true, memberRole: true },
  // aar-questions.spec.ts: pflegt den AAR-Fragenkatalog nur über das Recht, ohne Superuser
  questioner: { key: 'questioner', name: 'Fragenwart', record: 'confirmed', onServer: true, memberRole: true, permissions: ['aar.questions'] },
  // nur deploy.spec.ts: Entwicklerportal › 02 Deploy
  deployer: { key: 'deployer', name: 'Ausroller', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  deploywatcher: { key: 'deploywatcher', name: 'Zaungast', record: 'confirmed', onServer: true, memberRole: true },
  // nur dev-jobs.spec.ts: Entwicklerportal › 04 Jobs
  jobber: { key: 'jobber', name: 'Taktgeber', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  jobwatcher: { key: 'jobwatcher', name: 'Taktzähler', record: 'confirmed', onServer: true, memberRole: true },
  // nur dev-errors.spec.ts: Entwicklerportal › 05 Fehlerprotokoll
  bughunter: { key: 'bughunter', name: 'Fehlersucher', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  bugwatcher: { key: 'bugwatcher', name: 'Fehlerzeuge', record: 'confirmed', onServer: true, memberRole: true },
  // nur dev-database.spec.ts: Entwicklerportal › 06 Datenbank (Kontingent eintragen); ein Mitglied ohne Superuser
  dbkeeper: { key: 'dbkeeper', name: 'Speicherwart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  dbwatcher: { key: 'dbwatcher', name: 'Speichergast', record: 'confirmed', onServer: true, memberRole: true },
  // nur dev-flags.spec.ts: Entwicklerportal › 07 Feature-Schalter (Superuser), ein Tester und ein Mitglied ohne Beta
  flagger: { key: 'flagger', name: 'Schaltwart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  flagtester: { key: 'flagtester', name: 'Vorkoster', record: 'confirmed', onServer: true, memberRole: true },
  flagmember: { key: 'flagmember', name: 'Normalo', record: 'confirmed', onServer: true, memberRole: true },
  // nur dev-view-as.spec.ts: Entwicklerportal › 08 Als Mitglied ansehen (Superuser schaut, Mitglied wird angesehen)
  viewer: { key: 'viewer', name: 'Betrachter', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  viewed: { key: 'viewed', name: 'Angesehener', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.create'] },
  // nur dev-dbtool.spec.ts: Entwicklerportal › 06 Datenbank › Datagrid, SQL-Konsole, Protokoll; ein Mitglied ohne Superuser
  sqlkeeper: { key: 'sqlkeeper', name: 'Abfragewart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  sqlwatcher: { key: 'sqlwatcher', name: 'Abfragegast', record: 'confirmed', onServer: true, memberRole: true },
  // nur dev-dbwrite.spec.ts: 06 Datenbank › Schreibmodus (auf der Freigabeliste) und ein Superuser ohne Schreibrecht
  dbwriter: { key: 'dbwriter', name: 'Schreibwart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  dbreader: { key: 'dbreader', name: 'Lesewart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  // nur dev-dbarma.spec.ts: 06 Datenbank › Verbindungen und Arma 3 (steht auf der Freigabeliste)
  dbarma: { key: 'dbarma', name: 'Armawart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  // nur candidates.spec.ts (AAR Schritt 7): Anwärter, sein Mentor, Prüfer mit Mentor- und Rangrechten
  aspirant: { key: 'aspirant', name: 'Fahnenkadett', record: 'confirmed', onServer: true, memberRole: true },
  tutor: { key: 'tutor', name: 'Lehrmeister', record: 'confirmed', onServer: true, memberRole: true },
  assessor: { key: 'assessor', name: 'Bewertungsprüfer', record: 'confirmed', onServer: true, memberRole: true, permissions: ['aar.candidate.decide', 'candidate.mentor', 'ranks.edit'] },
  // nur mission-settings.spec.ts: Adminpanel › Missionen › Einstellungen mit „Alle Missionen verwalten“
  missionwart: { key: 'missionwart', name: 'Missionswart', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.manage'] },
  slotgast: { key: 'slotgast', name: 'Slotgast', record: 'confirmed', onServer: true, memberRole: true },
  // nur dev-rules.spec.ts: Entwicklerportal › 10 Rechenregeln (Superuser) und ein Mitglied ohne Superuser
  ruler: { key: 'ruler', name: 'Rechenwart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  rulewatcher: { key: 'rulewatcher', name: 'Rechengast', record: 'confirmed', onServer: true, memberRole: true },
  // nur live.spec.ts: Live-Aktualisierung (zwei Mitglieder auf derselben Mission, Leitung beendet sie)
  livezeus: { key: 'livezeus', name: 'Liveleiter', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.manage'] },
  liveone: { key: 'liveone', name: 'Liveeins', record: 'confirmed', onServer: true, memberRole: true },
  livetwo: { key: 'livetwo', name: 'Livezwei', record: 'confirmed', onServer: true, memberRole: true },
  ticketboss: { key: 'ticketboss', name: 'Ticketwart', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  // nur dev-presence.spec.ts: Entwicklerportal › 11 Im Portal (Superuser schaut, Mitglied ist im Portal unterwegs)
  portalwatch: { key: 'portalwatch', name: 'Portalwächter', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  portalgast: { key: 'portalgast', name: 'Portalgast', record: 'confirmed', onServer: true, memberRole: true },
  // nur member-activity.spec.ts: Inaktive anschreiben und als aktiv markieren (Recht person.activity)
  idleboss: { key: 'idleboss', name: 'Spieß', record: 'confirmed', onServer: true, memberRole: true, permissions: ['person.activity'] },
  idler: { key: 'idler', name: 'Schläfer', record: 'confirmed', onServer: true, memberRole: true },
  // nur steam.spec.ts: Steam-Verknüpfung im Konto (Feature-Schalter shop.arsenal auf Superuser) und ein zweites Konto
  steamer: { key: 'steamer', name: 'Dampfer', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  steamtwin: { key: 'steamtwin', name: 'Zwilling', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  // nur arsenal.spec.ts: Adminpanel › Missionen › Arsenal (Superuser und „Arsenal ansehen“)
  armorer: { key: 'armorer', name: 'Waffenmeister', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  armwatcher: { key: 'armwatcher', name: 'Zeugwart', record: 'confirmed', onServer: true, memberRole: true, permissions: ['arsenal.view'] },
  // nur credits.spec.ts: Adminpanel › Shop › Credits (Superuser) und ein Mitglied ohne Schalter
  banker: { key: 'banker', name: 'Zahlmeister', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  saver: { key: 'saver', name: 'Sparer', record: 'confirmed', onServer: true, memberRole: true },
  // nur credits.spec.ts (Shop): Adminpanel › Shop › Katalog/Käufe (Superuser) und ein Mitglied auf der Tester-Liste
  shopkeeper: { key: 'shopkeeper', name: 'Krämer', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  shopper: { key: 'shopper', name: 'Kunde', record: 'confirmed', onServer: true, memberRole: true },
  // nur clan-wishes.spec.ts: verwaltet die Wunschwand über das Recht (kein Superuser), ein Mitglied wünscht und unterstützt
  wallboss: { key: 'wallboss', name: 'Wandwart', record: 'confirmed', onServer: true, memberRole: true, permissions: ['wishes.clan'] },
  wallfan: { key: 'wallfan', name: 'Wunschfan', record: 'confirmed', onServer: true, memberRole: true },
  // nur mission-calendar.spec.ts: beantragt im Kalender (Missionen erstellen) bzw. genehmigt (Missionsvorplanung, kein Superuser)
  calbuilder: { key: 'calbuilder', name: 'Kalenderbauer', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.create'] },
  calplanner: { key: 'calplanner', name: 'Vorplaner', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.plan', 'mission.create'] },
  // nur briefing-builder.spec.ts: Tester des Schalters briefing.builder, darf alle Missionen verwalten und den Katalog pflegen
  briefer: { key: 'briefer', name: 'Lagevortrag', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.manage', 'catalog.edit'] },
  fleeter: { key: 'fleeter', name: 'Fuhrmeister', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.manage', 'catalog.edit'] },
  peeker: { key: 'peeker', name: 'Spaeher', record: 'confirmed', onServer: true, memberRole: true },
  visboss: { key: 'visboss', name: 'Lageleiter', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.manage'] },
  librarian: { key: 'librarian', name: 'Archivar', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.manage'] },
  drafter: { key: 'drafter', name: 'Planer', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.create'] },
  // nur arsenal-roles.spec.ts: Tester des Schalters arsenal.roles (05.3 Arsenal) ohne Arsenal-Rechte, ein Mitglied ohne Schalter
  quartermaster: { key: 'quartermaster', name: 'Quartiermeister', record: 'confirmed', onServer: true, memberRole: true },
  armguest: { key: 'armguest', name: 'Waffenlos', record: 'confirmed', onServer: true, memberRole: true },
  kindkeeper: { key: 'kindkeeper', name: 'Artenwart', record: 'confirmed', onServer: true, memberRole: true, permissions: ['catalog.edit'] },
  // nur portal-nav.spec.ts: Adminpanel › Portal & Rechte › Navigation (Superuser), ein Tester und ein Mitglied
  navboss: { key: 'navboss', name: 'Wegweiser', record: 'confirmed', onServer: true, memberRole: true, superuser: true },
  navtester: { key: 'navtester', name: 'Pfadprobe', record: 'confirmed', onServer: true, memberRole: true },
  navmember: { key: 'navmember', name: 'Pfadgast', record: 'confirmed', onServer: true, memberRole: true },
  pager: { key: 'pager', name: 'Listenwart', record: 'confirmed', onServer: true, memberRole: true, permissions: ['catalog.edit'] },
  // nur slot-mark.spec.ts (WUN-72): teilt ein, wird eingeteilt, trägt sich selbst ein
  markzeus: { key: 'markzeus', name: 'Markenzeus', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.create', 'mission.manage'] },
  markone: { key: 'markone', name: 'Markenträger', record: 'confirmed', onServer: true, memberRole: true },
  marktwo: { key: 'marktwo', name: 'Selbstslotter', record: 'confirmed', onServer: true, memberRole: true },
  gunsmith: { key: 'gunsmith', name: 'Waffenwart', record: 'confirmed', onServer: true, memberRole: true, permissions: ['mission.manage'] },
}

const KEYS = Object.keys(PEOPLE) as PersonKey[]

/** Variante 1 = Desktop, 2 = Handy */
export function variantOf(projectName: string): 1 | 2 {
  return projectName === 'mobile' ? 2 : 1
}

export function discordIdOf(key: PersonKey, variant: 1 | 2): string {
  return `9000000000000${variant}${String(KEYS.indexOf(key)).padStart(4, '0')}`
}

export function callsignOf(key: PersonKey, variant: 1 | 2): string {
  return `E2E-${PEOPLE[key].name}-${variant}`
}

export function personOfDiscordId(id: string): { person: Person, variant: 1 | 2 } | null {
  const m = /^9000000000000([12])(\d{4})$/.exec(id)
  if (!m) return null
  const key = KEYS[Number(m[2])]
  if (!key) return null
  return { person: PEOPLE[key], variant: Number(m[1]) as 1 | 2 }
}

/** Eigenes GitHub-Token in 02 Deploy (erfunden; die GitHub-Attrappe kennt es als Konto muster-dev) */
export const E2E_OWN_GH_TOKEN = 'e2e-own-token-0123456789abcdef'

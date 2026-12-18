/**
 * Hintergrund-Jobs mit einem gemeinsamen Takt (jede Minute). Den Takt gibt entweder der Nitro-Task `jobs:tick`
 * im Website-Prozess (Docker/Root-Server) oder ein Cronjob über `/api/cron/tick` (Webhosting mit Passenger, wo der
 * Prozess im Leerlauf beendet wird). Beides darf gleichzeitig laufen: Eine Sperre in `job_run` verhindert doppelte Läufe,
 * und Tagesjobs laufen nur, wenn ihr Termin seit dem letzten Erfolg verstrichen ist.
 * Jeder Lauf landet mit Dauer und Ergebnis in job_run_log (server/lib/job-log.ts, Entwicklerportal › 04 Jobs).
 * Zeiten in UTC.
 */
import { and, eq, isNull, lt, or, schema as s, type Database } from '@eudef/db'
import { runFeedbackReminders } from './aar-credit.ts'
import { type ArmaEnv, runArmaReconcile, runArmaSync } from './arma-sync.ts'
import { runBingoTick } from './bingo.ts'
import { runChangelogTick } from './changelog-github.ts'
import { verifyBalances } from './credits.ts'
import { reconcileCredits, syncSlotHolds } from './credits-sources.ts'
import { evaluateMilestones } from './credit-rules.ts'
import { runMonthlyClose } from './credit-regulators.ts'
import { runDeposits } from './credit-deposits.ts'
import { runShopArma } from './shop-arma.ts'
import { runShopTick } from './shop-library.ts'
import { pruneQueryLog } from './db-console.ts'
import { snapshotDbSizes } from './db-usage.ts'
import type { DiscordRuntime } from './discord-settings.ts'
import { syncDiscordMissions, syncDiscordRoles } from './discord-sync.ts'
import { pruneErrorEvents } from './errors-log.ts'
import { purgeGalleryTrash } from './gallery.ts'
import { purgeInterviewRequests } from './interviews.ts'
import { bumpLive } from './live.ts'
import { type JobLogRow, recordTick, type TickSource, writeJobLog } from './job-log.ts'
import { autoAssignDue, closeMissionsDue } from './mission-actions.ts'
import { processOutbox } from './outbox.ts'
import { purgeFormerMembers, purgeIpAddresses } from './privacy.ts'
import { runWishShipTick } from './portal-wishes.ts'
import { processPushQueue } from './push.ts'
import type { GithubConfig } from './github.ts'
import { decayOffenses } from './sanctions.ts'
import type { SkilltreeEnv } from './skilltree.ts'
import { runSkilltreeReports } from './skilltree-reports.ts'
import { runSkilltreeMilestones, runSkilltreeRevocations } from './skilltree-milestones.ts'
import { pruneStatus, runStatusCheck } from './status/engine.ts'
import type { StatusEnv } from './status/settings.ts'
import { applyTrainingGrants } from './training.ts'
import type { TsEnvDefaults } from './teamspeak/config.ts'
import { runTeamspeakSync } from './teamspeak/sync.ts'
import { closeExpiredViews } from './view-as.ts'
import { presenceTick } from './presence-live.ts'
import { pruneUploads } from './uploads.ts'

export interface JobContext {
  db: Database
  /** Wirksame Discord-Einstellungen (Adminpanel 06.8 vor Umgebung) */
  discord: DiscordRuntime
  /** NUXT_PUBLIC_SITE_URL für Links in Discord-Posts */
  siteUrl: string
  teamspeak: TsEnvDefaults
  /** NUXT_SECRET_KEY, entschlüsselt u. a. den privaten Push-Schlüssel */
  secretKey?: string
  /** 07 Changelog: Eingang aus GitHub, „sobald live“ */
  github: GithubConfig
  /** Skilltree (LMS): Adresse aus der Umgebung + Schlüssel für die Projekt-Secrets */
  skilltree?: SkilltreeEnv
  /** 05.3 Serverstatus: Vorbelegung von Gameserver- und Skilltree-Adresse */
  status?: StatusEnv
  /** Arsenal-Abgleich: Portal-Datenbank-URLs und Schlüssel, um die Zugangsdaten der Arma-Verbindung zu lesen */
  arma?: ArmaEnv
}

export interface JobDef {
  name: string
  /** Tagesjob: Uhrzeit in UTC als 'HH:MM'. Ohne Angabe läuft der Job bei jedem Takt. */
  dailyAtUtc?: string
  /** Takt-Job, aber höchstens so oft (Abstand seit dem letzten Lauf) */
  everyMs?: number
  /** So lange ohne Erfolg, dann meldet /api/health „degraded“ */
  staleAfterMs: number
  /** So lange hält ein Lauf die Sperre; stirbt der Prozess mitten im Lauf, ist der Job danach wieder frei */
  leaseMs: number
  run: (ctx: JobContext, now: Date) => Promise<unknown>
}

export interface JobState {
  lastRunAt: Date | null
  lastOkAt: Date | null
  lastError: string | null
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** Ein fehlgeschlagener Tagesjob wird frühestens nach dieser Zeit erneut versucht */
export const DAILY_RETRY_MS = 10 * MINUTE

export const JOBS: JobDef[] = [
  {
    // MI-25: „Ja“ ohne Slot zum Missionsbeginn verteilen
    name: 'missions:autoassign',
    staleAfterMs: 5 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db }, now) {
      const result = await autoAssignDue(db, now)
      for (const r of result) console.info(`[missions:autoassign] Mission ${r.missionId}: ${r.placed} verteilt, ${r.left} ohne passenden Slot`)
      // Live-Aktualisierung: offene Missionsseiten zeigen die verteilten Slots sofort
      const placed = result.filter(r => r.placed).map(r => `mission:${r.missionId}`)
      if (placed.length) await bumpLive(db, [...placed, 'missions'])
      return result
    },
  },
  {
    // Missionsende: automatisch abschließen X Minuten nach dem geplanten Ende, wenn unter Missionen › Einstellungen an
    name: 'missions:close',
    staleAfterMs: 5 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db }, now) {
      const closed = await closeMissionsDue(db, now)
      if (closed.length) {
        console.info(`[missions:close] ${closed.length} Missionen automatisch abgeschlossen`)
        await bumpLive(db, [...closed.map(id => `mission:${id}`), 'missions'])
      }
      return { closed: closed.length }
    },
  },
  {
    name: 'discord:outbox',
    staleAfterMs: 5 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db, discord }, now) {
      const res = await processOutbox(db, discord, now)
      if (res.sent || res.failed) console.info(`[discord:outbox] ${res.sent} Nachrichten verschickt, ${res.failed} verworfen`)
      return res
    },
  },
  {
    // Glocken-Benachrichtigungen als Web-Push auf die Geräte (server/lib/push.ts); direkt nach dem Anlegen zusätzlich angestoßen
    name: 'push:send',
    staleAfterMs: 5 * MINUTE,
    leaseMs: 2 * MINUTE,
    async run({ db, secretKey, siteUrl }, now) {
      const res = await processPushQueue(db, { secretKey: secretKey ?? '', siteUrl }, now)
      if (res.sent || res.removed || res.errors) console.info(`[push:send] ${res.sent} zugestellt, ${res.removed} abgelaufene Abos gelöscht, ${res.errors} Fehler`)
      return res
    },
  },
  {
    // Discord-Rollen nach Rang, Laufbahn, Dienstposten und OE (role_mapping), nur mit Hauptschalter und „Rollen abgleichen“
    name: 'discord:roles',
    staleAfterMs: 15 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db, discord }) {
      if (!discord.botActive || !discord.settings.roleSync) return { skipped: true }
      const res = await syncDiscordRoles(db, discord)
      if (res.applied || res.errors.length) console.info(`[discord:roles] ${res.applied} Rollen geändert${res.truncated ? ' (Rest beim nächsten Takt)' : ''}, ${res.errors.length} Fehler`)
      if (res.errors.length && !res.applied) throw new Error(res.errors.slice(0, 3).join(' | '))
      return { applied: res.applied, truncated: res.truncated, errors: res.errors.length }
    },
  },
  {
    // Missions-Channels: anlegen, Anmeldung offen, 1st/2nd UP, Archiv
    name: 'discord:missions',
    staleAfterMs: 15 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db, discord, siteUrl }, now) {
      if (!discord.botActive || !discord.settings.missions.enabled) return { skipped: true }
      const res = await syncDiscordMissions(db, discord, siteUrl, now)
      if (res.created || res.posted || res.archived || res.renamed || res.errors.length) {
        console.info(`[discord:missions] ${res.created} Channels angelegt, ${res.renamed} umbenannt, ${res.posted} Posts, ${res.archived} archiviert, ${res.stats} Abschlussstatistiken, ${res.errors.length} Fehler`)
      }
      if (res.errors.length && !res.created && !res.posted && !res.archived && !res.renamed) throw new Error(res.errors.slice(0, 3).join(' | '))
      return res
    },
  },
  {
    // Missions-Bingo: Karten zum Beginn, automatische Felder, Runde abschließen, Ergebnis auf Discord (falls an)
    name: 'bingo:tick',
    staleAfterMs: 15 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db, siteUrl }, now) {
      const res = await runBingoTick(db, siteUrl, now)
      if (res.changed.length) await bumpLive(db, res.changed.map(id => `mission:${id}`))
      if (res.dealt || res.finished) console.info(`[bingo:tick] ${res.dealt} Runden ausgeteilt, ${res.finished} abgeschlossen, ${res.posted} auf Discord`)
      return res
    },
  },
  {
    // Arsenal: Rang und Rang_Zahl je SteamID in die Arma-DB (nur Unterschiede; aus = sofort fertig). Ausfall der Arma-DB:
    // Wartezeit wächst bis 30 min, darum großzügig „stale“
    name: 'arma:sync',
    staleAfterMs: 6 * HOUR,
    leaseMs: 5 * MINUTE,
    async run({ db, arma }, now) {
      if (!arma) return null
      const res = await runArmaSync(db, arma, now)
      if (res.written || res.reset || res.moved || res.purged || res.failed) {
        console.info(`[arma:sync] ${res.written} geschrieben, ${res.reset} zurückgesetzt, ${res.moved} umgezogen, ${res.purged} gelöscht, ${res.failed} Fehler`)
      }
      // Punkteshop: gekaufte Items (Spieler-Items) nach dem Rang, damit ein Steam-Wechsel schon umgezogen ist
      const shop = res.skipped ? null : await runShopArma(db, arma, now)
      if (shop && (shop.inserted || shop.updated || shop.removed)) console.info(`[arma:sync] Shop: ${shop.inserted} neu, ${shop.updated} geändert, ${shop.removed} entfernt`)
      return shop ? { ...res, shopInserted: shop.inserted, shopUpdated: shop.updated, shopRemoved: shop.removed } : res
    },
  },
  {
    // AN-05/AN-06: Online-Stand und Servergruppen nach Rang usw. (ausgeschaltet = sofort fertig)
    name: 'teamspeak:sync',
    // Großzügig: Eine Wartung beim TS-Hoster soll das Portal nicht als gestört melden
    staleAfterMs: HOUR,
    leaseMs: 3 * MINUTE,
    async run({ db, teamspeak }, now) {
      const res = await runTeamspeakSync(db, teamspeak, now)
      if (res.added || res.removed) console.info(`[teamspeak:sync] ${res.added} Gruppen gesetzt, ${res.removed} entzogen`)
      return res
    },
  },
  {
    // 05.3 Serverstatus: TeamSpeak, Gameserver, Skilltree und Portal prüfen; Ausfall nach 3 Fehlversuchen, Discord und Glocke
    name: 'status:check',
    staleAfterMs: 10 * MINUTE,
    leaseMs: 2 * MINUTE,
    async run({ db, teamspeak, siteUrl, status }, now) {
      const res = await runStatusCheck(db, status ?? { gameserverAddress: '', skilltreeUrl: '' }, teamspeak, siteUrl, now)
      if (res.posted) console.info(`[status:check] ${res.posted} Meldungen auf Discord`)
      return res
    },
  },
  {
    // AAR-Zeitstaffel: Erinnerung 24 h vor jedem Stufenwechsel an alle mit offenem Feedbackbogen
    name: 'aar:reminders',
    everyMs: 15 * MINUTE,
    staleAfterMs: 2 * HOUR,
    leaseMs: 5 * MINUTE,
    async run({ db }, now) {
      const n = await runFeedbackReminders(db, now)
      if (n) console.info(`[aar:reminders] ${n} Erinnerung(en)`)
      return n
    },
  },
  {
    // Ausbildungscenter: erfüllte Regeln mit Stunden-/Meilenstein-Bedingung einmalig als eigene Freigabe eintragen
    name: 'training:grants',
    staleAfterMs: 15 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db }, now) {
      const n = await applyTrainingGrants(db, {}, now)
      if (n) console.info(`[training:grants] ${n} Freigabe(n) vergeben`)
      return n
    },
  },
  {
    // Skilltree Phase 3: im LMS erreichte Abzeichen/Skills haken zugeordnete Meilensteine ab
    name: 'skilltree:milestones',
    everyMs: 15 * MINUTE,
    staleAfterMs: 2 * HOUR,
    leaseMs: 10 * MINUTE,
    async run({ db, skilltree }, now) {
      if (!skilltree) return null
      const res = await runSkilltreeMilestones(db, skilltree, fetch, now)
      if (res.awarded) console.info(`[skilltree:milestones] ${res.awarded} Meilenstein(e) bei ${res.members} Mitglied(ern), ${res.granted} Freigabe(n)`)
      return res
    },
  },
  {
    // Rücknahmen im LMS: schon eingetragene Skills/Abzeichen einmal am Tag erneut prüfen (Wunsch thehairy 18.12.2026)
    name: 'skilltree:revocations',
    dailyAtUtc: '04:10',
    staleAfterMs: 26 * HOUR,
    leaseMs: 30 * MINUTE,
    async run({ db, skilltree }, now) {
      if (!skilltree) return null
      const res = await runSkilltreeRevocations(db, skilltree, fetch, now)
      if (res.revoked || res.held) console.info(`[skilltree:revocations] ${res.revoked} zurückgenommen, ${res.held} angehalten`)
      return res
    },
  },
  {
    // Skilltree Phase 4: erfüllte Skilltree-Meldungen (Stunden, Einsätze, Meilensteine) einmalig ins LMS melden
    name: 'skilltree:reports',
    everyMs: 5 * MINUTE,
    staleAfterMs: 2 * HOUR,
    leaseMs: 10 * MINUTE,
    async run({ db, skilltree }, now) {
      if (!skilltree) return null
      const res = await runSkilltreeReports(db, skilltree, fetch, now)
      if (res && (res.sent || res.approval || res.errors)) console.info(`[skilltree:reports] ${res.sent} gemeldet, ${res.approval} zur Genehmigung, ${res.errors} Fehler`)
      return res
    },
  },
  {
    // 07 Changelog: Eingang aus GitHub, geplante und „sobald live“ wartende Ausgaben veröffentlichen
    name: 'changelog:tick',
    staleAfterMs: 15 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db, github, siteUrl, secretKey }, now) {
      const res = await runChangelogTick(db, github, siteUrl, now, secretKey ?? '')
      if (res.inbox || res.published) console.info(`[changelog:tick] ${res.inbox} Änderungen im Eingang, ${res.published} Ausgaben veröffentlicht`)
      return res
    },
  },
  {
    // Wünsche: Tickets mit „automatisch umsetzen“ auf Umgesetzt, sobald ihre PRs live sind; liegengebliebene Uploads löschen
    name: 'wishes:ship',
    staleAfterMs: 15 * MINUTE,
    leaseMs: 5 * MINUTE,
    async run({ db, github }, now) {
      const res = await runWishShipTick(db, github, now)
      if (res.shipped || res.purged) console.info(`[wishes:ship] ${res.shipped} Tickets umgesetzt, ${res.purged} alte Uploads gelöscht`)
      return res
    },
  },
  {
    // SA-15: Punkteabbau der Sanktionsmatrix, je abgebautem Vergehen ein Akteneintrag
    name: 'sanctions:decay',
    dailyAtUtc: '03:15',
    staleAfterMs: 26 * HOUR,
    leaseMs: 30 * MINUTE,
    async run({ db }, now) {
      const n = await decayOffenses(db, now)
      if (n) console.info(`[sanctions:decay] ${n} Vergehen vollständig abgebaut`)
      return n
    },
  },
  {
    // Löschfristen aus der Datenschutzerklärung: IP-Adressen nach 90 Tagen, abgelaufene Sitzungen (DS-02),
    // Konto und Akte 12 Monate nach dem Austritt (DS-12), Terminanfragen von Anwärtern nach 90 Tagen
    name: 'privacy:retention',
    dailyAtUtc: '03:30',
    staleAfterMs: 26 * HOUR,
    leaseMs: 30 * MINUTE,
    async run({ db }, now) {
      const ips = await purgeIpAddresses(db, now)
      const former = await purgeFormerMembers(db, now)
      const interviews = await purgeInterviewRequests(db, now)
      if (ips.loginIps || ips.sessions || ips.sessionIps || former || interviews) {
        console.info(`[privacy:retention] ${ips.loginIps} Login-IPs, ${ips.sessions} Sitzungen, ${ips.sessionIps} Sitzungs-IPs, ${former} Ehemalige, ${interviews} Terminanfragen gelöscht`)
      }
      return { ...ips, former, interviews }
    },
  },
  {
    // Einsatz-Galerie: von der Moderation gelöschte Bilder nach den eingestellten Tagen (Standard 7) endgültig entfernen
    name: 'gallery:trash',
    dailyAtUtc: '03:45',
    staleAfterMs: 26 * HOUR,
    leaseMs: 15 * MINUTE,
    async run({ db }, now) {
      const n = await purgeGalleryTrash(db, now)
      if (n) console.info(`[gallery:trash] ${n} Bilder endgültig gelöscht`)
      return n
    },
  },
  {
    // Hochgeladene Dateien, auf die nichts mehr zeigt (Fachzeile per Cascade gelöscht, abgebrochenes Hochladen), nach einem Tag
    name: 'uploads:prune',
    dailyAtUtc: '03:50',
    staleAfterMs: 26 * HOUR,
    leaseMs: 15 * MINUTE,
    async run({ db }, now) {
      const n = await pruneUploads(db, now)
      if (n) console.info(`[uploads:prune] ${n} verwaiste Dateien gelöscht`)
      return n
    },
  },
  {
    // Serverstatus: Messwerte nach 35 Tagen, Meldungen nach einem Jahr
    name: 'status:prune',
    dailyAtUtc: '04:00',
    staleAfterMs: 26 * HOUR,
    leaseMs: 15 * MINUTE,
    async run({ db }, now) {
      const res = await pruneStatus(db, now)
      if (res.samples || res.notices) console.info(`[status:prune] ${res.samples} Messwerte, ${res.notices} Meldungen gelöscht`)
      return res
    },
  },
  {
    // Entwicklerportal › 05 Fehlerprotokoll: einzelne Vorkommen nach 30 Tagen löschen (Gruppen bleiben),
    // „Nach Deploy erwartet“ nach 2 h Ruhe schließen (passiert sonst beim Öffnen der Seite)
    name: 'errors:prune',
    dailyAtUtc: '04:15',
    staleAfterMs: 26 * HOUR,
    leaseMs: 15 * MINUTE,
    async run({ db }, now) {
      const res = await pruneErrorEvents(db, now)
      if (res.events || res.closed) console.info(`[errors:prune] ${res.events} Vorkommen gelöscht, ${res.closed} erwartete Gruppen geschlossen`)
      return res
    },
  },
  {
    // Entwicklerportal › 06 Datenbank: Größe je Tabelle messen (Wachstum, Prognose), Messungen nach gut einem Jahr löschen
    name: 'db:snapshot',
    dailyAtUtc: '04:30',
    staleAfterMs: 26 * HOUR,
    leaseMs: 15 * MINUTE,
    async run({ db }, now) {
      const res = await snapshotDbSizes(db, now)
      if (res.pruned || res.migrations) console.info(`[db:snapshot] ${res.tables} Tabellen gemessen, ${res.pruned} alte Messungen gelöscht, ${res.migrations} Migrationen neu gesehen`)
      return res
    },
  },
  {
    // Entwicklerportal › 06 Datenbank › Protokoll: Einträge nach 180 Tagen löschen
    name: 'db:log-prune',
    dailyAtUtc: '04:45',
    staleAfterMs: 26 * HOUR,
    leaseMs: 15 * MINUTE,
    async run({ db }, now) {
      const res = await pruneQueryLog(db, now)
      if (res.deleted) console.info(`[db:log-prune] ${res.deleted} Protokolleinträge gelöscht`)
      return res
    },
  },
  {
    // Arsenal: nächtlicher Abgleich mit der Arma-DB (Abweichungen zurückschreiben, abgelaufene Spieler-Items löschen)
    name: 'arma:reconcile',
    dailyAtUtc: '04:50',
    staleAfterMs: 26 * HOUR,
    leaseMs: 15 * MINUTE,
    async run({ db, arma }, now) {
      if (!arma) return null
      const res = await runArmaReconcile(db, arma, now)
      if (res.rewritten || res.reset || res.expired) console.info(`[arma:reconcile] ${res.rewritten} Abweichungen, ${res.reset} fremde Ränge zurückgesetzt, ${res.expired} abgelaufene Spieler-Items gelöscht`)
      return res
    },
  },
  {
    // Punkteshop Credits: Slot-Pfand vormerken bzw. freigeben (aus = offene Vormerkungen freigeben, sonst nichts)
    name: 'credits:holds',
    staleAfterMs: 15 * MINUTE,
    leaseMs: 3 * MINUTE,
    async run({ db }, now) {
      const res = await syncSlotHolds(db, now)
      if (res.placed || res.released) console.info(`[credits:holds] ${res.placed} vorgemerkt, ${res.released} freigegeben`)
      return res
    },
  },
  {
    // Punkteshop Credits: Konten eröffnen, Einsätze gegen den Soll-Stand abrechnen (Nachbuchungen), Slot-Pfand nach dem AAR
    name: 'credits:reconcile',
    everyMs: 5 * MINUTE,
    staleAfterMs: HOUR,
    leaseMs: 10 * MINUTE,
    async run({ db }, now) {
      const res = await reconcileCredits(db, now)
      if (res.entries || res.opened || res.slotCharged) console.info(`[credits:reconcile] ${res.opened} Konten eröffnet, ${res.entries} Buchungen (${res.sum}), ${res.slotCharged}× Slot-Pfand einbehalten`)
      // Meilensteine nach jedem abgerechneten AAR (und für neue Konten die Grundstufe)
      const ms = res.entries || res.opened ? await evaluateMilestones(db, now) : null
      if (ms?.paid) console.info(`[credits:reconcile] ${ms.paid} Meilensteine ausgezahlt (${ms.sum})`)
      return { ...res, milestones: ms?.paid ?? 0 }
    },
  },
  {
    // Punkteshop Credits: Meilenstein-Regeln einmal nachts prüfen (Mitgliedsdauer, Ausbildungs-Meilensteine, Nachträge)
    name: 'credits:milestones',
    dailyAtUtc: '03:55',
    staleAfterMs: 26 * HOUR,
    leaseMs: 15 * MINUTE,
    async run({ db }, now) {
      const res = await evaluateMilestones(db, now)
      if (res.paid || res.baselined) console.info(`[credits:milestones] ${res.paid} ausgezahlt (${res.sum}), ${res.baselined} Grundstufen`)
      return res
    },
  },
  {
    // Punkteshop Regler: Monatsabschluss (Zinsen, Verfall, Index-Stand, Preisautomatik); arbeitet nur, wenn der letzte Monat fehlt
    name: 'credits:monthly',
    dailyAtUtc: '04:05',
    staleAfterMs: 26 * HOUR,
    leaseMs: 20 * MINUTE,
    async run({ db }, now) {
      const res = await runMonthlyClose(db, now)
      if (res) console.info(`[credits:monthly] ${res.period}: ${res.interest.count} Zinsen (+${res.interest.sum}), ${res.decay.count} Verfall (−${res.decay.sum}), Index ${res.index ?? '–'}, ${res.priceChanges} Preise`)
      return res
    },
  },
  {
    // Festgeld (FED-13): fällige Anlagen auszahlen (Zinsen buchen, Sperre lösen, ggf. neu anlegen), gegen 4 Uhr Berlin
    name: 'credits:deposits',
    dailyAtUtc: '03:05',
    staleAfterMs: 26 * HOUR,
    leaseMs: 20 * MINUTE,
    async run({ db }, now) {
      const res = await runDeposits(db, now)
      if (res.paid) console.info(`[credits:deposits] ${res.paid} ausgezahlt (+${res.interest}), ${res.renewed} neu angelegt`)
      return res
    },
  },
  {
    // Punkteshop: Bestätigungsfristen, Abos (verlängern, pausieren, ablaufen, fortsetzen, Erinnerung), Warenkorb-Erinnerung
    name: 'shop:tick',
    everyMs: 5 * MINUTE,
    staleAfterMs: HOUR,
    leaseMs: 10 * MINUTE,
    async run({ db }, now) {
      const res = await runShopTick(db, now)
      if (Object.values(res).some(Boolean)) console.info(`[shop:tick] ${JSON.stringify(res)}`)
      return res
    },
  },
  {
    // Punkteshop Credits: Zwischenspeicher Kontostand gegen das Journal prüfen und korrigieren
    name: 'credits:verify',
    dailyAtUtc: '03:40',
    staleAfterMs: 26 * HOUR,
    leaseMs: 10 * MINUTE,
    async run({ db }, now) {
      const res = await verifyBalances(db, now)
      if (res.fixed.length) console.warn(`[credits:verify] ${res.fixed.length} Kontostände korrigiert`)
      return { checked: res.checked, fixed: res.fixed.length }
    },
  },
  {
    // Entwicklerportal › 11 Im Portal: Verlauf je Viertelstunde zählen, Tabs und Spuren nach 30 Minuten löschen
    name: 'presence:tick',
    staleAfterMs: 15 * MINUTE,
    leaseMs: 2 * MINUTE,
    run: ({ db }, now) => presenceTick(db, now),
  },
  {
    // Entwicklerportal › 08: abgelaufene Ansichten als Mitglied schließen und protokollieren, auch ohne weiteren Aufruf
    name: 'dev:view-as',
    staleAfterMs: 15 * MINUTE,
    leaseMs: 2 * MINUTE,
    async run({ db }, now) {
      const n = await closeExpiredViews(db, now)
      if (n) console.info(`[dev:view-as] ${n} abgelaufene Ansicht(en) geschlossen`)
      return n
    },
  },
]

/** Der letzte Termin eines Tagesjobs, der nicht nach `now` liegt */
export function lastSlot(dailyAtUtc: string, now: Date): Date {
  const [h, m] = dailyAtUtc.split(':').map(Number)
  const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, m))
  if (slot > now) slot.setUTCDate(slot.getUTCDate() - 1)
  return slot
}

/** Ist der Job bei diesem Takt dran? Takt-Jobs immer, Tagesjobs, wenn ihr Termin seit dem letzten Erfolg verstrichen ist. */
export function isDue(job: JobDef, state: JobState | undefined, now: Date): boolean {
  if (!job.dailyAtUtc) return !job.everyMs || !state?.lastRunAt || now.getTime() - state.lastRunAt.getTime() >= job.everyMs
  const slot = lastSlot(job.dailyAtUtc, now)
  if (state?.lastOkAt && state.lastOkAt >= slot) return false
  // Nach einem Fehler nicht bei jedem Takt neu versuchen
  if (state?.lastRunAt && state.lastRunAt >= slot && now.getTime() - state.lastRunAt.getTime() < DAILY_RETRY_MS) return false
  return true
}

export interface JobHealth {
  name: string
  lastOk: string | null
  lastError: string | null
  stale: boolean
}

/** „stale“, wenn seit dem letzten Erfolg (ohne Erfolg: seit `since`, z. B. dem Prozessstart) zu viel Zeit verging */
export function jobHealthOf(states: Map<string, JobState>, now: Date, since: Date): JobHealth[] {
  return JOBS.map((job) => {
    const st = states.get(job.name)
    const from = st?.lastOkAt ?? since
    return {
      name: job.name,
      lastOk: st?.lastOkAt?.toISOString() ?? null,
      lastError: st?.lastError ?? null,
      stale: now.getTime() - from.getTime() > job.staleAfterMs,
    }
  })
}

export async function loadJobStates(db: Database): Promise<Map<string, JobState>> {
  const rows = await db.select().from(s.jobRun)
  return new Map(rows.map(r => [r.name, { lastRunAt: r.lastRunAt, lastOkAt: r.lastOkAt, lastError: r.lastError }]))
}

/** Sperre für einen Lauf holen. true = dieser Prozess darf den Job jetzt ausführen. */
export async function acquireJob(db: Database, name: string, now: Date, leaseMs: number): Promise<boolean> {
  await db.insert(s.jobRun).ignore().values({ name })
  const [res] = await db.update(s.jobRun)
    .set({ lockedUntil: new Date(now.getTime() + leaseMs), lastRunAt: now })
    .where(and(eq(s.jobRun.name, name), or(isNull(s.jobRun.lockedUntil), lt(s.jobRun.lockedUntil, now))))
  return res.affectedRows === 1
}

export async function finishJob(db: Database, name: string, error: string | null, now = new Date()) {
  await db.update(s.jobRun)
    .set(error ? { lastError: error.slice(0, 2000), lockedUntil: null } : { lastOkAt: now, lastError: null, lockedUntil: null })
    .where(eq(s.jobRun.name, name))
}

export type JobOutcome
  = | { name: string, status: 'ok', result: unknown, ms: number }
    | { name: string, status: 'error', error: string, ms: number }
    | { name: string, status: 'not-due' | 'locked' }

export interface RunOptions {
  /** auch wenn der Job nicht dran ist (die Sperre gilt trotzdem) */
  force?: boolean
  /** von Hand angestoßen („Jetzt ausführen“), so im Protokoll vermerkt */
  manual?: boolean
}

/** Ein Takt: alle fälligen Jobs nacheinander. Ein Fehler stoppt die übrigen Jobs nicht. Jeder Lauf kommt ins Protokoll. */
export async function runDueJobs(ctx: JobContext, now = new Date(), jobs: JobDef[] = JOBS, opts: RunOptions = {}): Promise<JobOutcome[]> {
  const states = await loadJobStates(ctx.db)
  const out: JobOutcome[] = []
  const log: JobLogRow[] = []
  for (const job of jobs) {
    if (!opts.force && !isDue(job, states.get(job.name), now)) {
      out.push({ name: job.name, status: 'not-due' })
      continue
    }
    if (!await acquireJob(ctx.db, job.name, now, job.leaseMs)) {
      out.push({ name: job.name, status: 'locked' })
      continue
    }
    const startedAt = new Date()
    try {
      const result = await job.run(ctx, now)
      const ms = Date.now() - startedAt.getTime()
      await finishJob(ctx.db, job.name, null)
      out.push({ name: job.name, status: 'ok', result, ms })
      log.push({ job: job.name, startedAt, durationMs: ms, ok: true, manual: opts.manual, result })
    }
    catch (e) {
      const ms = Date.now() - startedAt.getTime()
      const error = e instanceof Error ? e.message : String(e)
      console.error(`[${job.name}] fehlgeschlagen:`, e)
      await finishJob(ctx.db, job.name, error).catch(err => console.error(`[${job.name}] Ergebnis nicht gespeichert:`, err))
      out.push({ name: job.name, status: 'error', error, ms })
      log.push({ job: job.name, startedAt, durationMs: ms, ok: false, manual: opts.manual, error })
    }
  }
  await writeJobLog(ctx.db, log)
  return out
}

/** Der Minutentakt (Nitro-Task oder Cron): Schlag festhalten, dann alle fälligen Jobs */
export async function runTick(ctx: JobContext, source: TickSource, now = new Date()): Promise<JobOutcome[]> {
  await recordTick(ctx.db, source, now)
  return runDueJobs(ctx, now)
}

/**
 * pnpm accounts <befehl>
 *
 *   list                               offene Anfragen und unbestätigte Discord-IDs
 *   link <callsign> <discord-id>       Discord-ID einer Akte eintragen (Person bestätigt beim Login)
 *   accept <anfrage-nr> [callsign]     Anfrage „Konto zuordnen“ annehmen (optional anderes Callsign)
 *   reject <anfrage-nr>                Anfrage ablehnen
 *   unlink <callsign>                  Discord-Verbindung lösen, Sitzungen beenden
 */
import { createDb } from '@eudef/db'
import { acceptClaim, AccountError, linkDiscord, listPending, rejectClaim, unlinkDiscord } from './accounts.ts'

const url = process.env.DATABASE_URL ?? 'mysql://eudef:eudef@127.0.0.1:3306/eudef?allowPublicKeyRetrieval=true'
const [command, ...args] = process.argv.slice(2)
const usage = (await import('node:fs')).readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0]!.replace(/^\/\*\*?|^ \* ?/gm, '').trim()

const fmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'short', timeStyle: 'short' })

const { db, pool } = createDb({ url, connectionLimit: 1 })
try {
  switch (command) {
    case 'list': {
      const { claims, unconfirmed } = await listPending(db)
      console.log(claims.length ? 'Offene Anfragen „Konto zuordnen“:' : 'Keine offenen Anfragen.')
      for (const c of claims) {
        const hint = c.match ? `Akte „${c.match}“ gefunden` : 'keine Akte mit diesem Callsign'
        console.log(`  #${c.id}  ${fmt.format(c.createdAt)}  ${c.discordName} (${c.discordId}) → „${c.callsign}“  [${hint}]`)
      }
      if (unconfirmed.length) {
        console.log('\nEingetragen, noch nicht bestätigt:')
        for (const u of unconfirmed) console.log(`  ${u.callsign}  ${u.discordId}  seit ${fmt.format(u.linkedAt)}`)
      }
      break
    }
    case 'link': {
      const [callsign, discordId] = args
      if (!callsign || !discordId) throw new AccountError('Aufruf: pnpm accounts link <callsign> <discord-id>')
      const m = await linkDiscord(db, { callsign, discordId })
      console.log(`Discord-ID ${discordId} bei „${m.callsign}“ eingetragen. Bei der nächsten Anmeldung fragt das Portal „Bist du das?“.`)
      break
    }
    case 'accept': {
      const id = Number(args[0])
      if (!Number.isInteger(id)) throw new AccountError('Aufruf: pnpm accounts accept <anfrage-nr> [callsign]')
      const { member, claim } = await acceptClaim(db, { claimId: id, callsign: args[1] })
      console.log(`„${claim.discordName}“ ist jetzt mit „${member.callsign}“ verbunden.`)
      break
    }
    case 'reject': {
      const id = Number(args[0])
      if (!Number.isInteger(id)) throw new AccountError('Aufruf: pnpm accounts reject <anfrage-nr>')
      await rejectClaim(db, id)
      console.log(`Anfrage #${id} abgelehnt.`)
      break
    }
    case 'unlink': {
      if (!args[0]) throw new AccountError('Aufruf: pnpm accounts unlink <callsign>')
      const m = await unlinkDiscord(db, args[0])
      console.log(`Discord-Verbindung von „${m.callsign}“ gelöst, Sitzungen beendet.`)
      break
    }
    default:
      console.log(usage)
      if (command) process.exitCode = 1
  }
}
catch (error) {
  if (error instanceof AccountError) {
    console.error(error.message)
    process.exitCode = 1
  }
  else {
    throw error
  }
}
finally {
  await pool.end()
}

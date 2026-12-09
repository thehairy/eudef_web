/** allowed_mentions: Ping-Auswahl und in der Vorlage geschriebene Erwähnungen pingen, eingesetzte Werte nicht */
import { describe, expect, it } from 'vitest'
import { defaultMessageConfigs } from '@eudef/domain'
import { messageBody, pingOnlyBody } from '../../server/lib/discord-bot.ts'
import { buildMessage } from '../../server/lib/discord-messages.ts'

const base = () => defaultMessageConfigs()['personnel.takeover']

describe('Discord: allowed_mentions', () => {
  it('Rolle aus der Auswahl steht in der Nachricht und darf pingen', () => {
    const body = messageBody(buildMessage({ ...base(), ping: 'role', pingRoleId: '111111' }, { name: 'Muster' }))
    expect(body.content).toMatch(/^<@&111111> /)
    expect(body.allowed_mentions).toEqual({ parse: [], roles: ['111111'] })
  })

  it('{ping} setzt den Ping an diese Stelle statt vorne; ohne Ping fällt die Zeile weg', () => {
    const c = { ...base(), ping: 'role' as const, pingRoleId: '111111', text: '{name} ist dabei\n-# {ping}' }
    const body = messageBody(buildMessage(c, { name: 'Muster' }))
    expect(body.content).toBe('Muster ist dabei\n-# <@&111111>')
    expect(body.allowed_mentions).toEqual({ parse: [], roles: ['111111'] })
    expect(messageBody(buildMessage({ ...c, ping: 'none' }, { name: 'Muster' })).content).toBe('Muster ist dabei')
    // V2: angezeigt im Baustein, gepingt wird weiter mit der Nachricht davor
    const v2 = buildMessage({ ...c, format: 'v2', components: [{ type: 10, content: 'Los {ping}' }] }, {})
    expect(v2.components).toEqual([{ type: 10, content: 'Los <@&111111>' }])
    expect(pingOnlyBody(v2)?.content).toBe('<@&111111>')
  })

  it('in die Vorlage geschriebene Rolle, Person und @here pingen; im Wert eingesetzte nicht', () => {
    const c = { ...base(), ping: 'role' as const, pingRoleId: '111111', text: '||<@&222222>|| <@333333> @here {name}' }
    const body = messageBody(buildMessage(c, { name: '<@&444444> @everyone' }))
    expect(body.allowed_mentions.parse).toEqual(['everyone'])
    expect(body.allowed_mentions.roles).toEqual(['111111', '222222'])
    expect(body.allowed_mentions.users).toEqual(['333333'])
  })

  it('Components V2: Pings als eigene Nachricht davor, die V2-Nachricht selbst pingt nicht', () => {
    const c = { ...base(), format: 'v2' as const, ping: 'everyone' as const, components: [{ type: 17 as const, components: [{ type: 10 as const, content: '<@&555555> {name}' }] }] }
    const msg = buildMessage(c, { name: 'Muster' }, { mentionUserIds: ['777777'] })
    expect(pingOnlyBody(msg)).toEqual({ content: '@everyone <@&555555> <@777777>', allowed_mentions: { parse: ['everyone'], roles: ['555555'], users: ['777777'] } })
    const body = messageBody(msg)
    expect(body.allowed_mentions).toEqual({ parse: [] })
    expect(JSON.stringify(body)).not.toContain('@everyone')
    // Ohne Ping keine zusätzliche Nachricht
    expect(pingOnlyBody(buildMessage({ ...c, ping: 'none', components: [{ type: 10 as const, content: '{name}' }] }, { name: 'Muster' }))).toBeNull()
  })

  it('Direktnachricht: nie ein Ping', () => {
    const c = { ...base(), ping: 'everyone' as const, text: '<@&222222> {name}' }
    const body = messageBody(buildMessage(c, { name: 'Muster' }, { dm: true }))
    expect(body.allowed_mentions).toEqual({ parse: [] })
  })
})

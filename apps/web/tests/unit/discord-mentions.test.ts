/** allowed_mentions: Ping-Auswahl und in der Vorlage geschriebene Erwähnungen pingen, eingesetzte Werte nicht */
import { describe, expect, it } from 'vitest'
import { defaultMessageConfigs } from '@eudef/domain'
import { messageBody } from '../../server/lib/discord-bot.ts'
import { buildMessage } from '../../server/lib/discord-messages.ts'

const base = () => defaultMessageConfigs()['personnel.takeover']

describe('Discord: allowed_mentions', () => {
  it('Rolle aus der Auswahl steht in der Nachricht und darf pingen', () => {
    const body = messageBody(buildMessage({ ...base(), ping: 'role', pingRoleId: '111111' }, { name: 'Muster' }))
    expect(body.content).toMatch(/^<@&111111> /)
    expect(body.allowed_mentions).toEqual({ parse: [], roles: ['111111'] })
  })

  it('in die Vorlage geschriebene Rolle, Person und @here pingen; im Wert eingesetzte nicht', () => {
    const c = { ...base(), ping: 'role' as const, pingRoleId: '111111', text: '||<@&222222>|| <@333333> @here {name}' }
    const body = messageBody(buildMessage(c, { name: '<@&444444> @everyone' }))
    expect(body.allowed_mentions.parse).toEqual(['everyone'])
    expect(body.allowed_mentions.roles).toEqual(['111111', '222222'])
    expect(body.allowed_mentions.users).toEqual(['333333'])
  })

  it('Components V2: Erwähnungen in Textbausteinen zählen', () => {
    const c = { ...base(), format: 'v2' as const, components: [{ type: 17 as const, components: [{ type: 10 as const, content: '<@&555555> {name}' }] }] }
    const body = messageBody(buildMessage(c, { name: 'Muster' }))
    expect(body.allowed_mentions).toMatchObject({ roles: ['555555'] })
  })

  it('Direktnachricht: nie ein Ping', () => {
    const c = { ...base(), ping: 'everyone' as const, text: '<@&222222> {name}' }
    const body = messageBody(buildMessage(c, { name: 'Muster' }, { dm: true }))
    expect(body.allowed_mentions).toEqual({ parse: [] })
  })
})

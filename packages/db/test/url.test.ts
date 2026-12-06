import { describe, expect, it } from 'vitest'
import { describeDatabaseUrl, parseDatabaseUrl } from '../src/client.ts'

describe('Datenbank-URL', () => {
  it('zerlegt Benutzer, Passwort, Host, Port, Datenbank und Optionen', () => {
    expect(parseDatabaseUrl('mysql://k1_user:Abc123@10.0.0.5:3306/k1_db?allowPublicKeyRetrieval=true')).toEqual({
      host: '10.0.0.5', port: 3306, database: 'k1_db', user: 'k1_user', password: 'Abc123', allowPublicKeyRetrieval: true,
    })
  })

  it('löst Prozent-Kodierung auf und verträgt ein einzelnes % im Passwort', () => {
    expect(parseDatabaseUrl('mysql://u:a%40b%3Ac@h/d').password).toBe('a@b:c')
    expect(parseDatabaseUrl('mysql://u:50%zz%21@h/d').password).toBe('50%zz!')
    expect(parseDatabaseUrl('mysql://u:p@h/d').port).toBe(3306)
  })

  it('entfernt Leerzeichen und Anführungszeichen um die URL', () => {
    expect(parseDatabaseUrl(' "mysql://u:p@h:3307/d" \n')).toMatchObject({ host: 'h', port: 3307, password: 'p' })
  })

  it('beschreibt die URL ohne Passwort und ohne dessen Länge', () => {
    const d = describeDatabaseUrl('mysql://u:geheim@h:3306/d?allowPublicKeyRetrieval=true')
    expect(d).toBe('u@h:3306/d (Optionen: allowPublicKeyRetrieval)')
    expect(d).not.toContain('geheim')
    expect(describeDatabaseUrl('kaputt')).toContain('keine gültige URL')
  })
})

import { describe, expect, it } from 'vitest'
import { decryptSecret, encryptSecret, SecretKeyError, tryDecryptSecret } from '../../server/lib/secret-box.ts'

const KEY = 'x'.repeat(40)

describe('secret-box', () => {
  it('verschlüsselt und entschlüsselt', () => {
    const box = encryptSecret(KEY, 'Bot-Token.äöü')
    expect(box.startsWith('v1:')).toBe(true)
    expect(box).not.toContain('Bot-Token')
    expect(decryptSecret(KEY, box)).toBe('Bot-Token.äöü')
    expect(encryptSecret(KEY, 'a')).not.toBe(encryptSecret(KEY, 'a'))
  })
  it('verlangt einen Schlüssel mit mindestens 32 Zeichen', () => {
    expect(() => encryptSecret('kurz', 'x')).toThrow(SecretKeyError)
  })
  it('erkennt falschen Schlüssel und Manipulation', () => {
    const box = encryptSecret(KEY, 'geheim')
    expect(() => decryptSecret('y'.repeat(40), box)).toThrow(SecretKeyError)
    const raw = Buffer.from(box.slice(3), 'base64')
    raw[raw.length - 1] ^= 1
    expect(() => decryptSecret(KEY, `v1:${raw.toString('base64')}`)).toThrow(SecretKeyError)
    expect(tryDecryptSecret('y'.repeat(40), box, 'test')).toBe('')
  })
})

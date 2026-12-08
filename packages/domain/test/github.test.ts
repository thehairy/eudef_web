import { describe, expect, it } from 'vitest'
import { githubRefLabel, isBranchName, isGithubThemeColor, parseGithubRepo } from '../src/github.ts'

describe('Entwicklerportal › GitHub', () => {
  it('liest Repos als besitzer/name oder Link', () => {
    expect(parseGithubRepo('muster/mods')).toBe('muster/mods')
    expect(parseGithubRepo(' https://github.com/muster/server-skripte ')).toBe('muster/server-skripte')
    expect(parseGithubRepo('https://github.com/muster/mods.git')).toBe('muster/mods')
    expect(parseGithubRepo('github.com/muster/mods/tree/main/src')).toBe('muster/mods')
    expect(parseGithubRepo('muster/mods//')).toBe('muster/mods')
    expect(parseGithubRepo(`muster/mods${'/'.repeat(50_000)}`)).toBe('muster/mods')
    expect(parseGithubRepo('muster')).toBeNull()
    expect(parseGithubRepo('muster/../x')).toBeNull()
    expect(parseGithubRepo('mus ter/mods')).toBeNull()
  })

  it('prüft Zweignamen grob', () => {
    expect(isBranchName('main')).toBe(true)
    expect(isBranchName('release/2026.12')).toBe(true)
    expect(isBranchName('')).toBe(false)
    expect(isBranchName('a..b')).toBe(false)
    expect(isBranchName('mit leer')).toBe(false)
    expect(isBranchName('/main')).toBe(false)
  })

  it('kürzt Verweise: PR „#12“, Commit 7 Zeichen', () => {
    expect(githubRefLabel('pull', '12')).toBe('#12')
    expect(githubRefLabel('commit', 'a3f9c21b44e0d1c2')).toBe('a3f9c21')
  })

  it('kennt nur die festen Themenfarben', () => {
    expect(isGithubThemeColor('tuerkis')).toBe(true)
    expect(isGithubThemeColor('orange')).toBe(false)
  })
})

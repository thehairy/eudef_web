import { describe, expect, it } from 'vitest'
import { ticketAgo, ticketUpdatedAt } from '../../app/utils/tickets.ts'

const entry = (createdAt: string, editedAt: string | null = null) => ({
  id: 1, type: 'comment' as const, internal: false, body: '', createdAt, editedAt, authorId: null, by: '', fromMember: false,
})
const file = (createdAt: string) => ({ id: 1, name: 'a.png', mime: 'image/png', bytes: 1, internal: false, by: null, createdAt })

describe('ticketAgo', () => {
  const now = new Date('2026-12-17T10:30:00Z').getTime()
  it('zählt minutengenau, dann Stunden und Tage', () => {
    expect(ticketAgo('2026-12-17T10:29:40Z', now)).toBe('gerade eben')
    expect(ticketAgo('2026-12-17T10:27:00Z', now)).toBe('vor 3 Min.')
    expect(ticketAgo('2026-12-17T09:31:00Z', now)).toBe('vor 59 Min.')
    expect(ticketAgo('2026-12-17T05:00:00Z', now)).toBe('vor 5 Std.')
    expect(ticketAgo('2026-12-14T10:00:00Z', now)).toBe('vor 3 T.')
  })
})

describe('ticketUpdatedAt', () => {
  it('nimmt den jüngsten Zeitpunkt aus Einträgen, Bearbeitungen und Dateien', () => {
    const base = { createdAt: '2026-12-01T10:00:00Z', entries: [], files: [] }
    expect(ticketUpdatedAt(base)).toBe('2026-12-01T10:00:00Z')
    expect(ticketUpdatedAt({ ...base, entries: [entry('2026-12-03T10:00:00Z'), entry('2026-12-02T10:00:00Z')] })).toBe('2026-12-03T10:00:00Z')
    expect(ticketUpdatedAt({ ...base, entries: [entry('2026-12-02T10:00:00Z', '2026-12-05T10:00:00Z')] })).toBe('2026-12-05T10:00:00Z')
    expect(ticketUpdatedAt({ ...base, entries: [entry('2026-12-02T10:00:00Z')], files: [file('2026-12-04T10:00:00Z')] })).toBe('2026-12-04T10:00:00Z')
  })
})

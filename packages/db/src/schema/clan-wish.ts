import { type AnyMySqlColumn, index, mysqlEnum, mysqlTable, primaryKey, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, flag, instant, pk } from './_columns.ts'
import { member } from './member.ts'

/*
 * Wunschwand (WUN-51): allgemeine Wünsche an Clan und Server ohne Ticket, für alle sichtbar, mit +1 und Kommentaren.
 * Regeln in @eudef/domain clan-wishes.ts. Gelöschte Mitglieder: Wünsche und Kommentare bleiben ohne Namen (SET NULL),
 * ihre Stimmen fallen weg.
 */

export const CLAN_WISH_STATUS = ['new', 'talk', 'plan', 'done', 'no', 'ticket', 'merged'] as const

export const clanWish = mysqlTable('clan_wish', {
  id: pk(),
  authorId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Kennung aus den Einstellungen (setting clanWishes); leer = ohne Thema */
  topic: varchar({ length: 24 }).notNull().default(''),
  text: varchar({ length: 500 }).notNull(),
  /** „Ohne meinen Namen“: andere sehen „Anonym“, Verwaltende den Namen */
  anonymous: flag(),
  status: mysqlEnum(CLAN_WISH_STATUS).notNull().default('new'),
  statusChangedAt: instant(),
  answer: varchar({ length: 1000 }).notNull().default(''),
  answeredById: fk().references(() => member.id, { onDelete: 'set null' }),
  answeredAt: instant(),
  /** Ausgeblendet mit Grund: nur noch für die Person und Verwaltende sichtbar */
  hidden: flag(),
  hiddenReason: varchar({ length: 256 }).notNull().default(''),
  /** Zusammengeführt in diesen Wunsch */
  mergedIntoId: fk().references((): AnyMySqlColumn => clanWish.id, { onDelete: 'set null' }),
  /** Als Portal-Ticket übernommen, z. B. WUN-61 */
  ticketKey: varchar({ length: 16 }),
  createdAt: createdAt(),
  editedAt: instant(),
}, t => [
  index('clan_wish_author_idx').on(t.authorId),
  index('clan_wish_status_idx').on(t.status, t.createdAt),
])

/** +1: eins je Person und Wunsch */
export const clanWishVote = mysqlTable('clan_wish_vote', {
  wishId: fk().notNull().references(() => clanWish.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  at: createdAt(),
}, t => [primaryKey({ columns: [t.wishId, t.memberId] }), index('clan_wish_vote_member_idx').on(t.memberId)])

export const clanWishComment = mysqlTable('clan_wish_comment', {
  id: pk(),
  wishId: fk().notNull().references(() => clanWish.id, { onDelete: 'cascade' }),
  authorId: fk().references(() => member.id, { onDelete: 'set null' }),
  text: varchar({ length: 300 }).notNull(),
  createdAt: createdAt(),
}, t => [index('clan_wish_comment_wish_idx').on(t.wishId, t.createdAt), index('clan_wish_comment_author_idx').on(t.authorId)])

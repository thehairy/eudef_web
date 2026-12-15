import { boolean, index, int, json, mysqlEnum, mysqlTable, primaryKey, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, fk, flag, instant, pk, updatedAt } from './_columns.ts'
import { member } from './member.ts'
import { operation } from './operation.ts'
import { upload } from './upload.ts'

/*
 * Punkteshop, Paket 2: Credits. Jede Bewegung ist eine Buchung im Journal (credit_entry); korrigiert wird per
 * Gegenbuchung, nie durch Ändern. Der Kontostand ist die Summe des Journals; credit_balance ist nur ein Zwischenspeicher,
 * der in derselben Transaktion gepflegt und nachts gegen das Journal geprüft wird. Regeln in @eudef/domain credits.ts.
 */

/**
 * Credits-Konto eines Mitglieds: Kontostand und Summe der offenen Vormerkungen. Die Zeile entsteht, sobald jemand den Rang
 * „Credits ab Rang“ hat (Konto eröffnet); Quellen zählen erst ab `opened_at` (nichts rückwirkend).
 */
export const creditBalance = mysqlTable('credit_balance', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  balance: int().notNull().default(0),
  held: int().notNull().default(0),
  openedAt: createdAt(),
  updatedAt: createdAt(),
})

/**
 * Buchungsjournal. `source`: Herkunft (participation, role, event, streak, milestone, promotion, aar, feedback, review,
 * sanction, slot, manual, später purchase …). `ref`: Bezug, über den Nachbuchungen gegen den Soll-Stand gerechnet werden
 * (z. B. `op:12` für alles aus einem Einsatz). `dedupe_key` verhindert doppelte Einmal-Buchungen (Beförderung je Rang).
 */
export const creditEntry = mysqlTable('credit_entry', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  amount: int().notNull(),
  source: varchar({ length: 24 }).notNull(),
  ref: varchar({ length: 64 }).notNull().default(''),
  operationId: fk().references(() => operation.id, { onDelete: 'set null' }),
  /** Text im Kontoauszug, z. B. „Einsatz „Nachtfalke“: 3,9 h × 10“ */
  note: varchar({ length: 255 }).notNull().default(''),
  /** Pflichtgrund bei manuellen Buchungen */
  reason: varchar({ length: 512 }).notNull().default(''),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  dedupeKey: varchar({ length: 96 }),
  createdAt: createdAt(),
}, t => [
  index('credit_entry_member_idx').on(t.memberId, t.createdAt),
  index('credit_entry_source_idx').on(t.source, t.createdAt),
  index('credit_entry_ref_idx').on(t.memberId, t.source, t.ref),
  uniqueIndex('credit_entry_dedupe_uq').on(t.dedupeKey),
])

/**
 * Vormerkung: senkt das verfügbare Guthaben, bis sie gebucht (charged) oder freigegeben (released) wird. Art `slot`
 * (Slot-Pfand je Mission, Bezug `mission:<id>`), später Käufe, Anfragen und Geschenke. Je Mitglied, Art und Bezug höchstens eine.
 */
export const creditHold = mysqlTable('credit_hold', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  kind: varchar({ length: 16 }).notNull(),
  ref: varchar({ length: 64 }).notNull(),
  amount: int().notNull(),
  status: mysqlEnum(['open', 'charged', 'released']).notNull().default('open'),
  note: varchar({ length: 255 }).notNull().default(''),
  entryId: fk().references(() => creditEntry.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  resolvedAt: instant(),
}, t => [
  uniqueIndex('credit_hold_uq').on(t.memberId, t.kind, t.ref),
  index('credit_hold_status_idx').on(t.status, t.kind),
])

/**
 * Stände der Credits-Regeln (Sätze, Zusätze, Serien, Beträge, globale Events). Jede Änderung legt einen neuen Stand an;
 * ein Einsatz rechnet dauerhaft mit dem Stand, mit dem er zuerst abgerechnet wurde (credit_operation). So wirkt ein neuer
 * Satz nur auf künftige Einsätze, eine AAR-Änderung bucht aber weiter die Differenz nach.
 */
export const creditConfig = mysqlTable('credit_config', {
  rev: int({ unsigned: true }).primaryKey(),
  value: json().notNull(),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
})

/** Abgerechneter Einsatz: mit welchem Regelstand (credit_config.rev) */
export const creditOperation = mysqlTable('credit_operation', {
  operationId: fk().primaryKey().references(() => operation.id, { onDelete: 'cascade' }),
  rev: int({ unsigned: true }).notNull(),
  bookedAt: createdAt(),
})

/** Meilenstein-Regeln (Paket 2, PR 3): Bedingungen mit UND, Betrag, einmalig oder wiederkehrend */
export const creditRule = mysqlTable('credit_rule', {
  id: pk(),
  name: varchar({ length: 128 }).notNull(),
  conditions: json().notNull(),
  amount: int().notNull(),
  /** Wiederkehrend: jede weitere Schwelle zahlt erneut („alle 100 Stunden“) */
  repeat: flag(),
  active: boolean().notNull().default(true),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
})

/**
 * Erreichte Stufen einer Regel je Mitglied. Die erste Zeile je Regel und Mitglied hält den Stand beim Start fest
 * (`paid` 0, „schon erreicht“); danach bringt jede höhere Stufe den Betrag.
 */
export const creditRuleAward = mysqlTable('credit_rule_award', {
  ruleId: fk().notNull().references(() => creditRule.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  level: int({ unsigned: true }).notNull(),
  paid: int().notNull().default(0),
  at: createdAt(),
}, t => [primaryKey({ columns: [t.ruleId, t.memberId, t.level] })])

/**
 * Festgeld (FED-13): Credits für eine feste Laufzeit angelegt. Gesperrt über eine Vormerkung der Art `deposit` (Bezug
 * `deposit:<id>`), der Kontostand bleibt. Satz in Hundertstel-Prozent (310 = 3,1 %), fest ab dem Anlegen; dazu der
 * Grundzins und der Inflationswert beim Anlegen. Fällig am Kalendertag `due_on` (Berlin), ausgezahlt vom Job credits:deposits.
 */
export const creditDeposit = mysqlTable('credit_deposit', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  amount: int({ unsigned: true }).notNull(),
  days: int({ unsigned: true }).notNull(),
  rateBp: int({ unsigned: true }).notNull(),
  baseBp: int({ unsigned: true }).notNull(),
  /** Quelle der Inflation beim Anlegen (index, prices, money, none) und ihr Wert × 100 */
  source: varchar({ length: 8 }).notNull(),
  valueBp: int({ unsigned: true }),
  /** Zinsen bei Fälligkeit (beim Anlegen festgelegt) */
  interest: int({ unsigned: true }).notNull(),
  /** Gebühr beim vorzeitigen Auflösen */
  fee: int({ unsigned: true }).notNull().default(0),
  startedOn: day().notNull(),
  dueOn: day().notNull(),
  status: mysqlEnum(['open', 'paid', 'early']).notNull().default('open'),
  /** Am Ende automatisch neu anlegen (Betrag + Zinsen, gleiche Laufzeit, Satz von dann) */
  renew: flag(),
  /** Verlängerung von dieser Anlage */
  prevId: fk(),
  createdAt: createdAt(),
  endedAt: instant(),
}, t => [
  index('credit_deposit_member_idx').on(t.memberId, t.status),
  index('credit_deposit_due_idx').on(t.status, t.dueOn),
])

/* ------------------------------------------------------------------ Paket 3: Katalog, Warenkorb, Bibliothek */

/** Freie Tags für Produkte (zum Start Uniform, Waffe, Item) */
export const shopTag = mysqlTable('shop_tag', {
  id: pk(),
  name: varchar({ length: 48 }).notNull().unique(),
  sort: int({ unsigned: true }).notNull().default(0),
})

/**
 * Produkt im Katalog. Bündelt einen oder mehrere Arma-Klassennamen (shop_product_class); ein Kauf schreibt je
 * Klassenname eine Zeile in die Spieler-Items. Preise in ganzen Credits. Regeln: @eudef/domain shop.ts.
 */
export const shopProduct = mysqlTable('shop_product', {
  id: pk(),
  name: varchar({ length: 128 }).notNull(),
  description: text().notNull(),
  /** Produktbild (optional, PNG/JPG/WebP bis 3 MB) in `upload` (Art shop_product) */
  imageUploadId: fk().references(() => upload.id),
  type: mysqlEnum(['permanent', 'subscription', 'seasonal', 'custom', 'service']).notNull(),
  status: mysqlEnum(['active', 'disabled']).notNull().default('active'),
  price: int({ unsigned: true }).notNull(),
  minPrice: int({ unsigned: true }),
  maxPrice: int({ unsigned: true }),
  /** Waffenklassen der Spieler-Items: alle, nur bestimmte, alle außer bestimmten (Pool-Namen, komma-getrennt) */
  scope: mysqlEnum(['alle', 'nur', 'ausser']).notNull().default('alle'),
  scopeClasses: varchar({ length: 255 }).notNull().default(''),
  /** Gilt auch in Missionen, die Spieler-Items abschalten */
  alwaysAllowed: flag(),
  limitPerMember: int({ unsigned: true }),
  stock: int({ unsigned: true }),
  sold: int({ unsigned: true }).notNull().default(0),
  requiresProductId: fk(),
  requiresMode: mysqlEnum(['own', 'bought']).notNull().default('own'),
  confirm: flag(),
  confirmDays: int({ unsigned: true }).notNull().default(3),
  returnable: flag(),
  returnDays: int({ unsigned: true }).notNull().default(7),
  refundMode: mysqlEnum(['pct', 'fixed']).notNull().default('pct'),
  refundValue: int({ unsigned: true }).notNull().default(100),
  periodDays: int({ unsigned: true }),
  /**
   * WUN-35: weitere Abo-Laufzeiten neben der Hauptlaufzeit (periodDays, für sie gilt price). Preis je Laufzeit:
   * price × Tage ÷ periodDays × (1 + pct ÷ 100), gerundet (@eudef/domain subscriptionTerms). null/leer = nur die Hauptlaufzeit.
   */
  periodOptions: json().$type<{ days: number, pct: number }[]>(),
  trialDays: int({ unsigned: true }).notNull().default(0),
  trialOnce: boolean().notNull().default(true),
  resumeMode: mysqlEnum(['auto', 'click']).notNull().default('auto'),
  availableFrom: day(),
  availableTo: day(),
  hiddenOutside: boolean().notNull().default(true),
  /* Anfragen (Paket 4): individuelle Items und Dienstleistungen */
  rejectionFee: int({ unsigned: true }).notNull().default(0),
  requestFee: int({ unsigned: true }).notNull().default(0),
  planningRefundPct: int({ unsigned: true }).notNull().default(50),
  /** null = Shop-Einstellung */
  maxRounds: int({ unsigned: true }),
  deadlineDays: int({ unsigned: true }),
  /** Dienstleistung: zuständige Person; null = jeder mit „Dienstleistungen verwalten“ */
  providerId: fk().references(() => member.id, { onDelete: 'set null' }),
  prioHighMode: mysqlEnum(['pct', 'fixed']).notNull().default('pct'),
  prioHighValue: int({ unsigned: true }).notNull().default(0),
  prioLowMode: mysqlEnum(['pct', 'fixed']).notNull().default('pct'),
  prioLowValue: int({ unsigned: true }).notNull().default(0),
  linkItem: boolean().notNull().default(true),
  sort: int({ unsigned: true }).notNull().default(0),
  /**
   * Paket 6, Marktplatz: Angebot eines Mitglieds (Dienstleistung, Anbieter = Verkäufer). Erscheint nur freigegeben;
   * jede Änderung setzt es zurück auf „wartet“. Ohne Verkäufer (gelöscht) nie sichtbar.
   */
  sellerId: fk().references(() => member.id, { onDelete: 'set null' }),
  marketStatus: mysqlEnum(['pending', 'approved', 'rejected']),
  marketNote: varchar({ length: 512 }).notNull().default(''),
  marketReviewedById: fk().references(() => member.id, { onDelete: 'set null' }),
  marketReviewedAt: instant(),
  /**
   * Paket 6, Regler: Preisautomatik. Der Preis folgt dem Inflationsindex innerhalb von Mindest- und Höchstpreis, gerechnet
   * vom Ausgangspreis und Index (× 100) beim Einschalten bzw. bei der letzten Preisänderung von Hand.
   */
  autoPrice: flag(),
  autoBasePrice: int({ unsigned: true }),
  autoBaseIndex: int({ unsigned: true }),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('shop_product_status_idx').on(t.status, t.type), index('shop_product_seller_idx').on(t.sellerId)])

export const shopProductClass = mysqlTable('shop_product_class', {
  productId: fk().notNull().references(() => shopProduct.id, { onDelete: 'cascade' }),
  className: varchar({ length: 255 }).notNull(),
  sort: int({ unsigned: true }).notNull().default(0),
}, t => [primaryKey({ columns: [t.productId, t.className] })])

export const shopProductTag = mysqlTable('shop_product_tag', {
  productId: fk().notNull().references(() => shopProduct.id, { onDelete: 'cascade' }),
  tagId: fk().notNull().references(() => shopTag.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.productId, t.tagId] }), index('shop_product_tag_tag_idx').on(t.tagId)])

/** Warenkorb; `reminded_at` = einmalige Erinnerung verschickt */
export const shopCartItem = mysqlTable('shop_cart_item', {
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  productId: fk().notNull().references(() => shopProduct.id, { onDelete: 'cascade' }),
  /** Abo: gewählte Laufzeit in Tagen (WUN-35); null = Hauptlaufzeit */
  periodDays: int({ unsigned: true }),
  addedAt: createdAt(),
  remindedAt: instant(),
}, t => [primaryKey({ columns: [t.memberId, t.productId] })])

/**
 * BUG-14: Entwurf eines neuen Produkts (Formular-Stand, automatisch gespeichert wie bei „Mission erstellen“). Gehört genau
 * einer Person; beim Anlegen des Produkts wird er gelöscht.
 */
export const shopProductDraft = mysqlTable('shop_product_draft', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  name: varchar({ length: 128 }).notNull().default(''),
  type: varchar({ length: 16 }).notNull().default(''),
  data: json().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('shop_product_draft_member_idx').on(t.memberId)])

/** Ein Kauf = ein Warenkorb, eine Buchung (alles oder nichts) */
export const shopPurchase = mysqlTable('shop_purchase', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  total: int().notNull(),
  /** Sofort abgebuchter Teil (ohne Bestätigungspflicht) */
  entryId: fk(),
  /** Paket 5: eingelöster Gutschein und Ersparnis gegenüber den Listenpreisen */
  couponId: fk(),
  discount: int().notNull().default(0),
  createdAt: createdAt(),
}, t => [index('shop_purchase_member_idx').on(t.memberId, t.createdAt)])

/**
 * Ein gekauftes Item mit Stand, Ablauf und Abo-Stand. Name, Typ, Klassennamen und Beschränkungen sind beim Kauf
 * festgeschrieben (spätere Änderungen am Produkt gelten nur für neue Käufe).
 */
export const shopPurchaseItem = mysqlTable('shop_purchase_item', {
  id: pk(),
  purchaseId: fk().notNull().references(() => shopPurchase.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  productId: fk().references(() => shopProduct.id, { onDelete: 'set null' }),
  name: varchar({ length: 128 }).notNull(),
  type: mysqlEnum(['permanent', 'subscription', 'seasonal', 'custom', 'service']).notNull(),
  price: int().notNull(),
  /** Paket 5: Listenpreis beim Kauf und was den Preis gesenkt hat (Event, Aktion, Gutschein) */
  listPrice: int(),
  discountNote: varchar({ length: 160 }).notNull().default(''),
  /** Paket 5: Geschenk, aus dem das Item stammt (nicht zurückgebbar) */
  giftId: fk(),
  status: mysqlEnum(['pending', 'active', 'paused', 'expired', 'returned', 'removed', 'rejected', 'unavailable']).notNull(),
  classNames: json().$type<string[]>().notNull(),
  scope: mysqlEnum(['alle', 'nur', 'ausser']).notNull().default('alle'),
  scopeClasses: varchar({ length: 255 }).notNull().default(''),
  alwaysAllowed: flag(),
  /** Abo: Laufzeit dieses Items in Tagen (WUN-35, gilt auch für Verlängerungen); null = Hauptlaufzeit des Produkts */
  periodDays: int({ unsigned: true }),
  /** Abo in der Testphase gekauft */
  trial: flag(),
  autoRenew: boolean().notNull().default(true),
  /** Bestätigungsfrist (Status pending) */
  confirmBy: instant(),
  /** Besitz seit (Kauf bzw. Bestätigung) */
  startedAt: instant(),
  /** Ende der Laufzeit (Abo) */
  expiresAt: instant(),
  pausedAt: instant(),
  endedAt: instant(),
  /** WUN-36: vom Prüfer deaktiviert (bleibt in der Bibliothek, aber nicht im Arsenal), mit Grund */
  disabledAt: instant(),
  disabledNote: varchar({ length: 512 }).notNull().default(''),
  /** Bisher erstattet */
  refunded: int().notNull().default(0),
  noticeAt: instant(),
  /**
   * WUN-65: von einer Person mit „Käufe bestätigen und erstatten“ vergeben (Belohnung, Gewinn), ohne Credits. Vergebenes
   * gibt man nicht zurück; `grant_note` ist der Grund, den die Person in der Bibliothek sieht.
   */
  grantedById: fk().references(() => member.id, { onDelete: 'set null' }),
  grantNote: varchar({ length: 512 }).notNull().default(''),
  createdAt: createdAt(),
}, t => [
  index('shop_purchase_item_member_idx').on(t.memberId, t.status),
  index('shop_purchase_item_product_idx').on(t.productId, t.status),
  index('shop_purchase_item_status_idx').on(t.status, t.expiresAt),
])

/** Kaufprotokoll: nur Anfügen (kein Ändern, kein Löschen über das Portal) */
export const shopPurchaseLog = mysqlTable('shop_purchase_log', {
  id: pk(),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  purchaseId: fk(),
  itemId: fk(),
  action: varchar({ length: 32 }).notNull(),
  actorId: fk().references(() => member.id, { onDelete: 'set null' }),
  amount: int(),
  note: varchar({ length: 512 }).notNull().default(''),
  data: json(),
  at: createdAt(),
}, t => [index('shop_purchase_log_member_idx').on(t.memberId, t.at), index('shop_purchase_log_item_idx').on(t.itemId)])

/**
 * Spiegel der Shop-Zeilen in den Spieler-Items der Arma-DB (zuletzt geschrieben). Der Abgleich vergleicht den Soll-Stand
 * (aktive Items mit Steam-Verknüpfung) mit diesem Spiegel und schreibt nur Unterschiede; fällt die Arma-DB aus, bleibt
 * der Unterschied stehen und wird später geschrieben.
 */
export const shopArmaItem = mysqlTable('shop_arma_item', {
  itemId: fk().notNull().references(() => shopPurchaseItem.id, { onDelete: 'cascade' }),
  className: varchar({ length: 255 }).notNull(),
  steamId: varchar({ length: 32 }).notNull(),
  until: instant(),
  syncedAt: createdAt(),
}, t => [primaryKey({ columns: [t.itemId, t.className] })])

/*
 * Punkteshop, Paket 4: Anfragen (individuelle Items und Dienstleistungen). Gebühren, Runden, Frist und Priorität sind beim
 * Anlegen vom Produkt übernommen; spätere Änderungen am Produkt gelten nur für neue Anfragen.
 */
export const shopRequest = mysqlTable('shop_request', {
  id: pk(),
  kind: mysqlEnum(['custom', 'service']).notNull(),
  productId: fk().references(() => shopProduct.id, { onDelete: 'set null' }),
  productName: varchar({ length: 128 }).notNull(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  /** Zuständig: Dienstleistung = Anbieter; individuell = zuletzt prüfende Person */
  providerId: fk().references(() => member.id, { onDelete: 'set null' }),
  status: mysqlEnum(['open', 'planning', 'working', 'prerelease', 'done', 'rejected', 'cancelled']).notNull().default('open'),
  /** Wer ist am Zug (nur im Stand open) */
  turn: mysqlEnum(['buyer', 'provider']).notNull().default('provider'),
  infoRequested: flag(),
  title: varchar({ length: 128 }).notNull(),
  description: text().notNull(),
  /** Individuell: Klassenname (der Prüfer darf ihn beim Freischalten korrigieren) */
  className: varchar({ length: 255 }).notNull().default(''),
  /** Individuell: vorgeschlagene bzw. vereinbarte Limitierung */
  scope: mysqlEnum(['alle', 'nur', 'ausser']).notNull().default('alle'),
  scopeClasses: varchar({ length: 255 }).notNull().default(''),
  priority: mysqlEnum(['normal', 'high', 'low']).notNull().default('normal'),
  prioMode: mysqlEnum(['pct', 'fixed']).notNull().default('pct'),
  /** Aufschlag (hoch) bzw. Abschlag (niedrig) laut Produkt beim Anlegen */
  prioValue: int({ unsigned: true }).notNull().default(0),
  /** Individuell: Festpreis (vorgemerkt); Dienstleistung: VHB-Preis des Produkts */
  price: int({ unsigned: true }).notNull().default(0),
  /** Dienstleistung: letztes Angebot des Anbieters (ohne Priorität) */
  offerPrice: int({ unsigned: true }),
  offerEstimate: varchar({ length: 128 }).notNull().default(''),
  /** Dienstleistung: letzter Gegenvorschlag des Käufers */
  counterPrice: int({ unsigned: true }),
  /** Dienstleistung: gezahlte Anfragegebühr */
  fee: int({ unsigned: true }).notNull().default(0),
  rejectionFee: int({ unsigned: true }).notNull().default(0),
  refundPct: int({ unsigned: true }).notNull().default(0),
  linkItem: boolean().notNull().default(true),
  /** Abgebuchter Preis (Freischaltung bzw. Zustimmung) */
  paid: int().notNull().default(0),
  refunded: int().notNull().default(0),
  round: int({ unsigned: true }).notNull().default(0),
  maxRounds: int({ unsigned: true }).notNull(),
  deadlineDays: int({ unsigned: true }).notNull(),
  dueAt: instant(),
  remindedAt: instant(),
  /** Freigeschaltetes bzw. verknüpftes Item in der Bibliothek */
  itemId: fk().references(() => shopPurchaseItem.id, { onDelete: 'set null' }),
  /** Paket 5: individuelles Item als Geschenk (beim Freischalten wird daraus ein Geschenk) */
  giftToId: fk().references(() => member.id, { onDelete: 'set null' }),
  giftMessage: varchar({ length: 500 }).notNull().default(''),
  prereleaseUrl: varchar({ length: 512 }).notNull().default(''),
  /** Paket 6, Marktplatz: Gebühr in Prozent (Stand beim Anfragen), Auszahlung an den Anbieter und verlorene Gebühr */
  market: flag(),
  marketFeePct: int({ unsigned: true }).notNull().default(0),
  payout: int().notNull().default(0),
  marketFee: int().notNull().default(0),
  /** Marktplatz: offener Streit (wer ihn gemeldet hat) */
  dispute: mysqlEnum(['buyer', 'provider']),
  disputeAt: instant(),
  closedAt: instant(),
  closeReason: varchar({ length: 512 }).notNull().default(''),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  index('shop_request_member_idx').on(t.memberId, t.status),
  index('shop_request_kind_idx').on(t.kind, t.status, t.dueAt),
  index('shop_request_provider_idx').on(t.providerId, t.status),
  index('shop_request_market_idx').on(t.market, t.status),
])

/** Verlauf einer Anfrage: Kommentare, Angebote, Gegenvorschläge, Limitierungen, Statuswechsel (nur Anfügen) */
export const shopRequestEntry = mysqlTable('shop_request_entry', {
  id: pk(),
  requestId: fk().notNull().references(() => shopRequest.id, { onDelete: 'cascade' }),
  authorId: fk().references(() => member.id, { onDelete: 'set null' }),
  role: mysqlEnum(['buyer', 'provider', 'system']).notNull(),
  kind: varchar({ length: 16 }).notNull(),
  text: text().notNull(),
  price: int(),
  data: json(),
  createdAt: createdAt(),
}, t => [index('shop_request_entry_request_idx').on(t.requestId, t.createdAt)])

/** Zeitplan einer Dienstleistung: Schritte mit Datum und Stand, die der Käufer sieht */
export const shopRequestStep = mysqlTable('shop_request_step', {
  id: pk(),
  requestId: fk().notNull().references(() => shopRequest.id, { onDelete: 'cascade' }),
  title: varchar({ length: 128 }).notNull(),
  dueOn: day(),
  status: mysqlEnum(['open', 'doing', 'done']).notNull().default('open'),
  sort: int({ unsigned: true }).notNull().default(0),
}, t => [index('shop_request_step_request_idx').on(t.requestId, t.sort)])

/*
 * Punkteshop, Paket 5: Events und Aktionen (Rabatte), Gutscheine mit Einlösungen, Geschenke. Verwaltung nur Superuser.
 */
export const shopDiscount = mysqlTable('shop_discount', {
  id: pk(),
  kind: mysqlEnum(['event', 'offer']).notNull(),
  title: varchar({ length: 128 }).notNull(),
  mode: mysqlEnum(['pct', 'price']).notNull().default('pct'),
  value: int({ unsigned: true }).notNull(),
  productIds: json().$type<number[]>().notNull(),
  tagIds: json().$type<number[]>().notNull(),
  types: json().$type<string[]>().notNull(),
  startsAt: instant(),
  endsAt: instant(),
  /** Aktion: Stückzahl (null = unbegrenzt) und verkauft */
  stock: int({ unsigned: true }),
  sold: int({ unsigned: true }).notNull().default(0),
  active: boolean().notNull().default(true),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('shop_discount_active_idx').on(t.active, t.endsAt)])

export const shopCoupon = mysqlTable('shop_coupon', {
  id: pk(),
  code: varchar({ length: 32 }).notNull(),
  title: varchar({ length: 128 }).notNull().default(''),
  mode: mysqlEnum(['pct', 'fixed']).notNull().default('pct'),
  value: int({ unsigned: true }).notNull(),
  productIds: json().$type<number[]>().notNull(),
  tagIds: json().$type<number[]>().notNull(),
  types: json().$type<string[]>().notNull(),
  /** Leer = alle, die den Shop nutzen dürfen */
  memberIds: json().$type<number[]>().notNull(),
  startsAt: instant(),
  endsAt: instant(),
  maxTotal: int({ unsigned: true }),
  maxPerMember: int({ unsigned: true }),
  used: int({ unsigned: true }).notNull().default(0),
  active: boolean().notNull().default(true),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('shop_coupon_code_uq').on(t.code)])

export const shopCouponRedemption = mysqlTable('shop_coupon_redemption', {
  id: pk(),
  couponId: fk().notNull().references(() => shopCoupon.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  purchaseId: fk().references(() => shopPurchase.id, { onDelete: 'set null' }),
  amount: int().notNull(),
  createdAt: createdAt(),
}, t => [index('shop_coupon_redemption_idx').on(t.couponId, t.memberId)])

/** Geschenk: Credits oder ein Item; bis zur Antwort sind die Credits des Schenkers vorgemerkt (Art gift, Bezug gift:<id>) */
export const shopGift = mysqlTable('shop_gift', {
  id: pk(),
  kind: mysqlEnum(['credits', 'item']).notNull(),
  fromId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  toId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  /** Credits: Betrag und Gebühr; Item: Preis (nach Events) */
  amount: int({ unsigned: true }).notNull().default(0),
  fee: int({ unsigned: true }).notNull().default(0),
  productId: fk().references(() => shopProduct.id, { onDelete: 'set null' }),
  name: varchar({ length: 128 }).notNull().default(''),
  type: mysqlEnum(['permanent', 'subscription', 'seasonal', 'custom']),
  classNames: json().$type<string[]>(),
  scope: mysqlEnum(['alle', 'nur', 'ausser']).notNull().default('alle'),
  scopeClasses: varchar({ length: 255 }).notNull().default(''),
  alwaysAllowed: flag(),
  periodDays: int({ unsigned: true }),
  listPrice: int(),
  discountNote: varchar({ length: 160 }).notNull().default(''),
  /** Individuelles Item: die Anfrage des Schenkers */
  requestId: fk().references(() => shopRequest.id, { onDelete: 'set null' }),
  message: varchar({ length: 500 }).notNull().default(''),
  status: mysqlEnum(['open', 'accepted', 'declined', 'expired', 'withdrawn']).notNull().default('open'),
  expiresAt: instant(),
  answeredAt: instant(),
  itemId: fk().references(() => shopPurchaseItem.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, t => [
  index('shop_gift_to_idx').on(t.toId, t.status),
  index('shop_gift_from_idx').on(t.fromId, t.createdAt),
  index('shop_gift_status_idx').on(t.status, t.expiresAt),
])

/*
 * Punkteshop, Paket 6: Spenden. Ein Superuser trägt jeden Eingang ein (Betrag und Gebühr in Cent). Spenden kaufen
 * nichts; sie zählen nur für das Spendenziel. Ohne Mitglied = nicht zugeordnet; namentlich gedankt wird nur mit
 * Zustimmung (named), die das Mitglied selbst ändern kann. Beim Löschen eines Mitglieds bleibt der Betrag ohne Namen.
 */
export const donation = mysqlTable('donation', {
  id: pk(),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  amount: int({ unsigned: true }).notNull(),
  fee: int({ unsigned: true }).notNull().default(0),
  receivedOn: day().notNull(),
  method: mysqlEnum(['paypal', 'transfer', 'other']).notNull().default('paypal'),
  /** z. B. Transaktionsnummer von PayPal; eindeutig, damit nichts doppelt eingetragen wird */
  reference: varchar({ length: 64 }),
  named: flag(),
  note: varchar({ length: 500 }).notNull().default(''),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('donation_reference_uq').on(t.reference),
  index('donation_received_idx').on(t.receivedOn),
  index('donation_member_idx').on(t.memberId),
])

/*
 * Punkteshop, Paket 6: Regler. Monatsabschluss je Kalendermonat (Berlin): Verfall und Zinsen gebucht, Stand des
 * Inflationsindex (Umlauf je Konto gegen den Preis des Bezugs-Items), Preisautomatik. Die Zeile ist zugleich die Marke
 * „Monat erledigt“; Buchungen sind über ihren Schlüssel gegen doppelte Läufe geschützt. Regeln: @eudef/domain credit-regulators.ts.
 */
export const creditPeriod = mysqlTable('credit_period', {
  /** Abgeschlossener Monat „YYYY-MM“ */
  period: varchar({ length: 7 }).primaryKey(),
  accounts: int({ unsigned: true }).notNull().default(0),
  /** Credits im Umlauf und Median je Konto nach Verfall und Zinsen */
  total: int().notNull().default(0),
  median: int().notNull().default(0),
  refProductId: fk().references(() => shopProduct.id, { onDelete: 'set null' }),
  refPrice: int({ unsigned: true }),
  /** Index × 100 (10000 = 100,00); null ohne Bezugs-Item oder Basis */
  indexBp: int({ unsigned: true }),
  decayCount: int({ unsigned: true }).notNull().default(0),
  decaySum: int().notNull().default(0),
  interestCount: int({ unsigned: true }).notNull().default(0),
  interestSum: int().notNull().default(0),
  priceChanges: int({ unsigned: true }).notNull().default(0),
  ranAt: createdAt(),
})

/** Preisverlauf eines Produkts: von Hand, durch die Preisautomatik oder aus einem Vorschlag im Regler-Panel */
export const shopPriceChange = mysqlTable('shop_price_change', {
  id: pk(),
  productId: fk().notNull().references(() => shopProduct.id, { onDelete: 'cascade' }),
  oldPrice: int({ unsigned: true }).notNull(),
  newPrice: int({ unsigned: true }).notNull(),
  source: mysqlEnum(['manual', 'auto', 'suggestion']).notNull(),
  indexBp: int({ unsigned: true }),
  actorId: fk().references(() => member.id, { onDelete: 'set null' }),
  at: createdAt(),
}, t => [index('shop_price_change_product_idx').on(t.productId, t.at), index('shop_price_change_at_idx').on(t.at)])

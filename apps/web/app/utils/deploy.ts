/** Antwort von POST /api/dev/deploy (Anlegen oder Mergen), für Dialog und Seite 02 Deploy */
export interface DeployDone {
  number?: number
  url?: string
  notes?: { entryId: number, count: number } | null
  merged?: boolean
  /** Zahl der gewählten Tickets und, falls das Verbinden scheiterte, warum */
  tickets?: number
  ticketErrors?: string[]
}

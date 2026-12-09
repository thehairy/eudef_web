/** Wer per Discord angeschrieben wird (Mitglieder › Inaktive, Profil) */
export interface ContactTarget {
  id: number
  callsign: string
  lastActiveOn: string | null
  days: number | null
  discord: boolean
  lastContact: { at: string | Date, by: string | null } | null
}

/** Vorlage „Inaktive anschreiben“ und ob sie gerade rausgehen kann */
export interface ContactTemplate { botEnabled: boolean, enabled: boolean, format: string, text: string }

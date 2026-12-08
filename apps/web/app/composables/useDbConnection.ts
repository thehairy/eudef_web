/**
 * 06 Datenbank: gewählte Verbindung (Portal oder Arma 3) steht in der Adresse als ?c=arma. Alle Abfragen des Werkzeugs
 * hängen sie an, Sprünge innerhalb der Seite behalten sie.
 */
export type DbConn = 'portal' | 'arma'
export const DB_CONN_LABEL: Record<DbConn, string> = { portal: 'Portal', arma: 'Arma 3' }

export function useDbConnection() {
  const route = useRoute()
  const conn = computed<DbConn>(() => (route.query.c === 'arma' ? 'arma' : 'portal'))
  /** Abfrage (Adresse oder API) um die Verbindung ergänzen; Portal ist Standard und fehlt deshalb */
  function withConn<T extends Record<string, unknown>>(query: T): T & { c?: DbConn } {
    return conn.value === 'portal' ? query : { ...query, c: conn.value }
  }
  return { conn, withConn }
}

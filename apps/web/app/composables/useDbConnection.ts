/**
 * 06 Datenbank: gewählte Verbindung steht in der Adresse als ?c=<schlüssel> (Portal ohne). Alle Abfragen des Werkzeugs
 * hängen sie an, Sprünge innerhalb der Seite behalten sie. Die Liste der Verbindungen (Portal + im Reiter
 * „Verbindungen“ angelegte) holt die Seite einmal; Umschalter, Protokoll und Änderungen lesen daraus die Namen.
 */
import { DB_CONNECTION_KEY } from '@eudef/domain'

export type DbConn = string

export interface DbConnectionsView {
  canEdit: boolean
  canStore: boolean
  portalRo: { source: 'env' | 'portal' | null, user: string, broken: boolean }
  connections: { key: string, label: string, host: string, port: number, database: string, user: string, broken: boolean }[]
  max: number
  defaults: { host: string, port: number }
}

export const DB_CONNECTIONS_KEY = 'dev-db-connections'

export function useDbConnection() {
  const route = useRoute()
  const conn = computed<DbConn>(() => (typeof route.query.c === 'string' && DB_CONNECTION_KEY.test(route.query.c) ? route.query.c : 'portal'))
  /** Abfrage (Adresse oder API) um die Verbindung ergänzen; Portal ist Standard und fehlt deshalb */
  function withConn<T extends Record<string, unknown>>(query: T): T & { c?: DbConn } {
    return conn.value === 'portal' ? query : { ...query, c: conn.value }
  }
  return { conn, withConn }
}

/** Verbindungen samt Namen; die Seite lädt sie (gleicher Schlüssel), Unterkomponenten lesen mit */
export function useDbConnectionList() {
  const { data: view, refresh } = useFetch<DbConnectionsView>('/api/dev/db/connections', { key: DB_CONNECTIONS_KEY })
  const list = computed(() => [{ key: 'portal', label: 'Portal' }, ...(view.value?.connections ?? []).map(c => ({ key: c.key, label: c.label }))])
  const labelOf = (key: string) => list.value.find(c => c.key === key)?.label ?? key
  return { view, list, labelOf, refresh }
}

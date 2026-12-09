/**
 * Zahl der Abstürze, die dieser Tab ans Fehlerprotokoll gemeldet hat (plugins/error-log.client.ts zählt hoch).
 * Der Herzschlag schickt sie mit, damit Entwicklerportal › 11 Im Portal „Fehler in dieser Sitzung“ zeigen kann.
 */
let reported = 0
export const countReportedError = () => void reported++
export const reportedErrors = () => reported

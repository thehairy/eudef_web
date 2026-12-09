/*
 * Entwicklerportal › 11 Im Portal: welcher Reiter gerade offen ist. Jede EuTabs-Leiste meldet hier ihren gewählten
 * Reiter an (nur im Browser), der Herzschlag schickt sie verbunden als „Briefing › Funkplan“ mit. So muss keine Seite
 * selbst etwas tun; Reiter in Schubladen und Dialogen schalten sich mit `presence: false` ab.
 */
interface TabEntry { id: string, label: string }

export function usePresenceTabs() {
  return useState<TabEntry[]>('presence-tabs', () => [])
}

/** Reiter ohne Zähler („Vorkommen (3)“ → „Vorkommen“), mit Nummer, wenn die Leiste eine hat */
export function presenceTabLabel(item: { label: string, num?: string } | undefined): string {
  if (!item) return ''
  const label = item.label.replace(/\s*\(\d+\)\s*$/, '').replace(/\s+\d+$/, '').trim()
  return item.num ? `${item.num} ${label}` : label
}

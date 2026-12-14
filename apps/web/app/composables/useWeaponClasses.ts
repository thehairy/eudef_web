/*
 * Waffenklassen für Limitierungen (Shop-Produkte, Anfragen, Spieler-Items): vor der Umstellung auf die neue
 * Arsenal-Struktur die festen zehn, danach die Klassen aus der Tabelle Waffenklassen (/api/weapon-classes).
 * `withSelected` hängt schon gewählte Klassen an, die es nicht mehr gibt (zum Abwählen); `known` prüft eine Klasse.
 */
export function useWeaponClasses() {
  const { data } = useFetch('/api/weapon-classes', { key: 'weapon-classes', dedupe: 'defer' })
  const classes = computed<string[]>(() => data.value?.classes ?? [])
  const known = (c: string) => !data.value || classes.value.includes(c)
  const withSelected = (selected: readonly string[]) => [...classes.value, ...selected.filter(c => !classes.value.includes(c))]
  return { classes, known, withSelected }
}

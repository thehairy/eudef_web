/**
 * Schlüssel einer Rolle wie in der Demo (`Component.rkey`): klein, ohne Umlaute, Leer- und Satzzeichen.
 * „Stv. GrpFhr.“ → „stvgrpfhr“. Zwei Rollen mit gleichem Schlüssel gelten als dieselbe Rolle.
 */
export function roleKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 64)
}

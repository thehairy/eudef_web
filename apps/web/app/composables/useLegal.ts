/**
 * Angaben für Impressum und Datenschutz aus der Laufzeit-Konfiguration (NUXT_PUBLIC_LEGAL_*).
 * Echte Namen und Anschriften stehen nur in der .env des Servers, nie im öffentlichen Repo.
 */
export interface LegalInfo {
  name: string
  representative: string
  street: string
  city: string
  country: string
  email: string
  phone: string
  register: string
  hostingLocation: string
  /** Tage, nach denen Server-Logs mit IP-Adressen gelöscht werden (DS-11); hängt vom Hosting ab */
  serverLogDays: string
}

/** Pflichtangaben: fehlt eine, zeigen die Seiten den Entwurfs-Hinweis */
export const REQUIRED_LEGAL_FIELDS = ['name', 'street', 'city', 'email', 'hostingLocation'] as const

export function legalFromConfig(raw: Partial<Record<keyof LegalInfo, unknown>> | undefined): LegalInfo {
  const v = (k: keyof LegalInfo) => String(raw?.[k] ?? '').trim()
  return {
    name: v('name'),
    representative: v('representative'),
    street: v('street'),
    city: v('city'),
    country: v('country') || 'Deutschland',
    email: v('email'),
    phone: v('phone'),
    register: v('register'),
    hostingLocation: v('hostingLocation') || 'Deutschland',
    serverLogDays: /^\d+$/.test(v('serverLogDays')) ? v('serverLogDays') : '7',
  }
}

export function missingLegalFields(info: LegalInfo): string[] {
  return REQUIRED_LEGAL_FIELDS.filter(k => !info[k])
}

export function useLegal() {
  const info = legalFromConfig(useRuntimeConfig().public.legal as Partial<Record<keyof LegalInfo, unknown>>)
  return { info, missing: missingLegalFields(info), complete: missingLegalFields(info).length === 0 }
}

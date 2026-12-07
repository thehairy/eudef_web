/*
 * Lagekarte im Briefing über PLANOPS (maps.plan-ops.fr, Open Source jetelain/Arma3TacMap). Gezeichnet wird weiter
 * dort; das Portal speichert nur den Nur-lesen-Link (und optional den Bearbeiten-Link) und baut daraus die
 * Adressen für Vorschaubild, Vollbild und eingebettete Live-Karte. PLANOPS prüft den Token selbst
 * (`ReadOnlyToken == t`), eine Anmeldung braucht der Betrachter nicht.
 *
 * Adressen laut PLANOPS-Quelltext (HomeController):
 *   /ViewMap/<id>?t=<token>                    Ansicht
 *   /ViewMap/<id>/LiveFullScreen?t=<token>     Live-Karte im Vollbild (für die Einbettung gedacht)
 *   /ViewMap/<id>/FullScreen?t=<token>&phase=n statische Karte einer Phase
 *   /ViewMap/<id>/Preview/<size>?t=<token>&phase=n  Vorschaubild 256/512 (PNG), 1024/2048 (JPEG)
 *   /EditMap/<id>?t=<token>                    Bearbeiten
 */

export const PLANOPS_ORIGIN = 'https://maps.plan-ops.fr'
export const PLANOPS_PREVIEW_SIZES = [256, 512, 1024, 2048] as const
export type PlanopsPreviewSize = (typeof PLANOPS_PREVIEW_SIZES)[number]

export interface PlanopsRef { id: number, token: string }

/** Lagekarte im Briefing (`briefing.data.map`) */
export interface BriefingMap {
  /** Nur-lesen-Link, bereinigt auf `/ViewMap/<id>?t=<token>` */
  view: string
  /** Bearbeiten-Link; sehen nur, wer das Briefing bearbeiten darf */
  edit?: string
  /** Vorschaubild auch in der Gastansicht zeigen */
  guest?: boolean
}

const HOSTS = new Set(['maps.plan-ops.fr', 'plan-ops.fr', 'www.plan-ops.fr'])
const TOKEN = /^[\w-]{4,128}$/

/**
 * Link aus PLANOPS lesen. Erkannt werden alle Ansichts-Adressen (ViewMap, FullScreen, LiveFullScreen, Preview)
 * bzw. mit `kind: 'edit'` die Bearbeiten-Adresse. Ohne Token gibt es nichts, weil die Karte sonst nur mit
 * PLANOPS-Anmeldung sichtbar ist.
 */
export function parsePlanopsLink(input: string, kind: 'view' | 'edit' = 'view'): PlanopsRef | null {
  const raw = input.trim()
  if (!raw) return null
  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
  }
  catch {
    return null
  }
  if (!HOSTS.has(u.hostname.toLowerCase())) return null
  const re = kind === 'edit' ? /^\/EditMap\/(\d{1,9})\/?$/i : /^\/ViewMap\/(\d{1,9})(?:\/(?:FullScreen|LiveFullScreen|Preview(?:\/\d+)?))?\/?$/i
  const m = re.exec(u.pathname)
  const token = u.searchParams.get('t') ?? ''
  if (!m || !TOKEN.test(token)) return null
  return { id: Number(m[1]), token }
}

const q = (r: PlanopsRef, extra: Record<string, string | number | null | undefined> = {}) => {
  const p = new URLSearchParams({ t: r.token })
  for (const [k, v] of Object.entries(extra)) if (v !== null && v !== undefined) p.set(k, String(v))
  return p.toString()
}

export const planopsViewUrl = (r: PlanopsRef) => `${PLANOPS_ORIGIN}/ViewMap/${r.id}?${q(r)}`
export const planopsEditUrl = (r: PlanopsRef) => `${PLANOPS_ORIGIN}/EditMap/${r.id}?${q(r)}`
/** Live-Karte zum Einbetten; mit Phase die statische Karte dieser Phase (PLANOPS kennt Phase nur dort) */
export const planopsEmbedUrl = (r: PlanopsRef, phase?: number | null) => phase === null || phase === undefined
  ? `${PLANOPS_ORIGIN}/ViewMap/${r.id}/LiveFullScreen?${q(r)}`
  : `${PLANOPS_ORIGIN}/ViewMap/${r.id}/FullScreen?${q(r, { phase })}`
export const planopsPreviewUrl = (r: PlanopsRef, size: PlanopsPreviewSize = 1024, phase?: number | null) =>
  `${PLANOPS_ORIGIN}/ViewMap/${r.id}/Preview/${size}?${q(r, { phase })}`

/** PLANOPS-Phase: ganze Zahl 0–99 (PLANOPS beginnt bei 0), leer = Gesamtkarte */
export function normalizeMapPhase(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).trim())
  return Number.isInteger(n) && n >= 0 && n <= 99 ? n : null
}

/** Eingabe bereinigen; ungültige Links fallen weg (Fehlermeldung über `briefingMapErrors`) */
export function normalizeBriefingMap(v: unknown): BriefingMap | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  const view = typeof o.view === 'string' ? parsePlanopsLink(o.view) : null
  if (!view) return undefined
  const edit = typeof o.edit === 'string' ? parsePlanopsLink(o.edit, 'edit') : null
  return { view: planopsViewUrl(view), ...(edit ? { edit: planopsEditUrl(edit) } : {}), ...(o.guest === true ? { guest: true } : {}) }
}

/** Fehler zum Speichern: Link eingetragen, aber nicht lesbar */
export function briefingMapErrors(v: unknown): string[] {
  if (!v || typeof v !== 'object') return []
  const o = v as Record<string, unknown>
  const out: string[] = []
  const view = typeof o.view === 'string' ? o.view.trim() : ''
  const edit = typeof o.edit === 'string' ? o.edit.trim() : ''
  if (view && !parsePlanopsLink(view)) {
    out.push(parsePlanopsLink(view, 'edit')
      ? 'Lagekarte: Das ist der Bearbeiten-Link. Bitte den Nur-lesen-Link aus PLANOPS („Teilen“) einfügen.'
      : 'Lagekarte: Der Link wird nicht erkannt. Erwartet wird https://maps.plan-ops.fr/ViewMap/<Nummer>?t=<Token>.')
  }
  if (edit && !parsePlanopsLink(edit, 'edit')) out.push('Lagekarte: Der Bearbeiten-Link wird nicht erkannt (https://maps.plan-ops.fr/EditMap/<Nummer>?t=<Token>).')
  if (!view && edit) out.push('Lagekarte: Ohne Nur-lesen-Link sehen Mitglieder die Karte nicht.')
  if (view && edit) {
    const a = parsePlanopsLink(view)
    const b = parsePlanopsLink(edit, 'edit')
    if (a && b && a.id !== b.id) out.push('Lagekarte: Nur-lesen-Link und Bearbeiten-Link gehören zu verschiedenen Karten.')
  }
  return out
}

/** Für Mitglieder, die das Briefing nicht bearbeiten: ohne Bearbeiten-Link */
export function mapForViewer(m: BriefingMap | undefined, canEdit: boolean): BriefingMap | undefined {
  if (!m) return undefined
  if (canEdit) return m
  const { edit: _edit, ...rest } = m
  return rest
}

/** Phasen-Chips: Gesamtkarte und jede Briefing-Phase mit PLANOPS-Phase */
export function mapPhaseChips(phases: readonly { name: string, mapPhase?: number | null }[]): { label: string, phase: number | null }[] {
  const out: { label: string, phase: number | null }[] = [{ label: 'Gesamt', phase: null }]
  phases.forEach((p, i) => {
    if (p.mapPhase === null || p.mapPhase === undefined) return
    out.push({ label: p.name.trim() || `Phase ${i + 1}`, phase: p.mapPhase })
  })
  return out
}

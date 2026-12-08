import type { PermissionKey } from './permissions.ts'

/**
 * Was jemand im Dossier einer Person sehen und tun darf (Funktionsdokumentation 04 Profil / Dossier).
 * Der Server liefert nur, was hier erlaubt ist; die Oberfläche blendet nach denselben Regeln aus.
 */

export type DossierTab = 'ov' | 'ops' | 'fb' | 'akte' | 'qual' | 'ausb' | 'notes' | 'anw' | 'adm'

export interface DossierAccess {
  /** Eigenes Dossier */
  self: boolean
  /** Eigene Dienstakte gesperrt (eigenes Dossier, kein Superuser) */
  ownLocked: boolean
  tabs: DossierTab[]
  /** Reiter Verwaltung (DO-10) */
  admin: boolean
  /** Blöcke der Verwaltung, je mit eigenem Recht */
  can: {
    career: boolean
    unlock: boolean
    discord: boolean
    rank: boolean
    hours: boolean
    records: boolean
    sanction: boolean
    notes: boolean
    leaveDecide: boolean
    onboard: boolean
    /** Meilensteine abhaken (Reiter Ausbildungen); nicht bei sich selbst, außer Superuser */
    milestones: boolean
  }
  /** Sichtbarkeit sensibler Inhalte (DS-09) */
  see: {
    /** Sanktionen und Dienstakte: fremde nur mit Recht, die eigene immer, aber nur lesend (DO-07, DO-14; Superuser dürfen bearbeiten) */
    sanctions: boolean
    notes: boolean
    /** Feedback an diese Person (Inhalt) */
    personFeedback: boolean
    /** Wer Feedback geschrieben hat */
    feedbackNames: boolean
    /** Gründe von Abmeldungen */
    absenceReasons: boolean
    /** Urlaub der Person */
    leave: boolean
    /** Discord-Verknüpfung */
    discord: boolean
  }
}

const PERSON_RIGHTS: PermissionKey[] = ['person.sanction', 'person.career', 'person.unlock', 'person.hours', 'person.records', 'promo.direct', 'person.discord']
const SANCTION_LEVEL_RIGHTS: PermissionKey[] = ['sanc.kpf', 'sanc.stv', 'sanc.zeus', 'sanc.zgf']

/**
 * Regeln der Demo (vmBase/vmProfile):
 * - Verwaltung, wenn mindestens ein Personal-Recht oder eine Sanktionsebene.
 * - Interne Notizen nur mit „Interne Notizen lesen & schreiben“, auch bei der eigenen Person (DO-09).
 * - Die eigene Dienstakte sieht jeder (nur lesend), fremde nur mit „Sanktionen in Dienstakten einsehen“.
 * - Bei sich selbst gehen Akteneinträge und Sanktionen nicht, auch mit Recht (DO-14). Ausnahme: Superuser.
 */
export function dossierAccess(perms: readonly PermissionKey[], self: boolean, superuser = false): DossierAccess {
  const ownLocked = ownDossierLocked(self, superuser)
  const has = (k: PermissionKey) => perms.includes(k)
  const admin = PERSON_RIGHTS.some(has) || SANCTION_LEVEL_RIGHTS.some(has)
  const tabs: DossierTab[] = ['ov', 'ops', 'fb']
  // Die eigene Dienstakte ist immer lesbar, fremde nur mit „Sanktionen in Dienstakten einsehen“
  if (self || has('person.sanctions')) tabs.push('akte')
  tabs.push('qual', 'ausb')
  if (has('person.notes')) tabs.push('notes')
  // Anwesenheit für Gesprächstermine mit Anwärtern: nur im eigenen Profil
  if (self && has('member.onboard')) tabs.push('anw')
  if (admin) tabs.push('adm')
  return {
    self,
    ownLocked,
    tabs,
    admin,
    can: {
      career: has('person.career'),
      unlock: has('person.unlock'),
      discord: has('person.discord'),
      rank: has('promo.direct'),
      hours: has('person.hours'),
      records: has('person.records') && !ownLocked,
      sanction: (has('person.sanction') || SANCTION_LEVEL_RIGHTS.some(has)) && !ownLocked,
      notes: has('person.notes'),
      leaveDecide: has('person.leave'),
      onboard: has('member.onboard'),
      milestones: has('training.milestones') && !ownLocked,
    },
    see: {
      sanctions: self || has('person.sanctions'),
      notes: has('person.notes'),
      personFeedback: self || has('feedback.view'),
      feedbackNames: has('feedback.view'),
      absenceReasons: self || has('signup.offConfirm'),
      leave: self || has('person.leave'),
      discord: self || has('person.discord'),
    },
  }
}

/** Die eigene Dienstakte (Einträge, Korrekturen, Sanktionen, Entlassung) ist gesperrt – außer für Superuser */
export function ownDossierLocked(self: boolean, superuser = false): boolean {
  return self && !superuser
}

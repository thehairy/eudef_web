/* Funkplan auf der Einsatzseite: Form, die der Server in `briefing.radio` liefert (server/lib/mission-view.ts radioView) */
import type { ListRadio, RadioCard, RadioDevice, RadioPlanNet, RadioSetting } from '@eudef/domain'

export interface RadioView {
  nets: (RadioPlanNet & { lead: string })[]
  conflicts: string[]
  devices: RadioDevice[]
  list: ListRadio
  teams: { key: string, name: string, zeus: boolean, lr: string | null, reportsTo: string, reportsToLabel: string | null }[]
  canEditAll: boolean
  editGroups: string[]
  template: Record<string, RadioSetting>
  card: RadioCard | null
}

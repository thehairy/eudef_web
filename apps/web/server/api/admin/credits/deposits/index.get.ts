import { adminDepositView } from '../../../../lib/credit-deposits'

/** Adminpanel › Shop › Credits › Festgeld: Einstellungen, Inflationswerte, Übersicht (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return adminDepositView(useDb())
})

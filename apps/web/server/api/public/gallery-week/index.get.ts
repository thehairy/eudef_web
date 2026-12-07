import { publicWeekly } from '../../../lib/gallery'

/** Bild der Woche für die öffentliche Startseite, nur wenn im Adminpanel freigegeben (Standard aus) */
export default defineEventHandler(async () => publicWeekly(useDb()))

import { GALLERY_IMAGE } from '@eudef/domain'
import { z } from 'zod'
import { uploadImage } from '../../../lib/gallery'

// Base64 der verkleinerten Fassungen; die genauen Grenzen prüft die Server-Funktion
const b64 = (bytes: number) => z.string().min(1).max(Math.ceil(bytes * 4 / 3) + 16)
const Body = z.object({
  title: z.string().max(GALLERY_IMAGE.titleMax).default(''),
  phase: z.string().max(64).default(''),
  tags: z.array(z.number().int().positive()).max(60).default([]),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  large: b64(GALLERY_IMAGE.maxLargeBytes),
  thumb: b64(GALLERY_IMAGE.maxThumbBytes),
})

/** Bild zur Mission hochladen (Teilnehmer und Zeus, ab Missionsbeginn bis n Tage nach dem AAR) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => uploadImage(useDb(), viewerOf(auth), idParam(event), body))
})

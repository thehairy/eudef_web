import { GALLERY_DELETE_REASONS, GALLERY_IMAGE, GALLERY_REPORT_REASONS } from '@eudef/domain'
import { z } from 'zod'
import { galleryAction } from '../../../lib/gallery'

const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]
const Note = z.string().max(GALLERY_IMAGE.noteMax).optional()
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('vote'), on: z.boolean() }),
  z.object({ action: z.literal('like'), on: z.boolean() }),
  z.object({ action: z.literal('report'), reason: z.enum(keys(GALLERY_REPORT_REASONS)), note: Note }),
  z.object({ action: z.literal('untagSelf') }),
  z.object({ action: z.literal('tags'), memberIds: z.array(z.number().int().positive()).max(60) }),
  z.object({ action: z.literal('edit'), title: z.string().max(GALLERY_IMAGE.titleMax), phase: z.string().max(64).default('') }),
  z.object({ action: z.literal('deleteOwn') }),
  z.object({ action: z.literal('delete'), reason: z.enum(keys(GALLERY_DELETE_REASONS)), note: Note }),
  z.object({ action: z.literal('release') }),
  z.object({ action: z.literal('restore') }),
  z.object({ action: z.literal('purge') }),
  z.object({ action: z.literal('untag'), memberId: z.number().int().positive() }),
])

/** Aktionen an einem Bild: Stimme, Gefällt mir, Melden, Markierungen, Bearbeiten, Löschen; Moderation (gallery.moderate) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => galleryAction(useDb(), viewerOf(auth), idParam(event), body))
})

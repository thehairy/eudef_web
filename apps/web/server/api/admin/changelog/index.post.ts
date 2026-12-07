import { z } from 'zod'
import {
  ChangelogEntryInput, createChangelogDraft, deleteChangelogEntry, postChangelogToDiscord, publishChangelogEntry,
  PublishInput, saveChangelogEntry, unpublishChangelogEntry, unscheduleChangelogEntry,
} from '../../../lib/changelog'
import { allLiveIn, githubReady } from '../../../lib/changelog-github'
import { loadPullList } from '../../../lib/github'

const id = z.number().int().positive()
const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('create'), title: z.string().trim().min(1).max(160).optional() }),
  z.object({ op: z.literal('save'), id, entry: ChangelogEntryInput }),
  z.object({ op: z.literal('delete'), id }),
  z.object({ op: z.literal('publish'), id, publish: PublishInput }),
  z.object({ op: z.literal('unschedule'), id }),
  z.object({ op: z.literal('unpublish'), id }),
  /* In den Changelog-Channel auf Discord posten (auch erneut) */
  z.object({ op: z.literal('discord'), id }),
])

/** 07.1 Redaktion: Ausgaben anlegen, speichern, veröffentlichen (Recht „Changelog pflegen“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'changelog.edit')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const actor = actorOf(auth)
  const siteUrl = String(useRuntimeConfig().public.siteUrl ?? '')
  return runService(async () => {
    switch (body.op) {
      case 'create': return createChangelogDraft(db, actor, new Date(), body.title)
      case 'save': return saveChangelogEntry(db, actor, body.id, body.entry)
      case 'delete': return deleteChangelogEntry(db, actor, body.id)
      case 'publish': {
        const cfg = githubConfig(event)
        const allLive = async (prs: number[]) => {
          if (!githubReady(cfg)) return null
          try {
            return await allLiveIn(await loadPullList(cfg))(prs)
          }
          catch {
            return null
          }
        }
        return publishChangelogEntry(db, actor, body.id, body.publish, { siteUrl, allLive })
      }
      case 'unschedule': return unscheduleChangelogEntry(db, actor, body.id)
      case 'unpublish': return unpublishChangelogEntry(db, actor, body.id)
      case 'discord': return postChangelogToDiscord(db, actor, body.id, siteUrl)
    }
  })
})

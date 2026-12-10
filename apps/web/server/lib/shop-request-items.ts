/**
 * WUN-36: freigeschaltete individuelle Items einzeln deaktivieren, wieder aktivieren und löschen (Recht „Individuelle
 * Items prüfen“). Deaktiviert bleibt das Item in der Bibliothek, fehlt aber nach dem nächsten Abgleich im Arsenal
 * (shop-arma.ts lässt es aus). Löschen beendet das Item als „Entfernt“ mit frei wählbarer Erstattung bis zum gezahlten
 * Preis an den Käufer der Anfrage (bei einem Geschenk der Schenker); ein noch offenes Geschenk wird zurückgezogen. Die
 * Anfrage, ihr Verlauf und das Kaufprotokoll bleiben. Eigene Datei, weil sie Bibliothek und Anfragen verbindet
 * (shop-library.ts importiert shop-requests.ts).
 */
import { and, eq, inArray, isNotNull, isNull, schema as s, sql } from '@eudef/db'
import { formatCredits, OWNED_STATUSES } from '@eudef/domain'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { logPurchase } from './shop.ts'
import { withdrawRequestGift } from './shop-gifts.ts'
import { removeItem } from './shop-library.ts'
import { shopNotify } from './shop-notify.ts'
import { addEntry, requestOf, type RequestActor, unlockedOf } from './shop-requests.ts'

export const ITEM_STATE_ACTIONS = ['disable', 'enable', 'remove'] as const
export interface ItemStateInput { action: (typeof ITEM_STATE_ACTIONS)[number], reason?: string, refund?: number }

const LIBRARY = '/portal/bibliothek?reiter=items'
const affected = (res: unknown) => (res as [{ affectedRows: number }])[0].affectedRows

export async function setUnlockedItemState(db: Db, actor: RequestActor, id: number, input: ItemStateInput, now = new Date()) {
  if (!actor.isSuperuser && !actor.permissions.includes('shop.custom')) throw new ServiceError('Fehlende Berechtigung', 403)
  const r = await requestOf(db, id)
  if (r.kind !== 'custom' || r.status !== 'done') throw new ServiceError('Das geht nur bei freigeschalteten individuellen Items.', 409)
  const reason = (input.reason ?? '').trim().slice(0, 500)
  const needReason = () => {
    if (reason.length < 3) throw new ServiceError('Bitte einen Grund angeben.', 400)
  }
  const me = { authorId: actor.id, role: 'provider' as const }
  const t = `„${r.title}“`
  const u = await unlockedOf(db, r)

  // Noch offenes Geschenk: es gibt kein Item, Löschen zieht das Geschenk zurück (nichts war abgebucht)
  if (!u.item) {
    if (u.gift?.status !== 'open') throw new ServiceError('Zu dieser Anfrage gibt es kein Item (mehr).', 409)
    if (input.action !== 'remove') throw new ServiceError('Das Geschenk ist noch nicht angenommen; es lässt sich nur löschen.', 409)
    needReason()
    await withdrawRequestGift(db, actor.id, u.gift.id, `Grund: ${reason}`, now)
    await addEntry(db, r.id, { ...me, kind: 'remove', text: `Gelöscht, bevor das Geschenk angenommen war: ${reason}. Die vorgemerkten Credits sind wieder frei.` }, now)
    await shopNotify(db, [r.memberId], { title: 'Individuelles Item gelöscht', body: `${t} wurde gelöscht und als Geschenk zurückgezogen. Die vorgemerkten Credits sind wieder frei. Grund: ${reason}`, link: '/portal/bibliothek?reiter=geschenke' }, now)
    return { ok: true, refund: 0 }
  }

  const it = u.item
  if (!OWNED_STATUSES.includes(it.status)) throw new ServiceError('Das Item ist schon gelöscht bzw. beendet.', 409)
  const people = [...new Set([it.memberId, r.memberId])]
  const owned = and(eq(s.shopPurchaseItem.id, it.id), inArray(s.shopPurchaseItem.status, [...OWNED_STATUSES]))

  switch (input.action) {
    case 'disable': {
      if (it.disabledAt) throw new ServiceError('Das Item ist schon deaktiviert.', 409)
      needReason()
      const res = await db.update(s.shopPurchaseItem).set({ disabledAt: now, disabledNote: reason }).where(and(owned, isNull(s.shopPurchaseItem.disabledAt)))
      if (!affected(res)) throw new ServiceError('Das Item hat sich gerade geändert. Bitte neu laden.', 409)
      await addEntry(db, r.id, { ...me, kind: 'disable', text: `Deaktiviert: ${reason}` }, now)
      await logPurchase(db, { memberId: it.memberId, purchaseId: it.purchaseId, itemId: it.id, action: 'item.disabled', actorId: actor.id, note: `Individuelles Item deaktiviert: ${r.title} (${reason})`, data: { requestId: r.id } }, now)
      await shopNotify(db, people, { title: 'Individuelles Item deaktiviert', body: `${t} ist deaktiviert und nach dem nächsten Abgleich nicht mehr im Arsenal. Grund: ${reason}`, link: LIBRARY }, now)
      return { ok: true, refund: 0 }
    }
    case 'enable': {
      if (!it.disabledAt) throw new ServiceError('Das Item ist nicht deaktiviert.', 409)
      const res = await db.update(s.shopPurchaseItem).set({ disabledAt: null, disabledNote: '' }).where(and(owned, isNotNull(s.shopPurchaseItem.disabledAt)))
      if (!affected(res)) throw new ServiceError('Das Item hat sich gerade geändert. Bitte neu laden.', 409)
      await addEntry(db, r.id, { ...me, kind: 'enable', text: reason ? `Wieder aktiv: ${reason}` : 'Wieder aktiv.' }, now)
      await logPurchase(db, { memberId: it.memberId, purchaseId: it.purchaseId, itemId: it.id, action: 'item.enabled', actorId: actor.id, note: `Individuelles Item wieder aktiv: ${r.title}${reason ? ` (${reason})` : ''}`, data: { requestId: r.id } }, now)
      await shopNotify(db, people, { title: 'Individuelles Item wieder aktiv', body: `${t} ist wieder aktiv, im Spiel nach dem nächsten Abgleich.${reason ? ` ${reason}` : ''}`, link: LIBRARY }, now)
      return { ok: true, refund: 0 }
    }
    case 'remove': {
      needReason()
      const max = Math.max(0, it.price - it.refunded)
      const amount = Math.trunc(input.refund ?? 0)
      if (amount < 0 || amount > max) throw new ServiceError(`Höchstens ${formatCredits(max)} Credits erstatten (gezahlter Preis).`, 400)
      // Erstattung an den, der gezahlt hat: Käufer der Anfrage (bei einem Geschenk der Schenker)
      const { refund } = await removeItem(db, actor, it.id, { amount, reason, refundTo: r.memberId }, now)
      if (refund) await db.update(s.shopRequest).set({ refunded: sql`${s.shopRequest.refunded} + ${refund}` }).where(eq(s.shopRequest.id, r.id))
      const paid = refund ? ` ${formatCredits(refund)} Credits erstattet.` : ''
      await addEntry(db, r.id, { ...me, kind: 'remove', text: `Gelöscht: ${reason}.${paid}`, price: refund || null }, now)
      // Der Besitzer hört es über „Kauf entfernt“; der Käufer (Schenker) zusätzlich, wenn er nicht der Besitzer ist
      if (r.memberId !== it.memberId) {
        await shopNotify(db, [r.memberId], { title: 'Individuelles Item gelöscht', body: `${t} (dein Geschenk) wurde gelöscht.${paid} Grund: ${reason}`, link: '/portal/bibliothek?reiter=anfragen' }, now)
      }
      return { ok: true, refund }
    }
  }
}

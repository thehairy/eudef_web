import { CHANGELOG_TYPE_LABELS, type ChangelogType } from '@eudef/domain'

/** Adresse eines Changelog-Bilds (Schlüssel aus dem Upload) */
export function changelogImageUrl(key: string): string {
  return `/api/changelog/images/${key}`
}

/** Farbe der Art: Neu Akzent, Verbessert grün, Behoben gelb, Entfällt rot */
export const CHANGELOG_TYPE_CLASS: Record<ChangelogType, string> = {
  new: 'bg-accent-soft text-accent-text',
  improved: 'bg-ok-text/15 text-ok-text',
  fixed: 'bg-warn-soft text-warn-text',
  removed: 'bg-danger-soft text-danger-text',
}

export function changelogTypeLabel(t: ChangelogType): string {
  return CHANGELOG_TYPE_LABELS[t]
}

/** Bild als Base64 hochladen (PNG, JPG, WebP bis 3 MB); liefert den Schlüssel */
export async function uploadChangelogImage(file: File): Promise<string> {
  if (file.size > 3 * 1024 * 1024) throw new Error('Das Bild ist größer als 3 MB.')
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
  const res = await $fetch<{ key: string }>('/api/admin/changelog/images', { method: 'POST', body: { data } })
  return res.key
}

<script setup lang="ts">
/*
 * Adminpanel › Portal & Rechte › Navigation (nur Superuser; Wunsch 15.12.2026): Reihenfolge (▲▼, Hauptpunkte ziehen
 * ihre Unterpunkte mit), eigene Bezeichnung und Sichtbarkeit je Punkt. Sichtbarkeit schränkt nur ein: Rechte und
 * Feature-Schalter aus dem Code gelten zusätzlich. „Superuser + Tester“ / „Nur Superuser“ sperren auch die Seite selbst
 * (Weiterleitung aufs Dashboard). Rechts eine Vorschau als Mitglied, Tester oder Superuser.
 */
import {
  arrangeNav, NAV_ALWAYS_VISIBLE, NAV_LABEL_MAX, NAV_VISIBILITIES, NAV_VISIBILITY_HINT, NAV_VISIBILITY_LABEL,
  navVisibilityAllows, PERMISSIONS, type NavVisibility, type PortalNavSettings,
} from '@eudef/domain'
import { PORTAL_NAV } from '~/utils/navigation'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Navigation · EUDEF', robots: 'noindex' })

const toast = useToast()
const { refresh: refreshMe } = useAuth()
const { data, refresh, error } = await useFetch('/api/admin/portal-nav')

const form = reactive<PortalNavSettings>({ order: [], items: {} })
watch(() => data.value?.settings, (st) => {
  if (st) Object.assign(form, structuredClone(toRaw(st)))
}, { immediate: true })

const rows = computed(() => arrangeNav(PORTAL_NAV, form))
const dirty = computed(() => JSON.stringify(normalized()) !== JSON.stringify(data.value?.settings ?? { order: [], items: {} }))

/** Reihenfolge nur speichern, wenn sie vom Code abweicht; leere Einträge weglassen */
function normalized(): PortalNavSettings {
  const items: PortalNavSettings['items'] = {}
  for (const [to, o] of Object.entries(form.items)) {
    const label = o.label?.trim()
    const v: { label?: string, visibility?: NavVisibility } = {}
    if (label) v.label = label
    if (o.visibility && o.visibility !== 'all') v.visibility = o.visibility
    if (v.label || v.visibility) items[to] = v
  }
  const order = rows.value.map(r => r.to)
  const same = order.every((to, i) => PORTAL_NAV[i]?.to === to)
  return { order: same ? [] : order, items }
}

function setLabel(to: string, label: string) {
  form.items = { ...form.items, [to]: { ...form.items[to], label } }
}
function setVisibility(to: string, v: NavVisibility) {
  form.items = { ...form.items, [to]: { ...form.items[to], visibility: v } }
}
function resetRow(to: string) {
  const { [to]: _drop, ...rest } = form.items
  form.items = rest
}

/** Geschwister eines Punkts: Hauptpunkte untereinander, Unterpunkte nur unter demselben Hauptpunkt */
function siblings(to: string): string[] {
  const list = rows.value
  const idx = list.findIndex(r => r.to === to)
  const row = list[idx]
  if (!row) return []
  if (!row.sub) return list.filter(r => !r.sub).map(r => r.to)
  let start = idx
  while (start > 0 && list[start]?.sub) start--
  const out: string[] = []
  for (let i = start + 1; i < list.length && list[i]?.sub; i++) out.push(list[i]!.to)
  return out
}
function canMove(to: string, dir: -1 | 1) {
  const sib = siblings(to)
  const i = sib.indexOf(to)
  return i + dir >= 0 && i + dir < sib.length
}
function move(to: string, dir: -1 | 1) {
  const sib = siblings(to)
  const i = sib.indexOf(to)
  const other = sib[i + dir]
  if (!other) return
  // Neue Reihenfolge: alle Pfade wie angezeigt, die beiden Geschwister getauscht (Hauptpunkte samt Unterpunkten)
  const heads = rows.value.filter(r => !r.sub).map(r => r.to)
  const subsOf = new Map<string, string[]>()
  let head = ''
  for (const r of rows.value) {
    if (!r.sub) {
      head = r.to
      subsOf.set(head, [])
    }
    else subsOf.get(head)!.push(r.to)
  }
  const swap = (xs: string[]) => {
    const a = xs.indexOf(to)
    const b = xs.indexOf(other)
    if (a === -1 || b === -1) return xs
    const c = [...xs]
    c[a] = other
    c[b] = to
    return c
  }
  const newHeads = swap(heads)
  form.order = newHeads.flatMap(h => [h, ...swap(subsOf.get(h) ?? [])])
}

function resetAll() {
  form.order = []
  form.items = {}
}

const busy = ref(false)
async function save() {
  busy.value = true
  try {
    await $fetch('/api/admin/portal-nav', { method: 'POST', body: normalized() })
    toast.add({ title: 'Navigation gespeichert', color: 'success' })
    await Promise.all([refresh(), refreshMe()])
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

/** Was der Code zusätzlich verlangt (Rechte, nur Superuser, Feature-Schalter) */
function codeRule(r: (typeof rows.value)[number]): string | null {
  if (r.feature) return `Feature-Schalter ${r.feature}`
  if (r.superuser && !r.anyOf?.length) return 'Nur Superuser'
  if (r.anyOf?.length) {
    const names = r.anyOf.map(k => PERMISSIONS.find(p => p.key === k)?.name ?? k)
    return names.length > 2 ? `Recht: ${names.slice(0, 2).join(', ')} …` : `Recht: ${names.join(' oder ')}`
  }
  return null
}
const fixed = (to: string) => (NAV_ALWAYS_VISIBLE as readonly string[]).includes(to)

/* Vorschau: nur die Sichtbarkeit von hier, Rechte und Schalter bleiben außen vor */
const PREVIEW = [
  { key: 'member', label: 'Mitglied', who: { isSuperuser: false, isTester: false } },
  { key: 'tester', label: 'Tester', who: { isSuperuser: false, isTester: true } },
  { key: 'su', label: 'Superuser', who: { isSuperuser: true, isTester: false } },
] as const
const previewAs = ref<(typeof PREVIEW)[number]['key']>('member')
const previewRows = computed(() => {
  const who = PREVIEW.find(p => p.key === previewAs.value)!.who
  let headShown = true
  return rows.value.filter((r) => {
    const shown = navVisibilityAllows(r.visibility, who)
    if (!r.sub) headShown = shown
    return shown && (!r.sub || headShown)
  })
})
const VIS_CHIP: Record<NavVisibility, 'muted' | 'pending' | 'gold' | 'dim'> = { all: 'muted', test: 'pending', su: 'gold', off: 'dim' }
</script>

<template>
  <PortalPage title="Navigation">
    <EuCard
      v-if="error"
      class="p-6 text-ink-muted"
    >
      Nur Superuser.
    </EuCard>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-[860px] text-[14px] text-ink-muted">
        Reihenfolge, Bezeichnung und Sichtbarkeit der Navigation im Einsatzportal. Die Nummern ergeben sich aus der
        Reihenfolge. Sichtbarkeit schränkt nur ein: Rechte und Feature-Schalter gelten zusätzlich. Bei
        „Superuser + Tester“ und „Nur Superuser“ ist auch die Seite selbst gesperrt, wer den Link trotzdem öffnet, landet
        auf dem Dashboard. Die Tester-Liste pflegst du im
        <NuxtLink to="/entwickler/schalter">
          Entwicklerportal › Feature-Schalter
        </NuxtLink>.
      </p>

      <div class="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <EuCard data-testid="nav-editor">
          <EuCardHead>
            <EuLabel>PUNKTE</EuLabel>
            <div class="flex flex-wrap items-center gap-2">
              <EuButton
                size="s"
                variant="ghost"
                data-testid="nav-reset-all"
                @click="resetAll"
              >
                Alles zurücksetzen
              </EuButton>
              <EuButton
                size="s"
                variant="primary"
                :disabled="busy || !dirty"
                data-testid="nav-save"
                @click="save"
              >
                Speichern
              </EuButton>
            </div>
          </EuCardHead>
          <ul class="m-0 flex list-none flex-col p-0">
            <li
              v-for="r in rows"
              :key="r.to"
              class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-5 py-2.5 first:border-t-0"
              :class="r.sub ? 'pl-12' : ''"
              :data-testid="`nav-row-${r.to}`"
            >
              <div class="flex shrink-0 gap-1">
                <EuButton
                  size="s"
                  variant="ghost"
                  :disabled="!canMove(r.to, -1)"
                  :aria-label="`${r.label} nach oben`"
                  data-testid="nav-up"
                  @click="move(r.to, -1)"
                >
                  <EuGlyph name="chevron-up" />
                </EuButton>
                <EuButton
                  size="s"
                  variant="ghost"
                  :disabled="!canMove(r.to, 1)"
                  :aria-label="`${r.label} nach unten`"
                  data-testid="nav-down"
                  @click="move(r.to, 1)"
                >
                  <EuGlyph name="chevron-down" />
                </EuButton>
              </div>
              <span class="w-11 shrink-0 font-mono text-[12px] text-ink-dim">{{ r.no }}</span>
              <div class="flex min-w-[180px] flex-1 flex-col gap-0.5">
                <EuInput
                  size="s"
                  :model-value="form.items[r.to]?.label ?? ''"
                  :placeholder="r.defaultLabel"
                  :maxlength="NAV_LABEL_MAX"
                  :aria-label="`Bezeichnung für ${r.defaultLabel}`"
                  data-testid="nav-label"
                  @update:model-value="setLabel(r.to, String($event ?? ''))"
                />
                <span class="text-[11px] text-ink-dim">
                  {{ r.to }}<template v-if="codeRule(r)"> · {{ codeRule(r) }}</template>
                </span>
              </div>
              <EuInput
                as="select"
                size="s"
                class="w-[190px]"
                :model-value="r.visibility"
                :disabled="fixed(r.to)"
                :title="NAV_VISIBILITY_HINT[r.visibility]"
                :aria-label="`Sichtbarkeit von ${r.defaultLabel}`"
                data-testid="nav-visibility"
                @update:model-value="setVisibility(r.to, $event as NavVisibility)"
              >
                <option
                  v-for="v in NAV_VISIBILITIES"
                  :key="v"
                  :value="v"
                >
                  {{ NAV_VISIBILITY_LABEL[v] }}
                </option>
              </EuInput>
              <EuButton
                size="s"
                variant="ghost"
                :disabled="!form.items[r.to]"
                :aria-label="`${r.defaultLabel} zurücksetzen`"
                title="Bezeichnung und Sichtbarkeit zurücksetzen"
                @click="resetRow(r.to)"
              >
                <EuGlyph name="x" />
              </EuButton>
            </li>
          </ul>
        </EuCard>

        <EuCard
          class="xl:sticky xl:top-4"
          data-testid="nav-preview"
        >
          <EuCardHead>
            <EuLabel>VORSCHAU</EuLabel>
          </EuCardHead>
          <div class="flex flex-col gap-3 px-4 py-3.5">
            <div
              class="flex gap-1"
              role="group"
              aria-label="Vorschau als"
            >
              <EuButton
                v-for="p in PREVIEW"
                :key="p.key"
                size="s"
                :variant="previewAs === p.key ? 'accent' : 'secondary'"
                :aria-pressed="previewAs === p.key"
                @click="previewAs = p.key"
              >
                {{ p.label }}
              </EuButton>
            </div>
            <ul class="m-0 flex list-none flex-col gap-0.5 p-0">
              <li
                v-for="r in previewRows"
                :key="r.to"
                class="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] text-ink-muted"
                :class="r.sub ? 'ml-5' : 'font-medium'"
              >
                <span class="font-mono text-[11px] text-ink-dim">{{ r.no }}</span>
                <span class="flex-1">{{ r.label }}</span>
                <EuChip
                  v-if="r.visibility !== 'all'"
                  size="s"
                  :variant="VIS_CHIP[r.visibility]"
                >
                  {{ r.visibility === 'su' ? 'SU' : r.visibility === 'test' ? 'TEST' : 'AUS' }}
                </EuChip>
              </li>
            </ul>
            <p class="m-0 text-[12px] text-ink-dim">
              Ohne Rechte und Feature-Schalter: wer ein Recht nicht hat, sieht den Punkt trotzdem nicht.
            </p>
          </div>
        </EuCard>
      </div>
    </div>
  </PortalPage>
</template>

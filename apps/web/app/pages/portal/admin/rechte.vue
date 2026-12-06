<script setup lang="ts">
/*
 * 06 Adminpanel · Berechtigungen (nur Superuser, AD-01, AD-02), aufgebaut wie die Demo („06 ADMINPANEL: RECHTE“):
 * Matrix Funktion × Laufbahn bzw. × Dienstposten, Mitglied mit „direkt“ und „effektiv über“, Superuser, Übersicht,
 * unter „Funktionen“ Bezeichnung und Beschreibung jeder Funktion (Texte aus der DB, ein Import setzt sie zurück),
 * darunter immer das Änderungsprotokoll. Oben die DSGVO-Löschaufträge (AD-03).
 */
import { apiError, fmtDay } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Adminpanel · EUDEF', robots: 'noindex' })

const { me } = useAuth()
const myId = computed(() => (me.value && 'member' in me.value ? me.value.member?.id ?? null : null))
const isSuperuser = computed(() => !!(me.value && 'member' in me.value && me.value.member?.isSuperuser))
const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/rights')

const TABS = [
  { key: 'careers', label: 'Laufbahnen' },
  { key: 'posts', label: 'Dienstposten' },
  { key: 'members', label: 'Mitglieder' },
  { key: 'super', label: 'Superuser' },
  { key: 'overview', label: 'Übersicht' },
  { key: 'texts', label: 'Funktionen' },
] as const
const tab = ref<(typeof TABS)[number]['key']>('careers')

type Perm = NonNullable<typeof data.value>['permissions'][number]
const groups = computed(() => {
  const out: { area: string, perms: Perm[] }[] = []
  for (const p of data.value?.permissions ?? []) {
    const g = out.find(x => x.area === p.area)
    if (g) g.perms.push(p)
    else out.push({ area: p.area, perms: [p] })
  }
  return out
})
const countText = (n: number) => `${n} ${n === 1 ? 'Mitglied' : 'Mitglieder'}`

/* Matrix für Laufbahnen bzw. Dienstposten */
const matrix = computed(() => {
  const x = data.value
  if (!x) return null
  if (tab.value === 'careers') {
    return { kind: 'career' as const, cols: x.careers.map(c => ({ id: c.id, name: c.name, keys: c.keys, sub: countText(x.members.filter(m => m.career === c.name).length) })) }
  }
  if (tab.value === 'posts') {
    return { kind: 'post' as const, cols: x.posts.map(p => ({ id: p.id, name: p.name, keys: p.keys, sub: countText(x.members.filter(m => m.posts.includes(p.name)).length) })) }
  }
  return null
})

/* Bereiche der Matrix: standardmäßig eingeklappt, Zustand bleibt beim Wechsel Laufbahnen ↔ Dienstposten erhalten */
const openAreas = ref<string[]>([])
const isOpen = (area: string) => openAreas.value.includes(area)
const allOpen = computed(() => groups.value.length > 0 && groups.value.every(g => isOpen(g.area)))
function toggleArea(area: string) {
  openAreas.value = isOpen(area) ? openAreas.value.filter(a => a !== area) : [...openAreas.value, area]
}
function setAllOpen(on: boolean) {
  openAreas.value = on ? groups.value.map(g => g.area) : []
}
const areaCount = (perms: Perm[], keys: string[]) => perms.filter(p => keys.includes(p.key)).length
function areaCountClass(perms: Perm[], keys: string[]) {
  const n = areaCount(perms, keys)
  return n === 0 ? 'text-ink-dim' : n === perms.length ? 'text-accent-text' : 'text-ink-soft'
}
/* Kopfzelle bleibt oben stehen; die Trennlinie als Schatten, weil Rahmen bei sticky-Zellen mit border-collapse wegscrollen */
const headCell = 'sticky top-0 bg-surface-200 shadow-[inset_0_-1px_0_var(--color-line)]'

const busy = ref<string | null>(null)
async function send(key: string, body: Record<string, unknown>) {
  busy.value = key
  try {
    await $fetch('/api/admin/rights', { method: 'POST', body })
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = null
  }
}
function grant(target: Record<string, number>, permission: string, on: boolean) {
  return send(`grant-${permission}`, { type: 'grant', permission, target, on })
}

/* Funktionen: Bezeichnung und Beschreibung bearbeiten */
const drafts = reactive<Record<string, { name: string, description: string }>>({})
watch(data, (x) => {
  for (const p of x?.permissions ?? []) drafts[p.key] = { name: p.name, description: p.description }
}, { immediate: true })
const dirty = (p: Perm) => !!drafts[p.key] && (drafts[p.key]!.name.trim() !== p.name || drafts[p.key]!.description.trim() !== p.description)
function saveText(p: Perm) {
  const d = drafts[p.key]
  if (!d) return
  return send(`text-${p.key}`, { type: 'text', permission: p.key, name: d.name, description: d.description })
}

/* Mitglied */
const memberId = ref<number | null>(null)
watch(data, (x) => {
  if (x && !x.members.some(m => m.id === memberId.value)) memberId.value = x.members.find(m => m.id === myId.value)?.id ?? x.members[0]?.id ?? null
}, { immediate: true })
const member = computed(() => data.value?.members.find(m => m.id === memberId.value) ?? null)
const memberOpts = computed(() => [...(data.value?.members ?? [])].sort((a, b) => a.callsign.localeCompare(b.callsign, 'de')))
const memberInfo = computed(() => {
  const m = member.value
  if (!m) return ''
  return `Laufbahn ${m.career ?? '—'}${m.posts.length ? ` · ${m.posts.join(', ')}` : ''}${m.isSuperuser ? ' · Superuser' : ''}`
})

/* Superuser */
const nonSupers = computed(() => memberOpts.value.filter(m => !m.isSuperuser))
function addSuper(e: Event) {
  const el = e.target as HTMLSelectElement
  const id = Number(el.value)
  el.value = ''
  if (id) send('super-add', { type: 'superuser', memberId: id, on: true })
}

/* Übersicht: wer (ohne Superuser) */
const overview = computed(() => (data.value?.overview ?? []).map((o) => {
  const p = data.value!.permissions.find(x => x.key === o.key)
  const who = o.holders.filter(h => !data.value!.members.find(m => m.id === h.id)?.isSuperuser).map(h => h.callsign)
  return { key: o.key, label: p?.name ?? o.key, group: p?.area ?? '', count: who.length, names: who.length ? who.join(', ') : 'nur Superuser', dim: !who.length }
}))

const groupHead = 'border-t border-t-line px-4 pb-1.5 pt-3.5 text-left font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-accent-text'
</script>

<template>
  <PortalPage title="Adminpanel · Berechtigungen">
    <p
      v-if="!isSuperuser || error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      Die Rechte verwalten nur Superuser.
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <PrivacyDeletionRequests />
      <p
        class="text-ink-soft text-[14px] m-0 max-w-[900px]"
      >
        Jede Berechtigung ist eine <strong>Funktion</strong>. Ein Mitglied hat eine Funktion, wenn sie seiner <strong>Laufbahn</strong>, einem seiner <strong>Dienstposten</strong> oder ihm <strong>direkt</strong> zugewiesen ist. <strong>Superuser</strong> haben alle Funktionen und verwalten dieses Panel. Eigene Missionen (Hauptzeus, Zeus, Missionsbauer) verwalten Zeus und Missionsbauer immer – inklusive Beförderungen im AAR vormerken.
      </p>
      <EuTabs
        v-model="tab"
        :items="TABS"
        label="Adminpanel"
        testid-prefix="rights-tab-"
      />

      <!-- Laufbahnen / Dienstposten -->
      <EuCard
        v-if="matrix"
        data-testid="rights-matrix"
      >
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2.5">
          <span class="text-[13px] text-ink-muted">Bereiche anklicken zum Auf- und Zuklappen. Zahlen: zugewiesene Funktionen je Bereich.</span>
          <span class="ml-auto flex gap-2">
            <EuButton
              size="s"
              variant="ghost"
              :disabled="allOpen"
              data-testid="rights-expand-all"
              @click="setAllOpen(true)"
            >
              Alle aufklappen
            </EuButton>
            <EuButton
              size="s"
              variant="ghost"
              :disabled="!openAreas.length"
              data-testid="rights-collapse-all"
              @click="setAllOpen(false)"
            >
              Alle zuklappen
            </EuButton>
          </span>
        </div>
        <!-- eigene Scrollfläche: nur so bleiben Kopfzeile (oben) und Funktionsspalte (links) beim Scrollen stehen -->
        <div
          class="max-h-[calc(100dvh-2rem)] overflow-auto rounded-b-md"
          data-testid="rights-matrix-scroll"
        >
          <table
            class="text-[14px] w-full border-collapse min-w-[760px]"
          >
            <thead>
              <tr class="text-left">
                <th
                  scope="col"
                  :class="[headCell, 'left-0 z-30 min-w-[260px] px-4 py-3 font-mono text-[11px] font-medium tracking-[0.08em] text-ink-muted [vertical-align:bottom]']"
                >
                  FUNKTION
                </th>
                <th
                  v-for="c in matrix.cols"
                  :key="c.id"
                  :class="[headCell, 'z-20 py-3 px-2 text-center [vertical-align:bottom] min-w-24']"
                  scope="col"
                >
                  <span
                    class="text-[13px] font-semibold block"
                  >{{ c.name }}</span><span
                    class="font-mono text-ink-dim text-[10px] block font-normal"
                  >{{ c.sub }}</span>
                </th>
              </tr>
            </thead>
            <tbody
              v-for="g in groups"
              :key="g.area"
            >
              <tr
                class="group cursor-pointer border-t border-t-line hover:bg-surface-300"
                @click="toggleArea(g.area)"
              >
                <th
                  scope="rowgroup"
                  class="sticky left-0 z-10 bg-surface-200 p-0 text-left group-hover:bg-surface-300"
                >
                  <button
                    type="button"
                    class="flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-4 py-3 text-left font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-accent-text"
                    :aria-expanded="isOpen(g.area)"
                    :data-testid="`rights-area-${g.area}`"
                    @click.stop="toggleArea(g.area)"
                  >
                    <span
                      class="text-ink-muted"
                      aria-hidden="true"
                    >{{ isOpen(g.area) ? '▾' : '▸' }}</span>
                    <span class="flex-1">{{ g.area }}</span>
                    <span class="font-normal normal-case tracking-normal text-ink-dim">{{ g.perms.length }} {{ g.perms.length === 1 ? 'Funktion' : 'Funktionen' }}</span>
                  </button>
                </th>
                <td
                  v-for="c in matrix.cols"
                  :key="c.id"
                  class="px-2 py-3 text-center font-mono text-[11px]"
                  :class="areaCountClass(g.perms, c.keys)"
                >
                  {{ areaCount(g.perms, c.keys) }}/{{ g.perms.length }}
                </td>
              </tr>
              <tr
                v-for="p in g.perms"
                v-show="isOpen(g.area)"
                :key="p.key"
                class="border-t border-t-surface-300"
              >
                <th
                  scope="row"
                  class="font-medium py-2 px-4 text-left sticky left-0 bg-surface-200"
                >
                  <span class="block">{{ p.name }}</span><span
                    v-if="p.description"
                    class="text-ink-muted text-[12px] block font-normal"
                  >{{ p.description }}</span>
                </th>
                <td
                  v-for="c in matrix.cols"
                  :key="c.id"
                  class="py-1.5 px-2 text-center"
                >
                  <EuCheck
                    :checked="c.keys.includes(p.key)"
                    :aria-label="`${p.name} für ${c.name}`"
                    :disabled="busy === `grant-${p.key}`"
                    @change="grant(matrix.kind === 'career' ? { career: c.id } : { post: c.id }, p.key, ($event.target as HTMLInputElement).checked)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>

      <!-- Mitglieder -->
      <EuCard
        v-else-if="tab === 'members'"
      >
        <EuCardHead
          class="gap-y-3 gap-x-5 items-end"
        >
          <EuField>
            Mitglied<EuInput
              v-model="memberId"
              as="select"
              class="min-w-[220px]"

              data-testid="rights-member"
            >
              <option
                v-for="m in memberOpts"
                :key="m.id"
                :value="m.id"
              >
                {{ m.callsign }}
              </option>
            </EuInput>
          </EuField>
          <span
            class="text-ink-soft text-[13px] pb-2.5"
          >{{ memberInfo }}</span>
        </EuCardHead>
        <div
          v-if="member"
          class="px-5 pt-2 pb-4 overflow-x-auto"
        >
          <table
            class="text-[14px] w-full border-collapse min-w-[620px]"
          >
            <thead>
              <tr
                class="font-mono text-ink-muted text-[11px] text-left tracking-[0.08em]"
              >
                <th
                  scope="col"
                  class="font-medium py-2.5 px-2"
                >
                  FUNKTION
                </th>
                <th
                  scope="col"
                  class="font-medium py-2.5 px-2 text-center w-27.5"
                >
                  DIREKT
                </th>
                <th
                  scope="col"
                  class="font-medium py-2.5 px-2"
                >
                  EFFEKTIV ÜBER
                </th>
              </tr>
            </thead>
            <tbody
              v-for="g in groups"
              :key="g.area"
            >
              <tr>
                <th
                  scope="rowgroup"
                  colspan="3"
                  :class="[groupHead, 'px-2']"
                >
                  {{ g.area }}
                </th>
              </tr>
              <tr
                v-for="p in g.perms"
                :key="p.key"
                class="border-t border-t-surface-300"
              >
                <th
                  scope="row"
                  class="font-medium p-2 text-left"
                >
                  {{ p.name }}
                </th>
                <td class="py-1.5 px-2 text-center">
                  <EuCheck
                    :checked="member.direct.includes(p.key)"
                    :aria-label="`${p.name} direkt zuweisen`"
                    :data-testid="`perm-${p.key}`"
                    :disabled="busy === `grant-${p.key}`"
                    @change="grant({ member: member.id }, p.key, ($event.target as HTMLInputElement).checked)"
                  />
                </td>
                <td
                  :data-testid="`effective-${p.key}`"
                  class="p-2 text-[13px]"
                  :class="member.effective[p.key] ? 'text-accent-text' : 'text-ink-dim'"
                >
                  {{ member.effective[p.key] ? `✓ ${member.effective[p.key]!.join(' · ')}` : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>

      <!-- Superuser -->
      <EuCard
        v-else-if="tab === 'super'"
        class="max-w-[640px]"

        data-testid="superusers"
      >
        <EuCardHead>
          <EuLabel class="text-ink-muted">
            SUPERUSER · ALLE FUNKTIONEN + ADMINPANEL
          </EuLabel>
        </EuCardHead>
        <ul class="list-none m-0 p-0">
          <li
            v-for="su in data.superusers"
            :key="su.id"
            class="flex items-center gap-3 justify-between min-h-13 py-1.5 px-5 border-t border-t-surface-300"
          >
            <strong>{{ su.callsign }}</strong>
            <span
              v-if="su.id === myId"
              class="font-mono text-ink-muted text-[11px]"
            >DU</span>
            <EuButton
              v-else-if="data.superusers.length > 1"
              size="s"
              variant="danger"

              :disabled="busy === `super-${su.id}`"
              @click="send(`super-${su.id}`, { type: 'superuser', memberId: su.id, on: false })"
            >
              Entfernen
            </EuButton>
          </li>
        </ul>
        <div class="py-3.5 px-5 border-t border-t-line">
          <EuField>
            Superuser hinzufügen<EuInput
              as="select"
              class="max-w-[300px]"

              data-testid="super-add"
              @change="addSuper"
            >
              <option value="">
                — Mitglied wählen —
              </option>
              <option
                v-for="m in nonSupers"
                :key="m.id"
                :value="m.id"
              >
                {{ m.callsign }}
              </option>
            </EuInput>
          </EuField>
          <p
            class="text-ink-dim text-[12px] mx-0 mt-2 mb-0"
          >
            Dich selbst kannst du nicht entfernen, und es bleibt immer mindestens ein Superuser.
          </p>
        </div>
      </EuCard>

      <!-- Funktionen: Texte -->
      <EuCard
        v-else-if="tab === 'texts'"
        data-testid="perm-texts"
      >
        <EuCardHead>
          <p class="m-0 max-w-[900px] text-[13px] text-ink-soft">
            Bezeichnung und Beschreibung jeder Funktion. Änderungen gelten sofort und stehen im Protokoll. Ein erneuter Datenimport setzt die Texte auf den Stand im Code zurück.
          </p>
        </EuCardHead>
        <div
          v-for="g in groups"
          :key="g.area"
        >
          <h3 :class="[groupHead, 'm-0']">
            {{ g.area }}
          </h3>
          <form
            v-for="p in g.perms"
            :key="p.key"
            class="grid grid-cols-1 items-start gap-3 border-t border-t-surface-300 px-4 py-3 md:grid-cols-[minmax(200px,280px)_minmax(0,1fr)_auto]"
            :data-testid="`perm-text-${p.key}`"
            @submit.prevent="saveText(p)"
          >
            <EuField v-if="drafts[p.key]">
              Bezeichnung<EuInput
                v-model="drafts[p.key]!.name"
                size="s"
                maxlength="128"
                required
                :data-testid="`perm-name-${p.key}`"
              />
            </EuField>
            <EuField v-if="drafts[p.key]">
              Beschreibung<EuInput
                v-model="drafts[p.key]!.description"
                as="textarea"
                rows="2"
                maxlength="2000"
                :data-testid="`perm-desc-${p.key}`"
              />
            </EuField>
            <EuButton
              type="submit"
              size="s"
              variant="primary"
              class="md:mt-5"
              :disabled="!dirty(p) || busy === `text-${p.key}`"
              :data-testid="`perm-save-${p.key}`"
            >
              Speichern
            </EuButton>
          </form>
        </div>
      </EuCard>

      <!-- Übersicht -->
      <EuCard
        v-else
        class="overflow-x-auto"
      >
        <table
          class="text-[14px] w-full border-collapse min-w-[720px]"
        >
          <thead>
            <tr
              class="font-mono text-ink-muted text-[11px] text-left tracking-[0.08em]"
            >
              <th
                scope="col"
                class="font-medium py-3 px-4"
              >
                FUNKTION
              </th>
              <th
                scope="col"
                class="font-medium py-3 px-2"
              >
                BEREICH
              </th>
              <th
                scope="col"
                class="font-medium py-3 px-2 text-right"
              >
                ANZAHL
              </th>
              <th
                scope="col"
                class="font-medium py-3 px-4"
              >
                WER (OHNE SUPERUSER)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="o in overview"
              :key="o.key"
              class="border-t border-t-line"
            >
              <th
                scope="row"
                class="font-medium py-2.5 px-4 text-left"
              >
                {{ o.label }}
              </th>
              <td
                class="text-ink-muted py-2.5 px-2"
              >
                {{ o.group }}
              </td>
              <td
                class="font-mono py-2.5 px-2 text-right"
              >
                {{ o.count }}
              </td>
              <td
                class="px-4 py-2.5 text-[13px]"
                :class="o.dim ? 'text-ink-dim' : 'text-ink-soft'"
              >
                {{ o.names }}
              </td>
            </tr>
          </tbody>
        </table>
      </EuCard>

      <EuCard
        data-testid="grant-log"
      >
        <div
          class="border-b border-line py-3 px-5"
        >
          <EuLabel class="text-ink-muted">
            ÄNDERUNGSPROTOKOLL
          </EuLabel>
        </div>
        <p
          v-if="!data.log.length"
          class="text-ink-dim text-[13px] m-0 py-3 px-5"
        >
          Noch keine Änderungen.
        </p>
        <ul class="list-none m-0 p-0">
          <li
            v-for="l in data.log"
            :key="l.id"
            class="text-[13px] gap-2.5 grid grid-cols-[96px_120px_minmax(0,1fr)] py-2 px-5 border-t border-t-surface-300"
          >
            <span class="font-mono text-ink-muted">{{ fmtDay(String(l.at)) }}</span><span class="font-semibold">{{ l.actor ?? 'Import' }}</span><span class="text-ink-soft">{{ l.text }}</span>
          </li>
        </ul>
      </EuCard>
    </div>
  </PortalPage>
</template>

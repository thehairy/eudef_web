<script setup lang="ts">
/*
 * 06 Adminpanel · Berechtigungen (nur Superuser, AD-01, AD-02), aufgebaut wie die Demo („06 ADMINPANEL: RECHTE“):
 * Matrix Funktion × Laufbahn bzw. × Dienstposten, Mitglied mit „direkt“ und „effektiv über“, Superuser, Übersicht,
 * darunter immer das Änderungsprotokoll.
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

const thSticky = 'padding: 12px 16px; letter-spacing: 0.08em; position: sticky; left: 0; background: var(--surface-200); min-width: 260px'
const groupHead = 'padding: 14px 16px 6px; text-align: left; font-family: var(--font-mono); font-size: 10px; font-weight: 500; letter-spacing: 0.12em; text-transform: uppercase; color: var(--accent-text); border-top: 1px solid var(--line)'
const checkbox = 'width: 20px; height: 20px; accent-color: var(--accent); cursor: pointer'
</script>

<template>
  <PortalPage title="Adminpanel · Berechtigungen">
    <p
      v-if="!isSuperuser || error"
      class="eu-card text-ink-muted text-[14px] m-0 p-5"
    >
      Die Rechte verwalten nur Superuser.
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p
        class="text-ink-soft text-[14px] m-0 max-w-[900px]"
      >
        Jede Berechtigung ist eine <strong>Funktion</strong>. Ein Mitglied hat eine Funktion, wenn sie seiner <strong>Laufbahn</strong>, einem seiner <strong>Dienstposten</strong> oder ihm <strong>direkt</strong> zugewiesen ist. <strong>Superuser</strong> haben alle Funktionen und verwalten dieses Panel. Eigene Missionen (Hauptzeus, Zeus, Missionsbauer) verwalten Zeus und Missionsbauer immer – inklusive Beförderungen im AAR vormerken.
      </p>
      <div
        role="tablist"
        aria-label="Adminpanel"
        class="border-b border-line flex flex-wrap gap-1"
      >
        <button
          v-for="t in TABS"
          :key="t.key"
          type="button"
          role="tab"
          :aria-selected="tab === t.key"
          :data-testid="`rights-tab-${t.key}`"
          :style="`min-height: 44px; padding: 0 16px; border: none; border-bottom: 2px solid transparent; background: transparent; font-size: 14px; font-weight: 600; cursor: pointer; ${tab === t.key ? 'color: var(--ink); border-bottom-color: var(--accent)' : 'color: var(--ink-muted); border-bottom-color: transparent'}`"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- Laufbahnen / Dienstposten -->
      <section
        v-if="matrix"
        class="eu-card overflow-x-auto"

        data-testid="rights-matrix"
      >
        <table
          class="text-[14px] w-full border-collapse min-w-[760px]"
        >
          <thead>
            <tr class="text-left">
              <th
                scope="col"
                class="font-mono text-ink-muted text-[11px] font-medium"
                :style="thSticky"
              >
                FUNKTION
              </th>
              <th
                v-for="c in matrix.cols"
                :key="c.id"
                class="py-3 px-2 text-center [vertical-align:bottom] min-w-24"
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
            <tr>
              <th
                scope="rowgroup"
                :colspan="matrix.cols.length + 1"
                :style="groupHead"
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
                <input
                  type="checkbox"
                  :checked="c.keys.includes(p.key)"
                  :aria-label="`${p.name} für ${c.name}`"
                  :disabled="busy === `grant-${p.key}`"
                  :style="checkbox"
                  @change="grant(matrix.kind === 'career' ? { career: c.id } : { post: c.id }, p.key, ($event.target as HTMLInputElement).checked)"
                >
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Mitglieder -->
      <section
        v-else-if="tab === 'members'"
        class="eu-card"
      >
        <div
          class="pt-card-head flex flex-wrap gap-y-3 gap-x-5 items-end"
        >
          <label class="eu-field">Mitglied<select
            v-model="memberId"
            class="pt-control text-[14px] min-h-10 min-w-[220px] py-0 px-2.5 bg-bg"

            data-testid="rights-member"
          >
            <option
              v-for="m in memberOpts"
              :key="m.id"
              :value="m.id"
            >{{ m.callsign }}</option>
          </select></label>
          <span
            class="text-ink-soft text-[13px] pb-2.5"
          >{{ memberInfo }}</span>
        </div>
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
                  :style="groupHead.replace('padding: 14px 16px 6px', 'padding: 14px 8px 6px')"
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
                  <input
                    type="checkbox"
                    :checked="member.direct.includes(p.key)"
                    :aria-label="`${p.name} direkt zuweisen`"
                    :data-testid="`perm-${p.key}`"
                    :disabled="busy === `grant-${p.key}`"
                    :style="checkbox"
                    @change="grant({ member: member.id }, p.key, ($event.target as HTMLInputElement).checked)"
                  >
                </td>
                <td
                  :data-testid="`effective-${p.key}`"
                  :style="`padding: 8px; font-size: 13px; ${member.effective[p.key] ? 'color: var(--accent-text)' : 'color: var(--ink-dim)'}`"
                >
                  {{ member.effective[p.key] ? `✓ ${member.effective[p.key]!.join(' · ')}` : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Superuser -->
      <section
        v-else-if="tab === 'super'"
        class="eu-card max-w-[640px]"

        data-testid="superusers"
      >
        <div class="pt-card-head">
          <span class="pt-label text-ink-muted">SUPERUSER · ALLE FUNKTIONEN + ADMINPANEL</span>
        </div>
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
            <button
              v-else-if="data.superusers.length > 1"
              type="button"
              class="text-danger-text text-[12px] min-h-9 py-0 px-3 rounded-sm border border-[rgba(242,160,160,0.5)] bg-transparent cursor-pointer"

              :disabled="busy === `super-${su.id}`"
              @click="send(`super-${su.id}`, { type: 'superuser', memberId: su.id, on: false })"
            >
              Entfernen
            </button>
          </li>
        </ul>
        <div class="py-3.5 px-5 border-t border-t-line">
          <label class="eu-field">Superuser hinzufügen<select
            class="pt-control text-[14px] min-h-10 max-w-[300px] py-0 px-2.5 bg-bg"

            data-testid="super-add"
            @change="addSuper"
          >
            <option value="">— Mitglied wählen —</option>
            <option
              v-for="m in nonSupers"
              :key="m.id"
              :value="m.id"
            >{{ m.callsign }}</option>
          </select></label>
          <p
            class="text-ink-dim text-[12px] mx-0 mt-2 mb-0"
          >
            Dich selbst kannst du nicht entfernen, und es bleibt immer mindestens ein Superuser.
          </p>
        </div>
      </section>

      <!-- Übersicht -->
      <section
        v-else
        class="eu-card overflow-x-auto"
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
              <td :style="`padding: 10px 16px; font-size: 13px; ${o.dim ? 'color: var(--ink-dim)' : 'color: var(--ink-soft)'}`">
                {{ o.names }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section
        class="eu-card"
        data-testid="grant-log"
      >
        <div
          class="border-b border-line py-3 px-5"
        >
          <span class="pt-label text-ink-muted">ÄNDERUNGSPROTOKOLL</span>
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
      </section>
    </div>
  </PortalPage>
</template>

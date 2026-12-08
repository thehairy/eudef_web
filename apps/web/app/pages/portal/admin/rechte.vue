<script setup lang="ts">
/*
 * 06 Adminpanel · Berechtigungen (nur Superuser, AD-01, AD-02), aufgebaut wie die Demo („06 ADMINPANEL: RECHTE“):
 * Laufbahnen & Dienstposten (links auswählen und anpinnen, rechts die Funktionen als Häkchenliste), Mitglied mit „direkt“ und „effektiv über“, Superuser, Übersicht,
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
  { key: 'targets', label: 'Laufbahnen & Dienstposten' },
  { key: 'members', label: 'Mitglieder' },
  { key: 'super', label: 'Superuser' },
  { key: 'overview', label: 'Übersicht' },
  { key: 'texts', label: 'Funktionen' },
] as const
const tab = ref<(typeof TABS)[number]['key']>('targets')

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
/* Mehrere Funktionen auf einmal („Alle“/„Keine“ je Bereich) */
function grantMany(target: Record<string, number>, permissions: string[], on: boolean) {
  if (permissions.length === 1) return grant(target, permissions[0]!, on)
  return send('grant-many', { type: 'grantMany', permissions, target, on })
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
  <PortalPage title="Berechtigungen">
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
      <RightsTargetEditor
        v-if="tab === 'targets'"
        :groups="groups"
        :careers="data.careers"
        :posts="data.posts"
        :members="data.members"
        :busy="busy"
        @grant="grantMany"
      />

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
                  <template v-if="member.effective[p.key]">
                    <EuGlyph name="check" /> {{ member.effective[p.key]!.join(' · ') }}
                  </template>
                  <template v-else>
                    —
                  </template>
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

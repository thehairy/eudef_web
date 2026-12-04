<script setup lang="ts">
/*
 * 06 Rechte (nur Superuser, AD-01, AD-02): Funktionen je Laufbahn, Dienstposten und Mitglied,
 * „effektiv“ und „über“, Superuser, Übersicht mit Änderungsprotokoll.
 */
import { apiError, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Rechte · EUDEF', robots: 'noindex' })

const { me } = useAuth()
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
const selected = reactive({ careers: 0, posts: 0, members: 0 })

const areas = computed(() => {
  const out: { area: string, perms: NonNullable<typeof data.value>['permissions'] }[] = []
  for (const p of data.value?.permissions ?? []) {
    const g = out.find(x => x.area === p.area)
    if (g) g.perms.push(p)
    else out.push({ area: p.area, perms: [p] })
  }
  return out
})

const list = computed(() => {
  if (!data.value) return []
  if (tab.value === 'careers') return data.value.careers.map(c => ({ id: c.id, label: c.name, sub: `${c.keys.length} Funktionen` }))
  if (tab.value === 'posts') return data.value.posts.map(p => ({ id: p.id, label: p.name, sub: `${p.keys.length} Funktionen` }))
  return data.value.members.map(m => ({ id: m.id, label: m.callsign, sub: `${Object.keys(m.effective).length} wirksam · ${m.direct.length} direkt` }))
})
const kind = computed(() => (tab.value === 'careers' || tab.value === 'posts' || tab.value === 'members' ? tab.value : null))
const current = computed(() => {
  if (!data.value || !kind.value) return null
  const id = selected[kind.value] || list.value[0]?.id
  if (kind.value === 'careers') {
    const c = data.value.careers.find(x => x.id === id)
    return c && { id: c.id, keys: c.keys, member: null }
  }
  if (kind.value === 'posts') {
    const p = data.value.posts.find(x => x.id === id)
    return p && { id: p.id, keys: p.keys, member: null }
  }
  const m = data.value.members.find(x => x.id === id)
  return m && { id: m.id, keys: m.direct, member: m }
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
function toggle(permission: string, on: boolean) {
  if (!current.value || !kind.value) return
  const target = kind.value === 'careers' ? { career: current.value.id } : kind.value === 'posts' ? { post: current.value.id } : { member: current.value.id }
  return send(`grant-${permission}`, { type: 'grant', permission, target, on })
}

const newSuper = ref('')
const nonSupers = computed(() => (data.value?.members ?? []).filter(m => !m.isSuperuser).sort((a, b) => a.callsign.localeCompare(b.callsign, 'de')))
async function addSuper() {
  if (!newSuper.value) return
  await send('super-add', { type: 'superuser', memberId: Number(newSuper.value), on: true })
  newSuper.value = ''
}
const permName = (key: string) => data.value?.permissions.find(p => p.key === key)?.name ?? key
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader
      no="06 · ADMINPANEL"
      title="Rechte"
      lead="Ein Mitglied hat eine Funktion, wenn sie seiner Laufbahn, einem seiner Dienstposten oder ihm direkt zugewiesen ist. Superuser haben alle Funktionen."
    />
    <p
      v-if="!isSuperuser || error"
      class="eu-card p-5 type-body-s text-ink-muted"
    >
      Die Rechte verwalten nur Superuser.
    </p>
    <template v-else-if="data">
      <nav
        class="flex flex-wrap gap-1 border-b border-line"
        aria-label="Reiter"
      >
        <button
          v-for="t in TABS"
          :key="t.key"
          type="button"
          class="-mb-px border-b-2 px-3 py-2 type-body-s"
          :class="tab === t.key ? 'border-accent text-ink' : 'border-transparent text-ink-soft hover:text-ink'"
          :data-testid="`rights-tab-${t.key}`"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </nav>

      <!-- Laufbahnen, Dienstposten, Mitglieder -->
      <div
        v-if="kind"
        class="flex flex-wrap gap-6"
      >
        <ul class="eu-card flex max-h-[70vh] min-w-[220px] flex-[1_1_220px] flex-col overflow-y-auto py-2">
          <li
            v-for="item in list"
            :key="item.id"
          >
            <button
              type="button"
              class="flex w-full flex-col px-4 py-2 text-left hover:bg-surface-300"
              :class="current?.id === item.id && 'bg-surface-300'"
              :data-testid="`rights-target-${item.label}`"
              @click="selected[kind] = item.id"
            >
              <span class="type-body-s">{{ item.label }}</span>
              <span class="type-caption text-ink-dim">{{ item.sub }}</span>
            </button>
          </li>
        </ul>
        <div
          v-if="current"
          class="flex min-w-0 flex-[3_1_480px] flex-col gap-4"
        >
          <p
            v-if="current.member?.isSuperuser"
            class="type-body-s text-gold-text"
          >
            Superuser: hat alle Funktionen.
          </p>
          <section
            v-for="g in areas"
            :key="g.area"
            class="eu-card p-5"
          >
            <p class="type-label text-ink-dim">
              {{ g.area.toUpperCase() }}
            </p>
            <ul class="mt-3 flex flex-col gap-2">
              <li
                v-for="p in g.perms"
                :key="p.key"
                class="flex items-start gap-3"
              >
                <input
                  :id="`perm-${p.key}`"
                  type="checkbox"
                  class="mt-1 accent-(--accent)"
                  :checked="current.keys.includes(p.key)"
                  :disabled="busy === `grant-${p.key}`"
                  :data-testid="`perm-${p.key}`"
                  @change="toggle(p.key, ($event.target as HTMLInputElement).checked)"
                >
                <label
                  :for="`perm-${p.key}`"
                  class="flex flex-col"
                >
                  <span class="type-body-s">{{ p.name }}
                    <span
                      v-if="current.member && current.member.effective[p.key]"
                      class="type-tag ml-1 text-ok-text"
                      :data-testid="`effective-${p.key}`"
                    >effektiv · über {{ current.member.effective[p.key]!.join(', ') }}</span>
                  </span>
                  <span
                    v-if="p.description"
                    class="type-caption text-ink-dim"
                  >{{ p.description }}</span>
                </label>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <!-- Superuser -->
      <section
        v-else-if="tab === 'super'"
        class="eu-card flex max-w-[640px] flex-col gap-4 p-5"
        data-testid="superusers"
      >
        <p class="type-body-s text-ink-muted">
          Superuser haben alle Funktionen und verwalten dieses Panel. Du kannst dich nicht selbst entfernen; mindestens einer bleibt immer.
        </p>
        <ul class="flex flex-col divide-y divide-line">
          <li
            v-for="su in data.superusers"
            :key="su.id"
            class="flex items-center justify-between py-2"
          >
            <span class="type-body-s font-semibold">{{ su.callsign }}</span>
            <UButton
              size="xs"
              variant="outline"
              color="error"
              label="Entfernen"
              :loading="busy === `super-${su.id}`"
              @click="send(`super-${su.id}`, { type: 'superuser', memberId: su.id, on: false })"
            />
          </li>
        </ul>
        <form
          class="flex flex-wrap gap-2"
          @submit.prevent="addSuper"
        >
          <select
            v-model="newSuper"
            class="eu-control"
            aria-label="Superuser hinzufügen"
          >
            <option value="">
              Mitglied wählen …
            </option>
            <option
              v-for="m in nonSupers"
              :key="m.id"
              :value="String(m.id)"
            >
              {{ m.callsign }}
            </option>
          </select>
          <UButton
            type="submit"
            label="Hinzufügen"
            :disabled="!newSuper"
            :loading="busy === 'super-add'"
          />
        </form>
      </section>

      <!-- Übersicht -->
      <div
        v-else
        class="flex flex-wrap gap-6"
      >
        <section class="eu-card min-w-0 flex-[2_1_480px] overflow-x-auto">
          <table class="eu-table">
            <thead>
              <tr>
                <th>Funktion</th>
                <th>Wer hat sie</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="o in data.overview"
                :key="o.key"
              >
                <td class="align-top">
                  {{ permName(o.key) }}
                </td>
                <td class="type-body-s text-ink-soft">
                  <span
                    v-for="(h, i) in o.holders"
                    :key="h.id"
                    :title="`über ${h.via.join(', ')}`"
                  >{{ h.callsign }}{{ i < o.holders.length - 1 ? ', ' : '' }}</span>
                  <span
                    v-if="!o.holders.length"
                    class="text-ink-dim"
                  >niemand</span>
                </td>
              </tr>
            </tbody>
          </table>
        </section>
        <section
          class="eu-card flex min-w-0 flex-[1_1_320px] flex-col gap-2 p-5"
          data-testid="grant-log"
        >
          <p class="type-label text-ink-dim">
            ÄNDERUNGSPROTOKOLL
          </p>
          <ul class="flex flex-col divide-y divide-line">
            <li
              v-for="l in data.log"
              :key="l.id"
              class="py-2 type-body-s"
            >
              <p>{{ l.text }}</p>
              <p class="type-caption text-ink-dim">
                {{ fmtWhen(l.at) }} · {{ l.actor ?? 'Import' }}
              </p>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </div>
</template>

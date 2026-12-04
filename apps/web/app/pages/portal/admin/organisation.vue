<script setup lang="ts">
/*
 * 06.6 Organisation (Recht „Organisation bearbeiten“, AD-17 bis AD-22). Alle Änderungen wirken sofort.
 * Reiter: Organigramm, OEs, Dienstposten, Laufbahnen (mit Wechselregeln ab der Ausbaustufe „Beförderung“), Aufnahme-Checkliste.
 */
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Organisation · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, refresh, error } = await useFetch('/api/admin/org')

const TABS = [
  { key: 'chart', label: 'Organigramm' },
  { key: 'units', label: 'OEs' },
  { key: 'posts', label: 'Dienstposten' },
  { key: 'careers', label: 'Laufbahnen' },
  { key: 'steps', label: 'Aufnahme-Checkliste' },
] as const
const tab = ref<(typeof TABS)[number]['key']>('chart')

const busy = ref(false)
const pending = ref<{ action: Record<string, unknown>, issues: string[] } | null>(null)
async function send(action: Record<string, unknown>, done?: string) {
  busy.value = true
  try {
    const res = await $fetch('/api/admin/org', { method: 'POST', body: action })
    pending.value = null
    if (done) toast.add({ title: done, color: 'success' })
    await refresh()
    return res
  }
  catch (e) {
    const err = apiError(e)
    if (err.status === 409 && err.confirm) pending.value = { action, issues: err.confirm }
    else toast.add({ title: err.message, color: 'error' })
    return null
  }
  finally {
    busy.value = false
  }
}

/* Organigramm */
const newDept = reactive({ name: '', code: '', staffCode: '' })
const newSection = reactive<Record<number, string>>({})
const postName = (id: number) => data.value?.posts.find(p => p.id === id)?.name ?? ''
function toggleLead(dep: { id: number, leadPostIds: number[] }, postId: number) {
  const next = dep.leadPostIds.includes(postId) ? dep.leadPostIds.filter(x => x !== postId) : [...dep.leadPostIds, postId]
  return send({ type: 'department.lead', id: dep.id, postIds: next })
}

/* OEs */
const newUnit = reactive({ name: '', color: '#4A86C5', reserve: false })
const unitLead = reactive<Record<number, string>>({})

/* Dienstposten */
const postId = ref<number | null>(null)
const post = computed(() => data.value?.posts.find(p => p.id === postId.value) ?? null)
const postForm = reactive({ name: '', place: '', title: '', target: 1, minRankId: '', careerIds: [] as number[], holderIds: [] as number[] })
watch(post, (p) => {
  if (!p) return
  Object.assign(postForm, {
    name: p.name,
    place: p.sectionId ? `s${p.sectionId}` : p.departmentId ? `d${p.departmentId}` : '',
    title: p.title,
    target: p.target,
    minRankId: p.minRankId ? String(p.minRankId) : '',
    careerIds: [...p.careerIds],
    holderIds: [...p.holderIds],
  })
}, { immediate: true })
const places = computed(() => (data.value?.departments ?? []).filter(d => d.kind !== 'oe').flatMap(d => [
  { value: `d${d.id}`, label: `${d.name} · Leitung` },
  ...d.sections.map(s => ({ value: `s${s.id}`, label: `${d.name} · ${s.name || '(ohne Namen)'}` })),
]))
function savePost() {
  if (!post.value) return
  const place = postForm.place
  return send({
    type: 'post.update',
    id: post.value.id,
    name: postForm.name,
    departmentId: place.startsWith('d') ? Number(place.slice(1)) : null,
    sectionId: place.startsWith('s') ? Number(place.slice(1)) : null,
    title: postForm.title,
    target: Number(postForm.target) || 0,
    minRankId: postForm.minRankId ? Number(postForm.minRankId) : null,
    careerIds: postForm.careerIds,
  }, 'Dienstposten gespeichert.')
}
const toggleIn = (list: number[], id: number) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])
const newPost = ref('')
async function createPost() {
  const res = await send({ type: 'post.create', name: newPost.value }, 'Dienstposten angelegt.')
  if (res?.id) {
    newPost.value = ''
    postId.value = res.id
  }
}

/* Aufnahme-Checkliste */
const newStep = ref('')
const stepText = reactive<Record<number, string>>({})
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader
      no="06.6 · ADMINPANEL"
      title="Organisation"
      lead="Alle Änderungen wirken sofort."
    />
    <p
      v-if="error"
      class="eu-card p-5 type-body-s text-ink-muted"
    >
      Dafür brauchst du das Recht „Organisation bearbeiten“.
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
          :data-testid="`org-tab-${t.key}`"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </nav>

      <!-- Bestätigung bei fehlenden Voraussetzungen (AD-20) -->
      <div
        v-if="pending"
        class="flex flex-wrap items-center gap-3 rounded-md border border-warn bg-warn-soft px-4 py-3 type-body-s text-warn-text"
        role="alert"
      >
        <span>Voraussetzungen nicht erfüllt: {{ pending.issues.join('; ') }}</span>
        <UButton
          size="sm"
          color="warning"
          label="Trotzdem vergeben"
          :loading="busy"
          @click="send({ ...pending.action, confirm: true }, 'Vergeben.')"
        />
        <UButton
          size="sm"
          variant="ghost"
          color="neutral"
          label="Abbrechen"
          @click="pending = null; refresh()"
        />
      </div>

      <!-- Organigramm (AD-17) -->
      <div
        v-if="tab === 'chart'"
        class="flex flex-col gap-4"
      >
        <section
          v-for="(d, i) in data.departments"
          :key="d.id"
          class="eu-card flex flex-col gap-3 p-5"
          data-testid="admin-department"
        >
          <form
            class="flex flex-wrap items-end gap-2"
            @submit.prevent="send({ type: 'department.update', id: d.id, name: d.name, code: d.code, staffCode: d.staffCode, echelon: d.echelon }, 'Gespeichert.')"
          >
            <label class="flex flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Name</span>
              <input
                v-model="d.name"
                class="eu-control"
                required
              >
            </label>
            <label class="flex w-20 flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Kürzel</span>
              <input
                v-model="d.code"
                class="eu-control"
                maxlength="8"
              >
            </label>
            <label class="flex w-20 flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Stab</span>
              <input
                v-model="d.staffCode"
                class="eu-control"
                maxlength="8"
              >
            </label>
            <UButton
              type="submit"
              size="sm"
              variant="outline"
              color="neutral"
              label="Speichern"
            />
            <UButton
              size="sm"
              variant="ghost"
              color="neutral"
              icon="i-lucide-arrow-up"
              aria-label="Nach oben"
              :disabled="i === 0"
              @click="send({ type: 'department.move', id: d.id, dir: -1 })"
            />
            <UButton
              size="sm"
              variant="ghost"
              color="neutral"
              icon="i-lucide-arrow-down"
              aria-label="Nach unten"
              :disabled="i === data.departments.length - 1"
              @click="send({ type: 'department.move', id: d.id, dir: 1 })"
            />
            <UButton
              v-if="d.kind === 'staff'"
              size="sm"
              variant="ghost"
              color="error"
              label="Entfernen"
              @click="send({ type: 'department.delete', id: d.id }, 'Abteilung entfernt.')"
            />
          </form>
          <details v-if="d.kind !== 'oe'">
            <summary class="cursor-pointer type-body-s text-ink-soft">
              Leitung: {{ d.leadPostIds.map(postName).join(', ') || '–' }}
            </summary>
            <div class="mt-2 grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-1">
              <label
                v-for="p in data.posts.filter(x => !x.isOeLead)"
                :key="p.id"
                class="flex items-center gap-2 type-body-s"
              >
                <input
                  type="checkbox"
                  class="accent-(--accent)"
                  :checked="d.leadPostIds.includes(p.id)"
                  @change="toggleLead(d, p.id)"
                >{{ p.name }}
              </label>
            </div>
          </details>
          <p
            v-else
            class="type-caption text-ink-dim"
          >
            Die Einheiten dieser Abteilung sind die OEs (Reiter „OEs“).
          </p>
          <ul
            v-if="d.kind !== 'oe'"
            class="flex flex-col gap-2 border-t border-line pt-3"
          >
            <li
              v-for="(s, j) in d.sections"
              :key="s.id"
              class="flex flex-wrap items-center gap-2"
            >
              <input
                v-model="s.name"
                class="eu-control flex-1"
                :aria-label="`Einheit ${s.name}`"
                @change="send({ type: 'section.update', id: s.id, name: s.name })"
              >
              <UButton
                size="xs"
                variant="ghost"
                color="neutral"
                icon="i-lucide-arrow-up"
                aria-label="Nach oben"
                :disabled="j === 0"
                @click="send({ type: 'section.move', id: s.id, dir: -1 })"
              />
              <UButton
                size="xs"
                variant="ghost"
                color="neutral"
                icon="i-lucide-arrow-down"
                aria-label="Nach unten"
                :disabled="j === d.sections.length - 1"
                @click="send({ type: 'section.move', id: s.id, dir: 1 })"
              />
              <UButton
                size="xs"
                variant="ghost"
                color="error"
                label="Entfernen"
                @click="send({ type: 'section.delete', id: s.id }, 'Einheit entfernt; ihre Dienstposten sind jetzt ohne Einheit.')"
              />
            </li>
            <li>
              <form
                class="flex gap-2"
                @submit.prevent="send({ type: 'section.create', departmentId: d.id, name: newSection[d.id] ?? '' }, 'Einheit angelegt.').then(() => (newSection[d.id] = ''))"
              >
                <input
                  v-model="newSection[d.id]"
                  class="eu-control flex-1"
                  placeholder="Neue Einheit …"
                  :aria-label="`Neue Einheit in ${d.name}`"
                >
                <UButton
                  type="submit"
                  size="sm"
                  variant="outline"
                  color="neutral"
                  label="+ Einheit"
                />
              </form>
            </li>
          </ul>
        </section>
        <form
          class="eu-card flex flex-wrap items-end gap-2 border-dashed p-5"
          @submit.prevent="send({ type: 'department.create', ...newDept }, 'Abteilung angelegt.').then(r => r && Object.assign(newDept, { name: '', code: '', staffCode: '' }))"
        >
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Neue Abteilung</span>
            <input
              v-model="newDept.name"
              class="eu-control"
              required
              name="deptName"
            >
          </label>
          <label class="flex w-20 flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Kürzel</span>
            <input
              v-model="newDept.code"
              class="eu-control"
              maxlength="8"
            >
          </label>
          <label class="flex w-20 flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Stab</span>
            <input
              v-model="newDept.staffCode"
              class="eu-control"
              maxlength="8"
            >
          </label>
          <UButton
            type="submit"
            label="Anlegen"
          />
        </form>
      </div>

      <!-- OEs (AD-18, AD-19) -->
      <div
        v-else-if="tab === 'units'"
        class="flex flex-col gap-4"
      >
        <section
          v-for="(u, i) in data.orgUnits"
          :key="u.id"
          class="eu-card flex flex-wrap items-end gap-3 p-5"
          data-testid="admin-unit"
        >
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Name</span>
            <input
              v-model="u.name"
              class="eu-control"
              :disabled="u.kind === 'unassigned'"
              name="unitName"
            >
          </label>
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Farbe</span>
            <input
              :value="u.color ?? '#7C8595'"
              type="color"
              class="eu-control h-9 w-14 p-1"
              @input="u.color = ($event.target as HTMLInputElement).value.toUpperCase()"
            >
          </label>
          <UButton
            size="sm"
            variant="outline"
            color="neutral"
            label="Speichern"
            @click="send({ type: 'unit.update', id: u.id, name: u.name, color: u.color }, 'OE gespeichert.')"
          />
          <label
            v-if="u.leadPostId"
            class="flex flex-col gap-1 type-body-s"
          >
            <span class="text-ink-muted">Leitung ({{ postName(u.leadPostId) }})</span>
            <select
              :value="unitLead[u.id] ?? String(u.leadIds[0] ?? '')"
              class="eu-control"
              name="unitLead"
              @change="send({ type: 'unit.lead', id: u.id, memberIds: ($event.target as HTMLSelectElement).value ? [Number(($event.target as HTMLSelectElement).value)] : [] }, 'Leitung vergeben.')"
            >
              <option value="">
                vakant
              </option>
              <option
                v-for="p in data.people"
                :key="p.id"
                :value="String(p.id)"
              >
                {{ p.callsign }}
              </option>
            </select>
          </label>
          <span class="type-caption text-ink-dim">{{ u.memberCount }} Mitglieder</span>
          <span class="ml-auto flex gap-1">
            <UButton
              size="sm"
              variant="ghost"
              color="neutral"
              icon="i-lucide-arrow-up"
              aria-label="Nach oben"
              :disabled="i === 0"
              @click="send({ type: 'unit.move', id: u.id, dir: -1 })"
            />
            <UButton
              size="sm"
              variant="ghost"
              color="neutral"
              icon="i-lucide-arrow-down"
              aria-label="Nach unten"
              :disabled="i === data.orgUnits.length - 1"
              @click="send({ type: 'unit.move', id: u.id, dir: 1 })"
            />
            <UButton
              v-if="u.kind !== 'unassigned'"
              size="sm"
              variant="ghost"
              color="error"
              label="Löschen"
              @click="send({ type: 'unit.delete', id: u.id }, 'OE gelöscht.')"
            />
          </span>
        </section>
        <form
          class="eu-card flex flex-wrap items-end gap-3 border-dashed p-5"
          @submit.prevent="send({ type: 'unit.create', ...newUnit }, 'OE angelegt, mit Leiter-Posten und Standardrechten.').then(r => r && Object.assign(newUnit, { name: '', reserve: false }))"
        >
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Neue OE</span>
            <input
              v-model="newUnit.name"
              class="eu-control"
              required
              placeholder="5. Organisationseinheit"
              name="newUnit"
            >
          </label>
          <label class="flex flex-col gap-1 type-body-s">
            <span class="text-ink-muted">Farbe</span>
            <input
              v-model="newUnit.color"
              type="color"
              class="eu-control h-9 w-14 p-1"
            >
          </label>
          <label class="flex items-center gap-2 type-body-s">
            <input
              v-model="newUnit.reserve"
              type="checkbox"
              class="accent-(--accent)"
            >Reserve
          </label>
          <UButton
            type="submit"
            label="Anlegen"
          />
          <p class="w-full type-caption text-ink-dim">
            Eine neue OE bringt ihren Leiter-Posten mit den Rechten „Urlaubsanträge bestätigen“, „Anwärter aufnehmen“ und „Interne Notizen lesen &amp; schreiben“ mit.
          </p>
        </form>
      </div>

      <!-- Dienstposten (AD-20) -->
      <div
        v-else-if="tab === 'posts'"
        class="flex flex-wrap gap-6"
      >
        <div class="eu-card flex max-h-[75vh] min-w-[240px] flex-[1_1_240px] flex-col overflow-y-auto py-2">
          <button
            v-for="p in data.posts"
            :key="p.id"
            type="button"
            class="flex justify-between gap-2 px-4 py-2 text-left type-body-s hover:bg-surface-300"
            :class="postId === p.id && 'bg-surface-300'"
            :data-testid="`post-${p.name}`"
            @click="postId = p.id"
          >
            <span>{{ p.name }}</span>
            <span class="type-data text-ink-dim">{{ p.holderIds.length }}/{{ p.target }}</span>
          </button>
          <form
            class="mt-2 flex gap-2 border-t border-line px-4 pt-3"
            @submit.prevent="createPost"
          >
            <input
              v-model="newPost"
              class="eu-control min-w-0 flex-1"
              placeholder="Neuer Dienstposten …"
              aria-label="Neuer Dienstposten"
              required
            >
            <UButton
              type="submit"
              size="sm"
              label="+"
              aria-label="Anlegen"
            />
          </form>
        </div>
        <section
          v-if="post"
          class="eu-card flex min-w-0 flex-[3_1_480px] flex-col gap-4 p-5"
          data-testid="post-editor"
        >
          <div class="flex flex-wrap gap-3">
            <label class="flex flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Name</span>
              <input
                v-model="postForm.name"
                class="eu-control"
                :disabled="post.isOeLead"
                name="postName"
              >
            </label>
            <label class="flex flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Einheit im Organigramm</span>
              <select
                v-model="postForm.place"
                class="eu-control"
                name="postPlace"
              >
                <option value="">
                  ohne Einheit
                </option>
                <option
                  v-for="pl in places"
                  :key="pl.value"
                  :value="pl.value"
                >
                  {{ pl.label }}
                </option>
              </select>
            </label>
            <label class="flex flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Titel im Organigramm</span>
              <input
                v-model="postForm.title"
                class="eu-control"
                name="postTitle"
              >
            </label>
            <label class="flex w-24 flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Soll</span>
              <input
                v-model.number="postForm.target"
                type="number"
                min="0"
                max="99"
                class="eu-control"
                name="postTarget"
              >
            </label>
            <label class="flex flex-col gap-1 type-body-s">
              <span class="text-ink-muted">Mindestrang</span>
              <select
                v-model="postForm.minRankId"
                class="eu-control"
                name="postMinRank"
              >
                <option value="">
                  keiner
                </option>
                <option
                  v-for="r in data.ranks"
                  :key="r.id"
                  :value="String(r.id)"
                >
                  {{ r.name }} ({{ r.track }})
                </option>
              </select>
            </label>
          </div>
          <fieldset>
            <legend class="type-body-s text-ink-muted">
              Laufbahnen (keine = alle)
            </legend>
            <div class="mt-1 flex flex-wrap gap-3">
              <label
                v-for="c in data.careers"
                :key="c.id"
                class="flex items-center gap-1.5 type-body-s"
              >
                <input
                  type="checkbox"
                  class="accent-(--accent)"
                  :checked="postForm.careerIds.includes(c.id)"
                  @change="postForm.careerIds = toggleIn(postForm.careerIds, c.id)"
                >{{ c.name }}
              </label>
            </div>
          </fieldset>
          <div class="flex flex-wrap gap-2">
            <UButton
              label="Speichern"
              :loading="busy"
              @click="savePost"
            />
            <UButton
              variant="ghost"
              color="neutral"
              icon="i-lucide-arrow-up"
              aria-label="Nach oben"
              @click="send({ type: 'post.move', id: post.id, dir: -1 })"
            />
            <UButton
              variant="ghost"
              color="neutral"
              icon="i-lucide-arrow-down"
              aria-label="Nach unten"
              @click="send({ type: 'post.move', id: post.id, dir: 1 })"
            />
            <UButton
              variant="outline"
              color="error"
              label="Löschen"
              @click="send({ type: 'post.delete', id: post.id }, 'Dienstposten gelöscht.').then(r => r && (postId = null))"
            />
          </div>
          <fieldset class="border-t border-line pt-3">
            <legend class="type-body-s text-ink-muted">
              Inhaber
            </legend>
            <div class="mt-2 grid max-h-64 grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-1 overflow-y-auto">
              <label
                v-for="p in data.people"
                :key="p.id"
                class="flex items-center gap-1.5 type-body-s"
              >
                <input
                  type="checkbox"
                  class="accent-(--accent)"
                  :checked="postForm.holderIds.includes(p.id)"
                  :name="`holder-${p.callsign}`"
                  @change="postForm.holderIds = toggleIn(postForm.holderIds, p.id)"
                >{{ p.callsign }}
              </label>
            </div>
            <UButton
              class="mt-3"
              variant="outline"
              color="neutral"
              label="Inhaber speichern"
              :loading="busy"
              @click="send({ type: 'post.holders', id: post.id, memberIds: postForm.holderIds }, 'Inhaber gespeichert und in der Dienstakte eingetragen.')"
            />
          </fieldset>
        </section>
        <p
          v-else
          class="type-body-s text-ink-muted"
        >
          Dienstposten links auswählen.
        </p>
      </div>

      <!-- Laufbahnen -->
      <section
        v-else-if="tab === 'careers'"
        class="eu-card flex flex-col gap-2 p-5"
      >
        <ol class="list-decimal pl-5 type-body-s">
          <li
            v-for="c in data.careers"
            :key="c.id"
          >
            {{ c.name }}
          </li>
        </ol>
        <p class="type-caption text-ink-dim">
          Reihenfolge, Wechselregeln und die Liste der Wechselbereiten folgen mit der Ausbaustufe „Beförderung & Sanktionen“.
        </p>
      </section>

      <!-- Aufnahme-Checkliste (AD-22) -->
      <section
        v-else
        class="eu-card flex max-w-[720px] flex-col gap-2 p-5"
        data-testid="admin-steps"
      >
        <div
          v-for="(st, i) in data.steps"
          :key="st.id"
          class="flex items-center gap-2"
        >
          <input
            :value="stepText[st.id] ?? st.text"
            class="eu-control flex-1"
            :aria-label="`Punkt ${i + 1}`"
            @input="stepText[st.id] = ($event.target as HTMLInputElement).value"
            @change="send({ type: 'step.update', id: st.id, text: stepText[st.id] ?? st.text })"
          >
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            icon="i-lucide-arrow-up"
            aria-label="Nach oben"
            :disabled="i === 0"
            @click="send({ type: 'step.move', id: st.id, dir: -1 })"
          />
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            icon="i-lucide-arrow-down"
            aria-label="Nach unten"
            :disabled="i === data.steps.length - 1"
            @click="send({ type: 'step.move', id: st.id, dir: 1 })"
          />
          <UButton
            size="xs"
            variant="ghost"
            color="error"
            label="Entfernen"
            @click="send({ type: 'step.delete', id: st.id })"
          />
        </div>
        <form
          class="flex gap-2 border-t border-line pt-3"
          @submit.prevent="send({ type: 'step.create', text: newStep }, 'Punkt ergänzt.').then(r => r && (newStep = ''))"
        >
          <input
            v-model="newStep"
            class="eu-control flex-1"
            placeholder="Neuer Punkt …"
            aria-label="Neuer Punkt"
            required
          >
          <UButton
            type="submit"
            label="Hinzufügen"
          />
        </form>
      </section>
    </template>
  </div>
</template>

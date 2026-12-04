<script setup lang="ts">
/*
 * 06.6 Organisation (Recht „Organisation bearbeiten“, AD-17 bis AD-22), aufgebaut wie die Demo („06.6 ORGANISATION“).
 * Jede Änderung wird beim Verlassen des Feldes gespeichert und wirkt sofort im Organigramm, in der Liste und in den Dossiers.
 * Reiter: Organigramm, OEs, Dienstposten, Laufbahnen (Wechselregeln ab der Ausbaustufe „Beförderung“), Aufnahme-Checkliste.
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
    await refresh()
    return null
  }
  finally {
    busy.value = false
  }
}
const val = (e: Event) => (e.target as HTMLInputElement).value

type Data = NonNullable<typeof data.value>
type Dept = Data['departments'][number]
type Post = Data['posts'][number]

/* ---------- Organigramm ---------- */
const command = computed(() => data.value?.departments.find(d => d.kind === 'command') ?? null)
const staff = computed(() => data.value?.departments.filter(d => d.kind !== 'command') ?? [])
const postsAt = (pred: (p: Post) => boolean) => (data.value?.posts ?? []).filter(pred)
const chipText = (p: Post) => `${p.title || p.name}${p.target ? ` · Soll ${p.target}` : ''}`
function updateDept(d: Dept, patch: Partial<Pick<Dept, 'name' | 'code' | 'staffCode' | 'echelon'>>) {
  return send({ type: 'department.update', id: d.id, name: d.name, code: d.code, staffCode: d.staffCode, echelon: d.echelon, ...patch })
}
function setDeptCode(d: Dept, v: string) {
  return updateDept(d, d.staffCode ? { staffCode: v } : { code: v })
}
function addDepartment() {
  return send({ type: 'department.create', name: 'Neue Abteilung', code: '', staffCode: `S${staff.value.length}` }, 'Abteilung angelegt.')
}

/* ---------- OEs ---------- */
const newUnit = ref('')
async function addUnit() {
  if (await send({ type: 'unit.create', name: newUnit.value, color: '#4A86C5' }, 'OE angelegt.')) newUnit.value = ''
}
const peopleByName = computed(() => [...(data.value?.people ?? [])].sort((a, b) => a.callsign.localeCompare(b.callsign, 'de')))

/* ---------- Dienstposten ---------- */
const places = computed(() => (data.value?.departments ?? []).filter(d => d.kind !== 'oe').flatMap(d => [
  { value: `d${d.id}`, label: d.kind === 'command' ? `${d.name} · Kommandantur` : `${d.staffCode || d.code} · Leitung` },
  ...d.sections.map(s => ({ value: `s${s.id}`, label: `${d.staffCode || d.code} · ${s.name || '(ohne Namen)'}` })),
]))
const placeOf = (p: Post) => (p.sectionId ? `s${p.sectionId}` : p.departmentId ? `d${p.departmentId}` : '')
function updatePost(p: Post, patch: Partial<{ name: string, place: string, title: string, target: number, minRankId: number | null, careerIds: number[] }>) {
  const place = patch.place ?? placeOf(p)
  return send({
    type: 'post.update',
    id: p.id,
    name: patch.name ?? p.name,
    departmentId: place.startsWith('d') ? Number(place.slice(1)) : null,
    sectionId: place.startsWith('s') ? Number(place.slice(1)) : null,
    title: patch.title ?? p.title,
    target: patch.target ?? p.target,
    minRankId: patch.minRankId !== undefined ? patch.minRankId : p.minRankId,
    careerIds: patch.careerIds ?? p.careerIds,
  })
}
const holderNames = (p: Post) => p.holderIds.map(id => data.value?.people.find(x => x.id === id)?.callsign).filter(Boolean).join(', ') || 'niemand'
const careerName = (id: number) => data.value?.careers.find(c => c.id === id)?.name ?? ''
const rankOpts = computed(() => data.value?.ranks ?? [])
const newPost = ref('')
async function addPost() {
  if (await send({ type: 'post.create', name: newPost.value }, 'Dienstposten angelegt.')) newPost.value = ''
}

/* ---------- Aufnahme-Checkliste ---------- */
const newStep = ref('')
async function addStep() {
  if (await send({ type: 'step.create', text: newStep.value }, 'Punkt angelegt.')) newStep.value = ''
}

const ctl = 'min-height: 36px; padding: 0 8px; background: var(--bg)'
const sq = 'min-width: 32px; min-height: 32px; border-radius: 3px'
const addBtn = 'min-height: 38px; padding: 0 14px; border-radius: 4px; border: 1px solid var(--accent); background: transparent; color: var(--accent-text); font-size: 13px; font-weight: 600; cursor: pointer'
const chip = 'display: inline-flex; padding: 2px 8px; border-radius: 4px; background: var(--surface-300); border: 1px solid var(--line-strong)'
const arrow = 'min-width: 24px; min-height: 24px; padding: 0; border: none; background: transparent; cursor: pointer'
</script>

<template>
  <PortalPage title="Organisation">
    <p
      v-if="error"
      class="eu-card c-muted t-14 m-0"
      style="padding: 20px"
    >
      Die Organisation bearbeitet, wer „Organisation bearbeiten“ hat.
    </p>
    <div
      v-else-if="data"
      class="pt-col g-16"
    >
      <p
        class="c-soft t-14 m-0"
        style="max-width: 1100px"
      >
        Aufbau der Einheit: Organigramm, Organisationseinheiten, Dienstposten mit Voraussetzungen, Laufbahnen mit Wechselregeln und die Checkliste für neue Mitglieder. Änderungen wirken sofort im Organigramm, in der Mitgliederliste und in den Dossiers.
      </p>
      <div
        role="tablist"
        aria-label="Organisation"
        class="pt-divider pt-wrap"
      >
        <button
          v-for="t in TABS"
          :key="t.key"
          type="button"
          role="tab"
          :aria-selected="tab === t.key"
          :data-testid="`org-tab-${t.key}`"
          :style="`min-height: 44px; padding: 0 16px; background: transparent; border: none; border-bottom: 2px solid transparent; font-size: 14px; font-weight: 600; cursor: pointer; ${tab === t.key ? 'color: var(--ink); border-bottom-color: var(--accent)' : 'color: var(--ink-muted)'}`"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </div>

      <div
        v-if="pending"
        role="alert"
        class="pt-col g-10"
        style="padding: 12px 14px; border: 1px solid var(--warn); border-radius: 4px; background: rgba(217,119,6,0.16)"
      >
        <span class="c-ink t-13">Voraussetzungen nicht erfüllt: {{ pending.issues.join('; ') }}</span>
        <span class="pt-flex g-8"><button
          type="button"
          style="min-height: 36px; padding: 0 12px; border-radius: 3px; border: none; background: var(--accent); color: var(--bg); font-size: 12px; font-weight: 600; cursor: pointer"
          :disabled="busy"
          @click="send({ ...pending.action, confirm: true }, 'Leitung vergeben.')"
        >Trotzdem vergeben</button><button
          type="button"
          class="pt-btn t-12"
          style="min-height: 36px; padding: 0 12px; border-radius: 3px"
          @click="pending = null"
        >Abbrechen</button></span>
      </div>

      <!-- Organigramm -->
      <section
        v-if="tab === 'chart'"
        aria-label="Organigramm bearbeiten"
        class="eu-card"
      >
        <div class="pt-card-head pt-col g-4">
          <span class="pt-label c-muted">ORGANIGRAMM · EINHEITEN</span><span class="c-muted t-12">Abteilungen und Einheiten anlegen, umbenennen und sortieren. Welche Dienstposten (mit Soll-Stärke) zu einer Einheit gehören, stellst du im Reiter „Dienstposten“ ein. Entfernte Einheiten nehmen ihre Dienstposten nicht mit – die Dienstposten bleiben, nur ohne Einheit.</span>
        </div>
        <div
          v-if="command"
          class="pt-divider pt-wrap pt-center g-8"
          style="padding: 12px 20px"
        >
          <span
            class="c-muted t-13"
            style="min-width: 120px"
          >Kommandantur</span>
          <input
            type="text"
            :value="command.name"
            aria-label="Name der Kommandantur"
            class="pt-control t-13"
            :style="`${ctl}; flex: 0 1 220px`"
            @change="updateDept(command, { name: val($event) })"
          >
          <template
            v-for="(p, i) in postsAt(x => x.departmentId === command!.id && !x.sectionId)"
            :key="p.id"
          >
            <span
              class="c-soft t-12 pt-center g-4"
              :style="chip"
            ><button
              type="button"
              :disabled="i === 0"
              :aria-label="`${p.name} nach links`"
              class="c-muted t-12"
              :style="arrow"
              @click="send({ type: 'post.move', id: p.id, dir: -1 })"
            >◀</button>{{ chipText(p) }}<button
              type="button"
              :aria-label="`${p.name} nach rechts`"
              class="c-muted t-12"
              :style="arrow"
              @click="send({ type: 'post.move', id: p.id, dir: 1 })"
            >▶</button></span>
          </template>
        </div>
        <div class="row-grid">
          <div
            v-for="d in staff"
            :key="d.id"
            class="pt-divider pt-col g-8"
            style="padding: 12px 20px"
            data-testid="admin-department"
          >
            <div class="pt-wrap pt-center g-8">
              <span
                class="c-muted t-13"
                style="min-width: 120px"
              >Abteilung</span>
              <input
                type="text"
                :value="d.staffCode || d.code"
                aria-label="Kürzel der Abteilung"
                class="pt-control t-13"
                :style="`${ctl}; width: 70px`"
                @change="setDeptCode(d, val($event))"
              >
              <input
                type="text"
                :value="d.name"
                aria-label="Name der Abteilung"
                class="pt-control t-13"
                :style="`${ctl}; flex: 0 1 280px`"
                @change="updateDept(d, { name: val($event) })"
              >
              <button
                type="button"
                aria-label="Abteilung nach oben"
                class="pt-btn-quiet c-soft"
                :style="sq"
                @click="send({ type: 'department.move', id: d.id, dir: -1 })"
              >
                ▲
              </button>
              <button
                type="button"
                aria-label="Abteilung nach unten"
                class="pt-btn-quiet c-soft"
                :style="sq"
                @click="send({ type: 'department.move', id: d.id, dir: 1 })"
              >
                ▼
              </button>
              <button
                type="button"
                :aria-label="`Abteilung ${d.name} entfernen`"
                class="pt-btn-quiet c-danger"
                :style="sq"
                @click="send({ type: 'department.delete', id: d.id }, 'Abteilung entfernt.')"
              >
                ×
              </button>
              <span
                v-for="p in postsAt(x => x.departmentId === d.id && !x.sectionId)"
                :key="p.id"
                class="c-soft t-12 pt-center g-4"
                :style="chip"
              >Leitung: {{ chipText(p) }}</span>
            </div>
            <p
              v-if="d.kind === 'oe'"
              class="m-0 c-dim t-12"
              style="padding-left: 128px"
            >
              Die Einheiten sind die Organisationseinheiten – anlegen, umbenennen und Leitung im Reiter „OEs“.
            </p>
            <template v-else>
              <div
                v-for="sec in d.sections"
                :key="sec.id"
                class="pt-wrap pt-center g-8"
                style="padding-left: 128px"
              >
                <span class="c-dim t-12">Einheit</span>
                <input
                  type="text"
                  :value="sec.name"
                  aria-label="Name der Einheit"
                  class="pt-control t-13"
                  :style="`${ctl}; flex: 0 1 240px`"
                  @change="send({ type: 'section.update', id: sec.id, name: val($event) })"
                >
                <button
                  type="button"
                  aria-label="Einheit nach oben"
                  class="pt-btn-quiet c-soft"
                  :style="sq"
                  @click="send({ type: 'section.move', id: sec.id, dir: -1 })"
                >
                  ▲
                </button>
                <button
                  type="button"
                  aria-label="Einheit nach unten"
                  class="pt-btn-quiet c-soft"
                  :style="sq"
                  @click="send({ type: 'section.move', id: sec.id, dir: 1 })"
                >
                  ▼
                </button>
                <button
                  type="button"
                  :aria-label="`Einheit ${sec.name} entfernen`"
                  class="pt-btn-quiet c-danger"
                  :style="sq"
                  @click="send({ type: 'section.delete', id: sec.id }, 'Einheit entfernt.')"
                >
                  ×
                </button>
                <span
                  v-for="(p, i) in postsAt(x => x.sectionId === sec.id)"
                  :key="p.id"
                  class="c-soft t-12 pt-center g-4"
                  :style="chip"
                ><button
                  type="button"
                  :disabled="i === 0"
                  :aria-label="`${p.name} nach links`"
                  class="c-muted t-12"
                  :style="arrow"
                  @click="send({ type: 'post.move', id: p.id, dir: -1 })"
                >◀</button>{{ chipText(p) }}<button
                  type="button"
                  :aria-label="`${p.name} nach rechts`"
                  class="c-muted t-12"
                  :style="arrow"
                  @click="send({ type: 'post.move', id: p.id, dir: 1 })"
                >▶</button></span>
                <span
                  v-if="!postsAt(x => x.sectionId === sec.id).length"
                  class="c-dim t-12"
                >noch keine Dienstposten</span>
              </div>
              <div style="padding-left: 128px">
                <button
                  type="button"
                  class="pt-btn-add t-12"
                  style="min-height: 32px; padding: 0 10px; border-radius: 3px"
                  @click="send({ type: 'section.create', departmentId: d.id, name: 'Neue Einheit' })"
                >
                  + Einheit
                </button>
              </div>
            </template>
          </div>
        </div>
        <div style="padding: 12px 20px 16px">
          <button
            type="button"
            :style="addBtn"
            @click="addDepartment"
          >
            + Abteilung
          </button>
        </div>
      </section>

      <!-- OEs -->
      <section
        v-else-if="tab === 'units'"
        aria-label="Organisationseinheiten bearbeiten"
        class="eu-card"
      >
        <div class="pt-card-head pt-col g-4">
          <span class="pt-label c-muted">ORGANISATIONSEINHEITEN</span><span class="c-muted t-12">Name, Farbe und Leitung. Jede OE ist eine Einheit der Abteilung „Züge / OEs“ im Organigramm; ihre Leitung ist der Dienstposten „Leiter …“ (Rechte standardmäßig: Urlaub bestätigen, Anwärter aufnehmen, Interne Notizen – änderbar in 06). Mitglieder ordnest du im Dossier zu (Verwaltung → Laufbahn, Dienstposten &amp; OE). Löschen geht nur bei leeren OEs; „Ohne Zuordnung“ bleibt immer.</span>
        </div>
        <div class="row-grid">
          <div
            v-for="u in data.orgUnits"
            :key="u.id"
            class="pt-divider pt-wrap pt-center g-8"
            style="padding: 10px 20px"
            data-testid="admin-unit"
            :data-unit="u.name"
          >
            <input
              type="color"
              :value="u.color ?? '#7C8595'"
              :aria-label="`Farbe ${u.name}`"
              style="width: 40px; height: 36px; padding: 2px; border-radius: 4px; border: 1px solid var(--line-control); background: var(--bg); cursor: pointer"
              @change="send({ type: 'unit.update', id: u.id, name: u.name, color: val($event) })"
            >
            <input
              v-if="u.kind !== 'unassigned'"
              type="text"
              name="unitName"
              :value="u.name"
              aria-label="Name der OE"
              class="pt-control t-13"
              :style="`${ctl}; flex: 0 1 260px`"
              @change="send({ type: 'unit.update', id: u.id, name: val($event), color: u.color })"
            >
            <span
              v-else
              class="c-soft t-14"
              style="flex: 0 1 260px"
            >{{ u.name }}</span>
            <label
              v-if="u.leadPostId"
              class="c-muted t-12 pt-center g-6"
              style="display: inline-flex"
            >Leitung<select
              name="unitLead"
              :value="u.leadIds[0] ?? ''"
              :aria-label="`Leitung ${u.name}`"
              class="pt-control t-13"
              :style="ctl"
              @change="send({ type: 'unit.lead', id: u.id, memberIds: val($event) ? [Number(val($event))] : [] }, 'Leitung vergeben.')"
            >
              <option value="">— vakant —</option>
              <option
                v-for="p in peopleByName"
                :key="p.id"
                :value="p.id"
              >{{ p.callsign }}</option>
            </select></label>
            <span
              class="c-dim t-12"
              style="min-width: 110px"
            >{{ u.memberCount }} {{ u.memberCount === 1 ? 'Mitglied' : 'Mitglieder' }}</span>
            <button
              type="button"
              aria-label="OE nach oben"
              class="pt-btn-quiet c-soft"
              :style="sq"
              @click="send({ type: 'unit.move', id: u.id, dir: -1 })"
            >
              ▲
            </button>
            <button
              type="button"
              aria-label="OE nach unten"
              class="pt-btn-quiet c-soft"
              :style="sq"
              @click="send({ type: 'unit.move', id: u.id, dir: 1 })"
            >
              ▼
            </button>
            <button
              v-if="u.kind !== 'unassigned' && !u.memberCount"
              type="button"
              :aria-label="`OE ${u.name} löschen`"
              class="pt-btn-quiet c-danger"
              :style="sq"
              @click="send({ type: 'unit.delete', id: u.id }, 'OE gelöscht.')"
            >
              ×
            </button>
          </div>
        </div>
        <form
          class="pt-wrap pt-center g-8"
          style="padding: 12px 20px 16px"
          @submit.prevent="addUnit"
        >
          <input
            v-model="newUnit"
            type="text"
            name="newUnit"
            placeholder="Neue OE"
            aria-label="Name der neuen OE"
            class="pt-control t-13"
            :style="`${ctl}; flex: 0 1 260px`"
          >
          <button
            type="submit"
            :style="addBtn"
          >
            + Hinzufügen
          </button>
        </form>
      </section>

      <!-- Dienstposten -->
      <section
        v-else-if="tab === 'posts'"
        aria-label="Dienstposten bearbeiten"
        class="eu-card"
      >
        <div class="pt-card-head pt-col g-4">
          <span class="pt-label c-muted">DIENSTPOSTEN</span><span class="c-muted t-12">Umbenennen ändert den Dienstposten bei allen Inhabern, im Organigramm und in der Rechteverwaltung. Voraussetzungen: Bei Vergabe ohne erfüllte Voraussetzungen warnt das Dossier, vergeben werden kann trotzdem (mit Bestätigung). Löschen nur, wenn niemand den Dienstposten hat.</span>
        </div>
        <div class="row-grid">
          <div
            v-for="p in data.posts"
            :key="p.id"
            class="pt-divider pt-col g-6"
            style="padding: 10px 20px"
            :data-testid="`post-${p.name}`"
          >
            <div class="pt-wrap pt-center g-8">
              <input
                type="text"
                :value="p.name"
                aria-label="Name Dienstposten"
                class="pt-control t-13 fw-600"
                :style="`${ctl}; flex: 0 1 220px`"
                :disabled="p.isOeLead"
                @change="updatePost(p, { name: val($event) })"
              >
              <label
                v-if="!p.isOeLead"
                class="c-muted t-12 pt-center g-6"
                style="display: inline-flex"
              >Einheit<select
                :value="placeOf(p)"
                :aria-label="`Einheit ${p.name}`"
                class="pt-control t-13"
                :style="`${ctl}; max-width: 300px`"
                @change="updatePost(p, { place: val($event) })"
              >
                <option value="">— keine —</option>
                <option
                  v-for="o in places"
                  :key="o.value"
                  :value="o.value"
                >{{ o.label }}</option>
              </select></label>
              <span
                v-else
                class="c-dim t-12"
              >Leitung einer OE (Reiter „OEs“)</span>
              <template v-if="placeOf(p)">
                <label
                  class="c-muted t-12 pt-center g-6"
                  style="display: inline-flex"
                >Titel im Organigramm<input
                  type="text"
                  :value="p.title"
                  placeholder="wie Name"
                  :aria-label="`Titel ${p.name}`"
                  class="pt-control t-13"
                  :style="`${ctl}; width: 160px`"
                  @change="updatePost(p, { title: val($event) })"
                ></label>
                <label
                  class="c-muted t-12 pt-center g-6"
                  style="display: inline-flex"
                >Soll<input
                  type="number"
                  min="0"
                  :value="p.target"
                  :aria-label="`Soll-Stärke ${p.name}`"
                  class="pt-control t-13"
                  :style="`${ctl}; width: 64px`"
                  @change="updatePost(p, { target: Number(val($event)) || 0 })"
                ></label>
              </template>
              <button
                v-if="!p.holderIds.length && !p.isOeLead"
                type="button"
                :aria-label="`Dienstposten ${p.name} löschen`"
                class="pt-btn-quiet c-danger"
                :style="`${sq}; margin-left: auto`"
                @click="send({ type: 'post.delete', id: p.id }, 'Dienstposten gelöscht.')"
              >
                ×
              </button>
            </div>
            <div class="pt-wrap pt-center g-8">
              <span class="c-muted t-12">Voraussetzungen: Mindestrang</span>
              <select
                :value="p.minRankId ?? ''"
                :aria-label="`Mindestrang ${p.name}`"
                class="pt-control t-13"
                :style="ctl"
                @change="updatePost(p, { minRankId: val($event) ? Number(val($event)) : null })"
              >
                <option value="">
                  — keiner —
                </option>
                <option
                  v-for="r in rankOpts"
                  :key="r.id"
                  :value="r.id"
                >
                  {{ r.name }}{{ r.track ? ` (${r.track})` : '' }}
                </option>
              </select>
              <span class="c-muted t-12">Laufbahn</span>
              <span
                v-for="cid in p.careerIds"
                :key="cid"
                class="c-soft t-12 pt-center g-4"
                :style="chip"
              >{{ careerName(cid) }}<button
                type="button"
                :aria-label="`${careerName(cid)} entfernen`"
                class="c-danger"
                style="min-width: 22px; min-height: 22px; border: none; background: transparent; cursor: pointer"
                @click="updatePost(p, { careerIds: p.careerIds.filter(x => x !== cid) })"
              >×</button></span>
              <select
                value=""
                :aria-label="`Laufbahn-Voraussetzung ${p.name}`"
                class="pt-control t-13"
                :style="ctl"
                @change="val($event) && updatePost(p, { careerIds: [...p.careerIds, Number(val($event))] })"
              >
                <option value="">
                  + Laufbahn
                </option>
                <option
                  v-for="c in data.careers.filter(x => !p.careerIds.includes(x.id))"
                  :key="c.id"
                  :value="c.id"
                >
                  {{ c.name }}
                </option>
              </select>
              <span class="c-dim t-12">(leer = jede)</span>
            </div>
            <span class="c-dim t-12">Inhaber: {{ holderNames(p) }}</span>
          </div>
        </div>
        <form
          class="pt-wrap pt-center g-8"
          style="padding: 12px 20px 16px"
          @submit.prevent="addPost"
        >
          <input
            v-model="newPost"
            type="text"
            placeholder="Neuer Dienstposten"
            aria-label="Name des neuen Dienstpostens"
            class="pt-control t-13"
            :style="`${ctl}; flex: 0 1 260px`"
          >
          <button
            type="submit"
            :style="addBtn"
          >
            + Hinzufügen
          </button>
        </form>
      </section>

      <!-- Laufbahnen -->
      <section
        v-else-if="tab === 'careers'"
        aria-label="Laufbahnen bearbeiten"
        class="eu-card"
      >
        <div class="pt-card-head pt-col g-4">
          <span class="pt-label c-muted">LAUFBAHNEN · WECHSELREGELN</span><span class="c-muted t-12">Die Reihenfolge ist die Rangfolge der Laufbahnen. Umbenennen, Wechselregeln und die Liste der Wechselbereiten folgen mit der Ausbaustufe „Beförderung &amp; Sanktionen“. Gewechselt wird im Dossier.</span>
        </div>
        <div class="row-grid">
          <div
            v-for="c in data.careers"
            :key="c.id"
            class="pt-divider pt-wrap pt-center g-8"
            style="padding: 10px 20px"
          >
            <span
              class="c-soft t-14 fw-600"
              style="flex: 0 1 220px"
            >{{ c.name }}</span>
            <span class="c-dim t-12">{{ data.people.filter(p => p.career === c.name).length }} Mitglieder</span>
          </div>
        </div>
      </section>

      <!-- Aufnahme-Checkliste (AD-22) -->
      <section
        v-else
        aria-label="Aufnahme-Checkliste bearbeiten"
        class="eu-card"
      >
        <div class="pt-card-head pt-col g-4">
          <span class="pt-label c-muted">AUFNAHME-CHECKLISTE</span><span class="c-muted t-12">Punkte, die bei jedem Anwärter abgehakt werden (im Dossier, Berechtigung „Anwärter aufnehmen“). Sind alle erledigt, kann der Anwärter in die Mannschaft übernommen werden (Rang Schütze).</span>
        </div>
        <div
          v-for="(st, i) in data.steps"
          :key="st.id"
          class="pt-divider pt-wrap pt-center g-8"
          style="padding: 8px 20px"
          data-testid="admin-step"
        >
          <span
            class="eu-mono c-dim t-11"
            style="min-width: 22px"
          >{{ i + 1 }}.</span>
          <input
            type="text"
            :value="st.text"
            :aria-label="`Punkt ${i + 1}`"
            class="pt-control t-13"
            :style="`${ctl}; flex: 0 1 380px`"
            @change="send({ type: 'step.update', id: st.id, text: val($event) })"
          >
          <button
            type="button"
            aria-label="Punkt nach oben"
            class="pt-btn-quiet c-soft"
            :style="sq"
            @click="send({ type: 'step.move', id: st.id, dir: -1 })"
          >
            ▲
          </button>
          <button
            type="button"
            aria-label="Punkt nach unten"
            class="pt-btn-quiet c-soft"
            :style="sq"
            @click="send({ type: 'step.move', id: st.id, dir: 1 })"
          >
            ▼
          </button>
          <button
            type="button"
            :aria-label="`Punkt ${i + 1} löschen`"
            class="pt-btn-quiet c-danger"
            :style="sq"
            @click="send({ type: 'step.delete', id: st.id })"
          >
            ×
          </button>
        </div>
        <form
          class="pt-wrap pt-center g-8"
          style="padding: 12px 20px 16px"
          @submit.prevent="addStep"
        >
          <input
            v-model="newStep"
            type="text"
            placeholder="Neuer Punkt"
            aria-label="Neuer Checklisten-Punkt"
            class="pt-control t-13"
            :style="`${ctl}; flex: 0 1 260px`"
          >
          <button
            type="submit"
            :style="addBtn"
          >
            + Hinzufügen
          </button>
        </form>
      </section>
    </div>
  </PortalPage>
</template>

<script setup lang="ts">
/*
 * 06.6 Organisation (Recht „Organisation bearbeiten“, AD-17 bis AD-22), aufgebaut wie die Demo („06.6 ORGANISATION“).
 * Jede Änderung wird beim Verlassen des Feldes gespeichert und wirkt sofort im Organigramm, in der Liste und in den Dossiers.
 * Reiter: Organigramm, OEs, Dienstposten, Laufbahnen mit Wechselregeln und Wechselbereiten, Aufnahme-Checkliste.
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

/* ---------- Laufbahnen und Wechselregeln (AD-21) ---------- */
type Career = Data['careers'][number]
const num = (v: string) => {
  const n = Number(String(v).replace(',', '.'))
  return v.trim() && n > 0 ? n : null
}
function setRule(c: Career, patch: Partial<Career['rule']>) {
  return send({ type: 'career.rule', id: c.id, ...c.rule, ...patch })
}
const newCareer = ref('')
async function addCareer() {
  if (!newCareer.value.trim()) return
  if (await send({ type: 'career.create', name: newCareer.value }, 'Laufbahn angelegt.')) newCareer.value = ''
}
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
</script>

<template>
  <PortalPage title="Organisation">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      Die Organisation bearbeitet, wer „Organisation bearbeiten“ hat.
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-4"
    >
      <p
        class="text-ink-soft text-[14px] m-0 max-w-[1100px]"
      >
        Aufbau der Einheit: Organigramm, Organisationseinheiten, Dienstposten mit Voraussetzungen, Laufbahnen mit Wechselregeln und die Checkliste für neue Mitglieder. Änderungen wirken sofort im Organigramm, in der Mitgliederliste und in den Dossiers.
      </p>
      <EuTabs
        v-model="tab"
        :items="TABS"
        label="Organisation"
        testid-prefix="org-tab-"
      />

      <div
        v-if="pending"
        role="alert"
        class="flex flex-col gap-2.5 py-3 px-3.5 border border-warn rounded-md bg-[rgba(217,119,6,0.16)]"
      >
        <span class="text-ink text-[13px]">Voraussetzungen nicht erfüllt: {{ pending.issues.join('; ') }}</span>
        <span class="flex gap-2"><EuButton
          size="s"
          variant="primary"

          :disabled="busy"
          @click="send({ ...pending.action, confirm: true }, 'Leitung vergeben.')"
        >Trotzdem vergeben</EuButton><EuButton
          size="s"

          @click="pending = null"
        >Abbrechen</EuButton></span>
      </div>

      <!-- Organigramm -->
      <EuCard
        v-if="tab === 'chart'"
        aria-label="Organigramm bearbeiten"
      >
        <EuCardHead class="flex-col items-start gap-1">
          <EuLabel class="text-ink-muted">
            ORGANIGRAMM · EINHEITEN
          </EuLabel><span class="text-ink-muted text-[12px]">Abteilungen und Einheiten anlegen, umbenennen und sortieren. Welche Dienstposten (mit Soll-Stärke) zu einer Einheit gehören, stellst du im Reiter „Dienstposten“ ein. Entfernte Einheiten nehmen ihre Dienstposten nicht mit – die Dienstposten bleiben, nur ohne Einheit.</span>
        </EuCardHead>
        <div
          v-if="command"
          class="border-b border-line flex flex-wrap items-center gap-2 py-3 px-5"
        >
          <span
            class="text-ink-muted text-[13px] min-w-30"
          >Kommandantur</span>
          <EuInput
            size="s"
            type="text"
            :value="command.name"
            aria-label="Name der Kommandantur"
            class="flex-[0_1_220px]"

            @change="updateDept(command, { name: val($event) })"
          />
          <template
            v-for="(p, i) in postsAt(x => x.departmentId === command!.id && !x.sectionId)"
            :key="p.id"
          >
            <span
              class="inline-flex rounded-md border border-line-strong bg-surface-300 px-2 py-0.5 text-ink-soft text-[12px] items-center gap-1"
            ><button
              type="button"
              :disabled="i === 0"
              :aria-label="`${p.name} nach links`"
              class="min-h-6 min-w-6 cursor-pointer border-0 bg-transparent p-0 text-ink-muted text-[12px]"

              @click="send({ type: 'post.move', id: p.id, dir: -1 })"
            ><EuGlyph name="chevron-left" /></button>{{ chipText(p) }}<button
              type="button"
              :aria-label="`${p.name} nach rechts`"
              class="min-h-6 min-w-6 cursor-pointer border-0 bg-transparent p-0 text-ink-muted text-[12px]"

              @click="send({ type: 'post.move', id: p.id, dir: 1 })"
            ><EuGlyph name="chevron-right" /></button></span>
          </template>
        </div>
        <div class="row-grid">
          <div
            v-for="d in staff"
            :key="d.id"
            class="border-b border-line flex flex-col gap-2 py-3 px-5"

            data-testid="admin-department"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span
                class="text-ink-muted text-[13px] min-w-30"
              >Abteilung</span>
              <EuInput
                size="s"
                type="text"
                :value="d.staffCode || d.code"
                aria-label="Kürzel der Abteilung"
                class="w-[70px]"

                @change="setDeptCode(d, val($event))"
              />
              <EuInput
                size="s"
                type="text"
                :value="d.name"
                aria-label="Name der Abteilung"
                class="flex-[0_1_280px]"

                @change="updateDept(d, { name: val($event) })"
              />
              <EuButton
                size="icon"

                aria-label="Abteilung nach oben"

                @click="send({ type: 'department.move', id: d.id, dir: -1 })"
              >
                <EuGlyph name="chevron-up" />
              </EuButton>
              <EuButton
                size="icon"

                aria-label="Abteilung nach unten"

                @click="send({ type: 'department.move', id: d.id, dir: 1 })"
              >
                <EuGlyph name="chevron-down" />
              </EuButton>
              <EuButton
                size="icon"
                variant="danger"

                :aria-label="`Abteilung ${d.name} entfernen`"

                @click="send({ type: 'department.delete', id: d.id }, 'Abteilung entfernt.')"
              >
                ×
              </EuButton>
              <span
                v-for="p in postsAt(x => x.departmentId === d.id && !x.sectionId)"
                :key="p.id"
                class="inline-flex rounded-md border border-line-strong bg-surface-300 px-2 py-0.5 text-ink-soft text-[12px] items-center gap-1"
              >Leitung: {{ chipText(p) }}</span>
            </div>
            <p
              v-if="d.kind === 'oe'"
              class="m-0 text-ink-dim text-[12px] pl-32"
            >
              Die Einheiten sind die Organisationseinheiten – anlegen, umbenennen und Leitung im Reiter „OEs“.
            </p>
            <template v-else>
              <div
                v-for="sec in d.sections"
                :key="sec.id"
                class="flex flex-wrap items-center gap-2 pl-32"
              >
                <span class="text-ink-dim text-[12px]">Einheit</span>
                <EuInput
                  size="s"
                  type="text"
                  :value="sec.name"
                  aria-label="Name der Einheit"
                  class="flex-[0_1_240px]"

                  @change="send({ type: 'section.update', id: sec.id, name: val($event) })"
                />
                <EuButton
                  size="icon"

                  aria-label="Einheit nach oben"

                  @click="send({ type: 'section.move', id: sec.id, dir: -1 })"
                >
                  <EuGlyph name="chevron-up" />
                </EuButton>
                <EuButton
                  size="icon"

                  aria-label="Einheit nach unten"

                  @click="send({ type: 'section.move', id: sec.id, dir: 1 })"
                >
                  <EuGlyph name="chevron-down" />
                </EuButton>
                <EuButton
                  size="icon"
                  variant="danger"

                  :aria-label="`Einheit ${sec.name} entfernen`"

                  @click="send({ type: 'section.delete', id: sec.id }, 'Einheit entfernt.')"
                >
                  ×
                </EuButton>
                <span
                  v-for="(p, i) in postsAt(x => x.sectionId === sec.id)"
                  :key="p.id"
                  class="inline-flex rounded-md border border-line-strong bg-surface-300 px-2 py-0.5 text-ink-soft text-[12px] items-center gap-1"
                ><button
                  type="button"
                  :disabled="i === 0"
                  :aria-label="`${p.name} nach links`"
                  class="min-h-6 min-w-6 cursor-pointer border-0 bg-transparent p-0 text-ink-muted text-[12px]"

                  @click="send({ type: 'post.move', id: p.id, dir: -1 })"
                ><EuGlyph name="chevron-left" /></button>{{ chipText(p) }}<button
                  type="button"
                  :aria-label="`${p.name} nach rechts`"
                  class="min-h-6 min-w-6 cursor-pointer border-0 bg-transparent p-0 text-ink-muted text-[12px]"

                  @click="send({ type: 'post.move', id: p.id, dir: 1 })"
                ><EuGlyph name="chevron-right" /></button></span>
                <span
                  v-if="!postsAt(x => x.sectionId === sec.id).length"
                  class="text-ink-dim text-[12px]"
                >noch keine Dienstposten</span>
              </div>
              <div class="pl-32">
                <button
                  type="button"
                  class="min-h-8 cursor-pointer rounded-sm border border-dashed border-line-control bg-transparent px-2.5 text-[12px] text-ink-soft"

                  @click="send({ type: 'section.create', departmentId: d.id, name: 'Neue Einheit' })"
                >
                  + Einheit
                </button>
              </div>
            </template>
          </div>
        </div>
        <div class="px-5 pt-3 pb-4">
          <EuButton
            variant="accent"
            size="s"

            @click="addDepartment"
          >
            + Abteilung
          </EuButton>
        </div>
      </EuCard>

      <!-- OEs -->
      <EuCard
        v-else-if="tab === 'units'"
        aria-label="Organisationseinheiten bearbeiten"
      >
        <EuCardHead class="flex-col items-start gap-1">
          <EuLabel class="text-ink-muted">
            ORGANISATIONSEINHEITEN
          </EuLabel><span class="text-ink-muted text-[12px]">Name, Farbe und Leitung. Jede OE ist eine Einheit der Abteilung „Züge / OEs“ im Organigramm; ihre Leitung ist der Dienstposten „Leiter …“ (Rechte standardmäßig: Urlaub bestätigen, Anwärter aufnehmen, Interne Notizen – änderbar in 06). Mitglieder ordnest du im Dossier zu (Verwaltung → Laufbahn, Dienstposten &amp; OE). Löschen geht nur bei leeren OEs; „Ohne Zuordnung“ bleibt immer.</span>
        </EuCardHead>
        <div class="row-grid">
          <div
            v-for="u in data.orgUnits"
            :key="u.id"
            class="border-b border-line flex flex-wrap items-center gap-2 py-2.5 px-5"

            data-testid="admin-unit"
            :data-unit="u.name"
          >
            <input
              class="w-10 h-9 p-0.5 rounded-md border border-line-control bg-bg cursor-pointer"
              type="color"
              :value="u.color ?? '#7C8595'"
              :aria-label="`Farbe ${u.name}`"

              @change="send({ type: 'unit.update', id: u.id, name: u.name, color: val($event) })"
            >
            <EuInput
              v-if="u.kind !== 'unassigned'"
              size="s"
              type="text"
              name="unitName"
              :value="u.name"
              aria-label="Name der OE"
              class="flex-[0_1_260px]"

              @change="send({ type: 'unit.update', id: u.id, name: val($event), color: u.color })"
            />
            <span
              v-else
              class="text-ink-soft text-[14px] flex-[0_1_260px]"
            >{{ u.name }}</span>
            <label
              v-if="u.leadPostId"
              class="text-ink-muted text-[12px] items-center gap-1.5 inline-flex"
            >Leitung<EuInput
              size="s"
              as="select"
              name="unitLead"
              :value="u.leadIds[0] ?? ''"
              :aria-label="`Leitung ${u.name}`"
              @change="send({ type: 'unit.lead', id: u.id, memberIds: val($event) ? [Number(val($event))] : [] }, 'Leitung vergeben.')"
            >
              <option value="">— vakant —</option>
              <option
                v-for="p in peopleByName"
                :key="p.id"
                :value="p.id"
              >{{ p.callsign }}</option>
            </EuInput></label>
            <span
              class="text-ink-dim text-[12px] min-w-27.5"
            >{{ u.memberCount }} {{ u.memberCount === 1 ? 'Mitglied' : 'Mitglieder' }}</span>
            <EuButton
              size="icon"

              aria-label="OE nach oben"

              @click="send({ type: 'unit.move', id: u.id, dir: -1 })"
            >
              <EuGlyph name="chevron-up" />
            </EuButton>
            <EuButton
              size="icon"

              aria-label="OE nach unten"

              @click="send({ type: 'unit.move', id: u.id, dir: 1 })"
            >
              <EuGlyph name="chevron-down" />
            </EuButton>
            <EuButton
              v-if="u.kind !== 'unassigned' && !u.memberCount"
              size="icon"
              variant="danger"

              :aria-label="`OE ${u.name} löschen`"

              @click="send({ type: 'unit.delete', id: u.id }, 'OE gelöscht.')"
            >
              ×
            </EuButton>
          </div>
        </div>
        <form
          class="flex flex-wrap items-center gap-2 px-5 pt-3 pb-4"

          @submit.prevent="addUnit"
        >
          <EuInput
            v-model="newUnit"
            size="s"
            type="text"
            name="newUnit"
            placeholder="Neue OE"
            aria-label="Name der neuen OE"
            class="flex-[0_1_260px]"
          />
          <EuButton
            variant="accent"
            size="s"
            type="submit"
          >
            + Hinzufügen
          </EuButton>
        </form>
      </EuCard>

      <!-- Dienstposten -->
      <EuCard
        v-else-if="tab === 'posts'"
        aria-label="Dienstposten bearbeiten"
      >
        <EuCardHead class="flex-col items-start gap-1">
          <EuLabel class="text-ink-muted">
            DIENSTPOSTEN
          </EuLabel><span class="text-ink-muted text-[12px]">Umbenennen ändert den Dienstposten bei allen Inhabern, im Organigramm und in der Rechteverwaltung. Voraussetzungen: Bei Vergabe ohne erfüllte Voraussetzungen warnt das Dossier, vergeben werden kann trotzdem (mit Bestätigung). Löschen nur, wenn niemand den Dienstposten hat.</span>
        </EuCardHead>
        <div class="row-grid">
          <div
            v-for="p in data.posts"
            :key="p.id"
            class="border-b border-line flex flex-col gap-1.5 py-2.5 px-5"

            :data-testid="`post-${p.name}`"
          >
            <div class="flex flex-wrap items-center gap-2">
              <EuInput
                size="s"
                type="text"
                :value="p.name"
                aria-label="Name Dienstposten"
                class="flex-[0_1_220px] font-semibold"

                :disabled="p.isOeLead"
                @change="updatePost(p, { name: val($event) })"
              />
              <label
                v-if="!p.isOeLead"
                class="text-ink-muted text-[12px] items-center gap-1.5 inline-flex"
              >Einheit<EuInput
                size="s"
                as="select"
                :value="placeOf(p)"
                :aria-label="`Einheit ${p.name}`"
                class="max-w-[300px]"

                @change="updatePost(p, { place: val($event) })"
              >
                <option value="">— keine —</option>
                <option
                  v-for="o in places"
                  :key="o.value"
                  :value="o.value"
                >{{ o.label }}</option>
              </EuInput></label>
              <span
                v-else
                class="text-ink-dim text-[12px]"
              >Leitung einer OE (Reiter „OEs“)</span>
              <template v-if="placeOf(p)">
                <label
                  class="text-ink-muted text-[12px] items-center gap-1.5 inline-flex"
                >Titel im Organigramm<EuInput
                  size="s"
                  type="text"
                  :value="p.title"
                  placeholder="wie Name"
                  :aria-label="`Titel ${p.name}`"
                  class="w-[160px]"

                  @change="updatePost(p, { title: val($event) })"
                /></label>
                <label
                  class="text-ink-muted text-[12px] items-center gap-1.5 inline-flex"
                >Soll<EuInput
                  size="s"
                  type="number"
                  min="0"
                  :value="p.target"
                  :aria-label="`Soll-Stärke ${p.name}`"
                  class="w-[64px]"

                  @change="updatePost(p, { target: Number(val($event)) || 0 })"
                /></label>
              </template>
              <EuButton
                v-if="!p.holderIds.length && !p.isOeLead"
                size="icon"
                variant="danger"
                class="ml-auto"

                :aria-label="`Dienstposten ${p.name} löschen`"

                @click="send({ type: 'post.delete', id: p.id }, 'Dienstposten gelöscht.')"
              >
                ×
              </EuButton>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-ink-muted text-[12px]">Voraussetzungen: Mindestrang</span>
              <EuInput
                size="s"
                as="select"
                :value="p.minRankId ?? ''"
                :aria-label="`Mindestrang ${p.name}`"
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
              </EuInput>
              <span class="text-ink-muted text-[12px]">Laufbahn</span>
              <span
                v-for="cid in p.careerIds"
                :key="cid"
                class="inline-flex rounded-md border border-line-strong bg-surface-300 px-2 py-0.5 text-ink-soft text-[12px] items-center gap-1"
              >{{ careerName(cid) }}<EuButton
                size="s"
                variant="danger"
                :aria-label="`${careerName(cid)} entfernen`"
                class="min-w-5.5"

                @click="updatePost(p, { careerIds: p.careerIds.filter(x => x !== cid) })"
              >×</EuButton></span>
              <EuInput
                size="s"
                as="select"
                value=""
                :aria-label="`Laufbahn-Voraussetzung ${p.name}`"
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
              </EuInput>
              <span class="text-ink-dim text-[12px]">(leer = jede)</span>
            </div>
            <span class="text-ink-dim text-[12px]">Inhaber: {{ holderNames(p) }}</span>
          </div>
        </div>
        <form
          class="flex flex-wrap items-center gap-2 px-5 pt-3 pb-4"

          @submit.prevent="addPost"
        >
          <EuInput
            v-model="newPost"
            size="s"
            type="text"
            placeholder="Neuer Dienstposten"
            aria-label="Name des neuen Dienstpostens"
            class="flex-[0_1_260px]"
          />
          <EuButton
            variant="accent"
            size="s"
            type="submit"
          >
            + Hinzufügen
          </EuButton>
        </form>
      </EuCard>

      <!-- Laufbahnen und Wechselregeln (AD-21, ZR-06) -->
      <EuCard
        v-else-if="tab === 'careers'"
        aria-label="Laufbahnen bearbeiten"
        data-testid="admin-careers"
      >
        <EuCardHead class="flex-col items-start gap-1">
          <EuLabel class="text-ink-muted">
            LAUFBAHNEN · WECHSELREGELN
          </EuLabel><span class="text-ink-muted text-[12px]">Wechselregeln sind nur ein Vorschlag: Wer alle gesetzten Bedingungen erfüllt und in einer Laufbahn weiter oben in der Liste ist, erscheint hier und im Dossier als „wechselbereit“ (die Reihenfolge ist also die Rangfolge der Laufbahnen). Gewechselt wird weiter im Dossier. Leere Felder zählen nicht. „Anwärter“ und „Reservist“ sind feste Laufbahnen (Aufnahme, Manöver-Pflicht). Welche Ränge zu einer Laufbahn gehören, steht im Reiter „Ränge &amp; Beförderung“.</span>
        </EuCardHead>
        <div class="row-grid">
          <div
            v-for="c in data.careers"
            :key="c.id"
            class="border-b border-line flex flex-col gap-1.5 py-2.5 px-5"
            data-testid="admin-career"
          >
            <div class="flex flex-wrap items-center gap-2">
              <EuInput
                v-if="!c.fixed"
                size="s"
                :value="c.name"
                :aria-label="`Name Laufbahn`"
                class="flex-[0_1_220px] font-semibold"
                @change="send({ type: 'career.update', id: c.id, name: val($event) })"
              />
              <span
                v-else
                class="flex-[0_1_220px] text-[14px] font-semibold text-ink-soft"
              >{{ c.name }} <span class="ml-1.5 font-mono text-[10px] text-ink-dim">FEST</span></span>
              <span class="min-w-27.5 text-[12px] text-ink-dim">{{ c.members }} Mitglieder</span>
              <EuButton
                size="icon"
                aria-label="Laufbahn nach oben"
                @click="send({ type: 'career.move', id: c.id, dir: -1 })"
              >
                <EuGlyph name="chevron-up" />
              </EuButton>
              <EuButton
                size="icon"
                aria-label="Laufbahn nach unten"
                @click="send({ type: 'career.move', id: c.id, dir: 1 })"
              >
                <EuGlyph name="chevron-down" />
              </EuButton>
              <EuButton
                v-if="c.canDelete"
                size="icon"
                variant="danger"
                :aria-label="`Laufbahn ${c.name} löschen`"
                @click="send({ type: 'career.delete', id: c.id }, 'Laufbahn gelöscht.')"
              >
                ×
              </EuButton>
            </div>
            <template v-if="!c.fixed">
              <div class="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted">
                <span>Wechselbereit ab:</span><span>Rang</span>
                <EuInput
                  as="select"
                  size="s"
                  :value="c.rule.minRankId ?? ''"
                  :aria-label="`Mindestrang für ${c.name}`"
                  @change="setRule(c, { minRankId: Number(val($event)) || null })"
                >
                  <option value="">
                    —
                  </option>
                  <option
                    v-for="r in data.ranks"
                    :key="r.id"
                    :value="r.id"
                  >
                    {{ r.name }} · {{ r.track }}
                  </option>
                </EuInput>
                <span>Einsatzzeit h</span>
                <EuInput
                  size="s"
                  inputmode="decimal"
                  class="w-16"
                  :value="c.rule.operationHours ?? ''"
                  :aria-label="`Einsatzzeit für ${c.name}`"
                  @change="setRule(c, { operationHours: num(val($event)) })"
                />
                <EuInput
                  as="select"
                  size="s"
                  class="max-w-45"
                  :value="c.rule.operationAreaId ?? ''"
                  :aria-label="`Bereich Einsatzzeit für ${c.name}`"
                  @change="setRule(c, { operationAreaId: Number(val($event)) || null })"
                >
                  <option value="">
                    alle Bereiche
                  </option>
                  <option
                    v-for="a in data.areas"
                    :key="a.id"
                    :value="a.id"
                  >
                    {{ a.name }}
                  </option>
                </EuInput>
                <span>Ausbildungszeit h</span>
                <EuInput
                  size="s"
                  inputmode="decimal"
                  class="w-16"
                  :value="c.rule.trainingHours ?? ''"
                  :aria-label="`Ausbildungszeit für ${c.name}`"
                  @change="setRule(c, { trainingHours: num(val($event)) })"
                />
                <EuInput
                  as="select"
                  size="s"
                  class="max-w-45"
                  :value="c.rule.trainingAreaId ?? ''"
                  :aria-label="`Bereich Ausbildungszeit für ${c.name}`"
                  @change="setRule(c, { trainingAreaId: Number(val($event)) || null })"
                >
                  <option value="">
                    alle Bereiche
                  </option>
                  <option
                    v-for="a in data.areas"
                    :key="a.id"
                    :value="a.id"
                  >
                    {{ a.name }}
                  </option>
                </EuInput>
                <span>Dienstzeit Tage</span>
                <EuInput
                  size="s"
                  inputmode="numeric"
                  class="w-16"
                  :value="c.rule.serviceDays ?? ''"
                  :aria-label="`Dienstzeit für ${c.name}`"
                  @change="setRule(c, { serviceDays: num(val($event)) == null ? null : Math.round(num(val($event))!) })"
                />
              </div>
              <div class="flex flex-wrap items-center gap-1.5 text-[12px]">
                <template v-if="c.ready.length">
                  <span class="text-ok-text">Wechselbereit:</span>
                  <NuxtLink
                    v-for="r in c.ready"
                    :key="r.id"
                    :to="`/portal/mitglieder/${r.id}`"
                    class="inline-flex min-h-6.5 items-center rounded-sm border border-[rgba(127,209,174,0.45)] bg-[rgba(127,209,174,0.10)] px-2 text-[12px] text-ok-text no-underline"
                  >{{ r.callsign }}</NuxtLink>
                </template>
                <span
                  v-else
                  class="text-ink-dim"
                >Niemand wechselbereit.</span>
              </div>
            </template>
          </div>
        </div>
        <form
          class="flex flex-wrap items-center gap-2 px-5 pt-3 pb-4"
          @submit.prevent="addCareer"
        >
          <EuInput
            v-model="newCareer"
            size="s"
            placeholder="Neue Laufbahn"
            aria-label="Name der neuen Laufbahn"
            class="flex-[0_1_260px]"
          />
          <EuButton
            type="submit"
            size="s"
            variant="accent"
          >
            + Hinzufügen
          </EuButton>
        </form>
      </EuCard>

      <!-- Aufnahme-Checkliste (AD-22) -->
      <EuCard
        v-else
        aria-label="Aufnahme-Checkliste bearbeiten"
      >
        <EuCardHead class="flex-col items-start gap-1">
          <EuLabel class="text-ink-muted">
            AUFNAHME-CHECKLISTE
          </EuLabel><span class="text-ink-muted text-[12px]">Punkte, die bei jedem Anwärter abgehakt werden (im Dossier, Berechtigung „Anwärter aufnehmen“). Sind alle erledigt, kann der Anwärter in die Mannschaft übernommen werden (Rang {{ data.takeoverRank?.name ?? 'Jäger' }}).</span>
        </EuCardHead>
        <div
          class="border-b border-line flex flex-wrap items-center gap-2 py-3 px-5"
          data-testid="admin-takeover-rank"
        >
          <span class="text-ink-muted text-[12px]">Rang nach der Übernahme</span>
          <EuInput
            size="s"
            as="select"
            :value="data.takeoverRank?.configured ? data.takeoverRank.id : ''"
            aria-label="Rang nach der Übernahme in die Mannschaft"
            class="flex-[0_1_320px]"
            @change="send({ type: 'takeover.rank', rankId: val($event) ? Number(val($event)) : null }, 'Rang nach der Übernahme gespeichert.')"
          >
            <option value="">
              Standard (Jäger)
            </option>
            <option
              v-for="r in rankOpts"
              :key="r.id"
              :value="r.id"
            >
              {{ r.name }}{{ r.track ? ` (${r.track})` : '' }}
            </option>
          </EuInput>
        </div>
        <div
          v-for="(st, i) in data.steps"
          :key="st.id"
          class="border-b border-line flex flex-wrap items-center gap-2 py-2 px-5"

          data-testid="admin-step"
        >
          <span
            class="font-mono text-ink-dim text-[11px] min-w-5.5"
          >{{ i + 1 }}.</span>
          <EuInput
            size="s"
            type="text"
            :value="st.text"
            :aria-label="`Punkt ${i + 1}`"
            class="flex-[0_1_380px]"

            @change="send({ type: 'step.update', id: st.id, text: val($event) })"
          />
          <EuButton
            size="icon"

            aria-label="Punkt nach oben"

            @click="send({ type: 'step.move', id: st.id, dir: -1 })"
          >
            <EuGlyph name="chevron-up" />
          </EuButton>
          <EuButton
            size="icon"

            aria-label="Punkt nach unten"

            @click="send({ type: 'step.move', id: st.id, dir: 1 })"
          >
            <EuGlyph name="chevron-down" />
          </EuButton>
          <EuButton
            size="icon"
            variant="danger"

            :aria-label="`Punkt ${i + 1} löschen`"

            @click="send({ type: 'step.delete', id: st.id })"
          >
            ×
          </EuButton>
        </div>
        <form
          class="flex flex-wrap items-center gap-2 px-5 pt-3 pb-4"

          @submit.prevent="addStep"
        >
          <EuInput
            v-model="newStep"
            size="s"
            type="text"
            placeholder="Neuer Punkt"
            aria-label="Neuer Checklisten-Punkt"
            class="flex-[0_1_260px]"
          />
          <EuButton
            variant="accent"
            size="s"
            type="submit"
          >
            + Hinzufügen
          </EuButton>
        </form>
      </EuCard>
    </div>
  </PortalPage>
</template>
